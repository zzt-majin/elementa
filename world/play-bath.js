// world/play-bath.js
// 在小木屋的浴室洗澡（2026-12-23 家長 ok）：跳進浴缸 → 揮手 → 門簾拉起來 → 水蒸氣 → 門簾打開、頭上有泡泡 → 跳出來。
//   空白鍵、方向鍵、Esc：還沒跳進去就不洗了，已經在洗就早一點洗好；C 換鏡頭（靠近看、看整間浴室）。
// 規則在 engine/bath.js，數字在 config/home.json 的 fun.bath，東西的樣子在 world/bath3d.js。world/play-home.js 叫它。
import { bathGeo, bathAt, bathLimbs, BATH_STEPS } from '../engine/bath.js';
import { camWide, camYaw, wallsHid } from '../engine/reading.js';
import { bendSkirt } from './sit-skirt.js';
import { makeBathFx } from './bath3d.js';
import { createSteam } from './cook3d.js';

/** h：和 play-home.js 一樣的工具，多 face(st, 表情)、showHats(要不要戴) */
export function createBath(h) {
  const { ctx, P, toWorld, run, here, say, setButtons, setStatus, enterUI, finish } = h;
  const R = ctx.bathRules;
  const T = () => ctx.funText?.() || {};
  const L = (k) => (h.touch && T()[k + 'Touch']) || T()[k] || '';

  function start(door, info) {
    const geo = info.obj.userData.bathGeo || bathGeo(info.size);
    const rc = info.rect;
    ctx.putAway?.();
    const from = here();
    const a = rc.a || 0;
    const fx = makeBathFx();
    const steam = createSteam(20);
    fx.group.add(steam.group);
    info.obj.add(fx.group);
    P().parts.head.add(fx.foam);
    const st = { kind: 'fun', fun: 'bath', door, info, geo, fx, steam, phase: 'up', u: 0, t: 0, all: 0, moving: 0, heading: a, camView: 0, skip: false, exit: { x: from.x, z: from.z, heading: a } };
    h.set(st);
    enterUI('fun');
    ctx.setHint(L('bathHint'));
    setStatus('');
    setButtons([[L('cam'), 'ghost cam', h.camKey], [L('bathStop'), 'go off', h.stop]]);
    const stand = toWorld(rc, geo.stand[0], 0, geo.stand[1]);
    const row = toWorld(rc, geo.stand[0], 0, info.size.d / 2 + 0.4);
    const seat = toWorld(rc, ...geo.seat);
    const speed = ctx.speed() * 0.6;
    let prev = from;
    const walk = [row, stand].map((p) => { const s = { to: p, dur: Math.max(0.1, Math.hypot(p.x - prev.x, p.z - prev.z) / speed), walk: true }; prev = p; return s; });
    const step = (name, to, extra = {}) => ({ to, dur: R[name], face: a, each: (e) => { if (st.phase !== name) begin(st, name); st.u = e; if (st.skip && (name === 'bath' || name === 'foam')) st.path.t = 1e3; }, ...extra });
    run([
      ...walk,
      step('ready', stand, { face: a + Math.PI }),
      { ...step('jump', seat, { hop: 0.42 }), get face() { return a + Math.PI * (1 - Math.max(0, st.u - 0.55) / 0.45); } }, // 跳進去的時候轉過來
      step('wave', seat),
      step('close', seat),
      step('bath', seat),
      step('open', seat),
      step('foam', seat),
      step('out', stand, { hop: 0.42 }),
      { to: stand, dur: 0.1, face: a, each: () => { if (st.phase !== 'done') { st.phase = 'done'; tidy(st); setButtons([]); ctx.hideWalls({}); ctx.followPrincess(); } } },
      { to: row, dur: 0.35, walk: true },
    ], () => {
      const p = here();
      if (ctx.canStand(p)) st.exit = { x: p.x, z: p.z, heading: a };
      finish(true);
      ctx.flash(T().bathDone || '', 4500);
    });
    return true;
  }
  function begin(st, name) {
    st.phase = name;
    st.t = 0;
    const text = (T().bath || {})[name];
    if (text) setStatus(text);
    if (name === 'jump') h.face(st, { eyeShape: 'classic', mouthShape: 'openHappy' });
    if (name === 'wave' || name === 'open') h.face(st, { eyeShape: 'smileArc', mouthShape: 'openHappy' });
    if (name === 'open') setButtons([[L('cam'), 'ghost cam', h.camKey]]);
    ctx.active?.();
    view(st);
  }
  function stop(st) {
    if (['done', 'quit', 'open', 'foam', 'out'].includes(st.phase)) return false;
    if (st.phase !== 'up' && st.phase !== 'ready') { // 已經在浴缸裡：早一點洗好
      st.skip = true;
      setButtons([[L('cam'), 'ghost cam', h.camKey]]);
      return true;
    }
    st.phase = 'quit';
    setButtons([]);
    setStatus('');
    tidy(st);
    ctx.hideWalls({});
    ctx.followPrincess();
    const from = here();
    const to = { x: st.exit.x, y: from.y, z: st.exit.z };
    run([{ to, dur: Math.max(0.15, Math.hypot(to.x - from.x, to.z - from.z) / ctx.speed()), walk: true }], () => { st.exit.heading = P().group.rotation.y; finish(true); });
    return true;
  }
  const curtain = (st) => st.info.obj.getObjectByName('bath-curtain');
  function tidy(st) {
    st.fx?.dispose();
    st.steam?.dispose();
    st.fx = st.steam = null;
    curtain(st)?.userData.pull?.(0);
    bendSkirt(P(), 0, '');
    h.showHats(true);
    h.face(st, null);
    for (const n of ['armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR', 'head']) P().parts[n]?.rotation.set(0, 0, 0);
  }
  function view(st) {
    const c = R.cams[st.camView ? 'all' : 'near'];
    const rc = st.info.rect;
    const half = ctx.roomHalf();
    const wide = Math.min(st.camView ? 2 : 1.35, camWide(ctx.aspect()));
    const p = toWorld(rc, c.x, c.y, c.z);
    const yaw = camYaw(p, rc.a || 0, c, half);
    ctx.hideWalls(wallsHid(p, yaw, c.distance * wide * 1.4, half));
    ctx.zipCam?.(() => p, { distance: c.distance * wide, height: c.height * wide, lookHeight: 0, yaw });
  }
  function camKey(st) {
    if (!BATH_STEPS.includes(st.phase)) return false;
    st.camView = (st.camView + 1) % 2;
    view(st);
    const name = (T().bathCams || [])[st.camView];
    if (name) say(name, 1200);
    return true;
  }
  const update = (st, dt) => { st.t += dt; st.all += dt; };
  function pose(st, p) {
    if (!BATH_STEPS.includes(st.phase) || !st.fx) return;
    const s = bathAt(st.phase, st.u, st.t);
    const limbs = bathLimbs(s, st.all);
    const k = Math.max(s.sit, Math.min(1, s.tuck * 1.5), s.wave);
    for (const [n, v] of Object.entries(limbs)) { const o = p[n]; if (o) o.rotation.set(o.rotation.x + (v[0] - o.rotation.x) * k, 0, o.rotation.z + (v[2] - o.rotation.z) * k); }
    bendSkirt(P(), k, 'tub'); // 裙子收起來，才不會穿出浴缸
    h.showHats(s.hat);
    curtain(st)?.userData.pull?.(s.curtain);
    st.fx.foam.visible = s.foam > 0.02;
    st.fx.foam.scale.setScalar(Math.max(0.01, s.foam));
    st.fx.splash(s.splash, st.geo);
    st.fx.rise(st.all, st.geo, s.steam);
    const G = st.geo;
    st.steam.show(st.all, { x: G.bx, y: G.rail.top - 0.35, z: G.bz, spread: G.bw * 0.45, height: 1.2, size: 0.17, strong: s.steam * 0.75, speed: 0.3 });
  }
  return { start, stop, camKey, update, pose, step: () => {}, end: (st) => { tidy(st); ctx.hideWalls({}); } };
}
