/* ──────────────────────────────────────────────────────────────────────────
   TERRA 2100 · Climate Engine
   A compact, physically grounded Earth-system model that runs in ~1–2 ms.

   Emissions ──► Carbon cycle ──► Radiative forcing ──► Two-layer ocean ──► Impacts
     (levers)    (Joos 2013 IRF)   (Myhre 1998 log CO₂)  (Geoffroy 2013 EBM)

   Educational model, not a forecast. History (1850–2025) is driven by observed
   emissions; future pathways are calibrated so that reference scenarios land
   on published assessments (Climate Action Tracker 2026, IPCC AR6).
   Every calibration target is enforced by `npm test`.
   ────────────────────────────────────────────────────────────────────────── */

export const Y0 = 1850;
export const YNOW = 2025; // last year with observed (or GCB-projected) emissions
export const Y1 = 2100;
export const YEARS = Array.from({ length: Y1 - Y0 + 1 }, (_, i) => Y0 + i);

// Total anthropogenic CO₂ (fossil + land-use change), GtCO₂/yr — smoothed Global Carbon Budget record.
const HISTORY = [
  [1850, 2.7], [1870, 3.3], [1900, 6.0], [1920, 8.0], [1950, 11.5], [1960, 14.5],
  [1970, 19.5], [1980, 24.0], [1990, 27.5], [2000, 30.5], [2010, 37.5],
  [2015, 39.5], [2020, 39.2], [2024, 42.3], [2025, 42.2],
];

// Reference "current policies" pathway, calibrated so the model lands on CAT 2026 (≈2.7 °C in 2100).
const BASELINE = [
  [2025, 42.2], [2030, 43.0], [2040, 43.0], [2050, 42.0], [2060, 40.5],
  [2070, 39.0], [2080, 37.0], [2090, 35.0], [2100, 33.0],
];

// Net non-CO₂ forcing (CH₄, N₂O, halocarbons, ozone minus aerosol cooling), W/m² — IPCC AR6 WG1 Ch.7.
// The steep post-2000 rise reflects aerosol clean-up unmasking warming (IGCC 2025).
const NONCO2_HIST = [[1850, 0], [1900, 0.02], [1950, -0.05], [1980, -0.02], [2000, 0.18], [2025, 0.56]];

// Approximate share of today's CO₂ by sector. Anchors: power ≈13.8 Gt (IEA 2025),
// land use 4.1 Gt and total 42.2 Gt (GCB 2025). Remaining split is a model assumption.
export const SECTORS = { power: 0.33, transport: 0.2, industry: 0.29, buildings: 0.08, land: 0.1 };
export const SECTOR_LABELS = { power: 'Power', transport: 'Transport', industry: 'Industry', buildings: 'Buildings', land: 'Land use' };

// Remaining 1.5 °C budget (50%), from 1 Jan 2026 — IGCC 2025 (Forster et al. 2026).
export const BUDGET_15 = 130;
export const BUDGET_FROM = 2026;

const PPM_PER_GTC = 2.124;
const GTCO2_PER_GTC = 3.664;
const F2X = 5.35 * Math.LN2; // 3.71 W/m² per CO₂ doubling

// Joos et al. 2013 multi-model impulse response for atmospheric CO₂
const IRF = { a: [0.2173, 0.224, 0.2824, 0.2763], tau: [Infinity, 394.4, 36.54, 4.304] };
// Airborne scaling for the CO₂-fertilised land sink (calibrated to the observed CO₂ record).
const SINK = 0.72;

// Two-layer energy-balance model: Geoffroy et al. 2013 CMIP5-mean heat capacities;
// ocean heat-uptake coefficient tuned within the CMIP5 range to match observed warming.
const EBM = { C: 7.3, Cd: 106, gamma: 0.8 };

// Equilibrium climate sensitivity — IPCC AR6: best estimate 3 °C, likely range 2.5–4 °C.
export const ECS = { low: 2.5, mid: 3.0, high: 4.0 };

export const LEVERS = [
  { id: 'power', name: 'Clean power', icon: '⚡', min: 0, max: 100, step: 1, unit: '%', sector: 'power',
    desc: 'Solar, wind, storage, hydro and nuclear replace coal and gas generation.' },
  { id: 'transport', name: 'Electric mobility', icon: '◈', min: 0, max: 100, step: 1, unit: '%', sector: 'transport',
    desc: 'EVs, rail and e-freight. Only as clean as the grid that charges them.' },
  { id: 'industry', name: 'Green industry', icon: '⬢', min: 0, max: 100, step: 1, unit: '%', sector: 'industry',
    desc: 'Green steel, low-clinker cement, clean hydrogen, circular materials.' },
  { id: 'buildings', name: 'Efficient buildings', icon: '▦', min: 0, max: 100, step: 1, unit: '%', sector: 'buildings',
    desc: 'Heat pumps, deep retrofits, efficient cooling.' },
  { id: 'land', name: 'Forests & land', icon: '✦', min: 0, max: 100, step: 1, unit: '%', sector: 'land',
    desc: 'End deforestation, restore degraded land. At 100%, land becomes a 6 Gt/yr sink.' },
  { id: 'methane', name: 'Methane crackdown', icon: '◎', min: 0, max: 100, step: 1, unit: '%',
    desc: 'Fix oil & gas leaks, capture landfill gas, cut rice and livestock methane.' },
  { id: 'price', name: 'Carbon price', icon: '$', min: 0, max: 250, step: 5, unit: '$/t',
    desc: 'Puts a price on pollution. In this model it accelerates every sector lever.' },
  { id: 'removal', name: 'Carbon removal', icon: '↯', min: 0, max: 15, step: 0.5, unit: 'Gt/yr',
    desc: 'Direct air capture, BECCS, enhanced weathering, scaled up by 2100.' },
];

export const DEFAULT_LEVERS = Object.fromEntries(LEVERS.map((l) => [l.id, 0]));

// Reference presets. Targets in comments are the published assessments each is tuned to.
export const PRESETS = {
  current: { label: 'Current policies', ref: 'CAT 2026: ≈2.7 °C', levers: { ...DEFAULT_LEVERS } },
  targets: {
    label: '2030/35 targets', ref: 'CAT 2026: ≈2.6 °C',
    levers: { power: 22, transport: 18, industry: 10, buildings: 15, land: 18, methane: 15, price: 15, removal: 0 },
  },
  pledges: {
    label: 'All net-zero pledges', ref: 'CAT 2026: ≈2.1 °C',
    levers: { power: 55, transport: 50, industry: 35, buildings: 45, land: 45, methane: 45, price: 50, removal: 1.5 },
  },
  netzero: {
    label: '1.5 °C pathway', ref: 'IPCC AR6 C1: below 1.5 °C by 2100',
    levers: { power: 90, transport: 85, industry: 75, buildings: 80, land: 75, methane: 80, price: 120, removal: 5 },
  },
  moonshot: {
    label: 'Moonshot', ref: 'Upper bound of this model',
    levers: { power: 100, transport: 100, industry: 95, buildings: 100, land: 100, methane: 100, price: 250, removal: 12 },
  },
};

/* ─── helpers ─────────────────────────────────────────────────────────── */

export function interp(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i];
    if (x <= x1) {
      const [x0, y0] = table[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return table[table.length - 1][1];
}

const logistic = (t, mid, k) => 1 / (1 + Math.exp(-k * (t - mid)));

/** Fraction (0..1) of a sector transformed in year t for ambition 0..100, optionally delayed. */
export function adoption(t, ambition, speed = 1, delay = 0) {
  const te = t - delay;
  if (ambition <= 0 || te <= YNOW) return 0;
  const L = Math.min(ambition, 100) / 100;
  const mid = 2082 - 0.47 * ambition * speed; // ambition 100 → S-curve midpoint ≈ 2035
  const k = 0.11 + 0.13 * L;
  const s0 = logistic(YNOW, mid, k);
  const s = logistic(te, mid, k);
  return 0.98 * L * Math.max(0, (s - s0) / (1 - s0));
}

/** Carbon price nudges every sector lever upward (market pull) — a stylised assumption. */
function effective(levers) {
  const boost = Math.min(levers.price, 250) / 250;
  const out = {};
  for (const id of ['power', 'transport', 'industry', 'buildings', 'land', 'methane']) {
    const v = levers[id];
    out[id] = Math.min(100, v + (100 - v) * boost * 0.38);
  }
  return out;
}

// Share of people outside the human climate niche, after Lenton et al. 2023:
// ≈9% today (~1.2 °C), 22–39% (central ≈30%) at ≈2.7 °C. Beyond 2.7 °C this is extrapolated.
const NICHE = [[0, 0], [1.2, 9], [2.7, 30]];
export const NICHE_MAX_PUBLISHED_T = 2.7;
const nichePct = (T) => (T <= 2.7 ? interp(NICHE, T) : Math.min(60, 30 + (T - 2.7) * 14));
const POPULATION = [[1850, 1.26], [1900, 1.65], [1950, 2.5], [2000, 6.1], [2025, 8.2], [2050, 9.7], [2084, 10.3], [2100, 10.2]];

/* ─── core simulation ─────────────────────────────────────────────────── */

export function emissionsPath(levers) {
  const eff = effective(levers);
  const d = levers.delay || 0;
  const n = YEARS.length;
  const E = new Float64Array(n);
  const gross = new Float64Array(n);
  const methaneA = new Float64Array(n);
  const sectors = YEARS.map(() => null);

  for (let i = 0; i < n; i++) {
    const t = YEARS[i];
    if (t <= YNOW) {
      E[i] = gross[i] = interp(HISTORY, t);
      if (t === YNOW) sectors[i] = Object.fromEntries(Object.entries(SECTORS).map(([k, s]) => [k, E[i] * s]));
      continue;
    }
    const base = interp(BASELINE, t);
    const aPower = adoption(t, eff.power, 1, d);
    // Electrification only pays off fully on a clean grid.
    const aTrans = adoption(t, eff.transport, 1, d) * (0.55 + 0.45 * aPower);
    const aInd = adoption(t, eff.industry, 0.85, d) * (0.75 + 0.25 * aPower);
    const aBld = adoption(t, eff.buildings, 1, d) * (0.6 + 0.4 * aPower);
    const aLand = adoption(t, eff.land, 1.1, d);

    const s = {
      power: base * SECTORS.power * (1 - aPower),
      transport: base * SECTORS.transport * (1 - aTrans),
      industry: base * SECTORS.industry * (1 - aInd),
      buildings: base * SECTORS.buildings * (1 - aBld),
      land: base * SECTORS.land * (1 - aLand) - 6 * aLand,
      removal: -levers.removal * adoption(t, 100, 0.55, d),
    };
    sectors[i] = s;
    gross[i] = s.power + s.transport + s.industry + s.buildings + Math.max(0, s.land);
    E[i] = s.power + s.transport + s.industry + s.buildings + s.land + s.removal;
    methaneA[i] = adoption(t, eff.methane, 1.35, d);
  }
  return { E, gross, methaneA, sectors };
}

function integrate(path, ecs) {
  const { E, gross, methaneA } = path;
  const n = YEARS.length;
  const lambda = F2X / ecs;
  const pools = [0, 0, 0, 0];
  const decay = IRF.tau.map((tau) => Math.exp(-1 / tau));
  const C0 = 284;

  const co2 = new Float64Array(n);
  const forcing = new Float64Array(n);
  const T = new Float64Array(n);
  const sea = new Float64Array(n);
  const sink = new Float64Array(n); // GtCO₂/yr absorbed by land + ocean
  let Ts = 0, Td = 0, S = 0, prevC = C0;

  for (let i = 0; i < n; i++) {
    const t = YEARS[i];
    const gtc = (E[i] / GTCO2_PER_GTC) * SINK * (1 + 0.08 * Math.max(0, Ts));
    for (let p = 0; p < 4; p++) pools[p] = pools[p] * decay[p] + IRF.a[p] * gtc;
    const C = Math.max(250, C0 + (pools[0] + pools[1] + pools[2] + pools[3]) / PPM_PER_GTC);
    co2[i] = C;
    sink[i] = E[i] - (C - prevC) * PPM_PER_GTC * GTCO2_PER_GTC;
    prevC = C;

    const fCO2 = 5.35 * Math.log(C / C0);
    // Future non-CO₂: aerosols fade with fossil use, unabated CH₄/N₂O keep climbing (≈ SSP2-4.5)
    const fOther = t <= YNOW
      ? interp(NONCO2_HIST, t)
      : 0.22 + 0.0082 * gross[i] + 0.0055 * (t - YNOW) * (1 - methaneA[i]) - 0.3 * methaneA[i];
    const F = fCO2 + fOther;
    forcing[i] = F;

    const dTs = (F - lambda * Ts - EBM.gamma * (Ts - Td)) / EBM.C;
    const dTd = (EBM.gamma * (Ts - Td)) / EBM.Cd;
    Ts += dTs;
    Td += dTd;
    T[i] = Ts;

    // Semi-empirical sea level (Rahmstorf 2007 form, recalibrated) + ice-sheet acceleration, mm/yr
    S += 2.2 * (Ts + 0.3) + 0.8 * Math.max(0, Ts - 1.2) ** 2;
    sea[i] = S;
  }
  const s1900 = sea[1900 - Y0];
  for (let i = 0; i < n; i++) sea[i] = (sea[i] - s1900) / 10; // cm vs 1900
  return { co2, forcing, T, sea, sink };
}

/**
 * Simulate a lever configuration.
 * opts.withAdvice — run the 8-lever marginal analysis (Copilot)
 * opts.ensemble   — also run low/high climate sensitivity (default true)
 */
export function simulate(levers = DEFAULT_LEVERS, { withAdvice = true, ensemble = true } = {}) {
  const L = { ...DEFAULT_LEVERS, delay: 0, ...levers };
  const path = emissionsPath(L);
  const mid = integrate(path, ECS.mid);
  const low = ensemble ? integrate(path, ECS.low) : mid;
  const high = ensemble ? integrate(path, ECS.high) : mid;
  const n = YEARS.length;
  const T = mid.T;

  const ice = new Float64Array(n);
  const coral = new Float64Array(n);
  const heat = new Float64Array(n);
  const cumulative = new Float64Array(n);
  let cum = 0;
  for (let i = 0; i < n; i++) {
    ice[i] = Math.min(7.6, Math.max(0, 9.0 - 3.25 * T[i])); // fit to NSIDC September minima
    coral[i] = 100 / (1 + Math.exp((T[i] - 1.35) * 7.2)); // ≈70–90% loss at 1.5 °C, >99% at 2 °C (IPCC SR1.5)
    heat[i] = (nichePct(T[i]) / 100) * interp(POPULATION, YEARS[i]);
    if (YEARS[i] >= BUDGET_FROM) cum += path.E[i];
    cumulative[i] = cum;
  }

  const first = (pred) => { for (let i = 0; i < n; i++) if (pred(i)) return YEARS[i]; return null; };
  const iNow = YNOW - Y0;
  const last = n - 1;
  let peakT = -Infinity, peakYear = YNOW;
  for (let i = iNow; i < n; i++) if (T[i] > peakT) { peakT = T[i]; peakYear = YEARS[i]; }
  let overshoot = 0;
  for (let i = iNow; i < n; i++) if (T[i] >= 1.5) overshoot++;

  const t2100 = T[last];
  const result = {
    years: YEARS,
    levers: L,
    emissions: path.E,
    sectors: path.sectors,
    co2: mid.co2,
    sink: mid.sink,
    forcing: mid.forcing,
    T, Tlow: low.T, Thigh: high.T,
    sea: mid.sea,
    ice, coral, heat, cumulative,
    summary: {
      t2100,
      tLow: low.T[last],
      tHigh: high.T[last],
      peakT, peakYear,
      overshootYears: overshoot,
      cross15: first((i) => T[i] >= 1.5),
      cross20: first((i) => T[i] >= 2.0),
      netZero: first((i) => i > iNow && path.E[i] <= 0),
      co2_2100: mid.co2[last],
      sea2100: mid.sea[last],
      ice2100: ice[last],
      iceFreeYear: first((i) => ice[i] < 1),
      coral2100: coral[last],
      heat2100: heat[last],
      nicheExtrapolated: t2100 > NICHE_MAX_PUBLISHED_T,
      emissions2050: path.E[2050 - Y0],
      budgetUsed2100: cumulative[last],
      budgetExhausted15: first((i) => cumulative[i] > BUDGET_15),
      grade: grade(t2100),
      health: Math.round(Math.max(0, Math.min(100, 100 - ((t2100 - 1.1) / 3.0) * 100))),
    },
  };
  if (withAdvice) result.advice = advise(L, t2100);
  return result;
}

export function grade(t) {
  if (t < 1.5) return { letter: 'A+', label: 'Paris-aligned', tone: 'good' };
  if (t < 1.7) return { letter: 'A', label: 'Near 1.5 °C', tone: 'good' };
  if (t < 2.0) return { letter: 'B', label: 'Well below 2 °C', tone: 'ok' };
  if (t < 2.4) return { letter: 'C', label: 'Dangerous', tone: 'warn' };
  if (t < 2.8) return { letter: 'D', label: 'Severe', tone: 'bad' };
  if (t < 3.5) return { letter: 'E', label: 'Catastrophic', tone: 'bad' };
  return { letter: 'F', label: 'Extreme', tone: 'bad' };
}

/** Copilot: marginal-impact analysis — quarter-range nudge per lever, ranked by °C avoided in 2100. */
export function advise(levers, baseT) {
  const out = [];
  for (const lv of LEVERS) {
    const cur = levers[lv.id];
    if (cur >= lv.max) continue;
    const next = Math.min(lv.max, cur + (lv.max - lv.min) * 0.25);
    const r = simulate({ ...levers, [lv.id]: next }, { withAdvice: false, ensemble: false });
    out.push({ id: lv.id, name: lv.name, icon: lv.icon, from: cur, to: next, delta: baseT - r.summary.t2100, unit: lv.unit });
  }
  return out.sort((a, b) => b.delta - a.delta);
}

/** Year each sector first falls below 50% and 10% of its 2025 level under these levers. */
export function milestones(res) {
  const i0 = YNOW - Y0;
  const base = res.sectors[i0];
  const out = {};
  for (const k of Object.keys(SECTORS)) {
    let half = null, ninety = null;
    for (let i = i0 + 1; i < res.years.length; i++) {
      const v = res.sectors[i][k];
      if (half === null && v <= base[k] * 0.5) half = res.years[i];
      if (ninety === null && v <= base[k] * 0.1) { ninety = res.years[i]; break; }
    }
    out[k] = { half, ninety, v2050: res.sectors[2050 - Y0][k], v2025: base[k] };
  }
  return out;
}

/** Plain-language briefing generated from the simulated world. */
export function narrate(res) {
  const s = res.summary;
  const f = (x, d = 1) => x.toFixed(d);
  const lines = [];
  lines.push(
    `By 2100 the model settles at <b>+${f(s.t2100)} °C</b> (likely ${f(s.tLow)}–${f(s.tHigh)} °C across IPCC's sensitivity range), ` +
      `with CO₂ at <b>${Math.round(s.co2_2100)} ppm</b>.`
  );
  if (s.cross15) lines.push(`Warming passes 1.5 °C in <b>${s.cross15}</b>${s.overshootYears ? ` and stays above it for <b>${s.overshootYears} years</b> of this century` : ''}.`);
  else lines.push(`Warming <b>never passes 1.5 °C</b> in this run.`);
  if (s.netZero) lines.push(`Net-zero CO₂ arrives in <b>${s.netZero}</b>; warming peaks at ${f(s.peakT)} °C in ${s.peakYear}.`);
  else lines.push(`Emissions <b>never reach net zero</b>, so warming is still rising in 2100.`);
  lines.push(
    `Seas rise <b>${Math.round(s.sea2100)} cm</b> above 1900 (global mean); ` +
      (s.iceFreeYear ? `ice-free Arctic Septembers arrive around <b>${s.iceFreeYear}</b>; ` : `Arctic summer ice survives; `) +
      `about <b>${Math.round(s.coral2100)}%</b> of pre-industrial coral cover remains.`
  );
  lines.push(
    `Roughly <b>${f(s.heat2100, 1)} billion</b> people would live outside the historical human climate niche` +
      (s.nicheExtrapolated ? ` (extrapolated: above 2.7 °C, beyond the published study range).` : `.`)
  );
  return lines;
}
