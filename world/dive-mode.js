// world/dive-mode.js
// 潛水（2026-12-17 第二段，家長 ok；規則在 engine/diving.js、說明 docs/潛水衣.md）。這裡只管畫面：
//   下水：沙灘邊按快捷列（或裝備的「🤿 下水」）→ 跳到沙灘外面的海上，穿上蛙鏡、潛水衣、氧氣筒。
//   游泳：海上都能游（外圈有看不見的邊界、還沒蓋橋的島不能上去），游到自己走得到的島的沙灘自動上岸。
//   氧氣：畫面上方「🫧 氧氣 2:35」＋氧氣條，最後 warnAt 秒變紅閃爍；每 saveEvery 秒記一筆用掉的氧氣（ctx.saveO2）。
//   用完：海邊女神浮出來，雙手把小公主舉起來送回最近的沙灘，說「氧氣瓶用完了，下次再來探險吧！」，自動脫下潛水衣。
//   寶箱：海上隨機浮出（最多 chest.max 個），碰到就打開（ctx.openChest 寫紀錄、回傳要寫什麼），上方跳出大卡片「你得到 12 顆鑽石！」（2027-01-01）。
//     還沒打開的寶箱在哪裡：marks()，world/main.js 用小怪箭頭的畫法指引方向。
// 小公主的位置還是用同一個 walker（點寵物、鏡頭都照舊），只是游泳時換成海上的範圍（seaArea）。
import {
  shoreHit, landSpot, waterSpot, nearestShore, seaBounds, insideSea, swimHeight, rescuePhase, createSwimState, swimPose,
  createO2Clock, createChestTimer, chestSpot, touchedChest, clockText,
} from '../engine/diving.js';
import { edgeR } from '../engine/island-shape.js';
import { makeGoddess } from '../avatar/goddess.js';
import { makeSpeech } from './toys3d.js';
import { createDiveGear, createBubbles, makeSeaChest } from './dive3d.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
const ease = (k) => k * k * (3 - 2 * k);
const lerp = (a, b, k) => a + (b - a) * k;

/**
 * ctx = { scene, root（#hud）, rules（diveRules）, text()（text.json 的 dive）, walker, model（小公主）, gearColors（顏色物件或回傳顏色的函式）,
 *         goddess（toys.json 的 goddess）, body（小公主身體半徑）,
 *         lands()（走得到的島：walk.js 的 circle grounds）, islands()（所有的島，算外圈邊界、擋住還沒蓋橋的島）,
 *         o2Left()（現在剩幾秒）, saveO2(sec), openChest()（回傳 { text, color }，沒有就 null）, firstDive(), flash(text, ms), onChange(on), landY() }
 */
export function createDiveMode(ctx) {
  const R = ctx.rules;
  const T = () => ctx.text() || {};
  const gearColors = () => (typeof ctx.gearColors === 'function' ? ctx.gearColors() : ctx.gearColors) || {}; // 造型室可以換顏色（2026-12-17）
  const gear = createDiveGear(ctx.model, gearColors());
  const bubbles = createBubbles(ctx.scene);
  const swim = createSwimState();

  // ---------- 上方的氧氣 ----------
  const box = document.createElement('div');
  box.className = 'dive-o2';
  box.hidden = true;
  box.setAttribute('role', 'status');
  const label = document.createElement('span');
  label.className = 'dive-o2-t';
  const bar = document.createElement('div');
  bar.className = 'dive-o2-bar';
  const barIn = document.createElement('i');
  bar.append(barIn);
  box.append(label, bar);
  ctx.root.append(box);
  // ---------- 寶箱拿到什麼（2027-01-01 小孩說打開了不知道拿到什麼） ----------
  const got = document.createElement('div');
  got.className = 'dive-got';
  got.hidden = true;
  got.setAttribute('role', 'status');
  const gotTitle = document.createElement('span');
  const gotText = document.createElement('b');
  const gotNote = document.createElement('small');
  got.append(gotTitle, gotText, gotNote);
  ctx.root.append(got);
  let gotLeft = 0;
  function showGot(r) {
    gotTitle.textContent = T().chestTitle || '';
    gotText.textContent = r.text || '';
    gotNote.textContent = T().chestNote || '';
    got.style.setProperty('--c', r.color || '#ffc928');
    got.hidden = true;
    void got.offsetWidth; // 連續打開兩個：動畫重新開始
    got.hidden = false;
    gotLeft = R.chest.show;
  }

  let shown = '';
  function showO2(left) {
    const txt = fill(T().o2, { time: clockText(left) });
    if (txt !== shown) { shown = txt; label.textContent = txt; }
    barIn.style.width = Math.max(0, Math.min(100, (left / R.cap) * 100)).toFixed(1) + '%';
    box.classList.toggle('warn', left > 0 && left <= R.warnAt);
  }

  // ---------- 海邊女神（氧氣用完送回岸上） ----------
  const G = ctx.goddess || {};
  const gSize = G.size || 1.15;
  const goddess = makeGoddess(G.colors || {}, gSize);
  goddess.group.visible = false;
  goddess.group.traverse((o) => { o.raycast = () => {}; });
  ctx.scene.add(goddess.group);
  let speech = null;
  let sinking = -1; // 送完以後沉回海裡

  let on = false;
  let clock = null;
  let timer = null;
  let bounds = { cx: 0, cz: 0, r: 0 };
  let seaArea = null;
  let chests = [];
  let rescue = null; // { t, from: { x, z, y }, shore }
  let bubbleWait = 0;
  let o2Now = 0;

  const scale = () => ctx.model.group.scale.y || 1;
  const swimY = () => R.swimY * scale();

  function buildSea() {
    const all = ctx.islands();
    const lands = ctx.lands();
    bounds = seaBounds(all, R);
    const mine = new Set(lands.map((g) => g.island));
    const blocked = all.filter((g) => !mine.has(g.island)).map((g) => ({ x: g.cx, z: g.cz, r: g.r * ((g.shape && g.shape.max) || 1) + 1 }));
    seaArea = { grounds: [{ type: 'circle', cx: bounds.cx, cz: bounds.cz, r: bounds.r }], obstacles: blocked, doors: [] };
  }

  let chestNo = 0;
  function addChest(x, z) {
    const c = makeSeaChest(x, z);
    c.key = 'dive-chest-' + (chestNo += 1);
    ctx.scene.add(c.group);
    chests.push(c);
  }

  /** 下水（main 已經確認站在沙灘邊）。回傳 true 表示下水了 */
  function start() {
    if (on) return false;
    const left = Math.max(0, Number(ctx.o2Left()) || 0);
    if (left <= 0) { ctx.flash(T().noO2 || '', 4000); return false; }
    const lands = ctx.lands();
    const w = ctx.walker;
    const near = nearestShore(w, lands, R);
    if (!near) return false;
    buildSea();
    const spot = waterSpot(w, near.g, R);
    w.stop();
    w.place(spot);
    on = true;
    sinking = -1;
    goddess.group.visible = false;
    clock = createO2Clock(left, R);
    timer = createChestTimer(Math.random, R);
    o2Now = left;
    try { gear.paint(gearColors()); } catch (err) { console.error(err); }
    gear.wear(true);
    box.hidden = false;
    showO2(left);
    ctx.model.group.position.set(spot.x, swimHeight(R.enterOut, R) * scale(), spot.z);
    for (let i = 0; i < 8; i++) bubbles.spawn(spot.x, swimY() + 0.4, spot.z, 0.08); // 撲通
    try { ctx.firstDive(); } catch (err) { console.error(err); }
    ctx.onChange(true);
    return true;
  }

  /** 上岸（land：游到沙灘；quiet：換小孩、進遊戲世界；rescue：女神送回去） */
  function stop(how = 'quiet') {
    if (!on) return false;
    const rest = clock ? clock.flush() : 0;
    if (rest > 0) { try { ctx.saveO2(rest); } catch (err) { console.error(err); } }
    on = false;
    rescue = null;
    gear.wear(false);
    box.hidden = true;
    for (const c of chests) ctx.scene.remove(c.group);
    chests = [];
    if (how === 'quiet') { gotLeft = 0; got.hidden = true; } // 換小孩：不要留著上一個人的
    ctx.walker.boost = 1;
    if (how === 'land') ctx.flash(fill(T().landed, { time: clockText(clock ? clock.left : 0) }), 4000);
    clock = null;
    ctx.onChange(false);
    return true;
  }

  function landOn(g) {
    const s = landSpot(ctx.walker, g, R);
    ctx.walker.stop();
    ctx.walker.place(s);
    ctx.model.group.position.set(s.x, ctx.landY(s), s.z);
    stop('land');
  }

  function startRescue() {
    const w = ctx.walker;
    w.stop();
    const shore = nearestShore(w, ctx.lands(), R);
    if (!shore) { stop('quiet'); return; }
    // 女神在小公主往岸邊的方向前面一點浮出來，面對小公主
    const dx = shore.sea.x - w.x;
    const dz = shore.sea.z - w.z;
    const d = Math.hypot(dx, dz) || 1;
    const gx = w.x + (dx / d) * 0.9;
    const gz = w.z + (dz / d) * 0.9;
    rescue = { t: 0, from: { x: w.x, z: w.z, y: ctx.model.group.position.y }, g: { x: gx, z: gz }, shore, face: Math.atan2(-dx, -dz) };
    if (!speech) {
      speech = makeSpeech(T().goddess || '', 3.8);
      speech.position.set(0, 3.4, 0);
      goddess.group.add(speech);
    }
    speech.visible = false;
    goddess.group.position.set(gx, -2.6 * gSize, gz);
    goddess.group.rotation.y = rescue.face;
    goddess.group.visible = true;
    for (let i = 0; i < 10; i++) bubbles.spawn(gx, -0.4, gz, 0.1);
    ctx.flash(T().goddess || '', 4500);
  }

  function stepRescue(dt) {
    const r = rescue;
    r.t += dt;
    const ph = rescuePhase(r.t, R);
    const m = ctx.model.group;
    const held = 1.55 * gSize; // 舉在女神頭上的高度（小公主腳底）
    const gp = { x: lerp(r.g.x, r.shore.sea.x, ease(ph.carry)), z: lerp(r.g.z, r.shore.sea.z, ease(ph.carry)) };
    let gy = 0;
    if (ph.phase === 'rise') gy = -2.6 * gSize * (1 - ease(ph.k));
    goddess.group.position.set(gp.x, gy, gp.z);
    if (ph.phase === 'carry') goddess.group.rotation.y = Math.atan2(r.shore.sea.x - r.g.x, r.shore.sea.z - r.g.z);
    goddess.animate(dt);
    if (ph.phase !== 'rise') {
      // 雙手舉高
      const P = goddess.parts;
      P.armL.rotation.z = -2.75; P.armR.rotation.z = 2.75;
      P.elbowL.rotation.z = 0; P.elbowR.rotation.z = 0;
    }
    if (speech) speech.visible = ph.phase !== 'rise';
    let px = r.from.x; let pz = r.from.z; let py = r.from.y;
    if (ph.phase === 'lift') { const k = ease(ph.k); px = lerp(r.from.x, gp.x, k); pz = lerp(r.from.z, gp.z, k); py = lerp(r.from.y, held, k); }
    else if (ph.phase === 'carry') { px = gp.x; pz = gp.z; py = held; }
    else if (ph.phase === 'down' || ph.phase === 'done') {
      const k = ease(ph.k);
      const land = r.shore.land;
      px = lerp(gp.x, land.x, k); pz = lerp(gp.z, land.z, k); py = lerp(held, ctx.landY(land), k) + Math.sin(k * Math.PI) * 0.6;
    }
    m.position.set(px, py, pz);
    ctx.walker.place({ x: px, z: pz, heading: m.rotation.y });
    ctx.model.animate(dt, 0, swimPose(swim, dt, 0));
    if (ph.phase === 'done') {
      const land = r.shore.land;
      ctx.walker.place(land);
      m.position.set(land.x, ctx.landY(land), land.z);
      m.rotation.y = land.heading;
      sinking = 0;
      stop('rescue');
    }
  }

  /** 每一格（潛水中才叫）：dir 是搖桿方向，free 是能不能動 */
  function step(dt, dir, free) {
    if (!on) return;
    gear.keep();
    if (rescue) { stepRescue(dt); return; }
    const w = ctx.walker;
    w.boost = R.swim; // 游泳是走路的 swim 倍，不跟滑板、飲料疊加
    if (free || w.target) w.update(dt, dir, seaArea);
    // 游到沙灘：上岸
    const lands = ctx.lands();
    const hit = shoreHit(w, lands, R.landOut);
    if (hit) { landOn(hit); return; }
    // 靠近沙灘時慢慢浮起來（不會插進沙子裡）
    let edge = Infinity;
    for (const g of lands) edge = Math.min(edge, Math.hypot(w.x - g.cx, w.z - g.cz) - edgeR(g, w.x, w.z));
    const t = performance.now() / 1000;
    const m = ctx.model.group;
    m.position.set(w.x, swimHeight(edge, R) * scale() + Math.sin(t * 2.1) * 0.05, w.z);
    m.rotation.y = w.heading;
    ctx.model.animate(dt, w.moving, swimPose(swim, dt, w.moving));
    // 泡泡
    bubbleWait -= dt;
    if (bubbleWait <= 0) {
      bubbleWait = w.moving > 0.2 ? 0.12 : 0.5;
      const back = { x: w.x - Math.sin(w.heading) * 0.35, z: w.z - Math.cos(w.heading) * 0.35 };
      bubbles.spawn(back.x, m.position.y + 0.25 * scale(), back.z);
    }
    // 氧氣
    const r = clock.tick(dt);
    o2Now = r.left;
    if (r.save > 0) { try { ctx.saveO2(r.save); } catch (err) { console.error(err); } }
    showO2(r.left);
    if (r.out) { startRescue(); return; }
    // 寶箱
    const shut = chests.filter((c) => !c.opened);
    if (timer.tick(dt, shut.length)) {
      const all = ctx.islands();
      const p = chestSpot({ x: w.x, z: w.z, others: chests, rules: R, isSea: (x, z) => insideSea(x, z, bounds, 3) && !shoreHit({ x, z }, all, R.deepOut) });
      if (p) addChest(p.x, p.z);
    }
    const i = touchedChest(w.x, w.z, shut, R);
    if (i >= 0) {
      shut[i].open();
      for (let k = 0; k < 6; k++) bubbles.spawn(shut[i].x, -0.2, shut[i].z, 0.07);
      let r = null;
      try { r = ctx.openChest(); } catch (err) { console.error(err); }
      if (r) showGot(r);
    }
  }

  /** 每一格都叫（不管有沒有在潛水）：寶箱、泡泡、女神沉下去 */
  function update(dt, t) {
    bubbles.update(dt, t);
    if (gotLeft > 0) { gotLeft -= dt; if (gotLeft <= 0) got.hidden = true; }
    for (let i = chests.length - 1; i >= 0; i--) {
      if (!chests[i].update(dt, t)) { ctx.scene.remove(chests[i].group); chests.splice(i, 1); }
    }
    if (sinking >= 0) {
      sinking += dt;
      goddess.animate(dt);
      const k = Math.min(1, sinking / (G.sinkSeconds || 0.6));
      goddess.group.position.y = -2.6 * gSize * ease(k);
      if (speech) speech.visible = sinking < 0.3;
      if (k >= 1) { sinking = -1; goddess.group.visible = false; }
    }
  }

  return {
    active: () => on,
    rescuing: () => !!rescue,
    start,
    stop,
    step,
    update,
    left: () => o2Now,
    /** 還沒打開的寶箱（畫箭頭用）：[{ key, x, y, z }]，y 是寶箱上面一點；女神送回去的時候沒有 */
    marks: () => (on && !rescue ? chests.filter((c) => !c.opened).map((c) => ({ key: c.key, x: c.x, y: 1.7, z: c.z })) : []),
    /** 點畫面：游到那裡（點沙灘就游過去上岸）。手機、平板只能這樣游（2027-01-01） */
    swimTo(p) {
      if (!on || rescue || !p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
      ctx.walker.goTo({ x: p.x, z: p.z }, seaArea);
      return true;
    },
    /** 「上岸」：自己游回最近的沙灘（碰到沙灘就上岸） */
    swimHome() {
      if (!on || rescue) return false;
      const near = nearestShore(ctx.walker, ctx.lands(), R);
      if (!near) return false;
      ctx.walker.goTo({ x: near.land.x, z: near.land.z }, seaArea);
      return true;
    },
    debug: () => ({ on, rescue: rescue ? rescuePhase(rescue.t, R).phase : '', left: o2Now, chests: chests.map((c) => ({ x: c.x, z: c.z, opened: c.opened })), bounds: { ...bounds }, gear: gear.on, bubbles: bubbles.count(), goddess: goddess.group.visible, y: ctx.model.group.position.y, o2Text: shown, warn: box.classList.contains('warn'), boxShown: !box.hidden }),
    /** 檢查用：馬上用完氧氣、在旁邊放一個寶箱 */
    drain: () => { if (on && clock && !rescue) { const r = clock.tick(clock.left); if (r.save > 0) ctx.saveO2(r.save); } },
    chestHere: () => { if (!on) return false; const w = ctx.walker; addChest(w.x + Math.sin(w.heading) * 3, w.z + Math.cos(w.heading) * 3); return true; },
  };
}
