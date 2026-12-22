// engine/eye-cam.js
// 「小公主的眼睛」（第一人稱）怎麼轉頭、怎麼走（2026-12-22 家長 ok）。純計算，不碰 3D，Node 可以直接測。
// yaw 是看的方向，和小公主的 heading 一樣（0 往 +z，變大是往左轉）；pitch 是抬頭（正）、低頭（負），單位都是弧度。

const RAD = Math.PI / 180;
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);

/** config/world.json 的 camera.eye → 補好預設值、角度換成弧度 */
export function eyeRules(raw = {}) {
  const r = raw || {};
  return {
    height: num(r.height, 1.7),
    fov: num(r.fov, 60),
    minWide: num(r.minWide, 46),
    maxFov: num(r.maxFov, 78),
    turn: num(r.turnDegrees, 110) * RAD,
    up: num(r.upDegrees, 45) * RAD,
    down: num(r.downDegrees, 50) * RAD,
    drag: num(r.dragSpeed, 0.005),
    follow: num(r.follow, 4),
  };
}

export const eyeStart = (heading = 0) => ({ yaw: heading, pitch: 0 });

/** 按左右鍵：慢慢轉身（x：右 +1、左 -1） */
export function eyeTurn(eye, x, dt, rules) {
  if (x) eye.yaw = wrap(eye.yaw - x * rules.turn * dt);
  return eye;
}

/** 拖曳：像抓著風景拉（往右拉看左邊、往下拉看上面）；抬頭低頭有限度，不會翻過去 */
export function eyeDrag(eye, dx, dy, rules) {
  eye.yaw = wrap(eye.yaw + dx * rules.drag);
  eye.pitch = Math.max(-rules.down, Math.min(rules.up, eye.pitch + dy * rules.drag));
  return eye;
}

/** 點地面走過去的時候：慢慢轉到走的方向，頭也慢慢擺正 */
export function eyeFollow(eye, heading, dt, rules) {
  const k = 1 - Math.exp(-rules.follow * dt);
  eye.yaw = wrap(eye.yaw + wrap(heading - eye.yaw) * k);
  eye.pitch += (0 - eye.pitch) * k;
  return eye;
}

/** 按上下鍵：往前走、往後退（y：上 +1、下 -1）；回傳地面方向 */
export function eyeMove(eye, y) {
  return y ? { x: Math.sin(eye.yaw) * y, z: Math.cos(eye.yaw) * y } : { x: 0, z: 0 };
}

/** 眼睛看出去的方向（長度 1） */
export function eyeLook(eye) {
  const c = Math.cos(eye.pitch);
  return { x: Math.sin(eye.yaw) * c, y: Math.sin(eye.pitch), z: Math.cos(eye.yaw) * c };
}

/** 看得多寬（three.js 的 fov 是上下幾度）：手機直著拿時上下放大一點，左右才不會太窄 */
export function eyeFov(aspect, rules) {
  const need = (2 * Math.atan(Math.tan((rules.minWide * RAD) / 2) / Math.max(0.1, aspect))) / RAD;
  return Math.min(rules.maxFov, Math.max(rules.fov, need));
}

/** 角度收在 -π～π */
export function wrap(a) {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
