// 用 Node 跑：node tests/dragon.test.mjs
// 黑龍（2026-12-10 家長決定）：價錢（歐巴幣＋黃金＋鑽石）、固定每天 100、佔一個寵物名額、可以買好幾隻、
// 龍專用的 20 組配色（連眼睛一起換）、日記、停下來的動作（起飛、搖尾巴、拍翅膀）、怎麼飛、肚子餓去島邊。
import { readFileSync } from 'node:fs';
import { petRules, ownedPets, petFees, shopState, petRecord, petMax, paletteSet, lookRecord, isDragon, breedFee, dragonConf } from '../engine/pets.js';
import { islandFlight, bellFlight, flightAt, islandOf, edgeSpot } from '../engine/dragon.js';
import { trickKind, pickTrick, trickMods } from '../avatar/pet-tricks.js';
import { computeWallet, economyRules } from '../engine/economy.js';
import { milestones } from '../engine/diary.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const read = (p) => JSON.parse(readFileSync(new URL('../config/' + p, import.meta.url), 'utf8'));
const rules = petRules(read('pets.json'));
const world = read('world.json');
const text = read('text.json');
const D = rules.breeds.find((b) => b.code === 'dragon');
const tz = 'Asia/Taipei';
const at = (iso) => Date.parse(iso);

// 設定
ok(D && D.name === '黑龍' && D.look === 'dragon' && D.voice === 'dragon', '商店有黑龍，樣子和叫聲是龍的');
ok(D.price === 1000 && D.gems.english === 200 && D.gems.math === 200, '1000 歐巴幣＋200 黃金＋200 鑽石');
ok(D.fee === 100 && breedFee(D, rules) === 100 && breedFee(rules.breeds[0], rules) === 10, '每天固定 100；其他寵物照 10%');
ok(Math.abs(D.size / rules.breeds.find((b) => b.code === 'tudog').size - 6) < 1e-9, '大小是臺灣土狗的 6 倍');
ok(isDragon(D) && isDragon('dragon') && !isDragon(rules.breeds[0]), '認得黑龍');
ok(rules.breeds.filter((b) => b.code !== 'dragon').every((b) => b.fee === null && Object.keys(b.gems).length === 0), '其他寵物不用寶石、沒有固定費用');
ok(petRules({ breeds: [{ code: 'a', name: 'A', price: 1, gems: { math: -3, 'x!': 5 }, fee: -1, size: 20 }] }).breeds[0].fee === null && Object.keys(petRules({ breeds: [{ code: 'a', name: 'A', price: 1, gems: { math: -3 } }] }).breeds[0].gems).length === 0, '不合理的寶石、費用不算');
ok(petRules({ breeds: [{ code: 'a', name: 'A', price: 1, size: 20 }] }).breeds[0].size === 1, '太大的用預設');

// 配色
const pal = paletteSet(D, rules);
ok(pal.length === 20 && pal.every((c) => c.body && c.dark && c.light && c.eye), '龍專用 20 組（身體、角和星星、肚皮、眼睛）');
ok(paletteSet(rules.breeds[0], rules) === rules.palettes.dog && rules.palettes.dog.every((c) => !c.eye), '狗的配色不變（不換眼睛）');

// 買
const rec = petRecord({ id: 'd1', at: at('2026-12-10T10:00:00+08:00'), breed: D, name: '小黑', rules, builds: [] });
ok(rec.key === 'pet-dragon' && rec.coins === 1000 && rec.gems.english === 200 && rec.gems.math === 200 && rec.name === '小黑', '買的紀錄：花歐巴幣和寶石');
const rec2 = petRecord({ id: 'd2', at: at('2026-12-10T11:00:00+08:00'), breed: D, name: '小紫', rules, builds: [rec] });
ok(rec2.key === 'pet-dragon-2', '可以買第二隻黑龍');
const w = computeWallet({ history: [], spends: [rec], rules: economyRules({ earn: { firstLoginGift: 0 } }) });
ok(w.coins === -1000 && w.gems.english === -200 && w.gems.math === -200, '錢包扣歐巴幣、黃金、鑽石');
const st = (o) => shopState(D, { kid: '姐姐', owned: [], max: 3, ...o });
ok(st({ coins: 1000, gems: { english: 200, math: 200 } }).state === 'ready', '都夠就可以買');
const s1 = st({ coins: 1000, gems: { english: 150, math: 200 } });
ok(s1.state === 'short' && s1.short === 0 && s1.shortGems.english === 50 && !s1.shortGems.math, '黃金不夠：還差 50 黃金');
const s2 = st({ coins: 900, gems: {} });
ok(s2.state === 'short' && s2.short === 100 && s2.shortGems.math === 200, '歐巴幣和鑽石都不夠');
const three = ownedPets([rec, rec2, petRecord({ id: 'd3', at: 1, breed: rules.breeds[0], name: '阿黃', rules, builds: [] })], rules);
ok(st({ coins: 9999, gems: { english: 999, math: 999 }, owned: three, max: petMax([], rules) }).state === 'full', '黑龍佔寵物名額：三隻就買滿');
ok(shopState(rules.breeds[0], { kid: '姐姐', coins: 100, owned: [], max: 3 }).state === 'ready', '買狗不用寶石');

// 每天的費用
const fees = petFees({ builds: [rec], rules, now: at('2026-12-13T09:00:00+08:00'), timeZone: tz });
ok(fees.total === 300 && fees.pets[0].days === 3, '買的那天不扣，隔天開始每天 100');
ok(ownedPets([rec], rules)[0].fee === 100, '商店每天總費用算 100');

// 換顏色
const pet = ownedPets([rec], rules)[0];
const look = lookRecord({ id: 'l1', at: at('2026-12-11T10:00:00+08:00'), pet, palette: 5, rules });
ok(look && look.gems.math === 10, '換顏色和其他寵物一樣 10 鑽石');
const after = ownedPets([rec, look], rules)[0];
ok(after.look.colors.body === pal[4].body && after.look.colors.eye === pal[4].eye && D.colors.eye === '#f2a93b', '換成第 5 組，眼睛也換（設定不被改掉）');

// 日記
const ms = milestones({ builds: [rec], text: text.calendar, timeZone: tz, breeds: { dragon: '黑龍' } });
ok(ms.length === 1 && ms[0].line.includes('黑龍') && ms[0].line.includes('小黑'), '買到黑龍寫日記');

// 停下來的動作
ok(trickKind(D) === 'dragon' && trickKind('cat') === 'cat' && trickKind('tudog') === 'dog', '黑龍有自己的動作清單');
const names = new Set();
for (let i = 0; i < 300; i++) { const t = pickTrick({ ...world.pets.tricks, chance: 1 }, 'dragon'); if (t) names.add(t.name); }
ok([...names].sort().join() === 'flap,fly,wag', '黑龍會起飛、搖尾巴、拍翅膀（不轉圈、不衝）');
const flap = trickMods({ name: 'flap', t: 1, dur: 2 });
ok(flap.flap > 0.9 && trickMods({ name: 'wag', t: 1, dur: 2 }).flap === 0 && trickMods({ name: 'wag', t: 1, dur: 2 }).wagMul > 2, '拍翅膀、搖尾巴的身體變化');

// 怎麼飛
const dc = rules.dragon;
ok(dc.fly.height === 10 && dc.bell.radius === 7 && dc.edge === 3, '飛的數字照設定');
ok(dragonConf({ fly: { height: -5, speed: 'x' } }).fly.height === 9 && dragonConf().fly.speed === 7, '不合理的飛行數字用預設');
const island = { cx: 10, cz: -5, r: 12 };
const from = { x: 14, z: -5 };
const f = islandFlight(from, island, dc.fly);
const startP = flightAt(f, 0), endP = flightAt(f, f.duration + 0.1);
ok(startP.y === 0 && endP.done && Math.hypot(endP.x - from.x, endP.z - from.z) < 1e-6 && endP.y === 0, '從原地起飛、繞完回原地降落');
let maxY = 0, minR = Infinity, maxR = 0, ang = 0, prev = null;
for (let t = 0; t < f.duration; t += 0.05) {
  const p = flightAt(f, t);
  maxY = Math.max(maxY, p.y);
  if (p.y > dc.fly.height - 1e-6) {
    const r = Math.hypot(p.x - island.cx, p.z - island.cz);
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    const a = Math.atan2(p.x - island.cx, p.z - island.cz);
    if (prev !== null) { let da = a - prev; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; ang += da; }
    prev = a;
  }
}
ok(Math.abs(maxY - 10) < 1e-6, '飛到 10 公尺高');
ok(minR > 13.5 && maxR < 14.1, '繞的圈在島邊緣外 2 公尺');
ok(Math.abs(Math.abs(ang) - 2 * Math.PI) < 0.3, '剛好繞一整圈');
ok(f.duration > 10 && f.duration < 20, '繞一圈大約 10～20 秒');
const mid = flightAt(f, f.duration / 2);
ok(!mid.done && mid.lift > 0.99 && Number.isFinite(mid.heading), '飛到一半在高空，有方向');
const pr = { x: -20, z: 30 };
const b = bellFlight(from, pr, dc.bell);
const atRoar = flightAt(b, b.roarAt + 0.01);
ok(b.roarAt > 0 && b.roarAt < b.duration && Math.abs(Math.hypot(atRoar.x - pr.x, atRoar.z - pr.z) - 7) < 0.2 && Math.abs(atRoar.y - 8) < 1e-6, '搖鈴：飛到小公主頭上 8 公尺、半徑 7 公尺的圈才吼');
const bEnd = flightAt(b, b.duration);
ok(bEnd.done && Math.hypot(bEnd.x - from.x, bEnd.z - from.z) < 1e-6, '繞完飛回原地');

// 島邊
const circles = [{ cx: 0, cz: 0, r: 20 }, { cx: 50, cz: 0, r: 15 }];
ok(islandOf(circles, { x: 48, z: 3 }).cx === 50 && islandOf(circles, { x: 26, z: 0 }).cx === 0, '在哪一座島（在橋上就算最近的那座）');
const e = edgeSpot(circles, { x: 5, z: 0 }, 3);
ok(Math.abs(e.x - 17) < 1e-9 && Math.abs(e.z) < 1e-9, '肚子餓：去最近的島邊、離邊緣 3 公尺');
ok(Math.hypot(edgeSpot(circles, { x: 0, z: 0 }, 3).x, edgeSpot(circles, { x: 0, z: 0 }, 3).z) === 17, '站在正中間也找得到島邊');

// 畫面文字
const S = text.shop || {};
ok(['gemsPlus', 'shortGems', 'dragonBell'].every((k) => typeof S[k] === 'string' && S[k]), '畫面文字都在 config/text.json');

console.log(`dragon: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
