// tests/exam.test.mjs：期末考倒數和範圍（engine/exam.js、config/exam.json，2026-12-14）
import { readFileSync } from 'node:fs';
import { examRules, examPhase, dayOf, scopeOf, idInScope, levelExamState, examSubjects, examProgress, datesText, afterKey, examPlan, examSchedule, examFix, examFixes, fixTip, weakNext, examMock, mockReport, mockCount, points, myPlan } from '../engine/exam.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const tw = (y, m, d, h = 12) => Date.UTC(y, m - 1, d, h - 8); // 台灣時間

const cfg = json('config/exam.json');
const R = examRules(cfg);
const text = json('config/text.json');
const family = json('config/family.json');
const subjects = json('config/subjects.json');
const index = json('content/levels/index.json');

// 設定
ok(R.dates.join() === '2027-01-12,2027-01-13' && R.lockFrom === '2026-12-14', '考試 1/12、1/13，12/14 開始鎖');
ok(Object.keys(R.kids).every((k) => family.kids.includes(k)), '範圍的小孩都在 family.json');
const subjNames = subjects.islands.map((i) => i.subject);
ok(Object.values(R.kids).every((s) => Object.keys(s).every((x) => subjNames.includes(x))), '範圍的科目都是島的科目');
ok(scopeOf('姐姐', '數學', R) && scopeOf('妹妹', '數學', R), '數學：姐姐、妹妹都有範圍（妹妹 2026-12-17 新關卡做好後加上）');
ok(examRules({ dates: ['2027-13-01', 'x'] }).dates.length === 0 && examPhase(0, examRules({})).phase === 'off', '亂填日期：關掉');
ok(examRules({ dates: ['2027-01-13', '2027-01-12', '2027-01-12'] }).dates.join() === '2027-01-12,2027-01-13', '日期排好、去掉重複');
ok(examRules({ dates: ['2027-01-12'], kids: { 姐姐: { 國語: { levels: ['BAD ID', 'ok-1'] }, 英語: { levels: [] } } } }).kids.姐姐.國語.levels.join() === 'ok-1' && !examRules({ dates: ['2027-01-12'], kids: { 姐姐: { 英語: { levels: [] } } } }).kids.姐姐, '亂填的關卡代號丟掉、空的科目不算');
ok(examRules({ dates: ['2027-01-12'] }).lockFrom === '2027-01-12', '沒寫 lockFrom：從第一天考試開始');

// 哪一天（台灣時間）
ok(dayOf(tw(2027, 1, 12, 0) + 60000) === '2027-01-12' && dayOf(tw(2027, 1, 11, 23)) === '2027-01-11', '照台灣時間換日');

// 階段
let ph = examPhase(tw(2026, 12, 13), R);
ok(ph.phase === 'before' && !ph.lock && ph.days === 30, '12/13 還沒開始鎖，還有 30 天');
ph = examPhase(tw(2026, 12, 14, 0) + 1000, R);
ok(ph.phase === 'before' && ph.lock && ph.days === 29 && ph.level === 'calm', '12/14 起鎖，還有 29 天');
ok(examPhase(tw(2027, 1, 5), R).level === 'warn' && examPhase(tw(2027, 1, 9), R).level === 'urgent' && examPhase(tw(2027, 1, 11), R).days === 1, '剩 7 天變橘、剩 3 天變紅、前一天還有 1 天');
ph = examPhase(tw(2027, 1, 12), R);
ok(ph.phase === 'during' && ph.nth === 1 && !ph.last && ph.lock && ph.level === 'today', '1/12 考試第一天');
ph = examPhase(tw(2027, 1, 13, 23), R);
ok(ph.phase === 'during' && ph.last && ph.lock, '1/13 最後一天，晚上還在鎖');
ph = examPhase(tw(2027, 1, 14, 0) + 1000, R);
ok(ph.phase === 'after' && !ph.lock, '1/14 考完：解鎖、跳辛苦了');
ok(examPhase(tw(2027, 1, 16), R).phase === 'after' && examPhase(tw(2027, 1, 17), R).phase === 'done', '考完 3 天內跳辛苦了，之後不跳');
const gap = examPhase(tw(2027, 1, 13), examRules({ dates: ['2027-01-12', '2027-01-14'] }));
ok(gap.phase === 'during' && gap.nth === 0 && gap.lock, '兩天考試中間不考的那天：照樣鎖');

// 範圍
ok(idInScope('jie-6a-zh-l07-01', ['jie-6a-zh-l07']) && idInScope('jie-6a-zh-l07', ['jie-6a-zh-l07']) && !idInScope('jie-6a-zh-l070-1', ['jie-6a-zh-l07']) && !idInScope('jie-6a-zh-l1-01', ['jie-6a-zh-l10']), '代號開頭要接「-」才算');
const lock = examPhase(tw(2026, 12, 20), R);
const meta = (id) => index.includes(id + '.md') ? { id, kid: id.startsWith('jie') ? '姐姐' : '妹妹', subject: { zh: '國語', en: '英語', soc: '社會', sci: '自然', math: '數學' }[id.split('-')[2]] } : null;
const st = (id) => levelExamState(meta(id), lock, R);
ok(st('jie-6a-zh-l07-01') === 'in' && st('jie-6a-zh-l09-05') === 'in', '姐姐國語第 7、9 課在範圍內');
ok(st('jie-6a-en-unit-01') === 'out', '姐姐英語 Unit 1 範圍外（鎖）');
ok(st('jie-6a-soc-mid-01') === 'out' && st('mei-4a-soc-mid-01') === 'out', '社會期中複習範圍外（鎖）');
ok(st('jie-6a-sci-u3-01') === 'in' && st('jie-6a-sci-u4-05') === 'in', '姐姐自然第三、四單元在範圍內');
ok(st('mei-4a-en-u3-01') === 'in' && st('mei-4a-en-r2-01') === 'in' && st('mei-4a-en-u2-01') === 'out' && st('mei-4a-en-r1-01') === 'out', '妹妹英語 Unit 3、4、Review 2 在範圍內，Unit 2、Review 1 鎖');
ok(st('jie-6a-math-unit-11') === 'in' && st('jie-6a-math-unit-19') === 'in' && st('jie-6a-math-unit-23') === 'in', '姐姐數學兩量關係、圓周長在範圍內');
ok(st('jie-6a-math-unit-01') === 'out' && st('jie-6a-math-unit-10') === 'out' && st('jie-6a-math-unit-17') === 'out', '姐姐數學因數倍數、比與比值範圍外（鎖）');
ok(!idInScope('jie-6a-math-unit-1', scopeOf('姐姐', '數學', R).levels) && idInScope('jie-6a-math-u7-01', scopeOf('姐姐', '數學', R).levels), '數學代號不會多鎖、新的 u7 關卡自動算進去');
ok(st('mei-4a-math-unit-01') === 'out' && st('mei-4a-math-unit-04') === 'out' && st('mei-4a-math-unit-05') === 'in', '妹妹數學：第 1～4 單元鎖，除以三位數（unit-05）在範圍內');
ok(['u6-01', 'u6-03', 'u7-02', 'u8-03', 'u9-01', 'u10-01', 'u10-02'].every((c) => st('mei-4a-math-' + c) === 'in'), '妹妹數學第 6～10 單元新關卡在範圍內');
ok(index.filter((f) => f.startsWith('mei-4a-math-')).filter((f) => st(f.replace(/\.md$/, '')) === 'in').length === 14, '妹妹數學範圍內共 14 關（unit-05＋新的 13 關）');
ok(index.filter((f) => f.startsWith('mei-4a-sci-')).filter((f) => st(f.replace(/\.md$/, '')) === 'in').length === 10, '妹妹自然第三、四單元 10 關都在範圍內');
ok(levelExamState(meta('jie-6a-en-unit-01'), examPhase(tw(2026, 12, 13), R), R) === '' && levelExamState(meta('jie-6a-en-unit-01'), examPhase(tw(2027, 1, 14), R), R) === '', '還沒開始鎖、考完以後：全部照常');
ok(levelExamState(null, lock, R) === '', '沒有關卡資料不會壞');
ok(index.filter((f) => f.endsWith('.md')).some((f) => meta(f.replace(/\.md$/, '')) && st(f.replace(/\.md$/, '')) === 'in'), '現在的關卡裡有範圍內的');

// 倒數卡進度
const isl = subjects.islands.map((i) => ({ code: i.code, subject: i.subject }));
ok(examSubjects('姐姐', isl, R).map((s) => s.subject).join() === subjects.islands.map((i) => i.subject).join(), '姐姐倒數卡列出有範圍的科目（照島的順序，有數學）');
ok(examSubjects('妹妹', isl, R).map((s) => s.subject).join() === subjects.islands.map((i) => i.subject).join(), '妹妹倒數卡也有數學了（照島的順序）');
const items = [
  { subject: '國語', id: 'jie-6a-zh-l07-01', rank: 'master' },
  { subject: '國語', id: 'jie-6a-zh-l07-02', rank: 'good' },
  { subject: '國語', id: 'jie-6a-zh-l08-01', rank: 'none' },
  { subject: '英語', id: 'jie-6a-en-unit-01', rank: 'master' },
];
const rows = examProgress('姐姐', isl, items, R);
const zh = rows.find((r) => r.subject === '國語');
ok(zh.total === 3 && zh.good === 2 && zh.counts.none === 1 && zh.label === '第 7～12 課', '國語：範圍內 3 關，熟練 2 關');
ok(rows.find((r) => r.subject === '英語').total === 0, '範圍外的 Unit 1 不算進英語（準備中）');
ok(examProgress('爸爸', isl, items, R).length === 0, '沒寫範圍的人：沒有倒數卡內容');

// 文字
ok(datesText(R.dates) === '1 月 12 日、13 日' && datesText(['2026-12-31', '2027-01-02']) === '12 月 31 日、1 月 2 日', '考試日期的寫法');
ok(afterKey(R) === 'exam-after.2026-fall-final', '辛苦了記在這台裝置的 key');
const T = text.exam;
ok(['kicker', 'daysLeft', 'today', 'lastDay', 'between', 'datesLine', 'scheduleTitle', 'scheduleDay', 'scheduleWeek', 'scheduleWhen', 'lockHint', 'rowText', 'preparing', 'go', 'later', 'afterTitle', 'afterBody', 'afterOk', 'chip', 'chipToday', 'pill', 'towerNote', 'towerNoteToday', 'towerNoneYet', 'offTitle', 'offLock', 'lockedFlash'].every((k) => T[k]), 'text.json 的 exam 文字都有');

// 今天要寫幾關（2026-12-23）
const pool = (kid) => index.filter((f) => f.startsWith(kid === '姐姐' ? 'jie-' : 'mei-')).map((f) => f.replace(/\.md$/, '')).filter((id) => meta(id)).map((id) => ({ id, subject: meta(id).subject, rank: 'none', first: 0 }));
const D23 = tw(2026, 12, 23, 15);
const write = (list, pre, at, rank = 'good') => { for (const x of list) if (idInScope(x.id, [pre]) && !x.first) { x.first = at; x.rank = rank; } };
const plan = (kid, list, now = D23, rules = R) => examPlan({ kid, items: list, now, rules });
let J = pool('姐姐');
let p1 = plan('姐姐', J);
ok(p1.mode === 'new' && p1.target === 5 && p1.done === 0 && p1.now.subject === '數學' && p1.now.left === 20 && p1.side === '英語', '姐姐：每天 5 關，先數學 20 關，每天穿插 1 關英語');
J.filter((x) => x.subject === '數學' && st(x.id) === 'in').slice(0, 2).forEach((x) => { x.first = D23 - 3600000; x.rank = 'weak'; });
J.find((x) => x.id === 'jie-6a-math-unit-01').first = D23 - 1000; // 範圍外不算
p1 = plan('姐姐', J);
ok(p1.done === 2 && p1.now.left === 18, '今天寫了 2 關新的；不熟也算寫過；範圍外不算');
ok(plan('姐姐', J, tw(2026, 12, 24, 0) + 1000).done === 0, '台灣時間過了半夜，重新算');
const old = tw(2026, 12, 20);
for (const x of J) if (x.subject === '數學' && !x.first) { x.first = old; x.rank = 'good'; }
const order = [];
for (const pre of ['jie-6a-sci', 'jie-6a-soc', 'jie-6a-zh', 'jie-6a-en-u3', 'jie-6a-en-u4', 'jie-6a-en-r2']) { order.push(plan('姐姐', J).now.label); if (pre === 'jie-6a-zh') for (const l of ['l10', 'l11', 'l12']) write(J, 'jie-6a-zh-' + l, old); else write(J, pre, old); }
ok(order.join() === '自然,社會第三、四單元,國語第 10～12 課,英語 Unit 3,英語 Unit 4,英語 Review 2', '姐姐寫完一科自動換下一科：' + order.join());
p1 = plan('姐姐', J);
ok(p1.now && p1.left > 0 && scopeOf('姐姐', p1.now.subject, R), '順序都寫完：換範圍內其他還沒寫過的：' + p1.now.label);
for (const x of J) if (st(x.id) === 'in' && !x.first) { x.first = old; x.rank = 'good'; }
const lastOne = J.find((x) => x.id === 'jie-6a-en-r2-04'); lastOne.first = 0; lastOne.rank = 'none';
ok(plan('姐姐', J).target === 3, '只剩 1 關、今天已經寫 2 關：目標變 3，不會寫不到');
lastOne.first = old; lastOne.rank = 'learning';
p1 = plan('姐姐', J);
ok(p1.mode === 'all' && p1.todo === 3, '全部寫過：剩下沒熟練的 ' + p1.todo);
const Me = pool('妹妹');
let p2 = plan('妹妹', Me);
ok(p2.target === 4 && p2.now.subject === '數學' && p2.side === '英語', '妹妹：每天 4 關，先數學，今天也寫英語');
Me.find((x) => x.id === 'mei-4a-en-u4-01').first = D23 - 1000;
ok(plan('妹妹', Me).side === '' && plan('妹妹', Me, tw(2026, 12, 24)).side === '英語', '英語每天穿插 1 關：今天寫過就不再提醒，明天又有');
const every3 = examRules({ ...cfg, plan: { ...cfg.plan, kids: { ...cfg.plan.kids, 妹妹: { ...cfg.plan.kids['妹妹'], side: { subject: '國語', every: 3 } } } } });
Me.find((x) => x.id === 'mei-4a-zh-l07-01').first = tw(2026, 12, 21);
ok(plan('妹妹', Me, D23, every3).side === '' && plan('妹妹', Me, tw(2026, 12, 24), every3).side === '國語', 'side 寫每 3 天，就 3 天提醒 1 次');
ok(plan('妹妹', Me, tw(2027, 1, 6, 23)).mode === 'new' && plan('妹妹', Me, tw(2027, 1, 7, 0) + 1000).mode === 'review' && plan('妹妹', Me, tw(2027, 1, 12)).mode === 'review', '1/7 起只複習');
ok(plan('妹妹', Me, tw(2027, 1, 14)) === null && plan('爸爸', Me) === null && plan('妹妹', Me, D23, examRules({ ...cfg, plan: undefined })) === null, '考完、沒寫計畫：不顯示');
ok(Object.entries(R.plan.kids).every(([k, v]) => v.steps.every((s) => pool(k).some((x) => x.subject === s.subject && idInScope(x.id, s.levels) && st(x.id) === 'in'))), '計畫裡的每一段都有範圍內的關卡');
ok(['title', 'count', 'list', 'done', 'again', 'tomorrow', 'go', 'goMore', 'next', 'tipsTitle', 'doneTitle', 'doneNow', 'allTitle', 'reviewTitle', 'todo', 'todoNone'].every((k) => T.plan[k]), 'text.json 的 exam.plan 文字都有');

// 今天的清單（2026-12-26 家長要的：列出每一關的名字）
const names = (p) => p.list.map((x) => (x.done ? '*' : '') + x.id.replace(/^(jie-6a|mei-4a)-/, '')).join();
const D27 = tw(2026, 12, 27, 9);
const some = (kid, wrote) => pool(kid).map((x) => (wrote.some((w) => idInScope(x.id, [w])) ? { ...x, first: tw(2026, 12, 26), rank: 'good' } : x));
const J27 = some('姐姐', ['jie-6a-math-unit', 'jie-6a-math-u5', 'jie-6a-math-u6', 'jie-6a-math-u7', 'jie-6a-sci-u3', 'jie-6a-soc-u3-01', 'jie-6a-soc-u3-02', 'jie-6a-soc-u3-03', 'jie-6a-soc-u3-04', 'jie-6a-soc-u3-05']);
ok(names(plan('姐姐', J27, D27)) === 'math-u8-01,math-u8-02,math-u8-03,math-u8-04,en-u3-01', '姐姐的清單照計畫排：' + names(plan('姐姐', J27, D27)));
const M27 = some('妹妹', ['mei-4a-math-unit-05', 'mei-4a-math-u6-03', 'mei-4a-math-u8-01', 'mei-4a-math-u8-02', 'mei-4a-math-u9', 'mei-4a-math-u10', 'mei-4a-zh-l07-01']);
ok(names(plan('妹妹', M27, D27)) === 'math-u6-01,math-u6-02,math-u7-01,en-u4-01', '妹妹的清單：先補跳過的除法和三角形，最後 1 關英語');
M27.find((x) => x.id === 'mei-4a-math-u6-01').first = D27 - 60000;
const m27 = plan('妹妹', M27, D27);
ok(names(m27) === '*math-u6-01,math-u6-02,math-u7-01,en-u4-01' && m27.next.id === 'mei-4a-math-u6-02', '寫過的打勾，下一關往前');
ok(names(plan('妹妹', M27, tw(2026, 12, 29, 9))) === 'math-u6-02,math-u7-01,math-u7-02,en-u4-01', '每天穿插的英語放最後一關');
for (const x of ['u6-02', 'u7-01', 'u7-02']) M27.find((y) => y.id === 'mei-4a-math-' + x).first = D27 - 1000;
ok(plan('妹妹', M27, D27).list.every((x) => x.done) && plan('妹妹', M27, D27).next.id === 'mei-4a-math-u8-03', '寫完了：全部打勾，還想寫的下一關也有');
ok(['姐姐', '妹妹'].every((k) => T.plan.tips[k].length), '兩個小孩都有小提醒');
ok(Object.entries(R.plan.kids).every(([k, v]) => v.fixFirst.levels.length && v.fixFirst.levels.every((id) => meta(id)?.kid === k && st(id) === 'in')), 'fixFirst 寫的都是範圍內、自己的關卡');
ok(R.plan.kids['姐姐'].remindDone === true && R.plan.kids['妹妹'].remindDone === false, '全對的提醒只開姐姐');

// 今天也要補 1 關（2026-12-25）
const D25 = tw(2026, 12, 25, 15);
const F = (id, rank, avg, extra = {}) => ({ id, subject: meta(id).subject, before: { rank, avg, last: tw(2026, 12, 20) }, rank, today: 0, perfect: false, ...extra });
const fix = (list, now = D25, kid = '妹妹') => examFix({ kid, items: list, now, rules: R });
const fl = [F('mei-4a-math-u9-03', 'learning', 0.83), F('mei-4a-math-unit-05', 'weak', 0.6), F('mei-4a-en-u4-04', 'weak', 0.38), F('mei-4a-zh-l07-01', 'good', 1), F('mei-4a-en-u4-01', 'none', 0)];
ok(fix(fl)?.id === 'mei-4a-en-u4-04' && fix(fl).state === 'todo', '補 1 關：不熟的先、平均最低的先');
ok(fix(fl.slice(0, 1)).id === 'mei-4a-math-u9-03' && fix(fl.slice(3)) === null, '沒有不熟的就補練習中；都熟練或沒寫過：不顯示');
ok(fix([F('mei-4a-math-unit-01', 'weak', 0.1), F('mei-4a-math-u9-03', 'learning', 0.83)]).id === 'mei-4a-math-u9-03', '範圍外的關不補');
ok(fix([F('mei-4a-math-u8-02', 'weak', 0.5, { before: { rank: 'none', avg: 0, last: 0 }, today: 1 })]) === null, '今天才第一次寫的關，明天再補');
const after = (x) => fix([{ ...fl[2], today: 1, ...x }, fl[1]]);
ok(after({}).id === 'mei-4a-en-u4-04' && after({}).state === 'tried' && after({ rank: 'good', perfect: true }).state === 'good' && after({ rank: 'learning', perfect: true }).state === 'perfect', '補過了還是同一關：補好了、全對但還不到熟練、補過了');
ok(fix(fl, tw(2027, 1, 8))?.id && fix(fl, tw(2027, 1, 12)) === null && fix(fl, tw(2026, 12, 13)) === null && fix(fl, D25, '爸爸') === null, '1/7 以後照樣補；考試當天、還沒開始鎖、沒寫範圍：不顯示');
ok(['title', 'level', 'tip', 'go', 'good', 'perfect', 'tried', 'other'].every((k) => T.fix[k]) && T.fix.tips.every((x) => x.text && x.levels.length && x.levels.every((id) => meta(id) && st(id) === 'in')), 'exam.fix 文字都有，小提醒寫的都是範圍內的關卡');
ok(fixTip('mei-4a-math-unit-05', T.fix.tips, T.fix.other).includes('餘數') && fixTip('mei-4a-sci-u4-01', T.fix.tips, T.fix.other) === T.fix.other, '小提醒：有寫的用自己的，沒寫的用共用的');

// 指定先補的順序、提醒時建議哪一關（2026-12-26）
const L = (id, rank, avg, last, extra = {}) => F(id, rank, avg, { before: { rank, avg, last }, ...extra });
const jl = [L('jie-6a-en-u3-01', 'weak', 0.25, tw(2026, 12, 25, 14)), L('jie-6a-math-u7-03', 'weak', 0.43, tw(2026, 12, 26, 19)), L('jie-6a-soc-u3-05', 'learning', 0.79, tw(2026, 12, 25, 11))];
const J28 = tw(2026, 12, 28, 9);
ok(fix(jl, J28, '姐姐').id === 'jie-6a-en-u3-01', '12/28 起照指定的順序補：第一個是量詞單字');
const jl2 = [L('jie-6a-en-u3-01', 'weak', 0.25, J28), jl[1], jl[2]];
ok(fix(jl2, tw(2026, 12, 29, 9), '姐姐').id === 'jie-6a-soc-u3-05', '補過一次就換指定的下一個，不是照平均最低的');
ok(fix(jl.slice(1), tw(2026, 12, 27, 22), '姐姐').id === 'jie-6a-math-u7-03', '12/28 以前照原本規則：不熟的先');
const next = (list, skip = '') => weakNext({ kid: '姐姐', items: list, now: tw(2026, 12, 28, 9), rules: R, skip });
ok(next(jl).id === 'jie-6a-en-u3-01' && next(jl, 'jie-6a-en-u3-01').id === 'jie-6a-math-u7-03', '建議：今天要補的那一關；正要寫的不建議自己');
jl[0].today = 1;
ok(next(jl).id === 'jie-6a-math-u7-03' && weakNext({ kid: '姐姐', items: [], rules: R }) === null, '今天補過了：換別的不熟的；沒有就 null');

// 一天補好幾關、太久沒寫分開算（2026-12-29）
const D = R.plan.kids;
ok(Object.entries(D).every(([k, v]) => Object.keys(v.fixDays).length >= 6 && Object.entries(v.fixDays).every(([d, ids]) => d > R.lockFrom && d < R.dates[0] && ids.every((id) => meta(id)?.kid === k && st(id) === 'in'))), 'fixDays 寫的都是範圍內、自己的關卡，日期在考前');
// 規則用固定的清單測，之後家長換 fixDays 不用改這裡
const RF = { ...R, plan: { ...R.plan, kids: { ...D, 妹妹: { ...D['妹妹'], fixDays: { '2027-01-01': ['mei-4a-math-u6-03', 'mei-4a-math-u8-02', 'mei-4a-en-u4-01'] } } } } };
const many = (list, now, kid = '妹妹') => examFixes({ kid, items: list, now, rules: RF }).map((x) => x.id.replace(/^(jie-6a|mei-4a)-/, '') + ':' + x.state).join();
const O = tw(2026, 12, 28);
const ml = [L('mei-4a-math-u6-03', 'weak', 0.43, O), L('mei-4a-math-u8-02', 'weak', 0.6, O), L('mei-4a-en-u4-01', 'learning', 0.88, O), L('mei-4a-en-u4-04', 'weak', 0.46, O), L('mei-4a-math-u9-03', 'learning', 0.83, O), L('mei-4a-zh-l10-05', 'weak', 0.3, O)];
const N1 = tw(2027, 1, 1, 10);
ok(many(ml, N1) === 'math-u6-03:todo,math-u8-02:todo,en-u4-01:todo', '1/1 補 3 關，照那天的清單');
ok(many(ml, tw(2026, 12, 30, 10)) === 'math-u6-03:todo' && many(ml, tw(2027, 1, 4, 10)).split(',').length === 1, '沒寫 fixDays 的日子、1/4：補 1 關');
ok(many([{ ...ml[0], today: 1, rank: 'good' }, { ...ml[1], today: 1 }, ...ml.slice(2)], N1) === 'math-u6-03:good,math-u8-02:tried,en-u4-01:todo', '補過的還是同樣 3 關，打勾');
ok(many([L('mei-4a-math-u6-03', 'good', 1, O), ...ml.slice(1)], N1) === 'math-u8-02:todo,en-u4-01:todo,en-u4-04:todo', '已經熟練的換成 fixFirst 還沒補過的，還是 3 關');
ok(many([L('mei-4a-math-u6-03', 'weak', 0.4, tw(2026, 12, 30)), ml[5]], N1) === 'math-u6-03:todo,zh-l10-05:todo', '不夠 3 關就有幾關補幾關；12/30 補過、還不熟的可以再補');
ok(many(ml, tw(2027, 1, 12)) === '' && examFix({ kid: '妹妹', items: ml, now: N1, rules: RF }).id === 'mei-4a-math-u6-03' && examFix({ kid: '妹妹', items: [], now: N1, rules: R }) === null, '考試當天沒有；examFix 是第一關');
ok(weakNext({ kid: '妹妹', items: [{ ...ml[0], today: 1 }, ...ml.slice(1)], now: N1, rules: RF }).id === 'mei-4a-math-u8-02', '提醒時建議今天還沒補的下一關');
ok(JSON.stringify(examRules({ ...cfg, plan: { ...cfg.plan, kids: { 妹妹: { ...cfg.plan.kids['妹妹'], fixDays: { '2027-13-01': ['a'], '2027-01-01': 'x', '2027-01-02': [] } } } } }).plan.kids['妹妹'].fixDays) === '{}', 'fixDays 亂填就丟掉');
// 配合小孩自己的進度表（2026-12-31）：指定的關熟練了也留著、倒數卡寫今天的計畫
const RK = { ...RF, plan: { ...RF.plan, kids: { ...RF.plan.kids, 妹妹: { ...RF.plan.kids['妹妹'], fixKeep: true } } } };
const kl = [L('mei-4a-math-u6-03', 'good', 1, O), L('mei-4a-math-u8-02', 'none', 0, 0), ...ml.slice(2)];
const keep = (list, now = N1) => examFixes({ kid: '妹妹', items: list, now, rules: RK });
ok(keep(kl).map((x) => x.id + x.known).join() === 'mei-4a-math-u6-03true,mei-4a-en-u4-01false,mei-4a-en-u4-04false', 'fixKeep：熟練的留著，沒寫過的還是換別的');
ok(keep([{ ...kl[0], today: 1 }, ...kl.slice(1)])[0].state === 'good' && keep(kl, tw(2027, 1, 7, 10)).every((x) => !x.known), '熟練的寫過就打勾；沒指定的日子不會跑出熟練的關');
ok(weakNext({ kid: '妹妹', items: kl, now: N1, rules: RK }).id === 'mei-4a-en-u4-01', '提醒去補不熟的：不建議本來就熟練的');
ok(D['姐姐'].fixKeep === true && D['妹妹'].fixKeep === false && Object.entries(D['姐姐'].fixDays).map(([d, a]) => +d.slice(8) + ':' + a.length).join() === '1:3,2:4,3:4,4:3,5:4,6:4,7:2,8:1,9:1,10:1', '只有姐姐照自己的進度表：每天先補幾關');
ok(Object.keys(D['姐姐'].myDays).length === 12 && myPlan('姐姐', '2027-01-01', R).includes('數學') && myPlan('姐姐', '2027-01-12', R).includes('社會') && myPlan('姐姐', '2026-12-31', R) === '' && myPlan('妹妹', '2027-01-01', R) === '' && myPlan('爸爸', '2027-01-01', R) === '', '你的計畫：姐姐 1/1～1/12 每天都有，妹妹沒有');
ok(JSON.stringify(examRules({ ...cfg, plan: { ...cfg.plan, kids: { 妹妹: { ...cfg.plan.kids['妹妹'], myDays: { '2027-13-01': 'x', '2027-01-01': 5, '2027-01-02': ' ' } } } } }).plan.kids['妹妹'].myDays) === '{}' && T.mineTitle && T.fix.known, 'myDays 亂填就丟掉；文字都有');
// 某幾天多寫幾關（2026-12-31）
for (const [k, more, usual] of [['姐姐', 6, 5], ['妹妹', 5, 4]]) {
  const t = (d) => plan(k, pool(k), d).target;
  ok(t(tw(2027, 1, 1)) === more && t(tw(2027, 1, 3)) === more && t(tw(2026, 12, 31)) === usual && t(tw(2027, 1, 4)) === usual, k + ' 1/1～1/3 每天 ' + more + ' 關，其他天 ' + usual + ' 關');
}
ok(JSON.stringify(examRules({ ...cfg, plan: { ...cfg.plan, kids: { 妹妹: { ...cfg.plan.kids['妹妹'], moreDays: { '2027-13-01': 5, '2027-01-01': 'x', '2027-01-02': 0, '2027-01-03': 99 } } } } }).plan.kids['妹妹'].moreDays) === '{}', 'moreDays 亂填就丟掉');
const oldJ = pool('姐姐').filter((x) => st(x.id) === 'in').map((x, i) => ({ ...x, first: O, rank: i < 5 ? 'learning' : 'good', old: i < 3 }));
const po = plan('姐姐', oldJ, tw(2027, 1, 8));
ok(po.mode === 'review' && po.todo === 2 && po.old === 3 && plan('姐姐', oldJ, tw(2027, 1, 6)).old === 3, '太久沒寫的 3 關不算在還沒熟練的 2 關裡');
const ro = examProgress('姐姐', isl, oldJ, R);
ok(ro.reduce((n, r) => n + r.counts.old, 0) === 3 && ro.reduce((n, r) => n + r.counts.learning, 0) === 2 && ro.every((r) => r.good === r.counts.good + r.counts.master && Object.values(r.counts).reduce((x, y) => x + y, 0) === r.total), '進度條：太久沒寫另外一段，熟練的關數算法不變');
ok(['titleMany', 'doneMany', 'lineMany', 'goMany', 'markGood', 'markDone'].every((k) => T.fix[k]) && T.plan.old && T.oldText && T.oldIcon, '新的文字都有');

// 日程表（2026-12-24）
const S = (kid, day, rules = R) => examSchedule(kid, day, rules);
for (const k of ['姐姐', '妹妹']) {
  const s = S(k, '2026-12-24');
  ok(s.map((d) => d.date + d.subjects).join() === '2027-01-12國語、英語、自然,2027-01-13數學、社會', k + '：1/12 國語、英語、自然，1/13 數學、社會');
  ok(s.map((d) => T.scheduleWeek[d.weekday]).join('') === '二三' && s.every((d) => d.when === 'later'), k + '：星期二、星期三');
  ok(s.flatMap((d) => d.subjects.split('、')).sort().join() === Object.keys(R.kids[k]).sort().join(), k + '：有範圍的科目每一科剛好考一次');
}
const when = (day) => S('妹妹', day).map((d) => d.when).join();
ok(when('2027-01-11') === 'tomorrow,later' && when('2027-01-12') === 'today,tomorrow' && when('2027-01-13') === 'past,today', '前一天、第一天、第二天的小標籤');
const two = examRules({ ...cfg, schedule: { '2027-01-12': { 姐姐: '國語', 妹妹: '數學' }, '2027-01-13': { 姐姐: '英語', 妹妹: ' ' }, '2027-02-30': '社會' } });
ok(S('姐姐', '2026-12-24', two).map((d) => d.subjects).join() === '國語,英語' && S('妹妹', '2026-12-24', two).map((d) => d.subjects).join() === '數學', '兩個小孩可以分開寫；沒寫的日子不列');
ok(!two.schedule['2027-02-30'] && S('姐姐', '2026-12-24', examRules({ ...cfg, schedule: { '2027-01-12': 5, '2027-01-13': [] } })).length === 0 && S('姐姐', '', examRules({})).length === 0, '亂填、沒寫日程不會壞');

// 期末模擬考（2026-12-25）
const ids = Object.fromEntries(R.mock.days.map((d) => [d.subject, 'x-' + d.subject]));
const H = (s, d, h, score, total, kind = 'level') => ({ level: ids[s], at: tw(2027, 1, d, h), score, total, kind });
const mock = (now, history = [], extra = {}) => examMock({ kid: '姐姐', ids, history, now, rules: R, ...extra });
ok(R.mock.minutes === 40 && mockCount('數學', R) === 25 && mockCount('國語', R) === 35 && R.mock.days.map((d) => d.subject).join() === '數學,國語,社會,英語,自然', '模擬考：40 分鐘、數學 25 題、其他 35 題、五天五科');
ok(R.mock.days.every((d) => d.date > R.plan.until && d.date < R.dates[0]) && ['姐姐', '妹妹'].every((k) => Object.keys(R.kids[k]).sort().join() === R.mock.days.map((d) => d.subject).sort().join()), '日期在寫完新關卡以後、考試以前；每一科都考得到');
ok(mock(tw(2027, 1, 6, 23)) === null && mock(tw(2027, 1, 12)) === null && mock(tw(2027, 1, 7), [], { kid: '爸爸' }) === null, '1/6 還沒有、考試當天沒有、沒寫範圍的人沒有');
let mk = mock(tw(2027, 1, 7));
ok(mk.next.subject === '數學' && mk.rows.map((r) => r.open).join() === 'true,false,false,false,false', '1/7：今天數學，之後的還不能考');
mk = mock(tw(2027, 1, 9));
ok(mk.next.subject === '社會' && mk.rows.filter((r) => r.open).length === 3, '1/9：先考今天的社會，沒考的數學、國語可以補');
mk = mock(tw(2027, 1, 9, 20), [H('社會', 9, 18, 30, 35)]);
ok(mk.next.subject === '數學' && mk.rows[2].doneToday && !mk.rows[2].open && mk.rows[2].best === 86, '社會今天考過：不能再考、寫 86 分，換補數學');
mk = mock(tw(2027, 1, 10), [H('數學', 7, 18, 20, 25), H('數學', 8, 18, 23, 25), H('數學', 8, 19, 25, 25, 'retry'), H('國語', 8, 18, 35, 35), H('社會', 9, 18, 30, 35), H('英語', 10, 9, 30, 35)]);
ok(mk.next === null && mk.rows[0].best === 92 && mk.rows[0].open && !mk.rows[3].open, '到今天的都考了：沒有下一科；最高分不算錯題重練；隔天可以再考一次');
ok(mock(tw(2026, 12, 25), [], { preview: true }).rows.every((r) => r.open), '測試模式：日期還沒到也可以試寫');
ok(examMock({ kid: '姐姐', ids: { 數學: 'x' }, now: tw(2027, 1, 8), rules: R }).rows.length === 1 && examRules({ dates: ['2027-01-12'], mock: { days: { 'x': '數學' }, count: 'a' } }).mock.days.length === 0, '沒有題目的科目不列；亂填不會壞');
ok(points(35, 35) === 100 && points(34.9, 35) === 99 && points(0, 25) === 0, '100 分制：沒全對最多 99 分');
const it = (unitName, from, good, credit = good ? 1 : 0) => ({ ok: good, credit, question: { unitName, from } });
const rep = mockReport([it('乙', 'b1', false), it('甲', 'a1', true), it('乙', 'b2', false), it('乙', 'b2', false, 0.5), it('甲', 'a1', false)], ['甲', '乙', '丙']);
ok(rep.points === 30 && rep.units.map((u) => u.name + u.right + u.total).join() === '甲12,乙03' && rep.weak.name === '乙' && rep.weak.from === 'b2', '成績單：照單元順序、錯最多的單元和關卡');
ok(mockReport([it('甲', 'a1', true)]).weak === null && mockReport([]).points === 0, '全對：沒有要補的單元');
const allT = JSON.stringify(T.mock);
ok(['title', 'makeup', 'go', 'doneTitle', 'row', 'best', 'try', 'again', 'warn', 'warnDone', 'unit', 'weakTitle', 'weakGo', 'blocked'].every((k) => T.mock[k]) && !allT.includes('undefined'), 'text.json 的 exam.mock 文字都有');
{ // 真的出題：兩個小孩、每一科，題數夠、不重複、每個單元平均、題目都合格
  const { loadLevels } = await import('../engine/levels.js');
  const { loadBanks } = await import('../engine/words.js');
  const { mixLevel, questionKey, checkQuestion } = await import('../engine/generate.js');
  const { isMixId } = await import('../engine/economy.js');
  const read = async (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const { levels } = await loadLevels('content/levels', read);
  const { banks } = await loadBanks(levels, 'content/words', read);
  for (const kid of ['姐姐', '妹妹']) for (const { subject } of R.mock.days) {
    const list = levels.filter((l) => l.meta.kid === kid && l.meta.subject === subject && l.meta.unit && l.meta.make && idInScope(l.meta.id, scopeOf(kid, subject, R).levels));
    const units = [...new Set(list.map((l) => l.meta.unit))].map((unit) => ({ unit, levels: list.filter((l) => l.meta.unit === unit) }));
    const n = mockCount(subject, R);
    ok(new Set(list.map((l) => l.meta.id.split('-').slice(0, 3).join('-'))).size === 1 && isMixId(list[0].meta.id.split('-').slice(0, 3).join('-') + '-mix-' + n), kid + subject + '：代號算綜合練習');
    for (let seed = 1; seed <= 5; seed++) {
      const q = mixLevel(units, { count: n, seed, cfg: { banks } }).questions;
      const per = units.map((u) => q.filter((x) => x.unitName === u.unit).length);
      ok(q.length === n && new Set(q.map(questionKey)).size === n && q.every((x) => !checkQuestion(x) && list.some((l) => l.meta.id === x.from)) && Math.max(...per) - Math.min(...per) <= 1, kid + subject + '：模擬考 ' + n + ' 題');
    }
  }
}

console.log(`exam: ${pass} 項通過`);
