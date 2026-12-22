// 用 Node 跑：node tests/eye-cam.test.mjs
// 小公主的眼睛（第一人稱，2026-12-22）：轉身、前進後退、拖曳看四周、手機直著拿的寬度。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eyeRules, eyeStart, eyeTurn, eyeDrag, eyeFollow, eyeMove, eyeLook, eyeFov, wrap } from '../engine/eye-cam.js';
import { createWalker } from '../avatar/walk.js';

let n = 0;
const ok = (c, name) => { assert.ok(c, name); n++; };
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const world = JSON.parse(readFileSync(new URL('../config/world.json', import.meta.url), 'utf8'));
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
const R = eyeRules(world.camera.eye);

ok(R.height > 1.3 && R.height < 2.2, '眼睛在小公主的臉那麼高');
ok(eyeRules().fov === 60 && eyeRules({ fov: 'x', height: null }).height === 1.7, '沒寫或寫錯用預設值');

// 轉身：面向 +z 時，右手邊是 -x
let e = eyeStart(0);
eyeTurn(e, 1, 0.5, R);
ok(eyeLook(e).x < 0 && near(e.yaw, -R.turn * 0.5), '按右鍵往右轉');
e = eyeStart(0); eyeTurn(e, -1, 0.5, R);
ok(eyeLook(e).x > 0, '按左鍵往左轉');
e = eyeStart(1); eyeTurn(e, 0, 1, R);
ok(e.yaw === 1, '沒按不轉');
e = eyeStart(3); for (let i = 0; i < 100; i++) eyeTurn(e, -1, 0.1, R);
ok(Math.abs(e.yaw) <= Math.PI, '一直轉，角度不會越來越大');

// 前進後退
e = eyeStart(Math.PI / 2);
ok(near(eyeMove(e, 1).x, 1) && near(eyeMove(e, 1).z, 0) && near(eyeMove(e, -1).x, -1), '上鍵往看的方向走、下鍵往後退');
ok(eyeMove(e, 0).x === 0 && eyeMove(e, 0).z === 0, '沒按不走');
e.pitch = R.up;
ok(near(Math.hypot(eyeMove(e, 1).x, eyeMove(e, 1).z), 1), '抬頭看天空的時候走路不會變慢');

// 拖曳
e = eyeStart(0); eyeDrag(e, 100, 0, R);
ok(eyeLook(e).x > 0, '往右拉：看左邊（像抓著風景）');
e = eyeStart(0); eyeDrag(e, 0, 50, R);
ok(eyeLook(e).y > 0, '往下拉：看上面');
eyeDrag(e, 0, 99999, R); ok(near(e.pitch, R.up), '抬頭有限度');
eyeDrag(e, 0, -99999, R); ok(near(e.pitch, -R.down), '低頭有限度');
const l = eyeLook(e); ok(near(Math.hypot(l.x, l.y, l.z), 1), '看的方向長度是 1');

// 點地面走過去：慢慢轉到走的方向，走最短的那邊
e = { yaw: 3, pitch: 0.5 }; eyeFollow(e, -3, 0.1, R);
ok(e.yaw > 3 || e.yaw < -3, '從 3 轉到 -3 走短的那一邊');
for (let i = 0; i < 100; i++) eyeFollow(e, -3, 0.05, R);
ok(near(e.yaw, -3, 1e-3) && near(e.pitch, 0, 1e-3), '最後面向走的方向、頭擺正');
ok(near(wrap(Math.PI * 3), Math.PI) || near(wrap(Math.PI * 3), -Math.PI), '角度收在一圈裡');

// 看得多寬
ok(eyeFov(16 / 9, R) === R.fov, '電腦、平板橫著：平常的寬度');
ok(eyeFov(390 / 780, R) > R.fov && eyeFov(390 / 780, R) <= R.maxFov, '手機直著拿：放大一點，但不會歪掉');

// 往後退不轉身
const area = { grounds: [{ type: 'circle', cx: 0, cz: 0, r: 50 }], obstacles: [] };
const w = createWalker({ x: 0, z: 0, heading: 0 }, { speed: 5, body: 0.35 });
for (let i = 0; i < 20; i++) { w.update(0.05, eyeMove(eyeStart(0), -1), area); w.face(0); }
ok(w.z < -3 && w.heading === 0, '往後退：人往後走，還是面向前面');
w.face(NaN); ok(w.heading === 0, '壞掉的角度不理');

for (const k of ['cam', 'camLabel', 'eyeOn', 'eyeOnTouch', 'eyeOff', 'eyeNotHere', 'hintEye', 'hintEyeTouch']) ok(typeof text.walk[k] === 'string' && text.walk[k], '有文字：' + k);
console.log(`eye-cam.test.mjs：${n} 項全部通過`);
