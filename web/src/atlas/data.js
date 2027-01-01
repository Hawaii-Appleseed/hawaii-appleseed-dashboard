// The numbers behind the new look: areas at each level with readable names,
// and one place that knows how each measure is written, compared and colored.
// Measures come from src/config/variables.json, like everything else.
import { fetchJson, loadLayer } from '../data/loader.js';
import placeNames from './placeNames.json';

export const LEVELS = {
  state: { button: 'State', one: 'state', many: 'state' },
  county: { button: 'Counties', one: 'county', many: 'counties', title: 'County' },
  house: { button: 'House', one: 'House district', many: 'districts', title: 'House District', rep: 'Rep.' },
  senate: { button: 'Senate', one: 'Senate district', many: 'districts', title: 'Senate District', rep: 'Sen.' },
};
// `county` in the district files, `county_name` in the county file.
const ISLE = { OAHU: 'oahu', HONOLULU: 'oahu', KAUAI: 'kauai', MAUI: 'maui', HAWAII: 'hawaii' };
const COUNTY_NAME = { oahu: 'Honolulu County', kauai: 'Kauaʻi County', maui: 'Maui County', hawaii: 'Hawaiʻi County' };

// Statewide totals: an area is a share of them, not above or below them.
const TOTALS = new Set(['snap_benefits_annual_total', 'cep_display']);

let VARS = {};
let GROUPS = {};
let CATEGORIES = {};
let REPS = {};
let stateProps = {};
let EARLIER = null; // public/data/change.json, from scripts/build_history.py

export async function initData(config, reps) {
  VARS = config.variables;
  GROUPS = config.dropdown_groups || {};
  CATEGORIES = config.info_panel_categories || {};
  REPS = reps || {};
  // Without the earlier figures the page works as before, only without "Change over time".
  const [state, earlier] = await Promise.all([loadLayer('state'), fetchJson('/data/change.json').catch(() => null)]);
  stateProps = state.features[0].properties; EARLIER = earlier;
}

// ── Areas ──────────────────────────────────────────────────────────────────

// "Hāmākua, portion of Hilo, Kaūmana" → the two places that say most: whole
// neighborhoods first, then the ones a district only partly covers.
function shortPlaces(areas) {
  const all = areas.replace(/(^|\s)Ewa\b/g, '$1ʻEwa').split(/,\s*(?:and\s+)?/).map((p) => p.trim()).filter(Boolean);
  const part = (p) => /^(a )?portions? of /i.test(p);
  const whole = all.filter((p) => !part(p));
  const rest = all.filter(part).map((p) => p.replace(/^(a )?portions? of /i, '').split(' and ')[0]);
  const pick = [...whole, ...rest].slice(0, 2).map((p) => p.replace(/^the /i, ''));
  return pick.map((p) => p[0].toUpperCase() + p.slice(1)).join(', ');
}

const levels = new Map();
export function loadAreas(level) {
  if (!levels.has(level)) {
    const p = loadLayer(level).then((fc) => fc.features.map((f, i) => area(f, i + 1, level)));
    levels.set(level, p);
    p.catch(() => levels.delete(level)); // let the next pick try again
  }
  return levels.get(level);
}

function area(f, id, level) {
  const p = f.properties;
  const isle = ISLE[String(p.county_name || p.county || '').toUpperCase()] || 'state';
  const d = Number(p.house_id || p.senate_id) || null;
  const rep = d ? REPS[`${level}_${d}`] : null;
  const places = (rep?.areas || '').trim();
  const title = level === 'state' ? 'Hawaiʻi' : level === 'county' ? COUNTY_NAME[isle] : `${LEVELS[level].title} ${d}`;
  const properties = { GEOID: p.GEOID || p.geoid, isle };
  for (const [k, v] of Object.entries(VARS)) {
    const n = parseFloat(p[k]); // "6/9 CEP schools" counts as 6
    if (!Number.isNaN(n)) properties[k] = n;
    const moe = parseFloat(p[`${k}_moe`]);
    if (!Number.isNaN(moe)) properties[`${k}_moe`] = moe;
    if (v.data_type === 'text' && p[k] != null) properties[`${k}_text`] = String(p[k]);
  }
  addChange(properties, level, d, String(p.GEOID || p.geoid).slice(-3));
  const [cx, cy] = middle(f.geometry);
  Object.assign(properties, { cx, cy });
  return { type: 'Feature', id, geometry: f.geometry, properties, level, d, isle, rep, places, title, name: placeNames[level]?.[d] || (places ? shortPlaces(places) : title) };
}

// ── Change over time ───────────────────────────────────────────────────────
// Each area also carries the change in a measure under "<measure>~", worked out
// from the values as they are written, so "9.4% to 10.0%" is always "+0.6".
export const changeKey = (k) => `${k}~`;
function addChange(props, level, d, county) {
  const code = level === 'state' ? 'state' : level === 'county' ? county : d;
  for (const [k, at] of Object.entries(EARLIER?.measures || {})) { const was = at[level]?.[code]; if (was && props[k] != null && VARS[k]) props[changeKey(k)] = +(written(k, props[k]) - written(k, was[0])).toFixed(2); }
}
const codeIn = (f) => (f.level === 'state' ? 'state' : f.level === 'county' ? String(f.properties.GEOID).slice(-3) : f.d);
const earlier = (f, k) => EARLIER?.measures[k]?.[f.level]?.[codeIn(f)] || null;
export const hasChange = (k, level) => !!EARLIER?.measures[k] && (!level || !!Object.keys(EARLIER.measures[k][level] || {}).length);
export const change = (f, k) => f.properties[changeKey(k)] ?? null;
// Bigger than its margin of error. ALICE figures come without margins.
export const isClear = (f, k) => { const w = earlier(f, k); return !!w && (w[1] == null ? change(f, k) !== 0 : Math.abs(change(f, k)) > w[1]); };
export const changeMargin = (f, k) => earlier(f, k)?.[1] ?? null;
export const periods = (k) => EARLIER[VARS[k].data_source === 'alice' ? 'alice' : 'census'];
export const inDollars = (k) => VARS[k].data_type === 'currency';
const signed = (n, text) => (n > 0 ? `+${text}` : n < 0 ? `−${text}` : text);
export function showChange(k, n, unit = true) {
  if (n == null) return 'No data'; const a = Math.abs(n);
  return signed(n, { percentage: () => `${a.toFixed(1)}${unit ? ' points' : ''}`, currency: () => `$${us(Math.round(a))}`, minutes: () => `${a.toFixed(1)}${unit ? ' min' : ''}` }[VARS[k].data_type]?.() || a.toFixed(2));
}
export const changeUnit = (k) => ({ percentage: 'points ', minutes: 'minutes ' }[VARS[k].data_type] || '');
export const showEarlier = (f, k) => show(k, earlier(f, k)[0]);
export const tickChange = (k, v) => signed(+v.toPrecision(6), tick(k, Math.abs(v)).replace(/%| min/, ''));
// Two steps down and two up, split at a round number near the middle of the clear changes.
export function changeCuts(list, k) {
  const v = list.filter((f) => isClear(f, k)).map((f) => Math.abs(change(f, k))).sort((a, b) => a - b); if (!v.length) return [0];
  const m = v[v.length >> 1]; const p = 10 ** Math.floor(Math.log10(m)); const c = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((n) => n * p).reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));
  return v.at(-1) > c ? [-c, 0, c] : [0];
}

// ── Finding an area ────────────────────────────────────────────────────────

// ZIP code → its districts and county (scripts/build_static/05_build_zips.py).
export const loadZips = () => fetchJson('/data/zips.json');
export const isleOf = (county) => ISLE[county.toUpperCase()];
// What people call a county besides its own name.
export const COUNTY_ALSO = { oahu: ['Oʻahu', 'Honolulu'], kauai: ['Kauaʻi', 'Niʻihau'], maui: ['Maui', 'Molokaʻi', 'Lānaʻi'], hawaii: ['Hawaiʻi Island', 'Big Island'] };
// The area under a point. The outlines are simplified, so a point just past
// the shore (within about a kilometer) takes the nearest one.
export function areaAt(list, x, y) {
  const inside = (r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  let near = null; let gap = 0.01;
  for (const f of list) for (const [out, ...holes] of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) {
    if (inside(out) && !holes.some(inside)) return f;
    for (const [a, b] of out) { const d = Math.hypot(a - x, b - y); if (d < gap) { gap = d; near = f; } }
  }
  return near;
}

// The point inside the area's biggest piece that is farthest from its edge,
// where a bar or a ring can stand.
function middle(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const size = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
  const rings = polys.reduce((a, b) => (size(b[0]) > size(a[0]) ? b : a));
  const xs = rings[0].map((p) => p[0]); const ys = rings[0].map((p) => p[1]);
  const inside = (x, y) => rings.reduce((c, r) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }, false);
  const reach = (x, y) => { let d = 1e9; for (const r of rings) for (let i = 1; i < r.length; i++) { const [ax, ay] = r[i - 1]; const vx = r[i][0] - ax, vy = r[i][1] - ay; const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); d = Math.min(d, Math.hypot(ax + t * vx - x, ay + t * vy - y)); } return d; };
  let box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; let best = null;
  for (let pass = 0; pass < 3; pass++) {
    const [w, s, e, n] = box; const N = 14;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const x = w + ((e - w) * i) / N, y = s + ((n - s) * j) / N; if (!inside(x, y)) continue; const d = reach(x, y); if (!best || d > best[2]) best = [x, y, d]; }
    if (!best) break;
    const dx = (e - w) / N, dy = (n - s) / N; box = [best[0] - dx, best[1] - dy, best[0] + dx, best[1] + dy];
  }
  return best ? [best[0], best[1]] : rings[0][0];
}

// Millionaires are counted by town, so they come as points.
let towns = null;
export function loadTowns() {
  towns ||= fetchJson(`/data/${VARS.millionaires?.points_data || 'millionaires.json'}`).then((fc) => fc.features.map((f, i) => ({
    type: 'Feature', id: i + 1, geometry: f.geometry, town: true, name: f.properties.city, title: f.properties.city, isle: ISLE[f.properties.county.toUpperCase()],
    properties: { millionaires: f.properties.millionaire_count, cx: f.geometry.coordinates[0], cy: f.geometry.coordinates[1], isle: ISLE[f.properties.county.toUpperCase()] },
  })));
  towns.catch(() => { towns = null; });
  return towns;
}

// ── Measures ───────────────────────────────────────────────────────────────

const hawaii = (s) => s.replace(/\bHawaii\b/g, 'Hawaiʻi');
export const isPoints = (k) => VARS[k]?.render_type === 'points';
export const isTotal = (k) => TOTALS.has(k) || isPoints(k);
export const canCompare = (k) => !!VARS[k]?.show_in_dropdown && !isPoints(k) && VARS[k].data_type !== 'text';
export const measureName = (k) => (k === 'cep_display' ? 'Number of CEP schools' : VARS[k].dropdown_label && !/\(/.test(VARS[k].dropdown_label) ? VARS[k].dropdown_label : VARS[k].display_name);
export const measureNote = (k) => hawaii(String(VARS[k].description || '').replace(/\*\*/g, ''));
export const measureSource = (k) => VARS[k].source;
export const measureYear = (k) => VARS[k].source?.match(/\b(19|20)\d{2}\b/)?.[0] || '';
export const stateValue = (k) => { const n = parseFloat(stateProps[k]); return Number.isNaN(n) ? null : n; };
export const value = (f, k) => f.properties[k] ?? null;

export function menuGroups() {
  const by = {};
  for (const [k, v] of Object.entries(VARS)) if (v.show_in_dropdown) (by[v.dropdown_group] ||= []).push(k);
  return Object.keys(by).sort((a, b) => (GROUPS[a]?.order ?? 99) - (GROUPS[b]?.order ?? 99))
    .map((g) => ({ id: g, label: GROUPS[g]?.label || g, keys: by[g].sort((a, b) => (VARS[a].dropdown_order ?? 99) - (VARS[b].dropdown_order ?? 99)) }));
}
export const menuKeys = () => menuGroups().flatMap((g) => g.keys);

export function panelGroups() {
  const by = {};
  for (const [k, v] of Object.entries(VARS)) if (v.show_in_info_panel && v.info_panel_category) (by[v.info_panel_category] ||= []).push(k);
  return Object.keys(CATEGORIES).filter((c) => by[c]).sort((a, b) => CATEGORIES[a].order - CATEGORIES[b].order)
    .map((label) => ({ label, keys: by[label].sort((a, b) => (VARS[a].info_panel_order ?? 99) - (VARS[b].info_panel_order ?? 99)) }));
}

const us = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export function show(k, v) {
  if (v == null) return 'No data';
  switch (VARS[k].data_type) {
    case 'percentage': return `${v.toFixed(1)}%`;
    case 'currency': return v >= 1e6 && isTotal(k) ? `$${us(v / 1e6, 1)}M` : `$${us(Math.round(v))}`;
    case 'minutes': return `${v.toFixed(1)} min`;
    case 'decimal': return v.toFixed(2);
    default: return us(v);
  }
}
// "6 of 9" where the data has both, else the plain value.
export function showArea(k, f) {
  const both = f.properties[`${k}_text`]?.match(/^(\d+)\/(\d+)/);
  return both ? `${both[1]} of ${both[2]}` : show(k, value(f, k));
}
export function showState(k) {
  const both = VARS[k].data_type === 'text' && String(stateProps[k]).match(/^(\d+)\/(\d+)/);
  return both ? `${both[1]} of ${both[2]}` : show(k, stateValue(k));
}
export function tick(k, v) {
  const n = +v.toPrecision(6);
  switch (VARS[k].data_type) {
    case 'percentage': return `${n}%`;
    case 'currency': return Math.abs(n) >= 1e6 ? `$${n / 1e6}M` : Math.abs(n) >= 1e4 ? `$${n / 1e3}K` : `$${us(n)}`;
    case 'minutes': return `${n} min`;
    default: return us(n, n % 1 ? (n * 10) % 1 ? 2 : 1 : 0);
  }
}

// The size of a difference, in words.
function amount(k, d) {
  const n = Math.abs(d);
  return { percentage: () => `${n.toFixed(1)} points`, currency: () => `$${us(Math.round(n))}`, minutes: () => `${n.toFixed(1)} minutes` }[VARS[k].data_type]?.() || n.toFixed(2);
}
// How far two areas are from each other, from the values as they are written,
// so a reader who subtracts one from the other gets the same answer.
export const written = (k, v) => +v.toFixed({ percentage: 1, minutes: 1, currency: 0 }[VARS[k].data_type] ?? 2);
export const apart = (a, b, k) => `${amount(k, written(k, value(a, k)) - written(k, value(b, k)))} apart`;
// What goes before and after a typed number.
export const units = (k) => ({ percentage: ['', '%'], minutes: ['', 'min'], currency: ['$', ''] }[VARS[k].data_type] || ['', '']);
// How an area sits against the state, in words.
export function gap(f, k) {
  const v = value(f, k); const s = stateValue(k);
  if (v == null || s == null || f.level === 'state') return '';
  if (isTotal(k)) return `${((v / s) * 100).toFixed(1)}% of the state total`;
  const by = amount(k, v - s); const side = v > s ? 'above' : 'below';
  return /^\$?0(\.0+)?( |$)/.test(by) ? 'Same as the state' : `${by} ${side} the state`;
}

const nth = (n) => (n === 1 ? '' : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'} `);
export function rank(f, k, list) {
  const v = value(f, k); if (v == null || list.length < 2) return '';
  const vals = list.map((g) => value(g, k)).filter((x) => x != null);
  const up = vals.filter((x) => x > v).length + 1; const down = vals.filter((x) => x < v).length + 1;
  const high = isTotal(k) ? up <= down : v >= stateValue(k);
  const s = high ? `${nth(up)}highest` : `${nth(down)}lowest`;
  const what = f.town ? 'towns' : LEVELS[f.level].many;
  return `${s[0].toUpperCase()}${s.slice(1)} of ${vals.length} ${what}`;
}

// ── Uncertainty ────────────────────────────────────────────────────────────
// Same rule as the old look (layerManager.js): the margin of error is 90%, so
// CV = (MOE / 1.645) / |value|. 15–30% is flagged, over 30% is unreliable, and
// values close to zero are left alone.
export const hasMoe = (k) => VARS[k]?.data_source === 'acs';
export function shaky(f, k) {
  const v = value(f, k); const moe = f.properties[`${k}_moe`];
  if (!hasMoe(k) || v == null || moe == null) return 0;
  const t = VARS[k].color_thresholds_by_level?.[f.level] || VARS[k].color_thresholds || [];
  if (Math.abs(v) < (t[0] || 0) * 0.5) return 0;
  const cv = moe / 1.645 / Math.max(Math.abs(v), 1e-9);
  return cv > 0.3 ? 2 : cv > 0.15 ? 1 : 0;
}
export function margin(f, k) {
  const moe = f.properties[`${k}_moe`];
  if (!hasMoe(k) || moe == null) return '';
  return `± ${VARS[k].data_type === 'percentage' ? `${moe.toFixed(1)} points` : show(k, moe)}`;
}

// ── Color steps ────────────────────────────────────────────────────────────
// Up to six classes, cut so each color is used: round numbers near even
// groups for districts, one color each for the four counties.
export function cuts(list, k) {
  const v = [...new Set(list.map((f) => value(f, k)).filter((x) => x != null))].sort((a, b) => a - b);
  if (v.length < 2) return [];
  if (v.length <= 6) return v.slice(1).map((x, i) => (x + v[i]) / 2);
  const all = list.map((f) => value(f, k)).filter((x) => x != null).sort((a, b) => a - b); const n = 6;
  const out = []; for (let i = 1; i < n; i++) out.push(all[Math.floor((i / n) * all.length)]);
  const span = v.at(-1) - v[0]; const step = 10 ** Math.floor(Math.log10(span / n));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((m) => span / m <= n * 1.6) || step;
  const ok = (a) => [...new Set(a)].filter((x) => x > v[0] && x <= v.at(-1));
  const round = ok(out.map((x) => +(Math.round(x / nice) * nice).toPrecision(6)));
  if (round.length === n - 1) return round;
  const raw = ok(out.map((x) => +x.toPrecision(3)));
  return raw.length >= round.length ? raw : round;
}

// Six steps of a ramp, or fewer spread across it.
export const spread = (ramp, n) => Array.from({ length: n }, (_, i) => ramp[n === 1 ? 3 : Math.round((i * (ramp.length - 1)) / (n - 1))]);
