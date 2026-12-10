// 用 Node 跑：node tests/login.test.mjs
// 每日登入獎勵（一輪 10、10、10、10、10、50、100，斷掉從第 1 天重來）和累計登入成就（50 天 50，100、200、300…天 200）
import { readFileSync } from 'node:fs';
import { loginRules, loginSummary, loginRecord, loginKey, milestoneAt, nextReward, loginStatus, waitRecord, waitKey } from '../engine/login.js';
import { computeWallet, economyRules } from '../engine/economy.js';
import { milestones } from '../engine/diary.js';
import { cleanBuild, effectiveBuilds } from '../engine/build.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const econRaw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const rules = loginRules(econRaw.login);
const DAY = 86400000;
// 台灣時間 2026-11-28 10:00 起，第 i 天
const t0 = Date.parse('2026-11-28T02:00:00Z');
const rec = (i, extra = 0) => loginRecord({ id: 'L' + i + '-' + extra, at: t0 + i * DAY + extra });
const days = (arr) => arr.map((i) => rec(i));

ok(rules.cycle.join() === '10,10,10,10,10,50,100', '設定檔的一輪：' + rules.cycle.join());
ok(loginKey(t0) === 'login-20261128', '代號照台灣日期');
ok(loginKey(Date.parse('2026-11-28T16:30:00Z')) === 'login-20261129', 'UTC 16:30 是台灣隔天');
ok(cleanBuild(rec(0)) !== null, '建設本收登入紀錄');

// 連續 7 天：10×5 + 50 + 100 = 200，第 8 天回到第 1 天
let s = loginSummary({ builds: days([0, 1, 2, 3, 4, 5, 6, 7]), rules });
ok(s.days.map((d) => d.n).join() === '1,2,3,4,5,6,7,1', '第 8 天從第 1 天開始：' + s.days.map((d) => d.n).join());
ok(s.days.map((d) => d.coins).join() === '10,10,10,10,10,50,100,10', '每天的獎勵');
ok(s.coins === 210, '連續 8 天共 210：' + s.coins);
ok(s.count === 8 && s.streak === 1, '累計 8 天、現在第 1 天');

// 斷掉：第 0～3 天來，第 4 天沒來，第 5 天回來 → 第 1 天
s = loginSummary({ builds: days([0, 1, 2, 3, 5, 6]), rules });
ok(s.days.map((d) => d.n).join() === '1,2,3,4,1,2', '斷一天從第 1 天重來：' + s.days.map((d) => d.n).join());
ok(s.coins === 60, '斷掉拿不到 50、100');

// 同一天兩筆只算一次
s = loginSummary({ builds: [rec(0), rec(0, 3600000), rec(1)], rules });
ok(s.count === 2 && s.coins === 20, '同一天只算一次');
// 別的種類不算
ok(loginSummary({ builds: [{ id: 'b', at: t0, kind: 'bridge', key: 'math-chinese', coins: 120 }], rules }).count === 0, '橋不算登入');

// 成就：50 天 50、100 天 200、200 天 200、300 天 200、400 天 200；150、250 天沒有
ok(milestoneAt(50, rules)?.coins === 50, "50 天 50");
ok(milestoneAt(100, rules)?.coins === 200, '100 天 200');
ok(milestoneAt(200, rules)?.coins === 200, '200 天 200');
ok(milestoneAt(300, rules)?.coins === 200 && milestoneAt(400, rules)?.coins === 200, '之後每 100 天 200');
ok(milestoneAt(150, rules) === null && milestoneAt(250, rules) === null && milestoneAt(49, rules) === null, '其他天數沒有');

// 累計不歸零：隔天來一次（每次都是第 1 天），50 次後拿到 50 天成就
const every2 = Array.from({ length: 50 }, (_, i) => i * 2);
s = loginSummary({ builds: days(every2), rules });
ok(s.count === 50 && s.milestones.length === 1 && s.milestones[0].days === 50, '斷斷續續也累計到 50 天');
ok(s.coins === 50 * 10 + 50, "50 次第 1 天＋成就 50：" + s.coins);
ok(s.milestones[0].day === s.days[49].day, '成就記在第 50 天那天');

// 連續 100 天：一輪 200，14 輪 = 2800，再 2 天 20，加上成就 50＋200
const hundred = Array.from({ length: 100 }, (_, i) => i);
s = loginSummary({ builds: days(hundred), rules });
ok(s.coins === 14 * 200 + 20 + 50 + 200, '連續 100 天：' + s.coins);
ok(s.milestones.map((m) => m.days).join() === '50,100', '兩個成就');

// 歐巴幣：bonuses 加進賺的
const econ = economyRules(econRaw);
const w0 = computeWallet({ history: [], spends: [], rules: econ });
const w1 = computeWallet({ history: [], spends: [], bonuses: loginSummary({ builds: days([0, 1, 2]), rules }).bonuses, rules: econ });
ok(w1.coins - w0.coins === 30, '登入 3 天多 30 枚');
// 登入紀錄 coins 是 0，當成花費也不扣錢
const list = effectiveBuilds(days([0, 1]));
ok(computeWallet({ history: [], spends: list, rules: econ }).coins === w0.coins, '登入紀錄不扣錢');

// 明天再來拿多少
ok(nextReward(1, rules) === 10 && nextReward(5, rules) === 50 && nextReward(6, rules) === 100 && nextReward(7, rules) === 10, '明天的獎勵');

// 日記：累計 50 天寫進日記
const m = milestones({ builds: days(every2), text: text.calendar, login: rules });
ok(m.length === 1 && m[0].id === 'login-50' && m[0].art === 'login', '日記有 50 天成就');
ok(m[0].title === '恭喜累計登入 50 天！', '祝賀標題：' + m[0].title);
ok(/^\d+\/\d+ 累計登入 50 天，拿到 50 歐巴幣！$/.test(m[0].line), '日記一行：' + m[0].line);
ok(milestones({ builds: days(every2), text: text.calendar }).length === 0, '沒給登入規則就不算');
// 和橋混在一起照時間排
const mixed = milestones({ builds: [...days(every2), { id: 'b', at: t0 + DAY, kind: 'bridge', key: 'math-chinese', coins: 120, gems: {} }], plan: [{ key: 'math-chinese', from: 'math', to: 'chinese' }], names: { math: '數學島', chinese: '國語島' }, text: text.calendar, login: rules });
ok(mixed.map((x) => x.id).join() === 'bridge-1,login-50', '照時間排：' + mixed.map((x) => x.id).join());

// 設定不合理用預設
ok(loginRules({ cycle: 'x', milestones: [] }).cycle.length === 7 && loginRules({}).milestones[0].days === 50, '壞設定用預設');
ok(text.dailyLogin?.flash.includes('{n}') && text.dailyLogin.flash.includes('{next}') && text.login && !text.login.flash, '提示文字（不蓋掉登入畫面的 login）');

// 今天的狀態（2026-11-30：日曆那一行、按「領取」才記）
{
  const H = 3600000;
  let st = loginStatus({ builds: [], rules, now: t0 });
  ok(!st.claimed && st.count === 0 && st.streak === 0 && st.today.n === 1 && st.today.coins === 10 && st.today.next === 10, '第一次來：還沒領、領了是第 1 天 +10');
  st = loginStatus({ builds: days([0, 1, 2]), rules, now: t0 + 3 * DAY });
  ok(!st.claimed && st.count === 3 && st.streak === 3 && st.today.n === 4, '昨天有來：連續第 3 天，今天領是第 4 天：' + JSON.stringify(st));
  st = loginStatus({ builds: days([0, 1, 2, 3]), rules, now: t0 + 3 * DAY + 5 * H });
  ok(st.claimed && st.count === 4 && st.streak === 4 && st.today.n === 4, '今天領過了：連續第 4 天');
  st = loginStatus({ builds: days([0, 1, 2, 3, 4]), rules, now: t0 + 5 * DAY });
  ok(st.today.n === 6 && st.today.coins === 50 && st.today.next === 100, '第 6 天 50，明天 100');
  st = loginStatus({ builds: days([0, 1, 2, 3, 4, 5, 6]), rules, now: t0 + 7 * DAY });
  ok(st.streak === 7 && st.today.n === 1 && st.today.coins === 10, '一輪 7 天以後回到第 1 天');
  st = loginStatus({ builds: days([0, 1, 2]), rules, now: t0 + 5 * DAY });
  ok(st.streak === 0 && st.count === 3 && st.today.n === 1, '中間斷掉：連續 0、今天從第 1 天');
  ok(st.cycle.join() === '10,10,10,10,10,50,100', '一輪的獎勵給畫面畫 7 格');
  const b49 = Array.from({ length: 49 }, (_, i) => rec(i));
  st = loginStatus({ builds: b49, rules, now: t0 + 49 * DAY });
  ok(st.milestone && st.milestone.days === 50, '今天領了剛好 50 天：' + JSON.stringify(st.milestone));
  ok(!loginStatus({ builds: [...b49, rec(49)], rules, now: t0 + 49 * DAY }).milestone, '領過以後不再說');
  ok(text.dailyLogin.claim.includes('{coins}') && text.dailyLogin.title.includes('{n}') && text.calendar.loginCount.includes('{n}') && text.calendar.loginStreak.includes('{n}'), '領獎視窗和日曆的字');
}

// ---------- 先不領（2026-12-01）：按叉叉那天照算登入、錢先存著，按領取一次領完；第 7 天一定要領 ----------
{
  const wait = (i, extra = 0) => waitRecord({ id: 'W' + i + '-' + extra, at: t0 + i * DAY + extra });
  ok(waitKey(t0) === 'login-wait-20261128' && cleanBuild(wait(0)) !== null, '先不領的代號、建設本收得下');
  // 第 1 天領、第 2、3 天先不領：連續不斷，錢只有 10，還有 20 存著
  let w = loginSummary({ builds: [rec(0), wait(1), wait(2)], rules });
  ok(w.days.map((d) => d.n).join() === '1,2,3' && w.coins === 10 && w.pending === 20, '先不領照算登入、錢存著：' + w.coins + '／' + w.pending);
  // 第 4 天領：前面的一起給
  w = loginSummary({ builds: [rec(0), wait(1), wait(2), rec(3)], rules });
  ok(w.coins === 40 && w.pending === 0, '第 4 天領：一次領完 40');
  // 同一天先不領、後來從日曆領
  w = loginSummary({ builds: [rec(0), wait(1), rec(1, 3600000)], rules });
  ok(w.coins === 20 && w.days.length === 2, '同一天先不領再領：只算一天、領到 20');
  // 錢包照領了的算
  const er = economyRules({ ...econRaw, coinsResetAt: '' });
  const wal = (b) => computeWallet({ history: [], bonuses: loginSummary({ builds: b, rules }).bonuses, rules: er }).coins - er.firstLoginGift;
  ok(wal([rec(0), wait(1)]) === 10 && wal([rec(0), wait(1), rec(2)]) === 30, '錢包：先不領的不算、領了才加');
  // loginStatus：第 3 天按過叉叉 → waited；按領取會拿 20（第 2、3 天）
  let st = loginStatus({ builds: [rec(0), wait(1), wait(2)], rules, now: t0 + 2 * DAY + 5000 });
  ok(!st.claimed && st.waited && st.claim === 20 && st.streak === 3 && st.count === 3 && st.countAfter === 3, '按過叉叉：' + JSON.stringify({ c: st.claim, s: st.streak }));
  // 第 4 天還沒來：claim = 前面 20 ＋ 今天 10，before = 20
  st = loginStatus({ builds: [rec(0), wait(1), wait(2)], rules, now: t0 + 3 * DAY });
  ok(!st.waited && st.claim === 30 && st.before === 20 && st.today.n === 4 && !st.forced && st.countAfter === 4, '第 4 天：一起給 30（前面 20）');
  // 連續第 7 天（2026-12-10 改）：也有叉叉，不再一定要領；前面沒領的一起給
  st = loginStatus({ builds: [rec(0), wait(1), wait(2), wait(3), wait(4), wait(5)], rules, now: t0 + 6 * DAY });
  ok(!st.forced && st.lastDay && st.today.n === 7 && st.claim === 10 * 4 + 50 + 100 && st.before === 90, '第 7 天可以先不領，前面沒領的一起給：' + st.claim);
  // 第 7 天也按叉叉：錢存著；第 8 天從第 1 天開始，按領取一起給
  st = loginStatus({ builds: [rec(0), wait(1), wait(2), wait(3), wait(4), wait(5), wait(6)], rules, now: t0 + 6 * DAY + 5000 });
  ok(st.waited && !st.claimed && st.claim === 10 * 4 + 50 + 100, '第 7 天按叉叉：190 存著：' + st.claim);
  st = loginStatus({ builds: [rec(0), wait(1), wait(2), wait(3), wait(4), wait(5), wait(6)], rules, now: t0 + 7 * DAY });
  ok(st.today.n === 1 && !st.lastDay && st.claim === 10 * 4 + 50 + 100 + 10 && st.before === 190, '隔天從第 1 天重新算，前面沒領的一起給：' + st.claim);
  // 先不領的天數也算累計成就；成就的錢也是領了才給
  const fifty = Array.from({ length: 50 }, (_, i) => (i < 49 ? rec(i * 2) : wait(i * 2))); // 隔天來，連續都是第 1 天
  w = loginSummary({ builds: fifty, rules });
  ok(w.milestones.length === 1 && w.milestones[0].paid === false && w.pending === 10 + 50, '第 50 天先不領：成就也存著');
}

if (fail.length) { console.log('login: 失敗', fail); process.exit(1); }
console.log('login: ' + pass + ' 項通過');
