// engine/monster-arrows.js
// 小怪箭頭（2026-12-13 家長 ok；2026-12-15 家長 ok 改善方案 A、B）。純計算，不碰畫面、不碰 three.js；數字在 config/monsters.json 的 arrows。
//
//   走路模式下，小怪在畫面外：畫面邊緣出現指向牠的標示，顏色和小怪一樣。小怪在畫面裡：頭上上下跳的小三角形（不寫名字）。
//   A：只有「最近、今天還能加連勝」的那一隻有完整的牌子「名字 距離」（kind: 'edge'）；
//      其他畫面外的小怪變成邊緣的小圓點，裡面一個字（章、烏、水、星、鰻）＋小箭頭（kind: 'dot'）；
//      今天已經算過連勝（today）的那一種不顯示。
//   B：邊緣的標示避開 avoid 裡的方塊（右邊按鈕列、上面寶石列、下面快捷列、小公主周圍），
//      兩個太近的沿著邊緣錯開（至少 gap 像素）。
//   最多 max（5）隻，最近的先。

export const ARROW_DEFAULTS = { max: 5, side: 44, top: 84, bottom: 118, bottomHot: 150, fade: 0.4, bob: 6, gap: 46, pad: 22, step: 6 };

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
    gap: num(r.gap, 0, 200, ARROW_DEFAULTS.gap),
    pad: num(r.pad, 0, 100, ARROW_DEFAULTS.pad),
    step: num(r.step, 1, 50, ARROW_DEFAULTS.step),
  };
}

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/** 長方形邊框（順時鐘：上 → 右 → 下 → 左）上第 t 像素的點 */
function borderAt(t, L, T, R, B) {
  const w = R - L;
  const h = B - T;
  const per = 2 * (w + h);
  let u = ((t % per) + per) % per;
  if (u <= w) return { x: L + u, y: T };
  u -= w;
  if (u <= h) return { x: R, y: T + u };
  u -= h;
  if (u <= w) return { x: R - u, y: B };
  u -= w;
  return { x: L, y: B - u };
}
/** 邊框上的點 (x, y) 是第幾像素（borderAt 的反過來） */
function borderT(x, y, L, T, R, B) {
  const w = R - L;
  const h = B - T;
  const e = 0.5;
  if (Math.abs(y - T) < e) return x - L;
  if (Math.abs(x - R) < e) return w + (y - T);
  if (Math.abs(y - B) < e) return w + h + (R - x);
  return 2 * w + h + (B - y);
}
const inBox = (p, b, pad) => p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad;

/**
 * 算出每一隻小怪的標示。
 * list：[{ key, name, short（圓點裡的一個字）, color, today, dist（離小公主幾公尺）, sx, sy（頭頂在畫面上的像素）, front（在鏡頭前面）, dx, dy（鏡頭座標的方向：右、下） }]
 * w、h：畫面大小（像素）；hot：下面有快捷列（箭頭往上讓）；label：文字樣板「{name} {m} 公尺」
 * avoid：[{ x, y, w, h }] 邊緣標示要避開的方塊（像素，畫面左上角是 0, 0）
 * 回傳 [{ key, kind: 'edge' | 'dot' | 'head', x, y, angle（箭頭指的方向，弧度，0 = 往右、往下為正）, text, color, faded }]
 */
export function arrowMarks(list, { w, h, hot = false, rules = arrowRules({}), label = '{name} {m} 公尺', avoid = [] } = {}) {
  if (!(w > 0) || !(h > 0) || !Array.isArray(list)) return [];
  const near = list
    .filter((m) => m && Number.isFinite(Number(m.dist)) && !m.today) // A：今天算過連勝的不顯示
    .sort((a, b) => a.dist - b.dist)
    .slice(0, rules.max);
  const L = Math.min(rules.side, w / 2);
  const R = Math.max(L, w - rules.side);
  const T = Math.min(rules.top, h / 2);
  const B = Math.max(T, h - (hot ? rules.bottomHot : rules.bottom));
  const per = 2 * ((R - L) + (B - T));
  const boxes = (Array.isArray(avoid) ? avoid : []).filter((b) => b && [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0);
  const placed = [];
  const free = (p) => !boxes.some((b) => inBox(p, b, rules.pad)) && placed.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= rules.gap);
  const out = [];
  near.forEach((m, i) => {
    const name = m.name || '';
    const base = { key: m.key, color: m.color || '#8fd4f5', faded: false, text: fill(label, { name, m: Math.max(0, Math.round(m.dist)) }) };
    const onScreen = !!m.front && m.sx >= 0 && m.sx <= w && m.sy >= 0 && m.sy <= h;
    if (onScreen) {
      out.push({ ...base, kind: 'head', x: m.sx, y: m.sy, angle: Math.PI / 2 });
      return;
    }
    // 畫面外：從中間往小怪的方向，碰到邊框（扣掉留白）的地方
    let dx = Number(m.dx) || 0;
    let dy = Number(m.dy) || 0;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) { dx = 0; dy = 1; } // 正後方：指下面
    const cx = (L + R) / 2;
    const cy = (T + B) / 2;
    const tx = dx > 0 ? (R - cx) / dx : dx < 0 ? (L - cx) / dx : Infinity;
    const ty = dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : Infinity;
    const k = Math.min(tx, ty);
    let p = { x: cx + dx * k, y: cy + dy * k };
    // B：碰到按鈕或別的標示就沿著邊框往兩邊找空位（最近的那一隻先放）
    if (per > 0 && !free(p)) {
      const t0 = borderT(p.x, p.y, L, T, R, B);
      for (let s = rules.step; s <= per / 2; s += rules.step) {
        const a = borderAt(t0 + s, L, T, R, B);
        if (free(a)) { p = a; break; }
        const b = borderAt(t0 - s, L, T, R, B);
        if (free(b)) { p = b; break; }
      }
    }
    placed.push(p);
    const primary = i === 0; // A：最近的那一隻才有完整牌子
    out.push({ ...base, kind: primary ? 'edge' : 'dot', text: primary ? base.text : (m.short || [...name][0] || ''), x: p.x, y: p.y, angle: Math.atan2(dy, dx) });
  });
  return out;
}
