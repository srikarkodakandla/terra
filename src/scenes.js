/* TERRA 2100 · Secondary 3D scenes
   1. The Carbon Bathtub — CO₂ is a stock, emissions are the tap, land+ocean sinks are the drain.
   2. Sector Pillars    — today's emissions by sector, morphing into the future you build.
   Both are driven by the same climate engine as the main planet. */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

function miniScene(canvas, { fov = 35, cam = [0, 1.2, 7.5], look = [0, 0.6, 0], bloom = 0.55 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x050507, 1);
  const scene = new THREE.Scene();
  // studio lighting for physically based materials (glass, metal)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.fog = new THREE.Fog(0x050507, 12, 30);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
  camera.position.set(...cam);
  camera.lookAt(...look);
  const lookAt = new THREE.Vector3(...look);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(512, 512), bloom, 0.6, 0.6);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  let visible = false;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(canvas);
  const clock = new THREE.Clock();
  const pointer = { x: 0, y: 0 };
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  canvas.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0; });
  const tickers = [];
  (function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible) return;
    tickers.forEach((f) => f(dt, clock.elapsedTime));
    composer.render();
  })();
  const project = (v) => {
    const p = v.clone().project(camera);
    return { x: (p.x * 0.5 + 0.5) * canvas.clientWidth, y: (-p.y * 0.5 + 0.5) * canvas.clientHeight };
  };
  return { renderer, scene, camera, lookAt, tickers, pointer, project };
}

const glassVert = /* glsl */ `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const glassFrag = /* glsl */ `uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vW;
void main(){ vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.5); gl_FragColor = vec4(uColor * (0.25 + f*1.6), (0.05 + f*0.55) * uOpacity); }`;

/* ───────────────────────── 1. The Carbon Bathtub ───────────────────────── */
export function createBathtub(canvas) {
  const s = miniScene(canvas, { cam: [0, 1.5, 8.6], look: [0, 0.75, 0] });
  const { scene } = s;
  const H = 3.2, R = 1.25, base = -0.9;

  scene.add(new THREE.AmbientLight(0x8899ff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(3, 5, 4);
  scene.add(key);

  // physically based glass vessel (refraction + studio reflections) with a fresnel edge glow on top
  const vessel = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.015, R * 1.015, H, 128, 1, true),
    new THREE.MeshPhysicalMaterial({ color: 0xeef4ff, metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.12, ior: 1.5, transparent: true, opacity: 1, side: THREE.DoubleSide, envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.05 })
  );
  vessel.position.y = base + H / 2;
  scene.add(vessel);
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, H, 96, 1, true),
    new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(0.93, 0.91, 0.87) }, uOpacity: { value: 0.55 } }, vertexShader: glassVert, fragmentShader: glassFrag, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  glass.position.y = base + H / 2;
  scene.add(glass);
  // mirror floor
  const mirror = new Reflector(new THREE.CircleGeometry(6, 64), { textureWidth: 1024, textureHeight: 1024, color: 0x3a3a40 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = base - 0.02;
  scene.add(mirror);
  const veil = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshBasicMaterial({ color: 0x050507, transparent: true, opacity: 0.82 }));
  veil.rotation.x = -Math.PI / 2; veil.position.y = base - 0.01;
  scene.add(veil);
  const grid = new THREE.PolarGridHelper(6, 24, 10, 96, 0x2a2a30, 0x18181c);
  grid.position.y = base; scene.add(grid);
  const rimMat = new THREE.MeshBasicMaterial({ color: 0xede8df, transparent: true, opacity: 0.85 });
  [base, base + H].forEach((y) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 8, 128), rimMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = y; scene.add(rim);
  });

  // The CO₂ "liquid"
  const liquidMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeat: { value: 0.3 } },
    vertexShader: glassVert,
    fragmentShader: /* glsl */ `uniform float uTime; uniform float uHeat; varying vec3 vN; varying vec3 vW;
      void main(){ vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
        vec3 a = vec3(0.35,0.55,0.95); vec3 b = vec3(1.0,0.42,0.16);
        vec3 c = mix(a, b, uHeat) * (0.35 + 0.25*sin(vW.y*9.0 - uTime*1.5)) + mix(a,b,uHeat)*f*1.3;
        gl_FragColor = vec4(c, 0.55 + f*0.35); }`,
    transparent: true, depthWrite: false,
  });
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.97, 1, 96, 1, false), liquidMat);
  scene.add(liquid);
  const surface = new THREE.Mesh(new THREE.CircleGeometry(R * 0.97, 96), new THREE.MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  surface.rotation.x = -Math.PI / 2;
  scene.add(surface);

  // Tap (emissions) and drain (land + ocean sinks)
  const pipeMat = new THREE.MeshPhysicalMaterial({ color: 0x9a948a, metalness: 1, roughness: 0.22, clearcoat: 0.6 });
  const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.4, 24), pipeMat);
  tap.rotation.z = Math.PI / 2; tap.position.set(-0.9, base + H + 0.75, 0); scene.add(tap);
  const tapDown = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.35, 24), pipeMat);
  tapDown.position.set(-0.25, base + H + 0.6, 0); scene.add(tapDown);
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 24), pipeMat);
  drain.rotation.z = Math.PI / 2; drain.position.set(R + 0.75, base + 0.15, 0); scene.add(drain);

  // Particle flows
  const N = 900;
  const mkFlow = (color) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.05, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false;
    scene.add(pts);
    return { pts, phase: Float32Array.from({ length: N }, () => Math.random()), jitter: Float32Array.from({ length: N * 2 }, () => Math.random() - 0.5) };
  };
  const inflow = mkFlow(0xff5b1f);
  const outflow = mkFlow(0xa8e6ff);

  // Level markers
  const markerGroup = new THREE.Group();
  scene.add(markerGroup);
  const ppmToY = (ppm) => base + ((ppm - 250) / (620 - 250)) * H;
  const markers = [280, 350, 425].map((ppm) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 1.01, 0.006, 6, 128), new THREE.MeshBasicMaterial({ color: ppm === 425 ? 0xff7a3d : 0x8899cc, transparent: true, opacity: 0.6 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = ppmToY(ppm);
    markerGroup.add(ring);
    return { ppm, pos: new THREE.Vector3(R + 0.08, ppmToY(ppm), 0) };
  });

  const state = { ppm: 284, inflow: 2.7, outflow: 1.2, heat: 0 };
  const shown = { ppm: 284, inflow: 2.7, outflow: 1.2, heat: 0 };
  s.tickers.push((dt, t) => {
    const k = 1 - Math.exp(-dt * 4);
    for (const key of Object.keys(state)) shown[key] += (state[key] - shown[key]) * k;
    const top = ppmToY(shown.ppm);
    const h = Math.max(0.01, top - base);
    liquid.scale.y = h;
    liquid.position.y = base + h / 2;
    surface.position.y = top + 0.001;
    liquidMat.uniforms.uTime.value = t;
    liquidMat.uniforms.uHeat.value = shown.heat;

    const inRate = Math.max(0, shown.inflow) / 45; // fraction of particles active
    const outRate = Math.max(0, shown.outflow) / 45;
    const ip = inflow.pts.geometry.attributes.position.array;
    const op = outflow.pts.geometry.attributes.position.array;
    for (let i = 0; i < N; i++) {
      const on = i / N < inRate;
      let ph = (inflow.phase[i] = (inflow.phase[i] + dt * 0.55) % 1);
      const fallTop = base + H + 0.45;
      ip[i * 3] = on ? -0.25 + inflow.jitter[i * 2] * 0.12 : 999;
      ip[i * 3 + 1] = fallTop - ph * (fallTop - top);
      ip[i * 3 + 2] = inflow.jitter[i * 2 + 1] * 0.12;
      const onO = i / N < outRate;
      ph = (outflow.phase[i] = (outflow.phase[i] + dt * 0.4) % 1);
      op[i * 3] = onO ? R * 0.2 + ph * 2.2 : 999;
      op[i * 3 + 1] = base + 0.15 + outflow.jitter[i * 2] * 0.12;
      op[i * 3 + 2] = outflow.jitter[i * 2 + 1] * 0.12;
    }
    inflow.pts.geometry.attributes.position.needsUpdate = true;
    outflow.pts.geometry.attributes.position.needsUpdate = true;

    scene.rotation.y += ((s.pointer.x * 0.35) - scene.rotation.y) * 0.05;
    s.camera.position.y += ((1.5 - s.pointer.y * 0.6) - s.camera.position.y) * 0.05;
    s.camera.lookAt(s.lookAt);
  });

  return {
    set({ ppm, inflow: e, outflow: sink, temp }) {
      state.ppm = ppm; state.inflow = e; state.outflow = sink; state.heat = Math.max(0, Math.min(1, (temp - 0.6) / 2));
    },
    markers: () => markers.map((m) => ({ ppm: m.ppm, ...s.project(m.pos.clone().applyMatrix4(scene.matrixWorld)) })),
    level: () => s.project(new THREE.Vector3(-R, ppmToY(shown.ppm), 0).applyMatrix4(scene.matrixWorld)),
  };
}

/* ───────────────────────── 2. Sector Pillars ───────────────────────── */
const pillarFrag = /* glsl */ `uniform vec3 uA; uniform vec3 uB; uniform float uH; uniform float uTime; varying vec3 vN; varying vec3 vW; varying vec3 vL;
void main(){ vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
  float g = clamp(vL.y + 0.5, 0.0, 1.0);
  vec3 c = mix(uA, uB, g);
  float scan = smoothstep(0.98, 1.0, fract(vL.y * uH * 3.0 - uTime*0.6)) * 0.6;
  gl_FragColor = vec4(c*(0.45 + f*1.4) + vec3(scan), 0.82 + f*0.18); }`;
const pillarVert = /* glsl */ `varying vec3 vN; varying vec3 vW; varying vec3 vL; void main(){ vL = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;

export function createPillars(canvas, keys) {
  const s = miniScene(canvas, { fov: 30, cam: [0, 4.6, 15], look: [0, 1.4, 0] });
  const { scene } = s;
  // mirror floor under a dark veil + instrument grid
  const mirror = new Reflector(new THREE.PlaneGeometry(30, 30), { textureWidth: 1024, textureHeight: 1024, color: 0x3a3a40 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = -0.01; scene.add(mirror);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x050507, transparent: true, opacity: 0.78 }));
  veil.rotation.x = -Math.PI / 2; veil.position.y = 0.0; scene.add(veil);
  const grid = new THREE.GridHelper(14, 28, 0x3a3a42, 0x1a1a1f);
  grid.position.y = 0.002; scene.add(grid);

  // one restrained palette: bone → solar for emitters, glacier for sinks
  const palette = {
    power: ['#5a554e', '#ede8df'], transport: ['#5a554e', '#ede8df'], industry: ['#5a554e', '#ede8df'],
    buildings: ['#5a554e', '#ede8df'], land: ['#2c5a4a', '#8ef0c4'], removal: ['#2c4a5a', '#a8e6ff'],
  };
  const pillars = keys.map((k, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: new THREE.Color(palette[k][0]) }, uB: { value: new THREE.Color(palette[k][1]) }, uH: { value: 1 }, uTime: { value: 0 } },
      vertexShader: pillarVert, fragmentShader: pillarFrag, transparent: true,
    });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1, 0.72), mat);
    const off = i - (keys.length - 1) / 2;
    m.position.set(off * 1.05, 0.5, -Math.abs(off) * 0.35);
    scene.add(m);
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), new THREE.MeshBasicMaterial({ color: palette[k][1], transparent: true, opacity: 0.9 }));
    cap.rotation.x = -Math.PI / 2;
    m.add(cap);
    return { k, m, mat, cap, target: 0.01, shown: 0.01 };
  });
  const unit = 0.24; // scene units per Gt
  s.tickers.push((dt, t) => {
    const kk = 1 - Math.exp(-dt * 3.5);
    pillars.forEach((p, i) => {
      p.shown += (p.target - p.shown) * kk;
      const h = Math.max(0.02, Math.abs(p.shown) * unit);
      p.m.scale.y = h;
      p.m.position.y = p.shown >= 0 ? h / 2 : -h / 2;
      p.cap.position.y = p.shown >= 0 ? 0.501 : -0.501;
      p.mat.uniforms.uH.value = h;
      p.mat.uniforms.uTime.value = t + i;
    });
    scene.rotation.y += ((s.pointer.x * 0.25) - scene.rotation.y) * 0.05;
    s.camera.lookAt(s.lookAt);
  });
  return {
    set(values) { pillars.forEach((p) => (p.target = values[p.k] ?? 0)); },
    labels: () => pillars.map((p) => {
      const top = new THREE.Vector3(0, p.shown >= 0 ? Math.abs(p.shown) * unit + 0.25 : 0.25, 0);
      const w = p.m.position.clone(); w.y = 0; w.add(top);
      return { k: p.k, value: p.shown, ...s.project(w.applyMatrix4(scene.matrixWorld)) };
    }),
  };
}
