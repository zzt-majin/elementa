// 用 Node 跑：node tests/monster-streak.test.mjs
// 2026-12-12 家長改小怪：不綁題型、五種隨機分到科目（英語、數學為主）、同一種連勝 3 次收服（一天最多算 1 次、答錯歸零）、
// 打贏每天前 5 次 +8、之後每次 +1、同一種動物可以收服好幾隻。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { streakRules, pickSubject, speciesLevelId, speciesOfLevel, monsterStreaks, buildMixedBattle, battleSkills, isMonsterLevel } from '../engine/monsters.js';
import { economyRules, computeWallet, knowTracker, battleAllKnown } from '../engine/economy.js';
import { skillRules, skillKnow } from '../engine/skills.js';
import { seaRules, speciesOf, catchRecord, seaPets } from '../engine/seapets.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}
const root = fileURLToPath(new URL('../', import.meta.url));
const json = async (f) => JSON.parse(await readFile(root + f, 'utf8'));
const monRaw = await json('config/monsters.json');
const econRaw = await json('config/economy.json');
const text = await json('config/text.json');
const SR = skillRules(await json('config/skills.json'));
const ST = streakRules(monRaw);
const SEA = seaRules(monRaw);
const SP = SEA.species.map((x) => x.code);
const FROM = Date.parse(econRaw.monsterStreakFrom);
const D = 86400000;
const T0 = FROM + 3600000; // 新規則開始後 1 小時
let seq = 0;
const fight = (sp, at, score = 3, island = 'english') => ({ id: 'f' + (++seq), at, level: speciesLevelId(sp, island), island, score, total: 3, kind: 'monster' });
const dayOf = (t) => new Date(t + 8 * 3600000).toISOString().slice(0, 10);

test('config：3 連勝；英語、數學為主（各 30%），國語、社會、自然為輔', () => {
  assert.equal(ST.streak, 3);
  assert.deepEqual(ST.weights, { english: 30, math: 30, chinese: 14, social: 13, science: 13 });
  assert.equal(Object.values(ST.weights).reduce((a, b) => a + b, 0), 100);
  assert.ok(ST.weights.english > ST.weights.chinese && ST.weights.math > ST.weights.social);
  assert.equal(streakRules({ streak: 99, weights: { x: -1 } }).streak, 3, '亂填用預設');
  assert.equal(streakRules({ weights: 'x' }).weights.english, 30);
  assert.ok(Number.isFinite(FROM), '新規則開始時間');
});

test('抽科目：照機率；出不了題目的科目照比例分給別科', () => {
  const all = ['english', 'math', 'chinese', 'social', 'science'];
  const n = {};
  for (let i = 0; i < 1000; i++) { const s = pickSubject(all, ST.weights, (i + 0.5) / 1000); n[s] = (n[s] || 0) + 1; }
  assert.equal(n.english, 300); assert.equal(n.math, 300); assert.equal(n.chinese, 140); assert.equal(n.social, 130); assert.equal(n.science, 130);
  const m = {};
  for (let i = 0; i < 1000; i++) { const s = pickSubject(['english', 'math', 'chinese'], ST.weights, (i + 0.5) / 1000); m[s] = (m[s] || 0) + 1; }
  assert.equal(m.english + m.math + m.chinese, 1000);
  assert.equal(m.social, undefined);
  assert.ok(Math.abs(m.english - 405) <= 1 && Math.abs(m.chinese - 189) <= 1, '30:30:14 照比例');
  assert.equal(pickSubject([], ST.weights, 0.3), null);
  assert.equal(pickSubject(['art'], ST.weights, 0.3), 'art', '都沒有權重就平均抽');
});

test('關卡代號：mon-動物-科目；舊的 mon-題型 不是新小怪', () => {
  assert.equal(speciesLevelId('octopus', 'english'), 'mon-octopus-english');
  assert.equal(speciesOfLevel('mon-octopus-english', SP), 'octopus');
  assert.equal(speciesOfLevel('mon-frac-div', SP), null);
  assert.equal(speciesOfLevel('mon-cat-math', SP), null);
  assert.ok(isMonsterLevel('mon-eel-math'));
});

test('連勝：同一種 3 題全對 +1，一天最多算 1 次，3 次可以收服', () => {
  const h = [fight('octopus', T0), fight('octopus', T0 + 600000), fight('octopus', T0 + D), fight('squid', T0 + D)];
  let s = monsterStreaks(h, { species: SP, from: FROM, need: 3, dayOf, now: T0 + D });
  assert.equal(s.octopus.n, 2, '同一天第 2 次不算');
  assert.equal(s.octopus.today, true);
  assert.equal(s.squid.n, 1, '每一種各算各的');
  assert.equal(s.jelly.n, 0);
  h.push(fight('octopus', T0 + 2 * D));
  s = monsterStreaks(h, { species: SP, from: FROM, need: 3, dayOf, now: T0 + 3 * D });
  assert.equal(s.octopus.ready, true);
  assert.equal(s.octopus.today, false);
});

test('連勝：答錯就歸零；今天算過以後再打輸不歸零', () => {
  let s = monsterStreaks([fight('star', T0), fight('star', T0 + D, 2)], { species: SP, from: FROM, dayOf, now: T0 + D });
  assert.equal(s.star.n, 0, '打輸歸零');
  s = monsterStreaks([fight('star', T0), fight('star', T0 + 60000, 1)], { species: SP, from: FROM, dayOf, now: T0 });
  assert.equal(s.star.n, 1, '今天已經算過：再打輸不歸零');
  s = monsterStreaks([fight('star', T0, 2), fight('star', T0 + 60000)], { species: SP, from: FROM, dayOf, now: T0 });
  assert.equal(s.star.n, 1, '先輸再贏：贏的那一次算');
  s = monsterStreaks([fight('eel', FROM - D), fight('eel', FROM - 2 * D)], { species: SP, from: FROM, dayOf, now: T0 });
  assert.equal(s.eel.n, 0, '新規則以前的不算');
});

test('連勝滿了：保留到收服；收服以後重新算，可以再收服第 2 隻', () => {
  const h = [fight('jelly', T0), fight('jelly', T0 + D), fight('jelly', T0 + 2 * D), fight('jelly', T0 + 3 * D, 0)];
  let s = monsterStreaks(h, { species: SP, from: FROM, dayOf, now: T0 + 3 * D });
  assert.equal(s.jelly.ready, true, '滿了以後打輸也不會不見（其實滿了就直接收服、不會再打）');
  const caughtAt = T0 + 3 * D + 1000;
  s = monsterStreaks([...h, fight('jelly', T0 + 4 * D)], { species: SP, from: FROM, catches: [{ species: 'jelly', at: caughtAt }], dayOf, now: T0 + 4 * D });
  assert.equal(s.jelly.ready, false);
  assert.equal(s.jelly.n, 1, '收服以後從 0 重新算');
  const c1 = catchRecord({ id: 'c1', at: caughtAt, code: 'jelly', name: '小水', builds: [], rules: SEA });
  assert.ok(c1 && c1.key === 'pet-sea-1-jelly');
  const c2 = catchRecord({ id: 'c2', at: caughtAt + D * 3, code: 'jelly', name: '小水二號', builds: [c1], rules: SEA });
  assert.ok(c2 && c2.key === 'pet-sea-2-jelly', '同一種可以收服第 2 隻');
  assert.equal(seaPets([c1, c2], SEA).active.length, 2);
  assert.equal(speciesOf('jelly', SEA).name, '水母', '照動物收服：就是那一種');
});

test('出題：弱點題型先出，不夠再出別的題型；battleSkills 記每種題型答對幾題', () => {
  const R = { questions: 3, tries: 40 };
  const rules = { ...SR, skip: new Set(), topics: {}, topicDefault: {}, bank: null };
  let i = 0;
  const make = (src) => ({ gen: src.type, text: src.type + (i++), options: [] });
  const qs = buildMixedBattle([{ type: 'a' }, { type: 'b' }], { make, prefer: ['b'], skillRules: rules, rules: R, mayBe: (s, codes) => codes.has(s.type) });
  assert.equal(qs.length, 3);
  assert.ok(qs.every((q) => q.gen === 'b'), '有弱點題型：3 題都先出弱點題型');
  const q2 = buildMixedBattle([{ type: 'a' }, { type: 'b' }], { make, prefer: [], skillRules: rules, rules: R });
  assert.equal(q2.length, 3);
  assert.equal(buildMixedBattle([], { make, skillRules: rules, rules: R }), null);
  assert.deepEqual(battleSkills([{ gen: 'a' }, { gen: 'a' }, { gen: 'b' }], rules), { a: [2, 0], b: [1, 0] });
});

test('歐巴幣：每天前 5 次打贏 +8，之後每次 +1；打輸 0', () => {
  const r = economyRules({ ...econRaw, coinsResetAt: '' });
  const h = [];
  for (let k = 0; k < 7; k++) h.push(fight(SP[k % 5], T0 + k * 60000));
  h.push(fight('octopus', T0 + 9 * 60000, 1));
  h.push(fight('octopus', T0 + D));
  const w = computeWallet({ history: h, rules: r });
  const ev = new Map(w.events.map((e) => [e.id, e]));
  const parts = h.map((e) => ev.get(e.id)?.parts || {});
  assert.deepEqual(parts.slice(0, 7).map((p) => p.monster || p.learned || 0), [8, 8, 8, 8, 8, 1, 1]);
  assert.equal(ev.get(h[7].id).coins, 0, '打輸 0 枚');
  assert.equal(parts[8].monster, 8, '隔天又從 +8 開始');
  assert.equal(r.monsterDailyFull, 5);
  assert.equal(r.monsterExtraWin, 1);
});

test('畫面文字：跟小孩說明規則', () => {
  const T = text.monster;
  for (const k of ['streakDoor', 'readyDoor', 'readySign', 'streakStart', 'streakStartToday', 'streakWin', 'streakToday', 'streakReady', 'streakReset', 'streakCatchAsk', 'streakCatchLead', 'streakLaterNote', 'streakCatchTitle', 'streakCatchDiary']) assert.ok(T[k], k);
  assert.match(T.streakStart, /連續打贏/);
  assert.match(T.streakStart, /重新算/);
});

// 2026-12-15 家長改：學會了的題目 +1、還沒學會的照舊 +8（每天前 5 次）
test('學會了 +1、沒學會 +8：3 題都是學會了的題目（不同 3 天答對）才只有 +1', () => {
  const LF = Date.parse(econRaw.monsterLearnedFrom);
  assert.ok(Number.isFinite(LF) && LF > FROM, 'monsterLearnedFrom 要在 12-12 以後');
  const r = { ...economyRules({ ...econRaw, coinsResetAt: '' }), skillRules: SR };
  assert.equal(r.monsterLearnedFrom, LF);
  const t0 = LF + 3600000;
  const lvl = (at, skills) => ({ id: 'l' + (++seq), at, level: 'jie-6a-en-u4-01', island: 'english', score: 1, total: 1, kind: 'level', blanks: 0, skills });
  const win = (at, skills) => ({ ...fight('octopus', at), skills });
  const h = [
    lvl(t0 - 3 * D, { 'en-date': [1, 0] }), lvl(t0 - 2 * D, { 'en-date': [1, 0] }), lvl(t0 - 2 * D + 60000, { 'en-date': [1, 0] }), // 2 天（同一天算 1 天）
  ];
  const a = win(t0, { 'en-date': [3, 0] }); // 只對 2 天 → 還沒學會 → +8
  const b = win(t0 + D, { 'en-date': [3, 0] }); // 加上剛剛那一天，已經 3 天 → 學會了 → +1
  const c = win(t0 + D + 60000, { 'en-date': [2, 0], 'en-silent': [1, 0] }); // 有一題沒學會 → +8
  const wrong = lvl(t0 + D + 120000, { 'en-date': [0, 1] }); // 又寫錯 → 重新算
  const d = win(t0 + D + 180000, { 'en-date': [3, 0] }); // → +8
  const old = win(FROM + 3600000, { 'en-date': [3, 0] }); // 12-15 以前：照舊 +8
  const w = computeWallet({ history: [old, ...h, a, b, c, wrong, d], rules: r });
  const ev = new Map(w.events.map((e) => [e.id, e]));
  const got = (e) => ev.get(e.id).parts?.known ?? ev.get(e.id).parts?.monster ?? ev.get(e.id).parts?.learned;
  assert.equal(got(old), 8, '以前的照舊');
  assert.equal(got(a), 8, '只對 2 天還沒學會');
  assert.equal(got(b), 1, '3 天都對，學會了');
  assert.deepEqual(Object.keys(ev.get(b.id).parts).filter((k) => k !== 'task'), ['known']);
  assert.equal(got(c), 8, '有一題還沒學會就給 8');
  assert.equal(got(d), 8, '又寫錯就重新算');
  // 學會了的那一場不佔「每天前 5 次」：同一天再打 5 場沒學會的，都還是 +8
  const more = [1, 2, 3, 4, 5].map((k) => win(t0 + D + 200000 + k * 1000, { 'en-pic': [3, 0] }));
  const w2 = computeWallet({ history: [...h, a, b, ...more], rules: r });
  const ev2 = new Map(w2.events.map((e) => [e.id, e]));
  assert.deepEqual(more.map((e) => ev2.get(e.id).parts.monster), [8, 8, 8, 8, 8]);
  // 沒記到題型的一場當作還沒學會
  assert.equal(battleAllKnown(null, knowTracker()), false);
});

test('什麼叫學會：knowTracker 和 skillKnow（畫面用）算出來一樣', () => {
  const t = knowTracker(3, ['level', 'monster']);
  t.add({ kind: 'level', skills: { x: [1, 0] } }, '2026-12-15');
  t.add({ kind: 'retry', skills: { x: [1, 0] } }, '2026-12-16'); // 錯題重練不算
  t.add({ kind: 'level', skills: { x: [1, 0] } }, '2026-12-17');
  assert.equal(t.known('x'), false);
  assert.equal(t.days('x'), 2);
  t.add({ kind: 'monster', skills: { x: [3, 0] } }, '2026-12-18');
  assert.equal(t.known('x'), true);
  const hist = [1, 2, 3].map((k) => ({ id: 'k' + k, at: Date.parse('2026-12-2' + k + 'T10:00:00+08:00'), kind: 'level', skills: { y: [1, 0] } }));
  assert.equal(skillKnow(hist, { rules: SR, now: Date.parse('2026-12-31') }).known('y'), true);
  assert.equal(skillKnow(hist.slice(0, 2), { rules: SR, now: Date.parse('2026-12-31') }).known('y'), false);
});

test('畫面文字：學會 +1、沒學會 +8、什麼叫學會', () => {
  const T = text.monster;
  for (const k of ['coinFull', 'coinKnown', 'learnHow', 'knownWinNote']) assert.ok(T[k], k);
  assert.match(T.learnHow, /不同的 \{d\} 天/);
  assert.match(T.learnHow, /重新算/);
  assert.match(T.coinFull, /\{full\}/);
  assert.match(T.coinKnown, /\{known\}/);
});

console.log('monster-streak: ' + passed + ' 項通過');
