/* TERRA · Orbital Earth
   Real imagery (NASA GIBS: Blue Marble shaded relief + bathymetry, VIIRS Black Marble city lights)
   with real coastlines (Natural Earth), physically-motivated lighting and a cinematic VFX stack:
   ocean glint, domain-warped clouds with shadows, scattering-style atmosphere, sun + lens flare,
   Milky Way, hyperspace warp, particle wordmark, bloom, radial blur, chromatic aberration, grain.
   Arctic sea-ice area follows the climate model; heat/CO₂ cues are illustrative. */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';
import gsap from 'gsap';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoPath } from 'd3-geo';
import world from 'world-atlas/countries-50m.json';

const GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&STYLES=&CRS=EPSG:4326&BBOX=-90,-180,90,180&FORMAT=image/jpeg';
const gibsUrl = (layer, w) => `${GIBS}&LAYERS=${layer}&WIDTH=${w}&HEIGHT=${w / 2}`;

/** Rasterise real coastlines (Natural Earth 1:50m via world-atlas): R land, G ice sheets, B coast proximity. */
function buildLandTexture(W = 4096, H = 2048) {
  const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  const land = feature(world, world.objects.land);
  const countries = feature(world, world.objects.countries).features;
  const sheets = { type: 'FeatureCollection', features: countries.filter((f) => f.id === '304' || f.id === '010') };
  const layer = (fc, blur = 0) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (blur) ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); geoPath(proj, ctx)(fc); ctx.fill();
    return ctx.getImageData(0, 0, W, H).data;
  };
  const r = layer(land), g = layer(sheets), b = layer(land, 14);
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { out[i * 4] = r[i * 4]; out[i * 4 + 1] = g[i * 4]; out[i * 4 + 2] = b[i * 4]; out[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
  tex.flipY = true; tex.wrapS = THREE.RepeatWrapping; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const NOISE = /* glsl */ `
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod(i,289.0);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=1.0/7.0; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p, int oct){ float a=0.5, s=0.0; for(int i=0;i<7;i++){ if(i>=oct) break; s+=a*snoise(p); p=p*2.02+vec3(1.7,9.2,3.1); a*=0.5; } return s; }
float clouds(vec3 p, float t){
  // stretched east–west (jet streams), domain-warped, high-frequency detail for wispy edges
  vec3 q = vec3(p.x*3.4, p.y*5.2, p.z*3.4) + vec3(t*0.010, 0.0, t*0.006);
  vec3 w = vec3(fbm(q+vec3(0.0,1.3,4.1),3), fbm(q+vec3(5.2,2.8,1.7),3), fbm(q+vec3(9.1,4.4,2.2),3));
  float c = fbm(q + 0.9*w, 6) + 0.18*snoise(p*28.0);
  float lat = abs(p.y);
  float band = 0.55 + 0.45*cos(lat*7.2);        // ITCZ + mid-latitude storm tracks, drier subtropics
  float m = c*band + 0.02;
  return smoothstep(0.12, 0.62, m) * 0.85 + smoothstep(0.0, 0.25, m) * 0.12; // dense cores + thin veils
}`;

const earthVert = /* glsl */ `
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec2 vUv;
void main(){ vUv = uv; vObj = normalize(position); vN = normalize(mat3(modelMatrix)*normal);
  vec4 w = modelMatrix*vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;

const earthFrag = /* glsl */ `
uniform sampler2D uDay, uNight, uLand;
uniform float uHasTex, uTime, uTemp, uSea, uHeat, uReveal, uIceSin, uCloudSpin;
uniform vec3 uSun;
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec2 vUv;
${NOISE}
void main(){
  vec3 p = vObj; float lat = p.y;
  vec4 m = texture2D(uLand, vUv);
  float land = smoothstep(0.35, 0.65, m.r);
  float sheet = smoothstep(0.35, 0.65, m.g);
  float near = m.b;
  float warm = clamp((uTemp - 1.0)/3.0, 0.0, 1.0);

  vec3 day;
  if (uHasTex > 0.5) {
    day = texture2D(uDay, vUv).rgb;
    // grade: deepen oceans, gently lift land contrast
    day = mix(day * vec3(0.55, 0.72, 0.95), day * 1.08, land);
    day = pow(day, vec3(1.08));
  } else {
    vec3 ocean = mix(vec3(0.008,0.04,0.12), vec3(0.03,0.26,0.4), pow(near, 4.0)*0.6);
    float a = abs(lat); float nz = snoise(p*6.0)*0.5;
    vec3 veg = mix(vec3(0.05,0.2,0.08), vec3(0.17,0.29,0.11), smoothstep(0.25,0.55,a));
    vec3 lnd = mix(veg, vec3(0.62,0.48,0.3), smoothstep(0.45,0.8, smoothstep(0.17,0.3,a)*(1.0-smoothstep(0.5,0.62,a))*0.9 + nz*0.35));
    day = mix(ocean, mix(lnd, vec3(0.9), sheet), land);
  }
  // illustrative warming cue: land dries/browns slightly with simulated heat
  day = mix(day, day * vec3(1.06, 0.96, 0.84), land * warm * 0.55);

  // Arctic sea ice: polar cap with area = model's September extent (ocean only)
  float edge = uIceSin + snoise(p*7.0)*0.006 + snoise(p*23.0)*0.003;
  float seaIce = smoothstep(edge, edge + 0.004, lat) * (1.0 - land);
  day = mix(day, vec3(0.86,0.92,0.98), seaIce);
  float ice = max(seaIce, sheet);

  vec3 N = normalize(vN), L = normalize(uSun), V = normalize(cameraPosition - vWorld), H = normalize(L + V);
  float ndl = dot(N, L);
  float dayF = smoothstep(-0.14, 0.28, ndl);

  // cloud shadows: sample cloud field displaced toward the sun
  vec3 pc = normalize(p + L*0.012);
  float cs = clouds(vec3(cos(uCloudSpin)*pc.x - sin(uCloudSpin)*pc.z, pc.y, sin(uCloudSpin)*pc.x + cos(uCloudSpin)*pc.z), uTime);
  vec3 lit = day * (0.012 + 1.35 * max(ndl, 0.0)) * (1.0 - cs*0.45*dayF);

  // terminator: warm scattered light along the day/night line
  float term = smoothstep(0.32, 0.0, abs(ndl)) * smoothstep(-0.2, 0.05, ndl);
  lit += day * vec3(1.0, 0.42, 0.16) * term * 0.55;

  // ocean: sun glint + sky fresnel
  float water = (1.0 - land) * (1.0 - ice);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  float glint = pow(max(dot(N, H), 0.0), 220.0) * 2.4 + pow(max(dot(N, H), 0.0), 18.0) * 0.12;
  lit += water * vec3(1.0, 0.86, 0.68) * glint * dayF;
  lit += water * vec3(0.25, 0.5, 0.9) * fres * 0.35 * dayF;

  // city lights on the night side (VIIRS Black Marble)
  if (uHasTex > 0.5) {
    vec3 nl = texture2D(uNight, vUv).rgb;
    float lum = max(0.0, dot(nl, vec3(0.3, 0.55, 0.15)) - 0.06);
    lit += vec3(1.0, 0.66, 0.32) * lum * 3.6 * (1.0 - dayF) * (1.0 - cs*0.6);
  } else {
    float city = smoothstep(0.55, 0.9, snoise(p*48.0)) * smoothstep(0.3, 0.75, snoise(p*5.0)+0.5) * land * (1.0 - ice);
    lit += vec3(1.0, 0.7, 0.35) * city * 1.6 * (1.0 - dayF);
  }

  // illustrative heat stress over tropical land as the simulated world warms
  float tropics = 1.0 - smoothstep(0.15, 0.62, abs(lat));
  lit += vec3(1.0, 0.3, 0.08) * uHeat * tropics * land * dayF * smoothstep(-0.2, 0.6, snoise(p*2.2 + uTime*0.03)) * 0.18;

  // inner atmosphere: blue haze toward the limb on the day side
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  vec3 sky = mix(vec3(0.32, 0.58, 1.0), vec3(1.0, 0.5, 0.25), clamp((uTemp - 1.3)/2.8, 0.0, 0.6));
  lit += sky * rim * smoothstep(-0.3, 0.6, ndl) * 0.75;

  // scanner reveal (intro): a glowing latitude sweep with a graticule wake
  float sweep = (p.y + 1.0) * 0.5;
  float rv = smoothstep(uReveal - 0.06, uReveal, sweep);
  float grid = max(step(0.992, fract(lat * 18.0)), step(0.992, fract(vUv.x * 36.0)));
  vec3 g = vec3(0.93, 0.91, 0.87) * grid * 0.5 + vec3(1.0, 0.36, 0.12) * (1.0 - smoothstep(0.0, 0.012, abs(sweep - uReveal))) * 3.0;
  lit = mix(lit, g, rv);
  gl_FragColor = vec4(lit, 1.0);
}`;

const cloudFrag = /* glsl */ `
uniform float uTime, uTemp, uCloudSpin; uniform vec3 uSun;
varying vec3 vObj; varying vec3 vN; varying vec3 vWorld; varying vec2 vUv;
${NOISE}
void main(){
  vec3 p = vObj;
  float c = clouds(p, uTime);
  vec3 N = normalize(vN), L = normalize(uSun), V = normalize(cameraPosition - vWorld);
  float ndl = dot(N, L);
  float lit = smoothstep(-0.18, 0.4, ndl);
  float silver = pow(1.0 - max(dot(N, V), 0.0), 3.0) * smoothstep(-0.1, 0.25, ndl);
  vec3 col = vec3(1.0) * (0.02 + lit * 1.05) + vec3(1.0, 0.55, 0.3) * smoothstep(0.25, 0.0, abs(ndl)) * 0.35 + silver * 0.4;
  gl_FragColor = vec4(col, c * (0.06 + lit * 0.62));
}`;

const atmoVert = /* glsl */ `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const atmoFrag = /* glsl */ `
uniform vec3 uSun; uniform float uWarmth, uOpacity;
varying vec3 vN; varying vec3 vW;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(uSun);
  float d = clamp(-dot(N, V) / 0.42, 0.0, 1.0);    // brightest hugging the limb, fades to the shell edge
  float halo = pow(d, 3.2);
  float sd = dot(N, L);
  vec3 blue = mix(vec3(0.3, 0.6, 1.0), vec3(0.65, 0.7, 1.0), 0.3);
  vec3 dusk = vec3(1.0, 0.42, 0.16);
  vec3 col = mix(dusk, blue, smoothstep(-0.15, 0.4, sd)) * mix(1.0, 1.15, uWarmth);
  float side = smoothstep(-0.42, 0.18, sd);
  gl_FragColor = vec4(col * halo * side * 1.5, halo * side * uOpacity);
}`;

const starVert = /* glsl */ `attribute float aSize; attribute float aSeed; attribute vec3 aColor; uniform float uTime; uniform float uFade; varying float vTw; varying vec3 vC;
void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vTw = (0.6 + 0.4*sin(uTime*(0.5+aSeed*2.0)+aSeed*40.0)) * uFade; vC = aColor; gl_PointSize = aSize*(300.0/-mv.z); gl_Position = projectionMatrix*mv; }`;
const starFrag = /* glsl */ `varying float vTw; varying vec3 vC; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); a *= a; gl_FragColor = vec4(vC*vTw*1.4, a*vTw); }`;

const milkyFrag = /* glsl */ `uniform float uFade; varying vec3 vDir;
${NOISE}
void main(){ vec3 d = normalize(vDir); vec3 n = normalize(vec3(0.25, 0.92, -0.3));
  float b = exp(-pow(dot(d, n)/0.16, 2.0));
  float dust = fbm(d*4.0, 5)*0.5 + 0.5; float lanes = smoothstep(0.35, 0.75, fbm(d*7.0 + 3.0, 4)*0.5 + 0.5);
  vec3 c = mix(vec3(0.55,0.6,0.85), vec3(1.0,0.85,0.7), smoothstep(0.3,0.9,dust)) * b * dust * (1.0 - lanes*0.65);
  gl_FragColor = vec4(c * 0.1 * uFade, 1.0); }`;
const milkyVert = /* glsl */ `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

const co2Vert = /* glsl */ `attribute vec3 aSeed; uniform float uTime; uniform float uDensity; varying float vA;
void main(){ float r = 1.14 + aSeed.x*0.5; float sp = 0.03 + aSeed.y*0.1; float th = aSeed.z*6.2831 + uTime*sp;
  float ph = acos(2.0*fract(aSeed.x*91.7+aSeed.y*13.3)-1.0); vec3 pos = vec3(r*sin(ph)*cos(th), r*cos(ph), r*sin(ph)*sin(th));
  vec4 mv = modelViewMatrix*vec4(pos,1.0); vA = step(aSeed.y, uDensity)*(0.1+0.35*fract(aSeed.z*17.0))*(1.0-aSeed.x*0.7);
  gl_PointSize = (1.2 + aSeed.x*1.8)*(7.0/-mv.z); gl_Position = projectionMatrix*mv; }`;
const co2Frag = /* glsl */ `uniform vec3 uColor; varying float vA; void main(){ if (vA <= 0.0) discard; float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(uColor, smoothstep(0.5,0.0,d)*vA*0.6); }`;

const ringVert = /* glsl */ `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;
const ringFrag = /* glsl */ `uniform sampler2D uStripes; uniform float uCursor, uOpacity, uProgress; varying vec3 vP;
void main(){ float a = atan(vP.y, vP.x); float u = fract((a/6.28318)+0.25); float r = length(vP.xy);
  if (u > uProgress) discard;
  vec3 c = texture2D(uStripes, vec2(u, 0.5)).rgb;
  float edge = smoothstep(1.74,1.75,r)*(1.0-smoothstep(1.83,1.84,r));
  float tickR = step(1.845, r) * (1.0 - step(1.86, r)) * step(0.7, fract(u*251.0/10.0)) ;
  float cur = 1.0 - smoothstep(0.0, 0.003, abs(u - uCursor));
  float head = 1.0 - smoothstep(0.0, 0.01, abs(u - uProgress));
  gl_FragColor = vec4(c*1.15 + vec3(1.0)*(cur*2.2 + head*3.0), (edge + tickR*0.25) * uOpacity); }`;

const warpVert = /* glsl */ `attribute float aSeed; uniform float uTime, uWarp; varying float vA;
void main(){ vec3 p = position; float z = mod(p.z + uTime*40.0*(0.4+aSeed), 120.0) - 100.0; float len = uWarp*18.0*(0.5+aSeed);
  vec3 pos = vec3(p.x, p.y, z + (gl_VertexID % 2 == 0 ? 0.0 : -len)); vA = uWarp * smoothstep(-100.0, -20.0, z);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(pos,1.0); }`;
const warpFrag = /* glsl */ `varying float vA; void main(){ gl_FragColor = vec4(vec3(0.9,0.93,1.0)*vA, vA); }`;

const logoVert = /* glsl */ `attribute vec3 aStart; attribute vec3 aRand; uniform float uForm, uBurst, uTime, uCharge; varying float vA;
void main(){ float f = smoothstep(aRand.x*0.4, 0.6 + aRand.x*0.4, uForm);
  vec3 p = mix(aStart, position, f);
  p += vec3(sin(uTime*1.7 + aRand.y*20.0), cos(uTime*1.3 + aRand.z*20.0), 0.0) * (0.006 + uCharge*uCharge*0.06) * f;
  p.z += uCharge * (aRand.x - 0.5) * 0.25 * f;
  vec3 dir = normalize(position + vec3(aRand.y - 0.5, aRand.z - 0.5, 1.2));
  p += dir * uBurst * (6.0 + aRand.x*14.0);
  vec4 mv = modelViewMatrix*vec4(p,1.0); vA = (0.35 + 0.65*f) * (1.0 - uBurst*0.9) * (1.0 + uCharge*1.4);
  gl_PointSize = (1.4 + aRand.z*1.6)*(6.0/-mv.z); gl_Position = projectionMatrix*mv; }`;
const logoFrag = /* glsl */ `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vec3(0.95,0.92,0.86)*1.6, smoothstep(0.5,0.0,d)*vA); }`;

const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uWarp: { value: 0 }, uAberr: { value: 0.0015 }, uGrain: { value: 0.035 }, uFlash: { value: 0 }, uVig: { value: 0.9 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uTime, uWarp, uAberr, uGrain, uFlash, uVig; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 c = vUv - 0.5; float r = length(c);
      vec3 col = vec3(0.0);
      // radial (zoom) blur during warp/dive
      float s = uWarp * 0.12;
      for (int i = 0; i < 10; i++) { float k = float(i)/9.0; vec2 uv = 0.5 + c*(1.0 - s*k);
        float ab = uAberr*(1.0 + uWarp*8.0)*r;
        col += vec3(texture2D(tDiffuse, uv + c*ab).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - c*ab).b); }
      col /= 10.0;
      col *= mix(1.0, smoothstep(0.95, 0.25, r), uVig*0.55);
      col += (h(vUv*vec2(1920.0,1080.0) + fract(uTime)*100.0) - 0.5) * uGrain;
      col = mix(col, vec3(1.0,0.97,0.92), uFlash);
      gl_FragColor = vec4(col, 1.0); }`,
};

export function stripeColor(t) {
  const stops = [[-0.2, [8, 48, 107]], [0.2, [33, 102, 172]], [0.5, [146, 197, 222]], [0.8, [247, 247, 247]], [1.1, [253, 219, 199]], [1.4, [244, 165, 130]], [1.8, [214, 96, 77]], [2.4, [178, 24, 43]], [3.2, [103, 0, 13]]];
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i], k = (t - t0) / (t1 - t0); return c0.map((v, j) => Math.round(v + (c1[j] - v) * k)); }
  return stops[stops.length - 1][1];
}

function flareTexture(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function createEarth(canvas, { onProgress = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const lowEnd = (navigator.hardwareConcurrency || 4) <= 4 || Math.min(screen.width, screen.height) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowEnd ? 1.25 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setClearColor(0x050507, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.05, 900);
  camera.position.set(0, 0.25, 6.2);
  const SUN_FINAL = new THREE.Vector3(5, 2.2, 3.5).normalize();
  const sun = SUN_FINAL.clone(); // live sun direction (animated); SUN_FINAL never mutates
  const rig = new THREE.Group(), tilt = new THREE.Group();
  tilt.rotation.z = THREE.MathUtils.degToRad(-23.4);
  rig.add(tilt); scene.add(rig);

  /* ── assets ── */
  const texW = lowEnd ? 2048 : 4096;
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
  const earthU = {
    uDay: { value: blank }, uNight: { value: blank }, uLand: { value: blank }, uHasTex: { value: 0 },
    uTime: { value: 0 }, uTemp: { value: 1.3 }, uSea: { value: 0.2 }, uHeat: { value: 0.1 }, uReveal: { value: 1.2 },
    uSun: { value: sun }, uIceSin: { value: 0.97 }, uCloudSpin: { value: 0 },
  };
  const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
  const loadTex = (url) => new Promise((res, rej) => loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; res(t); }, undefined, rej));
  const steps = [
    ['Natural Earth coastlines · 1:50m', async () => { await new Promise((r) => setTimeout(r, 30)); earthU.uLand.value = buildLandTexture(texW, texW / 2); }],
    ['NASA GIBS · Blue Marble relief & bathymetry', async () => { earthU.uDay.value = await loadTex(gibsUrl('BlueMarble_ShadedRelief_Bathymetry', texW)); }],
    ['NASA GIBS · VIIRS Black Marble night lights', async () => { earthU.uNight.value = await loadTex(gibsUrl('VIIRS_Black_Marble', texW)); }],
  ];
  let dayOk = false;
  const report = (p) => { try { onProgress(p); } catch {} };
  const ready = (async () => {
    await null; // let the host finish initialising before the first progress report
    for (const [label, fn] of steps) {
      report({ label, state: 'loading' });
      try { await fn(); report({ label, state: 'ok' }); if (label.includes('Blue Marble')) dayOk = true; }
      catch { report({ label, state: 'fail' }); }
    }
    earthU.uHasTex.value = dayOk && earthU.uNight.value !== blank ? 1 : 0;
    renderer.compile(scene, camera);
  })();

  /* ── planet ── */
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 256), new THREE.ShaderMaterial({ uniforms: earthU, vertexShader: earthVert, fragmentShader: earthFrag }));
  earth.rotation.y = -Math.PI / 2 - 0.35;
  tilt.add(earth);
  const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(1.008, 160, 160), new THREE.ShaderMaterial({ uniforms: earthU, vertexShader: earthVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false }));
  earth.add(cloudMesh);
  const atmoU = { uSun: earthU.uSun, uWarmth: { value: 0 }, uOpacity: { value: 1 } };
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 128, 128), new THREE.ShaderMaterial({ uniforms: atmoU, vertexShader: atmoVert, fragmentShader: atmoFrag, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  rig.add(atmo);

  // CO₂ haze
  const N_CO2 = 5000, co2Geo = new THREE.BufferGeometry();
  const seeds = new Float32Array(N_CO2 * 3); for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  co2Geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N_CO2 * 3), 3));
  co2Geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  const co2U = { uTime: earthU.uTime, uDensity: { value: 0.4 }, uColor: { value: new THREE.Color(1.0, 0.5, 0.25) } };
  const co2 = new THREE.Points(co2Geo, new THREE.ShaderMaterial({ uniforms: co2U, vertexShader: co2Vert, fragmentShader: co2Frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  co2.frustumCulled = false; rig.add(co2);

  // Warming-stripes halo
  const stripeData = new Uint8Array(251 * 4);
  const stripeTex = new THREE.DataTexture(stripeData, 251, 1, THREE.RGBAFormat);
  stripeTex.magFilter = THREE.NearestFilter; stripeTex.colorSpace = THREE.SRGBColorSpace;
  const ringU = { uStripes: { value: stripeTex }, uCursor: { value: 0.7 }, uOpacity: { value: 0 }, uProgress: { value: 1 } };
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.74, 1.87, 512, 1), new THREE.ShaderMaterial({ uniforms: ringU, vertexShader: ringVert, fragmentShader: ringFrag, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.set(THREE.MathUtils.degToRad(-74), THREE.MathUtils.degToRad(8), 0);
  rig.add(ring);

  // "You are here": a pin on the surface (rides with the planet's rotation)
  const home = new THREE.Group();
  home.visible = false;
  earth.add(home);
  const homeDot = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffd2b0 }));
  const homeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.0009, 0.0018, 0.16, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff5b1f, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  homeBeam.position.y = 0.08;
  const homeRing = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.0145, 64), new THREE.MeshBasicMaterial({ color: 0xff5b1f, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  homeRing.rotation.x = -Math.PI / 2;
  home.add(homeDot, homeBeam, homeRing);
  const homeTip = new THREE.Object3D(); homeTip.position.y = 0.17; home.add(homeTip);
  let homeLatLon = null;
  function latLonToLocal(lat, lon, r = 1) {
    const phi = ((lon + 180) / 360) * Math.PI * 2, theta = ((90 - lat) / 180) * Math.PI;
    return new THREE.Vector3(-Math.cos(phi) * Math.sin(theta) * r, Math.cos(theta) * r, Math.sin(phi) * Math.sin(theta) * r);
  }
  function setHome(lat, lon) {
    homeLatLon = { lat, lon };
    const p = latLonToLocal(lat, lon, 1.001);
    home.position.copy(p);
    home.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
    home.visible = true;
    // turn the planet so home faces the viewer, then let it drift slowly
    const x = -Math.cos(((lon + 180) / 360) * Math.PI * 2), z = Math.sin(((lon + 180) / 360) * Math.PI * 2);
    let a = -Math.atan2(x, z) - 0.15; // slightly west of centre: it drifts eastward into the middle
    const cur = earth.rotation.y;
    a = cur + ((((a - cur) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    gsap.to(earth.rotation, { y: a, duration: 2.4, ease: 'power3.inOut' });
  }
  const _w = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
  /** Screen position of the pin's tip, and whether it faces the camera. */
  function homeScreen() {
    if (!home.visible || paused) return null;
    homeTip.getWorldPosition(_w);
    home.getWorldPosition(_n);
    rig.getWorldPosition(_c);
    const facing = _n.clone().sub(_c).normalize().dot(camera.position.clone().sub(_n).normalize());
    const p = _w.clone().project(camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight, visible: facing > 0.15 && p.z < 1 && rig.scale.x > 0.5 };
  }

  // Orbital filaments
  const orbits = [2.15, 2.55].map((r, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0018, 6, 512), new THREE.MeshBasicMaterial({ color: 0xede8df, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.set(Math.PI / 2 + (i ? 0.5 : -0.32), i ? 0.4 : -0.2, 0); rig.add(m);
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 12), new THREE.MeshBasicMaterial({ color: i ? 0xff5b1f : 0xede8df }));
    m.add(sat); m.userData = { sat, r, speed: i ? -0.12 : 0.17 };
    return m;
  });

  // Stars (colour by stellar temperature) + Milky Way
  const N_STARS = 9000, sp = new Float32Array(N_STARS * 3), ss = new Float32Array(N_STARS), sd = new Float32Array(N_STARS), sc = new Float32Array(N_STARS * 3);
  const starCols = [[0.62, 0.72, 1], [0.85, 0.9, 1], [1, 1, 1], [1, 0.93, 0.8], [1, 0.78, 0.55]];
  for (let i = 0; i < N_STARS; i++) {
    const r = 120 + Math.random() * 200, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    sp.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
    ss[i] = Math.random() ** 4 * 3.2 + 0.35; sd[i] = Math.random();
    sc.set(starCols[Math.min(4, Math.floor(Math.random() ** 1.6 * 5))], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(sc, 3));
  const starU = { uTime: earthU.uTime, uFade: { value: 1 } };
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({ uniforms: starU, vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(stars);
  const milkyU = { uFade: starU.uFade };
  const milky = new THREE.Mesh(new THREE.SphereGeometry(600, 64, 64), new THREE.ShaderMaterial({ uniforms: milkyU, vertexShader: milkyVert, fragmentShader: milkyFrag, side: THREE.BackSide, depthWrite: false }));
  scene.add(milky);

  // Hyperspace streaks
  const N_W = 1800, wp = new Float32Array(N_W * 6), ws = new Float32Array(N_W * 2);
  for (let i = 0; i < N_W; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() ** 0.6 * 22, z = Math.random() * 120 - 100;
    wp.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z], i * 6);
    ws[i * 2] = ws[i * 2 + 1] = Math.random();
  }
  const warpGeo = new THREE.BufferGeometry();
  warpGeo.setAttribute('position', new THREE.BufferAttribute(wp, 3));
  warpGeo.setAttribute('aSeed', new THREE.BufferAttribute(ws, 1));
  const warpU = { uTime: earthU.uTime, uWarp: { value: 0 } };
  const warp = new THREE.LineSegments(warpGeo, new THREE.ShaderMaterial({ uniforms: warpU, vertexShader: warpVert, fragmentShader: warpFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  warp.frustumCulled = false; warp.visible = false;
  camera.add(warp); scene.add(camera);

  // Sun + lens flare
  const sunLight = new THREE.PointLight(0xffffff, 0);
  // restrained flare: hot core + thin anamorphic streak + two faint ghosts; only shown during sunrise
  const flareMain = flareTexture(256, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.06, 'rgba(255,246,232,0.9)'); gr.addColorStop(0.2, 'rgba(255,190,130,0.18)'); gr.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    const st = g.createLinearGradient(0, 0, s, 0);
    st.addColorStop(0, 'rgba(255,220,190,0)'); st.addColorStop(0.5, 'rgba(255,236,214,0.55)'); st.addColorStop(1, 'rgba(255,220,190,0)');
    g.fillStyle = st; g.fillRect(0, s / 2 - 0.7, s, 1.4);
  });
  const flareDot = flareTexture(64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(255,160,110,0.22)'); gr.addColorStop(1, 'rgba(255,160,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
  const lensflare = new Lensflare();
  lensflare.addElement(new LensflareElement(flareMain, 300, 0, new THREE.Color(1, 0.96, 0.92)));
  lensflare.addElement(new LensflareElement(flareDot, 36, 0.45));
  lensflare.addElement(new LensflareElement(flareDot, 64, 0.8));
  sunLight.add(lensflare);
  lensflare.visible = false;
  scene.add(sunLight);

  // Particle wordmark for the intro (built lazily, after the display font has loaded)
  let logo = null;
  let introTl = null;

  /* ── post ── */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.62, 0.62, 0.55);
  composer.addPass(bloom);
  const final = new ShaderPass(FinalShader);
  composer.addPass(final);
  composer.addPass(new OutputPass());

  /* ── choreography ── */
  const VIEWS = {
    intro: { x: 0, y: 0, z: 0, s: 1, ring: 0, cam: [0, 0.25, 6.2] },
    hero: { x: 1.35, y: -0.05, z: 0, s: 1.15, ring: 1, cam: [0, 0.25, 6.2] },
    today: { x: 2.4, y: 0.4, z: -1.6, s: 0.95, ring: 0, cam: [0, 0.35, 6.4] },
    problem: { x: -2.55, y: 0.1, z: -0.6, s: 0.9, ring: 1, cam: [0, 0.6, 6.4] },
    engine: { x: 0, y: -1.35, z: -1.2, s: 1.0, ring: 1, cam: [0, 1.4, 6.6] },
    sim: { x: 0, y: 0.08, z: 0, s: 0.92, ring: 1, cam: [0, 0.5, 6.5] },
    side: { x: 0.4, y: -3.9, z: -2, s: 2.1, ring: 0, cam: [0, 0.4, 6.4] },
    intel: { x: 0, y: 2.9, z: -3, s: 1.5, ring: 1, cam: [0, 0.2, 6.4] },
    end: { x: 0, y: -2.35, z: -0.5, s: 1.75, ring: 0, cam: [0, 0.2, 6.0] },
  };
  rig.scale.setScalar(0.0001);
  let currentView = 'intro';
  function setView(name, dur = 1.8) {
    const v = VIEWS[name]; if (!v) return;
    currentView = name;
    gsap.to(rig.position, { x: v.x, y: v.y, z: v.z, duration: dur, ease: 'power3.inOut', overwrite: 'auto' });
    gsap.to(rig.scale, { x: v.s, y: v.s, z: v.s, duration: dur, ease: 'power3.inOut', overwrite: 'auto' });
    gsap.to(ringU.uOpacity, { value: v.ring, duration: dur * 0.8, overwrite: 'auto' });
    gsap.to(camera.position, { x: v.cam[0], y: v.cam[1], z: v.cam[2], duration: dur, ease: 'power3.inOut', overwrite: 'auto' });
  }

  /** The cinematic intro. Calls cue(name) at each beat so the DOM can sync copy & sound. */
  /* Loading stage: the wordmark materialises from particles in step with real loading progress. */
  let loadingStage = false, introStarted = false;
  const formTarget = { v: 0 };
  function introLoading(p) {
    if (introStarted) return;
    if (!logo) { logo = makeLogoParticles(); scene.add(logo); }
    if (!loadingStage) {
      loadingStage = true;
      rig.scale.setScalar(0.0001); logo.visible = true;
      starU.uFade.value = 0; atmoU.uOpacity.value = 0; ringU.uOpacity.value = 0;
      logo.material.uniforms.uBurst.value = 0;
    }
    formTarget.v = p;
  }
  /** Hold-to-enter charge, 0..1: particles tremble and glow, the lens fringes, the frame pulls inward. */
  function introCharge(h) {
    if (!logo) return;
    logo.material.uniforms.uCharge.value = h;
    final.uniforms.uAberr.value = 0.0015 + h * h * 0.01;
    final.uniforms.uWarp.value = h * h * 0.22;
    camera.fov = (innerWidth < innerHeight ? 52 : 36) - h * 5; camera.updateProjectionMatrix();
  }

  function cinematic(cue = () => {}, { fromBurst = false } = {}) {
    if (!logo) { logo = makeLogoParticles(); scene.add(logo); }
    loadingStage = false; introStarted = true;
    const tl = (introTl = gsap.timeline());
    const sunStart = new THREE.Vector3(-0.15, 0.08, -1).normalize();
    earthU.uSun.value.copy(sunStart);
    rig.scale.setScalar(1.15); rig.position.set(0, 0, -6); earth.rotation.y = -Math.PI / 2 - 1.2;
    earthU.uReveal.value = 1.2; ringU.uProgress.value = 0; ringU.uOpacity.value = 0;
    atmoU.uOpacity.value = 0;
    logo.visible = true; logo.material.uniforms.uBurst.value = 0;
    if (!fromBurst) { starU.uFade.value = 0; logo.material.uniforms.uForm.value = 0; }
    const o = fromBurst ? -2.25 : 0; // the loading stage already formed the wordmark
    if (!fromBurst) tl.call(() => cue('form')).to(starU.uFade, { value: 0.5, duration: 2 }, 0).to(logo.material.uniforms.uForm, { value: 1, duration: 2.0, ease: 'power3.out' }, 0);
    tl.to(logo.material.uniforms.uCharge, { value: 0, duration: 0.4 }, 0)
      .to(final.uniforms.uAberr, { value: 0.0015, duration: 1.2 }, 0)
      .call(() => cue('burst'), null, 2.3 + o)
      .to(logo.material.uniforms.uBurst, { value: 1, duration: 1.4, ease: 'power2.in' }, 2.3 + o)
      .call(() => { warp.visible = true; }, null, 2.4 + o)
      .to(warpU.uWarp, { value: 1, duration: 0.7, ease: 'power2.in' }, 2.4 + o)
      .to(final.uniforms.uWarp, { value: 1, duration: 0.7, ease: 'power2.in' }, 2.4 + o)
      .to(camera, { fov: 62, duration: 0.8, ease: 'power2.in', onUpdate: () => camera.updateProjectionMatrix() }, 2.4 + o)
      .to(rig.position, { z: 0, duration: 1.6, ease: 'expo.out' }, 3.1 + o)
      .call(() => { logo.visible = false; lensflare.visible = true; cue('arrive'); }, null, 3.15 + o)
      .call(() => { lensflare.visible = false; }, null, 6.2 + o)
      .to(final.uniforms.uFlash, { value: 0.85, duration: 0.08 }, 3.1 + o)
      .to(final.uniforms.uFlash, { value: 0, duration: 1.0, ease: 'power2.out' }, 3.18 + o)
      .to(warpU.uWarp, { value: 0, duration: 1.0, ease: 'power3.out' }, 3.1 + o)
      .to(final.uniforms.uWarp, { value: 0, duration: 1.0, ease: 'power3.out' }, 3.1 + o)
      .to(camera, { fov: innerWidth < innerHeight ? 52 : 36, duration: 1.4, ease: 'expo.out', onUpdate: () => camera.updateProjectionMatrix() }, 3.1 + o)
      .call(() => { warp.visible = false; }, null, 4.2 + o)
      .to(starU.uFade, { value: 1, duration: 2 }, 3.2 + o)
      .to(atmoU.uOpacity, { value: 1, duration: 2.5 }, 3.4 + o)
      .call(() => cue('sunrise'), null, 3.6 + o)
      .to(earthU.uSun.value, { x: SUN_FINAL.x, y: SUN_FINAL.y, z: SUN_FINAL.z, duration: 3.6, ease: 'power2.inOut', onUpdate: () => earthU.uSun.value.normalize() }, 3.4 + o)
      .to(earth.rotation, { y: -Math.PI / 2 - 0.35, duration: 4.2, ease: 'power3.out' }, 3.2 + o)
      .to(rig.position, { x: 1.35, duration: 2.2, ease: 'power3.inOut' }, 5.0 + o)
      .call(() => cue('stripes'), null, 5.0 + o)
      .to(ringU.uOpacity, { value: 1, duration: 0.4 }, 5.0 + o)
      .to(ringU.uProgress, { value: 1, duration: 2.2, ease: 'power2.inOut' }, 5.0 + o)
      .call(() => { currentView = 'hero'; cue('done'); }, null, 7.0 + o);
    return tl;
  }
  function skipIntro() {
    introStarted = true; loadingStage = false;
    introTl?.progress(1);
    if (logo) logo.visible = false; warp.visible = false; lensflare.visible = false; warpU.uWarp.value = 0; final.uniforms.uWarp.value = 0; final.uniforms.uFlash.value = 0;
    earthU.uSun.value.copy(SUN_FINAL); starU.uFade.value = 1; atmoU.uOpacity.value = 1; ringU.uProgress.value = 1;
    camera.fov = innerWidth < innerHeight ? 52 : 36; camera.updateProjectionMatrix();
    setView('hero', 0.01);
  }

  /** Spin the planet so (lat, lon) faces the camera, then plunge toward it. Resolves at peak flash. */
  function diveTo(lat, lon) {
    return new Promise((resolve) => {
      spin = false;
      const phi = ((lon + 180) / 360) * Math.PI * 2;
      const x = -Math.cos(phi), z = Math.sin(phi);
      let a = -Math.atan2(x, z);
      const cur = earth.rotation.y;
      a = cur + ((((a - cur) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const tl = gsap.timeline({ onComplete: resolve });
      tl.to(earth.rotation, { y: a, duration: 1.1, ease: 'power3.inOut' }, 0)
        .to(tilt.rotation, { x: THREE.MathUtils.degToRad(lat), z: 0, y: 0, duration: 1.1, ease: 'power3.inOut' }, 0)
        .to(rig.position, { x: 0, y: 0, z: 0, duration: 1.0, ease: 'power3.inOut' }, 0)
        .to(rig.scale, { x: 1, y: 1, z: 1, duration: 1.0, ease: 'power3.inOut' }, 0)
        .to(camera.position, { x: 0, y: 0, z: 6, duration: 1.0, ease: 'power3.inOut' }, 0)
        .to(camera.position, { z: 1.35, duration: 0.9, ease: 'power3.in' }, 1.0)
        .to(final.uniforms.uWarp, { value: 0.9, duration: 0.9, ease: 'power3.in' }, 1.0)
        .to(final.uniforms.uFlash, { value: 1, duration: 0.25 }, 1.7);
      diving = true;
    });
  }
  function surface() {
    diving = false; spin = true;
    final.uniforms.uWarp.value = 0;
    gsap.to(final.uniforms.uFlash, { value: 0, duration: 0.9 });
    gsap.to(tilt.rotation, { z: THREE.MathUtils.degToRad(-23.4), x: 0, duration: 1.2 });
    setView(currentView, 1.4);
  }

  // climate state (smoothed)
  const target = { temp: 1.3, sea: 0.2, heat: 0.1, density: 0.4, iceSin: 0.97 };
  function setClimate({ temp, sea, co2: ppm, ice }) {
    target.temp = temp;
    if (ice != null) target.iceSin = Math.min(0.9995, 1 - Math.max(0.02, ice) / (255.1 * 0.7));
    target.sea = Math.max(0, Math.min(1.5, sea / 100));
    target.heat = Math.max(0, Math.min(1.4, (temp - 1.0) / 2.2));
    target.density = Math.max(0.03, Math.min(1, (ppm - 270) / 500));
  }
  function setStripes(T) { for (let i = 0; i < 251; i++) { const c = stripeColor(T[i] ?? 0); stripeData.set([c[0], c[1], c[2], 255], i * 4); } stripeTex.needsUpdate = true; }
  function setCursor(year) { ringU.uCursor.value = (year - 1850) / 250; }

  /** Latitude/longitude under a screen point, or null. */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    ndc.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(earth, false)[0];
    if (!hit || !hit.uv) return null;
    return { lat: hit.uv.y * 180 - 90, lon: hit.uv.x * 360 - 180 };
  }

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => { pointer.tx = (e.clientX / innerWidth) * 2 - 1; pointer.ty = (e.clientY / innerHeight) * 2 - 1; });
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h); composer.setSize(w, h); bloom.setSize(w, h);
    camera.aspect = w / h; camera.fov = w < h ? 52 : 36; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const clock = new THREE.Clock();
  let running = true, spin = true, diving = false, paused = false;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) loop(); });
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    if (paused) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = (earthU.uTime.value += dt);
    final.uniforms.uTime.value = t;
    const k = 1 - Math.exp(-dt * 3.0);
    earthU.uTemp.value += (target.temp - earthU.uTemp.value) * k;
    earthU.uSea.value += (target.sea - earthU.uSea.value) * k;
    earthU.uHeat.value += (target.heat - earthU.uHeat.value) * k;
    earthU.uIceSin.value += (target.iceSin - earthU.uIceSin.value) * k;
    co2U.uDensity.value += (target.density - co2U.uDensity.value) * k;
    atmoU.uWarmth.value = Math.max(0, Math.min(1, (earthU.uTemp.value - 1.3) / 2.5));
    if (spin) earth.rotation.y += dt * (homeLatLon ? 0.006 : 0.035); // slow drift keeps your pin in view
    if (home.visible) { const s = 1 + ((t * 0.8) % 1) * 1.6; homeRing.scale.setScalar(s); homeRing.material.opacity = 0.9 * (1 - ((t * 0.8) % 1)); }
    cloudMesh.rotation.y += dt * 0.008;
    earthU.uCloudSpin.value = cloudMesh.rotation.y;
    stars.rotation.y += dt * 0.002; milky.rotation.y = stars.rotation.y;
    ring.rotation.z += dt * 0.012;
    orbits.forEach((o) => { const a = t * o.userData.speed; o.userData.sat.position.set(Math.cos(a) * o.userData.r, Math.sin(a) * o.userData.r, 0); });
    if (logo) logo.material.uniforms.uTime.value = t;
    if (loadingStage && logo) { const u = logo.material.uniforms.uForm; u.value += (formTarget.v - u.value) * (1 - Math.exp(-dt * 2.2)); starU.uFade.value = 0.15 + u.value * 0.45; }
    sunLight.position.copy(earthU.uSun.value).multiplyScalar(400).add(rig.position);
    if (!diving) {
      pointer.x += (pointer.tx - pointer.x) * 0.04; pointer.y += (pointer.ty - pointer.y) * 0.04;
      tilt.rotation.x = pointer.y * 0.1; tilt.rotation.y = pointer.x * 0.16;
      camera.lookAt(rig.position.x * 0.35, rig.position.y * 0.18, 0);
    } else camera.lookAt(0, 0, 0);
    composer.render();
  }
  loop();

  return { setHome, homeScreen, ready, setView, setClimate, setStripes, setCursor, cinematic, introLoading, introCharge, skipIntro, diveTo, surface, pick, renderer, pause: (v) => (paused = v), hasImagery: () => earthU.uHasTex.value > 0.5 };
}

function makeLogoParticles() {
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 420;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.font = '400 330px "Instrument Serif", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Terra', 700, 230);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const pts = [];
  for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) if (data[(y * c.width + x) * 4 + 3] > 128) pts.push([x, y]);
  const N = Math.min(14000, pts.length);
  const pos = new Float32Array(N * 3), start = new Float32Array(N * 3), rnd = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const [x, y] = pts[Math.floor(Math.random() * pts.length)];
    pos.set([(x / c.width - 0.5) * 4.6, -(y / c.height - 0.5) * 1.38, 2.2 + (Math.random() - 0.5) * 0.04], i * 3);
    const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = 4 + Math.random() * 10;
    start.set([r * Math.sin(b) * Math.cos(a), r * Math.cos(b), -r * Math.sin(b) * Math.sin(a) - 4], i * 3);
    rnd.set([Math.random(), Math.random(), Math.random()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aStart', new THREE.BufferAttribute(start, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 3));
  const p = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { uForm: { value: 0 }, uBurst: { value: 0 }, uTime: { value: 0 }, uCharge: { value: 0 } }, vertexShader: logoVert, fragmentShader: logoFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false;
  return p;
}
