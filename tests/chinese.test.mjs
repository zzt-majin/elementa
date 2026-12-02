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
import { loadBanks } from '../engine/words.js';
import { materialize, mixLevel, generateQuestion } from '../engine/generate.js';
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

// ---------- 4. 實際關卡、11 種題型、學習卡、綜合練習與搶答賽 ----------
test('教材檔與 10 個四上國語關卡都能零錯誤載入', () => {
  assert.deepEqual(lvErrors, []);
  assert.deepEqual(bkErrors, []);
  assert.equal(zhLevels.length, 10, '第七、八課各 5 關，共 10 關');
  assert.ok(banks['mei-4a-zh-l07'] && banks['mei-4a-zh-l08']);
});

const ALL_ZH_TYPES = [
  'zh-write-char', 'zh-write-zhuyin', 'zh-poly-choose', 'zh-radical-choose',
  'zh-similar-choose', 'zh-typo-choose', 'zh-word-choose', 'zh-synant-choose',
  'zh-reading-choose', 'zh-make-word', 'zh-make-sentence',
];
for (const bankId of ['mei-4a-zh-l07', 'mei-4a-zh-l08']) {
  for (const type of ALL_ZH_TYPES) {
    test(`${bankId} / ${type}：抽 120 題都合格`, () => {
      const rng = createRng(bankId.length * 100 + type.length);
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

test('國語綜合練習自動排除需家長檢核的造詞造句關', () => {
  const u7 = { unit: '第七課 到此「藝」遊', levels: zhLevels.filter((l) => l.meta.unitOrder === 7) };
  const u8 = { unit: '第八課 四季的頭髮', levels: zhLevels.filter((l) => l.meta.unitOrder === 8) };
  const mix = mixLevel([u7, u8], { count: 15, seed: 42, cfg: { banks }, meta: { id: 'mei-4a-zh-mix-15', subject: '國語' } });
  assert.equal(mix.questions.length, 15);
  assert.ok(mix.questions.every((q) => !q.parentCheck), '綜合練習不應混入需家長檢核的題目');
});

test('國語搶答賽只抽快節奏選擇題，不抽長篇閱讀與手寫造句', () => {
  const pool = buildPool(zhLevels, () => ({ best: 8 }), 'always');
  assert.ok(pool.sources.length >= 6);
  const drawer = createDrawer(pool.sources, { seed: 99, cfgOf: (s, src) => ({ bank: banks[src.bank] }) });
  for (let i = 0; i < 30; i++) {
    const q = drawer.next();
    assert.equal(q.type, '選擇');
    assert.ok(!q.noRace, '長篇閱讀不應進入 60 秒搶答賽');
  }
});

console.log(`chinese: ${passed} 項通過`);
