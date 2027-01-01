// "Save as image": the current map as a 16:9 picture that stands on its own,
// with its title, number, color key and source, sized to be read on a slide.
// The map is drawn afresh at a fixed size, so a phone saves the same picture.
import { createStage } from './stage.js';
import * as D from './data.js';

const W = 1280; const H = 720; const SCALE = 2; const LEFT = 56; const COL = 440;
const INK = '#1b292f'; const SOFT = '#36484e'; const SEA = '#b4cac6';
const TITLE = 'Manrope, sans-serif'; const TEXT = 'Poppins, sans-serif';

export async function saveImage(o) {
  await Promise.all([document.fonts.load(`800 50px ${TITLE}`), document.fonts.load(`500 20px ${TEXT}`), document.fonts.load(`600 20px ${TEXT}`)]);
  const box = document.createElement('div'); box.style.cssText = `position:fixed;left:-9999px;top:0;width:${W}px;height:${H}px`; box.setAttribute('aria-hidden', 'true'); document.body.append(box);
  let stage = null;
  try {
    stage = await createStage(box, { still: true, island: o.isle, padding: () => ({ left: LEFT + COL + 40, right: 50, top: 90, bottom: 116 }), onHover() {}, onPick() {} });
    const s = o.state; const cmp = !o.only && !o.since && s.compareVariable; const shaky = { 1: [], 2: [] };
    if (!o.only && !o.since && s.showReliability) for (const f of o.areas) { const t = D.shaky(f, s.selectedVariable); if (t) shaky[t].push(f.id); }
    stage.setAreas(o.level, o.areas);
    stage.show({ measure: o.only ? 'alice_rate' : o.measure || s.selectedVariable, paint: o.now, second: cmp ? { key: cmp, cuts: D.cuts(o.areas, cmp) } : null, shaky, towns: o.only ? 'only' : o.over ? 'over' : null, townFeats: o.towns, out: o.out });
    stage.setView(o.view, 0); if (o.picked) stage.pick(o.picked); if (o.versus) stage.also(o.versus);
    await new Promise((ok) => { stage.map.once('idle', ok); setTimeout(ok, 8000); });
    const map = await stage.still();
    const canvas = document.createElement('canvas'); canvas.width = W * SCALE; canvas.height = H * SCALE;
    const g = canvas.getContext('2d'); g.scale(SCALE, SCALE); g.drawImage(map, 0, 0, W, H);
    await compose(g, o, stage);
    const blob = await new Promise((ok, no) => { canvas.toBlob((b) => (b ? ok(b) : no(new Error('No image'))), 'image/png'); });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${slug(D.measureName(s.selectedVariable))}-${slug(o.picked ? o.picked.title : o.level === 'state' || o.only ? 'hawaii' : `${o.level}-${o.level === 'county' ? 'map' : 'districts'}`)}.png`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } finally { stage?.destroy(); box.remove(); }
}
const slug = (t) => t.normalize('NFD').replace(/[\u0300-\u036fʻ'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function compose(g, o, stage) {
  const k = o.state.selectedVariable; const f = o.picked; const v = o.versus;
  const veil = g.createLinearGradient(0, 0, LEFT + COL + 90, 0); veil.addColorStop(0, SEA); veil.addColorStop(0.78, SEA); veil.addColorStop(1, 'rgba(180,202,198,0)'); g.fillStyle = veil; g.fillRect(0, 0, LEFT + COL + 90, H);
  g.textBaseline = 'alphabetic';
  const font = (weight, size, face) => { g.font = `${weight} ${size}px ${face}`; };
  const wrap = (text, width) => { const out = []; let line = ''; for (const w of text.split(' ')) { const t = line ? `${line} ${w}` : w; if (line && g.measureText(t).width > width) { out.push(line); line = w; } else line = t; } return [...out, line]; };
  const write = (text, x, y, color = INK) => { g.fillStyle = color; g.fillText(text, x, y); };

  // Title, number, place
  let y = 0; font(800, 48, TITLE); g.letterSpacing = '-1px'; for (const line of wrap(D.measureName(k), COL)) { y += y ? 54 : 88; write(line, LEFT, y); }
  const total = o.only ? o.towns.reduce((n, t) => n + t.properties.millionaires, 0).toLocaleString('en-US') : o.since ? o.since.big : f ? D.showArea(k, f) : D.showState(k);
  let size = 124; do { font(800, size, TITLE); size -= 4; } while (g.measureText(total).width > COL && size > 50);
  g.letterSpacing = '-4px'; y += size + 12; write(total, LEFT - 4, y); g.letterSpacing = '0px';
  const place = o.only ? 'people on Wealth-X’s list' : f ? f.name : 'Statewide'; const year = o.since ? o.since.unit + o.since.stood : D.measureYear(k);
  font(600, 30, TEXT); y += 16; for (const line of wrap(place, COL)) { y += 38; write(line, LEFT, y); }
  font(500, 24, TEXT); const under = o.only ? [year] : [f && f.name !== f.title ? `${f.title}, ${year}` : year, v ? `${v.title}: ${D.showArea(k, v)}` : '', o.since ? [o.since.from, o.since.sure].join(' ') : f && f.level !== 'state' ? `State: ${D.showState(k)}` : ''];
  for (const line of under.filter(Boolean).flatMap((t) => wrap(t, COL))) { y += 35; write(line, LEFT, y, SOFT); }

  // Color key
  const vals = o.only ? [] : o.areas.map(o.val).filter((x) => x != null); y = Math.max(y + 44, 440);
  if (vals.length > 1) {
    const short = (x) => (o.since ? D.tickChange : D.tick)(k, +x.toPrecision(3)); const { colors, cuts } = o.key; const w = COL / colors.length; colors.forEach((c, i) => { g.fillStyle = c; g.fillRect(LEFT + i * w, y, w - 2, 20); });
    font(500, 22, TEXT); let end = -99; const ends = [[0, short(Math.min(...vals)), 'left'], [COL, short(Math.max(...vals)), 'right']]; const last = COL - g.measureText(ends[1][1]).width - 12;
    const label = ([x, t, side]) => { g.textAlign = side; write(t, LEFT + x, y + 46, SOFT); }; ends.forEach(label); end = g.measureText(ends[0][1]).width + 12;
    cuts.forEach((c, i) => { const t = short(c); const x = (i + 1) * w; const half = g.measureText(t).width / 2; if (x - half < end || x + half > last) return; end = x + half + 12; label([x, t, 'center']); });
    g.textAlign = 'left'; y += 82;
  }
  const notes = o.filter ? [o.filter] : []; const cmp = !o.only && !o.since && o.state.compareVariable; if (o.gray) notes.push('Gray: within the margin of error'); if (/estimates/.test(o.note)) notes.push('Earlier district numbers are estimates');
  if (cmp) notes.push(`${o.view === 'bars' ? 'Bar height' : 'Rings'}: ${D.measureName(cmp)}`); if (o.over) notes.push('Circles: people on Wealth-X’s list'); if (!o.only && !o.since && o.state.showReliability && D.hasMoe(k)) notes.push('Hatching: rough Census estimate');
  font(500, 21, TEXT); for (const line of notes.flatMap((t) => wrap(t, COL))) { if (y > 606) break; write(line, LEFT, y); y += 27; }

  // Source and logo
  font(500, 19, TEXT); write(`Source: ${o.since ? o.note.split('. ')[0] : D.measureSource(k)}`, LEFT, H - 64, SOFT); write(o.url, LEFT, H - 36, SOFT);
  try {
    const img = new Image(); img.src = `${import.meta.env.BASE_URL}assets/logo.png`; await img.decode(); const w = 230; const h = (w * img.height) / img.width;
    const t = document.createElement('canvas'); t.width = w * SCALE; t.height = h * SCALE; const x = t.getContext('2d'); x.drawImage(img, 0, 0, t.width, t.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = INK; x.fillRect(0, 0, t.width, t.height); g.drawImage(t, W - w - 44, H - h - 28, w, h);
  } catch (e) { console.error(e); }

  // Labels, as on the page: the picked areas, or the highest and the lowest
  const here = (o.only ? o.list : o.areas).filter((a) => o.val(a) != null && (!o.since || D.isClear(a, k)) && (o.isle === 'state' || a.isle === o.isle) && o.kept(a)).sort((a, b) => o.val(b) - o.val(a));
  const marks = f && !o.only ? [[f, ''], ...(v ? [[v, '']] : [])] : o.level === 'state' && !o.only ? [] : o.since ? o.ends(here, o.val) : [[here[0], o.only ? 'Most ' : 'Highest '], ...(here.length > 1 && !o.only ? [[here.at(-1), 'Lowest ']] : [])].filter(([a], i, both) => a && !(both.length > 1 && o.side && i === (o.side === 'min' ? 1 : 0)));
  const taken = [];
  for (const [a, lead] of marks) {
    const p = stage.anchor(a); font(800, 25, TITLE); const top = `${lead}${o.only ? D.showArea(k, a) : o.words(a)}`; const tw = g.measureText(top).width; font(500, 21, TEXT); const lines = wrap(a.name, 290); const w = Math.max(tw, ...lines.map((l) => g.measureText(l).width)) + 32; const h = 48 + lines.length * 27;
    const x = Math.max(LEFT + COL + 30, Math.min(W - w - 24, p.x - w / 2)); const clear = (t) => t > 16 && t + h < H - 84 && !taken.some((b) => x < b.x + b.w + 8 && x + w > b.x - 8 && t < b.y + b.h + 8 && t + h > b.y - 8);
    const t = [p.y - 44 - h, p.y + 44, p.y - 90 - h, p.y + 90, p.y - 140 - h, p.y + 140].find(clear) ?? Math.max(16, p.y - 44 - h); taken.push({ x, y: t, w, h });
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, t > p.y ? t : t + h); g.stroke();
    g.beginPath(); g.arc(p.x, p.y, 6, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff'; g.shadowColor = 'rgba(14,25,30,.25)'; g.shadowBlur = 24; g.shadowOffsetY = 6; g.beginPath(); g.roundRect(x, t, w, h, 12); g.fill(); g.shadowColor = 'transparent';
    font(800, 25, TITLE); write(top, x + 16, t + 33); font(500, 21, TEXT); lines.forEach((l, i) => write(l, x + 16, t + 61 + i * 27));
  }
}
