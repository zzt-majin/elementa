// engine/cloudrun.js
// 雲端快跑（跑酷，2026-12-28 家長 ok，v5.69.0）：跑道怎麼排、跳和滑、撞到、道具、歐巴幣、每個週末幾局。
// 純計算，不碰 DOM、不碰 three.js。畫面在 games/cloud-run/，數字在 config/gameworld.json 的 cloudRun。
// 座標：d 是跑了幾公尺；lane 是第幾條路（0 左、1 中、2 右）；y 是離地多高。
// 紀錄：kind 'place'，key 'gw-cr-YYYYMMDD-<局次>-<難度>-m<公尺>-s<星星>'，coins 是得到幾枚（免費玩，不會扣）。
import { createRng } from './rng.js';
import { effectiveBuilds } from './build.js';

export const RUN_PREFIX = 'gw-cr-';
export const RUN_LEVELS = ['easy', 'medium', 'hard'];
export const LANES = 3;
export const SLICE = 3; // 跑道一格 3 公尺，斷掉的路照格子斷
export const OBSTACLES = ['book', 'gate', 'pencil']; // 書堆（跳）、彩帶門（滑）、大鉛筆（換邊）

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, def, min, max) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n >= min && n <= max ? n : def; };
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const LEVEL_DEFAULTS = {
  easy: { goal: 600, speed: [7, 10], beat: [1.7, 2.3], full: [0, 0], double: 0.15 },
  medium: { goal: 800, speed: [8, 14], beat: [1.15, 1.6], full: [0.1, 0.25], double: 0.5 },
  hard: { goal: 1000, speed: [10, 18], beat: [0.95, 1.3], full: [0.3, 0.5], double: 0.75 },
};

/** 整理 config/gameworld.json 的 cloudRun */
export function cloudRunRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const levels = {};
  for (const k of RUN_LEVELS) {
    const s = isObj(r.levels?.[k]) ? r.levels[k] : {};
    const d = LEVEL_DEFAULTS[k];
    const pair = (v, def, lo, hi) => (Array.isArray(v) && v.length === 2 ? [num(v[0], def[0], lo, hi), num(v[1], def[1], lo, hi)] : [...def]);
    const speed = pair(s.speed, d.speed, 3, 30);
    const beat = pair(s.beat, d.beat, 0.9, 6); // 太近會來不及跳完再滑
    levels[k] = {
      key: k,
      goal: Math.round(num(s.goal, d.goal, 200, 5000)),
      speed: [speed[0], Math.max(speed[0], speed[1])],
      beat: [beat[0], Math.max(beat[0], beat[1])],
      full: pair(s.full, d.full, 0, 1),
      double: num(s.double, d.double, 0, 1),
      desc: typeof s.desc === 'string' ? s.desc : '',
    };
  }
  return {
    from: DAY.test(r.from) ? r.from : '',
    weekendMax: Math.round(num(r.weekendMax, 5, 0, 100)),
    perMeters: num(r.perMeters, 100, 1, 10000),
    practice: num(r.practice, 60, 0, 200),
    revives: Math.round(num(r.revives, 1, 0, 9)),
    safe: num(r.safe, 2, 0.5, 10),
    magnet: num(r.magnet, 8, 1, 60),
    itemEvery: num(r.itemEvery, 150, 40, 5000),
    levels,
  };
}

// ---------- 動作的數字（秒、公尺）。測試會檢查每一條路都過得去，改了要重跑 ----------
export const MOVE = Object.freeze({
  jump: 0.78, // 跳起來到落地
  high: 1.55, // 跳多高
  slide: 0.75, // 滑多久
  lane: 0.17, // 換一條路多久
  drop: 0.12, // 空中按「滑」：多久落地
  hold: 0.28, // 早一點點按也算（落地馬上做）
  clear: 0.5, // 離地多高就跳得過書堆（故意寬一點）
  depth: { book: 0.5, gate: 0.35, pencil: 0.4 }, // 障礙前後多厚（一半）
  side: 0.56, // 差幾條路以內算撞到
  edge: 0.4, // 斷掉的路邊邊多給一點
});

/** 跑到 d 公尺時每秒跑多快：練習的時候不加速 */
export function speedAt(d, level, practice = 0) {
  const k = Math.max(0, Math.min(1, (d - practice) / Math.max(1, level.goal - practice)));
  return level.speed[0] + (level.speed[1] - level.speed[0]) * k;
}
/** 斷掉的路斷幾公尺：跑得慢只斷 1 格，才跳得過去 */
export const gapLength = (v) => (v >= 12 ? SLICE * 2 : SLICE);

/** 一排障礙要做什麼動作才過得去；'' 是不用做，null 是過不去 */
export function needOf(row, lane) {
  if (row.gap) return 'jump';
  const c = row.cells[lane];
  return c === 'pencil' ? null : c === 'book' ? 'jump' : c === 'gate' ? 'slide' : '';
}

/**
 * 排出一整條跑道：{ goal, rows, stars, items, safe }
 * rows：[{ d, cells: ['', 'book', 'gate'], gap: 0 | 公尺, practice }]；gap 是從 d 開始斷
 * stars：[{ d, lane, y }]；items：[{ d, lane, kind: 'bubble' | 'magnet' }]
 * safe：每一排走哪一條路過得去（電腦排的時候先決定這條，再放障礙，所以一定有路；測試也用它）
 */
export function buildCourse(levelKey, seed, rules = cloudRunRules({})) {
  const L = rules.levels[levelKey] || rules.levels.easy;
  const rng = createRng(seed);
  const rnd = () => rng.next();
  const between = ([a, b]) => a + (b - a) * rnd();
  const rows = [];
  const safe = [];
  const stars = [];
  const items = [];
  const P = rules.practice;
  let lane = 1;
  if (P >= 40) {
    // 練習：跳、滑、換邊各一次
    rows.push({ d: P * 0.4, cells: ['book', 'book', 'book'], gap: 0, practice: true });
    rows.push({ d: P * 0.68, cells: ['gate', 'gate', 'gate'], gap: 0, practice: true });
    rows.push({ d: P * 0.96, cells: ['', 'pencil', 'pencil'], gap: 0, practice: true });
    safe.push(1, 1, 0);
    lane = 0;
  }
  let d = P;
  let last = 'pencil';
  let gaps = 0;
  const end = L.goal - 14;
  for (;;) {
    const v = speedAt(d, L, P);
    d += v * between(L.beat);
    if (d > end) break;
    const k = (d - P) / Math.max(1, L.goal - P);
    const cells = ['', '', ''];
    if (d > P + 60 && last !== 'gap' && gaps < 2 && rnd() < 0.16) {
      const at = Math.ceil(d / SLICE) * SLICE;
      rows.push({ d: at, cells, gap: gapLength(speedAt(at, L, P)), practice: false });
      safe.push(lane);
      last = 'gap';
      gaps += 1;
      d = at + rows[rows.length - 1].gap;
      continue;
    }
    gaps = 0;
    const from = lane;
    const step = [-1, 0, 1].filter((x) => lane + x >= 0 && lane + x < LANES);
    lane += step[Math.floor(rnd() * step.length)];
    const full = rnd() < L.full[0] + (L.full[1] - L.full[0]) * k; // 三條路都有東西：一定要跳或滑
    const pick = () => OBSTACLES[Math.floor(rnd() * 3)];
    const act = () => (rnd() < 0.5 ? 'book' : 'gate');
    if (full) { cells[lane] = act(); for (let i = 0; i < LANES; i++) if (i !== lane) cells[i] = pick(); }
    else {
      const others = [0, 1, 2].filter((i) => i !== lane);
      const front = others.includes(from) ? from : others[Math.floor(rnd() * others.length)]; // 小公主站的這條先放，不然不用動
      cells[front] = pick();
      if (rnd() < L.double) cells[others.find((i) => i !== front)] = pick();
    }
    rows.push({ d, cells, gap: 0, practice: false });
    safe.push(lane);
    last = 'row';
  }
  // 星星：兩排中間沿著過得去的路放一串；要跳的地方排成彎彎的
  rows.forEach((row, i) => {
    if (row.practice) return;
    const need = needOf(row, safe[i]);
    const v = speedAt(row.d, L, P);
    if (need === 'jump') {
      const mid = row.gap ? row.d + row.gap / 2 : row.d;
      const span = v * MOVE.jump * 0.72;
      for (let n = 0; n < 5; n++) stars.push({ d: mid + (n / 4 - 0.5) * span, lane: safe[i], y: 0.8 + Math.sin(n / 4 * Math.PI) * 1.05 });
    }
    const next = rows[i + 1];
    const a = row.d + (row.gap || 0) + v * 0.45;
    const b = (next ? next.d : L.goal) - v * 0.42;
    const to = next ? safe[i + 1] : safe[i];
    const n = Math.min(6, Math.floor((b - a) / 1.7));
    if (n >= 2 && rnd() < 0.75) for (let q = 0; q < n; q++) stars.push({ d: a + q * 1.7, lane: to, y: 0.8 });
  });
  // 道具：泡泡、磁鐵輪流，放在過得去的路上
  let kind = rnd() < 0.5 ? 0 : 1;
  for (let at = P + rules.itemEvery * 0.6; at < L.goal - 40; at += rules.itemEvery) {
    const i = rows.findIndex((r) => r.d > at);
    if (i < 1) continue;
    const a = rows[i - 1].d + (rows[i - 1].gap || 0);
    items.push({ d: a + (rows[i].d - a) * 0.62, lane: safe[i], kind: ['bubble', 'magnet'][kind] });
    kind = 1 - kind;
  }
  stars.sort((p, q) => p.d - q.d);
  const free = stars.filter((s) => s.d < L.goal - 2 && !items.some((t) => t.lane === s.lane && Math.abs(t.d - s.d) < 1.3));
  return { level: L.key, goal: L.goal, rows, stars: free, items, safe, practice: P };
}

/** 這一格（第 i 格）有沒有路 */
export const sliceOpen = (course, i) => !course.rows.some((r) => r.gap && i * SLICE >= r.d - 0.01 && i * SLICE < r.d + r.gap - 0.01);

/** 開始一局 */
export function createRun(levelKey, seed, rules = cloudRunRules({})) {
  const course = buildCourse(levelKey, seed, rules);
  return {
    rules, course, level: rules.levels[course.level],
    mode: 'run', // 'run' 跑、'hit' 撞到（等答題）、'done' 跑到終點
    d: 0, lane: 1, x: 1, y: 0, jump: -1, slide: -1, drop: -1, want: '', wantT: 0,
    stars: 0, got: new Set(), took: new Set(), done: new Set(),
    bubble: false, magnet: 0, safe: 0, revives: rules.revives, cause: '', row: -1, t: 0,
  };
}

/** 按鍵：'left' | 'right' | 'jump' | 'slide'。回傳發生的事 */
export function press(run, key) {
  if (run.mode !== 'run') return [];
  if (key === 'left' || key === 'right') {
    const to = run.lane + (key === 'left' ? -1 : 1);
    if (to < 0 || to >= LANES) return [];
    run.lane = to;
    return [{ type: 'lane' }];
  }
  if (key !== 'jump' && key !== 'slide') return [];
  if (run.jump >= 0) {
    if (key === 'slide' && run.drop < 0) run.drop = run.y; // 空中往下滑：馬上落地接著滑
    run.want = key; run.wantT = key === 'slide' ? 1 : MOVE.hold;
    return [];
  }
  return begin(run, key);
}
function begin(run, key) {
  run.want = '';
  if (key === 'jump') { run.jump = 0; run.slide = -1; run.drop = -1; return [{ type: 'jump' }]; }
  run.slide = 0;
  return [{ type: 'slide' }];
}

const inRow = (row, d, kind) => Math.abs(d - row.d) < MOVE.depth[kind];

/** 往前走 dt 秒。回傳發生的事：star、item、jump、slide、land、stumble（練習撞到）、pop（泡泡破掉）、hit、goal */
export function stepRun(run, dt) {
  const ev = [];
  let left = Math.max(0, Math.min(0.25, Number(dt) || 0));
  while (left > 1e-9 && run.mode === 'run') {
    const h = Math.min(left, 1 / 90);
    left -= h;
    tick(run, h, ev);
  }
  return ev;
}
function tick(run, h, ev) {
  const { course, level, rules } = run;
  run.t += h;
  const v = speedAt(run.d, level, rules.practice);
  run.d += v * h;
  const dx = run.lane - run.x;
  run.x += Math.sign(dx) * Math.min(Math.abs(dx), h / MOVE.lane);
  if (run.safe > 0) run.safe = Math.max(0, run.safe - h);
  if (run.magnet > 0) run.magnet = Math.max(0, run.magnet - h);
  // 跳
  if (run.jump >= 0) {
    if (run.drop >= 0) run.y = Math.max(0, run.y - (run.drop / MOVE.drop) * h);
    else {
      run.jump += h;
      const u = Math.min(1, run.jump / MOVE.jump);
      run.y = 4 * MOVE.high * u * (1 - u);
    }
    if (run.jump >= MOVE.jump || (run.drop >= 0 && run.y <= 0)) { run.jump = -1; run.drop = -1; run.y = 0; ev.push({ type: 'land' }); }
  }
  if (run.slide >= 0) { run.slide += h; if (run.slide >= MOVE.slide) run.slide = -1; }
  if (run.want) {
    run.wantT -= h;
    if (run.jump < 0) ev.push(...begin(run, run.want));
    else if (run.wantT <= 0) run.want = '';
  }
  // 星星、道具
  const reach = run.magnet > 0 ? { d: 5, x: 3, y: 9 } : { d: 0.75, x: 0.5, y: 1.25 };
  course.stars.forEach((s, i) => {
    if (s.d < run.d - 6 || s.d > run.d + 6 || run.got.has(i)) return;
    const ahead = s.d - run.d;
    if (ahead < reach.d && ahead > -0.9 && Math.abs(s.lane - run.x) < reach.x && Math.abs(s.y - 0.8 - run.y) < reach.y) { run.got.add(i); run.stars += 1; ev.push({ type: 'star', i }); }
  });
  course.items.forEach((s, i) => {
    if (run.took.has(i) || Math.abs(s.d - run.d) > 0.9 || Math.abs(s.lane - run.x) > 0.55) return;
    run.took.add(i);
    if (s.kind === 'bubble') run.bubble = true; else run.magnet = rules.magnet;
    ev.push({ type: 'item', kind: s.kind, i });
  });
  // 障礙
  for (let i = 0; i < course.rows.length; i++) {
    const row = course.rows[i];
    if (row.d > run.d + 2) break;
    if (row.d + (row.gap || 0) < run.d - 2 || run.done.has(i)) continue;
    let hit = '';
    if (row.gap) {
      const inside = run.d > row.d + MOVE.edge && run.d < row.d + row.gap - MOVE.edge;
      if (inside && run.y <= 0.02) hit = 'gap';
    } else {
      row.cells.forEach((c, k) => {
        if (!c || hit || Math.abs(k - run.x) >= MOVE.side || !inRow(row, run.d, c)) return;
        if (c === 'book' ? run.y < MOVE.clear : c === 'gate' ? run.slide < 0 : true) hit = c;
      });
    }
    if (!hit) continue;
    run.done.add(i);
    if (run.safe > 0) continue;
    if (row.practice) { ev.push({ type: 'stumble', cause: hit, row: i }); continue; }
    if (run.bubble) { run.bubble = false; run.safe = Math.max(run.safe, rules.safe / 2); ev.push({ type: 'pop', cause: hit, row: i }); continue; }
    run.mode = 'hit';
    run.cause = hit;
    run.row = i;
    ev.push({ type: 'hit', cause: hit, row: i });
    return;
  }
  if (run.d >= course.goal) { run.d = course.goal; run.mode = 'done'; run.y = 0; run.jump = -1; run.slide = -1; ev.push({ type: 'goal' }); }
}

/** 答對了：站到障礙後面接著跑，前面幾秒有泡泡保護 */
export function reviveRun(run) {
  if (run.mode !== 'hit' || run.revives <= 0) return false;
  const row = run.course.rows[run.row];
  run.revives -= 1;
  run.d = Math.max(run.d, row.d + (row.gap || 0) + 0.8);
  run.y = 0; run.jump = -1; run.slide = -1; run.drop = -1; run.want = '';
  run.x = run.lane;
  run.safe = run.rules.safe;
  run.cause = '';
  run.mode = 'run';
  return true;
}

/** 現在練習到哪一步：'jump' | 'slide' | 'lane' | ''（畫面上的提示） */
export function practiceTip(run) {
  const i = run.course.rows.findIndex((r) => r.d > run.d);
  const row = run.course.rows[i];
  if (!row?.practice || run.mode !== 'run' || row.d - run.d > 24) return '';
  const need = needOf(row, run.lane);
  return need === null ? 'lane' : need;
}

export const metersOf = (run) => Math.floor(Math.max(0, run.d) + 1e-6);
/** 跑幾公尺得幾枚歐巴幣（不會超過終點） */
export function runCoins(meters, levelKey, rules) {
  const L = rules.levels[levelKey] || rules.levels.easy;
  return Math.floor(Math.max(0, Math.min(L.goal, Number(meters) || 0)) / rules.perMeters);
}

// ---------- 紀錄、局數 ----------
const RE = /^gw-cr-(\d{8})-(\d+)-(easy|medium|hard)-m(\d+)-s(\d+)$/;
export function runRecord({ id, at, day, round, level, meters = 0, stars = 0, coins, rules }) {
  const c8 = String(day || '').replace(/[^0-9]/g, '').slice(0, 8);
  const L = rules.levels[level];
  if (!L || !/^[\w-]{1,40}$/.test(String(id || '')) || c8.length !== 8) return null;
  const m = Math.max(0, Math.min(L.goal, Math.floor(Number(meters)) || 0));
  const s = Math.max(0, Math.min(9999, Math.floor(Number(stars)) || 0));
  const key = `${RUN_PREFIX}${c8}-${Math.max(1, Math.floor(Number(round)) || 1)}-${level}-m${m}-s${s}`;
  return { id, at, kind: 'place', key, coins: coins ?? runCoins(m, level, rules), gems: {} };
}
export function parseRun(b, rules) {
  const m = b && b.kind === 'place' && typeof b.key === 'string' ? RE.exec(b.key) : null;
  if (!m) return null;
  const c = m[1];
  const L = rules.levels[m[3]];
  const meters = Number(m[4]);
  return {
    id: b.id, at: Number(b.at) || 0, day: `${c.slice(0, 4)}-${c.slice(4, 6)}-${c.slice(6, 8)}`, round: Number(m[2]) || 1,
    level: m[3], meters, stars: Number(m[5]), goal: meters >= L.goal, coins: Math.max(0, Math.min(1000, Math.floor(Number(b.coins)) || 0)),
  };
}
/** 全部紀錄（新的在前）和每一種難度最好的一次 */
export function runRecords(builds, rules) {
  const records = effectiveBuilds(builds).map((b) => parseRun(b, rules)).filter(Boolean).sort((a, b) => b.at - a.at || b.round - a.round);
  const best = {};
  for (const r of records) if (!best[r.level] || betterRun(r, best[r.level])) best[r.level] = r;
  return { records, best };
}
/** 比較好的紀錄：先比公尺，一樣再比星星 */
export const betterRun = (a, b) => a.meters > b.meters || (a.meters === b.meters && a.stars > b.stars);

/** 收支明細的收入 */
export const runBonuses = (builds, rules) => runRecords(builds, rules).records.filter((r) => r.coins > 0).map((r) => ({ id: r.id, at: r.at, type: 'gwRun', diff: r.level, meters: r.meters, coins: r.coins }));

/** 這個週末還能玩幾局。inWeek(day)：是不是這個週末的開放日；open：今天有沒有開 */
export function runWeek(builds, { day, open, inWeek, rules }) {
  const { records } = runRecords(builds, rules);
  const played = records.filter((r) => inWeek(r.day)).length;
  const nextRound = records.filter((r) => r.day === day).reduce((m, r) => Math.max(m, r.round), 0) + 1;
  return { open, played, max: rules.weekendMax, left: open ? Math.max(0, rules.weekendMax - played) : 0, nextRound };
}
