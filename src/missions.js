/* TERRA · Deep-dive missions — the reasons to dive into the globe.
   Each mission is a guided sequence of camera stops over real data, with captions that are either
   live measurements, sourced facts (src/facts.js) or labelled TERRA model output. */

import { eonet, citiesAir, citiesWeather, weather, aqiCategory, WMO, EONET_COLORS } from './live.js';
import { FACTS } from './facts.js';
import { TOUR } from './explorer-tour.js';

const AQ_COL = (a) => (a == null ? '#777' : a <= 50 ? '#8ef0c4' : a <= 100 ? '#ffe066' : a <= 150 ? '#ffb547' : a <= 200 ? '#ff4b3e' : a <= 300 ? '#b0306a' : '#7a1f3d');
// The US EPA AQI scale tops out at 500; CAMS-derived values above that are 'beyond the index'.
const AQ_TXT = (a) => (a == null ? '—' : a > 500 ? '500+' : String(a));
const HEAT_COL = (f) => (f == null ? '#777' : f < -10 ? '#5b8cff' : f < 0 ? '#a8e6ff' : f < 15 ? '#d9e6ea' : f < 27 ? '#ede8df' : f < 32 ? '#ffb547' : f < 39 ? '#ff8a4c' : '#ff4b3e');

export const MISSIONS = [
  {
    id: 'home', icon: '⌂', title: 'Check my place', kicker: 'Personal',
    why: 'Your home from orbit to street: live weather, air, warming since the 1950s, elevation and low-lying land nearby.',
    async stops(ctx) {
      const p = ctx.getPlace();
      if (!p) return null;
      const W = await weather(p.lat, p.lon).catch(() => null);
      const sea = ctx.getSeaRise();
      const elev = W?.elevation != null ? Math.round(W.elevation) : null;
      return [
        { c: [p.lon, p.lat], z: 9.6, p: 40, b: -10, mode: 'satellite', dossier: p, kicker: 'Check my place · 1/3', title: p.name, cap: 'Live conditions, today vs normal, air quality and local warming are in the dossier.', foot: 'Open-Meteo forecast · ERA5 · CAMS' },
        { c: [p.lon, p.lat], z: 12.2, p: 50, b: 20, mode: 'atlas', layers: { lowcoast: true }, kicker: 'Check my place · 2/3', title: elev != null ? `${elev} m above sea level` : 'Elevation', cap: `Orange shows land 0–10 m above sea level nearby.${sea ? ` On your simulator pathway, TERRA projects about ${sea} cm of global-mean sea-level rise by 2100 vs 1900. Local rise differs.` : ''}`, foot: 'Elevation: Open-Meteo 90 m DEM · Low coast: terrain tiles · Not a flood forecast' },
        { c: [p.lon, p.lat], z: 15.2, p: 66, b: -30, mode: 'satellite', layers: { lowcoast: false }, orbit: true, kicker: 'Check my place · 3/3', title: 'Street level, in 3D', cap: 'Buildings from OpenStreetMap, lit by where the sun is right now.', foot: 'OpenStreetMap · solar geometry' },
      ];
    },
  },
  {
    id: 'disasters', icon: '⚠', title: 'Live disasters now', kicker: 'Live · NASA',
    why: 'Fly to every active wildfire, storm, volcano and iceberg NASA is tracking at this moment.',
    async stops() {
      const evs = await eonet();
      const pick = [], per = {};
      for (const e of evs) { per[e.cat] = (per[e.cat] || 0) + 1; if (per[e.cat] <= 3 && pick.length < 9) pick.push(e); }
      const zoom = { wildfires: 9, severeStorms: 4.6, volcanoes: 11, seaLakeIce: 6, floods: 8 };
      return pick.map((e, i) => ({
        c: [e.lon, e.lat], z: zoom[e.cat] ?? 7, p: e.cat === 'volcanoes' ? 62 : 35, b: 0, mode: 'satellite', layers: { events: true },
        kicker: `${e.catTitle} · ${i + 1}/${pick.length}`, title: e.title, color: EONET_COLORS[e.cat],
        cap: `Last position reported ${new Date(e.date).toUTCString().slice(5, 22)} UTC.`, foot: 'NASA EONET · live natural-event tracker',
      }));
    },
  },
  {
    id: 'air', icon: '◌', title: 'The air, right now', kicker: 'Live · 44 cities',
    why: 'See which of the world’s great cities is breathing the worst air this hour, and how bad it is.',
    async stops(ctx) {
      const rows = (await citiesAir()).filter((r) => r.aqi != null).sort((a, b) => b.aqi - a.aqi);
      ctx.setCities(rows.map((r) => ({ ...r, color: AQ_COL(r.aqi), label: `${r.name} ${AQ_TXT(r.aqi)}` })));
      const worst = rows.slice(0, 3), best = rows.at(-1);
      return [
        { c: [70, 22], z: 1.8, p: 0, b: 0, mode: 'night', cities: true, kicker: 'The air, right now', title: `${rows.length} cities, live`, cap: `Worst this hour: ${worst.map((r) => `${r.name} ${AQ_TXT(r.aqi)}`).join(' · ')}. Cleanest: ${best.name} ${AQ_TXT(best.aqi)}.`, foot: 'US AQI · CAMS via Open-Meteo · this hour' },
        ...worst.map((r, i) => ({ c: [r.lon, r.lat], z: 9.5, p: 45, b: 0, mode: 'satellite', cities: true, kicker: `Worst air · ${i + 1}/3`, title: `${r.name} · AQI ${AQ_TXT(r.aqi)}`, cap: `${aqiCategory(r.aqi).label}${r.aqi > 500 ? ", beyond the top of the AQI scale" : ""}. PM2.5 ${r.pm25?.toFixed(0)} µg/m³. ${aqiCategory(r.aqi).advice}`, foot: 'US EPA AQI bands · CAMS via Open-Meteo', color: AQ_COL(r.aqi) })),
        { c: [best.lon, best.lat], z: 9.5, p: 45, b: 0, mode: 'satellite', cities: true, kicker: 'Cleanest air', title: `${best.name} · AQI ${AQ_TXT(best.aqi)}`, cap: `${aqiCategory(best.aqi).label}. PM2.5 ${best.pm25?.toFixed(0)} µg/m³.`, foot: 'CAMS via Open-Meteo', color: AQ_COL(best.aqi) },
      ];
    },
  },
  {
    id: 'heat', icon: '☀', title: 'Heat, right now', kicker: 'Live · 44 cities',
    why: 'Where on Earth it feels hottest and coldest this minute, with the day/night line across the globe.',
    async stops(ctx) {
      const rows = (await citiesWeather()).filter((r) => r.f != null).sort((a, b) => b.f - a.f);
      ctx.setCities(rows.map((r) => ({ ...r, color: HEAT_COL(r.f), label: `${r.name} ${Math.round(r.f)}°` })));
      const hot = rows.slice(0, 3), cold = rows.at(-1);
      const local = (r) => (r.time ? r.time.slice(11, 16) : '');
      return [
        { c: [20, 15], z: 1.7, p: 0, b: 0, mode: 'atlas', cities: true, layers: { daynight: true }, kicker: 'Heat, right now', title: 'Feels-like temperature', cap: `Hottest: ${hot.map((r) => `${r.name} ${Math.round(r.f)}°`).join(' · ')}. Coldest: ${cold.name} ${Math.round(cold.f)}°.`, foot: 'Open-Meteo current conditions · shaded: night now' },
        ...hot.map((r, i) => ({ c: [r.lon, r.lat], z: 10, p: 50, b: 0, mode: 'satellite', cities: true, kicker: `Hottest · ${i + 1}/3`, title: `${r.name} · feels ${Math.round(r.f)} °C`, cap: `Air ${r.t?.toFixed(0)} °C, ${String(WMO[r.code] || '').toLowerCase()}, local ${local(r)}${r.day ? '' : ' (night)'}.${r.f >= 32 ? ' In the NWS extreme-caution band or above.' : ''}`, foot: 'Open-Meteo current conditions', color: HEAT_COL(r.f) })),
        { c: [cold.lon, cold.lat], z: 10, p: 50, b: 0, mode: 'satellite', cities: true, kicker: 'Coldest', title: `${cold.name} · feels ${Math.round(cold.f)} °C`, cap: `Air ${cold.t?.toFixed(0)} °C, local ${local(cold)}${cold.day ? '' : ' (night)'}.`, foot: 'Open-Meteo current conditions', color: HEAT_COL(cold.f) },
      ];
    },
  },
  {
    id: 'seas', icon: '≈', title: 'Rising seas: the low coasts', kicker: 'Exposure',
    why: 'Fly over the deltas and coastal cities where the most land sits within 10 m of the sea.',
    async stops(ctx) {
      const sea = ctx.getSeaRise();
      const foot = `Orange: land 0–10 m above sea level (terrain model, not a flood forecast)${sea ? ` · TERRA: ~${sea} cm global-mean rise by 2100 on your pathway` : ''}`;
      const S = [
        ['Ganges–Brahmaputra delta', 'The largest river delta on Earth, shared by Bangladesh and India.', [90.3, 22.7], 7.2],
        ['Mekong Delta', 'Vietnam’s main rice-growing region.', [105.9, 9.9], 7.6],
        ['Nile Delta', 'Egypt’s agricultural heartland.', [31.0, 30.9], 7.8],
        ['The Netherlands', 'About a quarter of the country lies below sea level, protected by dikes and dunes.', [4.9, 52.4], 7.8],
        ['Jakarta', 'Parts of the city are also sinking because of groundwater extraction.', [106.83, -6.15], 10.4],
        ['Miami', 'Built on porous limestone, which lets seawater push up from below.', [-80.19, 25.77], 10.4],
        ['Shanghai', 'Built on the low-lying Yangtze River delta.', [121.5, 31.25], 9.4],
        ['Venice', 'Protected since 2020 by the MOSE mobile flood barriers.', [12.335, 45.44], 12],
      ];
      return S.map(([title, cap, c, z], i) => ({ c, z, p: 45, b: -10, mode: 'atlas', layers: { lowcoast: true }, kicker: `Rising seas · ${i + 1}/${S.length}`, title, cap, foot }));
    },
  },
  {
    id: 'hotspots', icon: '❄', title: 'Climate hotspots', kicker: 'Sourced facts',
    why: 'Ice, forests, reefs and the air itself: where the changing climate is measured.',
    async stops() {
      return [
        { c: [0, 84], z: 2.8, p: 20, b: 0, mode: 'satellite', kicker: 'Cryosphere', title: 'Arctic sea ice', cap: `September 2025 minimum: ${FACTS.arcticIce2025.value} million km², the 10th lowest on record. Record low: 3.39 million km² in 2012.`, foot: 'NSIDC' },
        { c: [-41, 72], z: 4.3, p: 30, b: 0, mode: 'satellite', kicker: 'Cryosphere', title: 'Greenland Ice Sheet', cap: 'Up to about 3 km thick. Its melt is a growing contributor to sea-level rise.', foot: 'Terrain: Mapzen / AWS · imagery: Sentinel-2 cloudless' },
        { c: [-155.576, 19.536], z: 11.2, p: 62, b: 30, mode: 'satellite', kicker: 'The air', title: 'Mauna Loa Observatory', cap: `Where the modern CO₂ record began, in 1958. Global mean CO₂ reached ${FACTS.co2_2025.value} ppm in 2025.`, foot: 'NOAA Global Monitoring Laboratory' },
        { c: [-62, -6], z: 5.4, p: 30, b: 0, mode: 'satellite', kicker: 'Forests', title: 'The Amazon', cap: FACTS.forests.text, foot: 'WRI Global Forest Watch, April 2026' },
        { c: [147.7, -18.3], z: 7.1, p: 45, b: -20, mode: 'satellite', kicker: 'Oceans', title: 'Great Barrier Reef', cap: FACTS.coral.text, foot: 'IPCC Special Report on 1.5 °C' },
        { c: [0, -80], z: 2.6, p: 15, b: 0, mode: 'satellite', kicker: 'Cryosphere', title: 'Antarctic Ice Sheet', cap: 'Holds about 70% of Earth’s fresh water, frozen.', foot: 'NSIDC' },
      ];
    },
  },
  {
    id: 'wonders', icon: '◈', title: 'Wonders in 3D', kicker: 'Tour',
    why: 'Everest to Manhattan: the planet’s most dramatic terrain and skylines, in true 3D.',
    async stops() {
      return TOUR.map((t, i) => ({ c: t.c, z: t.z, p: t.p, b: t.b, mode: 'satellite', orbit: true, kicker: `Wonders · ${i + 1}/${TOUR.length}`, title: t.n, cap: t.cap, foot: 'Terrain: Mapzen / AWS · OpenStreetMap · Sentinel-2 cloudless' }));
    },
  },
];
