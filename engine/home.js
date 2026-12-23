// engine/home.js
// 小木屋和房間家具（2026-12-16 家長決定）。純計算，不碰畫面、不含小孩名字。
//
// 解鎖：不花歐巴幣、寶石、木材、石材，只看「期末考範圍內熟練或精通的關卡佔幾成」（所有科目合起來算，
//   engine/exam.js 的 examProgress 回傳的 rows：[{ subject, total, good }]）。
//   達到一次就永遠解鎖（熟練 14 天沒寫會降級，但已經解鎖的不會再鎖回去）：
//   記在建設本 kind 'item'、key 'home-unlock-<代號>'、coins 0、gems {}（不用改 Apps Script；toys.js 只認 'item-' 開頭當裝備）。
// 門檻在 config/home.json 的 unlocks（share 是比例 0～1），名字在 config/text.json 的 home。
// 一個解鎖代號可以開好幾樣家具（sofa 開沙發和沙發桌）：config/home.json 的 furniture.<家具>.unlock。

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const int = (v, d, min, max) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : d);
const num = (v, d, min, max) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d);
const CODE = /^[a-z0-9]{1,20}$/;

export const UNLOCK_PREFIX = 'home-unlock-';

export const HOME_DEFAULTS = {
  unlocks: [
    { code: 'cabin', share: 0.15 },
    { code: 'desk', share: 0.25 },
    { code: 'bed', share: 0.35 },
    { code: 'sofa', share: 0.5 },
    { code: 'kitchen', share: 0.65 },
    { code: 'bath', share: 0.8 },
  ],
  cabin: { w: 4, h: 4 },
  room: { cell: 1, w: 12, h: 12 },
  furniture: {
    desk: { unlock: 'desk', w: 2, h: 2 },
    bed: { unlock: 'bed', w: 3, h: 4 },
    sofa: { unlock: 'sofa', w: 4, h: 2 },
    coffee: { unlock: 'sofa', w: 2, h: 1 },
    kitchen: { unlock: 'kitchen', w: 4, h: 1 },
    bath: { unlock: 'bath', w: 3, h: 2 },
  },
};

/** config/home.json → 規則；亂填就用預設。unlocks 照 share 由小到大排 */
export function homeRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const D = HOME_DEFAULTS;
  const src = Array.isArray(r.unlocks) && r.unlocks.length ? r.unlocks : D.unlocks;
  const seen = new Set();
  const unlocks = src
    .filter((u) => isObj(u) && CODE.test(String(u.code)) && !seen.has(u.code) && seen.add(u.code))
    .map((u) => ({ code: u.code, share: num(u.share, 1, 0, 1) }))
    .sort((a, b) => a.share - b.share);
  const codes = new Set(unlocks.map((u) => u.code));
  const fsrc = isObj(r.furniture) ? r.furniture : D.furniture;
  const furniture = {};
  for (const [k, f] of Object.entries(fsrc)) {
    if (!CODE.test(k) || !isObj(f) || !codes.has(f.unlock)) continue;
    furniture[k] = { code: k, unlock: f.unlock, w: int(f.w, 1, 1, 8), h: int(f.h, 1, 1, 8) };
  }
  const c = isObj(r.cabin) ? r.cabin : {};
  const room = isObj(r.room) ? r.room : {};
  return {
    unlocks,
    cabin: { w: int(c.w, D.cabin.w, 1, 10), h: int(c.h, D.cabin.h, 1, 10) },
    room: { cell: num(room.cell, D.room.cell, 0.25, 4), w: int(room.w, D.room.w, 2, 30), h: int(room.h, D.room.h, 2, 30), cam: { distance: num(room.cam?.distance, 10.5, 4, 30), height: num(room.cam?.height, 8, 2, 30) }, lookCam: { distance: num(room.lookCam?.distance, 12, 4, 40), height: num(room.lookCam?.height, 11, 2, 40), z: num(room.lookCam?.z, 2, -10, 10) } },
    furniture,
  };
}

/** 期末考範圍合起來：{ good: 熟練＋精通幾關, total: 範圍內共幾關, share: 比例 } */
export function homeShare(rows = []) {
  let good = 0;
  let total = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    const t = Math.max(0, Math.floor(Number(r?.total) || 0));
    total += t;
    good += Math.min(t, Math.max(0, Math.floor(Number(r?.good) || 0)));
  }
  return { good, total, share: total ? good / total : 0 };
}

/** 要熟練幾關才到比例 share（範圍有 total 關），還差幾關 */
export function needFor(share, { good = 0, total = 0 } = {}) {
  if (!total) return Infinity;
  return Math.max(0, Math.ceil(share * total - 1e-9) - good);
}

/** 已經解鎖的代號（建設本裡的 home-unlock-*） */
export function unlockedCodes(builds = []) {
  const out = new Set();
  for (const b of Array.isArray(builds) ? builds : []) {
    if (b && b.kind === 'item' && typeof b.key === 'string' && b.key.startsWith(UNLOCK_PREFIX)) out.add(b.key.slice(UNLOCK_PREFIX.length));
  }
  return out;
}

/** 現在達到、但還沒記進建設本的解鎖代號（照門檻由小到大） */
export function newUnlocks(rows, builds, rules = homeRules()) {
  const s = homeShare(rows);
  const have = unlockedCodes(builds);
  if (!s.total) return [];
  return rules.unlocks.filter((u) => !have.has(u.code) && needFor(u.share, s) === 0).map((u) => u.code);
}

/** 建設本的一筆解鎖紀錄 */
export function unlockRecord({ code, at = Date.now(), id } = {}) {
  if (!CODE.test(String(code))) return null;
  return { id: id || 'home-' + code + '-' + Math.floor(at).toString(36), at, kind: 'item', key: UNLOCK_PREFIX + code, coins: 0, gems: {} };
}

/** 下一個目標：{ code, share, need: 還差幾關 }；全部解鎖了回傳 null */
export function nextGoal(rows, builds, rules = homeRules()) {
  const s = homeShare(rows);
  const have = unlockedCodes(builds);
  const u = rules.unlocks.find((x) => !have.has(x.code));
  if (!u) return null;
  return { code: u.code, share: u.share, need: needFor(u.share, s) };
}

/** 每一個解鎖的狀態（魔杖選單、倒數卡用）：[{ code, share, open, need }] */
export function unlockList(rows, builds, rules = homeRules()) {
  const s = homeShare(rows);
  const have = unlockedCodes(builds);
  return rules.unlocks.map((u) => ({ code: u.code, share: u.share, open: have.has(u.code), need: have.has(u.code) ? 0 : needFor(u.share, s) }));
}

/** 這樣家具能不能放（它的解鎖代號開了沒）；小木屋要先開 cabin */
export function furnitureOpen(code, builds, rules = homeRules()) {
  const f = rules.furniture[code];
  const have = unlockedCodes(builds);
  return !!f && have.has('cabin') && have.has(f.unlock);
}

// ---------- 小木屋（島上，用魔杖蓋）和房間裡的家具（2026-12-16 第 2 段） ----------
// 小木屋：engine/craft.js 的 cabin（key 'craft-cabin-<島>-<編號>'，不花材料），每人 1 間，用「調整位置」移動、旋轉。
// 家具：建設本 kind 'craft'、key 'craft-<家具>-room-<編號>'、gems { x: ci+1000, z: cj+1000, r: 轉幾次+1 }（沒有 wood、stone，所以不扣材料）；
//   在房間裡搬動：kind 'place'、key 'place-<家具>-room-<編號>--<編號>'（和島上一樣，用最晚的那一筆）。每樣家具 1 個。
// 2026-12-23 房間從 8×8 變成 12×12 格：新紀錄的 r 寫 5～8（轉幾次+5），舊紀錄是 1～4。讀到舊紀錄時，本來靠著牆的家具跟著牆往外移（grown），
//   不會突然站在房間中間；本來沒靠牆的留在原地。舊家具不會疊在一起，也不會擋到門口（tests/home.test.mjs 有檢查）。
// 2026-12-23 v5.41.0 床、沙發、廚房變大（小公主要在上面玩）：新紀錄的 r 寫 9～12。更早的紀錄自動變大：靠牆的還是靠牆，
//   碰到別的家具、擋到門就挪到最近的空位（enlarge）。只看舊紀錄算，算出來的位置不會因為之後搬了別的家具又跳來跳去。
// 房間的座標：房間中心是原點，x 往東、z 往南；門在南邊牆（+z）的中間。一格 room.cell 公尺、共 room.w×room.h 格，
//   位置記左上角那一格 (ci, cj)，ci 從 -room.w/2 到 room.w/2 - 1。
const OFF = 1000;
const FURN_KEY = /^craft-([a-z0-9]{1,20})-room-([a-z0-9]{1,14})$/;
const PLACE_KEY = /^place-([a-z0-9]{1,20})-room-([a-z0-9]{1,14})--([a-z0-9]{1,14})$/;
const posOf = (g) => {
  const x = Math.floor(Number(g?.x));
  const z = Math.floor(Number(g?.z));
  const r = Math.floor(Number(g?.r));
  if (!(x > 0) || !(z > 0) || !(r >= 1 && r <= 12)) return null;
  return { ci: x - OFF, cj: z - OFF, r: (r - 1) % 4, gen: Math.ceil(r / 4) }; // gen：1 是 8×8 房間、2 是 12×12 房間、3 是家具變大以後
};
const posGems = (ci, cj, r) => ({ x: Math.round(ci) + OFF, z: Math.round(cj) + OFF, r: ((((Math.round(r) || 0) % 4) + 4) % 4) + 9 });
const cleanSeq = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);

/** 已經蓋了小木屋沒（建設本裡有 craft-cabin-*） */
export function hasCabin(builds = []) {
  return (Array.isArray(builds) ? builds : []).some((b) => b?.kind === 'craft' && typeof b.key === 'string' && /^craft-cabin-[a-z0-9]+-[a-z0-9]+$/.test(b.key));
}

/** 放一樣家具：建設本的一筆。不合格回傳 null */
export function furnitureRecord({ id, at, code, ci, cj, r = 0, seq, rules = homeRules() } = {}) {
  const seqS = cleanSeq(seq);
  if (!rules.furniture[code] || !seqS || !Number.isFinite(ci) || !Number.isFinite(cj)) return null;
  return { id, at, kind: 'craft', key: 'craft-' + code + '-room-' + seqS, coins: 0, gems: posGems(ci, cj, r) };
}
/** 在房間裡搬動一樣家具（target：'desk-room-xxxx'） */
export function furniturePlaceRecord({ id, at, target, ci, cj, r = 0, seq } = {}) {
  const seqS = cleanSeq(seq);
  const key = 'place-' + String(target || '') + '--' + seqS;
  if (!seqS || !PLACE_KEY.test(key) || key.length > 60) return null;
  return { id, at, kind: 'place', key, coins: 0, gems: posGems(ci, cj, r) };
}

const OLD_ROOM = { w: 8, h: 8 };
/** v5.41.0 以前的大小（沒寫的沒有變） */
const OLD_SIZE = { bed: { w: 2, h: 3 }, sofa: { w: 3, h: 1 }, kitchen: { w: 3, h: 1 } };
const turned = (f, r) => (r % 2 ? { w: f.h, h: f.w } : { w: f.w, h: f.h });
const oldDims = (code, r, rules) => turned(OLD_SIZE[code] || rules.furniture[code], r);
/** 舊房間（8×8）的一個位置 → 12×12 的房間：靠哪一面牆就跟著那面牆往外移（還是原本的大小） */
function grown(code, p, rules) {
  if (p.gen > 1) return { ci: p.ci, cj: p.cj, r: p.r };
  const d = oldDims(code, p.r, rules);
  const move = (c, size, was, now) => {
    const out = Math.max(0, Math.floor((now - was) / 2));
    return c <= -was / 2 ? c - out : c + size >= was / 2 ? c + out : c;
  };
  return { ci: move(p.ci, d.w, OLD_ROOM.w, rules.room.w), cj: move(p.cj, d.h, OLD_ROOM.h, rules.room.h), r: p.r };
}
const cellRect = (ci, cj, d, c) => ({ x0: ci * c, z0: cj * c, x1: (ci + d.w) * c, z1: (cj + d.h) * c });
/** 家具正面前面那一排（1 格深）：要空著才走得到 */
function frontRect(code, ci, cj, r, rules) {
  const d = furnDims(code, r, rules);
  const c = rules.room.cell;
  const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][((r % 4) + 4) % 4];
  if (dz) return cellRect(ci, dz > 0 ? cj + d.h : cj - 1, { w: d.w, h: 1 }, c);
  return cellRect(dx > 0 ? ci + d.w : ci - 1, cj, { w: 1, h: d.h }, c);
}
/**
 * 舊大小的家具（list：[{ code, target, ci, cj, r }]）→ 新大小的位置。書桌、浴室不動；床、沙發、廚房變大、靠牆的還是靠牆，
 * 放不下才挪到最近的空位；沙發桌最小，碰到了就讓開。真的塞不下就全部重新排，家具不會不見。
 */
function enlarge(list, rules) {
  const c = rules.room.cell;
  const W = rules.room.w / 2;
  const H = rules.room.h / 2;
  const grow = ['bed', 'sofa', 'kitchen'].filter((k) => rules.furniture[k]);
  const settled = list.filter((f) => !grow.includes(f.code) && f.code !== 'coffee').map((f) => ({ ...f }));
  const todo = [...grow, 'coffee'].map((k) => list.find((f) => f.code === k)).filter(Boolean);
  const entry = { x0: -1.5 * c, z0: (H - 3) * c, x1: 1.5 * c, z1: H * c }; // 一進門站的地方
  const inRoomRect = (q) => q.x0 >= -W * c - 1e-9 && q.x1 <= W * c + 1e-9 && q.z0 >= -H * c - 1e-9 && q.z1 <= H * c + 1e-9;
  const rectOf = (f) => furnRect(f.code, f.ci, f.cj, f.r, rules);
  for (let i = 0; i < todo.length; i++) {
    const f = todo[i];
    const o = oldDims(f.code, f.r, rules);
    const later = todo.slice(i + 1).map((q) => ({ hard: q.code !== 'coffee', rect: cellRect(q.ci, q.cj, oldDims(q.code, q.r, rules), c) }));
    const wall = { w: f.ci <= -W, e: f.ci + o.w >= W, n: f.cj <= -H, s: f.cj + o.h >= H };
    const mid = { x: f.ci + o.w / 2, z: f.cj + o.h / 2 };
    const wasIn = hit(cellRect(f.ci, f.cj, o, c), entry);
    let best = null;
    for (let turn = 0; turn < 4; turn++) {
      const r = (f.r + turn) % 4;
      const d = furnDims(f.code, r, rules);
      for (let cj = -H; cj <= H - d.h; cj++) for (let ci = -W; ci <= W - d.w; ci++) {
        let cost = Math.hypot(ci + d.w / 2 - mid.x, cj + d.h / 2 - mid.z) + (turn ? 6 : 0);
        if (wall.w && ci > -W) cost += 3;
        if (wall.e && ci + d.w < W) cost += 3;
        if (wall.n && cj > -H) cost += 3;
        if (wall.s && cj + d.h < H) cost += 3;
        if (best && cost >= best.cost) continue;
        const spot = { code: f.code, ci, cj, r };
        if (roomSpot({ ...spot, others: settled }, rules)) continue;
        const rc = rectOf(spot);
        const front = frontRect(f.code, ci, cj, r, rules);
        if (!wasIn && hit(rc, entry)) cost += 5;
        for (const q of later) if (hit(rc, q.rect)) cost += q.hard ? 4 : 1;
        if (f.code !== 'coffee' && (!inRoomRect(front) || settled.some((q) => hit(front, rectOf(q))))) cost += 4;
        for (const q of settled) if (f.code !== 'coffee' && q.code !== 'coffee' && hit(rc, frontRect(q.code, q.ci, q.cj, q.r, rules))) cost += 3;
        if (!best || cost < best.cost) best = { cost, spot };
      }
    }
    if (!best) return repack(list, rules);
    settled.push({ ...f, ...best.spot });
  }
  return settled;
}
/** 從北邊的牆開始一樣一樣排好（最大的先放） */
function repack(list, rules) {
  const size = (f) => rules.furniture[f.code].w * rules.furniture[f.code].h;
  const out = [];
  for (const f of [...list].sort((a, b) => size(b) - size(a))) out.push({ ...f, ...(firstFreeSpot(f.code, out, rules) || {}) });
  return out;
}

/** 房間裡的家具擺在哪裡：[{ code, target, ci, cj, r }]（每樣只算最早放的那一個，搬過的用最晚的位置） */
export function roomLayout(builds = [], rules = homeRules()) {
  const first = new Map();
  const latest = new Map(); // 最晚搬到哪裡
  const before = new Map(); // 家具變大以前，最晚搬到哪裡
  const newer = (pos, b, old) => !old || b.at > old.at || (b.at === old.at && String(b.id) > String(old.id));
  for (const b of Array.isArray(builds) ? builds : []) {
    if (!b || typeof b.key !== 'string') continue;
    let m;
    if (b.kind === 'craft' && (m = FURN_KEY.exec(b.key)) && rules.furniture[m[1]]) {
      const pos = posOf(b.gems);
      const old = first.get(m[1]);
      if (pos && (!old || b.at < old.at)) first.set(m[1], { code: m[1], target: m[1] + '-room-' + m[2], ...pos, at: b.at });
    } else if (b.kind === 'place' && (m = PLACE_KEY.exec(b.key))) {
      const pos = posOf(b.gems);
      const t = m[1] + '-room-' + m[2];
      if (!pos) continue;
      if (newer(pos, b, latest.get(t))) latest.set(t, { ...pos, at: b.at, id: b.id });
      if (pos.gen < 3 && newer(pos, b, before.get(t))) before.set(t, { ...pos, at: b.at, id: b.id });
    }
  }
  const codes = Object.keys(rules.furniture).filter((code) => first.has(code));
  // 以前的樣子（只看舊紀錄）→ 變大。算出來的結果固定，之後搬別的家具不會影響
  const olds = codes.map((code) => first.get(code)).filter((f) => f.gen < 3)
    .map((f) => ({ code: f.code, target: f.target, ...grown(f.code, before.get(f.target) || f, rules) }));
  const now = new Map((olds.length ? enlarge(olds, rules) : []).map((f) => [f.code, f]));
  return codes.map((code) => {
    const f = first.get(code);
    const p = latest.get(f.target) || f;
    const q = p.gen === 3 ? p : now.get(code);
    return { code, target: f.target, ci: q.ci, cj: q.cj, r: q.r };
  });
}

/** 轉 r 次（90 度）之後佔幾格 */
export function furnDims(code, r, rules = homeRules()) {
  const f = rules.furniture[code] || { w: 1, h: 1 };
  return (((r % 4) + 4) % 4) % 2 ? { w: f.h, h: f.w } : { w: f.w, h: f.h };
}
/** 家具佔的那一塊（房間座標）：{ x0, z0, x1, z1, cx, cz } */
export function furnRect(code, ci, cj, r, rules = homeRules()) {
  const d = furnDims(code, r, rules);
  const c = rules.room.cell;
  return { x0: ci * c, z0: cj * c, x1: (ci + d.w) * c, z1: (cj + d.h) * c, cx: (ci + d.w / 2) * c, cz: (cj + d.h / 2) * c };
}
/** 門口前面要空著的那一塊（門寬 2 格、往裡面 1 格） */
export function doorZone(rules = homeRules()) {
  const c = rules.room.cell;
  const H = (rules.room.h * c) / 2;
  return { x0: -1 * c, z0: H - 1 * c, x1: 1 * c, z1: H };
}
const hit = (a, b) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.z0 < b.z1 - 1e-9 && b.z0 < a.z1 - 1e-9;
/** 想把 code 放在 (x, z) 附近：左上角那一格 */
export function furnCellNear(code, x, z, r, rules = homeRules()) {
  const d = furnDims(code, r, rules);
  const c = rules.room.cell;
  return { ci: Math.round(x / c - d.w / 2), cj: Math.round(z / c - d.h / 2) };
}
/**
 * 家具能不能放：'' 可以，或原因 'wall' 超出房間、'door' 擋到門口、'furniture' 疊到別的家具、'princess' 小公主站在那裡
 * others：[{ code, ci, cj, r }]（別的家具）；princess：{ x, z, r } 可以不寫
 */
export function roomSpot({ code, ci, cj, r = 0, others = [], princess = null }, rules = homeRules()) {
  if (!rules.furniture[code]) return 'wall';
  const rc = furnRect(code, ci, cj, r, rules);
  const W = (rules.room.w * rules.room.cell) / 2;
  const H = (rules.room.h * rules.room.cell) / 2;
  if (rc.x0 < -W - 1e-9 || rc.x1 > W + 1e-9 || rc.z0 < -H - 1e-9 || rc.z1 > H + 1e-9) return 'wall';
  if (hit(rc, doorZone(rules))) return 'door';
  for (const o of others) if (o && o.code !== code && rules.furniture[o.code] && hit(rc, furnRect(o.code, o.ci, o.cj, o.r, rules))) return 'furniture';
  if (princess) {
    const qx = Math.max(rc.x0, Math.min(rc.x1, princess.x));
    const qz = Math.max(rc.z0, Math.min(rc.z1, princess.z));
    if (Math.hypot(princess.x - qx, princess.z - qz) < (Number(princess.r) || 0.35)) return 'princess';
  }
  return '';
}
/** 房間裡第一個放得下的位置（從靠北邊牆開始找）；放不下回傳 null */
export function firstFreeSpot(code, others = [], rules = homeRules(), princess = null) {
  const W = rules.room.w / 2;
  const H = rules.room.h / 2;
  for (const r of [0, 1]) {
    const d = furnDims(code, r, rules);
    for (let cj = -H; cj <= H - d.h; cj++) for (let ci = -W; ci <= W - d.w; ci++) {
      if (!roomSpot({ code, ci, cj, r, others, princess }, rules)) return { ci, cj, r };
    }
  }
  return null;
}
