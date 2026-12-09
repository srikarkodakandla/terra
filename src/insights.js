/* TERRA 2100 · Insight engine
   Turns a simulated future into plain-language findings. Every number in every
   card comes from a fresh model run (counterfactuals included) or from the
   verified fact sheet; nothing is hand-written. */

import { simulate, milestones, LEVERS, SECTOR_LABELS, BUDGET_15, BUDGET_FROM, Y0 } from './model.js';

const fast = { withAdvice: false, ensemble: false };
const f1 = (x) => x.toFixed(1);
const f2 = (x) => x.toFixed(2);
const T = (r, y) => r.T[y - Y0];

const SECTOR_LEVER = { power: 'power', transport: 'transport', industry: 'industry', buildings: 'buildings', land: 'land' };

export function insights(res) {
  const L = res.levers;
  const s = res.summary;
  const cards = [];
  const anyAction = LEVERS.some((l) => L[l.id] > 0);

  // 1 — The cost of waiting
  if (anyAction) {
    const late = simulate({ ...L, delay: 10 }, fast).summary;
    const dT = late.t2100 - s.t2100;
    const dPeak = late.peakT - s.peakT;
    cards.push({
      tone: 'warn', icon: '⏳', title: 'The cost of waiting a decade',
      body: `Starting this exact plan in 2035 instead of now adds <b>+${f2(dT)} °C</b> by 2100 and raises peak warming by <b>+${f2(dPeak)} °C</b>. ` +
        `CO₂ that is emitted while we wait stays in the air for centuries.`,
      basis: 'TERRA model: same levers, every adoption curve shifted 10 years later',
    });
  } else {
    cards.push({
      tone: 'warn', icon: '⏳', title: 'No new action means locked-in warming',
      body: `With no new policy this pathway still emits about <b>${f1(res.emissions[2030 - Y0])} Gt CO₂</b> in 2030 and reaches <b>+${f1(s.t2100)} °C</b> by 2100. ` +
        `Climate Action Tracker's independent assessment of current policies is about 2.7 °C.`,
      basis: 'TERRA model and Climate Action Tracker 2026',
    });
  }

  // 2 — Fastest brake on near-term warming (2045), compared across levers
  const t45 = T(simulate(L, fast), 2045);
  const brakes = LEVERS.filter((l) => L[l.id] < l.max).map((l) => {
    const next = Math.min(l.max, L[l.id] + (l.max - l.min) * 0.25);
    return { l, next, gain: t45 - T(simulate({ ...L, [l.id]: next }, fast), 2045) };
  }).sort((a, b) => b.gain - a.gain);
  if (brakes.length && brakes[0].gain > 0.003) {
    const [b0, b1] = brakes;
    const ratio = b1 && b1.gain > 0.001 ? ` — ${f1(b0.gain / b1.gain)}× more than the next-best lever (${b1.l.name})` : '';
    cards.push({
      tone: 'good', icon: '🧯', title: `Fastest brake: ${b0.l.name}`,
      body: `For warming in <b>2045</b>, the biggest near-term win from a 25-point push is <b>${b0.l.name}</b>, cutting <b>${f2(b0.gain)} °C</b>${ratio}.` +
        (b0.l.id === 'methane' ? ' Methane is short-lived, so cutting it slows warming within years. The IEA estimates it caused about 30% of warming since the Industrial Revolution.' : ''),
      basis: 'TERRA model counterfactuals at 2045',
      action: { id: b0.l.id, to: b0.next, label: `Push ${b0.l.name}` },
    });
  }

  // 3 — Carbon budget
  const yb = s.budgetExhausted15;
  cards.push({
    tone: yb ? 'bad' : 'good', icon: '⌛', title: yb ? `1.5 °C budget gone by ${yb}` : 'The 1.5 °C budget holds',
    body: yb
      ? `The remaining budget for a 50% chance of 1.5 °C is about <b>${BUDGET_15} Gt CO₂</b> from ${BUDGET_FROM} (IGCC 2025). This pathway spends it by <b>${yb}</b>. Every extra tonne after that means more overshoot, which later has to be cooled back down with carbon removal.`
      : `Cumulative net emissions from ${BUDGET_FROM} stay under the ~${BUDGET_15} Gt CO₂ budget (IGCC 2025) in this run.`,
    basis: 'IGCC 2025 budget, TERRA cumulative emissions',
  });

  // 4 — Biggest remaining source in 2050
  const ms = milestones(res);
  const top = Object.entries(ms).filter(([k]) => k !== 'land').sort((a, b) => b[1].v2050 - a[1].v2050)[0];
  if (top) {
    const [k, m] = top;
    const lever = LEVERS.find((l) => l.id === SECTOR_LEVER[k]);
    const halfTxt = m.half ? `halves by <b>${m.half}</b>` : '<b>never halves</b> this century';
    cards.push({
      tone: 'ok', icon: '🏭', title: `Biggest source left in 2050: ${SECTOR_LABELS[k]}`,
      body: `${SECTOR_LABELS[k]} still emits <b>${f1(m.v2050)} Gt CO₂</b> in 2050 (from ${f1(m.v2025)} Gt today) and ${halfTxt}. ` +
        (L[lever.id] < lever.max ? `Raising <b>${lever.name}</b> is where the remaining tonnes are.` : `It is already at maximum; the rest has to come from removal.`),
      basis: 'TERRA sector pathways (shares anchored to IEA & GCB)',
      action: L[lever.id] < lever.max ? { id: lever.id, to: Math.min(lever.max, L[lever.id] + 25), label: `Raise ${lever.name}` } : null,
    });
  }

  // 5 — Systems coupling: EVs on a dirty grid
  if (L.transport - L.power >= 15) {
    const aligned = simulate({ ...L, power: L.transport }, fast).summary.t2100;
    cards.push({
      tone: 'warn', icon: '🔌', title: 'Your EVs are charging on a dirty grid',
      body: `Electric mobility is at ${L.transport}% but clean power is only at ${L.power}%. Matching clean power to ${L.transport}% would avoid another <b>${f2(s.t2100 - aligned)} °C</b>. Electrification only pays off fully when the electricity is clean.`,
      basis: 'TERRA model counterfactual',
      action: { id: 'power', to: L.transport, label: 'Match clean power' },
    });
  }

  // 6 — Uncertainty
  cards.push({
    tone: 'ok', icon: '🎲', title: 'If the climate is more sensitive',
    body: `IPCC's likely range for climate sensitivity is 2.5–4 °C. At the high end, this same pathway reaches <b>+${f1(s.tHigh)} °C</b> instead of +${f1(s.t2100)} °C. At the low end it reaches <b>+${f1(s.tLow)} °C</b>. Planning only for the middle is a bet.`,
    basis: 'TERRA ensemble across IPCC AR6 sensitivity range',
  });

  // 7 — Removal dependence
  if (L.removal >= 5) {
    cards.push({
      tone: 'warn', icon: '🧪', title: 'Your plan leans on carbon removal',
      body: `This pathway assumes <b>${f1(L.removal)} Gt CO₂/yr</b> of removal by 2100, an industry that barely exists at that scale today. Try the planner's "No carbon removal" strategy to see a plan that doesn't depend on it.`,
      basis: 'Lever setting',
    });
  }
  return cards;
}

/** A shareable plain-text brief of the user's future, for messages to colleagues or representatives. */
export function brief(res, narrateLines) {
  const L = res.levers;
  const lines = [
    'TERRA 2100: my climate pathway',
    '',
    ...narrateLines.map((l) => '• ' + l.replace(/<[^>]+>/g, '')),
    '',
    'Levers: ' + LEVERS.map((l) => `${l.name} ${l.unit === '$/t' ? '$' + L[l.id] + '/t' : l.unit === 'Gt/yr' ? L[l.id] + ' Gt/yr' : L[l.id] + '%'}`).join(', '),
    '',
    'Model: TERRA 2100 educational Earth-system model (carbon-cycle IRF + two-layer ocean, IPCC AR6 sensitivity range). Projections, not forecasts.',
    'Observed context: 42.2 Gt CO₂ emitted in 2025 (Global Carbon Budget); 1.37 °C human-induced warming in 2025 (IGCC 2025); ~130 Gt CO₂ left for 1.5 °C from 2026 (IGCC 2025).',
    location.href,
  ];
  return lines.join('\n');
}
