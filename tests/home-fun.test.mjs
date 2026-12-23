// tests/home-fun.test.mjs：小木屋的床、沙發可以玩（engine/home-fun.js、config/home.json 的 fun，2026-12-23 家長 ok）
import { readFileSync } from 'node:fs';
import { FUN_ACTS, FUN_GEO, WAIST, funRules, funPose, funStand, funSpots, nextAct, lieSkirt } from '../engine/home-fun.js';
import { SEAT_UP } from '../engine/headroom.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const H = json('config/home.json');
const T = json('config/text.json').home.fun;
const R = funRules(H.fun);

// 設定、文字
ok(FUN_ACTS.bed.length === 3 && FUN_ACTS.sofa.length === 3, '床、沙發各 3 種動作');
ok(Object.entries(FUN_ACTS).every(([k, acts]) => T.door[k] && H.furniture[k] && acts.every((a) => T.acts[k][a] && H.fun.cams[k][a]?.main && H.fun.cams[k][a]?.face)), '每個動作都有文字和鏡頭');
ok(['hint', 'hintTouch', 'swap', 'swapTouch', 'cam', 'camTouch', 'stop', 'stopTouch'].every((k) => T[k]) && T.camNames.length === 3, '按鈕文字');
const D = funRules({ jump: { period: 'x' }, roll: { side: 9 }, cams: 5 });
ok(D.jump.period === 0.95 && D.roll.side === 0.78 && D.cams.bed.jump.main.distance > 0 && funRules(null).blend > 0, '亂填就用預設');

// 隨機，但不會跟上一次一樣
let seed = 3;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const seen = {};
let last = '';
for (let i = 0; i < 300; i++) { const a = nextAct('bed', last, rand); ok(a && a !== last, '換一種動作'); seen[a] = (seen[a] || 0) + 1; last = a; }
ok(Object.keys(seen).length === 3 && Object.values(seen).every((n) => n > 60), '三種都會出現');
ok(nextAct('bed', '', () => 0.9999999) === 'roll' && nextAct('nope') === '', '最後一個也抽得到、沒有的家具不能玩');

// 每一個動作：不會超出家具、不會陷進去、手腳動得順（一格不會跳很多）
for (const [furn, acts] of Object.entries(FUN_ACTS)) {
  const w = H.furniture[furn].w / 2;
  const d = H.furniture[furn].h / 2;
  const top = furn === 'bed' ? FUN_GEO.bed.top : FUN_GEO.sofa.seat;
  for (const act of acts) {
    const st = funStand(furn, act, R);
    ok(Math.abs(st[0]) < w - 0.4 && Math.abs(st[2]) < d - 0.3 && st[1] === top, act + '：上去站在家具上面');
    let prev = null;
    let moved = 0;
    for (let t = 0; t < 12; t += 1 / 60) {
      const q = funPose(furn, act, t, R);
      ok(q.pos.concat(q.rot, ...Object.values(q.limbs)).every(Number.isFinite), act + '：都是數字');
      // 頭頂（1.95 公尺）在哪裡：先轉 z、再 y、再 x
      const [rx, , rz] = q.rot;
      const hx = q.pos[0] - Math.sin(rz) * 1.95;
      const hz = q.pos[2] + Math.sin(rx) * Math.cos(rz) * 1.95;
      ok(Math.abs(hx) < w - 0.1 && Math.abs(hz) < d && Math.abs(q.pos[0]) < w - 0.3 && Math.abs(q.pos[2]) < d, act + '：頭和腳都在家具裡面');
      if (act !== 'wave') ok(q.pos[1] >= top - 0.08, act + '：不會陷進去');
      if (prev) {
        for (const k of Object.keys(q.limbs)) for (let i = 0; i < 3; i++) { const j = Math.abs(q.limbs[k][i] - prev.limbs[k][i]); moved += j; ok(j < 0.35, act + '：手腳不會突然跳一下（' + k + '）'); }
        ok(Math.hypot(...q.pos.map((v, i) => v - prev.pos[i])) < 0.12, act + '：身體不會突然跳一下');
      }
      prev = q;
    }
    ok(moved > (act === 'roll' ? -1 : 3), act + '：真的在動');
  }
}
ok(funPose('sofa', 'wave', 0, R).pos[1] === FUN_GEO.sofa.seat - SEAT_UP, '坐在坐墊上');
const a0 = funPose('bed', 'roll', 0, R);
const a1 = funPose('bed', 'roll', R.roll.period / 2, R);
ok(Math.abs(a1.rot[1] - a0.rot[1] - Math.PI * 2) < 1e-6 && a1.pos[0] > a0.pos[0] + 1, '滾過去剛好一圈');
ok(['angel', 'roll'].every((a) => !funPose('bed', a, 0, R).hat) && !funPose('sofa', 'lounge', 0, R).hat && funPose('bed', 'jump', 0, R).hat, '躺下時拿掉帽子');

// 可以按空白鍵的地方都在家具外面
for (const k of Object.keys(FUN_ACTS)) {
  const s = { w: H.furniture[k].w, d: H.furniture[k].h };
  const p = funSpots(s);
  ok(p.length === 2 * (s.w + s.d) && p.every(([x, z]) => Math.abs(x) > s.w / 2 + 0.3 || Math.abs(z) > s.d / 2 + 0.3), k + '：四邊都可以');
}

// 躺下時裙子：腰不動、越下面越扁、裡外兩層不會對調
for (const m of ['back', 'round', 'side']) {
  ok(lieSkirt(m, 0.2, WAIST, 0.2).join() === [0.2, WAIST, 0.2].join(), m + '：腰的地方不動，不會露出縫');
  for (let y = 0.95; y > 0.3; y -= 0.05) {
    const p = lieSkirt(m, 0.3, y, 0.3);
    const o = lieSkirt(m, 0.35, y, 0.35);
    ok(p[1] === y && o[0] > p[0] && o[2] > p[2], m + '：裡外不會對調');
  }
}
ok(lieSkirt('back', 0, 0.45, 0.5)[2] < 0.25 && lieSkirt('side', 0.5, 0.45, 0)[0] < 0.25 && lieSkirt('', 1, 0, 1).join() === '1,0,1', '壓扁了');

console.log(`home-fun: ${pass} 項通過`);
