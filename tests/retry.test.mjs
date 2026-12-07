// 用 Node 跑：node tests/retry.test.mjs
// 錯題重練換數字（2026-12-07 模組 C）：數學換新數字、題庫題選項換位置而且延後、整份都是題庫題時前面加 1 題新題目。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadLevels } from '../engine/levels.js';
import { materialize, levelCfg, generateQuestion, questionKey } from '../engine/generate.js';
import { createRng } from '../engine/rng.js';
import { loadBanks } from '../engine/words.js';
import { buildRetryLevel } from '../engine/retry.js';
import { createSession, setAnswer, grade, wrongIndices } from '../engine/quiz.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}

const root = fileURLToPath(new URL('../', import.meta.url));
const quizConf = JSON.parse(await readFile(root + 'config/quiz.json', 'utf8'));
const { levels: raw } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const islands = JSON.parse(await readFile(root + 'config/subjects.json', 'utf8')).islands;
const { banks } = await loadBanks(raw, root + 'content/words', (p) => readFile(p, 'utf8'));
const genCfg = {};
for (const i of islands) {
  try { genCfg[i.subject] = JSON.parse(await readFile(root + 'config/generators/' + i.code + '.json', 'utf8')); } catch { genCfg[i.subject] = {}; }
  genCfg[i.subject].banks = banks;
}
const R = quizConf.retryRemake || {};
const numberGens = new Set(R.numberGens || []);
// 跟網站（world/main.js）一樣的判斷
const isNumberGen = (g) => !/^(en|zh|sci|soc)-/.test(g) || numberGens.has(g);
const canWarmup = (g) => !(R.noWarmup || []).includes(g);
const regenFor = (subject, seed) => {
  const rng = createRng(seed);
  return (q) => generateQuestion(q.gen, rng.fork(), { ...levelCfg({ meta: { bank: q.bankId } }, genCfg[subject] || {}), _batch: {}, _batchCount: 1 });
};
const plan = (lv, wrong, seed = 7) => buildRetryLevel(lv, wrong, { regen: regenFor(lv.meta.subject, seed), rng: createRng(seed), isNumberGen, canWarmup });

test('config：quiz.json 有 retryRemake（比例尺、鏡子夾角也換數字；造詞造句不加暖身題）', () => {
  assert.ok(numberGens.has('soc-scale') && numberGens.has('sci-mirror-angle'));
  assert.ok((R.noWarmup || []).includes('zh-make-sentence'));
});

const math = raw.find((l) => l.meta.id === 'jie-6a-math-unit-07') || raw.find((l) => l.meta.subject === '數學');
const mLv = materialize(math, { seed: 11, cfg: genCfg['數學'] });

test('數學：錯的題目全部換成同一種題型的新數字，題數一樣、編號 1、2、3', () => {
  const wrong = [0, 2, 3];
  const r = plan(mLv, wrong);
  assert.equal(r.questions.length, 3);
  r.questions.forEach((q, i) => {
    const old = mLv.questions[wrong[i]];
    assert.equal(q.gen, old.gen);
    assert.equal(q.remade, 'number');
    assert.equal(q.fromNo, old.no);
    assert.equal(q.no, String(i + 1));
    assert.notEqual(questionKey(q), questionKey(old));
  });
  // 也不會跟別題錯題、別題新題目一樣
  const keys = [...wrong.map((i) => questionKey(mLv.questions[i])), ...r.questions.map(questionKey)];
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(r.meta.id, mLv.meta.id);
  assert.equal(r.retryOf, mLv.meta.id);
  assert.equal(mLv.questions.length >= 4, true); // 原來那份沒被改
});

test('全站數學題型：每一種都換得出新數字', () => {
  const bad = [];
  for (const l of raw.filter((x) => x.meta.subject === '數學')) {
    const lv = materialize(l, { seed: 21, cfg: genCfg['數學'] });
    const r = plan(lv, lv.questions.map((_, i) => i), 5);
    r.questions.forEach((q) => { if (q.remade !== 'number') bad.push(l.meta.id + ' ' + q.gen); });
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('題庫題（英語、國語、社會、自然）：選項換了位置、點字卡重新洗、前面加 1 題同題型的新題目', () => {
  const bad = [];
  for (const l of raw.filter((x) => x.meta.subject !== '數學')) {
    const lv = materialize(l, { seed: 31, cfg: genCfg[l.meta.subject] });
    const wrong = [0, 1].filter((i) => i < lv.questions.length);
    const r = plan(lv, wrong, 9);
    const shuffled = r.questions.filter((q) => q.remade === 'shuffle' || (q.remade === 'number'));
    if (shuffled.length !== wrong.length) bad.push(l.meta.id + ' 題數不對');
    for (const q of r.questions.filter((x) => x.remade === 'shuffle')) {
      const old = lv.questions.find((o) => o.no === q.fromNo);
      if (q.type === '選擇' && q.options.length > 1 && q.options.map((o) => o.text).join('|') === old.options.map((o) => o.text).join('|')) bad.push(l.meta.id + ' 選項沒換');
      if (q.type === '選擇' && q.options.filter((o) => o.correct).length !== 1) bad.push(l.meta.id + ' 正確答案不見了');
      if (Array.isArray(q.tiles) && q.tiles.length > 1 && q.tiles.join(' ') === old.tiles.join(' ')) bad.push(l.meta.id + ' 字卡沒洗');
    }
    const first = r.questions[0];
    const allBank = r.questions.every((q) => q.remade !== 'number');
    if (allBank && wrong.some((i) => canWarmup(lv.questions[i].gen)) && first.remade !== 'warmup') {
      // 暖身題出不來（題庫太小）可以接受，但要記下來看看
      bad.push(l.meta.id + ' 沒有暖身題');
    }
    if (first.remade === 'shuffle' && wrong.some((i) => canWarmup(lv.questions[i].gen))) bad.push(l.meta.id + ' 原題排在第一題');
  }
  assert.deepEqual(bad.slice(0, 10), []);
});

test('數學和題庫題混在一起（綜合練習）：換數字的先做、選項換位置的排後面、不加暖身題', () => {
  const lv = { meta: { id: 'mix-x', subject: '數學' }, questions: [
    { ...mLv.questions[0] },
    { no: '2', type: '選擇', gen: 'zz-bank', text: '題目', options: [{ text: 'A', correct: true }, { text: 'B' }, { text: 'C' }], tip: 't' },
    { ...mLv.questions[1], no: '3' },
  ] };
  const r = buildRetryLevel(lv, [0, 1, 2], { regen: regenFor('數學', 3), rng: createRng(3), isNumberGen: (g) => g !== 'zz-bank' });
  assert.deepEqual(r.questions.map((q) => q.remade), ['number', 'number', 'shuffle']);
  assert.equal(r.questions[2].options.filter((o) => o.correct).length, 1);
  assert.notEqual(r.questions[2].options.map((o) => o.text).join(''), 'ABC');
});

test('出不出新題目時：數學退回選項換位置，暖身題就不加（不會壞掉）', () => {
  const r = buildRetryLevel(mLv, [0], { regen: () => { throw new Error('x'); }, rng: createRng(1), isNumberGen: () => true });
  assert.equal(r.questions.length, 1);
  assert.equal(r.questions[0].remade, 'shuffle');
});

test('重練的題目可以照常作答判分：新數字的答案算對、全對 perfect', () => {
  const r = plan(mLv, [0, 1]);
  const s = createSession(r, { only: r.questions.map((_, i) => i), now: 0 });
  r.questions.forEach((q, i) => setAnswer(s, q.type === '選擇' ? q.options.findIndex((o) => o.correct) : q.answers[0], i));
  const res = grade(s, r, { now: 1000 });
  assert.equal(res.retry, true);
  assert.equal(res.perfect, true);
  assert.deepEqual(wrongIndices(res), []);
});

console.log('retry: ' + passed + ' 項通過' + (process.exitCode ? '，有失敗' : ''));
