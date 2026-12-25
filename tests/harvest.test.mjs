// 用 Node 跑：node tests/harvest.test.mjs
// 第 2～4 座橋的寶箱（斧頭、鏟子、魔杖）、砍樹撿石頭、木材石材、樹和石頭長回來（engine/harvest.js、engine/toys.js）。
import { readFileSync } from 'node:fs';
import { toyRules, chestStates, itemRecord, ownedItems } from '../engine/toys.js';
import { harvestRules, harvestRecord, harvestFull, materialsOf, toolsReady, wandReadyAt, cleanBag, addToBag, bagDue, cleanNature, cutOne, tickNature, isActive, stoneSpots, pickTapHarvest, NOT_MONEY } from '../engine/harvest.js';
import { createToolSfx, SFX_TYPES } from '../world/sfx.js';
import { effectiveBuilds, cleanBuild } from '../engine/build.js';
import { milestones } from '../engine/diary.js';
import { computeWallet, economyRules } from '../engine/economy.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

const raw = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const R = toyRules(raw);
const H = harvestRules(raw.harvest);

// ---- 寶箱：第 n 座橋第 n 個 ----
ok(R.chests.map((c) => c.item + c.bridge).join() === 'frisbee1,axe2,shovel3,wand4', '飛盤、斧頭、鏟子、魔杖照第 1～4 座橋');
ok(['axe', 'shovel', 'wand'].every((c) => R.items.some((i) => i.code === c && i.name && i.blurb)), '三樣工具都有名字和說明');
ok(!R.items.find((i) => i.code === 'axe').price, '斧頭不在商店賣');
const br = (i, key) => ({ id: 'b' + i, at: 1000 * i, kind: 'bridge', key, coins: 120, gems: {} });
const b1 = br(1, 'math-english'), b2 = br(2, 'math-chinese'), b3 = br(3, 'math-science'), b4 = br(4, 'math-social');
ok(chestStates([], R).length === 0, '沒蓋橋：沒有寶箱');
ok(chestStates([b1], R).map((c) => c.item).join() === 'frisbee', '一座橋：只有飛盤');
let cs = chestStates([b1, b2, b3], R);
ok(cs.map((c) => c.item).join() === 'frisbee,axe,shovel', '已經蓋了三座橋：三個寶箱同時出現');
ok(cs[1].bridge.key === 'math-chinese' && cs[2].bridge.key === 'math-science', '照蓋的順序：第 2 座橋另一頭是斧頭');
const take = (code, at) => itemRecord({ id: 'i-' + code, at, code });
cs = chestStates([b1, b2, b3, b4, take('frisbee', 5000), take('shovel', 6000)], R);
ok(cs.map((c) => c.item).join() === 'axe,wand', '收下的寶箱不見，其它還在');
ok(chestStates([{ ...b2, at: 1 }, b1], R)[0].bridge.key === 'math-chinese', '照時間排：先蓋的是第 1 座');
const R0 = toyRules({ ...raw, chests: undefined });
ok(R0.chests.length === 1 && R0.chests[0].item === 'frisbee', '沒寫 chests：只有原本的飛盤寶箱');

// ---- 三樣工具都拿到 ----
const all = [b1, b2, b3, b4, take('frisbee', 5000), take('axe', 7000), take('shovel', 6000), take('wand', 9000)];
ok(toolsReady(ownedItems(all)) && !toolsReady(ownedItems(all.slice(0, 7))), '斧頭、鏟子、魔杖都有才算');
ok(wandReadyAt(effectiveBuilds(all)).at === 9000 && wandReadyAt(effectiveBuilds(all.slice(0, 7))) === null, '拿到最後一樣的時間');
const ms = milestones({ builds: all, text: text.calendar, items: { axe: '斧頭', shovel: '鏟子', wand: '魔杖', frisbee: '飛盤' } });
const wm = ms.find((m) => m.id === 'wand-ready');
ok(wm && wm.title === '你現在可以用魔杖蓋建築了！' && /拿到魔杖，可以蓋建築了！/.test(wm.line), '日記和祝賀：你現在可以用魔杖蓋建築了！');
ok(ms.some((m) => m.id === 'item-axe' && /拿到斧頭/.test(m.line)), '打開寶箱拿到斧頭也寫日記');
ok(ms[ms.length - 1].id === 'wand-ready', '「可以蓋建築了」排在拿到魔杖後面');
ok(!milestones({ builds: all.slice(0, 7), text: text.calendar }).some((m) => m.id === 'wand-ready'), '還沒拿到魔杖：沒有這一筆');

// ---- 木材石材 ----
ok(H.wood === 10 && H.stone === 10 && H.hits === 3 && H.stonesPerIsland === 18, '一棵 10 木材、一顆 10 石材、砍三下、每島 18 顆（2026-12-16 島再變大 1.5 倍）');
const h1 = harvestRecord({ id: 'h1', at: 1, wood: 30, stone: 10 });
ok(h1.kind === 'harvest' && h1.key === 'harvest-h1' && h1.gems.wood === 30 && h1.coins === 0, '撿到的記成一筆 harvest');
ok(cleanBuild(h1) && cleanBuild(h1).gems.stone === 10, '建設本收得下');
ok(harvestRecord({ id: 'h2', at: 1 }) === null, '什麼都沒撿到不記');
const craft = { id: 'c1', at: 2, kind: 'craft', key: 'craft-swing-1', coins: 0, gems: { wood: 25, stone: 5 } };
ok(JSON.stringify(materialsOf([h1, craft])) === '{"wood":5,"stone":5}', '木材石材 = 撿到的 − 蓋建築花掉的');
ok(materialsOf([h1], { wood: 20, stone: 0 }).wood === 50, '袋子裡的也算');
// 不算進歐巴幣和寶石
const econ = economyRules(JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8')));
const spends = [h1, craft].filter((b) => !NOT_MONEY.has(b.kind));
const w = computeWallet({ history: [], spends, bonuses: [], rules: econ, islandOf: () => 'math' });
ok(!('wood' in w.gems) && !('stone' in w.gems), '木材石材不算寶石');

// ---- 袋子：先放這台裝置，滿 10 次或 2 分鐘才記一筆 ----
let bag = cleanBag(null);
for (let i = 0; i < 9; i++) bag = addToBag(bag, i % 3 ? 'wood' : 'stone', 10, 1000 + i);
ok(bag.wood === 60 && bag.stone === 30 && bag.n === 9 && bag.since === 1000, '袋子記了幾次、多少');
ok(!bagDue(bag, 2000, H), '9 次、還沒 2 分鐘：先不記');
ok(bagDue(addToBag(bag, 'wood', 10, 3000), 3000, H), '滿 10 次就記');
ok(bagDue(bag, 1000 + 120000, H), '放了 2 分鐘就記');
ok(!bagDue(cleanBag({}), 99999999, H), '空袋子不記');

// ---- 樹和石頭長回來 ----
ok(H.treeEvery === 120 && H.stoneEvery === 120 && H.treeDaily === 20 && H.stoneDaily === 20, '樹和石頭一樣：每 2 分鐘 1 個、一天 20 個（2026-12-25）');
let st = cleanNature(null);
st = cutOne(st, 'math:t1', 'tree', 1);
st = cutOne(st, 'math:t2', 'tree', 2);
st = cutOne(st, 'math:t2', 'tree', 3);
st = cutOne(st, 'english:s1', 'stone', 4);
ok(st.cut.length === 3, '砍掉的記下來，同一棵不重複');
const run = (s, secs, active = true, day = '2026-11-29', blocked) => {
  const grew = [];
  for (let i = 0; i < secs; i++) { const r = tickNature(s, { dt: 1, active, day, rules: H, blocked }); s = r.state; grew.push(...r.grew); }
  return { s, grew };
};
let r = run(st, 119);
ok(r.grew.length === 0, '玩 119 秒：還沒長');
r = run(r.s, 1);
ok(r.grew.length === 2 && r.grew.some((g) => g.id === 'math:t1') && r.grew.some((g) => g.kind === 'stone'), '玩滿 2 分鐘：最早砍的那棵長回來，石頭也冒出來');
r = run(r.s, 60);
ok(r.grew.length === 0, '再玩 1 分鐘：第 2 棵還沒長');
// 樹和石頭各少很多個時，一天長回來的一樣多（2026-12-25）
let cutLots = cleanNature(null);
for (let i = 0; i < 30; i++) { cutLots = cutOne(cutLots, 'math:t' + i, 'tree', i); cutLots = cutOne(cutLots, 'math:s' + i, 'stone', i); }
const grewAll = run(cutLots, 120 * 25).grew;
ok(grewAll.filter((g) => g.kind === 'tree').length === 20 && grewAll.filter((g) => g.kind === 'stone').length === 20, '一天最多樹 20 棵、石頭 20 顆');
r = run(r.s, 300, false);
ok(r.grew.length === 0 && r.s.cut.length === 1, '沒在玩：不長');
r = run(r.s, 120);
ok(r.grew.length === 1 && r.s.cut.length === 0, '全部長回來了');
r = run(r.s, 500);
ok(r.s.clock.tree === 0 && r.grew.length === 0, '沒有被砍掉的：不累積時間');
r.s = cutOne(r.s, 'math:t3', 'tree', 9);
ok(run(r.s, 1).grew.length === 0, '剛砍掉不會馬上長回來');
// 一天最多 20 棵
let many = cleanNature(null);
for (let i = 0; i < 30; i++) many = cutOne(many, 'math:t' + i, 'tree', i);
r = run(many, 120 * 25);
ok(r.grew.length === 20, '一天最多長回 20 棵');
r = run(r.s, 120, true, '2026-11-30');
ok(r.grew.length === 1, '換一天又可以長');
// 位置被擋住（之後蓋了建築）：換下一棵
let bl = cutOne(cutOne(cleanNature(null), 'a', 'tree', 1), 'b', 'tree', 2);
r = run(bl, 120, true, 'd', (id) => id === 'a');
ok(r.grew.length === 1 && r.grew[0].id === 'b', '原位置不能長：換下一棵');
// 一次 dt 很大（分頁睡著）：最多算 5 秒
ok(tickNature(cutOne(cleanNature(null), 'x', 'tree', 1), { dt: 999, active: true, day: 'd', rules: H }).grew.length === 0, '分頁睡醒不會一次長很多');

// ---- 有在玩 ----
ok(isActive({ visible: true, now: 60000, lastInput: 0, rules: H }), '1 分鐘內有動作：算');
ok(!isActive({ visible: true, now: 60001, lastInput: 0, rules: H }), '超過 1 分鐘沒動：不算');
ok(!isActive({ visible: false, now: 1, lastInput: 0, rules: H }), '切到別的分頁：不算');

// ---- 粉紅石頭的位置 ----
const sp = stoneSpots({ code: 'math', grassR: 22, count: 6, village: 6, avoid: [{ x: 10, z: 0, r: 1 }], paths: [{ x: 1, z: 0, half: 1.5 }] });
ok(sp.length === 6, '每座島 6 顆');
ok(sp.every((p) => Math.hypot(p.x, p.z) >= 6 && Math.hypot(p.x, p.z) <= 22 * 0.8), '在草地上、不在小村子裡');
ok(sp.every((p) => !(p.x > 0 && Math.abs(p.z) < 3.5)), '不擋橋要接過來的路');
ok(JSON.stringify(sp) === JSON.stringify(stoneSpots({ code: 'math', grassR: 22, count: 6, village: 6, avoid: [{ x: 10, z: 0, r: 1 }], paths: [{ x: 1, z: 0, half: 1.5 }] })), '每次都一樣');
ok(JSON.stringify(sp) !== JSON.stringify(stoneSpots({ code: 'english', grassR: 22, count: 6 })), '每座島不一樣');
ok(sp.every((a, i) => sp.every((b, j) => i === j || Math.hypot(a.x - b.x, a.z - b.z) >= 3)), '石頭不擠在一起');

// ---- 文字 ----
ok(text.toys.chopDoor === '砍樹' && text.toys.digDoor === '撿石頭' && text.toys.gotWood.includes('{n}'), '砍樹、撿石頭的文字');

// ---- 木材、石材上限（2026-12-10）----
{
  const R = harvestRules(raw.harvest);
  ok(R.cap === 2000, 'config 上限 2000');
  ok(!harvestFull({ wood: 1990, stone: 0 }, 'tree', R), '1990 木材還可以砍');
  ok(harvestFull({ wood: 2000, stone: 0 }, 'tree', R) && harvestFull({ wood: 2009, stone: 0 }, 'tree', R), '2000、稍微超過就不能砍');
  ok(!harvestFull({ wood: 2500, stone: 10 }, 'stone', R) && harvestFull({ wood: 0, stone: 2000 }, 'stone', R), '木材、石材各算各的');
  ok(!harvestFull({ wood: 1500, stone: 0 }, 'tree', R), '用掉降到上限以下又能砍');
  ok(!harvestFull({ wood: 99999 }, 'tree', harvestRules({ cap: 0 })), 'cap 0 = 不限');
  ok(harvestRules({ cap: -5 }).cap === 2000, '不合理的數字用預設');
  ok(text.toys.fullWood === '你已經有很多木材了！' && text.toys.fullStone === '你已經有很多石材了！', '到上限的文字');
}

// ---- 平板點擊自動砍樹／挖石頭（2026-12-03）----
const mockTargets = [
  { id: 'math:t1', kind: 'tree', island: 'math', x: 5, z: 5, r: 0.5 },
  { id: 'math:s1', kind: 'stone', island: 'math', x: -4, z: 3, r: 0.42 },
];
ok(pickTapHarvest({ held: 'axe', hitId: 'math:t1', targets: mockTargets })?.id === 'math:t1', '拿斧頭直接點樹：選中該棵樹');
ok(pickTapHarvest({ held: 'shovel', hitId: 'math:s1', targets: mockTargets })?.id === 'math:s1', '拿鏟子直接點石頭：選中該顆石頭');
ok(pickTapHarvest({ held: 'axe', hitId: 'math:s1', targets: mockTargets }) === null, '拿斧頭點石頭：不觸發');
ok(pickTapHarvest({ held: 'shovel', hitId: 'math:t1', targets: mockTargets }) === null, '拿鏟子點樹：不觸發');
ok(pickTapHarvest({ held: 'shovel', point: { x: -3.5, z: 3.3 }, targets: mockTargets })?.id === 'math:s1', '平板手指點在石頭旁 1 公尺內草地：自動吸附到石頭');
ok(pickTapHarvest({ held: 'axe', point: { x: 0, z: 0 }, targets: mockTargets }) === null, '點在離樹太遠的空地：不觸發自動砍樹');
ok(pickTapHarvest({ held: 'frisbee', hitId: 'math:t1', targets: mockTargets }) === null, '沒拿斧頭或鏟子：不觸發');

// ---- 砍樹與挖石頭音效模組（2026-12-03）----
ok(SFX_TYPES.includes('chop') && SFX_TYPES.includes('fell') && SFX_TYPES.includes('dig'), '具備砍樹、倒樹與挖石頭音效種類');
ok(raw.harvest.sound && raw.harvest.sound.volume > 0 && raw.harvest.sound.volume <= 1, 'config/toys.json 有設定工具音效音量');
const sfx = createToolSfx({ volume: raw.harvest.sound.volume, muted: () => false });
ok(sfx.play('chop') === 0 && sfx.play('dig') === 0 && sfx.played === 0, 'Node 無 AudioContext 環境安全不報錯');

console.log(`harvest: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
