// 用 Node 跑：node tests/science.test.mjs
// 測試自然科出題模組（engine/generators/science.js）、教材檔（content/words/mei-4a-sci-u3.md）、
// 學習屋重點卡（engine/words.js）、5 關測驗塔、綜合練習與 60 秒搶答賽題庫。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadLevels, levelsFor } from '../engine/levels.js';
import { loadBanks } from '../engine/words.js';
import { materialize, checkQuestion, mixLevel, levelCfg, generateQuestion } from '../engine/generate.js';
import { createRng } from '../engine/rng.js';
import { cardSettings, ruleFor, buildCards } from '../engine/cards.js';
import { buildPool, createDrawer } from '../games/quiz-race/race.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

const root = new URL('..', import.meta.url);
const readText = async (u) => readFileSync(fileURLToPath(new URL(u, root)), 'utf8');

const { levels, errors: levelErrs } = await loadLevels('content/levels/', readText);
ok(levelErrs.length === 0, '所有關卡檔讀取零錯誤');

const sciLevels = levels.filter((l) => l.meta.subject === '自然' && l.meta.kid === '妹妹');
ok(sciLevels.length === 5, '妹妹四上自然第三單元共 5 關');
ok(levelsFor(levels, { kid: '妹妹', subject: '自然' }).count === 5, 'levelsFor 正確統計妹妹自然 5 關');

const { banks, errors: bankErrs } = await loadBanks(sciLevels, 'content/words/', readText);
ok(bankErrs.length === 0, '自然教材檔讀取零錯誤');
ok(!!banks['mei-4a-sci-u3'], '成功載入 mei-4a-sci-u3 教材檔');

const cfg = { banks };

// 1. 每一關跑 30 種隨機種子：題數正確、全合格、不重複、有學習卡
let totalCards = 0;
const materialized = [];
for (const lv of sciLevels) {
  let allOk = true;
  let noDup = true;
  const seenPrompts = new Set();
  let matFirst = null;
  for (let seed = 1; seed <= 30; seed++) {
    const m = materialize(lv, { seed: seed * 97 + 13, cfg });
    if (!matFirst) matFirst = m;
    if (m.questions.length !== 8) allOk = false;
    const keys = new Set();
    for (const q of m.questions) {
      if (checkQuestion(q)) allOk = false;
      if (q.type !== '選擇') allOk = false;
      const k = q.text + '|' + q.options.map((o) => o.text).sort().join('|');
      if (keys.has(k)) noDup = false;
      keys.add(k);
      seenPrompts.add(q.text);
    }
  }
  materialized.push(matFirst);
  ok(allOk, `${lv.meta.id}（${lv.meta.name}）30 次出題皆為 8 題合格選擇題`);
  ok(noDup, `${lv.meta.id} 單次測驗內無重複題目`);
  ok(seenPrompts.size >= 14, `${lv.meta.id} 重做題庫多樣性足夠（抽到 ${seenPrompts.size} 種不同題目）`);

  const cards = buildCards(matFirst, cardSettings({}));
  totalCards += cards.length;
  ok(cards.length >= 5, `${lv.meta.id} 學習卡共 ${cards.length} 張`);
  ok(cards.every((c) => c.front && c.answer && c.speech && c.lang === 'zh'), `${lv.meta.id} 學習卡欄位完整且啟用中文朗讀`);
}
ok(totalCards >= 30, `自然第三單元學習卡總數充足（共 ${totalCards} 張）`);

// 2. 學習卡預設一開始就打開
const cardConf = cardSettings(JSON.parse(await readText('config/cards.json')));
ok(ruleFor(null, cardConf, '自然').rule === 'always', '自然科學習卡預設一開始即開放預習');

// 3. 兩面鏡子夾角公式驗證（360 ÷ 夾角 - 1 與平行無限多）
const rng = createRng(20261203);
let sawFormula = 0;
let sawParallel = 0;
let formulaOk = true;
for (let i = 0; i < 80; i++) {
  const q = generateQuestion('sci-mirror-angle', rng, levelCfg(sciLevels[4], cfg));
  const ans = q.options.find((o) => o.correct)?.text || '';
  const m = q.text.includes('360 ÷') ? q.text.match(/夾角是\s*(\d+)\s*度/) : null;
  if (m) {
    sawFormula++;
    const expect = `${Math.round(360 / Number(m[1])) - 1} 個`;
    if (ans !== expect) formulaOk = false;
  }
  if (q.text.includes('平行面對面')) {
    sawParallel++;
    if (ans !== '無限多個') formulaOk = false;
  }
}
ok(sawFormula >= 20 && sawParallel >= 3 && formulaOk, '兩面鏡子夾角公式與平行對放計算 100% 正確');

// 4. 綜合練習抽題（4／10／15 題）
for (const count of [4, 10, 15]) {
  const mixed = mixLevel([{ unit: '第三單元 有趣的聲光現象', levels: sciLevels }], {
    count,
    meta: { id: 'mei-4a-sci-mix-' + count, kid: '妹妹', grade: '四上', subject: '自然', name: '自然綜合練習', minutes: 10 },
    seed: 555 + count,
    cfg,
  });
  ok(mixed.questions.length === count && mixed.questions.every((q) => !checkQuestion(q)), `自然綜合練習 ${count} 題全部合格`);
}

// 5. 遊戲帳篷 60 秒搶答賽題庫
const pool = buildPool(materialized, () => null, 'always');
ok(pool.levels.length === 5 && pool.sources.length >= 12, `搶答賽涵蓋 5 關共 ${pool.sources.length} 種題型`);
const drawer = createDrawer(pool.sources, { seed: 2026, cfgOf: (_subj, s) => ({ bank: banks[s.bank] }) });
let raceOk = true;
for (let i = 0; i < 30; i++) {
  const q = drawer.next();
  if (!q || checkQuestion(q) || q.type !== '選擇') raceOk = false;
}
ok(raceOk, '自然搶答賽連續抽出 30 題皆合格');

if (fail.length) {
  console.error('失敗：', fail);
  process.exit(1);
}
console.log(`science: ${pass} 項通過`);
