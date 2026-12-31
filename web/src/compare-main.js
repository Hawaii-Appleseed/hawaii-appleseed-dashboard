// Two districts (or counties) side by side on one printable page.
// ?level=house&a=5&b=47, ?level=senate&…, or ?level=county&a=maui&b=kauai.
import { loadConfig, loadLayer, loadRepData } from './data/loader.js';
import * as D from './atlas/data.js';
import { apartFrom } from './legislator/rankings.js';
import { esc, locator } from './legislator/locator.js';

const root = document.getElementById('compare-root');
const params = new URLSearchParams(location.search);
const level = ['house', 'senate', 'county'].includes(params.get('level')) ? params.get('level') : 'house';
const base = import.meta.env.BASE_URL;
const COLORS = ['#a5452f', '#1f6470'];
const code = (f) => String(f.d || f.isle);
const short = (f) => (f.d ? `District ${f.d}` : f.title.replace(/ County$/, ''));
const name = (k) => D.measureName(k).replace(/^Average /, '').replace(/ %$/, '');
const link = (l, a, b) => `?level=${l}${a ? `&a=${a}` : ''}${b ? `&b=${b}` : ''}`;

async function main() {
  const [config, reps] = await Promise.all([loadConfig(), loadRepData()]);
  await D.initData(config.variables, reps);
  const list = await D.loadAreas(level);
  const raw = await loadLayer(level);
  const find = (k) => list.find((f) => code(f) === params.get(k));
  const a = find('a'); const b = find('b') === a ? undefined : find('b');
  const people = (f) => raw.features[list.indexOf(f)].properties.total_resident_population;
  document.title = a && b ? `${a.title} and ${b.title}` : 'Two places side by side';
  root.innerHTML = chooser(list, a, b) + (a && b ? page(a, b, list, people) : `<p class="lg-start">Choose two ${level === 'county' ? 'counties' : 'districts'} to see them side by side.</p>`);
  const [kind, one, two] = root.querySelectorAll('select');
  kind.onchange = () => { location.search = link(kind.value); };
  one.onchange = two.onchange = () => { location.search = link(level, one.value, two.value); };
  root.querySelector('#print')?.addEventListener('click', () => window.print());
}

function chooser(list, a, b) {
  const sorted = [...list].sort((x, y) => x.d - y.d);
  const pick = (label, f, other) => `<select aria-label="${label}"><option value="">Choose one</option>${sorted.filter((x) => x !== other).map((x) => `<option value="${code(x)}"${x === f ? ' selected' : ''}>${esc(x.d ? `${x.d}: ${x.name}` : x.title)}</option>`).join('')}</select>`;
  const kinds = [['house', 'House'], ['senate', 'Senate'], ['county', 'Counties']];
  return `<nav class="lg-bar cp-bar"><select aria-label="Kind of place">${kinds.map(([v, t]) => `<option value="${v}"${v === level ? ' selected' : ''}>${t}</option>`).join('')}</select>${pick('First place', a, b)}<span>and</span>${pick('Second place', b, a)}${a && b ? `<a href="${base}#layer=${level}&area=${code(a)}&with=${code(b)}">See on the map</a><button type="button" class="fs-print-btn" id="print">Save PDF</button>` : ''}</nav>`;
}

function page(a, b, list, people) {
  const two = [a, b];
  const groups = D.panelGroups().map((g) => ({ ...g, keys: g.keys.filter((k) => k !== 'cep_display' && two.some((f) => D.value(f, k) != null)) })).filter((g) => g.keys.length);
  // Two even columns: each topic goes under the shorter one. A long name takes two lines.
  const cols = [[], []]; const tall = (c) => c.reduce((n, g) => n + 1.5 + g.keys.reduce((m, k) => m + (name(k).length > 23 ? 1.7 : 1), 0), 0);
  for (const g of groups) cols[tall(cols[0]) <= tall(cols[1]) ? 0 : 1].push(g);
  const rough = groups.some((g) => g.keys.some((k) => two.some((f) => D.shaky(f, k))));
  const top = apartFrom(a, b, list, 4);
  const notes = [rough ? '* Rough estimate.' : '', 'Small differences may be within the margin of error.', level === 'county' ? '' : 'District Medicaid figures are modeled.'].filter(Boolean);
  const cell = (f, k) => `<td><b>${esc(D.show(k, D.value(f, k)))}</b>${D.shaky(f, k) ? '*' : ''}</td>`;
  const who = (f, i) => `<div class="cp-who"><h2><i style="background:${COLORS[i]}"></i>${esc(f.title)}</h2>${f.d ? `<p class="lg-place">${esc(f.name)}</p>` : ''}<p>${[f.d ? (f.rep ? `${D.LEVELS[level].rep} ${f.rep.name} (${f.rep.party})` : 'Seat vacant') : '', people(f) ? `${Math.round(people(f)).toLocaleString('en-US')} residents` : ''].filter(Boolean).map(esc).join('<br>')}</p></div>`;
  return `<main class="fact-sheet-container lg cp">
    <header class="fs-header"><h1 class="sr">${esc(a.title)} and ${esc(b.title)}, side by side</h1>${two.map(who).join('')}${locator(two, list, COLORS, [170, 112])}</header>
    <div class="fs-main">
      ${top.length ? `<h2>Where they differ most</h2><div class="cp-top">${top.map(({ k }) => track(a, b, k, list)).join('')}</div>` : ''}
      <div class="lg-all">${cols.map((c) => `<div>${c.map((g) => `<table><thead><tr><th scope="col">${esc(g.label).replace('Transportation', 'Transpor&shy;tation')}</th>${two.map((f, i) => `<th scope="col" style="color:${COLORS[i]}">${esc(short(f))}</th>`).join('')}<th scope="col">State</th></tr></thead><tbody>${g.keys.map((k) => `<tr><th scope="row">${esc(name(k))}</th>${two.map((f) => cell(f, k)).join('')}<td>${esc(D.showState(k))}</td></tr>`).join('')}</tbody></table>`).join('')}</div>`).join('')}</div>
      <p class="lg-notes">${notes.map(esc).join(' ')}</p>
    </div>
    <footer class="fs-footer"><img src="${base}assets/logo.png" class="fs-logo" alt="Hawaiʻi Appleseed Center for Law &amp; Economic Justice"><span class="lg-src">Sources: ${esc([...new Set(groups.flatMap((g) => g.keys.map((k) => D.measureSource(k).replace(/ \(.*\)/, '').replace(/^Hawaii\b/, 'Hawaiʻi'))))].join('; '))}<br>hiappleseed.org/data-dashboard</span></footer>
  </main>`;
}

// One variable as a line from the lowest to the highest place at this level,
// with the two places and the state marked on it.
function track(a, b, k, list) {
  const all = list.map((f) => D.value(f, k)).filter((v) => v != null); const s = D.stateValue(k);
  const lo = Math.min(...all, s); const hi = Math.max(...all, s); const at = (v) => ((v - lo) / (hi - lo || 1)) * 100;
  const two = [a, b].map((f, i) => ({ at: at(D.value(f, k)), text: D.show(k, D.value(f, k)), c: COLORS[i] }));
  // Values too close to stand over their own dots go side by side over both.
  const near = Math.abs(two[0].at - two[1].at) < ((two[0].text.length + two[1].text.length) * 4.75 + 6) / 2.7;
  const mid = ((two[0].at + two[1].at) / 2).toFixed(1); const label = (t) => `<b style="--c:${t.c}">${esc(t.text)}</b>`;
  const dots = two.map((t) => `<span class="cp-dot" style="left:${t.at.toFixed(1)}%;--c:${t.c}">${near ? '' : label(t)}</span>`).join('') + (near ? `<span class="cp-pair" style="left:${mid}%;transform:translateX(-${mid}%)">${[...two].sort((x, y) => x.at - y.at).map(label).join('')}</span>` : '');
  return `<div class="cp-row"><div class="cp-name"><b>${esc(name(k))}</b><span>${esc(D.apart(a, b, k))}</span></div><div class="cp-line"><span class="cp-state" style="left:${at(s).toFixed(1)}%"><small>State ${esc(D.showState(k))}</small></span>${dots}</div></div>`;
}

main().catch((e) => { console.error(e); root.innerHTML = '<p class="fs-error">The page did not load. Check your connection and reload it.</p>'; });
