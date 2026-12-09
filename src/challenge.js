/* TERRA · Daily Steer — one simulator challenge per day, the same for everyone on that date.
   Every challenge ships with a witness solution that `npm test` proves satisfies it. */

import { LEVERS } from './model.js';

export const effortOf = (L) => LEVERS.reduce((s, l) => s + (L[l.id] - l.min) / (l.max - l.min), 0);
const active = (L) => LEVERS.filter((l) => L[l.id] > 0).length;

export const CHALLENGES = [
  { id: 'lowprice', title: 'Hold 2100 at <em>1.7 °C</em> with a carbon price of $25/t or less.',
    rules: [['2100 warming ≤ 1.7 °C', (s) => s.t2100 <= 1.7], ['Carbon price ≤ $25/t', (s, L) => L.price <= 25]],
    witness: { power: 90, transport: 80, industry: 70, buildings: 75, land: 70, methane: 85, price: 25, removal: 2 } },
  { id: 'noremoval', title: 'Keep peak warming under <em>1.7 °C</em> with zero carbon removal.',
    rules: [['Peak warming < 1.7 °C', (s) => s.peakT < 1.7], ['Carbon removal = 0', (s, L) => L.removal === 0]],
    witness: { power: 95, transport: 90, industry: 85, buildings: 90, land: 85, methane: 95, price: 150, removal: 0 } },
  { id: 'naturelock', title: 'Reach <em>2.0 °C</em> or less without touching forests & land.',
    rules: [['2100 warming ≤ 2.0 °C', (s) => s.t2100 <= 2.0], ['Forests & land = 0%', (s, L) => L.land === 0]],
    witness: { power: 70, transport: 60, industry: 50, buildings: 55, land: 0, methane: 70, price: 60, removal: 2 } },
  { id: 'nz2060', title: 'Reach net-zero CO₂ by <em>2060</em> using at most five levers.',
    rules: [['Net zero by 2060', (s) => s.netZero != null && s.netZero <= 2060], ['At most 5 levers above zero', (s, L) => active(L) <= 5]],
    witness: { power: 100, transport: 100, industry: 100, buildings: 0, land: 100, methane: 0, price: 0, removal: 6 } },
  { id: 'efficient', title: 'Get below <em>1.9 °C</em> spending no more than 4 effort points.',
    rules: [['2100 warming < 1.9 °C', (s) => s.t2100 < 1.9], ['Effort ≤ 4.0 points', (s, L) => effortOf(L) <= 4]],
    witness: { power: 70, transport: 55, industry: 45, buildings: 40, land: 60, methane: 80, price: 50, removal: 1 } },
  { id: 'nomethane', title: 'Reach <em>1.8 °C</em> without the methane lever.',
    rules: [['2100 warming ≤ 1.8 °C', (s) => s.t2100 <= 1.8], ['Methane crackdown = 0%', (s, L) => L.methane === 0]],
    witness: { power: 90, transport: 85, industry: 80, buildings: 80, land: 80, methane: 0, price: 120, removal: 4 } },
  { id: 'coral', title: 'Keep at least <em>25%</em> of coral cover alive in 2100.',
    rules: [['Coral cover ≥ 25% in 2100', (s) => s.coral2100 >= 25]],
    witness: { power: 90, transport: 85, industry: 75, buildings: 80, land: 75, methane: 80, price: 120, removal: 5 } },
  { id: 'ice', title: 'Never let the Arctic go ice-free in September this century.',
    rules: [['No ice-free September before 2100', (s) => s.iceFreeYear == null]],
    witness: { power: 60, transport: 50, industry: 40, buildings: 45, land: 45, methane: 55, price: 50, removal: 1.5 } },
  { id: 'dirtygrid', title: 'Get below <em>1.9 °C</em> while clean power stays under 50%.',
    rules: [['2100 warming < 1.9 °C', (s) => s.t2100 < 1.9], ['Clean power < 50%', (s, L) => L.power < 50]],
    witness: { power: 45, transport: 70, industry: 70, buildings: 70, land: 80, methane: 90, price: 80, removal: 3 } },
];

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export function todays(date = new Date()) {
  const key = dayKey(date);
  return { key, ...CHALLENGES[hash('terra:' + key) % CHALLENGES.length] };
}
export function evaluate(ch, res) {
  const results = ch.rules.map(([label, fn]) => ({ label, ok: !!fn(res.summary, res.levers) }));
  return { results, won: results.every((r) => r.ok), effort: effortOf(res.levers) };
}

const KEY = 'terra.daily';
export function progress() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } }
export function recordWin(ch, effort) {
  const p = progress();
  const today = ch.key;
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (p.lastWin !== today) p.streak = p.lastWin === dayKey(y) ? (p.streak || 0) + 1 : 1;
  p.lastWin = today;
  p.best = p.bestKey === today ? Math.min(p.best ?? Infinity, effort) : effort;
  p.bestKey = today;
  localStorage.setItem(KEY, JSON.stringify(p));
  return p;
}
export function streakNow() {
  const p = progress();
  const y = new Date(); y.setDate(y.getDate() - 1);
  return p.lastWin === dayKey() || p.lastWin === dayKey(y) ? p.streak || 0 : 0;
}
