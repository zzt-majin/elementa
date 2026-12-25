// engine/quiz.js
// 測驗引擎：出一場測驗、記答案、計時、判分、挑出錯題重練。
// 純邏輯，不碰畫面、不含題目和小孩名字，瀏覽器和 Node 都能用。
// 時間一律用「毫秒時間戳」傳進來（now），方便測試，也不受分頁休眠影響。

import { checkChineseAnswer } from './chinese.js';

/** 預設參數；實際值從 config/quiz.json 讀，沒填的才用這裡的 */
export const QUIZ_DEFAULTS = {
  minutesPerQuestion: 1,        // 關卡沒填 minutes 時，一題幾分鐘
  retrySecondsPerQuestion: 60,  // 錯題重練時，一題幾秒
  lowTimeSeconds: 60,           // 剩下幾秒時時鐘變紅
  tickMs: 250,                  // 時鐘多久更新一次
  warnBlankOnSubmit: true,      // 有空白題時，交卷要按兩次
  reviewWrongSeconds: 2,        // 交卷後有錯題時，每張錯題卡先閱讀幾秒才能點「我看懂了」（0 = 不倒數）
  draftMinutes: 30,             // 寫到一半網頁被重新整理，幾分鐘內可以接著寫（0 = 不留）
  requireWrongReview: true,     // 交卷後有錯題時，是否要求點完全部錯題才解鎖下方按鈕
};

export function quizSettings(config = {}) {
  const s = { ...QUIZ_DEFAULTS };
  for (const k of Object.keys(QUIZ_DEFAULTS)) {
    const v = config[k];
    if (k === 'reviewWrongSeconds' || k === 'draftMinutes') {
      if (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= (k === 'draftMinutes' ? 1440 : 60)) {
        s[k] = Number(v);
      }
      continue;
    }
    if (typeof QUIZ_DEFAULTS[k] === 'number' && Number.isFinite(Number(v)) && Number(v) > 0) s[k] = Number(v);
    if (typeof QUIZ_DEFAULTS[k] === 'boolean' && typeof v === 'boolean') s[k] = v;
  }
  return s;
}

// ---------- 判分 ----------

/** 全形轉半形、去掉空白和千分位逗號、英文轉小寫 */
export function normalizeAnswer(s) {
  return String(s ?? '')
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
    .replace(/\s+/g, '')
    .replace(/,/g, '')
    .toLowerCase();
}

const isBlank = (v) => v === undefined || v === null || v === '';

/**
 * 這一題答對了嗎（整題都對才算）？
 * 選擇題 given 是選項的位置（0 起算）；填答題 given 是小孩打的字。
 * 填答題：整理後和任一個標準答案相同，或兩邊都是數字且相等，就算對。
 * 分數不會自動約分比對（9/10 和 18/20 不同），要接受的寫法請在關卡檔用 | 列出。
 * 英語題（lang: 'en'）照 englishCredit 的規則：只有拿到整題分數才算對。
 */
export function isCorrect(q, given) {
  if (isBlank(given)) return false;
  if (q.type === '選擇') {
    const i = q.options.findIndex((o) => o.correct);
    return Number(given) === i;
  }
  if (q.lang === 'en') return englishCredit(q, given).credit === 1;
  if (q.lang === 'zh') return checkChineseAnswer(q, given).credit === 1;
  const g = normalizeAnswer(given);
  if (!g) return false;
  return q.answers.some((a) => {
    const n = normalizeAnswer(a);
    if (n === g) return true;
    const x = Number(n);
    const y = Number(g);
    return n !== '' && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < 1e-9;
  });
}

// ---------- 英語判分 ----------

/** 英語答案的整理：全形轉半形、彎引號變直的、中文句號變英文句號、多的空格合成一個 */
export function cleanEnglish(s) {
  return String(s ?? '')
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/。/g, '.')
    .replace(/　/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CONTRACTIONS = [
  [/\bdidn't\b/g, 'did not'], [/\bdon't\b/g, 'do not'], [/\bdoesn't\b/g, 'does not'],
  [/\bisn't\b/g, 'is not'], [/\baren't\b/g, 'are not'], [/\bwasn't\b/g, 'was not'], [/\bweren't\b/g, 'were not'],
  [/\bi'm\b/g, 'i am'], [/\bit's\b/g, 'it is'], [/\bcan't\b/g, 'can not'], [/\bcannot\b/g, 'can not'],
];

/** 只比字（拼字）：不分大小寫、拿掉標點、縮寫展開（didn't ＝ did not），字和字之間一個空格 */
export function englishWords(s) {
  let t = cleanEnglish(s).toLowerCase().replace(/[.,!?;:"]/g, ' ');
  for (const [re, to] of CONTRACTIONS) t = t.replace(re, to);
  return t.replace(/\s+/g, ' ').trim();
}

/**
 * 英語填答題拿幾分：{ credit: 1 | 0.5 | 0, notes: [] }
 * 單字／片語：拼字對就 1（不分大小寫、前後空白和標點不算）。
 * 整句（q.sentence）：拼字錯 0；拼字對但第一個字沒大寫或句尾標點不對，得一半。
 * notes：'spell'（拼錯或少字）、'cap'（第一個字要大寫）、'period'（句尾要句點）、'question'（問句要問號）。
 */
export function englishCredit(q, given) {
  if (isBlank(given)) return { credit: 0, notes: [] };
  const g = cleanEnglish(given);
  const words = englishWords(g);
  if (!words) return { credit: 0, notes: [] };
  const hit = (q.answers || []).find((a) => englishWords(a) === words);
  if (!hit) return { credit: 0, notes: ['spell'] };
  if (!q.sentence) return { credit: 1, notes: [] };
  const notes = [];
  const first = g.match(/[A-Za-z]/);
  if (!first || first[0] !== first[0].toUpperCase()) notes.push('cap');
  const want = cleanEnglish(hit).slice(-1);
  if (/[.?!]/.test(want) && g.slice(-1) !== want) notes.push(want === '?' ? 'question' : 'period');
  return { credit: notes.length ? 0.5 : 1, notes };
}

/** 這一題拿幾分（0～1）和原因；數學和選擇題只有 1 或 0 */
export function creditOf(q, given) {
  if (q.lang === 'en' && q.type !== '選擇') return englishCredit(q, given);
  if (q.lang === 'zh' && q.type !== '選擇') {
    const r = checkChineseAnswer(q, given);
    return { credit: r.credit, notes: [] };
  }
  return { credit: isCorrect(q, given) ? 1 : 0, notes: [] };
}

/** 正確答案要怎麼顯示 */
export function correctText(q) {
  if (q.type === '選擇') return (q.options.find((o) => o.correct) || {}).text || '';
  return (q.answers[0] || '') + (q.unit ? ' ' + q.unit : '');
}

/** 小孩的答案要怎麼顯示；沒寫回傳空字串 */
export function givenText(q, given) {
  if (isBlank(given)) return '';
  if (q.type === '選擇') return (q.options[Number(given)] || {}).text || '';
  return String(given);
}

// ---------- 點字卡 ----------

/** 點字卡排成的句子：字和字之間空一格，標點（. ? ! ,）黏在前一個字後面 */
export function joinTiles(list) {
  let out = '';
  for (const t of list || []) {
    const w = String(t).trim();
    if (!w) continue;
    out += /^[.?!,]$/.test(w) || !out ? w : ' ' + w;
  }
  return out;
}

// ---------- 一場測驗 ----------

/** 整關的限時（秒）：關卡有填 minutes 就用，沒填就照題數算 */
export function levelLimitSeconds(level, settings = QUIZ_DEFAULTS) {
  const m = Number.isFinite(level.meta.minutes) && level.meta.minutes > 0
    ? level.meta.minutes
    : Math.max(1, level.questions.length) * settings.minutesPerQuestion;
  return Math.round(m * 60);
}

/**
 * 開一場測驗。
 * only：錯題重練時傳入要練的題目位置（0 起算）；不傳就是整關。
 */
export function createSession(level, { only = null, now = Date.now(), settings = QUIZ_DEFAULTS } = {}) {
  if (!level || !level.questions.length) throw new Error('這一關還沒有題目');
  const order = only && only.length
    ? only.filter((i) => i >= 0 && i < level.questions.length)
    : level.questions.map((_, i) => i);
  const retry = !!(only && only.length);
  const limit = retry ? order.length * settings.retrySecondsPerQuestion : levelLimitSeconds(level, settings);
  return {
    levelId: level.meta.id,
    order,
    answers: {},
    current: 0,
    retry,
    limit,
    startedAt: now,
    deadline: now + limit * 1000,
    finished: false,
  };
}

/** 記下目前這題（或指定題）的答案；字串會去掉頭尾空白 */
export function setAnswer(session, value, qIndex = session.order[session.current]) {
  if (session.finished) return session;
  session.answers[qIndex] = typeof value === 'string' ? value.trim() : value;
  return session;
}

/** 換到第 n 題（依出題順序，0 起算） */
export function goTo(session, n) {
  if (n >= 0 && n < session.order.length) session.current = n;
  return session;
}

export const answered = (session, qIndex) => !isBlank(session.answers[qIndex]);
export const blankCount = (session) => session.order.filter((i) => !answered(session, i)).length;

/** 剩下幾秒（可能有小數，最小 0） */
export function secondsLeft(session, now = Date.now()) {
  return Math.max(0, (session.deadline - now) / 1000);
}

/**
 * 寫到一半的考卷（2026-12-25，手機不小心重新整理也不會白寫）：存成可以放進 localStorage 的樣子。
 * 只存還剩幾秒，不存幾點截止：重新整理、網頁重開的那段時間不扣。
 */
export function packDraft(session, now = Date.now()) {
  if (!session || session.finished || session.battle) return null;
  const { levelId, order, answers, current, retry, limit, tilePicks } = session;
  return { levelId, order, answers, current, retry, limit, ...(tilePicks ? { tilePicks } : {}), left: Math.round(secondsLeft(session, now)), at: now };
}

/** 存起來的考卷還能不能接著寫；可以就回傳新的 session（從剩下的秒數繼續），太久、壞掉、和題目對不上回傳 null */
export function resumeDraft(draft, level, { now = Date.now(), settings = QUIZ_DEFAULTS } = {}) {
  const d = draft;
  if (!d || typeof d !== 'object' || !Array.isArray(level?.questions) || !level.questions.length || d.levelId !== level.meta?.id) return null;
  if (!(settings.draftMinutes > 0) || !Number.isFinite(d.at) || d.at > now + 60000 || now - d.at > settings.draftMinutes * 60000) return null;
  if (!(d.limit > 0) || !(d.left > 0)) return null;
  const n = level.questions.length;
  if (!Array.isArray(d.order) || !d.order.length || d.order.some((i) => !Number.isInteger(i) || i < 0 || i >= n)) return null;
  const answers = {};
  for (const [k, v] of Object.entries(d.answers && typeof d.answers === 'object' ? d.answers : {})) if (d.order.includes(Number(k)) && (typeof v === 'string' || Number.isInteger(v))) answers[k] = v;
  const left = Math.min(d.left, d.limit);
  const deadline = now + left * 1000;
  return {
    levelId: d.levelId, order: d.order.slice(), answers,
    current: Number.isInteger(d.current) && d.current >= 0 && d.current < d.order.length ? d.current : 0,
    retry: !!d.retry, limit: d.limit, startedAt: deadline - d.limit * 1000, deadline, finished: false,
    ...(d.tilePicks && typeof d.tilePicks === 'object' ? { tilePicks: d.tilePicks } : {}),
  };
}

/** 判分並結束這一場。之後再改答案不會有效果。 */
export function grade(session, level, { now = Date.now(), timeUp = false } = {}) {
  session.finished = true;
  const used = Math.min(session.limit, Math.max(0, Math.round((now - session.startedAt) / 1000)));
  const items = session.order.map((index) => {
    const q = level.questions[index];
    const given = session.answers[index];
    return {
      index,
      no: q.no,
      question: q,
      given,
      givenText: givenText(q, given),
      rightText: correctText(q),
      ...gradeOne(q, given),
    };
  });
  // 英語句子可以有半分（只錯大寫或標點），總分可能是 7.5
  const score = Math.round(items.reduce((s, x) => s + x.credit, 0) * 2) / 2;
  return {
    levelId: level.meta.id,
    score,
    total: items.length,
    perfect: items.every((x) => x.ok),
    used,
    limit: session.limit,
    timeUp: !!timeUp,
    retry: session.retry,
    at: new Date(now).toISOString(),
    items,
  };
}

function gradeOne(q, given) {
  const { credit, notes } = creditOf(q, given);
  return { credit, notes, ok: credit === 1 };
}

/**
 * 這一關分幾種練（2026-12-25，長母音的找字、拼法、聽音）：題目的 part 有兩種以上才算，順序照題目。
 * questions：題目陣列；回傳 [{ part, at: [題目位置] }]，不分種回傳 []
 */
export function partsOf(questions) {
  const out = new Map();
  (questions || []).forEach((q, i) => { if (q?.part) { if (!out.has(q.part)) out.set(q.part, []); out.get(q.part).push(i); } });
  return out.size >= 2 && [...out.values()].reduce((s, a) => s + a.length, 0) === questions.length ? [...out].map(([part, at]) => ({ part, at })) : [];
}

/** 成績照每一種分開算：[{ part, right, total }]；沒寫的算沒對 */
export function partScores(result) {
  const items = result?.items || [];
  return partsOf(items.map((x) => x.question)).map(({ part, at }) => ({ part, right: at.filter((i) => items[i].ok).length, total: at.length }));
}

/** 錯題重練要練哪幾題（題目位置；半對的也要練） */
export const wrongIndices = (result) => result.items.filter((x) => !x.ok).map((x) => x.index);

/** 把成績清單拆成「錯題（含半對）」和「答對題」，保留原本第幾題（orderNo，從 1 起算）與 items 索引（itemIdx） */
export function partitionResultItems(result) {
  const wrong = [];
  const correct = [];
  (result?.items || []).forEach((item, itemIdx) => {
    const entry = { item, itemIdx, orderNo: itemIdx + 1 };
    if (item.ok) correct.push(entry);
    else wrong.push(entry);
  });
  return { wrong, correct };
}

/**
 * 交卷後錯題檢視狀態（2026-12-04 家長定）：
 * 有錯題（含英語半對）且 requireWrongReview 為 true 時，每張錯題卡需先等 reviewWrongSeconds 秒、
 * 點選「我看懂哪裡錯了」打勾，全部錯題都打勾後才解鎖下方按鈕。全對時直接解鎖（active = false）。
 */
export function createWrongReview(result, { settings = QUIZ_DEFAULTS, now = Date.now() } = {}) {
  const s = quizSettings(settings);
  const { wrong } = partitionResultItems(result);
  const itemIndices = wrong.map((w) => w.itemIdx);
  const active = s.requireWrongReview && itemIndices.length > 0;
  return {
    active,
    itemIndices,
    waitMs: Math.round(s.reviewWrongSeconds * 1000),
    startedAt: now,
    checked: {},
  };
}

/** 還剩幾秒才可點「我看懂了」（無條件進位，0 表示可以點了） */
export function wrongReviewSecondsLeft(review, now = Date.now()) {
  if (!review?.active || !(review.waitMs > 0)) return 0;
  const leftMs = review.startedAt + review.waitMs - now;
  return leftMs > 0 ? Math.ceil(leftMs / 1000) : 0;
}

/** 這一張錯題卡現在能不能點「我看懂了」 */
export function canConfirmWrongItem(review, itemIdx, now = Date.now()) {
  if (!review?.active) return false;
  if (!review.itemIndices.includes(itemIdx)) return false;
  if (review.checked[itemIdx]) return false;
  return wrongReviewSecondsLeft(review, now) === 0;
}

/** 勾選某一張錯題卡為「已看懂」；成功回傳 true，尚未到秒數或已勾過回傳 false */
export function confirmWrongItem(review, itemIdx, now = Date.now()) {
  if (!canConfirmWrongItem(review, itemIdx, now)) return false;
  review.checked[itemIdx] = true;
  return true;
}

/** 回傳錯題檢視進度：{ total, done, remaining, unlocked } */
export function wrongReviewProgress(review) {
  if (!review?.active) return { total: 0, done: 0, remaining: 0, unlocked: true };
  const total = review.itemIndices.length;
  const done = review.itemIndices.filter((i) => !!review.checked[i]).length;
  const remaining = Math.max(0, total - done);
  return { total, done, remaining, unlocked: remaining === 0 };
}

/** 存檔或送到後台用的精簡版（不含題目全文） */
export function resultSummary(result, level) {
  return {
    kid: level.meta.kid || '',
    level: level.meta.id,
    levelName: level.meta.name || '',
    grade: level.meta.grade || '',
    subject: level.meta.subject || '',
    source: level.meta.source || '',
    at: result.at,
    score: result.score,
    total: result.total,
    used: result.used,
    limit: result.limit,
    timeUp: result.timeUp,
    retry: result.retry,
    blanks: result.items.filter((x) => isBlank(x.given)).length,
    items: result.items.map((x) => ({ n: x.no, ok: x.ok, ...(x.credit > 0 && x.credit < 1 ? { half: true } : {}), given: x.givenText, right: x.rightText })),
  };
}

// ---------- 計時 ----------

/**
 * 倒數計時器。每 tickMs 呼叫 onTick(剩下秒數)，時間到呼叫一次 onEnd()。
 * 用截止時間算剩餘時間，平板切到背景再回來也不會多給時間。
 * clock 可以換掉（測試用）。
 */
export function createCountdown(session, { onTick, onEnd, tickMs = QUIZ_DEFAULTS.tickMs, clock = defaultClock } = {}) {
  let id = null;
  let ended = false;
  const step = () => {
    const left = secondsLeft(session, clock.now());
    if (onTick) onTick(left);
    if (left <= 0 && !ended) {
      ended = true;
      stop();
      if (onEnd) onEnd();
    }
  };
  function stop() { if (id !== null) { clock.clear(id); id = null; } }
  id = clock.every(step, tickMs);
  step();
  return { stop, check: step };
}

const defaultClock = {
  now: () => Date.now(),
  every: (fn, ms) => setInterval(fn, ms),
  clear: (id) => clearInterval(id),
};

/** 秒數變成 m:ss（無條件進位，剩 0.3 秒顯示 0:01） */
export function mmss(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
