import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createEarth, stripeColor } from './earth.js';
import { createBathtub, createPillars } from './scenes.js';
import { simulate, narrate, LEVERS, PRESETS, DEFAULT_LEVERS, SECTORS, SECTOR_LABELS, Y0, Y1, YNOW, BUDGET_15, BUDGET_FROM } from './model.js';
import { plan, STRATEGIES } from './planner.js';
import { insights, brief } from './insights.js';
import { FACTS, SOURCE_LIST, sourceNumber, factsByTopic } from './facts.js';
import { createAnalyst } from './ai.js';
import { createExplorer } from './explorer.js';
import { createToday } from './today.js';
import { evaluate, recordWin, todays } from './challenge.js';
import { eonet } from './live.js';
import { solar } from './sun.js';
import { MISSIONS } from './missions.js';

gsap.registerPlugin(ScrollTrigger);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const START_HASH = location.hash;
const returning = Date.now() - (+localStorage.getItem('terra.seenIntro') || 0) < 7 * 864e5;
if ('serviceWorker' in navigator && import.meta.env?.PROD) addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));

/* ─────────────────────────── State ─────────────────────────── */
const state = { levers: readHash() ?? { ...DEFAULT_LEVERS }, year: Y1, result: null };
const baseline = simulate(PRESETS.current.levers);
const i25 = YNOW - Y0;

/* ─────────────────────────── Earth ─────────────────────────── */
const earth = createEarth($('#gl'), { onProgress: ({ label, state }) => ldLog(label, state) });
earth.setStripes(baseline.T);
applyClimateAt(baseline, YNOW);

/* ─────────────────────────── Dive: orbit → explorer ────────── */
const explorer = createExplorer({
  getPlace: () => today?.place || null,
  getSeaRise: () => (state.result ? Math.round(state.result.summary.sea2100) : null),
  onClose: () => { earth.pause(false); earth.surface(); lenis.start(); },
  onSetPlace: (p) => { today.setPlace(p); toast(`${p.name} is now your place`); },
});
let diving = false;
async function dive(pt, place = null, opts = {}) {
  if (diving) return;
  if (explorer.isOpen()) return opts.mission ? explorer.startMission(opts.mission) : explorer.flyTo(place || pt);
  diving = true;
  lenis.stop();
  await earth.diveTo(pt.lat, pt.lon);
  explorer.open({ lat: pt.lat, lon: pt.lon, zoom: pt.zoom ?? (place ? 10.5 : 3.2), place, missions: !place && !opts.mission, mission: opts.mission });
  earth.pause(true);
  gsap.fromTo('#xp-flash', { opacity: 1 }, { opacity: 0, duration: 1.4, ease: 'power2.out' });
  diving = false;
}
document.addEventListener('click', (e) => {
  const dm = e.target.closest('[data-launch]');
  if (dm) { e.preventDefault(); dive(today?.place || { lat: 25, lon: 15 }, null, { mission: dm.dataset.launch }); return; }
  if (e.target.closest('[data-dive]')) { e.preventDefault(); dive({ lat: 25, lon: 15 }); }
});
// Click the orbital globe in the hero to dive to that exact point
let overGlobe = null;
$('#hero').addEventListener('pointermove', (e) => { overGlobe = e.target.closest('a, button') ? null : earth.pick(e.clientX, e.clientY); });
$('#hero').addEventListener('click', (e) => { if (e.target.closest('a, button')) return; const p = earth.pick(e.clientX, e.clientY); if (p) dive(p); });

/* ─────────────────────────── Smooth scroll ─────────────────── */
const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: !reduced });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const target = $(a.getAttribute('href'));
  if (!target) return;
  e.preventDefault();
  lenis.scrollTo(target, { duration: 1.6, easing: (x) => 1 - Math.pow(1 - x, 4), offset: a.closest('sup') ? -120 : 0 });
});
$$('#lever-list, .outcomes, .copilot, .briefing, #insight-list, .chat').forEach((el) => el.setAttribute('data-lenis-prevent', ''));

/* ─────────────────────────── Sources & tooltips ────────────── */
$$('sup.src[data-fact]').forEach((sup) => {
  const n = sourceNumber(sup.dataset.fact);
  sup.innerHTML = `<a href="#src-${n}" data-tip-fact="${sup.dataset.fact}">${n}</a>`;
});
$('#source-list').innerHTML = SOURCE_LIST.map((s) => `<li id="src-${s.n}"><a href="${s.url}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join('');
const tooltip = $('#tooltip');
document.addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-tip-fact], [data-tip]');
  if (!t) return tooltip.classList.remove('show');
  if (t.dataset.tipFact) {
    const f = FACTS[t.dataset.tipFact];
    tooltip.innerHTML = `${esc(f.text)}<em>Source: ${esc(f.source)}</em>`;
  } else tooltip.innerHTML = t.dataset.tip;
  const r = t.getBoundingClientRect();
  tooltip.style.left = `${Math.min(innerWidth - 340, Math.max(10, r.left - 20))}px`;
  tooltip.style.top = `${r.bottom + 10 > innerHeight - 140 ? r.top - 130 : r.bottom + 10}px`;
  tooltip.classList.add('show');
});

/* ─────────────────────────── Split text ────────────────────── */
function splitWords(el) {
  const frag = document.createDocumentFragment();
  const wrap = (node) => {
    const w = document.createElement('span'); w.className = 'w';
    const inner = document.createElement('span'); inner.append(node); w.append(inner);
    return w;
  };
  [...el.childNodes].forEach((node) => {
    if (node.nodeType === 3) {
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) frag.append(document.createTextNode(' '));
        else frag.append(wrap(document.createTextNode(part)));
      });
    } else if (node.nodeName === 'BR') frag.append(node);
    else frag.append(wrap(node));
  });
  el.replaceChildren(frag);
  if (el.classList.contains('display-accent')) {
    el.classList.add('is-split');
    el.style.position = 'relative';
    const fit = () => {
      const w = el.clientWidth;
      $$('.w', el).forEach((word) => {
        const s = word.firstElementChild;
        s.style.setProperty('--gw', `${w}px`);
        s.style.setProperty('--gx', `${-word.offsetLeft}px`);
      });
    };
    fit();
    document.fonts?.ready.then(fit);
    addEventListener('resize', fit);
  }
}
$$('[data-split]').forEach(splitWords);

/* ─────────────────────────── Loader ────────────────────────── */
// Asset log: every line is a real loading step, shown as it resolves.
const ldSteps = new Map();
let ldDone = 0;
const LD_TOTAL = 5;
function ldLog(label, s) {
  let li = ldSteps.get(label);
  if (!li) { li = document.createElement('li'); li.innerHTML = `<span>${esc(label)}</span><span class="dots"></span>`; $('#ld-log').append(li); ldSteps.set(label, li); }
  li.dataset.s = s === 'loading' ? '…' : s === 'ok' ? 'OK' : 'FALLBACK';
  li.className = s;
  if (s !== 'loading') ldDone++;
}
// Loading stage: real progress drives the particle wordmark, the counter and a 175-year hindcast readout.
const ldShown = { v: 0 };
gsap.ticker.add(() => {
  const el = $('#ld-pct'); if (!el) return;
  ldShown.v += ((ldDone / LD_TOTAL) * 100 - ldShown.v) * 0.06;
  const p = ldShown.v / 100;
  el.textContent = String(Math.round(ldShown.v)).padStart(3, '0');
  const y = Math.round(Y0 + p * (YNOW - Y0));
  $('#ld-year').textContent = y;
  $('#ld-ppm').textContent = Math.round(baseline.co2[y - Y0]);
  $('#ld-temp').textContent = `${baseline.T[y - Y0] >= 0 ? '+' : ''}${baseline.T[y - Y0].toFixed(2)}`;
  $('#ld-year').style.color = `rgb(${stripeColor(baseline.T[y - Y0]).join(',')})`;
  earth.introLoading(p);
});
function utcClock() {
  const d = new Date(), s = `UTC ${d.toISOString().slice(11, 19)} · ${d.toISOString().slice(0, 10)}`;
  $('#ld-clock') && ($('#ld-clock').textContent = s);
  $('#hero-utc').textContent = s;
  if ($('#ld-sun')) {
    const sv = solar(d);
    $('#ld-sun').textContent = `Sun overhead · ${Math.abs(sv.subLat).toFixed(2)}°${sv.subLat >= 0 ? 'N' : 'S'} ${Math.abs(sv.subLon).toFixed(2)}°${sv.subLon >= 0 ? 'E' : 'W'}`;
  }
}
setInterval(utcClock, 1000); utcClock();

async function boot() {
  ldLog('Climate engine · calibrated against 21 targets', 'ok');
  ldLog('Typefaces · Instrument Serif · Geist', 'loading');
  const fonts = Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2500))]).then(() => ldLog('Typefaces · Instrument Serif · Geist', 'ok'));
  await Promise.all([fonts, earth.ready]);
  await new Promise((r) => setTimeout(r, 600)); // let the wordmark finish forming
  const loader = $('#loader');
  loader.classList.add('ready');
  $('#ld-status').textContent = 'Planet acquired';
  $('#hold-label').textContent = 'Press and hold anywhere';

  // returning daily visitors get a short, direct entry; first-timers get the full cinematic
  const seen = +localStorage.getItem('terra.seenIntro') || 0;
  const fast = new URLSearchParams(location.search).has('skip') || Date.now() - seen < 7 * 864e5;

  let entered = false, charge = { v: 0 }, chargeTween = null;
  const start = (e) => {
    if (entered || chargeTween?.isActive()) return;
    if (e?.target?.closest?.('a, button')) return;
    loader.classList.add('charging');
    $('#hold-label').textContent = 'Charging the warp';
    chargeTween = gsap.to(charge, { v: 1, duration: fast ? 0.6 : 1.3, ease: 'power1.in', onUpdate: () => { earth.introCharge(charge.v); $('#ld-hold-fill').style.width = `${charge.v * 100}%`; }, onComplete: enter });
  };
  const cancel = () => {
    if (entered || !chargeTween) return;
    chargeTween.kill(); chargeTween = null;
    loader.classList.remove('charging');
    $('#hold-label').textContent = 'Press and hold anywhere';
    gsap.to(charge, { v: 0, duration: 0.5, ease: 'power3.out', onUpdate: () => { earth.introCharge(charge.v); $('#ld-hold-fill').style.width = `${charge.v * 100}%`; } });
  };
  loader.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => loader.addEventListener(ev, cancel));
  addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && $('#loader')) { e.preventDefault(); start(); } });
  addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') cancel(); });
  if (new URLSearchParams(location.search).has('skip')) enter(true);

  function enter(instant = false) {
    if (entered) return;
    entered = true;
    gsap.to('#loader', { opacity: 0, duration: instant ? 0.3 : 0.7, ease: 'power2.inOut', onComplete: () => $('#loader')?.remove() });
    if (reduced || instant) { earth.skipIntro(); return finishIntro(); }
    $('#skip').hidden = false;
    const copy = $('#intro-copy');
    const say = (html, sub, dur = 2.2) => {
      copy.innerHTML = `<div class="ic-line" style="margin-top:58vh">${html}<span class="ic-sub">${sub}</span></div>`;
      gsap.fromTo('.ic-line', { opacity: 0, y: 16, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, ease: 'expo.out' });
      gsap.to('.ic-line', { opacity: 0, duration: 0.6, delay: dur });
    };
    const tl = earth.cinematic((cue) => {
      if (cue === 'arrive') say('This is home, <em>seen from orbit.</em>', 'NASA Blue Marble · VIIRS Black Marble · Natural Earth', 1.4);
      if (cue === 'stripes') {
        copy.innerHTML = '<div style="text-align:left;position:absolute;left:clamp(20px,6vw,110px);top:30vh"><div class="ic-year" id="ic-year">1850</div><span class="ic-sub">175 years of warming, one stripe per year · TERRA hindcast from observed emissions</span></div>';
        const y = { v: Y0 };
        gsap.to('#ic-year', { opacity: 1, duration: 0.4 });
        gsap.to(y, { v: YNOW, duration: 2.0, ease: 'power2.inOut', onUpdate: () => { const el = $('#ic-year'); if (el) { el.textContent = Math.round(y.v); el.style.color = `rgb(${stripeColor(baseline.T[Math.round(y.v) - Y0]).join(',')})`; } } });
      }
      if (cue === 'done') finishIntro();
    }, { fromBurst: true });
    if (fast) tl.timeScale(1.6); // returning visitors: same journey, faster
    $('#skip').addEventListener('click', () => { earth.skipIntro(); finishIntro(); }, { once: true });
  }
}
let introFinished = false;
function finishIntro() {
  if (introFinished) return;
  introFinished = true;
  localStorage.setItem('terra.seenIntro', String(Date.now()));
  if (reduced) earth.skipIntro();
  $('#skip').hidden = true;
  gsap.to('#intro-copy', { opacity: 0, duration: 0.6, onComplete: () => ($('#intro-copy').innerHTML = '') });
  document.body.classList.remove('is-loading');
  lenis.start();
  ScrollTrigger.refresh();
  const h = gsap.timeline();
  h.to('#hero .w > span', { y: 0, duration: 1.4, stagger: 0.06, ease: 'expo.out' })
    .to('#hero .reveal', { opacity: 1, y: 0, duration: 1.1, stagger: 0.08, ease: 'expo.out' }, 0.3)
    .from('.nav', { y: -30, opacity: 0, duration: 1, ease: 'expo.out' }, 0.1);
  // daily use: returning visitors (and the installed app) land straight on their briefing
  const params = new URLSearchParams(location.search);
  if (params.has('explore')) setTimeout(() => dive(today.place || { lat: 25, lon: 15 }, today.place), 400);
  else if (START_HASH === '#today' || (returning && today.place)) setTimeout(() => lenis.scrollTo('#today', { duration: 1.8, offset: -20 }), 500);
  // where are you? refresh silently if already allowed, otherwise ask once, clearly
  setTimeout(() => today.offerLocation(), 1400);
}

/* ─────────────────────────── Scroll choreography ───────────── */
// One tracker decides which section owns the viewport centre, so fast jumps never leave a stale camera view.
let activeSection = null;
const ALT_LABELS = { hero: '00 · Orbit', today: 'T · Today', dive: '00.2 · Deep dive', problem: '01 · Problem', bathtub: '01.2 · Bathtub', impacts: '01.3 · Impacts', solutions: '02 · Solutions', engine: '03 · Engine', sim: '04 · Simulator', intel: '05 · AI', sources: '06 · Sources', end: '∞ · Choose' };
function syncActiveSection() {
  const mid = innerHeight / 2;
  const max = document.documentElement.scrollHeight - innerHeight;
  $('#alt-mark').style.top = `${Math.min(100, (scrollY / Math.max(1, max)) * 100)}%`;
  $('.nav').classList.toggle('scrolled', scrollY > 40);
  const sec = $$('.section').find((s) => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
  if (!sec || sec === activeSection) return;
  $('#alt-label').textContent = ALT_LABELS[sec.id] || '';
  activeSection = sec;
  earth.setView(sec.dataset.view);
  const id = sec.id === 'bathtub' || sec.id === 'impacts' ? 'problem' : sec.id;
  $$('.nav-links a').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${id}`));
  if (['sim', 'intel', 'end', 'sources'].includes(sec.id)) applyClimateAt(state.result, state.year);
  else applyClimateAt(baseline, YNOW);
}
lenis.on('scroll', syncActiveSection);
addEventListener('scroll', syncActiveSection, { passive: true });

$$('.section').forEach((sec) => {
  if (sec.id === 'hero') return;
  gsap.to($$('[data-split] .w > span', sec), { y: 0, rotate: 0, duration: 1.2, stagger: 0.035, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 70%' } });
  gsap.to($$('.reveal', sec), { opacity: 1, y: 0, duration: 1.1, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 62%' } });
});

// Hero & stat numbers that are derived (not hard-coded) from verified facts
const yearsLeft = FACTS.budget15.value / FACTS.emissions2025.value;
$('#tk-budget').textContent = yearsLeft.toFixed(1);
$('#stat-years').textContent = Math.round(yearsLeft);
$('#stat-rate').textContent = Math.round((FACTS.emissions2025.value * 1e9) / (365.25 * 86400) / 10) * 10 + '';
$$('[data-count]').forEach((el) => {
  const obj = { v: 0 };
  gsap.to(obj, { v: parseFloat(el.dataset.count), duration: 2.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' }, onUpdate: () => (el.textContent = obj.v.toFixed(+el.dataset.dec)) });
});

/* ─────────────────────────── Chapter: Carbon bathtub ───────── */
const tub = createBathtub($('#tub-canvas'));
let tubManual = false;
function tubAt(r, y) {
  const i = y - Y0;
  tub.set({ ppm: r.co2[i], inflow: r.emissions[i], outflow: r.sink[i], temp: r.T[i] });
  $('#tub-year').textContent = y;
  $('#tub-ppm').textContent = Math.round(r.co2[i]);
  $('#tub-in').textContent = r.emissions[i].toFixed(1);
  $('#tub-out').textContent = Math.max(0, r.sink[i]).toFixed(1);
}
tubAt(baseline, Y0);
ScrollTrigger.create({
  trigger: '#bathtub', start: 'top 75%', end: 'bottom 70%', scrub: true,
  onUpdate: (self) => {
    if (self.progress < 0.9) tubManual = false;
    if (tubManual) return;
    tubAt(baseline, Math.round(Y0 + self.progress * (YNOW - Y0)));
    $('#tub-verdict').innerHTML = self.progress > 0.98
      ? 'That is today: about <b>426 ppm</b> (NOAA, 2025), still rising about 2 ppm a year. Now pick a future.'
      : 'Keep scrolling to fill the tub from 1850 to today.';
  },
});
const tubTexts = {
  current: (r) => `The tap barely closes: still <b>${r.emissions[Y1 - Y0].toFixed(0)} Gt/yr</b> in 2100. CO₂ reaches <b>${Math.round(r.co2[Y1 - Y0])} ppm</b> and is still climbing.`,
  pledges: (r) => `Emissions fall, but the tap still outruns the drain. CO₂ reaches <b>${Math.round(r.co2[Y1 - Y0])} ppm</b> by 2100. <b>Cutting is not the same as stopping.</b>`,
  netzero: (r) => {
    let pk = 0, py = YNOW;
    for (let i = i25; i < r.co2.length; i++) if (r.co2[i] > pk) { pk = r.co2[i]; py = Y0 + i; }
    return `Net zero arrives around <b>${r.summary.netZero}</b>. The level peaks near <b>${Math.round(pk)} ppm</b> in ${py}, then the drain finally wins. Only net zero stops the rise.`;
  },
};
$$('[data-tub]').forEach((b) => b.addEventListener('click', () => {
  tubManual = true;
  $$('[data-tub]').forEach((x) => x.classList.toggle('active', x === b));
  const r = simulate(PRESETS[b.dataset.tub].levers, { withAdvice: false });
  const o = { y: YNOW };
  gsap.to(o, { y: Y1, duration: 3.2, ease: 'power2.inOut', onUpdate: () => tubAt(r, Math.round(o.y)) });
  $('#tub-verdict').innerHTML = tubTexts[b.dataset.tub](r) + ' <span class="muted">(TERRA model)</span>';
}));
(function tubLabels() {
  requestAnimationFrame(tubLabels);
  const box = $('#tub-labels');
  if (!box.isConnected || box.getBoundingClientRect().bottom < 0 || box.getBoundingClientRect().top > innerHeight) return;
  const ms = tub.markers();
  const lv = tub.level();
  box.innerHTML = ms.map((m) => `<span class="${m.ppm === 425 ? 'now' : ''}" style="left:${m.x + 6}px;top:${m.y}px">${m.ppm} ppm${m.ppm === 280 ? ' · pre-industrial' : m.ppm === 425 ? ' · 2025' : ''}</span>`).join('') +
    `<span class="level" style="left:${lv.x}px;top:${lv.y}px">${$('#tub-ppm').textContent} ▸</span>`;
})();

/* ─────────────────────────── Chapter: Sector pillars ───────── */
const PILLAR_KEYS = ['power', 'transport', 'industry', 'buildings', 'land', 'removal'];
const pillars = createPillars($('#pillar-canvas'), PILLAR_KEYS);
let pillarYear = YNOW;
function updatePillars() {
  const r = state.result;
  if (!r) return;
  const s = r.sectors[pillarYear - Y0];
  pillars.set({ ...s, removal: s.removal ?? 0 });
}
$$('[data-pillars]').forEach((b) => b.addEventListener('click', () => {
  pillarYear = +b.dataset.pillars;
  $$('[data-pillars]').forEach((x) => x.classList.toggle('active', x === b));
  updatePillars();
}));
(function pillarLabels() {
  requestAnimationFrame(pillarLabels);
  const box = $('#pillar-labels');
  const r = box.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) return;
  box.innerHTML = pillars.labels().map((p) => `<span style="left:${p.x}px;top:${p.y}px">${p.k === 'removal' ? 'Removal' : SECTOR_LABELS[p.k]}<b>${p.value.toFixed(1)}</b></span>`).join('');
})();

/* ─────────────────────────── Engine facts ──────────────────── */
(function engineFacts() {
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) simulate(state.levers);
  $('#perf-ms').textContent = ((performance.now() - t0) / 20).toFixed(1);
  const at = (arr, y) => arr[y - Y0];
  const rows = [
    ['CO₂ 1959 · Mauna Loa', 'co2_1959', 316.0, at(baseline.co2, 1959), 'ppm', 0],
    ['CO₂ 2025 · global mean', 'co2_2025', 425.6, at(baseline.co2, 2025), 'ppm', 0],
    ['Human-induced warming 2025', 'warming2025', 1.37, at(baseline.T, 2025), '°C', 2],
    ['Sea level rise 1901 → 2018', 'seaLevel', 20, at(baseline.sea, 2018) - at(baseline.sea, 1901), 'cm', 0],
    ['Sea level rise 1993 → 2025', 'seaLevel', 10.2, at(baseline.sea, 2025) - at(baseline.sea, 1993), 'cm', 1],
    ['Arctic Sept. sea ice 2025', 'arcticIce2025', 4.6, at(baseline.ice, 2025), 'M km²', 2],
  ];
  $('#validate-table tbody').innerHTML = rows.map(([q, key, o, m, u, d]) => {
    const err = ((m - o) / o) * 100;
    const tone = Math.abs(err) < 5 ? 'var(--good)' : Math.abs(err) < 10 ? 'var(--warn)' : 'var(--red)';
    return `<tr><td>${q} <sup class="src"><a href="#src-${sourceNumber(key)}" data-tip-fact="${key}">${sourceNumber(key)}</a></sup></td><td>${o.toFixed(d)} ${u}</td><td>${m.toFixed(d)} ${u}</td><td style="color:${tone}">${err >= 0 ? '+' : ''}${err.toFixed(1)}%</td></tr>`;
  }).join('');
  const prow = [['current', 'Current policies', '≈2.7 °C · CAT 2026'], ['targets', '2030/35 targets met', '≈2.6 °C · CAT 2026'], ['pledges', 'All pledges incl. net-zero', '≈2.1 °C · CAT 2026'], ['netzero', '1.5 °C pathway', '< 1.5 °C by 2100 · IPCC AR6 C1']];
  $('#pathway-table tbody').innerHTML = prow.map(([k, n, pub]) => `<tr><td>${n}</td><td>${pub}</td><td>+${simulate(PRESETS[k].levers, { withAdvice: false }).summary.t2100.toFixed(2)} °C</td></tr>`).join('');
})();

/* ─────────────────────────── Simulator UI ──────────────────── */
$('#lever-list').innerHTML = LEVERS.map((l) => `
  <div class="lever" data-id="${l.id}">
    <div class="lever-top"><span class="lever-icon">${l.icon}</span><span class="lever-name">${l.name}</span><span class="lever-val" id="lv-${l.id}"></span></div>
    <p class="lever-desc">${l.desc} <span class="lever-ms mono" id="ms-${l.id}"></span></p>
    <input type="range" min="${l.min}" max="${l.max}" step="${l.step}" value="${state.levers[l.id]}" aria-label="${l.name}" />
  </div>`).join('');

const fmtLever = (l, v) => (l.unit === '$/t' ? `$${v}/t` : l.unit === 'Gt/yr' ? `${(+v).toFixed(1)} Gt` : `${Math.round(v)}%`);
function syncLeverUI() {
  LEVERS.forEach((l) => {
    const row = $(`.lever[data-id="${l.id}"]`);
    const input = $('input', row);
    const v = state.levers[l.id];
    input.value = v;
    input.style.setProperty('--p', `${((v - l.min) / (l.max - l.min)) * 100}%`);
    $(`#lv-${l.id}`).textContent = fmtLever(l, v);
  });
  const match = Object.entries(PRESETS).find(([, p]) => LEVERS.every((l) => Math.abs(p.levers[l.id] - state.levers[l.id]) < 0.01));
  $$('[data-preset]').forEach((b) => b.classList.toggle('active', match?.[0] === b.dataset.preset));
}
$$('.lever input').forEach((input) => input.addEventListener('input', () => {
  state.levers[input.closest('.lever').dataset.id] = parseFloat(input.value);
  schedule();
}));
function tweenLevers(to, duration = 1.1) {
  const proxy = { ...state.levers };
  return gsap.to(proxy, {
    ...Object.fromEntries(LEVERS.map((l) => [l.id, to[l.id] ?? state.levers[l.id]])), duration, ease: 'power3.inOut',
    onUpdate: () => { LEVERS.forEach((l) => (state.levers[l.id] = Math.round(proxy[l.id] / l.step) * l.step)); schedule(); },
  });
}
$$('[data-preset]').forEach((b) => b.addEventListener('click', () => tweenLevers(PRESETS[b.dataset.preset].levers)));

let pending = false;
function schedule() {
  syncLeverUI();
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; recompute(); });
}

const TONE = { good: '#8ef0c4', ok: '#c9f08e', warn: '#ffb547', bad: '#ff4b3e' };
// The interface accent follows the simulated 2100: glacier → bone → solar → deep red.
const HEAT_STOPS = [[1.2, [168, 230, 255]], [1.6, [237, 232, 223]], [2.1, [255, 140, 76]], [2.7, [255, 91, 31]], [3.5, [255, 43, 31]]];
function heatColor(t) {
  if (t <= HEAT_STOPS[0][0]) return HEAT_STOPS[0][1];
  for (let i = 1; i < HEAT_STOPS.length; i++) if (t <= HEAT_STOPS[i][0]) { const [a, ca] = HEAT_STOPS[i - 1], [b, cb] = HEAT_STOPS[i], k = (t - a) / (b - a); return ca.map((v, j) => Math.round(v + (cb[j] - v) * k)); }
  return HEAT_STOPS.at(-1)[1];
}
let activeChallenge = null;
function renderChallengeBar(r) {
  const bar = $('#challenge-bar');
  if (!activeChallenge) { bar.hidden = true; return; }
  const ev = evaluate(activeChallenge, r);
  bar.hidden = false;
  bar.classList.toggle('won', ev.won);
  bar.innerHTML = `<span>Daily Steer</span><b>${activeChallenge.title}</b>${ev.results.map((x) => `<span style="color:${x.ok ? 'var(--good)' : 'var(--ink-3)'}">${x.ok ? '◆' : '◇'} ${x.label}</span>`).join('')}<span>Effort ${ev.effort.toFixed(2)}</span><span class="st">${ev.won ? 'Solved ✓' : 'Not yet'}</span><button class="chip" data-quit-ch>Quit</button>`;
  if (ev.won && !activeChallenge.wonAt) {
    activeChallenge.wonAt = ev.effort;
    const p = recordWin(activeChallenge, ev.effort);
    toast(`Daily Steer solved · effort ${ev.effort.toFixed(2)} · streak ${p.streak}`);
    today.renderChallenge();
  } else if (ev.won && ev.effort < activeChallenge.wonAt - 0.01) { activeChallenge.wonAt = ev.effort; recordWin(activeChallenge, ev.effort); today.renderChallenge(); }
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-quit-ch]')) { activeChallenge = null; renderChallengeBar(); } });
function startChallenge(ch) {
  activeChallenge = { ...ch };
  tweenLevers(PRESETS.current.levers, 0.8);
  lenis.scrollTo('#sim', { duration: 1.6 });
  toast('Daily Steer · start from current policies');
}
let insightTimer = null;
function recompute() {
  const r = (state.result = simulate(state.levers));
  const s = r.summary;
  document.documentElement.style.setProperty('--heat', `rgb(${heatColor(s.t2100).join(',')})`);
  renderChallengeBar(r);
  $('.verdict').style.setProperty('--grade-bg', TONE[s.grade.tone]);
  $('#v-grade').textContent = s.grade.letter;
  $('#v-label').textContent = `2100 · ${s.grade.label}`;
  $('#health').textContent = `Earth health ${s.health}/100`;
  $('#briefing').innerHTML = narrate(r).map((l) => `<p>${l}</p>`).join('') + '<p class="muted mono" style="font-size:10px">TERRA model projection · not a forecast</p>';

  const top = r.advice.filter((a) => a.delta > 0.002).slice(0, 4);
  $('#copilot-list').innerHTML = top.length
    ? top.map((a, i) => {
        const lv = LEVERS.find((l) => l.id === a.id);
        return `<div class="copilot-item"><span class="rank">0${i + 1}</span><span class="what">${a.icon} ${a.name}<small>${fmtLever(lv, a.from)} → ${fmtLever(lv, a.to)}</small></span><span class="gain">−${a.delta.toFixed(2)}°</span><button data-apply="${a.id}" data-to="${a.to}" data-cursor="Apply">Apply</button></div>`;
      }).join('')
    : `<p class="muted" style="font-size:12.5px">Every lever is at maximum. This is the most hopeful future this model knows.</p>`;

  const stops = [];
  for (let i = 0; i < r.T.length; i += 5) stops.push(`rgb(${stripeColor(r.T[i]).join(',')}) ${((i / (r.T.length - 1)) * 100).toFixed(2)}%`);
  $('.scrub').style.setProperty('--stripes', `linear-gradient(90deg, ${stops.join(',')})`);
  earth.setStripes(r.T);
  charts.target(r);
  updateYear(state.year, false);
  updatePillars();
  writeHash();
  clearTimeout(insightTimer);
  insightTimer = setTimeout(renderInsights, 220);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-apply]');
  if (b) tweenLevers({ ...state.levers, [b.dataset.apply]: parseFloat(b.dataset.to) }, 0.8);
});

/* Year scrubber & playback */
const yearInput = $('#year');
function updateYear(y, fromUser = true) {
  state.year = y;
  const r = state.result;
  if (!r) return;
  const i = y - Y0;
  yearInput.value = y;
  $('#year-big').textContent = y;
  $('#year-readout').textContent = y <= YNOW ? `${y} · driven by observed emissions` : `${y} · projected`;
  $('#v-temp').textContent = `${r.T[i] >= 0 ? '+' : ''}${r.T[i].toFixed(1)}`;
  $('#v-range').textContent = y > YNOW ? `${y} · likely ${r.Tlow[i].toFixed(1)} – ${r.Thigh[i].toFixed(1)} °C` : `${y} · hindcast`;
  $('#c-temp-val').textContent = `${r.T[i].toFixed(2)} °C`;
  $('#c-em-val').textContent = `${r.emissions[i].toFixed(1)} Gt/yr`;
  renderImpacts(r, i);
  earth.setCursor(y);
  charts.cursor = y;
  if (fromUser || $('#sim').getBoundingClientRect().top < innerHeight * 0.5) applyClimateAt(r, y);
}
yearInput.addEventListener('input', () => { stopPlay(); updateYear(+yearInput.value); });
let playTween = null;
function stopPlay() { playTween?.kill(); playTween = null; $('#play').classList.remove('is-playing'); }
$('#play').addEventListener('click', () => {
  if (playTween) return stopPlay();
  const o = { y: state.year >= Y1 ? Y0 : state.year };
  $('#play').classList.add('is-playing');
  playTween = gsap.to(o, { y: Y1, duration: ((Y1 - o.y) / 250) * 10, ease: 'none', onUpdate: () => updateYear(Math.round(o.y)), onComplete: stopPlay });
});

function renderImpacts(r, i) {
  const cum = r.cumulative[i];
  const extrap = r.T[i] > 2.7;
  const items = [
    ['Sea level rise', `${Math.round(r.sea[i])}`, 'cm vs 1900', r.sea[i] / 110, 'Global mean. Local rise differs.'],
    ['Arctic Sept. ice', r.ice[i].toFixed(1), 'M km²', r.ice[i] / 7.6, 'Below 1 M km² counts as ice-free.'],
    ['Coral cover left', `${Math.round(r.coral[i])}`, '% of pre-ind.', r.coral[i] / 100, 'Fitted to IPCC SR1.5: 70–90% loss at 1.5 °C, >99% at 2 °C.'],
    ['Outside climate niche', r.heat[i].toFixed(1) + (extrap ? '*' : ''), 'bn people', r.heat[i] / 4, extrap ? '*Extrapolated above 2.7 °C, beyond the published study range (Lenton 2023).' : 'After Lenton et al. 2023: 9% today, 22–39% at 2.7 °C.'],
    ['CO₂ in air', `${Math.round(r.co2[i])}`, 'ppm', (r.co2[i] - 280) / 420, 'Pre-industrial ≈ 280 ppm.'],
    ['1.5 °C budget used', `${Math.max(0, Math.round((cum / BUDGET_15) * 100))}`, `% · from ${BUDGET_FROM}`, cum / BUDGET_15, `${BUDGET_15} Gt CO₂ from ${BUDGET_FROM} (IGCC 2025).`],
  ];
  $('#impacts').innerHTML = items.map(([label, v, unit, p, tip]) => `<div class="impact" data-tip="${esc(tip)}"><label>${label}</label><b>${v} <small>${unit}</small></b><div class="bar"><i style="width:${Math.max(0, Math.min(1, p)) * 100}%"></i></div></div>`).join('');
}
function applyClimateAt(r, y) {
  if (!r) return;
  const i = y - Y0;
  earth.setClimate({ temp: r.T[i], sea: r.sea[i], co2: r.co2[i], ice: r.ice[i] });
}

/* ─────────────────────────── Charts ────────────────────────── */
const charts = (() => {
  const n = Y1 - Y0 + 1;
  const disp = { T: new Float64Array(n), lo: new Float64Array(n), hi: new Float64Array(n), E: new Float64Array(n) };
  const tgt = { T: null, lo: null, hi: null, E: null };
  let first = true;
  const api = { cursor: Y1, target(r) {
    tgt.T = r.T; tgt.lo = r.Tlow; tgt.hi = r.Thigh; tgt.E = r.emissions;
    if (first) { disp.T.set(r.T); disp.lo.set(r.Tlow); disp.hi.set(r.Thigh); disp.E.set(r.emissions); first = false; }
  } };
  const setup = (c) => {
    const dpr = Math.min(devicePixelRatio, 2);
    const w = c.clientWidth, h = c.clientHeight || +c.getAttribute('height');
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  };
  const X = (y, w) => 4 + ((y - Y0) / (Y1 - Y0)) * (w - 8);
  function drawTemp() {
    const { ctx, w, h } = setup($('#chart-temp'));
    const yMax = Math.max(3.2, ...disp.hi) + 0.2, yMin = -0.3;
    const Y = (v) => 8 + (1 - (v - yMin) / (yMax - yMin)) * (h - 22);
    ctx.font = '9.5px JetBrains Mono';
    [0, 1, 2, 3, 4, 5].filter((v) => v < yMax).forEach((v) => { ctx.strokeStyle = 'rgba(160,180,255,0.07)'; ctx.beginPath(); ctx.moveTo(0, Y(v)); ctx.lineTo(w, Y(v)); ctx.stroke(); });
    [[1.5, '#5cf2a8'], [2.0, '#ffc65c']].forEach(([v, c]) => {
      ctx.setLineDash([3, 4]); ctx.strokeStyle = c; ctx.globalAlpha = 0.65; ctx.beginPath(); ctx.moveTo(0, Y(v)); ctx.lineTo(w, Y(v)); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.fillStyle = c; ctx.fillText(`${v.toFixed(1)}°`, 4, Y(v) - 4);
    });
    const band = ctx.createLinearGradient(X(YNOW, w), 0, w, 0);
    band.addColorStop(0, 'rgba(255,122,61,0.05)'); band.addColorStop(1, 'rgba(255,122,61,0.28)');
    ctx.fillStyle = band; ctx.beginPath();
    for (let i = i25; i < n; i++) ctx.lineTo(X(Y0 + i, w), Y(disp.hi[i]));
    for (let i = n - 1; i >= i25; i--) ctx.lineTo(X(Y0 + i, w), Y(disp.lo[i]));
    ctx.closePath(); ctx.fill();
    const grad = ctx.createLinearGradient(0, Y(0), 0, Y(3.5));
    grad.addColorStop(0, '#7cf7ff'); grad.addColorStop(0.4, '#ffffff'); grad.addColorStop(0.6, '#ff7a3d'); grad.addColorStop(1, '#ff2d55');
    ctx.strokeStyle = grad; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(255,122,61,0.6)'; ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.lineTo(X(Y0 + i, w), Y(disp.T[i]));
    ctx.stroke(); ctx.shadowBlur = 0; ctx.lineWidth = 1;
    drawNowAndCursor(ctx, w, h, (i) => Y(disp.T[i]));
  }
  function drawEm() {
    const { ctx, w, h } = setup($('#chart-em'));
    const yMax = 48, yMin = Math.min(-8, ...disp.E) - 2;
    const Y = (v) => 6 + (1 - (v - yMin) / (yMax - yMin)) * (h - 18);
    const zero = Y(0);
    const pos = ctx.createLinearGradient(0, Y(yMax), 0, zero);
    pos.addColorStop(0, 'rgba(255,122,61,0.75)'); pos.addColorStop(1, 'rgba(255,122,61,0.05)');
    const area = (fill, clipY, clipH) => {
      ctx.save(); ctx.beginPath(); ctx.rect(0, clipY, w, clipH); ctx.clip();
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(X(Y0, w), zero);
      for (let i = 0; i < n; i++) ctx.lineTo(X(Y0 + i, w), Y(disp.E[i]));
      ctx.lineTo(X(Y1, w), zero); ctx.fill(); ctx.restore();
    };
    area(pos, 0, zero);
    area('rgba(124,247,255,0.45)', zero, h - zero);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < n; i++) ctx.lineTo(X(Y0 + i, w), Y(disp.E[i]));
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(160,180,255,0.3)'; ctx.beginPath(); ctx.moveTo(0, zero); ctx.lineTo(w, zero); ctx.stroke();
    ctx.fillStyle = 'rgba(206,214,255,0.5)'; ctx.font = '9.5px JetBrains Mono'; ctx.fillText('net zero', w - 52, zero - 4);
    drawNowAndCursor(ctx, w, h, (i) => Y(disp.E[i]));
  }
  function drawNowAndCursor(ctx, w, h, yAt) {
    const xn = X(YNOW, w);
    ctx.strokeStyle = 'rgba(255,122,61,0.5)'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(xn, 0); ctx.lineTo(xn, h); ctx.stroke(); ctx.setLineDash([]);
    const xc = X(api.cursor, w), i = api.cursor - Y0;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.moveTo(xc, 0); ctx.lineTo(xc, h); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#7cf7ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(xc, yAt(i), 3.5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  let lastCursor = null, settled = false;
  (function frame() {
    requestAnimationFrame(frame);
    if (!tgt.T) return;
    let moving = false;
    for (const k of ['T', 'lo', 'hi', 'E']) {
      const d = disp[k], t = tgt[k];
      for (let i = 0; i < n; i++) { const diff = t[i] - d[i]; if (Math.abs(diff) > 1e-4) { d[i] += diff * 0.16; moving = true; } }
    }
    if (!moving && settled && lastCursor === api.cursor) return;
    settled = !moving; lastCursor = api.cursor;
    drawTemp(); drawEm();
  })();
  addEventListener('resize', () => { settled = false; lastCursor = null; });
  return api;
})();

/* ─────────────────────────── Intelligence: planner ─────────── */
let planTarget = 1.5, planStrategy = 'balanced', lastPlan = null;
$('#plan-strategy').innerHTML = Object.entries(STRATEGIES).map(([k, s]) => `<button class="chip${k === planStrategy ? ' active' : ''}" data-strategy="${k}">${s.label}</button>`).join('');
const setPlanNote = () => ($('#plan-note').textContent = STRATEGIES[planStrategy].note + ' Effort weights are value judgements, not facts.');
setPlanNote();
$('#plan-target').addEventListener('click', (e) => {
  const b = e.target.closest('[data-target]'); if (!b) return;
  planTarget = +b.dataset.target; $$('#plan-target .chip').forEach((x) => x.classList.toggle('active', x === b));
});
$('#plan-strategy').addEventListener('click', (e) => {
  const b = e.target.closest('[data-strategy]'); if (!b) return;
  planStrategy = b.dataset.strategy; $$('#plan-strategy .chip').forEach((x) => x.classList.toggle('active', x === b)); setPlanNote();
});
$('#plan-run').addEventListener('click', () => {
  const t0 = performance.now();
  const p = (lastPlan = plan({ target: planTarget, strategy: planStrategy, from: state.levers }));
  const ms = performance.now() - t0;
  const runs = p.trace.length * LEVERS.length + 2;
  const log = $('#plan-log');
  log.innerHTML = '';
  $('#plan-result').innerHTML = '';
  const lines = [`Evaluating ${LEVERS.length} levers per step · ${runs} model runs in ${ms.toFixed(0)} ms`, ...p.trace.map((s, i) => {
    const lv = LEVERS.find((l) => l.id === s.id);
    return `#${String(i + 1).padStart(2, '0')} <b>${lv.name}</b> ${fmtLever(lv, s.from)}→${fmtLever(lv, s.to)} · 2100: +${s.t2100.toFixed(2)} °C`;
  })];
  const tl = gsap.timeline();
  const stepDur = Math.min(0.08, 1.6 / lines.length);
  lines.forEach((l, i) => tl.call(() => {
    const d = document.createElement('div'); d.innerHTML = l; log.append(d);
    while (log.children.length > 9) log.firstChild.remove();
  }, null, i * stepDur));
  tl.call(() => renderPlanResult(p), null, lines.length * stepDur + 0.15);
});
function renderPlanResult(p) {
  const s = p.result.summary;
  const moves = p.steps.map((m) => {
    const lv = LEVERS.find((l) => l.id === m.id);
    const a = ((m.from - lv.min) / (lv.max - lv.min)) * 100, b = ((m.to - lv.min) / (lv.max - lv.min)) * 100;
    return `<div class="plan-move"><span>${lv.icon} ${lv.name}</span><span class="bar"><s style="width:${a}%"></s><i style="left:${a}%;width:${b - a}%"></i></span><span class="mono">${fmtLever(lv, m.from)} → ${fmtLever(lv, m.to)}</span></div>`;
  }).join('');
  $('#plan-result').innerHTML = (p.feasible
    ? `<div class="plan-summary">Reaches <b>+${s.t2100.toFixed(2)} °C</b> in 2100 (likely ${s.tLow.toFixed(1)}–${s.tHigh.toFixed(1)} °C), peaking at ${s.peakT.toFixed(2)} °C in ${s.peakYear}${s.netZero ? `, net zero in ${s.netZero}` : ''}. ${p.steps.length} levers moved.</div>`
    : `<div class="plan-summary no">Not reachable under "${STRATEGIES[p.strategy].label}" in this model. The best it finds is <b>+${s.t2100.toFixed(2)} °C</b>. Try a higher target or another strategy.</div>`) +
    (moves || '<p class="muted">You are already there. No moves needed.</p>') +
    (p.steps.length ? `<button class="btn btn-glow plan-run" id="plan-apply" data-cursor="Apply"><span>Apply plan to simulator</span><i>→</i></button>` : '');
  $('#plan-apply')?.addEventListener('click', () => { tweenLevers(p.levers, 1.4); lenis.scrollTo('#sim', { duration: 1.6 }); });
}

/* ─────────────────────────── Intelligence: insights ────────── */
function renderInsights() {
  const cards = insights(state.result);
  $('#insight-list').innerHTML = cards.map((c) => `
    <div class="insight ${c.tone}"><span class="ic">${c.icon}</span><h4>${c.title}</h4><p>${c.body}</p><div class="basis">${c.basis}</div>
    ${c.action ? `<button class="act" data-apply="${c.action.id}" data-to="${c.action.to}">${c.action.label} →</button>` : ''}</div>`).join('');
}
const briefText = () => brief(state.result, narrate(state.result));
$('#copy-brief').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(briefText()); toast('Climate brief copied. Paste it anywhere ✦'); } catch { toast('Clipboard blocked; use Download instead'); }
});
$('#download-brief').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([briefText()], { type: 'text/plain' }));
  a.download = 'terra-2100-brief.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

/* ─────────────────────────── Intelligence: Ask TERRA ───────── */
const r2 = (x) => Math.round(x * 100) / 100;
function compact(r) {
  const s = r.summary, at = (arr, y) => r2(arr[y - Y0]);
  return {
    source: 'TERRA model projection (educational model, not a forecast)',
    levers: r.levers,
    warming_2100_c: r2(s.t2100), warming_2100_likely_range_c: [r2(s.tLow), r2(s.tHigh)],
    warming_c: { 2030: at(r.T, 2030), 2050: at(r.T, 2050), 2100: at(r.T, 2100) },
    peak_warming_c: r2(s.peakT), peak_year: s.peakYear, year_crosses_1_5c: s.cross15, years_above_1_5c_this_century: s.overshootYears,
    net_co2_emissions_gt: { 2030: at(r.emissions, 2030), 2050: at(r.emissions, 2050), 2100: at(r.emissions, 2100) },
    net_zero_co2_year: s.netZero, co2_ppm_2100: Math.round(s.co2_2100),
    sea_level_rise_cm_vs_1900_in_2100: Math.round(s.sea2100), arctic_sept_ice_2100_million_km2: r2(s.ice2100), ice_free_arctic_year: s.iceFreeYear,
    coral_cover_remaining_pct_2100: Math.round(s.coral2100),
    people_outside_climate_niche_2100_billion: r2(s.heat2100), niche_value_extrapolated_beyond_study: s.nicheExtrapolated,
    budget_15c_exhausted_year: s.budgetExhausted15, budget_note: `${BUDGET_15} Gt CO2 from ${BUDGET_FROM} (IGCC 2025)`,
  };
}
const analyst = createAnalyst({
  getState: () => ({ ...compact(state.result), selected_year_on_screen: state.year }),
  runScenario: (levers, delay, start) => {
    const base = start === 'current_screen' ? state.levers : PRESETS[start].levers;
    return { ...compact(simulate({ ...base, ...levers, delay }, { withAdvice: false })), delay_years: delay, started_from: start };
  },
  applyLevers: (levers) => {
    const next = { ...state.levers, ...levers };
    tweenLevers(next, 1.2);
    return { applied: next, ...compact(simulate(next, { withAdvice: false })) };
  },
  planTarget: (target, strategy) => {
    const p = plan({ target, strategy, from: state.levers });
    return {
      target_c: target, strategy: STRATEGIES[strategy].label, strategy_note: STRATEGIES[strategy].note, feasible: p.feasible,
      moves: p.steps.map((m) => ({ lever: m.id, from: m.from, to: m.to })), resulting_levers: p.levers, outcome: compact(p.result),
    };
  },
  getFacts: (topic) => factsByTopic(topic),
});

const chat = $('#chat');
function md(text) {
  const blocks = esc(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|\s)_(.+?)_(?=\s|$|[.,])/g, '$1<em>$2</em>').split(/\n{2,}/);
  return blocks.map((b) => {
    const lines = b.split('\n');
    if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${l.replace(/^\s*[-•*]\s+/, '')}</li>`).join('')}</ul>`;
    return `<p>${lines.join('<br>')}</p>`;
  }).join('');
}
const TOOL_LABEL = { get_state: 'reading your simulator', run_scenario: 'running the model', apply_levers: 'adjusting your levers', plan_for_target: 'planning a path', get_facts: 'checking sources' };
let busy = false;
async function send(q) {
  if (busy || !q.trim()) return;
  if (!analyst.hasKey()) { $('#key-box').open = true; $('#key-input').focus(); toast('Add your Anthropic API key to ask TERRA'); return; }
  busy = true;
  chat.insertAdjacentHTML('beforeend', `<div class="msg user"><p>${esc(q)}</p></div>`);
  const bubble = document.createElement('div');
  bubble.className = 'msg bot';
  bubble.innerHTML = '<div class="tools"></div><details hidden><summary>reasoning</summary><div class="think"></div></details><div class="body typing"></div>';
  chat.append(bubble);
  const body = $('.body', bubble), tools = $('.tools', bubble), think = $('.think', bubble);
  let text = '';
  const scroll = () => (chat.scrollTop = chat.scrollHeight);
  scroll();
  try {
    await analyst.ask(q, {
      onText: (d) => { text += d; body.innerHTML = md(text); scroll(); },
      onThinking: (d) => { $('details', bubble).hidden = false; think.textContent += d; },
      onTool: (name) => { tools.insertAdjacentHTML('beforeend', `<span>⟳ ${TOOL_LABEL[name] ?? name}</span>`); scroll(); },
      onTurn: () => { if (text && !text.endsWith('\n\n')) text += '\n\n'; },
    });
  } catch (err) {
    body.insertAdjacentHTML('beforeend', `<p class="err">${esc(analyst.describeError(err))}</p>`);
  } finally {
    body.classList.remove('typing');
    if (!text && !body.querySelector('.err')) body.innerHTML = '<p class="muted">No answer returned.</p>';
    busy = false;
    scroll();
  }
}
$('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#chat-text').value; $('#chat-text').value = ''; send(v); });
$('#suggestions').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) send(b.textContent); });
function syncKeyStatus() { const on = analyst.hasKey(); $('#key-status').textContent = on ? '● connected' : '○ not set'; $('#key-status').classList.toggle('on', on); }
$('#key-save').addEventListener('click', () => { analyst.setKey($('#key-input').value); $('#key-input').value = ''; syncKeyStatus(); toast(analyst.hasKey() ? 'Key saved in this browser only' : 'No key entered'); });
$('#key-clear').addEventListener('click', () => { analyst.setKey(''); syncKeyStatus(); toast('Key removed from this browser'); });
syncKeyStatus();

/* ─────────────────────────── Share ─────────────────────────── */
function writeHash() { history.replaceState(null, '', `#f=${LEVERS.map((l) => state.levers[l.id]).join('~')}`); }
function readHash() {
  const m = location.hash.match(/#f=([\d.~]+)/);
  if (!m) return null;
  const vals = m[1].split('~').map(Number);
  if (vals.length !== LEVERS.length || vals.some(isNaN)) return null;
  return Object.fromEntries(LEVERS.map((l, i) => [l.id, Math.max(l.min, Math.min(l.max, vals[i]))]));
}
$('#share-btn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(location.href); toast('Link to this future copied ✦'); } catch { toast('Copy the address bar to share this future'); }
});
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600); }

/* ─────────────────────────── Micro-interactions ────────────── */
(function cursor() {
  const el = $('.cursor'), ring = $('.cursor-ring'), dot = $('.cursor-dot'), label = $('.cursor-label');
  let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; });
  gsap.ticker.add(() => {
    rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
    dot.style.transform = `translate(${x}px, ${y}px)`;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    label.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;
  });
  let lastHover = null;
  document.addEventListener('pointerover', (e) => {
    const t = e.target.closest('a, button, [data-cursor], summary');
    el.classList.toggle('is-hover', !!t && !t.matches('input'));
    label.textContent = t?.dataset.cursor ?? '';
    lastHover = t;
  });
  // over the orbital globe in the hero: reticle shows coordinates and invites a dive
  gsap.ticker.add(() => {
    if (!overGlobe || el.classList.contains('is-hover') && !el.dataset.globe) { if (el.dataset.globe) { el.classList.remove('is-hover'); delete el.dataset.globe; label.textContent = ''; } return; }
    el.dataset.globe = '1';
    el.classList.add('is-hover');
    label.textContent = `Dive · ${Math.abs(overGlobe.lat).toFixed(1)}°${overGlobe.lat >= 0 ? 'N' : 'S'} ${Math.abs(overGlobe.lon).toFixed(1)}°${overGlobe.lon >= 0 ? 'E' : 'W'}`;
  });
})();

/* ─────────────────────────── Deep-dive mission cards ────────── */
$('#dive-grid').innerHTML = MISSIONS.map((m, i) => `<button class="dive-card${i === 0 ? ' lead' : ''}" data-launch="${m.id}" data-cursor="Dive"><span class="dc-n"><span>M-${String(i + 1).padStart(2, '0')}</span><span>${esc(m.kicker)}</span></span><span class="dc-i">${m.icon}</span><h3>${esc(m.title)}</h3><p>${esc(m.why)}</p><span class="dc-go"><span>Launch mission</span><span>↗</span></span></button>`).join('');
$$('.dive-card').forEach((el) => el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`); }));

/* ─────────────────────────── Today & live wire ─────────────── */
const today = createToday({
  onDive: (pt, place) => dive(pt, place),
  onChallenge: (ch) => startChallenge(ch),
  onHome: (p) => { earth.setHome(p.lat, p.lon); $('#home-pin-name').textContent = p.name; },
});
// keep the "You are here" label glued to the pin on the orbital globe (hero & today only)
gsap.ticker.add(() => {
  const pin = $('#home-pin'), s = earth.homeScreen();
  const show = s && s.visible && introFinished && !explorer.isOpen() && ['hero', 'today'].includes(activeSection?.id ?? 'hero');
  pin.classList.toggle('show', !!show);
  if (s) pin.style.transform = `translate(${s.x}px, ${s.y - 9}px)`;
});
(async function wire() {
  const items = [
    ['CO₂', `${FACTS.co2_2025.value} ppm`, 'NOAA 2025'],
    ['Human-caused warming', `+${FACTS.warming2025.value} °C`, 'IGCC 2025'],
    ['Emitted 2025', `${FACTS.emissions2025.value} Gt CO₂`, 'Global Carbon Budget'],
    ['1.5 °C budget', `${FACTS.budget15.value} Gt from 2026`, 'IGCC 2025'],
    ['Arctic ice min 2025', `${FACTS.arcticIce2025.value} M km²`, 'NSIDC'],
    ['Renewables added 2025', `${FACTS.renewables2025.value} GW`, 'IRENA'],
    ['EVs', '1 in 4 new cars', 'IEA 2026'],
    ['Daily Steer', todays().title.replace(/<[^>]+>/g, ''), 'today'],
  ];
  try {
    const evs = await eonet();
    const n = (c) => evs.filter((e) => e.cat === c).length;
    items.unshift(['Live now', `${n('wildfires')} wildfires · ${n('severeStorms')} storms · ${n('volcanoes')} volcanoes`, 'NASA EONET']);
    if (evs[0]) items.splice(1, 0, ['Latest event', evs[0].title, new Date(evs[0].date).toUTCString().slice(5, 16)]);
  } catch {}
  $('#wire-track').innerHTML = items.map(([k, v, s]) => `<span><i>●</i>${esc(k)} <b>${esc(v)}</b> · ${esc(s)}</span>`).join('');
})();
$$('[data-magnetic]').forEach((el) => {
  el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.6, ease: 'power3.out' }); });
  el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' }));
});
$$('[data-tilt]').forEach((el) => {
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', `${px * 100}%`); el.style.setProperty('--my', `${py * 100}%`);
    gsap.to(el, { rotateY: (px - 0.5) * 10, rotateX: (0.5 - py) * 10, transformPerspective: 800, duration: 0.5, ease: 'power2.out' });
  });
  el.addEventListener('pointerleave', () => gsap.to(el, { rotateY: 0, rotateX: 0, duration: 0.9, ease: 'power3.out' }));
});

/* ─────────────────────────── Go ────────────────────────────── */
syncLeverUI();
recompute();
boot();
