# TERRA — Planetary Instrument

**Live:** https://srikarkodakandla.github.io/terra/

**The problem.** Climate change is the defining problem of the century, and the hardest to *feel*.
Everyone has seen the graphs. Almost no one has held the controls, or checked the planet the way they check the weather.

**The solution.** TERRA is a planetary instrument. Check your own place every day, dive from orbit to any street
in 3D, and steer a calibrated Earth-system model to 2100 with an AI analyst at your side.

## Why people come back every day

TERRA is built to be opened once a day, like a weather app with a conscience.

**The morning brief** is one paragraph written from today's live data for your place. It covers:
- today vs a typical day, and the record for this date;
- air quality;
- the best time to be outside;
- how many days this year ran warmer than normal;
- what NASA is tracking worldwide right now.

| | Daily reason | Data |
|---|---|---|
| **T-00 Here & now** | Where exactly am I, and what's happening here? | Your live location (asked once, with consent): neighbourhood and address, local time, elevation; sun altitude and direction, sunrise/sunset, daylight and tomorrow's change, moon phase; current weather, UV and air; nearest live NASA event and M4.5+ quake with distance and direction. A **You are here** pin on the orbital globe. |
| **Saved places** | Home, work, family: up to six, one tap to switch | Stored only in your browser |
| **Safety alerts** | Is today dangerous? | NWS heat-index bands (on feels-like), NWS frostbite guidance, WHO UV, US EPA AQI, rain ≥ 60% |
| **T-08 Plan your day** | When should I go out? | Best 2-hour daylight window from the hourly forecast: comfort, rain chance, AQI, UV |
| **T-01 Today vs normal** | Is today unusual where I live? | Forecast vs ERA5 1991–2020 normal; the date's record high since 1950; this year's days above normal |
| **T-02 Air you breathe** | Should I run outside today? | CAMS via Open-Meteo, US EPA AQI bands and health guidance |
| **T-03 Sun & heat** | Do I need sun protection? | UV index (WHO bands), feels-like high, sunrise and sunset |
| **T-04 Your warming stripes** | How much has *my* place warmed? | ERA5 1950–2025 annual means, trend per decade, warmest years |
| **T-05 Live Earth** | What's happening on the planet right now? | NASA EONET wildfires, storms, volcanoes, ice; USGS M4.5+ quakes |
| **T-06 Planet clock** | How fast is the budget going? | Ticking estimate from GCB 2025 rate & IGCC 2025 budget |
| **T-07 Daily Steer** | A new simulator challenge every day, with a streak | Date-seeded; every challenge has a test-proven solution |
| **Share today's card** | Something worth posting | 1080×1350 PNG: place, anomaly, air, local warming stripes |
| **Check-in streak & install** | A habit, on your home screen | Installable PWA (manifest + service worker); the installed app opens on Today |

## Explore Earth: from orbit to street level

Click anywhere on the orbital globe, or press **Dive into Earth**. The camera plunges into that point and hands off to a
3D MapLibre globe built for clarity.

### Seven deep-dive missions: why you'd dive in

Each mission is a guided camera sequence over real data. Launch it from the main page, the explorer's **Missions**
panel, or keys `1`–`7`. Captions are live measurements, sourced facts or labelled TERRA output.

| # | Mission | What you get | Data |
|---|---|---|---|
| 1 | **Check my place** | Your home from orbit to street: live dossier, elevation, low-lying land nearby, 3D close-up | Open-Meteo · ERA5 · CAMS · terrain tiles · OSM |
| 2 | **Live disasters now** | A fly-through of the wildfires, storms, volcanoes and ice NASA is tracking right now | NASA EONET (live) |
| 3 | **The air, right now** | AQI for 44 world cities this hour, ranked; fly to the worst and the cleanest | CAMS via Open-Meteo, US EPA bands (500+ shown as beyond the scale) |
| 4 | **Heat, right now** | Feels-like temperature in 44 cities, with live day/night; hottest and coldest | Open-Meteo current conditions, NWS heat bands |
| 5 | **Rising seas: the low coasts** | Eight deltas and coastal cities with land below 10 m highlighted, plus your simulator's sea-level result | Terrain tiles (not a flood forecast) · TERRA model |
| 6 | **Climate hotspots** | Arctic sea ice, Greenland, Mauna Loa, the Amazon, the Great Barrier Reef, Antarctica | Sourced facts: NSIDC, NOAA, WRI, IPCC |
| 7 | **Wonders in 3D** | Everest to Manhattan in true 3D | Terrain tiles · OSM · Sentinel-2 |

**Map styles**
- **Atlas (default):**
  - NASA Blue Marble true colour, relief and bathymetry from planet to country scale, so deserts look like deserts.
  - It crossfades to crisp terrain-model elevation tint and hillshade as you zoom in.
  - Natural Earth coastlines, and OpenStreetMap water, land cover, roads and borders.
- **Satellite:** Sentinel-2 cloudless 2023 (EOX).
- **Night:** NASA Black Marble city lights.

**What makes it feel alive**
- **Live day and night:** the real terminator and civil, nautical and astronomical twilight bands, computed from solar geometry (tested against known values). A time slider moves the sun.
- **Real sunlight:** terrain and 3D buildings are lit from the sun's actual azimuth and altitude at the map centre, and turn cool blue when the sun is down there.
- **Guided tour:** 11 stops with factual captions, cinematic flights and an orbit at each stop.
  - Everest, Annapurna, Grand Canyon, Greenland, Manhattan, Burj Khalifa, Venice.
  - Amazon, Sahara, Great Barrier Reef, Tokyo.

**A clean HUD**
- Minimal top bar, tool rail (zoom, north, 3D, orbit, layers, tour) and a layers popover.
- The HUD fades while the camera moves.
- Press `/` to search, `Esc` to leave.

**Data on the map**
- Country, state and city labels on a strict hierarchy, and prominent peaks with elevations.
- Live NASA EONET events and USGS earthquakes, plus a low-coast (<10 m) layer.
- **Place dossier:** click any point for its live weather, today vs normal, air quality and local warming stripes.

## The experience

- **Entry:** the loading screen is the 3D scene itself.
  - The particle wordmark materialises in step with real loading progress (NASA imagery, coastlines, typefaces).
  - Meanwhile the years run 1850 → 2025 with the model's CO₂ and warming, and HUD corners show the live clock and where the sun is overhead.
- **Charge and warp:** press and hold anywhere to charge. Particles tremble, the lens fringes, the frame pulls in, then you release into hyperspace.
- **Cinematic:**
  - The planet arrives backlit with a sunrise terminator.
  - The warming-stripes ring draws itself year by year. The experience is silent by design.
- **Returning visitors:** within 7 days they get a fast entry and land straight on their briefing. `?skip` enters immediately and `?skip&explore` opens the globe.
- **Design language:** a planetary observatory instrument:
  - Instrument Serif and Geist on a warm void, bone ink and one solar accent.
  - Chamfered keys, HUD frames with corner ticks, tick-ruler sliders, a reticle cursor and an altimeter rail.
  - The accent colour **heats up as your simulated 2100 warms**.

## Accuracy policy

The site separates three kinds of content and labels each:

| | What it is | Where it lives |
|---|---|---|
| **Observed** | Measurements and published assessments, checked Dec 2026. Every one has a source marker that links to the source list. | `src/facts.js` (single source of truth) |
| **Modelled** | TERRA model output: simulator, insights, planner, AI answers. Educational, global-mean, not a forecast. | `src/model.js` |
| **Illustrative** | Globe colours, biomes, city lights, heat glow and shoreline glow. Coastlines are real (Natural Earth 1:50m), and the Arctic ice area matches the model. | `src/earth.js` |

`npm test` enforces calibration against published numbers:

| Check | Published | TERRA |
|---|---|---|
| CO₂ 2025, global mean | 425.6 ppm (NOAA) | ≈427 |
| Human-induced warming 2025 | 1.37 °C (IGCC 2025) | ≈1.43 |
| Sea level 1901–2018 | 20 cm (IPCC AR6) | ≈20 |
| Arctic Sept. ice 2025 | 4.60 M km² (NSIDC) | ≈4.35 |
| Current policies, 2100 | ≈2.7 °C (CAT 2026) | ≈2.66 |
| All pledges, 2100 | ≈2.1 °C (CAT 2026) | ≈2.08 |
| 1.5 °C crossed (current trends) | ~2030 (IGCC / CAT) | 2028 |

Climate sensitivity runs across IPCC AR6's likely range (2.5 / 3 / 4 °C). The 1.5 °C budget is 130 Gt CO₂ from 2026 (IGCC 2025).

## What's inside

- **Living Earth.** Real coastlines and ice sheets are rasterised on the GPU. Arctic sea ice is a polar cap whose area equals the model's September extent. Atmosphere, CO₂ haze and warming respond to the model year by year. There's a warming-stripes halo and cinematic bloom.
- **The Carbon Bathtub (3D).** CO₂ as a stock: emissions fill it, sinks drain it. Scroll fills it from 1850 to 2025, then you play three futures.
- **Sector Pillars (3D).** Emissions by sector today, then morphing into 2050 and 2100 under your plan.
- **Simulator.** 8 levers with couplings (EVs only as clean as the grid), 5 presets tuned to published assessments, an uncertainty band, impact meters with honest caveats, and a century timeline.
- **Copilot.** Marginal-impact ranking of your next best move.
- **Goal-seeking planner.** Searches hundreds of model runs for the least-effort path to 1.5 / 1.7 / 2.0 °C under four strategies. The effort weights are shown as value judgements, not facts.
- **Insights.** Generated from counterfactual runs: cost of a 10-year delay, fastest brake on near-term warming, budget exhaustion year, biggest source left in 2050, EVs on a dirty grid, sensitivity risk, removal dependence. You can copy or download it as a shareable climate brief.
- **Ask TERRA (Claude).** A tool-using analyst (`claude-opus-5-5`, adaptive thinking, server-side fallbacks). It answers only with numbers from tools: `run_scenario`, `plan_for_target`, `get_state`, `apply_levers`, and `get_facts` for the sourced fact sheet. It labels model vs observed results, and says so when TERRA doesn't model something.

## Run it

```powershell
npm install
npm run dev      # http://localhost:5273
npm test         # climate calibration · Ask TERRA tool loop · Daily Steer solvability · ERA5 maths
npm run build    # static site in dist/
```

**Ask TERRA key.** It uses your own Anthropic API key, entered in the page. The key stays in the browser's localStorage and goes directly to api.anthropic.com. **Before a public deployment**, put a small server-side proxy in front of the API so visitors don't need keys and no key is ever exposed in a browser.

## Data licences (check before commercial use)

- **Free to use:** NASA GIBS imagery, NASA EONET and USGS data are public domain.
- **OpenStreetMap data (ODbL):** served via OpenFreeMap. Attribution is required.
- **Open-Meteo (CC BY 4.0):** the free API is for non-commercial use. A commercial plan is needed beyond that.
- **Sentinel-2 cloudless (EOX):** CC BY-NC-SA 4.0, non-commercial only.
- **Nominatim:** use is light, cached and attributed, which its policy requires; it is rate-limited to one request per second.

## Stack

Vite · Three.js (custom GLSL) · GSAP + ScrollTrigger · Lenis · d3-geo + world-atlas (Natural Earth) · @anthropic-ai/sdk

```
src/facts.js     verified fact sheet with sources (observed numbers only)
src/model.js     climate engine (pure JS, testable in Node)
src/planner.js   goal-seeking planner
src/insights.js  insight engine + shareable brief
src/ai.js        Ask TERRA: Claude tool-use loop
src/earth.js     real-geography planet, atmosphere, ice, CO₂ haze, stripes ring
src/scenes.js    3D carbon bathtub, 3D sector pillars
src/main.js      story choreography and UI
tests/           calibration suite, AI loop test
```

## References

Joos et al. 2013 · Myhre et al. 1998 · Geoffroy et al. 2013 · Rahmstorf 2007 · IPCC AR6 WG1 & SR1.5 ·
Forster et al. 2026 (IGCC 2025) · Global Carbon Budget 2025 · Climate Action Tracker 2026 · NOAA GML ·
NSIDC · NASA · IEA (Electricity 2025, Global EV Outlook 2026, Global Methane Tracker 2025) · IRENA ·
BloombergNEF · WRI Global Forest Watch · Lenton et al. 2023 · UN WPP 2024.

> TERRA is an educational model for building intuition, not a forecast.
