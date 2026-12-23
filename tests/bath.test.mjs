// tests/bath.test.mjs：小木屋的浴室洗澡（engine/bath.js、config/home.json 的 fun.bath，2026-12-23 家長 ok）
import { readFileSync } from 'node:fs';
import { bathGeo, bathRules, bathAt, bathLimbs, curtainAt, dropAt, BATH_STEPS, BATH_DEFAULTS, GATHER } from '../engine/bath.js';
import { FUN_FURN, WAIST, lieSkirt } from '../engine/home-fun.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const H = json('config/home.json');
const T = json('config/text.json').home.fun;
const R = bathRules(H.fun.bath);
const size = { w: H.furniture.bath.w, d: H.furniture.bath.h };

ok(BATH_STEPS.every((s) => T.bath[s] && R[s] === H.fun.bath[s]) && T.bathCams.length === 2 && H.fun.bath.cams.near && H.fun.bath.cams.all, '每一步都有文字、秒數、鏡頭');
ok(['bathHint', 'bathHintTouch', 'bathStop', 'bathStopTouch', 'bathDone'].every((k) => T[k]) && T.door.bath && FUN_FURN.bath.front, '按鈕、提示');
ok(Object.keys(BATH_DEFAULTS).every((k) => bathRules({ [k]: 'x' })[k] === BATH_DEFAULTS[k]) && bathRules(null).cams.near.distance > 0, '亂填就用預設');

for (const low of [true, false]) {
  const G = bathGeo(size, low);
  const r = G.rail;
  ok(r.x0 > -size.w / 2 && r.z0 > -size.d / 2 && r.x1 < size.w / 2 && r.z1 < size.d / 2, '門簾桿沒有超出浴室');
  ok(r.x0 < G.bx - G.bw / 2 && r.x1 > G.bx + G.bw / 2 && r.z0 < G.bz - G.bd / 2 && r.z1 > G.bz + G.bd / 2, '門簾圍得住整個浴缸');
  ok(G.stand[1] > r.z1 + 0.3 && G.stand[1] < size.d / 2, '跳進去以前站在門簾外面');
  // 跳過去的時候：頭（拿掉帽子 2.06 公尺）不會撞到門簾桿，屁股比浴缸邊高
  const k = (G.stand[1] - r.z1) / (G.stand[1] - G.seat[2]);
  const y = G.seat[1] * k + Math.sin(k * Math.PI) * 0.42;
  ok(y + 2.06 < r.top, '頭不會撞到門簾桿');
  ok(G.seat[1] + WAIST > G.water && G.seat[1] + 0.6 < G.water, '坐在水裡，腰以上露出來');
}
ok(curtainAt(0).front === 0 && curtainAt(1).front === 1 && curtainAt(1).side === 1 && GATHER < 0.2, '門簾收起來、全部拉上');

// 每一步接得起來，不會突然跳一下
let last = null;
for (const step of BATH_STEPS) {
  const n = Math.round(R[step] * 60);
  for (let i = 0; i <= n; i++) {
    const s = bathAt(step, i / n, i / 60);
    if (last) for (const k of ['curtain', 'sit', 'wave', 'steam', 'foam', 'tuck']) ok(Math.abs(s[k] - last[k]) < 0.16, step + '：' + k + ' 不會突然跳一下');
    ok(Object.values(bathLimbs(s, i / 60)).flat().every(Number.isFinite), '手腳都是數字');
    last = s;
  }
}
ok(BATH_STEPS.every((st) => bathAt(st, 0.5, 1).sit === 1 || ['ready', 'jump', 'out'].includes(st)), '洗澡時都坐在浴缸裡');
ok(bathAt('bath', 0.5, 3).curtain === 1 && bathAt('bath', 0.5, 3).steam === 1 && bathAt('open', 1, 1).curtain === 0 && bathAt('open', 1, 1).foam === 1, '門簾全部拉上、冒水蒸氣；打開時頭上有泡泡');
ok(!bathAt('jump', 0.5, 0).hat && !bathAt('bath', 0.5, 0).hat && bathAt('out', 1, 1).hat, '洗澡不戴帽子，出來再戴');
const G = bathGeo(size);
ok(dropAt(0, 16, 0.1, G)[1] > G.water && dropAt(0, 16, 3, G) === null, '水花噴起來又掉下去');
ok(lieSkirt('tub', 0.4, 0.4, 0.4)[1] + G.seat[1] > G.y + 0.05 && lieSkirt('tub', 0.2, WAIST, 0.2)[1] === WAIST, '長裙子收在浴缸裡，不會從底下露出來');

console.log(`bath: ${pass} 項通過`);
