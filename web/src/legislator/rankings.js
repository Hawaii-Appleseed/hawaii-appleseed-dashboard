// How a district compares: its place in a ranking, and what sets it apart.
import * as D from '../atlas/data.js';

// 1 is the highest value. Ties share a place.
export function place(f, k, list) {
  const v = D.value(f, k);
  return v == null ? '' : list.filter((a) => D.value(a, k) > v).length + 1;
}

// The variables with the widest gap, measured by how widely districts differ on
// each, one per topic so they don't repeat each other. `sides(k)` gives the two
// values and their combined margin of error. Left out: statewide totals, race
// and ethnicity (listed, but not a headline), rough estimates, and gaps within
// the Census margin of error.
function widest(list, n, areas, sides) {
  const best = [];
  for (const { label, keys } of D.panelGroups()) {
    if (label === 'Race & Ethnicity') continue;
    const far = keys.filter((k) => D.canCompare(k) && !D.isTotal(k) && !areas.some((f) => D.shaky(f, k))).map((k) => {
      const [v, s, moe] = sides(k); const all = list.map((a) => D.value(a, k)).filter((x) => x != null);
      if (v == null || s == null || all.length < 2) return null;
      const gap = Math.abs(v - s); if (!gap || (D.hasMoe(k) && gap <= moe)) return null;
      const mean = all.reduce((a, b) => a + b, 0) / all.length; const spread = Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / all.length);
      return spread ? { k, score: gap / spread } : null;
    }).filter(Boolean).sort((a, b) => b.score - a.score)[0];
    if (far) best.push(far);
  }
  return best.sort((a, b) => b.score - a.score).slice(0, n);
}
const moeOf = (f, k) => f.properties[`${k}_moe`] || 0;
// Where a district is farthest from the state.
export const standouts = (f, list, n) => widest(list, n, [f], (k) => [D.value(f, k), D.stateValue(k), moeOf(f, k)]);
// Where two districts are farthest from each other.
export const apartFrom = (a, b, list, n) => widest(list, n, [a, b], (k) => [D.value(a, k), D.value(b, k), Math.hypot(moeOf(a, k), moeOf(b, k))]);
