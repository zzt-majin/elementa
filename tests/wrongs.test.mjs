// 用 Node 跑：node tests/wrongs.test.mjs
// 錯題本（2026-12-25）：錯題整理、送到後台、Code.gs 寫進「錯題本」工作表
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { wrongList, shortText, WRONG_MAX } from '../engine/wrongs.js';
import { loadLevels } from '../engine/levels.js';
import { loadBanks } from '../engine/words.js';
import { materialize } from '../engine/generate.js';
import { createSession, grade } from '../engine/quiz.js';
import { createCloud, cloudSettings, memoryStore } from '../engine/cloud.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFile(p, 'utf8');
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; } catch (e) { console.error('✗ ' + name + '\n  ' + e.message); process.exitCode = 1; }
}
const labels = JSON.parse(await read(root + 'config/text.json')).quiz.wrongLog;
const pick = { type: '選擇', text: '哪一個最大？', options: [{ text: '3/7' }, { text: '5/7', correct: true }] };

await test('只留答錯、半對、沒寫的；第幾題照畫面的順序', () => {
  const r = wrongList([
    { ok: true, question: pick, givenText: '5/7', rightText: '5/7' },
    { ok: false, question: pick, givenText: '3/7', rightText: '5/7' },
    { ok: false, credit: 0.5, question: { type: '填答', text: 'I like\n it.', speech: 'I like it.', image: 'a.svg' }, givenText: '', rightText: 'I like it.' },
  ], { labels, nameOf: () => '比大小' });
  assert.deepEqual(r[0], { n: 2, skill: '比大小', q: '哪一個最大？ （選項：3/7／5/7）', given: '3/7', right: '5/7' });
  assert.equal(r[1].n, 3);
  assert.equal(r[1].q, 'I like it. （有圖） （朗讀：I like it.）');
  assert.equal(r[1].given, '');
  assert.deepEqual(wrongList(undefined), []);
});

await test('很長的閱讀題留開頭和最後面的問題', () => {
  const s = shortText('【魔術的祕密】' + '很長的短文。'.repeat(200) + '這篇文章的重點是什麼？');
  assert.ok(s.length <= WRONG_MAX.text);
  assert.ok(s.startsWith('【魔術的祕密】') && s.endsWith('這篇文章的重點是什麼？'));
});

await test('全站每一關整份沒寫：每一題都整理得出來，字數不超過', async () => {
  const { levels } = await loadLevels(root + 'content/levels', read);
  const { banks } = await loadBanks(levels, root + 'content/words', read);
  assert.ok(levels.length > 200);
  levels.forEach((l, i) => {
    const m = materialize(l, { seed: 300 + i, cfg: { banks } });
    const res = grade(createSession(m), m);
    const list = wrongList(res.items, { labels });
    assert.equal(list.length, m.questions.length, l.meta.id);
    for (const x of list) {
      assert.ok(x.q && x.q.length <= WRONG_MAX.text, l.meta.id + ' 題目 ' + x.q.length);
      assert.ok(x.right || m.meta.parentCheck, l.meta.id + ' 沒有正確答案');
    }
  });
});

await test('送到後台：整關和錯題重練都送，全對、搶答賽不送', async () => {
  const calls = [];
  const cloud = createCloud({
    settings: cloudSettings({ api: 'https://script.google.com/macros/s/abc/exec' }), store: memoryStore(),
    fetchFn: async (u, o) => { const b = JSON.parse(o.body); calls.push(b); return { json: async () => (b.action === 'login' ? { ok: true, token: 't' } : { ok: true }) }; },
  });
  await cloud.login('姐姐', 'x');
  const base = { kid: '姐姐', level: 'a-1', score: 1, total: 2, used: 9, wrongs: [{ n: 2, q: '題', given: 'a', right: 'b' }] };
  cloud.enqueue(base);
  cloud.enqueue({ ...base, retry: true });
  cloud.enqueue({ ...base, wrongs: [] });
  cloud.enqueue({ ...base, kind: 'game', level: 'game-math' });
  await cloud.flush();
  const s = calls.filter((c) => c.action === 'save');
  assert.deepEqual(s.map((x) => !!x.wrongs), [true, true, false, false]);
});

const gs = await read(root + 'backend/Code.gs');
function backend({ broken = false } = {}) {
  const sheets = { 作答紀錄: [['時間', '', '', '', '', '', '', '', '', '編號', '沒寫題數', '題型對錯']], 進度: [['小孩']], 建設: [['時間']] };
  const sheet = (name) => {
    const rows = sheets[name];
    if (!rows) return null;
    const range = (r, c, nr = 1, nc = 1) => ({
      getValues: () => rows.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc)),
      getDisplayValues: () => rows.slice(r - 1, r - 1 + nr).map((x) => x.slice(c - 1, c - 1 + nc).map(String)),
      getValue: () => rows[r - 1]?.[c - 1] ?? '',
      setValue: (v) => { rows[r - 1][c - 1] = v; },
      setValues: (vs) => {
        assert.equal(vs.length, nr); vs.forEach((v) => assert.equal(v.length, nc));
        vs.forEach((v, i) => { rows[r - 1 + i] = v; });
      },
    });
    return { getDataRange: () => range(1, 1, rows.length, 12), getRange: range, getLastRow: () => rows.length, appendRow: (x) => rows.push(x), setFrozenRows() {} };
  };
  const ss = { getSheetByName: sheet, insertSheet: (n) => { if (broken) throw new Error('壞掉'); sheets[n] = []; return sheet(n); } };
  const env = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    console: { error() {} },
  };
  return { sheets, ...new Function(...Object.keys(env), gs + '\nreturn { save_ };')(...Object.values(env)) };
}
const save = { level: 'a-1', levelName: '比大小', score: 0, total: 3, used: 9, id: 'x1', wrongs: [
  { n: 1, skill: '分數', q: '=1+1', given: '3/7', right: '-5' }, { n: 2, q: '第二題', given: '', right: 'b' }, null, { n: 3 },
] };

await test('Code.gs：自動建立「錯題本」，一題一列，都當文字；同一份不會存兩次', () => {
  const b = backend();
  const { save_, sheets } = b;
  save_('姐姐', save);
  save_('姐姐', save);
  const w = sheets['錯題本'];
  assert.equal(w.length, 3);
  assert.deepEqual(w[0].slice(4, 9), ['第幾題', '題型', '題目', '小孩寫的答案', '正確答案']);
  assert.deepEqual(w[1].slice(1), ['姐姐', '比大小', '整關', 1, "'分數", "'=1+1", "'3/7", "'-5", 'x1']);
  assert.equal(w[2][7], '（沒寫）');
  assert.equal(sheets['作答紀錄'].length, 2);
  save_('姐姐', { ...save, id: 'x2', retry: true });
  assert.equal(w[3][3], '錯題重練');
});

await test('Code.gs：沒有錯題、舊版網站沒送時不建工作表；錯題本寫不進去，成績照樣存', () => {
  const a = backend();
  a.save_('姐姐', { ...save, wrongs: undefined });
  assert.equal(a.sheets['錯題本'], undefined);
  const b = backend({ broken: true });
  assert.equal(b.save_('姐姐', save).ok, true);
  assert.equal(b.sheets['作答紀錄'].length, 2);
  assert.equal(b.sheets['進度'].length, 2);
});

console.log('wrongs: ' + passed + ' 項通過' + (process.exitCode ? '，有失敗' : ''));
