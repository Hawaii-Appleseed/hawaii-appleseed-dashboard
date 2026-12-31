import { getSchemeColors, getThresholds, listSchemes, classColor } from '../map/colors.js';
import { getState, setState } from '../state/store.js';
import { compareRadius, COMPARE_INK } from '../map/layerManager.js';
import { fitHome } from '../map/mapInstance.js';
import { MILLIONAIRE_TIERS } from '../config/millionaireTiers.js';

// The map legend: a stepped color bar with the class boundaries under it, and
// a "Map options" menu (color scheme, "Compare with", reliability flags,
// millionaires), and a key for each overlay on the map.

let VARIABLES = null;
let GROUPS = {};
let els = null;

// Binds the legend's controls once. Embeds drop the color-scheme and
// reliability options, and show the millionaires switch in the legend itself:
// the Millionaire Report embeds the dashboard to show that overlay, so its
// on/off switch has to stay in view there.
export function initLegend(variablesConfig, { embedded = false } = {}) {
  VARIABLES = variablesConfig.variables;
  GROUPS = variablesConfig.dropdown_groups || {};
  const legend = document.getElementById('main-map-legend');
  if (!legend) return;
  els = {
    legend,
    title: legend.querySelector('.legend-title'),
    scale: legend.querySelector('.legend-scale'),
    bar: legend.querySelector('.legend-bar'),
    ticks: legend.querySelector('.legend-ticks'),
    source: legend.querySelector('.legend-source'),
    relKey: document.getElementById('reliability-key'),
    milKey: document.getElementById('millionaires-key'),
    cmpKey: document.getElementById('compare-key'),
    cmpSelect: document.getElementById('compare-select'),
    optionsBtn: document.getElementById('map-options-btn'),
    options: document.getElementById('map-options'),
    schemes: document.getElementById('color-scheme-options'),
    relToggle: document.getElementById('reliability-toggle'),
    relHelp: document.getElementById('reliability-help'),
    milToggle: document.getElementById('millionaires-toggle'),
    milHelp: document.getElementById('millionaires-help'),
  };

  // The bar and ticks are for the eye; screen readers get the ranges as a list.
  els.bar.setAttribute('aria-hidden', 'true');
  els.ticks.setAttribute('aria-hidden', 'true');
  els.ranges = document.createElement('ul');
  els.ranges.className = 'sr-only';
  els.scale.appendChild(els.ranges);

  if (embedded) {
    legend.appendChild(els.milToggle.closest('.mo-switch'));
    // The "Compare with" picker stays too (off until the reader picks one),
    // so an embed can still set a second variable against the main one.
    legend.appendChild(els.cmpSelect.closest('.mo-compare'));
    buildCompareOptions();
    els.options.remove();
    els.optionsBtn.remove();
    els.options = els.optionsBtn = els.schemes = els.relToggle = els.relHelp = null;
  } else {
    buildSchemeOptions();
    buildCompareOptions();
    bindOptionsMenu();
  }

  initLegendFold(legend);
  initLegendFit(legend);

  // The key's × clears the comparison (it is the only way to in an embed,
  // where the options menu is gone).
  els.cmpKey.addEventListener('click', (e) => {
    if (e.target.closest('.compare-clear')) setState({ compareVariable: null });
  });

  // Remember the wealth table's open/closed state (it is redrawn with the key).
  // Clicks only: the toggle event also fires for tables opened by the code.
  els.milKey.addEventListener('click', (e) => {
    const wrap = e.target.closest('summary')?.parentElement;
    if (wrap) tiersOpen = !wrap.open;
  });

  els.relToggle?.addEventListener('change', (e) => setState({ showReliability: e.target.checked }));
  els.milToggle.addEventListener('change', (e) => {
    const on = e.target.checked;
    // With Millionaires as the variable the circles are all there is, so
    // turning them off swaps in the default variable rather than leaving a
    // blank muted map.
    if (!on && getState().selectedVariable === 'millionaires') {
      setState({ showMillionaires: false, selectedVariable: fallbackVariable() });
    } else {
      setState({ showMillionaires: on });
    }
  });

  // Tick labels thin out when they would collide. Re-check when the legend
  // changes size (breakpoints) or reappears (it has no size behind the Data tab).
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fitTicks()).observe(els.ticks);
}

// ── Labels ─────────────────────────────────────────────────────────────────

function isPercent(dataType) {
  return dataType === 'percentage' || /rate|pct|percent/.test(dataType || '');
}

function isMoney(dataType) {
  return dataType === 'currency' || /income|value|benefit|amount/.test(dataType || '');
}

// Choose enough decimals that EVERY consecutive pair of thresholds renders
// distinctly at the chosen divisor (k or M). E.g. thresholds 8500/8650/8700
// all round to "9k" at 0 decimals — bump to 1 decimal so they read 8.5k/8.7k.
function pickDecimalsForGrades(grades, divisor) {
  for (let d = 0; d <= 2; d++) {
    let ok = true;
    for (let i = 0; i < grades.length - 1; i++) {
      if ((grades[i] / divisor).toFixed(d) === (grades[i + 1] / divisor).toFixed(d)) {
        ok = false;
        break;
      }
    }
    if (ok) return d;
  }
  return 2;
}

// One class boundary as a tick label under the bar: 10%, $750, $1.25k, $75M.
function formatTick(value, dataType, decimals) {
  if (isPercent(dataType)) return `${value}%`;
  if (isMoney(dataType)) {
    const short = (x) => String(Number(x.toFixed(2)));
    if (value >= 1_000_000) return `$${short(value / 1_000_000)}M`;
    if (value >= 1000) return `$${short(value / 1000)}k`;
    return `$${value.toLocaleString()}`;
  }
  if (dataType === 'count') return value.toLocaleString();
  if (dataType === 'decimal') return value.toFixed(decimals);
  return `${value}`;
}

// One boundary on its own, as the open-ended ranges print it: the "45%" in
// "45%+", the "$50k" in "<$50k".
function formatBound(value, dataType, decimals, divisor) {
  if (isPercent(dataType)) return `${value}%`;
  if (isMoney(dataType)) {
    // 2-decimal k/M reads worse than full numbers — fall back to comma form.
    if (divisor > 1 && value >= 1_000_000 && decimals < 2) return `$${(value / 1_000_000).toFixed(Math.max(1, decimals))}M`;
    if (divisor > 1 && value >= 1000 && decimals < 2) return `$${(value / 1000).toFixed(decimals)}k`;
    return `$${value.toLocaleString()}`;
  }
  if (dataType === 'count') return value.toLocaleString();
  if (dataType === 'decimal') return value.toFixed(decimals);
  return `${value}`;
}

// A whole class as a range, for the screen-reader list: "10-15%".
function formatRange(from, next, dataType, decimals, divisor) {
  if (next === undefined) return `${formatBound(from, dataType, decimals, divisor)}+`;
  if (dataType === 'decimal') return `${from.toFixed(decimals)}-${next.toFixed(decimals)}`;
  if (isPercent(dataType)) return `${from}-${next}%`;
  if (isMoney(dataType)) {
    // k/M only when the whole legend is in thousands (divisor > 1), since
    // `decimals` was picked for that divisor. A legend that starts in the
    // hundreds stays in full dollars, or $1,000–1,250 would print "$1k-1k".
    if (divisor > 1 && from >= 1_000_000 && decimals < 2) {
      const d = Math.max(1, decimals);
      return `$${(from / 1_000_000).toFixed(d)}M-${(next / 1_000_000).toFixed(d)}M`;
    }
    if (divisor > 1 && from >= 1000 && decimals < 2) {
      return `$${(from / 1000).toFixed(decimals)}k-${(next / 1000).toFixed(decimals)}k`;
    }
    return `$${from.toLocaleString()}-${next.toLocaleString()}`;
  }
  if (dataType === 'count') return `${from.toLocaleString()}-${next.toLocaleString()}`;
  return `${from}-${next}`;
}

function rangeLabels(grades, dataType) {
  const divisor =
    isMoney(dataType) && grades[0] >= 1_000_000 ? 1_000_000 :
    isMoney(dataType) && grades[0] >= 1000 ? 1000 : 1;
  const decimals = divisor > 1 ? pickDecimalsForGrades(grades, divisor)
    : dataType === 'decimal' ? pickDecimalsForGrades(grades, 1) : 0;
  // The first class also holds everything below grades[0] (see
  // stepColorExpression), so it reads "<next" instead of "from-next".
  return grades.map((g, i) => (i === 0 && grades.length > 1
    ? `<${formatBound(grades[1], dataType, decimals, divisor)}`
    : formatRange(g, grades[i + 1], dataType, decimals, divisor)));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// ── Render ─────────────────────────────────────────────────────────────────

// `level` is the geography on the map, which picks the scale for variables
// with one per level.
export function renderLegend(varKey, scheme, level) {
  if (!els) return;
  const meta = VARIABLES?.[varKey];
  const dataType = meta?.data_type;
  els.title.textContent = meta?.display_name_long || meta?.display_name || varKey;

  const colors = getSchemeColors(scheme);
  const grades = getThresholds(varKey, level);
  const n = grades.length;
  // Circle variables (Millionaires) get dots instead of blocks.
  els.bar.classList.toggle('is-points', meta?.render_type === 'points');
  els.bar.innerHTML = grades
    .map((_, i) => `<span class="legend-step" style="--c:${classColor(i, colors)}"></span>`)
    .join('');
  const decimals = dataType === 'decimal' ? pickDecimalsForGrades(grades, 1) : 0;
  els.ticks.innerHTML = grades.slice(1)
    .map((g, i) => `<span class="legend-tick" style="left:${(((i + 1) / n) * 100).toFixed(3)}%">${escapeHtml(formatTick(g, dataType, decimals))}</span>`)
    .join('');
  fitTicks();
  els.ranges.innerHTML = rangeLabels(grades, dataType).map((r) => `<li>${escapeHtml(r)}</li>`).join('');
  els.source.textContent = meta?.source ? `Source: ${meta.source}` : '';

  updateSchemeOptions(scheme);
  updateReliabilityControl(varKey);
  updateMillionairesControl();
  updateCompareControl(varKey, level);
}

// Hide every other tick label when the widest one wouldn't fit its slot.
function fitTicks() {
  const ticks = els?.ticks;
  if (!ticks) return;
  ticks.classList.remove('is-sparse');
  const labels = [...ticks.children];
  const width = ticks.clientWidth;
  if (labels.length < 2 || !width) return;
  const slot = width / (labels.length + 1);
  const widest = Math.max(...labels.map((l) => l.offsetWidth));
  if (widest > slot - 4) ticks.classList.add('is-sparse');
}

// ── Map options menu ───────────────────────────────────────────────────────

function buildSchemeOptions() {
  els.schemes.innerHTML = listSchemes().map((key) => {
    const ramp = getSchemeColors(key).join(', ');
    return `<button type="button" class="scheme-opt" role="radio" aria-checked="false" tabindex="-1" data-scheme="${escapeHtml(key)}"><span class="scheme-ramp" style="background:linear-gradient(90deg, ${ramp})"></span><span>${escapeHtml(capitalize(key))}</span></button>`;
  }).join('');
  els.schemes.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-scheme]');
    if (btn) setState({ colorScheme: btn.dataset.scheme });
  });
  // Radio-group keys: arrows move the choice, and focus goes with it.
  els.schemes.addEventListener('keydown', (e) => {
    const buttons = [...els.schemes.querySelectorAll('[data-scheme]')];
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    const n = buttons.length;
    const next = {
      ArrowRight: (i + 1) % n,
      ArrowDown: (i + 1) % n,
      ArrowLeft: (i - 1 + n) % n,
      ArrowUp: (i - 1 + n) % n,
      Home: 0,
      End: n - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    buttons[next].focus();
    setState({ colorScheme: buttons[next].dataset.scheme });
  });
}

function updateSchemeOptions(scheme) {
  if (!els.schemes) return;
  for (const btn of els.schemes.querySelectorAll('[data-scheme]')) {
    const on = btn.dataset.scheme === scheme;
    btn.setAttribute('aria-checked', String(on));
    btn.tabIndex = on ? 0 : -1;
  }
}

function setOptionsOpen(open, focusInside = false) {
  els.options.hidden = !open;
  els.optionsBtn.setAttribute('aria-expanded', String(open));
  if (open && focusInside) {
    (els.schemes.querySelector('[aria-checked="true"]') || els.options.querySelector('button, input:not(:disabled)'))?.focus();
  }
}

function bindOptionsMenu() {
  els.optionsBtn.addEventListener('click', (e) => {
    const open = els.options.hidden;
    // A keyboard click (detail 0) takes focus into the menu.
    setOptionsOpen(open, open && e.detail === 0);
  });
  els.legend.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || els.options.hidden) return;
    e.preventDefault();
    setOptionsOpen(false);
    els.optionsBtn.focus();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!els.options.hidden && !els.legend.contains(e.target)) setOptionsOpen(false);
  }, true);
  els.legend.addEventListener('focusout', (e) => {
    if (!els.options.hidden && e.relatedTarget && !els.legend.contains(e.relatedTarget)) setOptionsOpen(false);
  });
}

// Reflects the reliability switch (only ACS variables carry a margin of error
// to assess) and shows the two-tier hatch key while it's on.
function updateReliabilityControl(varKey) {
  const s = getState();
  const isAcs = VARIABLES?.[varKey]?.data_source === 'acs';
  if (els.relToggle) {
    els.relToggle.checked = !!s.showReliability;
    els.relToggle.disabled = !isAcs;
    els.relToggle.closest('.mo-switch').classList.toggle('is-disabled', !isAcs);
    els.relHelp.textContent = isAcs
      ? 'Hatches areas where the Census estimate is uncertain'
      : 'Only for Census (ACS) estimates';
  }
  const show = s.showReliability && isAcs;
  els.relKey.hidden = !show;
  els.relKey.innerHTML = show
    ? `<div class="key-row"><span class="key-swatch rel-caution"></span>Higher uncertainty (CV 15–30%)</div>
       <div class="key-row"><span class="key-swatch rel-unreliable"></span>Unreliable (CV &gt; 30%)</div>`
    : '';
}

// Reflects the millionaires switch and shows its key while the circles are up.
// The switch always works: with Millionaires as the selected variable,
// turning it off swaps in the default variable (see the change handler).
function updateMillionairesControl() {
  const s = getState();
  const isVariable = s.selectedVariable === 'millionaires';
  const on = isVariable || !!s.showMillionaires;
  els.milToggle.checked = on;
  els.milToggle.disabled = false;
  els.milToggle.closest('.mo-switch').classList.remove('is-disabled');
  const fallback = VARIABLES?.[fallbackVariable()];
  els.milHelp.textContent = isVariable
    ? `Turn off to show ${fallback?.dropdown_label || fallback?.display_name || 'another variable'}`
    : 'Circles by town, sized by count';
  // Variable mode colors circles from the scheme picker; overlay mode uses
  // the fixed accent. Mirror whichever is actually on the map.
  const color = isVariable ? (getSchemeColors(s.colorScheme)[6] || '#2171b5') : '#ec7014';
  els.milKey.hidden = !on;
  els.milKey.innerHTML = on
    ? `<div class="key-row"><span class="key-swatch is-circle" style="background-color:${color}"></span>Circles = people on Wealth-X’s list</div>${tiersTable()}`
    : '';
}

// The variable the map falls back to when the millionaires switch is turned
// off while Millionaires is the selected variable: the dashboard's default
// (ALICE), or the first dropdown variable if that is ever dropped.
function fallbackVariable() {
  if (VARIABLES?.alice_rate) return 'alice_rate';
  return Object.keys(VARIABLES || {}).find((k) => k !== 'millionaires' && VARIABLES[k].show_in_dropdown) || 'alice_rate';
}

// Phones and short maps start with the table folded under its heading so the
// legend doesn't cover the map; bigger maps start with it open. Once the reader
// opens or closes it, that choice holds through legend redraws.
const PHONE = typeof matchMedia === 'function' ? matchMedia('(max-width: 760px)') : null;
let tiersOpen = null;
// The legend with the table open is about 400px tall.
const TIERS_MIN_H = 430;
const tiersFit = () => !PHONE?.matches && !(els.legend?.parentElement?.clientHeight < TIERS_MIN_H);

function tiersTable() {
  const rows = MILLIONAIRE_TIERS.map((t) =>
    `<tr><th scope="row">${t.range}</th><td>${t.people.toLocaleString('en-US')}</td><td>$${t.wealth.toFixed(1)}B</td></tr>`
  ).join('');
  const open = tiersOpen ?? tiersFit();
  return `<details class="key-tiers-wrap"${open ? ' open' : ''}>
      <summary>Statewide by wealth range, 2024</summary>
      <table class="key-tiers">
        <thead><tr><th scope="col">Net worth</th><th scope="col">People</th><th scope="col">Wealth</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </details>`;
}

// ── Compare with ───────────────────────────────────────────────────────────

// Variables that can be compared: area figures from the dropdowns. Points
// variables (Millionaires has its own switch) and text ones are left out.
export function compareChoices() {
  return Object.entries(VARIABLES || {})
    .filter(([, v]) => v.show_in_dropdown && v.render_type !== 'points' && v.data_type !== 'text')
    .map(([key]) => key);
}

function buildCompareOptions() {
  const groups = new Map();
  for (const key of compareChoices()) {
    const v = VARIABLES[key];
    const g = v.dropdown_group || '';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push([key, v]);
  }
  const order = (g) => GROUPS[g]?.order ?? 99;
  let html = '<option value="">None</option>';
  for (const g of [...groups.keys()].sort((a, b) => order(a) - order(b))) {
    const items = groups.get(g).sort((a, b) => (a[1].dropdown_order ?? 99) - (b[1].dropdown_order ?? 99));
    html += `<optgroup label="${escapeHtml(GROUPS[g]?.label || g || 'Other')}">` +
      items.map(([key, v]) => `<option value="${escapeHtml(key)}">${escapeHtml(v.dropdown_label || v.display_name || key)}</option>`).join('') +
      '</optgroup>';
  }
  els.cmpSelect.innerHTML = html;
  els.cmpSelect.addEventListener('change', (e) => setState({ compareVariable: e.target.value || null }));
}

// Ring sizes the key shows: first, middle and last class.
function sampleClasses(n) {
  return [...new Set([0, Math.floor((n - 1) / 2), n - 1])];
}

function updateCompareControl(varKey, level) {
  const cmp = getState().compareVariable;
  if (els.cmpSelect) {
    els.cmpSelect.value = cmp || '';
    // Comparing with the variable already on the map shows nothing new.
    for (const opt of els.cmpSelect.options) opt.disabled = !!opt.value && opt.value === varKey;
  }
  const meta = cmp && VARIABLES?.[cmp];
  els.cmpKey.hidden = !meta;
  if (!meta) {
    els.cmpKey.innerHTML = '';
    return;
  }
  const grades = getThresholds(cmp, level);
  const labels = rangeLabels(grades, meta.data_type);
  const rings = sampleClasses(grades.length).map((i) => {
    // Ring as drawn on the map: radius plus its 2px line, at the state view.
    const d = Math.round((compareRadius(i) + 2) * 2);
    return `<li><span class="compare-ring" style="width:${d}px;height:${d}px;--compare-ink:${COMPARE_INK}" aria-hidden="true"></span><span>${escapeHtml(labels[i])}</span></li>`;
  }).join('');
  els.cmpKey.innerHTML = `
    <div class="compare-head">
      <div class="compare-title">${escapeHtml(meta.display_name_long || meta.display_name || cmp)}<small>Rings: bigger = higher${meta.source ? ` · ${escapeHtml(meta.source)}` : ''}</small></div>
      <button type="button" class="icon-btn compare-clear" aria-label="Stop comparing" title="Stop comparing">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
    <ul class="compare-rings">${rings}</ul>`;
}

// On a small map (an embed on a phone) the open legend covers most of the
// islands, so it starts folded to its title row, with a button to open it.
// The size is the map's own box, not the window, so a small embed on a wide
// screen folds too and the full dashboard on a phone does not. Once the
// reader opens or closes it, their choice stands until the map changes
// between small and not small.
const FOLD_MAX_W = 560;
const FOLD_MAX_H = 520;
const FOLD_SHORT_H = 280; // too short for the open legend at any width
function initLegendFold(legend) {
  const wrap = legend.parentElement;
  const head = legend.querySelector('.legend-head');
  if (!wrap || !head || typeof ResizeObserver === 'undefined') return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'icon-btn legend-fold-btn';
  btn.setAttribute('aria-controls', legend.id);
  btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>';
  head.appendChild(btn);
  const setFolded = (folded) => {
    legend.classList.toggle('is-folded', folded);
    btn.setAttribute('aria-expanded', String(!folded));
    btn.setAttribute('aria-label', folded ? 'Show the map key' : 'Hide the map key');
    btn.title = folded ? 'Show key' : 'Hide key';
  };
  btn.addEventListener('click', () => setFolded(!legend.classList.contains('is-folded')));
  // Tapping the folded title opens it too: it is the only thing showing.
  head.addEventListener('click', (e) => {
    if (legend.classList.contains('is-folded') && !e.target.closest('button')) setFolded(false);
  });
  let small = null;
  new ResizeObserver(() => {
    const now = (wrap.clientWidth < FOLD_MAX_W && wrap.clientHeight < FOLD_MAX_H) || wrap.clientHeight < FOLD_SHORT_H;
    if (now === small) return;
    small = now;
    legend.classList.toggle('can-fold', now);
    setFolded(now);
    // The starting view clears the legend's box, which just changed size.
    // (fitHome does nothing once the reader has moved the map.)
    fitHome();
  }).observe(wrap);
}

// The legend grows up from the map's lower-left corner, under the zoom, reset
// and search buttons. When it is tall enough to reach them it moves to their
// right. Its height does not depend on which side it is on, so this settles.
function initLegendFit(legend) {
  const wrap = legend.parentElement;
  const search = document.getElementById('area-search');
  if (!wrap || !search || typeof ResizeObserver === 'undefined') return;
  const GAP = 24; // the legend's 16px bottom margin, and 8px of air
  const fit = () => {
    const table = legend.querySelector('.key-tiers-wrap');
    if (table && tiersOpen === null) table.open = tiersFit();
    const reaches = legend.offsetHeight + GAP > wrap.clientHeight - (search.offsetTop + search.offsetHeight);
    if (reaches === legend.classList.contains('beside-tools')) return;
    legend.classList.toggle('beside-tools', reaches);
    fitHome(); // the starting view clears the legend's box
  };
  const seen = new ResizeObserver(fit);
  seen.observe(wrap);
  seen.observe(legend);
}
