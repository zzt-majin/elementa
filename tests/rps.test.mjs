// 用 Node 跑：node tests/rps.test.mjs
// 海邊女神猜拳換飛盤、銀飛盤、金飛盤（2026-12-05；engine/rps.js、engine/toys.js、avatar/frisbee-play.js、engine/diary.js）。
import { readFileSync } from 'node:fs';
import { rpsRules, judge, randomHand, challengeOf, startMatch, playRound, bestOf, HANDS } from '../engine/rps.js';
import { toyRules, isFrisbee, throwDistance, itemRecord, ownedItems } from '../engine/toys.js';
import { orbitAt, splitHeadings } from '../avatar/frisbee-play.js';
import { cleanBuild } from '../engine/build.js';
import { milestones } from '../engine/diary.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

const raw = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const T = toyRules(raw);
const R = rpsRules(raw.rps);

// 規則
ok(R.prizes.length === 2 && R.prizes[0].item === 'frisbee-silver' && R.prizes[0].wins === 3, '第一個獎品：銀飛盤，先贏 3 局');
ok(R.prizes[1].item === 'frisbee-gold' && R.prizes[1].wins === 4, '第二個獎品：金飛盤，先贏 4 局');
ok(bestOf(3) === 5 && bestOf(4) === 7, '五戰三勝、七戰四勝');
ok(R.freeWins === 4, '都拿到以後照樣能玩（先贏 4 局）');
const D = rpsRules({});
ok(D.prizes.length === 0 && D.freeWins === 3 && D.revealSeconds > 0, '沒有設定也不會壞');
ok(rpsRules({ prizes: [{ item: 'Bad Code', wins: 3 }, { item: 'a', wins: 99 }, { item: 'a', wins: 2 }] }).prizes.map((p) => p.item + p.wins).join() === 'a3', '代號不對、重複的不算，局數不合理用預設');
for (const p of R.prizes) ok(T.items.some((i) => i.code === p.item), '獎品在裝備清單裡：' + p.item);

// 誰贏
ok(judge('rock', 'scissors') === 1 && judge('scissors', 'paper') === 1 && judge('paper', 'rock') === 1, '石頭贏剪刀、剪刀贏布、布贏石頭');
ok(judge('scissors', 'rock') === -1 && judge('paper', 'scissors') === -1 && judge('rock', 'paper') === -1, '反過來就輸');
ok(HANDS.every((h) => judge(h, h) === 0), '一樣是平手');
ok(judge('x', 'rock') === 0 && judge('rock', undefined) === 0, '拳不對算平手（重猜）');

// 女神隨機出拳，三種都會出、差不多一樣多
const cnt = { scissors: 0, rock: 0, paper: 0 };
for (let i = 0; i < 30000; i++) cnt[randomHand()] += 1;
ok(HANDS.every((h) => cnt[h] > 9300 && cnt[h] < 10700), '女神三種拳各約 1/3');
ok(randomHand(() => 0) === 'scissors' && randomHand(() => 0.5) === 'rock' && randomHand(() => 0.9999) === 'paper' && randomHand(() => 1) === 'paper', '亂數 0～1 對到三種拳');

// 這次挑戰什麼
ok(challengeOf([], R).item === 'frisbee-silver' && challengeOf([], R).wins === 3 && challengeOf([], R).nth === 1, '第一次：挑戰銀飛盤（先贏 3 局）');
ok(challengeOf(['frisbee', 'frisbee-silver'], R).item === 'frisbee-gold' && challengeOf(['frisbee-silver'], R).wins === 4, '有銀飛盤：挑戰金飛盤（先贏 4 局）');
const free = challengeOf(['frisbee-silver', 'frisbee-gold'], R);
ok(free.item === '' && free.wins === 4 && free.nth === 0, '兩個都有：還能玩，沒有獎品');
ok(challengeOf(['frisbee-gold'], R).item === 'frisbee-silver', '只有金飛盤（例如手動補紀錄）：還是先挑戰銀飛盤');

// 比分
let m = startMatch(3);
ok(m.me === 0 && m.her === 0 && !m.over, '開始 0：0');
m = playRound(m, 'rock', 'rock');
ok(m.me === 0 && m.her === 0 && m.rounds.length === 1 && m.rounds[0].result === 0, '平手不算分');
m = playRound(m, 'rock', 'scissors');
m = playRound(m, 'paper', 'scissors');
ok(m.me === 1 && m.her === 1 && !m.over, '1：1');
const before = m;
m = playRound(m, 'paper', 'rock');
ok(before.me === 1 && m.me === 2, '出拳不改舊的比分');
m = playRound(m, 'scissors', 'paper');
ok(m.over && m.won && m.me === 3 && m.her === 1, '先贏 3 局：贏了');
ok(playRound(m, 'rock', 'scissors') === m, '比完再出拳不會變');
let L = startMatch(4);
for (let i = 0; i < 4; i++) L = playRound(L, 'rock', 'paper');
ok(L.over && !L.won && L.her === 4, '女神先贏 4 局：輸了');
for (let i = 0; i < 200; i++) {
  let s = startMatch(4);
  let n = 0;
  while (!s.over && n < 500) { s = playRound(s, randomHand(), randomHand()); n++; }
  if (!(s.over && Math.max(s.me, s.her) === 4 && Math.min(s.me, s.her) <= 3 && s.me + s.her <= 7)) { ok(false, '隨機比到結束：七戰四勝'); break; }
  if (i === 199) ok(true, '隨機比 200 場都會結束，最多七局有勝負');
}

// 銀飛盤、金飛盤
const silver = T.items.find((i) => i.code === 'frisbee-silver');
const gold = T.items.find((i) => i.code === 'frisbee-gold');
const plain = T.items.find((i) => i.code === 'frisbee');
ok(silver && silver.name === '銀飛盤' && gold && gold.name === '金飛盤', '裝備有銀飛盤、金飛盤');
ok(isFrisbee(T, 'frisbee') && isFrisbee(T, 'frisbee-silver') && isFrisbee(T, 'frisbee-gold') && !isFrisbee(T, 'bell') && !isFrisbee(T, 'axe') && !isFrisbee(T, ''), '三種飛盤都算飛盤，鈴鐺、斧頭不是');
ok(toyRules({ items: [{ code: 'frisbee', name: '飛盤' }] }).items[0].type === 'frisbee', '舊設定沒寫 type，frisbee 還是飛盤');
ok(near(throwDistance(1, T, silver), 24) && near(throwDistance(0, T, silver), 3.6), '銀飛盤飛 1.2 倍（20 → 24 公尺）');
ok(near(throwDistance(1, T, gold), 30) && near(throwDistance(0.5, T, gold), 17.25), '金飛盤飛 1.5 倍（20 → 30 公尺）');
ok(near(throwDistance(1, T, plain), 20) && near(throwDistance(1, T), 20), '一般飛盤距離不變');
ok(silver.fly.orbit && !silver.fly.closeUp && silver.fly.decoys === 0, '銀飛盤先繞一圈');
ok(gold.fly.closeUp && gold.fly.decoys === 2 && !gold.fly.orbit, '金飛盤特寫、多兩個假的');
ok(!plain.fly.orbit && !plain.fly.closeUp && plain.fly.decoys === 0 && plain.fly.times === 1, '一般飛盤沒有特別的');
ok(silver.price === 0 && gold.price === 0, '銀、金飛盤不在商店賣');
ok(T.frisbee.orbitSeconds === 0.9 && T.frisbee.closeUpSeconds === 1.4 && T.frisbee.decoyDegrees === 22, '繞圈 0.9 秒、特寫 1.4 秒、假的偏 22 度');

// 繞一圈
const c = { x: 2, y: 1, z: -3 };
const o0 = orbitAt(c, 0, 0, 1.3);
const o1 = orbitAt(c, 0, 1, 1.3);
const oh = orbitAt(c, 0, 0.5, 1.3);
ok(near(o0.x, 2) && near(o0.z, -1.7) && near(o0.y, 1), '從小公主面前開始');
ok(near(o1.x, 2, 1e-9) && near(o1.z, -1.7, 1e-9), '繞一圈回到面前');
ok(near(oh.z, -4.3) && oh.y > 1.3, '繞到一半在背後、稍微升高');
let okR = true;
for (let k = 0; k <= 1; k += 0.05) { const p = orbitAt(c, 1.1, k, 1.3); if (!near(Math.hypot(p.x - c.x, p.z - c.z), 1.3)) okR = false; }
ok(okR, '一路都離小公主 1.3 公尺');

// 三個飛盤
const three = splitHeadings(0.5, 3, 22, 2);
ok(three.length === 3 && three.filter((x) => x.real).length === 1 && three[2].real, '三個飛盤只有一個是真的');
ok(near(three[1].heading, 0.5) && near(three[0].heading, 0.5 - (22 * Math.PI) / 180) && near(three[2].heading, 0.5 + (22 * Math.PI) / 180), '左、中、右各偏 22 度');
ok(splitHeadings(1, 1, 22, 0).length === 1 && splitHeadings(1, 1).every((x) => x.real), '只有一個就是真的');
ok(splitHeadings(0, 3, 22, 9).filter((x) => x.real).length === 1, '真的那個超出範圍也只會有一個');

// 建設本和日記
const recS = itemRecord({ id: 'r1', at: Date.UTC(2026, 11, 5, 12), code: 'frisbee-silver' });
const recG = itemRecord({ id: 'r2', at: Date.UTC(2026, 11, 6, 12), code: 'frisbee-gold' });
ok(recS.key === 'item-frisbee-silver' && recS.coins === 0 && recG.key === 'item-frisbee-gold', '紀錄 key：item-frisbee-silver、item-frisbee-gold（0 歐巴幣）');
ok(cleanBuild(recS)?.key === 'item-frisbee-silver' && /^[a-z0-9-]{1,60}$/.test(recG.key), '試算表收得下（不用換 Apps Script）');
ok(ownedItems([recS, recG]).join() === 'frisbee-silver,frisbee-gold', '裝備清單有兩個新飛盤');
ok(challengeOf(ownedItems([recS]), R).item === 'frisbee-gold', '拿到銀飛盤後下一個挑戰金飛盤');
const C = text.calendar;
const ms = milestones({ builds: [recS, recG], text: C, items: { 'frisbee-silver': '銀飛盤', 'frisbee-gold': '金飛盤' }, prizes: R.prizes.map((p) => p.item) });
ok(ms.length === 2 && ms[0].id === 'item-frisbee-silver' && ms[0].line.includes('銀飛盤') && ms[0].line.includes('猜拳') && !ms[0].line.includes('寶箱'), '日記：猜拳贏了拿到銀飛盤（不是寶箱）');
ok(ms[1].title === C.prizeTitle && ms[1].body.includes('金飛盤') && ms[1].line.includes('金飛盤'), '祝賀寫金飛盤');
const chest = milestones({ builds: [itemRecord({ id: 'c', at: 1, code: 'frisbee' })], text: C, items: { frisbee: '飛盤' }, prizes: ['frisbee-silver'] });
ok(chest[0].line.includes('寶箱'), '寶箱拿到的飛盤照舊寫「打開寶箱」');

// 文字都在 text.json
const TY = text.toys;
for (const k of ['goddessCatch', 'rpsAsk', 'rpsGo', 'rpsLater', 'rpsTitle', 'rpsScore', 'rpsRule', 'rpsRuleFree', 'rpsPick', 'rpsWinRound', 'rpsLoseRound', 'rpsTie', 'rpsWin', 'rpsWinFree', 'rpsLose', 'rpsAgain', 'rpsTake', 'rpsBye', 'rpsHands', 'rpsMe', 'rpsHer', 'rpsQuit', 'rpsAskFree', 'frisbeeBack', 'decoyGone']) ok(TY[k] !== undefined && TY[k] !== '', 'text.json 有 toys.' + k);
ok(TY.rpsHands && HANDS.every((h) => TY.rpsHands[h]), '三種拳的名字');
ok(C.prizeTitle && C.prizeBody && C.prizeDiary, '日記和祝賀的文字');

if (fail.length) {
  console.error('失敗：\n- ' + fail.join('\n- '));
  console.log(`rps: ${pass} 項通過，${fail.length} 項失敗`);
  process.exit(1);
}
console.log(`rps: ${pass} 項通過`);
