// 用 Node 跑：node tests/craft.test.mjs
// 用魔杖蓋建築、調整位置（engine/craft.js），和建設本、木材石材、日記接起來。
import { readFileSync } from 'node:fs';
import {
  craftRules, lackOf, seqOf, dims, sizeOf, rectOf, cellNear, turnOf, corners, rectsOverlap, rectHitsCircle, insideGrass, onPath,
  checkSpot, craftRecord, ziplineRecord, placeRecord, parseCraft, parsePlace, layoutOf, ziplineRects, toLocal, rectCircles, ZIP_SPOTS, zipCheck, bestZipSpot,
} from '../engine/craft.js';
import { cleanBuild, effectiveBuilds, createBuildBook } from '../engine/build.js';
import { materialsOf, harvestRecord, NOT_MONEY, tickNature, harvestRules } from '../engine/harvest.js';
import { milestones } from '../engine/diary.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

const raw = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const C = craftRules(raw.craft);

// ---- 規則 ----
ok(C.cell === 2, '一格 2 公尺');
ok(C.types.swing.w === 1 && C.types.swing.h === 3 && C.types.swing.wood === 500 && C.types.swing.stone === 500, '盪鞦韆 1×3、木 500＋石 500');
ok(C.types.slide.w === 2 && C.types.slide.h === 4 && C.types.slide.wood === 700 && C.types.slide.stone === 700, '溜滑梯 2×4、700＋700');
ok(C.types.zipline.w === 3 && C.types.zipline.h === 4 && C.types.zipline.wood === 1000 && C.types.zipline.stone === 1000, '溜索 3×4、1000＋1000');
ok(C.types.swing.name === '盪鞦韆' && C.types.slide.name === '溜滑梯' && C.types.zipline.name === '溜索', '名字');
const D = craftRules({ cell: -3, types: { swing: { w: 99, wood: 'x' } } });
ok(D.cell === 2 && D.types.swing.w === 1 && D.types.swing.wood === 500, '數字不合理用預設');
ok(craftRules(null).types.slide.h === 4, '沒有設定也能用');

// ---- 夠不夠 ----
let l = lackOf({ wood: 380, stone: 600 }, 'swing', C);
ok(!l.ok && l.wood === 120 && l.stone === 0, '還差木材 120');
ok(lackOf({ wood: 500, stone: 500 }, 'swing', C).ok, '剛好夠');
ok(!lackOf({ wood: 999, stone: 999 }, 'zipline', C).ok && lackOf({ wood: 999, stone: 999 }, 'zipline', C).stone === 1, '溜索還差石材 1');
ok(!lackOf({ wood: 1e6, stone: 1e6 }, 'castle', C).ok, '沒有這種建築');

// ---- 格子 ----
ok(dims(1, 3, 0).w === 1 && dims(1, 3, 1).w === 3 && dims(1, 3, 2).h === 3 && dims(1, 3, 3).h === 1 && dims(1, 3, -1).w === 3, '轉 90 度寬高對調');
ok(sizeOf('tower', 1, C).w === 2 && sizeOf('slide', 1, C).w === 4, '原本的建築 2×2、溜滑梯轉了變 4×2');
let rc = rectOf(-1, 2, 2, 4, 2);
ok(rc.cx === 0 && rc.cz === 8 && rc.hw === 2 && rc.hh === 4, '格子 → 方塊');
const cn = cellNear(0.3, 8.2, 2, 4, 2);
ok(cn.ci === -1 && cn.cj === 2, '放在附近：最近的那一格');
ok(cellNear(3.1, 0, 1, 3, 2).ci === 1, '寬 1 格：中心在格子中間');
ok(near(turnOf(1), Math.PI / 2) && near(turnOf(5), Math.PI / 2) && turnOf(0) === 0, '轉的角度');
const cs = corners({ cx: 0, cz: 0, hw: 1, hh: 2, a: Math.PI / 2 });
ok(cs.every((c) => near(Math.abs(c.x), 2) && near(Math.abs(c.z), 1)), '轉 90 度的方塊四個角');

// ---- 疊到 ----
const A = { cx: 0, cz: 0, hw: 1, hh: 1, a: 0 };
ok(rectsOverlap(A, { cx: 1.5, cz: 0, hw: 1, hh: 1, a: 0 }), '疊到');
ok(!rectsOverlap(A, { cx: 2, cz: 0, hw: 1, hh: 1, a: 0 }), '剛好貼著不算疊到');
ok(rectsOverlap(A, { cx: 2, cz: 0, hw: 1, hh: 1, a: 0 }, 0.2), '要留空隙：貼著也不行');
ok(!rectsOverlap(A, { cx: 2.3, cz: 2.3, hw: 1, hh: 1, a: Math.PI / 4 }), '斜的方塊沒疊到');
ok(rectsOverlap(A, { cx: 1.5, cz: 1.5, hw: 1, hh: 1, a: Math.PI / 4 }), '斜的方塊疊到');
ok(rectHitsCircle(A, { x: 1.3, z: 0, r: 0.5 }) && !rectHitsCircle(A, { x: 1.6, z: 0, r: 0.5 }), '方塊和圓');
ok(!rectHitsCircle(A, { x: 1.4, z: 1.4, r: 0.5 }), '角落外面的圓不算');
ok(insideGrass(A, 10) && !insideGrass({ cx: 9, cz: 0, hw: 1, hh: 1, a: 0 }, 10, 0.4), '草地上／超出草地');

// ---- 能不能放 ----
const paths = [{ x: 0, z: 1, half: 1.5 }]; // 往南的橋
const G = 20;
ok(onPath({ cx: 0, cz: 16, hw: 1, hh: 1, a: 0 }, paths, G, C), '橋頭那一段路');
ok(!onPath({ cx: 0, cz: 4, hw: 1, hh: 1, a: 0 }, paths, G, C), '島中間那一段不算橋頭');
ok(!onPath({ cx: 6, cz: 16, hw: 1, hh: 1, a: 0 }, paths, G, C), '橋頭旁邊');
ok(!onPath({ cx: 0, cz: -16, hw: 1, hh: 1, a: 0 }, paths, G, C), '橋的反方向不算');
const spot = (rect, extra = {}) => checkSpot({ rect, grassR: G, rects: [{ cx: -6, cz: 0, hw: 2, hh: 2, a: 0 }], circles: [{ x: 6, z: -6, r: 0.6, kind: 'tree' }, { x: -6, z: -8, r: 0.4, kind: 'stone' }, { x: 8, z: 4, r: 0.6, kind: 'chest' }, { x: 0, z: 10, r: 0.35, kind: 'princess' }], paths, ...extra }, C);
ok(spot({ cx: 4, cz: 6, hw: 1, hh: 3, a: 0 }) === '', '空地可以蓋');
ok(spot({ cx: 19, cz: 0, hw: 1, hh: 3, a: 0 }) === 'sea', '海邊不行');
ok(spot({ cx: 0, cz: 15, hw: 1, hh: 3, a: 0 }) === 'path', '橋頭不行');
ok(spot({ cx: -4, cz: 0, hw: 1, hh: 3, a: 0 }) === 'building', '別的建築上不行');
ok(spot({ cx: 6, cz: -6, hw: 1, hh: 3, a: 0 }) === 'tree', '樹上不行');
ok(spot({ cx: -6, cz: -8.5, hw: 1, hh: 0.5, a: 0 }) === 'stone', '粉紅石頭上不行');
ok(spot({ cx: 8, cz: 4, hw: 1, hh: 1, a: 0 }) === 'chest', '寶箱上不行');
ok(spot({ cx: 0, cz: 8.5, hw: 1, hh: 1, a: 0 }) === 'princess', '小公主站的地方不行');
ok(checkSpot({ rect: { cx: 0, cz: 0, hw: 1, hh: 1, a: 0 }, grassR: G }, C) === '', '什麼都沒有');

// ---- 紀錄 ----
const seq = seqOf(1764420000000, () => 0.5);
ok(/^[a-z0-9]{9,11}$/.test(seq), '短編號只有小寫英文和數字');
const swing = craftRecord({ id: '1764420000000-aa', at: 1764420000000, type: 'swing', island: 'math', ci: -3, cj: 2, r: 1, rules: C, seq });
ok(swing && swing.kind === 'craft' && swing.key === 'craft-swing-math-' + seq, '盪鞦韆的 key');
ok(swing.gems.wood === 500 && swing.gems.stone === 500 && swing.gems.x === 997 && swing.gems.z === 1002 && swing.gems.r === 2, '花掉的材料和位置');
ok(JSON.stringify(cleanBuild(swing)) === JSON.stringify(cleanBuild(cleanBuild(swing))) && cleanBuild(swing).gems.x === 997, '建設本收得下（位置也留著）');
ok(swing.key.length <= 60 && /^[a-z0-9-]+$/.test(swing.key), '試算表收得下的 key');
ok(craftRecord({ id: 'x', at: 1, type: 'zipline', island: 'math', ci: 0, cj: 0, rules: C, seq }) === null, '溜索不用這個');
ok(craftRecord({ id: 'x', at: 1, type: 'swing', island: 'Math!', ci: 0, cj: 0, rules: C, seq }) === null, '島代號不合格');
ok(craftRecord({ id: 'x', at: 1, type: 'swing', island: 'math', ci: 0, cj: 0, rules: C, seq: '' }) === null, '沒有編號');
const zip = ziplineRecord({ id: 'z1', at: 3000, bridge: 'math-chinese', side: 2, n: 4, rules: C });
ok(zip.key === 'craft-zipline-math-chinese' && zip.gems.side === 2 && zip.gems.n === 4 && zip.gems.wood === 1000, '溜索的 key');
const pc = parseCraft(swing);
ok(pc.type === 'swing' && pc.island === 'math' && pc.ci === -3 && pc.cj === 2 && pc.r === 1 && pc.target === 'swing-math-' + seq, '讀回盪鞦韆');
const pz = parseCraft(cleanBuild(zip));
ok(pz.type === 'zipline' && pz.bridge === 'math-chinese' && pz.side === 2 && pz.n === 4 && pz.target === 'zipline-math-chinese', '讀回溜索');
ok(parseCraft({ kind: 'harvest', key: 'craft-swing-math-a', gems: {} }) === null && parseCraft({ kind: 'craft', key: 'craft-swing-math-a', gems: {} }) === null, '不是建築、沒有位置');
const pl = placeRecord({ id: 'p1', at: 5000, target: 'math-tower', ci: 4, cj: -6, r: 3, seq: 'k1' });
ok(pl.key === 'place-math-tower--k1' && pl.gems.x === 1004 && pl.gems.z === 994 && pl.gems.r === 4, '擺放的 key 和位置');
ok(parsePlace(cleanBuild(pl)).target === 'math-tower' && parsePlace(pl).r === 3, '讀回擺放');
ok(placeRecord({ id: 'p', at: 1, target: 'zipline-math-chinese', ci: 0, cj: 0, seq: 'a' }) === null, '溜索不能移');
ok(placeRecord({ id: 'p', at: 1, target: 'swing-math-' + seq, ci: 0, cj: 0, seq: seqOf() }).key.length <= 60, '移魔杖蓋的建築：key 不會太長');

// ---- 擺在哪裡 ----
const plB = placeRecord({ id: 'p2', at: 6000, target: 'math-tower', ci: 5, cj: -6, r: 0, seq: 'k2' });
const plS = placeRecord({ id: 'p3', at: 7000, target: pc.target, ci: 1, cj: 1, r: 0, seq: 'k3' });
const lay = layoutOf(effectiveBuilds([swing, zip, pl, plB, plS]));
ok(lay.originals['math-tower'].ci === 5 && lay.originals['math-tower'].r === 0, '同一棟用最晚的那一筆');
ok(lay.crafts.length === 1 && lay.crafts[0].ci === 1 && lay.crafts[0].cj === 1, '魔杖蓋的也能移');
ok(lay.ziplines.length === 1 && lay.ziplines[0].bridge === 'math-chinese', '溜索');
ok(!lay.originals['math-house'], '沒調整過的不在裡面');
const zip2 = ziplineRecord({ id: 'z2', at: 9000, bridge: 'math-chinese', side: 1, n: 1, rules: C });
ok(layoutOf(effectiveBuilds([zip, zip2])).ziplines.length === 1, '同一座橋只算一條（兩台裝置都蓋了只扣一次）');

// ---- 木材石材、歐巴幣 ----
const got = harvestRecord({ id: 'h1', at: 100, wood: 800, stone: 700 });
const m = materialsOf(effectiveBuilds([got, swing]), { wood: 10, stone: 0 });
ok(m.wood === 310 && m.stone === 200, '蓋了盪鞦韆：扣掉木材石材（位置欄不算）');
ok(NOT_MONEY.has('craft') && NOT_MONEY.has('place'), '不算歐巴幣');

// ---- 建設本：同一棟可以移好幾次 ----
const mem = { v: null };
const book = createBuildBook({ load: () => mem.v, save: (d) => { mem.v = d; } });
ok(book.add('姐姐', swing) && book.add('姐姐', pl) && book.add('姐姐', plB), '三筆都收');
ok(!book.add('姐姐', swing), '同一棟不重複蓋');
ok(layoutOf(book.effective('姐姐')).originals['math-tower'].ci === 5, '建設本裡的位置');

/** 照 config 算出四座橋兩邊的樣子（bridgeLine 在 world/bridges.js，要 three.js，這裡照一樣的算法） */
async function realBridges() {
  const { readFileSync } = await import('node:fs');
  const { shapesOf, edgeK } = await import('../engine/island-shape.js');
  const J = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
  const w = J('world.json');
  const isl = J('subjects.json').islands;
  const sh = shapesOf(w.island.shapes);
  const G = (i) => w.island.radius * (i.size || 1) * 0.84;
  const home = isl.find((i) => i.code === 'math');
  const bridgeEnds = [];
  for (const o of isl.filter((i) => i !== home)) {
    const d = Math.hypot(o.position[0] - home.position[0], o.position[1] - home.position[1]);
    const u = { x: (o.position[0] - home.position[0]) / d, z: (o.position[1] - home.position[1]) / d };
    const eA = G(home) * edgeK(sh[home.code], u.x, u.z) - w.bridge.overlap;
    const eB = G(o) * edgeK(sh[o.code], -u.x, -u.z) - w.bridge.overlap;
    const end = (i) => ({ x: i.position[0], z: i.position[1], grassR: G(i), shape: sh[i.code], rects: [], circles: [], paths: [] });
    const line = { a: { x: home.position[0] + u.x * eA, z: home.position[1] + u.z * eA }, b: { x: o.position[0] - u.x * eB, z: o.position[1] - u.z * eB }, u, half: w.bridge.width / 2 };
    for (const side of [1, 2]) bridgeEnds.push({ line, side, ends: { from: end(home), to: end(o) } });
  }
  return { bridgeEnds };
}

// ---- 溜索的高台 ----
const line = { a: { x: 10, z: 0 }, b: { x: 30, z: 0 }, u: { x: 1, z: 0 }, half: 1.5 };
const zr = ziplineRects(line, 1, 1, C);
ok(zr.a.hw === 3 && zr.a.hh === 4, '高台 3×4 格');
ok(zr.a.cx < 10 && zr.b.cx > 30, '兩頭各在自己的島上');
ok(near(zr.a.cz, zr.b.cz) && zr.a.cz > 0, '兩頭在橋的同一邊（右邊）');
ok(Math.abs(zr.a.cz) >= line.half + C.zipGap + zr.a.hw - 1e-9, '不擋到橋');
ok(ziplineRects(line, 2, 1, C).a.cz < 0, '換一邊');
ok(ziplineRects(line, 1, ZIP_SPOTS.length, C).a.cx < zr.a.cx, '候選位置：往島裡面一點');
ok(near(zr.a.a, Math.PI / 2) && near(Math.abs(zr.b.a), Math.PI / 2) && zr.b.a < 0, '高台朝海');
ok(!rectsOverlap(zr.a, { cx: 20, cz: 0, hw: 10, hh: line.half, a: 0 }), '高台不在橋上');
// ---- 溜索兩頭有樹、石頭、建築、太靠海（2026-12-23 家長試玩意見）----
ok(JSON.stringify(ZIP_SPOTS.slice(0, 9).map((p) => [p.off, p.deep, p.deepB])) === JSON.stringify([0, 1.5, 3].flatMap((o) => [1, 2.5, 4].map((d) => [o, d, d]))), '前 9 個候選位置不能變（以前蓋好的照這個擺）');
ok(ZIP_SPOTS.length === 729 && new Set(ZIP_SPOTS.map((p) => [p.off, p.deep, p.deepB].join())).size === 729, '候選位置不重複');
ok(JSON.stringify([ZIP_SPOTS[9], ZIP_SPOTS[15], ZIP_SPOTS[100]]) === '[{"off":0,"deep":1,"deepB":2.5},{"off":0,"deep":1,"deepB":5.5},{"off":3,"deep":2.5,"deepB":7}]', '後面的順序也固定，不能改');
const big = { grassR: 45, rects: [], circles: [], paths: [] };
const L2 = { a: { x: 40, z: 0 }, b: { x: 80, z: 0 }, u: { x: 1, z: 0 }, half: 1.5 };
const q = (from = {}, to = {}) => ({ line: L2, side: 1, ends: { from: { x: 0, z: 0, ...big, ...from }, to: { x: 120, z: 0, ...big, ...to } } });
const n0 = bestZipSpot(q(), C);
const z0 = zipCheck({ ...q(), n: n0 }, C);
ok(n0 >= 1 && n0 <= 9 && !z0.why, '空空的島：用最近的位置');
const under = [{ x: z0.a.cx, z: z0.a.cz, r: 0.5, kind: 'tree' }, { x: z0.a.cx + 1, z: z0.a.cz + 1, r: 0.4, kind: 'stone' }];
const zt = zipCheck({ ...q({ circles: under }), n: n0 }, C);
ok(!zt.why && zt.clear.tree === 1 && zt.clear.stone === 1, '底下有樹和石頭：可以蓋，會移開 1 棵、1 顆');
ok(!zipCheck({ ...q({ circles: under }), n: bestZipSpot(q({ circles: under }), C) }, C).why, '有樹有石頭也找得到位置');
ok(zipCheck({ ...q({ circles: [{ x: z0.a.cx - z0.a.hh - 1, z: z0.a.cz, r: 0.5, kind: 'tree' }] }), n: n0 }, C).why === 'tree', '樓梯口有樹：會擋住小公主，換位置');
const wall = { cx: z0.a.cx, cz: z0.a.cz, hw: 2, hh: 2, a: 0 };
const nb = bestZipSpot(q({ rects: [wall] }), C);
const zb = zipCheck({ ...q({ rects: [wall] }), n: nb }, C);
ok(nb > 0 && nb !== n0 && !zb.why && !rectsOverlap(zb.a, wall), '有建築：自己換到旁邊的空位');
ok(bestZipSpot(q({ rects: [{ cx: 0, cz: 0, hw: 60, hh: 60, a: 0 }] }), C) === 0, '整座島都是建築：找不到');
ok(zipCheck({ ...q({ circles: [{ x: z0.a.cx, z: z0.a.cz, r: 0.6, kind: 'chest' }] }), n: n0 }, C).why === 'chest', '寶箱不能蓋掉');
ok(text.toys.zipClear.includes('{list}') && text.toys.zipClearTree.includes('{n}') && text.toys.zipClearStone.includes('{n}'), '會移開樹石的文字');
// 真的島：每一座橋、每一邊都要有位置
{
  const { bridgeEnds } = await realBridges();
  ok(bridgeEnds.length === 8 && bridgeEnds.every((b) => bestZipSpot(b, C) > 0), '真的島：四座橋兩邊都蓋得下（以前數學島—自然島的右邊怎麼都太靠海）');
}
const loc = toLocal(zr.a, 10, 5);
ok(loc.cx === zr.a.cx - 10 && loc.cz === zr.a.cz - 5 && loc.hw === 3, '換成島自己的座標');
const circ = rectCircles({ cx: 0, cz: 0, hw: 1, hh: 3, a: 0 });
ok(circ.length === 3 && near(circ[0].z, -2) && near(circ[2].z, 2) && circ.every((c) => c.x === 0), '長方塊變三個擋路的圓');

// ---- 長回來：蓋了建築的地方不長 ----
const H = harvestRules(raw.harvest);
const st = { day: 'd', cut: [{ id: 'math:t1', kind: 'tree', at: 1 }, { id: 'math:t2', kind: 'tree', at: 2 }], grown: { tree: 0, stone: 0 }, clock: { tree: H.treeEvery - 1, stone: 0 } };
const tk = tickNature(st, { dt: 2, active: true, day: 'd', rules: H, blocked: (id) => id === 'math:t1' });
ok(tk.grew.length === 1 && tk.grew[0].id === 'math:t2', '建築下面的樹樁不長，換下一棵');

// ---- 日記 ----
const plan = [{ key: 'math-chinese', from: 'math', to: 'chinese' }];
const ms = milestones({ builds: [swing, zip, pl], plan, names: { math: '數學島', chinese: '國語島' }, text: text.calendar, crafts: { swing: '盪鞦韆', zipline: '溜索' } });
const sw = ms.find((x) => x.id === swing.key);
ok(sw && sw.line === '11/29 用魔杖蓋了盪鞦韆！' && sw.title === '盪鞦韆蓋好了！' && sw.body.includes('數學島'), '蓋盪鞦韆寫日記');
const zd = ms.find((x) => x.id === zip.key);
ok(zd && zd.body.includes('數學島') && zd.body.includes('國語島') && zd.line.includes('溜索'), '溜索寫日記');
ok(!ms.some((x) => x.id === pl.key), '調整位置不寫日記');

// ---- 文字 ----
const T = text.toys;
ok(['sea', 'path', 'building', 'tree', 'stone', 'chest', 'princess'].every((k) => T.spotBad[k]), '每種不能放都有說明');
ok(T.buildBtn && T.adjust && T.buildHere && T.adjustDone && T.buildLack.includes('{list}'), '建造、調整位置的文字');

console.log(`craft: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
