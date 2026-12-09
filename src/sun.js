/* TERRA · Solar geometry (NOAA / Astronomical Almanac low-precision formulas, ~0.01° accuracy).
   Powers the explorer's live day/night terminator, twilight bands and real sun lighting. */

const rad = Math.PI / 180, deg = 180 / Math.PI;
const mod = (x, m) => ((x % m) + m) % m;
const wrap180 = (x) => mod(x + 180, 360) - 180;

/** Sun's declination, right ascension and Greenwich sidereal angle for a moment in time (degrees). */
export function solar(date = new Date()) {
  const n = date.getTime() / 864e5 + 2440587.5 - 2451545.0;
  const L = mod(280.46 + 0.9856474 * n, 360);
  const g = mod(357.528 + 0.9856003 * n, 360) * rad;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lam)) * deg;
  const ra = mod(Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) * deg, 360);
  const gmst = mod(280.46061837 + 360.98564736629 * n, 360);
  return { decl, ra, gmst, subLat: decl, subLon: wrap180(ra - gmst) };
}

/** Sun altitude above the horizon and azimuth (from north, clockwise) at a place, in degrees. */
export function sunAt(lat, lon, date = new Date()) {
  const s = solar(date);
  const H = wrap180(s.gmst + lon - s.ra) * rad, phi = lat * rad, d = s.decl * rad;
  const alt = Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H)) * deg;
  const az = mod(Math.atan2(-Math.sin(H), Math.tan(d) * Math.cos(phi) - Math.sin(phi) * Math.cos(H)) * deg, 360);
  return { alt, az };
}

/**
 * GeoJSON polygon of the region where the sun is below altitude h (degrees):
 * h = 0 night, −6 civil, −12 nautical, −18 astronomical twilight.
 */
export function darkness(date = new Date(), h = 0) {
  const s = solar(date), d = s.decl * rad, sh = Math.sin(h * rad);
  const pole = s.decl >= 0 ? -89.9 : 89.9;
  const ring = [];
  for (let lon = -180; lon <= 180; lon += 1.5) {
    const H = (lon - s.subLon) * rad;
    const a = Math.sin(d), b = Math.cos(d) * Math.cos(H), R = Math.hypot(a, b), th = Math.atan2(b, a);
    const x = Math.max(-1, Math.min(1, sh / R));
    let phi = Math.asin(x) - th;
    if (phi < -Math.PI / 2 || phi > Math.PI / 2) phi = Math.PI - Math.asin(x) - th;
    phi = Math.max(-89.9, Math.min(89.9, wrapLat(phi * deg)));
    ring.push([lon, phi]);
  }
  ring.push([180, pole], [-180, pole], ring[0]);
  return { type: 'Feature', properties: { h }, geometry: { type: 'Polygon', coordinates: [ring] } };
}
/** Moon phase from the mean synodic month (approximate to within about a day). */
export function moon(date = new Date()) {
  const synodic = 29.530588853;
  const days = date.getTime() / 864e5 + 2440587.5 - 2451550.1; // reference new moon: 2000-01-06 18:14 UTC
  const phase = mod(days / synodic, 1);
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return {
    phase, name: names[Math.round(phase * 8) % 8],
    illum: (1 - Math.cos(2 * Math.PI * phase)) / 2,
    ageDays: phase * synodic,
    nextFullDays: (phase < 0.5 ? 0.5 - phase : 1.5 - phase) * synodic,
  };
}

/** Great-circle distance (km) and initial compass bearing between two points. */
export function distance(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * rad, p2 = lat2 * rad, dl = (lon2 - lon1) * rad;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const km = 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
  const brg = mod(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) * deg, 360);
  const dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(brg / 45) % 8];
  return { km, brg, dir };
}

function wrapLat(p) { while (p > 90) p = 180 - p; while (p < -90) p = -180 - p; return p; }
