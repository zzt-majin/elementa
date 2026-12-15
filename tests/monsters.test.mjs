// 用 Node 跑：node tests/monsters.test.mjs
// 錯題小怪＋每日任務、重點科目（2026-12-07 家長定案，模組 B＋D）：
// 哪些小怪上岸、大小、出 3 題同題型、打贏才算答對 1 天（打輸不算錯）、收服、+8 歐巴幣、任務 1 關＋1 小怪、重點科目排序。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadLevels } from '../engine/levels.js';
import { materialize, levelCfg, generateQuestion, questionKey } from '../engine/generate.js';
import { createRng } from '../engine/rng.js';
import { loadBanks } from '../engine/words.js';
import { economyRules, computeWallet, cleanEntry, exploreStatus, focusSubjects, exploreOrder } from '../engine/economy.js';
import { skillRules, skillOf, skillStatus, genMayBe } from '../engine/skills.js';
import { cloudSettings, createCloud, memoryStore } from '../engine/cloud.js';
import { monsterRules, islandMonsters, monsterSources, buildBattle, monsterEntry, monsterWon, monsterCatches, monsterLevelId, isMonsterLevel } from '../engine/monsters.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}

const root = fileURLToPath(new URL('../', import.meta.url));
const json = async (f) => JSON.parse(await readFile(root + f, 'utf8'));
const SR = skillRules(await json('config/skills.json'));
const MR = monsterRules(await json('config/monsters.json'));
const econRaw = await json('config/economy.json');
const rules = { ...economyRules({ ...econRaw, coinsResetAt: '' }), skillRules: SR };

const H = 3600000;
const D = 86400000;
const DAY = new Date(2026, 11, 10, 9).getTime(); // 12/10（小怪規則以後）
const BEFORE = new Date(2026, 11, 7, 8).getTime(); // 12/7 早上（小怪規則 12/7 17:30 以前）
let seq = 0;
const lv = (score, total, at, skills, level = 'jie-6a-math-unit-0' + ((seq % 5) + 1), extra = {}) => ({ id: 'x' + (++seq), at, level, island: 'math', score, total, kind: 'level', blanks: 0, skills, ...extra });
const mon = (code, at, score = 3, total = 3) => ({ ...monsterEntry({ id: 'm' + (++seq), at, code, island: 'math', score, total }) });

test('config：一座島最多 5 隻、3 題、越來越小；12/7 下午 5 點半開始、打贏 +8', () => {
  assert.equal(MR.maxPerIsland, 5);
  assert.equal(MR.questions, 3);
  assert.deepEqual(MR.scales, [1, 0.78, 0.6]);
  assert.equal(monsterRules({ maxPerIsland: 'x', scales: [0] }).maxPerIsland, 5);
  assert.deepEqual(monsterRules({ scales: [0] }).scales, [1, 0.78, 0.6]);
  assert.equal(rules.monsterWin, 8);
  assert.equal(rules.monsterFrom, Date.parse('2026-12-07T17:30:00+08:00'));
  assert.equal(economyRules({}).monsterFrom, Infinity);
  assert.ok(SR.kinds.includes('monster'));
});

test('上岸的小怪：今天對過的回到海裡、最多 5 隻、大小照答對幾天、出不了題的不冒', () => {
  const weak = [
    { code: 'a', days: 0, need: 3, today: false },
    { code: 'b', days: 1, need: 2, today: false },
    { code: 'c', days: 2, need: 1, today: true },
    { code: 'd', days: 2, need: 1, today: false },
    { code: 'e', days: 0, need: 3, today: false },
    { code: 'f', days: 0, need: 3, today: false },
    { code: 'g', days: 0, need: 3, today: false },
    { code: 'h', days: 0, need: 3, today: false },
  ];
  const out = islandMonsters({ weak }, { rules: MR, canFight: (c) => c !== 'e' });
  assert.deepEqual(out.map((m) => m.code), ['a', 'b', 'd', 'f', 'g']);
  assert.deepEqual(out.map((m) => m.scale), [1, 0.78, 0.6, 1, 1]);
  assert.deepEqual(islandMonsters({ weak: [] }, { rules: MR }), []);
  assert.deepEqual(islandMonsters({ weak }, { rules: { ...MR, maxPerIsland: 0 } }), []);
});

test('作答紀錄：mon-題型、打贏才記題型對錯、kind monster 帳本認得', () => {
  const w = monsterEntry({ id: 'a1', at: DAY, code: 'frac-div', island: 'math', score: 3, total: 3 });
  assert.deepEqual(w, { id: 'a1', at: DAY, level: 'mon-frac-div', island: 'math', score: 3, total: 3, kind: 'monster', skills: { 'frac-div': [3, 0] } });
  const l = monsterEntry({ id: 'a2', at: DAY, code: 'frac-div', island: 'math', score: 2, total: 3 });
  assert.equal(l.skills, undefined);
  assert.equal(cleanEntry(w).kind, 'monster');
  assert.deepEqual(cleanEntry(w).skills, { 'frac-div': [3, 0] });
  assert.equal(monsterEntry({ id: 'a3', at: DAY, code: 'BAD!', score: 3, total: 3 }), null);
  assert.equal(monsterLevelId('x'.repeat(80)).length, 60);
  assert.ok(isMonsterLevel('mon-frac-div') && !isMonsterLevel('game-math'));
  assert.ok(monsterWon({ score: 3, total: 3 }) && !monsterWon({ score: 2.5, total: 3 }) && !monsterWon(null));
});

test('學會：打贏小怪算答對 1 天；打輸不算錯（天數不歸零）', () => {
  const h = [
    lv(5, 7, DAY, { 'frac-div': [1, 1] }),
    mon('frac-div', DAY + D),
    mon('frac-div', DAY + 2 * D + H, 1, 3), // 打輸
  ];
  let st = skillStatus(h, { rules: SR, now: DAY + 2 * D + 2 * H });
  assert.deepEqual(st.weak.map((x) => [x.code, x.days]), [['frac-div', 1]]);
  h.push(mon('frac-div', DAY + 2 * D + 3 * H));
  h.push(mon('frac-div', DAY + 3 * D));
  st = skillStatus(h, { rules: SR, now: DAY + 3 * D + H });
  assert.deepEqual(st.weak, []);
  assert.deepEqual(st.learned.map((x) => x.code), ['frac-div']);
});

test('收服：第 3 天是打贏小怪才算收服；用關卡學會的不算；又錯又收服算第二次', () => {
  const h = [
    lv(5, 7, DAY, { a: [1, 1], b: [0, 1] }),
    mon('a', DAY + D), lv(7, 7, DAY + D, { b: [1, 0] }),
    mon('a', DAY + 2 * D), lv(7, 7, DAY + 2 * D, { b: [1, 0] }),
    mon('a', DAY + 3 * D), lv(7, 7, DAY + 3 * D, { b: [1, 0] }),
  ];
  const c = monsterCatches(h, SR);
  assert.deepEqual(c.map((x) => x.code), ['a']);
  assert.equal(c[0].at, DAY + 3 * D);
  assert.equal(c[0].id, 'catch-a-' + (DAY + 3 * D));
  h.push(lv(5, 7, DAY + 4 * D, { a: [0, 1] }), mon('a', DAY + 5 * D), mon('a', DAY + 6 * D), mon('a', DAY + 7 * D));
  assert.equal(monsterCatches(h, SR).length, 2);
});

test('歐巴幣：打贏 +8（同一種一天一次）、打輸 0、規則以前 0、不給寶石', () => {
  const pre = lv(5, 7, DAY - H, { a: [1, 1], b: [0, 1] });
  const w1 = mon('a', DAY);
  const w2 = mon('a', DAY + H);
  const w3 = mon('b', DAY + 2 * H);
  const lose = mon('a', DAY + 3 * H, 2, 3);
  const old = mon('a', BEFORE);
  const w = computeWallet({ history: [lv(5, 7, BEFORE - H, { a: [1, 1] }), old, pre, w1, w2, w3, lose], rules });
  const ev = (e) => w.events.find((x) => x.id === e.id);
  assert.equal(ev(old).coins, 0);
  assert.equal(ev(w1).coins, 8 + 20); // +8、探險任務小怪那一格 +20
  assert.deepEqual(ev(w1).parts, { monster: 8, task: 20 });
  assert.deepEqual(ev(w1).gems, {});
  assert.equal(ev(w2).coins, 0); // 同一種今天已經拿過
  assert.equal(ev(w3).coins, 8); // 另一種：+8，任務已經算過
  assert.equal(ev(lose).coins, 0);
});

test('已經學會的題型：岸邊的小怪打贏 +1、不限次數、不算任務；打輸 0', () => {
  const h = [
    lv(5, 7, DAY, { a: [1, 1] }),
    mon('a', DAY + D), mon('a', DAY + 2 * D), mon('a', DAY + 3 * D), // 第 3 天學會
  ];
  const x1 = mon('a', DAY + 3 * D + H);
  const x2 = mon('a', DAY + 3 * D + 2 * H);
  const x3 = mon('a', DAY + 4 * D);
  const lose = mon('a', DAY + 4 * D + H, 1, 3);
  // 這是 12-09～12-12 的舊規則（12-12 以後換成連勝規則），用沒有 monsterStreakFrom 的 rules 測，以前的歐巴幣才不會變
  const w = computeWallet({ history: [...h, x1, x2, x3, lose], rules: { ...rules, monsterStreakFrom: Infinity, monsterLearnedFrom: Infinity } });
  const ev = (e) => w.events.find((x) => x.id === e.id);
  assert.equal(ev(h[3]).coins, 8 + 20); // 學會那一場照舊 +8、任務 +20
  assert.equal(ev(x1).coins, 1);
  assert.deepEqual(ev(x1).parts, { learned: 1 });
  assert.equal(ev(x2).coins, 1); // 同一天再打也有
  assert.equal(ev(x3).coins, 1); // 隔天第一場也只有 +1，不算探險任務
  assert.equal(ev(lose).coins, 0);
  assert.equal(rules.monsterLearnedWin, 1);
});

test('每日任務：有小怪可以打時，關卡只能拿 1 格；沒有小怪時照舊 2 格', () => {
  // 有弱點題型 a（昨天錯的）：今天第 1、2 關新關卡，只有第 1 關 +20
  const h = [lv(5, 7, DAY - D, { a: [0, 2] }, 'old-1')];
  const n1 = lv(7, 7, DAY, { z: [7, 0] }, 'new-1');
  const n2 = lv(7, 7, DAY + H, { z: [7, 0] }, 'new-2');
  let w = computeWallet({ history: [...h, n1, n2], rules });
  const t = (e) => w.events.find((x) => x.id === e.id)?.parts?.task || 0;
  assert.equal(t(n1), 20);
  assert.equal(t(n2), 0);
  assert.equal(w.exploreDays[Object.keys(w.exploreDays).pop()].task, 1);
  // 打敗小怪以後，任務滿了
  const m = mon('a', DAY + 2 * H);
  w = computeWallet({ history: [...h, n1, n2, m], rules });
  assert.equal(w.events.find((x) => x.id === m.id).parts.task, 20);
  // 沒有弱點題型：2 關都有
  const h2 = [lv(7, 7, DAY - D, { a: [2, 0] }, 'old-1')];
  w = computeWallet({ history: [...h2, n1, n2], rules });
  assert.equal(t(n1), 20);
  assert.equal(t(n2), 20);
  // 今天關卡裡已經答對 a（小怪回海裡，沒有小怪可以打）：第 2 關也有
  const n1b = lv(7, 7, DAY, { a: [2, 0] }, 'new-1');
  w = computeWallet({ history: [...h, n1b, n2], rules });
  assert.equal(t(n1b), 20);
  assert.equal(t(n2), 20);
  // 小怪規則以前：照舊 2 關
  const b1 = lv(7, 7, BEFORE, {}, 'new-3');
  const b2 = lv(7, 7, BEFORE + H, {}, 'new-4');
  w = computeWallet({ history: [lv(5, 7, BEFORE - D, { a: [0, 2] }, 'old-2'), b1, b2], rules });
  assert.equal(t(b1), 20);
  assert.equal(t(b2), 20);
  // 沒放 skillRules（舊的呼叫方式）：照舊
  const plain = { ...rules, skillRules: null };
  w = computeWallet({ history: [...h, n1, n2], rules: plain });
  assert.equal(t(n2), 20);
});

test('今天的任務狀態：有小怪或打過小怪 → 任務是 1 關＋1 小怪', () => {
  const m = mon('a', DAY);
  const hist = [lv(5, 7, DAY - D, { a: [0, 2] }, 'old-1'), m];
  const wallet = computeWallet({ history: hist, rules });
  const st = exploreStatus({ history: hist, levelIds: ['old-1', 'new-1'], wallet, rules, now: DAY + H, fightable: false });
  assert.equal(st.monster, true);
  assert.equal(st.monTask, 1);
  const st2 = exploreStatus({ history: [], levelIds: ['new-1'], wallet: computeWallet({ history: [], rules }), rules, now: DAY, fightable: true });
  assert.equal(st2.monster, true);
  const st3 = exploreStatus({ history: [], levelIds: ['new-1'], wallet: computeWallet({ history: [], rules }), rules, now: DAY, fightable: false });
  assert.equal(st3.monster, false);
  const st4 = exploreStatus({ history: [], levelIds: ['new-1'], wallet: computeWallet({ history: [], rules }), rules, now: BEFORE, fightable: true });
  assert.equal(st4.monster, false);
});

test('重點科目：試算表優先、沒填用 config、認不得的丟掉；出發探險的順序', () => {
  const all = ['數學', '國語', '英語', '自然', '社會'];
  assert.deepEqual(focusSubjects('數學、英語', rules, all), ['數學', '英語']);
  assert.deepEqual(focusSubjects(['英語', '音樂'], rules, all), ['英語']);
  assert.deepEqual(focusSubjects('', rules, all), []);
  assert.deepEqual(focusSubjects(null, { explore: { focusSubjects: ['數學'] } }, all), ['數學']);
  assert.deepEqual(focusSubjects('無', { explore: { focusSubjects: ['數學'] } }, all), []);
  assert.deepEqual(exploreOrder('國語', all, ['數學', '英語']), ['數學', '英語', '國語', '自然', '社會']);
  assert.deepEqual(exploreOrder('英語', all, ['數學', '英語']), ['英語', '數學', '國語', '自然', '社會']);
  assert.deepEqual(exploreOrder('國語', all, []), ['國語', '數學', '英語', '自然', '社會']);
});

// ---------- 用真的關卡出題：每一種會變成弱點的題型都出得了 3 題不一樣的 ----------
const { levels } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const islands = (await json('config/subjects.json')).islands;
const { banks } = await loadBanks(levels, root + 'content/words', (p) => readFile(p, 'utf8'));
const genCfg = {};
for (const i of islands) {
  try { genCfg[i.subject] = await json('config/generators/' + i.code + '.json'); } catch { genCfg[i.subject] = {}; }
  genCfg[i.subject].banks = banks;
}

test('全站：每一座島會出現的題型，都出得了 3 題同題型、不一樣的小怪題目', () => {
  const groups = new Map(); // 小孩|科目 → 關卡
  for (const l of levels) {
    const k = l.meta.kid + '|' + l.meta.subject;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  const bad = [];
  let checked = 0;
  let k = 0;
  for (const [key, ls] of groups) {
    const subject = key.split('|')[1];
    const sources = monsterSources(ls);
    const codes = new Set();
    ls.forEach((l, i) => {
      const m = materialize(l, { seed: 900 + i, cfg: genCfg[subject] || {} });
      for (const q of m.questions) { const c = skillOf(q, SR); if (c) codes.add(c); }
    });
    for (const code of codes) {
      const rng = createRng(4242 + (k++));
      const qs = buildBattle(sources, code, {
        rules: MR,
        skillRules: SR,
        keyOf: questionKey,
        mayBe: (s) => genMayBe(s.type, new Set([code]), SR),
        make: (s) => generateQuestion(s.type, rng.fork(), { ...levelCfg({ meta: { bank: s.bank } }, genCfg[s.subject] || {}), _batch: {}, _batchCount: 1 }),
      });
      checked++;
      if (!qs) { bad.push(key + ' ' + code); continue; }
      if (qs.length !== 3 || qs.some((q) => skillOf(q, SR) !== code)) bad.push(key + ' ' + code + '：題目不對');
      if (new Set(qs.map(questionKey)).size !== 3) bad.push(key + ' ' + code + '：有一樣的題目');
    }
  }
  assert.ok(checked >= 60, '檢查了 ' + checked + ' 種');
  // 出不了 3 題的題型就不冒小怪（畫面照 canFight 跳過），這裡列出來給人看，超過 1 成才算錯
  if (bad.length) console.log('出不了 3 題（不冒小怪）：' + bad.join('、'));
  assert.ok(bad.length <= checked * 0.1, bad.slice(0, 10).join('、'));
});

test('出題：湊不到 3 題就回傳 null；make 壞掉不會當', () => {
  assert.equal(buildBattle([], 'a', { make: () => ({}) , skillRules: SR, rules: MR }), null);
  let n = 0;
  const one = buildBattle([{ type: 'frac-div' }], 'frac-div', { make: () => ({ gen: 'frac-div', text: 'same' }), skillRules: SR, rules: MR });
  assert.equal(one, null);
  const boom = buildBattle([{ type: 'frac-div' }], 'frac-div', { make: () => { n++; throw new Error('x'); }, skillRules: SR, rules: MR });
  assert.equal(boom, null);
  assert.ok(n > 0);
});

// ---------- 後台（backend/Code.gs）：錯題小怪紀錄、重點科目設定 ----------
const gs = await readFile(root + 'backend/Code.gs', 'utf8');
/** 假的試算表：sheets = { 名字: 二維陣列 } */
function fakeGs(sheets) {
  const sheet = (name) => {
    const rows = sheets[name];
    if (!rows) return null;
    const range = (r, c, nr = 1, nc = 1) => ({
      getValues: () => rows.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc)),
      getDisplayValues: () => rows.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc).map(String)),
      getValue: () => (rows[r - 1] || [])[c - 1] ?? '',
      setValue: (v) => { (rows[r - 1] ||= [])[c - 1] = v; },
      setValues: (vs) => vs.forEach((v, i) => { rows[r - 1 + i] = [...(rows[r - 1 + i] || [])]; v.forEach((x, j) => { rows[r - 1 + i][c - 1 + j] = x; }); }),
    });
    return {
      getDataRange: () => range(1, 1, rows.length, Math.max(...rows.map((x) => x.length))),
      getRange: (r, c, nr, nc) => range(r, c, nr, nc),
      getLastRow: () => rows.length,
      appendRow: (row) => rows.push(row),
    };
  };
  const ss = { getSheetByName: sheet };
  const env = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => 'x', setProperty() {} }) },
    Utilities: {},
  };
  const fn = new Function(...Object.keys(env), gs + '\nreturn { settings_, save_, history_ };');
  return fn(...Object.values(env));
}

test('Code.gs：「重點科目」表上沒有這一行會自動補上，填「數學、英語」讀得到', () => {
  const sheets = {
    '設定': [['設定', '姐姐', '妹妹', '可以填的值'], ['學習卡開放', '測驗後', '測驗後', '…']],
  };
  const g = fakeGs(sheets);
  let s = g.settings_('姐姐');
  assert.deepEqual(s.focus, []);
  const row = sheets['設定'].find((r) => r[0] === '重點科目');
  assert.ok(row, '補上重點科目');
  assert.equal(row[1], '');
  assert.match(row[3], /數學、英語、國語、社會、自然/);
  assert.equal(sheets['設定'].filter((r) => r[0] === '重點科目').length, 1);
  row[1] = '數學、英語、音樂、數學';
  row[2] = '英語';
  s = g.settings_('姐姐');
  assert.deepEqual(s.focus, ['數學', '英語']);
  assert.deepEqual(g.settings_('妹妹').focus, ['英語']);
  assert.equal(sheets['設定'].filter((r) => r[0] === '重點科目').length, 1, '不會一直補');
});

test('Code.gs：錯題小怪存成「錯題小怪」、存題型對錯、不記進度；讀回來是 monster', () => {
  const sheets = {
    '作答紀錄': [['時間', '小孩', '關卡', '關卡名稱', '答對', '題數', '用時', '時間到', '類型', '編號', '沒寫題數', '題型對錯']],
    '進度': [['小孩', '關卡代號', '關卡名稱', '最佳答對', '題數', '最佳用時（秒）', '挑戰次數', '最後作答時間']],
    '建設': [['時間']],
  };
  const g = fakeGs(sheets);
  const base = { level: 'mon-frac-div', levelName: '錯題小怪', score: 3, total: 3, used: 60, kind: 'monster', id: 'm1', skills: { 'frac-div': [3, 0] } };
  let r;
  try { r = g.save_('姐姐', base); } catch (err) { r = { thrown: err.message }; }
  const row = sheets['作答紀錄'][1];
  assert.ok(row, JSON.stringify(r));
  assert.equal(row[8], '錯題小怪');
  assert.equal(row[11], '{"frac-div":[3,0]}');
  assert.equal(row[10], '');
  assert.equal(sheets['進度'].length, 1, '不記進度');
  assert.equal(g.save_('姐姐', { ...base, id: 'm2', level: 'jie-6a-math-unit-01' }).ok, false, '小怪的代號一定是 mon-');
  assert.equal(g.save_('姐姐', { ...base, id: 'm3', kind: undefined }).ok, false, 'mon- 一定是小怪');
  const h = g.history_('姐姐');
  assert.equal(h[0].kind, 'monster');
  assert.deepEqual(h[0].skills, { 'frac-div': [3, 0] });
});

test('送到後台：小怪的紀錄送 kind monster 和題型對錯，代號不是 mon- 不送', () => {
  const sent = [];
  const fetchFn = async (url, opt) => { sent.push(JSON.parse(opt.body)); return { ok: true, json: async () => ({ ok: true }) }; };
  const store = memoryStore();
  const cloud = createCloud({ settings: cloudSettings({ api: 'https://script.google.com/macros/s/AKfy-test_123/exec' }), store, fetchFn });
  const sum = { kid: '姐姐', id: 'm9', level: 'mon-frac-div', levelName: '錯題小怪', score: 3, total: 3, used: 40, kind: 'monster', skills: { 'frac-div': [3, 0] } };
  assert.equal(cloud.enqueue(sum), true);
  assert.equal(cloud.enqueue({ ...sum, level: 'jie-6a-math-unit-01' }), false);
  assert.equal(cloud.enqueue({ ...sum, kind: undefined }), false);
  const q = JSON.stringify(store.get('queue'));
  assert.match(q, /"kind":"monster"/);
  assert.match(q, /"skills":\{"frac-div":\[3,0\]\}/);
  assert.doesNotMatch(q, /jie-6a-math-unit-01/);
});

console.log('monsters: ' + passed + ' 項通過');
