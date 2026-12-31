// A small map of where one or two areas are: their island, or every island if
// they are on different ones, with a ring around an area too small to spot.
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function locator(areas, list, colors = ['#a5452f'], [W, H] = [190, 130]) {
  const isles = new Set(areas.map((a) => a.isle));
  const near = isles.size > 1 || areas[0].level === 'county' ? list : list.filter((a) => isles.has(a.isle));
  const squash = Math.cos((21 * Math.PI) / 180);
  const polys = (a) => (a.geometry.type === 'Polygon' ? [a.geometry.coordinates] : a.geometry.coordinates);
  const box = (all) => { const p = all.flatMap((a) => polys(a).flatMap((r) => r[0])); const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  const [w, s, e, n] = box(near); const z = Math.min((W - 8) / ((e - w) * squash), (H - 8) / (n - s));
  const x = (lon) => +((lon - w) * squash * z + (W - (e - w) * squash * z) / 2).toFixed(1); const y = (lat) => +((n - lat) * z + (H - (n - s) * z) / 2).toFixed(1);
  const path = (a) => polys(a).flatMap((p) => p.map((r) => `M${r.map(([lon, lat]) => `${x(lon)} ${y(lat)}`).join('L')}Z`)).join('');
  const ring = (f, color) => { const b = box([f]); const r = Math.max(x(b[2]) - x(b[0]), y(b[1]) - y(b[3])) / 2; return r < 13 ? `<circle cx="${(x(b[0]) + x(b[2])) / 2}" cy="${(y(b[1]) + y(b[3])) / 2}" r="${(r + 7).toFixed(1)}" fill="none" stroke="${color}" stroke-width="2"/>` : ''; };
  return `<svg class="lg-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(areas.map((f) => f.title).join(' and '))} on the map"><path d="${near.filter((a) => !areas.includes(a)).map(path).join('')}" fill="#fff" stroke="#b4cac6" stroke-width=".8"/>${areas.map((f, i) => `<path d="${path(f)}" fill="${colors[i]}"/>`).join('')}${areas.map((f, i) => ring(f, areas.length > 1 ? colors[i] : '#1b292f')).join('')}</svg>`;
}
