// tests/home.test.mjs：小木屋和房間家具的解鎖（engine/home.js、config/home.json，2026-12-16 家長決定）
import { readFileSync } from 'node:fs';
import { homeRules, homeShare, needFor, unlockedCodes, newUnlocks, unlockRecord, nextGoal, unlockList, furnitureOpen, UNLOCK_PREFIX } from '../engine/home.js';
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

console.log(`home: ${pass} 項通過`);
