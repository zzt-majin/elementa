// tests/room-style.test.mjs — 小木屋改變設計（engine/room-style.js、everGood）：node tests/room-style.test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { styleRules, styleOf, styleOpen, pickedStyles, stylePicks, currentStyles, openStyleRecord, setStyleRecord } from '../engine/room-style.js';
import { effectiveBuilds } from '../engine/build.js';
import { everGood, masteryRules, masteryOf } from '../engine/mastery.js';
import { homeRules } from '../engine/home.js';
import { milestones } from '../engine/diary.js';

let pass = 0;
const ok = (v, m) => { assert.ok(v, m); pass++; };
const json = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const raw = json('home.json').styles;
const text = json('text.json').home.style;
const R = styleRules(raw);
const paint = readFileSync(new URL('../world/room-styles.js', import.meta.url), 'utf8');

// 設定
ok(R.free === 4 && R.perPick === 1, '前 4 種先開放、熟練 1 關選 1 種');
ok(Object.keys(R.items).join() === 'wall,floor,desk,bed,sofa,coffee,kitchen,bath', '8 項可以換');
const home = homeRules(json('home.json'));
ok(raw.furnitureItems.length === Object.keys(home.furniture).length && raw.furnitureItems.every((x) => home.furniture[x]), '每一樣家具都可以換');
for (const item of Object.keys(R.items)) {
  const list = raw[item] || raw.furniture, names = text.names[item] || text.names.furniture;
  ok(R.items[item].length === 20 && list.length === 20, item + ' 20 種，代號沒有重複');
  ok(text.items[item], item + ' 有名字');
  ok(R.items[item].every((s) => names[s.code]), item + ' 每一種都有名字');
  ok(new Set(Object.values(names)).size === 20 && Object.keys(names).length === 20, item + ' 名字不重複、沒有多的');
}
const furn = readFileSync(new URL('../world/furniture.js', import.meta.url), 'utf8');
ok(R.items.bed.every((s) => furn.includes("'" + s.m + "'") && s.c.length === 4 && s.c.every((c) => /^#[0-9a-f]{6}$/.test(c))), '家具的造型都有、4 個顏色');
ok(new Set(R.items.bed.map((s) => s.m)).size === 5, '5 種造型');
for (const item of ['wall', 'floor']) ok(R.items[item].every((s) => new RegExp('\\n  ' + s.p + ':').test(paint) && Array.isArray(s.c) && s.c.length), item + ' 的畫法都有');
ok(styleRules({}).free === 4 && !Object.keys(styleRules(null).items).length, '沒寫設定也不會壞');
ok(styleRules({ wall: [{ code: 'a' }, { code: 'a' }, { code: 'A-b' }, null] }).items.wall.length === 1, '亂寫的代號、重複的拿掉');

// 能不能用、還可以選幾種
const W = R.items.wall.map((s) => s.code);
ok(W.slice(0, 4).every((c) => styleOpen('wall', c, [], R)) && !styleOpen('wall', W[4], [], R), '前 4 種能用，第 5 種要解鎖');
ok(!styleOpen('wall', 'nope', [], R) && !styleOpen('nope', W[0], [], R) && styleOf('wall', 'nope', R) === null, '沒有的樣式不能用');
let b = [];
ok(JSON.stringify(stylePicks({ good: 0, total: 80 }, b, R)) === '{"used":0,"left":0,"need":1}', '還沒熟練：再熟練 1 關');
ok(stylePicks({ good: 3, total: 80 }, b, R).left === 3, '熟練 3 關：可以選 3 種');
const open = (item, code, good, at) => { const r = openStyleRecord({ id: 'o' + at, at, item, code, progress: { good, total: 80 }, builds: b, rules: R }); if (r) b = effectiveBuilds([...b, r]); return r; };
const set = (item, code, at) => { const r = setStyleRecord({ id: 's' + at, at, item, code, seq: 'q' + at, builds: b, rules: R }); if (r) b = effectiveBuilds([...b, r]); return r; };
ok(!open('wall', W[5], 0, 1), '沒有次數不能選');
ok(!open('wall', W[1], 3, 1), '本來就能用的不用選');
ok(!set('wall', W[5], 1), '還沒解鎖不能換上');
ok(open('wall', W[5], 1, 2) && styleOpen('wall', W[5], b, R), '選了就能用');
ok(!open('wall', W[6], 1, 3) && stylePicks({ good: 1, total: 80 }, b, R).need === 1, '次數用完：再熟練 1 關');
ok(!open('wall', W[5], 9, 3), '同一種不用選兩次');
ok(open('floor', R.items.floor[19].code, 2, 4) && pickedStyles(b, R).size === 2, '牆壁、地板共用次數');
ok(stylePicks({ good: 1, total: 80 }, b, R).left === 0 && stylePicks({ good: 1, total: 80 }, b, R).need === 2, '關卡變少也不會變成負的');
ok(stylePicks({ good: 2, total: 2 }, b, R).need === 0, '全部熟練過、選完了：need 0');

// 現在用的
ok(currentStyles([], R).wall === W[0] && currentStyles([], R).floor === R.items.floor[0].code, '沒換過是第 1 種');
set('wall', W[5], 10); set('wall', W[2], 11);
ok(currentStyles(b, R).wall === W[2] && currentStyles(b, R).floor === R.items.floor[0].code, '用最後換的那一種，地板沒動');
set('wall', W[5], 12);
ok(currentStyles(b, R).wall === W[5], '換回以前用過的也可以');
ok(currentStyles([{ id: 'x', at: 99, kind: 'look', key: 'room-set-z-wall-' + W[9], coins: 0, gems: {} }], R).wall === W[0], '沒解鎖的紀錄不算');
ok(open('bed', 'candy1', 3, 20) && styleOpen('bed', 'candy1', b, R) && !styleOpen('sofa', 'candy1', b, R), '家具一樣一樣分開解鎖');
ok(b.every((x) => x.coins === 0 && !Object.keys(x.gems).length && /^[a-z0-9-]{1,60}$/.test(x.key)), '不花歐巴幣和寶石、後台收得下');
ok(milestones({ builds: b, plan: [], names: {}, text: json('text.json').calendar || {}, timeZone: 'Asia/Taipei' }).length === 0, '換設計不寫日記、不跳祝賀');

// 熟練過就算
const mr = masteryRules({});
const day = 86400000;
const e = (at, score, total = 10) => ({ at, score, total });
ok(!everGood([], { rules: mr }) && !everGood([e(1, 5)], { rules: mr }), '沒寫、沒熟練：不算');
ok(everGood([e(1, 10)], { rules: mr }) && masteryOf([e(1, 10)], { rules: mr, now: 20 * day }).rank === 'learning', '14 天沒寫降級了，還是算熟練過');
ok(everGood([e(1, 10), e(2, 2), e(3, 2)], { rules: mr }), '後來退步也算');
ok(everGood([e(1, 5), e(2, 10), e(3, 10), e(4, 10)], { rules: mr }), '後來才熟練也算');

console.log('room-style: ' + pass + ' 項通過');
