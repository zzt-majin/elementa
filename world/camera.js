// world/camera.js
// 相機有兩種模式：
//   follow（跟著小公主）：斜上方固定角度，小公主一直在畫面中間；拖曳可以小轉角度，滾輪或雙指小幅拉近拉遠。
//   free（地圖）：繞著一個點轉，拖曳轉方向、滾輪拉遠近、點島時飛過去，放著不動會慢慢轉。
import * as THREE from 'three';

export function createCameraRig(camera, dom, cfg) {
  const fc = { distance: 11, height: 8, lookHeight: 1.2, yaw: 0, maxTurnDegrees: 35, smooth: 5, minZoom: 0.7, maxZoom: 1.4, ...(cfg.follow || {}) };
  const maxTurn = (fc.maxTurnDegrees * Math.PI) / 180;
  const defaultAngle = 0.6;
  const target = new THREE.Vector3();
  const state = { angle: defaultAngle, distance: cfg.overviewDistance, height: cfg.overviewHeight, zoom: 1 };
  let mode = 'free';
  let followPoint = null; // 回傳 { x, y, z } 的函式
  let followOpt = { distance: fc.distance, height: fc.height, lookHeight: fc.lookHeight, yaw: null, freeTurn: false };
  let turn = 0; // 跟隨模式下拖曳轉了多少
  let fly = null;
  let dragging = false;
  let lastX = 0;
  let idle = 0;
  const pointers = new Map();
  let pinchStart = 0;

  dom.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, e.clientX);
    dragging = true;
    lastX = e.clientX;
    idle = 0;
    if (pointers.size === 2) pinchStart = pinchSpan() || 0;
  });
  let locked = false; // 調整位置拖建築的時候，拖曳不轉鏡頭（world/main.js 的 lockDrag）
  dom.addEventListener('pointermove', (e) => {
    if (!dragging || locked) return;
    if (pointers.size >= 2) {
      pointers.set(e.pointerId, e.clientX);
      const span = pinchSpan();
      if (pinchStart && span) setZoom(state.zoom * (pinchStart / span));
      pinchStart = span;
      return;
    }
    const dx = (e.clientX - lastX) * cfg.dragSpeed;
    if (mode === 'follow') {
      turn = followOpt.freeTurn ? (turn - dx) : Math.max(-maxTurn, Math.min(maxTurn, turn - dx));
    } else {
      state.angle -= dx;
    }
    lastX = e.clientX;
    idle = 0;
  });
  const end = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) dragging = false;
  };
  dom.addEventListener('pointerup', end);
  dom.addEventListener('pointercancel', end);
  dom.addEventListener('wheel', (e) => {
    e.preventDefault();
    setZoom(state.zoom * (e.deltaY > 0 ? 1.08 : 0.93));
  }, { passive: false });

  function pinchSpan() {
    const xs = [...pointers.values()];
    return xs.length >= 2 ? Math.abs(xs[0] - xs[1]) : 0;
  }
  function setZoom(z) {
    const [lo, hi] = mode === 'follow' ? [fc.minZoom, fc.maxZoom] : [0.55, 1.6];
    state.zoom = Math.min(hi, Math.max(lo, z));
  }

  /** 飛到某個點，distance／height 是相機離目標多遠多高（地圖模式用） */
  function flyTo(point, distance, height) {
    mode = 'free';
    fly = {
      t: 0,
      from: { x: target.x, y: target.y, z: target.z, d: state.distance, h: state.height },
      to: { x: point.x, y: point.y, z: point.z, d: distance, h: height },
    };
    state.zoom = 1;
  }

  function followYawNow() {
    const base = typeof followOpt.yaw === 'function' ? followOpt.yaw() : (Number.isFinite(followOpt.yaw) ? followOpt.yaw : fc.yaw);
    return base + (followOpt.fixed ? 0 : turn);
  }

  function update(dt) {
    if (mode === 'follow' && followPoint) {
      const p = followPoint();
      const k = followOpt.lock ? 1 : 1 - Math.exp(-fc.smooth * dt); // lock：不慢慢追，直接對準（溜索揮手特寫）
      target.x += (p.x - target.x) * k;
      target.y += (p.y + followOpt.lookHeight - target.y) * k;
      target.z += (p.z - target.z) * k;
      state.distance += (followOpt.distance - state.distance) * k;
      state.height += (followOpt.height - state.height) * k;
      state.angle += shortest(state.angle, followYawNow()) * k;
    } else {
      if (fly) {
        fly.t = Math.min(1, fly.t + dt / cfg.flySeconds);
        const k = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2;
        target.set(lerp(fly.from.x, fly.to.x, k), lerp(fly.from.y, fly.to.y, k), lerp(fly.from.z, fly.to.z, k));
        state.distance = lerp(fly.from.d, fly.to.d, k);
        state.height = lerp(fly.from.h, fly.to.h, k);
        if (fly.t >= 1) fly = null;
      }
      idle += dt;
      if (!dragging && idle > 4) state.angle += cfg.autoSpinPerSecond * dt;
    }
    const zm = mode === 'follow' && followOpt.fixed ? 1 : state.zoom;
    const d = state.distance * zm;
    camera.position.set(target.x + Math.sin(state.angle) * d, target.y + state.height * zm, target.z + Math.cos(state.angle) * d);
    camera.lookAt(target);
  }

  const center = cfg.overviewCenter || [0, 0];
  return {
    update,
    flyTo,
    /** 地圖：拉遠看全部的島。at = { x, z } 換一個中心（例如在姐妹的群島上時看她的群島） */
    overview(at = null) { const c = at || { x: center[0], z: center[1] }; flyTo(new THREE.Vector3(c.x, 0, c.z), cfg.overviewDistance, cfg.overviewHeight); },
    /** 地圖模式點一座島：飛過去（scale 是島的 size） */
    focus(point, scale = 1) { flyTo(new THREE.Vector3(point.x, 1.5, point.z), cfg.focusDistance * scale, cfg.focusHeight * scale); },
    /** 跟著小公主。可傳自訂 distance/height/lookHeight/yaw/freeTurn（如旋轉木馬近距離視角）；snap = true 時直接跳過去；lock = true 時每一格都直接對準、不慢慢追（移動很快時才不會落後） */
    // fixed = true：不能用滾輪縮放、不能拖曳轉（盪鞦韆「小公主的眼睛」鏡頭，2026-12-16）
    follow(getPoint, { snap = false, lock = false, distance, height, lookHeight, yaw = null, freeTurn = false, fixed = false } = {}) {
      mode = 'follow';
      fly = null;
      followPoint = getPoint;
      followOpt = {
        distance: Number.isFinite(distance) ? distance : fc.distance,
        height: Number.isFinite(height) ? height : fc.height,
        lookHeight: Number.isFinite(lookHeight) ? lookHeight : fc.lookHeight,
        yaw,
        freeTurn: !!freeTurn,
        lock: !!lock,
        fixed: !!fixed,
      };
      turn = 0;
      state.zoom = 1;
      if (snap) {
        const p = getPoint();
        target.set(p.x, p.y + followOpt.lookHeight, p.z);
        state.distance = followOpt.distance;
        state.height = followOpt.height;
        state.angle = followYawNow();
      }
    },
    /** 視角重置（2026-12-03）：依目前模式立刻把縮放、角度與距離還原回預設值 */
    resetView(at = null) {
      pointers.clear();
      dragging = false;
      pinchStart = 0;
      idle = 0;
      fly = null;
      state.zoom = 1;
      if (mode === 'follow' && followPoint) {
        const p = followPoint();
        target.set(p.x, p.y + followOpt.lookHeight, p.z);
        state.distance = followOpt.distance;
        state.height = followOpt.height;
        turn = 0;
        state.angle = followYawNow();
      } else {
        const c = at || { x: center[0], z: center[1] };
        target.set(c.x, 0, c.z);
        state.distance = cfg.overviewDistance;
        state.height = cfg.overviewHeight;
        state.angle = defaultAngle;
      }
    },
    get mode() { return mode; },
    /** 拖曳先不轉鏡頭（拖建築的時候） */
    lockDrag(on) { locked = !!on; },
    /** 相機現在的方位（方向鍵換成地面方向用） */
    yaw() { return state.angle; },
    /** 鏡頭看的地方（太陽、陰影跟過去） */
    target,
  };
}

function lerp(a, b, k) { return a + (b - a) * k; }
/** 從 a 轉到 b 最短要轉多少 */
function shortest(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
