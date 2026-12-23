// world/play-rides.js
// 橋旁邊的新設施怎麼玩（2026-12-23 家長 ok）：觀光纜車。world/play-mode.js 開始、每一格叫這裡擺姿勢。
//   纜車：爬上高台 → 車廂過來、門自動打開 → 走進去坐好、門關上 → 看風景過海 → 對面開門、走下樓梯。
//     按 C 換鏡頭：外面、車廂裡、小公主的眼睛。兩頭都能坐。
// 規則和尺寸在 engine/rides.js，數字在 config/toys.json 的 play，模型在 world/rides3d.js。
import { gondolaGeo, rideSeconds } from '../engine/rides.js';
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

  const START = { gondola };
  return {
    start(door) {
      const z = ctx.zipOf(door);
      return z && START[z.ride] && z.link ? START[z.ride](door, z) : false;
    },
    /** C 鍵：先選好，坐好的時候就用那個鏡頭 */
    camKey(st) {
      if (st.kind !== 'gondola' || ['arrive', 'out', 'down'].includes(st.phase)) return false;
      st.camView = (st.camView + 1) % 3;
      if (st.phase === 'ride') view(st);
      const name = (txt('gondolaCams') || [])[st.camView];
      if (name) say(name, 1200);
      return true;
    },
    /** 擺好姿勢（princess.animate 之後） */
    pose(st, p) {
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
      const p = P().parts;
      for (const q of [p?.armL, p?.armR, p?.elbowL, p?.elbowR]) if (q) q.rotation.z = 0;
    },
  };
}
