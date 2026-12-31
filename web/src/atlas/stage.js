// The map of the new look: shaded relief islands on a sea-depth map, seen
// flat, as real terrain, or with a bar standing on every area.
//
// Built for maplibre-gl 4.7.1. Two of its limits are worked around below: on
// terrain it looks through ridges when asked what is under the pointer
// (groundAt), and it doesn't redraw hover outlines draped on slopes (mark).
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { fetchJson } from '../data/loader.js';
import { spread } from './data.js';

// All map tiles travel in two files: the look, and the heights, which load
// only when Terrain is opened.
const PACKS = { look: '/atlas/look.json', height: '/atlas/height.json' };
const bytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
const pack = (name) => fetchJson(PACKS[name]);
export const loadHeights = () => pack('height');
let protocol = false;
function addPackProtocol() {
  if (protocol) return; protocol = true;
  maplibregl.addProtocol('pack', async ({ url }) => {
    const [, name, key] = url.match(/^pack:\/\/([^/]+)\/(.+)$/);
    const look = await pack('look');
    const set = name === 'dem' ? (await pack('height')).dem : look[name];
    return { data: bytes(set[key] || (name === 'dem' ? look.flat : look.clear)) };
  });
}

const DEEP = '#b4cac6';
const PLAIN = '#dfe4da'; // land under bars and circles
const OUT = '#c5d2cd'; // areas a filter leaves out
const GLOW = ['#ffffff', 0.6];
const SHORE = '#2f3e46';
const PICKED = '#1c6e6a';
const CIRCLE = '#1c6e6a';
const SEA = [-161.7, 18.0, -154.0, 23.2];

export const ISLANDS = {
  state: [[-160.3, 18.85], [-154.75, 22.3]],
  kauai: [[-160.28, 21.76], [-159.27, 22.26]],
  oahu: [[-158.3, 21.23], [-157.63, 21.73]],
  maui: [[-157.33, 20.48], [-155.96, 21.24]],
  hawaii: [[-156.1, 18.88], [-154.78, 20.3]],
};
const LIFT = { state: 4, kauai: 2.2, oahu: 2.2, maui: 2.4, hawaii: 3 };
const TURN = { state: 30, kauai: 10, oahu: 20, maui: 24, hawaii: 18 };
const PITCH = { flat: 0, terrain: 56, bars: 50 };
// Half a bar's width in km. Bars at one level share a footprint per island, so
// only height carries the number.
const FOOT = {
  house: { oahu: 0.34, kauai: 0.95, maui: 1.05, hawaii: 1.9 },
  senate: { oahu: 0.48, kauai: 1.3, maui: 1.3, hawaii: 2.3 },
  county: { oahu: 2.4, kauai: 2.4, maui: 2.4, hawaii: 2.4 },
  state: { state: 4 },
  towns: { oahu: 0.45, kauai: 0.8, maui: 0.85, hawaii: 1.3 },
};

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fc = (features) => ({ type: 'FeatureCollection', features });
export const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

function hatch(cross, alpha) { // the same two hatches as the old look
  const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d');
  x.strokeStyle = `rgba(28,40,46,${alpha})`; x.lineWidth = 1.4; x.beginPath();
  for (let i = -12; i < 24; i += cross ? 4 : 6) { x.moveTo(i, 0); x.lineTo(i + 12, 12); if (cross) { x.moveTo(i + 12, 0); x.lineTo(i, 12); } }
  x.stroke(); const d = x.getImageData(0, 0, 12, 12); return { width: 12, height: 12, data: new Uint8Array(d.data.buffer) };
}

// `opts`: padding(), cooperative, onHover(feature, point),
// onPick(feature), onFrame().
export async function createStage(el, opts) {
  addPackProtocol();
  const [coast] = await Promise.all([fetchJson('/atlas/coast.json'), pack('look')]);
  const S = { view: 'flat', island: opts.island || 'state', level: null, hover: null, picked: null, measure: null, height: null, paint: null, towns: null, out: [], shaky: null };
  let feats = []; let polys = []; let barFeats = [];
  const p0 = opts.padding();
  let small = Math.max(0.45, Math.min(1, (el.clientWidth - p0.left - p0.right) / 900)); // 1 on a laptop, about half on a phone
  const flagged = ['any', ['boolean', ['feature-state', 'hover'], false], ['boolean', ['feature-state', 'picked'], false]];
  const raster = (name, maxzoom, bounds = SEA) => ({ type: 'raster', tiles: [`pack://${name}/{z}/{x}/{y}`], tileSize: 256, minzoom: name.startsWith('ocean') ? 5 : 6, maxzoom, bounds });

  const map = new maplibregl.Map({
    container: el, attributionControl: false, ...(opts.still ? { interactive: false, pixelRatio: 2 } : {}), maxPitch: 72, minZoom: 5, maxZoom: 13, fadeDuration: 0, antialias: true,
    cooperativeGestures: opts.cooperative,
    locale: { 'CooperativeGesturesHandler.WindowsHelpText': 'Hold Ctrl to zoom with the wheel', 'CooperativeGesturesHandler.MacHelpText': 'Hold ⌘ to zoom with the wheel', 'CooperativeGesturesHandler.MobileHelpText': 'Use two fingers to move the map', 'Map.Title': 'Map of Hawaiʻi' },
    style: {
      version: 8,
      sources: {
        ocean: raster('ocean-light', 8),
        areas: { type: 'geojson', data: fc([]) }, bars: { type: 'geojson', data: fc([]) }, spots: { type: 'geojson', data: fc([]) }, towns: { type: 'geojson', data: fc([]) },
        coast: { type: 'geojson', data: coast },
        'relief-state': raster('relief', 9), 'relief-oahu': raster('relief-oahu', 11, [-158.37, 21.13, -157.51, 21.77]),
        dem: { type: 'raster-dem', tiles: ['pack://dem/{z}/{x}/{y}'], tileSize: 256, minzoom: 6, maxzoom: 9, encoding: 'terrarium', bounds: SEA },
      },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': DEEP } },
        { id: 'ocean', type: 'raster', source: 'ocean', paint: { 'raster-fade-duration': 0 } },
        { id: 'glow', type: 'line', source: 'coast', paint: { 'line-color': GLOW[0], 'line-opacity': GLOW[1], 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 5, 10, 16], 'line-blur': ['interpolate', ['linear'], ['zoom'], 6, 5, 10, 14] } },
        { id: 'fill', type: 'fill', source: 'areas', paint: { 'fill-color': PLAIN, 'fill-antialias': false } },
        { id: 'relief-state', type: 'raster', source: 'relief-state', paint: { 'raster-opacity': 0.72, 'raster-fade-duration': 0 } },
        { id: 'relief-oahu', type: 'raster', source: 'relief-oahu', paint: { 'raster-opacity': 0.72, 'raster-fade-duration': 0 } },
        { id: 'shaky-1', type: 'fill', source: 'areas', filter: ['in', ['id'], ['literal', []]], paint: { 'fill-pattern': 'hatch-1' } },
        { id: 'shaky-2', type: 'fill', source: 'areas', filter: ['in', ['id'], ['literal', []]], paint: { 'fill-pattern': 'hatch-2' } },
        { id: 'edges', type: 'line', source: 'areas', paint: { 'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.35, 9, 1, 12, 1.8] } },
        { id: 'shore', type: 'line', source: 'coast', paint: { 'line-color': SHORE, 'line-opacity': 0.55, 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 10, 1.1] } },
        { id: 'mark-case', type: 'line', source: 'areas', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 5, 'line-opacity': ['case', flagged, 0.95, 0] } },
        { id: 'mark', type: 'line', source: 'areas', layout: { 'line-join': 'round' }, paint: { 'line-color': '#1c282e', 'line-width': 2.2, 'line-opacity': ['case', flagged, 1, 0] } },
        { id: 'bars', type: 'fill-extrusion', source: 'bars', layout: { visibility: 'none' }, paint: { 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.96, 'fill-extrusion-vertical-gradient': true } },
        { id: 'ring-case', type: 'circle', source: 'spots', layout: { visibility: 'none' }, paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 4.5, 'circle-stroke-opacity': 0.9 } },
        { id: 'ring', type: 'circle', source: 'spots', layout: { visibility: 'none' }, paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': '#1c282e', 'circle-stroke-width': 2 } },
        { id: 'towns', type: 'circle', source: 'towns', layout: { visibility: 'none', 'circle-sort-key': ['-', ['get', 'millionaires']] }, paint: { 'circle-color': CIRCLE, 'circle-opacity': 0.82, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 3, 1.4], 'circle-radius': TOWN_R } },
      ],
      light: { anchor: 'viewport', position: [1.3, 215, 38], intensity: 0.32, color: '#ffffff' },
    },
    bounds: ISLANDS[S.island], fitBoundsOptions: { padding: opts.padding() },
  });
  map.on('styleimagemissing', ({ id }) => { if (id === 'hatch-1') map.addImage(id, hatch(false, 0.6), { pixelRatio: 2 }); if (id === 'hatch-2') map.addImage(id, hatch(true, 0.75), { pixelRatio: 2 }); });
  await new Promise((ok, no) => { map.once('load', ok); map.on('error', (e) => { console.error(e.error); if (!map.style?._loaded) no(e.error); }); });

  const val = (f, k) => f.properties[k];
  const step = () => { const { cuts, colors } = S.paint; return cuts.length ? ['step', ['get', S.measure], colors[0], ...cuts.flatMap((b, i) => [b, colors[i + 1]])] : colors[0]; };

  // ---- bars: height always starts at zero, so twice as tall is twice as big
  const CURVE = [[6, 88000], [7, 52000], [8, 29000], [9, 15500], [10, 8600], [11, 4700], [12, 2500]];
  let grow = 0; let growRaf = 0; let top = 1;
  const heightKey = () => (S.towns === 'only' ? 'millionaires' : S.height || S.measure);
  const setTop = () => { top = Math.max(1e-9, ...barFeats.map((f) => val(f, heightKey()) ?? 0)); };
  const barTop = (f) => { const v = (Math.max(val(f, heightKey()) ?? 0, 0) / top) * grow * small; const z = Math.max(6, Math.min(12, map.getZoom())); const i = Math.min(5, Math.floor(z) - 6); const [z0, a] = CURVE[i]; const c = CURVE[i + 1][1]; return v * (a + (c - a) * ((0.5 ** (z - z0) - 1) / -0.5)); };
  const paintBars = () => { const v = ['*', ['/', ['max', ['coalesce', ['get', heightKey()], 0], 0], top], grow * small]; map.setPaintProperty('bars', 'fill-extrusion-height', ['interpolate', ['exponential', 0.5], ['zoom'], ...CURVE.flatMap(([z, h]) => [z, ['*', v, h]])]); };
  function drawBars() {
    barFeats = S.towns === 'only' ? S.townFeats || [] : feats;
    const foot = FOOT[S.towns === 'only' ? 'towns' : S.level] || {};
    const square = (f) => { const km = (foot[f.isle] || 1) * small ** -0.8; const { cx, cy } = f.properties; const k = Math.cos((cy * Math.PI) / 180) * 111.32; return [45, 135, 225, 315, 45].map((d) => { const a = ((d - 14) * Math.PI) / 180; return [cx + (Math.cos(a) * km * 1.414) / k, cy + (Math.sin(a) * km * 1.414) / 110.57]; }); };
    map.getSource('bars').setData(fc(barFeats.map((f) => ({ type: 'Feature', id: f.id, properties: f.properties, geometry: { type: 'Polygon', coordinates: [square(f)] } })))); setTop(); paintBars();
  }
  function growTo(to, ms) {
    cancelAnimationFrame(growRaf); const from = grow; const t0 = performance.now(); const still = !ms || calm();
    const tick = (now) => { const t = still ? 1 : Math.min(1, Math.max(0, (now - t0) / ms)); grow = from + (to - from) * (1 - (1 - t) ** 3); paintBars(); if (t < 1) growRaf = requestAnimationFrame(tick); else if (!to) map.setLayoutProperty('bars', 'visibility', 'none'); };
    tick(t0);
  }

  // ---- terrain
  let lift = 0; let liftRaf = 0;
  function liftTo(to, ms) {
    cancelAnimationFrame(liftRaf); if (to && !map.terrain) { lift = 0.001; map.setTerrain({ source: 'dem', exaggeration: lift }); } if (!map.terrain) return;
    const from = lift; const t0 = performance.now(); const still = !ms || calm();
    const tick = (now) => { const t = still ? 1 : Math.max(0, Math.min(1, (now - t0) / ms)); lift = from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2); if (map.terrain) map.terrain.exaggeration = Math.max(lift, 0.001); map.triggerRepaint(); if (t < 1) liftRaf = requestAnimationFrame(tick); else if (!to) map.setTerrain(null); };
    tick(t0);
  }

  // ---- camera: fit the island's real outline into the clear part of the map
  const shoreIn = {};
  for (const [k, [[w, s], [e, n]]] of Object.entries(ISLANDS)) shoreIn[k] = coast.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap((p) => p[0])).filter(([x, y], i) => i % 6 === 0 && x >= w && x <= e && y >= s && y <= n);
  function framed(view, island) {
    const pitch = PITCH[view]; const bearing = view === 'flat' ? 0 : TURN[island]; const pd = { ...opts.padding() }; const W = el.clientWidth, H = el.clientHeight;
    if (view === 'terrain') { pd.bottom += H * ({ hawaii: 0.13, state: 0.02 }[island] ?? 0.05); pd.top += 14; }
    const head = view === 'bars' ? 95 * small : 10; const tr = map.transform.clone(); tr.pitch = pitch; tr.bearing = bearing; tr.padding = { top: 0, right: 0, bottom: 0, left: 0 };
    const b = ISLANDS[island]; tr.center = new maplibregl.LngLat((b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2);
    const box = () => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of shoreIn[island]) { const q = tr.locationPoint(new maplibregl.LngLat(p[0], p[1])); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } return [x0, y0 - head, x1, y1]; };
    const iw = Math.max(60, W - pd.left - pd.right), ih = Math.max(60, H - pd.top - pd.bottom); let lo = 5, hi = 12;
    for (let i = 0; i < 22; i++) { const z = (lo + hi) / 2; tr.zoom = z; for (let k = 0; k < 2; k++) { const q = box(); tr.center = tr.pointLocation(new maplibregl.Point(W / 2 + (q[0] + q[2]) / 2 - (pd.left + iw / 2), H / 2 + (q[1] + q[3]) / 2 - (pd.top + ih / 2))); } const q = box(); if (q[2] - q[0] <= iw && q[3] - q[1] <= ih) lo = z; else hi = z; }
    return { center: tr.center, zoom: lo, pitch, bearing };
  }
  function resize() { const p = opts.padding(); small = Math.max(0.45, Math.min(1, (el.clientWidth - p.left - p.right) / 900)); }
  let last = null;
  function camera(ms = 1500) {
    const o = { ...framed(S.view, S.island), duration: ms }; const hop = last && last !== S.island; last = S.island;
    if (!ms || calm()) map.jumpTo(o); else if (hop) map.flyTo({ ...o, duration: Math.max(ms, 2000), curve: 1.2 }); else map.easeTo({ ...o, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) });
  }

  // ---- what is under the pointer
  const areaAt = (x, y) => polys.find(({ list, b }) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && list.some((q) => inRing(q[0], x, y) && !q.slice(1).some((h) => inRing(h, x, y))))?.f || null;
  // Terrain: follow the line of sight down to the first slope it meets.
  function groundAt(pt) {
    const tr = map.transform; const M = tr.pixelMatrix3D; const ws = tr.worldSize;
    const onPlane = (h) => { // where the line of sight crosses height h (meters)
      const a = M[0] - pt.x * M[3], b = M[4] - pt.x * M[7], c = -(M[8] * h + M[12] - pt.x * (M[11] * h + M[15])); const d = M[1] - pt.y * M[3], e = M[5] - pt.y * M[7], f = -(M[9] * h + M[13] - pt.y * (M[11] * h + M[15])); const k = a * e - b * d;
      return new maplibregl.MercatorCoordinate((c * e - b * f) / k / ws, (a * f - c * d) / k / ws, 0).toLngLat();
    };
    const peak = 4300 * lift; const above = (h) => { const ll = onPlane(h); return { ll, over: h - map.terrain.getElevationForLngLatZoom(ll, tr.tileZoom) }; };
    let hi = peak; for (let i = 1; i <= 160; i++) { const h = peak * (1 - i / 160); if (above(h).over <= 0) { let lo = h; for (let n = 0; n < 8; n++) { const mid = (lo + hi) / 2; if (above(mid).over <= 0) lo = mid; else hi = mid; } return above(lo).ll; } hi = h; }
    return onPlane(0);
  }
  function townAt(pt) {
    if (!S.towns || !S.townFeats || S.view === 'bars') return null;
    let best = null; for (const f of S.townFeats) { const p = map.project([f.properties.cx, f.properties.cy]); const r = Math.max(8, townRadius(f.properties.millionaires, map.getZoom())); const d = Math.hypot(p.x - pt.x, p.y - pt.y); if (d <= r && (!best || r < best.r)) best = { f, r }; }
    return best?.f || null;
  }
  function at(pt) {
    const town = townAt(pt); if (town) return town;
    if (S.view === 'terrain' && map.terrain) { const ll = groundAt(pt); return areaAt(ll.lng, ll.lat); }
    const q = map.queryRenderedFeatures(pt, { layers: [S.view === 'bars' ? 'bars' : 'fill'] })[0]; return q ? (S.view === 'bars' ? barFeats : feats).find((f) => f.id === q.id) || null : null;
  }

  // Hover and pick outlines. Slopes are painted from a cached picture of the
  // flat map, so on terrain that cache has to go for the change to show.
  function mark(f, s) {
    if (!f) return; if (f.town) { map.setFeatureState({ source: 'towns', id: f.id }, s); if (S.towns === 'only') map.setFeatureState({ source: 'bars', id: f.id }, s); }
    else { map.setFeatureState({ source: 'areas', id: f.id }, s); if (S.towns !== 'only') map.setFeatureState({ source: 'bars', id: f.id }, s); }
    if (map.terrain) { map.terrain.sourceCache.freeRtt(); map.triggerRepaint(); }
  }
  function hover(f, pt) { if (S.hover !== f) { mark(S.hover, { hover: false }); S.hover = f; mark(f, { hover: true }); map.getCanvas().style.cursor = f && !f.town ? 'pointer' : ''; } opts.onHover(f, pt); }
  let queued = null;
  map.on('mousemove', (e) => { if (!queued) requestAnimationFrame(() => { const pt = queued; queued = null; if (pt && !map.isMoving()) hover(at(pt), pt); }); queued = e.point; });
  map.on('mouseout', () => { queued = null; hover(null); });
  map.on('movestart', () => { if (S.hover) hover(null); });
  map.on('click', (e) => { const f = at(e.point); if (f?.town) hover(f, e.point); else api.pick(f); });
  if (opts.onFrame) map.on('render', opts.onFrame);

  // Where an area sits on screen: the ground, the mountainside, or the top of its bar.
  const ground = (f) => map.transform.locationPoint(new maplibregl.LngLat(f.properties.cx, f.properties.cy));
  function anchor(f) {
    const ll = new maplibregl.LngLat(f.properties.cx, f.properties.cy); const tr = map.transform;
    return S.view === 'bars' ? tr.coordinatePoint(tr.locationCoordinate(ll), barTop(f), tr.pixelMatrix3D) : map.project(ll);
  }
  // Coast outlines and bars in screen pixels, so labels can keep clear of both.
  const shores = coast.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((q) => q[0])).filter((r) => r.length > 40).map((r) => r.filter((_, i) => i % 5 === 0));
  const near = (x, y) => { const [[w, s], [e, n]] = ISLANDS[S.island]; return x >= w && x <= e && y >= s && y <= n; };
  const outline = () => shores.filter((r) => near(r[0][0], r[0][1])).map((r) => r.map((c) => { const q = map.transform.locationPoint(new maplibregl.LngLat(c[0], c[1])); return [q.x, q.y]; }));
  const poles = () => (S.view !== 'bars' ? [] : barFeats.filter((f) => near(f.properties.cx, f.properties.cy)).map((f) => { const a = ground(f), b = anchor(f); return { l: Math.min(a.x, b.x) - 7, r: Math.max(a.x, b.x) + 7, t: b.y, b: a.y }; }));

  function colors() {
    if (!S.paint) return; const plain = S.view === 'bars' || S.towns === 'only';
    const c = S.towns === 'only' ? CIRCLE : S.out.length ? ['case', ['in', ['id'], ['literal', S.out]], OUT, step()] : step();
    map.setPaintProperty('fill', 'fill-color', plain ? PLAIN : c);
    map.setPaintProperty('bars', 'fill-extrusion-color', ['case', flagged, S.towns === 'only' ? '#e5a06c' : PICKED, c]);
    map.setPaintProperty('edges', 'line-opacity', 0.75);
    map.setLayoutProperty('towns', 'visibility', S.towns && !(S.towns === 'only' && S.view === 'bars') ? 'visible' : 'none');
    const rings = S.ring && S.view !== 'bars' && S.towns !== 'only';
    for (const id of ['ring-case', 'ring']) map.setLayoutProperty(id, 'visibility', rings ? 'visible' : 'none');
    if (rings) { const size = (add) => { const cls = S.ring.cuts.length ? ['step', ['get', S.ring.key], 0, ...S.ring.cuts.flatMap((b, i) => [b, (i + 1) * (5 / S.ring.cuts.length)])] : 3; const r = ['+', add, 3, ['*', 2.6, cls]]; return ['interpolate', ['linear'], ['zoom'], 6, ['*', 0.62, r], 9, r, 12, ['*', 1.7, r]]; }; map.setPaintProperty('ring', 'circle-radius', size(0)); map.setPaintProperty('ring-case', 'circle-radius', size(-1.2)); }
  }

  // Hatching and rings go only on the areas a filter keeps.
  function filters() {
    for (const n of [1, 2]) map.setFilter(`shaky-${n}`, ['in', ['id'], ['literal', (S.shaky?.[n] || []).filter((id) => !S.out.includes(id))]]);
    for (const id of ['ring-case', 'ring']) map.setFilter(id, S.out.length ? ['!', ['in', ['id'], ['literal', S.out]]] : null);
  }

  const api = {
    map, S, ISLANDS, anchor, at, outline, poles, inRing, hover,
    // Every area at a level, and how to color it: { cuts, colors }.
    setAreas(level, list) {
      hover(null); mark(S.picked, { picked: false }); S.picked = null; S.also = null; map.removeFeatureState({ source: 'areas' }); map.removeFeatureState({ source: 'bars' });
      S.level = level; feats = list;
      polys = feats.map((f) => { const g = f.geometry; const parts = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; const b = [1e9, 1e9, -1e9, -1e9]; for (const q of parts) for (const [x, y] of q[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return { f, list: parts, b }; });
      map.getSource('areas').setData(fc(feats.map(({ type, id, geometry, properties }) => ({ type, id, geometry, properties }))));
      map.getSource('spots').setData(fc(feats.map((f) => ({ type: 'Feature', id: f.id, properties: f.properties, geometry: { type: 'Point', coordinates: [f.properties.cx, f.properties.cy] } }))));
    },
    // measure key, its color steps, a second measure ({ key, cuts }) shown as
    // rings or bar height, shaky area ids by tier, and town circles
    // (null, 'over' the colors, or 'only'). `out`: ids a filter leaves out.
    show({ measure, paint, second, shaky, towns, townFeats, out }) {
      S.measure = measure; S.paint = paint; S.ring = second || null; S.height = second?.key || null; S.towns = towns; S.out = out || []; S.shaky = shaky;
      if (townFeats && townFeats !== S.townFeats) { S.townFeats = townFeats; map.getSource('towns').setData(fc(townFeats.map(({ type, id, geometry, properties }) => ({ type, id, geometry, properties })))); }
      filters(); colors(); drawBars();
    },
    leaveOut(ids) { S.out = ids; filters(); if (S.paint) colors(); },
    setIsland(i, ms) { S.island = i; api.setView(S.view, ms); },
    setView(v, ms = 1500) {
      resize(); S.view = v; hover(null); liftTo(v === 'terrain' ? LIFT[S.island] : 0, ms && ms * 0.9);
      if (v === 'bars') { map.setLayoutProperty('bars', 'visibility', 'visible'); growTo(1, ms && ms * 0.8); } else if (grow) growTo(0, ms && 350);
      colors(); camera(ms);
    },
    pick(f) { mark(S.picked, { picked: false }); S.picked = f || null; mark(S.picked, { picked: true }); opts.onPick(S.picked); },
    // A second area, outlined like the picked one while the two are compared.
    also(f) { if (S.also === (f || null)) return; if (S.also !== S.picked) mark(S.also, { picked: false }); S.also = f || null; mark(S.also, { picked: true }); },
    // The map as it stands, as a picture. The canvas can only be read while it draws.
    still() { return new Promise((ok) => { map.once('render', () => { const c = document.createElement('canvas'); const g = map.getCanvas(); c.width = g.width; c.height = g.height; c.getContext('2d').drawImage(g, 0, 0); ok(c); }); map.triggerRepaint(); }); },
    zoom(by) { map.easeTo({ zoom: map.getZoom() + by, duration: calm() ? 0 : 300 }); },
    refit(ms = 0) { map.resize(); resize(); if (S.paint) drawBars(); camera(ms); },
    setCooperative(on) { map.cooperativeGestures[on ? 'enable' : 'disable'](); },
    destroy() { cancelAnimationFrame(growRaf); cancelAnimationFrame(liftRaf); map.remove(); },
  };
  return api;
}

// Town circles: area follows the count.
const townRadius = (n, z) => (2.4 + Math.sqrt(n) * 1.7) * Math.max(0.75, Math.min(2.2, 0.75 + (z - 6) * 0.25));
const TOWN_R = ['interpolate', ['linear'], ['zoom'], ...[6, 12].flatMap((z) => [z, ['*', ['+', 2.4, ['*', 1.7, ['sqrt', ['get', 'millionaires']]]], Math.max(0.75, Math.min(2.2, 0.75 + (z - 6) * 0.25))]])];
export const COLORS = (scheme, n) => spread(scheme, n);
