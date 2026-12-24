// 用 Node 跑：node tests/legs.test.mjs
// 小公主的腿像真人（2026-12-24）：走路整條腿一起擺、腳不會踩到地下；坐著時大腿平、屁股在椅子上、腳不會穿過地板。
import assert from 'node:assert/strict';
import { LEG, LEG_REST, naturalLeg } from '../engine/legs.js';
import { createMotionState, stepPrincessPose } from '../avatar/slots.js';
import { readPose } from '../engine/reading.js';

let n = 0;
const ok = (c, name) => { assert.ok(c, name); n++; };
/** 膝蓋（第一個關節）和腳踝在哪裡（y 往上、z 往前） */
const foot = (hip, knee) => {
  const q = naturalLeg(hip, knee);
  const seg = LEG.part * q.long;
  const a = q.hip; const b = q.hip + q.knee;
  return { q, y: q.y - seg * Math.cos(a) - seg * Math.cos(b) - q.drop, z: q.z - seg * Math.sin(a) - seg * Math.sin(b) };
};
const s = foot(0, 0);
ok(Math.abs(s.y - 0.06) < 1e-9 && Math.abs(s.z) < 1e-9 && s.q.drop === 0 && s.q.long === 1, '站直時和原本一樣');
ok(Object.keys(naturalLeg(0, 0)).sort().join() === Object.keys(LEG_REST).sort().join(), '欄位一樣');
{
  const st = createMotionState();
  let low = 9; let far = 0; let turn = 0;
  for (let i = 0; i < 600; i++) {
    const p = stepPrincessPose(st, 0.016, 4);
    for (const [h, k] of [[p.legLX, p.kneeLX], [p.legRX, p.kneeRX]]) {
      const f = foot(h, k);
      low = Math.min(low, f.y + p.bodyY); far = Math.max(far, Math.abs(f.z)); turn = Math.max(turn, Math.abs(f.q.thigh));
      assert.equal(f.q.drop, 0, '走路時身體不會往下沉');
    }
  }
  ok(low > 0.05, '走路時腳不會踩到地下：' + low.toFixed(3));
  ok(turn > 0.4 && far > 0.25 && far < 0.45, '大腿有跟著擺，步伐剛好：' + far.toFixed(2));
}
{
  const r = readPose(null);
  const f = foot(r.leg, r.knee);
  const thigh = Math.abs(f.q.thigh);
  ok(thigh > 1.2 && thigh < 1.6, '坐著時大腿是平的');
  ok(f.y > 0.05 && f.y < 0.2, '坐在椅子上，腳離地一點點、不會穿過地板：' + f.y.toFixed(2));
  const seat = LEG.top - 0.107 - f.q.drop;
  ok(Math.abs(seat - 0.47) < 0.03, '屁股剛好在椅子上（椅子高 0.47）：' + seat.toFixed(2));
}
{
  let last = null; // 慢慢坐下去：不會突然跳
  let jump = 0;
  for (let a = 0; a >= -1.5; a -= 0.01) { const f = foot(a, 0.5); if (last) jump = Math.max(jump, Math.hypot(f.y - last.y, f.z - last.z)); last = f; }
  ok(jump < 0.02, '慢慢變化、不會跳：' + jump.toFixed(3));
}
console.log(`legs：${n} 項通過`);
