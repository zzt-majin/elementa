// engine/sea-life.js
// 外海的鯨魚、海豚和大彩虹（2027-01-01 家長 ok）。純計算，不碰畫面、不碰 three.js；數字在 config/world.json 的 seaLife。說明在 docs/鯨魚和海豚.md。
//   createSeaClock  什麼時候出現：只算「真的在島上玩」的時間；兩種不同時出現；潛水時一定先有一次海豚
//   seaSpot         出現在哪裡：離島和橋夠遠、最好在小孩正在看的方向、不被別的島擋住
//   whaleAt         鯨魚這一秒在哪裡（浮出來 → 噴水 → 尾巴翹起來潛下去）
//   dolphinPod／dolphinAt  一群海豚每一隻怎麼跳
//   rainbowAt       彩虹多清楚；canRainbow、canShow：晚上、下雨沒有彩虹，起霧什麼都看不到就先不出來
export const SEA_KINDS = ['dolphin', 'whale'];
const TAU = Math.PI * 2;
const num = (v, d, lo = -Infinity, hi = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const pair = (v, d, lo = 0) => { const a = Array.isArray(v) ? v : d; const x = num(a[0], d[0], lo); return [x, Math.max(x, num(a[1], d[1], lo))]; };
const clamp01 = (k) => Math.min(1, Math.max(0, k));
const ease = (k) => { const c = clamp01(k); return c * c * (3 - 2 * c); };
const between = ([a, b], r) => a + (b - a) * r;
const whole = ([a, b], r) => Math.min(b, a + Math.floor(r * (b - a + 1))); // 每一個數字機會一樣
const words = (v, d) => (Array.isArray(v) ? v.map(String) : d);

export function seaLifeRules(raw = {}) {
  const c = raw || {};
  const w = c.whale || {};
  const d = c.dolphin || {};
  const r = c.rainbow || {};
  const time = num(w.time, 40, 20, 300);
  return {
    on: c.on !== false,
    apart: num(c.apart, 20, 0),
    arrow: num(c.arrowSeconds, 5, 0),
    diveWithin: pair(c.diveWithin, [12, 30]),
    hide: words(c.hideIn, ['fog']),
    watch: { back: num(c.watch?.back, 11, 0), height: num(c.watch?.height, 4, 0), smooth: num(c.watch?.smooth, 3, 0.2) },
    whale: {
      first: num(w.first, 240, 0), gap: pair(w.gap, [600, 900]), time,
      length: num(w.length, 70, 5, 120), dist: pair(w.dist, [160, 220], 20), diveDist: pair(w.diveDist || w.dist, [160, 220], 20),
      clear: num(w.clear, 30, 0), rise: num(w.rise, 7, 1, time / 3), down: num(w.down, 9, 1, time / 3), speed: num(w.speed, 1.2, 0),
      spoutAt: (Array.isArray(w.spoutAt) ? w.spoutAt : [8, 16, 24]).filter((x) => Number.isFinite(x) && x >= 0 && x < time), spoutHeight: num(w.spoutHeight, 40, 1),
      look: num(w.lookUp, 9, -20, 40),
    },
    dolphin: {
      first: num(d.first, 60, 0), gap: pair(d.gap, [180, 300]),
      length: num(d.length, 14, 1, 60), dist: pair(d.dist, [70, 160], 10), diveDist: pair(d.diveDist, [50, 110], 10),
      clear: num(d.clear, 9, 0), count: pair(d.count, [3, 5], 1).map(Math.round), jumps: pair(d.jumps, [2, 3], 1).map(Math.round),
      height: num(d.height, 13, 1), leap: num(d.leap, 24, 1), jumpTime: num(d.jumpTime, 2.5, 0.5), under: num(d.under, 1.6, 0),
      look: num(d.lookUp, 4, -20, 40),
    },
    rainbow: {
      after: num(r.after, 2, 0), fadeIn: num(r.fadeIn, 5, 0.1), stay: num(r.stay, 60, 0), fadeOut: num(r.fadeOut, 10, 0.1), alpha: num(r.alpha, 0.6, 0, 1),
      radius: num(r.radius, 190, 10), width: num(r.width, 26, 1), dist: num(r.dist, 420, 50), skies: words(r.skies, ['sunny', 'cloudy', 'overcast']), notIn: words(r.notIn, ['night']),
    },
  };
}

/** 這種天氣看得到彩虹嗎（sky：{ kind, part }，沒有天氣功能時當晴天） */
export const canRainbow = (sky, rules) => rules.rainbow.skies.includes(sky?.kind || 'sunny') && !rules.rainbow.notIn.includes(sky?.part || 'day');
/** 起霧：外海什麼都看不到，先不出來 */
export const canShow = (sky, rules) => !rules.hide.includes(sky?.kind || 'sunny');

/** 計時。step 每一格叫一次（只有真的在玩的時候才叫），輪到誰就回傳 'dolphin' 或 'whale' */
export function createSeaClock(rules, rand = Math.random) {
  const wait = { dolphin: rules.dolphin.first, whale: rules.whale.first };
  let owed = false; // 這次潛水還欠一次海豚
  let wasDiving = false;
  return {
    step(dt, { diving = false, busy = false } = {}) {
      if (!rules.on) return null;
      if (diving !== wasDiving) {
        wasDiving = diving;
        owed = diving;
        if (diving) wait.dolphin = Math.min(wait.dolphin, between(rules.diveWithin, rand()));
      }
      for (const k of SEA_KINDS) wait[k] = Math.max(0, wait[k] - dt);
      if (busy) return null;
      if (wait.dolphin <= 0) return 'dolphin';
      return wait.whale <= 0 && !owed ? 'whale' : null;
    },
    /** 出來了 */
    started(kind) { if (kind === 'dolphin') owed = false; },
    /** 走了：自己重新等，另一種至少再等 apart 秒 */
    ended(kind) {
      wait[kind] = between(rules[kind].gap, rand());
      const other = kind === 'whale' ? 'dolphin' : 'whale';
      wait[other] = Math.max(wait[other], owed && other === 'dolphin' ? Math.min(3, rules.apart) : rules.apart);
    },
    /** 找不到地方出現：等一下再試 */
    later(kind, sec = 5) { wait[kind] = sec; },
    waits: () => ({ ...wait }),
  };
}

/** 點 p 到線段 a–b 的距離 */
export function segDist(p, a, b) {
  const dx = b.x - a.x; const dz = b.z - a.z;
  const l = dx * dx + dz * dz;
  const k = l > 0 ? clamp01(((p.x - a.x) * dx + (p.z - a.z) * dz) / l) : 0;
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
}
const side = (a, b, c) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
/** 兩條線段最近差多遠（交叉就是 0） */
export function segGap(a, b, c, d) {
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(segDist(a, c, d), segDist(b, c, d), segDist(c, a, b), segDist(d, a, b));
}
const reach = (g) => g.r * (g.shape?.max || 1);
const turn = (a) => { const d = ((a % TAU) + TAU) % TAU; return d > Math.PI ? TAU - d : d; };

/** 從 from 往 bearing 看，會不會被 o（房子、塔）擋住：只管 BIG 以上的、NEAR 公尺以內的 */
const BIG = 1.5;
const NEAR = 50;
function hides(o, from, bearing) {
  if (!(o.r >= BIG)) return false;
  const dx = o.x - from.x; const dz = o.z - from.z;
  const ahead = dx * Math.sin(bearing) + dz * Math.cos(bearing);
  const aside = Math.abs(dx * Math.cos(bearing) - dz * Math.sin(bearing));
  return ahead > 0 && ahead < NEAR && aside < o.r + ahead * 0.15;
}
/** 看過去時鏡頭在小公主後面幾公尺：後面有房子或樹就靠近一點，鏡頭才不會跑到屋頂裡 */
export function watchBack(p, bearing, blocks = [], most = 11) {
  for (let back = most; back > 1; back -= 1) {
    const c = { x: p.x - Math.sin(bearing) * back, z: p.z - Math.cos(bearing) * back };
    if (!blocks.some((o) => segDist(o, c, p) < o.r + (o.r >= BIG ? 1.2 : 1))) return back;
  }
  return 1;
}

/** 游一趟前後各多遠（從中間算） */
export const halfWay = (kind, rules) => {
  if (kind === 'whale') return rules.whale.length / 2 + (rules.whale.time * rules.whale.speed) / 2;
  const d = rules.dolphin;
  return (d.jumps[1] * d.leap + (d.jumps[1] - 1) * d.under * (d.leap / d.jumpTime) * 0.8) / 2;
};

/**
 * 找一個出現的地方。from：小公主；look：第一人稱正在看的方向（弧度，0 往 +z；平常的鏡頭反正看不到那麼遠，就不用管）；islands：[{ cx, cz, r, shape }]；lines：橋 [{ a: {x,z}, b: {x,z} }]；blocks：島上的房子 [{ x, z, r }]
 * 回傳 { x, z, heading（頭往哪裡）, bearing（從小公主看過去的方向）, dist }，找不到回傳 null
 */
export function seaSpot(kind, { from, look = null, islands = [], lines = [], blocks = [], rules, diving = false, rand = Math.random, tries = 320 }) {
  const K = rules[kind];
  const range = diving ? K.diveDist : K.dist;
  const half = halfWay(kind, rules);
  let best = null;
  for (let i = 0; i < tries; i++) {
    const bearing = rand() * TAU;
    const dist = between(range, rand());
    const x = from.x + Math.sin(bearing) * dist;
    const z = from.z + Math.cos(bearing) * dist;
    const s = rand() < 0.5 ? 1 : -1;
    const heading = bearing + s * (Math.PI / 2 + (kind === 'whale' ? 0.44 : 0.12)); // 側面對著小公主，臉稍微轉過來
    const ux = Math.sin(heading) * half; const uz = Math.cos(heading) * half;
    const a = { x: x - ux, z: z - uz }; const b = { x: x + ux, z: z + uz };
    if (islands.some((g) => segDist({ x: g.cx, z: g.cz }, a, b) < reach(g) + K.clear)) continue;
    if (lines.some((l) => segGap(a, b, l.a, l.b) < K.clear)) continue;
    const at = { x, z };
    const blocked = islands.filter((g) => Math.hypot(from.x - g.cx, from.z - g.cz) > reach(g) && segDist({ x: g.cx, z: g.cz }, from, at) < reach(g)).length;
    // 自己這座島：往近的岸邊看比較沒有樹擋住
    const own = islands.find((g) => Math.hypot(from.x - g.cx, from.z - g.cz) <= reach(g));
    const inland = own ? 1 - ((from.x - own.cx) * Math.sin(bearing) + (from.z - own.cz) * Math.cos(bearing)) / reach(own) : 0;
    const hid = blocks.some((o) => hides(o, from, bearing)) ? 5 : 0; // 附近的塔、房子擋在前面
    const score = blocked * 10 + hid + (look === null ? 0 : turn(bearing - look) * 1.5) + inland * 1.5 + (dist - range[0]) / 60 + rand() * 0.6;
    if (!best || score < best.score) best = { x, z, heading, bearing, dist, score };
  }
  if (!best) return null;
  delete best.score;
  return best;
}

/** 鯨魚第 t 秒：along 往前游了多遠（中間是 0）、y 多高、pitch 頭往下是正的 */
export function whaleAt(t, rules) {
  const W = rules.whale;
  const L = W.length;
  const up = ease(t / W.rise);
  const d0 = W.time - W.down;
  const k = clamp01((t - d0) / W.down);
  const calm = clamp01((t - W.rise) / 3) * (1 - clamp01(k * 4));
  const tip = ease(k / 0.55); // 先低頭、尾巴翹起來
  const sink = ease((k - 0.38) / 0.62);
  return {
    along: (t - W.time / 2) * W.speed,
    y: L * (-0.42 + 0.47 * up) + Math.sin(t * 1.1) * 0.5 * calm - L * 0.95 * sink,
    pitch: -0.3 * (1 - ease((t - W.rise * 0.4) / W.rise)) - 0.1 * (1 - tip) + 1.0 * tip,
    tail: Math.sin(t * 1.4) * 0.12,
    up, sink, done: t >= W.time,
  };
}

/** 一群海豚：幾隻、每隻跳幾次、慢多久、排在哪裡 */
export function dolphinPod(rules, rand = Math.random) {
  const D = rules.dolphin;
  const n = whole(D.count, rand());
  return Array.from({ length: n }, (_, i) => ({
    delay: i * 0.55 + rand() * 0.4,
    jumps: whole(D.jumps, rand()),
    side: (i - (n - 1) / 2) * D.length * 0.55 + (rand() - 0.5) * 3,
    back: -i * D.length * 0.35,
    high: 0.82 + rand() * 0.18,
  }));
}
/** 一隻海豚第 t 秒：up 在跳（看得到）、no 第幾跳、k 這一跳到哪裡（0～1）、along、y、pitch（頭往下是正的） */
export function dolphinAt(d, t, rules) {
  const D = rules.dolphin;
  const span = D.jumpTime + D.under;
  const swim = (D.leap / D.jumpTime) * 0.8 * D.under; // 在水裡游的距離
  const tt = t - d.delay;
  const no = Math.floor(tt / span);
  const into = tt - no * span;
  const done = tt >= d.jumps * span - D.under;
  const k = clamp01(into / D.jumpTime);
  const low = -D.length * 0.5; // 從水裡多深開始跳
  const top = D.height * d.high - low;
  const slope = (top * 4 * (1 - 2 * k)) / D.leap;
  return {
    up: tt >= 0 && !done && into < D.jumpTime, done: tt >= 0 && done, no, k,
    along: no * (D.leap + swim) + k * D.leap - halfWay('dolphin', rules) + d.back,
    y: low + top * 4 * k * (1 - k),
    pitch: -Math.atan(slope) * 0.85,
  };
}

/** 彩虹出現後第 t 秒多清楚（0～alpha），t 超過全部時間回傳 -1 */
export function rainbowAt(t, rules) {
  const R = rules.rainbow;
  if (t < 0) return 0;
  const end = R.fadeIn + R.stay;
  if (t >= end + R.fadeOut) return -1;
  return R.alpha * (t < end ? ease(t / R.fadeIn) : 1 - ease((t - end) / R.fadeOut));
}

/** 水花的一滴：出生後 k（0～1）的高度和大小（往上噴再掉下來） */
export const dropAt = (k) => (k <= 0 || k >= 1 ? { h: 0, size: 0 } : { h: 4 * k * (1 - k), size: Math.min(1, k * 8) * (1 - Math.max(0, k - 0.7) / 0.3 * 0.8) });

// ---------- 第一次看到：寫進日記（建設本 kind 'place'，不用改 Apps Script） ----------
export const seaFirstKey = (kind) => 'play-' + kind;
export const isFirstSea = (b) => (b?.kind === 'place' && SEA_KINDS.find((k) => seaFirstKey(k) === b.key)) || '';
export const sawSea = (builds, kind) => (Array.isArray(builds) ? builds : []).some((b) => isFirstSea(b) === kind);
export const firstSeaRecord = ({ id, at, kind }) => ({ id: String(id || ''), at: Math.floor(Number(at)) || Date.now(), kind: 'place', key: seaFirstKey(kind), coins: 0, gems: {} });
