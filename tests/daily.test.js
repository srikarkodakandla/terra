// Daily features: every Daily Steer challenge is solvable, selection is deterministic,
// and the ERA5 climate summaries (normals, warming, trend) are computed correctly.
globalThis.localStorage = { _m: new Map(), getItem(k) { return this._m.get(k) ?? null; }, setItem(k, v) { this._m.set(k, v); }, removeItem(k) { this._m.delete(k); } };
const { simulate } = await import('../src/model.js');
const { CHALLENGES, evaluate, todays } = await import('../src/challenge.js');
const { summariseHistory, aqiCategory, uvCategory, planDay, safetyNotes, compareYear } = await import('../src/live.js');
const { solar, sunAt, darkness } = await import('../src/sun.js');

let fail = 0;
const ok = (c, n) => { console.log(`${c ? 'PASS' : 'FAIL'} ${n}`); if (!c) fail++; };

for (const ch of CHALLENGES) {
  const e = evaluate(ch, simulate(ch.witness, { withAdvice: false }));
  ok(e.won, `challenge "${ch.id}" has a valid witness solution (effort ${e.effort.toFixed(2)})`);
  const zero = evaluate(ch, simulate({}, { withAdvice: false }));
  ok(!zero.won, `challenge "${ch.id}" is not already solved by current policies`);
}
const d = new Date('2026-12-09T10:00:00');
ok(todays(d).id === todays(new Date('2026-12-09T23:00:00')).id, 'same challenge all day');
const ids = new Set(Array.from({ length: 30 }, (_, i) => todays(new Date(2026, 11, 1 + i)).id));
ok(ids.size >= 5, `challenges rotate across days (${ids.size} distinct in 30 days)`);

// Synthetic ERA5: 1950–2025, linear warming of exactly 0.2 °C/decade, seasonal cycle, max = mean + 5
const time = [], tmean = [], tmax = [];
for (let y = 1950; y <= 2025; y++) for (let doy = 0; doy < 365; doy++) {
  const dt = new Date(Date.UTC(y, 0, 1 + doy));
  time.push(dt.toISOString().slice(0, 10));
  const v = 10 + 0.02 * (y - 1950) + 8 * Math.sin((doy / 365) * 2 * Math.PI);
  tmean.push(v); tmax.push(v + 5);
}
const h = summariseHistory(time, tmean, tmax);
ok(h.annual.length === 76, '76 complete years summarised');
ok(Math.abs(h.trendPerDecade - 0.2) < 0.01, `trend recovered: ${h.trendPerDecade} °C/decade`);
// period midpoints 2020.5 − 1965.5 = 55 years
ok(Math.abs(h.warming - 0.02 * 55) < 0.03, `warming 2016–2025 vs 1951–1980 recovered: ${h.warming} °C`);
ok(h.warmest[0] === 2025, 'warmest year identified');
const expectedNormal = 10 + 0.02 * (2005.5 - 1950) + 5 + 8 * Math.sin(0); // Jan 1 neighbourhood, 1991–2020 mean
ok(Math.abs(h.normals['01-01'] - expectedNormal) < 0.4, `day-of-year normal sane: ${h.normals['01-01']} vs ≈${expectedNormal.toFixed(2)}`);

ok(aqiCategory(42).label === 'Good' && aqiCategory(151).label === 'Unhealthy' && aqiCategory(320).label === 'Hazardous', 'US EPA AQI bands');
ok(uvCategory(2).label === 'Low' && uvCategory(7).label === 'High' && uvCategory(11).label === 'Extreme', 'WHO UV bands');

ok(h.records['07-01'] && h.records['07-01'].y === 2025, `record for a date found in the latest warm year (${h.records['07-01']?.y})`);
const yr = compareYear({ time: ['2026-01-01', '2026-01-02', '2026-01-03'], tmax: [h.normals['01-01'] + 2, h.normals['01-02'] - 1, h.normals['01-03'] + 0.5] }, h.normals);
ok(yr.n === 3 && yr.warm === 2 && Math.abs(yr.meanAnom - 0.5) < 0.01, `year-so-far comparison (${yr.warm}/${yr.n}, mean ${yr.meanAnom})`);

// Plan your day: a clear, comfortable afternoon must beat a rainy, polluted morning
const hours = Array.from({ length: 24 }, (_, i) => `2026-12-09T${String(i).padStart(2, '0')}:00`);
const wx = {
  current: { time: '2026-12-09T07:00' },
  hourly: { time: hours, is_day: hours.map((_, i) => (i >= 7 && i <= 17 ? 1 : 0)),
    apparent_temperature: hours.map((_, i) => (i < 12 ? 9 : 21)), precipitation_probability: hours.map((_, i) => (i < 12 ? 80 : 5)), uv_index: hours.map(() => 2) },
  daily: { apparent_temperature_max: [41], apparent_temperature_min: [5], uv_index_max: [9], precipitation_probability_max: [80] },
};
const aq = { current: { us_aqi: 160 }, hourly: { time: hours, us_aqi: hours.map((_, i) => (i < 12 ? 160 : 40)) } };
const pd = planDay(wx, aq);
ok(pd.best && +pd.best.a.t.slice(11, 13) >= 12, `best window chosen in the clear afternoon (${pd.best?.a.t.slice(11, 16)})`);
ok(pd.hours.every((x) => x.hr >= 7 && x.hr <= 17), 'only daylight hours are considered');
const notes = safetyNotes(wx, aq).map((n) => n.t);
ok(notes.some((t) => t.startsWith('Heat danger')), 'NWS heat band: feels-like 41 °C → heat danger');
ok(notes.some((t) => t.startsWith('UV index 9')), 'WHO UV: 9 → very high warning');
ok(notes.some((t) => t.includes('unhealthy')), 'EPA AQI 160 → unhealthy warning');
ok(notes.some((t) => t.startsWith('Rain is likely')), 'rain ≥60% → umbrella note');
ok(safetyNotes({ daily: { apparent_temperature_max: [22], apparent_temperature_min: [10], uv_index_max: [3], precipitation_probability_max: [10] } }, { current: { us_aqi: 30 } }).length === 0, 'no alerts on a benign day');

// Solar geometry
ok(Math.abs(solar(new Date('2026-06-21T12:00:00Z')).decl - 23.44) < 0.05, 'June-solstice declination 23.44°');
const s0 = solar(new Date('2026-12-09T12:00:00Z'));
ok(Math.abs(sunAt(s0.subLat, s0.subLon, new Date('2026-12-09T12:00:00Z')).alt - 90) < 0.1, 'sun overhead at the subsolar point');
ok(Math.abs(sunAt(40.758, -73.9855, new Date('2026-06-21T17:00:00Z')).alt - 72.6) < 0.5, 'NYC June-solstice noon altitude ≈ 72.6°');
const ring = darkness(new Date('2026-12-09T12:00:00Z'), 0).geometry.coordinates[0];
ok(Math.abs(ring.find((p) => p[0] === 0)[1] - 67.2) < 0.6, 'December terminator at the noon meridian ≈ 67°N (polar night edge)');

// Deep-dive missions: the offline ones must produce well-formed stops with real captions
const { MISSIONS } = await import('../src/missions.js');
ok(MISSIONS.length === 7 && new Set(MISSIONS.map((m) => m.id)).size === 7, '7 distinct missions');
for (const id of ['seas', 'hotspots', 'wonders']) {
  const stops = await MISSIONS.find((m) => m.id === id).stops({ getPlace: () => null, getSeaRise: () => 68, setCities: () => {} });
  const good = stops.length >= 5 && stops.every((s) => Array.isArray(s.c) && Math.abs(s.c[1]) <= 90 && Math.abs(s.c[0]) <= 180 && s.z > 0 && s.title && s.cap);
  ok(good, `mission "${id}": ${stops.length} valid stops`);
}
const home = await MISSIONS.find((m) => m.id === 'home').stops({ getPlace: () => null, getSeaRise: () => 68, setCities: () => {} });
ok(home === null, 'mission "home" asks for a place when none is set');

if (fail) { console.log(`\n${fail} failed`); process.exit(1); }
console.log('\nDaily features: all checks passed.');
