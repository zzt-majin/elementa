// avatar/pet-walk.js
// 寵物（狗狗）自己在島上亂跑的規則：停一下、挑一個附近的地方跑過去，有時候過橋到別的島。
// 肚子餓（歐巴幣是負的）時坐著不動。停下來時偶爾做個小動作（avatar/pet-tricks.js，2026-12-09）。純計算，不用 three.js，可以用 node 測試。
// area 和小公主的一樣（avatar/walk.js），但只放自己走得到的島和蓋好的橋，不放公路和姐妹的群島，
// 所以狗狗走到公路口就過不去，會轉回來。
import { groundsOf } from './walk.js';
import { edgeR } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）
import { pickTrick } from './pet-tricks.js';

/** 這個點在不在地上（島的圓裡，或橋上） */
function onLand(p, grounds, margin) {
  for (const g of grounds) {
    if (g.type === 'strip') {
      const len = Math.hypot(g.bx - g.ax, g.bz - g.az) || 1e-9;
      const t = ((p.x - g.ax) * (g.bx - g.ax) + (p.z - g.az) * (g.bz - g.az)) / len;
      const side = Math.abs(-(p.x - g.ax) * (g.bz - g.az) + (p.z - g.az) * (g.bx - g.ax)) / len;
      if (t >= 0 && t <= len && side <= g.half - margin) return true;
    } else if (Math.hypot(p.x - g.cx, p.z - g.cz) <= edgeR(g, p.x, p.z) - margin) return true;
  }
  return false;
}

/**
 * 挑下一個要跑去的地方：大多在附近（range 公尺內），有 hop 的機會跑到別座島（會自己過橋）。
 * rand 是 0～1 的亂數。回傳 { x, z }
 */
export function pickSpot(area, from, { range = 14, hop = 0.2, margin = 0.6, rand = Math.random } = {}) {
  const grounds = groundsOf(area);
  const circles = grounds.filter((g) => g.type !== 'strip');
  if (!circles.length) return { x: from.x, z: from.z };
  if (circles.length > 1 && rand() < hop) {
    const c = circles[Math.floor(rand() * circles.length) % circles.length];
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * (edgeR(c, c.cx + Math.cos(a), c.cz + Math.sin(a)) - margin) * 0.9;
    return { x: c.cx + Math.cos(a) * d, z: c.cz + Math.sin(a) * d };
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2;
    const d = range * (0.25 + 0.75 * rand());
    const p = { x: from.x + Math.cos(a) * d, z: from.z + Math.sin(a) * d };
    if (onLand(p, grounds, margin)) return p;
  }
  // 附近都是海：往最近的島中間跑
  let best = circles[0];
  for (const c of circles) if (Math.hypot(from.x - c.cx, from.z - c.cz) < Math.hypot(from.x - best.cx, from.z - best.cz)) best = c;
  const d = Math.hypot(from.x - best.cx, from.z - best.cz) || 1;
  const k = Math.min(d, (best.r - margin) * 0.5) / d;
  return { x: best.cx + (from.x - best.cx) * k, z: best.cz + (from.z - best.cz) * k };
}

/**
 * 貓咪往前衝要衝去哪裡：面向的方向往前 dist 公尺；前面是海就試著往左右偏一點，都不行就不衝（回傳 null）。
 * heading 和 avatar/walk.js 一樣：往前是 (sin heading, cos heading)。
 */
export function dashSpot(area, from, heading, dist, { margin = 0.6 } = {}) {
  const grounds = groundsOf(area);
  for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
    const h = heading + turn;
    const p = { x: from.x + Math.sin(h) * dist, z: from.z + Math.cos(h) * dist };
    // 中間也要都在地上，才不會衝過海
    let okAll = true;
    for (const f of [0.33, 0.66, 1]) {
      if (!onLand({ x: from.x + Math.sin(h) * dist * f, z: from.z + Math.cos(h) * dist * f }, grounds, margin)) { okAll = false; break; }
    }
    if (okAll) return p;
  }
  return null;
}

/**
 * 一隻寵物的腦袋：walker 是 avatar/walk.js 的 createWalker。
 * update(dt, area, hungry) 每一格呼叫；回傳 { resting }。
 * tricks：config/world.json 的 pets.tricks；kind：'dog' 或 'cat'（avatar/pet-tricks.js 的 trickKind）。
 * 跑到一個地方停下來時，有 tricks.chance 的機會做一個小動作（brain.trick），做完才再出發。
 */
export function createPetBrain(walker, { rest = [1.5, 4.5], range = 14, hop = 0.2, rand = Math.random, tricks = null, kind = 'dog' } = {}) {
  const [r0, r1] = Array.isArray(rest) && rest.length === 2 ? rest.map(Number) : [1.5, 4.5];
  const nextRest = () => r0 + (r1 - r0) * rand();
  let wait = nextRest() * 0.5;
  let trick = null;
  let wasWalking = false;
  /** 停掉小動作；衝刺的速度還是自己的才改回來（鈴鐺、飛盤可能已經改了速度） */
  function cancelTrick() {
    if (trick?.name === 'dash' && walker.boost === trick.speed) walker.boost = 1;
    trick = null;
  }
  function startTrick(area) {
    const tr = tricks ? pickTrick(tricks, kind, rand) : null;
    if (!tr) return;
    if (tr.name === 'dash') {
      const to = dashSpot(area, walker, walker.heading, tr.dist);
      if (!to) return; // 前面是海：這次不衝
      walker.boost = tr.speed;
      walker.goTo(to, area);
    }
    trick = tr;
  }
  return {
    update(dt, area, hungry) {
      if (!area) return { resting: true };
      if (hungry) {
        // 肚子餓：停下來坐著
        if (trick) cancelTrick();
        if (walker.target) walker.stop();
        walker.update(dt, null, area);
        wait = nextRest();
        wasWalking = false;
        return { resting: true };
      }
      if (trick) {
        trick.t += dt;
        if (trick.name === 'dash') {
          walker.update(dt, null, area);
          if (!walker.target || trick.t >= trick.dur) { if (walker.target) walker.stop(); cancelTrick(); wait = nextRest(); }
          return { resting: false };
        }
        walker.update(dt, null, area); // 做動作時一樣會被推開
        if (trick.t >= trick.dur) { trick = null; wait = Math.max(wait, nextRest() * 0.5); }
        return { resting: true };
      }
      if (walker.target) { wasWalking = true; walker.update(dt, null, area); return { resting: false }; }
      if (wasWalking) {
        // 剛跑到：看看要不要做個小動作
        wasWalking = false;
        startTrick(area);
        if (trick) { walker.update(dt, null, area); return { resting: trick.name !== 'dash' }; }
      }
      wait -= dt;
      if (wait <= 0) {
        walker.goTo(pickSpot(area, walker, { range, hop, rand }), area);
        wait = nextRest();
      }
      walker.update(dt, null, area);
      return { resting: !walker.target };
    },
    /** 檢查用：還要停幾秒 */
    get wait() { return wait; },
    /** 正在做的小動作（沒有是 null）：{ name, t, dur, turns?, dist?, speed? } */
    get trick() { return trick; },
    cancelTrick,
    /** 檢查用：馬上做某一個動作（name 不在這種寵物的清單裡就不做） */
    forceTrick(name, area) {
      if (!tricks?.[kind]?.[name]) return false;
      cancelTrick();
      const conf = { ...tricks, chance: 1, [kind]: { [name]: tricks[kind][name] } };
      const tr = pickTrick(conf, kind, rand);
      if (!tr) return false;
      if (tr.name === 'dash') {
        const to = area && dashSpot(area, walker, walker.heading, tr.dist);
        if (!to) return false;
        walker.boost = tr.speed;
        walker.goTo(to, area);
      } else if (walker.target) walker.stop();
      trick = tr;
      return true;
    },
  };
}
