// engine/monster-arrows.js
// 小怪箭頭（2026-12-13 家長 ok）。純計算，不碰畫面、不碰 three.js；數字在 config/monsters.json 的 arrows。
//
//   走路模式下，小怪在畫面外：畫面邊緣出現指向牠的箭頭＋「名字 距離」，顏色和小怪一樣。
//   小怪在畫面裡：換成頭上上下跳的小三角形。
//   只標最近的 max（5）隻；今天已經算過連勝的那一種（today）變淡。

export const ARROW_DEFAULTS = { max: 5, side: 44, top: 84, bottom: 118, bottomHot: 150, fade: 0.4, bob: 6 };

/** 把 config/monsters.json 的 arrows 讀成規則；亂填就用預設 */
export function arrowRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const num = (v, lo, hi, d) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
  return {
    max: Math.round(num(r.max, 0, 20, ARROW_DEFAULTS.max)),
    side: num(r.side, 0, 300, ARROW_DEFAULTS.side),
    top: num(r.top, 0, 300, ARROW_DEFAULTS.top),
    bottom: num(r.bottom, 0, 300, ARROW_DEFAULTS.bottom),
    bottomHot: num(r.bottomHot, 0, 300, ARROW_DEFAULTS.bottomHot),
    fade: num(r.fade, 0.05, 1, ARROW_DEFAULTS.fade),
    bob: num(r.bob, 0, 40, ARROW_DEFAULTS.bob),
  };
}

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/**
 * 算出每一隻小怪的標示。
 * list：[{ key, name, color, today, dist（離小公主幾公尺）, sx, sy（頭頂在畫面上的像素）, front（在鏡頭前面）, dx, dy（鏡頭座標的方向：右、下） }]
 * w、h：畫面大小（像素）；hot：下面有快捷列（箭頭往上讓）；label：文字樣板「{name} {m} 公尺」
 * 回傳 [{ key, kind: 'edge' | 'head', x, y, angle（箭頭指的方向，弧度，0 = 往右、往下為正）, text, color, faded }]
 */
export function arrowMarks(list, { w, h, hot = false, rules = arrowRules({}), label = '{name} {m} 公尺' } = {}) {
  if (!(w > 0) || !(h > 0) || !Array.isArray(list)) return [];
  const near = list
    .filter((m) => m && Number.isFinite(Number(m.dist)))
    .sort((a, b) => a.dist - b.dist)
    .slice(0, rules.max);
  const left = Math.min(rules.side, w / 2);
  const right = Math.max(left, w - rules.side);
  const top = Math.min(rules.top, h / 2);
  const bottom = Math.max(top, h - (hot ? rules.bottomHot : rules.bottom));
  const out = [];
  for (const m of near) {
    const base = { key: m.key, color: m.color || '#8fd4f5', faded: !!m.today, text: fill(label, { name: m.name || '', m: Math.max(0, Math.round(m.dist)) }) };
    const onScreen = !!m.front && m.sx >= 0 && m.sx <= w && m.sy >= 0 && m.sy <= h;
    if (onScreen) {
      out.push({ ...base, kind: 'head', x: m.sx, y: m.sy, angle: Math.PI / 2 });
      continue;
    }
    // 畫面外：從中間往小怪的方向，碰到邊框（扣掉留白）的地方
    let dx = Number(m.dx) || 0;
    let dy = Number(m.dy) || 0;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) { dx = 0; dy = 1; } // 正後方：指下面
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const tx = dx > 0 ? (right - cx) / dx : dx < 0 ? (left - cx) / dx : Infinity;
    const ty = dy > 0 ? (bottom - cy) / dy : dy < 0 ? (top - cy) / dy : Infinity;
    const t = Math.min(tx, ty);
    out.push({ ...base, kind: 'edge', x: cx + dx * t, y: cy + dy * t, angle: Math.atan2(dy, dx) });
  }
  return out;
}
