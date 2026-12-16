// 用 Node 跑：node tests/playground.test.mjs
// 三個遊樂設施怎麼玩（engine/playground.js，第 3 段）：盪鞦韆的節奏、高度、最高紀錄，溜索多快，第一次玩的紀錄和日記。
import { readFileSync } from 'node:fs';
import {
  playRules, swingStart, swingStep, swingPump, swingAngle, heightOf, toBackPeak, ringOn, cycleOf, zipSeconds,
  playRecord, bestRecord, playsOf, firstPlayType, PLAY_TYPES,
} from '../engine/playground.js';
import { cleanBuild, effectiveBuilds } from '../engine/build.js';
import { materialsOf, NOT_MONEY } from '../engine/harvest.js';
import { layoutOf, parsePlace } from '../engine/craft.js';
import { milestones } from '../engine/diary.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

const raw = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const R = playRules(raw.play);
const S = R.swing;

// ---- 規則 ----
ok(near(S.period, 2.4) && S.start === 14 && S.min === 10 && S.max === 80, '盪鞦韆：一來一回 2.4 秒、一開始 14 度、最多 80 度');
ok(S.great < S.good && S.boostGreat > S.boostGood && S.boostGood > 0, '剛剛好加得多、早了晚了加得少');
ok(R.slide.dogRange === 15, '溜滑梯：15 公尺內的狗');
ok(R.swing.camFront.distance > 1 && R.swing.eye.up > 1 && R.swing.eye.look > 1, '盪鞦韆按 C：正面鏡頭和小公主的眼睛都有設定');
ok(playRules({}).swing.eye.ahead === 0.3, '盪鞦韆：沒寫 eye 就用預設');
ok(R.zipline.times === 3, '溜索：比走路快 3 倍');
// 溜滑梯的鏡頭和揮手（2026-12-05）
ok(R.slide.pan > 0 && R.slide.wave > 0, '溜滑梯：鏡頭繞到前面、揮手都有時間');
ok(R.slide.camFront.distance < R.slide.camBack.distance && R.slide.camBack.distance < 11, '溜滑梯：前面的特寫比背影更近，兩個都比平常近');
const cam0 = playRules({ slide: { pan: -3, wave: 99, camBack: { distance: 0, height: 'x' }, camFront: 5 } }).slide;
ok(cam0.pan === 1.4 && cam0.wave === 1.8 && cam0.camBack.distance === 3.6 && cam0.camBack.height === 0.9 && cam0.camFront.lookHeight === 1.5, '溜滑梯鏡頭：不合理的數字用預設');
const D = playRules({});
ok(D.swing.period === 2.4 && D.zipline.times === 3, '沒有設定用預設');
const bad = playRules({ swing: { period: -1, max: 200, great: 0.5, good: 0.1, min: 99 }, zipline: { times: 'x' } });
ok(bad.swing.period === 2.4 && bad.swing.max === 80 && bad.swing.good >= bad.swing.great && bad.swing.min <= bad.swing.max && bad.zipline.times === 3, '不合理的數字用預設');

// ---- 高度 ----
ok(heightOf(0, 1.92) === 0, '不盪：0 公分');
ok(heightOf(90, 2) === 200, '盪到 90 度：繩子多長就多高');
ok(heightOf(60, 2) === 100, '盪到 60 度：繩子的一半');
ok(heightOf(80, S.rope) > heightOf(40, S.rope), '盪越大越高');

// ---- 自己盪、慢慢變小 ----
let s = swingStart(R);
ok(s.amp === 14 && swingAngle(s) === 0, '一坐上去：14 度、從中間開始');
swingStep(s, S.period / 4, R);
ok(near(swingAngle(s) * 180 / Math.PI, s.amp, 1e-6), '過了 1/4 輪：在前面最高點');
swingStep(s, S.period / 2, R);
ok(near(swingAngle(s) * 180 / Math.PI, -s.amp, 1e-6), '再過半輪：在後面最高點');
ok(near(toBackPeak(s, R), 0, 1e-9) && ringOn(s, R), '後面最高點：黃圈亮');
swingStep(s, S.period / 2, R);
ok(!ringOn(s, R) && near(Math.abs(toBackPeak(s, R)), S.period / 2, 1e-9), '前面最高點：黃圈不亮');
s = swingStart(R);
for (let i = 0; i < 200; i++) swingStep(s, 0.1, R);
ok(s.amp === S.min, '不按：慢慢變小，停在 ' + S.min + ' 度（' + s.amp + '）');

// ---- 按空白鍵 ----
/** 轉到下一輪後面最高點前 off 秒 */
const at = (st, off) => { st.phase = (cycleOf(st.phase) + 1) * Math.PI * 2 + 1.5 * Math.PI - (off / S.period) * Math.PI * 2; st.cycle = cycleOf(st.phase); };
s = swingStart(R);
at(s, 0);
let a0 = s.amp;
ok(swingPump(s, R) === 'great' && near(s.amp, a0 + S.boostGreat), '剛好在後面最高點：剛剛好，加 ' + S.boostGreat + ' 度');
ok(swingPump(s, R) === 'wait' && near(s.amp, a0 + S.boostGreat), '同一輪再按：不算');
at(s, 0.25);
a0 = s.amp;
ok(swingPump(s, R) === 'early' && near(s.amp, a0 + S.boostGood), '早了 0.25 秒：早了一點，加得少');
at(s, -0.25);
a0 = s.amp;
ok(swingPump(s, R) === 'late' && near(s.amp, a0 + S.boostGood), '晚了 0.25 秒：晚了一點，加得少');
at(s, 0.9);
a0 = s.amp;
ok(swingPump(s, R) === 'miss' && s.amp === a0, '差太多（在前面）：不加');
ok(swingPump(s, R) === 'miss', '按錯的那一輪還可以再按');
swingStep(s, 0.9 - 0.05, R);
ok(swingPump(s, R) === 'great', '等到黃圈再按：剛剛好');
// 一直按對：越盪越高，最多 80 度
s = swingStart(R);
let rounds = 0;
for (let i = 0; i < 40; i++) { at(s, 0.02); swingPump(s, R); rounds++; if (s.amp >= S.max) break; }
ok(s.amp === S.max && rounds < 20, '一直按對：' + rounds + ' 輪就到 80 度');
ok(s.top === heightOf(S.max, S.rope), '最高到過幾公分：' + s.top);
// 跑一段時間：每一格 1/60 秒、每輪都在黃圈裡按
s = swingStart(R);
let presses = 0;
for (let i = 0; i < 60 * 40; i++) {
  swingStep(s, 1 / 60, R);
  if (Math.abs(toBackPeak(s, R)) < 0.02 && swingPump(s, R) === 'great') presses++;
}
ok(presses >= 14 && s.amp > 60, '照節奏按 40 秒：按對 ' + presses + ' 次、盪到 ' + Math.round(s.amp) + ' 度');

// ---- 溜索 ----
ok(near(zipSeconds(25.2, 4.2, R), 2), '25.2 公尺、走路每秒 4.2 公尺：溜 2 秒（走路要 6 秒）');
ok(zipSeconds(0, 4.2, R) === 0.5, '很短也至少 0.5 秒');

// ---- 紀錄 ----
const p1 = playRecord({ id: 'p1', at: 1000, type: 'swing' });
ok(p1.kind === 'place' && p1.key === 'play-swing' && p1.coins === 0 && Object.keys(p1.gems).length === 0, '第一次玩：擺放、play-swing、不花錢');
ok(playRecord({ id: 'x', at: 1, type: 'boat' }) === null, '沒有這種設施：不記');
ok(!!cleanBuild(p1), '建設本收得下');
const b1 = bestRecord({ id: 'b1', at: 2000, cm: 123.4 });
ok(b1.key === 'best-swing-123' && b1.kind === 'place', '最高紀錄：best-swing-123');
ok(bestRecord({ id: 'b', at: 1, cm: 0 }) === null, '0 公分不記');
ok(PLAY_TYPES.join() === 'swing,slide,zipline', '三種設施');
const list = [
  p1,
  playRecord({ id: 'p2', at: 3000, type: 'swing' }), // 另一台裝置也記了：只算第一筆
  b1,
  bestRecord({ id: 'b2', at: 4000, cm: 150 }),
  bestRecord({ id: 'b3', at: 5000, cm: 90 }),
  playRecord({ id: 'p3', at: 6000, type: 'zipline' }),
];
const eff = effectiveBuilds(list);
ok(eff.filter((b) => b.key === 'play-swing').length === 1, '同一種第一次玩只留一筆');
const pl = playsOf(eff);
ok(pl.best === 150, '最高紀錄 = 最大的那一筆（150）');
ok(pl.first.swing === 1000 && pl.first.zipline === 6000 && !('slide' in pl.first), '玩過盪鞦韆、溜索，還沒玩溜滑梯');
ok(firstPlayType(p1) === 'swing' && firstPlayType(b1) === '' && firstPlayType({ kind: 'craft', key: 'play-swing' }) === '', '哪一筆是第一次玩');
// 不會被當成調整位置、不扣材料、不算錢
ok(list.every((b) => parsePlace(b) === null), '不是調整位置的紀錄');
const lay = layoutOf(eff);
ok(Object.keys(lay.originals).length === 0 && lay.crafts.length === 0, '建築擺放不受影響');
const m = materialsOf([{ id: 'h', at: 1, kind: 'harvest', key: 'harvest-1', coins: 0, gems: { wood: 30, stone: 10 } }, ...list]);
ok(m.wood === 30 && m.stone === 10, '木材石材不變');
ok(NOT_MONEY.has('place'), '不算歐巴幣和寶石');

// ---- 日記 ----
const ms = milestones({ builds: list, text: text.calendar, crafts: { swing: '盪鞦韆', slide: '溜滑梯', zipline: '溜索' }, timeZone: 'Asia/Taipei' });
const plays = ms.filter((x) => x.id.startsWith('play-'));
ok(plays.length === 2, '日記：第一次玩兩種（' + plays.map((x) => x.line).join('、') + '）');
ok(plays[0].line === '1/1 第一次玩盪鞦韆！' && plays[0].title === '第一次玩盪鞦韆！' && plays[0].art === 'craft', '「1/1 第一次玩盪鞦韆！」');
ok(!ms.some((x) => x.id.startsWith('best-')), '最高紀錄不寫日記');

// ---- 文字 ----
const T = text.toys;
ok(['playSwingHint', 'playPump', 'playOff', 'playHeight', 'playBest', 'playGreat', 'playEarly', 'playLate', 'playMiss', 'playNewBest', 'playAgain', 'playStop', 'playDogs', 'playZipDone'].every((k) => T[k]), '盪鞦韆、溜滑梯、溜索的文字');
ok(T.playNewBest.includes('{cm}') && T.playZipDone.includes('{to}') && T.playDogs.includes('{names}'), '文字裡的空格');
ok(!('playSoon' in T), '「下一次就做好囉」拿掉了');
ok(typeof T.playWave === 'string' && T.playWave.length > 0, '溜滑梯揮手的字');

// 溜索的鏡頭和動作（2026-12-12 家長試玩意見）
{
  const Zr = playRules({}).zipline;
  ok(Zr.closeSec === 1.5 && Zr.closeAt === 0.4 && Zr.close.distance === 2.6 && Zr.close.lookHeight === 1.7, '溜索：溜到一半拉近 1.5 秒、看臉的高度');
  ok(Zr.closeMeters === 2 && playRules({ zipline: { closeMeters: 99 } }).zipline.closeMeters === 2 && playRules({ zipline: { closeMeters: 3.5 } }).zipline.closeMeters === 3.5 && playRules({ zipline: { closeMeters: 'x' } }).zipline.closeMeters === 2, '溜索：揮手這段只溜 2 公尺（亂填、太大都用預設）');
  ok(Zr.closeSide === 0.4 && playRules({ zipline: { closeSide: 5 } }).zipline.closeSide === 0.4, '溜索：揮手時身體往旁邊移 0.4 公尺，橫桿不穿過臉');
  ok(Zr.camBack.distance > 0 && Zr.camFront.distance > 0 && Zr.pan > 0, '溜索：爬樓梯、上高台的特寫（和溜滑梯一樣）');
  ok(Zr.jump > 0 && Zr.jumpSec > 0 && Zr.arriveMin > 0, '溜索：抵達對面馬力歐跳');
  const Zb = playRules({ zipline: { closeSec: -1, closeAt: 5, arrive: 'x' } }).zipline;
  ok(Zb.closeSec === 1.5 && Zb.closeAt === 0.4 && Zb.arrive.distance === 5.5, '溜索鏡頭亂填用預設');
  ok(typeof T.playZipWave === 'string' && T.playZipWave && typeof T.playZipJump === 'string' && T.playZipJump, '溜索揮手、跳起來的字');
}

console.log(`playground: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
