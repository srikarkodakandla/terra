/* TERRA · Today on Earth — the daily check-in.
   Saved places · a morning brief written from live data · safety alerts on official thresholds ·
   plan-your-day (best 2 hours outside) · today vs its 1991–2020 normal and its record since 1950 ·
   this year so far · air, UV & heat · your own warming stripes · live NASA events · carbon clock ·
   Daily Steer · shareable card · check-in streak. Location is only used when you choose it. */

import { weather, airQuality, climateHistory, yearToDate, compareYear, planDay, safetyNotes, eonet, quakes, reverse, reverseDetail, EONET_COLORS, WMO, aqiCategory, uvCategory } from './live.js';
import { sunAt, moon, distance } from './sun.js';
import { bindSearch } from './explorer.js';
import { stripeColor } from './earth.js';
import { todays, streakNow, progress } from './challenge.js';
import { FACTS } from './facts.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const AQ_COL = (a) => (a == null ? 'rgba(237,232,223,.2)' : a <= 50 ? '#8ef0c4' : a <= 100 ? '#ffe066' : a <= 150 ? '#ffb547' : a <= 200 ? '#ff4b3e' : '#b0306a');

/* ── saved places ── */
const P_KEY = 'terra.places', A_KEY = 'terra.placeIdx';
function loadPlaces() {
  try {
    let list = JSON.parse(localStorage.getItem(P_KEY) || 'null');
    if (!list) { const old = JSON.parse(localStorage.getItem('terra.place') || 'null'); list = old ? [old] : []; }
    return list;
  } catch { return []; }
}
/** Check-in streak: consecutive days, ending today, on which the briefing was opened. */
function checkIn() {
  let days = [];
  try { days = JSON.parse(localStorage.getItem('terra.checkins') || '[]'); } catch {}
  const today = dayKey();
  if (days.at(-1) !== today) days.push(today);
  days = days.slice(-120);
  localStorage.setItem('terra.checkins', JSON.stringify(days));
  let streak = 0;
  for (let d = new Date(); ; d.setDate(d.getDate() - 1)) { if (days.includes(dayKey(d))) streak++; else break; }
  return streak;
}

export function createToday({ onDive, onChallenge, onHome }) {
  const $ = (s) => document.querySelector(s);
  let places = loadPlaces();
  let fix = null; // latest GPS fix { lat, lon, acc, t }
  let active = Math.min(+localStorage.getItem(A_KEY) || 0, Math.max(0, places.length - 1));
  let snapshot = {}; // latest data for the share card
  const place = () => places[active] || null;

  $('#td-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  bindSearch($('#td-search'), (p) => addPlace(p));
  $('#td-locate').addEventListener('click', () => locate());
  $('#here-src').addEventListener('click', () => locate());

  /* ── live location: the place you are standing on, refreshed every visit once allowed ── */
  function locate({ silent = false } = {}) {
    if (!navigator.geolocation) { if (!silent) toast('Location is not available in this browser'); return Promise.resolve(false); }
    if (!silent) $('#td-place-meta').textContent = 'Asking your browser for your location…';
    return new Promise((resolve) => navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon, accuracy } = pos.coords;
        fix = { lat, lon, acc: accuracy, t: Date.now() };
        localStorage.setItem('terra.locOK', '1');
        const d = await reverseDetail(lat, lon).catch(() => null);
        const live = { name: d?.name || 'Your location', locality: d?.locality, district: d?.district, admin1: d?.admin1, country: d?.country, postcode: d?.postcode, lat, lon, live: true };
        const i = places.findIndex((p) => p.live);
        if (i >= 0) places[i] = live; else { places.unshift(live); if (places.length > 6) places.pop(); }
        active = places.findIndex((p) => p.live);
        save(); renderPlaces(); render();
        resolve(true);
      },
      (err) => { if (!silent) { $('#td-place-meta').textContent = 'Location was not shared. Search a place instead.'; if (err?.code === 1) blocked(); } resolve(false); },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 15 * 60e3 }
    ));
  }
  /** Called after the intro: refresh silently if already allowed, otherwise offer once (never re-asks for 7 days). */
  async function offerLocation() {
    let state = 'prompt';
    try { state = (await navigator.permissions?.query({ name: 'geolocation' }))?.state || 'prompt'; } catch {}
    if (state === 'granted' || localStorage.getItem('terra.locOK')) { if (state !== 'denied') return locate({ silent: true }); }
    if (state === 'denied') { blocked(); return; }
    const asked = +localStorage.getItem('terra.locAsked') || 0;
    if (Date.now() - asked < 7 * 864e5) return;
    const dlg = $('#consent');
    dlg.hidden = false;
    $('#consent-yes').onclick = () => { dlg.hidden = true; locate(); };
    $('#consent-no').onclick = () => { dlg.hidden = true; localStorage.setItem('terra.locAsked', String(Date.now())); };
  }
  $('#here-allow').addEventListener('click', () => locate());
  function blocked() {
    if (place()) return; // a saved place is showing; nothing to explain
    const e = $('#td-here .here-empty');
    if (e) e.innerHTML = `<div><p class="here-big">Location is blocked in this browser.</p><p class="td-sent">To see the exact spot you're on, allow location for this site (the icon left of the address bar), then press the button. Or search any place above: everything here works for it too.</p></div><button class="btn btn-ghost" id="here-retry"><span class="k-idx">⌖</span><span>Try again</span></button>`;
    $('#here-retry')?.addEventListener('click', () => locate());
  }
  $('#td-dive').addEventListener('click', () => onDive(place() || { lat: 20, lon: 10 }, place()));
  $('#td-places').addEventListener('click', (e) => {
    const x = e.target.closest('[data-del]');
    if (x) { places.splice(+x.dataset.del, 1); active = Math.max(0, Math.min(active, places.length - 1)); save(); renderPlaces(); render(); return; }
    const b = e.target.closest('[data-pl]');
    if (b) { active = +b.dataset.pl; save(); renderPlaces(); render(); }
  });
  $('#tb-share').addEventListener('click', shareCard);

  // installable app (PWA)
  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#tb-install').hidden = false; });
  $('#tb-install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#tb-install').hidden = true; });

  function save() { localStorage.setItem(P_KEY, JSON.stringify(places)); localStorage.setItem(A_KEY, String(active)); }
  function addPlace(p) {
    const np = { name: p.name, admin1: p.admin1, country: p.country, lat: p.lat, lon: p.lon, population: p.population };
    const dup = places.findIndex((x) => Math.abs(x.lat - np.lat) < 0.05 && Math.abs(x.lon - np.lon) < 0.05);
    if (dup >= 0) active = dup;
    else { places.push(np); if (places.length > 6) places.shift(); active = places.length - 1; }
    save(); renderPlaces(); render();
  }
  function renderPlaces() {
    $('#td-places').innerHTML = places.map((p, i) => `<button class="pl ${i === active ? 'active' : ''}" data-pl="${i}"><b>${p.live ? '⌖ ' : ''}${esc(p.name)}</b><small>${esc(p.country || '')}</small><i data-del="${i}" title="Remove">✕</i></button>`).join('') +
      (places.length ? '' : '<span class="muted">No places yet. Add home, work or family: up to six.</span>');
  }

  let homeKey = null;
  function syncHome() {
    const h = places.find((x) => x.live) || place();
    const k = h ? `${h.lat.toFixed(3)},${h.lon.toFixed(3)}` : null;
    if (h && k !== homeKey) { homeKey = k; onHome?.(h); }
  }
  async function render() {
    const P = place();
    if (!P) return;
    syncHome();
    const streak = checkIn();
    $('#tb-checkin').textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`;
    $('#td-place-name').textContent = P.name;
    $('#td-place-meta').textContent = `${[P.admin1, P.country].filter(Boolean).join(' · ')} · ${P.lat.toFixed(2)}°, ${P.lon.toFixed(2)}°`;
    ['#td-anom', '#td-air', '#td-uv', '#td-plan'].forEach((s) => ($(s + ' .td-body').innerHTML = '<p class="muted mono">Reading live data…</p>'));
    $('#tb-text').innerHTML = 'Reading today’s live data…';
    $('#tb-alerts').innerHTML = '';
    const hP = climateHistory(P.lat, P.lon).catch(() => null);  // 76 years of ERA5: slowest, renders last
    const yP = yearToDate(P.lat, P.lon).catch(() => null);
    const [wx, aq] = await Promise.allSettled([weather(P.lat, P.lon), airQuality(P.lat, P.lon)]);
    if (place() !== P) return;
    const W = wx.value, AQ = aq.value, A = AQ?.current;
    snapshot = { P, W, A };
    renderHere(P, W, A, AQ);

    // T-02 air
    if (A) {
      const c = aqiCategory(A.us_aqi), pos = Math.min(100, ((A.us_aqi ?? 0) / 300) * 100);
      $('#td-air .td-body').innerHTML = `
        <div class="td-big">${A.us_aqi == null ? '—' : A.us_aqi > 500 ? '500+' : A.us_aqi}<small>US AQI</small></div>
        <p class="td-sent"><b style="color:var(--${c.tone === 'muted' ? 'ink' : c.tone})">${c.label}.</b> ${c.advice}</p>
        <div class="meter"><i style="left:${pos}%"></i></div><div class="meter-scale"><span>0</span><span>50</span><span>100</span><span>150</span><span>200</span><span>300+</span></div>
        <div class="td-row"><div><label>PM2.5</label><b>${A.pm2_5?.toFixed(1) ?? '—'}</b><small>µg/m³</small></div><div><label>Ozone</label><b>${Math.round(A.ozone ?? 0)}</b><small>µg/m³</small></div><div><label>NO₂</label><b>${Math.round(A.nitrogen_dioxide ?? 0)}</b><small>µg/m³</small></div></div>`;
    } else $('#td-air .td-body').innerHTML = '<p class="muted">Air quality is unavailable right now.</p>';

    // T-03 sun & heat
    if (W) {
      const uv = W.daily.uv_index_max?.[0], u = uvCategory(uv), t = (s) => (s ? s.slice(11, 16) : '—');
      $('#td-uv .td-body').innerHTML = `
        <div class="td-big">${uv != null ? uv.toFixed(1) : '—'}<small>UV max</small></div>
        <p class="td-sent"><b>${u.label}.</b> ${u.advice}</p>
        <div class="td-row"><div><label>Feels max</label><b>${Math.round(W.daily.apparent_temperature_max[0])}°</b></div><div><label>Sunrise</label><b>${t(W.daily.sunrise[0])}</b></div><div><label>Sunset</label><b>${t(W.daily.sunset[0])}</b></div></div>`;
    }

    // T-08 plan your day
    const plan = planDay(W, AQ);
    if (plan?.hours?.length) {
      const b = plan.best;
      const all = W.hourly.time.map((tm, i) => ({ tm, i })).filter((x) => x.tm >= W.current.time.slice(0, 13)).slice(0, 18);
      const tmin = Math.min(...all.map((x) => W.hourly.temperature_2m[x.i])), tmax2 = Math.max(...all.map((x) => W.hourly.temperature_2m[x.i]));
      const aqAt = (tm) => { const k = AQ?.hourly?.time?.indexOf(tm) ?? -1; return k >= 0 ? AQ.hourly.us_aqi[k] : null; };
      $('#td-plan .td-body').innerHTML = `
        ${b ? `<div class="plan-best">Best time outside: ${b.a.t.slice(11, 13)}:00–${String(+b.b.t.slice(11, 13) + 1).padStart(2, '0')}:00
          <small>Feels ${Math.round(b.a.f)}–${Math.round(b.b.f)} °C · rain chance ${Math.max(b.a.p, b.b.p)}% · ${b.a.a != null ? `AQI ${b.a.a}` : 'air n/a'} · UV ${Math.max(b.a.uv, b.b.uv).toFixed(0)}. Scored from the hourly forecast for comfort, rain, air and UV.</small></div>`
          : '<div class="plan-best">No good daylight window left today<small>Check again tomorrow morning.</small></div>'}
        <div class="plan-strip">${all.map(({ tm, i }) => {
          const temp = W.hourly.temperature_2m[i], p = W.hourly.precipitation_probability[i] ?? 0, isBest = b && (tm === b.a.t || tm === b.b.t);
          const h = 14 + ((temp - tmin) / Math.max(1, tmax2 - tmin)) * 56;
          return `<div class="h ${isBest ? 'best' : ''} ${W.hourly.is_day[i] ? '' : 'night'}" title="${tm.slice(11, 16)} · ${temp.toFixed(1)} °C · rain ${p}%"><span>${Math.round(temp)}°</span><div class="bar" style="height:${h}px"></div><div class="rain" style="height:${Math.max(1, p * 0.22)}px"></div><i class="aq" style="background:${AQ_COL(aqAt(tm))}"></i><span>${tm.slice(11, 13)}</span></div>`;
        }).join('')}</div>
        <div class="plan-legend"><span><i style="background:rgba(237,232,223,.4)"></i>temperature</span><span><i style="background:rgba(168,230,255,.6)"></i>rain chance</span><span><i style="background:#8ef0c4;border-radius:50%"></i>air quality</span><span><i style="background:var(--heat)"></i>best window</span></div>`;
    } else $('#td-plan .td-body').innerHTML = '<p class="muted">Hourly forecast unavailable right now.</p>';

    // brief (first pass, refined once the climate history arrives)
    const notes = safetyNotes(W, AQ);
    $('#tb-alerts').innerHTML = notes.map((n) => `<p class="${n.tone}">${esc(n.t)}</p>`).join('');
    writeBrief(P, W, A, plan, null);

    $('#td-anom .td-body').innerHTML = W ? '<p class="muted mono">Comparing with 30 years of ERA5…</p>' : '';
    const [H, Y] = await Promise.all([hP, yP]);
    if (place() !== P) return;
    snapshot.H = H;

    // T-01 today vs normal + record + year so far
    const md = W?.daily?.time?.[0]?.slice(5);
    const tmax = W?.daily?.temperature_2m_max?.[0], normal = H?.normals?.[md], rec = H?.records?.[md];
    const yr = Y && H ? compareYear(Y, H.normals) : null;
    snapshot.anom = W && normal != null ? tmax - normal : null;
    if (W && normal != null) {
      const a = tmax - normal;
      const day = new Date(W.daily.time[0] + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
      $('#td-anom .td-body').innerHTML = `
        <div class="td-big" style="color:${a >= 0.5 ? 'var(--solar)' : a <= -0.5 ? 'var(--glacier)' : 'var(--ink)'}">${a >= 0 ? '+' : '−'}${Math.abs(a).toFixed(1)}°<small>vs normal</small></div>
        <p class="td-sent">Today's high in <b>${esc(P.name)}</b> is forecast at <b>${tmax.toFixed(1)} °C</b>. A typical ${day} here reaches <b>${normal.toFixed(1)} °C</b> (ERA5, 1991–2020).
        ${Math.abs(a) < 1 ? 'That is within normal day-to-day noise.' : a > 0 ? 'Warmer than usual.' : 'Cooler than usual.'}</p>
        <div class="td-row"><div><label>Now</label><b>${Math.round(W.current.temperature_2m)}°</b><small>C</small></div><div><label>Feels like</label><b>${Math.round(W.current.apparent_temperature)}°</b></div><div><label>Sky</label><b style="font-size:18px">${WMO[W.current.weather_code] || '—'}</b></div></div>
        <div class="td-row y">
          ${rec ? `<div><label>Record for ${day}</label><b>${rec.t.toFixed(1)}°</b><small>${rec.y} · since 1950</small></div>` : ''}
          ${yr && yr.n ? `<div><label>${new Date().getFullYear()} so far</label><b>${yr.warm}/${yr.n}</b><small>days above normal · mean ${yr.meanAnom >= 0 ? '+' : ''}${yr.meanAnom.toFixed(1)}°</small></div>` : ''}
        </div>`;
    } else $('#td-anom .td-body').innerHTML = '<p class="muted">Weather or climate data is unavailable for this place right now.</p>';

    // T-04 your stripes
    if (H) {
      const c = $('#td-stripes-canvas');
      const dpr = Math.min(devicePixelRatio, 2);
      c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
      const g = c.getContext('2d'), n = H.annual.length, w = c.width / n;
      H.annual.forEach((a, i) => { g.fillStyle = `rgb(${stripeColor(0.8 + (a.t - H.base) * 0.9).join(',')})`; g.fillRect(Math.floor(i * w), 0, Math.ceil(w) + 1, c.height); });
      $('#td-stripes .td-body p').innerHTML = `Each stripe is one year in <b>${esc(P.name)}</b>, against its 1961–1990 average. Warming: <b>${H.warming >= 0 ? '+' : ''}${H.warming.toFixed(1)} °C</b> (2016–2025 vs 1951–1980), trend <b>${H.trendPerDecade >= 0 ? '+' : ''}${H.trendPerDecade.toFixed(2)} °C/decade</b> since 1975. Warmest years: ${H.warmest.join(', ')}. <span class="muted">ERA5 via Open-Meteo, a ~25 km grid cell, not a station.</span>`;
    }
    writeBrief(P, W, A, plan, { H, yr, anom: snapshot.anom, rec });
  }

  /* ── T-00 Here & now ── */
  let liveEvents = null, liveQuakes = null, hereOffset = null, hereArgs = null;
  function renderHere(P, W, A, AQ) {
    hereArgs = [P, W, A, AQ];
    const box = $('#td-here .td-body');
    if (!P) return;
    $('#here-src').textContent = P.live ? (fix ? `GPS · ±${Math.round(fix.acc)} m · refresh ⟳` : 'your location · refresh ⟳') : 'saved place · use my location ⌖';
    const now = new Date(), sun = sunAt(P.lat, P.lon, now), m = moon(now);
    hereOffset = W?.utc_offset_seconds ?? null;
    const dl = (i) => (W?.daily?.sunrise?.[i] && W?.daily?.sunset?.[i] ? (new Date(W.daily.sunset[i]) - new Date(W.daily.sunrise[i])) / 60000 : null);
    const d0 = dl(0), d1 = dl(1);
    const hm = (min) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;
    const delta = d0 != null && d1 != null ? (d1 - d0) * 60 : null;
    const nearest = (list) => (list || []).map((e) => ({ e, ...distance(P.lat, P.lon, e.lat, e.lon) })).sort((a, b) => a.km - b.km)[0];
    const ne = nearest(liveEvents), nq = nearest(liveQuakes);
    const km = (x) => (x < 10 ? x.toFixed(1) : Math.round(x).toLocaleString());
    const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(sun.az / 45) % 8];
    const aqi = A?.us_aqi, cat = aqiCategory(aqi);
    box.innerHTML = `
      <div class="here-grid">
        <div>
          <div class="here-name">${esc(P.name)}</div>
          <div class="here-addr">${[P.locality !== P.name ? P.locality : null, P.district, P.admin1, P.country, P.postcode].filter(Boolean).map(esc).join(' · ')}</div>
          <div class="here-clock" id="here-clock">--:--:--</div>
          <div class="here-addr">${Math.abs(P.lat).toFixed(3)}°${P.lat >= 0 ? 'N' : 'S'} ${Math.abs(P.lon).toFixed(3)}°${P.lon >= 0 ? 'E' : 'W'}${W?.elevation != null ? ` · ${Math.round(W.elevation)} m above sea level` : ''}${W?.timezone ? ` · ${esc(W.timezone)}` : ''}</div>
          <div class="here-actions"><button class="btn btn-glow" id="here-dive" data-cursor="Dive"><span class="k-idx">◎</span><span>See it in 3D</span></button>${P.live ? '<button class="btn btn-ghost" id="here-refresh"><span class="k-idx">⟳</span><span>Refresh</span></button>' : '<button class="btn btn-ghost" id="here-me"><span class="k-idx">⌖</span><span>Use my location</span></button>'}</div>
        </div>
        <div>
          <span class="here-k">Sun, right now</span><span class="here-v">${sun.alt > 0 ? `${sun.alt.toFixed(0)}° up` : `${Math.abs(sun.alt).toFixed(0)}° below`}<small>towards ${compass}</small></span>
          ${W ? `<span class="here-k">Sunrise · sunset</span><span class="here-v">${W.daily.sunrise[0]?.slice(11, 16) || '—'} · ${W.daily.sunset[0]?.slice(11, 16) || '—'}</span>` : ''}
          ${d0 != null ? `<span class="here-k">Daylight</span><span class="here-v">${hm(d0)}<small>${delta != null ? `${delta >= 0 ? '+' : '−'}${Math.floor(Math.abs(delta) / 60)}m ${String(Math.round(Math.abs(delta) % 60)).padStart(2, '0')}s tomorrow` : ''}</small></span>` : ''}
          <span class="here-k">Moon</span><span class="here-v">${m.name}<small>${Math.round(m.illum * 100)}% lit · full in ${Math.round(m.nextFullDays)} d</small></span>
        </div>
        <div>
          ${W ? `<span class="here-k">Now</span><span class="here-v">${Math.round(W.current.temperature_2m)}°<small>feels ${Math.round(W.current.apparent_temperature)}° · ${esc(WMO[W.current.weather_code] || '')}</small></span>
          <span class="here-k">Wind · humidity</span><span class="here-v">${Math.round(W.current.wind_speed_10m)}<small>km/h · ${W.current.relative_humidity_2m}% humidity</small></span>
          <span class="here-k">UV today</span><span class="here-v">${W.daily.uv_index_max?.[0]?.toFixed(0) ?? '—'}<small>${uvCategory(W.daily.uv_index_max?.[0]).label}</small></span>` : '<span class="here-k">Weather</span><span class="here-v">—</span>'}
          ${aqi != null ? `<span class="here-k">Air</span><span class="here-v">${aqi > 500 ? '500+' : aqi}<small>US AQI · ${cat.label}</small></span>` : ''}
        </div>
        <div>
          <span class="here-k">Nearest live NASA event</span>
          ${ne ? `<span class="here-v">${km(ne.km)} km ${ne.dir}</span><p class="here-note">${esc(ne.e.title)} · ${esc(ne.e.catTitle)}</p>` : `<span class="here-v">${liveEvents ? 'None open' : '…'}</span>`}
          <span class="here-k">Nearest M4.5+ quake · 7 days</span>
          ${nq ? `<span class="here-v">${km(nq.km)} km ${nq.dir}</span><p class="here-note">M${nq.e.mag.toFixed(1)} · ${esc(nq.e.place || '')}</p>` : `<span class="here-v">${liveQuakes ? 'None' : '…'}</span>`}
        </div>
      </div>`;
    $('#here-dive').addEventListener('click', () => onDive(P, P));
    $('#here-refresh')?.addEventListener('click', () => locate());
    $('#here-me')?.addEventListener('click', () => locate());
    tickClock();
  }
  function tickClock() {
    const el = document.getElementById('here-clock');
    if (!el || hereOffset == null) return;
    const t = new Date(Date.now() + hereOffset * 1000);
    el.innerHTML = `${t.toISOString().slice(11, 19)}<small>local time</small>`;
  }
  setInterval(tickClock, 1000);

  let liveCounts = null, briefArgs = null;
  function writeBrief(P, W, A, plan, more) {
    briefArgs = [P, W, A, plan, more];
    const local = new Date(Date.now() + (W?.utc_offset_seconds ?? 0) * 1000); // place's local clock (handles +5:30 etc.)
    const hr = local.getUTCHours();
    const greet = hr < 5 ? 'Late night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    $('#tb-greet').textContent = `${greet} · ${P.name} · local ${local.toISOString().slice(11, 16)}`;
    const s = [];
    if (more?.anom != null) s.push(`Today runs <b>${Math.abs(more.anom).toFixed(1)}° ${more.anom >= 0 ? 'warmer' : 'cooler'}</b> than a typical day here${more.rec ? `, against a record of ${more.rec.t.toFixed(0)}° set in ${more.rec.y}` : ''}.`);
    else if (W) s.push(`It's <b>${Math.round(W.current.temperature_2m)}°</b> and ${String(WMO[W.current.weather_code] || '').toLowerCase()} right now.`);
    if (A) s.push(`The air is <b>${aqiCategory(A.us_aqi).label.toLowerCase()}</b> (AQI ${A.us_aqi}).`);
    if (plan?.best) s.push(`Best time to be outside: <b>${plan.best.a.t.slice(11, 13)}:00–${String(+plan.best.b.t.slice(11, 13) + 1).padStart(2, '0')}:00</b>.`);
    if (more?.yr?.n) s.push(`So far this year, ${more.yr.warm} of ${more.yr.n} days here were warmer than normal.`);
    if (liveCounts) s.push(`Worldwide, NASA tracks <b>${liveCounts}</b> right now.`);
    $('#tb-text').innerHTML = s.join(' ') || 'Live data is unavailable right now.';
  }

  // T-05 live Earth
  async function renderEvents() {
    try {
      const [evs, qs] = await Promise.all([eonet(), quakes().catch(() => [])]);
      liveEvents = evs; liveQuakes = qs;
      if (hereArgs) renderHere(...hereArgs);
      const counts = {};
      evs.forEach((e) => (counts[e.cat] = counts[e.cat] || { n: 0, t: e.catTitle }) && counts[e.cat].n++);
      const top = Object.entries(counts).sort((a, b) => b[1].n - a[1].n).slice(0, 3);
      liveCounts = top.map(([, v]) => `${v.n} ${v.t.toLowerCase()}`).join(', ');
      $('#td-events .td-body').innerHTML = `
        <div class="ev-counts">${top.map(([k, v]) => `<div><b style="color:${EONET_COLORS[k] || 'var(--ink)'}">${v.n}</b><small>${esc(v.t)}</small></div>`).join('')}<div><b>${qs.length}</b><small>Quakes M4.5+ · 7d</small></div></div>
        <ul class="ev-list">${evs.slice(0, 5).map((e) => `<li style="--c:${EONET_COLORS[e.cat] || '#ede8df'}"><i></i><span>${esc(e.title)}<br><small>${esc(e.catTitle)} · ${new Date(e.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></span><button data-ev="${e.lat},${e.lon}">Show ◎</button></li>`).join('')}</ul>`;
      if (briefArgs) writeBrief(...briefArgs);
    } catch { $('#td-events .td-body').innerHTML = '<p class="muted">Live events are unavailable right now.</p>'; }
  }
  $('#td-events').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ev]');
    if (b) { const [lat, lon] = b.dataset.ev.split(',').map(Number); onDive({ lat, lon, zoom: 6 }); }
  });

  // T-06 planet clock (estimate)
  const t0 = Date.UTC(2026, 0, 1);
  const rate = (FACTS.emissions2025.value * 1e9) / (365.25 * 86400);
  $('#td-clock .td-body').innerHTML = `
    <div class="clock-lbl">CO₂ emitted in ${new Date().getFullYear()}</div><div class="clock-num" id="ck-em">—</div>
    <div class="clock-lbl">Left for 1.5 °C (50%)</div><div class="clock-num" id="ck-left">—</div>
    <div class="clock-bar"><i id="ck-bar"></i></div>
    <p class="td-sent" style="font-size:11.5px">Estimate at 2025's ${FACTS.emissions2025.value} Gt/yr (GCB 2025) and IGCC 2025's ${FACTS.budget15.value} Gt budget from 1 Jan 2026. About <b>${Math.round(rate).toLocaleString()} t</b> every second.</p>`;
  (function tick() {
    const s = (Date.now() - t0) / 1000, em = (rate * s) / 1e9, left = FACTS.budget15.value - em;
    const elEm = document.getElementById('ck-em');
    if (elEm) {
      elEm.innerHTML = `${em.toFixed(3)}<small>Gt</small>`;
      document.getElementById('ck-left').innerHTML = left > 0 ? `${left.toFixed(3)}<small>Gt · ≈${(left / FACTS.emissions2025.value).toFixed(1)} yrs</small>` : `0<small>exhausted</small>`;
      document.getElementById('ck-bar').style.width = `${Math.min(100, (em / FACTS.budget15.value) * 100)}%`;
    }
    setTimeout(tick, 200);
  })();

  // T-07 Daily Steer
  function renderChallenge() {
    const ch = todays(), p = progress(), done = p.lastWin === ch.key;
    $('#td-streak').textContent = `streak ${streakNow()} ${streakNow() === 1 ? 'day' : 'days'}`;
    $('#td-challenge .td-body').innerHTML = `
      <div class="clock-lbl">${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · same for everyone today</div>
      <div class="ch-title">${ch.title}</div>
      <ul class="ch-rules">${ch.rules.map(([l]) => `<li class="${done ? 'ok' : ''}">${l}</li>`).join('')}</ul>
      <div class="ch-foot">
        <button class="btn btn-glow" id="ch-play" data-cursor="Play"><span class="k-idx">▶</span><span>${done ? 'Beat your effort' : 'Play'}</span><i>↗</i></button>
        <span class="mono">${done ? `Solved · best ${p.best.toFixed(2)} pts` : 'New one at midnight.'}</span>
      </div>`;
    $('#ch-play').addEventListener('click', () => onChallenge(ch));
  }

  /* ── shareable daily card (PNG, 1080×1350) ── */
  async function shareCard() {
    const { P, W, A, H, anom } = snapshot;
    if (!P || !W) return toast('Add a place first');
    await document.fonts.ready;
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    g.fillStyle = '#050507'; g.fillRect(0, 0, 1080, 1350);
    const grd = g.createRadialGradient(900, 160, 0, 900, 160, 700); grd.addColorStop(0, 'rgba(255,91,31,0.22)'); grd.addColorStop(1, 'rgba(255,91,31,0)'); g.fillStyle = grd; g.fillRect(0, 0, 1080, 1350);
    g.fillStyle = '#ede8df'; g.font = '400 54px "Instrument Serif"'; g.fillText('Terra', 80, 120);
    g.fillStyle = '#ff5b1f'; g.font = '500 20px "Geist Mono"'; g.fillText('TODAY ON EARTH', 220, 112);
    g.fillStyle = 'rgba(237,232,223,0.5)'; g.font = '500 24px "Geist Mono"';
    g.fillText(new Date(W.daily.time[0] + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase(), 80, 250);
    g.fillStyle = '#ede8df'; g.font = '400 132px "Instrument Serif"'; g.fillText(P.name.length > 14 ? P.name.slice(0, 13) + '…' : P.name, 72, 390);
    g.fillStyle = 'rgba(237,232,223,0.5)'; g.font = '400 26px "Geist Mono"'; g.fillText([P.admin1, P.country].filter(Boolean).join(' · ').toUpperCase().slice(0, 60), 80, 440);
    if (anom != null) {
      g.fillStyle = anom >= 0.5 ? '#ff5b1f' : anom <= -0.5 ? '#a8e6ff' : '#ede8df';
      g.font = '400 260px "Instrument Serif"'; g.fillText(`${anom >= 0 ? '+' : '−'}${Math.abs(anom).toFixed(1)}°`, 64, 720);
      g.fillStyle = 'rgba(237,232,223,0.7)'; g.font = '400 30px "Geist"'; g.fillText('vs a typical day here (ERA5 1991–2020 normal)', 84, 780);
    }
    g.font = '500 22px "Geist Mono"'; g.fillStyle = 'rgba(237,232,223,0.45)';
    g.fillText('NOW', 84, 880); g.fillText('AIR · US AQI', 400, 880); g.fillText('WARMING SINCE 1951–80', 700, 880);
    g.fillStyle = '#ede8df'; g.font = '400 72px "Instrument Serif"';
    g.fillText(`${Math.round(W.current.temperature_2m)}°`, 80, 960);
    g.fillText(`${A?.us_aqi ?? '—'}`, 396, 960);
    g.fillText(H ? `${H.warming >= 0 ? '+' : ''}${H.warming.toFixed(1)}°` : '—', 696, 960);
    if (H) { const n = H.annual.length, w = 920 / n; H.annual.forEach((a, i) => { g.fillStyle = `rgb(${stripeColor(0.8 + (a.t - H.base) * 0.9).join(',')})`; g.fillRect(80 + Math.floor(i * w), 1040, Math.ceil(w) + 1, 150); }); g.fillStyle = 'rgba(237,232,223,0.5)'; g.font = '500 20px "Geist Mono"'; g.fillText(`${H.annual[0].y}`, 80, 1220); g.fillText(`${H.annual[n - 1].y}`, 940, 1220); }
    g.fillStyle = 'rgba(237,232,223,0.38)'; g.font = '400 19px "Geist Mono"';
    g.fillText('DATA: OPEN-METEO (FORECAST, ERA5, CAMS) · CC BY 4.0', 80, 1290);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const file = new File([blob], `terra-today-${P.name.toLowerCase().replace(/\W+/g, '-')}-${W.daily.time[0]}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: `TERRA · ${P.name} today` }); return; } catch {} }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Card saved: share it anywhere');
  }

  renderPlaces();
  render();
  renderEvents();
  renderChallenge();
  // tell the globe where home is (live location first, otherwise the active saved place)
  setTimeout(syncHome, 0);
  return { setPlace: addPlace, renderChallenge, offerLocation, locate, get place() { return place(); } };
}

function toast(m) { const t = document.getElementById('toast'); t.textContent = m; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2400); }
