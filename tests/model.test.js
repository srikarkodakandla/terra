// Calibration & sanity tests for the TERRA climate engine.  Run: npm test
// Every target below is a published observation or assessment (see src/facts.js).
import { simulate, PRESETS, Y0, milestones } from '../src/model.js';
import { plan } from '../src/planner.js';

let failed = 0;
const check = (name, value, lo, hi) => {
  const ok = value >= lo && value <= hi;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name.padEnd(52)} ${value.toFixed(2).padStart(8)}   [${lo} .. ${hi}]`);
};

const cur = simulate(PRESETS.current.levers);
const at = (r, key, y) => r[key][y - Y0];

console.log('\n-- Hindcast vs observations --');
check('CO2 1959, Mauna Loa (NOAA 315.98 ppm)', at(cur, 'co2', 1959), 308, 328);
check('CO2 2025, global mean (NOAA 425.6 ppm)', at(cur, 'co2', 2025), 418, 433);
check('Human-induced warming 2025 (IGCC 1.37 C)', at(cur, 'T', 2025), 1.27, 1.47);
check('Warming rate 2016-2025, C/decade (IGCC 0.27)', (at(cur, 'T', 2025) - at(cur, 'T', 2015)), 0.2, 0.35);
check('Sea level 1901->2018, cm (IPCC AR6 20 cm)', at(cur, 'sea', 2018) - at(cur, 'sea', 1901), 15, 25);
check('Sea level 1993->2025, cm (NASA ~10 cm)', at(cur, 'sea', 2025) - at(cur, 'sea', 1993), 7, 13);
check('Arctic Sept ice 2025, M km2 (NSIDC 4.60)', at(cur, 'ice', 2025), 3.9, 5.2);
check('Land+ocean sink share 2015-2025 (GCB ~50%)', avg(cur.sink, 2015, 2025) / avg(cur.emissions, 2015, 2025) * 100, 40, 60);

console.log('\n-- Pathways vs published assessments (2100) --');
const targets = {
  current: [2.55, 2.85], // CAT 2026 current policies 2.7
  targets: [2.45, 2.75], // CAT 2026 2030/35 targets 2.6
  pledges: [1.95, 2.3], // CAT 2026 all pledges 2.1
  netzero: [1.25, 1.6], // IPCC AR6 C1 median ~1.4 in 2100
  moonshot: [0.7, 1.35],
};
for (const [key, [lo, hi]] of Object.entries(targets)) {
  const s = simulate(PRESETS[key].levers).summary;
  check(`${PRESETS[key].label} (${PRESETS[key].ref})`, s.t2100, lo, hi);
  console.log(`     peak ${s.peakT.toFixed(2)}C @${s.peakYear} | 1.5 crossed ${s.cross15} | netZero ${s.netZero} | CO2 ${s.co2_2100.toFixed(0)} | sea ${s.sea2100.toFixed(0)}cm | coral ${s.coral2100.toFixed(0)}% | niche ${s.heat2100.toFixed(2)}bn`);
}
check('Current policies cross 1.5 C (IGCC/CAT ~2030)', cur.summary.cross15, 2027, 2034);
check('1.5 C pathway peak warming', simulate(PRESETS.netzero.levers).summary.peakT, 1.4, 1.7);

console.log('\n-- Physics sanity --');
const delayed = simulate({ ...PRESETS.netzero.levers, delay: 10 }).summary.t2100;
check('10-year delay warms the 1.5 C pathway (C)', delayed - simulate(PRESETS.netzero.levers).summary.t2100, 0.05, 0.8);
const m = milestones(simulate(PRESETS.netzero.levers));
check('1.5 C pathway: power halves by (year)', m.power.half, 2030, 2045);

console.log('\n-- Planner --');
const p = plan({ target: 1.5, strategy: 'balanced', from: PRESETS.current.levers });
check('Planner reaches 1.5 C target', p.result.summary.t2100, 0, 1.5);
console.log(`     ${p.steps.length} moves, feasible=${p.feasible}`);
const pn = plan({ target: 1.5, strategy: 'noRemoval', from: PRESETS.current.levers });
check('No-removal plan keeps removal at 0', pn.levers.removal, 0, 0);

console.log('\n-- Copilot ranking (current policies) --');
cur.advice.slice(0, 4).forEach((a) => console.log(`     ${a.name.padEnd(22)} -${a.delta.toFixed(3)} C`));
const t0 = performance.now();
for (let i = 0; i < 50; i++) simulate(PRESETS.pledges.levers);
console.log(`\nPerf: ${((performance.now() - t0) / 50).toFixed(2)} ms per simulate() incl. ensemble + 8-lever sensitivity`);

function avg(arr, a, b) { let s = 0; for (let y = a; y <= b; y++) s += arr[y - Y0]; return s / (b - a + 1); }
if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nAll calibration checks passed.');
