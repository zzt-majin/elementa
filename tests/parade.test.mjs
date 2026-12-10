// tests/parade.test.mjs：蘇打餅乾排隊（engine/parade.js）＋販賣機設定裡的蘇打餅乾
import { readFileSync } from 'node:fs';
import { paradeRules, paradeOrder, createTrail, paradeDist } from '../engine/parade.js';
import { vendingRules, drinkRecord, activeDrink, drinkState, walkTimes } from '../engine/vending.js';

let pass = 0;
const fail = [];
const ok = (c, m) => (c ? pass++ : fail.push(m));
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const toys = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));

// ---- 規則 ----
const R = paradeRules(toys.vending.parade);
ok(R.first > 0 && R.gap > 0 && R.step > 0, 'config 有排隊的數字');
ok(paradeRules({ gap: -1 }).gap === 1.1 && paradeRules(null).first === 1.3, '不合理的數字用預設');
ok(paradeDist(0, R) === R.first && near(paradeDist(2, R), R.first + 2 * R.gap), '第幾隻離多遠');

// ---- 隨機順序 ----
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const o1 = paradeOrder(ids, 12345);
ok(o1.length === 6 && [...o1].sort().join() === ids.join(), '每隻都在、不重複');
ok(o1.join() === paradeOrder(ids, 12345).join(), '同一個種子順序一樣（重新整理也一樣）');
const seen = new Set();
for (let s = 1; s <= 30; s++) seen.add(paradeOrder(ids, s * 7919).join());
ok(seen.size > 10, '不同種子順序不一樣（真的有隨機）');
ok(ids.join() === 'a,b,c,d,e,f', '不會改到原本的陣列');
ok(paradeOrder([], 1).length === 0 && paradeOrder(null, 1).length === 0, '沒有寵物');

// ---- 走過的路 ----
{
  const tr = createTrail(R, 30);
  ok(tr.behind(1) === null, '還沒開始記：null');
  tr.reset(0, 0, 0); // 面向 +z
  const b = tr.behind(2);
  ok(near(b.x, 0) && near(b.z, -2), '一開始：排在她正後方');
  ok(near(b.heading, 0), '一開始：面向她');
  // 往 +z 走 5 公尺
  for (let z = 0.1; z <= 5.0001; z += 0.1) tr.push(0, z, 0);
  const c = tr.behind(1.5);
  ok(near(c.x, 0, 1e-6) && near(c.z, 3.5, 0.11), '直走：沿著路往回量');
  // 右轉往 +x 走 3 公尺
  for (let x = 0.1; x <= 3.0001; x += 0.1) tr.push(x, 5, Math.PI / 2);
  const d1 = tr.behind(1);
  ok(near(d1.z, 5, 1e-6) && near(d1.x, 2, 0.11), '轉彎後：前面的寵物在橫的那段');
  ok(near(d1.heading, Math.PI / 2, 1e-6), '橫的那段面向 +x');
  const d2 = tr.behind(4);
  ok(near(d2.x, 0, 1e-6) && near(d2.z, 4, 0.11), '後面的寵物還在直的那段（像小火車，不抄近路）');
  const d3 = tr.behind(12);
  ok(near(d3.x, 0, 1e-6) && near(d3.z, -4, 0.11), '路不夠長：從起點往後直直延伸');
  // 站著不動：位置不變
  tr.push(3, 5, Math.PI / 2);
  ok(near(tr.behind(1).x, d1.x, 0.11), '小公主停下來：隊伍位置不變');
  // 跳太遠（溜索）：重新開始
  ok(tr.push(30, 5, Math.PI / 2) === true, '一下子跳很遠：路重新開始');
  const e = tr.behind(2);
  ok(near(e.x, 28) && near(e.z, 5), '重新開始：排在她正後方');
}
{
  // 最多記多長
  const tr = createTrail(R, 10);
  tr.reset(0, 0, 0);
  for (let z = 0.1; z <= 50; z += 0.1) tr.push(0, z, 0);
  ok(tr.length < 80, '舊的點會丟掉，不會一直變多');
  const f = tr.behind(15);
  ok(near(f.x, 0, 1e-6) && near(f.z, 35, 0.3), '丟掉以後，照原本的方向延伸');
}

// ---- 販賣機的蘇打餅乾 ----
const V = vendingRules(toys.vending);
const c = V.drinks.find((d) => d.code === 'c');
ok(c && c.name === '蘇打餅乾' && c.effect === 'parade', '販賣機有蘇打餅乾');
ok(V.drinks.length === 4 && V.drinkCoins === 30 && V.minutes === 20, '價錢一樣 30、效果 20 分鐘');
const builds = [{ id: 'v1', at: 1000, kind: 'item', key: 'item-vending', coins: 100, gems: { english: 100 } }];
const t0 = Date.UTC(2026, 11, 10, 2, 0, 0);
const rec = drinkRecord({ id: 'd1', at: t0, code: 'c', rules: V });
ok(rec && rec.key.startsWith('drink-c-') && rec.coins === 30, '買蘇打餅乾的紀錄');
const all = builds.concat([rec]);
const act = activeDrink(all, t0 + 19 * 60000, V);
ok(act && act.drink.effect === 'parade', '19 分鐘時還在排隊');
ok(!activeDrink(all, t0 + 20 * 60000 + 1, V), '20 分鐘後結束');
ok(walkTimes(act) === 1, '蘇打餅乾不會讓小公主走路變快');
ok(drinkState({ kid: 'a', coins: 999, builds: all, now: t0 + 60000, rules: V }).state === 'busy', '吃了蘇打餅乾，20 分鐘內不能再買飲料（一次一種）');
ok(V.parade && V.parade.gap === R.gap, 'vendingRules 帶出排隊的數字');

// ---- 文字 ----
const VT = text.vending;
ok(VT.effectParade && VT.blurbParade && VT.paradeBell && VT.paradeBell.includes('鈴'), '排隊的文字');

console.log(`parade: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
