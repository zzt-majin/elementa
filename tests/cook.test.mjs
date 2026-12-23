// tests/cook.test.mjs：小木屋的廚房煎蛋（engine/cook.js、config/home.json 的 fun.cook，2026-12-23 家長 ok）
import { readFileSync } from 'node:fs';
import { kitchenGeo, cookRules, cookAt, camOf, COOK_STEPS, COOK_DEFAULTS, ARM, armTo, toMe, fromMe, frontSkirt, DISH, MOUTH } from '../engine/cook.js';
import { funSpots, FUN_FURN } from '../engine/home-fun.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const H = json('config/home.json');
const T = json('config/text.json').home.fun;
const R = cookRules(H.fun.cook);
const size = { w: H.furniture.kitchen.w, d: H.furniture.kitchen.h };
const G = kitchenGeo(size);

// 設定、文字
ok(COOK_STEPS.join() === 'open,take,carry,crack,fry,plate,turn,eat,yum', '照家長說的順序：冰箱拿蛋、打蛋、煎蛋、放盤子、吃、開心特寫');
ok(COOK_STEPS.every((s) => T.cook[s] && H.fun.cook.cams[camOf(s)]) && H.fun.cook.cams.all && T.cookCams.length === 2, '每一步都有文字和鏡頭');
ok(['cookHint', 'cookHintTouch', 'cookStop', 'cookStopTouch', 'cookBlocked', 'cookDone'].every((k) => T[k]) && T.door.kitchen, '按鈕、提示');
ok(Object.keys(COOK_DEFAULTS).every((k) => R[k] === H.fun.cook[k]) && cookRules({ fry: 'x', bites: 99 }).fry === 5 && cookRules(null).bites === 4, '亂填就用預設');

// 廚房的東西都在櫃子上、不會疊在一起
ok(G.stove.x + 0.21 < G.cx + G.cw / 2 && G.plate.x + 0.18 < G.stove.x - 0.21 && G.plate.x - 0.18 > G.pot.x + 0.12, '鍋子、盤子、湯鍋排得下');
ok(G.fridge.x + G.fridge.w / 2 <= size.w / 2 && G.egg.x > G.fridge.x - G.fridge.w / 2 + 0.05 && G.egg.z < G.front, '蛋在冰箱裡面');
ok(Object.values(G.stand).every(([, z]) => z > G.front + 0.2), '小公主站在櫃子前面');
const tip = [G.fridge.hinge - Math.cos(0.8) * G.fridge.w, G.front + Math.sin(0.8) * G.fridge.w];
ok(Math.hypot(tip[0] - G.stand.open[0], tip[1] - G.stand.open[1]) > 0.5, '開冰箱時門不會打到小公主');
ok(funSpots(size, FUN_FURN.kitchen).length === 4 && funSpots(size, FUN_FURN.kitchen).every(([, z]) => z > size.d / 2), '只能從廚房正面按');

// 手臂：照算出來的角度真的會到那裡
const rotX = (a, v) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const rotQ = ([x, y, z, w], v) => { const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
const handAt = (side, r) => { const f = rotX(r.elbow, [0, -ARM.fore, 0]); const p = rotQ(r.q, [f[0], f[1] - ARM.upper, f[2]]); return [p[0] + side * ARM.x, p[1] + ARM.y, p[2]]; };
const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
for (const side of [-1, 1]) for (const p of [[side * 0.1, 1.1, 0.3], [side * 0.4, 1.3, 0.2], [0, 1.5, 0.3], [side * 0.2, 1.0, 0.2]]) {
  const r = armTo(side, p);
  ok(far(handAt(side, r), p) < 1e-6 && r.elbow <= 0, '手伸到想去的地方，手肘往前彎');
}
ok(far(handAt(1, armTo(1, [0.2, 1.3, 3])), [0.215, 1.3, 0.4428]) < 0.02, '太遠：伸直指著那裡');
const me0 = { x: 0.7, z: 0.5, f: 2.1 };
ok(far(toMe(me0, fromMe(me0, [0.1, 1, 0.3])), [0.1, 1, 0.3]) < 1e-9, '座標換過去再換回來');

// 每一步：手構得到、東西不會突然跳走
const place = { open: G.stand.open, take: G.stand.take, eat: G.stand.eat, yum: G.stand.eat };
const secs = { ...R, eat: R.bites * R.bite };
for (const step of COOK_STEPS) {
  if (step === 'carry' || step === 'turn') continue; // 邊走邊拿著，手跟著身體
  const [x, z] = place[step] || G.stand.stove;
  const f = step === 'open' ? Math.atan2(G.fridge.handle - x, G.front - z) : step === 'eat' || step === 'yum' ? 0 : Math.PI;
  const me = { x, z, f };
  let prev = null;
  const n = Math.round(secs[step] * 60);
  for (let i = 0; i <= n; i++) {
    const s = cookAt(step, i / n, i / 60, G, me, R);
    for (const [side, h] of [[-1, s.left], [1, s.right]]) if (h) {
      const m = toMe(me, h);
      const len = Math.hypot(m[0] - side * ARM.x, m[1] - ARM.y, m[2]);
      if (process.env.V && len > 0.5) console.log(step, (i / n).toFixed(2), side, len.toFixed(2));
      ok(process.env.V || len < 0.56, step + '：手構得到（差一點點沒關係）');
      ok(m[2] > 0.05, step + '：手在身體前面');
    }
    if (prev) for (const k of ['left', 'right', 'egg', 'fried', 'tip']) if (s[k] && prev[k]) ok(far(s[k], prev[k]) < 0.075, step + '：' + k + ' 不會突然跳一下');
    prev = s;
  }
}
const at = (step, k, t = 0) => cookAt(step, k, t, G, { x: G.stand.stove[0], z: G.stand.stove[1], f: Math.PI }, R);
ok(!at('open', 1).took && at('open', 1).door === 1 && at('take', 0.9).took && at('take', 0.9).egg && at('carry', 1).door === 0, '打開冰箱、拿走一顆、關起來');
ok(at('crack', 0.1).egg && at('crack', 0.6).shell > 0.9 && at('crack', 0.95).shell === null && at('crack', 1).fried, '蛋殼打開、蛋掉進鍋子');
ok(at('crack', 1).white <= at('fry', 0).white + 1e-9 && at('fry', 0.5).white === 1 && Math.abs(at('fry', 0.8).flip - Math.PI * 2) < 1e-9, '蛋白慢慢煎好、翻一次面');
ok(far(at('plate', 1).fried, [G.plate.x, G.top + 0.03, G.plate.z]) < 1e-9, '放到盤子裡');
const eat = Array.from({ length: 100 }, (_, i) => cookAt('eat', i / 100, 0, G, { x: 0, z: 0, f: 0 }, R));
ok(eat[0].eaten === 0 && eat[99].eaten === R.bites && eat.every((s, i) => !i || s.eaten >= eat[i - 1].eaten), '一口一口吃完');
ok(Math.min(...eat.map((s) => far(s.tip, MOUTH))) < 0.01 && Math.min(...eat.map((s) => far(s.tip, DISH))) < 0.08, '叉子從盤子送到嘴巴');

// 裙子前面收起來，不會插進櫃子
for (let z = -0.6; z < 0.7; z += 0.05) ok(frontSkirt(z) <= z && frontSkirt(z) < 0.2 + 1e-9 && frontSkirt(z + 0.05) > frontSkirt(z), '裙子不會插進櫃子');

console.log(`cook: ${pass} 項通過`);
