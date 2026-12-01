// 用 Node 跑：node tests/pet-walk.test.mjs
// 狗狗自己亂跑：只在自己的島和蓋好的橋上、會過橋、不會跑到公路上；肚子餓時不動。
import { createWalker, groundAt } from '../avatar/walk.js';
import { createPetBrain, pickSpot } from '../avatar/pet-walk.js';
import { createPetMotionState, stepPetPose, isPetBlinking, PET_POSE_DEFAULTS } from '../avatar/pet-pose.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
// 亂數固定，每次跑都一樣
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// 數學島（0,0）半徑 24、國語島（60,0）半徑 18，中間一座橋；公路在南邊（不放進狗狗的地）
const home = { type: 'circle', cx: 0, cz: 0, r: 24, grassR: 21, slopeR: 22.5, sandTop: 0.6, island: 'math' };
const other = { type: 'circle', cx: 60, cz: 0, r: 18, grassR: 15, slopeR: 16.5, sandTop: 0.6, island: 'chinese' };
const bridge = { type: 'strip', ax: 22, az: 0, bx: 44, bz: 0, half: 1.2 };
const area = { grounds: [home, other, bridge], obstacles: [{ x: 0, z: -3, r: 2 }] };
const onLand = (p) => Math.hypot(p.x, p.z) <= 24.01 || Math.hypot(p.x - 60, p.z) <= 18.01 || (p.x >= 21.9 && p.x <= 44.1 && Math.abs(p.z) <= 1.21);

let bad = null;
for (let i = 0; i < 200 && !bad; i++) {
  const p = pickSpot(area, { x: rand() * 20 - 10, z: rand() * 20 - 10 }, { rand });
  if (!onLand(p)) bad = p;
}
ok(!bad, '挑的地方都在地上' + (bad ? '：' + JSON.stringify(bad) : ''));
ok(onLand(pickSpot({ grounds: [home] }, { x: 200, z: 200 }, { rand })), '離很遠也會挑回島上');

const w = createWalker({ x: 0, z: 10 }, { speed: 2.6, body: 0.28 });
const brain = createPetBrain(w, { rest: [0.5, 1.5], range: 14, hop: 0.3, rand });
let visited = false;
let offLand = 0;
let south = 0;
for (let t = 0; t < 600; t += 0.05) {
  brain.update(0.05, area, false);
  if (!onLand(w)) offLand++;
  if (groundAt(w, area)?.island === 'chinese') visited = true;
  if (w.z > 25) south++;
}
ok(offLand === 0, '一直在地上（跑出去 ' + offLand + ' 次）');
ok(visited, '會自己過橋到別的島');
ok(south === 0, '不會跑到南邊的公路上');

// 肚子餓：停下來不動
const h = createWalker({ x: 0, z: 10 }, { speed: 2.6, body: 0.28 });
const hb = createPetBrain(h, { rest: [0.1, 0.2], rand });
for (let t = 0; t < 2; t += 0.05) hb.update(0.05, area, false); // 先讓牠開始跑
for (let t = 0; t < 0.3; t += 0.05) hb.update(0.05, area, true);
const at = { x: h.x, z: h.z };
for (let t = 0; t < 10; t += 0.05) hb.update(0.05, area, true);
ok(Math.hypot(h.x - at.x, h.z - at.z) < 1e-6 && !h.target, '肚子餓時坐著不動');
for (let t = 0; t < 10; t += 0.05) hb.update(0.05, area, false);
ok(Math.hypot(h.x - at.x, h.z - at.z) > 0.5, '吃飽（錢變回正的）又會跑');
ok(brain.update(0.05, null, false).resting === true, '還沒有地也不會壞');

// 2026-11-29：寵物不會穿過小公主（main.js 把小公主當成會動的擋路圓放進寵物的 area）
{
  const princess = { x: 5, z: 5, r: 0.35 };
  const body = 0.5; // 拉不拉多
  const dog = createWalker({ x: 1, z: 5 }, { speed: 3, body });
  const withP = () => ({ ...area, obstacles: [...area.obstacles, { x: princess.x, z: princess.z, r: princess.r }] });
  dog.goTo({ x: 9, z: 5 }, withP()); // 目的地在小公主的另一邊
  let closest = 99;
  for (let i = 0; i < 200; i++) { dog.update(0.03, null, withP()); closest = Math.min(closest, Math.hypot(dog.x - princess.x, dog.z - princess.z)); }
  ok(closest >= princess.r + body - 1e-6, '跑過小公主旁邊不會穿過去（最近 ' + closest.toFixed(2) + '）');
  // 小公主走過來：停著的寵物被推開
  const sit = createWalker({ x: 5, z: 8 }, { speed: 3, body: 0.25 });
  princess.z = 7.9;
  sit.update(0.03, null, withP());
  ok(Math.hypot(sit.x - princess.x, sit.z - princess.z) >= princess.r + 0.25 - 1e-6, '小公主走過來，坐著的寵物會讓開');
  // 正面直直撞到小公主：會往旁邊繞過去（sidestep）
  const head = createWalker({ x: 5, z: 2 }, { speed: 3, body: 0.5, sidestep: true });
  princess.z = 5;
  head.goTo({ x: 5, z: 9 }, withP());
  for (let i = 0; i < 200 && head.target; i++) head.update(0.03, null, withP());
  ok(Math.hypot(head.x - 5, head.z - 9) < 0.3, '正面撞到小公主也會繞過去，走到另一邊（' + head.x.toFixed(2) + ', ' + head.z.toFixed(2) + '）');
  // 跑得快的寵物（boost）
  const fast = createWalker({ x: 0, z: 10 }, { speed: 2, body: 0.25 });
  fast.boost = 1.5;
  fast.goTo({ x: 10, z: 10 }, area);
  fast.update(1, null, area);
  ok(Math.abs(fast.x - 3) < 0.05, '暫時跑快 1.5 倍：一秒 3 公尺');
}

// ---------- 寵物不會把頭插進建築（2026-12-01）：離建築留 reach，離小公主、別的寵物只留 body ----------
{
  const area = { grounds: [{ type: 'circle', cx: 0, cz: 0, r: 30 }], obstacles: [{ x: 0, z: 0, r: 1.3, kind: 'house' }] };
  const dog = createWalker({ x: 0, z: 6 }, { speed: 3, body: 0.28, reach: 0.6 });
  dog.goTo({ x: 0, z: 0 }, area);
  for (let i = 0; i < 200; i++) dog.update(1 / 60, null, area);
  ok(Math.hypot(dog.x, dog.z) >= 1.3 + 0.6 - 1e-6, '走向房子：停在頭碰不到的地方（' + Math.hypot(dog.x, dog.z).toFixed(2) + '）');
  // 從房子旁邊斜斜經過：一直留 0.6
  const side = createWalker({ x: -6, z: 1.2 }, { speed: 3, body: 0.28, reach: 0.6, sidestep: true });
  side.goTo({ x: 6, z: 1.2 }, area);
  let closest = 99;
  for (let i = 0; i < 400; i++) { side.update(1 / 60, null, area); closest = Math.min(closest, Math.hypot(side.x, side.z)); }
  ok(closest >= 1.9 - 1e-6, '經過房子旁邊：最近 ' + closest.toFixed(2));
  const soft = { grounds: area.grounds, obstacles: [{ x: 0, z: 0, r: 0.35, soft: true }] };
  const near = createWalker({ x: 0, z: 3 }, { speed: 3, body: 0.28, reach: 0.6 });
  near.goTo({ x: 0, z: 0 }, soft);
  for (let i = 0; i < 200; i++) near.update(1 / 60, null, soft);
  ok(Math.abs(Math.hypot(near.x, near.z) - 0.63) < 0.02, '小公主旁邊：照身體的圓，可以靠近坐著（' + Math.hypot(near.x, near.z).toFixed(2) + '）');
  // 沒給 reach（小公主）：和以前一樣
  const girl = createWalker({ x: 0, z: 6 }, { speed: 3, body: 0.35 });
  girl.goTo({ x: 0, z: 0 }, area);
  for (let i = 0; i < 200; i++) girl.update(1 / 60, null, area);
  ok(Math.abs(Math.hypot(girl.x, girl.z) - 1.65) < 0.02, '小公主照舊留 body：' + Math.hypot(girl.x, girl.z).toFixed(2));
}

// ---------- 肚子餓整隻趴地不動、吃飽站起來、眨眼（2026-12-01） ----------
{
  const st = createPetMotionState();
  // 開心跑步：四肢擺動、尾巴搖晃、舌頭露出來、不掉淚
  const pRun = stepPetPose(st, 0.1, 3.0, false);
  ok(pRun.lie === 0 && pRun.bodyY >= -0.02 && pRun.showTongue && !pRun.showTears, '開心跑步保持站立、吐舌不掉淚');

  // 進入肚子餓：多格之後整隻趴低貼地、前腳前伸、後腳後收、下巴靠爪、垂耳、收舌掉淚、尾巴不動
  let pLie = null;
  for (let i = 0; i < 40; i++) pLie = stepPetPose(st, 0.05, 0, true);
  ok(pLie.lie > 0.98, '肚子餓時平順進入趴地狀態（lie=' + pLie.lie.toFixed(2) + '）');
  ok(pLie.bodyY < -0.20, '肚子餓時身體降到貼地（bodyY=' + pLie.bodyY.toFixed(2) + '）');
  ok(pLie.legFLX < -1.3 && pLie.legFRX < -1.3, '肚子餓時前腳往前平伸貼地');
  ok(pLie.legBLX > 1.3 && pLie.legBRX > 1.3, '肚子餓時後腳往後平收貼地');
  ok(pLie.headDropY < -0.14 && pLie.earDroop > 0.4, '肚子餓時頭靠前爪、耳朵垂下');
  ok(!pLie.showTongue && pLie.showTears && Math.abs(pLie.tailZ) < 0.02, '肚子餓時收起舌頭、掉眼淚、尾巴不動');

  // 吃飽（歐巴幣變回正的）：平順站回四肢站立
  let pUp = null;
  for (let i = 0; i < 40; i++) pUp = stepPetPose(st, 0.05, 0, false);
  ok(pUp.lie < 0.02 && pUp.bodyY > -0.02 && Math.abs(pUp.legFLX) < 0.05, '吃飽後平順站起來');

  // 自動眨眼：開心時在週期末段眨眼，肚子餓時不眨眼
  ok(!isPetBlinking(1.0, false) && isPetBlinking(PET_POSE_DEFAULTS.blinkPeriod - 0.05, false), '開心時定時眨眼');
  ok(!isPetBlinking(PET_POSE_DEFAULTS.blinkPeriod - 0.05, true), '肚子餓時改掉眼淚不眨眼');
}

console.log(`pet-walk: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
