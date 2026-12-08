// 用 Node 跑：node tests/science.test.mjs
// 測試自然科出題模組（engine/generators/science.js）、教材檔（content/words/mei-4a-sci-u3.md）、
// 學習屋重點卡（engine/words.js）、5 關測驗塔、綜合練習與 60 秒搶答賽題庫。
// 2026-12-08：加上姐姐六上第三、四單元（jie-6a-sci-u3、u4，11 關）和礦物硬度、電磁鐵實驗兩種推理題。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadLevels, levelsFor } from '../engine/levels.js';
import { loadBanks, sectionItems } from '../engine/words.js';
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

// ===== 姐姐六上自然 第三單元 變動的大地、第四單元 奇妙的電磁世界（2026-12-08） =====
const jieLevels = levels.filter((l) => l.meta.subject === '自然' && l.meta.kid === '姐姐');
ok(jieLevels.length === 11, '姐姐六上自然共 11 關（第三單元 6 關、第四單元 5 關）');
const { banks: jieBanks, errors: jieBankErrs } = await loadBanks(jieLevels, 'content/words/', readText);
ok(jieBankErrs.length === 0 && jieBanks['jie-6a-sci-u3'] && jieBanks['jie-6a-sci-u4'], '姐姐自然兩份教材檔讀取零錯誤');
const jieCfg = { banks: jieBanks };
const jieMat = [];
let jieCards = 0;
for (const lv of jieLevels) {
  let allOk = true;
  let noDup = true;
  const seen = new Set();
  let first = null;
  for (let seed = 1; seed <= 30; seed++) {
    const m = materialize(lv, { seed: seed * 131 + 7, cfg: jieCfg });
    if (!first) first = m;
    if (m.questions.length !== 8) allOk = false;
    const keys = new Set();
    for (const q of m.questions) {
      const bad = checkQuestion(q);
      if (bad || q.type !== '選擇') { allOk = false; console.error(lv.meta.id, bad, q.text); }
      const k = q.text + '|' + q.options.map((o) => o.text).sort().join('|');
      if (keys.has(k)) noDup = false;
      keys.add(k);
      seen.add(q.text);
    }
  }
  jieMat.push(first);
  ok(allOk, `${lv.meta.id}（${lv.meta.name}）30 次出題皆為 8 題合格選擇題`);
  ok(noDup, `${lv.meta.id} 單次測驗內無重複題目`);
  ok(seen.size >= 14, `${lv.meta.id} 重做題庫多樣性足夠（${seen.size} 種）`);
  const cards = buildCards(first, cardSettings({}));
  jieCards += cards.length;
  ok(cards.length >= 5 && cards.every((c) => c.front && c.answer && c.speech), `${lv.meta.id} 學習卡 ${cards.length} 張且欄位完整`);
}
ok(jieCards >= 60, `姐姐自然學習卡共 ${jieCards} 張`);

// 礦物硬度刻劃推理：答案 100% 正確
const hardOf = new Map(sectionItems(jieBanks['jie-6a-sci-u3'], 'hardness').map((x) => [x.cols[0], Number(x.cols[1])]));
const hLevel = levelCfg(jieLevels.find((l) => l.meta.id === 'jie-6a-sci-u3-05'), jieCfg);
const hr = createRng(20261208);
const hSeen = [0, 0, 0];
let hOk = true;
for (let i = 0; i < 300; i++) {
  const q = generateQuestion('sci-hardness', hr, hLevel);
  const ans = q.options.find((o) => o.correct).text;
  let m;
  if ((m = q.text.match(/^把「(.+?)」和「(.+?)」互相刻劃/))) {
    hSeen[0]++;
    const soft = hardOf.get(m[1]) < hardOf.get(m[2]) ? m[1] : m[2];
    if (ans !== `${soft}的表面有刮痕`) hOk = false;
  } else if (q.text.startsWith('小美做礦物刻劃實驗')) {
    hSeen[1]++;
    const beats = [...q.text.matchAll(/([甲乙丙])和([甲乙丙])互相刻劃，([甲乙丙])的表面有刮痕/g)].map((x) => [x[1] === x[3] ? x[2] : x[1], x[3]]);
    const score = { 甲: 0, 乙: 0, 丙: 0 };
    for (const [h, s] of beats) { score[h]++; score[s]--; }
    const order = Object.keys(score).sort((a, b) => score[b] - score[a]);
    if (beats.length !== 2 || new Set(Object.values(score)).size !== 3) hOk = false;
    const expect = q.text.includes('最軟') ? order[2] : order.join(' ＞ ');
    if (ans !== expect) hOk = false;
  } else if ((m = q.text.match(/最(硬|軟)？$/))) {
    hSeen[2]++;
    const hs = q.options.map((o) => hardOf.get(o.text));
    const target = m[1] === '硬' ? Math.max(...hs) : Math.min(...hs);
    if (hardOf.get(ans) !== target || hs.some((h) => h === undefined)) hOk = false;
  } else hOk = false;
}
ok(hOk && hSeen.every((n) => n >= 50), `礦物硬度三種問法答案全對（${hSeen.join('／')}）`);

// 電磁鐵實驗推理：答案 100% 正確
const mr = createRng(4242);
const mSeen = [0, 0, 0];
let mOk = true;
const parseSetups = (t) => Object.fromEntries([...t.matchAll(/([甲乙丙丁])：(鐵棒|木棒)、(\d+) 圈、(\d) 顆電池(?:串聯)?/g)].map((x) => [x[1], { core: x[2], c: +x[3], b: +x[4] }]));
for (let i = 0; i < 300; i++) {
  const q = generateQuestion('sci-magnet', mr, hLevel);
  const ans = q.options.find((o) => o.correct).text;
  const st = parseSetups(q.text);
  if (q.text.includes('吸起的迴紋針')) {
    mSeen[0]++;
    if (Object.keys(st).length !== 4) mOk = false;
    if (q.text.includes('最少')) { if (st[ans].core !== '木棒') mOk = false; }
    else {
      const a = st[ans];
      if (a.core !== '鐵棒') mOk = false;
      for (const [k, s] of Object.entries(st)) if (k !== ans && s.core === '鐵棒' && !(s.c <= a.c && s.b <= a.b && (s.c < a.c || s.b < a.b))) mOk = false;
    }
  } else if (q.text.includes('應該比較哪兩組')) {
    mSeen[1]++;
    const coil = q.text.includes('線圈圈數');
    const fairOf = (x, y) => { const p = st[x], r = st[y]; return p.core === r.core && (coil ? p.b === r.b && p.c !== r.c : p.c === r.c && p.b !== r.b); };
    for (const o of q.options) { const [x, y] = o.text.split('和'); if (fairOf(x, y) !== o.correct) mOk = false; }
  } else if (q.text.startsWith('用指北針檢查電磁鐵')) {
    mSeen[2]++;
    const m = q.text.match(/電磁鐵的(左端|右端)會吸引指針的「(指南端|指北端)」。(接著把電池的正負極反過來接，)?請問電磁鐵的(左端|右端)/);
    let pole = m[2] === '指南端' ? 'N 極' : 'S 極';
    if (m[1] !== m[4]) pole = pole === 'N 極' ? 'S 極' : 'N 極';
    if (m[3]) pole = pole === 'N 極' ? 'S 極' : 'N 極';
    if (ans !== pole) mOk = false;
  } else mOk = false;
}
ok(mOk && mSeen.every((n) => n >= 50), `電磁鐵實驗三種問法答案全對（${mSeen.join('／')}）`);

// 姐姐自然綜合練習、搶答賽
for (const count of [4, 10, 15]) {
  const mixed = mixLevel([
    { unit: '第三單元 變動的大地', levels: jieLevels.slice(0, 6) },
    { unit: '第四單元 奇妙的電磁世界', levels: jieLevels.slice(6) },
  ], { count, meta: { id: 'jie-6a-sci-mix-' + count, kid: '姐姐', grade: '六上', subject: '自然', name: '自然綜合練習', minutes: 10 }, seed: 77 + count, cfg: jieCfg });
  ok(mixed.questions.length === count && mixed.questions.every((q) => !checkQuestion(q)), `姐姐自然綜合練習 ${count} 題全部合格`);
}
const jiePool = buildPool(jieMat, () => null, 'always');
ok(jiePool.levels.length === 11 && jiePool.sources.length >= 25, `姐姐自然搶答賽涵蓋 11 關、${jiePool.sources.length} 種題型`);
const jieDrawer = createDrawer(jiePool.sources, { seed: 99, cfgOf: (_subj, s) => ({ bank: jieBanks[s.bank] }) });
let jieRaceOk = true;
for (let i = 0; i < 60; i++) { const q = jieDrawer.next(); if (!q || checkQuestion(q) || q.type !== '選擇') jieRaceOk = false; }
ok(jieRaceOk, '姐姐自然搶答賽連續抽出 60 題皆合格');

if (fail.length) {
  console.error('失敗：', fail);
  process.exit(1);
}
console.log(`science: ${pass} 項通過`);
