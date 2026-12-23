// world/play-home.js
// 小木屋的家具怎麼玩（2026-12-23 家長 ok）：走近床、沙發按空白鍵，小公主跳上去，隨機做一個動作。
// 廚房（煎蛋）照順序做，在 world/play-cook.js；浴室（洗澡）在 world/play-bath.js。
//   空白鍵、方向鍵、Esc 下來；V（🔀 換動作）換另一種；C 換鏡頭：旁邊、小公主的臉、從上面看。不花也不給歐巴幣。
// 規則、動作在 engine/home-fun.js，數字在 config/home.json 的 fun，文字在 text.json 的 home.fun。world/play-mode.js 開始、每一格叫這裡擺姿勢。
import * as THREE from 'three';
import { funPose, funStand, nextAct } from '../engine/home-fun.js';
import { camWide, camYaw, wallsHid } from '../engine/reading.js';
import { bendSkirt } from './sit-skirt.js';
import { createCook } from './play-cook.js';
import { createBath } from './play-bath.js';

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const LIMBS = ['legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR', 'head'];
const UP = new THREE.Vector3(0, 1, 0);

/** h：play-mode.js 給的工具 { ctx, P, toWorld, run, here, say, setButtons, setStatus, enterUI, finish, camKey, stop, touch, set(state) } */
export function createHomeFun(h) {
  const { ctx, P, toWorld, run, here, say, setButtons, setStatus, enterUI, finish } = h;
  const R = ctx.funRules;
  const T = () => ctx.funText?.() || {};
  const L = (k) => (h.touch && T()[k + 'Touch']) || T()[k] || '';
  const last = {}; // 每一樣家具上一次做的動作：下一次換別的
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const eu = new THREE.Euler();
  const hats = () => P().parts.slots?.objectsOf?.('headwear') || [];

  /** 表情：第一次換的時候記住原本的臉 */
  function face(st, look) {
    const p = P();
    if (!p.setLook || !p.lookNow) return;
    if (look && st.look !== look.eyeShape + look.mouthShape) {
      st.face0 = st.face0 || p.lookNow();
      p.setLook({ ...st.face0, ...look });
      st.look = look.eyeShape + look.mouthShape;
    } else if (!look && st.face0) {
      p.setLook(st.face0);
      st.face0 = null;
      st.look = '';
    }
  }
  const showHats = (on) => { for (const o of hats()) o.visible = on; };
  const more = { kitchen: createCook({ ...h, face }), bath: createBath({ ...h, face, showHats }) }; // 自己有一套玩法的家具

  function start(door) {
    const info = ctx.furnOf?.(door.furn);
    if (info && more[door.furn]) return more[door.furn].start(door, info);
    const act = nextAct(door.furn, last[door.furn], Math.random);
    if (!info || !act) return false;
    ctx.putAway?.();
    const rc = info.rect;
    const from = here();
    const a = rc.a || 0;
    const st = { kind: 'fun', fun: door.furn, door, info, act, t: 0, k: 0, phase: 'up', moving: 0, heading: a, camView: 0,
      exit: { x: from.x, z: from.z, heading: Math.atan2(from.x - rc.cx, from.z - rc.cz) } };
    h.set(st);
    enterUI('fun');
    ctx.setHint(L('hint'));
    setStatus('');
    setButtons([]);
    const q = stand(st);
    const face0 = Math.atan2(q.x - from.x, q.z - from.z);
    run([
      { to: from, dur: 0.12, face: face0 },
      { to: q, dur: 0.6, face: face0, hop: 0.55 },
      { to: q, dur: 0.25, face: a },
    ], () => begin(st));
    return true;
  }
  const stand = (st) => { const s = funStand(st.fun, st.act, R); return toWorld(st.info.rect, s[0], s[1], s[2]); };
  function begin(st) {
    st.phase = 'play';
    st.t = 0;
    st.k = 0;
    last[st.fun] = st.act;
    const name = (T().acts?.[st.fun] || {})[st.act] || '';
    setStatus(name);
    if (!st.shown) {
      st.shown = true;
      setButtons([[L('swap'), 'ghost swap', swap], [L('cam'), 'ghost cam', h.camKey], [L('stop'), 'go off', h.stop]]);
    }
    view(st);
  }
  /** 換另一個動作：先站起來，再開始 */
  function swap() {
    const st = h.get();
    if (!st?.fun || st.phase !== 'play') return false;
    st.phase = 'swap';
    return true;
  }
  /** 下來 */
  function stop(st) {
    if (st.phase !== 'play' && st.phase !== 'swap') return false;
    st.phase = 'off';
    setButtons([]);
    setStatus('');
    return true;
  }

  function view(st) {
    const half = ctx.roomHalf();
    const wide = camWide(ctx.aspect());
    const c = st.camView === 2 ? R.top : R.cams[st.fun][st.act][st.camView === 1 ? 'face' : 'main'];
    const rc = st.info.rect;
    const v = new THREE.Vector3();
    const still = toWorld(rc, c.x, c.y, c.z);
    // 看臉的鏡頭跟著頭走（手機不用拉那麼遠，臉才看得清楚）
    const point = st.camView === 1 ? () => { P().parts.head.getWorldPosition(v); return { x: v.x, y: v.y + c.y, z: v.z }; } : () => still;
    const yaw = camYaw(still, rc.a || 0, c, half);
    const far = st.camView === 1 ? Math.min(1.35, wide) : wide;
    ctx.hideWalls(wallsHid(still, yaw, c.distance * far * 1.4, half));
    ctx.zipCam?.(point, { distance: c.distance * far, height: c.height * far, lookHeight: 0, yaw });
  }
  function camKey(st) {
    if (st.phase !== 'play') return false;
    st.camView = (st.camView + 1) % 3;
    view(st);
    const name = (T().camNames || [])[st.camView];
    if (name) say(name, 1200);
    return true;
  }

  function step(st, dt) {
    if (st.phase === 'play') {
      st.k = Math.min(1, st.k + dt / R.blend);
      st.t += st.k >= 1 ? dt : 0; // 擺好姿勢才開始動
    } else if (st.phase === 'swap' || st.phase === 'off') {
      st.k = Math.max(0, st.k - dt / R.blend);
      if (st.k > 0) return;
      if (st.phase === 'swap') { st.act = nextAct(st.fun, st.act, Math.random); begin(st); return; }
      st.phase = 'down';
      upright(st);
      ctx.hideWalls({});
      ctx.followPrincess();
      const to = { x: st.exit.x, y: ctx.floorY(), z: st.exit.z };
      run([{ to, dur: 0.55, face: st.exit.heading, hop: 0.45 }], () => finish(true));
    }
  }
  /** 身體站直，裙子、帽子、表情都換回來 */
  function upright(st) {
    const g = P().group;
    g.rotation.order = 'XYZ';
    g.rotation.set(0, st.heading || 0, 0);
    bendSkirt(P(), 0, '');
    showHats(true);
    face(st, null);
  }
  /** 擺姿勢（princess.animate 之後）：站著 → 動作，用 st.k 慢慢變 */
  function pose(st, p) {
    if (st.phase === 'up' || st.phase === 'down') {
      if (st.path?.list[st.path.i]?.hop) { p.kneeL.rotation.x = p.kneeR.rotation.x = 0.7; p.legL.rotation.x = p.legR.rotation.x = -0.5; }
      return;
    }
    const q = funPose(st.fun, st.act, st.t, R);
    const k = smooth(st.k);
    const rc = st.info.rect;
    const s = funStand(st.fun, st.act, R);
    const g = P().group;
    const w = toWorld(rc, lerp(s[0], q.pos[0], k), lerp(s[1], q.pos[1], k), lerp(s[2], q.pos[2], k));
    g.position.set(w.x, w.y, w.z);
    qa.setFromAxisAngle(UP, rc.a || 0);
    qb.setFromEuler(eu.set(q.rot[0], q.rot[1], q.rot[2], 'XYZ'));
    g.quaternion.copy(qa).multiply(qb.slerp(new THREE.Quaternion(), 1 - k));
    st.heading = rc.a || 0;
    for (const n of LIMBS) {
      const o = p[n];
      const v = q.limbs[n];
      if (o && v) o.rotation.set(lerp(o.rotation.x, v[0], k), v[1] * k, lerp(o.rotation.z, v[2], k));
    }
    bendSkirt(P(), k, q.skirt);
    showHats(q.hat || k < 0.3);
    if (k > 0.5) face(st, q.look);
  }
  function end(st) {
    upright(st);
    const p = P().parts;
    for (const n of LIMBS) p[n]?.rotation.set(0, 0, 0);
    ctx.hideWalls({});
  }
  const own = { stop, camKey, step, pose, end, update: () => {} };
  const by = (st) => more[st.fun] || own;
  return {
    start,
    swap,
    stop: (st) => by(st).stop(st),
    camKey: (st) => by(st).camKey(st),
    step: (st, dt) => by(st).step(st, dt),
    update: (st, dt) => by(st).update(st, dt),
    pose: (st, p) => by(st).pose(st, p),
    end: (st) => by(st).end(st),
  };
}
