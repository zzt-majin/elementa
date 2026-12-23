// engine/craft.js
// 用魔杖蓋建築、調整位置（2026-11-29 家長決定，第 2 段）。純邏輯，不碰畫面、不含小孩名字。
//
// 格子：一格 cell 公尺（預設 2），以島中心為原點（島自己的座標，x 往東、z 往南）。
// 一棟建築佔 w×h 格（轉 90 度、270 度時寬高對調），位置記「左上角那一格」(ci, cj)：
//   中心 = ((ci + w/2) × cell, (cj + h/2) × cell)。
//
// 記在建設本（engine/build.js，送到試算表「建設」工作表），不用改 Apps Script：
//   kind 'craft'（建築）：用魔杖蓋的，gems 是花掉的 { wood, stone }，再加位置 { x: ci+1000, z: cj+1000, r: 轉幾次+1 }
//     （試算表的寶石欄只收正整數，所以位置加 1000、轉的次數加 1）。
//     盪鞦韆、溜滑梯、小木屋（cabin，2026-12-16）：key 'craft-<種類>-<島>-<編號>'；溜索：key 'craft-zipline-<橋的 key>'，一座橋只能一條，
//     gems 另外記 { side: 1|2（橋的哪一邊）, n: 第幾個候選位置 }。
//   kind 'place'（擺放）：調整位置，key 'place-<哪一棟>--<編號>'，gems { x, z, r }（和上面一樣加 1000、加 1）。
//     哪一棟：原本的建築是 '<島>-tower'（-house、-tent），魔杖蓋的是 craft key 去掉開頭的 'craft-'。
//     同一棟有好幾筆就用最晚的那一筆。溜索不能移。
// 木材石材怎麼扣：engine/harvest.js 的 materialsOf 會減掉 craft 的 wood、stone（其他欄位不算）。
import { edgeK } from './island-shape.js'; // 島的形狀（2026-12-12）

export const CRAFT_TYPES = ['swing', 'slide', 'zipline'];
/** 也能擺放、調整位置的：商店買的販賣機（2026-12-05，engine/vending.js）、期末考解鎖的小木屋（2026-12-16，engine/home.js；用魔杖蓋、不花材料、每人 1 間） */
export const PLACE_TYPES = [...CRAFT_TYPES, 'vending', 'cabin'];
/** 原本島上就有、也能調整位置的三棟 */
export const ORIGINALS = ['tower', 'house', 'tent'];
const OFF = 1000;

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const int = (v, def, min, max) => Math.round(num(v, def, min, max));
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

const DEFAULT_TYPES = {
  swing: { w: 1, h: 3, wood: 500, stone: 500 },
  slide: { w: 2, h: 4, wood: 700, stone: 700 },
  zipline: { w: 3, h: 4, wood: 1000, stone: 1000 },
  vending: { w: 1, h: 1, wood: 0, stone: 0 },
  cabin: { w: 4, h: 4, wood: 0, stone: 0 },
};

/** config/toys.json 的 craft → 規則；數字不合理就用預設 */
export function craftRules(raw = {}) {
  const c = isObj(raw) ? raw : {};
  const types = {};
  for (const t of PLACE_TYPES) {
    const d = DEFAULT_TYPES[t];
    const r = isObj(c.types?.[t]) ? c.types[t] : {};
    types[t] = {
      code: t,
      name: typeof r.name === 'string' ? r.name : t,
      w: int(r.w, d.w, 1, 10),
      h: int(r.h, d.h, 1, 10),
      wood: int(r.wood, d.wood, 0, 100000),
      stone: int(r.stone, d.stone, 0, 100000),
      colors: isObj(r.colors) ? r.colors : {},
    };
  }
  return {
    cell: num(c.cell, 2, 0.5, 10),
    originals: { w: int(c.originals?.w, 2, 1, 6), h: int(c.originals?.h, 2, 1, 6) },
    board: { w: int(c.board?.w, 3, 1, 6), h: int(c.board?.h, 1, 1, 6) },
    edge: num(c.edge, 0.4, 0, 5), // 建築的角離草地邊緣至少多遠
    pad: num(c.pad, 0.15, 0, 2), // 建築和建築之間至少留多少（公尺）
    pathKeep: num(c.pathKeep, 9, 0, 40), // 橋頭、公路口：離島邊這麼近的那一段路不能蓋
    pathPad: num(c.pathPad, 1, 0, 5),
    princess: num(c.princess, 0.5, 0, 3),
    zipGap: num(c.zipGap, 1, 0, 6), // 溜索高台離橋邊多遠
    types,
    rides: ridesOf(c.rides, types.zipline),
  };
}

/** 橋旁邊的設施照蓋的先後是哪幾種（2026-12-23，engine/rides.js）：[{ code, name, tip, colors }]，第 1 種一定是溜索 */
function ridesOf(raw, zip) {
  const first = { code: 'zipline', name: zip.name, tip: '', colors: zip.colors };
  const list = (Array.isArray(raw) ? raw : []).filter((r) => isObj(r) && /^[a-z]{1,20}$/.test(r.code || ''))
    .map((r) => (r.code === 'zipline' ? { ...first, tip: String(r.tip || '') } : { code: r.code, name: String(r.name || r.code), tip: String(r.tip || ''), colors: isObj(r.colors) ? r.colors : {} }));
  return list[0]?.code === 'zipline' ? list : [first, ...list.filter((r) => r.code !== 'zipline')];
}

/** 現在的木材石材夠不夠：回傳 { ok, wood: 還差多少, stone: 還差多少 } */
export function lackOf(mats, type, rules) {
  const t = rules.types[type];
  const wood = Math.max(0, (t?.wood || 0) - Math.floor(Number(mats?.wood) || 0));
  const stone = Math.max(0, (t?.stone || 0) - Math.floor(Number(mats?.stone) || 0));
  return { ok: !!t && !wood && !stone, wood, stone };
}

/** 短編號（key 裡用）：時間的 36 進位＋兩個亂數字 */
export function seqOf(now = Date.now(), rand = Math.random) {
  return Math.floor(now).toString(36) + Math.floor(rand() * 1296).toString(36).padStart(2, '0');
}

/** 轉 r 次（每次 90 度）之後佔幾格 */
export function dims(w, h, r) {
  return (((r % 4) + 4) % 4) % 2 ? { w: h, h: w } : { w, h };
}
/** 某一種佔幾格：type 是 swing／slide／zipline、原本的 tower／house／tent，或留言板 board（1×3 格） */
export function sizeOf(type, r, rules) {
  const t = rules.types[type] || (type === 'board' ? (rules.board || { w: 3, h: 1 }) : (ORIGINALS.includes(type) ? rules.originals : null));
  return t ? dims(t.w, t.h, r) : { w: 1, h: 1 };
}

/** 格子 → 方塊（島自己的座標）：{ cx, cz, hw, hh, a }（a 是轉的角度，格子上的都是 0） */
export function rectOf(ci, cj, w, h, cell) {
  return { cx: (ci + w / 2) * cell, cz: (cj + h / 2) * cell, hw: (w * cell) / 2, hh: (h * cell) / 2, a: 0 };
}
/**
 * 以前擺好的建築，島改了形狀（2026-12-12）以後剛好落在海灣裡：一格一格往島中間挪，挪到整個在草地上為止。
 * 回傳 { ci, cj, moved }（moved：有沒有挪）。挪 60 格還不行就放棄，回傳原本的位置。
 */
export function fitCell(ci, cj, w, h, cell, grassR, shape = null, edge = 0) {
  let i = ci;
  let j = cj;
  for (let n = 0; n <= 60; n++) {
    if (insideGrass(rectOf(i, j, w, h, cell), grassR, edge, shape)) return { ci: i, cj: j, moved: n > 0 };
    const cx = i + w / 2;
    const cz = j + h / 2;
    if (Math.abs(cx) >= Math.abs(cz) && Math.abs(cx) > 0.5) i += cx > 0 ? -1 : 1;
    else if (Math.abs(cz) > 0.5) j += cz > 0 ? -1 : 1;
    else break;
  }
  return { ci, cj, moved: false };
}
/** 想把 w×h 的建築放在 (x, z) 附近：左上角那一格 */
export function cellNear(x, z, w, h, cell) {
  return { ci: Math.round(x / cell - w / 2), cj: Math.round(z / cell - h / 2) };
}
/** 3D 模型要轉的角度（three.js 的 rotation.y） */
export const turnOf = (r) => ((((r % 4) + 4) % 4) * Math.PI) / 2;

/** 方塊的四個角。a 和 three.js 的 rotation.y 一樣：本身的 +x 朝 (cos a, -sin a)、+z 朝 (sin a, cos a) */
export function corners(rc) {
  const ex = { x: Math.cos(rc.a || 0), z: -Math.sin(rc.a || 0) };
  const ez = { x: Math.sin(rc.a || 0), z: Math.cos(rc.a || 0) };
  const out = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    out.push({ x: rc.cx + ex.x * rc.hw * sx + ez.x * rc.hh * sz, z: rc.cz + ex.z * rc.hw * sx + ez.z * rc.hh * sz });
  }
  return out;
}
function axes(rc) {
  return [{ x: Math.cos(rc.a || 0), z: -Math.sin(rc.a || 0) }, { x: Math.sin(rc.a || 0), z: Math.cos(rc.a || 0) }];
}
/** 兩個方塊有沒有疊到（pad：再多留幾公尺也算疊到） */
export function rectsOverlap(p, q, pad = 0) {
  const A = { ...p, hw: p.hw + pad / 2, hh: p.hh + pad / 2 };
  const B = { ...q, hw: q.hw + pad / 2, hh: q.hh + pad / 2 };
  const ca = corners(A);
  const cb = corners(B);
  for (const ax of [...axes(A), ...axes(B)]) {
    const pa = ca.map((c) => c.x * ax.x + c.z * ax.z);
    const pb = cb.map((c) => c.x * ax.x + c.z * ax.z);
    if (Math.max(...pa) <= Math.min(...pb) + 1e-9 || Math.max(...pb) <= Math.min(...pa) + 1e-9) return false;
  }
  return true;
}
/** 方塊和圓（樹、石頭、寶箱、小公主）有沒有疊到 */
export function rectHitsCircle(rc, c, pad = 0) {
  const dx = c.x - rc.cx;
  const dz = c.z - rc.cz;
  const [ex, ez] = axes(rc);
  const lx = dx * ex.x + dz * ex.z;
  const lz = dx * ez.x + dz * ez.z;
  const qx = Math.max(-rc.hw, Math.min(rc.hw, lx));
  const qz = Math.max(-rc.hh, Math.min(rc.hh, lz));
  return Math.hypot(lx - qx, lz - qz) < (Number(c.r) || 0) + pad;
}
/** 方塊整個在草地上（四個角和四邊中間都離邊緣 edge 公尺以上；shape 是島的形狀，2026-12-12，沒有就是圓） */
export function insideGrass(rc, grassR, edge = 0, shape = null) {
  const cs = corners(rc);
  const pts = [...cs, ...cs.map((c, i) => { const d = cs[(i + 1) % cs.length]; return { x: (c.x + d.x) / 2, z: (c.z + d.z) / 2 }; })];
  return pts.every((c) => Math.hypot(c.x, c.z) <= grassR * edgeK(shape, c.x, c.z) - edge);
}
/** 方塊蓋到橋頭、公路口那一段路了沒（paths：[{ x, z, half }]，方向長度 1，和 world/islands.js 一樣） */
export function onPath(rc, paths, grassR, rules) {
  const pts = [...corners(rc), { x: rc.cx, z: rc.cz }];
  for (const p of paths || []) {
    // 路是一條從島中心往外的長條：看方塊在路的垂直方向上有沒有蓋到，而且是在靠島邊那一段
    const perp = { x: -p.z, z: p.x };
    const along = pts.map((c) => c.x * p.x + c.z * p.z);
    const side = pts.map((c) => c.x * perp.x + c.z * perp.z);
    const half = (p.half || 0) + rules.pathPad;
    if (Math.max(...along) < grassR - rules.pathKeep) continue;
    if (Math.max(...side) <= -half || Math.min(...side) >= half) continue;
    return true;
  }
  return false;
}

/**
 * 這個方塊能不能放：回傳 ''（可以）或原因代號
 *   'sea' 超出草地、'path' 橋頭或公路口、'building' 別的建築、'tree' 樹、'stone' 粉紅石頭、'chest' 寶箱、'princess' 小公主站在那裡
 * spot：{ rect, grassR, shape（島的形狀，可以不寫）, rects: [{ cx, cz, hw, hh, a }]（別的建築）, circles: [{ x, z, r, kind }], paths }
 */
export function checkSpot({ rect, grassR, shape = null, rects = [], circles = [], paths = [] }, rules) {
  if (!insideGrass(rect, grassR, rules.edge, shape)) return 'sea';
  if (onPath(rect, paths, grassR, rules)) return 'path';
  if (rects.some((o) => rectsOverlap(rect, o, rules.pad))) return 'building';
  for (const c of circles) {
    const pad = c.kind === 'princess' ? rules.princess : 0.05;
    if (rectHitsCircle(rect, c, pad)) return c.kind === 'tree' || c.kind === 'stone' || c.kind === 'chest' || c.kind === 'princess' ? c.kind : 'building';
  }
  return '';
}

// ---------- 紀錄 ----------
const okKey = (k) => /^[a-z0-9-]{1,60}$/.test(k);
const posGems = (ci, cj, r) => ({ x: Math.round(ci) + OFF, z: Math.round(cj) + OFF, r: ((((Math.round(r) || 0) % 4) + 4) % 4) + 1 });
const posOf = (g) => {
  const x = Math.floor(Number(g?.x));
  const z = Math.floor(Number(g?.z));
  const r = Math.floor(Number(g?.r));
  if (!(x > 0) || !(z > 0) || !(r >= 1 && r <= 4)) return null;
  return { ci: x - OFF, cj: z - OFF, r: r - 1 };
};

/** 蓋一棟盪鞦韆（溜滑梯）：建設本的一筆。不合格回傳 null */
export function craftRecord({ id, at, type, island, ci, cj, r = 0, rules, seq }) {
  const t = rules.types[type];
  if (!t || type === 'zipline' || !/^[a-z0-9]{1,20}$/.test(String(island || '')) || !Number.isFinite(ci) || !Number.isFinite(cj)) return null;
  const key = 'craft-' + type + '-' + island + '-' + String(seq || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);
  if (!okKey(key) || key.endsWith('-')) return null;
  const gems = { ...posGems(ci, cj, r) };
  if (t.wood) gems.wood = t.wood;
  if (t.stone) gems.stone = t.stone;
  return { id, at, kind: 'craft', key, coins: 0, gems };
}
/** 蓋一條溜索（在 bridge 這座橋旁邊；side 1／2 是橋的哪一邊，n 是第幾個候選位置，從 1 開始） */
export function ziplineRecord({ id, at, bridge, side = 1, n = 1, rules }) {
  const t = rules.types.zipline;
  const key = 'craft-zipline-' + String(bridge || '');
  if (!bridge || !okKey(key)) return null;
  const gems = { side: side === 2 ? 2 : 1, n: Math.max(1, Math.round(n) || 1) };
  if (t.wood) gems.wood = t.wood;
  if (t.stone) gems.stone = t.stone;
  return { id, at, kind: 'craft', key, coins: 0, gems };
}
/** 調整位置的一筆（target：'math-tower' 或 'swing-math-xxxx'） */
export function placeRecord({ id, at, target, ci, cj, r = 0, seq }) {
  const key = 'place-' + String(target || '') + '--' + String(seq || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);
  if (!target || !okKey(key) || key.endsWith('--') || target.startsWith('zipline-')) return null;
  return { id, at, kind: 'place', key, coins: 0, gems: posGems(ci, cj, r) };
}

/** 一筆建設是哪一棟建築：{ target, type, island } 或溜索 { target, type: 'zipline', bridge }；不是就 null */
export function parseCraft(b) {
  if (b?.kind !== 'craft') return null;
  let m = /^craft-zipline-([a-z0-9]+-[a-z0-9]+)$/.exec(b.key);
  if (m) {
    const side = Math.floor(Number(b.gems?.side)) === 2 ? 2 : 1;
    const n = Math.max(1, Math.floor(Number(b.gems?.n)) || 1);
    return { key: b.key, target: 'zipline-' + m[1], type: 'zipline', bridge: m[1], side, n, at: b.at };
  }
  m = /^craft-(swing|slide|cabin)-([a-z0-9]+)-([a-z0-9]+)$/.exec(b.key);
  if (!m) return null;
  const pos = posOf(b.gems);
  if (!pos) return null;
  return { key: b.key, target: m[1] + '-' + m[2] + '-' + m[3], type: m[1], island: m[2], ...pos, at: b.at };
}
/** 調整位置的紀錄：{ target, ci, cj, r, at } 或 null */
export function parsePlace(b) {
  if (b?.kind !== 'place') return null;
  const m = /^place-(.+)--([a-z0-9]+)$/.exec(b.key);
  if (!m) return null;
  const pos = posOf(b.gems);
  return pos ? { target: m[1], ...pos, at: b.at, id: b.id } : null;
}

/**
 * 建築現在擺在哪裡。builds：effectiveBuilds()（照時間排好）。販賣機也放在 crafts 裡（type 'vending'）。
 * 回傳 { originals: { 'math-tower': { ci, cj, r } }（調整過的才有）, crafts: [{ target, type, island, ci, cj, r }], ziplines: [{ target, bridge, side, n }] }
 */
export function layoutOf(builds) {
  const crafts = [];
  const ziplines = [];
  const latest = new Map();
  let vending = false;
  for (const b of Array.isArray(builds) ? builds : []) {
    if (b?.kind === 'item' && b.key === 'item-vending') vending = true;
    const c = parseCraft(b);
    if (c) { (c.type === 'zipline' ? ziplines : crafts).push(c); continue; }
    const p = parsePlace(b);
    if (p) {
      const old = latest.get(p.target);
      if (!old || p.at > old.at || (p.at === old.at && p.id > old.id)) latest.set(p.target, p);
    }
  }
  const originals = {};
  for (const [t, p] of latest) {
    const m = /^([a-z0-9]+)-(tower|house|tent|board)$/.exec(t);
    if (m) originals[t] = { ci: p.ci, cj: p.cj, r: p.r };
  }
  for (const c of crafts) {
    const p = latest.get(c.target);
    if (p) Object.assign(c, { ci: p.ci, cj: p.cj, r: p.r });
  }
  // 販賣機（商店買的，2026-12-05）：有買、也有擺放紀錄才畫；好幾座島都有紀錄就用最晚的那一筆
  if (vending) {
    let best = null;
    for (const [t, p] of latest) {
      const m = /^vending-([a-z0-9]+)$/.exec(t);
      if (m && (!best || p.at > best.p.at || (p.at === best.p.at && p.id > best.p.id))) best = { t, island: m[1], p };
    }
    if (best) crafts.push({ key: 'item-vending', target: best.t, type: 'vending', island: best.island, ci: best.p.ci, cj: best.p.cj, r: best.p.r, at: best.p.at });
  }
  return { originals, crafts, ziplines };
}

/**
 * 溜索兩頭的高台（世界座標的方塊）。line：world/bridges.js 的 bridgeLine（a 在 from 島那頭、b 在 to 島那頭、u 從 a 往 b）。
 * side 1 = 從 a 往 b 看的右邊、2 = 左邊；n = 第幾個候選位置（離橋遠一點、往島裡面一點）。
 * 回傳 { a: rect, b: rect }，高台本身的 +z 朝海（朝對面的島）
 */
export const ZIP_SPOTS = (() => {
  // 建設本只記「第幾個」（n），所以這張表的順序不能改、不能刪，只能往最後面加，不然以前蓋好的會換位置。
  const out = [];
  for (const off of [0, 1.5, 3]) for (const deep of [1, 2.5, 4]) out.push({ off, deep, deepB: deep });
  // 2026-12-23 家長試玩意見（旁邊有建築、太靠海就不能蓋）：離橋更遠、更往島裡面，兩頭的深度各選各的；離橋頭近的排前面
  const more = [];
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) for (let k = 0; k <= 8; k++) {
    if (i <= 2 && j === k && j <= 2) continue; // 上面 9 個已經有了
    more.push({ i, j, k });
  }
  more.sort((p, q) => (p.i + p.j + p.k) - (q.i + q.j + q.k) || p.i - q.i || p.j - q.j);
  for (const { i, j, k } of more) out.push({ off: i * 1.5, deep: 1 + j * 1.5, deepB: 1 + k * 1.5 });
  return out;
})();
export function ziplineRects(line, side, n, rules) {
  const t = rules.types.zipline;
  const hw = (t.w * rules.cell) / 2;
  const hh = (t.h * rules.cell) / 2;
  const s = side === 2 ? -1 : 1;
  const sp = ZIP_SPOTS[Math.max(0, Math.min(ZIP_SPOTS.length - 1, (Math.round(n) || 1) - 1))];
  const right = { x: -line.u.z * s, z: line.u.x * s }; // 從 a 往 b 看的右邊（s = 1）
  const off = (line.half || 1.5) + rules.zipGap + hw + sp.off;
  const back = hh + sp.deep;
  const backB = hh + sp.deepB;
  const aAng = Math.atan2(line.u.x, line.u.z);
  const bAng = Math.atan2(-line.u.x, -line.u.z);
  return {
    a: { cx: line.a.x - line.u.x * back + right.x * off, cz: line.a.z - line.u.z * back + right.z * off, hw, hh, a: aAng },
    // 對面那頭：一樣在同一邊（從 a 往 b 看的右邊），才會和橋平行
    b: { cx: line.b.x + line.u.x * backB + right.x * off, cz: line.b.z + line.u.z * backB + right.z * off, hw, hh, a: bAng },
  };
}

/** 世界座標的方塊 → 某座島自己的座標 */
export const toLocal = (rc, ox, oz) => ({ ...rc, cx: rc.cx - ox, cz: rc.cz - oz });

/** 高台後面樓梯口那一小塊（要留空，小公主才走得上去） */
const stairSpot = (rc) => { const d = rc.hh + 1; return { cx: rc.cx - Math.sin(rc.a) * d, cz: rc.cz - Math.cos(rc.a) * d, hw: 0.8, hh: 0.9, a: rc.a }; };
/**
 * 橋旁邊的設施蓋在第 n 個候選位置行不行（2026-12-23 家長試玩意見）。
 * ends：{ from: { x, z, ...島上會擋到的東西 }, to: {…} }，擋到的東西和 checkSpot 一樣（grassR、shape、rects、circles、paths）。
 * 高台底下的樹和粉紅石頭不算擋到：蓋好以後會藏起來（world/islands.js 的 buried）。樓梯口的還在，所以要避開。
 * 回傳 { a, b（島自己的座標）, world, why（'' 可以）, clear: { tree, stone }（會移開幾個） }
 */
export function zipCheck({ line, side, n, ends }, rules) {
  const world = ziplineRects(line, side, n, rules);
  const clear = { tree: 0, stone: 0 };
  const one = (rect, end, dir) => {
    const { x, z, circles = [], paths = [], ...rest } = end;
    const soft = (c) => c.kind === 'tree' || c.kind === 'stone';
    const under = circles.filter((c) => soft(c) && rectHitsCircle(rect, c));
    for (const c of under) clear[c.kind]++;
    // 高台本來就蓋在自己那座橋旁邊：不看這個方向的路
    const why = checkSpot({ rect, ...rest, circles: circles.filter((c) => !soft(c)), paths: paths.filter((p) => p.x * dir.x + p.z * dir.z < 0.999) }, rules);
    if (why) return why;
    const stair = stairSpot(rect);
    if ((rest.rects || []).some((o) => rectsOverlap(stair, o))) return 'building';
    return circles.find((c) => soft(c) && !under.includes(c) && rectHitsCircle(stair, c))?.kind || '';
  };
  const u = line.u;
  const a = toLocal(world.a, ends.from.x, ends.from.z);
  const b = toLocal(world.b, ends.to.x, ends.to.z);
  const whyA = one(a, ends.from, u);
  const whyB = one(b, ends.to, { x: -u.x, z: -u.z });
  return { a, b, world, why: whyA || whyB, clear };
}
/** 橋的這一邊蓋在第幾個候選位置最好：離橋頭近的先；最近的 9 個裡有不用移樹石的就用那個。都不行回傳 0 */
export function bestZipSpot(q, rules) {
  let first = 0;
  for (let n = 1; n <= ZIP_SPOTS.length; n++) {
    const c = zipCheck({ ...q, n }, rules);
    if (!c.why && !c.clear.tree && !c.clear.stone) { if (n <= 9 || !first) return n; }
    if (!c.why && !first) first = n;
    if (first && n >= 9) return first;
  }
  return first;
}

/** 很長的方塊 → 幾個擋路的圓（avatar/walk.js 只認圓） */
export function rectCircles(rc) {
  const long = Math.max(rc.hw, rc.hh);
  const short = Math.min(rc.hw, rc.hh);
  const alongX = rc.hw >= rc.hh;
  const ax = alongX ? { x: Math.cos(rc.a || 0), z: -Math.sin(rc.a || 0) } : { x: Math.sin(rc.a || 0), z: Math.cos(rc.a || 0) };
  const n = Math.max(1, Math.ceil(long / short));
  const r = Math.hypot(short, long / n);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = -long + (long / n) * (2 * i + 1);
    out.push({ x: rc.cx + ax.x * t, z: rc.cz + ax.z * t, r: Math.min(r, short * 1.15) });
  }
  return out;
}
