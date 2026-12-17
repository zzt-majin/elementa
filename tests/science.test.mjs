// 用 Node 跑：node tests/science.test.mjs
// 測試自然科出題模組（engine/generators/science.js）、教材檔（content/words/mei-4a-sci-u3.md）、
// 學習屋重點卡（engine/words.js）、5 關測驗塔、綜合練習與 60 秒搶答賽題庫。
// 2026-12-17：加上妹妹四上第四單元（mei-4a-sci-u4，5 關）和看圖電路題（sci-circuit-*，從圖的 data-* 讀回接法重算答案）。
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

const sciLevels = levels.filter((l) => l.meta.subject === '自然' && l.meta.kid === '妹妹' && l.meta.id.startsWith('mei-4a-sci-u3'));
ok(sciLevels.length === 5, '妹妹四上自然第三單元共 5 關');
ok(levelsFor(levels, { kid: '妹妹', subject: '自然' }).count === 10, 'levelsFor 正確統計妹妹自然 10 關（第三、四單元各 5 關）');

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

// ===== 妹妹四上自然 第四單元 好玩的電路（2026-12-17） =====
const u4Levels = levels.filter((l) => l.meta.id.startsWith('mei-4a-sci-u4'));
ok(u4Levels.length === 5, '妹妹第四單元共 5 關');
const { banks: u4Banks, errors: u4Errs } = await loadBanks(u4Levels, 'content/words/', readText);
ok(u4Errs.length === 0 && !!u4Banks['mei-4a-sci-u4'], 'mei-4a-sci-u4 教材檔讀取零錯誤');
const u4Cfg = { banks: u4Banks };
const u4Mat = [];
let u4Cards = 0;
let picQs = 0;
for (const lv of u4Levels) {
  let allOk = true;
  let noDup = true;
  let picOk = true;
  const seen = new Set();
  let first = null;
  for (let seed = 1; seed <= 30; seed++) {
    const m = materialize(lv, { seed: seed * 113 + 5, cfg: u4Cfg });
    if (!first) first = m;
    if (m.questions.length !== 8) allOk = false;
    const keys = new Set();
    for (const q of m.questions) {
      const bad = checkQuestion(q);
      if (bad || q.type !== '選擇') { allOk = false; console.error(lv.meta.id, bad, q.text); }
      const k = q.text + '|' + (q.image || '') + '|' + q.options.map((o) => o.text).sort().join('|');
      if (keys.has(k)) noDup = false;
      keys.add(k);
      seen.add(q.text + (q.image || ''));
      if (q.image) { picQs++; if (!q.noRace || !q.image.startsWith('data:image/svg+xml')) picOk = false; }
    }
  }
  u4Mat.push(first);
  ok(allOk, `${lv.meta.id}（${lv.meta.name}）30 次出題皆為 8 題合格選擇題`);
  ok(noDup, `${lv.meta.id} 單次測驗內無重複題目`);
  ok(seen.size >= 14, `${lv.meta.id} 重做題庫多樣性足夠（${seen.size} 種）`);
  ok(picOk, `${lv.meta.id} 有圖的題目都是 SVG 而且不進搶答賽`);
  const cards = buildCards(first, cardSettings({}));
  u4Cards += cards.length;
  ok(cards.length >= 6 && cards.every((c) => c.front && c.answer && c.speech), `${lv.meta.id} 學習卡 ${cards.length} 張且欄位完整`);
}
ok(picQs >= 200, `第四單元看圖題有出現（${picQs} 題）`);
ok(u4Cards >= 40, `第四單元學習卡共 ${u4Cards} 張（含延伸閱讀）`);

// 看圖電路題：從圖的 data-* 讀回每一格的接法，自己重算答案
const cellsOf = (q) => {
  const svg = decodeURIComponent(q.image.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
  return [...svg.matchAll(/<g transform='translate\([^']*\)' data-label='([^']*)' ([^>]*)>/g)].map((m) => {
    const a = Object.fromEntries([...m[2].matchAll(/data-([a-z]+)='([^']*)'/g)].map((x) => [x[1], x[2]]));
    return { label: m[1], ...a };
  });
};
const BR = { S1: 2, CS: 3, CP: 2, BS: 1, BP: 2 };
const litOf = (c) => {
  const w = c.light.split(',');
  if (w.some((x) => x.endsWith('x'))) return false;
  return w[0][0] !== w[1][0] && w[0][1] !== w[1][1];
};
const u4Rng = createRng(20261217);
const u4Lv = levelCfg(u4Levels[0], u4Cfg);
const seenKinds = {};
let circuitOk = true;
const bad = (why, q) => { circuitOk = false; console.error('電路題錯：', why, q.text); };
for (let i = 0; i < 400; i++) {
  for (const type of ['sci-circuit-light', 'sci-circuit-cell', 'sci-circuit-bulb', 'sci-circuit-motor']) {
    const q = generateQuestion(type, u4Rng, u4Lv);
    const ans = q.options.filter((o) => o.correct);
    if (ans.length !== 1) { bad('正解不是剛好一個', q); continue; }
    const a = ans[0].text;
    const cells = cellsOf(q);
    const key = type + '|' + q.text;
    seenKinds[key] = (seenKinds[key] || 0) + 1;
    const lab = (pred) => cells.filter(pred).map((c) => c.label);
    if (q.text.startsWith('下面四種接法，哪一個燈泡會亮')) {
      const l = lab(litOf); if (l.length !== 1 || l[0] !== a) bad('會亮', q);
    } else if (q.text.startsWith('下面四種接法，哪一個燈泡「不會」亮')) {
      const l = lab((c) => !litOf(c)); if (l.length !== 1 || l[0] !== a) bad('不會亮', q);
    } else if (q.text.startsWith('照圖這樣接')) {
      if (litOf(cells[0]) !== a.startsWith('會亮')) bad('一格會不會亮', q);
    } else if (q.text.includes('哪一個電路的燈泡最亮') || q.text.includes('哪一個電路的燈泡最暗')) {
      const vals = cells.map((c) => BR[c.c]);
      const t = q.text.includes('最亮') ? Math.max(...vals) : Math.min(...vals);
      const l = lab((c) => BR[c.c] === t);
      if (cells.length !== 4 || l.length !== 1 || l[0] !== a) bad('四格比亮度', q);
    } else if (q.text.startsWith('甲、乙兩個電路')) {
      const [x, y] = cells.map((c) => BR[c.c]);
      if (a !== (x === y ? '一樣亮' : x > y ? '甲' : '乙')) bad('兩格比亮度', q);
    } else if (q.text.includes('兩個電池是怎樣連接')) {
      if (a !== { CS: '電池串聯', CP: '電池並聯' }[cells[0].c]) bad('電池接法', q);
    } else if (q.text.includes('兩個燈泡是怎樣連接')) {
      if (a !== { BS: '燈泡串聯', BP: '燈泡並聯' }[cells[0].c]) bad('燈泡接法', q);
    } else if (q.text.startsWith('和只接一個電池') || q.text.startsWith('和只接一個燈泡')) {
      if (a !== ({ 3: '比較亮', 2: '一樣亮', 1: '比較暗' })[BR[cells[0].c]]) bad('和一個比', q);
    } else if (q.text.includes('沒有接好（斷開了）')) {
      if (cells[0].gap !== 'bot' || a !== (cells[0].c === 'CS' ? '不會亮' : '還會亮')) bad('斷一段', q);
    } else if (q.text.includes('打叉的燈泡壞掉了')) {
      if (cells[0].broken === '-1' || a !== (cells[0].c === 'BS' ? '不會亮' : '還會亮')) bad('壞一個', q);
    } else if (q.text.startsWith('甲的小馬達')) {
      if (a !== (cells[0].flip === cells[1].flip ? '和甲一樣的方向' : '和甲相反的方向')) bad('馬達方向', q);
    } else if (q.text.includes('小馬達轉得最快')) {
      const l = lab((c) => c.c === 'MCS' && !c.gap); if (l.length !== 1 || l[0] !== a) bad('最快', q);
    } else if (q.text.includes('小馬達「不會」轉')) {
      const l = lab((c) => !!c.gap); if (l.length !== 1 || l[0] !== a) bad('不會轉', q);
    } else bad('沒見過的問法', q);
  }
}
ok(circuitOk, '看圖電路題 1600 題答案全部和圖一致');
ok(Object.keys(seenKinds).length >= 14 && Object.values(seenKinds).every((n) => n >= 20), `看圖電路題每種問法都有出現（${Object.keys(seenKinds).length} 種）`);

// 第四單元綜合練習、搶答賽（搶答賽只用文字題）
for (const count of [4, 10, 15]) {
  const mixed = mixLevel([
    { unit: '第三單元 有趣的聲光現象', levels: sciLevels },
    { unit: '第四單元 好玩的電路', levels: u4Levels },
  ], { count, meta: { id: 'mei-4a-sci-mix2-' + count, kid: '妹妹', grade: '四上', subject: '自然', name: '自然綜合練習', minutes: 10 }, seed: 31 + count, cfg: { banks: { ...banks, ...u4Banks } } });
  ok(mixed.questions.length === count && mixed.questions.every((q) => !checkQuestion(q)), `妹妹自然兩單元綜合練習 ${count} 題全部合格`);
}
const u4Pool = buildPool(u4Mat, () => null, 'always');
ok(u4Pool.levels.length === 5 && u4Pool.sources.length >= 12, `第四單元搶答賽涵蓋 5 關、${u4Pool.sources.length} 種題型`);
const u4Drawer = createDrawer(u4Pool.sources, { seed: 1217, cfgOf: (_subj, s) => ({ bank: u4Banks[s.bank] }) });
let u4RaceOk = true;
for (let i = 0; i < 60; i++) { const q = u4Drawer.next(); if (!q || checkQuestion(q) || q.type !== '選擇' || q.image) u4RaceOk = false; }
ok(u4RaceOk, '第四單元搶答賽連續抽出 60 題皆合格、沒有看圖題');

if (fail.length) {
  console.error('失敗：', fail);
  process.exit(1);
}
console.log(`science: ${pass} 項通過`);
