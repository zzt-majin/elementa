// tests/skateboard.test.mjs：滑板（engine/skateboard.js、engine/hotbar.js 的腳下道具、日記）
import { readFileSync } from 'node:fs';
import { skateRules, isBoard, rideBoost, boardPaletteOf, boardHistory, currentBoard, boardPrice, boardState, boardRecord, hasRidden, firstRideRecord, isFirstRide, createSkateState, skatePose, FIRST_RIDE_KEY, trackRules, trackStep } from '../engine/skateboard.js';
import { pressSlot, barView, hotbarRules } from '../engine/hotbar.js';
import { toyRules, shopItems, itemShopState } from '../engine/toys.js';
import { salonRules, salonHistory } from '../engine/salon.js';
import { milestones } from '../engine/diary.js';
import { stepPrincessPose, createMotionState } from '../avatar/slots.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));

const toys = json('config/toys.json');
const text = json('config/text.json');
const salonCfg = json('config/salon.json');
const R = skateRules(toys.skateboard);
const T = toyRules(toys);
const SR = salonRules(salonCfg);

// 設定
ok(R.times === 2, '比走路快 2 倍');
ok(R.palettes.length === 12, '造型室 12 組顏色');
ok(R.palettes.every((p) => /^#[0-9a-f]{6}$/i.test(p.deck) && /^#[0-9a-f]{6}$/i.test(p.wheel) && p.name), '每組都有板面、輪子顏色和名字');
ok(skateRules({ times: 99, palettes: 'x' }).times === 2 && skateRules({}).palettes.length === 1, '亂填用預設');
const item = T.items.find((i) => i.code === 'skateboard');
ok(item && item.type === 'board' && item.price === 300, '商店道具：滑板 300 歐巴幣');
ok(shopItems(T).some((i) => i.code === 'skateboard'), '出現在商店「道具」');
ok(itemShopState(item, { kid: 'a', coins: 500, builds: [{ id: '1', at: 1, kind: 'item', key: 'item-skateboard', coins: 300, gems: {} }] }).state === 'owned', '只買一次（買過就是「已經有了」）');
ok(isBoard(T.items, 'skateboard') && !isBoard(T.items, 'bell'), '滑板是腳下的道具，鈴鐺不是');
ok(toys.hotbar.defaults[5] === 'skateboard', '快捷列預設第 6 格是滑板');

// 速度：和草莓飲料比，照快的那個
ok(rideBoost(1, 2) === 2, '溜滑板 2 倍');
ok(rideBoost(3, 2) === 3, '喝草莓飲料 3 倍：照快的，不疊加');
ok(rideBoost(undefined, 2) === 2, '沒有 boost 當 1');

// 快捷列：按了切換踩上／下來，手上拿的不動
const items = T.items;
let r = pressSlot('skateboard', { held: 'frisbee', owned: ['frisbee', 'skateboard'], items, riding: false });
ok(r.act === 'ride' && r.code === 'skateboard', '按滑板那一格：踩上去');
r = pressSlot('skateboard', { held: 'frisbee', owned: ['frisbee', 'skateboard'], items, riding: true });
ok(r.act === 'getOff', '再按一次：下來');
ok(pressSlot('skateboard', { owned: [], items }).why === 'notOwned', '還沒買：提示還沒有');
ok(pressSlot('bell', { held: '', owned: ['bell', 'skateboard'], items, riding: true }).act === 'use', '踩著滑板還能拿鈴鐺');
const bar = hotbarRules(toys.hotbar, items).defaults;
let view = barView(bar, { held: 'bell', owned: ['bell', 'skateboard'], items, riding: true });
ok(view[5].held && view[1].held, '踩著滑板：滑板那一格和手上的鈴鐺都亮');
view = barView(bar, { held: '', owned: ['skateboard'], items, riding: false });
ok(view[5].owned && !view[5].held, '沒踩：滑板那一格不亮');

// 造型室：換顏色
const B = (key, at = 1, coins = 50) => ({ id: key, at, kind: 'look', key, coins, gems: { math: 5 } });
ok(boardPaletteOf(B('sk8-abc-3')) === 3 && boardPaletteOf(B('sty-abc')) === -1 && boardPaletteOf({ kind: 'place', key: 'sk8-a-1' }) === -1, '認得換滑板顏色的紀錄');
const list = [B('sk8-a-2', 10), B('sk8-b-7', 20), B('sty-zzz', 30)];
ok(boardHistory(list).length === 2 && currentBoard(list, R) === 7, '現在的顏色是最後一次換的');
ok(currentBoard([], R) === 0 && currentBoard([B('sk8-a-99', 1)], R) === 0, '沒換過或超過組數：第 1 組');
ok(salonHistory([B('sk8-a-2', 10)], SR).length === 0, '換滑板顏色不算進換公主造型');
const price = boardPrice({ kid: 'a', builds: [], salon: SR });
ok(price.coins === SR.price.coins && price.gemCount === SR.price.gemCount, '價錢和換公主造型一樣（salon.json 的 price）');
ok(SR.price.gemPool.includes(price.gemCode), '隨機寶石從 gemPool 抽');
ok(boardState({ kid: '', salon: SR }).state === 'locked', '沒登入不能換');
ok(boardState({ kid: 'a', salon: SR, owned: false }).state === 'notOwned', '還沒買滑板不能換');
ok(boardState({ kid: 'a', salon: SR, owned: true, wallet: { coins: 999, gems: { math: 9, english: 9 } } }).state === 'ready', '夠就可以換');
const short = boardState({ kid: 'a', salon: SR, owned: true, wallet: { coins: 10, gems: {} } });
ok(short.state === 'short' && short.short.coins === 40, '不夠：說還差多少');
const rec = boardRecord({ id: 'x', at: 1700000000000, palette: 4, price, rules: R });
ok(rec.kind === 'look' && /^sk8-[0-9a-z]+-4$/.test(rec.key) && rec.coins === 50 && /^[a-z0-9-]{1,60}$/.test(rec.key), '紀錄：kind look、key 符合後台格式');
ok(boardRecord({ id: 'y', at: 1700000000000, palette: 4, price, rules: R, existing: [rec] }).key !== rec.key, 'key 重複會換一個');
ok(boardRecord({ palette: 12, rules: R }) === null && boardRecord({ palette: -1, rules: R }) === null, '沒有這一組不記');

// 第一次溜：日記
ok(!hasRidden([]) && hasRidden([firstRideRecord({ id: 'r', at: 5 })]), '第一次溜的紀錄');
const fr = firstRideRecord({ id: 'r', at: Date.UTC(2026, 11, 13, 4) });
ok(fr.key === FIRST_RIDE_KEY && fr.kind === 'place' && isFirstRide(fr), 'kind place、key play-skateboard');
const ms = milestones({ builds: [fr], text: text.calendar, timeZone: 'Asia/Taipei' });
ok(ms.some((m) => m.title === '第一次溜滑板！' && m.line === '12/13 第一次溜滑板！'), '日記寫「第一次溜滑板！」');

// 姿勢：膝蓋微彎、隔一段時間蹬一下、停下來不蹬
const st = createSkateState();
let p = skatePose(st, 0.016, 0, R);
ok(p.kneeLX > 0.2 && p.kneeRX > 0.2 && p.pushing === 0, '站在板子上膝蓋微彎');
let pushed = 0;
let maxBack = 0;
for (let i = 0; i < 300; i++) { p = skatePose(st, 0.02, 4, R); if (p.pushing > 0.5) pushed++; maxBack = Math.max(maxBack, p.legRX); }
ok(pushed > 0 && maxBack > 0.5, '在動的時候會用右腳往後蹬');
const st2 = createSkateState();
let still = 0;
for (let i = 0; i < 300; i++) { p = skatePose(st2, 0.02, 0, R); if (p.pushing > 0) still++; }
ok(still === 0, '停著的時候不蹬');
const walk = stepPrincessPose(createMotionState(), 0.016, 0);
ok(Object.keys(walk).every((k) => k in p), '姿勢欄位和走路的一樣（小公主模型可以直接套）');

// 沙灘上的輪子痕跡（2026-12-13 家長試玩意見）
const TR = trackRules(toys.skateboard.tracks);
ok(TR.step > 0 && TR.gauge > 0 && TR.max >= 2 && /^#[0-9a-f]{6}$/i.test(TR.color), 'config/toys.json 有輪子痕跡的設定');
ok(trackRules({ step: -1, color: 'red', max: 'x' }).step === 0.18 && trackRules({ color: 'red' }).color === '#b8915a', '輪子痕跡亂填用預設');
let tk = trackStep(null, { x: 0, z: 0 }, 0, TR);
ok(tk.segs.length === 0 && tk.last.x === 0, '剛開始只記位置');
ok(trackStep(tk.last, { x: 0, z: TR.step / 2 }, 0, TR).segs.length === 0, '滑不到一段不留');
tk = trackStep(tk.last, { x: 0, z: 0.4 }, 0, TR);
ok(tk.segs.length === 2 && tk.last.z === 0.4, '滑一段留左右兩條');
ok(Math.abs(tk.segs[0].x - TR.gauge) < 1e-9 && Math.abs(tk.segs[1].x + TR.gauge) < 1e-9 && tk.segs.every((g) => Math.abs(g.z - 0.2) < 1e-9 && Math.abs(g.len - 0.4) < 1e-9 && g.angle === 0), '往前滑：兩條線在左右、長度等於滑的距離');
const tk2 = trackStep({ x: 0, z: 0 }, { x: 0.5, z: 0 }, Math.PI / 2, TR, 2);
ok(Math.abs(tk2.segs[0].angle - Math.PI / 2) < 1e-9 && Math.abs(tk2.segs[0].z + TR.gauge * 2) < 1e-9 && Math.abs(tk2.segs[0].width - TR.width * 2) < 1e-9, '往右滑：線轉向、左右照小公主大小');
const jumped = trackStep({ x: 0, z: 0 }, { x: 5, z: 0 }, 0, TR);
ok(jumped.segs.length === 0 && jumped.last.x === 5, '一下跳太遠（傳送）不畫');

// 文字
const TY = text.toys;
ok(['rideOn', 'rideOnTouch', 'rideOff', 'rideNoHarvest', 'rideNoBuild', 'rideUse', 'rideStop', 'riding', 'ridingLine'].every((k) => TY[k]), 'text.json 的 toys 有滑板的文字');
ok(['groupBoard', 'boardCost', 'boardApply', 'boardSame', 'boardDone'].every((k) => text.salon[k]), 'text.json 的 salon 有換滑板顏色的文字');

console.log(`skateboard: ${pass} 項通過`);
