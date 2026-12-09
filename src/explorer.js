/* TERRA · Explorer — dive from orbit to any street on Earth.
   MapLibre GL globe, real data only:
   · Atlas: OpenStreetMap vectors (OpenFreeMap), real bathymetry + elevation tint and hillshade from
     terrain tiles (AWS / Mapzen Terrain Tiles), Natural Earth coastlines. Crisp at every zoom.
   · Satellite: Sentinel-2 cloudless 2023 (EOX). · Night: NASA VIIRS Black Marble.
   · Live: day/night terminator + twilight bands and sun lighting from solar geometry; NASA EONET events;
     USGS earthquakes. Click anywhere for a live climate dossier of that exact point. */

import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-50m.json';
import { geocode, reverse, weather, airQuality, climateHistory, eonet, quakes, EONET_COLORS, WMO, aqiCategory } from './live.js';
import { stripeColor } from './earth.js';
import { solar, sunAt, darkness } from './sun.js';

const FONT = { r: ['Noto Sans Regular'], b: ['Noto Sans Bold'], i: ['Noto Sans Italic'] };
const INK = '#ede8df', INK2 = 'rgba(237,232,223,0.64)', VOID = '#05060a', SOLAR = '#ff5b1f', GLACIER = '#a8e6ff';
const DEM = ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'];

export { TOUR } from './explorer-tour.js';
import { TOUR } from './explorer-tour.js';
import { MISSIONS } from './missions.js';

const LEVEL = (z) => (z < 2.5 ? 'Planet' : z < 4 ? 'Continent' : z < 6 ? 'Country' : z < 8.5 ? 'Region' : z < 11.5 ? 'City' : z < 14.5 ? 'District' : 'Street');

// Elevation palettes (metres). Negative = sea floor from the terrain model's bathymetry.
const RELIEF = ['interpolate', ['linear'], ['elevation'],
  -10000, '#010309', -6000, '#020916', -4000, '#03132a', -2500, '#061c3b', -1000, '#0a2a52', -200, '#0f3c6c', -20, '#16507f', 0, '#18241f',
  150, '#1d2a20', 500, '#26301f', 1000, '#353526', 1800, '#474234', 2800, '#625a4b', 4000, '#8f877b', 5200, '#d9d4cc', 6500, '#f4f1ec'];

function buildStyle() {
  const countries = feature(world, world.objects.countries);
  countries.features.forEach((f, i) => (f.id = i + 1));
  const coast = mesh(world, world.objects.land);
  const empty = { type: 'FeatureCollection', features: [] };
  const atlasOnly = { visibility: 'visible' };
  return {
    version: 8,
    projection: { type: 'globe' },
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sky: {
      'sky-color': '#03050a', 'horizon-color': '#16233d', 'fog-color': '#0a1220',
      'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.75, 'fog-ground-blend': 0.3,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 8, 0],
    },
    light: { anchor: 'map', color: '#fff6ea', intensity: 0.42, position: [1.4, 210, 40] },
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© <a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' },
      sat: { type: 'raster', tileSize: 256, maxzoom: 14, tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2023_3857/default/g/{z}/{y}/{x}.jpg'], attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless 2023</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2023)' },
      bm: { type: 'raster', tileSize: 256, maxzoom: 8, tiles: ['https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg'], attribution: 'NASA Blue Marble · GIBS' },
      lights: { type: 'raster', tileSize: 256, maxzoom: 8, tiles: ['https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png'], attribution: 'NASA Black Marble · GIBS' },
      dem: { type: 'raster-dem', tileSize: 256, maxzoom: 15, encoding: 'terrarium', tiles: DEM, attribution: 'Terrain Tiles (Mapzen / AWS Open Data)' },
      dem2: { type: 'raster-dem', tileSize: 256, maxzoom: 15, encoding: 'terrarium', tiles: DEM },
      countries: { type: 'geojson', data: countries },
      coast: { type: 'geojson', data: coast },
      night: { type: 'geojson', data: empty },
      terminator: { type: 'geojson', data: empty },
      events: { type: 'geojson', data: empty },
      quakes: { type: 'geojson', data: empty },
      focus: { type: 'geojson', data: empty },
      cities: { type: 'geojson', data: empty },
    },
    terrain: { source: 'dem', exaggeration: 1.4 },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': VOID } },
      // ── base imagery per mode
      // true colour at planet → country scale (deserts look like deserts), crisp elevation detail closer in
      { id: 'bm', type: 'raster', source: 'bm', layout: atlasOnly, paint: { 'raster-saturation': -0.1, 'raster-contrast': 0.08, 'raster-brightness-max': 0.92, 'raster-fade-duration': 300 } },
      { id: 'relief', type: 'color-relief', source: 'dem2', layout: atlasOnly, paint: { 'color-relief-color': RELIEF, 'color-relief-opacity': ['interpolate', ['linear'], ['zoom'], 6.5, 0, 9, 0.9] } },
      { id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' }, paint: { 'raster-saturation': -0.05, 'raster-contrast': 0.06, 'raster-fade-duration': 300 } },
      { id: 'lights', type: 'raster', source: 'lights', layout: { visibility: 'none' }, paint: { 'raster-contrast': 0.2 } },
      { id: 'hill', type: 'hillshade', source: 'dem2', paint: { 'hillshade-exaggeration': 0.55, 'hillshade-shadow-color': '#000000', 'hillshade-highlight-color': 'rgba(255,246,234,0.55)', 'hillshade-accent-color': '#0b0d10', 'hillshade-illumination-anchor': 'map' } },
      { id: 'lowcoast', type: 'color-relief', source: 'dem2', layout: { visibility: 'none' }, paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], -0.5, 'rgba(0,0,0,0)', 0, 'rgba(255,91,31,0)', 0.5, 'rgba(255,91,31,0.6)', 10, 'rgba(255,91,31,0.4)', 10.5, 'rgba(0,0,0,0)'] } },
      // ── atlas vectors (crisp at every zoom)
      { id: 'a-landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', minzoom: 4, layout: atlasOnly, paint: { 'fill-color': ['match', ['get', 'class'], 'wood', '#1d3324', 'grass', '#24321f', 'ice', '#dfe6ec', 'sand', '#4a4032', 'wetland', '#1c3330', '#202620'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0, 7, ['match', ['get', 'class'], 'ice', 0.6, 0.28]] } },
      { id: 'a-landuse', type: 'fill', source: 'omt', 'source-layer': 'landuse', minzoom: 9, layout: atlasOnly, paint: { 'fill-color': ['match', ['get', 'class'], 'residential', '#1a1c21', 'industrial', '#1e1b18', 'commercial', '#1d1b1f', '#191b1e'], 'fill-opacity': 0.75 } },
      { id: 'a-park', type: 'fill', source: 'omt', 'source-layer': 'park', minzoom: 9, layout: atlasOnly, paint: { 'fill-color': '#1d3324', 'fill-opacity': 0.6 } },
      { id: 'a-water', type: 'fill', source: 'omt', 'source-layer': 'water', layout: atlasOnly, paint: { 'fill-color': ['interpolate', ['linear'], ['zoom'], 4, '#0b2848', 10, '#0d2f52', 15, '#0f365c'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3.5, 0, 6.5, 0.92] } },
      { id: 'a-waterway', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 7, layout: atlasOnly, paint: { 'line-color': '#1a4a74', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.4, 14, 2.4] } },
      { id: 'coast', type: 'line', source: 'coast', maxzoom: 7, paint: { 'line-color': 'rgba(168,230,255,0.55)', 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.5, 6, 1.1] } },
      // ── roads
      { id: 'road-major', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 6, filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['interpolate', ['linear'], ['zoom'], 6, 'rgba(237,232,223,0.22)', 12, 'rgba(237,232,223,0.5)'], 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 6, 0.4, 11, 1.4, 16, 7] } },
      { id: 'road-minor', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 12, filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary', 'minor', 'service', 'street']]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': 'rgba(237,232,223,0.2)', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 12, 0.3, 17, 4.5] } },
      // ── 3D buildings, lit by the real sun
      { id: 'buildings', type: 'fill-extrusion', source: 'omt', 'source-layer': 'building', minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true], paint: {
        'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#2b2d33', 30, '#4b4e57', 90, '#8d8880', 200, '#d6cfc2', 380, '#f2e6d8'],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.3, ['coalesce', ['get', 'render_height'], 8]],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true } },
      // ── live day / night
      { id: 'night', type: 'fill', source: 'night', paint: { 'fill-color': '#01030a', 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, ['match', ['get', 'h'], 0, 0.3, -6, 0.17, -12, 0.13, 0.12], 8.5, 0] } },
      { id: 'terminator', type: 'line', source: 'terminator', maxzoom: 7, paint: { 'line-color': '#ff8a4c', 'line-width': 1.2, 'line-blur': 1.5, 'line-opacity': 0.55 } },
      // ── borders
      { id: 'countries-fill', type: 'fill', source: 'countries', paint: { 'fill-color': INK, 'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.06, 0] } },
      { id: 'countries-hover', type: 'line', source: 'countries', paint: { 'line-color': INK, 'line-width': 1.6, 'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.9, 0] } },
      { id: 'b-state', type: 'line', source: 'omt', 'source-layer': 'boundary', minzoom: 3.5, filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': 'rgba(237,232,223,0.32)', 'line-dasharray': [3, 2], 'line-width': ['interpolate', ['linear'], ['zoom'], 3.5, 0.4, 9, 1.1] } },
      { id: 'b-country', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': 'rgba(237,232,223,0.75)', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 8, 1.4], 'line-dasharray': ['case', ['==', ['get', 'disputed'], 1], ['literal', [2, 2]], ['literal', [1, 0]]] } },
      // ── live data
      { id: 'quakes', type: 'circle', source: 'quakes', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['get', 'mag'], 4.5, 4, 7, 16], 'circle-color': 'rgba(255,75,62,0.18)', 'circle-stroke-color': '#ff4b3e', 'circle-stroke-width': 1.1 } },
      { id: 'events-halo', type: 'circle', source: 'events', paint: { 'circle-radius': 10, 'circle-color': ['get', 'color'], 'circle-opacity': 0.25, 'circle-blur': 0.7 } },
      { id: 'events', type: 'circle', source: 'events', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 3, 8, 5.5], 'circle-color': ['get', 'color'], 'circle-stroke-color': VOID, 'circle-stroke-width': 1.2 } },
      { id: 'cities-halo', type: 'circle', source: 'cities', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 9, 8, 22], 'circle-color': ['get', 'color'], 'circle-opacity': 0.22, 'circle-blur': 0.8 } },
      { id: 'cities', type: 'circle', source: 'cities', layout: { visibility: 'none' }, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 3.5, 8, 8], 'circle-color': ['get', 'color'], 'circle-stroke-color': VOID, 'circle-stroke-width': 1.2 } },
      { id: 'focus', type: 'circle', source: 'focus', paint: { 'circle-radius': 8, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': INK, 'circle-stroke-width': 1.5 } },
      // ── labels: one typeface, strict hierarchy
      { id: 'l-water', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT.i, 'text-size': ['match', ['get', 'class'], 'ocean', 14, 'sea', 11.5, 11], 'text-letter-spacing': ['match', ['get', 'class'], 'ocean', 0.35, 0.12], 'text-transform': ['match', ['get', 'class'], 'ocean', 'uppercase', 'none'], 'text-max-width': 6 }, paint: { 'text-color': GLACIER, 'text-opacity': 0.7 } },
      // only prominent summits: tallest first, generous spacing, more appear as you zoom in
      { id: 'l-peak', type: 'symbol', source: 'omt', 'source-layer': 'mountain_peak', minzoom: 9.5, filter: ['all', ['has', 'ele'], ['has', 'name'], ['>=', ['get', 'ele'], ['step', ['zoom'], 6000, 10.5, 3000, 12, 1500, 13.5, 0]]], layout: { 'text-field': ['concat', ['coalesce', ['get', 'name:en'], ['get', 'name']], '\n', ['number-format', ['get', 'ele'], { locale: 'en' }], ' m'], 'text-font': FONT.r, 'text-size': 11, 'text-line-height': 1.35, 'symbol-sort-key': ['-', 0, ['get', 'ele']], 'text-padding': 28, 'icon-allow-overlap': false }, paint: { 'text-color': INK, 'text-halo-color': 'rgba(5,6,10,0.8)', 'text-halo-width': 1.4 } },
      { id: 'l-peak-dot', type: 'circle', source: 'omt', 'source-layer': 'mountain_peak', minzoom: 9.5, filter: ['all', ['has', 'ele'], ['>=', ['get', 'ele'], ['step', ['zoom'], 6000, 10.5, 3000, 12, 1500, 13.5, 0]]], paint: { 'circle-radius': 2.5, 'circle-color': SOLAR, 'circle-stroke-color': VOID, 'circle-stroke-width': 1 } },
      { id: 'l-village', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 11.5, filter: ['in', ['get', 'class'], ['literal', ['village', 'suburb', 'neighbourhood']]], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT.r, 'text-size': 11 }, paint: { 'text-color': INK2, 'text-halo-color': VOID, 'text-halo-width': 1.1 } },
      { id: 'l-town', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 8, filter: ['==', ['get', 'class'], 'town'], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT.r, 'text-size': 11.5 }, paint: { 'text-color': INK, 'text-halo-color': VOID, 'text-halo-width': 1.2 } },
      { id: 'l-city', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 3.5, filter: ['==', ['get', 'class'], 'city'], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': ['case', ['==', ['get', 'capital'], 2], ['literal', FONT.b], ['literal', FONT.r]], 'text-size': ['interpolate', ['linear'], ['zoom'], 3.5, 10.5, 8, 15, 12, 19], 'symbol-sort-key': ['get', 'rank'], 'text-padding': 6 }, paint: { 'text-color': INK, 'text-halo-color': VOID, 'text-halo-width': 1.4 } },
      { id: 'l-state', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 4, maxzoom: 8, filter: ['==', ['get', 'class'], 'state'], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT.r, 'text-size': 10, 'text-transform': 'uppercase', 'text-letter-spacing': 0.24, 'text-max-width': 8 }, paint: { 'text-color': INK2, 'text-halo-color': VOID, 'text-halo-width': 1 } },
      { id: 'l-country', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 1.4, maxzoom: 7, filter: ['==', ['get', 'class'], 'country'], layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': FONT.b, 'text-size': ['interpolate', ['linear'], ['zoom'], 1.4, 9, 5, 14], 'text-transform': 'uppercase', 'text-letter-spacing': 0.34, 'text-max-width': 7 }, paint: { 'text-color': INK, 'text-halo-color': VOID, 'text-halo-width': 1.4 } },
      { id: 'l-cities', type: 'symbol', source: 'cities', layout: { visibility: 'none', 'text-field': ['get', 'label'], 'text-font': FONT.b, 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-allow-overlap': false, 'symbol-sort-key': ['get', 'rank'] }, paint: { 'text-color': ['get', 'color'], 'text-halo-color': VOID, 'text-halo-width': 1.5 } },
      { id: 'l-events', type: 'symbol', source: 'events', minzoom: 3.5, layout: { 'text-field': ['get', 'title'], 'text-font': FONT.r, 'text-size': 10.5, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-max-width': 10 }, paint: { 'text-color': ['get', 'color'], 'text-halo-color': VOID, 'text-halo-width': 1.3 } },
    ],
  };
}

const MODE_LAYERS = { atlas: ['bm', 'relief', 'a-landcover', 'a-landuse', 'a-park', 'a-water', 'a-waterway'], satellite: ['sat'], night: ['lights'] };
const LAYER_GROUPS = {
  borders: ['b-state', 'b-country', 'countries-hover', 'coast'],
  labels: ['l-water', 'l-peak', 'l-peak-dot', 'l-village', 'l-town', 'l-city', 'l-state', 'l-country'],
  events: ['events-halo', 'events', 'l-events'],
  quakes: ['quakes'],
  buildings: ['buildings'],
  lowcoast: ['lowcoast'],
  daynight: ['night', 'terminator'],
};

export function createExplorer({ onClose, onSetPlace, getPlace, getSeaRise } = {}) {
  const root = document.getElementById('explorer');
  const $ = (s) => root.querySelector(s);
  let map = null, ready = null, hoverId = null, focus = null, mode = 'atlas';
  let hourOffset = 0, orbiting = false, userBusy = false;

  const when = () => new Date(Date.now() + hourOffset * 3600e3);

  function ensureMap(center, zoom) {
    if (map) return ready;
    map = new maplibregl.Map({ container: 'map', style: buildStyle(), center, zoom, attributionControl: { compact: true }, maxPitch: 82, canvasContextAttributes: { antialias: true }, fadeDuration: 200 });
    ready = new Promise((res) => map.once('load', res));
    map.on('style.load', () => map.setProjection({ type: 'globe' }));
    map.on('mousemove', onMove);
    map.on('click', onClick);
    map.on('movestart', (e) => { if (e.originalEvent || mission) root.classList.add('moving'); });
    map.on('moveend', () => { root.classList.remove('moving'); updateSun(); });
    map.on('rotate', () => ($('#xp-compass').style.transform = `rotate(${-map.getBearing()}deg)`));
    ['mousedown', 'touchstart', 'wheel', 'dragstart'].forEach((ev) => map.on(ev, () => { userBusy = true; if (orbiting) setOrbit(false); if (mission) { clearTimeout(mission.timer); mission.auto = false; $('#mb-auto').textContent = 'Play'; } }));
    map.on('mouseup', () => (userBusy = false));
    ready.then(() => { updateDayNight(); updateSun(); loadLive(); setInterval(() => { if (!hourOffset) { updateDayNight(); updateSun(); } }, 60e3); });
    // pulse live markers + orbit
    const t0 = performance.now();
    (function frame() {
      requestAnimationFrame(frame);
      if (!root.classList.contains('open') || !map.isStyleLoaded()) return;
      const t = ((performance.now() - t0) / 1700) % 1;
      map.setPaintProperty('events-halo', 'circle-radius', 6 + t * 22);
      map.setPaintProperty('events-halo', 'circle-opacity', 0.4 * (1 - t));
      map.setPaintProperty('focus', 'circle-radius', 8 + Math.sin(t * Math.PI * 2) * 2.5);
      if (orbiting && !map.isMoving() && !userBusy) map.setBearing(map.getBearing() + 0.05);
    })();
    return ready;
  }

  /* ── live sky ── */
  function updateDayNight() {
    const d = when();
    map.getSource('night').setData({ type: 'FeatureCollection', features: [0, -6, -12, -18].map((h) => darkness(d, h)) });
    const ring = darkness(d, 0).geometry.coordinates[0].slice(0, -3);
    map.getSource('terminator').setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: ring } });
  }
  function updateSun() {
    if (!map) return;
    const c = map.getCenter(), d = when();
    const { alt, az } = sunAt(c.lat, c.lng, d);
    const up = alt > 0;
    map.setLight({ anchor: 'map', position: [1.4, az, Math.max(8, 90 - Math.max(alt, 4))], intensity: up ? 0.35 + Math.min(alt, 50) / 200 : 0.12, color: up ? (alt < 12 ? '#ffc79a' : '#fff6ea') : '#8ea6d8' });
    map.setPaintProperty('hill', 'hillshade-illumination-direction', up ? az : 315);
    const s = solar(d);
    $('#xp-sun').innerHTML = `☀ <b>${up ? alt.toFixed(0) + '°' : 'below horizon'}</b> here · UTC ${d.toISOString().slice(11, 16)}${hourOffset ? ` (${hourOffset > 0 ? '+' : ''}${hourOffset}h)` : ''} · overhead at ${Math.abs(s.subLat).toFixed(1)}°${s.subLat >= 0 ? 'N' : 'S'}`;
  }

  /* ── interaction ── */
  function onMove(e) {
    const { lat, lng } = e.lngLat;
    $('#xp-readout').innerHTML = `<b>${Math.abs(lat).toFixed(3)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lng).toFixed(3)}°${lng >= 0 ? 'E' : 'W'}</b><span class="lvl">${LEVEL(map.getZoom())}</span><span>z ${map.getZoom().toFixed(1)}</span>`;
    const f = map.queryRenderedFeatures(e.point, { layers: ['countries-fill'] })[0];
    const id = f?.id ?? null;
    if (id !== hoverId) {
      if (hoverId != null) map.setFeatureState({ source: 'countries', id: hoverId }, { hover: false });
      if (id != null && map.getZoom() < 7) map.setFeatureState({ source: 'countries', id }, { hover: true });
      hoverId = id;
    }
    map.getCanvas().style.cursor = map.queryRenderedFeatures(e.point, { layers: ['events', 'quakes'] }).length ? 'pointer' : '';
  }
  function onClick(e) {
    const ev = map.queryRenderedFeatures(e.point, { layers: ['events', 'quakes'] })[0];
    if (ev) {
      const p = ev.properties;
      new maplibregl.Popup({ closeButton: false, offset: 12, maxWidth: '280px' }).setLngLat(e.lngLat).setHTML(p.mag
        ? `<b>M${(+p.mag).toFixed(1)} earthquake</b><br>${esc(p.place)}<br><small>${new Date(+p.time).toUTCString()} · USGS</small>`
        : `<b>${esc(p.title)}</b><br>${esc(p.catTitle)} · ${new Date(p.date).toUTCString().slice(0, 16)}<br><small>NASA EONET${p.link ? ` · <a href="${p.link}" target="_blank" rel="noopener">source</a>` : ''}</small>`).addTo(map);
      return;
    }
    dossier({ lat: e.lngLat.lat, lon: e.lngLat.lng });
  }

  async function loadLive() {
    const legend = $('#xp-legend');
    try {
      const evs = await eonet();
      map.getSource('events').setData({ type: 'FeatureCollection', features: evs.map((e) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [e.lon, e.lat] }, properties: { ...e, color: EONET_COLORS[e.cat] || INK } })) });
      const counts = {};
      evs.forEach((e) => (counts[e.cat] = counts[e.cat] || { n: 0, t: e.catTitle }) && counts[e.cat].n++);
      legend.innerHTML = Object.entries(counts).sort((a, b) => b[1].n - a[1].n).slice(0, 4).map(([k, v]) => `<span><i style="background:${EONET_COLORS[k] || INK}"></i>${v.n} ${esc(v.t)}</span>`).join('') + '<span class="src">Live · NASA EONET</span>';
    } catch { legend.innerHTML = '<span>Live events unavailable</span>'; }
    try {
      const q = await quakes();
      map.getSource('quakes').setData({ type: 'FeatureCollection', features: q.map((x) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x.lon, x.lat] }, properties: x })) });
    } catch {}
  }

  function setMode(m) {
    mode = m;
    // satellite keeps the terrain-tinted relief underneath, so tiles still loading never show as black holes
    const on = new Set([...MODE_LAYERS[m], ...(m === 'satellite' ? ['bm'] : [])]);
    new Set(Object.values(MODE_LAYERS).flat()).forEach((id) => map.setLayoutProperty(id, 'visibility', on.has(id) ? 'visible' : 'none'));
    map.setPaintProperty('hill', 'hillshade-exaggeration', m === 'atlas' ? 0.55 : m === 'night' ? 0.08 : 0.15);
    const dn = $('[data-layer="daynight"]').checked && m !== 'night';
    LAYER_GROUPS.daynight.forEach((id) => map.setLayoutProperty(id, 'visibility', dn ? 'visible' : 'none'));
    root.querySelectorAll('#xp-modes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
  }
  function setLayer(name, on) {
    if (name === 'terrain') { map.setTerrain(on ? { source: 'dem', exaggeration: 1.4 } : null); return; }
    if (name === 'daynight' && mode === 'night') on = false;
    (LAYER_GROUPS[name] || []).forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'));
  }
  function setOrbit(on) { orbiting = on; $('#xp-orbit').classList.toggle('on', on); }

  /* ── missions: guided sequences over real data ── */
  let mission = null; // { def, stops, i, auto, timer, token }
  const missionCtx = {
    getPlace: () => getPlace?.() || null,
    getSeaRise: () => getSeaRise?.() ?? null,
    setCities: (rows) => map.getSource('cities').setData({ type: 'FeatureCollection', features: rows.map((r, k) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [r.lon, r.lat] }, properties: { ...r, rank: k } })) }),
  };
  function syncLayer(name, on) { const box = $(`[data-layer="${name}"]`); if (box) box.checked = on; setLayer(name, on); }
  function showCities(on) { ['cities', 'cities-halo', 'l-cities'].forEach((id) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')); }
  function renderMissionList() {
    $('#xp-mlist').innerHTML = MISSIONS.map((m, i) => `<button class="xm" data-mission="${m.id}"><span class="xm-i">${m.icon}</span><span class="xm-t"><small class="mono">${String(i + 1).padStart(2, '0')} · ${esc(m.kicker)}</small><b>${esc(m.title)}</b><em>${esc(m.why)}</em></span><span class="xm-go mono">↗</span></button>`).join('');
  }
  async function startMission(id) {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return;
    stopMission(true);
    $('#xp-missions').hidden = true;
    $('#xp-layers').hidden = true;
    const token = {};
    mission = { def, stops: null, i: -1, auto: true, timer: null, token };
    $('#xp-mbar').hidden = false;
    $('#mb-title').textContent = def.title;
    $('#mb-step').textContent = 'loading live data…';
    let stops = null;
    try { stops = await def.stops(missionCtx); } catch { stops = []; }
    if (mission?.token !== token) return;
    if (!stops) { // "Check my place" without a place yet
      stopMission();
      caption({ kicker: 'Check my place', title: 'Where is home?', cap: 'Search your city above, then press "Make my place" in its dossier, or set it in Today on Earth.', foot: '' });
      $('#xp-q').focus();
      return;
    }
    if (!stops.length) { stopMission(); caption({ kicker: def.title, title: 'Live data unavailable', cap: 'The data service did not answer. Try again in a minute.', foot: '' }); return; }
    mission.stops = stops;
    goStop(0);
  }
  function goStop(i) {
    if (!mission?.stops) return;
    const s = mission.stops[(i + mission.stops.length) % mission.stops.length];
    mission.i = (i + mission.stops.length) % mission.stops.length;
    clearTimeout(mission.timer);
    setOrbit(false);
    if (s.mode) setMode(s.mode);
    Object.entries(s.layers || {}).forEach(([k, v]) => syncLayer(k, v));
    showCities(!!s.cities);
    if (s.dossier) dossier({ lat: s.c[1], lon: s.c[0] }, s.dossier); else $('#xp-dossier').hidden = true;
    caption(s);
    $('#mb-step').textContent = `${mission.i + 1} / ${mission.stops.length}`;
    map.flyTo({ center: s.c, zoom: s.z, pitch: s.p ?? 40, bearing: s.b ?? 0, duration: 6000, curve: 1.45, essential: true });
    const token = mission.token;
    map.once('moveend', () => {
      if (mission?.token !== token) return;
      if (s.orbit || mission.auto) setOrbit(true);
      if (mission.auto && mission.i < mission.stops.length - 1) mission.timer = setTimeout(() => mission?.token === token && goStop(mission.i + 1), 7000);
    });
  }
  function stopMission(silent) {
    if (!mission) return;
    clearTimeout(mission.timer);
    mission = null;
    $('#xp-mbar').hidden = true;
    setOrbit(false);
    if (!silent) caption(null);
    showCities(false);
  }
  function caption(t) {
    const el = $('#xp-caption');
    if (!t) { el.classList.remove('show'); return; }
    el.innerHTML = `<span class="mono" style="${t.color ? `color:${t.color}` : ''}">${esc(t.kicker || '')}</span><h3>${esc(t.title)}</h3><p>${esc(t.cap || '')}</p>${t.foot ? `<small class="mono">${esc(t.foot)}</small>` : ''}`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  /* ── dossier: live climate briefing for any point on Earth ── */
  async function dossier(pt, known) {
    const box = $('#xp-dossier');
    box.hidden = false;
    focus = pt;
    map.getSource('focus').setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [pt.lon, pt.lat] }, properties: {} }] });
    box.innerHTML = `<button class="x-close mono" data-x>Close ✕</button><h2>…</h2><p class="sub">${fmtCoord(pt.lat, pt.lon)}</p><p class="muted mono">Reading live data…</p>`;
    const place = known || (await reverse(pt.lat, pt.lon));
    const [wx, aq, hist] = await Promise.allSettled([weather(pt.lat, pt.lon), airQuality(pt.lat, pt.lon), climateHistory(pt.lat, pt.lon)]);
    if (focus !== pt) return;
    const W = wx.value, A = aq.value?.current, H = hist.value;
    const md = (W?.daily?.time?.[0] || new Date().toISOString()).slice(5, 10);
    const tmax = W?.daily?.temperature_2m_max?.[0], normal = H?.normals?.[md];
    const anom = tmax != null && normal != null ? tmax - normal : null;
    const cat = aqiCategory(A?.us_aqi);
    const sun = sunAt(pt.lat, pt.lon, when());
    box.innerHTML = `
      <button class="x-close mono" data-x>Close ✕</button>
      <p class="kicker mono">Place dossier · live</p>
      <h2>${esc(place.name)}</h2>
      <p class="sub">${[place.admin1, place.country].filter(Boolean).map(esc).join(' · ')}<br>${fmtCoord(pt.lat, pt.lon)}${W?.elevation != null ? ` · ${Math.round(W.elevation)} m` : ''} · sun ${sun.alt > 0 ? sun.alt.toFixed(0) + '° up' : 'down'}</p>
      <div class="dx-grid">
        ${W ? `<div><label>Now</label><b>${Math.round(W.current.temperature_2m)}°</b><small>${WMO[W.current.weather_code] || ''}</small></div>` : ''}
        ${anom != null ? `<div><label>vs normal</label><b style="color:${anom >= 0.5 ? 'var(--solar)' : anom <= -0.5 ? 'var(--glacier)' : 'var(--ink)'}">${anom >= 0 ? '+' : '−'}${Math.abs(anom).toFixed(1)}°</b><small>high ${tmax.toFixed(0)}° vs ${normal.toFixed(0)}°</small></div>` : ''}
        ${A ? `<div><label>Air · AQI</label><b>${A.us_aqi ?? '—'}</b><small>${cat.label}</small></div>` : ''}
        ${H ? `<div><label>Warming</label><b>${H.warming >= 0 ? '+' : ''}${H.warming.toFixed(1)}°</b><small>since 1951–80</small></div>` : ''}
      </div>
      ${H ? `<canvas data-stripes></canvas><p class="note">ERA5 annual means 1950–2025. Trend since 1975: ${H.trendPerDecade >= 0 ? '+' : ''}${H.trendPerDecade.toFixed(2)} °C per decade. Warmest years: ${H.warmest.slice(0, 3).join(', ')}.</p>` : '<p class="note">Climate history unavailable for this point.</p>'}
      ${A ? `<p class="note">${cat.advice}</p>` : ''}
      <div class="dx-actions"><button class="btn btn-glow" data-fly><span class="k-idx">◎</span><span>Fly in 3D</span></button><button class="btn btn-ghost" data-home><span class="k-idx">⌂</span><span>Make my place</span></button></div>
      <p class="note muted">Open-Meteo (forecast, CAMS, ERA5) · OpenStreetMap Nominatim</p>`;
    if (H) drawStripes(box.querySelector('[data-stripes]'), H);
  }
  function drawStripes(c, H) {
    const dpr = Math.min(devicePixelRatio, 2);
    c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr;
    const g = c.getContext('2d'), n = H.annual.length, w = c.width / n;
    H.annual.forEach((a, i) => { g.fillStyle = `rgb(${stripeColor(0.8 + (a.t - H.base) * 0.9).join(',')})`; g.fillRect(Math.floor(i * w), 0, Math.ceil(w) + 1, c.height); });
  }

  /* ── wiring ── */
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) { $('#xp-dossier').hidden = true; focus = null; map.getSource('focus').setData({ type: 'FeatureCollection', features: [] }); }
    if (e.target.closest('[data-fly]') && focus) map.flyTo({ center: [focus.lon, focus.lat], zoom: 15, pitch: 66, bearing: -25, duration: 5200, essential: true });
    if (e.target.closest('[data-home]') && focus) reverse(focus.lat, focus.lon).then((p) => onSetPlace?.({ ...p, lat: focus.lat, lon: focus.lon }));
    const t = e.target.closest('[data-tour]');
    if (t) { const s = TOUR[+t.dataset.tour]; stopMission(true); $('#xp-layers').hidden = true; caption({ kicker: 'Fly to', title: s.n, cap: s.cap }); map.flyTo({ center: s.c, zoom: s.z, pitch: s.p, bearing: s.b, duration: 6500, curve: 1.5, essential: true }); map.once('moveend', () => { setOrbit(true); setTimeout(() => !mission && caption(null), 6000); }); }
    const ms = e.target.closest('[data-mission]');
    if (ms) startMission(ms.dataset.mission);
    const m = e.target.closest('[data-mode]');
    if (m) setMode(m.dataset.mode);
  });
  $('#xp-layers').addEventListener('change', (e) => { const i = e.target.closest('[data-layer]'); if (i) setLayer(i.dataset.layer, i.checked); });
  $('#xp-tour').innerHTML = TOUR.map((t, i) => `<button class="chip" data-tour="${i}">${t.n}</button>`).join('');
  $('#xp-back').addEventListener('click', () => close());
  $('#xp-zin').addEventListener('click', () => map.zoomIn({ duration: 400 }));
  $('#xp-zout').addEventListener('click', () => map.zoomOut({ duration: 400 }));
  $('#xp-north').addEventListener('click', () => map.easeTo({ bearing: 0, duration: 600 }));
  $('#xp-3d').addEventListener('click', () => map.easeTo({ pitch: map.getPitch() > 20 ? 0 : 62, duration: 900 }));
  $('#xp-orbit').addEventListener('click', () => setOrbit(!orbiting));
  $('#xp-layers-btn').addEventListener('click', () => ($('#xp-layers').hidden = !$('#xp-layers').hidden));
  $('#xp-tour-btn').addEventListener('click', () => (mission ? stopMission() : startMission('wonders')));
  $('#xp-missions-btn').addEventListener('click', () => { $('#xp-missions').hidden = !$('#xp-missions').hidden; $('#xp-layers').hidden = true; });
  $('#mb-next').addEventListener('click', () => mission && goStop(mission.i + 1));
  $('#mb-prev').addEventListener('click', () => mission && goStop(mission.i - 1));
  $('#mb-auto').addEventListener('click', () => { if (!mission) return; mission.auto = !mission.auto; $('#mb-auto').textContent = mission.auto ? 'Pause' : 'Play'; if (mission.auto) goStop(mission.i + 1); else clearTimeout(mission.timer); });
  $('#mb-stop').addEventListener('click', () => stopMission());
  renderMissionList();
  $('#xp-hour').addEventListener('input', (e) => { hourOffset = +e.target.value; updateDayNight(); updateSun(); });
  $('#xp-now').addEventListener('click', () => { hourOffset = 0; $('#xp-hour').value = 0; updateDayNight(); updateSun(); });
  bindSearch($('#xp-search'), (p) => flyTo(p, p.population > 500000 ? 11 : 12.5));
  addEventListener('keydown', (e) => {
    if (!root.classList.contains('open')) return;
    if (e.key === 'Escape') { if (mission) stopMission(); else if (!$('#xp-missions').hidden) $('#xp-missions').hidden = true; else close(); }
    if (mission && e.key === 'ArrowRight' && document.activeElement !== $('#xp-q')) goStop(mission.i + 1);
    if (mission && e.key === 'ArrowLeft' && document.activeElement !== $('#xp-q')) goStop(mission.i - 1);
    if (!mission && /^[1-7]$/.test(e.key) && document.activeElement !== $('#xp-q')) startMission(MISSIONS[+e.key - 1].id);
    if (e.key === '/' && document.activeElement !== $('#xp-q')) { e.preventDefault(); $('#xp-q').focus(); }
  });

  async function open({ lat = 20, lon = 0, zoom = 4.2, place = null, missions = false, mission: start = null } = {}) {
    root.classList.add('open'); root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-exploring');
    await ensureMap([lon, lat], 1.8);
    map.resize();
    map.jumpTo({ center: [lon, lat], zoom: 1.8, pitch: 0, bearing: 0 });
    map.flyTo({ center: [lon, lat], zoom, pitch: zoom > 9 ? 58 : 28, bearing: zoom > 9 ? -18 : 0, duration: 3400, curve: 1.3, essential: true });
    if (place) dossier({ lat, lon }, place);
    $('#xp-missions').hidden = !(missions && !start);
    if (start) setTimeout(() => startMission(start), 1200);
  }
  function flyTo(p, zoom = 11) {
    if (!map) return;
    map.flyTo({ center: [p.lon, p.lat], zoom, pitch: 55, bearing: -15, duration: 4200, essential: true });
    dossier({ lat: p.lat, lon: p.lon }, p.name ? p : null);
  }
  function close() {
    stopMission();
    $('#xp-missions').hidden = true;
    setOrbit(false);
    root.classList.remove('open'); root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-exploring');
    onClose?.();
  }
  return { open, close, flyTo, startMission, isOpen: () => root.classList.contains('open') };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtCoord = (lat, lon) => `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;

/** Shared place search: Open-Meteo geocoding with keyboard navigation. */
export function bindSearch(form, onPick) {
  const input = form.querySelector('input'), list = form.querySelector('.results');
  let items = [], hi = -1, timer = null;
  const render = () => { list.innerHTML = items.map((p, i) => `<li class="${i === hi ? 'hi' : ''}" data-i="${i}">${esc(p.name)}<small>${[p.admin1, p.country].filter(Boolean).map(esc).join(' · ')}</small></li>`).join(''); list.classList.toggle('open', items.length > 0); };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { items = []; render(); return; }
    timer = setTimeout(async () => { try { items = await geocode(q); } catch { items = []; } hi = -1; render(); }, 220);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { hi = Math.min(items.length - 1, hi + 1); render(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); render(); e.preventDefault(); }
    if (e.key === 'Escape') { items = []; render(); input.blur(); e.stopPropagation(); }
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); const p = items[Math.max(0, hi)]; if (p) pick(p); });
  list.addEventListener('pointerdown', (e) => { const li = e.target.closest('[data-i]'); if (li) pick(items[+li.dataset.i]); });
  function pick(p) { items = []; render(); input.value = p.name; input.blur(); onPick(p); }
}
