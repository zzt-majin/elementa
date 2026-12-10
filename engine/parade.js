// engine/parade.js
// 蘇打餅乾：寵物排成一直線跟在小公主後面走（2026-12-10 家長定）。純計算，不碰畫面、不含小孩名字。
//
// 吃了蘇打餅乾（販賣機，30 歐巴幣，效果 20 分鐘，一次只能有一種效果）：
//   自己的寵物（狗狗、貓咪，還有收服的海洋寵物會先游到岸邊上岸）隨機排好順序，排成一直線跟在小公主後面走。
//   順序用買的時間當種子，重新整理、換裝置都一樣。
//   小公主停下來（或去玩盪鞦韆、溜滑梯、溜索）時，隊伍原地坐好等她，她一走就繼續跟。
//   這段時間不能搖鈴，丟飛盤寵物也不會去撿。肚子餓（海洋寵物沒力氣）的不排隊。
//
// 隊伍沿著小公主「走過的路」排（像小火車），不是直接站在她正後方，所以轉彎、過橋都跟得上。

const num = (v, def, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** config/toys.json 的 vending.parade → 規則；數字不合理就用預設 */
export function paradeRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  return {
    first: num(r.first, 1.3, 0.3, 10), // 第一隻離小公主幾公尺
    gap: num(r.gap, 1.1, 0.3, 10), // 後面每隻再隔幾公尺
    step: num(r.step, 0.2, 0.05, 2), // 小公主走過的路，每隔幾公尺記一個點
    jump: num(r.jump, 4, 1, 100), // 小公主一下子移動超過幾公尺（溜索、換島）：路重新開始記
    catchUp: num(r.catchUp, 1.15, 1, 5), // 落後時，最快跑到小公主速度的幾倍
    resit: num(r.resit, 0.5, 0.1, 5), // 目標點移動超過幾公尺才重新走過去
    sit: num(r.sit, 0.35, 0.05, 3), // 離自己的位置幾公尺內就坐好
  };
}

/** 照種子把 ids 洗亂（同一個種子每次都一樣） */
export function paradeOrder(ids, seed) {
  const list = [...(Array.isArray(ids) ? ids : [])];
  let a = (Math.floor(Number(seed)) || 1) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * 小公主走過的路。push 每格叫一次（她現在的位置）；behind(dist) 從她現在的位置沿著走過的路往回量 dist 公尺。
 * 路不夠長的時候，從最舊的那一點照原本的方向直直往後延伸（一開始就是她背後）。
 * maxLen：最多記多長（公尺），超過的舊點丟掉。
 */
export function createTrail(rules, maxLen = 40) {
  const R = paradeRules(rules);
  let pts = []; // 舊 → 新
  let cur = null; // 小公主現在的位置
  let back = { x: 0, z: -1 }; // 路不夠長時往哪裡延伸（單位向量）
  function reset(x, z, heading = 0) {
    cur = { x, z };
    pts = [{ x, z }];
    back = { x: -Math.sin(heading), z: -Math.cos(heading) };
  }
  function trim() {
    let len = 0;
    for (let i = pts.length - 1; i > 0; i--) {
      len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (len > maxLen) {
        const a = pts[i];
        const b = pts[i - 1];
        const d = Math.hypot(a.x - b.x, a.z - b.z) || 1;
        back = { x: (b.x - a.x) / d, z: (b.z - a.z) / d };
        pts = pts.slice(i - 1);
        return;
      }
    }
  }
  /** 回傳 true 表示路重新開始了（跳太遠） */
  function push(x, z, heading = 0) {
    if (!cur) { reset(x, z, heading); return true; }
    const last = pts[pts.length - 1];
    if (Math.hypot(x - cur.x, z - cur.z) > R.jump) { reset(x, z, heading); return true; }
    cur = { x, z };
    if (Math.hypot(x - last.x, z - last.z) >= R.step) {
      pts.push({ x, z });
      trim();
    }
    return false;
  }
  /** 沿著路往回 dist 公尺的點：{ x, z, heading（面向小公主那一邊） } */
  function behind(dist) {
    if (!cur) return null;
    let left = Math.max(0, Number(dist) || 0);
    let a = cur;
    for (let i = pts.length - 1; i >= 0; i--) {
      const b = pts[i];
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d > 1e-6) {
        if (d >= left) {
          const k = left / d;
          return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, heading: Math.atan2(a.x - b.x, a.z - b.z) };
        }
        left -= d;
      }
      a = b;
    }
    return { x: a.x + back.x * left, z: a.z + back.z * left, heading: Math.atan2(-back.x, -back.z) };
  }
  return {
    reset,
    push,
    behind,
    get length() { return pts.length; },
  };
}

/** 第 i 隻（從 0 數）離小公主多遠 */
export const paradeDist = (i, rules) => {
  const R = paradeRules(rules);
  return R.first + Math.max(0, i) * R.gap;
};
