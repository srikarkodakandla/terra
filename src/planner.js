/* TERRA 2100 · Goal-seeking planner
   Finds a lever mix that reaches a temperature goal with the least total "effort".
   Greedy marginal-value search: at every step it tries nudging each lever by 5% of
   its range, re-runs the full climate model, and takes the move that buys the most
   cooling per unit of effort. Deterministic, transparent, and it shows its work. */

import { simulate, LEVERS } from './model.js';

// Relative effort weights per strategy. These are value judgements, shown to the user, not facts.
export const STRATEGIES = {
  balanced: {
    label: 'Balanced', note: 'Every lever costs the same effort; carbon removal is treated as harder to scale.',
    w: { power: 1, transport: 1, industry: 1, buildings: 1, land: 1, methane: 1, price: 1, removal: 1.8 },
  },
  noRemoval: {
    label: 'No carbon removal', note: 'Assumes large-scale removal never arrives. Everything has to come from cutting emissions.',
    w: { power: 1, transport: 1, industry: 1, buildings: 1, land: 1, methane: 1, price: 1, removal: Infinity },
  },
  natureFirst: {
    label: 'Nature & methane first', note: 'Prioritises forests, land and methane, the fastest and cheapest brakes.',
    w: { power: 1.3, transport: 1.3, industry: 1.4, buildings: 1.3, land: 0.55, methane: 0.5, price: 1.2, removal: 2 },
  },
  techLed: {
    label: 'Clean-tech led', note: 'Leans on clean power, EVs and electrified industry, where costs are falling fastest.',
    w: { power: 0.6, transport: 0.7, industry: 0.9, buildings: 0.8, land: 1.3, methane: 1, price: 1.2, removal: 1.5 },
  },
};

const fast = { withAdvice: false, ensemble: false };

export function plan({ target = 1.5, strategy = 'balanced', from, peakLimit = null, maxIter = 400, onStep } = {}) {
  const w = STRATEGIES[strategy]?.w ?? STRATEGIES.balanced.w;
  let L = { ...from };
  if (!Number.isFinite(w.removal)) L.removal = 0;
  const score = (r) => r.summary.t2100 + (peakLimit ? 2 * Math.max(0, r.summary.peakT - peakLimit) : 0);
  const ok = (r) => r.summary.t2100 <= target && (!peakLimit || r.summary.peakT <= peakLimit);

  let r = simulate(L, fast);
  const trace = [];
  let iter = 0;
  while (!ok(r) && iter++ < maxIter) {
    let best = null;
    for (const lv of LEVERS) {
      if (!Number.isFinite(w[lv.id])) continue;
      const cur = L[lv.id];
      if (cur >= lv.max) continue;
      const next = Math.min(lv.max, +(cur + (lv.max - lv.min) * 0.05).toFixed(2));
      const r2 = simulate({ ...L, [lv.id]: next }, fast);
      const gain = score(r) - score(r2);
      const effort = w[lv.id] * ((next - cur) / (lv.max - lv.min));
      const value = gain / effort;
      if (gain > 1e-5 && (!best || value > best.value)) best = { id: lv.id, from: cur, to: next, value, r2, gain };
    }
    if (!best) break;
    L = { ...L, [best.id]: best.to };
    r = best.r2;
    const step = { id: best.id, from: best.from, to: best.to, gain: best.gain, t2100: r.summary.t2100, peak: r.summary.peakT };
    trace.push(step);
    onStep?.(step);
  }

  // Collapse the trace into one move per lever, in the order the planner first reached for it.
  const order = [];
  const moves = {};
  for (const s of trace) {
    if (!moves[s.id]) { moves[s.id] = { id: s.id, from: s.from, to: s.to, gain: 0 }; order.push(s.id); }
    moves[s.id].to = s.to;
    moves[s.id].gain += s.gain;
  }
  const effortTotal = LEVERS.reduce((a, lv) => a + (Number.isFinite(w[lv.id]) ? w[lv.id] * ((L[lv.id] - (from[lv.id] ?? 0)) / (lv.max - lv.min)) : 0), 0);
  return {
    levers: L,
    steps: order.map((id) => moves[id]),
    trace,
    feasible: ok(r),
    result: simulate(L),
    effort: effortTotal,
    strategy,
    target,
  };
}
