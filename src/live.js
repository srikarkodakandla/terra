/* TERRA · Live data layer
   Open-Meteo (forecast, CAMS air quality, ERA5 reanalysis, geocoding; CC BY 4.0), NASA EONET (natural
   events), USGS (earthquakes), OpenStreetMap Nominatim (reverse geocoding). Responses are cached in
   localStorage with a TTL so a daily visit is fast and light on the free APIs. */

const DAY = 864e5;
const store = globalThis.localStorage;
function cached(key, ttl, fn) {
  try {
    const hit = JSON.parse(store?.getItem('terra.c.' + key) || 'null');
    if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.v);
  } catch {}
  return fn().then((v) => { try { store?.setItem('terra.c.' + key, JSON.stringify({ t: Date.now(), v })); } catch {} return v; });
}
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return JSON.parse(await r.text()); // EONET mislabels JSON as RSS; parse text explicitly
}
const r2 = (x) => Math.round(x * 100) / 100;

/* ── places ── */
export function geocode(q) {
  return cached('geo:' + q.toLowerCase(), 30 * DAY, async () => {
    const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=7&language=en&format=json`);
    return (j.results || []).map((p) => ({ name: p.name, admin1: p.admin1, country: p.country, cc: p.country_code, lat: p.latitude, lon: p.longitude, population: p.population, elevation: p.elevation, timezone: p.timezone }));
  });
}
let lastRev = 0;
export function reverse(lat, lon) {
  return cached(`rev:${lat.toFixed(2)},${lon.toFixed(2)}`, 30 * DAY, async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastRev)); // Nominatim policy: ≤1 request/second
    if (wait) await new Promise((r) => setTimeout(r, wait));
    lastRev = Date.now();
    const j = await getJSON(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&zoom=10&accept-language=en`);
    const a = j.address || {};
    return { name: a.city || a.town || a.village || a.county || a.state || j.name || (a.country ? a.country : 'Open ocean'), admin1: a.state || a.region, country: a.country, cc: (a.country_code || '').toUpperCase(), lat, lon };
  }).catch(() => ({ name: `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`, lat, lon }));
}

/** Neighbourhood-level address for "Here & now" (zoom 14 keeps it at district precision). */
export function reverseDetail(lat, lon) {
  return cached(`revd:${lat.toFixed(3)},${lon.toFixed(3)}`, 30 * DAY, async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastRev));
    if (wait) await new Promise((r) => setTimeout(r, wait));
    lastRev = Date.now();
    const j = await getJSON(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&zoom=14&addressdetails=1&accept-language=en`);
    const a = j.address || {};
    const locality = a.city || a.town || a.village || a.municipality || a.county;
    return {
      name: a.suburb || a.neighbourhood || a.quarter || locality || a.state || 'Your location',
      locality, district: a.state_district || a.county, admin1: a.state || a.region, country: a.country, cc: (a.country_code || '').toUpperCase(), postcode: a.postcode,
    };
  });
}

/* ── weather & air ── */
export function weather(lat, lon) {
  return cached(`wx:${lat.toFixed(2)},${lon.toFixed(2)}`, 20 * 60e3, () =>
    getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day,precipitation&hourly=temperature_2m,apparent_temperature,precipitation_probability,uv_index,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,uv_index_max,precipitation_sum,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=2`));
}
export function airQuality(lat, lon) {
  return cached(`aq:${lat.toFixed(2)},${lon.toFixed(2)}`, 30 * 60e3, () =>
    getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&hourly=us_aqi&forecast_days=2&timezone=auto`));
}

/* ── climate history (ERA5) ── */
export function climateHistory(lat, lon) {
  return cached(`era5v2:${lat.toFixed(1)},${lon.toFixed(1)}`, 60 * DAY, async () => {
    const j = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&start_date=1950-01-01&end_date=2025-12-31&daily=temperature_2m_mean,temperature_2m_max&models=era5&timezone=auto`);
    const d = j.daily;
    return summariseHistory(d.time, d.temperature_2m_mean, d.temperature_2m_max);
  });
}

/** Pure: annual means, 1961–1990 baseline, warming, trend and day-of-year normals for daily maxima. */
export function summariseHistory(time, tmean, tmax) {
  const years = {}, mdBuckets = {}, records = {};
  for (let i = 0; i < time.length; i++) {
    const y = +time[i].slice(0, 4), md = time[i].slice(5);
    if (tmean[i] != null) (years[y] ??= []).push(tmean[i]);
    if (tmax[i] != null && y >= 1991 && y <= 2020) (mdBuckets[md] ??= []).push(tmax[i]);
    if (tmax[i] != null && (!records[md] || tmax[i] > records[md].t)) records[md] = { t: r2(tmax[i]), y };
  }
  const annual = Object.keys(years).map(Number).sort((a, b) => a - b).filter((y) => years[y].length >= 360).map((y) => ({ y, t: r2(years[y].reduce((a, b) => a + b, 0) / years[y].length) }));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const span = (a, b) => annual.filter((x) => x.y >= a && x.y <= b).map((x) => x.t);
  const base = mean(span(1961, 1990));
  const warming = mean(span(2016, 2025)) - mean(span(1951, 1980));
  const recent = annual.filter((x) => x.y >= 1975);
  const n = recent.length, mx = mean(recent.map((x) => x.y)), my = mean(recent.map((x) => x.t));
  const slope = recent.reduce((s, x) => s + (x.y - mx) * (x.t - my), 0) / recent.reduce((s, x) => s + (x.y - mx) ** 2, 0);
  // day-of-year normal of daily max, smoothed with a ±7-day window (1991–2020)
  const keys = Object.keys(mdBuckets).sort();
  const normals = {};
  keys.forEach((k, i) => {
    const vals = [];
    for (let o = -7; o <= 7; o++) vals.push(...(mdBuckets[keys[(i + o + keys.length) % keys.length]] || []));
    normals[k] = r2(mean(vals));
  });
  const warmest = [...annual].sort((a, b) => b.t - a.t).slice(0, 5).map((x) => x.y);
  return { annual, base: r2(base), warming: r2(warming), trendPerDecade: r2(slope * 10), normals, records, warmest, n };
}

/** This year's daily maxima so far (ERA5 lags real time by ~5 days). */
export function yearToDate(lat, lon) {
  const y = new Date().getUTCFullYear();
  const end = new Date(Date.now() - 6 * DAY).toISOString().slice(0, 10);
  return cached(`ytd:${y}:${lat.toFixed(1)},${lon.toFixed(1)}:${end}`, DAY, async () => {
    if (end < `${y}-01-02`) return { time: [], tmax: [] };
    const j = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&start_date=${y}-01-01&end_date=${end}&daily=temperature_2m_max&models=era5&timezone=auto`);
    return { time: j.daily.time, tmax: j.daily.temperature_2m_max };
  });
}

/** Pure: how this year compares with the day-of-year normals. */
export function compareYear(ytd, normals) {
  let warm = 0, n = 0, sum = 0;
  ytd.time.forEach((t, i) => { const v = ytd.tmax[i], nm = normals[t.slice(5)]; if (v == null || nm == null) return; n++; sum += v - nm; if (v > nm) warm++; });
  return { n, warm, meanAnom: n ? r2(sum / n) : null, through: ytd.time.at(-1) };
}

/**
 * Pure: best 2-hour window to be outside in the next ~24 h, from hourly forecast + air quality.
 * Comfort peaks at a feels-like of ~21 °C; rain chance, poor air, strong UV and heat/cold are penalised.
 */
export function planDay(wx, aq) {
  const H = wx?.hourly; if (!H) return null;
  const nowIdx = Math.max(0, H.time.findIndex((t) => t >= wx.current.time.slice(0, 13)));
  const aqi = (t) => { const i = aq?.hourly?.time?.indexOf(t) ?? -1; return i >= 0 ? aq.hourly.us_aqi[i] : null; };
  const hours = [];
  for (let i = nowIdx; i < Math.min(H.time.length, nowIdx + 24); i++) {
    const hr = +H.time[i].slice(11, 13);
    if (!H.is_day[i] || hr < 6 || hr > 21) continue;
    const f = H.apparent_temperature[i], p = H.precipitation_probability[i] ?? 0, uv = H.uv_index[i] ?? 0, a = aqi(H.time[i]);
    let s = -Math.abs(f - 21) / 6 - (p / 100) * 2.5;
    if (a != null) s -= a > 150 ? 3 : a > 100 ? 2 : a > 50 ? 0.5 : 0;
    s -= uv >= 8 ? 1.2 : uv >= 6 ? 0.5 : 0;
    if (f >= 32) s -= 2; if (f <= -10) s -= 1.5;
    hours.push({ i, t: H.time[i], hr, f, p, uv, a, s });
  }
  let best = null;
  for (let k = 0; k < hours.length - 1; k++) {
    if (hours[k + 1].i !== hours[k].i + 1) continue;
    const sc = hours[k].s + hours[k + 1].s;
    if (!best || sc > best.sc) best = { sc, a: hours[k], b: hours[k + 1] };
  }
  return { hours, best };
}

/** Pure: safety notes from official thresholds (NWS heat-index bands applied to feels-like; NWS wind-chill frostbite guidance; WHO UV; US EPA AQI). */
export function safetyNotes(wx, aq) {
  const out = [], d = wx?.daily; if (!d) return out;
  const fmax = d.apparent_temperature_max?.[0], fmin = d.apparent_temperature_min?.[0], uv = d.uv_index_max?.[0], rain = d.precipitation_probability_max?.[0], a = aq?.current?.us_aqi;
  if (fmax >= 52) out.push({ tone: 'bad', t: `Extreme heat danger: feels like ${Math.round(fmax)} °C. Heat stroke is highly likely; stay somewhere cool.` });
  else if (fmax >= 39) out.push({ tone: 'bad', t: `Heat danger: feels like ${Math.round(fmax)} °C. Heat cramps and exhaustion are likely; limit time outside and drink water.` });
  else if (fmax >= 32) out.push({ tone: 'warn', t: `Extreme caution: feels like ${Math.round(fmax)} °C. Heat exhaustion is possible with prolonged activity.` });
  if (fmin <= -27) out.push({ tone: 'bad', t: `Feels like ${Math.round(fmin)} °C: frostbite is possible on exposed skin within about 30 minutes.` });
  if (uv >= 8) out.push({ tone: 'warn', t: `UV index ${uv.toFixed(0)} (${uv >= 11 ? 'extreme' : 'very high'}): avoid the midday sun and cover up.` });
  if (a > 100) out.push({ tone: a > 150 ? 'bad' : 'warn', t: `Air quality is ${aqiCategory(a).label.toLowerCase()} (AQI ${a}). ${aqiCategory(a).advice}` });
  if (rain >= 60) out.push({ tone: 'ok', t: `Rain is likely today (${rain}% chance at peak). Take an umbrella.` });
  return out;
}

/* ── world cities, right now (one multi-location request each) ── */
export const CITIES = [
  ['Delhi', 28.61, 77.21], ['Mumbai', 19.08, 72.88], ['Kolkata', 22.57, 88.36], ['Dhaka', 23.81, 90.41], ['Karachi', 24.86, 67.01], ['Lahore', 31.55, 74.34],
  ['Beijing', 39.9, 116.41], ['Shanghai', 31.23, 121.47], ['Guangzhou', 23.13, 113.26], ['Tokyo', 35.68, 139.69], ['Seoul', 37.57, 126.98], ['Jakarta', -6.21, 106.85],
  ['Manila', 14.6, 120.98], ['Bangkok', 13.76, 100.5], ['Ho Chi Minh City', 10.82, 106.63], ['Singapore', 1.35, 103.82], ['Sydney', -33.87, 151.21], ['Tehran', 35.69, 51.39],
  ['Riyadh', 24.71, 46.68], ['Dubai', 25.2, 55.27], ['Istanbul', 41.01, 28.98], ['Cairo', 30.04, 31.24], ['Lagos', 6.52, 3.38], ['Kinshasa', -4.44, 15.27],
  ['Nairobi', -1.29, 36.82], ['Johannesburg', -26.2, 28.05], ['Addis Ababa', 9.03, 38.74], ['Moscow', 55.76, 37.62], ['London', 51.51, -0.13], ['Paris', 48.86, 2.35],
  ['Berlin', 52.52, 13.41], ['Madrid', 40.42, -3.7], ['Rome', 41.9, 12.5], ['New York', 40.71, -74.01], ['Los Angeles', 34.05, -118.24], ['Chicago', 41.88, -87.63],
  ['Mexico City', 19.43, -99.13], ['São Paulo', -23.55, -46.63], ['Buenos Aires', -34.6, -58.38], ['Lima', -12.05, -77.04], ['Bogotá', 4.71, -74.07], ['Toronto', 43.65, -79.38],
  ['Reykjavik', 64.15, -21.94], ['Anchorage', 61.22, -149.9],
];
const cityQS = () => `latitude=${CITIES.map((c) => c[1]).join(',')}&longitude=${CITIES.map((c) => c[2]).join(',')}`;
export function citiesAir() {
  return cached('cities-aq', 30 * 60e3, async () => {
    const j = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${cityQS()}&current=us_aqi,pm2_5&timezone=auto`);
    return (Array.isArray(j) ? j : [j]).map((r, i) => ({ name: CITIES[i][0], lat: CITIES[i][1], lon: CITIES[i][2], aqi: r.current?.us_aqi, pm25: r.current?.pm2_5, time: r.current?.time }));
  });
}
export function citiesWeather() {
  return cached('cities-wx', 20 * 60e3, async () => {
    const j = await getJSON(`https://api.open-meteo.com/v1/forecast?${cityQS()}&current=temperature_2m,apparent_temperature,is_day,weather_code&timezone=auto`);
    return (Array.isArray(j) ? j : [j]).map((r, i) => ({ name: CITIES[i][0], lat: CITIES[i][1], lon: CITIES[i][2], t: r.current?.temperature_2m, f: r.current?.apparent_temperature, day: r.current?.is_day, code: r.current?.weather_code, time: r.current?.time }));
  });
}

/* ── live events ── */
export const EONET_COLORS = { wildfires: '#ff5b1f', severeStorms: '#a8e6ff', volcanoes: '#ffb547', floods: '#5b9bff', seaLakeIce: '#ede8df', earthquakes: '#ff4b3e', drought: '#d9a066', dustHaze: '#c9b28a', landslides: '#b08968', snow: '#ffffff', tempExtremes: '#ff3b6b', waterColor: '#4fd1c5', manmade: '#999999' };
export function eonet() {
  return cached('eonet', 30 * 60e3, async () => {
    const j = await getJSON('https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&days=45');
    const byId = new Map();
    for (const f of j.features || []) {
      if (f.geometry?.type !== 'Point') continue;
      const p = f.properties, cat = p.categories?.[0] || {};
      const prev = byId.get(p.id);
      if (prev && prev.date > p.date) continue;
      byId.set(p.id, { id: p.id, title: p.title, cat: cat.id || 'other', catTitle: cat.title || 'Event', date: p.date, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], link: p.sources?.[0]?.url });
    }
    return [...byId.values()].sort((a, b) => (a.date < b.date ? 1 : -1));
  });
}
export function quakes() {
  return cached('usgs', 30 * 60e3, async () => {
    const j = await getJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson');
    return (j.features || []).map((f) => ({ id: f.id, mag: f.properties.mag, place: f.properties.place, time: f.properties.time, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2], url: f.properties.url }));
  });
}

/* ── plain-language categories (official scales) ── */
export const WMO = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Dense drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };
/** US EPA AQI categories. */
export function aqiCategory(v) {
  if (v == null) return { label: 'No data', tone: 'muted', advice: '' };
  if (v <= 50) return { label: 'Good', tone: 'good', advice: 'Air quality is satisfactory. A good day to be outside.' };
  if (v <= 100) return { label: 'Moderate', tone: 'warn', advice: 'Acceptable. Unusually sensitive people may want to limit long, heavy exertion outdoors.' };
  if (v <= 150) return { label: 'Unhealthy for sensitive groups', tone: 'warn', advice: 'Children, older adults and people with heart or lung conditions should reduce long or heavy outdoor exertion.' };
  if (v <= 200) return { label: 'Unhealthy', tone: 'bad', advice: 'Everyone may begin to feel effects. Sensitive groups should avoid long outdoor exertion.' };
  if (v <= 300) return { label: 'Very unhealthy', tone: 'bad', advice: 'Health alert. Everyone should reduce outdoor exertion.' };
  return { label: 'Hazardous', tone: 'bad', advice: 'Emergency conditions. Everyone should avoid outdoor activity.' };
}
/** WHO UV index categories. */
export function uvCategory(v) {
  if (v == null) return { label: '—', advice: '' };
  if (v < 3) return { label: 'Low', advice: 'No protection needed for most people.' };
  if (v < 6) return { label: 'Moderate', advice: 'Seek shade around midday; use sunscreen and a hat.' };
  if (v < 8) return { label: 'High', advice: 'Protection essential: shade 11:00–16:00, SPF 30+, hat, sunglasses.' };
  if (v < 11) return { label: 'Very high', advice: 'Extra protection: avoid the midday sun, cover up.' };
  return { label: 'Extreme', advice: 'Avoid being outside around midday; skin burns in minutes.' };
}
