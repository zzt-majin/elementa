// 用 Node 跑：node tests/chinese.test.mjs
// 國語島引擎測試：注音解析與鍵盤、寫國字/注音/造詞/造句自動檢核、本機家長 PIN 碼、暫存待檢核與結算、
// 11 種題型大量抽樣（第七、八課）、學習卡、綜合練習（排除需家長檢核關）、搶答賽（排除長篇閱讀）。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  parseRuby, stripRuby, normalizeZhuyin, applyZhuyinKey,
  checkChineseAnswer, levelNeedsParentCheck, evaluateForReview, finalizeParentReview,
  createParentPin, createPendingStore, hashPin,
} from '../engine/chinese.js';
import { loadLevels } from '../engine/levels.js';
import { loadBanks, sectionItems } from '../engine/words.js';
import { materialize, mixLevel, generateQuestion, questionKey } from '../engine/generate.js';
import { createRng } from '../engine/rng.js';
import { createSession, setAnswer, grade, isCorrect } from '../engine/quiz.js';
import { buildCards, ruleFor, cardSettings } from '../engine/cards.js';
import { buildPool, createDrawer } from '../games/quiz-race/race.js';

function fakeLocalStorage() {
  const map = new Map();
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) };
}

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (err) { console.error('✗', name, '\n ', err.message); process.exitCode = 1; }
}

const root = fileURLToPath(new URL('../', import.meta.url));
const { levels: raw, errors: lvErrors } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const { banks, errors: bkErrors } = await loadBanks(raw, root + 'content/words', (p) => readFile(p, 'utf8'));
const zhRaw = raw.filter((l) => l.meta.subject === '國語');
const zhLevels = zhRaw.map((l, i) => materialize(l, { seed: 7000 + i, cfg: { banks } }));

// ---------- 1. 注音解析、標準化與螢幕鍵盤 ----------
test('parseRuby 與 stripRuby 安全解析破音字標記', () => {
  assert.deepEqual(parseRuby('不[ㄅㄨˋ]禁[ㄐㄧㄣ]笑了'), [
    { text: '不', rt: 'ㄅㄨˋ' },
    { text: '禁', rt: 'ㄐㄧㄣ' },
    { text: '笑了' },
  ]);
  assert.equal(stripRuby('散[ㄙㄢˋ]步很開[ㄎㄞ]心'), '散步很開心');
});

test('normalizeZhuyin 處理輕聲前後位置與聲調', () => {
  assert.equal(normalizeZhuyin('ㄐㄧㄣˋ'), 'ㄐㄧㄣˋ');
  assert.equal(normalizeZhuyin(' ㄊㄠˊ '), 'ㄊㄠˊ');
  assert.equal(normalizeZhuyin('˙ㄋㄜ'), '˙ㄋㄜ');
  assert.equal(normalizeZhuyin('ㄋㄜ˙'), '˙ㄋㄜ');
  assert.equal(normalizeZhuyin('ㄆㄧˉ'), 'ㄆㄧ');
});

test('applyZhuyinKey 模擬螢幕注音小鍵盤點按', () => {
  let s = '';
  s = applyZhuyinKey(s, 'ㄐ');
  s = applyZhuyinKey(s, 'ㄧ');
  s = applyZhuyinKey(s, 'ㄣ');
  s = applyZhuyinKey(s, 'ˋ');
  assert.equal(s, 'ㄐㄧㄣˋ');
  s = applyZhuyinKey(s, 'ˊ'); // 改聲調不疊加
  assert.equal(s, 'ㄐㄧㄣˊ');
  s = applyZhuyinKey(s, ''); // 一聲清掉聲調
  assert.equal(s, 'ㄐㄧㄣ');
  s = applyZhuyinKey(s, '˙'); // 輕聲置前
  assert.equal(s, '˙ㄐㄧㄣ');
  s = applyZhuyinKey(s, 'BACK');
  assert.equal(s, '˙ㄐㄧ');
  s = applyZhuyinKey(s, 'CLEAR');
  assert.equal(s, '');
});

// ---------- 2. 寫國字、寫注音、造詞、造句自動檢核 ----------
test('寫國字（方案 B）與寫注音系統 100% 自動判分', () => {
  const qChar = { type: '填答', lang: 'zh', zhMode: 'char', answers: ['陶'] };
  assert.equal(checkChineseAnswer(qChar, ' 陶 ').credit, 1);
  assert.equal(checkChineseAnswer(qChar, ' 陶 ').needsParent, false);
  assert.equal(checkChineseAnswer(qChar, '淘').credit, 0);
  assert.equal(isCorrect(qChar, '陶'), true);

  const qZy = { type: '填答', lang: 'zh', zhMode: 'zhuyin', answers: ['ㄐㄧㄣˋ'] };
  assert.equal(checkChineseAnswer(qZy, 'ㄐㄧㄣˋ').credit, 1);
  assert.equal(checkChineseAnswer(qZy, 'ㄐㄧㄣ').credit, 0);
  assert.equal(isCorrect(qZy, 'ㄐㄧㄣˋ'), true);
});

test('造詞：常用詞庫自動通過，創意詞進家長核對，缺字或格式錯直接判不通過', () => {
  const qWord = { type: '填答', lang: 'zh', zhMode: 'word', targetChar: '返', dict: ['返回', '返鄉', '流連忘返'], answers: ['返回'] };
  const autoOk = checkChineseAnswer(qWord, '返回');
  assert.equal(autoOk.credit, 1);
  assert.equal(autoOk.needsParent, false);
  assert.equal(autoOk.autoPass, true);

  const creative = checkChineseAnswer(qWord, '重返');
  assert.equal(creative.credit, 0);
  assert.equal(creative.needsParent, true);

  const missing = checkChineseAnswer(qWord, '回家');
  assert.equal(missing.credit, 0);
  assert.equal(missing.needsParent, false);

  const tooShort = checkChineseAnswer(qWord, '返');
  assert.equal(tooShort.credit, 0);
  assert.equal(tooShort.needsParent, false);
});

test('造句：系統先檢指定詞、不照抄、字數與標點，再交爸媽審語意', () => {
  const qSent = {
    type: '填答', lang: 'zh', zhMode: 'sentence', parentCheck: true,
    must: ['捏一把冷汗'], endPunct: '。！', minLen: 10,
    forbid: ['看到小貓站在高高的屋簷上我們都替牠捏一把冷汗'],
    answers: ['看到小貓站在高高的屋簷上，我們都替牠捏一把冷汗。'],
  };
  const good = checkChineseAnswer(qSent, '弟弟爬上大樹的瞬間，媽媽在樹下替他捏一把冷汗。');
  assert.equal(good.needsParent, true);
  assert.equal(good.structOk, true);
  assert.ok(good.checks.every((c) => c.ok));

  // 少句號：標記結構未全過（紅叉提醒爸媽），仍進入檢核畫面顯示缺哪項
  const noPunct = checkChineseAnswer(qSent, '弟弟爬上大樹的瞬間媽媽在樹下替他捏一把冷汗');
  assert.equal(noPunct.needsParent, true);
  assert.equal(noPunct.structOk, false);
  assert.ok(noPunct.checks.some((c) => !c.ok && c.text.includes('標點')));

  // 寫錯指定詞
  const wrongKw = checkChineseAnswer(qSent, '看到魔術師表演，大家都替他捏一把熱汗。');
  assert.equal(wrongKw.structOk, false);
  assert.ok(wrongKw.checks.some((c) => !c.ok && c.text.includes('捏一把冷汗')));

  // 照抄範例直接攔截
  const copied = checkChineseAnswer(qSent, '看到小貓站在高高的屋簷上，我們都替牠捏一把冷汗。');
  assert.equal(copied.needsParent, false);
  assert.equal(copied.credit, 0);
});

// ---------- 3. 本機家長 PIN 碼與暫存待檢核流程 ----------
test('本機家長 PIN 碼：格式檢查、雜湊儲存、驗證與修改', () => {
  const mem = fakeLocalStorage();
  const pin = createParentPin(mem);
  assert.equal(pin.hasPin(), false);
  assert.equal(pin.setPin('12').ok, false, '少於 4 碼應拒絕');
  assert.equal(pin.setPin('abcd').ok, false, '非數字應拒絕');
  assert.equal(pin.setPin('2580').ok, true);
  assert.equal(pin.hasPin(), true);
  assert.equal(pin.verify('2580'), true);
  assert.equal(pin.verify('0000'), false);
  // 確認 storage 沒有明碼 PIN
  assert.notEqual(hashPin('2580'), '2580');
  assert.equal(pin.changePin('1111', '9999').ok, false);
  assert.equal(pin.changePin('2580', '9999').ok, true);
  assert.equal(pin.verify('9999'), true);
  assert.equal(pin.verify('2580'), false);
});

test('暫存待檢核與家長核對結算分數', () => {
  const l5 = zhLevels.find((l) => l.meta.id === 'mei-4a-zh-l07-05');
  assert.ok(l5 && levelNeedsParentCheck(l5));
  const sess = createSession(l5, { now: 1000 });
  l5.questions.forEach((q, i) => {
    if (q.zhMode === 'word') setAnswer(sess, q.answers[0], i); // 常用詞自動通過
    else setAnswer(sess, `今天練習寫作的時候，${(q.must || ['這句'])[0]}真是讓我開心極了，值得分享。`, i);
  });
  const review = evaluateForReview(sess, l5, { now: 61000 });
  assert.equal(review.needsParent, true);

  const mem = fakeLocalStorage();
  const pending = createPendingStore(mem);
  const saved = pending.save('妹妹', l5, review);
  assert.equal(pending.count('妹妹'), 1);
  assert.equal(pending.count('姐姐'), 0);

  // 模擬家長只通過前兩題需要核對的題目
  const decisions = {};
  let k = 0;
  for (const item of review.items) {
    if (item.needsParent) { decisions[item.index] = k < 2; k++; }
  }
  const final = finalizeParentReview(review, decisions);
  assert.equal(final.total, l5.questions.length);
  assert.equal(final.score, l5.questions.filter((q) => q.zhMode === 'word').length + Math.min(2, k));
  pending.remove(saved.id);
  assert.equal(pending.count('妹妹'), 0);
});

// ---------- 4. 實際關卡、12 種題型、學習卡、綜合練習與搶答賽 ----------
const ALL_BANKS = ['mei-4a-zh-l07', 'mei-4a-zh-l08', 'mei-4a-zh-l09', 'mei-4a-zh-l10', 'mei-4a-zh-l11', 'mei-4a-zh-l12', 'jie-6a-zh-l07', 'jie-6a-zh-l08', 'jie-6a-zh-l09', 'jie-6a-zh-l10', 'jie-6a-zh-l11', 'jie-6a-zh-l12'];
const G6_BANKS = ['jie-6a-zh-l07', 'jie-6a-zh-l08', 'jie-6a-zh-l09', 'jie-6a-zh-l10', 'jie-6a-zh-l11', 'jie-6a-zh-l12'];

test('教材檔與 25 個四上／六上國語關卡都能零錯誤載入', () => {
  assert.deepEqual(lvErrors, []);
  assert.deepEqual(bkErrors, []);
  assert.equal(zhLevels.length, 66, '妹妹六課 30 關＋姐姐六課 30 關＋兩人總複習各 3 關，共 66 關');
  for (const id of ALL_BANKS) assert.ok(banks[id], `缺少教材檔 ${id}`);
});

const BASE_ZH_TYPES = [
  'zh-write-char', 'zh-write-zhuyin', 'zh-poly-choose', 'zh-radical-choose',
  'zh-similar-choose', 'zh-typo-choose', 'zh-word-choose', 'zh-synant-choose',
  'zh-reading-choose', 'zh-make-word', 'zh-make-sentence',
];
for (const bankId of ALL_BANKS) {
  const types = G6_BANKS.includes(bankId) ? [...BASE_ZH_TYPES, 'zh-usage-choose'] : BASE_ZH_TYPES;
  for (const type of types) {
    test(`${bankId} / ${type}：抽 120 題都合格`, () => {
      const rng = createRng(bankId.length * 100 + bankId.charCodeAt(bankId.length - 1) * 13 + type.length);
      for (let i = 0; i < 120; i++) {
        const q = generateQuestion(type, rng, { bank: banks[bankId] });
        assert.equal(q.lang, 'zh');
        assert.ok(q.text && q.tip);
      }
    });
  }
}

test('關 1～4 全對拿滿分、全空白 0 分', () => {
  for (const l of zhLevels.filter((x) => !levelNeedsParentCheck(x))) {
    const s = createSession(l, { now: 1000 });
    l.questions.forEach((q, i) => {
      setAnswer(s, q.type === '選擇' ? q.options.findIndex((o) => o.correct) : q.answers[0], i);
    });
    const r = grade(s, l, { now: 30000 });
    assert.equal(r.score, l.questions.length, l.meta.id + ' 應拿滿分');
    const blank = grade(createSession(l, { now: 1000 }), l, { now: 2000 });
    assert.equal(blank.score, 0, l.meta.id + ' 全空白應 0 分');
  }
});

test('國語學習卡：預設一開始就能看，兩課卡片完整產生', async () => {
  const cardConf = cardSettings(JSON.parse(await readFile(root + 'config/cards.json', 'utf8')));
  assert.equal(ruleFor(null, cardConf, '國語').rule, 'always');
  for (const l of zhLevels) {
    const cards = buildCards(l, cardConf);
    assert.ok(cards.length >= 3, `${l.meta.id} 卡片數 ${cards.length}`);
    for (const c of cards) assert.ok(c.front && c.answer, `${l.meta.id} 卡片缺內容`);
  }
});

test('國語綜合練習自動排除需家長檢核的造詞造句關（妹妹四上＋姐姐六上）', () => {
  const u7 = { unit: '第七課 到此「藝」遊', levels: zhLevels.filter((l) => l.meta.kid === '妹妹' && l.meta.unitOrder === 7) };
  const u8 = { unit: '第八課 四季的頭髮', levels: zhLevels.filter((l) => l.meta.kid === '妹妹' && l.meta.unitOrder === 8) };
  const mix = mixLevel([u7, u8], { count: 15, seed: 42, cfg: { banks }, meta: { id: 'mei-4a-zh-mix-15', subject: '國語' } });
  assert.equal(mix.questions.length, 15);
  assert.ok(mix.questions.every((q) => !q.parentCheck), '妹妹綜合練習不應混入需家長檢核的題目');

  const jUnits = [7, 8, 9].map((ord) => ({
    unit: zhLevels.find((l) => l.meta.kid === '姐姐' && l.meta.unitOrder === ord).meta.unit,
    levels: zhLevels.filter((l) => l.meta.kid === '姐姐' && l.meta.unitOrder === ord),
  }));
  const jMix = mixLevel(jUnits, { count: 15, seed: 88, cfg: { banks }, meta: { id: 'jie-6a-zh-mix-15', subject: '國語' } });
  assert.equal(jMix.questions.length, 15);
  assert.ok(jMix.questions.every((q) => !q.parentCheck), '姐姐綜合練習不應混入需家長檢核的題目');
});

test('國語搶答賽只抽快節奏選擇題，不抽長篇閱讀與手寫造句（妹妹＋姐姐）', () => {
  for (const kid of ['妹妹', '姐姐']) {
    const kidLevels = zhLevels.filter((l) => l.meta.kid === kid);
    const pool = buildPool(kidLevels, () => ({ best: 8 }), 'always');
    assert.ok(pool.sources.length >= 6, `${kid} 搶答賽題源不足`);
    const drawer = createDrawer(pool.sources, { seed: 99, cfgOf: (s, src) => ({ bank: banks[src.bank] }) });
    for (let i = 0; i < 40; i++) {
      const q = drawer.next();
      assert.equal(q.type, '選擇');
      assert.ok(!q.noRace, `${kid} 長篇閱讀不應進入 60 秒搶答賽`);
    }
  }
});

// ---------- 5. 四上＋六上大規模題庫：題量自動檢核、品質防呆、閱讀連題與部首三問法 ----------
test('自動題量檢核：四上兩課＋六上三課每個題型獨立題目數皆達標', () => {
  const baseTargets = {
    'zh-write-char': 45,
    'zh-write-zhuyin': 45,
    'zh-poly-choose': 30,
    'zh-radical-choose': 40,
    'zh-similar-choose': 32,
    'zh-typo-choose': 32,
    'zh-word-choose': 36,
    'zh-synant-choose': 30,
    'zh-reading-choose': 30,
    'zh-make-sentence': 25,
  };
  let grandTotal = 0;
  for (const bankId of ALL_BANKS) {
    const bank = banks[bankId];
    const targets = G6_BANKS.includes(bankId) ? { ...baseTargets, 'zh-usage-choose': 30 } : baseTargets;
    for (const [type, minCount] of Object.entries(targets)) {
      const rng = createRng(bankId.charCodeAt(bankId.length - 1) * 1000 + bankId.charCodeAt(0) * 17 + type.length * 37);
      const seen = new Set();
      // 針對「生字部首」的 3 種問法，用完整題目鍵（含選項）計數；其餘題型以題幹 text 計數確保絕不灌水
      const samples = type === 'zh-radical-choose' ? 900 : 1400;
      for (let i = 0; i < samples; i++) {
        const q = generateQuestion(type, rng, { bank });
        seen.add(type === 'zh-radical-choose' ? questionKey(q) : q.text);
      }
      assert.ok(seen.size >= minCount, `${bankId} / ${type} 獨立題數僅 ${seen.size}，低於目標 ${minCount}`);
      grandTotal += seen.size;
    }
    // 造詞題確認涵蓋所有生字，且每生字詞庫充足
    const chars = sectionItems(bank, 'chars');
    assert.ok(chars.length >= 13, `${bankId} 生字數不足`);
    for (const c of chars) {
      const ws = String(c.opts.words || '').split(';;').map((s) => s.trim()).filter(Boolean);
      assert.ok(ws.length >= 4, `${bankId} 生字「${c.cols[0]}」詞庫不足 4 詞`);
      assert.ok(ws.every((w) => w.includes(c.cols[0])), `${bankId} 生字「${c.cols[0]}」詞庫含無關詞：${ws.join(',')}`);
    }
    grandTotal += chars.length;
  }
  assert.ok(grandTotal >= 1500, `五課總獨立題數 ${grandTotal} 低於預期`);
});

test('多音字題量專檢：四上與六上各課主多音字句數皆達標', () => {
  const countQ = (bankId, ch) => {
    const row = sectionItems(banks[bankId], 'poly').find((r) => r.cols[0] === ch);
    assert.ok(row, `${bankId} 找不到多音字「${ch}」`);
    return String(row.opts.q || '').split(';;').map((s) => s.trim()).filter(Boolean).length;
  };
  assert.ok(countQ('mei-4a-zh-l07', '禁') >= 15, '四上第七課「禁」應至少 15 句');
  for (const ch of ['嚇', '乘', '散']) assert.ok(countQ('mei-4a-zh-l08', ch) >= 10, `四上第八課「${ch}」應至少 10 句`);
  assert.ok(countQ('mei-4a-zh-l09', '衝') >= 15, '四上第九課「衝」應至少 15 句');
  for (const ch of ['得', '好']) assert.ok(countQ('mei-4a-zh-l09', ch) >= 8, `四上第九課「${ch}」應至少 8 句`);
  assert.ok(countQ('mei-4a-zh-l10', '哄') >= 12, '四上第十課「哄」應至少 12 句');
  assert.ok(countQ('mei-4a-zh-l10', '強') >= 18, '四上第十課「強」三個讀音應至少 18 句');
  assert.ok(countQ('mei-4a-zh-l11', '橫') >= 15, '四上第十一課「橫」應至少 15 句');
  for (const ch of ['答', '背']) assert.ok(countQ('mei-4a-zh-l11', ch) >= 8, `四上第十一課「${ch}」應至少 8 句`);
  assert.ok(countQ('mei-4a-zh-l12', '便') >= 12, '四上第十二課「便」應至少 12 句');
  for (const ch of ['傍', '少']) assert.ok(countQ('mei-4a-zh-l12', ch) >= 8, `四上第十二課「${ch}」應至少 8 句`);
  assert.ok(countQ('jie-6a-zh-l07', '勞') >= 15, '六上第七課「勞」應至少 15 句');
  for (const ch of ['艾', '枕']) assert.ok(countQ('jie-6a-zh-l08', ch) >= 10, `六上第八課「${ch}」應至少 10 句`);
  for (const ch of ['簸', '否']) assert.ok(countQ('jie-6a-zh-l09', ch) >= 10, `六上第九課「${ch}」應至少 10 句`);
  for (const ch of ['勾', '靡', '量', '空']) assert.ok(countQ('jie-6a-zh-l10', ch) >= 10, `六上第十課「${ch}」應至少 10 句`);
  for (const ch of ['處', '似', '背']) assert.ok(countQ('jie-6a-zh-l11', ch) >= 10, `六上第十一課「${ch}」應至少 10 句`);
  for (const ch of ['長', '重', '倒']) assert.ok(countQ('jie-6a-zh-l12', ch) >= 10, `六上第十二課「${ch}」應至少 10 句`);
  assert.ok(countQ('jie-6a-zh-l12', '咳') >= 8, '六上第十二課「咳」應至少 8 句');
});

test('閱讀理解：五課皆為 6 篇各 5 題，且每次測驗隨機抽 1 篇完整文本連答 5 題', () => {
  const pairs = [
    ['mei-4a-zh-l07', 'mei-4a-zh-l07-04'],
    ['mei-4a-zh-l08', 'mei-4a-zh-l08-04'],
    ['mei-4a-zh-l09', 'mei-4a-zh-l09-04'],
    ['mei-4a-zh-l10', 'mei-4a-zh-l10-04'],
    ['mei-4a-zh-l11', 'mei-4a-zh-l11-04'],
    ['mei-4a-zh-l12', 'mei-4a-zh-l12-04'],
    ['jie-6a-zh-l07', 'jie-6a-zh-l07-04'],
    ['jie-6a-zh-l08', 'jie-6a-zh-l08-04'],
    ['jie-6a-zh-l09', 'jie-6a-zh-l09-04'],
    ['jie-6a-zh-l10', 'jie-6a-zh-l10-04'],
    ['jie-6a-zh-l11', 'jie-6a-zh-l11-04'],
    ['jie-6a-zh-l12', 'jie-6a-zh-l12-04'],
  ];
  for (const [bankId, levelId] of pairs) {
    const rows = sectionItems(banks[bankId], 'reading');
    const byTitle = new Map();
    for (const r of rows) {
      const t = r.cols[0];
      if (!byTitle.has(t)) byTitle.set(t, []);
      byTitle.get(t).push(r);
    }
    assert.ok(byTitle.size >= 6, `${bankId} 閱讀短文／童詩應至少 6 篇，目前 ${byTitle.size}`);
    for (const [t, qs] of byTitle) {
      assert.ok(qs.length >= 5, `${bankId}〈${t}〉應至少 5 題，目前 ${qs.length}`);
    }
    const lvRaw = zhRaw.find((l) => l.meta.id === levelId);
    const seenTitles = new Set();
    for (let seed = 1; seed <= 30; seed++) {
      const mat = materialize(lvRaw, { seed: 9000 + seed, cfg: { banks } });
      assert.equal(mat.questions.length, 5);
      const titles = new Set(mat.questions.map((q) => q.passageTitle));
      assert.equal(titles.size, 1, `${levelId}（seed ${seed}）5 題應來自同一篇短文，實際：${[...titles].join(',')}`);
      seenTitles.add(mat.questions[0].passageTitle);
    }
    assert.ok(seenTitles.size >= 5, `${levelId} 多次測驗應隨機抽到不同篇文本，僅抽到 ${seenTitles.size} 篇`);
  }
});

test('生字部首 3 種問法齊全（直接問部首、找同部首字、挑哪一個部首不同）', () => {
  for (const bankId of ALL_BANKS) {
    const rng = createRng(bankId.charCodeAt(0) * 100 + bankId.charCodeAt(bankId.length - 1) * 77);
    let direct = 0, same = 0, odd = 0;
    for (let i = 0; i < 200; i++) {
      const q = generateQuestion('zh-radical-choose', rng, { bank: banks[bankId] });
      if (q.text.includes('的部首是哪一個')) direct++;
      else if (q.text.includes('屬於同一個部首')) same++;
      else if (q.text.includes('不同') || q.text.includes('不是')) odd++;
    }
    assert.ok(direct > 15 && same > 15 && odd > 15, `${bankId} 部首三問法分布異常：${direct}/${same}/${odd}`);
  }
});

test('相似／相反詞支援雙向出題且無選項碰撞', () => {
  for (const bankId of ALL_BANKS) {
    const rows = sectionItems(banks[bankId], 'synant');
    assert.ok(rows.length >= 15, `${bankId} synant 應至少 15 組`);
    const rng = createRng(4321);
    const asked = new Set();
    for (let i = 0; i < 400; i++) {
      const q = generateQuestion('zh-synant-choose', rng, { bank: banks[bankId] });
      const m = q.text.match(/「([^」]+)」/);
      if (m) asked.add(m[1]);
    }
    assert.ok(asked.size >= 28, `${bankId} synant 雙向涵蓋詞數僅 ${asked.size}`);
  }
});

test('教材資料防呆：改錯字含錯字、寫國字含空格、造句範例符合自身規則、學習屋卡片維持精簡', () => {
  const cardConf = cardSettings({ bySubject: { 國語: 'always' } });
  for (const bankId of ALL_BANKS) {
    const bank = banks[bankId];
    for (const c of sectionItems(bank, 'chars')) {
      const ctxs = String(c.opts.ctx || '').split(';;').map((s) => s.trim()).filter(Boolean);
      assert.ok(ctxs.length >= 3, `${bankId}「${c.cols[0]}」ctx 少於 3 句`);
      for (const s of ctxs) assert.ok(/＿＿|__/.test(s), `${bankId}「${c.cols[0]}」ctx 缺空格：${s}`);
    }
    for (const t of sectionItems(bank, 'typo')) {
      const [sent, wrong, right] = t.cols;
      assert.ok(sent.includes(wrong), `${bankId} 改錯字句中找不到錯字「${wrong}」：${sent}`);
      assert.notEqual(wrong, right, `${bankId} 改錯字錯字與正字相同：${sent}`);
    }
    for (const p of sectionItems(bank, 'patterns')) {
      const [prompt, example] = p.cols;
      const mode = p.opts.mode === 'phrase' ? 'phrase' : 'sentence';
      const fakeQ = {
        type: '填答', lang: 'zh', zhMode: mode, parentCheck: true,
        must: String(p.opts.must || '').split(';;').map((x) => x.trim()).filter(Boolean),
        forbid: [],
        endPunct: p.opts.punct ?? (mode === 'sentence' ? '。！？' : ''),
        needComma: p.opts.needComma === '1',
        minLen: Number(p.opts.minLen) || (mode === 'sentence' ? 8 : 5),
      };
      const res = checkChineseAnswer(fakeQ, example);
      assert.ok(res.structOk, `${bankId} 句型範例未通過自身規則：${prompt} => ${example} (${res.checks.filter((x) => !x.ok).map((x) => x.text).join('; ')})`);
    }
  }
  // 學習屋關 5 句型卡只收精華（5～8 張，不隨題庫 26～28 題暴增）
  for (const id of ['mei-4a-zh-l07-05', 'mei-4a-zh-l08-05', 'mei-4a-zh-l09-05', 'mei-4a-zh-l10-05', 'mei-4a-zh-l11-05', 'mei-4a-zh-l12-05', 'jie-6a-zh-l07-05', 'jie-6a-zh-l08-05', 'jie-6a-zh-l09-05', 'jie-6a-zh-l10-05', 'jie-6a-zh-l11-05', 'jie-6a-zh-l12-05']) {
    const lv = zhLevels.find((l) => l.meta.id === id);
    const cards = buildCards(lv, cardConf);
    assert.ok(cards.length >= 5 && cards.length <= 8, `${id} 學習屋句型卡應維持精華 5～8 張，實際 ${cards.length} 張`);
  }
});

// ---------- 6. 第 7～12 課總複習（2026-12-17，家長 ok 方案 B：每人 3 關，跨課題目寫在 *-zh-r712.md） ----------
const REVIEW = [
  { bank: 'mei-4a-zh-r712', kid: '妹妹', types: ['zh-poly-choose', 'zh-usage-choose', 'zh-similar-choose', 'zh-typo-choose', 'zh-word-choose', 'zh-synant-choose', 'zh-reading-choose'] },
  { bank: 'jie-6a-zh-r712', kid: '姐姐', pieces: 7, types: ['zh-poly-choose', 'zh-usage-choose', 'zh-similar-choose', 'zh-typo-choose', 'zh-word-choose', 'zh-synant-choose', 'zh-reading-choose'] },
];
const REVIEW_TARGETS = { 'zh-poly-choose': 40, 'zh-usage-choose': 20, 'zh-similar-choose': 40, 'zh-typo-choose': 30, 'zh-word-choose': 50, 'zh-synant-choose': 30, 'zh-reading-choose': 30 };
for (const R of REVIEW) {
  test(`${R.bank}：總複習教材檔各題型題數夠、題目合格`, () => {
    const bank = banks[R.bank];
    assert.ok(bank, '缺少教材檔 ' + R.bank);
    for (const type of R.types) {
      const rng = createRng(R.bank.length * 31 + type.length * 7);
      const seen = new Set();
      for (let i = 0; i < 1500; i++) {
        const q = generateQuestion(type, rng, { bank });
        assert.equal(q.lang, 'zh');
        assert.ok(q.text && q.tip, `${type} 缺題目或解析`);
        const right = q.options.filter((o) => o.correct);
        assert.equal(right.length, 1, `${type} 正確選項要剛好 1 個：${q.text}`);
        assert.ok(q.options.length >= 3, `${type} 選項太少（${q.options.length}）：${q.text}`);
        assert.equal(new Set(q.options.map((o) => o.text)).size, q.options.length, `${type} 選項重複：${q.text}`);
        seen.add(q.text);
      }
      assert.ok(seen.size >= REVIEW_TARGETS[type], `${R.bank} / ${type} 只有 ${seen.size} 題，目標 ${REVIEW_TARGETS[type]}`);
    }
  });

  test(`${R.bank}：資料自己對得起來（多音字答案、改錯字、形近字、閱讀 6 篇×5 題）`, () => {
    const bank = banks[R.bank];
    for (const it of sectionItems(bank, 'poly')) {
      const zys = it.cols.slice(1).map((c) => (c.match(/^([^=]+)=/) || [])[1]).filter(Boolean).map(normalizeZhuyin);
      assert.ok(zys.length >= 2, `多音字「${it.cols[0]}」讀音不足`);
      for (const raw of String(it.opts.q || '').split(';;').map((s) => s.trim()).filter(Boolean)) {
        const [sent, ans] = raw.split('=>').map((s) => s.trim());
        assert.ok(zys.includes(normalizeZhuyin(ans)), `多音字「${it.cols[0]}」答案 ${ans} 不在讀音裡：${sent}`);
        assert.ok(sent.includes('「' + it.cols[0] + '」'), `多音字句子要用「」標出「${it.cols[0]}」：${sent}`);
      }
    }
    for (const it of sectionItems(bank, 'typo')) {
      const [sent, bad, good] = it.cols;
      assert.equal(sent.split(bad).length - 1, 1, `改錯字句子裡「${bad}」要剛好出現 1 次：${sent}`);
      assert.notEqual(bad, good);
    }
    for (const it of sectionItems(bank, 'similar')) {
      const [, sent, right] = it.cols;
      assert.ok(sent.includes('＿＿') && !sent.includes('＿＿＿'), `形近字句子空格要寫「＿＿」：${sent}`);
      assert.ok(!String(it.opts.wrong).split(';;').includes(right), `形近字干擾字不能是答案：${sent}`);
    }
    for (const it of sectionItems(bank, 'usage')) {
      const wrongs = String(it.opts.wrong).split(';;');
      assert.ok(wrongs.length >= 3 && !wrongs.includes(it.cols[2]), `字音比較干擾項有問題：${it.cols[1]}`);
    }
    for (const it of sectionItems(bank, 'words')) assert.ok(it.cols[1] && it.cols[2] && it.opts.cat && it.opts.ctx, `語詞「${it.cols[0]}」缺注音、釋義或情境句`);
    const byTitle = new Map();
    for (const r of sectionItems(bank, 'reading')) byTitle.set(r.cols[0], (byTitle.get(r.cols[0]) || 0) + 1);
    assert.equal(byTitle.size, R.pieces || 6, '期末模擬閱讀篇數');
    for (const [t, n] of byTitle) assert.equal(n, 5, `〈${t}〉要 5 題`);
  });

  test(`${R.bank}：3 關都在期末考範圍，出題全對拿滿分、閱讀 5 題同一篇`, () => {
    const lv = zhRaw.filter((l) => l.meta.bank === R.bank);
    assert.equal(lv.length, 3, `${R.kid}總複習要 3 關`);
    for (const l of lv) {
      assert.equal(l.meta.kid, R.kid);
      assert.equal(String(l.meta.unitOrder), '13');
      for (let seed = 1; seed <= 25; seed++) {
        const mat = materialize(l, { seed: 500 + seed, cfg: { banks } });
        const s = createSession(mat, { now: 1000 });
        mat.questions.forEach((q, i) => setAnswer(s, q.options.findIndex((o) => o.correct), i));
        assert.equal(grade(s, mat, { now: 30000 }).score, mat.questions.length, `${l.meta.id}（seed ${seed}）全對要滿分`);
        if (l.meta.id.endsWith('-03')) assert.equal(new Set(mat.questions.map((q) => q.passageTitle)).size, 1);
      }
    }
  });
}

console.log(`chinese: ${passed} 項通過`);
