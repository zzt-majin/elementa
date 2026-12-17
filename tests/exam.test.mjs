// tests/exam.test.mjs：期末考倒數和範圍（engine/exam.js、config/exam.json，2026-12-14）
import { readFileSync } from 'node:fs';
import { examRules, examPhase, dayOf, scopeOf, idInScope, levelExamState, examSubjects, examProgress, datesText, afterKey } from '../engine/exam.js';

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
ok(['kicker', 'daysLeft', 'today', 'lastDay', 'between', 'datesLine', 'scheduleToday', 'lockHint', 'rowText', 'preparing', 'go', 'later', 'afterTitle', 'afterBody', 'afterOk', 'chip', 'chipToday', 'pill', 'towerNote', 'towerNoteToday', 'towerNoneYet', 'offTitle', 'offLock', 'lockedFlash'].every((k) => T[k]), 'text.json 的 exam 文字都有');

console.log(`exam: ${pass} 項通過`);
