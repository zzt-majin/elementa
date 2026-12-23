// tests/reading.test.mjs：坐在小木屋的書桌看書（engine/reading.js、config/home.json 的 reading，2026-12-23）
import { readFileSync } from 'node:fs';
import { readRules, readStart, readStep, readPose, nodOf, wallDist, camWide, camYaw, wallsHid, readSpots, DESK_GEO, LAP, lapTop, lapX, lapY } from '../engine/reading.js';
import { SEAT_UP } from '../engine/headroom.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const R = readRules(json('config/home.json').reading);
const T = json('config/text.json').home.read;

ok(R.page.join() === '3,7' && R.cams.length === 3 && R.cams.filter((c) => c.page).length === 1, '3～7 秒翻一頁、3 種鏡頭');
ok(['door', 'hint', 'hintTouch', 'stand', 'standTouch', 'cam', 'camTouch', 'start', 'status'].every((k) => T[k]) && T.camNames.length === R.cams.length, '文字都有，每個鏡頭有名字');
const D = readRules({ page: [9, 1], turn: 'x', cams: [] });
ok(D.page.join() === '3,7' && D.turn === 0.9 && D.cams.length === 1 && readRules(null).nod.length === 2, '亂填就用預設');

// 翻頁：看 10 分鐘
let seed = 5;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const s = readStart(R, rand);
const gaps = [];
let last = 0, back = 0, nods = 0;
for (let t = 0; t < 600; t += 0.05) {
  const p0 = s.page;
  const r = readStep(s, 0.05, R);
  if (r === 'flip') { gaps.push(t - last); if (s.flip.dir < 0) back++; }
  if (r === 'done') { last = t; ok(Math.abs(s.page - p0) === 1, '一次翻一頁'); }
  if (s.page < 1) ok(false, '不會翻到第 0 頁');
  if (nodOf(s) > 0.5) nods++;
}
ok(gaps.length > 80 && Math.min(...gaps) >= 2.9 && Math.max(...gaps) <= 7.2, '每隔 3～7 秒翻一頁');
ok(new Set(gaps.map((g) => g.toFixed(1))).size > 15, '每次隔多久不一樣');
ok(back > 3 && back < gaps.length / 2, '有時候往回翻，大部分往後翻');
ok(nods > 10, '會點點頭');
const f = readStart(R, () => 0);
f.wait = 0;
readStep(f, 0.01, R);
ok(f.flip.dir === 1, '第 1 頁不會往回翻');

// 姿勢、椅子
const q = readPose(readStart(R), 1);
ok(q.leg < -1.2 && q.knee > 1.2 && q.armLX < 0 && q.elbowX < 0 && q.headX > 0.2, '坐著、雙手在前面拿書、低頭看');
ok(DESK_GEO.seat === SEAT_UP, '椅子高度和坐姿一樣');
ok(DESK_GEO.top - 0.07 > DESK_GEO.seat + 0.15, '桌子下面放得下腿');
ok(DESK_GEO.book.y > DESK_GEO.top, '書拿在桌面上面');

// 鏡頭
const half = { w: 6, h: 6 };
ok(wallDist({ x: 0, z: 0 }, 0, half) === 6 && Math.abs(wallDist({ x: 0, z: -4.6 }, Math.PI, half) - 1.4) < 1e-9, '離牆多遠');
ok(Math.sin(camYaw({ x: 5, z: 0 }, Math.PI, { turn: 90 }, half)) < 0 && Math.sin(camYaw({ x: -5, z: 0 }, Math.PI, { turn: 90 }, half)) > 0, '一邊是牆：從另一邊看');
const wh = wallsHid({ x: 0, z: -4.6 }, Math.PI, 2.5, half);
ok(wh.n && !wh.s && !wh.e && !wh.w, '書桌靠北牆、從正面看：北牆藏起來');
ok(Object.values(wallsHid({ x: 0, z: 0 }, 1, 3, half)).every((v) => !v), '房間中間：牆都在');
ok(camWide(1.6) === 1 && camWide(0.46) === 2 && camWide(0) === 1, '手機直著拿：鏡頭拉遠');
ok(readSpots({ w: 2, d: 2 }).every(([x, z]) => Math.abs(x) > 1 || Math.abs(z) > 1), '按「看書」的地方在書桌外面');

// 裙子從桌子底下過去（2026-12-23 家長：裙子穿透桌子）
const under = DESK_GEO.top - 0.075; // 桌面的底面
const cabinet = 0.92 - 0.46; // 抽屜櫃離中間多遠（world/furniture.js）
for (let f = -0.6; f < 1; f += 0.05) for (let y = 0; y < 1.3; y += 0.05) for (let x = -0.8; x <= 0.8; x += 0.1) {
  if (f >= LAP.front) ok(lapY(f, y) < under && Math.abs(lapX(f, x)) < cabinet, '桌邊往裡：裙子在桌面底下、抽屜櫃旁邊');
  ok(lapY(f, y) <= y + 1e-9 && lapY(f, y + 0.05) > lapY(f, y) && lapY(f, y) <= lapTop(f), '只會往下壓，裡外兩層不會對調');
}
ok(lapY(0, 0.8) === 0.8 && lapX(0, 0.3) === 0.3, '腰和旁邊不動');

console.log(`reading: ${pass} 項通過`);
