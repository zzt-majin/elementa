// world/frisbee.js
// 丟飛盤：拿在手上 → 按住 T 蓄力（頭上的力量條）→ 放開往面對的方向丟 → 附近的狗狗去追、接住、咬回來還給小公主；
// 沒有狗：飛盤上方出現箭頭，小公主自己走過去撿。
// 丟向海邊（2026-12-05 改）：海邊女神浮出來「接住」飛盤，問要不要猜拳（onGoddess，猜拳畫面在 world/rps-ui.js）；
// 比完或「下次再說」以後（goddessDone），女神把飛盤丟回小公主手上，再沉回海裡。
// 三種飛盤（2026-12-05）：一般飛盤、銀飛盤（1.2 倍遠、先繞小公主飛一圈）、金飛盤（1.5 倍遠、丟之前高舉特寫、變成三個只有一個是真的）。
// 規則（落點、誰去追、繞圈、分成三個）在 avatar/frisbee-play.js 和 engine/toys.js，數字在 config/toys.json，這裡管狀態和畫面。
import * as THREE from 'three';
import { makeDisc, makePowerBar, makeArrow, makeSpeech, makeSplash, makeGlow } from './toys3d.js';
import { makeGoddess } from '../avatar/goddess.js';
import { landingOf, goddessSpot, pickChasers, firstCatch, flightAt, dirOf, orbitAt, splitHeadings } from '../avatar/frisbee-play.js';
import { chargeOf, throwDistance } from '../engine/toys.js';
import { surfaceAt } from '../avatar/walk.js';
import { frisbeeThrowPose, THROW_TIMING } from '../avatar/slots.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/** hex（#rrggbb）→ 'rgba(r,g,b,a)'：發光的顏色 */
function rgba(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return `rgba(255,240,150,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * scene：three.js 場景；rules：engine/toys.js 的 toyRules()；items：三種飛盤的資料（code、name、colors、fly）；
 * item：舊的寫法（只有一般飛盤）；rps：engine/rps.js 的 rpsRules()（女神接住、丟回來的秒數）；text：config/text.json 的 toys。
 * princess：{ walker, model }（model.parts.armR 是右手）；area()：小公主能走的地方；
 * dogs()：[{ id, view, walker, group, area, cat, hungry, mouth: { y, z } }]（view 是 main.js 的寵物）；
 * bark(view)：叫一聲；flash(text)：畫面下方提示；onChange()：拿在手上／丟出去了（平板的 T 按鈕要不要顯示）；
 * onGoddess(code)：女神接住飛盤了（main.js 打開猜拳畫面）；closeUp(on)：金飛盤高舉時鏡頭特寫（true）、回到平常（false）。
 */
export function createFrisbeePlay({ scene, rules, items = [], item = null, rps = {}, text = {}, princess, area, dogs, bark = () => {}, flash = () => {}, onChange = () => {}, onGoddess = null, closeUp = () => {} }) {
  const F = rules.frisbee;
  const G = rules.goddess;
  const kinds = (items.length ? items : [item || { code: 'frisbee', name: '', colors: {}, fly: {} }]).filter(Boolean);
  const kindOf = (code) => kinds.find((k) => k.code === code) || null;
  const catchSeconds = rps.catchSeconds || 0.6;
  const returnSeconds = rps.returnSeconds || 0.8;

  /** 一個飛盤的 3D：銀飛盤、金飛盤多一團光（銀的一閃一閃反光、金的一直發光） */
  function buildDisc(k) {
    const g = makeDisc(k?.colors || {}, 0.27);
    let shine = null;
    if (k?.colors?.shine) {
      shine = makeGlow(rgba(k.colors.shine, 0.85), k.fly?.closeUp ? 1.1 : 0.8);
      shine.position.set(0, 0.06, 0);
      g.add(shine);
    }
    g.traverse((o) => { o.raycast = () => {}; });
    return { group: g, shine, gold: !!k?.fly?.closeUp };
  }
  const discs = new Map();
  const discOf = (code) => {
    if (!discs.has(code)) discs.set(code, buildDisc(kindOf(code)));
    return discs.get(code);
  };
  let cur = discOf(kinds[0]?.code || 'frisbee');
  let disc = cur.group;

  const hand = princess.model.parts?.handR || princess.model.parts?.armR || princess.model.group;
  const power = makePowerBar();
  scene.add(power.group); // 每一格移到小公主頭上
  const arrow = makeArrow();
  scene.add(arrow.group);
  const glow = makeGlow('rgba(255,240,150,0.9)', 1.6);
  scene.add(glow);
  // 海邊女神：平常藏在海底下
  const goddess = makeGoddess(G.colors, G.size);
  goddess.group.visible = false;
  goddess.group.traverse((o) => { o.raycast = () => {}; });
  scene.add(goddess.group);
  const speech = makeSpeech(text.goddessCatch || text.goddess || '', 3.2);
  speech.visible = false;
  goddess.group.add(speech);
  speech.position.set(0, 2.25, 0);
  speech.scale.multiplyScalar?.(1 / (G.size || 1));
  const splash = makeSplash();
  scene.add(splash.group);
  const goddessHand = goddess.parts?.elbowR || goddess.group;

  let held = ''; // 裝備裡按了「使用」的飛盤代號（沒有就是 ''）
  // state：'hand' 拿在手上、'charging' 按住 T、'closeup' 金飛盤高舉特寫、'flying' 飛出去、'ground' 落在地上、'carried' 狗狗咬著、
  //        'toGoddess' 飛到女神手上、'goddess' 女神拿著（猜拳中）、'returning' 女神丟回來
  let state = 'hand';
  let charge = 0;
  let fly = null; // { from, to, t, dur, sea, heading, orbit: { t, dur, center, heading } }
  let chasers = []; // 正在追的狗（dogs() 的那幾隻）
  let carrier = null; // 咬著飛盤的狗
  let chaseT = 0;
  let retarget = 0;
  let flashT = 0;
  let show = null; // 女神：{ t, x, z, face, hold（拿著飛盤等猜拳） }
  let toG = null; // 飛到女神手上：{ t, from }
  let back = null; // 女神丟回來：{ t, from }
  let close = null; // 金飛盤高舉特寫：{ t, power }
  let decoys = []; // 金飛盤假的：{ disc, from, to, t, dur, gone }
  let throwAnim = null; // 丟出飛盤後的甩臂＋目送動畫：{ t, charge }
  let catchAnim = null; // 狗狗還回或撿起飛盤的開心小動作：{ t }
  let animClock = 0;

  function toHand() {
    disc.parent?.remove(disc);
    if (!held) return;
    hand.add(disc);
    if (hand.name === 'handR') {
      disc.position.set(0.02, -0.04, 0.08);
      disc.rotation.set(0.42, 0, -0.22); // 自然偏平斜握，不像盾牌直豎
    } else {
      disc.position.set(0, -0.44, 0.08);
      disc.rotation.set(Math.PI / 2, 0, 0);
    }
    disc.scale.setScalar(1);
  }
  function toWorld() {
    const p = new THREE.Vector3();
    disc.getWorldPosition?.(p);
    disc.parent?.remove(disc);
    scene.add(disc);
    disc.rotation.set(0, 0, 0);
    disc.scale.setScalar(1);
    return p;
  }
  function release(list) {
    for (const d of list) { if (d?.view) { d.view.busy = false; d.walker.stop(); } }
  }
  function clearDecoys() {
    for (const d of decoys) d.disc.group.parent?.remove(d.disc.group);
    decoys = [];
  }
  function hideGoddess() {
    show = null;
    toG = null;
    back = null;
    goddess.group.visible = false;
    speech.visible = false;
    splash.group.visible = false;
  }
  function endCloseUp() {
    if (!close) return;
    close = null;
    closeUp(false);
  }
  function backToHand(happy = false) {
    release(chasers);
    if (carrier) release([carrier]);
    chasers = [];
    carrier = null;
    fly = null;
    toG = null;
    back = null;
    endCloseUp();
    state = 'hand';
    if (happy) catchAnim = { t: 0 };
    arrow.group.visible = false;
    toHand();
    onChange();
  }

  /** 按住 T：開始蓄力 */
  function press() {
    if (!held || state !== 'hand') return false;
    state = 'charging';
    charge = 0;
    power.set(0);
    power.group.visible = true;
    onChange();
    return true;
  }
  /** 放開 T：丟出去（cancel 就不丟，例如視窗失去焦點）；金飛盤先高舉特寫再丟 */
  function letGo(cancel = false) {
    if (state !== 'charging') return false;
    power.group.visible = false;
    const a = area();
    if (cancel || !a) { state = 'hand'; onChange(); return false; }
    const powerRatio = chargeOf(charge, rules);
    const k = kindOf(held);
    if (k?.fly?.closeUp) {
      state = 'closeup';
      close = { t: 0, power: powerRatio };
      closeUp(true);
      onChange();
      return true;
    }
    return throwNow(powerRatio);
  }

  function throwNow(powerRatio) {
    const a = area();
    if (!a) { state = 'hand'; onChange(); return false; }
    const k = kindOf(held) || {};
    const w = princess.walker;
    const heading = w.heading;
    const dist = throwDistance(powerRatio, rules, k);
    const handY = surfaceAt(w, a, a.top).y + 1.0;
    // 金飛盤：變成三個，隨機一個是真的（狗狗去追真的那個）
    const n = 1 + (k.fly?.decoys || 0);
    const split = splitHeadings(heading, n, F.decoyDegrees, Math.floor(Math.random() * n));
    const real = split.find((x) => x.real) || { heading };
    const flightOf = (h) => {
      const d = dirOf(h);
      const from = { x: w.x + d.x * 0.35, z: w.z + d.z * 0.35, y: handY };
      const land = landingOf({ x: w.x, z: w.z }, h, dist, a);
      const to = { x: land.x, z: land.z, y: surfaceAt(land, a, a.top).y + 0.05 };
      const len = Math.hypot(to.x - from.x, to.z - from.z);
      return { from, to, t: 0, dur: Math.max(0.35, len / F.flySpeed + 0.15), sea: land.sea, heading: h };
    };
    fly = flightOf(real.heading);
    if (k.fly?.orbit) {
      // 銀飛盤：先繞小公主飛一圈（從她面前開始、回到面前），再從那裡飛出去
      const center = { x: w.x, z: w.z, y: handY };
      const startH = real.heading;
      const end = orbitAt(center, startH, 1, F.orbitRadius);
      fly.from = { x: end.x, z: end.z, y: handY };
      fly.orbit = { t: 0, dur: F.orbitSeconds, center, heading: startH };
    }
    clearDecoys();
    for (const s of split) {
      if (s.real) continue;
      const dd = buildDisc(k);
      scene.add(dd.group);
      const f = flightOf(s.heading);
      dd.group.position.set(f.from.x, f.from.y, f.from.z);
      decoys.push({ disc: dd, ...f, gone: 0 });
    }
    state = 'flying';
    throwAnim = { t: 0, charge: powerRatio };
    catchAnim = null;
    toWorld();
    const p0 = fly.orbit ? orbitAt(fly.orbit.center, fly.orbit.heading, 0, F.orbitRadius) : fly.from;
    disc.position.set(p0.x, p0.y, p0.z);
    // 附近的狗狗一起跑去追（真的那個）
    const to = fly.to;
    const all = dogs();
    const ids = pickChasers(all.map((x) => ({ id: x.id, x: x.walker.x, z: x.walker.z, cat: x.cat, hungry: x.hungry, area: x.area })), w, to, { range: F.dogRange });
    chasers = ids.map((id) => all.find((x) => x.id === id)).filter(Boolean);
    for (const c of chasers) { c.view.busy = true; c.walker.goTo({ x: to.x, z: to.z }, c.area); }
    chaseT = 0;
    onChange();
    return true;
  }

  function landed() {
    state = 'ground';
    disc.position.set(fly.to.x, fly.to.y, fly.to.z);
    disc.rotation.set(0, disc.rotation.y, 0);
    if (fly.sea) {
      // 要掉進海裡：女神從海裡浮出來接住（2026-12-05 改）
      flashT = 0.6;
      const g = goddessSpot(fly.to, area(), fly.heading, G.out);
      show = { t: 0, ...g, hold: true };
      goddess.group.position.set(g.x, -2.6 * G.size, g.z);
      goddess.group.rotation.y = g.face;
      goddess.group.visible = true;
      splash.group.position.set(g.x, 0, g.z);
      splash.group.visible = true;
      release(chasers);
      chasers = [];
      state = 'toGoddess';
      toG = { t: -(G.bubbleSeconds + G.riseSeconds), from: { x: fly.to.x, y: fly.to.y + 0.35, z: fly.to.z } };
      fly = null;
      return;
    }
    if (!chasers.length) {
      arrow.group.visible = true;
      flash(text.pickHint || '');
    }
  }

  /** 女神手上的世界座標 */
  function goddessHandAt() {
    const v = new THREE.Vector3(0, -0.28, 0);
    goddessHand.updateWorldMatrix?.(true, false);
    return goddessHand.localToWorld ? goddessHand.localToWorld(v) : { x: goddess.group.position.x, y: 1.6, z: goddess.group.position.z };
  }
  /** 小公主手上的世界座標 */
  function princessHandAt() {
    const w = princess.walker;
    const a = area();
    return { x: w.x, z: w.z, y: (a ? surfaceAt(w, a, a.top).y : 0.9) + 1.0 };
  }

  /** 猜拳比完或按「下次再說」：女神把飛盤丟回來，沉回海裡 */
  function goddessDone() {
    if (state !== 'goddess' && state !== 'toGoddess') return false;
    const from = toWorld();
    back = { t: 0, from: { x: from.x, y: from.y, z: from.z } };
    toG = null;
    state = 'returning';
    if (show) {
      show.hold = false;
      const k = G.bubbleSeconds + G.riseSeconds + G.talkSeconds;
      show.t = Math.max(show.t, k);
    }
    speech.visible = false;
    onChange();
    return true;
  }

  function stepGoddess(dt, t) {
    if (!show) return;
    show.t += dt;
    const b = G.bubbleSeconds;
    const r = b + G.riseSeconds;
    const k = r + G.talkSeconds;
    const s = k + G.sinkSeconds;
    const e = s + G.rippleSeconds;
    if (show.hold && show.t > k - 0.01) show.t = k - 0.01; // 拿著飛盤等猜拳：一直浮在海上
    const tt = show.t;
    const low = -2.6 * G.size;
    let y = low;
    if (tt >= b && tt < r) y = low + (0 - low) * easeOut((tt - b) / G.riseSeconds);
    else if (tt >= r && tt < k) y = 0;
    else if (tt >= k && tt < s) y = low * easeIn((tt - k) / G.sinkSeconds);
    goddess.group.position.y = y;
    goddess.group.visible = tt >= b * 0.5 && tt < s;
    speech.visible = state === 'goddess' && tt >= r && tt < k;
    goddess.animate(dt);
    const bubble = tt < r ? 1 : tt < s ? 0.4 : 0;
    const wave = tt < b ? tt / Math.max(0.01, b) : tt < s ? 1 : Math.max(0, 1 - (tt - s) / Math.max(0.01, G.rippleSeconds));
    splash.update(wave, bubble, t);
    if (tt >= e) {
      show = null;
      goddess.group.visible = false;
      speech.visible = false;
      splash.group.visible = false;
    }
  }

  /** 每一格 */
  function update(dt, t) {
    animClock += dt;
    if (throwAnim) {
      throwAnim.t += dt;
      if (throwAnim.t >= THROW_TIMING.total) throwAnim = null;
    }
    if (catchAnim) {
      catchAnim.t += dt;
      if (catchAnim.t >= THROW_TIMING.catchDur) catchAnim = null;
    }
    // 銀飛盤一閃一閃反光、金飛盤一直發光（高舉的時候更亮更大）
    for (const d of [cur, ...decoys.map((x) => x.disc)]) {
      if (!d.shine) continue;
      if (d.gold) {
        const big = state === 'closeup' && d === cur ? 1.9 : 1;
        d.shine.material.opacity = 0.55 + Math.sin(t * 4) * 0.15 + (big > 1 ? 0.3 : 0);
        d.shine.scale.setScalar(1.1 * big * (1 + Math.sin(t * 3) * 0.06));
      } else {
        const tw = Math.max(0, Math.sin(t * 2.6));
        d.shine.material.opacity = tw ** 6 * 0.9;
        d.shine.scale.setScalar(0.5 + tw ** 6 * 0.5);
      }
    }
    if (state === 'charging') {
      charge += dt;
      power.set(chargeOf(charge, rules));
      const p = princess.model.group.position;
      power.group.position.set(p.x, p.y + 2.35, p.z);
    }
    if (state === 'closeup' && close) {
      close.t += dt;
      if (close.t >= F.closeUpSeconds) {
        const pw = close.power;
        endCloseUp();
        throwNow(pw);
      }
    }
    if (state === 'flying' && fly) {
      if (fly.orbit && fly.orbit.t < 1) {
        fly.orbit.t = Math.min(1, fly.orbit.t + dt / fly.orbit.dur);
        const o = orbitAt(fly.orbit.center, fly.orbit.heading, fly.orbit.t, F.orbitRadius);
        disc.position.set(o.x, o.y, o.z);
        disc.rotation.y += dt * 18;
      } else {
        fly.t += dt / fly.dur;
        const p = flightAt(fly.from, fly.to, fly.t, F.height);
        disc.position.set(p.x, p.y, p.z);
        disc.rotation.y += dt * 18;
        disc.rotation.z = Math.sin(t * 3) * 0.12;
        if (fly.t >= 1) landed();
      }
    }
    // 金飛盤假的：一起飛，落地就縮小消失
    if (decoys.length) {
      for (const d of decoys) {
        const g = d.disc.group;
        if (d.t < 1) {
          d.t += dt / d.dur;
          const p = flightAt(d.from, d.to, d.t, F.height);
          g.position.set(p.x, p.y, p.z);
          g.rotation.y += dt * 18;
          if (d.t >= 1) g.position.set(d.to.x, d.to.y, d.to.z);
        } else {
          d.gone += dt;
          g.scale.setScalar(Math.max(0.01, 1 - d.gone / 0.45));
          g.position.y = d.to.y + d.gone * 0.8;
        }
      }
      const was = decoys.length;
      decoys = decoys.filter((d) => {
        if (d.gone < 0.45) return true;
        d.disc.group.parent?.remove(d.disc.group);
        return false;
      });
      if (was && !decoys.length && text.decoyGone) flash(text.decoyGone);
    }
    // 飛到女神手上
    if (state === 'toGoddess' && toG) {
      toG.t += dt;
      if (toG.t < 0) {
        disc.position.set(toG.from.x, toG.from.y + Math.sin(t * 5) * 0.06, toG.from.z); // 停在沙灘邊上方，等女神浮出來
        disc.rotation.y += dt * 6;
      } else {
        const k = Math.min(1, toG.t / catchSeconds);
        const h = goddessHandAt();
        const p = flightAt(toG.from, { x: h.x, y: h.y, z: h.z }, k, 0.5);
        disc.position.set(p.x, p.y, p.z);
        disc.rotation.y += dt * 14;
        if (k >= 1) {
          disc.parent?.remove(disc);
          goddessHand.add(disc);
          disc.position.set(0, -0.28, 0.05);
          disc.rotation.set(Math.PI / 2, 0, 0);
          disc.scale.setScalar(1 / (G.size || 1));
          toG = null;
          state = 'goddess';
          if (onGoddess) onGoddess(held);
          else goddessDone();
        }
      }
    }
    // 女神丟回來
    if (state === 'returning' && back) {
      back.t += dt / returnSeconds;
      const h = princessHandAt();
      const p = flightAt(back.from, h, back.t, 1.2);
      disc.position.set(p.x, p.y, p.z);
      disc.rotation.y += dt * 18;
      if (back.t >= 1) {
        const name = kindOf(held)?.name || '';
        backToHand(true);
        if (text.frisbeeBack) flash(fill(text.frisbeeBack, { item: name }));
      }
    }
    // 狗狗追：飛盤低下來或落地以後，最先碰到的接住
    if ((state === 'flying' && fly?.t > 0.75) || state === 'ground') {
      if (chasers.length) {
        chaseT += dt;
        const who = firstCatch(chasers.map((c) => ({ id: c.id, x: c.walker.x, z: c.walker.z })), { x: disc.position.x, z: disc.position.z }, F.catchRadius);
        if (who && !fly?.sea) {
          carrier = chasers.find((c) => c.id === who);
          release(chasers.filter((c) => c !== carrier));
          chasers = [];
          state = 'carried';
          fly = null;
          arrow.group.visible = false;
          carrier.view.busy = true;
          disc.parent?.remove(disc);
          carrier.group.add(disc);
          disc.position.set(0, carrier.mouth.y, carrier.mouth.z);
          disc.rotation.set(1.25, 0, 0);
          bark(carrier.view);
          retarget = 0;
          flash(fill(text.caught, { name: carrier.view.pet?.name || '' }));
        } else if (state === 'ground') {
          // 跑到了還是碰不到（被擋住）、或追太久：換小公主自己撿
          for (const c of chasers) if (!c.walker.target) c.walker.goTo({ x: disc.position.x, z: disc.position.z }, c.area);
          if (chaseT > F.giveUp) { release(chasers); chasers = []; arrow.group.visible = true; flash(text.pickHint || ''); }
        }
      }
    }
    if (state === 'ground') {
      const w = princess.walker;
      if (Math.hypot(w.x - disc.position.x, w.z - disc.position.z) <= F.pickupRadius) { backToHand(true); flash(text.picked || ''); }
    }
    if (state === 'carried' && carrier) {
      const w = princess.walker;
      const d = dirOf(w.heading);
      const want = { x: w.x + d.x * 0.9, z: w.z + d.z * 0.9 };
      retarget -= dt;
      if (retarget <= 0 || !carrier.walker.target) { carrier.walker.goTo(want, carrier.area); retarget = 0.5; }
      chaseT += dt;
      const gap = Math.hypot(carrier.walker.x - w.x, carrier.walker.z - w.z);
      if (gap <= F.returnDistance + 0.6) {
        const name = carrier.view.pet?.name || '';
        backToHand(true);
        flash(fill(text.returned, { name }));
      } else if (chaseT > F.giveUp * 3) {
        // 一直走不到小公主旁邊（例如她走到狗狗去不了的地方）：飛盤放在狗狗腳邊，自己來撿
        const at = { x: carrier.walker.x, z: carrier.walker.z };
        release([carrier]);
        carrier = null;
        toWorld();
        const a = area();
        disc.position.set(at.x, a ? surfaceAt(at, a, a.top).y + 0.05 : 0.9, at.z);
        state = 'ground';
        arrow.group.visible = true;
      }
    }
    if (state === 'ground' && arrow.group.visible) {
      const bob = arrow.animate(t);
      arrow.group.position.set(disc.position.x, disc.position.y + 1.3 + bob, disc.position.z);
    }
    if (flashT > 0) {
      flashT = Math.max(0, flashT - dt);
      glow.position.set(disc.position.x, disc.position.y + 0.15, disc.position.z);
      glow.material.opacity = Math.sin((flashT / 0.6) * Math.PI) * 0.95;
      glow.scale.setScalar(1 + (0.6 - flashT) * 2.5);
    } else glow.material.opacity = 0;
    stepGoddess(dt, t);
  }

  /** 小公主丟飛盤的 4 段關節姿勢（在 princessModel.animate 之後呼叫，和 playMode.pose 一樣） */
  function pose(walking = false) {
    const p = princess.model?.parts;
    if (!p) return;
    let opt = null;
    if (state === 'closeup' && close) opt = { mode: 'raise', t: close.t, walking };
    else if (throwAnim) opt = { mode: 'throw', charge: throwAnim.charge, t: throwAnim.t, walking };
    else if (state === 'charging') opt = { mode: 'charge', charge: chargeOf(charge, rules), clock: animClock, walking };
    else if (catchAnim) opt = { mode: 'catch', t: catchAnim.t, walking };
    else if (held && state === 'hand') opt = { mode: 'hold', walking };
    if (!opt) return;

    const a = frisbeeThrowPose(opt);
    if (!a || !(a.weight > 0)) return;
    const w = a.weight;
    const blend = (obj, prop, val) => { if (obj && val !== undefined) obj[prop] += (val - obj[prop]) * w; };

    if (p.body) {
      if (a.bodyY !== undefined) p.body.rotation.y = a.bodyY * w;
      if (a.bodyDrop) p.body.position.y += a.bodyDrop * w;
    }
    if (p.head) {
      if (a.headX !== undefined) p.head.rotation.x += a.headX * w;
      if (a.headY !== undefined) p.head.rotation.y = a.headY * w;
    }
    blend(p.armR?.rotation, 'x', a.armRX);
    blend(p.armR?.rotation, 'z', a.armRZ);
    blend(p.elbowR?.rotation, 'x', a.elbowRX);
    blend(p.elbowR?.rotation, 'z', a.elbowRZ);
    blend(p.armL?.rotation, 'x', a.armLX);
    blend(p.armL?.rotation, 'z', a.armLZ);
    blend(p.elbowL?.rotation, 'x', a.elbowLX);

    if (a.legAddX) {
      if (p.legL) p.legL.rotation.x += a.legAddX;
      if (p.legR) p.legR.rotation.x += a.legAddX;
    }
    if (a.kneeAddX) {
      if (p.kneeL) p.kneeL.rotation.x += a.kneeAddX;
      if (p.kneeR) p.kneeR.rotation.x += a.kneeAddX;
    }
    if (a.discRot && disc.parent === hand && hand.name === 'handR') {
      disc.rotation.set(a.discRot[0], a.discRot[1], a.discRot[2]);
    }
  }

  /** 全部停下來：飛盤回到手上（或收起來）、女神不見、假的飛盤不見、鏡頭回來 */
  function stopAll() {
    power.group.visible = false;
    release(chasers);
    if (carrier) release([carrier]);
    chasers = []; carrier = null; fly = null;
    throwAnim = null; catchAnim = null;
    endCloseUp();
    clearDecoys();
    hideGoddess();
    arrow.group.visible = false;
    state = 'hand';
  }

  return {
    /** 裝備裡按「使用」（飛盤的代號；舊的寫法 true 是一般飛盤）或「收起來」（'' 或 false） */
    setHeld(on) {
      const code = on === true ? (kinds[0]?.code || 'frisbee') : (on && kindOf(on) ? on : '');
      if (code === held) { if (held && state === 'hand') toHand(); onChange(); return; }
      stopAll();
      disc.parent?.remove(disc);
      held = code;
      if (held) {
        cur = discOf(held);
        disc = cur.group;
        toHand();
      }
      onChange();
    },
    get held() { return !!held; },
    /** 拿在手上的是哪一種飛盤（代號） */
    get code() { return held; },
    /** 飛盤在手上（可以丟） */
    get ready() { return !!held && state === 'hand'; },
    get state() { return state; },
    get charging() { return state === 'charging'; },
    /** 金飛盤高舉特寫、女神拿著飛盤：小公主先不能走 */
    get locked() { return state === 'closeup' || state === 'goddess'; },
    press,
    letGo,
    goddessDone,
    /** 換小孩、回到出生點：飛盤回到手上 */
    reset() { stopAll(); if (held) toHand(); onChange(); },
    update,
    pose,
    /** 檢查用 */
    debug: () => ({ state, held: !!held, code: held, charge, anim: state === 'closeup' ? 'raise' : throwAnim ? 'throw' : state === 'charging' ? 'charge' : catchAnim ? 'catch' : (held && state === 'hand' ? 'hold' : ''), sea: !!fly?.sea, to: fly?.to || null, orbit: fly?.orbit ? fly.orbit.t : null, decoys: decoys.length, disc: { x: disc.position.x, y: disc.position.y, z: disc.position.z }, chasers: chasers.map((c) => c.id), carrier: carrier?.id || null, goddess: !!show, holding: state === 'goddess', speech: speech.visible, arrow: arrow.group.visible }),
  };
}

const easeOut = (k) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 2;
const easeIn = (k) => Math.max(0, Math.min(1, k)) ** 2;
