// engine/exam.js
// 期末考倒數和範圍（2026-12-14 家長 ok）。純計算，不碰畫面；日期、範圍都在 config/exam.json。
//
//   進故事島前跳「期末考倒數」：還有幾天、考試日期、每一科的範圍和複習進度。
//   lockFrom 那天起到最後一天考完：有寫範圍的科目，範圍外的測驗塔關卡變灰、不能寫；沒寫範圍的科目（例如數學還不知道）全部照常。
//   倒數卡上的「今天要寫幾關」（2026-12-23）：examPlan，順序和關數在 config/exam.json 的 plan。
//   倒數卡上的「今天也要補 1 關」（2026-12-25）：examFixes（一天可以好幾關，2026-12-29）、examFix（第一關），小提醒在 config/text.json 的 exam.fix。
//   倒數卡上的「你的計畫」（2026-12-31）：myPlan，小孩自己的複習進度表，在 config/exam.json 的 plan.kids.<小孩>.myDays。
//   倒數卡上的「期末模擬考」（2026-12-25）：examMock、mockReport，日期、題數、時間在 config/exam.json 的 mock。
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
  const schedule = {}; // { 日期: 科目文字（兩人一樣）或 { 小孩: 科目文字 } }
  const line = (v) => (typeof v === 'string' ? v.trim() : '');
  for (const [d, v] of Object.entries(isObj(r.schedule) ? r.schedule : {})) {
    if (!goodDay(d)) continue;
    const day = isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, line(x)]).filter(([, x]) => x)) : line(v);
    if (isObj(day) ? Object.keys(day).length : day) schedule[d] = day;
  }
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
    plan: planRules(r.plan, kids),
    mock: mockRules(r.mock),
  };
}

/** config/exam.json 的 plan → { until, kids: { 小孩: { perDay, moreDays: { 日期: 那天改寫幾關 }, steps: [{ subject, label, levels }], side, remindDone, fixFirst: { from, levels }, fixDays: { 日期: [關卡代號] }, fixKeep, myDays: { 日期: 文字 } } } }；沒寫或亂填 = 沒有計畫 */
function planRules(raw, scopes) {
  const r = isObj(raw) ? raw : {};
  const kids = {};
  if (!goodDay(r.until)) return { until: '', kids };
  for (const [kid, v] of Object.entries(isObj(r.kids) ? r.kids : {})) {
    const sc = scopes[kid];
    const perDay = Math.round(num(v?.perDay, 0, 1, 30));
    if (!sc || !perDay) continue;
    const steps = (Array.isArray(v.steps) ? v.steps : []).filter((s) => isObj(s) && sc[s.subject]).map((s) => {
      const own = (Array.isArray(s.levels) ? s.levels : []).map(String).filter((p) => PREFIX.test(p));
      return { subject: s.subject, label: String(s.label || s.subject), levels: own.length ? own : sc[s.subject].levels };
    });
    const every = Math.round(num(v.side?.every, 0, 1, 30));
    const moreDays = Object.fromEntries(Object.entries(isObj(v.moreDays) ? v.moreDays : {}).filter(([d, n]) => goodDay(d) && Number.isInteger(n) && n >= 1 && n <= 30));
    kids[kid] = { perDay, moreDays, steps, side: every && sc[v.side.subject] ? { subject: v.side.subject, every } : null,
      remindDone: v.remindDone === true,
      fixFirst: { from: goodDay(v.fixFirst?.from) ? v.fixFirst.from : '', levels: (Array.isArray(v.fixFirst?.levels) ? v.fixFirst.levels : []).map(String) },
      fixDays: Object.fromEntries(Object.entries(isObj(v.fixDays) ? v.fixDays : {}).filter(([d, a]) => goodDay(d) && Array.isArray(a) && a.length).map(([d, a]) => [d, [...new Set(a.map(String))]])),
      fixKeep: v.fixKeep === true,
      myDays: Object.fromEntries(Object.entries(isObj(v.myDays) ? v.myDays : {}).filter(([d, s]) => goodDay(d) && typeof s === 'string' && s.trim()).map(([d, s]) => [d, s.trim()])) };
  }
  return { until: r.until, kids };
}

/** config/exam.json 的 mock → { minutes, warnMinutes, count, counts, days: [{ date, subject }] }；days 空的 = 沒有模擬考 */
function mockRules(raw) {
  const r = isObj(raw) ? raw : {};
  const n = (v, d) => Math.round(num(v, d, 5, 60));
  return {
    minutes: num(r.minutes, 40, 5, 120),
    warnMinutes: num(r.warnMinutes, 10, 0, 60),
    count: n(r.count, 30),
    counts: Object.fromEntries(Object.entries(isObj(r.counts) ? r.counts : {}).map(([k, v]) => [k, n(v, 30)])),
    days: Object.entries(isObj(r.days) ? r.days : {}).filter(([d, s]) => goodDay(d) && typeof s === 'string' && s).map(([date, subject]) => ({ date, subject })).sort((a, b) => (a.date < b.date ? -1 : 1)),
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
 * items 有 old: true（本來熟練，太久沒寫才降級）的算在 counts.old，不算練習中（2026-12-29）；good 還是只算現在熟練的（蓋房子、潛水衣也用）。
 */
export function examProgress(kid, subjects = [], items = [], rules = examRules({})) {
  const RANKS = ['master', 'good', 'learning', 'weak', 'none'];
  return examSubjects(kid, subjects, rules).map((s) => {
    const sc = scopeOf(kid, s.subject, rules);
    const mine = (Array.isArray(items) ? items : []).filter((x) => x && x.subject === s.subject && idInScope(x.id, sc.levels));
    const counts = { master: 0, good: 0, old: 0, learning: 0, weak: 0, none: 0 };
    for (const x of mine) counts[x.old ? 'old' : RANKS.includes(x.rank) ? x.rank : 'none'] += 1;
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

/**
 * 期末考日程（2026-12-24）：這個小孩每一天考哪幾科，照考試日期排。
 * 回傳 [{ date, weekday（0 = 星期日）, subjects, when }]；when：past 考完了、today、tomorrow、later。
 * today 是 '2027-01-12' 這種寫法（examPhase 的 today）。沒寫科目的日子不列。
 */
export function examSchedule(kid, today, rules = examRules({})) {
  return rules.dates.map((date) => {
    const v = rules.schedule[date];
    const subjects = (isObj(v) ? v[kid] : v) || '';
    const diff = goodDay(today) ? dayNum(date) - dayNum(today) : 2;
    const when = diff < 0 ? 'past' : diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : 'later';
    return { date, weekday: new Date(dayNum(date) * 86400000).getUTCDay(), subjects, when };
  }).filter((x) => x.subjects);
}

/** 小孩自己的複習進度表今天寫什麼（2026-12-31，plan 的 myDays）；沒寫就 '' */
export const myPlan = (kid, today, rules = examRules({})) => rules.plan?.kids?.[kid]?.myDays?.[today] || '';

/** 「期末考辛苦了！」跳過了沒（記在這台裝置）：key 用考試代號 */
export const afterKey = (rules) => 'exam-after.' + (rules?.id || 'exam');

/**
 * 倒數卡上的「今天要寫幾關」（2026-12-23 家長 ok）。
 * items：[{ subject, id, rank, first, old }]，first 是第一次寫這一關的時間（毫秒），沒寫過是 0；old 是本來熟練、太久沒寫才降級。
 * 回傳 null（沒有計畫、還沒開始鎖、考完了）或：
 *   { mode: 'new', target 今天要寫幾關, done 今天寫了幾關新的, left 範圍內還有幾關沒寫過,
 *     now: { subject, label, left }（現在輪到哪一段）, side: 今天要穿插的科目或 '' }
 *   { mode: 'all', todo, old }：新關卡全部寫過了，todo 是還沒熟練的關數，old 是太久沒寫、該複習的關數（不算在 todo）
 *   { mode: 'review', todo, old }：過了 until，只複習
 * 「新關卡」＝以前沒寫過的關；同一關今天寫兩次只算 1 關。剩下的關數不夠時，target 跟著變少。
 */
export function examPlan({ kid, items = [], now = Date.now(), rules = examRules({}), timeZone = 'Asia/Taipei' } = {}) {
  const p = rules.plan?.kids?.[kid];
  const ph = examPhase(now, rules, timeZone);
  if (!p || !ph.lock) return null;
  const mine = (Array.isArray(items) ? items : []).filter((x) => x && idInScope(x.id, scopeOf(kid, x.subject, rules)?.levels || []));
  if (!mine.length) return null;
  const notYet = mine.filter((x) => x.rank !== 'good' && x.rank !== 'master');
  const old = notYet.filter((x) => x.old).length;
  const todo = notYet.length - old;
  if (ph.phase !== 'before' || ph.today > rules.plan.until) return { mode: 'review', todo, old };
  const fresh = mine.filter((x) => !(x.first > 0));
  const done = mine.filter((x) => x.first > 0 && dayOf(x.first, timeZone) === ph.today).length;
  if (!fresh.length) return { mode: 'all', todo, old, done };
  let cur = null;
  for (const s of p.steps) {
    const left = fresh.filter((x) => x.subject === s.subject && idInScope(x.id, s.levels)).length;
    if (left) { cur = { subject: s.subject, label: s.label, left }; break; }
  }
  if (!cur) { // 計畫寫的都寫完了：範圍內其他還沒寫過的科目
    const subject = Object.keys(rules.kids[kid]).find((k) => fresh.some((x) => x.subject === k));
    cur = { subject, label: subject, left: fresh.filter((x) => x.subject === subject).length };
  }
  let side = '';
  if (p.side && p.side.subject !== cur.subject && fresh.some((x) => x.subject === p.side.subject)) {
    const last = Math.max(0, ...mine.filter((x) => x.subject === p.side.subject).map((x) => x.first || 0));
    if (!last || dayNum(ph.today) - dayNum(dayOf(last, timeZone)) >= p.side.every) side = p.side.subject;
  }
  const target = Math.min(p.moreDays[ph.today] || p.perDay, done + fresh.length);
  // 今天的清單（2026-12-26）：寫過的照時間排前面，後面照計畫的順序補到 target；要穿插的科目放最後一個
  const queue = planQueue(fresh, p, Object.keys(rules.kids[kid]));
  const todoList = queue.slice(0, Math.max(0, target - done));
  if (side && todoList.length && !todoList.some((x) => x.subject === side)) todoList[todoList.length - 1] = queue.find((x) => x.subject === side);
  const wrote = mine.filter((x) => x.first > 0 && dayOf(x.first, timeZone) === ph.today).sort((a, b) => a.first - b.first);
  const row = (x, isDone) => ({ id: x.id, subject: x.subject, done: isDone });
  return { mode: 'new', target, done, left: fresh.length, now: cur, side, list: [...wrote.map((x) => row(x, true)), ...todoList.map((x) => row(x, false))], next: row(todoList[0] || queue[0], false) };
}

/** 還沒寫過的關照計畫排隊：一段一段來，計畫沒寫到的科目排後面；同一段裡照代號（u6-01、u6-02…u10-01） */
function planQueue(fresh, p, subjects) {
  const stepOf = (x) => { const i = p.steps.findIndex((s) => x.subject === s.subject && idInScope(x.id, s.levels)); return i < 0 ? p.steps.length + subjects.indexOf(x.subject) : i; };
  return fresh.map((x) => ({ x, s: stepOf(x) })).sort((a, b) => a.s - b.s || a.x.id.localeCompare(b.x.id, 'en', { numeric: true })).map((o) => o.x);
}

/**
 * 倒數卡上的「今天也要補 1 關」（2026-12-25 家長 ok）：寫過但還沒熟練的關，每天挑 1 關；plan 的 fixDays 有寫的日子照那天的清單，寫幾關就補幾關（2026-12-29）。
 * items：[{ subject, id, before: { rank, avg, last }（今天一早的熟練度）, rank（現在的熟練度）, today: 今天寫了幾次, perfect: 今天最後一次全對 }]
 * 用今天一早的熟練度挑，所以整天都是同一關；今天才第一次寫的關不挑，明天再補。
 * 順序：不熟 → 練習中；平均低的先；一樣就很久沒寫的先。
 * 清單裡已經熟練的關跳過，用後面的順序補滿關數：fixFirst 還沒補過的 → 不熟的。
 * fixKeep: true（2026-12-31，配合姐姐自己的進度表）：那天指定的關已經熟練了也照樣留著（沒寫過的還是跳過，那是新關卡）。
 * 回傳 []（還沒開始鎖、已經開始考、沒有要補的）或 [{ id, subject, state, known }]；known：今天一早就已經熟練
 * state：todo 還沒補、good 補好了（熟練）、perfect 今天全對但平均還不到熟練、tried 今天補過了
 */
export function examFixes({ kid, items = [], now = Date.now(), rules = examRules({}), timeZone = 'Asia/Taipei' } = {}) {
  const ph = examPhase(now, rules, timeZone);
  if (ph.phase !== 'before' || !ph.lock) return [];
  const ORDER = { weak: 0, learning: 1 };
  const known = (x) => x.before.rank === 'good' || x.before.rank === 'master';
  const mine = (Array.isArray(items) ? items : []).filter((x) => x && x.before && idInScope(x.id, scopeOf(kid, x.subject, rules)?.levels || []));
  const list = mine.filter((x) => x.before.rank in ORDER)
    .sort((a, b) => ORDER[a.before.rank] - ORDER[b.before.rank] || a.before.avg - b.before.avg || a.before.last - b.before.last || (a.id < b.id ? -1 : 1));
  // 指定先補的（2026-12-26，plan 的 fixFirst）：from 那天以後還沒補過的照順序先來；今天才補的整天都是同一關
  const F = rules.plan?.kids?.[kid]?.fixFirst;
  const byId = (ids, from = list) => ids.map((id) => from.find((x) => x.id === id)).filter(Boolean);
  const first = F?.from && ph.today >= F.from ? byId(F.levels).filter((x) => dayOf(x.before.last, timeZone) < F.from) : [];
  const P = rules.plan?.kids?.[kid];
  const day = P?.fixDays?.[ph.today] || [];
  const picks = [...new Set([...byId(day, P?.fixKeep ? mine.filter((x) => x.before.rank in ORDER || known(x)) : list), ...first, ...list])].slice(0, day.length || 1);
  return picks.map((x) => ({
    id: x.id,
    subject: x.subject,
    state: !(x.today > 0) ? 'todo' : x.rank === 'good' || x.rank === 'master' ? 'good' : x.perfect ? 'perfect' : 'tried',
    known: known(x),
  }));
}

/** 今天要補的第一關；沒有就 null */
export const examFix = (opt) => examFixes(opt)[0] || null;

/** 這一科的模擬考出幾題 */
export const mockCount = (subject, rules) => rules.mock.counts[subject] || rules.mock.count;

/**
 * 倒數卡上的「期末模擬考」（2026-12-25 家長 ok）：一天一科，沒寫到的之後幾天還能補，同一科一天 1 次。
 * ids：{ 科目: 這一科模擬考的代號 }，沒有題目的科目不列。history：作答紀錄 [{ level, at, score, total, kind }]。
 * preview：測試模式，日期還沒到也全部打開。
 * 回傳 null（還沒到第一天、已經開始考）或 { rows: [{ date, weekday, subject, id, count, when, best（100 分制，沒考過是 null）, doneToday, open }], next }；
 * when：past、today、later；open：現在可以考；next：現在該考哪一科（今天這科 → 最早沒考的那科），沒有是 null
 */
export function examMock({ kid, ids = {}, history = [], now = Date.now(), rules = examRules({}), preview = false, timeZone = 'Asia/Taipei' } = {}) {
  const ph = examPhase(now, rules, timeZone);
  const days = rules.mock.days.filter((d) => ids[d.subject] && scopeOf(kid, d.subject, rules));
  if (!days.length || (!preview && (ph.phase !== 'before' || ph.today < rules.mock.days[0].date))) return null;
  const rows = days.map(({ date, subject }) => {
    const mine = (Array.isArray(history) ? history : []).filter((e) => e && e.kind === 'level' && e.level === ids[subject] && e.at <= now && e.total > 0);
    const doneToday = mine.some((e) => dayOf(e.at, timeZone) === ph.today);
    const when = date < ph.today ? 'past' : date === ph.today ? 'today' : 'later';
    return {
      date, weekday: new Date(dayNum(date) * 86400000).getUTCDay(), subject, id: ids[subject], count: mockCount(subject, rules), when,
      best: mine.length ? Math.max(...mine.map((e) => points(e.score, e.total))) : null,
      doneToday, open: preview || (when !== 'later' && !doneToday),
    };
  });
  const todo = rows.filter((r) => r.open && r.best === null);
  return { rows, next: todo.find((r) => r.when === 'today') || todo[0] || null };
}

/** 換算成 100 分；沒有全對就最多 99 分 */
export const points = (score, total) => (score >= total ? 100 : Math.min(99, Math.round((score / total) * 100)));

/**
 * 模擬考的成績單：items 是 engine/quiz.js grade() 的 items，每一題有 unitName（單元）、from（從哪一關抽的）。
 * 回傳 { points, units: [{ name, right, total }], weak: { name, from } 或 null }；weak 是對的比例最低的單元，from 是裡面錯最多的那一關
 */
export function mockReport(items = [], order = []) {
  const map = new Map(order.map((name) => [name, { name, right: 0, total: 0, wrong: {} }]));
  let score = 0;
  for (const x of items) {
    const name = x.question?.unitName || '';
    if (!map.has(name)) map.set(name, { name, right: 0, total: 0, wrong: {} });
    const u = map.get(name);
    u.total += 1;
    score += x.credit || 0;
    if (x.ok) u.right += 1; else { const f = x.question?.from || ''; u.wrong[f] = (u.wrong[f] || 0) + 1; }
  }
  const units = [...map.values()].filter((u) => u.total);
  const low = units.filter((u) => u.right < u.total).sort((a, b) => a.right / a.total - b.right / b.total)[0];
  return {
    points: items.length ? points(score, items.length) : 0,
    units: units.map(({ name, right, total }) => ({ name, right, total })),
    weak: low ? { name: low.name, from: Object.entries(low.wrong).sort((a, b) => b[1] - a[1])[0][0] } : null,
  };
}

/**
 * 提醒「這一關已經全對了」時，建議改去補哪一關（2026-12-26）：先看今天要補的那一關，補過了就找範圍內其他不熟、練習中、今天還沒寫的（平均低的先）。
 * items 和 examFix 一樣；skip 是正要寫的那一關。沒有就回傳 null。
 */
export function weakNext({ kid, items = [], now = Date.now(), rules = examRules({}), skip = '', timeZone = 'Asia/Taipei' } = {}) {
  const f = examFixes({ kid, items, now, rules, timeZone }).find((x) => x.state === 'todo' && !x.known && x.id !== skip); // 本來就熟練的不算「不熟的」
  if (f) return { id: f.id, subject: f.subject };
  const ph = examPhase(now, rules, timeZone);
  if (!ph.lock) return null;
  const x = (Array.isArray(items) ? items : [])
    .filter((i) => i && i.id !== skip && !(i.today > 0) && (i.rank === 'weak' || i.rank === 'learning') && idInScope(i.id, scopeOf(kid, i.subject, rules)?.levels || []))
    .sort((a, b) => a.before.avg - b.before.avg || (a.id < b.id ? -1 : 1))[0];
  return x ? { id: x.id, subject: x.subject } : null;
}

/** 一關的小提醒：tips = [{ levels: [關卡代號或開頭], text }]，第一個對到的；沒有就用 other */
export function fixTip(id, tips = [], other = '') {
  const t = (Array.isArray(tips) ? tips : []).find((x) => x && Array.isArray(x.levels) && idInScope(id, x.levels));
  return String(t?.text || other || '');
}
