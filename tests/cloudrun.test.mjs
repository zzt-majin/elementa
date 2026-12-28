// 用 Node 跑：node tests/cloudrun.test.mjs
// 雲端快跑（2026-12-28，v5.69.0）：每一條跑道都過得去、跳滑換邊、泡泡磁鐵、答題接著跑、歐巴幣、局數、紀錄、文字。
import { readFileSync } from 'node:fs';
import { cloudRunRules, buildCourse, createRun, press, stepRun, reviveRun, needOf, speedAt, gapLength, sliceOpen, practiceTip, metersOf, runCoins, runRecord, parseRun, runRecords, betterRun, MOVE, SLICE, LANES, RUN_LEVELS, OBSTACLES } from '../engine/cloudrun.js';
import { gameWorldRules, gameWorldWalletAdjust, gameWorldRecords, bigTwoWeekStatus, cloudRunOpen, cloudRunWeek, scoreResultRecord } from '../engine/gameworld.js';
import { economyRules, walletStatement, computeWallet } from '../engine/economy.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
const json = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const GR = gameWorldRules(json('gameworld.json'));
const R = GR.run;
const text = json('text.json');
const T = text.gameWorld.run;

// ---- 設定：家長決定的數字 ----
same([R.from, R.weekendMax, R.perMeters, R.revives], ['2027-01-16', 5, 100, 1], '1/16 開放、每週末 5 局、100 公尺 1 枚、接著跑 1 次');
same(RUN_LEVELS.map((k) => R.levels[k].goal), [600, 800, 1000], '終點');
same(RUN_LEVELS.map((k) => runCoins(R.levels[k].goal, k, R)), [6, 8, 10], '跑到終點最多 6、8、10 枚');
same([runCoins(99.9, 'hard', R), runCoins(100, 'hard', R), runCoins(5000, 'easy', R), runCoins('x', 'easy', R)], [0, 1, 6, 0], '歐巴幣照公尺，不會超過終點');
same([cloudRunOpen('2027-01-03', GR), cloudRunOpen('2027-01-16', GR)], [false, true], '考完才開放');
ok(cloudRunRules(null).levels.hard.goal === 1000 && cloudRunRules({ weekendMax: 'a', levels: { easy: { speed: 'x', beat: [0.1, 0.2] } } }).levels.easy.beat[0] >= 0.9, '亂填的設定用預設值');

// ---- 照著路跑：每一條跑道都過得去（early：早按、晚按幾秒） ----
function drive(level, seed, { dt = 1 / 60, early = 0 } = {}) {
  const run = createRun(level, seed, R);
  let acted = -1;
  let n = 0;
  let stumble = 0;
  while (run.mode === 'run' && n++ < 30000) {
    const v = speedAt(run.d, run.level, R.practice);
    const i = run.course.rows.findIndex((q) => q.d + (q.gap || 0) + 0.6 > run.d);
    const row = run.course.rows[i];
    if (row) {
      const to = run.course.safe[i];
      if (run.lane !== to) press(run, to < run.lane ? 'left' : 'right');
      const need = needOf(row, to);
      const lead = need === 'jump' ? MOVE.jump / 2 - row.gap / v / 2 : MOVE.slide / 2;
      if (need && acted !== i && (row.d - run.d) / v <= lead + early) { press(run, need); acted = i; }
    }
    for (const e of stepRun(run, dt)) if (e.type === 'stumble' || e.type === 'pop') stumble += 1;
  }
  return { run, stumble };
}
for (const level of RUN_LEVELS) {
  let bad = 0; let time = 0; let used = 0;
  for (let seed = 1; seed <= 120; seed++) {
    for (const opt of [{}, { dt: 1 / 20 }, { early: 0.1 }, { early: -0.1 }]) {
      const { run, stumble } = drive(level, seed, opt);
      if (run.mode !== 'done' || stumble) bad += 1;
      if (!opt.dt && !opt.early) time += run.t;
    }
    used += buildCourse(level, seed, R).rows.length;
  }
  same(bad, 0, level + '：120 條跑道，慢的平板、早按晚按 0.1 秒都過得去');
  ok(time / 120 > 60 && time / 120 < 90, level + '：大約 1 分多鐘 ' + (time / 120).toFixed(1));
  ok(used / 120 > 20, level + '：障礙夠多');
}
// ---- 跑道的樣子 ----
for (const level of RUN_LEVELS) {
  let nothing = 0; let wall = 0; let far = 0; let late = 0; let offGrid = 0; let tooWide = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const c = buildCourse(level, seed, R);
    c.rows.forEach((r, i) => {
      if (!r.gap && r.cells.every((x) => !x)) nothing += 1;
      if (!r.gap && r.cells.every((x) => x === 'pencil')) wall += 1;
      if (i && Math.abs(c.safe[i] - c.safe[i - 1]) > 1) far += 1;
      if (r.d > c.goal - 10) late += 1;
      if (r.gap && Math.abs(r.d / SLICE - Math.round(r.d / SLICE)) > 1e-9) offGrid += 1;
      if (r.gap && r.gap > speedAt(r.d, R.levels[level], R.practice) * MOVE.jump * 0.8) tooWide += 1;
      if (r.cells.some((x) => x && !OBSTACLES.includes(x))) nothing += 1;
    });
    if (!c.items.some((x) => x.kind === 'bubble') || !c.items.some((x) => x.kind === 'magnet')) nothing += 1;
  }
  same([nothing, wall, far, late, offGrid, tooWide], [0, 0, 0, 0, 0, 0], level + '：沒有空排、沒有三枝鉛筆、一次最多換一條路、斷的路跳得過');
}
{
  let two = 0;
  for (let s = 1; s <= 60; s++) for (const r of buildCourse('easy', s, R).rows) if (!r.practice && r.cells.every(Boolean)) two += 1;
  same(two, 0, '初級不會三條路都有障礙');
  same(JSON.stringify(buildCourse('hard', 7, R)) === JSON.stringify(buildCourse('hard', 7, R)), true, '同一個號碼排出來一樣');
  same([gapLength(7), gapLength(14)], [3, 6], '跑得慢斷得短');
}
// ---- 動作 ----
const plain = (rows, over = {}) => { const r = createRun('easy', 1, R); r.course = { ...r.course, rows, stars: [], items: [], safe: rows.map(() => 1), ...over }; r.d = 100; return r; };
const row = (d, cells, gap = 0) => ({ d, cells, gap, practice: false });
const go = (r, sec) => { const ev = []; for (let i = 0; i < sec * 60; i++) ev.push(...stepRun(r, 1 / 60)); return ev; };
{
  const r = plain([]);
  same(press(r, 'jump')[0].type, 'jump', '跳');
  go(r, MOVE.jump / 2);
  ok(r.y > 1.4, '跳到最高 ' + r.y);
  press(r, 'slide');
  const ev = go(r, 0.2);
  ok(ev.some((e) => e.type === 'land') && r.slide >= 0, '空中往下滑：馬上落地接著滑');
  go(r, 1);
  same([r.slide, r.y, r.jump], [-1, 0, -1], '滑完站起來');
  press(r, 'jump'); go(r, MOVE.jump - 0.15); press(r, 'jump');
  ok(go(r, 0.3).some((e) => e.type === 'jump'), '落地前早一點點按也算');
  press(r, 'left'); press(r, 'left'); press(r, 'left');
  same(r.lane, 0, '最左邊不會跑出去');
  same(LANES, 3, '三條路');
  same(press(r, 'x'), [], '別的鍵不理');
}
for (const [kind, key] of [['book', 'jump'], ['gate', 'slide'], ['pencil', '']]) {
  const at = (lead, k) => { const r = plain([row(104, ['', kind, ''])]); const v = speedAt(100, r.level, R.practice); go(r, 4 / v - lead); if (k) press(r, k); go(r, 0.8); return r; };
  same(at(0, '').cause, kind, kind + '：不動會撞到');
  same(at(0.35, key || 'jump').mode, key ? 'run' : 'hit', kind + '：' + (key ? '做對動作過得去' : '跳也跳不過'));
  same(at(0.35, key === 'jump' ? 'slide' : 'jump').mode, 'hit', kind + '：做錯動作會撞到');
  same(at(0.35, 'left').mode, 'run', kind + '：換邊過得去');
}
{
  const r = plain([row(105, ['', '', ''], 3)]);
  same(go(r, 1).find((e) => e.type === 'hit')?.cause, 'gap', '斷掉的路不跳會掉下去');
  ok(r.d < 107 && r.mode === 'hit' && press(r, 'jump').length === 0, '掉下去就停住，按了沒有用');
  const d0 = r.d;
  go(r, 1);
  same(r.d, d0, '停住不會再往前');
  ok(reviveRun(r) && r.d > 108 && r.safe === R.safe && r.revives === 0, '答對：站到前面、有保護');
  r.course.rows.push(row(r.d + 4, ['book', 'book', 'book']), row(r.d + 60, ['pencil', 'pencil', 'pencil']));
  go(r, 1.5);
  same(r.mode, 'run', '保護的時候撞到沒關係');
  go(r, 8);
  same([r.mode, reviveRun(r)], ['hit', false], '第 2 次撞到就結束');
}
{
  const r = plain([row(104, ['pencil', 'pencil', 'pencil']), row(130, ['pencil', 'pencil', 'pencil'])], { items: [{ d: 101, lane: 1, kind: 'bubble' }, { d: 115, lane: 1, kind: 'magnet' }], stars: [{ d: 118, lane: 0, y: 0.8 }, { d: 119, lane: 2, y: 1.8 }] });
  const ev = go(r, 1);
  ok(ev.some((e) => e.type === 'pop') && r.mode === 'run' && !r.bubble, '泡泡擋掉 1 次');
  const ev2 = go(r, 1.6);
  same([ev2.filter((e) => e.type === 'star').length, r.stars], [2, 2], '磁鐵：旁邊兩條路的星星也吸過來');
  same(go(r, 3).find((e) => e.type === 'hit')?.cause, 'pencil', '泡泡只擋 1 次');
}
{
  const r = createRun('easy', 5, R);
  const tips = new Set();
  let hits = 0;
  for (let i = 0; i < 60 * 12 && r.d < R.practice + 1; i++) { const t = practiceTip(r); if (t) tips.add(t); for (const e of stepRun(r, 1 / 60)) if (e.type === 'stumble') hits += 1; }
  same([[...tips].sort(), hits, r.mode], [['jump', 'lane', 'slide'], 3, 'run'], '練習：三種提示都有，撞到沒關係');
  same(metersOf({ d: 99.99 }), 99, '公尺無條件捨去');
}
// ---- 紀錄、局數、錢 ----
const D = '2027-01-16';
const at = Date.parse(D + 'T10:00:00+08:00');
const rec = (id, o = {}) => runRecord({ id, at: at + (o.n || 0) * 1000, day: D, round: 1, level: 'medium', meters: 538, stars: 41, rules: R, ...o });
{
  const b = rec('a');
  same([b.kind, b.key, b.coins], ['place', 'gw-cr-20270116-1-medium-m538-s41', 5], '紀錄代號');
  ok(/^[a-z0-9-]{1,60}$/.test(rec('b', { level: 'medium', meters: 99999, stars: 99999, round: 99 }).key), '代號合後台的規定');
  const p = parseRun(b, R);
  same([p.day, p.level, p.meters, p.stars, p.coins, p.goal], [D, 'medium', 538, 41, 5, false], '讀回來一樣');
  same([parseRun({ ...b, key: 'gw-rd-20270116-1-easy-win-b100-s50' }, R), rec('x', { level: 'nope' }), rec('x', { day: '' }), rec('')], [null, null, null, null], '別的紀錄、亂的資料不算');
  const list = [rec('1', { n: 1, meters: 800, stars: 30 }), rec('2', { n: 2, round: 2, meters: 800, stars: 50 }), rec('3', { n: 3, round: 3, level: 'easy', meters: 0, stars: 0 }), rec('4', { n: 4, day: '2027-01-17', meters: 210 }), rec('5', { n: 5, day: '2027-01-10' })];
  same([runRecords(list, R).best.medium.id, runRecords(list, R).best.hard, betterRun({ meters: 5, stars: 9 }, { meters: 6, stars: 0 })], ['2', undefined, false], '最高紀錄先比公尺再比星星');
  const w = cloudRunWeek(list, { day: '2027-01-17', rules: GR });
  same([w.played, w.left, w.max, w.nextRound, w.open], [4, 1, 5, 2, true], '星期六、日合起來算，上週的不算');
  same(cloudRunWeek(list, { day: '2027-01-18', rules: GR }).left, 0, '平日不能玩');
  const card = scoreResultRecord({ game: 'reddots', id: 'c', at, day: D, round: 1, diff: 'easy', won: true, bet: 100, score: 90, rules: GR });
  same([bigTwoWeekStatus([...list, card], { day: D, rules: GR }).played, gameWorldRecords([...list, card], GR).summary.total, cloudRunWeek([card], { day: D, rules: GR }).played], [1, 1, 0], '和撲克牌分開算');
  const adj = gameWorldWalletAdjust(list, GR);
  same([adj.bonuses.map((x) => x.type).every((x) => x === 'gwRun'), adj.bonuses.length, adj.spends.length], [true, 4, 0], '只有收入，不會扣錢');
  same(adj.bonuses.reduce((s, x) => s + x.coins, 0), 8 + 8 + 2 + 5, '歐巴幣加起來對，0 枚的不列');
  const econ = economyRules(json('economy.json'));
  const base = { history: [], spends: [], rules: econ, islandOf: () => '' };
  same(computeWallet({ ...base, bonuses: adj.bonuses }).coins - computeWallet({ ...base, bonuses: [] }).coins, 23, '真的進錢包');
  const st = walletStatement({ ...base, extraBonuses: adj.bonuses });
  const line = st.rows.find((r) => r.type === 'gwRun');
  ok(line && line.meters > 0 && line.dir === 'in' && line.coins > 0, '收支明細看得到');
}
// ---- 文字：說明裡的數字和設定一樣、不缺字 ----
ok(T.rules.some((s) => s.includes('{per}')) && T.rules.some((s) => s.includes('{max}')) && T.rules.some((s) => s.includes('{revives}')), '規則的數字從設定來');
ok(OBSTACLES.every((k) => T.hits[k]) && T.hits.gap, '撞到什麼都有字');
ok(['key', 'touch'].every((k) => ['jump', 'slide', 'lane'].every((x) => T.tips[k][x])), '練習的提示');
ok(RUN_LEVELS.every((k) => T.levels[k] && R.levels[k].desc), '難度的名字和說明');
ok(text.gameWorld.doorRun && text.gameWorld.doorRunSoon && JSON.stringify(text).includes('"gwRun"'), '門口、收支明細的字');

if (fail.length) { console.error('✗ ' + fail.join('\n✗ ')); process.exitCode = 1; }
console.log('cloudrun: ' + pass + ' 項通過' + (fail.length ? '，' + fail.length + ' 項失敗' : ''));
