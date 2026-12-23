// tests/home.test.mjs：小木屋和房間家具的解鎖（engine/home.js、config/home.json，2026-12-16 家長決定）
import { readFileSync } from 'node:fs';
import { homeRules, homeShare, needFor, unlockedCodes, newUnlocks, unlockRecord, nextGoal, unlockList, furnitureOpen, UNLOCK_PREFIX, hasCabin, furnitureRecord, furniturePlaceRecord, roomLayout, furnDims, roomSpot, firstFreeSpot, doorZone } from '../engine/home.js';
import { craftRules, craftRecord, parseCraft, layoutOf, PLACE_TYPES } from '../engine/craft.js';
import { materialsOf } from '../engine/harvest.js';
import { milestones } from '../engine/diary.js';
import { effectiveBuilds } from '../engine/build.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const R = homeRules(json('config/home.json'));
const text = json('config/text.json');

// 設定（家長定的門檻）
ok(R.unlocks.map((u) => u.code + ':' + u.share).join() === 'cabin:0.15,desk:0.25,bed:0.35,sofa:0.5,kitchen:0.65,bath:0.8', '門檻：小木屋 15%、書桌 25%、床 35%、沙發 50%、廚房 65%、浴室 80%');
ok(R.cabin.w === 4 && R.cabin.h === 4, '小木屋 4×4 格');
ok(Object.keys(R.furniture).join() === 'desk,bed,sofa,coffee,kitchen,bath' && R.furniture.coffee.unlock === 'sofa', '六樣家具，沙發桌跟著沙發一起解鎖');
ok(R.unlocks.every((u) => text.home.unlocks[u.code]) && Object.keys(R.furniture).every((k) => text.home.furniture[k]), 'text.json 有每個名字');
ok(['goal', 'allOpen', 'progress', 'locked', 'needCabin', 'enter', 'leave'].every((k) => text.home[k]) && text.calendar.homeTitle && text.calendar.homeDiary, 'text.json 的文字都有');
ok(homeRules({ unlocks: [{ code: 'BAD', share: 0.1 }, { code: 'a', share: 2 }] }).unlocks.map((u) => u.code + u.share).join() === 'a1', '亂填的代號丟掉、比例超過 1 當 1');
ok(homeRules({}).unlocks.length === 6, '沒寫就用預設');

// 不用先拿魔杖（2026-12-23）：按鈕、沒有魔杖的提示；歡迎的話不能再叫小孩先拿魔杖
ok(['cabinBtn', 'noWand', 'needWand'].every((k) => text.home[k]) && !/拿著魔杖/.test(text.home.roomHint + text.home.roomHintTouch), '放家具不用先拿魔杖的文字');

// 比例
const rows = (good, total) => [{ subject: '國語', good, total }];
const two = [{ subject: '國語', good: 10, total: 30 }, { subject: '英語', good: 2, total: 18 }];
ok(homeShare(two).good === 12 && homeShare(two).total === 48 && homeShare(two).share === 0.25, '所有科目合起來算');
ok(homeShare([{ good: 9, total: 5 }]).good === 5 && homeShare([]).share === 0, '熟練不會超過總關數、沒有範圍是 0');
ok(needFor(0.15, { good: 0, total: 79 }) === 12 && needFor(0.8, { good: 0, total: 79 }) === 64 && needFor(0.5, { good: 40, total: 79 }) === 0, '姐姐 79 關：小木屋要 12 關、浴室要 64 關');
ok(needFor(0.15, { good: 0, total: 0 }) === Infinity, '範圍沒有關卡：永遠還差');

// 解鎖
ok(newUnlocks(rows(5, 64), [], R).length === 0, '妹妹 64 關熟練 5 關：還沒解鎖');
ok(newUnlocks(rows(10, 64), [], R).join() === 'cabin', '熟練 10 關（16%）：解鎖小木屋');
ok(newUnlocks(rows(23, 64), [], R).join() === 'cabin,desk,bed', '一次跳很多：照順序都解鎖');
const rec = unlockRecord({ code: 'cabin', at: 1000 });
ok(rec.kind === 'item' && rec.key === UNLOCK_PREFIX + 'cabin' && rec.coins === 0 && /^[a-z0-9-]{1,60}$/.test(rec.key), '建設本：item、home-unlock-cabin、不花錢');
ok(effectiveBuilds([rec]).length === 1, '建設本認得這筆');
ok(unlockRecord({ code: 'X Y' }) === null, '亂填代號不記');
const got = [rec, unlockRecord({ code: 'desk', at: 2000 })];
ok(newUnlocks(rows(0, 64), got, R).length === 0 && unlockedCodes(got).has('desk'), '熟練度降下來：已經解鎖的不會鎖回去');
ok(newUnlocks(rows(23, 64), got, R).join() === 'bed', '已經記過的不再記');
const g = nextGoal(rows(17, 64), got, R);
ok(g.code === 'bed' && g.need === 6, '下一個目標：床，還差 6 關（64 × 35% = 22.4 → 23）');
const all = R.unlocks.map((u) => unlockRecord({ code: u.code, at: 3000 }));
ok(nextGoal(rows(0, 64), all, R) === null, '全部解鎖：沒有下一個');
const list = unlockList(rows(17, 64), got, R);
ok(list.length === 6 && list[0].open && list[1].open && !list[2].open && list[2].need === 6, '每一個的狀態');

// 家具
ok(!furnitureOpen('desk', [unlockRecord({ code: 'desk' })], R), '沒有小木屋：家具不能放');
ok(furnitureOpen('desk', got, R) && !furnitureOpen('bed', got, R), '書桌開了、床還沒');
ok(furnitureOpen('coffee', [rec, unlockRecord({ code: 'sofa' })], R) && !furnitureOpen('nope', got, R), '沙發桌跟沙發一起開、沒有的家具不行');

// 日記
const ms = milestones({ builds: [{ id: 'h1', at: Date.UTC(2026, 11, 20, 4), kind: 'item', key: 'home-unlock-cabin', coins: 0, gems: {} }], text: text.calendar, homes: text.home.unlocks });
ok(ms.length === 1 && ms[0].line === '12/20 期末考複習得很認真，解鎖了小木屋！' && ms[0].title === '解鎖小木屋！', '日記：解鎖了小木屋（不是打開寶箱）');
ok(milestones({ builds: [{ id: 'h1', at: 1, kind: 'item', key: 'home-unlock-cabin', coins: 0, gems: {} }], text: text.calendar }).length === 0, '沒給名字：不寫日記');

// 小木屋：魔杖蓋、不花材料（engine/craft.js 的 cabin）
const CR = craftRules({ ...json('config/toys.json').craft, types: { ...json('config/toys.json').craft.types, cabin: { name: '小木屋', w: R.cabin.w, h: R.cabin.h, wood: 0, stone: 0 } } });
ok(PLACE_TYPES.includes('cabin') && CR.types.cabin.w === 4 && CR.types.cabin.wood === 0 && CR.types.cabin.stone === 0, '小木屋 4×4、不花木材石材');
const cab = craftRecord({ id: 'c1', at: 100, type: 'cabin', island: 'math', ci: -2, cj: 3, r: 1, rules: CR, seq: 'k1' });
ok(cab && cab.key === 'craft-cabin-math-k1' && !('wood' in cab.gems) && !('stone' in cab.gems), '小木屋的紀錄：craft-cabin-<島>-<編號>，沒有扣材料');
ok(parseCraft(cab)?.type === 'cabin' && parseCraft(cab).r === 1 && parseCraft(cab).island === 'math', '讀得回小木屋的位置');
ok(layoutOf([cab]).crafts.length === 1 && layoutOf([cab]).crafts[0].type === 'cabin', '小木屋畫在島上');
ok(hasCabin([cab]) && !hasCabin([]) && !hasCabin([{ kind: 'craft', key: 'craft-swing-math-k1' }]), '有沒有蓋小木屋');
const mats = materialsOf([{ id: 'h', at: 1, kind: 'harvest', key: 'harvest-1', gems: { wood: 30, stone: 20 } }, cab]);
ok(mats.wood === 30 && mats.stone === 20, '蓋小木屋木材石材不會變少');

// 房間裡的家具
ok(furnDims('bed', 0, R).w === 3 && furnDims('bed', 1, R).w === 4 && furnDims('sofa', 0, R).w === 4 && furnDims('sofa', 0, R).h === 2 && furnDims('kitchen', 0, R).w === 4, '床 3×4、沙發 4×2、廚房 4×1（2026-12-23 變大）');
const bedRec = furnitureRecord({ id: 'f1', at: 200, code: 'bed', ci: -4, cj: -4, r: 0, seq: 'b1', rules: R });
ok(bedRec && bedRec.kind === 'craft' && bedRec.key === 'craft-bed-room-b1' && !bedRec.gems.wood && bedRec.gems.x === 996 && bedRec.gems.r === 9, '家具紀錄：craft-<家具>-room-<編號>，不扣材料');
ok(furnitureRecord({ id: 'x', at: 1, code: 'tv', ci: 0, cj: 0, seq: 'a', rules: R }) === null, '沒有的家具不能放');
ok(parseCraft(bedRec) === null && layoutOf([bedRec]).crafts.length === 0, '家具不會跑到島上');
ok(materialsOf([bedRec]).wood === 0, '家具不扣材料');
const bed2 = furnitureRecord({ id: 'f2', at: 300, code: 'bed', ci: 0, cj: 0, r: 0, seq: 'b2', rules: R });
const mv = furniturePlaceRecord({ id: 'p1', at: 400, target: 'bed-room-b1', ci: 2, cj: -4, r: 1, seq: 'm1' });
ok(mv && mv.key === 'place-bed-room-b1--m1' && mv.kind === 'place', '搬家具的紀錄');
ok(furniturePlaceRecord({ id: 'p', at: 1, target: 'math-tower', ci: 0, cj: 0, seq: 'm' }) === null, '島上的建築不能用搬家具的紀錄');
const lay = roomLayout([bed2, bedRec, mv], R);
ok(lay.length === 1 && lay[0].target === 'bed-room-b1' && lay[0].ci === 2 && lay[0].r === 1, '每樣家具 1 個（用最早的），搬過的用最晚的位置');
ok(layoutOf([mv]).crafts.length === 0 && Object.keys(layoutOf([mv]).originals).length === 0, '搬家具的紀錄不影響島上');
// 能不能放
ok(roomSpot({ code: 'bed', ci: -6, cj: -6, r: 0 }, R) === '', '左上角放得下床');
ok(roomSpot({ code: 'bed', ci: 5, cj: -6, r: 0 }, R) === 'wall', '超出房間');
const dz = doorZone(R);
ok(dz.z1 === 6 && dz.x0 === -1 && dz.x1 === 1, '門在南邊牆中間，門口 2 格寬');
ok(roomSpot({ code: 'desk', ci: -1, cj: 4, r: 0 }, R) === 'door', '不能擋住門口');
ok(roomSpot({ code: 'desk', ci: -3, cj: -3, r: 0, others: [{ code: 'bed', ci: -4, cj: -4, r: 0 }] }, R) === 'furniture', '不能疊到別的家具');
ok(roomSpot({ code: 'desk', ci: -4, cj: -4, r: 0, others: [{ code: 'desk', ci: -4, cj: -4, r: 0 }] }, R) === '', '自己不算疊到');
ok(roomSpot({ code: 'desk', ci: 0, cj: 0, r: 0, princess: { x: 1, z: 1, r: 0.35 } }, R) === 'princess', '小公主站的地方不能放');
// 六樣都放得下
const placed = [];
for (const code of Object.keys(R.furniture)) { const s = firstFreeSpot(code, placed, R); ok(s, code + " 找得到位置"); placed.push({ code, ...s }); }
ok(placed.every((f) => roomSpot({ ...f, others: placed }, R) === ''), '六樣家具一起放得下');

// 房間變大（2026-12-23）：8×8 時放的家具（r 是 1～4）靠牆的跟著牆往外移；家具變大（v5.41.0）：r 5～8 是變大以前，9～12 是現在
ok(R.room.w === 12 && R.room.h === 12, '房間 12×12 格');
const oldRec = (code, ci, cj, r = 0, at = 100) => ({ id: 'o' + code, at, kind: 'craft', key: 'craft-' + code + '-room-o1', coins: 0, gems: { x: ci + 1000, z: cj + 1000, r: r + 1 } });
const at1 = (recs, code) => { const f = roomLayout(recs, R).find((x) => x.code === code); return [f.ci, f.cj, f.r].join(); };
ok(at1([oldRec('bed', -4, -4)], 'bed') === '-6,-6,0', '舊的床靠西北角：還是靠西北角');
ok(at1([oldRec('sofa', 1, 3, 2)], 'sofa') === '2,4,2', '舊的沙發靠東南角：變大以後還是靠東南角');
ok(at1([oldRec('desk', -1, -1, 2)], 'desk') === '-1,-1,2', '沒靠牆的留在原地');
ok(at1([oldRec('bed', -4, -4), furniturePlaceRecord({ id: 'n', at: 900, target: 'bed-room-o1', ci: -4, cj: -4, r: 3, seq: 'n1' })], 'bed') === '-4,-4,3', '變大以後搬的，照搬的位置');
ok(effectiveBuilds([furnitureRecord({ id: 'z1', at: 1, code: 'bed', ci: 0, cj: 0, r: 3, seq: 'z', rules: R })]).length === 1, '新的 r（9～12）建設本認得');
{
  // 隨便擺 600 間舊房間（一半 8×8、一半 12×12）：變大以後每一樣都還在、不會疊在一起、不擋門口
  const small = { ...R.furniture, bed: { ...R.furniture.bed, w: 2, h: 3 }, sofa: { ...R.furniture.sofa, w: 3, h: 1 }, kitchen: { ...R.furniture.kitchen, w: 3, h: 1 } };
  let seed = 7;
  const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  let n = 0;
  let quiet = 0;
  for (let k = 0; k < 600; k++) {
    const put = [];
    const gen = k % 2;
    const half = gen ? 6 : 4;
    const R8 = { ...R, furniture: small, room: { ...R.room, w: half * 2, h: half * 2 } };
    for (const code of Object.keys(R.furniture)) for (let t = 0; t < 40; t++) {
      const s = { code, ci: rnd(half * 2) - half, cj: rnd(half * 2) - half, r: rnd(4) };
      if (!roomSpot({ ...s, others: put }, R8)) { put.push(s); break; }
    }
    const recs = put.map((s) => oldRec(s.code, s.ci, s.cj, s.r + gen * 4));
    const big = roomLayout(recs, R);
    // 之後搬走書桌：別的家具不會跟著跳
    const later = roomLayout([...recs, furniturePlaceRecord({ id: 'q', at: 900, target: 'desk-room-o1', ci: 4, cj: 0, r: 0, seq: 'q' })], R);
    if (big.every((f) => f.code === 'desk' || later.some((x) => x.code === f.code && x.ci === f.ci && x.cj === f.cj && x.r === f.r))) quiet++;
    if (big.length === put.length && big.every((f) => roomSpot({ ...f, others: big }, R) === '')) n++;
  }
  ok(n === 600, '舊房間變大、家具變大：家具都還放得好好的');
  ok(quiet === 600, '變大以後的位置固定，搬別的家具不會跟著跳');
}
const v2 = (code, ci, cj, r = 0) => oldRec(code, ci, cj, r + 4);
ok(at1([v2('bed', -6, -6)], 'bed') === '-6,-6,0' && at1([v2('bed', 4, -6)], 'bed') === '3,-6,0' && at1([v2('kitchen', -1, -6)], 'kitchen') === '-2,-6,0', '靠牆的變大以後還是靠牆');
{
  const l = roomLayout([v2('sofa', -1, -6), v2('coffee', 0, -5)], R);
  ok(l.find((f) => f.code === 'sofa').cj === -6 && l.find((f) => f.code === 'coffee').cj === -4, '沙發前面的沙發桌：沙發靠牆不動，沙發桌往前讓一格');
}
ok(at1([v2('bed', -6, -6), furniturePlaceRecord({ id: 'n', at: 900, target: 'bed-room-o1', ci: 0, cj: 0, r: 1, seq: 'n1' })], 'bed') === '0,0,1', '變大以後搬的，照搬的位置');

console.log(`home: ${pass} 項通過`);
