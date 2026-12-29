// 用 Node 跑：node tests/pinball.test.mjs
// 守護神彈珠台（2026-12-28，v5.71.0）：球不會穿牆、不會卡死，加分、還球、守門員、答題多 1 顆球、歐巴幣、局數、紀錄、文字。
import { readFileSync } from 'node:fs';
import { pinballRules, createPinball, stepPinball, control, letGo, revivePinball, launchSpeed, rampAt, flipperTip, pinCoins, pinRecord, parsePin, pinRecords, timesNow, TABLE, RAMP, BALL_R, STEP, PIN_LEVELS, ZODIAC_N, SCORE_MAX } from '../engine/pinball.js';
import { gameWorldRules, gameWorldWalletAdjust, gameWorldRecords, bigTwoWeekStatus, cloudRunWeek, pinballOpen, pinballWeek } from '../engine/gameworld.js';
import { economyRules, walletStatement, computeWallet } from '../engine/economy.js';
import { createRng } from '../engine/rng.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
const json = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const GR = gameWorldRules(json('gameworld.json'));
const R = GR.pin;
const text = json('text.json');
const T = text.gameWorld.pin;

// ---- 設定：家長決定的數字 ----
same([R.from, R.weekendMax, R.balls, R.revives, R.double, R.stuck], ['2027-01-16', 5, 3, 1, 30, 5], '1/16 開放、每週末 5 局、3 顆球、答題 1 次、2 倍 30 秒、5 秒沒動彈開');
same(PIN_LEVELS.map((k) => R.levels[k].max), [6, 8, 10], '一局最多 6、8、10 枚');
same(PIN_LEVELS.map((k) => R.levels[k].save), [15, 10, 5], '剛發射就掉：15、10、5 秒內還球');
ok(R.levels.easy.gravity < R.levels.medium.gravity && R.levels.medium.gravity < R.levels.hard.gravity, '越難球越快');
ok(R.levels.easy.flipper > R.levels.medium.flipper && R.levels.medium.flipper > R.levels.hard.flipper, '越難擋板越短');
same([pinballOpen('2027-01-03', GR), pinballOpen('2027-01-16', GR)], [false, true], '考完才開放');
same(pinballRules(null), pinballRules({ balls: 'x', levels: { easy: { gravity: 999, flipper: 0 } }, score: { bumper: -5 } }), '亂填的設定用預設值');
same([pinCoins(0, 'easy', R), pinCoins(11999, 'easy', R), pinCoins(12000, 'easy', R), pinCoins(9e6, 'easy', R), pinCoins(9e6, 'medium', R), pinCoins(9e6, 'hard', R), pinCoins('x', 'hard', R)], [0, 0, 1, 6, 8, 10, 0], '歐巴幣照分數，不會超過上限');

// ---- 模擬玩：球不穿牆、不會卡死、玩得完 ----
function play(level, seed, { late = 0.08, miss = 0.18, dt = 1 / 60, max = 1500 } = {}) {
  const g = createPinball(level, seed, R);
  const r = createRng(seed + 7);
  const n = {};
  const s = [0, 1].map(() => ({ plan: null, hold: 0, wait: 0 }));
  let bad = '';
  let pull = 0;
  while (g.mode !== 'over' && g.time < max && !bad) {
    if (g.mode === 'ask' && !revivePinball(g)) break;
    if (g.mode === 'ready') { if (!g.charging) { control(g, 'launch', true); pull = r.next(); } else if (g.charge >= pull) control(g, 'launch', false); }
    s.forEach((p, i) => {
      const f = g.flippers[i];
      const b = g.ball;
      const u = (b.x - f.x) * -f.side;
      const key = i ? 'right' : 'left';
      if (p.plan !== null) { p.plan -= dt; if (p.plan <= 0) { control(g, key, true); p.hold = 0.18; p.plan = null; } } else if (p.hold > 0) { p.hold -= dt; if (p.hold <= 0) { control(g, key, false); p.wait = 0.12; } } else if (p.wait > 0) p.wait -= dt;
      else if (!b.lane && b.ramp < 0 && b.vz > -1 && u > 0.35 && u < 1.75 && b.z > 6.9 && b.z < 8.3) { if (r.next() < miss) p.wait = 0.35; else p.plan = r.next() * late; }
    });
    for (const e of stepPinball(g, dt)) n[e.type] = (n[e.type] || 0) + 1;
    const b = g.ball;
    if (!Number.isFinite(b.x + b.z + g.score) || b.x < -5.05 || b.x > 5.05 || b.z < -9.3 || b.z > 9.6) bad = `${b.x},${b.z}`;
  }
  return { g, n, bad };
}
for (const level of PIN_LEVELS) {
  const all = [];
  for (let i = 0; i < 14; i++) all.push(play(level, 500 + i, i % 7 === 3 ? { dt: 1 / 20 } : {}));
  same(all.map((x) => x.bad).filter(Boolean), [], level + '：球不會跑到外面');
  same(all.filter((x) => x.g.mode !== 'over').length, 0, level + '：每一局都玩得完');
  const mean = all.reduce((s, x) => s + pinCoins(x.g.score, level, R), 0) / all.length;
  ok(mean > 1.2 && mean < R.levels[level].max * 0.9, level + '：普通玩家的歐巴幣剛剛好 ' + mean.toFixed(1));
  const time = all.reduce((s, x) => s + x.g.time, 0) / all.length;
  ok(time > 40 && time < 330, level + '：一局幾分鐘 ' + time.toFixed(0));
  const sum = {};
  for (const x of all) for (const k in x.n) sum[k] = (sum[k] || 0) + x.n[k];
  ok(['bumper', 'lane', 'sling', 'spin', 'card', 'zodiac', 'guard', 'ramp', 'hole'].every((k) => sum[k] > 0), level + '：每一種加分的地方都碰得到 ' + JSON.stringify(sum));
}
same([play('medium', 9).g.score, play('medium', 9).g.score].every((x, _, a) => x === a[0]), true, '同一個號碼、一樣的按法，結果一樣');

// ---- 一個一個試 ----
const go = (g, sec, dt = 1 / 60) => { const ev = []; for (let i = 0; i < Math.round(sec / dt); i++) ev.push(...stepPinball(g, dt)); return ev; };
const table = (level = 'easy') => { const g = createPinball(level, 3, R); g.mode = 'play'; g.ball.lane = false; return g; };
const drop = (g, x, z, vx = 0, vz = 0) => { Object.assign(g.ball, { x, z, vx, vz, y: 0, lane: false, ramp: -1, hole: 0 }); g.mode = 'play'; g.still = null; return g; };
const has = (ev, type) => ev.find((e) => e.type === type);
for (const level of PIN_LEVELS) {
  let back = 0;
  for (let i = 0; i <= 20; i++) { const g = createPinball(level, i, R); control(g, 'launch', true); g.charge = i / 20; const ev = control(g, 'launch', false); if (!has(ev, 'launch')) back += 1; for (let k = 0; k < 240 && g.ball.lane; k++) stepPinball(g, 1 / 60); if (g.ball.lane || g.save <= 0) back += 1; }
  same(back, 0, level + '：不管拉多少，球都上得去');
  ok(launchSpeed(1, R.levels[level].gravity) > launchSpeed(0, R.levels[level].gravity), level + '：拉越多越快');
}
{
  const g = createPinball('easy', 1, R);
  same([g.mode, g.balls, control(g, 'launch', false).length], ['ready', 2, 0], '一開始等發射；沒按就放開沒有事');
  control(g, 'launch', true); go(g, 0.3); letGo(g);
  same([g.mode, g.charging, g.charge], ['ready', false, 0], '暫停：彈簧放掉，球不會自己射出去');
  same([has(control(g, 'left', true), 'flip')?.side, control(g, 'left', true).length], [-1, 0], '按著不放只算一次');
  go(g, 0.3);
  ok(g.flippers[0].a === TABLE.flip.up && g.flippers[1].a === TABLE.flip.rest, '只有左邊擋板打上去');
  ok(flipperTip(g.flippers[0]).z < g.flippers[0].z && flipperTip(g.flippers[1]).z > g.flippers[1].z, '打上去尖端比較高');
}
{ // 還球
  const g = drop(table(), TABLE.mid, 8.6);
  g.save = 5;
  same([has(go(g, 0.6), 'save')?.type, g.mode, g.balls, g.saved], ['save', 'ready', 2, true], '剛發射就掉下去：還球，不少一顆');
  drop(g, TABLE.mid, 8.6); g.save = 0;
  same([has(go(g, 0.6), 'drain')?.type, g.mode, g.balls, g.saved], ['drain', 'ready', 1, false], '平常掉下去：換下一顆');
  drop(g, TABLE.mid, 8.6); go(g, 0.6);
  drop(g, TABLE.mid, 8.6);
  same([has(go(g, 0.6), 'ask')?.type, g.mode, g.balls], ['ask', 'ask', 0], '最後一顆掉了：答題');
  same([revivePinball(g), g.mode, g.balls, revivePinball(g)], [true, 'ready', 0, false], '答對多 1 顆球');
  drop(g, TABLE.mid, 8.6);
  same([has(go(g, 0.6), 'over')?.type, g.mode, revivePinball(g)], ['over', 'over', false], '一局只能答 1 次');
}
{ // 守門員
  for (const [x, i] of [[-4.6, 0], [3.4, 1]]) {
    const g = drop(table(), x, 6.8, 0, 3);
    same([has(go(g, 0.5), 'guard')?.i, g.guards[i], g.guards[1 - i]], [i, false, true], '球掉到旁邊：踢回去，另一邊還在');
    drop(g, x, 6.8, 0, 3);
    ok(!has(go(g, 1.2), 'guard'), '同一顆球只踢 1 次');
  }
  const each = (level) => { const g = drop(table(level), -4.6, 6.8, 0, 3); go(g, 0.5); drop(g, TABLE.mid, 8.6); g.save = 0; go(g, 0.6); return g.guards; };
  same([each('easy'), each('hard')], [[true, true], [false, true]], '初級換球又可以踢；高級一局各 1 次');
}
{ // 撲克牌
  const g = table();
  const ev = [];
  for (const [i, c] of TABLE.cards.entries()) { drop(g, c.x - 0.6, c.z, 6, 0); ev.push(...go(g, 0.12)); ok(!g.cards[i] || ev.some((e) => e.type === 'cards'), '第 ' + (i + 1) + ' 張打得倒'); }
  same([has(ev, 'cards')?.extra, g.balls, g.extra], [true, 3, true], '5 張全倒：多 1 顆球');
  drop(g, -2, 3, 0, 0); go(g, 1.8);
  ok(g.cards.every(Boolean), '一下子又站起來');
  g.cards = [true, false, false, false, false];
  drop(g, TABLE.cards[0].x - 0.6, TABLE.cards[0].z, 6, 0);
  same([has(go(g, 0.12), 'cards')?.extra, g.balls], [false, 3], '第 2 次全倒只加分');
}
{ // 十二生肖
  const g = table();
  const ev = [];
  for (let i = 0; i < ZODIAC_N; i++) { drop(g, TABLE.wheel.x, TABLE.wheel.z - 2.3, 0, 5); g.inWheel = false; ev.push(...go(g, 0.2)); }
  same([ev.filter((e) => e.type === 'zodiac').length, ev.filter((e) => e.type === 'double').length, g.zodiac.some(Boolean), timesNow(g)], [12, 1, false, 2], '進來 12 次就全亮（亮過的換下一隻），分數 2 倍');
  g.lanes = [true, true, false]; const s0 = g.score;
  drop(g, TABLE.lanes[2].x, -8, 0, 4); go(g, 0.2);
  same(g.score - s0, 2 * (R.score.lane + R.score.lanes), '2 倍的時候什麼都算 2 倍');
  g.double = 0.05; drop(g, -2, 3);
  ok(has(go(g, 0.2), 'double-end') && timesNow(g) === 1, '時間到就變回來');
}
{ // 彈跳台、滑道、摩天輪、星星洞、卡住
  const g = drop(table(), TABLE.bumpers[2].x, TABLE.bumpers[2].z + 1.6, 0, -6);
  const e = has(go(g, 0.2), 'bumper');
  ok(e?.id === 'dragon' && e.points === R.score.bumper && g.ball.vz > 5, '撞到守護神：彈開、加分');
  drop(g, TABLE.ramp[0][0], 0.6, 0, -18);
  const up = go(g, 3);
  ok(has(up, 'ramp-in') && has(up, 'ramp')?.points === R.score.ramp, '夠快就衝過彩虹滑道');
  drop(g, TABLE.ramp[0][0], 0.6, 0, -6);
  ok(has(go(g, 2), 'ramp-back') && g.ball.y === 0, '不夠快就滑回來');
  drop(g, TABLE.spinner.x, TABLE.spinner.z + 0.4, 0, -10);
  ok(has(go(g, 0.1), 'spin')?.n >= 3, '摩天輪轉幾圈看球多快');
  drop(g, TABLE.hole.x, TABLE.hole.z, 0, 0); g.holeWait = 0;
  const h = go(g, 1.6);
  ok(has(h, 'hole') && has(h, 'prize') && g.ball.hole === 0, '星星洞：停一下、有小驚喜、吐出來');
  drop(g, TABLE.lane.x - 0.5, TABLE.wedges[1][0][1] - 0.2);
  const G = { ...R.levels.easy };
  g.level = { ...G, gravity: 0 }; drop(g, 0, 4.5);
  ok(!has(go(g, R.stuck - 0.3), 'kick') && has(go(g, 0.6), 'kick'), '5 秒沒動自動彈開');
}
{ // 台面放得下
  ok(TABLE.bumpers.every((a, i) => TABLE.bumpers.every((b, k) => k <= i || Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r + BALL_R * 2 - 0.02 || a.small || b.small)), '彈跳台中間過得去');
  for (const k of PIN_LEVELS) { const L = R.levels[k].flipper; const gap = 2 * (1.95 - Math.cos(TABLE.flip.rest) * L) - 2 * TABLE.flippers[0].r1; ok(gap > BALL_R * 2 && gap < 1.7, k + '：兩片擋板中間 ' + gap.toFixed(2)); }
  ok(RAMP.length > 15 && Math.abs(rampAt(0).z - TABLE.ramp[0][2]) < 1e-9 && Math.abs(rampAt(999).z - TABLE.ramp.at(-1)[2]) < 1e-9 && STEP < 0.005, '滑道頭尾');
}
// ---- 紀錄、局數、錢 ----
const D = '2027-01-16';
const at = Date.parse(D + 'T10:00:00+08:00');
const rec = (id, o = {}) => pinRecord({ id, at: at + (o.n || 0) * 1000, day: D, round: 1, level: 'medium', score: 35350, rules: R, ...o });
{
  const b = rec('a');
  same([b.kind, b.key, b.coins], ['place', 'gw-pb-20270116-1-medium-s35350', 4], '紀錄代號');
  ok(/^[a-z0-9-]{1,60}$/.test(rec('b', { score: 1e12, round: 99 }).key) && parsePin(rec('b', { score: 1e12 })).score === SCORE_MAX, '代號合後台的規定');
  const p = parsePin(b);
  same([p.day, p.level, p.score, p.coins], [D, 'medium', 35350, 4], '讀回來一樣');
  same([parsePin({ ...b, key: 'gw-cr-20270116-1-easy-m50-s1' }), rec('x', { level: 'nope' }), rec('x', { day: '' }), rec('')], [null, null, null, null], '別的紀錄、亂的資料不算');
  const list = [rec('1', { n: 1, score: 9000 }), rec('2', { n: 2, round: 2, score: 60000 }), rec('3', { n: 3, round: 3, level: 'easy', score: 0 }), rec('4', { n: 4, day: '2027-01-17' }), rec('5', { n: 5, day: '2027-01-10' })];
  same([pinRecords(list).best.medium.id, pinRecords(list).best.hard, pinRecords(list).records[0].id], ['2', undefined, '5'], '最高紀錄、新的在前面');
  const w = pinballWeek(list, { day: '2027-01-17', rules: GR });
  same([w.played, w.left, w.max, w.nextRound, w.open], [4, 1, 5, 2, true], '星期六、日合起來算，上週的不算');
  same(pinballWeek(list, { day: '2027-01-18', rules: GR }).left, 0, '平日不能玩');
  same([bigTwoWeekStatus(list, { day: D, rules: GR }).played, gameWorldRecords(list, GR).summary.total, cloudRunWeek(list, { day: D, rules: GR }).played], [0, 0, 0], '和撲克牌、雲端快跑分開算');
  const adj = gameWorldWalletAdjust(list, GR);
  same([adj.bonuses.every((x) => x.type === 'gwPin'), adj.bonuses.length, adj.spends.length], [true, 4, 0], '只有收入，不會扣錢；0 枚的不列');
  const base = { history: [], spends: [], rules: economyRules(json('economy.json')), islandOf: () => '' };
  same(computeWallet({ ...base, bonuses: adj.bonuses }).coins - computeWallet({ ...base, bonuses: [] }).coins, 1 + 7 + 4 + 4, '真的進錢包');
  const line = walletStatement({ ...base, extraBonuses: adj.bonuses }).rows.find((r) => r.type === 'gwPin');
  ok(line && line.score > 0 && line.dir === 'in' && line.coins > 0, '收支明細看得到');
}
// ---- 文字 ----
ok(['{balls}', '{max}', '{revives}', '{easy}', '{medium}', '{hard}'].every((k) => T.rules.some((s) => s.includes(k))) && T.parts.some((p) => p[2].includes('{double}')), '規則的數字從設定來');
ok(T.zodiac.length === ZODIAC_N && T.guard.length === 2 && T.tips.key && T.tips.touch, '十二生肖、守門員、提示的字');
ok(PIN_LEVELS.every((k) => T.levels[k] && R.levels[k].desc), '難度的名字和說明');
ok(text.gameWorld.doorPin && text.gameWorld.doorPinSoon && JSON.stringify(text).includes('"gwPin"'), '門口、收支明細的字');
{
  const src = readFileSync(new URL('../games/pinball/pinball-ui.js', import.meta.url), 'utf8');
  const used = [...new Set([...src.matchAll(/\bT\.(\w+)/g)].map((m) => m[1]))];
  same(used.filter((k) => !T[k]), [], '畫面用到的字都有寫');
}

if (fail.length) { console.error('✗ ' + fail.join('\n✗ ')); process.exitCode = 1; }
console.log('pinball: ' + pass + ' 項通過' + (fail.length ? '，' + fail.length + ' 項失敗' : ''));
