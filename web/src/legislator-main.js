// One page on a legislator's district, for before a meeting: where it stands
// out from the state, and its rank on every variable. ?house=5 or ?senate=12.
import { loadConfig, loadLayer, loadRepData } from './data/loader.js';
import * as D from './atlas/data.js';
import { standouts, place } from './legislator/rankings.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const root = document.getElementById('legislator-root');
const params = new URLSearchParams(location.search);
const level = params.has('senate') ? 'senate' : 'house';
const base = import.meta.env.BASE_URL;
const who = (f) => (f.rep ? `${D.LEVELS[f.level].rep} ${f.rep.name}` : `${f.title} (vacant)`);

async function main() {
  const [config, reps] = await Promise.all([loadConfig(), loadRepData()]);
  await D.initData(config.variables, reps);
  const [house, senate, zips] = await Promise.all([D.loadAreas('house'), D.loadAreas('senate'), D.loadZips().catch(() => ({}))]);
  const list = level === 'senate' ? senate : house;
  const raw = await loadLayer(level);
  const f = list.find((a) => String(a.d) === params.get(level));
  document.title = f ? `${who(f)}, ${f.title}` : 'Legislator summaries';
  root.innerHTML = chooser(house, senate, f) + (f ? page(f, list, zips, raw.features[list.indexOf(f)].properties.total_resident_population) : '<p class="lg-start">Choose a legislator to see how their district compares.</p>');
  root.querySelector('select').onchange = (e) => { if (e.target.value) location.search = e.target.value; };
  root.querySelector('#print')?.addEventListener('click', () => window.print());
}

function chooser(house, senate, f) {
  const last = (a) => (a.rep?.name || '').replace(/,? (Jr|Sr|I+)\.?$/, '').split(' ').pop();
  const group = (label, list) => `<optgroup label="${label}">${[...list].sort((a, b) => last(a).localeCompare(last(b))).map((a) => `<option value="?${a.level}=${a.d}"${a === f ? ' selected' : ''}>${esc(who(a))}, District ${a.d}</option>`).join('')}</optgroup>`;
  return `<nav class="lg-bar"><label>Legislator <select><option value="">Choose one</option>${group('House', house)}${group('Senate', senate)}</select></label>${f ? `<a href="${base}#layer=${f.level}&area=${f.d}">See it on the map</a><button type="button" class="fs-print-btn" id="print">Save PDF</button>` : ''}</nav>`;
}

function page(f, list, zips, people) {
  const top = standouts(f, list, 4);
  const inZips = Object.entries(zips).filter(([, z]) => z[f.level].some(([d, share]) => d === f.d && share >= 5)).map(([zip]) => zip);
  const groups = D.panelGroups().map((g) => ({ ...g, keys: g.keys.filter((k) => k !== 'cep_display' && D.value(f, k) != null) })).filter((g) => g.keys.length);
  // Two even columns: each topic goes under the shorter one.
  const cols = [[], []]; const tall = (c) => c.reduce((n, g) => n + g.keys.length + 1.5, 0);
  for (const g of groups) cols[tall(cols[0]) <= tall(cols[1]) ? 0 : 1].push(g);
  const rough = groups.some((g) => g.keys.some((k) => D.shaky(f, k)));
  const notes = [`Rank 1 is the highest of ${list.length} ${D.LEVELS[f.level].many}. High is not always better or worse.`, rough ? '* Rough estimate: the Census margin of error is large.' : '', 'Medicaid figures for districts are modeled estimates.'].filter(Boolean);
  return `<main class="fact-sheet-container lg">
    <header class="fs-header"><div>
      <div class="fs-kicker">${esc(f.title)}${people ? `, ${Math.round(people).toLocaleString('en-US')} residents` : ''}</div>
      <h1 class="fs-header-title">${esc(who(f))}${f.rep?.party ? ` <span>(${esc(f.rep.party)})</span>` : ''}</h1>
      <p class="lg-place">${esc(f.name)}</p>
      ${f.places && f.places !== f.name ? `<p class="fs-covers">Covers ${esc(f.places.replace(/^P(?=ortions? of)/, 'p').replace(/\.$/, ''))}.</p>` : ''}
      ${inZips.length ? `<p class="fs-covers">ZIP codes: ${inZips.join(', ')}</p>` : ''}
    </div>${locator(f, list)}</header>
    <div class="fs-main">
      <h2>Where District ${f.d} stands out most</h2>
      <div class="lg-top">${top.map(({ k }) => `<div class="fs-stat-card"><span class="fs-stat-number">${esc(D.show(k, D.value(f, k)))}</span><div class="fs-stat-label">${esc(D.measureName(k))}</div><p class="fs-stat-comparison"><b>${esc(D.rank(f, k, list).replace(/ of .*/, ` of ${list.length}`))}</b><br>${esc(D.gap(f, k))} (${esc(D.showState(k))})</p></div>`).join('')}</div>
      <div class="lg-all">${cols.map((c) => `<div>${c.map((g) => `<table><thead><tr><th scope="col">${esc(g.label)}</th><th scope="col">District</th><th scope="col">State</th><th scope="col">Rank</th></tr></thead><tbody>${g.keys.map((k) => `<tr><th scope="row">${esc(D.measureName(k).replace(/^Average /, ''))}</th><td><b>${esc(D.show(k, D.value(f, k)))}</b>${D.shaky(f, k) ? '*' : ''}</td><td>${esc(D.showState(k))}</td><td>${place(f, k, list)}</td></tr>`).join('')}</tbody></table>`).join('')}</div>`).join('')}</div>
      <p class="lg-notes">${notes.map(esc).join(' ')}</p>
    </div>
    <footer class="fs-footer"><img src="${base}assets/logo.png" class="fs-logo" alt="Hawaiʻi Appleseed Center for Law &amp; Economic Justice"><span class="lg-src">Sources: ${esc([...new Set(groups.flatMap((g) => g.keys.map((k) => D.measureSource(k).replace(/ \(.*\)/, '').replace(/^Hawaii\b/, 'Hawaiʻi'))))].join('; '))}<br>hiappleseed.org/data-dashboard</span></footer>
  </main>`;
}

// The district on its island, with a ring around one too small to spot.
function locator(f, list) {
  const near = list.filter((a) => a.isle === f.isle); const squash = Math.cos((21 * Math.PI) / 180);
  const polys = (a) => (a.geometry.type === 'Polygon' ? [a.geometry.coordinates] : a.geometry.coordinates);
  const box = (areas) => { const p = areas.flatMap((a) => polys(a).flatMap((r) => r[0])); const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const [w, s, e, n] = box(near); const W = 190; const H = 130; const z = Math.min((W - 8) / ((e - w) * squash), (H - 8) / (n - s));
  const x = (lon) => +((lon - w) * squash * z + (W - (e - w) * squash * z) / 2).toFixed(1); const y = (lat) => +((n - lat) * z + (H - (n - s) * z) / 2).toFixed(1);
  const path = (a) => polys(a).flatMap((p) => p.map((r) => `M${r.map(([lon, lat]) => `${x(lon)} ${y(lat)}`).join('L')}Z`)).join('');
  const b = box([f]); const r = Math.max(x(b[2]) - x(b[0]), y(b[1]) - y(b[3])) / 2;
  return `<svg class="lg-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(f.title)} on the map"><path d="${near.filter((a) => a !== f).map(path).join('')}" fill="#fff" stroke="#b4cac6" stroke-width=".8"/><path d="${path(f)}" fill="#a5452f"/>${r < 13 ? `<circle cx="${(x(b[0]) + x(b[2])) / 2}" cy="${(y(b[1]) + y(b[3])) / 2}" r="${(r + 7).toFixed(1)}" fill="none" stroke="#1b292f" stroke-width="2"/>` : ''}</svg>`;
}

main().catch((e) => { console.error(e); root.innerHTML = '<p class="fs-error">The page did not load. Check your connection and reload it.</p>'; });
