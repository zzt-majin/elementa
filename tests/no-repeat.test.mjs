// 用 Node 跑：node tests/no-repeat.test.mjs
// 同一份考卷不能出現同一題（2026-12-05 修）：題目一樣、正確答案一樣，就算錯的選項不一樣也算重複。
// 全部有 make 的關卡各出 40 份、每科每個小孩的綜合練習（4／10／15 題）各出 40 份來檢查。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadLevels } from '../engine/levels.js';
import { loadBanks } from '../engine/words.js';
import { materialize, mixLevel, sameQuestionKey } from '../engine/generate.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}
const ROOT = new URL('../', import.meta.url);
const ft = (u) => readFile(new URL(u.replace(/^\.\//, ''), ROOT), 'utf8');
const { levels } = await loadLevels('content/levels/', ft);
const { banks } = await loadBanks(levels, 'content/words/', ft);
const files = { 數學: 'math', 英語: 'english', 社會: 'social', 自然: 'science', 國語: 'chinese' };
const cfgs = {};
for (const [s, f] of Object.entries(files)) cfgs[s] = JSON.parse(await ft('config/generators/' + f + '.json').catch(() => '{}'));
const dupOf = (qs) => { const k = qs.map(sameQuestionKey); return k.find((x, i) => k.indexOf(x) !== i); };

test('sameQuestionKey：同一句錯別字題、錯的選項不同，也算同一題', () => {
  const a = { text: '下面句子有一個錯別字…如釋重父', options: [{ text: '父 → 負', correct: true }, { text: '弟 → 以' }, { text: '證 → 作' }] };
  const b = { text: '下面句子有一個錯別字…如釋重父', options: [{ text: '如 → 再' }, { text: '父 → 負', correct: true }, { text: '感 → 做' }] };
  const c = { text: '哪一個字的部首和其他三個不同？', options: [{ text: '河', correct: true }] };
  const d = { text: '哪一個字的部首和其他三個不同？', options: [{ text: '松', correct: true }] };
  assert.equal(sameQuestionKey(a), sameQuestionKey(b));
  assert.notEqual(sameQuestionKey(c), sameQuestionKey(d));
});

test('每一關出 40 份，都沒有重複的題目', () => {
  for (const l of levels.filter((x) => x.meta.make)) {
    const cfg = { ...cfgs[l.meta.subject], banks };
    for (let s = 1; s <= 40; s++) {
      const d = dupOf(materialize(l, { seed: s, cfg }).questions);
      assert.ok(!d, l.meta.id + '（seed ' + s + '）重複：' + String(d).slice(0, 40));
    }
  }
});

test('綜合練習出 40 份，都沒有重複的題目', () => {
  for (const kid of ['姐姐', '妹妹']) for (const subj of Object.keys(files)) {
    const units = new Map();
    for (const l of levels.filter((x) => x.meta.kid === kid && x.meta.subject === subj && x.meta.make)) {
      if (!units.has(l.meta.unit)) units.set(l.meta.unit, []);
      units.get(l.meta.unit).push(l);
    }
    if (!units.size) continue;
    for (let s = 1; s <= 40; s++) for (const count of [4, 10, 15]) {
      const m = mixLevel([...units].map(([unit, lv]) => ({ unit, levels: lv })), { count, seed: s, cfg: { ...cfgs[subj], banks }, meta: { id: 'x-mix-' + count, subject: subj, kid } });
      const d = dupOf(m.questions);
      assert.ok(!d, kid + subj + '綜合練習 ' + count + ' 題（seed ' + s + '）重複：' + String(d).slice(0, 40));
    }
  }
});

console.log(process.exitCode ? passed + ' 項通過，有失敗' : 'no-repeat: ' + passed + ' 項通過');
