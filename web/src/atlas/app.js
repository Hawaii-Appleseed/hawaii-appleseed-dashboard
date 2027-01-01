// The new look's page: the text column, the strip, the ranking, search, the
// controls and the labels standing on the map. The map itself is stage.js; the
// numbers come from data.js; what is selected lives in the shared store, so
// links and the Data tab work as before.
import './style.css';
import markup from './markup.html?raw';
import { loadConfig, loadRepData } from '../data/loader.js';
import { getState, setState, subscribe } from '../state/store.js';
import { readFromUrl, stateParams } from '../state/urlSync.js';
import { isEmbedded } from '../embed.js';
import * as D from './data.js';
import { standouts } from '../legislator/rankings.js';
import { createStage, loadHeights, COLORS } from './stage.js';
import { saveImage } from './picture.js';
import { MILLIONAIRE_TIERS } from '../config/millionaireTiers.js';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const TOWNS = 'millionaires';
// Six steps, light to dark. `sea` is the old blue: old links all say
// scheme=blue because that was the default, so only a choice made here counts.
const RAMPS = {
  clay: ['#f7ead6', '#f0cda2', '#e5a06c', '#d0714a', '#a5452f', '#6b2320'],
  sea: ['#eff6fb', '#c6dbef', '#8fc0e0', '#4d94c8', '#1f66ab', '#0a3a75'],
  green: ['#eef7ea', '#c7e9c0', '#92d08b', '#4aa95f', '#1f7d3f', '#04502a'],
  red: ['#feeae2', '#fcbba1', '#fb8a69', '#ea4a35', '#b9171d', '#700a12'],
  purple: ['#f3f1f8', '#d5d4e8', '#aeabd3', '#857fbc', '#623f9f', '#40087c'],
};
const RAMP_NAMES = { clay: 'Clay', sea: 'Blue', green: 'Green', red: 'Red', purple: 'Purple' };

let STATE = null;            // the whole state, for its own change
let F = [];                 // areas at the level on the map
let towns = null;           // town circles, once wanted
let st = null;              // the map
let picked = null; let versus = null; let hot = null; // versus: the area the picked one is set against, else the state
let view = 'flat'; let isle = 'state';
let high = true; let all = false;
let since = false;          // showing the change since five years earlier instead of today's numbers
let cut = null;             // a filter on the variable shown: { side: 'min' or 'max', at }
let marks = []; let dots = [];
let embedded = false;
const wide = matchMedia('(min-width:800px)');
const roomy = matchMedia('(min-width:1121px)');
const compact = () => wide.matches && !roomy.matches;
const margin = () => (compact() ? 16 : Math.max(innerWidth * 0.03, 20)); // same as the style sheet

// One panel, the details on the left. It can be minimized. With an area picked,
// its lower part shows the ranking or, on request, every variable for that area.
let slim = false; let full = false; let roamed = false;
const isSlim = () => slim && wide.matches;
const hasPicked = () => wide.matches && !!picked && picked.level !== 'state' && !byTown();
const isFull = () => full && hasPicked();

// Dragging its edge changes the panel's width. `want` is what the visitor set,
// `grew` what fits now, both as pixels added to the width in the style sheet.
// It is kept in this browser. The map always keeps a clear part beside it.
let want = 0; let grew = 0;
try { const kept = JSON.parse(localStorage.getItem('atlas-sizes')); if (Number.isFinite(kept?.side)) want = kept.side; } catch { /* no storage here */ }
function fitSizes() {
  const whole = $('mapbox').clientWidth - 2 * margin(); const spare = Math.max(0, whole - (compact() ? 288 + 380 : 368 + 320));
  grew = isSlim() ? 0 : Math.round(Math.max(compact() ? 0 : -52, Math.min(want, spare, 320)));
  $('app').style.setProperty('--side-more', `${grew}px`); $('app').classList.toggle('thin', !compact() && grew < -8);
}
const resized = () => { drawAll(); reframe(); setMarks(); try { localStorage.setItem('atlas-sizes', JSON.stringify({ side: want })); } catch { /* no storage here */ } };
function grab(e) {
  const el = e.target.closest?.('[data-size]'); if (!el || e.button || !wide.matches || isSlim()) return;
  const from = grew; let moved = false; let frame = 0;
  const move = (m) => {
    const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY; if (!moved && Math.hypot(dx, dy) < 5) return;
    if (!moved) { moved = true; $('app').classList.add('sizing'); $('tip').hidden = true; showTopic(null); }
    want = from + dx;
    frame ||= requestAnimationFrame(() => { frame = 0; arrange(); fitSpot(); drawStrip(); });
  };
  const end = () => {
    el.removeEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) el.removeEventListener(t, end); if (!moved) return;
    cancelAnimationFrame(frame); arrange(); want = grew;
    $('app').classList.remove('sizing');
    // Letting go of the arrow after a drag is not a click on it.
    const stop = (c) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => { removeEventListener('click', stop, { capture: true }); resized(); });
  };
  el.setPointerCapture(e.pointerId); el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function nudge(e) {
  if (!e.target.matches?.('.grip')) return;
  const step = { ArrowRight: 24, ArrowLeft: -24 }[e.key]; if (!step && e.key !== 'Home') return;
  e.preventDefault(); want = step ? grew + step : 0; resized(); want = grew;
}

const M = () => getState().selectedVariable;
const level = () => getState().activeLayer;
const byTown = () => D.isPoints(M());
const list = () => (byTown() ? towns || [] : F);
const FELL = ['#1f66ab', '#8fc0e0']; const ROSE = ['#e5a06c', '#a5452f']; const STILL = '#dfe6e2';
function paint(k = M()) { if (changing()) { const c = D.changeCuts(F, k); return { cuts: c, colors: c.length > 1 ? [...FELL, ...ROSE] : [FELL[0], ROSE[1]] }; } const cuts = byTown() ? [] : D.cuts(F, k); return { cuts, colors: COLORS(RAMPS[getState().colorScheme] || RAMPS.clay, cuts.length + 1) }; }
let now = { cuts: [], colors: ['#d0714a'] };
const color = (v) => { let i = 0; while (i < now.cuts.length && v >= now.cuts[i]) i++; return now.colors[i]; };
// What is on screen for an area: its number, or how much that number changed.
const changing = () => since && !byTown() && D.hasChange(M(), level());
const val = (f) => (f.town || !changing() ? D.value(f, M()) : D.change(f, M()));
const words = (f) => (f.town || !changing() ? D.showArea(M(), f) : D.showChange(M(), D.change(f, M())));
const shade = (f) => (changing() && !D.isClear(f, M()) ? STILL : color(val(f)));
const stood = () => { const n = D.periods(M())[0]; return `since ${n}`; };
const cutting = () => !!cut && !since && F.length > 1 && !byTown();
// Compared as written, so an area shown as 40.0% counts as "at least 40%".
const kept = (f) => { if (!cutting() || f.town) return true; const v = D.value(f, M()); if (v == null) return false; const n = D.written(M(), v); return cut.side === 'min' ? n >= cut.at : n <= cut.at; };
const leftOut = () => (changing() ? F.filter((f) => !D.isClear(f, M())).map((f) => f.id) : cutting() ? F.filter((f) => !kept(f)).map((f) => f.id) : []);
const cutText = () => { const [pre, post] = D.units(M()); return `${pre}${cut.at.toLocaleString('en-US')}${post === 'min' ? ' min' : post} or ${cut.side === 'min' ? 'more' : 'less'}`; };
const cutCount = () => `${F.filter(kept).length} of ${F.filter((f) => D.value(f, M()) != null).length}`;
const sorted = (l) => l.filter((f) => val(f) != null && (!changing() || D.isClear(f, M()))).sort((a, b) => val(b) - val(a));

export async function start(root) {
  const page = document.createElement('template'); page.innerHTML = markup; root.replaceWith(page.content);
  embedded = isEmbedded(); document.documentElement.classList.toggle('embedded', embedded);
  bind();
  let config;
  try {
    let reps; [config, reps] = await Promise.all([loadConfig(), loadRepData()]);
    await D.initData(config.variables, reps);
  } catch (e) { return fail(e); }

  setState({ activeLayer: 'house', colorScheme: 'clay' });
  readFromUrl({ activeLayer: Object.keys(D.LEVELS), colorScheme: Object.keys(RAMPS), selectedVariable: D.menuKeys(), compareVariable: D.menuKeys().filter(D.canCompare) });
  const asked = readLink();
  buildMenus(); drawControls();
  try { [F, [STATE]] = await Promise.all([D.loadAreas(level()), D.loadAreas('state')]); } catch (e) { return fail(e); }
  const first = fromLink(asked); ready = true;
  now = paint(); drawAll();

  subscribe(onState);
  // A link pasted over this page's own opens like a fresh visit.
  addEventListener('hashchange', () => location.reload());
  document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => openTab(b.dataset.tab, config); });
  try {
    st = await createStage($('map'), { island: isle, padding, cooperative: embedded || !wide.matches, onHover, onPick: (f) => { if (f !== picked) pick(f, true); }, onFrame: drawMarks });
    st.map.on('idle', settle); st.map.on('movestart', (e) => { if (e.originalEvent) roamed = true; });
    st.setAreas(level(), F); await syncMap(); await go(first, isle, 0); $('wait').hidden = true; if (picked) st.pick(picked); if (versus) st.also(versus); setMarks();
    if (import.meta.env.DEV) window.__atlas = { st, D };
  } catch (e) { console.error(e); st = null; $('wait').hidden = false; $('wait').textContent = 'The map could not start in this browser. The numbers still work.'; }
  if (asked.get('tab') === 'data') openTab('data', config);
  warmSearch();
}
function fail(e) { console.error('Dashboard data failed to load:', e); $('wait').hidden = false; $('wait').textContent = 'The data did not load. Check your connection and reload the page.'; }

// ── State ──────────────────────────────────────────────────────────────────

async function onState(s, changed) {
  if ('activeLayer' in changed) {
    const want = s.activeLayer; let next;
    try { next = await D.loadAreas(want); } catch (e) { console.error(e); if (level() === want) setState({ activeLayer: F[0]?.level || 'house' }); return; }
    if (level() !== want) return; // a newer pick is on its way
    F = next; if (since && !D.hasChange(M(), want)) { since = false; say(noChange()); } picked = null; versus = null; all = false; hot = null; if (want === 'state' && view === 'bars') view = 'flat';
    st?.setAreas(want, F); if (st) st.setView(view, st.S.view === view ? 0 : 900);
  }
  if ('selectedVariable' in changed) cut = null; // a cutoff belongs to one variable
  if ('selectedVariable' in changed && since && !D.hasChange(M(), level())) { since = false; say(noChange()); }
  if ('selectedVariable' in changed && s.compareVariable === s.selectedVariable) setState({ compareVariable: null });
  now = paint(); drawAll(); await syncMap(); setMarks();
}

// Everything the map shows, from the state.
async function syncMap() {
  const s = getState(); const only = byTown(); const over = !only && s.showMillionaires;
  if (only || over) { try { towns = await D.loadTowns(); } catch (e) { console.error(e); } if (only) { now = paint(); drawAll(); } }
  if (!st) return;
  const k = only ? null : s.selectedVariable; const cmp = !only && !changing() && s.compareVariable;
  const shaky = { 1: [], 2: [] };
  if (k && s.showReliability && !changing()) for (const f of F) { const t = D.shaky(f, k); if (t) shaky[t].push(f.id); }
  st.show({ measure: !k ? 'alice_rate' : changing() ? D.changeKey(k) : k, paint: now, second: cmp ? { key: cmp, cuts: D.cuts(F, cmp) } : null, shaky, towns: only ? 'only' : over ? 'over' : null, townFeats: towns, out: leftOut() });
}

function pick(f, fromMap) {
  picked = f || null; if (versus && (!f || f === versus)) { versus = null; st?.also(null); } $('tip').hidden = true;
  arrange(); if (f && f.level !== 'state' && f.isle !== isle && isle !== 'state') go(view, f.isle);
  else if (f && isle === 'state' && (f.level === 'house' || f.level === 'senate')) go(view, f.isle);
  if (!fromMap && st && st.S.picked !== picked) st.pick(picked);
  drawAll(); if (fromMap && f) $('col').scrollTop = 0; setMarks();
}
// Set the picked area against another at its level, or the state again (null).
function against(f) {
  versus = f || null; st?.also(versus); if (f && isle !== 'state' && f.isle !== isle) go(view, 'state');
  drawAll(); setMarks(); $('versus')?.focus({ preventScroll: true });
}
// The clear part of the map changed: fit the island to it again, unless the
// visitor has moved the map, then only slide a covered area into view.
function reframe() {
  if (!st) return; if (!roamed) { st.refit(600); return; }
  if (!picked) return; const e = edge(); const x = st.anchor(picked).x; const by = x > e.right - 60 ? x - e.right + 100 : x < e.left + 40 ? x - e.left - 80 : 0;
  if (by) st.map.panBy([by, 0], { duration: 500 });
}
function fold(on) { slim = on; drawAll(); reframe(); setMarks(); $('fold').focus({ preventScroll: true }); }
function showFull(on) { full = on; drawAll(); $('col').scrollTop = 0; $(on ? 'back' : 'allvars')?.focus({ preventScroll: true }); }

async function go(v, i, ms) {
  if (v === 'terrain' && view !== 'terrain') {
    const b = document.querySelector('[data-view=terrain]'); b.setAttribute('aria-busy', 'true');
    try { await loadHeights(); } catch (e) { console.error(e); say('The terrain did not load. Check your connection and try again.'); return; } finally { b.removeAttribute('aria-busy'); }
  }
  view = v; isle = i; roamed = false; if (st) { st.S.island = i; st.setView(v, ms); } drawControls(); setMarks();
}
// ── Change over time ───────────────────────────────────────────────────────
// Swaps every number on the map, the dots and the ranking for its change since
// five years earlier. Changes inside the margin of error are left gray.
const noChange = () => `${D.measureName(M())} has no earlier numbers ${D.hasChange(M()) ? 'for districts' : 'to compare'}, so this is ${D.measureYear(M())}.`;
async function showSince(on) {
  since = on; cut = null; if (on) { versus = null; st?.also(null); if (view === 'bars') go('flat', isle); }
  // Some figures only go back for counties and the state.
  if (on && !D.hasChange(M(), level())) { setState({ activeLayer: 'county' }); say(`Earlier ${D.measureName(M())} numbers are for counties only, so here are the counties.`); return; }
  if (on) { const d = F.filter((f) => D.isClear(f, M())).map((f) => D.change(f, M())); high = d.filter((n) => n > 0).length >= d.length / 2; } else high = true;
  now = paint(); drawAll(); await syncMap(); setMarks(); $('since').focus({ preventScroll: true });
}
let sayTimer = 0;
function say(text, ms = 5000) { const w = $('wait'); w.replaceChildren(make('span', { textContent: text })); w.hidden = false; clearTimeout(sayTimer); sayTimer = setTimeout(() => { w.hidden = true; }, ms); }

// ── Links ──────────────────────────────────────────────────────────────────
// The address holds what is on screen, so a reload or a copied link opens it:
//   var, layer, scheme, overlay, rel   as in state/urlSync.js
//   area, with                         a district number, or a county's island
//   change                             1 while showing change over time
//   min or max                         a filter on the variable's value
//   isle, view, list, tab              where the map is, how it is drawn, which page
let ready = false; let tabNow = 'map';
const codeOf = (f) => String(f.d || f.isle);
function linkHash() {
  const s = getState(); const p = stateParams();
  if (s.selectedVariable !== 'alice_rate' || /[?&]var=/.test(location.search)) p.set('var', s.selectedVariable);
  if (picked && picked.level !== 'state') p.set('area', codeOf(picked)); if (versus) p.set('with', codeOf(versus)); if (changing()) p.set('change', '1'); else if (cutting()) p.set(cut.side, cut.at);
  if (isle !== 'state') p.set('isle', isle); if (view !== 'flat') p.set('view', view); if (isFull()) p.set('list', '1'); if (tabNow === 'data') p.set('tab', 'data');
  return `#${p.toString().replace(/%2C/g, ',')}`;
}
const fullLink = () => `${location.origin}${location.pathname}${linkHash()}`;
// In a frame the address keeps to what it always held: the Millionaire Report
// embed is told apart by its `var`, so a frame must never gain one.
function keepLink() {
  if (!ready) return; $('openFull').href = $('openFull2').href = fullLink();
  const hash = embedded ? `#${stateParams().toString().replace(/%2C/g, ',')}` : linkHash(); if (location.hash !== hash) history.replaceState(null, '', hash);
}
const readLink = () => new URLSearchParams(`${location.hash.slice(1)}&${location.search.slice(1)}`);
function fromLink(p) {
  const find = (key) => (level() === 'state' || !p.get(key) ? null : F.find((f) => codeOf(f) === p.get(key)) || null);
  if (byTown()) return p.get('view') === 'bars' ? 'bars' : 'flat';
  picked = find('area'); versus = picked && find('with') !== picked ? find('with') : null; full = !!picked && p.get('list') === '1';
  if (document.querySelector(`[data-isle="${CSS.escape(p.get('isle') || '')}"]`)) isle = p.get('isle'); else if (picked && picked.level !== 'county' && (!versus || versus.isle === picked.isle)) isle = picked.isle;
  if (!p.get('var') || p.get('var') === M()) for (const side of ['min', 'max']) if (p.get(side) && Number.isFinite(+p.get(side))) cut = { side, at: +p.get(side) };
  since = p.get('change') === '1' && D.hasChange(M(), level());
  const v = p.get('view'); return v === 'terrain' || (v === 'bars' && level() !== 'state' && !since) ? v : 'flat';
}
const openShare = (on) => { $('sharemenu').hidden = !on; $('share').setAttribute('aria-expanded', String(on)); if (on) { $('copySaid').textContent = 'Copy link'; $('linkBox').hidden = true; } };
async function copyLink() {
  const url = fullLink(); let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch { /* a frame may not be allowed to; copy the older way */ }
  if (!ok) { const box = $('linkBox'); box.hidden = false; box.value = url; box.focus(); box.select(); try { ok = document.execCommand('copy'); } catch { /* left selected, to copy by hand */ } if (ok) { box.hidden = true; $('copyLink').focus(); } }
  $('copySaid').textContent = ok ? 'Link copied' : 'Copy the link below';
}
async function picture() {
  const b = $('saveImage'); const said = b.lastElementChild; if (b.disabled) return; b.disabled = true; said.textContent = 'Making the image';
  try { await saveImage({ level: level(), areas: F, list: list(), towns, only: byTown(), over: !byTown() && getState().showMillionaires, picked, versus, isle, view, now, kept, side: cutting() ? cut.side : '', filter: cutting() ? `Showing ${cutCount()} ${D.LEVELS[level()].many}: ${cutText()}` : '', out: leftOut(), val, words, note: changing() ? sinceSource() : '', gray: gray(), key: steps(F.map(val).filter((x) => x != null)), ends, since: changing() ? sinceText() : null, measure: changing() ? D.changeKey(M()) : null, state: getState(), url: 'hiappleseed.org/data-dashboard' }); said.textContent = 'Image saved'; } catch (e) { console.error(e); said.textContent = 'The image could not be made'; }
  b.disabled = false; setTimeout(() => { said.textContent = 'Save as image'; }, 4000);
}

// ── Text column ────────────────────────────────────────────────────────────

function drawAll() { drawControls(); arrange(); drawSide(); drawStrip(); drawScale(); }

// Sets out the panel and moves the map's own controls clear of it.
function arrange() {
  const app = $('app'); const s = isSlim(); app.classList.toggle('slim', s); app.classList.toggle('full', isFull());
  const b = $('fold'); b.setAttribute('aria-expanded', String(!s)); b.title = s ? 'Show details' : 'Minimize, or drag to resize'; b.setAttribute('aria-label', s ? 'Show the details' : 'Minimize the details');
  app.classList.remove('tight'); if (!wide.matches) return;
  fitSizes();
  const room = $('mapbox').clientWidth - 2 * margin() - (s ? 0 : 400 + grew);
  app.classList.toggle('tight', compact() || $('isles').scrollWidth + $('viewCard').offsetWidth + 22 > room);
}
// The color steps some area falls in: a change may only go one way.
function steps(v) {
  if (!changing()) return now; const lo = Math.min(...v); const hi = Math.max(...v); const from = (i) => now.cuts[i - 1] ?? -Infinity; const to = (i) => now.cuts[i] ?? Infinity;
  const use = now.colors.map((_, i) => i).filter((i) => from(i) < hi && to(i) > lo); return { colors: use.map((i) => now.colors[i]), cuts: use.slice(1).map(from) };
}
// The color key while the details are minimized.
function drawScale() {
  const k = M(); const v = byTown() ? [] : F.map(val).filter((x) => x != null); const say1 = (n) => (changing() ? D.showChange(k, n) : D.show(k, n)); $('scale').hidden = v.length < 2; if (v.length < 2) return;
  $('scale').replaceChildren(say1(Math.min(...v)), make('span', {}, ...steps(v).colors.map((c) => { const i = make('i'); i.style.background = c; return i; })), say1(Math.max(...v)));
}
const sheetUrl = (f) => `${import.meta.env.BASE_URL}factsheet.html?geo_id=${encodeURIComponent(f.properties.GEOID)}&level=${f.level}`;
const SHEET = '<path d="M6 3.500h8l4 4v13H6zM13.500 3.500V8H18M9 12.500h6M9 16h6"/>'; const PERSON = '<path d="M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20c.4-3.500 3.500-5.500 7.500-5.500s7.100 2 7.500 5.500"/>';
const page = (href, sign, text) => make('a', { className: 'page', href, target: '_blank', rel: 'noopener' }, icon(sign), make('span', { textContent: text }));
const pages = (f) => make('div', { className: 'pages' }, page(sheetUrl(f), SHEET, 'Fact sheet'), ...(f.rep ? [page(summaryUrl(f), PERSON, 'Legislator summary')] : []));
// The picked area and the one it is compared with, on one printable page.
const TWO = '<path d="M4 4.500h7v15H4zM13 4.500h7v15h-7zM6.500 9h2M6.500 12.500h2M15.500 9h2M15.500 12.500h2"/>';
const both = (f) => (versus ? page(`${import.meta.env.BASE_URL}compare.html?level=${f.level}&a=${codeOf(f)}&b=${codeOf(versus)}`, TWO, 'Side-by-side sheet') : '');
// With an area picked: the way to all its variables, its printable pages, and
// back to the state. On phones the variables are further down the same page.
function drawGo(f) {
  const box = $('go'); box.hidden = !f || isFull(); if (box.hidden) { box.replaceChildren(); return; }
  const open = make('button', { type: 'button', className: 'allvars', id: 'allvars', onclick: () => (wide.matches ? showFull(true) : $('lower').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' })) }, make('span', { textContent: `All variables for ${f.title}` }), icon(wide.matches ? '<path d="M9 5l7 7-7 7"/>' : '<path d="M5 9l7 7 7-7"/>'));
  const shut = make('button', { type: 'button', className: 'shut', id: 'shut', title: 'Back to statewide', ariaLabel: `Close ${f.title} and go back to the state`, onclick: () => { pick(null); $('mapbox').querySelector('canvas')?.focus({ preventScroll: true }); } }, icon('<path d="M6 6l12 12M18 6L6 18"/>'));
  const links = pages(f); links.append(both(f)); box.replaceChildren(open, shut, links);
}
// Every variable for the picked area, in place of the chart and the ranking.
function fullList(f) {
  const back = make('button', { type: 'button', className: 'back', id: 'back', onclick: () => showFull(false) }, icon('<path d="M15 5l-7 7 7 7"/>'), 'Back to the ranking');
  return [back, make('div', { className: 'who' }, make('h3', { textContent: f.title }), ...about(f)), pages(f), ...apart(f), make('div', { className: 'figures' }, figures(f), ...(f.places ? [covers(f)] : []))];
}

// Where and when, beside the headline number, a little smaller if it has to be. If
// the name or the number is too long for that, it goes under the number (on phones, back into the caption).
function fitSpot() {
  const box = $('big'); const spot = box.querySelector('.spot'); box.classList.remove('under'); if (!spot) return;
  const place = spot.firstChild; const num = box.firstChild; if (!num.offsetWidth) return;
  const over = () => place.scrollWidth > place.clientWidth || spot.scrollWidth > spot.clientWidth || spot.offsetHeight > num.offsetHeight + 8;
  place.style.fontSize = ''; for (let size = Math.floor(parseFloat(getComputedStyle(place).fontSize)); over() && size >= 15; size--) place.style.fontSize = `${size}px`;
  if (over()) { place.style.fontSize = ''; box.classList.add('under'); }
}

// "From 9.4% to 10.0%", and whether that is a real change.
function sinceText(f = picked || null) {
  const k = M(); const a = f || STATE; const from = `From ${D.showEarlier(a, k)} to ${D.showArea(k, a)}${D.inDollars(k) ? ', after inflation' : ''}.`;
  const sure = D.changeMargin(a, k) == null ? '' : D.isClear(a, k) ? '' : 'No clear change: within the margin of error.';
  return { from, sure, unit: D.changeUnit(k), stood: stood(), big: D.showChange(k, D.change(a, k), false) };
}
function drawSide() {
  const k = M(); const f = picked; const only = byTown(); $('app').classList.toggle('picked', !!f);
  drawTopics(); $('mName').textContent = D.measureName(k); $('mName').classList.toggle('long', D.measureName(k).length > 24); $('mDef').textContent = D.measureNote(k); clampDef();
  const total = only ? list().reduce((n, t) => n + t.properties.millionaires, 0) : null;
  const s5 = changing() ? sinceText(f) : null;
  const big = only ? (towns ? total.toLocaleString('en-US') : '') : s5 ? s5.big : f ? D.showArea(k, f) : D.showState(k);
  const plain = only || isSlim(); const spot = make('span', { className: 'spot', ariaHidden: 'true' }, make('span', { className: 'place', textContent: f ? f.name : 'Statewide' }), make('span', { className: 'yr', textContent: s5 ? s5.unit + s5.stood : D.measureYear(k) }));
  $('big').replaceChildren(make('span', { className: 'num', textContent: big }), ...(plain ? [] : [spot])); $('big').className = `big${big.length > 9 ? ' longest' : big.length > 6 ? ' long' : ''}`;
  if (only) $('cap').textContent = towns ? `people on Wealth-X’s list, in ${towns.length} towns` : '';
  else if (s5 && isSlim()) $('cap').textContent = `${f ? f.name : 'statewide'}, ${s5.unit}${s5.stood}`;
  else if (s5) $('cap').replaceChildren(make('span', { className: 'said', textContent: `${f ? f.name : 'statewide'}, ${s5.unit}${s5.stood}` }), make('span', { className: 'was', textContent: [s5.from, s5.sure].filter(Boolean).join(' ') }));
  else if (f && isSlim()) $('cap').textContent = f.name;
  else if (f) $('cap').replaceChildren(make('span', { className: 'said', textContent: `${f.name}, ${D.measureYear(k)}` }), make('span', { className: 'heard', textContent: [' ', D.gap(f, k), D.rank(f, k, F), D.margin(f, k)].filter(Boolean).join('. ') }));
  else if (plain) $('cap').textContent = `statewide, ${D.measureYear(k)}${cutting() ? `. Showing ${cutCount()}: ${cutText()}` : ''}`;
  else $('cap').replaceChildren(make('span', { className: 'said', textContent: `statewide, ${D.measureYear(k)}` }), ...(cutting() ? [make('span', { className: 'only', ariaHidden: 'true', textContent: `${cutCount()} ${D.LEVELS[level()].many} at ${cutText()}` })] : []));
  fitSpot();
  if (!f) full = false; const beside = hasPicked(); drawGo(f && f.level !== 'state' && !only ? f : null);
  const held = $('lower').contains(document.activeElement) ? document.activeElement.dataset.k : null;
  $('lower').replaceChildren(...(only ? townList() : isFull() ? fullList(f) : f && !beside ? card(f) : level() === 'state' ? card(F[0]) : ranking()));
  // The column scrolls as one. A new variable or level starts it at the top.
  const showing = `${k} ${level()}`; if (showing !== drawSide.showing) { drawSide.showing = showing; if (!isFull()) $('col').scrollTop = 0; }
  if (held) $('lower').querySelector(`[data-k="${held}"]`)?.focus({ preventScroll: true });
}
function clampDef() { const box = $('mDef'); box.classList.remove('open'); $('more').textContent = 'Read more'; $('more').hidden = box.scrollHeight <= box.clientHeight + 2; }

let resting = 0;             // rows sliding under the pointer while scrolling do not light the map
function rows(items, unit) {
  clearTimeout(resting);
  return make('ol', { className: `rank${all ? '' : ' short'}` }, ...items.map((f) => {
    const dot = make('i'); dot.style.background = unit ? 'var(--circle)' : shade(f);
    const b = make('button', { type: 'button', onclick: () => (unit ? null : pick(f)), onmouseenter: () => { clearTimeout(resting); resting = setTimeout(() => st?.hover(f), 70); }, onmouseleave: () => { clearTimeout(resting); st?.hover(null); } }, dot, make('span', { textContent: f.name }), make('b', { textContent: words(f) }));
    b.dataset.id = f.id; if (!unit && f === picked) b.setAttribute('aria-current', 'true'); return make('li', {}, b);
  }));
}
// Only the clear changes are ranked; the rest are counted under them.
function changes() {
  const all1 = sorted(F); const items = all1.filter((f) => (high ? val(f) > 0 : val(f) < 0)); if (!high) items.reverse(); const { many } = D.LEVELS[level()]; const still = F.filter((f) => val(f) != null).length - all1.length;
  const flip = make('button', { type: 'button', className: 'link', id: 'flip', textContent: high ? 'Show decreases' : 'Show increases', onclick: () => { high = !high; drawSide(); $('flip').focus(); } });
  const out = [source(), make('div', { className: 'lh' }, make('h3', { textContent: high ? 'Biggest increases' : 'Biggest decreases' }), flip), items.length ? rows(items) : make('p', { className: 'none', textContent: `No ${many} with a clear ${high ? 'increase' : 'decrease'}.` })];
  if (!wide.matches && !all && items.length > 6) out.push(make('button', { type: 'button', className: 'link', textContent: `Show all ${items.length}`, onclick: () => { all = true; drawSide(); } }));
  if (still) out.push(make('p', { className: 'src', textContent: `${still} of ${all1.length + still} ${many} changed by less than the margin of error.` })); return out;
}
function ranking() {
  if (changing()) return changes();
  const items = sorted(F).filter(kept); if (!high) items.reverse(); const what = D.LEVELS[level()].many;
  const flip = make('button', { type: 'button', className: 'link', id: 'flip', textContent: high ? 'Show lowest first' : 'Show highest first', onclick: () => { high = !high; drawSide(); $('flip').focus(); } });
  const out = [source(), make('div', { className: 'lh' }, make('h3', { textContent: cutting() ? `${what[0].toUpperCase()}${what.slice(1)} at ${cutText()}` : `${high ? 'Highest' : 'Lowest'} ${what}` }), flip), items.length ? rows(items) : make('p', { className: 'none', textContent: `No ${what} at ${cutText()}.` })];
  if (!wide.matches && !all && items.length > 6) out.push(make('button', { type: 'button', className: 'link', textContent: `Show all ${items.length}`, onclick: () => { all = true; drawSide(); } }));
  return out;
}
const source = () => make('p', { className: 'src', textContent: `Source: ${changing() ? sinceSource() : D.measureSource(M())}` });
const sinceSource = () => { const k = M(); const [was, is] = D.periods(k); const who = D.measureSource(k).replace(/ \d{4}$/, ''); return `${who}, ${was} and ${is}${picked?.d || level() === 'house' || level() === 'senate' ? '. Lines changed in 2022, so earlier district numbers are estimates built from neighborhoods.' : D.changeMargin(STATE, k) == null ? '. These figures come without a margin of error.' : ''}`; };

const table = (head, body, className = 'also') => make('table', { className }, make('thead', {}, make('tr', {}, ...head.map((x) => make('th', { textContent: x, scope: 'col' })))), ...body);
// Its groups fold. The one with the variable on the map starts open; what the
// visitor opens or shuts stays that way until a variable from a shut group is picked.
const unfolded = new Set(); let lastGroup = null;
function groupHead(g, rows, span) {
  const head = make('button', { type: 'button', className: 'gh' }, icon(GROUP_ICONS[g.label] || ''), make('span', { textContent: g.label }), make('small', {}, String(rows.length), make('span', { className: 'heard', textContent: rows.length === 1 ? ' variable' : ' variables' })), icon('<path d="m6 9 6 6 6-6"/>', 'chev')); head.dataset.k = `group ${g.label}`;
  const set = () => { const on = unfolded.has(g.label); head.setAttribute('aria-expanded', String(on)); for (const r of rows) r.hidden = !on; };
  head.onclick = () => { if (!unfolded.delete(g.label)) unfolded.add(g.label); set(); }; set();
  return make('tr', { className: 'cat' }, make('th', { colSpan: span, scope: 'colgroup' }, head));
}
function figures(f) {
  const own = f.level === 'state';
  const sets = D.panelGroups().map((g) => ({ ...g, keys: g.keys.filter((k) => D.value(f, k) != null) })).filter((g) => g.keys.length);
  const mine = sets.find((g) => g.keys.includes(M()))?.label; if (mine && mine !== lastGroup) { if (!unfolded.has(mine)) { unfolded.clear(); unfolded.add(mine); } lastGroup = mine; }
  const groups = sets.map((g) => {
    const rows = g.keys.map((k) => {
      const name = D.menuKeys().includes(k) ? make('button', { type: 'button', textContent: D.measureName(k), title: 'Show on the map', onclick: () => setState({ selectedVariable: k }) }) : D.measureName(k); if (name.dataset) name.dataset.k = k;
      const tr = make('tr', { className: k === M() ? 'now' : '' }, make('td', {}, name), make('td', { textContent: D.showArea(k, f) })); if (since) tr.append(make('td', D.change(f, k) == null ? { textContent: '–', title: 'No earlier number' } : { textContent: D.showChange(k, D.change(f, k), false), ...(D.isClear(f, k) ? {} : { className: 'dim', title: 'Within the margin of error' }) })); else if (!own) tr.append(make('td', { textContent: versus ? D.showArea(k, versus) : D.showState(k) })); return tr;
    });
    return make('tbody', {}, groupHead(g, rows, own && !since ? 2 : 3), ...rows);
  });
  const short = (a) => (a.d ? `District ${a.d}` : a.title.replace(/ County$/, ''));
  const list = table(since ? ['Variable', own ? 'State' : f.level === 'county' ? 'County' : 'District', 'Change'] : own ? ['Variable', 'State'] : ['Variable', versus ? short(f) : f.level === 'county' ? 'County' : 'District', versus ? short(versus) : 'State'], groups, `also groups${versus ? ' two' : ''}`);
  if (since) { const box = document.createDocumentFragment(); box.append(list, make('p', { className: 'src', textContent: `Changes are since 2015–2019${f.d ? '' : ' (ALICE, 2019)'}, after inflation. Gray ones are within the margin of error.` })); return box; }
  if (own) return list;
  // What the last column shows: the state, or another area at the same level.
  const sel = make('select', { id: 'versus', onchange: (e) => against(F.find((a) => String(a.id) === e.target.value)) }, make('option', { value: '', textContent: 'the state' }), ...F.filter((a) => a !== f).sort((a, b) => a.d - b.d).map((a) => make('option', { value: a.id, textContent: a.d ? `${a.d}: ${a.name}` : a.name, selected: a === versus })));
  const box = document.createDocumentFragment(); box.append(make('label', { className: 'versus' }, 'Compare with', sel), versus ? make('div', { className: 'pages' }, both(f)) : '', list); return box;
}
const covers = (f) => make('p', { className: 'src', textContent: `Covers ${f.places.replace(/^P(?=ortions? of)/, 'p')}.` });
const about = (f) => (f.rep ? [make('p', { className: 'rep' }, make('b', { textContent: `${D.LEVELS[f.level].rep} ${f.rep.name}` }), ` (${f.rep.party})`)] : []);
// Where the area is farthest from the state, one variable per topic. Each opens on the map.
function apart(f) {
  const top = standouts(f, F, 3); if (!top.length) return [];
  return [make('section', { className: 'apart' }, make('h4', { textContent: 'Stands out most from the state' }), ...top.map(({ k }) => {
    const b = make('button', { type: 'button', title: 'Show on the map', onclick: () => setState({ selectedVariable: k }) }, make('span', {}, D.measureName(k), make('small', { textContent: D.rank(f, k, F) })), make('b', { textContent: D.showArea(k, f) }));
    b.dataset.k = `apart ${k}`; if (k === M()) b.setAttribute('aria-current', 'true'); return b;
  }))];
}
function card(f) {
  const kids = f.level === 'state' ? [make('div', { className: 'lh' }, make('h3', { textContent: 'Every statewide figure' }), make('a', { className: 'link', href: sheetUrl(f), target: '_blank', rel: 'noopener', textContent: 'Fact sheet' }))]
    : [make('div', { className: 'lh' }, make('h3', { textContent: f.title }), make('button', { type: 'button', className: 'link', id: 'back', textContent: 'Back to state', onclick: () => pick(null) })), ...about(f), ...(f.places ? [covers(f)] : []), ...apart(f)];
  kids.push(figures(f), source());
  return [make('div', { className: 'card' }, ...kids)];
}
// The circles count people on one list. The wealth ranges are a separate
// statewide estimate, so the page says so beside them.
function townList() {
  const body = make('tbody', {}, ...MILLIONAIRE_TIERS.map((t) => make('tr', {}, make('td', { textContent: t.range }), make('td', { textContent: t.people.toLocaleString('en-US') }), make('td', { textContent: `$${t.wealth.toFixed(1)}B` }))));
  const out = [make('div', { className: 'lh' }, make('h3', { textContent: 'Statewide estimate by wealth range, 2024' })), table(['Net worth', 'People', 'Wealth'], [body]), make('div', { className: 'lh' }, make('h3', { textContent: 'On the map, by town' })), Object.assign(rows(sorted(list()), 'town'), { className: `rank town-list${all ? '' : ' short'}` })];
  if (!wide.matches && !all) out.push(make('button', { type: 'button', className: 'link', textContent: `Show all ${list().length}`, onclick: () => { all = true; drawSide(); } }));
  out.push(source()); return out;
}

// ── Every area on one line; its colors are the map's key ───────────────────

const svgEl = (t, a, text) => { const n = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) n.setAttribute(k, a[k]); if (text) n.textContent = text; return n; };
function drawStrip() {
  const svg = $('strip'); const k = M(); const has = !byTown() && F.length > 1; $('dist').hidden = !has; $('levels').hidden = byTown(); document.querySelector('.geo').hidden = byTown(); $('side').style.setProperty('--h', now.colors[1] || now.colors[0]); dots = []; drawKey(); if (!has) return;
  const W = svg.clientWidth; if (!W) return;
  const turn = changing(); const items = F.filter((f) => val(f) != null); const v = items.map(val);
  // Say what a dot is and which way the scale runs.
  $('dotKey').textContent = `Each dot is one ${D.LEVELS[level()].one}`;
  const share = D.tick(k, v[0] ?? 0).includes('%') ? ' share' : ''; $('lowEnd').textContent = `← Lower${share}`; $('highEnd').textContent = `Higher${share} →`; if (turn) { $('lowEnd').textContent = '← Decreased'; $('highEnd').textContent = 'Increased →'; }
  const lo = Math.min(...v, ...(turn ? [0] : [])), hi = Math.max(...v, ...(turn ? [0] : [])); const x = (n) => 9 + ((n - lo) / (hi - lo || 1)) * (W - 18); const base = 80;
  const out = [];
  for (let i = 0; i <= now.cuts.length; i++) { const from = now.cuts[i - 1] ?? -Infinity; const to = now.cuts[i] ?? Infinity; if (from >= hi || to <= lo) continue; const a = from <= lo ? 0 : x(from); const b = to >= hi ? W : x(to) - 1.5; out.push(svgEl('rect', { x: a, y: base + 4, width: Math.max(0, b - a), height: 7, fill: now.colors[i] })); }
  // Round numbers on the scale: closer together if fewer than two fit.
  let ticks = [];
  for (const parts of [3.4, 5, 8]) {
    const raw = (hi - lo) / parts || 1; const p = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 5, 10].map((m) => m * p).find((m) => m >= raw * 0.999); let end = -99; ticks = [];
    for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + step * 1e-6; t += step) { const label = turn ? D.tickChange(k, t) : D.tick(k, t); const w = label.length * 8.4; const cx = Math.max(w / 2, Math.min(W - w / 2, x(t))); if (cx - w / 2 < end + 8 || ticks.some((n) => n.textContent === label)) continue; end = cx + w / 2; ticks.push(svgEl('text', { x: cx, y: base + 29, 'text-anchor': 'middle' }, label)); }
    if (ticks.length > 1) break;
  }
  out.push(...ticks);
  const s = turn ? D.change(STATE, k) : D.isTotal(k) ? null : D.stateValue(k); const sx = s == null || s < lo || s > hi ? null : x(s);
  if (turn) out.push(svgEl('line', { x1: x(0), x2: x(0), y1: 30, y2: base + 11, stroke: 'currentColor', 'stroke-width': 1, 'stroke-dasharray': '2 3', 'stroke-opacity': 0.7 }));
  if (sx != null) out.push(svgEl('line', { x1: sx, x2: sx, y1: 17, y2: base + 11, stroke: 'currentColor', 'stroke-width': 1.5 }), svgEl('text', { x: Math.max(18, Math.min(W - 18, sx)), y: 12, 'text-anchor': 'middle', class: 'st' }, 'State'));
  // Dots pile up where values are close; shrink them until the pile fits, and
  // start a second pile beside the first when dozens share one value.
  let r = items.length > 30 ? 4.7 : items.length > 6 ? 6 : 8; let put;
  for (;; r *= 0.88) {
    put = []; for (const f of [...items].sort((a, b) => val(a) - val(b))) { let cx = x(val(f)); const way = cx > W / 2 ? -1 : 1; let cy = base - r - 1; while (put.some((q) => Math.hypot(q.cx - cx, q.cy - cy) < 2 * r + 0.8)) { cy -= 1; if (r < 3.4 && cy < 17 + r) { cy = base - r - 1; cx += way * (2 * r + 0.8); } } put.push({ f, cx, cy }); }
    if (r < 3.4 || Math.min(...put.map((q) => q.cy)) > 17 + r) break;
  }
  dots = put.map((q) => ({ ...q, r, c: svgEl('circle', { cx: q.cx, cy: q.cy, r, fill: shade(q.f), stroke: 'currentColor', 'stroke-opacity': 0.35, 'stroke-width': 0.8, opacity: kept(q.f) ? 1 : 0.22 }) }));
  scaleOf = { lo, hi, W }; const line = [];
  if (cutting()) {
    const cx = Math.max(9, Math.min(W - 9, x(cut.at))); const [a, b] = cut.side === 'min' ? [0, cx] : [cx, W];
    out.push(svgEl('rect', { x: a, y: base + 4, width: b - a, height: 7, class: 'veil' }));
    const knob = svgEl('g', { class: 'knob' }); knob.append(svgEl('rect', { x: cx - 18, y: base - 4, width: 36, height: 24, fill: 'transparent' }), svgEl('circle', { cx, cy: base + 7.5, r: 8 })); line.push(svgEl('line', { x1: cx, x2: cx, y1: 20, y2: base + 7, class: 'cutline' }), knob);
  }
  svg.replaceChildren(...out, ...dots.map((d) => d.c), ...line); drawCut();
  svg.setAttribute('aria-label', turn ? `Change in ${D.measureName(k)} ${stood()} in all ${items.length} ${D.LEVELS[level()].many}, from ${D.showChange(k, Math.min(...v))} to ${D.showChange(k, Math.max(...v))}. State: ${D.showChange(k, s)}.` : `${D.measureName(k)} in all ${items.length} ${D.LEVELS[level()].many}, from ${D.show(k, lo)} to ${D.show(k, hi)}. State: ${D.showState(k)}.${cutting() ? ` Showing ${cutCount()}: ${cutText()}.` : ''}`); lightStrip();
}
function lightStrip() { for (const d of dots) { const on = d.f === hot || d.f === picked || d.f === versus; d.c.setAttribute('r', on ? Math.max(8, d.r) : d.r); d.c.setAttribute('stroke-opacity', on ? 1 : 0.35); d.c.setAttribute('stroke-width', on ? 2.4 : 0.8); if (on) d.c.parentNode?.insertBefore(d.c, $('strip').querySelector('.cutline')); } }

// ── A filter: only the areas at or past a number ───────────────────────────
// Set by typing or by dragging the line on the dots. The rest fade on the map
// and the dots, and leave the ranking.
let scaleOf = null;
const round = (raw) => { const p = 10 ** Math.floor(Math.log10(raw || 1)); return [1, 2, 5, 10].map((m) => m * p).find((m) => m >= raw * 0.999); };
const toStep = (v, step) => +(Math.round(v / step) * step).toPrecision(9);
const cutStep = () => Math.max(round((scaleOf.hi - scaleOf.lo) / 100), D.units(M())[0] ? 1 : 0.01);
function drawCut() {
  const on = cutting(); $('cut').hidden = !on; $('filter').hidden = on || changing(); $('filter').title = `Show only ${D.LEVELS[level()].many} above or below a number`; if (!on) return;
  const [pre, post] = D.units(M()); $('cutSide').value = cut.side; $('cutPre').textContent = pre; $('cutPost').textContent = post;
  const box = $('cutAt'); if (document.activeElement !== box || dragging) box.value = cut.at.toLocaleString('en-US', { maximumFractionDigits: 2 }); box.style.width = `${Math.max(2, box.value.length) + 0.3}ch`;
  $('cutMany').replaceChildren(cutCount(), make('span', { className: 'heard', textContent: ` ${D.LEVELS[level()].many}` }));
}
let dragging = false;
function setCut(next) { cut = next; drawSide(); drawStrip(); st?.leaveOut(leftOut()); if (!dragging) { setMarks(); keepLink(); } }
function startCut() {
  const v = F.map((f) => D.value(f, M())).filter((n) => n != null).sort((a, b) => a - b); const s = D.isTotal(M()) ? null : D.stateValue(M());
  setCut({ side: 'min', at: toStep(s ?? v[v.length >> 1], round((v.at(-1) - v[0]) / 8)) }); $('cutAt').focus(); $('cutAt').select();
}
function endCut() { setCut(null); $('filter').focus({ preventScroll: true }); }
function bindCut() {
  $('filter').onclick = startCut; $('cutOff').onclick = endCut;
  $('cutSide').onchange = (e) => setCut({ ...cut, side: e.target.value });
  const box = $('cutAt'); const typed = () => { const t = box.value.replace(/[^0-9.]/g, ''); return t && Number.isFinite(+t) ? +t : null; };
  box.oninput = () => { const at = typed(); if (at != null) setCut({ ...cut, at }); }; box.onblur = () => { if (cutting()) drawCut(); };
  box.onkeydown = (e) => {
    const way = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (e.key === 'Enter') box.blur(); if (e.key === 'Escape') { e.stopPropagation(); endCut(); } if (!way) return;
    e.preventDefault(); const step = cutStep(); const at = Math.max(0, toStep(cut.at + way * step, step)); box.value = at.toLocaleString('en-US', { maximumFractionDigits: 2 }); setCut({ ...cut, at });
  };
  // The strip itself holds the pointer, since the line is drawn anew as it moves.
  const strip = $('strip'); let frame = 0; let at = 0;
  strip.addEventListener('pointerdown', (e) => {
    if (e.button || !e.target.closest('.knob')) return; e.preventDefault(); strip.setPointerCapture(e.pointerId); dragging = true; strip.classList.add('sliding'); st?.hover(null);
    const move = (m) => { const { lo, hi, W } = scaleOf; const px = m.clientX - strip.getBoundingClientRect().left; const step = cutStep(); at = Math.max(lo - step, Math.min(hi + step, lo + ((px - 9) / (W - 18)) * (hi - lo))); at = Math.max(0, toStep(at, step)); frame ||= requestAnimationFrame(() => { frame = 0; if (cut && cut.at !== at) setCut({ ...cut, at }); }); };
    const end = () => { strip.removeEventListener('pointermove', move); for (const t of ['pointerup', 'pointercancel']) strip.removeEventListener(t, end); if (frame) { cancelAnimationFrame(frame); frame = 0; cut = { ...cut, at }; } strip.classList.remove('sliding'); setTimeout(() => { dragging = false; if (cut) setCut(cut); }); };
    strip.addEventListener('pointermove', move); strip.addEventListener('pointerup', end); strip.addEventListener('pointercancel', end);
  });
}
const nearest = (e) => { const b = $('strip').getBoundingClientRect(); const px = e.clientX - b.left, py = e.clientY - b.top; let best = null, bd = 26; for (const d of dots) { const q = Math.hypot(d.cx - px, d.cy - py); if (q < bd) { bd = q; best = d; } } return best?.f || null; };

const gray = () => changing() && F.some((f) => D.change(f, M()) != null && !D.isClear(f, M()));
function drawKey() {
  const s = getState(); const out = []; const only = byTown();
  if (gray()) out.push(make('p', {}, make('i', { className: 'still' }), 'Gray: within the margin of error'));
  if (!only && !changing() && s.compareVariable && view !== 'bars') out.push(make('p', {}, make('span', { className: 'rings', ariaHidden: 'true' }, make('i'), make('i'), make('i')), make('span', { textContent: `Rings: ${D.measureName(s.compareVariable)}, bigger is higher` }), make('button', { type: 'button', className: 'link', textContent: 'Remove', ariaLabel: 'Stop comparing', onclick: () => { setState({ compareVariable: null }); $('second').focus(); } })));
  if (!only && s.showMillionaires) out.push(make('p', {}, make('i', { className: 'town' }), 'Circles = people on Wealth-X’s list'));
  if (!only && !changing() && s.showReliability) { if (D.hasMoe(s.selectedVariable)) out.push(make('p', {}, make('i', { className: 'h1' }), 'Uncertain', make('i', { className: 'h2' }), 'Unreliable estimate')); else out.push(make('p', { textContent: 'Uncertainty is only known for Census estimates.' })); }
  $('key').replaceChildren(...out); $('key').hidden = !out.length;
}

// ── Labels standing on the map ─────────────────────────────────────────────

// The biggest increase and the biggest decrease, where there is one. `o` runs high to low.
const ends = (o, by) => [...(o.length && by(o[0]) > 0 ? [[o[0], 'Increased most ']] : []), ...(o.length && by(o.at(-1)) < 0 ? [[o.at(-1), 'Decreased most ']] : [])];
function setMarks() {
  if (!st) return; const only = byTown(); const s = getState(); const k = M(); let use;
  const here = list().filter((f) => (isle === 'state' || f.isle === isle) && kept(f));
  if (picked && !only) use = [[picked, ''], ...(versus ? [[versus, '']] : [])]; else if (level() === 'state' && !only) use = [];
  else { const o = sorted(here); use = o.length ? [[o[0], o.length > 1 ? (only ? 'Most ' : 'Highest ') : '']] : []; if (o.length > 1 && !only && (cutting() ? cut.side === 'max' : $('mapbox').clientWidth >= 560)) use.push([o.at(-1), 'Lowest ']); if (cutting() && use.length > 1) use.shift(); } // a filter leaves one true end
  const turn = changing(); if (turn && !picked && level() !== 'state') { const o = sorted(here); use = ends(o, val); if ($('mapbox').clientWidth < 560) use = use.slice(0, 1); }
  const second = !only && !turn && view === 'bars' ? s.compareVariable : null;
  marks.forEach((m) => m.el.remove());
  marks = use.map(([f, lead]) => { const box = make('div', {}, make('b', { textContent: `${lead}${turn && lead ? D.showChange(k, val(f), false) : words(f)}${second ? `, ${D.showArea(second, f)}` : ''}` }), f.name); const el = make('div', { className: 'mark' }, box); $('marks').append(el); return { f, el, box, w: box.offsetWidth, h: box.offsetHeight }; });
  drawMarks(); settle();
}
const edge = () => ({ left: isSlim() ? margin() : wide.matches ? margin() + (compact() ? 304 : 392) + grew : 8, right: $('mapbox').clientWidth - 10, top: wide.matches ? $('topics').offsetTop + $('topics').offsetHeight + 4 : 8, bottom: $('mapbox').clientHeight - (wide.matches ? (compact() ? 190 : $('app').classList.contains('tight') ? 200 : 108) : 6) });
function drawMarks() {
  if (!st || !marks.length) return; const e = edge();
  for (const k of marks) {
    const p = st.anchor(k.f); const out = p.x < e.left - 20 || p.x > e.right + 10 || p.y < e.top || p.y > e.bottom + 20; k.el.hidden = out; if (out) continue;
    const cx = Math.max(e.left + k.w / 2, Math.min(e.right - k.w / 2, p.x + (k.dx || 0)));
    k.el.classList.toggle('down', !!k.down); k.el.style.transform = `translate(${p.x}px,${p.y}px)`; k.el.style.setProperty('--dx', `${cx - p.x}px`); k.el.style.setProperty('--stem', `${k.stem || 34}px`);
  }
}
// When the camera rests, move each label to the spot that hides the least land,
// bars, controls and other labels.
const hits = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
function settle() {
  if (!st || st.map.isMoving() || !marks.length) return; const e = edge(); const land = st.outline(), poles = st.poles(); const frame = $('mapbox').getBoundingClientRect();
  const block = (el) => { const t = el.getBoundingClientRect(); return { l: t.left - frame.left, r: t.right - frame.left, t: t.top - frame.top, b: t.bottom - frame.top }; };
  const used = [block($('zoom'))]; if (wide.matches) { used.push(block($('viewCard')), block($('topics'))); if (isSlim()) used.push(block($('side'))); } else for (const id of ['mName', 'topics', 'big', 'cap']) used.push(block($(id)));
  // The first label placed limits the next, so try both orders.
  const place = (order) => { const taken = [...used]; const spots = new Map(); let sum = 0; for (const k of order) {
    const p = st.anchor(k.f); let best = null;
    for (const down of [false, true]) for (const stem of [26, 48, 76, 108, 144]) for (const dx of [0, -0.4 * k.w, 0.4 * k.w]) {
      const cx = Math.max(e.left + k.w / 2, Math.min(e.right - k.w / 2, p.x + dx)); if (Math.abs(cx - p.x) > k.w / 2 - 8) continue; const y0 = down ? p.y + stem + 4 : p.y - stem - 4 - k.h; if (y0 < e.top || y0 + k.h > e.bottom) continue;
      let cost = stem * 0.012 + (dx ? 0.12 : 0) + (down ? 0.1 : 0); const b = { l: cx - k.w / 2 - 8, r: cx + k.w / 2 + 8, t: y0 - 8, b: y0 + k.h + 8 }; const q = { l: p.x - 7, r: p.x + 7, t: (down ? p.y : p.y - stem) - 7, b: (down ? p.y + stem : p.y) + 7 }; for (const u of taken) cost += 50 * (hits(b, u) + hits(q, u));
      for (const o of poles) if (hits(b, o)) cost += 1.2;
      for (const fx of [-0.48, -0.24, 0, 0.24, 0.48]) for (const fy of [0.05, 0.5, 0.95]) if (land.some((r) => st.inRing(r, cx + fx * k.w, y0 + fy * k.h))) cost += poles.length ? 0.04 : 0.2;
      if (!best || cost < best.cost) best = { cost, down, stem, dx, b, q };
    }
    if (best) { spots.set(k, best); taken.push(best.b, best.q); sum += best.cost; }
  } return { spots, sum }; };
  const plans = [place(marks)]; if (marks.length > 1) plans.push(place([...marks].reverse()));
  for (const [k, o] of plans.sort((x, y) => x.sum - y.sum)[0].spots) Object.assign(k, { down: o.down, stem: o.stem, dx: o.dx });
  drawMarks();
}

function onHover(f, pt) {
  if (f !== hot) { hot = f; lightStrip(); $('lower').querySelectorAll('.rank button').forEach((b) => b.classList.toggle('on', !!f && !!f.town === byTown() && b.dataset.id === String(f.id))); }
  const tip = $('tip'); if (!f) { tip.hidden = true; return; }
  if (!pt && st) { if (isle !== 'state' && f.isle !== isle) { tip.hidden = true; return; } pt = st.anchor(f); } if (!pt) return;
  const s = getState(); const k = M(); const lines = [];
  if (f.town) lines.push(make('b', { textContent: `${f.properties.millionaires.toLocaleString('en-US')} on Wealth-X’s list` }), f.name);
  else {
    const turn = changing() && D.change(f, k) != null; if (!byTown()) lines.push(make('b', { textContent: words(f) })); if (turn) lines.push(`${D.showEarlier(f, k)} to ${D.showArea(k, f)}${D.isClear(f, k) || D.changeMargin(f, k) == null ? '' : ', within the margin of error'}`, make('br')); lines.push(f.name); if (f.name !== f.title) lines.push(make('br'), f.title); if (f.rep) lines.push(make('br'), `${D.LEVELS[f.level].rep} ${f.rep.name} (${f.rep.party})`);
    if (!byTown() && !changing() && s.compareVariable) lines.push(make('br'), `${D.measureName(s.compareVariable)}: ${D.showArea(s.compareVariable, f)}`);
    if (!byTown() && !changing() && s.showReliability && D.shaky(f, k)) lines.push(make('br'), `${D.shaky(f, k) === 2 ? 'Unreliable' : 'Uncertain'} estimate, ${D.margin(f, k)}`);
  }
  tip.replaceChildren(...lines); tip.hidden = false;
  const W = $('mapbox').clientWidth; const x = Math.min(W - tip.offsetWidth - 10, pt.x + 18); const y = pt.y - tip.offsetHeight - 16; tip.style.transform = `translate(${Math.max(8, x)}px,${y < 8 ? pt.y + 22 : y}px)`;
}

// ── Controls ───────────────────────────────────────────────────────────────

const press = (sel, key, v) => document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === v)));
function drawControls() {
  const s = getState(); const bars = view === 'bars';
  press('[data-isle]', 'isle', isle); press('[data-view]', 'view', view); press('[data-level]', 'level', s.activeLayer);
  document.querySelector('[data-view=bars]').disabled = (s.activeLayer === 'state' && !byTown()) || changing();
  const back = $('since'); back.hidden = byTown() || !D.hasChange(M()); back.textContent = changing() ? `Back to ${D.measureYear(M())}` : 'Change over time';
  $('secondBox').hidden = byTown() || changing() || s.activeLayer === 'state'; $('secondName').textContent = bars ? 'Bar height' : 'Compare with another variable';
  const sel = $('second'); if (sel.options.length) { sel.options[0].textContent = bars ? 'same as color' : 'nothing'; sel.value = s.compareVariable || ''; for (const o of sel.options) o.disabled = !!o.value && o.value === s.selectedVariable; }
  $('shaky').checked = s.showReliability; const acs = D.hasMoe(s.selectedVariable); $('shakyHelp').textContent = acs ? 'Hatches areas where the Census estimate is rough' : 'Only for Census estimates'; $('rich').checked = s.showMillionaires || byTown();
  document.querySelectorAll('[data-ramp]').forEach((b) => { const on = b.dataset.ramp === (RAMPS[s.colorScheme] ? s.colorScheme : 'clay'); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  keepLink(); drawKey();
}

function buildMenus() {
  $('levels').replaceChildren(...Object.entries(D.LEVELS).map(([k, l]) => { const b = make('button', { type: 'button', textContent: l.button, onclick: () => setState({ activeLayer: k }) }); b.dataset.level = k; return b; }));
  $('second').replaceChildren(make('option', { value: '' }), ...D.menuGroups().map((g) => { const o = make('optgroup', { label: g.label }); o.append(...g.keys.filter(D.canCompare).map((k) => make('option', { value: k, textContent: D.measureName(k) }))); return o; }));
  $('ramps').replaceChildren(...Object.entries(RAMPS).map(([k, r]) => { const b = make('button', { type: 'button', role: 'radio', title: RAMP_NAMES[k], ariaLabel: RAMP_NAMES[k], onclick: () => setState({ colorScheme: k }) }); b.dataset.ramp = k; b.style.background = `linear-gradient(90deg,${r.map((c, i) => `${c} ${(i / 6) * 100}% ${((i + 1) / 6) * 100}%`).join(',')})`; return b; }));
}
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ʻ'’]/g, '').toLowerCase();

// ── Topic menus: one dropdown per topic, as the earlier dashboard had ───────

const ICONS = {
  economic_security: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM14.8 9.4c-.5-.9-1.5-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2 0 2.8 5.6 1.4 5.6 4.1 0 1.2-1.2 2-2.8 2-1.3 0-2.4-.6-2.9-1.5M12 6.5v11"/>',
  food_security: '<path d="M4 3v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V3M7 3v18M20 15V3a4 4 0 0 0-4 4v6a2 2 0 0 0 2 2h2zm0 0v6"/>',
  housing_transportation: '<path d="M3.5 10.5 12 3.5l8.5 7M5.5 9v11.5h13V9M10 20.5V15h4v5.5"/>',
  health: '<path d="M12 20s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
};
const icon = (d, cls = 'ic') => { const n = document.createElement('span'); n.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return n.firstChild; };
// Named groups inside a topic, each opening to the side as before (in place on
// a phone). The descriptions are the earlier dashboard's.
const PARTS = {
  economic_security: [
    ['Tax Credits', 'Refundable tax credits, like the Child Tax Credit and Earned Income Tax Credit, that put money back in working families’ pockets at tax time.', ['ctc_avg_amount', 'ctc_participation_rate', 'federal_eitc_avg_amount', 'eitc_participation_rate', 'state_eitc_avg_amount']],
    ['Educational Attainment', 'The highest level of school or degree completed by adult residents.', ['high_school_or_higher_pct', 'college_educated_pct']],
    ['Race & Ethnicity', 'Self-reported race and Hispanic origin from the Census. Race uses alone or in combination, so multi-racial residents are counted in every group they identify with: categories overlap and don’t sum to 100%.', ['nhpi_pct', 'asian_pct', 'white_pct', 'black_pct', 'hispanic_pct']]],
  food_security: [
    ['SNAP', 'Supplemental Nutrition Assistance Program: federal food benefits (formerly food stamps) that help low-income households afford groceries.', ['snap_household_rate', 'snap_benefit_annual_per_household', 'snap_benefits_annual_total']],
    ['CEP', 'Community Eligibility Provision: lets schools in high-poverty areas serve free breakfast and lunch to every student without individual applications.', ['cep_percentage', 'cep_display']]],
  housing_transportation: [
    ['Housing', 'Cost, ownership, affordability and availability of housing.', ['median_rent', 'median_home_value', 'renter_rate', 'rent_burden_rate', 'severe_rent_burden_rate', 'vacancy_rate']],
    ['Transportation', 'How long, and by what means, residents commute to work.', ['travel_time_to_work_minutes', 'public_transportation_pct', 'avg_vehicles_per_household', 'vehicles_per_capita', 'zero_vehicle_household_pct', 'active_transportation_pct', 'work_from_home_pct']]],
};

const GROUP_ICONS = {
  Education: '<path d="M12 4.5 2.500 9.500 12 14.500l9.500-5zM6.500 12v4.500c1.500 1.500 3.300 2 5.500 2s4-.5 5.500-2V12"/>',
  'Race & Ethnicity': '<path d="M9 4.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM2.500 19.500c0-3.300 2.900-5 6.500-5s6.500 1.700 6.500 5M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.900c2.100.7 3.500 2.200 3.500 4.600"/>',
  'Tax Credits': '<path d="M5.500 3.500h13v17l-2.200-1.500-2.200 1.500-2.100-1.500-2.100 1.500-2.200-1.500-2.200 1.500zM9 8.500h6M9 12.500h6"/>',
  'Economic Security': ICONS.economic_security, 'Food Security': ICONS.food_security, Housing: ICONS.housing_transportation, Health: ICONS.health,
  Transportation: '<path d="M5 16.5V7a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 7v9.5zM5 11.5h14M7.5 16.5V19M16.5 16.5V19"/>',
};
// A mouse opens the menus by pointing; a finger or the keyboard presses.
const canHover = matchMedia('(hover:hover) and (pointer:fine)');
let openTopic = null; let openPart = null; let leaving = 0; let arriving = 0; let openedAt = 0; let tipWait = 0;

function hideTip() { clearTimeout(tipWait); $('menuTip')?.remove(); }
function showTip(el, text, year, above) {
  hideTip(); if (!text || !wide.matches) return;
  tipWait = setTimeout(() => {
    if (!el.isConnected) return;
    const t = make('div', { id: 'menuTip', className: 'menutip', role: 'tooltip' }, make('p', { textContent: text }), ...(year ? [make('small', { textContent: `Data year ${year}` })] : []));
    document.body.append(t);
    const r = el.getBoundingClientRect(); const w = t.offsetWidth; const h = t.offsetHeight;
    let left = above ? r.left : r.right + 14; let top = above ? r.top - h - 10 : r.top + (r.height - h) / 2;
    if (!above && (left + w > innerWidth - 8 || (el.closest('.sub.left') && r.left - w - 14 > 8))) left = r.left - w - 14;
    // A group's description goes under the whole menu, where it hides no choices.
    const m = above && el.closest('.tmenu')?.getBoundingClientRect(); if (m) { left = m.left; top = m.bottom + 10; if (top + h > innerHeight - 8) top = m.top - h - 10; }
    t.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`; t.style.top = `${Math.max(8, Math.min(top, innerHeight - h - 8))}px`;
  }, 220);
}
// Mouse and keyboard users get the description; a tap just picks.
function explain(el, text, year, above) {
  el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showTip(el, text, year, above); });
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) showTip(el, text, year, above); });
  el.addEventListener('pointerleave', hideTip); el.addEventListener('blur', hideTip);
  return el;
}

function item(k, topic) {
  const b = make('button', { type: 'button', className: 'item', onclick: () => { showTopic(null); setState({ selectedVariable: k }); $(`topic-${topic}`)?.focus(); } },
    make('span', { textContent: D.measureName(k) }), make('b', { textContent: D.isPoints(k) ? '' : D.showState(k) }));
  if (k === M()) { b.setAttribute('aria-current', 'true'); b.prepend(icon('<path d="M5 12.5 10 17 19 7.5"/>', 'tick')); }
  return explain(b, D.measureNote(k), D.measureYear(k));
}

function topicBody(g) {
  const parts = (PARTS[g.id] || []).map(([label, note, keys]) => [label, note, g.keys.filter((k) => keys.includes(k))]).filter(([, , keys]) => keys.length);
  const grouped = new Set(parts.flatMap(([, , keys]) => keys));
  return [...g.keys.filter((k) => !grouped.has(k)).map((k) => item(k, g.id)), ...parts.map(([label, note, keys]) => {
    const head = make('button', { type: 'button', className: `more${keys.includes(M()) ? ' has' : ''}`, onclick: (e) => { showPart(openPart === label && !(e.detail && canHover.matches && wide.matches) ? null : label); } }, make('span', { textContent: label }), icon('<path d="m9 6 6 6-6 6"/>', 'chev'));
    head.setAttribute('aria-expanded', 'false'); explain(head, note, '', true);
    const part = make('div', { className: 'part' }, head, make('div', { className: 'sub', role: 'group', ariaLabel: label, hidden: true }, ...keys.map((k) => item(k, g.id))));
    part.dataset.part = label;
    part.onpointerenter = (e) => { if (e.pointerType === 'mouse' && wide.matches) showPart(label); };
    return part;
  })];
}

function drawTopics() {
  hideTip();
  $('topics').replaceChildren(...D.menuGroups().map((g) => {
    const b = make('button', { type: 'button', id: `topic-${g.id}`, className: `topic${g.keys.includes(M()) ? ' on' : ''}`, onclick: () => { showTopic(openTopic === g.id && performance.now() - openedAt > 350 ? null : g.id); b.focus(); } },
      icon(ICONS[g.id] || ''), make('span', { textContent: g.label }), icon('<path d="m6 9 6 6 6-6"/>', 'chev'));
    const wrap = make('div', { className: 'topicbox' }, b, make('div', { className: `menu tmenu t-${g.id}`, hidden: true }, ...topicBody(g)));
    wrap.dataset.topic = g.id;
    // A menu opens once the pointer rests on its button, not when it passes over on the way to the panel.
    wrap.onpointerenter = (e) => { if (e.pointerType !== 'mouse' || !wide.matches || e.buttons) return; clearTimeout(leaving); clearTimeout(arriving); if (openTopic !== g.id) arriving = setTimeout(() => showTopic(g.id), openTopic ? 90 : 160); };
    b.onpointermove = (e) => { if (e.pointerType !== 'mouse' || !wide.matches || e.buttons || openTopic || !arriving) return; clearTimeout(arriving); arriving = setTimeout(() => showTopic(g.id), 110); };
    wrap.onpointerleave = (e) => { if (e.pointerType !== 'mouse' || !wide.matches) return; clearTimeout(arriving); arriving = 0; clearTimeout(leaving); leaving = setTimeout(() => showTopic(null), e.relatedTarget?.closest?.('.side,.bar,.dock,.zoom') ? 40 : 260); };
    return wrap;
  }));
  syncMenus();
}

// Show what is open, then nudge it back inside the window.
function syncMenus() {
  for (const box of $('topics').children) {
    const open = box.dataset.topic === openTopic; const menu = box.querySelector('.tmenu');
    menu.hidden = !open; box.firstChild.setAttribute('aria-expanded', String(open));
    for (const part of menu.querySelectorAll('.part')) {
      const on = open && part.dataset.part === openPart; const [head, sub] = part.children;
      part.classList.toggle('open', on); sub.hidden = !on; head.setAttribute('aria-expanded', String(on));
    }
    menu.style.marginLeft = '';
    if (!open || !wide.matches) continue;
    const over = menu.getBoundingClientRect().right - (innerWidth - 8); if (over > 0) menu.style.marginLeft = `${-over}px`;
    const sub = menu.querySelector('.part.open > .sub'); if (!sub) continue;
    sub.classList.remove('left'); sub.style.marginTop = '';
    const right = sub.getBoundingClientRect().right;
    if (right > innerWidth - 8) sub.classList.add('left');
    const low = sub.getBoundingClientRect().bottom - (innerHeight - 8); if (low > 0) sub.style.marginTop = `${-low}px`;
  }
}
function showTopic(id) { clearTimeout(leaving); clearTimeout(arriving); arriving = 0; if (id && id !== openTopic) openedAt = performance.now(); if (id !== openTopic) openPart = null; openTopic = id; hideTip(); syncMenus(); }
function showPart(label) { if (label === openPart) return; openPart = label; syncMenus(); }

// Arrow keys walk a menu; Right opens a group and Left or Escape backs out.
function menuKeys(e) {
  const box = e.target.closest('.topicbox'); if (!box) return;
  const list = (el) => [...el.children].map((c) => (c.matches('.part') ? c.firstChild : c));
  const go = (el) => el?.focus(); const menu = box.querySelector('.tmenu');
  if (e.target.matches('.topic')) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); showTopic(box.dataset.topic); const l = list(menu); go(e.key === 'ArrowDown' ? l[0] : l.at(-1)); }
    return;
  }
  const sub = e.target.closest('.sub'); const l = list(sub || menu); const i = l.indexOf(e.target);
  if (e.key === 'ArrowDown') go(l[(i + 1) % l.length]);
  else if (e.key === 'ArrowUp') go(l[(i - 1 + l.length) % l.length]);
  else if (e.key === 'Home') go(l[0]);
  else if (e.key === 'End') go(l.at(-1));
  else if (e.key === 'ArrowRight' && e.target.matches('.more')) { showPart(e.target.parentNode.dataset.part); go(e.target.nextSibling.firstChild); }
  else if (sub && (e.key === 'ArrowLeft' || e.key === 'Escape')) { e.stopPropagation(); showPart(null); go(sub.previousSibling); }
  else return;
  e.preventDefault();
}
const openOptions = (on) => { $('optmenu').hidden = !on; $('options').setAttribute('aria-expanded', String(on)); };

// Search finds measures by name, then places among the districts on the map;
// from State or Counties it looks through House districts and switches to them.
let found = []; let at = -1;
const CROSS = '<path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z"/>';
const score = (text, q) => { const p = plain(text); return p.startsWith(q) ? 0 : p.split(/[\s-]/).some((w) => w.startsWith(q)) ? 1 : p.includes(q) ? 2 : 9; };
// A measure also answers to its menu heading ("tax credit") and to the words of
// its key ("rent burden"), ranked below a match on its name.
function findMeasures(q) {
  if (q.length < 2) return [];
  const also = (k) => `${Object.values(PARTS).flat().find(([, , keys]) => keys.includes(k))?.[0] || ''} ${k.replaceAll('_', ' ')}`;
  return D.menuKeys().map((k) => { const hit = D.measureName(k); const n = score(hit, q); return { k, hit, n: n < 9 ? n : plain(also(k)).includes(q) ? 3 : 9 }; }).filter((x) => x.n < 9).sort((a, b) => a.n - b.n).slice(0, 8);
}
// "house 5", "hd5", "senate district 12" name one district outright.
function findPlaces(q, pool, lvl) {
  const no = q.match(/^(house|hd|senate|sd|district)\s*(?:district)?\s*0*(\d+)$/); if (no && no[1] !== 'district' && (/^h/.test(no[1]) ? 'house' : 'senate') !== lvl) return [];
  const want = no ? no[2] : q;
  return pool.map((f) => { let best = [9, '']; for (const p of [...f.name.split(', '), ...f.places.split(/, (?:and )?/)]) { const bare = p.replace(/^(a )?portions? of /i, ''); const n = score(bare, q); if (n < best[0]) best = [n, bare]; } if (String(f.d) === want) best = [-1, f.name]; return { f, hit: best[1], n: best[0] }; }).filter((x) => x.n < 9).sort((a, b) => a.n - b.n || a.f.d - b.f.d).slice(0, 5);
}
// A legislator opens their district's one-page summary, with the district on the map behind it.
const repOf = (f) => `${D.LEVELS[f.level].rep} ${f.rep.name}`;
const summaryUrl = (f) => `${import.meta.env.BASE_URL}legislator.html?${f.level}=${f.d}`;
const findReps = (q, list) => (q.length < 2 ? [] : list.filter((f) => f.rep).map((f) => ({ f, rep: true, hit: repOf(f), note: 'One-page summary', n: Math.min(score(f.rep.name, q), q.includes(' ') ? score(repOf(f), q) : 9) })).filter((x) => x.n < 2).sort((a, b) => a.n - b.n).slice(0, 5));
const findCounties = (q, pool) => pool.map((f) => ({ f, hit: f.name, n: Math.min(...[f.name, ...D.COUNTY_ALSO[f.isle]].map((t) => score(t, q))) })).filter((x) => x.n < 2);
// Every district a ZIP code reaches, with the share of its residents in each.
async function findZip(zip, pools) {
  const z = (await D.loadZips())[zip]; if (!z) return [];
  const at = (lvl) => z[lvl].map(([d, share]) => ({ f: pools[lvl].find((f) => f.d === d), hit: pools[lvl].find((f) => f.d === d)?.name, note: z[lvl].length > 1 ? `About ${share}% of ${zip}` : `All of ${zip}` })).filter((x) => x.f);
  return [['House districts', at('house')], ['Senate districts', at('senate')], ['County', pools.county.filter((f) => z.county.some((c) => D.isleOf(c) === f.isle)).map((f) => ({ f, hit: f.name }))]];
}
let turn = 0; // the latest search; an older one still loading must not show
// Everything search looks through. Fetched once the map is up, so the first
// search doesn't wait for it.
const PLACES = ['county', 'house', 'senate'];
const warmSearch = () => Promise.allSettled([...PLACES.map((l) => D.loadAreas(l)), D.loadZips()]);
async function search() {
  const q = plain($('find').value.trim()); if (!q) return offerPlace();
  const mine = ++turn; found = []; at = -1; // Enter must not choose from the last list
  const late = setTimeout(() => { if (turn === mine) { const m = findMeasures(q); showFound(m.length ? [['Measures', m]] : [], '', 'Looking for places'); } }, 150);
  const pools = {}; let missing = false;
  await Promise.all(PLACES.map(async (l) => { try { pools[l] = await D.loadAreas(l); } catch { pools[l] = []; missing = true; } }));
  const zip = /^\d{5}$/.test(q); let groups = [];
  if (zip) { try { groups = await findZip(q, pools); } catch (e) { console.error(e); missing = true; } }
  clearTimeout(late); if (turn !== mine) return;
  if (!zip) {
    // Whichever kind matches best comes first; between equals, the level on the map.
    const kinds = [['Legislators', findReps(q, [...pools.house, ...pools.senate])], ['Measures', findMeasures(q)], ['House districts', findPlaces(q, pools.house, 'house'), 'house'], ['Senate districts', findPlaces(q, pools.senate, 'senate'), 'senate'], ['Counties', q.length < 3 ? [] : findCounties(q, pools.county), 'county']];
    groups = kinds.filter(([, l]) => l.length).sort((a, b) => a[1][0].n - b[1][0].n || (b[2] === level()) - (a[2] === level()));
  }
  groups = groups.filter(([, l]) => l.length);
  if (!groups.length && /^(my |near|current|location)/.test(q)) return offerPlace();
  showFound(groups, missing ? 'The places did not load. Check your connection and try again.' : zip ? 'No districts found for that ZIP code. Try a neighborhood instead.' : /^\d{1,4}$/.test(q) ? 'Keep typing for a ZIP code, or try a district number.' : 'Nothing by that name. Try a neighborhood, ZIP code or legislator.');
}
function showFound(groups, none, more) {
  found = groups.flatMap(([, l]) => l); at = found.length && !found[0].here ? 0 : -1;
  let i = 0;
  const option = ({ f, k, hit, note, here }) => { const n = i++; return make('button', { type: 'button', id: `hit-${n}`, role: 'option', tabIndex: -1, onclick: () => choose(n) }, ...(here ? [icon(CROSS)] : []), make('span', {}, hit, ...(note ? [make('small', { textContent: note })] : [])), ...(here ? [] : [make('b', { textContent: k ? (D.isPoints(k) ? '' : D.showState(k)) : f.d ? `${D.LEVELS[f.level].button} ${f.d}` : '' })])); };
  $('found').replaceChildren(...(found.length ? groups.map(([label, l]) => make('div', { role: 'group', ariaLabel: label || 'Find a place' }, ...(label ? [make('h4', { textContent: label, ariaHidden: 'true' })] : []), ...l.map(option))) : none ? [make('p', { textContent: none })] : []), ...(more ? [make('p', { role: 'status', textContent: more })] : [])); $('found').hidden = false; $('find').setAttribute('aria-expanded', 'true'); light();
}
// With nothing typed yet, search offers the visitor's own district. The
// location is matched to a district here in the browser and goes nowhere else.
const canLocate = () => !!navigator.geolocation && isSecureContext && (document.permissionsPolicy || document.featurePolicy)?.allowsFeature('geolocation') !== false;
function offerPlace() { turn++; if (canLocate()) showFound([['', [{ here: true, hit: 'Find my district', note: 'Uses your location. It stays on this device.' }]]]); else closeFound(); }
function locate() {
  say('Finding your district', 60000);
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    const lvl = level() === 'senate' ? 'senate' : 'house'; let f = null;
    try { f = D.areaAt(await D.loadAreas(lvl), coords.longitude, coords.latitude); } catch (e) { console.error(e); say('The districts did not load. Check your connection and try again.'); return; }
    if (!f) { say('That location is outside Hawaiʻi’s districts. Try a neighborhood or ZIP code.'); return; }
    $('wait').hidden = true; openArea(f);
  }, () => say('Your location isn’t available here. Try a neighborhood or ZIP code instead.'), { timeout: 15000, maximumAge: 600000 });
}
function light() { $('found').querySelectorAll('button').forEach((b, i) => { b.setAttribute('aria-selected', String(i === at)); if (i === at) b.scrollIntoView({ block: 'nearest' }); }); if (at >= 0) $('find').setAttribute('aria-activedescendant', `hit-${at}`); else $('find').removeAttribute('aria-activedescendant'); }
function closeFound() { turn++; $('found').hidden = true; $('find').setAttribute('aria-expanded', 'false'); $('find').removeAttribute('aria-activedescendant'); at = -1; }
async function choose(i) {
  const hit = found[i]; if (!hit) return; $('find').value = ''; closeFound(); $('find').blur();
  if (hit.k) { setState({ selectedVariable: hit.k }); if (!wide.matches) scrollTo(0, 0); return; }
  if (hit.here) { locate(); return; }
  if (hit.rep) window.open(summaryUrl(hit.f), '_blank', 'noopener');
  await openArea(hit.f);
}
async function openArea(a) {
  if (byTown()) setState({ selectedVariable: 'alice_rate' });
  if (level() !== a.level) { setState({ activeLayer: a.level }); for (let n = 0; n < 100 && F[0]?.level !== a.level; n++) await new Promise((r) => { setTimeout(r, 30); }); }
  pick(F.find((f) => f.id === a.id)); if (!wide.matches) $('mapbox').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}

function unpick() { if (!picked) return; picked = null; versus = null; st?.also(null); st?.pick(null); drawAll(); }

function bind() {
  $('isles').onclick = (e) => { const b = e.target.closest('[data-isle]'); if (b) { unpick(); go(view, b.dataset.isle); } };
  $('views').onclick = (e) => { const b = e.target.closest('[data-view]'); if (b) go(b.dataset.view, isle); };
  $('views').onpointerover = (e) => { if (e.target.dataset?.view === 'terrain') loadHeights().catch(() => {}); };
  $('second').onchange = (e) => setState({ compareVariable: e.target.value || null });
  $('zoom').onclick = (e) => { const b = e.target.closest('[data-zoom]'); if (b) st?.zoom(+b.dataset.zoom); };
  $('reset').onclick = () => { unpick(); go('flat', 'state'); };
  bindCut(); $('since').onclick = () => showSince(!changing());
  $('strip').onpointermove = (e) => { if (dragging) return; const f = nearest(e); if (st) st.hover(f); else onHover(f); };
  $('strip').onpointerleave = () => (st ? st.hover(null) : onHover(null));
  $('strip').onclick = (e) => { if (dragging || e.target.closest('.knob')) return; const f = nearest(e); if (f) pick(f); };
  $('fold').onclick = (e) => { e.stopPropagation(); fold(!slim); };
  $('fold').dataset.size = 'side'; $('app').addEventListener('pointerdown', grab); $('app').addEventListener('keydown', nudge);
  $('gripSide').ondblclick = () => { want = 0; resized(); };
  // The way back to the ranking gets a background once the list slides under it.
  $('col').onscroll = () => { const b = $('lower').querySelector('.back'); $('col').classList.toggle('moved', !!b && b.getBoundingClientRect().top - $('col').getBoundingClientRect().top < 1 && $('col').scrollTop > 0); };
  $('side').onclick = () => { if (isSlim()) fold(false); };
  $('more').onclick = () => { const on = $('mDef').classList.toggle('open'); $('more').textContent = on ? 'Read less' : 'Read more'; };
  $('options').onclick = () => openOptions($('optmenu').hidden);
  $('shaky').onchange = (e) => setState({ showReliability: e.target.checked });
  $('rich').onchange = (e) => { if (!e.target.checked && byTown()) setState({ showMillionaires: false, selectedVariable: 'alice_rate' }); else setState({ showMillionaires: e.target.checked }); };
  $('ramps').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = [...$('ramps').children]; const n = b[(b.indexOf(document.activeElement) + d + b.length) % b.length]; n.focus(); n.click(); };
  $('find').oninput = search; $('find').onfocus = search;
  $('share').onclick = () => openShare($('sharemenu').hidden); $('copyLink').onclick = copyLink; $('saveImage').onclick = picture;
  $('topics').onkeydown = menuKeys;
  $('topics').addEventListener('focusout', (e) => { if (openTopic && e.relatedTarget && !e.relatedTarget.closest('.topicbox')) showTopic(null); });
  $('find').onkeydown = (e) => { if (e.key === 'Enter' && at >= 0) { e.preventDefault(); choose(at); } if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length && !$('found').hidden) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; light(); } };
  $('found').onmousedown = (e) => e.preventDefault();
  $('openFull').hidden = !embedded; $('openFull2').hidden = !embedded;
  document.addEventListener('click', (e) => { if (!e.target.isConnected) return; if (openTopic && !e.target.closest('.topicbox')) showTopic(null); if (!e.target.closest('.find')) closeFound(); if (!e.target.closest('.opts')) openOptions(false); if (!e.target.closest('.share')) openShare(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input,textarea,select') && $('tab-data').hidden) { e.preventDefault(); $('find').focus(); return; }
    if (e.key !== 'Escape') return;
    if (openTopic) { const id = openTopic; showTopic(null); $(`topic-${id}`)?.focus(); } else if (!$('optmenu').hidden) { openOptions(false); $('options').focus(); } else if (!$('sharemenu').hidden) { openShare(false); $('share').focus(); } else if (!$('found').hidden) { e.preventDefault(); closeFound(); } else if (isFull()) showFull(false); else if (picked) pick(null);
  });
  wide.addEventListener('change', () => { st?.setCooperative(embedded || !wide.matches); });
  let size = ''; let wait = 0;
  new ResizeObserver(() => { const b = $('mapbox'); const s = `${b.clientWidth}x${b.clientHeight}`; if (s === size || !b.clientWidth) return; size = s; clearTimeout(wait); wait = setTimeout(() => { if (F.length) drawAll(); if (st) { st.refit(0); setMarks(); } }, 120); }).observe($('mapbox'));
  document.fonts?.ready.then(() => { if (F.length) { drawSide(); setMarks(); } });
}

function padding() {
  const p = frame(); if (!wide.matches) return p;
  if (isSlim()) { p.left = margin() + 30; if (isle === 'state') p.top = Math.max(p.top, 222); }
  if (!compact() && $('app').classList.contains('tight')) p.bottom = 204; return p;
}
const frame = () => (compact() ? { left: margin() + 300 + grew, right: 56, top: 170, bottom: 200 } : wide.matches ? { left: margin() + 396 + grew, right: 70, top: 140, bottom: 142 } : { left: 22, right: 22, top: $('mapbox').clientWidth < 560 ? 290 : 270, bottom: 30 });
// ── Data tab ───────────────────────────────────────────────────────────────
// Brings in Plotly, most of the page's code, so it loads when first opened.
let analysis = null;
async function openTab(tab, config) {
  tabNow = tab; keepLink(); openShare(false); press('[data-tab]', 'tab', tab); const data = tab === 'data'; $('tab-data').hidden = !data; $('app').classList.toggle('showing-data', data); if (!data) { scrollTo(0, 0); return; }
  const chart = $('da-chart'); if (!analysis) { chart.innerHTML = '<p class="da-loading">Loading…</p>'; analysis = import('../analysis-main.js'); }
  try { await (await analysis).initAnalysis(config, { areas: D.loadAreas, picked: () => picked }); } catch (e) { analysis = null; console.error(e); chart.innerHTML = '<p class="da-error">Couldn’t load the data view. Check your connection and try again.</p>'; }
}
