// tests/rides.test.mjs：橋旁邊的設施是哪一種、多快、尺寸、日記（engine/rides.js，2026-12-23 家長 ok）
import { readFileSync } from 'node:fs';
import { SFX_TYPES } from '../world/sfx.js';
import { rideOrder, rideAt, rideSeconds, rideRules, gondolaGeo, GONDOLA, CANNON, inBarrel, arcHigh, arcAt, flyLean, PORTAL, ringY, fade } from '../engine/rides.js';
import { craftRules, layoutOf, ziplineRecord } from '../engine/craft.js';
import { playRules, playRecord, playsOf, firstPlayType } from '../engine/playground.js';
import { effectiveBuilds } from '../engine/build.js';
import { milestones } from '../engine/diary.js';
import { TALLEST, SEAT_UP } from '../engine/headroom.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const toys = json('config/toys.json');
const text = json('config/text.json');
const C = craftRules(toys.craft);
const R = playRules(toys.play);

// ---- 哪一種：照蓋的先後，不看是哪一座橋 ----
ok(C.rides[0].code === 'zipline' && C.rides[0].name === '溜索' && C.rides[0].colors.deck === C.types.zipline.colors.deck, '第 1 座是溜索，顏色照舊');
ok(C.rides[1].code === 'gondola' && C.rides[1].name === '觀光纜車' && C.rides[1].tip && C.rides[1].colors.main, '第 2 座是觀光纜車');
ok(C.types.zipline.wood === 1000 && C.types.zipline.stone === 1000, '價錢照舊');
const zip = (bridge, at) => ziplineRecord({ id: 'z' + at, at, bridge, side: 1, n: 1, rules: C });
const list = [zip('math-social', 4000), zip('math-chinese', 9000), zip('math-science', 2000)];
const lay = layoutOf(effectiveBuilds(list));
const order = rideOrder(lay.ziplines);
ok(order.get('math-science') === 0 && order.get('math-social') === 1 && order.get('math-chinese') === 2, '照蓋的時間排，不照存的順序');
ok(rideAt(order.get('math-social'), C).code === 'gondola', '以前蓋好的第 2 座自動變成纜車');
ok(rideAt(99, C).code === 'zipline' && rideOrder(null).size === 0, '清單外面的用溜索');
ok(craftRules({}).rides.length === 1 && craftRules({ rides: [{ code: 'gondola' }, { code: 'X!' }] }).rides.map((r) => r.code).join() === 'zipline,gondola', '設定亂寫：第 1 座還是溜索');

// ---- 速度 ----
const t = (times) => rideSeconds(52, 5.04, times);
ok(Math.abs(R.rides.gondola.times / R.zipline.times - 1.15) < 1e-9, '纜車比溜索快 15%');
ok(Math.abs(t(3) / t(3.45) - 1.15) < 1e-9 && rideSeconds(0.1, 5, 3) === 0.5, '時間照速度算，最少 0.5 秒');
const bad = rideRules({ gondola: { times: 'x', camRide: { distance: -3 }, eye: 5 } }).gondola;
ok(bad.times === 3.45 && bad.camRide.distance === 9 && bad.eye.up === 1.6, '亂填用預設');

// ---- 纜車的尺寸 ----
const G = gondolaGeo(8);
ok(G.edge < G.deck + 1.45 && G.dock - G.L / 2 >= G.deck + 1.45 && G.dock - G.L / 2 < G.deck + 1.7, '車廂停在高台前面，跨一步就上車');
ok(GONDOLA.T - 0.03 > TALLEST + GONDOLA.bench.y, '戴最高的帽子坐著、站著都不會碰到車頂');
ok(Math.abs(GONDOLA.bench.y + SEAT_UP - 0.52) < 0.01, '坐在椅墊上面');
ok(Math.abs(GONDOLA.bench.x) + 0.2 < GONDOLA.W / 2 && R.rides.gondola.camClose.distance + GONDOLA.bench.x < GONDOLA.W / 2, '椅子和車廂裡的鏡頭都在車廂裡面');

// ---- 人體大砲 ----
ok(C.rides[2].code === 'cannon' && rideAt(order.get('math-chinese'), C).name === '人體大砲', '第 3 座是人體大砲');
ok(Math.abs(R.rides.cannon.times / R.zipline.times - 1.3) < 1e-9, '大砲比溜索快 30%');
ok(R.rides.cannon.party.curls > 0 && R.rides.cannon.party.flakes === 90 && C.rides[2].colors.paper?.length >= 4 && SFX_TYPES.includes('cannon'), '發射有彩帶（數量、顏色）和聲音');
ok(rideRules({ cannon: { party: { flakes: 9999 } } }).cannon.party.flakes <= 200, '彩帶寫太多會擋住，平板才不會慢');
ok(CANNON.px === -CANNON.x, '這邊的大砲對到對面（轉 180 度）的彈簧墊');
const mz = inBarrel(CANNON.up, CANNON.muzzle);
ok(mz.y > CANNON.deck && CANNON.peek + 1.66 - 0.35 > CANNON.muzzle && CANNON.hide + 2.05 < CANNON.muzzle + 0.15, '探頭時頭在砲口外面，躲好時在砲管裡');
const p0 = { x: 0, y: 3, z: 0 }, p1 = { x: 0, y: 1, z: 48 };
const hi = arcHigh(48, 2);
const v0 = arcAt(p0, p1, hi, 0.001);
ok(Math.abs(Math.atan2(v0.y - 3, v0.z) - CANNON.aim) < 0.02, '飛出去的方向和砲管一樣');
ok(arcAt(p0, p1, hi, 1).z === 48 && Math.abs(arcAt(p0, p1, hi, 1).y - 1) < 1e-9 && arcAt(p0, p1, hi, 0.5).y > 10, '落在彈簧墊上，中間最高');
ok(Math.abs(flyLean(0) - (Math.PI / 2 - CANNON.aim)) < 1e-9 && Math.abs(flyLean(0.6) - Math.PI / 2) < 1e-9 && flyLean(1) === 0, '跟著砲管出去、趴著飛、腳先著地');

// ---- 傳送門 ----
ok(C.rides.map((r) => r.code).join() === 'zipline,gondola,cannon,portal' && C.rides[3].name === '傳送門', '第 4 座是傳送門');
ok(Math.abs(R.rides.portal.times / R.zipline.times - 1.45) < 1e-9 && t(R.rides.portal.times) < t(R.rides.cannon.times) && t(R.rides.cannon.times) < t(R.rides.gondola.times), '傳送門比溜索快 45%，一座比一座快');
ok(PORTAL.crown - 0.13 - PORTAL.floor > TALLEST, '戴最高的帽子也不會碰到金圈');
let low = 9, high2 = 0;
for (let e = 0; e <= 1; e += 0.01) { low = Math.min(low, ringY(e)); high2 = Math.max(high2, ringY(e)); }
ok(low < 0.85 && high2 > 3.35 && Math.abs(ringY(0) - ringY(1)) < 1e-9 && high2 < PORTAL.crown, '光圈從頭掃到腳，停在上面');
ok(fade(0) === 1 && fade(1) === 0 && fade(0.5) < 1 && fade(0.5) > 0, '慢慢變成光點');

// ---- 第一次玩、日記 ----
const first = playRecord({ id: 'p', at: 9500, type: 'gondola' });
ok(first.key === 'play-gondola' && firstPlayType(first) === 'gondola' && playsOf([first]).first.gondola === 9500, '第一次坐纜車的紀錄');
const ms = milestones({ builds: [...list, first], plan: [{ key: 'math-social', from: 'math', to: 'social' }], names: { math: '數學島', social: '社會島' }, text: text.calendar, crafts: { zipline: '溜索' }, rides: C.rides });
const line = (id) => ms.find((x) => x.id === id);
ok(line('craft-zipline-math-science').line.includes('溜索') && line('craft-zipline-math-social').line.includes('觀光纜車') && line('craft-zipline-math-social').body.includes('觀光纜車'), '日記寫對是哪一種');
ok(line('play-gondola').line.includes('第一次玩觀光纜車'), '日記：第一次玩觀光纜車');

// ---- 文字 ----
const T = text.toys;
for (const r of C.rides.slice(1)) for (const k of ['playRideHint', 'playRideHintTouch']) ok(T[k][r.code], r.code + ' 的提示');
ok(['Up', 'Open', 'Sit', 'Go', 'Here', 'Done'].every((k) => T.playRide['gondola' + k]) && T.playRide.gondolaCams.length === 3 && T.playRide.gondolaDone.includes('{to}') && T.buildRideTip.includes('{name}'), '文字都有');
ok(['Up', 'Helmet', 'Peek', 'Aim', 'Ready', 'Boom', 'Fly', 'Bounce', 'Land', 'Ten', 'Done'].every((k) => T.playRide['cannon' + k]) && T.playRide.cannonCams.length === 3, '大砲的文字都有');
ok(['Up', 'On', 'Beam', 'Fly', 'Here', 'Spin', 'Done'].every((k) => T.playRide['portal' + k]) && T.playRide.portalCams.length === 3, '傳送門的文字都有');

// ---- 摩天輪、旋轉木馬不能用 ride 這個名字（2026-12-25：被當成纜車，畫面整個停住） ----
const pm = readFileSync(new URL('../world/play-mode.js', import.meta.url), 'utf8');
const park = pm.slice(pm.indexOf('function refreshParkRideButtons'), pm.indexOf('坐在書桌看書（2026-12-23 家長 ok；小木屋房間裡'));
ok(park.length > 1000 && park.includes('park: ride') && !/\bst\.ride\b|state\.ride\b|^\s+ride,$/m.test(park), '遊樂園的設施記在 park，不是 ride');

console.log(`rides: ${pass} 項通過`);
