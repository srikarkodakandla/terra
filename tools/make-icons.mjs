// Generates the PWA icons (PNG) from the TERRA mark with no dependencies: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

function png(size, draw) {
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, a] = draw((x + 0.5) / size, (y + 0.5) / size);
    px.set([r, g, b, a], (y * size + x) * 4);
  }
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1); }
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcT[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const VOID = [5, 5, 7], BONE = [237, 232, 223], SOLAR = [255, 91, 31];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function mark(u, v, safe = 1) {
  const x = (u - 0.5) / safe, y = (v - 0.5) / safe;
  const r = Math.hypot(x, y);
  let c = VOID;
  const aa = (d, w) => Math.max(0, 1 - Math.abs(d) / w);
  c = mix(c, BONE, aa(r - 0.27, 0.012));                                 // planet ring
  c = mix(c, BONE, 0.6 * aa(Math.hypot(x / 0.4, y) - 0.27, 0.01));        // meridian
  c = mix(c, BONE, 0.6 * (Math.abs(y) < 0.006 && Math.abs(x) < 0.27 ? 1 : 0)); // equator
  const hy = 0.1 - 0.06 * Math.cos((x / 0.44) * Math.PI / 2);             // horizon arc
  if (Math.abs(x) < 0.44) c = mix(c, SOLAR, aa(y - hy, 0.014));
  c = mix(c, SOLAR, aa(Math.hypot(x - 0.2, y + 0.21) - 0.0, 0.04));       // sun
  return [...c, 255];
}
mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192, (u, v) => mark(u, v)));
writeFileSync('public/icons/icon-512.png', png(512, (u, v) => mark(u, v)));
writeFileSync('public/icons/maskable-512.png', png(512, (u, v) => mark(u, v, 0.78)));
console.log('icons written');
