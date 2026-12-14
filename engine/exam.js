// engine/exam.js
// 期末考倒數和範圍（2026-12-14 家長 ok）。純計算，不碰畫面；日期、範圍都在 config/exam.json。
//
//   進故事島前跳「期末考倒數」：還有幾天、考試日期、每一科的範圍和複習進度。
//   lockFrom 那天起到最後一天考完：有寫範圍的科目，範圍外的測驗塔關卡變灰、不能寫；沒寫範圍的科目（例如數學還不知道）全部照常。
//   學習卡不鎖。考完的隔天起自動恢復，跳一次「期末考辛苦了！」（afterDays 天內、每個小孩一次）。

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PREFIX = /^[a-z0-9-]{1,60}$/;
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const num = (v, d, lo, hi) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
const goodDay = (s) => typeof s === 'string' && DAY.test(s) && new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))).toISOString().slice(0, 10) === s; // 2027-13-01、2027-02-30 不算

/** config/exam.json → 規則；亂填的日期、範圍丟掉（沒有日期 = 關掉） */
export function examRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const dates = [...new Set((Array.isArray(r.dates) ? r.dates : []).filter(goodDay))].sort();
  const kids = {};
  for (const [kid, subs] of Object.entries(isObj(r.kids) ? r.kids : {})) {
    if (!isObj(subs)) continue;
    const out = {};
    for (const [subject, v] of Object.entries(subs)) {
      if (!isObj(v)) continue;
      const levels = (Array.isArray(v.levels) ? v.levels : []).map(String).filter((p) => PREFIX.test(p));
      if (!levels.length) continue;
      out[subject] = { label: String(v.label || ''), levels };
    }
    if (Object.keys(out).length) kids[kid] = out;
  }
  const schedule = {};
  for (const [d, v] of Object.entries(isObj(r.schedule) ? r.schedule : {})) if (goodDay(d) && String(v || '').trim()) schedule[d] = String(v).trim();
  return {
    id: /^[a-z0-9-]{1,40}$/.test(String(r.id || '')) ? r.id : 'exam',
    name: String(r.name || ''),
    dates,
    lockFrom: goodDay(r.lockFrom) ? r.lockFrom : dates[0] || '',
    warnDays: num(r.warnDays, 7, 0, 60),
    urgentDays: num(r.urgentDays, 3, 0, 60),
    afterDays: num(r.afterDays, 3, 0, 30),
    kids,
    schedule,
  };
}

/** 某個時間在這個時區是哪一天：'2027-01-12' */
export function dayOf(ms, timeZone = 'Asia/Taipei') {
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
    const g = (t) => p.find((x) => x.type === t)?.value;
    if (g('year') && g('month') && g('day')) return g('year') + '-' + g('month') + '-' + g('day');
  } catch { /* 時區不認得：照台灣時間算 */ }
  return new Date(ms + 8 * 3600000).toISOString().slice(0, 10);
}
const dayNum = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;

/**
 * 現在是哪個階段：
 *   off（沒設定）、before（還沒考：days = 還有幾天）、during（考試當天：nth 第幾天、last 是不是最後一天）、
 *   after（考完 afterDays 天內）、done（更晚）。
 *   lock：要不要鎖範圍外的關卡（lockFrom 那天起到最後一天考完）。
 *   level：倒數卡的顏色（calm、warn、urgent、today、after）。
 */
export function examPhase(now, rules = examRules({}), timeZone = 'Asia/Taipei') {
  if (!rules.dates.length) return { phase: 'off', lock: false, days: 0, level: 'calm', today: '' };
  const today = dayOf(now, timeZone);
  const t = dayNum(today);
  const first = dayNum(rules.dates[0]);
  const last = dayNum(rules.dates[rules.dates.length - 1]);
  const lock = !!rules.lockFrom && t >= dayNum(rules.lockFrom) && t <= last;
  if (t < first) {
    const days = first - t;
    const level = days <= rules.urgentDays ? 'urgent' : days <= rules.warnDays ? 'warn' : 'calm';
    return { phase: 'before', lock, days, level, today };
  }
  if (t <= last) {
    const nth = rules.dates.indexOf(today) + 1; // 兩天中間不考的日子：0
    return { phase: 'during', lock, days: 0, nth, last: t === last, level: 'today', today };
  }
  if (t - last <= rules.afterDays) return { phase: 'after', lock: false, days: 0, level: 'after', today };
  return { phase: 'done', lock: false, days: 0, level: 'calm', today };
}

/** 這個小孩這一科的範圍：{ label, levels } 或 null（沒寫範圍 = 全部照常） */
export function scopeOf(kid, subject, rules = examRules({})) {
  return rules.kids?.[kid]?.[subject] || null;
}

/** 關卡代號在不在範圍裡：一樣，或是「範圍代號-…」開頭（jie-6a-zh-l07 包含 jie-6a-zh-l07-01，不包含 jie-6a-zh-l070） */
export function idInScope(id, prefixes = []) {
  const s = String(id || '');
  return prefixes.some((p) => s === p || s.startsWith(p + '-'));
}

/** 一關的狀態：'in'（期末考範圍）、'out'（範圍外，鎖起來）、''（這一科沒寫範圍或沒在鎖） */
export function levelExamState(meta, phase, rules = examRules({})) {
  if (!meta || !phase?.lock) return '';
  const sc = scopeOf(meta.kid, meta.subject, rules);
  if (!sc) return '';
  return idInScope(meta.id, sc.levels) ? 'in' : 'out';
}

/** 有寫範圍的科目（照 subjects 的順序）：[{ code, subject, label }] */
export function examSubjects(kid, subjects = [], rules = examRules({})) {
  return (Array.isArray(subjects) ? subjects : [])
    .map((s) => ({ code: s.code, subject: s.subject, sc: scopeOf(kid, s.subject, rules) }))
    .filter((s) => s.sc)
    .map((s) => ({ code: s.code, subject: s.subject, label: s.sc.label }));
}

/**
 * 倒數卡每一科的複習進度：items = [{ subject, id, rank }]（範圍內的關卡和熟練度）。
 * 回傳 rows：[{ code, subject, label, counts, total, good }]；還沒有關卡的科目 total 0（畫面寫「準備中」）。
 */
export function examProgress(kid, subjects = [], items = [], rules = examRules({})) {
  const RANKS = ['master', 'good', 'learning', 'weak', 'none'];
  return examSubjects(kid, subjects, rules).map((s) => {
    const sc = scopeOf(kid, s.subject, rules);
    const mine = (Array.isArray(items) ? items : []).filter((x) => x && x.subject === s.subject && idInScope(x.id, sc.levels));
    const counts = { master: 0, good: 0, learning: 0, weak: 0, none: 0 };
    for (const x of mine) counts[RANKS.includes(x.rank) ? x.rank : 'none'] += 1;
    return { ...s, counts, total: mine.length, good: counts.master + counts.good };
  });
}

/** 考試日期寫成「1 月 12 日、13 日」（同一個月只寫一次月） */
export function datesText(dates = []) {
  let lastM = 0;
  return dates.map((d) => {
    const m = +d.slice(5, 7);
    const day = +d.slice(8, 10);
    const s = m === lastM ? day + ' 日' : m + ' 月 ' + day + ' 日';
    lastM = m;
    return s;
  }).join('、');
}

/** 「期末考辛苦了！」跳過了沒（記在這台裝置）：key 用考試代號 */
export const afterKey = (rules) => 'exam-after.' + (rules?.id || 'exam');
