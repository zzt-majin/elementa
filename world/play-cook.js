// world/play-cook.js
// 在小木屋的廚房煎蛋（2026-12-23 家長 ok）：照順序做完就自己結束，中間按空白鍵、方向鍵、Esc 可以不做了；C 換鏡頭（跟著看、看整個廚房）。
// 每一步手和東西在哪裡在 engine/cook.js，數字在 config/home.json 的 fun.cook，東西的樣子在 world/cook3d.js。world/play-home.js 叫它。
import * as THREE from 'three';
import { kitchenGeo, cookAt, armTo, toMe, COOK_STEPS, camOf } from '../engine/cook.js';
import { camWide, wallsHid } from '../engine/reading.js';
import { bendSkirt } from './sit-skirt.js';
import { makeCookware } from './cook3d.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const LIMBS = ['armL', 'armR', 'elbowL', 'elbowR', 'head'];
const YUM = { eyeShape: 'smileArc', mouthShape: 'openHappy', cheekType: 'doll' };

/** h：和 play-home.js 一樣的工具，多 face(st, 表情) */
export function createCook(h) {
  const { ctx, P, toWorld, run, here, say, setButtons, setStatus, enterUI, finish } = h;
  const R = ctx.cookRules;
  const T = () => ctx.funText?.() || {};
  const L = (k) => (h.touch && T()[k + 'Touch']) || T()[k] || '';
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();

  function start(door, info) {
    const geo = kitchenGeo(info.size);
    const rc = info.rect;
    const at = ([x, z]) => toWorld(rc, x, 0, z);
    const S = geo.stand;
    // 冰箱、爐子前面要空著才能煮
    const clear = [S.open, S.take, S.stove].every(([x]) => ctx.canStand(toWorld(rc, x, 0, info.size.d / 2 + 0.32)));
    if (!clear) { ctx.flash(T().cookBlocked || '', 5000); return false; }
    ctx.putAway?.();
    const from = here();
    const a = rc.a || 0;
    const ware = makeCookware(info.obj.userData.colors);
    info.obj.add(ware.group);
    const st = { kind: 'fun', fun: 'kitchen', door, info, geo, ware, phase: 'up', u: 0, t: 0, moving: 0, heading: a, camView: 0, skirt: 0, w: { L: 0, R: 0 }, hand: {},
      exit: { x: from.x, z: from.z, heading: a } };
    h.set(st);
    enterUI('fun');
    ctx.setHint(L('cookHint'));
    setStatus('');
    setButtons([[L('cam'), 'ghost cam', h.camKey], [L('cookStop'), 'go off', h.stop]]);
    const step = (name, dur, to, extra = {}) => ({ to: at(to), dur, each: (e) => { if (st.phase !== name) begin(st, name); st.u = e; }, ...extra });
    const row = (x) => toWorld(rc, x, 0, info.size.d / 2 + 0.35); // 沿著廚房前面走
    const walk = (list, speed) => { let prev = from; return list.map((p) => { const s = { to: p, dur: Math.max(0.12, Math.hypot(p.x - prev.x, p.z - prev.z) / speed), walk: true }; prev = p; return s; }); };
    const speed = ctx.speed() * 0.6;
    const toFridge = a + Math.atan2(geo.fridge.handle - S.open[0], geo.front - S.open[1]);
    const back = a + Math.PI; // 面向櫃子
    run([
      ...walk([row(S.open[0]), at(S.open)], speed),
      step('open', R.open, S.open, { face: toFridge }),
      { to: at(S.take), dur: 0.35, walk: true, face: back },
      step('take', R.take, S.take, { face: back }),
      { to: at([S.take[0] - 0.15, S.open[1] + 0.2]), dur: 0.3, walk: true, face: back + 0.4 },
      step('carry', R.carry, S.stove, { face: back, walk: true }),
      step('crack', R.crack, S.stove, { face: back }),
      step('fry', R.fry, S.stove, { face: back }),
      step('plate', R.plate, S.stove, { face: back }),
      { ...step('turn', R.turn, S.eat, { walk: true }), get face() { return back - Math.PI * st.u; } },
      step('eat', R.bites * R.bite, S.eat, { face: a }),
      step('yum', R.yum, S.eat, { face: a }),
      { to: at(S.eat), dur: 0.2, face: a, each: () => { if (st.phase !== 'done') { st.phase = 'done'; tidy(st); setButtons([]); ctx.hideWalls({}); ctx.followPrincess(); } } },
      ...walk([toWorld(rc, S.eat[0], 0, info.size.d / 2 + 0.4)], speed * 40),
    ], () => leave(st, true));
    return true;
  }
  function begin(st, name) {
    st.phase = name;
    st.t = 0;
    const text = (T().cook || {})[name];
    if (text) setStatus(text);
    if (name === 'yum') { say(T().cook?.yumSay || '', 2500, 'best'); h.face(st, YUM); }
    if (name === 'eat') h.face(st, { eyeShape: 'classic', mouthShape: 'openHappy' });
    ctx.active?.();
    view(st);
  }
  /** 走不動的地方（櫃子旁邊）放回剛剛按空白鍵的地方 */
  function leave(st, ok) {
    const p = here();
    if (ctx.canStand(p)) st.exit = { x: p.x, z: p.z, heading: P().group.rotation.y };
    finish(ok);
    if (ok) ctx.flash(T().cookDone || '', 4500);
  }
  function stop(st) {
    if (st.phase === 'done' || st.phase === 'quit') return false;
    st.phase = 'quit';
    setButtons([]);
    setStatus('');
    tidy(st);
    ctx.hideWalls({});
    ctx.followPrincess();
    const from = here();
    const to = { x: st.exit.x, y: from.y, z: st.exit.z };
    const d = Math.hypot(to.x - from.x, to.z - from.z);
    run([{ to, dur: Math.max(0.15, d / ctx.speed()), walk: true }], () => { st.exit.heading = P().group.rotation.y; finish(true); });
    return true;
  }
  /** 東西收好、冰箱門關起來、裙子和表情換回來 */
  function tidy(st) {
    st.ware?.dispose();
    st.ware = null;
    const d = st.info.obj.getObjectByName('fridge-door');
    if (d) d.rotation.y = 0;
    const e = st.info.obj.getObjectByName('fridge-egg');
    if (e) e.visible = true;
    bendSkirt(P(), 0, '');
    h.face(st, null);
    for (const n of LIMBS) P().parts[n]?.rotation.set(0, 0, 0);
  }

  function view(st) {
    const key = st.camView === 1 ? 'all' : camOf(st.phase);
    if (st.cam === key) return;
    st.cam = key;
    const c = R.cams[key];
    const rc = st.info.rect;
    const wide = Math.min(key === 'all' ? 2 : 1.45, camWide(ctx.aspect()));
    const p = toWorld(rc, c.x, c.y, c.z);
    const yaw = (rc.a || 0) + (c.turn * Math.PI) / 180;
    ctx.hideWalls(wallsHid(p, yaw, c.distance * wide * 1.4, ctx.roomHalf()));
    ctx.zipCam?.(() => p, { distance: c.distance * wide, height: c.height * wide, lookHeight: 0, yaw });
  }
  function camKey(st) {
    if (!COOK_STEPS.includes(st.phase)) return false;
    st.camView = (st.camView + 1) % 2;
    view(st);
    const name = (T().cookCams || [])[st.camView];
    if (name) say(name, 1200);
    return true;
  }

  const update = (st, dt) => { st.t += dt; st.dt = dt; };
  /** 一根長長的東西（原點在手、尖尖在 -y）：從手指到尖尖 */
  function aim(o, hand, tip) {
    o.position.set(...hand);
    v.set(tip[0] - hand[0], tip[1] - hand[1], tip[2] - hand[2]).normalize();
    o.quaternion.setFromUnitVectors(DOWN, v);
  }
  function pose(st, p) {
    const cooking = COOK_STEPS.includes(st.phase);
    if (!cooking || !st.ware) return;
    const G = st.geo;
    const rc = st.info.rect;
    const g = P().group;
    // 小公主站在廚房的哪裡
    const ca = Math.cos(rc.a || 0);
    const sa = Math.sin(rc.a || 0);
    const dx = g.position.x - rc.cx;
    const dz = g.position.z - rc.cz;
    const me = { x: dx * ca - dz * sa, z: dx * sa + dz * ca, f: g.rotation.y - (rc.a || 0) };
    const s = cookAt(st.phase, st.u, st.t, G, me, R);
    const w = st.ware;
    const fade = Math.min(1, (st.dt || 0.016) * 14);

    // 兩隻手：慢慢移到要去的地方，沒事就放下
    const at = {};
    for (const [k, side, arm, elbow, want] of [['L', -1, p.armL, p.elbowL, s.left], ['R', 1, p.armR, p.elbowR, s.right]]) {
      st.w[k] += ((want ? 1 : 0) - st.w[k]) * fade;
      if (want) {
        const m = toMe(me, want);
        const c = st.hand[k];
        st.hand[k] = c && st.w[k] > 0.1 ? c.map((x, i) => x + (m[i] - x) * Math.min(1, fade * 1.6)) : m;
      }
      if (!st.hand[k] || st.w[k] < 0.01) { arm.rotation.y = 0; continue; }
      const r = armTo(side, st.hand[k]);
      arm.rotation.y = 0;
      elbow.rotation.z *= 1 - st.w[k];
      elbow.rotation.x += (r.elbow - elbow.rotation.x) * st.w[k];
      arm.quaternion.slerp(q.set(...r.q), st.w[k]);
      at[k] = want;
    }
    p.head.rotation.x += s.headX;
    if (st.phase === 'yum') p.head.rotation.z = Math.sin(st.t * 3) * 0.09;

    // 裙子前面收起來，才不會插進櫃子
    const near = ['take', 'carry', 'crack', 'fry', 'plate'].includes(st.phase) ? 1 : 0;
    st.skirt += (near - st.skirt) * fade;
    bendSkirt(P(), st.skirt > 0.02 ? st.skirt : 0, 'front');

    // 冰箱
    const door = st.info.obj.getObjectByName('fridge-door');
    if (door) door.rotation.y = s.door * G.fridge.open;
    const last = st.info.obj.getObjectByName('fridge-egg');
    if (last) last.visible = !s.took;

    // 蛋、蛋殼
    w.egg.visible = !!s.egg;
    if (s.egg) { w.egg.position.set(...s.egg); w.egg.rotation.x = s.tap * 0.3; }
    w.shells.forEach((o, i) => {
      o.visible = s.shell !== null;
      if (s.shell === null) return;
      const sd = i ? 1 : -1;
      o.position.set(s.at[0] + sd * s.shell * 0.07, s.at[1], s.at[2]);
      o.rotation.z = sd * s.shell * 0.9;
    });
    w.drop.visible = s.drop !== null && s.drop < 1;
    if (w.drop.visible) w.drop.position.set(G.stove.x, s.at[1] + (G.top + 0.06 - s.at[1]) * s.drop, G.stove.z + 0.08 * (1 - s.drop));
    // 鍋子、煎蛋、鍋鏟
    w.pan.visible = ['crack', 'fry', 'plate'].includes(st.phase);
    w.pan.position.set(G.stove.x, G.top + 0.025, G.stove.z);
    w.fried.visible = !!s.fried;
    if (s.fried) {
      const k = 0.45 + 0.55 * s.white;
      w.fried.scale.set(k, 1, k);
      w.fried.position.set(...s.fried);
      w.fried.rotation.set(s.flip, 0, 0);
      w.fried.children.forEach((o, i) => { o.visible = i >= s.eaten; });
    }
    w.spat.visible = s.spat && !!s.right;
    if (w.spat.visible) aim(w.spat, s.right, s.tip);
    // 盤子、叉子
    w.plate.visible = st.phase !== 'open' && st.phase !== 'take' && st.phase !== 'carry';
    if (s.dish === 'hand') w.plate.position.set(s.fried[0], s.fried[1] - 0.02, s.fried[2]);
    else w.plate.position.set(G.plate.x, G.top, G.plate.z);
    w.fork.visible = s.fork;
    if (s.fork) aim(w.fork, s.right, s.tip);
    w.bite.visible = s.onFork;
    if (s.onFork) w.bite.position.set(...s.tip);
    // 熱氣、愛心
    w.steam.show(st.t, { x: G.stove.x, y: G.top + 0.1, z: G.stove.z, strong: s.steam ? 0.45 : 0 });
    w.hearts.forEach((o, i) => {
      o.visible = st.phase === 'yum';
      if (!o.visible) return;
      const k = (st.t * 0.45 + i / 6) % 1;
      const sd = i % 2 ? 1 : -1;
      o.position.set(me.x + sd * (0.46 + 0.16 * ((i * 0.37) % 1)) + Math.sin(st.t * 2 + i) * 0.04, 1.2 + k * 0.85, me.z + 0.05);
      o.scale.setScalar(Math.max(0.01, 0.75 * Math.sin(k * Math.PI)));
      o.rotation.z = Math.sin(st.t * 2 + i) * 0.25;
    });
  }
  return { start, stop, camKey, update, pose, step: () => {}, swap: () => false, end: (st) => { tidy(st); ctx.hideWalls({}); } };
}
