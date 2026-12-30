// How a district compares: its place in a ranking, and what sets it apart.
import * as D from '../atlas/data.js';

// 1 is the highest value. Ties share a place.
export function place(f, k, list) {
  const v = D.value(f, k);
  return v == null ? '' : list.filter((a) => D.value(a, k) > v).length + 1;
}

// The variables where a district is farthest from the state, measured by how
// widely districts differ on each, one per topic so they don't repeat each
// other. Left out: statewide totals, race and ethnicity (listed, but not a
// headline), rough estimates, and gaps within the Census margin of error.
export function standouts(f, list, n) {
  const best = [];
  for (const { label, keys } of D.panelGroups()) {
    if (label === 'Race & Ethnicity') continue;
    const far = keys.filter((k) => D.canCompare(k) && !D.isTotal(k) && !D.shaky(f, k)).map((k) => {
      const v = D.value(f, k); const s = D.stateValue(k); const all = list.map((a) => D.value(a, k)).filter((x) => x != null);
      if (v == null || s == null || all.length < 2) return null;
      const gap = Math.abs(v - s); if (D.hasMoe(k) && gap <= (f.properties[`${k}_moe`] || 0)) return null;
      const mean = all.reduce((a, b) => a + b, 0) / all.length; const spread = Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / all.length);
      return spread ? { k, score: gap / spread } : null;
    }).filter(Boolean).sort((a, b) => b.score - a.score)[0];
    if (far) best.push(far);
  }
  return best.sort((a, b) => b.score - a.score).slice(0, n);
}
