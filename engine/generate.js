// engine/generate.js
// 出題模組：照關卡檔的 make 欄位（例如「dec-div*4, dec-round*2」）產生題目，並組出綜合練習。
// 每一題都經過檢查：選擇題剛好一個正確選項、選項不重複；填答題有答案；文字裡沒有 NaN、undefined。
// 不合格就換一組亂數重出，所以小孩看到的一定是整齊、算得出來的題目。
// 純邏輯，瀏覽器和 Node 都能用。數字範圍由外面傳進來（config/generators/*.json）。
import { createRng, newSeed } from './rng.js';
import { MATH_TYPES, isRetry } from './generators/math.js';
import { MATH_G4_TYPES } from './generators/math-g4.js'; // 四上數學（代號 g4- 開頭）
import { MATH_G6_FINAL_TYPES } from './generators/math-g6-u6u8.js'; // 六上數學第 6～8 單元（代號 g6- 開頭，2026-12-17）
import { ENGLISH_TYPES } from './generators/english.js'; // 英語（代號 en- 開頭，題目從教材檔來）
import { CHINESE_TYPES } from './generators/chinese.js'; // 國語（代號 zh- 開頭，題目從教材檔來）
import { SCIENCE_TYPES } from './generators/science.js'; // 自然（代號 sci- 開頭，題目從教材檔來）
import { SOCIAL_TYPES } from './generators/social.js'; // 社會（代號 soc- 開頭，題目從教材檔來）
import { bankCards, bankOf } from './words.js';

const REGISTRY = { ...MATH_TYPES, ...MATH_G6_FINAL_TYPES, ...MATH_G4_TYPES, ...ENGLISH_TYPES, ...CHINESE_TYPES, ...SCIENCE_TYPES, ...SOCIAL_TYPES };

/** 之後國語、英語的產生器用這個加進來 */
export function registerTypes(types) { Object.assign(REGISTRY, types); }
export const hasType = (t) => typeof REGISTRY[t] === 'function';
export const typeNames = () => Object.keys(REGISTRY);

const BAD = /NaN|undefined|null|Infinity|\[object/;

/** 判斷兩題是不是同一題：題目＋選項都一樣才算（有些題型題目文字固定，只有選項不同） */
// 聽寫題的題目文字都一樣，所以也比要唸的字和圖
export const questionKey = (q) => q.text + '|' + (q.speech || '') + '|' + (q.image || '') + '|' + (q.options || []).map((o) => o.text).sort().join('|');

/**
 * 同一份考卷裡「看起來是同一題」（2026-12-05 修：同一句錯別字題出現兩次，只是錯的選項不一樣）：
 * 題目、語音、圖一樣，而且正確答案也一樣，就算干擾選項不同也當成重複。
 * 題目文字固定的題型（「哪一個字的部首和其他三個不同？」）正確答案不一樣，就不算重複。
 */
export const sameQuestionKey = (q) => q.text + '|' + (q.speech || '') + '|' + (q.image || '') + '|'
  + (q.options || []).filter((o) => o.correct).map((o) => o.text).sort().join('|') + '|' + (q.answers || []).map(String).sort().join('|');
/** 出一份考卷時記住出過哪些題：questionKey 或 sameQuestionKey 任一個一樣就算重複 */
function seenSet() {
  const keys = new Set();
  return {
    has: (q) => keys.has('a:' + questionKey(q)) || keys.has('b:' + sameQuestionKey(q)),
    add: (q) => { keys.add('a:' + questionKey(q)); keys.add('b:' + sameQuestionKey(q)); },
  };
}

/**
 * 防止同一份考卷「別題露出這題的答案」（2026-12-16 家長回報：英語第 1 題要拼 Wednesday，第 8 題選擇題的選項就有 Wednesday，小孩切過去照抄）。
 * 要藏的答案：填答題的 answers（爸媽批改的造詞造句不算，本來就會看到生字）；出題程式也可以自己寫 hides：
 *   字串＝這個字不能出現在別題；陣列＝陣列裡每一個同時出現才算露（例如國語「看國字寫注音」：那個字＋它的注音）。
 * 別題看得到的：題目文字＋選項（技巧說明交卷後才看得到，朗讀不算）。
 * 露在題目文字或正確選項 → 那一題重出；只露在錯的選項 → 拿掉那個選項（剩不到 3 個選項就重出）。
 * 英文照整個字比（不分大小寫，3 個字母以下的短字不管），中文、注音照字串比（空白不算）。
 */
const ASCII = /^[\x00-\x7f]+$/;
const squeeze = (s) => String(s).replace(/[\sˉ]/g, '');
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function showsOne(secret, text) {
  const s = String(secret ?? '').trim();
  if (!s) return false;
  if (ASCII.test(s)) {
    if (s.replace(/[^a-z]/gi, '').length < 3) return false;
    return new RegExp('(^|[^a-z])' + escRe(s) + '($|[^a-z])', 'i').test(text);
  }
  const q = squeeze(s);
  return !!q && squeeze(text).includes(q);
}
const showsSecret = (sec, text) => (Array.isArray(sec) ? sec.length > 0 && sec.every((s) => showsOne(s, text)) : showsOne(sec, text));
/** 這一題要藏的答案 */
export function secretsOf(q) {
  if (Array.isArray(q?.hides)) return q.hides;
  if (q?.type === '填答' && !q.parentCheck) return (q.answers || []).map(String);
  return [];
}
const coreText = (q) => [q.text || '', ...(q.options || []).filter((o) => o.correct).map((o) => String(o.text))].join('\n');
/** 秘密 sec 在 q 裡：'hard'＝題目或正確選項露出；否則回傳要拿掉的錯選項 index 陣列 */
function exposure(q, sec) {
  const core = coreText(q);
  if (showsSecret(sec, core)) return 'hard';
  const drop = [];
  (q.options || []).forEach((o, i) => { if (!o.correct && showsSecret(sec, core + '\n' + String(o.text))) drop.push(i); });
  return drop;
}
/**
 * 選擇題的答案也不能寫在別題的題目文字裡（2026-12-17 家長要求）：例如是非題寫「兩個燈泡並聯，一個壞了另一個還會亮」，
 * 同一份考卷的選擇題就在問「另一個燈泡會怎樣？」。只看別題的題目文字（選項、技巧說明不算）。
 * 不算露答案的：甲乙丙丁、正確錯誤這種通用答案；太短的答案（中文不到 3 個字、英文不到 4 個字母）；
 * 別題的選項裡本來就有這個答案（那題也在問它）；只出現在「」裡（被問的名稱，例如「下列哪一項屬於「電的良導體」」）；
 * 兩題都是同一篇短文的閱讀題（短文本來就寫著答案）。
 */
const GENERIC_ANS = /^(甲|乙|丙|丁|戊|己|⭕ 正確|❌ 錯誤|True（對）|False（錯）|正確|錯誤|對|錯|是|否)$/;
const trimAns = (s) => String(s ?? '').trim().replace(/[.!?。！？]+$/, '');
const squeeze2 = (s) => String(s).replace(/[\sˉ。．.，,！!？?、]/g, '');
export function choiceSecretOf(q) {
  if (q?.type !== '選擇' || q.noChoiceSecret) return null;
  const right = (q.options || []).filter((o) => o.correct);
  if (right.length !== 1) return null;
  const a = trimAns(right[0].text);
  if (!a || GENERIC_ANS.test(a)) return null;
  if (ASCII.test(a)) return a.replace(/[^a-z]/gi, '').length >= 4 ? a : null;
  return squeeze2(a).length >= 3 ? a : null;
}
export function revealsChoice(a, b) {
  const sec = choiceSecretOf(a);
  if (!sec || a === b) return false;
  if (/reading/.test(a.gen || '') && /reading/.test(b.gen || '')) return false;
  if ((b.options || []).some((o) => squeeze2(trimAns(o.text)) === squeeze2(sec))) return false;
  const text = String(b.text || '').replace(/「[^」]*」/g, '');
  if (ASCII.test(sec)) return new RegExp('(^|[^a-z])' + escRe(sec) + '($|[^a-z])', 'i').test(text);
  return squeeze2(text).includes(squeeze2(sec));
}

/** 整份考卷有哪些題目露出別題的答案：[{ from: 第幾題（藏答案的）, to: 第幾題（露出的）, secret }]（測試用） */
export function leaksIn(questions) {
  const out = [];
  questions.forEach((a, i) => questions.forEach((b, j) => {
    if (i === j) return;
    for (const sec of secretsOf(a)) {
      const text = [b.text || '', ...(b.options || []).map((o) => String(o.text))].join('\n');
      if (showsSecret(sec, text)) out.push({ from: a.no || String(i + 1), to: b.no || String(j + 1), secret: sec });
    }
    if (revealsChoice(a, b)) out.push({ from: a.no || String(i + 1), to: b.no || String(j + 1), secret: choiceSecretOf(a), choice: true });
  }));
  return out;
}
/** 題目寫了 freshAnswer：同一份考卷不要再考別題填過的同一個答案（單字少的關卡，2026-12-23） */
const sameAnswer = (a, b) => (a.freshAnswer || b.freshAnswer) && a.type === '填答' && b.type === '填答'
  && String(a.answers?.[0] ?? '').toLowerCase() === String(b.answers?.[0] ?? '').toLowerCase();
/** 出一份考卷時用：fit(q) 回傳可以放進考卷的題目（可能拿掉了錯選項），會露答案就回傳 null */
function leakGuard(minOptions = 3) {
  const placed = [];
  const enough = (q, n) => n >= Math.min(minOptions, (q.options || []).length);
  return {
    placed,
    fit(q) {
      for (const p of placed) if (sameAnswer(p, q) || revealsChoice(p, q) || revealsChoice(q, p)) return null;
      const mine = new Set();
      for (const p of placed) for (const sec of secretsOf(p)) {
        const e = exposure(q, sec);
        if (e === 'hard') return null;
        e.forEach((i) => mine.add(i));
      }
      const others = new Map();
      for (const sec of secretsOf(q)) for (const p of placed) {
        const e = exposure(p, sec);
        if (e === 'hard') return null;
        if (e.length) { const s = others.get(p) || new Set(); e.forEach((i) => s.add(i)); others.set(p, s); }
      }
      if (mine.size && !enough(q, q.options.length - mine.size)) return null;
      for (const [p, s] of others) if (!enough(p, p.options.length - s.size)) return null;
      for (const [p, s] of others) p.options = p.options.filter((_, i) => !s.has(i));
      return mine.size ? { ...q, options: q.options.filter((_, i) => !mine.has(i)) } : q;
    },
    add(q) { placed.push(q); },
  };
}

/**
 * 這一關出題用的參數：科目的數字範圍 cfg，再加上這一關的教材檔（關卡檔 bank 欄位，cfg.banks 裡找）。
 * 英語關卡寫了 bank 卻找不到教材檔時，丟出錯誤（畫面會列出來）。
 */
export function levelCfg(level, cfg = {}) {
  const id = bankOf(level);
  if (!id) return cfg;
  // 數學關卡只借教材檔做重點學習卡（出題全由程式動態產生），純數學測試未載入 banks 時安全略過
  if (level?.meta?.subject === '數學' && !cfg?.banks) return cfg;
  const bank = cfg?.banks?.[id];
  if (!bank) throw new Error('讀不到教材檔 ' + id + '.md');
  return { ...cfg, bank, bankId: id }; // bankId：弱點題型用（自然、社會照教材檔第幾部分分題型）
}

/** 檢查一題；有問題回傳說明，沒問題回傳空字串 */
export function checkQuestion(q) {
  if (!q || !q.text || !q.tip) return '缺題目或技巧';
  if (BAD.test(q.text) || BAD.test(q.tip)) return '文字有怪字：' + q.text;
  if (q.type === '選擇') {
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) return '選項數不對';
    if (q.options.filter((o) => o.correct).length !== 1) return '正確選項不是剛好一個';
    const texts = q.options.map((o) => String(o.text));
    if (new Set(texts).size !== texts.length) return '選項重複';
    if (texts.some((t) => !t || BAD.test(t))) return '選項有怪字';
    return '';
  }
  if (q.type !== '填答') return '題型不對';
  if (!Array.isArray(q.answers) || !q.answers.length) return '沒有答案';
  if (q.answers.some((a) => !String(a) || BAD.test(String(a)))) return '答案有怪字';
  return '';
}

/** 用亂數出一題 type；cfg 是這個科目的數字範圍 */
export function generateQuestion(type, rng, cfg = {}) {
  const gen = REGISTRY[type];
  if (!gen) throw new Error('沒有這種題型：' + type);
  let lastErr = '';
  for (let i = 0; i < 300; i++) {
    const r = rng.fork();
    let q;
    try { q = gen(r, cfg); } catch (err) { if (isRetry(err)) continue; throw err; }
    const bad = checkQuestion(q);
    if (!bad) return { options: [], answers: [], unit: '', speech: '', ...q, gen: type, ...(cfg.bankId ? { bankId: cfg.bankId } : {}) };
    lastErr = bad;
  }
  throw new Error(type + ' 出不出合格的題目（' + (lastErr || '數字條件太嚴') + '），請放寬數字範圍');
}

/** 「dec-div*4, dec-round*2」→ [{ type, count }]；也接受 ×、x 和全形逗號 */
export function parseMake(s) {
  return String(s || '').split(/[,，、]/).map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = part.match(/^([a-z0-9-]+)\s*(?:[*×x]\s*(\d+))?$/i);
    if (!m) throw new Error('make 看不懂：' + part);
    return { type: m[1], count: m[2] ? Number(m[2]) : 1 };
  });
}

export const makeCount = (make) => parseMake(make).reduce((s, x) => s + x.count, 0);

/**
 * 出一題放得進這份考卷的題目：不重複、不露出別題的答案（leakGuard）。
 * 試 120 次都不行（題庫太小，例如一星期只有 7 天；2026-12-23 從 40 次改多，單字少的關卡才排得出來），就只求不重複，避免出不了題。
 */
function pickFit(make, seen, guard, tries = 120) {
  let first = null;
  for (let t = 0; t < tries; t++) {
    const q = make();
    if (seen.has(q)) { first = first || q; continue; }
    first = first || q;
    const ok = guard.fit(q);
    if (ok) return ok;
  }
  let q = first;
  for (let t = 0; t < 20 && seen.has(q); t++) q = make();
  return q;
}

/**
 * 依 make 出一整關的題目。同一題型不會出一模一樣的題目，也不會露出別題的答案。
 * 一題一題躲不開的（例如前面填答要寫 went，後面看圖填空的句子剛好有 went），整份重出，最多 12 次，挑露最少的一份。
 */
export function buildQuestions(make, rng, cfg = {}) {
  let best = null;
  let bestN = Infinity;
  for (let k = 0; k < 12; k++) {
    const qs = buildOnce(make, rng, cfg);
    const n = leaksIn(qs).length;
    if (n < bestN) { best = qs; bestN = n; }
    if (!n) break;
  }
  return best;
}

function buildOnce(make, rng, cfg) {
  const out = [];
  const seen = seenSet();
  const guard = leakGuard();
  for (const { type, count } of parseMake(make)) {
    // 同一組連續題型共用暫存狀態（例如國語閱讀理解：一次抽定 1 篇短文，依序連答 5 題）
    const batch = {};
    const c = { ...cfg, _batch: batch, _batchCount: count };
    for (let i = 0; i < count; i++) {
      const q = pickFit(() => generateQuestion(type, rng, c), seen, guard);
      seen.add(q);
      guard.add(q);
      out.push(q);
    }
  }
  return out.map((q, i) => ({ ...q, no: String(i + 1) }));
}

/**
 * 關卡檔有 make 的話，出一份新題目（回傳新的關卡物件，不改原來的）。
 * 沒有 make 的關卡原樣回傳（手寫題目的關卡照舊可以用）。
 */
export function materialize(level, { seed = newSeed(), cfg = {} } = {}) {
  if (!level?.meta?.make) return level;
  const rng = createRng(seed);
  const c = levelCfg(level, cfg);
  const out = { ...level, seed, questions: buildQuestions(level.meta.make, rng, c) };
  // 混合題的關卡（shuffle: true，2027-01-01）：題型每次換順序，小孩才要自己判斷用哪個方法
  if (level.meta.shuffle === 'true' || level.meta.shuffle === true) out.questions = rng.shuffle(out.questions).map((q, i) => ({ ...q, no: String(i + 1) }));
  // 英語：學習卡從教材檔來（關卡檔 cards 欄位寫要哪幾段，例如 places, activities）
  if (c.bank && level.meta.cards) out.cards = bankCards(c.bank, level.meta.cards, c).map((x, i) => ({ ...x, no: String(i + 1) }));
  return out;
}

/**
 * 綜合練習：從勾選的單元抽題。
 * units：[{ unit, levels: [關卡…] }]（每個單元底下的關卡，用它們的 make 當題庫）
 * count：總題數；平均分給勾選的單元，多出來的輪流給。
 * meta：{ id, kid, grade, subject, name, minutes }
 */
export function mixLevel(units, { count, seed = newSeed(), cfg = {}, meta = {} }) {
  const chosen = units.filter((u) => u.levels.some((l) => l.meta.make));
  if (!chosen.length) throw new Error('沒有可以出題的單元');
  const rng = createRng(seed);
  const share = chosen.map((_, i) => Math.floor(count / chosen.length) + (i < count % chosen.length ? 1 : 0));
  const order = rng.shuffle(chosen.map((_, i) => i)); // 多出來的題數隨機給，不要老是給第一個單元
  const per = new Array(chosen.length).fill(0);
  order.forEach((idx, i) => { per[idx] = share[i]; });
  const questions = [];
  const seen = seenSet();
  const guard = leakGuard();
  chosen.forEach((u, i) => {
    // 這個單元所有題型，照關卡裡的題數當權重，輪著抽，避免同一種題型擠在一起
    // 每個題型記住它那一關的參數（英語每一關可以有自己的教材檔）
    const pool = [];
    for (const l of u.levels) {
      // 需要爸媽檢核的造詞造句關不進限時綜合練習，確保小孩獨自練習流暢
      if (l.meta?.parentCheck === true || String(l.meta?.parentCheck) === 'true') continue;
      const lc = levelCfg(l, cfg);
      for (const { type, count: c } of parseMake(l.meta.make || '')) for (let k = 0; k < c; k++) pool.push({ type, lc, from: l.meta.id });
    }
    if (!pool.length) return;
    let bag = [];
    for (let n = 0; n < per[i]; n++) {
      if (!bag.length) bag = rng.shuffle(pool);
      const { type, lc, from } = bag.pop();
      const q = { ...pickFit(() => generateQuestion(type, rng, lc), seen, guard), unitName: u.unit, from };
      seen.add(q);
      guard.add(q);
      questions.push(q);
    }
  });
  const mixed = rng.shuffle(questions).map((q, i) => ({ ...q, no: String(i + 1) }));
  return { meta: { ...meta, mix: true }, questions: mixed, seed, file: '' };
}
