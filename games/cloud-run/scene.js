// games/cloud-run/scene.js
// 雲端快跑的 3D 場景（2026-12-28）：自己一個場景，借用網站的畫布（renderer）和現在穿著造型的小公主，跑完還回去。
// 規則在 engine/cloudrun.js；這裡只照 run 的數字把東西擺好。跑道、星星、雲都是「一次畫完」，平板才跑得動。
import * as THREE from 'three';
import { LANES, SLICE, MOVE, sliceOpen } from '../../engine/cloudrun.js';
import { makeObstacle, starGeometry, starMaterial, makeBubble, makeMagnet, cloudGeometry, cloudMaterial, makeRainbow, makeFinish } from '../../world/cloudrun3d.js';
import { ZODIAC, makeGuardian } from '../../world/zodiac3d.js';
import { makeStreamers } from '../../world/streamers.js';

const LANE = 1.7;
const EDGE = LANE * LANES / 2 + 0.3;
const AHEAD = 32; // 前面畫幾格（一格 3 公尺）
const BACK = 4;
const N = AHEAD + BACK;
const STARS = 90;
const CLOUDS = 46;
const FAR = AHEAD * SLICE;
/** 四種天空：top、low 天空上下的顏色，fog 遠方，cloud 雲，a、b 地磚，rail 欄杆 */
const ZONES = [
  { top: '#6fbdf2', low: '#fff0f5', fog: '#e4f2fb', cloud: '#ffffff', a: '#fff8f2', b: '#ffdfea', rail: '#f58fb2', sun: '#fff3df', power: 2.3, amb: 1.45 },
  { top: '#58c4cf', low: '#fffbd8', fog: '#e2f8ec', cloud: '#fdfffb', a: '#fffef0', b: '#c9f0dc', rail: '#38b59b', sun: '#fffbe0', power: 2.3, amb: 1.45 },
  { top: '#8c6cc4', low: '#ffc08c', fog: '#ffc7ab', cloud: '#ffd9d3', a: '#fff0dc', b: '#ffc49c', rail: '#e8685a', sun: '#ffc88a', power: 2.4, amb: 1.25 },
  { top: '#17184a', low: '#6d5cb0', fog: '#5b50a0', cloud: '#a79be0', a: '#dcd6ff', b: '#a9a0ee', rail: '#ffd35c', sun: '#cfd4ff', power: 1.7, amb: 1.25 },
].map((z) => { const o = { ...z }; for (const k of ['top', 'low', 'fog', 'cloud', 'a', 'b', 'rail', 'sun']) o[k] = new THREE.Color(z[k]); return o; });
export const ZONE_COUNT = ZONES.length;
const laneX = (l) => (l - 1) * LANE;
const zoneAt = (d, goal) => Math.max(0, Math.min(ZONES.length - 1, Math.floor(d / (goal / ZONES.length))));

/** h：{ renderer, princess（makePrincess 的模型）, home（平常放小公主的場景）, canvas, text, environment() } */
export function createRunScene(h) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 260);
  scene.fog = new THREE.Fog('#ffffff', 26, FAR - 8);

  // 天空：上下漸層，換一段風景時慢慢變
  const cv = document.createElement('canvas');
  cv.width = 2;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const skyTex = new THREE.CanvasTexture(cv);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1.4);
  const sun = new THREE.DirectionalLight('#ffffff', 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 15, bottom: -15, near: 1, far: 50 });
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);
  // 星空：最後一段才看得到
  const pts = [];
  for (let i = 0; i < 380; i++) pts.push((Math.random() - 0.5) * 190, Math.random() * 80 - 2, -110 - Math.random() * 20);
  const night = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.PointsMaterial({ color: '#fff6cf', size: 0.7, fog: false, transparent: true, opacity: 0 }));
  night.frustumCulled = false;
  scene.add(night);

  const std = (o = {}) => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, ...o });
  const many = (geo, mat, n, shadow = false) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    m.receiveShadow = shadow;
    m.count = 0;
    scene.add(m);
    return m;
  };
  const tiles = many(new THREE.BoxGeometry(LANE - 0.07, 0.34, SLICE - 0.06), std(), N * LANES, true);
  const slab = many(new THREE.BoxGeometry(LANE * LANES - 0.1, 0.4, SLICE), std(), N);
  const railGeo = new THREE.CylinderGeometry(0.17, 0.17, SLICE, 10);
  railGeo.rotateX(Math.PI / 2);
  const rails = many(railGeo, std({ roughness: 0.5 }), N * 2);
  const knobs = many(new THREE.SphereGeometry(0.24, 12, 9), std({ color: '#ffd34d', roughness: 0.32 }), N * 2);
  const puffs = many(new THREE.SphereGeometry(0.95, 10, 7), cloudMaterial(), N * 4);
  const cGeo = cloudGeometry();
  const clouds = many(cGeo, cloudMaterial(), CLOUDS);
  const starMesh = many(starGeometry(), starMaterial(), STARS);
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const size = new THREE.Vector3();
  const col = new THREE.Color();

  // 腳下的小雲（滑過去、掉下去時）、泡泡、影子
  const sled = new THREE.Mesh(cGeo, cloudMaterial());
  const shield = makeBubble(1.25, 0.2, false);
  const shade = new THREE.Mesh(new THREE.CircleGeometry(0.46, 20), new THREE.MeshBasicMaterial({ color: '#4a3a5a', transparent: true, opacity: 0.22, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  scene.add(sled, shield, shade);
  const party = makeStreamers({ curls: 40, flakes: 110, trail: 0, life: 3.4 }, ['#ff7fa8', '#ffd45e', '#69cfe0', '#ffffff', '#8be0a4']);
  scene.add(party.group);

  // 守護神：每一格做一隻，開始跑以前就做好（12 隻一次做完會卡一下）
  const pals = [];
  const waiting = [...ZODIAC];
  if (!waiting.includes('sheep')) waiting.push('sheep');
  function warm() {
    const id = waiting.shift();
    if (!id) return false;
    const m = makeGuardian(id);
    if (m) {
      m.id = id;
      m.setPose('sit');
      m.group.visible = false;
      m.rest = m.wave ? { x: m.wave.rotation.x, z: m.wave.rotation.z } : null;
      scene.add(m.group);
      pals.push(m);
    }
    return true;
  }

  const pool = { book: [], gate: [], pencil: [] };
  const shown = new Map(); // 第幾排 → [{ kind, obj }]
  const stock = {};
  function take(kind) {
    const had = pool[kind].pop();
    if (had) { had.visible = true; return had; }
    stock[kind] = stock[kind] || makeObstacle(kind);
    const o = stock[kind].clone(true);
    scene.add(o);
    return o;
  }
  function giveBack(list) { for (const x of list) { x.obj.visible = false; x.obj.rotation.set(0, 0, 0); pool[x.kind].push(x.obj); } }

  let run = null;
  let finish = null;
  let arches = [];
  let items = [];
  let zone = -1;
  let mix = 1;
  const now = { top: new THREE.Color(), low: new THREE.Color(), fog: new THREE.Color(), cloud: new THREE.Color(), sun: new THREE.Color(), power: 2, amb: 1.4, night: 0 };
  let was = null;
  let first = -999;
  let cloudSeats = [];
  let spots = [];
  let t = 0;
  let cheer = -1; // 到終點以後幾秒
  let fall = -1;
  let bump = -1;
  let puff = 0; // 小雲出來多少
  let saved = null;
  let sound = () => {};
  let slow = { n: 0, sum: 0, level: 0 };

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#' + now.top.getHexString());
    g.addColorStop(0.62, '#' + now.low.getHexString());
    g.addColorStop(1, '#' + now.fog.getHexString());
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 128);
    skyTex.needsUpdate = true;
  }
  function stepZone(dt) {
    const z = zoneAt(run.d, run.course.goal);
    if (z !== zone) {
      was = zone < 0 ? null : { top: now.top.clone(), low: now.low.clone(), fog: now.fog.clone(), cloud: now.cloud.clone(), sun: now.sun.clone(), power: now.power, amb: now.amb, night: now.night };
      mix = zone < 0 ? 1 : 0;
      zone = z;
      was = was || { ...ZONES[z], night: z === 3 ? 1 : 0 };
    } else if (mix >= 1 && was === null) return;
    mix = Math.min(1, mix + dt / 1.6);
    const to = ZONES[zone];
    for (const k of ['top', 'low', 'fog', 'cloud', 'sun']) now[k].copy(was[k]).lerp(to[k], mix);
    now.power = was.power + (to.power - was.power) * mix;
    now.amb = was.amb + (to.amb - was.amb) * mix;
    now.night = was.night + ((zone === ZONES.length - 1 ? 1 : 0) - was.night) * mix;
    drawSky();
    scene.fog.color.copy(now.fog);
    hemi.groundColor.copy(now.fog);
    hemi.intensity = now.amb;
    sun.color.copy(now.sun);
    sun.intensity = now.power;
    clouds.material.color.copy(now.cloud);
    clouds.material.emissive.copy(now.cloud);
    puffs.material.color.copy(now.cloud);
    night.material.opacity = now.night;
    if (mix >= 1) was = null;
  }

  /** 跑道：前進一格才重排一次 */
  function layTrack() {
    const at = Math.floor(run.d / SLICE) - BACK + 1;
    if (at === first) return;
    first = at;
    let a = 0; let b = 0; let c = 0; let k = 0; let p = 0;
    for (let i = at; i < at + N; i++) {
      if (!sliceOpen(run.course, i)) continue;
      const Z = ZONES[zoneAt(i * SLICE, run.course.goal)];
      const z = -(i + 0.5) * SLICE;
      for (let l = 0; l < LANES; l++) {
        tiles.setMatrixAt(a, m4.makeTranslation(laneX(l), -0.17, z));
        tiles.setColorAt(a++, (i + l) & 1 ? Z.a : Z.b);
      }
      slab.setMatrixAt(b, m4.makeTranslation(0, -0.45, z));
      slab.setColorAt(b++, Z.a);
      for (const s of [-1, 1]) {
        rails.setMatrixAt(c, m4.makeTranslation(s * EDGE, 0.12, z));
        rails.setColorAt(c++, Z.rail);
        if (i % 2 === 0 || !sliceOpen(run.course, i - 1) || !sliceOpen(run.course, i + 1)) knobs.setMatrixAt(k++, m4.makeTranslation(s * EDGE, 0.36, z));
        for (let n = 0; n < 2; n++) {
          const r = Math.abs(Math.sin(i * 7.3 + s * 2.1 + n * 4.7));
          pos.set(s * (0.9 + r * 1.3), -1.05, z + (n - 0.5) * 1.5);
          puffs.setMatrixAt(p++, m4.compose(pos, q4.identity(), size.set(0.8 + r * 0.4, 0.62, 0.9)));
        }
      }
    }
    for (const [m, n] of [[tiles, a], [slab, b], [rails, c], [knobs, k], [puffs, p]]) { m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  function layRows() {
    run.course.rows.forEach((row, i) => {
      const near = row.d > run.d - 7 && row.d < run.d + FAR;
      if (near === shown.has(i) || row.gap) return;
      if (!near) { giveBack(shown.get(i)); shown.delete(i); return; }
      shown.set(i, row.cells.flatMap((kind, l) => {
        if (!kind) return [];
        const obj = take(kind);
        obj.position.set(laneX(l), 0, -row.d);
        return [{ kind, obj, lane: l }];
      }));
    });
  }
  function layStars() {
    let n = 0;
    const pull = run.magnet > 0;
    for (let i = 0; i < run.course.stars.length && n < STARS; i++) {
      const s = run.course.stars[i];
      if (s.d < run.d - 3) continue;
      if (s.d > run.d + FAR * 0.8) break;
      if (run.got.has(i)) continue;
      pos.set(laneX(s.lane), s.y + Math.sin(t * 3 + i) * 0.05, -s.d);
      const near = s.d - run.d;
      if (pull && near < 8.5 && near > -1) { // 磁鐵：飛過來
        const k = 1 - Math.max(0, near - 5) / 3.5;
        pos.x += (laneX(run.x) - pos.x) * k * 0.8;
        pos.y += (run.y + 1 - pos.y) * k * 0.8;
      }
      starMesh.setMatrixAt(n++, m4.compose(pos, q4.setFromAxisAngle(UP, t * 2.4 + i * 0.35), size.setScalar(1)));
    }
    starMesh.count = n;
    starMesh.instanceMatrix.needsUpdate = true;
    for (const it of items) {
      it.obj.visible = !run.took.has(it.i) && it.d > run.d - 3 && it.d < run.d + FAR * 0.8;
      if (it.obj.visible) { it.obj.position.y = 1.05 + Math.sin(t * 2.6 + it.i) * 0.1; it.obj.rotation.y = t * 1.6; }
    }
  }
  function layClouds() {
    cloudSeats.forEach((c, i) => {
      while (c.d < run.d - 10) c.d += FAR + 14;
      pos.set(c.x, c.y, -c.d);
      clouds.setMatrixAt(i, m4.compose(pos, q4.identity(), size.setScalar(c.s)));
    });
    clouds.count = cloudSeats.length;
    clouds.instanceMatrix.needsUpdate = true;
  }
  function stepPals(dt) {
    spots.forEach((s) => {
      const m = s.m;
      const near = s.d - run.d;
      m.group.visible = near > -8 && near < 62;
      if (!m.group.visible) return;
      const beat = t * 1.7 + s.d;
      m.group.position.set(s.x, s.y + Math.sin(beat) * 0.12, -s.d);
      if (s.home) m.group.lookAt(laneX(1), m.group.position.y, -run.course.goal + 6);
      else m.group.rotation.y = Math.sign(-s.x) * 0.75;
      for (const w of m.wings) w.rotation.y = Math.sign(w.scale.x) * (0.35 + Math.sin(t * 7.5 + s.d) * 0.4);
      const hi = near < 17;
      if (hi && !s.said) { s.said = true; sound(m.id === 'sheep' ? 'baa' : 'zodiac-' + m.id, { level: 0.45 }); }
      if (m.wave && m.rest) m.wave.rotation.z = m.rest.z + (hi || s.home ? Math.sin(t * 11) * 0.34 : 0);
      if (m.nod) m.nod.rotation.z = Math.sin(beat * 1.4) * 0.07;
    });
  }

  const P = h.princess;
  function stepGirl(dt, moving) {
    const g = P.group;
    const q = P.parts;
    const speed = moving ? 5.6 : 0;
    P.animate(dt, speed);
    let y = run.y;
    let lean = 0;
    let turn = Math.PI;
    const air = run.jump >= 0;
    const sit = run.slide >= 0 ? Math.min(1, run.slide / 0.09, (MOVE.slide - run.slide) / 0.1) : 0;
    if (fall >= 0) fall += dt;
    if (bump >= 0) bump += dt;
    if (air) {
      const k = Math.min(1, run.y / 0.5);
      q.legL.rotation.x = q.legL.rotation.x * (1 - k) - 0.95 * k;
      q.kneeL.rotation.x = q.kneeL.rotation.x * (1 - k) + 1.2 * k;
      q.legR.rotation.x = q.legR.rotation.x * (1 - k) + 0.35 * k;
      q.kneeR.rotation.x = q.kneeR.rotation.x * (1 - k) + 0.9 * k;
      q.armL.rotation.z = -0.2 - 1.5 * k;
      q.armR.rotation.z = 0.2 + 1.5 * k;
    }
    const seat = Math.max(sit, fall >= 0 ? Math.min(1, fall / 0.25) : 0);
    if (seat > 0) {
      q.legL.rotation.x += (-1.5 - q.legL.rotation.x) * seat;
      q.legR.rotation.x += (-1.35 - q.legR.rotation.x) * seat;
      q.kneeL.rotation.x += (0.15 - q.kneeL.rotation.x) * seat;
      q.kneeR.rotation.x += (0.45 - q.kneeR.rotation.x) * seat;
      q.armL.rotation.x += (0.5 - q.armL.rotation.x) * seat;
      q.armR.rotation.x += (0.5 - q.armR.rotation.x) * seat;
      q.armL.rotation.z += (-0.75 - q.armL.rotation.z) * seat;
      q.armR.rotation.z += (0.75 - q.armR.rotation.z) * seat;
      q.head.rotation.x = 0.22 * seat;
      y -= 0.42 * seat;
      lean = -0.12 * seat;
    }
    if (fall >= 0) y -= Math.min(1, fall / 0.35) * 0.75 - Math.sin(Math.min(1, fall / 0.8) * Math.PI) * 0.2;
    let back = 0;
    if (bump >= 0 && run.mode === 'hit') { const k = Math.min(1, bump / 0.35); back = Math.sin(k * Math.PI / 2) * 0.8; y += Math.sin(k * Math.PI) * 0.25; lean = 0.18 * Math.sin(k * Math.PI); }
    let z = -run.d + back;
    if (cheer >= 0) {
      z -= Math.min(cheer, 0.7) * 3.4;
      const k = Math.max(0, Math.min(1, (cheer - 0.7) / 0.4));
      turn = Math.PI * (1 - k) + 0.1;
      if (k > 0) {
        q.armL.rotation.z = -0.2 - 2.4 * k;
        q.armR.rotation.z = 0.2 + 2.4 * k;
        y += Math.abs(Math.sin((cheer - 0.7) * 6.5)) * 0.24 * (cheer < 4 ? 1 : 0);
      }
    }
    if (seat > 0) for (const c of q.capes || []) c.visible = false; else for (const c of q.capes || []) c.visible = true;
    P.settleLegs?.();
    const mid = cheer >= 0 ? Math.min(1, cheer / 0.7) : 0; // 到終點：跑到正中間
    g.position.set(laneX(run.x) * (1 - mid), y, z);
    g.rotation.set(lean, turn - (run.lane - run.x) * 0.35 * (cheer >= 0 ? 0 : 1), 0, 'YXZ');
    puff += (seat - puff) * Math.min(1, dt * 18);
    sled.visible = puff > 0.03;
    sled.position.set(g.position.x, y + 0.6, z);
    sled.scale.set(0.5 * puff, 0.42 * puff, 0.62 * puff);
    shield.visible = cheer < 0 && (run.bubble || run.safe > 0);
    shield.position.set(g.position.x, y + 1.05, z);
    shield.scale.setScalar(1 + Math.sin(t * 6) * 0.02);
    if (run.safe > 0 && run.safe < 0.7) shield.visible = Math.sin(t * 28) > 0;
    shade.visible = fall < 0 && !(air && !sliceOpen(run.course, Math.floor(run.d / SLICE)));
    shade.position.set(g.position.x, 0.025, z);
    shade.scale.setScalar(1 - Math.min(0.5, run.y * 0.3));
    return z;
  }
  function stepCamera(dt, z, snap) {
    const w = h.canvas.clientWidth || 1;
    const hh = h.canvas.clientHeight || 1;
    const asp = w / hh;
    const tall = Math.max(0, Math.min(1, (1.3 - asp) / 0.8)); // 直的螢幕：鏡頭高一點、遠一點
    camera.aspect = asp;
    camera.fov = 48 + tall * 14;
    const x = laneX(run.x);
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    const near = cheer >= 0 ? Math.min(1, cheer / 1.2) : 0;
    camTo.set(x * 0.62 * (1 - near), 3.5 + tall * 0.6 - near * 1.0, z + 6.3 + tall * 0.4 + near * 1.6);
    lookTo.set(x * 0.5 * (1 - near), 1.4 + near * 0.55, z - 6.5 + near * 6);
    camAt.x += (camTo.x - camAt.x) * k; camAt.y += (camTo.y - camAt.y) * k; camAt.z = snap || !near ? camTo.z : camAt.z + (camTo.z - camAt.z) * k;
    lookAt.x += (lookTo.x - lookAt.x) * k; lookAt.y += (lookTo.y - lookAt.y) * k; lookAt.z = snap || !near ? lookTo.z : lookAt.z + (lookTo.z - lookAt.z) * k;
    camera.position.copy(camAt);
    if (bump >= 0 && bump < 0.3) camera.position.x += Math.sin(bump * 70) * 0.06 * (1 - bump / 0.3);
    camera.lookAt(lookAt);
    camera.updateProjectionMatrix();
    sun.target.position.set(0, 0, z - 6);
    sun.position.set(-7, 14, z + 5);
    night.position.z = z;
  }
  const camAt = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const camTo = new THREE.Vector3();
  const lookTo = new THREE.Vector3();

  /** 平板跑太慢：先降解析度，還是慢就不畫影子 */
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
    if (slow.level === 1) h.renderer.setPixelRatio(Math.min(1, h.renderer.getPixelRatio()));
    else sun.castShadow = false;
  }

  function clearRun() {
    for (const l of shown.values()) giveBack(l);
    shown.clear();
    for (const it of items) scene.remove(it.obj);
    items = [];
    for (const a of arches) scene.remove(a);
    arches = [];
  }

  return {
    scene, camera, warm,
    get ready() { return !waiting.length; },
    /** 小公主搬進來 */
    enter({ sfx }) {
      sound = sfx || sound;
      while (warm()) { /* 還沒做完的一次做完 */ }
      scene.environment = h.environment?.() || null;
      scene.environmentIntensity = 0.5;
      if (saved) return;
      const g = P.group;
      saved = { pos: g.position.clone(), rot: g.rotation.clone(), vis: g.visible, ratio: h.renderer.getPixelRatio(), scale: g.scale.x, look: P.lookNow?.() };
      g.visible = true;
      P.showProp?.(false);
      scene.add(g);
      slow = { n: 0, sum: 0, level: 0 };
      sun.castShadow = true;
    },
    /** 還回去 */
    leave() {
      if (!saved) return;
      const g = P.group;
      for (const c of P.parts.capes || []) c.visible = true;
      h.home.add(g);
      g.position.copy(saved.pos);
      g.rotation.copy(saved.rot);
      g.visible = saved.vis;
      P.showProp?.(true);
      if (h.renderer.getPixelRatio() !== saved.ratio) h.renderer.setPixelRatio(saved.ratio);
      saved = null;
      clearRun();
    },
    begin(next) {
      clearRun();
      run = next;
      zone = -1;
      was = null;
      first = -999;
      cheer = -1;
      fall = -1;
      bump = -1;
      puff = 0;
      party.clear();
      const goal = run.course.goal;
      if (!finish) { finish = makeFinish(h.text.finish); scene.add(finish); }
      finish.position.set(0, 0, -goal - 4.4); // 線在門前面，小公主站在門前歡呼
      for (const d of [goal * 0.3, goal * 0.36, goal * 0.42]) { const a = makeRainbow(); a.position.z = -d; scene.add(a); arches.push(a); }
      items = run.course.items.map((it, i) => {
        const obj = it.kind === 'bubble' ? makeBubble(0.5) : makeMagnet();
        obj.position.set(laneX(it.lane), 1, -it.d);
        scene.add(obj);
        return { ...it, i, obj };
      });
      cloudSeats = Array.from({ length: CLOUDS }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const high = i % 7 === 0;
        return { d: (i / CLOUDS) * (FAR + 14) - 10, x: side * (high ? 12 + Math.random() * 20 : 6.6 + Math.random() * 20), y: high ? 8 + Math.random() * 9 : -4.4 + Math.random() * 3, s: 1.1 + Math.random() * (high ? 1.4 : 1.8) };
      });
      // 守護神輪流坐在路邊；最後 4 隻在終點等
      const order = [...pals].sort(() => Math.random() - 0.5);
      const end = order.splice(0, 4);
      spots = order.map((m, i) => ({ m, d: run.course.practice * 0.6 + (i + 0.5) * (goal * 0.92 - run.course.practice) / order.length, x: (i % 2 ? 1 : -1) * 5.1, y: 1.7 }));
      end.forEach((m, i) => spots.push({ m, home: true, said: false, d: goal + (i < 2 ? 2.6 : 5), x: [-3.7, 3.7, -5.6, 5.6][i], y: i < 2 ? 0.35 : 2.4 }));
      this.frame(1 / 60, false, true);
    },
    /** 發生的事：讓畫面跟著動 */
    event(e) {
      if (e.type === 'hit') { if (e.cause === 'gap') fall = 0; else bump = 0; }
      if (e.type === 'stumble' || e.type === 'pop') {
        if (e.cause !== 'gap') bump = 0;
        for (const x of shown.get(e.row) || []) if (Math.abs(x.lane - run.x) < 0.7) x.obj.visible = false; // 撞開
      }
      if (e.type === 'goal') { cheer = 0; party.fire({ x: -3, y: 1, z: -run.course.goal - 3 }, { x: 0.25, y: 1, z: 0.15 }, 9); }
    },
    revive() {
      for (const x of shown.get(run.row) || []) x.obj.visible = false;
      fall = -1;
      bump = -1;
      this.frame(1 / 60, false, true);
    },
    /** 畫一格。moving：正在跑 */
    frame(dt, moving = true, snap = false) {
      if (!run) return;
      t += dt;
      if (cheer >= 0) { const c0 = cheer; cheer += dt; if (c0 < 0.8 && cheer >= 0.8) party.fire({ x: 3, y: 1, z: -run.course.goal - 3 }, { x: -0.25, y: 1, z: 0.15 }, 9); }
      stepZone(dt);
      layTrack();
      layRows();
      layStars();
      layClouds();
      stepPals(dt);
      const z = stepGirl(dt, moving || (cheer >= 0 && cheer < 0.7));
      party.update(dt);
      stepCamera(dt, z, snap);
      if (moving && !snap) watch(dt);
    },
    render() { h.renderer.render(scene, camera); },
    debug: () => ({ rows: shown.size, stars: starMesh.count, zone, slow: slow.level, calls: h.renderer.info.render.calls, tris: h.renderer.info.render.triangles }),
  };
}
