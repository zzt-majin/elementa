// world/sea-life.js
// 外海的鯨魚、海豚和大彩虹（2027-01-01 家長 ok）：什麼時候來、在哪裡、怎麼動在 engine/sea-life.js，樣子在 world/marine3d.js。
// 只是看風景，沒有歐巴幣。出現時下面寫一句話、邊邊有箭頭，上面多一顆「👀 看鯨魚」按鈕：
// 平常的鏡頭往下看，看不到那麼遠的海，按了鏡頭才轉過去（world/camera.js 的 setWatch）；一走動就回到原本的鏡頭。
import * as THREE from 'three';
import { createSeaClock, seaSpot, whaleAt, dolphinPod, dolphinAt, rainbowAt, canRainbow, canShow, dropAt, watchBack } from '../engine/sea-life.js';
import { makeWhale, makeDolphin, makeRainbow, WHALE_BLOW, DOLPHIN_COLORS } from './marine3d.js';

const DROPS = 420;
const FOAMS = 12;

/** 水滴和泡沫：全部共用一組，一次畫完 */
function createSpray(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#cfeaff', emissiveIntensity: 0.6, roughness: 0.3, transparent: true, opacity: 0.9, depthWrite: false });
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), mat, DROPS);
  im.frustumCulled = false;
  im.raycast = () => {};
  im.visible = false;
  im.renderOrder = 4;
  scene.add(im);
  const list = Array.from({ length: DROPS }, () => ({ t: 1, life: 0 }));
  const M = new THREE.Matrix4();
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < DROPS; i++) im.setMatrixAt(i, none);
  let next = 0;
  const ringGeo = new THREE.RingGeometry(0.45, 1, 36).rotateX(-Math.PI / 2);
  const foams = Array.from({ length: FOAMS }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    m.raycast = () => {};
    m.renderOrder = 2;
    scene.add(m);
    return { m, t: 1, life: 0, r: 1 };
  });
  let nf = 0;
  return {
    drop(x, y, z, vx, vz, h, size, life, wait = 0) {
      Object.assign(list[next], { x, y, z, vx, vz, h, size, life, t: -wait });
      next = (next + 1) % DROPS;
      im.visible = true;
    },
    foam(x, z, r, life, stretch = 1, heading = 0) {
      const f = foams[nf];
      nf = (nf + 1) % FOAMS;
      Object.assign(f, { t: 0, life, r, stretch });
      f.m.position.set(x, 0.5, z);
      f.m.rotation.y = heading;
      f.m.visible = true;
    },
    /** 撲通：一圈往外噴 */
    splash(x, z, r, h, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = r * (0.3 + Math.random() * 0.9);
        this.drop(x, 0, z, Math.cos(a) * v, Math.sin(a) * v, h * (0.35 + Math.random() * 0.65), r * (0.05 + Math.random() * 0.06), 0.9 + Math.random() * 0.5);
      }
      this.foam(x, z, r * 1.3, 2.2);
    },
    update(dt) {
      if (im.visible) {
        let live = 0;
        for (let i = 0; i < DROPS; i++) {
          const d = list[i];
          if (!d.life) continue;
          d.t += dt;
          const k = d.t / d.life;
          if (k >= 1) { d.life = 0; im.setMatrixAt(i, none); continue; }
          live += 1;
          const q = dropAt(k);
          const s = d.size * q.size;
          M.makeScale(s, s, s);
          const tt = Math.max(0, d.t);
          M.setPosition(d.x + d.vx * tt, d.y * (1 - Math.max(0, k)) + d.h * q.h, d.z + d.vz * tt);
          im.setMatrixAt(i, M);
        }
        im.instanceMatrix.needsUpdate = true;
        if (!live) im.visible = false;
      }
      for (const f of foams) {
        if (!f.m.visible) continue;
        f.t += dt;
        const k = f.t / f.life;
        if (k >= 1) { f.m.visible = false; continue; }
        const r = f.r * (0.4 + 0.8 * Math.sqrt(k));
        f.m.scale.set(r, 1, r * f.stretch);
        f.m.material.opacity = 0.55 * Math.min(1, k * 6) * (1 - k);
      }
    },
    clear() { for (const d of list) d.life = 0; for (let i = 0; i < DROPS; i++) im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true; im.visible = false; for (const f of foams) f.m.visible = false; },
  };
}

/**
 * ctx = { scene, camera, root（#hud）, rules（seaLifeRules）, text()（text.json 的 seaLife）, rig（world/camera.js）,
 *         from()（小公主在哪裡）, look()（第一人稱正在看的方向，弧度，0 往 +z；平常的鏡頭回傳 null）, islands(), lines()（橋）, blocks()（島上擋路的房子、樹）, sky()（天氣 { kind, part }）,
 *         playing()（真的在島上玩：才計時、才出現）, here()（看得到海：不在房間、遊戲世界）, canWatch()（現在可以轉鏡頭）,
 *         diving(), moving()（小孩正在走或游）, halt()（先停下來）, flash(text, ms), onSeen(kind)（看完了，而且真的有看到） }
 */
export function createSeaLife(ctx) {
  const R = ctx.rules;
  const T = () => ctx.text() || {};
  const clock = createSeaClock(R);
  let spray = null;
  let whale = null;
  let pod = null; // 海豚模型（最多 count[1] 隻）
  let bow = null;
  let now = null; // { kind, t, spot, … }
  let bowT = -1; // 彩虹出現多久了
  let bowSpot = null;
  let watching = false;
  const V = new THREE.Vector3();

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sea-watch';
  btn.hidden = true;
  btn.addEventListener('click', () => { btn.blur(); toggle(); });
  ctx.root.append(btn);

  function build() {
    if (spray) return;
    spray = createSpray(ctx.scene);
    whale = new THREE.Group();
    whale.add(makeWhale());
    whale.scale.setScalar(R.whale.length);
    whale.visible = false;
    ctx.scene.add(whale);
    pod = Array.from({ length: R.dolphin.count[1] }, (_, i) => {
      const g = new THREE.Group();
      g.add(makeDolphin(DOLPHIN_COLORS[i % DOLPHIN_COLORS.length]));
      g.scale.setScalar(R.dolphin.length);
      g.visible = false;
      ctx.scene.add(g);
      return g;
    });
    bow = makeRainbow(R.rainbow.radius, R.rainbow.width);
    bow.visible = false;
    ctx.scene.add(bow);
  }

  function start(kind) {
    const spot = seaSpot(kind, { from: ctx.from(), look: ctx.look(), islands: ctx.islands(), lines: ctx.lines(), blocks: ctx.blocks(), rules: R, diving: ctx.diving() });
    if (!spot) { clock.later(kind); return false; }
    build();
    now = { kind, t: 0, spot, sin: Math.sin(spot.heading), cos: Math.cos(spot.heading), spouted: 0, seen: 0, at: { x: spot.x, y: 4, z: spot.z } };
    if (kind === 'dolphin') now.pod = dolphinPod(R).map((d) => ({ ...d, last: -1, out: -1, in: -1 }));
    clock.started(kind);
    ctx.flash(T()[kind]?.hello || '', 5000);
    return true;
  }
  /** 真的看到了：彩虹也看完才寫日記（祝賀卡片不要蓋住彩虹） */
  let saw = '';
  function tellSeen() {
    const k = saw;
    saw = '';
    if (k) { try { ctx.onSeen(k); } catch (err) { console.error(err); } }
  }
  function end() {
    const was = now;
    now = null;
    if (whale) whale.visible = false;
    for (const g of pod || []) g.visible = false;
    if (!bowSpot) watch(false);
    clock.ended(was.kind);
    if (was.seen >= 1) saw = was.kind;
    if (!bowSpot) tellSeen();
  }

  /** 一條路上的點：along 往前、side 往旁邊 */
  const put = (along, side = 0) => ({ x: now.spot.x + now.sin * along + now.cos * side, z: now.spot.z + now.cos * along - now.sin * side });

  function stepWhale(dt) {
    const s = whaleAt(now.t, R);
    const p = put(s.along);
    whale.visible = true;
    whale.position.set(p.x, s.y, p.z);
    whale.rotation.set(0, now.spot.heading, 0);
    const body = whale.children[0];
    body.rotation.x = s.pitch;
    const fl = body.getObjectByName('fluke');
    if (fl) fl.rotation.x = 0.35 + s.tail;
    now.at = { x: p.x, y: Math.max(4, s.y + 6), z: p.z };
    const L = R.whale.length;
    // 浮出來、潛下去：周圍一直冒水花
    now.foam = (now.foam || 0) - dt;
    if (now.foam <= 0 && s.sink < 0.8) {
      now.foam = 1.1;
      spray.foam(p.x, p.z, L * 0.24, 3, 2.1, now.spot.heading);
    }
    const busy = (s.up > 0.25 && s.up < 0.98) || (s.sink > 0.05 && s.sink < 0.75);
    if (busy) {
      for (let i = 0; i < 3; i++) {
        const a = (Math.random() - 0.5) * L * 0.8;
        const e = put(s.along + a, (Math.random() < 0.5 ? -1 : 1) * L * 0.17);
        spray.drop(e.x, 0, e.z, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, 3 + Math.random() * 7, 0.35 + Math.random() * 0.5, 1 + Math.random() * 0.6);
      }
    }
    while (now.spouted < R.whale.spoutAt.length && now.t >= R.whale.spoutAt[now.spouted]) {
      now.spouted += 1;
      spout();
      if (now.spouted === 1 && canRainbow(ctx.sky(), R)) {
        bowT = -R.rainbow.after;
        const b = now.spot.bearing;
        const f = ctx.from();
        bowSpot = { x: f.x + Math.sin(b) * R.rainbow.dist, z: f.z + Math.cos(b) * R.rainbow.dist };
        bow.position.set(bowSpot.x, -6, bowSpot.z);
        bow.rotation.y = b + Math.PI;
      }
    }
    if (s.done) end();
  }
  /** 噴水：兩道往外彎的水柱 */
  function spout() {
    whale.updateMatrixWorld(true);
    V.set(...WHALE_BLOW).applyMatrix4(whale.children[0].matrixWorld);
    const H = R.whale.spoutHeight;
    for (let i = 0; i < 210; i++) {
      const way = i % 2 ? 1 : -1;
      const out = way * H * (0.05 + Math.random() * 0.085);
      const near = (Math.random() - 0.5) * H * 0.05;
      const life = 2.6 + Math.random() * 0.5;
      const k = Math.random();
      spray.drop(V.x + (Math.random() - 0.5), V.y, V.z + (Math.random() - 0.5), now.cos * out + now.sin * near, -now.sin * out + now.cos * near, H * (0.55 + 0.45 * k), H * (0.012 + 0.022 * k), life, Math.random() * 1.9);
    }
  }

  function stepDolphins() {
    let all = true;
    let n = 0; let sx = 0; let sz = 0;
    now.pod.forEach((d, i) => {
      const g = pod[i];
      const s = dolphinAt(d, now.t, R);
      if (!s.done) all = false;
      g.visible = s.up;
      const p = put(s.along, d.side);
      sx += p.x; sz += p.z; n += 1;
      if (!s.up) return;
      g.position.set(p.x, s.y, p.z);
      g.rotation.set(0, now.spot.heading, 0);
      const body = g.children[0];
      body.rotation.x = s.pitch;
      const fl = body.getObjectByName('fluke');
      if (fl) fl.rotation.x = Math.sin(now.t * 9 + i) * 0.35;
      const L = R.dolphin.length;
      if (s.y > -1 && d.out < s.no && s.k < 0.5) { d.out = s.no; spray.splash(p.x, p.z, L * 0.3, L * 0.4, 16); }
      if (s.y < 1 && d.in < s.no && s.k > 0.5) { d.in = s.no; spray.splash(p.x, p.z, L * 0.4, L * 0.55, 24); }
    });
    now.at = { x: sx / n, y: R.dolphin.height * 0.5, z: sz / n };
    if (all) end();
  }

  function stepBow(dt) {
    bowT += dt;
    const a = rainbowAt(bowT, R);
    if (a < 0 || !canRainbow(ctx.sky(), R)) { bowSpot = null; bowT = -1; bow.visible = false; if (!now) watch(false); tellSeen(); return; }
    bow.visible = a > 0;
    bow.userData.alpha.value = a;
  }

  // ---------- 看過去 ----------
  function watch(on) {
    if (watching === on) return;
    watching = on;
    backAt = null;
    if (on) ctx.halt(); // 正在走過去也先停下來看
    ctx.rig.setWatch(on ? focus : null, R.watch);
  }
  let backAt = null; // 算過鏡頭要多後面了
  let back = 0;
  /** 鏡頭看哪裡：{ x, z, up 抬頭幾度, back 在小公主後面幾公尺 } */
  function focus() {
    const q = now ? now.at : bowSpot;
    if (!q) return null;
    const p = ctx.from();
    if (backAt !== q) { backAt = q; back = watchBack(p, Math.atan2(q.x - p.x, q.z - p.z), ctx.blocks(), R.watch.back); }
    return { x: q.x, z: q.z, up: R[now?.kind || 'whale'].look, back };
  }
  function toggle() {
    if (!btn.hidden) watch(!watching);
    return !btn.hidden;
  }
  let label = '';
  function syncButton(ok) {
    const show = ok && !!(now || (watching && bowSpot));
    if (btn.hidden === show) btn.hidden = !show;
    if (!show) return;
    const t = (watching ? T().back : T()[now?.kind]?.watch) || '';
    if (t !== label) { label = t; btn.textContent = t; }
    btn.classList.toggle('on', watching);
  }

  return {
    update(dt) {
      if (!ctx.here()) { if (now || bowSpot || watching) this.stop(); btn.hidden = true; return; }
      const playing = ctx.playing();
      if (playing) {
        const k = clock.step(dt, { diving: ctx.diving(), busy: !!now || !canShow(ctx.sky(), R) });
        if (k) start(k);
      }
      if (now) {
        now.t += dt;
        if (now.kind === 'whale') stepWhale(dt); else stepDolphins();
      }
      if (now) {
        // 真的在畫面裡多久了（滿 1 秒才算看到）
        V.set(now.at.x, now.at.y, now.at.z).project(ctx.camera);
        if (playing && V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.95) now.seen += dt;
      }
      if (bowSpot) stepBow(dt);
      spray?.update(dt);
      if (watching && (!ctx.canWatch() || ctx.moving())) watch(false);
      syncButton(ctx.canWatch());
    },
    /** 箭頭（剛出現的那幾秒；正在看就不用） */
    marks() {
      if (!now || watching || now.t > R.arrow) return [];
      const w = T()[now.kind] || {};
      return [{ key: 'sea-' + now.kind, name: w.name || '', short: w.short || '', color: w.color || '#8fd4f5', x: now.at.x, y: now.at.y + 6, z: now.at.z }];
    },
    toggle,
    stop() {
      if (now) { const k = now.kind; if (now.seen >= 1) saw = k; now = null; clock.ended(k); }
      if (whale) whale.visible = false;
      for (const g of pod || []) g.visible = false;
      if (bow) bow.visible = false;
      bowSpot = null; bowT = -1;
      spray?.clear();
      watch(false);
      btn.hidden = true;
      tellSeen();
    },
    watching: () => watching,
    /** 檢查用 */
    force(kind) { if (now) this.stop(); return start(kind); },
    state: () => ({ now: now && { kind: now.kind, t: now.t, spot: { ...now.spot }, seen: now.seen, n: now.pod?.length }, bow: bowSpot ? bowT : null, watching, waits: clock.waits() }),
    skip(sec) { if (now) now.t = sec; },
  };
}
