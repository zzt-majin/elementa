// world/play-rides.js
// 橋旁邊的新設施怎麼玩（2026-12-23 家長 ok）：觀光纜車、人體大砲、傳送門。world/play-mode.js 開始、每一格叫這裡擺姿勢。
//   纜車：爬上高台 → 車廂過來、門自動打開 → 走進去坐好、門關上 → 看風景過海 → 對面開門、走下樓梯。
//     按 C 換鏡頭：外面、車廂裡、小公主的眼睛。兩頭都能坐。
//   大砲：爬上站台、戴好安全帽 → 跳進砲管探頭揮手 → 砲管瞄準、倒數 3、2、1 → 飛過海 → 彈簧墊彈起來翻一圈 →
//     像體操選手一樣站好、「10 分！」。按 C 換鏡頭：旁邊、小公主的臉、小公主的眼睛。
//   傳送門：走上水晶台、轉過來 → 水晶亮起來、光圈上下掃 → 變透明、變成光點飛過海 → 對面的門亮起來變回來、轉一圈。
//     按 C 換鏡頭：旁邊、跟在光點後面、光點的眼睛。
// 規則和尺寸在 engine/rides.js，數字在 config/toys.json 的 play，模型在 world/rides3d.js。
import { gondolaGeo, rideSeconds, CANNON, inBarrel, arcHigh, arcAt, flyLean, PORTAL, ringY, fade } from '../engine/rides.js';
import { makeHelmet, powerPortal } from './rides3d.js';
import { sitSkirt } from './sit-skirt.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

/** h：play-mode.js 給的工具 { ctx, P, T, L, toWorld, run, walkSteps, here, spot, say, setButtons, setStatus, enterUI, finish, get(), set(state), camKey } */
export function createRides(h) {
  const { ctx, P, T, L, toWorld, run, walkSteps, here, spot, say, setButtons, setStatus, enterUI, finish } = h;
  const R = ctx.rules.rides;
  const camBtn = () => setButtons([[L('playCam'), 'ghost cam', h.camKey]]);

  function begin(door, z, extra) {
    const st = { kind: z.ride, ride: true, door, z, phase: 'up', moving: 0, heading: 0, waveT: 0, camView: 0, sit: 0, exit: { ...spot(door), heading: door.face }, ...extra };
    h.set(st);
    enterUI(z.ride);
    ctx.setHint(L('playRideHint')[z.ride] || '');
    setButtons([]);
    ctx.putAway?.();
    return st;
  }
  const txt = (k) => (T().playRide || {})[k] || '';
  function done(z) {
    finish(true);
    ctx.flash(fill(txt(z.ride + 'Done'), { to: z.toName }), 4500);
  }

  // ---------- 觀光纜車 ----------
  function gondola(door, z) {
    const D = R.gondola;
    const G = gondolaGeo(z.size.d);
    const { from: A, to: B, link } = z;
    const e0 = z.end;
    const e1 = e0 === 'a' ? 'b' : 'a';
    const k0 = e0 === 'a' ? 0 : 1;
    const k1 = 1 - k0;
    const parked = link.k();
    const face = A.a || 0;
    const look = link.yaw + Math.PI / 2; // 坐著面向大窗
    const far = spot(z.door);
    const secs = rideSeconds(link.len, ctx.speed(), D.times);
    const st = begin(door, z, { look, D });
    setStatus(txt('gondolaUp'));
    const deck = toWorld(A, 0, G.floor, G.edge);
    const deckB = toWorld(B, 0, G.floor, G.edge);
    const mid = (k) => link.at(k, 0, 0);
    const seat = (k) => link.at(k, G.bench.x, G.bench.y);
    const up = (e) => link.set(lerp(parked, k0, smooth(e))); // 車廂在對面的話，爬樓梯時開過來
    const once = (phase, fn) => { if (st.phase !== phase) { st.phase = phase; fn(); } };
    run([
      ...walkSteps([toWorld(A, 0, 0, G.stairBottom - 0.2)], ctx.speed(), here()),
      { to: toWorld(A, 0, G.floor, G.stairTop + 0.15), dur: D.climb, walk: true, face, each: (e) => { once('climb', () => { ctx.slideCam?.({ ...D.camBack, yaw: face + Math.PI }); camBtn(); }); up(e); } },
      { to: deck, dur: 0.7, walk: true, face, each: () => once('deck', () => ctx.slideCam?.({ ...D.camDoor, yaw: face + D.camDoor.turn })) },
      { to: deck, dur: D.door, face, each: (e) => { once('open', () => setStatus(txt('gondolaOpen'))); link.door(e0, smooth(e)); } },
      { to: mid(k0), dur: 0.9, walk: true, face },
      { to: seat(k0), dur: D.sit, face: look, hop: 0.08, each: (e) => { once('sit', () => setStatus(txt('gondolaSit'))); st.sit = smooth(e); } },
      { to: seat(k0), dur: D.door, face: look, each: (e) => { st.sit = 1; link.door(e0, 1 - smooth(e)); }, then: () => { st.phase = 'ride'; st.waveT = 0; setStatus(txt('gondolaGo')); ctx.onFirst('gondola'); view(st); } },
      { to: seat(k1), dur: secs, face: look, ease: 'both', each: (e) => link.set(lerp(k0, k1, e)) },
      { to: seat(k1), dur: D.door, face: look, each: (e) => { once('arrive', () => { setButtons([]); setStatus(txt('gondolaHere')); ctx.slideCam?.({ ...D.camDoor, yaw: (B.a || 0) + D.camDoor.turn }); st.exit = { x: far.x, z: far.z, heading: (B.a || 0) + Math.PI }; }); link.door(e1, smooth(e)); } },
      { to: mid(k1), dur: D.sit, face: link.yaw + (e0 === 'a' ? 0 : Math.PI), hop: 0.05, each: (e) => { st.sit = 1 - smooth(e); } },
      { to: deckB, dur: 0.9, walk: true, each: () => once('out', () => { st.sit = 0; }) },
      { to: toWorld(B, 0, G.floor, G.stairTop + 0.15), dur: 0.9, walk: true, each: (e) => { once('down', () => { setStatus(txt('down')); ctx.followPrincess(); }); link.door(e1, 1 - smooth(e)); } },
      { to: toWorld(B, 0, 0, G.stairBottom - 0.2), dur: D.down, walk: true },
      ...walkSteps([far], ctx.speed(), toWorld(B, 0, 0, G.stairBottom - 0.2)),
    ], () => done(z));
    return true;
  }
  /** 坐在車廂裡的鏡頭：外面、車廂裡、小公主的眼睛 */
  function view(st) {
    const D = st.D;
    if (st.camView === 1) ctx.slideCam?.({ ...D.camClose, yaw: st.look + D.camClose.turn, snap: true, lock: true, fixed: true });
    else if (st.camView === 2) {
      const sc = P().group.scale.x || 1;
      const k = D.eye.ahead * sc + D.eye.look;
      const at = () => { const p = P().group.position; return { x: p.x + Math.sin(st.look) * k, y: p.y + D.eye.up * sc, z: p.z + Math.cos(st.look) * k }; };
      ctx.zipCam?.(at, { distance: D.eye.look, height: 0, lookHeight: 0, yaw: st.look + Math.PI, snap: true, lock: true, fixed: true });
    } else ctx.slideCam?.({ ...D.camRide, yaw: st.look + D.camRide.turn, lock: true });
  }

  // ---------- 人體大砲 ----------
  /** 身體往前傾 lean 弧度，中心（離腳底 waist）放在 q */
  function float(q, lean, face, waist = CANNON.waist) {
    const g = P().group;
    const c = waist * (g.scale.x || 1);
    g.rotation.order = 'YXZ';
    g.rotation.set(lean, face, 0);
    g.position.set(q.x - Math.sin(lean) * Math.sin(face) * c, q.y - Math.cos(lean) * c, q.z - Math.sin(lean) * Math.cos(face) * c);
  }
  const upright = () => { const g = P().group; g.rotation.set(0, g.rotation.y, 0); g.rotation.order = 'XYZ'; };
  let helmet = null;
  const hats = () => P().parts.slots?.objectsOf?.('headwear') || [];
  function wearHelmet(on, colors) {
    const p = P().parts;
    if (on && !helmet) { helmet = makeHelmet(colors); p.head.add(helmet); }
    if (!on && helmet) { helmet.parent?.remove(helmet); helmet.traverse((o) => o.geometry?.dispose?.()); helmet = null; }
    for (const o of hats()) o.visible = !on;
  }

  function cannon(door, z) {
    const D = R.cannon;
    const C = CANNON;
    const { from: A, to: B, link } = z;
    const face = A.a || 0;
    const far = spot(z.door);
    const sc = P().group.scale.x || 1;
    const waist = C.waist * sc;
    const barrel = z.objs[0]?.getObjectByName('barrel');
    const net = z.objs[1]?.getObjectByName('bounce');
    const st = begin(door, z, { D, face, barrel, net, c: null });
    setStatus(txt('cannonUp'));
    const once = (phase, fn) => { if (st.phase !== phase) { st.phase = phase; st.waveT = 0; fn?.(); } };
    const at = (q) => toWorld(A, q.x, q.y, q.z);
    const tilt = (t) => { st.tilt = t; if (barrel) barrel.rotation.x = Math.PI / 2 - t; };
    tilt(C.aim);
    const deckAt = toWorld(A, C.x, C.deck, C.stand);
    const inside = (t, s) => at(inBarrel(t, s + waist)); // 腳在砲管裡 s 公尺，身體中心的位置
    const stay = (t, s) => { tilt(t); float(inside(t, s), Math.PI / 2 - t, face); };
    const feet = (t, s) => at(inBarrel(t, s));
    const from = inside(C.aim, C.hide);
    const net0 = toWorld(B, C.px, C.bounceY + waist, C.bounceZ);
    const mat0 = toWorld(B, C.px, C.matY + waist, C.matZ);
    const matFeet = toWorld(B, C.px, C.matY, C.matZ);
    const len = Math.hypot(net0.x - from.x, net0.z - from.z);
    const high = arcHigh(len, from.y - net0.y);
    const move = (q, lean) => { st.c = q; float(q, lean, face); };
    /** 砰！發射聲、白煙，彩帶順著砲管噴出去（飛的時候後面還拖著，見 update） */
    const fire = () => {
      const m = at(inBarrel(C.aim, C.muzzle + 0.3));
      const o = at(inBarrel(C.aim, C.muzzle - 0.7));
      ctx.sfx?.play?.('cannon');
      link.fx.burst(m, { paper: false });
      st.party = link.party(D.party);
      st.party.fire(m, { x: m.x - o.x, y: m.y - o.y, z: m.z - o.z }, D.party.speed);
    };
    const counts = [3, 2, 1].map((n) => ({
      to: feet(C.aim, C.hide), dur: D.count, face,
      each: (e) => { if (st.count !== n) { st.count = n; say(String(n), D.count * 900, 'best'); setStatus(txt('cannonReady') + ' ' + n); } st.phase = 'count'; stay(C.aim, C.hide - Math.sin(e * Math.PI) * 0.05); },
    }));
    run([
      ...walkSteps([toWorld(A, C.x, 0, C.stairBottom - 0.35)], ctx.speed(), here()),
      { to: toWorld(A, C.x, C.deck, C.stairTop + 0.1), dur: D.climb, walk: true, face, each: (e) => { once('climb', () => { ctx.slideCam?.({ ...D.camBack, yaw: face + Math.PI }); camBtn(); }); tilt(lerp(C.aim, C.up, smooth(e))); } },
      { to: deckAt, dur: 0.35, walk: true, face },
      { to: deckAt, dur: D.helmet, face, each: (e) => { once('helmet', () => { setStatus(txt('cannonHelmet')); wearHelmet(true, z.colors); }); helmet?.scale.setScalar(0.5 + 0.5 * Math.min(1, e * 3)); } },
      { to: feet(C.up, C.peek), dur: D.jump, face, hop: 1.1, each: (e) => { once('jump', () => ctx.slideCam?.({ ...D.camPeek, yaw: face + D.camPeek.turn })); const g = P().group; g.rotation.order = 'YXZ'; g.rotation.set((Math.PI / 2 - C.up) * e, face, 0); } },
      { to: feet(C.up, C.peek), dur: D.wave, face, each: () => { once('peek', () => setStatus(txt('cannonPeek'))); stay(C.up, C.peek); } },
      { to: feet(C.aim, C.hide), dur: D.aim, face, each: (e) => { once('aim', () => { setStatus(txt('cannonAim')); ctx.slideCam?.({ ...D.camAim, yaw: face + D.camAim.turn }); }); const k = smooth(e); stay(lerp(C.up, C.aim, k), lerp(C.peek, C.hide, Math.min(1, k * 1.6))); } },
      ...counts,
      {
        to: toWorld(B, C.px, C.bounceY, C.bounceZ), dur: rideSeconds(len, ctx.speed(), D.times), face,
        each: (e) => { once('fly', () => { setStatus(txt('cannonFly')); say(txt('cannonBoom'), 900, 'best'); fire(); ctx.onFirst('cannon'); st.c = from; flyView(st); }); move(arcAt(from, net0, high, e), flyLean(e)); },
      },
      { to: toWorld(B, C.px, C.bounceY, C.bounceZ), dur: 0.22, face, each: (e) => { once('press', () => { setButtons([]); setStatus(txt('cannonBounce')); st.camView = 0; ctx.zipCam?.(() => ({ x: st.c.x, y: st.c.y - waist, z: st.c.z }), { ...D.camLand, yaw: face + D.camLand.turn }); st.exit = { x: far.x, z: far.z, heading: (B.a || 0) + Math.PI }; }); const y = -0.35 * Math.sin(e * Math.PI); if (net) net.position.y = 0.93 + y; move({ x: net0.x, y: net0.y + y, z: net0.z }, 0); } },
      { to: matFeet, dur: D.bounce, face, each: (e) => { once('flip'); if (net) net.position.y = 0.93 + 0.1 * Math.sin(e * 22) * (1 - e); move(arcAt(net0, mat0, D.bounceUp, e), Math.PI * 2 * smooth(Math.min(1, e / 0.9))); }, then: upright },
      { to: matFeet, dur: D.pose, face, each: () => once('land', () => { setStatus(txt('cannonLand')); say(txt('cannonTen'), 1800, 'best'); link.fx.burst({ x: matFeet.x, y: matFeet.y + 1.2, z: matFeet.z }, { smoke: false, r: 1.9 }); }) },
      { to: matFeet, dur: 0.3, face, each: () => once('off', () => { wearHelmet(false); ctx.followPrincess(); setStatus(''); }) },
      ...walkSteps([toWorld(B, C.px, 0, C.stairBottom - 0.6), far], ctx.speed(), matFeet),
    ], () => done(z));
    return true;
  }
  /** 飛的時候的鏡頭：旁邊、小公主的臉、小公主的眼睛 */
  function flyView(st) {
    const { D, face } = st;
    const c = () => st.c;
    if (st.camView === 1) ctx.zipCam?.(c, { ...D.camFace, yaw: face + D.camFace.turn, snap: true, lock: true, fixed: true });
    else if (st.camView === 2) {
      const k = D.eye.look;
      ctx.zipCam?.(() => { const g = P().group; const s = g.scale.x || 1; const l = g.rotation.x; const o = D.eye.up * s; const f = D.eye.ahead * s; // 頭的位置再往前看，稍微往下看大海
        const hx = Math.sin(l) * o + f; return { x: st.c.x + Math.sin(face) * (hx + k), y: st.c.y + Math.cos(l) * o + 0.15 - k * 0.22, z: st.c.z + Math.cos(face) * (hx + k) }; },
      { distance: k, height: k * 0.22, lookHeight: 0, yaw: face + Math.PI, snap: true, lock: true, fixed: true });
    } else ctx.zipCam?.(c, { ...D.camFly, yaw: face + D.camFly.turn, lock: true });
  }
  /** 大砲每一段的手腳：[左手, 右手, 左手肘, 右手肘, 左腿, 右腿, 左膝, 右膝, 頭]，手是 [x, z] */
  const CANNON_POSE = {
    jump: () => [[-2.7, -0.35], [-2.7, 0.35], [-0.2, 0], [-0.2, 0], -0.9, -0.5, 1.2, 0.9, 0],
    peek: (w) => [[-0.6, -0.7], [-2.5, 0.65 + Math.sin(w * 9) * 0.2], [-0.8, 0], [-0.25, 0.15 + Math.sin(w * 9 - 0.55) * 0.3], 0, 0, 0, 0, -0.05],
    aim: () => [[0, -0.05], [0, 0.05], [0, 0], [0, 0], 0, 0, 0, 0, 0],
    fly: (w) => [[-3.0, -0.14], [-3.0, 0.14], [0, 0], [0, 0], 0.05 + Math.sin(w * 11) * 0.12, 0.05 - Math.sin(w * 11) * 0.12, 0.1, 0.1, -0.6],
    press: () => [[-0.5, -0.8], [-0.5, 0.8], [-0.3, 0], [-0.3, 0], -0.7, -0.7, 1.1, 1.1, 0],
    flip: () => [[-1.1, -0.1], [-1.1, 0.1], [-1.0, 0], [-1.0, 0], -1.7, -1.7, 1.9, 1.9, 0.25],
    land: (w) => { const k = Math.min(1, w / 0.35); return [[-2.9 * k, -0.72 * k], [-2.9 * k, 0.72 * k], [0, 0], [0, 0], -0.5 * (1 - k), -0.5 * (1 - k), 0.8 * (1 - k), 0.8 * (1 - k), -0.12]; },
  };
  CANNON_POSE.count = CANNON_POSE.aim;
  function limbs(p, [aL, aR, eL, eR, lL, lR, kL, kR, h]) {
    p.armL.rotation.set(aL[0], 0, aL[1]);
    p.armR.rotation.set(aR[0], 0, aR[1]);
    p.elbowL?.rotation.set(eL[0], 0, eL[1]);
    p.elbowR?.rotation.set(eR[0], 0, eR[1]);
    p.legL.rotation.x = lL;
    p.legR.rotation.x = lR;
    if (p.kneeL) p.kneeL.rotation.x = kL;
    if (p.kneeR) p.kneeR.rotation.x = kR;
    p.head.rotation.x = h;
  }

  // ---------- 傳送門 ----------
  let ghosts = null; // 變透明時換上的材質：[{ mesh, old }]
  /** 小公主看得到多少：1 平常、0 全部變成光點 */
  function solid(k) {
    const g = P().group;
    g.visible = k > 0.01;
    if (k >= 1) {
      if (ghosts) { for (const q of ghosts.list) q.mesh.material = q.old; for (const m of ghosts.mats) m.dispose(); ghosts = null; }
      return;
    }
    if (!ghosts) {
      const map = new Map();
      ghosts = { list: [], mats: [] };
      g.traverse((o) => {
        if (!o.isMesh || Array.isArray(o.material)) return;
        if (!map.has(o.material)) {
          const m = o.material.clone();
          m.userData = { ...m.userData, o: o.material.transparent ? o.material.opacity : 1 };
          m.transparent = true;
          m.emissive?.set('#7fdcff');
          map.set(o.material, m);
          ghosts.mats.push(m);
        }
        ghosts.list.push({ mesh: o, old: o.material });
        o.material = map.get(o.material);
      });
    }
    for (const m of ghosts.mats) { m.opacity = m.userData.o * k; if (m.emissive) m.emissiveIntensity = 0.55 * (1 - k); }
  }

  function portal(door, z) {
    const D = R.portal;
    const G = PORTAL;
    const { from: A, to: B, link } = z;
    const [gateA, gateB] = z.objs;
    const face = A.a || 0;
    const faceB = (B.a || 0) + Math.PI; // 對面走出去的方向
    const back = face + D.camGate.turn; // 轉過來面對鏡頭
    const far = spot(z.door);
    const st = begin(door, z, { D, face, gates: z.objs, c: null });
    setStatus(txt('portalUp'));
    const once = (phase, fn) => { if (st.phase !== phase) { st.phase = phase; st.waveT = 0; fn?.(); } };
    const midA = toWorld(A, 0, G.floor, 0);
    const midB = toWorld(B, 0, G.floor, 0);
    const p = toWorld(A, 0, G.gem, 0);
    const q = toWorld(B, 0, G.gem, 0);
    st.at = (k) => arcAt(p, q, G.high, k);
    const secs = rideSeconds(Math.hypot(q.x - p.x, q.z - p.z), ctx.speed(), D.times);
    const y0 = P().group.rotation;
    run([
      ...walkSteps([toWorld(A, 0, 0, G.back)], ctx.speed(), here()),
      { to: toWorld(A, 0, G.step.y, G.step.z), dur: 0.35, walk: true, face, each: () => once('step', () => { ctx.slideCam?.({ ...D.camBack, yaw: face + Math.PI }); camBtn(); }) },
      { to: toWorld(A, 0, G.floor, G.brim), dur: 0.35, walk: true, face },
      { to: midA, dur: 0.8, walk: true, face },
      { to: midA, dur: D.power, each: (e) => { once('power', () => { setStatus(txt('portalOn')); ctx.slideCam?.({ ...D.camGate, yaw: back }); }); y0.y = face + D.camGate.turn * smooth(Math.min(1, e * 1.4)); powerPortal(gateA, smooth(e), ringY(0)); } },
      { to: midA, dur: D.beam, face: back, each: (e) => { once('beam', () => { setStatus(txt('portalBeam')); link.fx.burst({ x: midA.x, y: midA.y + 0.6, z: midA.z }, { smoke: false, r: 1.1 }); }); powerPortal(gateA, 1, ringY(e)); solid(fade(e)); }, then: () => solid(0) },
      { to: midB, dur: secs, face: back, ease: 'both', each: (e) => { once('fly', () => { setStatus(txt('portalFly')); ctx.onFirst('portal'); st.c = p; dotView(st); }); st.c = st.at(e); link.fly(st.at, e); powerPortal(gateA, 1 - Math.min(1, e * 3)); powerPortal(gateB, Math.max(0, e * 3 - 2)); } },
      { to: midB, dur: D.appear, face: faceB, each: (e) => { once('appear', () => { setButtons([]); link.fly(st.at, -1); setStatus(txt('portalHere')); st.camView = 0; ctx.slideCam?.({ ...D.camGate, yaw: faceB + 0.35, snap: true }); st.exit = { x: far.x, z: far.z, heading: faceB }; }); powerPortal(gateB, 1, ringY(e)); solid(1 - fade(e)); }, then: () => { solid(1); link.fx.burst({ x: midB.x, y: midB.y + 1, z: midB.z }, { smoke: false, r: 1.5 }); } },
      { to: midB, dur: D.spin, each: (e) => { once('spin', () => setStatus(txt('portalSpin'))); y0.y = faceB + Math.PI * 2 * smooth(e); powerPortal(gateB, 1 - e); } },
      { to: toWorld(B, 0, G.floor, G.brim), dur: 0.8, walk: true, face: faceB, each: () => once('off', () => { powerPortal(gateB, 0); setStatus(''); ctx.followPrincess(); }) },
      { to: toWorld(B, 0, G.step.y, G.step.z), dur: 0.35, walk: true, face: faceB },
      { to: toWorld(B, 0, 0, G.back), dur: 0.35, walk: true, face: faceB },
      ...walkSteps([far], ctx.speed(), toWorld(B, 0, 0, G.back)),
    ], () => done(z));
    return true;
  }
  /** 光點在飛的鏡頭：旁邊、跟在後面、光點的眼睛 */
  function dotView(st) {
    const { D, face } = st;
    const c = () => st.c;
    if (st.camView === 1) ctx.zipCam?.(c, { ...D.camTail, yaw: face + D.camTail.turn, snap: true, lock: true });
    else if (st.camView === 2) {
      const k = D.eye.look;
      ctx.zipCam?.(() => ({ x: st.c.x + Math.sin(face) * (k + 0.8), y: st.c.y - k * 0.25, z: st.c.z + Math.cos(face) * (k + 0.8) }), { distance: k, height: k * 0.25, lookHeight: 0, yaw: face + Math.PI, snap: true, lock: true, fixed: true });
    } else ctx.zipCam?.(c, { ...D.camFly, yaw: face + D.camFly.turn, snap: true, lock: true });
  }
  const PORTAL_POSE = {
    power: (w) => [[-0.15, -0.3], [-0.15, 0.3], [0, 0], [0, 0], 0, 0, 0, 0, -0.1 + Math.sin(w * 2) * 0.04],
    beam: () => [[-0.2, -0.55], [-0.2, 0.55], [0, 0], [0, 0], 0, 0, 0, 0, -0.16],
    spin: (w) => { const k = Math.min(1, w / 0.25) * Math.min(1, Math.max(0, (1.25 - w) / 0.2)); return [[-0.3 * k, -1.25 * k], [-2.6 * k, 0.55 * k], [0, 0], [0, 0], 0, -0.9 * k, 0, 1.3 * k, 0]; },
  };
  PORTAL_POSE.fly = PORTAL_POSE.appear = PORTAL_POSE.beam;

  const START = { gondola, cannon, portal };
  return {
    start(door) {
      const z = ctx.zipOf(door);
      return z && START[z.ride] && z.link ? START[z.ride](door, z) : false;
    },
    /** C 鍵：先選好，坐好的時候就用那個鏡頭 */
    camKey(st) {
      if (['up', 'arrive', 'out', 'down', 'press', 'flip', 'land', 'off', 'appear', 'spin'].includes(st.phase)) return false;
      st.camView = (st.camView + 1) % 3;
      if (st.phase === 'ride') view(st);
      if (st.phase === 'fly') { if (st.kind === 'portal') dotView(st); else flyView(st); }
      const name = (txt(st.kind + 'Cams') || [])[st.camView];
      if (name) say(name, 1200);
      return true;
    },
    /** 每一格：白煙、彩帶 */
    update(st, dt) {
      st.z.link.fx?.update(dt);
      if (!st.party) return;
      const c = st.c;
      if (st.phase === 'fly' && c && st.last && dt > 0) st.party.trail(c, { x: (c.x - st.last.x) / dt, y: (c.y - st.last.y) / dt, z: (c.z - st.last.z) / dt }, dt);
      st.last = c && { x: c.x, y: c.y, z: c.z };
      st.party.update(dt);
    },
    /** 擺好姿勢（princess.animate 之後） */
    pose(st, p) {
      const f = st.kind === 'cannon' ? CANNON_POSE[st.phase] : st.kind === 'portal' ? PORTAL_POSE[st.phase] : null;
      if (f) limbs(p, f(st.waveT));
      // 探頭時轉過來面對鏡頭，瞄準時轉回去
      if (f && st.kind === 'cannon' && p.body) p.body.rotation.y = st.phase === 'peek' ? st.D.camPeek.turn * Math.min(1, st.waveT / 0.35) : st.phase === 'aim' ? st.D.camPeek.turn * Math.max(0, 1 - st.waveT / 0.35) : 0;
      const squeeze = st.kind === 'cannon' && f && ['jump', 'peek', 'aim', 'count'].includes(st.phase) ? 0.8 : 1; // 在砲管裡裙子收小一點，才不會穿出來
      if (st.kind === 'cannon' && p.skirt) p.skirt.scale.set(squeeze, 1, squeeze);
      if (st.kind === 'gondola') {
        const k = st.sit;
        for (const l of [p.legL, p.legR]) l.rotation.x = lerp(l.rotation.x, -1.45, k);
        for (const l of [p.kneeL, p.kneeR]) if (l) l.rotation.x = lerp(l.rotation.x, 1.35, k);
        sitSkirt(P(), k);
        if (st.phase === 'ride') { // 右手揮手，左手放在腿上
          const w = st.waveT;
          const u = Math.min(1, w / 0.4);
          p.armR.rotation.x = lerp(0, -2.4, u);
          p.armR.rotation.z = (0.7 + Math.sin(w * 7) * 0.18) * u;
          p.armL.rotation.x = -0.35 * u;
          if (p.elbowR) { p.elbowR.rotation.x = -0.3 * u; p.elbowR.rotation.z = (0.15 + Math.sin(w * 7 - 0.55) * 0.28) * u; }
          if (p.elbowL) p.elbowL.rotation.x = -0.6 * u;
        }
      }
    },
    /** 玩完或被打斷：放回平常的樣子 */
    end(st) {
      sitSkirt(P(), 0);
      if (st.kind === 'gondola') { st.z.link.door('a', 0); st.z.link.door('b', 0); }
      if (st.kind === 'cannon') {
        wearHelmet(false);
        upright();
        if (st.barrel) st.barrel.rotation.x = Math.PI / 2 - CANNON.aim;
        if (st.net) st.net.position.y = 0.93;
        st.z.link.fx.group.visible = false;
        st.party?.clear();
      }
      if (st.kind === 'portal') {
        solid(1);
        for (const o of st.gates) powerPortal(o, 0);
        st.z.link.fly(st.at, -1);
        st.z.link.fx.group.visible = false;
      }
      const p = P().parts;
      if (p?.body) p.body.rotation.y = 0;
      for (const q of [p?.armL, p?.armR, p?.elbowL, p?.elbowR]) if (q) q.rotation.z = 0;
    },
  };
}
