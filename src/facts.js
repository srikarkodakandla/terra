/* ──────────────────────────────────────────────────────────────────────────
   TERRA 2100 · Verified fact sheet
   Every real-world number shown on the site (and every number the AI analyst
   is allowed to quote as "observed") lives here, with its source.
   Checked December 2026 against the primary publications below. Model output
   is never mixed into this file.
   ────────────────────────────────────────────────────────────────────────── */

export const FACTS = {
  emissions2025: {
    value: 42.2, unit: 'Gt CO₂', topic: 'emissions',
    text: 'Total CO₂ emissions in 2025 (fossil 38.1 Gt, a record, plus land-use 4.1 Gt), roughly flat on 2024.',
    source: 'Global Carbon Budget 2025', url: 'https://www.csiro.au/en/news/all/news/2025/november/global-carbon-budget-2025',
  },
  fossil2025: {
    value: 38.1, unit: 'Gt CO₂', topic: 'emissions',
    text: 'Fossil CO₂ emissions rose 1.1% to a record 38.1 Gt in 2025.',
    source: 'Global Carbon Budget 2025', url: 'https://www.carbonbrief.org/analysis-fossil-fuel-co2-emissions-to-set-new-record-in-2025-as-land-sink-recovers/',
  },
  power2024: {
    value: 13.8, unit: 'Gt CO₂', topic: 'sectors',
    text: 'Electricity generation emitted about 13.8 Gt CO₂ in 2024, the largest of any sector.',
    source: 'IEA, Electricity 2025', url: 'https://iea.org/reports/electricity-2025/emissions',
  },
  co2_2025: {
    value: 425.6, unit: 'ppm', topic: 'atmosphere',
    text: 'Global mean CO₂ (marine boundary layer) reached 425.62 ppm in 2025, up 2.06 ppm in the year.',
    source: 'NOAA Annual Greenhouse Gas Index', url: 'https://gml.noaa.gov/aggi/aggi.html',
  },
  co2_1959: {
    value: 316.0, unit: 'ppm', topic: 'atmosphere',
    text: 'Annual mean CO₂ at Mauna Loa in 1959, the first full year of the record: 315.98 ppm.',
    source: 'NOAA GML Mauna Loa record', url: 'https://www.gml.noaa.gov/ccgg/trends',
  },
  co2_record: {
    value: 2, unit: 'million years', topic: 'atmosphere',
    text: 'CO₂ concentrations are higher than at any time in at least 2 million years.',
    source: 'IPCC AR6 WG1 Summary for Policymakers, A.2.1', url: 'https://www.ipcc.ch/report/ar6/wg1/chapter/summary-for-policymakers/',
  },
  sinksHalf: {
    value: 50, unit: '%', topic: 'carbon cycle',
    text: 'Land and ocean sinks absorb roughly half of human CO₂ emissions each year; the rest accumulates in the air.',
    source: 'Global Carbon Budget', url: 'https://globalcarbonbudget.org/',
  },
  warming2025: {
    value: 1.37, unit: '°C', topic: 'temperature',
    text: 'Human-induced warming reached 1.37 °C above 1850–1900 in 2025, rising at 0.27 °C per decade.',
    source: 'Indicators of Global Climate Change 2025 (Forster et al., ESSD 2026)', url: 'https://essd.copernicus.org/articles/18/3889/2026/',
  },
  budget15: {
    value: 130, unit: 'Gt CO₂', topic: 'budget',
    text: 'Remaining carbon budget for a 50% chance of 1.5 °C: about 130 Gt CO₂ from the start of 2026, a little over 3 years of current emissions. (The Global Carbon Budget 2025 estimates 170 Gt, about 4 years.)',
    source: 'Indicators of Global Climate Change 2025 (Forster et al., ESSD 2026)', url: 'https://climate.copernicus.eu/global-warming-reached-137degc-2025',
  },
  cross15: {
    value: 2030, unit: '', topic: 'temperature',
    text: 'At current rates, long-term human-induced warming is projected to reach 1.5 °C around 2030.',
    source: 'IGCC 2025 / Climate Action Tracker 2026', url: 'https://climateactiontracker.org/publications/warming-projections-global-update-2026/',
  },
  catCurrent: {
    value: 2.7, unit: '°C', topic: 'pathways',
    text: 'Current policies lead to about 2.7 °C of warming by 2100. Meeting 2030/2035 targets: 2.6 °C. All pledges incl. long-term net-zero targets: 2.1 °C.',
    source: 'Climate Action Tracker, Global Update 2026', url: 'https://climateactiontracker.org/publications/warming-projections-global-update-2026/',
  },
  ecs: {
    value: 3, unit: '°C', topic: 'science',
    text: 'Equilibrium climate sensitivity: best estimate 3 °C, likely range 2.5–4 °C, very likely 2–5 °C.',
    source: 'IPCC AR6 WG1 Summary for Policymakers, A.4.4', url: 'https://www.ipcc.ch/report/ar6/wg1/chapter/summary-for-policymakers/',
  },
  seaLevel: {
    value: 20, unit: 'cm', topic: 'impacts',
    text: 'Global mean sea level rose 0.20 m (0.15–0.25) between 1901 and 2018, and about 10 cm since 1993 alone.',
    source: 'IPCC AR6 WG1 SPM A.1.7; NASA sea level record', url: 'https://climate.nasa.gov/vital-signs/sea-level/',
  },
  arcticIce2025: {
    value: 4.6, unit: 'million km²', topic: 'impacts',
    text: 'Arctic sea ice minimum 2025: 4.60 million km² (10 Sept), the 10th lowest on record. Record low: 3.39 million km² in 2012.',
    source: 'NSIDC', url: 'https://cires.colorado.edu/news/arctic-sea-ice-has-reached-minimum-extent-2025',
  },
  coral: {
    value: 70, unit: '%', topic: 'impacts',
    text: 'Coral reefs are projected to decline by a further 70–90% at 1.5 °C and by more than 99% at 2 °C.',
    source: 'IPCC Special Report on 1.5 °C, SPM B.4.2', url: 'https://www.ipcc.ch/sr15/chapter/spm/',
  },
  niche: {
    value: 9, unit: '%', topic: 'impacts',
    text: 'Warming has already pushed about 9% of people (over 600 million) outside the climate niche humans have historically lived in. Around 2.7 °C, 22–39% would be outside it by 2080–2100.',
    source: 'Lenton et al. 2023, Nature Sustainability 6, 1237–1247', url: 'https://pure.iiasa.ac.at/id/eprint/18812/',
  },
  methaneShare: {
    value: 30, unit: '%', topic: 'solutions',
    text: 'Methane is responsible for around 30% of the rise in global temperature since the Industrial Revolution. Around 30% of fossil-fuel methane could be avoided at no net cost, because the captured gas pays for the fix.',
    source: 'IEA Global Methane Tracker 2025', url: 'https://www.iea.org/reports/global-methane-tracker-2025/understanding-methane-emissions',
  },
  solarCost: {
    value: 90, unit: '%', topic: 'solutions',
    text: 'Between 2010 and 2024 the cost of electricity from new solar PV fell about 90%, and onshore wind about 70%. In 2024, 91% of new renewable projects were cheaper than fossil-fuel alternatives.',
    source: 'IRENA, Renewable Power Generation Costs in 2024', url: 'https://www.irena.org/News/pressreleases/2025/Jul/91-Percent-of-New-Renewable-Projects-Now-Cheaper-Than-Fossil-Fuels-Alternatives',
  },
  renewables2025: {
    value: 692, unit: 'GW', topic: 'solutions',
    text: 'About 692 GW of renewable capacity was added in 2025 (511 GW solar), 86% of all new power capacity.',
    source: 'IRENA Renewable Capacity Statistics 2026', url: 'https://www.pv-magazine.com/2026/04/02/global-solar-additions-reached-record-511-gw-in-2025-says-irena',
  },
  batteries: {
    value: 108, unit: '$/kWh', topic: 'solutions',
    text: 'Average lithium-ion battery pack prices fell to $108/kWh in 2025, down 93% since 2010.',
    source: 'BloombergNEF Battery Price Survey 2025', url: 'https://about.bnef.com/insights/clean-energy/lithium-ion-battery-pack-prices-fall-to-108-per-kilowatt-hour-despite-rising-metal-prices-bloombergnef/',
  },
  evs: {
    value: 20, unit: 'million', topic: 'solutions',
    text: 'Electric car sales grew 20% to more than 20 million in 2025, one in four new cars sold worldwide (about 55% in China).',
    source: 'IEA Global EV Outlook 2026', url: 'https://www.iea.org/reports/global-ev-outlook-2026/executive-summary',
  },
  forests: {
    value: 4.3, unit: 'million ha', topic: 'solutions',
    text: 'Tropical primary forest loss fell 36% to about 4.3 million hectares in 2025 (from 6.7 Mha in 2024), still 46% higher than a decade ago.',
    source: 'WRI Global Forest Watch, April 2026', url: 'https://wri.org/news/release-tropical-rainforest-loss-drops-36-2025-fires-threaten-global-progress',
  },
  population: {
    value: 10.3, unit: 'billion', topic: 'people',
    text: 'World population is about 8.2 billion and projected to peak near 10.3 billion in the mid-2080s.',
    source: 'UN World Population Prospects 2024', url: 'https://population.un.org/wpp/',
  },
};

/** Numbered source list for the page footer, in first-use order. */
export const SOURCE_LIST = (() => {
  const seen = new Map();
  for (const f of Object.values(FACTS)) if (!seen.has(f.source)) seen.set(f.source, f.url);
  return [...seen.entries()].map(([name, url], i) => ({ n: i + 1, name, url }));
})();

export const sourceNumber = (key) => SOURCE_LIST.find((s) => s.name === FACTS[key].source)?.n;

/** Facts filtered by topic, for the AI analyst's lookup tool. */
export function factsByTopic(topic) {
  const t = (topic || '').toLowerCase();
  return Object.entries(FACTS)
    .filter(([k, f]) => !t || f.topic.includes(t) || k.toLowerCase().includes(t) || f.text.toLowerCase().includes(t))
    .map(([id, f]) => ({ id, value: f.value, unit: f.unit, text: f.text, source: f.source, url: f.url }));
}
