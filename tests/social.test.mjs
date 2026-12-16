// 用 Node 跑：node tests/social.test.mjs
// 測試社會科出題模組（engine/generators/social.js）、教材檔（mei-4a-soc-mid.md、mei-4a-soc-u3.md、mei-4a-soc-u4.md、jie-6a-soc-mid.md、jie-6a-soc-u3.md、jie-6a-soc-u4.md）、
// 原創模擬地圖、統計圖、老街示意圖與月曆 SVG、學習屋重點卡、33 關測驗塔、動態比例尺／排序、綜合練習與 60 秒搶答賽。
import { readFileSync, existsSync } from 'node:fs';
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
const filePath = (u) => fileURLToPath(new URL(u, root));
const readText = async (u) => readFileSync(filePath(u), 'utf8');

const { levels, errors: levelErrs } = await loadLevels('content/levels/', readText);
ok(levelErrs.length === 0, '所有關卡檔讀取零錯誤');

const meiLevels = levels.filter((l) => l.meta.subject === '社會' && l.meta.kid === '妹妹');
const jieLevels = levels.filter((l) => l.meta.subject === '社會' && l.meta.kid === '姐姐');
ok(meiLevels.length === 16, '妹妹四上社會共 16 關（期中 5＋第三單元 5＋第四單元 6）');
ok(jieLevels.length === 17, '姐姐六上社會共 17 關（期中 6＋第三單元 6＋第四單元 5）');
ok(levelsFor(levels, { kid: '妹妹', subject: '社會' }).count === 16, 'levelsFor 正確統計妹妹社會 16 關');
ok(levelsFor(levels, { kid: '姐姐', subject: '社會' }).count === 17, 'levelsFor 正確統計姐姐社會 17 關');

const allSoc = [...meiLevels, ...jieLevels];
const { banks, errors: bankErrs } = await loadBanks(allSoc, 'content/words/', readText);
ok(bankErrs.length === 0, '社會教材檔讀取零錯誤');
ok(!!banks['mei-4a-soc-mid'] && !!banks['jie-6a-soc-mid'], '成功載入四上與六上兩份社會教材檔');
ok(!!banks['jie-6a-soc-u3'] && !!banks['jie-6a-soc-u4'], '成功載入姐姐六上社會第三、四單元教材檔');
ok(!!banks['mei-4a-soc-u3'] && !!banks['mei-4a-soc-u4'], '成功載入妹妹四上社會第三、四單元教材檔');

const socJson = JSON.parse(await readText('config/generators/social.json'));
const cfg = { ...socJson, banks };

// 1. 模擬地圖 SVG 檔案與授權紀錄檢查
for (const svg of ['assets/pics/soc/town-map.svg', 'assets/pics/soc/route-map.svg', 'assets/pics/soc/trash-chart.svg', 'assets/pics/soc/old-street.svg', 'assets/pics/soc/may-calendar.svg']) {
  const p = filePath(svg);
  ok(existsSync(p) && readFileSync(p, 'utf8').includes('<svg'), `${svg} 存在且為合法 SVG`);
}
ok(existsSync(filePath('assets/pics/soc/LICENSE.md')), 'assets/pics/soc/LICENSE.md 存在');
ok((await readText('LICENSES.md')).includes('assets/pics/soc/'), 'LICENSES.md 已收錄社會模擬地圖');

// 2. 全部 11 關跑 30 種隨機種子：題數正確、全合格、不重複、閱讀連答同篇、地圖皆存在
async function verifySuite(suite, label, expectCardCount) {
  let totalCards = 0;
  const materialized = [];
  for (const lv of suite) {
    let allOk = true;
    let noDup = true;
    let samePassageOk = true;
    let mapAssetOk = true;
    const seenPrompts = new Set();
    let matFirst = null;

    for (let seed = 1; seed <= 30; seed++) {
      const m = materialize(lv, { seed: seed * 101 + 17, cfg });
      if (!matFirst) matFirst = m;
      if (m.questions.length !== 8) allOk = false;
      const keys = new Set();
      const passageTitles = new Set();

      for (const q of m.questions) {
        if (checkQuestion(q)) allOk = false;
        if (q.type !== '選擇') allOk = false;
        const k = q.text + '|' + (q.image || '') + '|' + q.options.map((o) => o.text).sort().join('|');
        if (keys.has(k)) noDup = false;
        keys.add(k);
        seenPrompts.add(q.text);

        if (q.gen?.startsWith('soc-reading-')) {
          if (!q.noRace || !q.passageTitle) allOk = false;
          passageTitles.add(q.passageTitle);
        }
        if (q.gen?.startsWith('soc-map-')) {
          if (!q.noRace || !q.widePic || !q.image) mapAssetOk = false;
          else if (!existsSync(filePath(q.image))) mapAssetOk = false;
        }
      }
      if (passageTitles.size > 1) samePassageOk = false;
    }

    materialized.push(matFirst);
    ok(allOk, `${lv.meta.id}（${lv.meta.name}）30 次出題皆為 8 題合格選擇題`);
    ok(noDup, `${lv.meta.id} 單次測驗內無重複題目`);
    ok(samePassageOk, `${lv.meta.id} 閱讀題單次測驗鎖定同篇短文連答`);
    ok(mapAssetOk, `${lv.meta.id} 模擬地圖題寬圖設定與檔案路徑皆正確`);
    ok(seenPrompts.size >= 14, `${lv.meta.id} 重做題庫多樣性足夠（抽到 ${seenPrompts.size} 種不同題目）`);

    const cards = buildCards(matFirst, cardSettings({}));
    totalCards += cards.length;
    ok(cards.length >= 4, `${lv.meta.id} 學習卡共 ${cards.length} 張`);
    ok(
      cards.every((c) => c.front && c.answer && c.speech && c.lang === 'zh' && (!c.image || existsSync(filePath(c.image)))),
      `${lv.meta.id} 學習卡欄位完整、啟用中文朗讀且圖檔有效`,
    );
  }
  ok(totalCards === expectCardCount, `${label}學習卡總數為 ${expectCardCount} 張（實得 ${totalCards} 張）`);
  return materialized;
}

const meiMat = await verifySuite(meiLevels, '妹妹四上社會', 104);
const jieMat = await verifySuite(jieLevels, '姐姐六上社會', 121);

// 3. 學習卡預設一開始就打開
const cardConf = cardSettings(JSON.parse(await readText('config/cards.json')));
ok(ruleFor(null, cardConf, '社會').rule === 'always', '社會科學習卡預設一開始即開放預習');

// 4. 動態比例尺（soc-scale）120 次計算精準度驗證
const rngScale = createRng(20261204);
let scaleFormula = 0;
let scaleReverse = 0;
let scaleRatio = 0;
let scaleCompare = 0;
let scaleMathOk = true;
for (let i = 0; i < 120; i++) {
  const q = generateQuestion('soc-scale', rngScale, cfg);
  if (checkQuestion(q)) { scaleMathOk = false; continue; }
  const ans = q.options.find((o) => o.correct)?.text || '';

  const mFwd = q.text.match(/代表實際距離\s*(\d+)\s*(公尺|公里)」。[\s\S]*?直線距離是\s*(\d+)\s*公分/);
  if (mFwd) {
    scaleFormula++;
    const unit = mFwd[2] === '公里' ? Number(mFwd[1]) * 1000 : Number(mFwd[1]);
    const actual = unit * Number(mFwd[3]);
    const expect = actual >= 1000 && actual % 500 === 0 ? `${actual / 1000} 公里（${actual} 公尺）` : `${actual} 公尺`;
    if (ans !== expect) scaleMathOk = false;
    continue;
  }

  const mRev = q.text.match(/代表實際距離\s*(\d+)\s*公尺」。[\s\S]*?實際距離是\s*(?:[\d.]+\s*公里（)?(\d+)\s*公尺/);
  if (mRev) {
    scaleReverse++;
    const expect = `${Math.round(Number(mRev[2]) / Number(mRev[1]))} 公分`;
    if (ans !== expect) scaleMathOk = false;
    continue;
  }

  const mRat = q.text.match(/寫著「1 : ([\d,]+)」[\s\S]*?圖上是\s*(\d+)\s*公分/);
  if (mRat) {
    scaleRatio++;
    const denom = Number(mRat[1].replace(/,/g, ''));
    const actual = (denom / 100) * Number(mRat[2]);
    const expect = actual >= 1000 && actual % 500 === 0 ? `${actual / 1000} 公里（${actual} 公尺）` : `${actual} 公尺`;
    if (ans !== expect) scaleMathOk = false;
    continue;
  }

  if (q.text.includes('同樣大小的兩張地圖')) {
    scaleCompare++;
    if (q.text.includes('詳細') && ans !== '甲圖比較詳細') scaleMathOk = false;
    if (q.text.includes('涵蓋的') && ans !== '乙圖涵蓋範圍比較大') scaleMathOk = false;
  }
}
ok(
  scaleMathOk && scaleFormula >= 15 && scaleReverse >= 15 && scaleRatio >= 15 && scaleCompare >= 15,
  `動態比例尺四種模式計算 100% 正確（正向 ${scaleFormula}／反向 ${scaleReverse}／比值 ${scaleRatio}／比較 ${scaleCompare}）`,
);

// 5. 歷史排序與步驟排序（soc-order）驗證
const rngOrder = createRng(6688);
let sawSeq = 0;
let sawExtreme = 0;
let sawAdj = 0;
for (let i = 0; i < 60; i++) {
  const q = generateQuestion('soc-order-1', rngOrder, levelCfg(jieLevels[0], cfg));
  if (checkQuestion(q)) ok(false, 'soc-order-1 產出不合格題目');
  if (q.text.includes('由早到晚')) sawSeq++;
  else if (q.text.includes('最早') || q.text.includes('最晚')) sawExtreme++;
  else if (q.text.includes('緊接在')) sawAdj++;
}
ok(sawSeq >= 10 && sawExtreme >= 10 && sawAdj >= 10, `歷史時間排序三種問法皆正常出題（排順序 ${sawSeq}／最值 ${sawExtreme}／前後 ${sawAdj}）`);

// 6. mix.json 設定與四上／六上綜合練習抽題（4／10／15 題）
const mixConf = JSON.parse(await readText('config/mix.json'));
ok(Array.isArray(mixConf.byGrade?.['四上']?.['社會']), 'mix.json 已設定四上社會綜合練習');
ok(Array.isArray(mixConf.byGrade?.['六上']?.['社會']), 'mix.json 已設定六上社會綜合練習');
ok(Array.isArray(mixConf.bySubject?.['社會']), 'mix.json bySubject 已設定社會綜合練習');

for (const [label, suite, prefix, grade, kid] of [
  ['妹妹四上社會', meiLevels, 'mei-4a-soc-mix-', '四上', '妹妹'],
  ['姐姐六上社會', jieLevels, 'jie-6a-soc-mix-', '六上', '姐姐'],
]) {
  for (const count of [4, 10, 15]) {
    const mixed = mixLevel([{ unit: suite[0].meta.unit, levels: suite }], {
      count,
      meta: { id: prefix + count, kid, grade, subject: '社會', name: `${label}綜合練習`, minutes: 12 },
      seed: 777 + count,
      cfg,
    });
    ok(
      mixed.questions.length === count && mixed.questions.every((q) => !checkQuestion(q)),
      `${label}綜合練習 ${count} 題全部合格`,
    );
  }
}

// 6b. 姐姐期末考範圍綜合練習（第三單元＋第四單元一起抽）
{
  const finals = ['jie-6a-soc-u3', 'jie-6a-soc-u4'].map((pre) => jieLevels.filter((l) => l.meta.id.startsWith(pre + '-')));
  ok(finals[0].length === 6 && finals[1].length === 5, '姐姐社會第三單元 6 關、第四單元 5 關');
  ok(finals.every((g) => new Set(g.map((l) => l.meta.unit)).size === 1), '同一單元的關卡 unit 名稱一致（綜合練習才能勾選）');
  const units = finals.map((g) => ({ unit: g[0].meta.unit, levels: g }));
  let finalOk = true;
  for (const count of [4, 10, 15]) {
    for (let seed = 1; seed <= 10; seed++) {
      const mixed = mixLevel(units, { count, meta: { id: 'jie-6a-soc-u3-01-mix-' + count, kid: '姐姐', grade: '六上', subject: '社會', name: '期末綜合', minutes: 12 }, seed: seed * 31 + count, cfg });
      if (mixed.questions.length !== count || mixed.questions.some((q) => checkQuestion(q))) finalOk = false;
    }
  }
  ok(finalOk, '姐姐社會期末考範圍綜合練習 4／10／15 題各 10 次全部合格');
  const exam = JSON.parse(await readText('config/exam.json'));
  const scope = JSON.stringify(exam);
  ok(scope.includes('"jie-6a-soc-u3"') && scope.includes('"jie-6a-soc-u4"'), 'config/exam.json 期末考範圍包含姐姐社會第三、四單元');
  // 看圖題：垃圾量折線圖
  const chartQs = [];
  const rngChart = createRng(4242);
  for (let i = 0; i < 30; i++) chartQs.push(generateQuestion('soc-map-2', rngChart, levelCfg(finals[1][1], cfg)));
  ok(chartQs.every((q) => !checkQuestion(q) && q.widePic && q.noRace && q.image.endsWith('trash-chart.svg')), '第四單元垃圾量折線圖看圖題設定正確');
}

// 6c. 妹妹期末考範圍綜合練習（第三單元＋第四單元一起抽）、老街示意圖和五月月曆看圖題
{
  const finals = ['mei-4a-soc-u3', 'mei-4a-soc-u4'].map((pre) => meiLevels.filter((l) => l.meta.id.startsWith(pre + '-')));
  ok(finals[0].length === 5 && finals[1].length === 6, '妹妹社會第三單元 5 關、第四單元 6 關');
  ok(finals.every((g) => new Set(g.map((l) => l.meta.unit)).size === 1), '妹妹同一單元的關卡 unit 名稱一致（綜合練習才能勾選）');
  const units = finals.map((g) => ({ unit: g[0].meta.unit, levels: g }));
  let finalOk = true;
  for (const count of [4, 10, 15]) {
    for (let seed = 1; seed <= 10; seed++) {
      const mixed = mixLevel(units, { count, meta: { id: 'mei-4a-soc-u3-01-mix-' + count, kid: '妹妹', grade: '四上', subject: '社會', name: '期末綜合', minutes: 12 }, seed: seed * 37 + count, cfg });
      if (mixed.questions.length !== count || mixed.questions.some((q) => checkQuestion(q))) finalOk = false;
    }
  }
  ok(finalOk, '妹妹社會期末考範圍綜合練習 4／10／15 題各 10 次全部合格');
  const scope = await readText('config/exam.json');
  ok(scope.includes('"mei-4a-soc-u3"') && scope.includes('"mei-4a-soc-u4"'), 'config/exam.json 期末考範圍包含妹妹社會第三、四單元');
  for (const [gen, lv, pic, label] of [
    ['soc-map-5', finals[0][4], 'old-street.svg', '第三單元老街示意圖'],
    ['soc-map-6', finals[1][5], 'may-calendar.svg', '第四單元五月月曆'],
  ]) {
    const qs = [];
    const rng = createRng(5151);
    for (let i = 0; i < 30; i++) qs.push(generateQuestion(gen, rng, levelCfg(lv, cfg)));
    ok(qs.every((q) => !checkQuestion(q) && q.widePic && q.noRace && q.image.endsWith(pic)), `${label}看圖題設定正確`);
  }
  // 節日、祭典排序用 kind=date：三種問法都要出現，而且不能出現「歷史」字眼
  {
    const rng = createRng(3131);
    const seen = { seq: 0, ext: 0, adj: 0 };
    let dateOk = true;
    for (let i = 0; i < 60; i++) {
      const q = generateQuestion('soc-order-3', rng, levelCfg(finals[1][2], cfg));
      if (checkQuestion(q) || q.text.includes('歷史') || q.text.includes('步驟')) dateOk = false;
      if (q.text.includes('【日期排序】')) seen.seq++;
      else if (q.text.includes('的日期「最')) seen.ext++;
      else if (q.text.includes('日期緊接在')) seen.adj++;
    }
    ok(dateOk && seen.seq >= 5 && seen.ext >= 5 && seen.adj >= 5, `節日日期排序三種問法正常（排順序 ${seen.seq}／最早最晚 ${seen.ext}／前後 ${seen.adj}）`);
  }
  // 「以上皆是」這類選項會被打亂順序，教材檔不能用
  const raw = (await readText('content/words/mei-4a-soc-u3.md')) + (await readText('content/words/mei-4a-soc-u4.md'));
  ok(!/以上皆/.test(raw), '妹妹第三、四單元教材檔沒有「以上皆是／以上皆可」選項');
}

// 7. 遊戲帳篷 60 秒搶答賽（排除長篇閱讀與模擬地圖）
for (const [label, mats, minLevels] of [
  ['妹妹四上社會', meiMat, 16],
  ['姐姐六上社會', jieMat, 17],
]) {
  const pool = buildPool(mats, () => null, 'always');
  ok(pool.levels.length === minLevels && pool.sources.length >= 14, `${label}搶答賽涵蓋 ${pool.levels.length} 關共 ${pool.sources.length} 種題型`);
  const drawer = createDrawer(pool.sources, { seed: 202612, cfgOf: (_subj, s) => ({ ...socJson, bank: banks[s.bank] }) });
  let raceOk = true;
  for (let i = 0; i < 40; i++) {
    const q = drawer.next();
    if (!q || checkQuestion(q) || q.type !== '選擇' || q.noRace) raceOk = false;
  }
  ok(raceOk, `${label}搶答賽連續抽出 40 題皆合格且自動避開長文與大圖`);
}

if (fail.length) {
  console.error('失敗：', fail);
  process.exit(1);
}
console.log(`social: ${pass} 項通過`);
