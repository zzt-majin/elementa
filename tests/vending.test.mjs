// 用 Node 跑：node tests/vending.test.mjs
// 商店販賣機和飲料（2026-12-05 事件 2；engine/vending.js、engine/craft.js、engine/toys.js、avatar/walk.js）。
import { readFileSync } from 'node:fs';
import { vendingRules, hasVending, vendingRecord, vendingTarget, vendingShopState, drinkRecord, parseDrink, drinksOf, activeDrink, drinkState, formatLeft, walkTimes, floatLift, drinkPhase, VENDING_KEY } from '../engine/vending.js';
import { craftRules, placeRecord, layoutOf, sizeOf } from '../engine/craft.js';
import { ownedItems, itemRecord } from '../engine/toys.js';
import { cleanBuild, effectiveBuilds } from '../engine/build.js';
import { computeWallet, economyRules } from '../engine/economy.js';
import { milestones } from '../engine/diary.js';
import { seaAhead } from '../avatar/walk.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

const raw = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const econRaw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const V = vendingRules(raw.vending);
const C = craftRules(raw.craft);
const MIN = 60 * 1000;

// ---------- 規則 ----------
ok(V.price.coins === 100 && V.price.gems.english === 100 && Object.keys(V.price.gems).length === 1, '販賣機 100 歐巴幣＋100 黃金');
ok(econRaw.gems.english && /黃金/.test(econRaw.gems.english.name), '黃金是英語島的寶石（english）');
ok(V.drinkCoins === 30, '一瓶 30 歐巴幣');
ok(V.minutes === 20, '效果 20 分鐘');
ok(V.drinkSeconds === 3, '喝飲料約 3 秒');
ok(V.drinks.map((d) => d.code + d.effect).join() === 'sfast,gfloat,awings,cparade', '草莓快、葡萄漂浮、蘋果翅膀、蘇打餅乾排隊（2026-12-10）');
ok(V.drinks[0].times === 3, '草莓走路快 3 倍');
for (const d of V.drinks) {
  ok(d.name && d.flavor && d.icon, '飲料有名字、口味、圖示：' + d.code);
  ok(d.effect === 'parade' ? d.colors.biscuit && d.colors.pack && d.colors.button : d.colors.bottle && d.colors.fruit && d.colors.button, '飲料有瓶身、水果、按鈕顏色：' + d.code);
}
ok(V.drinks[0].colors.bottle === '#ff8fb1' && V.drinks[1].colors.bottle === '#9c6ade' && V.drinks[2].colors.bottle === '#8bd36b', '粉紅瓶、紫色瓶、綠色瓶');
const D = vendingRules({});
ok(D.price.coins === 100 && D.price.gems.english === 100 && D.drinks.length === 3 && D.minutes === 20, '沒有設定也用預設');
ok(vendingRules({ drinks: [{ code: 'x', effect: 'fly' }, { code: 'AB', effect: 'fast' }, { code: 's', effect: 'fast' }, { code: 's', effect: 'wings' }] }).drinks.map((d) => d.code + d.effect).join() === 'sfast', '效果不對、代號不對、重複的不算');
ok(vendingRules({ minutes: -5, drinkCoins: 'x' }).minutes === 20 && vendingRules({ drinkCoins: 'x' }).drinkCoins === 30, '數字不合理用預設');

// 擺放的大小和魔杖建築共用
ok(C.types.vending && C.types.vending.w === 1 && C.types.vending.h === 1 && !C.types.vending.wood && !C.types.vending.stone, '販賣機佔 1×1 格、不用木材石材');
ok(C.types.vending.name === '販賣機' && C.types.vending.colors.body, '販賣機名字和粉紅顏色');
ok(sizeOf('vending', 1, C).w === 1, '轉向也是 1×1');
ok(C.types.swing.wood === 500 && C.types.zipline.w === 3, '魔杖建築的設定沒變');

// ---------- 紀錄 ----------
const rec = vendingRecord({ id: 'v1', at: 1000, rules: V });
ok(rec.kind === 'item' && rec.key === VENDING_KEY && rec.key === 'item-vending' && rec.coins === 100 && rec.gems.english === 100, '買販賣機：item-vending，100 幣＋100 黃金');
ok(cleanBuild(rec) && cleanBuild(rec).gems.english === 100, '建設本收得下（Apps Script 不用換）');
ok(vendingTarget('math') === 'vending-math' && vendingTarget('Bad!') === '', '擺放的 target：vending-<島>');
const pl = placeRecord({ id: 'p1', at: 1001, target: vendingTarget('math'), ci: 2, cj: -3, r: 1, seq: 'abc' });
ok(pl && pl.kind === 'place' && pl.key === 'place-vending-math--abc' && cleanBuild(pl), '擺放紀錄：place-vending-<島>--<編號>');
ok(!hasVending([]) && hasVending([rec]), '有沒有販賣機');

const at = Date.UTC(2026, 11, 5, 12, 0, 0);
const ds = drinkRecord({ id: 'd1', at, code: 's', rules: V });
ok(ds.kind === 'item' && ds.coins === 30 && ds.key === 'drink-s-' + at.toString(36), '草莓飲料：drink-s-<時間 36 進位>，30 幣');
ok(/^[a-z0-9-]{1,60}$/.test(ds.key) && cleanBuild(ds), '飲料的 key 合格、建設本收得下');
ok(drinkRecord({ id: 'x', at, code: 'z', rules: V }) === null && drinkRecord({ id: 'x', at: 0, code: 's', rules: V }) === null, '口味不對、時間不對不記');
ok(parseDrink(ds).code === 's' && parseDrink(ds).at === at && parseDrink(rec) === null && parseDrink({ kind: 'place', key: ds.key }) === null, '看得出哪一筆是飲料');
const dg = drinkRecord({ id: 'd2', at: at + 25 * MIN, code: 'g', rules: V });
const da = drinkRecord({ id: 'd3', at: at + 50 * MIN, code: 'a', rules: V });
ok(drinksOf([da, rec, ds, dg]).map((d) => d.code).join('') === 'sga', '喝過的飲料照時間排');
ok(dg.key !== ds.key && da.key !== dg.key, '每一瓶的 key 都不一樣（不會被當成同一筆）');

// ---------- 效果、倒數 ----------
const list = [rec, ds];
ok(activeDrink(list, at, V)?.code === 's', '剛喝完：草莓效果');
ok(activeDrink(list, at + 18 * MIN, V)?.left === 2 * MIN, '18 分鐘後還剩 2 分鐘');
ok(activeDrink(list, at + 20 * MIN, V) === null, '20 分鐘到了效果結束');
ok(activeDrink([rec], at, V) === null, '沒喝就沒有效果');
ok(activeDrink(list, at + 5 * MIN, V).ends === at + 20 * MIN, '效果從買的那一筆時間算（換裝置、重新整理都一樣）');
ok(activeDrink([rec, ds, dg], at + 30 * MIN, V)?.code === 'g', '最後一瓶才算：葡萄');
ok(walkTimes(activeDrink(list, at, V)) === 3 && walkTimes(activeDrink([rec, dg], at + 25 * MIN, V)) === 1 && walkTimes(null) === 1, '只有草莓走路快 3 倍');

const st = (b, now, coins = 500, kid = '姐姐') => drinkState({ kid, coins, builds: b, now, rules: V });
ok(st([], at).state === 'none', '沒有販賣機不能買');
ok(st([rec], at).state === 'ready', '有販賣機、有錢：可以買');
ok(st([rec], at, 29).state === 'short' && st([rec], at, 29).short === 1, '錢不夠：還差 1 枚');
ok(st(list, at + 7 * MIN + 55 * 1000).state === 'busy' && formatLeft(st(list, at + 7 * MIN + 55 * 1000).left) === '12:05', '效果還在不能買（還剩 12:05）');
ok(st(list, at + 20 * MIN).state === 'ready', '喝完了又可以買（沒有每天上限）');
ok(st([rec], at, 500, '').state === 'locked', '沒登入不能買');

ok(formatLeft(20 * MIN) === '20:00' && formatLeft(18 * MIN + 32 * 1000) === '18:32' && formatLeft(1) === '00:01' && formatLeft(0) === '00:00' && formatLeft(65 * MIN) === '1:05:00', '倒數的寫法');

// ---------- 商店 ----------
const shop = (w, b = [], kid = '姐姐') => vendingShopState({ kid, wallet: w, builds: b, rules: V });
ok(shop({ coins: 100, gems: { english: 100 } }).state === 'ready', '剛好 100 幣＋100 黃金可以買');
const s1 = shop({ coins: 60, gems: { english: 30 } });
ok(s1.state === 'short' && s1.coins === 40 && s1.gems.english === 70, '還差 40 幣、70 黃金');
ok(shop({ coins: 999, gems: {} }).gems.english === 100, '沒有黃金：還差 100 黃金');
ok(shop({ coins: 999, gems: { english: 999 } }, [rec]).state === 'owned', '已經有了（每個小孩 1 台）');
ok(shop({ coins: 999, gems: { english: 999 } }, [], '').state === 'locked', '沒登入不能買');

// 錢包：買販賣機扣 100 幣＋100 黃金，每瓶扣 30
const econ = economyRules(econRaw);
const w0 = computeWallet({ history: [], spends: [rec, ds, dg], rules: econ });
ok(w0.coins === -160 && w0.gems.english === -100, '錢包扣掉販賣機和兩瓶飲料');

// 裝備清單不放販賣機和飲料；日記不寫
ok(ownedItems([itemRecord({ id: 'f', at: 1, code: 'frisbee' }), rec, ds]).join() === 'frisbee', '販賣機和飲料不是裝備');
const ms = milestones({ builds: [rec, ds, dg], text: text.calendar || {}, items: {}, prizes: [] });
ok(!ms.some((m) => /販賣機|飲料|vending|drink/.test(JSON.stringify(m))), '買販賣機、買飲料不寫成「打開寶箱」日記');

// ---------- 擺在哪裡 ----------
const pl2 = placeRecord({ id: 'p2', at: 5000, target: 'vending-math', ci: 4, cj: 1, r: 2, seq: 'def' });
const lay = layoutOf(effectiveBuilds([rec, pl, pl2]));
const vm = lay.crafts.find((c) => c.type === 'vending');
ok(vm && vm.island === 'math' && vm.ci === 4 && vm.cj === 1 && vm.r === 2 && vm.target === 'vending-math', '調整位置以後用最晚的那一筆');
ok(!layoutOf(effectiveBuilds([pl])).crafts.length, '沒買（只有擺放紀錄）不畫');
ok(!layoutOf(effectiveBuilds([rec])).crafts.length, '買了還沒放不畫');
ok(Object.keys(layoutOf(effectiveBuilds([rec, pl])).originals).length === 0, '販賣機不會被當成測驗塔那三棟');

// ---------- 動畫的數字 ----------
ok(drinkPhase(0, V).phase === 'raise' && drinkPhase(1.2, V).phase === 'drink' && drinkPhase(2.6, V).phase === 'cheer' && drinkPhase(3, V).phase === 'done', '喝飲料：舉起來、喝、慶祝、結束');
ok(drinkPhase(2.2, V).tilt > drinkPhase(0.7, V).tilt, '喝的時候瓶子越來越斜');
ok(floatLift(10, V, 10) === 0 && Math.abs(floatLift(20, V, 0) - (0.45 + Math.sin(20 * 2.2) * 0.12)) < 1e-9, '漂浮：慢慢浮起來、上下輕飄');
let lo = Infinity; let hi = -Infinity;
for (let t = 1; t < 10; t += 0.05) { const y = floatLift(t, V, 0); lo = Math.min(lo, y); hi = Math.max(hi, y); }
ok(lo > 0.3 && hi < 0.6, '漂浮高度在 0.33～0.57 公尺之間');

// ---------- 漂到海邊 ----------
const area = { grounds: [{ type: 'circle', cx: 0, cz: 0, r: 10 }, { type: 'strip', ax: 9, az: 0, bx: 30, bz: 0, half: 1.5 }] };
ok(seaAhead({ x: 0, z: 9.4 }, { x: 0, z: 1 }, area) === true, '島邊往海走：是海');
ok(seaAhead({ x: 0, z: 5 }, { x: 0, z: 1 }, area) === false, '島中間：不是海');
ok(seaAhead({ x: 9.4, z: 0 }, { x: 1, z: 0 }, area) === false, '往橋走：不是海（還是要走橋）');
ok(seaAhead({ x: 0, z: 9.4 }, { x: 0, z: 0 }, area) === false, '沒按方向：不算');
ok(seaAhead({ x: 20, z: 1.3 }, { x: 0, z: 1 }, area) === true, '橋邊往海走：是海');

// ---------- 文字 ----------
const VT = text.vending || {};
for (const k of ['shopName', 'shopBlurb', 'shopBuy', 'shopOwned', 'shopShort', 'door', 'title', 'lead', 'buy', 'busy', 'short', 'timer', 'effectFast', 'effectFloat', 'effectWings', 'seaGoddess', 'placeHere', 'placeHint', 'placeCancel', 'bought', 'drank', 'ended', 'sheetVending', 'sheetDrink']) ok(typeof VT[k] === 'string' && VT[k].length, '文字：vending.' + k);
ok(/{left}/.test(VT.busy) && /{left}/.test(VT.timer) && /{icon}/.test(VT.timer), '倒數的文字有 {icon}、{left}');
ok(VT.seaGoddess.includes('海邊很危險') && VT.seaGoddess.includes('不可以用漂的過去'), '女神說「海邊很危險，不可以用漂的過去」');
ok(text.walletLog?.vending && text.walletLog?.drink, '收支明細：買販賣機、飲料');

console.log(fail.length ? 'vending：失敗 ' + fail.length + ' 項：\n- ' + fail.join('\n- ') : 'vending: ' + pass + ' 項通過');
if (fail.length) process.exit(1);
