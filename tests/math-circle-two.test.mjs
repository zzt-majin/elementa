// 用 Node 跑：node tests/math-circle-two.test.mjs
// 測試 2026-12-04 新增：姐姐六上數學單元 6「圓周率與圓周長」(關 19~21) 與單元 5「兩量關係錯題強化」(關 22~23)、
// 11 種動態產生器數學重算驗證、32 張公式避雷學習卡、綜合練習與 60 秒數學搶答賽題庫。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadLevels, levelsFor } from '../engine/levels.js';
import { loadBanks } from '../engine/words.js';
import { materialize, checkQuestion, generateQuestion, mixLevel } from '../engine/generate.js';
import { createRng } from '../engine/rng.js';
import { cardSettings, buildCards } from '../engine/cards.js';
import { buildPool, createDrawer } from '../games/quiz-race/race.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

const root = new URL('..', import.meta.url);
const readText = async (u) => readFileSync(fileURLToPath(new URL(u, root)), 'utf8');

const { levels, errors: levelErrs } = await loadLevels('content/levels/', readText);
ok(levelErrs.length === 0, '所有關卡檔讀取零錯誤');

const jieMath = levels.filter((l) => l.meta.kid === '姐姐' && l.meta.subject === '數學');
const newIds = ['jie-6a-math-unit-19', 'jie-6a-math-unit-20', 'jie-6a-math-unit-21', 'jie-6a-math-unit-22', 'jie-6a-math-unit-23'];
const newLevels = newIds.map((id) => jieMath.find((l) => l.meta.id === id)).filter(Boolean);
ok(newLevels.length === 5, '成功載入姐姐六上數學新增 5 關（關 19～23）');
ok(levelsFor(levels, { kid: '姐姐', subject: '數學' }).count === 34, '姐姐六上數學總關卡數為 34 關（2027-01-01 加兩量關係大考驗）');

const { banks, errors: bankErrs } = await loadBanks(newLevels, 'content/words/', readText);
ok(bankErrs.length === 0 && !!banks['jie-6a-math-ext'], '數學避雷重點卡教材檔 jie-6a-math-ext.md 載入零錯誤');

const mathCfg = { ...JSON.parse(await readText('config/generators/math.json')), banks };

// 1. 5 關各跑 30 次：題數正確、全合格、不重複、學習卡完整（共 32 張）
let totalCards = 0;
const mats = [];
for (const lv of newLevels) {
  let allOk = true;
  let noDup = true;
  let first = null;
  for (let s = 1; s <= 30; s++) {
    const m = materialize(lv, { seed: s * 73 + 19, cfg: mathCfg });
    if (!first) first = m;
    const keys = new Set();
    for (const q of m.questions) {
      if (checkQuestion(q)) allOk = false;
      const k = q.text + '|' + (q.options || []).map((o) => o.text).sort().join('|');
      if (keys.has(k)) noDup = false;
      keys.add(k);
    }
  }
  mats.push(first);
  ok(allOk, `${lv.meta.id}（${lv.meta.name}）30 次出題全部合格`);
  ok(noDup, `${lv.meta.id} 單次測驗無重複題目`);

  const cards = buildCards(first, cardSettings({}));
  totalCards += cards.length;
  ok(cards.length >= 6, `${lv.meta.id} 學習卡共 ${cards.length} 張`);
  ok(cards.every((c) => c.front && c.answer && c.tip && c.speech && c.lang === 'zh'), `${lv.meta.id} 學習卡欄位完整且啟用中文朗讀`);
}
ok(totalCards === 34, `5 關數學重點避雷學習卡共 34 張（實得 ${totalCards} 張）`);

// 兩量關係大考驗（2027-01-01）：10 題 10 種題型混在一起，每次順序不一樣，關名不透露方法
{
  const lv = jieMath.find((l) => l.meta.id === 'jie-6a-math-u5-01');
  const { banks: b5 } = await loadBanks([lv], 'content/words/', readText);
  const cfg = { ...JSON.parse(await readText('config/generators/math.json')), banks: b5 };
  const types = lv.meta.make.split(',').map((s) => s.trim().split('*')[0]);
  ok(types.length === 10 && new Set(types).size === 10 && types.every((t) => t.startsWith('two-')), '大考驗：10 種不同的兩量關係題型');
  const first = new Set();
  let good = true;
  for (let s = 1; s <= 60; s++) {
    const m = materialize(lv, { seed: s, cfg });
    if (m.questions.length !== 10 || m.questions.some((q, i) => checkQuestion(q) || q.no !== String(i + 1))) good = false;
    first.add(m.questions[0].type + m.questions[0].text.replace(/[\d./％%]+/g, '').slice(0, 12));
  }
  ok(good, '大考驗：60 次出題全部合格、題號照順序');
  ok(first.size >= 6, `大考驗：第 1 題每次不一樣（${first.size} 種）`);
  const a = materialize(lv, { seed: 9, cfg }); const b = materialize(lv, { seed: 9, cfg });
  ok(a.questions.map((q) => q.text).join() === b.questions.map((q) => q.text).join(), '同一個 seed 出一樣的考卷（寫到一半重新整理可以接著寫）');
  ok(buildCards(a, cardSettings({})).length === 6, '大考驗：4 步驟學習卡 6 張');
}

// 2. 圓周長與反求直徑獨立精準數學重算（各 100 題）
const rng = createRng(20261204);
let circumOk = true;
for (let i = 0; i < 100; i++) {
  const q = generateQuestion('circle-circum', rng, mathCfg);
  const m = q.text.match(/(半徑|直徑)\s*(\d+)/);
  const d = m[1] === '半徑' ? Number(m[2]) * 2 : Number(m[2]);
  const expect = Number((d * 3.14).toFixed(2));
  if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) circumOk = false;
}
ok(circumOk, 'circle-circum 100 題圓周長精確重算 100% 一致');

let diamOk = true;
for (let i = 0; i < 100; i++) {
  const q = generateQuestion('circle-diameter', rng, mathCfg);
  const mC = q.text.match(/大約是\s*([\d.]+)/);
  const isRad = q.text.includes('「半徑」');
  const d = Number(mC[1]) / 3.14;
  const expect = isRad ? d / 2 : d;
  if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) diamOk = false;
}
ok(diamOk, 'circle-diameter 100 題反求直徑／半徑精確重算 100% 一致');

let wheelOk = true;
for (let i = 0; i < 100; i++) {
  const q = generateQuestion('circle-wheel', rng, mathCfg);
  const m1 = q.text.match(/半徑」是\s*(\d+)\s*公分[\s\S]*?滾了\s*(\d+)\s*圈/);
  if (m1) {
    const expect = Number((((Number(m1[1]) * 2) * 3.14 * Number(m1[2])) / 100).toFixed(2));
    if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) wheelOk = false;
    continue;
  }
  const m2 = q.text.match(/半徑是\s*(\d+)\s*公分，沿直線騎了\s*(\d+)\s*圈[\s\S]*?半徑是\s*(\d+)\s*公分/);
  if (m2) {
    const expect = (Number(m2[1]) * Number(m2[2])) / Number(m2[3]);
    if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) wheelOk = false;
  }
}
ok(wheelOk, 'circle-wheel 100 題滾輪距離換算與同路長圈數重算 100% 一致');

let shapeOk = true;
for (let i = 0; i < 100; i++) {
  const q = generateQuestion('circle-shape-step', rng, mathCfg);
  const ms = q.text.match(/大約是\s*([\d.]+)\s*公分[\s\S]*?走了\s*(\d+)\s*步/);
  if (ms) {
    const expect = (Number(ms[1]) * Number(ms[2]) / 100) / 3.14;
    if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) shapeOk = false;
    continue;
  }
  const mp = q.text.match(/每邊長\s*([\d.]+)\s*公分的(正三角形|正方形|正五邊形)/);
  if (mp) {
    const sides = mp[2] === '正三角形' ? 3 : mp[2] === '正方形' ? 4 : 5;
    const d = (Number(mp[1]) * sides) / 3.14;
    const expect = q.text.includes('「半徑」') ? d / 2 : d;
    if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) shapeOk = false;
  }
}
ok(shapeOk, 'circle-shape-step 100 題步數繞廣場與等長繩子圖形轉換重算 100% 一致');

// 3. 兩量關係強化填答重算（服務費反推、便宜金額求原價、塗色/剩餘）
let feeOk = true;
for (let i = 0; i < 100; i++) {
  const q = generateQuestion('two-service-fee', rng, mathCfg);
  const m = q.text.match(/(一成五（15%）|一成（10%）|二成（20%）|5%|25%)[\s\S]*?(\d+)\s*元/);
  const pct = m[1].includes('15') ? 15 : m[1].includes('10') ? 10 : m[1].includes('20') ? 20 : m[1].includes('25') ? 25 : 5;
  const expect = Number(m[2]) / (1 + pct / 100);
  if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) feeOk = false;
}
ok(feeOk, 'two-service-fee 100 題加收服務費反求原價重算 100% 一致');

let saveOk = true;
for (let i = 0; i < 100; i++) {
  const q = generateQuestion('two-save-orig', rng, mathCfg);
  const m = q.text.match(/打(九|八五|八|七五|七|六五|六|五)折[\s\S]*?便宜\s*(\d+)\s*元/);
  const map = { 九: 0.9, 八五: 0.85, 八: 0.8, 七五: 0.75, 七: 0.7, 六五: 0.65, 六: 0.6, 五: 0.5 };
  const expect = Number(m[2]) / (1 - map[m[1]]);
  if (Math.abs(Number(q.answers[0]) - expect) > 1e-6) saveOk = false;
}
ok(saveOk, 'two-save-orig 100 題打折便宜金額反求原價重算 100% 一致');

// 3-2. 2026-12-31 照姐姐考卷加的兩種：從題目文字重算，四個選項每一個都算一次
const pv = (s) => { const m = s.match(/^(\d+)又(\d+)\/(\d+)$/); if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]); const f = s.split('/'); return f.length === 2 ? f[0] / f[1] : Number(s); };
const evalExpr = (s) => Function('"use strict";return (' + s.replace(/(\d+)又(\d+)\/(\d+)/g, '($1+$2/$3)').replace(/(^|[^+\d])(\d+)\/(\d+)/g, '$1($2/$3)').replace(/(\d+)%/g, '($1/100)').replace(/÷/g, '/').replace(/×/g, '*').replace(/－/g, '-').replace(/＋/g, '+') + ')')();
let restOk = true, exprOk = true, exprKinds = new Set();
for (let i = 0; i < 400; i++) {
  const q = generateQuestion('two-part-rest-diff', rng, mathCfg);
  const [t, p] = q.text.match(/\d+/g).map(Number);
  if (Math.abs(Number(q.answers[0]) - (t - 2 * t * p / 100)) > 1e-9) restOk = false;
  const e = generateQuestion('two-diff-expr', rng, mathCfg);
  let want;
  if (e.text.includes('%')) { const [T2, p2] = e.text.match(/\d+/g).map(Number); want = T2 - 2 * T2 * p2 / 100; exprKinds.add('pct'); }
  else { const m = e.text.match(/的 (\S+) 倍，.*?少 (\d+) /); const k = pv(m[1]); want = Number(m[2]) / Math.abs(k - 1); exprKinds.add(k > 1 ? 'gt' : 'lt'); }
  for (const o of e.options) if ((Math.abs(evalExpr(o.text) - want) < 1e-6) !== !!o.correct) exprOk = false;
}
ok(restOk, 'two-part-rest-diff 400 題重算一致');
ok(exprOk && exprKinds.size === 3, 'two-diff-expr 400 題只有正確選項算得出答案，三種情況都有');

// 4. 綜合練習涵蓋新單元 6 與單元 5
const mixUnits = [
  { unit: '兩量關係', levels: jieMath.filter((l) => l.meta.unit === '兩量關係') },
  { unit: '圓周率與圓周長', levels: jieMath.filter((l) => l.meta.unit === '圓周率與圓周長') },
];
for (const count of [4, 10, 15]) {
  const m = mixLevel(mixUnits, {
    count,
    seed: 900 + count,
    cfg: mathCfg,
    meta: { id: 'jie-6a-math-mix-' + count, kid: '姐姐', grade: '六上', subject: '數學', name: '綜合練習', minutes: 15 },
  });
  ok(m.questions.length === count && m.questions.every((q) => !checkQuestion(q)), `兩量關係＋圓周率綜合練習 ${count} 題全部合格`);
}

// 5. 遊戲帳篷 60 秒搶答賽：確認圓周率（關 19）與兩量關係（關 22）正式進入搶答池！
const pool = buildPool([mats[0], mats[3]], () => null, 'always');
const types = new Set(pool.sources.map((s) => s.type));
ok(
  types.has('circle-concept') && types.has('circle-formula') && types.has('two-which-base') && types.has('two-choose-expr'),
  '60 秒數學搶答賽成功納入圓周率與兩量關係 4 種選擇題型',
);
const drawer = createDrawer(pool.sources, { seed: 2026, cfgOf: () => mathCfg });
let raceOk = true;
for (let i = 0; i < 40; i++) {
  const q = drawer.next();
  if (!q || checkQuestion(q) || q.type !== '選擇') raceOk = false;
}
ok(raceOk, '圓周率＋兩量關係 60 秒搶答賽連抽 40 題皆合格');

if (fail.length) {
  console.error('失敗：', fail);
  process.exit(1);
}
console.log(`math-circle-two: ${pass} 項通過`);
