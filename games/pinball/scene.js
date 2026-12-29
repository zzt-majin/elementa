// games/pinball/scene.js
// 守護神彈珠台的 3D 場景（2026-12-28）：自己一個場景，借用網站的畫布（renderer），玩完還回去。小公主不用搬進來。
// 規則和物理在 engine/pinball.js；這裡只照 g 的數字把球、擋板、燈擺好。台子不會動，所以影子只算一次，平板才跑得動。
import * as THREE from 'three';
import { TABLE, BALL_R } from '../../engine/pinball.js';
import { makePinball } from '../../world/pinball3d.js';
import { makeGuardian } from '../../world/zodiac3d.js';

const HOP = 0.42; // 守護神跳一下幾秒

/** h：{ renderer, canvas, text（gameWorld.pin）, environment() } */
export function createPinScene(h) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 160);
  const cv = document.createElement('canvas');
  cv.width = 2;
  cv.height = 128;
  const c = cv.getContext('2d');
  const sky = c.createLinearGradient(0, 0, 0, 128);
  for (const [at, k] of [[0, '#ffe3ef'], [0.55, '#efe2ff'], [1, '#cfeaff']]) sky.addColorStop(at, k);
  c.fillStyle = sky;
  c.fillRect(0, 0, 2, 128);
  scene.background = new THREE.CanvasTexture(cv);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.DirectionalLight('#fff4e2', 2);
  sun.position.set(-7, 18, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -14, near: 1, far: 45 });
  sun.shadow.normalBias = 0.05;
  sun.shadow.autoUpdate = false;
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9b8ff', 1.5), sun, sun.target);

  let table = null;
  const pals = {}; // 守護神：id → { m, at }
  const todo = [...TABLE.bumpers.map((b, i) => ({ id: b.id, bumper: i })), { id: 'sheep', wheel: true }, ...TABLE.guards.map((k, i) => ({ id: k.id, guard: i }))];
  /** 一次做一樣，遊樂園裡有空的時候先做好，開始玩才不會等；全部做完回傳 false */
  function warm() {
    if (!table) { table = makePinball(h.text); scene.add(table.group); return true; }
    const k = todo.shift();
    if (!k) return false;
    const m = makeGuardian(k.id);
    if (!m) return true;
    const p = { m, hop: 0, y: 0, z0: m.wave?.rotation.z || 0 };
    pals[k.id] = p;
    if (k.bumper !== undefined) {
      const b = table.bumpers[k.bumper];
      p.y = b.y;
      m.group.scale.setScalar(b.r * 0.66);
      m.group.position.y = p.y;
      b.cap.add(m.group);
    } else {
      const at = k.wheel ? TABLE.wheel : TABLE.guards[k.guard];
      p.y = k.wheel ? 0.3 : 0;
      m.group.scale.setScalar(k.wheel ? 0.42 : 0.44);
      m.group.position.set(at.x, p.y, at.z);
      if (!k.wheel) m.group.rotation.y = -at.side * 0.5;
      scene.add(m.group);
    }
    return true;
  }

  // ---------- 鏡頭：整台剛好放進畫面空著的地方 ----------
  const P = new THREE.Vector3();
  const dir = new THREE.Vector3();
  let seen = '';
  /** room：{ l, r, t, b } 四邊要留多少像素給按鈕和分數；castle：要不要看到上面的城堡 */
  function fit(room, castle) {
    const w = h.canvas.clientWidth || 1;
    const hh = h.canvas.clientHeight || 1;
    const key = [w, hh, room.l, room.r, room.t, room.b, castle].join();
    if (key === seen) return;
    seen = key;
    const rw = Math.max(80, w - room.l - room.r);
    const rh = Math.max(80, hh - room.t - room.b);
    const wide = Math.max(0, Math.min(1, (rw / rh - 0.55) / 0.5)); // 橫的螢幕看斜一點，台子才會大
    const pitch = 1.1 - wide * 0.14;
    dir.set(0, Math.sin(pitch), Math.cos(pitch));
    const pts = [[-5.6, 1.2, 9.6], [5.6, 1.2, 9.6], [-5.8, -1.1, 9.8], [5.8, -1.1, 9.8], [-5.6, 1.2, -9.3], [5.6, 1.2, -9.3]];
    if (castle) pts.push([-5.6, 4.9, -10.9], [5.6, 4.9, -10.9], [0, 5.3, -11]);
    camera.aspect = w / hh;
    camera.clearViewOffset();
    const box = (d) => {
      camera.position.copy(dir).multiplyScalar(d);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      const o = { x0: 9, x1: -9, y0: 9, y1: -9 };
      for (const p of pts) { P.set(...p).project(camera); o.x0 = Math.min(o.x0, P.x); o.x1 = Math.max(o.x1, P.x); o.y0 = Math.min(o.y0, P.y); o.y1 = Math.max(o.y1, P.y); }
      return o;
    };
    let near = 18;
    let far = 130;
    for (let i = 0; i < 24; i++) { const d = (near + far) / 2; const o = box(d); if ((o.x1 - o.x0) / 2 * w > rw || (o.y1 - o.y0) / 2 * hh > rh) near = d; else far = d; }
    const o = box(far);
    const cx = ((o.x0 + o.x1) / 2 + 1) / 2 * w;
    const cy = (1 - (o.y0 + o.y1) / 2) / 2 * hh;
    camera.setViewOffset(w, hh, cx - (room.l + rw / 2), cy - (room.t + rh / 2), w, hh);
  }
  /** 台面上的一點在畫面的哪裡（像素），放「+100」用 */
  function toScreen(x, y, z) { P.set(x, y, z).project(camera); return { x: (P.x + 1) / 2 * h.canvas.clientWidth, y: (1 - P.y) / 2 * h.canvas.clientHeight }; }

  // ---------- 每一格 ----------
  let g = null;
  let t = 0;
  let saved = null;
  let board = { score: -1, balls: -1, twice: false, wait: 0 };
  let zod = '';
  let spin = 0; // 摩天輪轉多快
  let party = 0; // 全部的燈一起閃幾秒
  const flash = new Map(); // 哪一盞燈 → 還要亮幾秒
  let slow = { n: 0, sum: 0, level: 0 };
  const blink = (m, sec) => { if (m) flash.set(m, sec); };
  const hop = (id) => { if (pals[id]) pals[id].hop = HOP; };

  function event(e) {
    if (e.type === 'bumper') { hop(e.id); blink(table.bumpers[e.i].glow, 0.18); table.bumpers[e.i].hit = 0.2; }
    if (e.type === 'lane') blink(table.lanes[e.i], 0.25);
    if (e.type === 'lanes') { for (const m of table.lanes) blink(m, 1); party = 0.8; }
    if (e.type === 'sling') table.slings[e.side < 0 ? 0 : 1].kick = 0.14;
    if (e.type === 'spin') spin = e.dir * (6 + e.n * 2.5);
    if (e.type === 'zodiac') hop('sheep');
    if (e.type === 'guard') hop(TABLE.guards[e.i].id);
    if (e.type === 'hole' || e.type === 'prize') blink(table.holeGlow, 1.2);
    if (e.type === 'double' || e.type === 'cards' || e.type === 'ramp') party = e.type === 'double' ? 2.4 : 1.1;
  }

  const tint = new THREE.Color();
  function frame(dt, moving) {
    if (!g) return;
    t += dt;
    const b = g.ball;
    const T = table;
    // 球
    const hide = g.mode === 'ask' || g.mode === 'over';
    const deep = b.hole > 0 ? Math.min(1, (1.3 - b.hole) / 0.2, b.hole / 0.12) : 0;
    T.ball.visible = !hide && deep < 0.95;
    T.ball.scale.setScalar(1 - deep * 0.6);
    const pull = g.mode === 'ready' ? g.charge * 0.75 : 0;
    T.ball.position.set(b.x, BALL_R + (b.y || 0) + (b.ramp >= 0 ? 0.05 : 0) - deep * 0.3, b.z + pull);
    T.ball.rotation.x += b.vz * dt * 2;
    T.shade.visible = T.ball.visible && !deep;
    T.shade.position.set(b.x + (b.y || 0) * 0.3, 0.03, b.z + pull);
    // 彈簧
    const pz = TABLE.lane.ball.z + BALL_R + 0.12 + pull;
    T.plunger.position.z = pz;
    T.spring.position.z = pz + 0.1;
    T.spring.scale.z = Math.max(0.2, 8.95 - pz - 0.1);
    T.gate.visible = !b.lane;
    // 擋板
    g.flippers.forEach((f, i) => { T.flippers[i].rotation.y = f.side < 0 ? -f.a : Math.PI + f.a; });
    // 標靶：倒下去、站起來
    T.cards.forEach((o, i) => { const to = g.cards[i] ? 0 : -0.95; o.position.y += (to - o.position.y) * Math.min(1, dt * 14); o.visible = o.position.y > -0.9; });
    // 燈
    for (const [m, s] of flash) { if (s - dt <= 0) flash.delete(m); else flash.set(m, s - dt); }
    T.lanes.forEach((m, i) => m.material.color.copy(g.lanes[i] || (flash.has(m) && Math.sin(t * 40) > 0) ? m.userData.on : m.userData.off));
    for (const m of [T.holeGlow, ...T.bumpers.map((x) => x.glow)]) m.material.color.copy(flash.has(m) ? m.userData.on : m.userData.off);
    if (party > 0) party -= dt;
    const beat = party > 0 || g.double > 0 ? 0.62 + 0.38 * Math.sin(t * 14) : 0.92;
    T.bulbs.material.color.copy(tint.setRGB(beat, beat, beat));
    // 彈跳台、三角彈簧
    for (const p of T.bumpers) { if (p.hit > 0) p.hit = Math.max(0, p.hit - dt); const k = (p.hit || 0) / 0.2; p.cap.position.y = 0.78 - Math.sin(k * Math.PI) * 0.2; p.cap.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.09); }
    for (const s of T.slings) { if (s.kick > 0) s.kick = Math.max(0, s.kick - dt); const k = Math.sin((s.kick || 0) / 0.14 * Math.PI) * 0.16; s.band.position.set(s.n[0] * k, 0, s.n[1] * k); }
    // 摩天輪
    spin += (0.5 * Math.sign(spin || 1) - spin) * Math.min(1, dt * 0.9);
    T.spinner.rotation.z += spin * dt;
    T.star.rotation.y = t * 1.3;
    // 守護神：平常輕輕搖，被撞到跳一下、揮手
    for (const [id, p] of Object.entries(pals)) {
      if (p.hop > 0) p.hop = Math.max(0, p.hop - dt);
      const up = Math.sin(p.hop / HOP * Math.PI);
      p.m.group.position.y = p.y + up * 0.45;
      if (p.m.nod) p.m.nod.rotation.z = Math.sin(t * 2.2 + p.y * 9 + id.length) * 0.06;
      for (const w of p.m.wings) w.rotation.y = Math.sign(w.scale.x) * (0.3 + Math.sin(t * (p.hop > 0 ? 30 : 5) + id.length) * 0.3);
      if (p.m.wave) p.m.wave.rotation.z = p.z0 + (p.hop > 0 || party > 0 ? Math.sin(t * 16) * 0.35 : 0);
    }
    // 守門員用過了就坐下來休息（變矮一點），還可以踢的時候站著
    TABLE.guards.forEach((k, i) => { const p = pals[k.id]; if (!p) return; const s = 0.44 * (g.guards[i] || p.hop > 0 ? 1 : 0.62); const o = p.m.group.scale; o.setScalar(o.x + (s - o.x) * Math.min(1, dt * 8)); });
    // 轉盤、計分板：有變才重畫；分數一直跳，最多 1 秒畫 8 次
    const z = g.zodiac.map(Number).join('') + (g.double > 0);
    if (z !== zod) { zod = z; T.wheel(g.double > 0 ? g.zodiac.map(() => true) : g.zodiac); }
    board.wait -= dt;
    const twice = g.double > 0;
    const left = g.balls + (hide ? 0 : 1); // 正在玩的也算
    if (board.wait <= 0 && (board.score !== g.score || board.balls !== left || board.twice !== twice)) { board = { score: g.score, balls: left, twice, wait: 0.125 }; T.score(g.score, left, twice); }
    if (moving) watch(dt);
  }
  /** 平板跑太慢：降解析度 */
  function watch(dt) {
    if (document.hidden) return;
    slow.n += 1;
    slow.sum += dt;
    if (slow.n < 50) return;
    const avg = slow.sum / slow.n;
    slow.n = 0;
    slow.sum = 0;
    if (avg < 0.03 || slow.level >= 2) return;
    slow.level += 1;
    h.renderer.setPixelRatio(Math.min([1, 0.75][slow.level - 1], h.renderer.getPixelRatio()));
  }

  return {
    scene, camera, warm, fit, toScreen, event, frame,
    enter() {
      while (warm()) { /* 還沒做完的一次做完 */ }
      scene.environment = h.environment?.() || null;
      scene.environmentIntensity = 0.45;
      if (saved === null) saved = h.renderer.getPixelRatio();
      slow = { n: 0, sum: 0, level: 0 };
      seen = '';
      sun.shadow.needsUpdate = true;
    },
    leave() {
      if (saved !== null && h.renderer.getPixelRatio() !== saved) h.renderer.setPixelRatio(saved);
      saved = null;
      g = null;
    },
    begin(next) {
      g = next;
      table.setFlipper(g.level.flipper);
      zod = '';
      board = { score: -1, balls: -1, twice: false, wait: 0 };
      party = 0;
      flash.clear();
      for (const p of Object.values(pals)) p.hop = 0;
      frame(0, false);
    },
    render() { h.renderer.render(scene, camera); },
    debug: () => ({ slow: slow.level, calls: h.renderer.info.render.calls, tris: h.renderer.info.render.triangles }),
  };
}
