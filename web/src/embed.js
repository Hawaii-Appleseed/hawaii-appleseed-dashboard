// In an iframe, or previewed as one with ?embed=1.
export function isEmbedded() {
  let framed = false;
  try { framed = window.self !== window.top; } catch { framed = true; }
  return /[?&]embed=1\b/.test(location.search) || (framed && !/[?&]embed=0\b/.test(location.search));
}

export function isLegacy() {
  if (/[?&]look=(old|new)\b/.test(location.search)) return /[?&]look=old\b/.test(location.search);
  if (!isEmbedded()) return false;
  const q = new URLSearchParams(`${location.hash.slice(1)}&${location.search.slice(1)}`);
  return q.get('var') === 'millionaires' || q.get('controls') === '0';
}
