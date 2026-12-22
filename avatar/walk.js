// avatar/walk.js
// 小公主走路的規則：只在草地上走、不能穿過建築和樹、碰到會沿著邊滑開；門口判斷；
// 畫面方向（上下左右）換成地面方向。純計算，不用 three.js，可以用 node 測試。
//
// area：可以走的地方和擋路的圓，都是世界座標。兩種寫法：
//   一座島：{ cx, cz, radius, obstacles: [{ x, z, r }] }
//   好幾塊地（島＋橋）：{ grounds: [{ type: 'circle', cx, cz, r } | { type: 'strip', ax, az, bx, bz, half }], obstacles }
//   strip 是橋：從 (ax, az) 到 (bx, bz) 的長條，寬度是 half × 2。兩頭要伸進島裡一點，才接得起來。
//   圓可以帶 shape（島的形狀，2026-12-12）：邊緣離中心 = r × k（k 照方向變，engine/island-shape.js）；grassR、slopeR 也一樣乘 k。
import { edgeR } from '../engine/island-shape.js';

/** 可以走的地（圓和長條）的清單 */
export function groundsOf(area) {
  if (Array.isArray(area.grounds)) return area.grounds;
  return [{ type: 'circle', cx: area.cx, cz: area.cz, r: area.radius, shape: area.shape || null }];
}

/** p 在不在這塊地上（離邊至少 body） */
function onGround(p, g, body) {
  if (g.type === 'strip') {
    const q = stripLocal(p, g);
    return q.t >= 0 && q.t <= q.len && Math.abs(q.side) <= Math.max(0, g.half - body);
  }
  return Math.hypot(p.x - g.cx, p.z - g.cz) <= Math.max(0, edgeR(g, p.x, p.z) - body);
}

/** 這塊地上離 p 最近的點 */
function clampOnto(p, g, body) {
  if (g.type === 'strip') {
    const q = stripLocal(p, g);
    const t = Math.max(0, Math.min(q.len, q.t));
    const m = Math.max(0, g.half - body);
    const side = Math.max(-m, Math.min(m, q.side));
    return { x: g.ax + q.ux * t - q.uz * side, z: g.az + q.uz * t + q.ux * side };
  }
  const max = Math.max(0, edgeR(g, p.x, p.z) - body);
  const dx = p.x - g.cx;
  const dz = p.z - g.cz;
  const d = Math.hypot(dx, dz);
  if (d <= max) return { x: p.x, z: p.z };
  if (d < 1e-9) return { x: g.cx, z: g.cz };
  return { x: g.cx + (dx / d) * max, z: g.cz + (dz / d) * max };
}

/** 長條的座標：t 沿著橋走了多遠、side 偏左右多少 */
function stripLocal(p, g) {
  const len = Math.hypot(g.bx - g.ax, g.bz - g.az) || 1e-9;
  const ux = (g.bx - g.ax) / len;
  const uz = (g.bz - g.az) / len;
  const dx = p.x - g.ax;
  const dz = p.z - g.az;
  return { t: dx * ux + dz * uz, side: -dx * uz + dz * ux, len, ux, uz };
}

/** 把 (x, z) 推出旋轉長方形（Three.js rotation.y = a：+X 為 (cos a, -sin a)、+Z 為 (sin a, cos a)），留白 pad */
function pushOutRect(x, z, o, pad) {
  const a = o.a || 0;
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const dx = x - o.x;
  const dz = z - o.z;
  // 世界座標轉為建築局部座標
  const lx = dx * ca - dz * sa;
  const lz = dx * sa + dz * ca;
  const qx = Math.max(-o.hw, Math.min(o.hw, lx));
  const qz = Math.max(-o.hh, Math.min(o.hh, lz));
  const ex = lx - qx;
  const ez = lz - qz;
  const d = Math.hypot(ex, ez);
  let nlx = lx;
  let nlz = lz;
  if (d > 1e-6) {
    if (d >= pad) return null; // 已在安全距離外
    nlx = qx + (ex / d) * pad;
    nlz = qz + (ez / d) * pad;
  } else {
    // 點落在建築內部：從最近的一面推出去
    const penX = o.hw - Math.abs(lx);
    const penZ = o.hh - Math.abs(lz);
    if (penX < penZ) nlx = (lx >= 0 ? 1 : -1) * (o.hw + pad);
    else nlz = (lz >= 0 ? 1 : -1) * (o.hh + pad);
  }
  return {
    x: o.x + nlx * ca + nlz * sa,
    z: o.z - nlx * sa + nlz * ca,
  };
}

/**
 * 把一個點推回可以走的地方：先推出擋路的圓與旋轉長方形，再拉回最近的地（做幾輪，處理夾在建築中間的情況）。
 * reach：離建築、樹、石頭要留多遠（寵物的頭和尾巴比身體的圓長，2026-12-01）；擋路圓有 soft（小公主、別的寵物）的只留 body。
 */
export function resolve(p, area, body = 0.35, reach = body) {
  let x = p.x;
  let z = p.z;
  const grounds = groundsOf(area);
  for (let round = 0; round < 5; round++) {
    for (const o of area.obstacles || []) {
      const pad = o.soft ? body : Math.max(body, reach);
      if (o.type === 'rect') {
        const pushed = pushOutRect(x, z, o, pad);
        if (pushed) { x = pushed.x; z = pushed.z; }
        continue;
      }
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + pad;
      const d = Math.hypot(dx, dz);
      if (d < min) {
        if (d < 1e-6) { x = o.x + min; continue; } // 剛好在正中間：往右推
        x = o.x + (dx / d) * min;
        z = o.z + (dz / d) * min;
      }
    }
    const cur = { x, z };
    if (grounds.some((g) => onGround(cur, g, body))) continue;
    let best = null;
    let bestD = Infinity;
    for (const g of grounds) {
      const c = clampOnto(cur, g, body);
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bestD) { best = c; bestD = d; }
    }
    if (best) { x = best.x; z = best.z; }
  }
  return { x, z };
}

/** 站在哪一塊地上（回傳 grounds 裡那一塊，例如看小公主在哪座島）；都不在就回傳最近的 */
export function groundAt(p, area) {
  const grounds = groundsOf(area);
  let best = null;
  let bestD = Infinity;
  for (const g of grounds) {
    const c = clampOnto(p, g, 0);
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (d < bestD - 1e-9 || (d <= bestD + 1e-9 && g.type === 'circle' && best?.type !== 'circle')) { best = g; bestD = d; }
  }
  return best;
}

/**
 * 從 from 走到 to 要經過哪些點：在不同的島上時，先走到橋頭，再走到橋尾（可以連過好幾座橋）。
 * 同一塊地或找不到路就回傳 []（直接走過去）。
 */
export function routeVia(from, to, area) {
  const grounds = groundsOf(area);
  const circles = grounds.filter((g) => g.type === 'circle');
  const strips = grounds.filter((g) => g.type === 'strip');
  if (!strips.length) return [];
  const inCircle = (x, z) => circles.find((c) => Math.hypot(x - c.cx, z - c.cz) <= edgeR(c, x, z));
  const startG = groundAt(from, area);
  const endG = groundAt(to, area);
  const start = startG?.type === 'strip' ? null : startG;
  const goal = endG?.type === 'strip' ? null : endG;
  if (!start || !goal || start === goal) return [];
  // 每條橋連起兩座島：島 → [{ 到哪座島, 經過的兩個點 }]
  const links = new Map();
  for (const b of strips) {
    const ca = inCircle(b.ax, b.az);
    const cb = inCircle(b.bx, b.bz);
    if (!ca || !cb || ca === cb) continue;
    const A = { x: b.ax, z: b.az };
    const B = { x: b.bx, z: b.bz };
    if (!links.has(ca)) links.set(ca, []);
    if (!links.has(cb)) links.set(cb, []);
    links.get(ca).push({ to: cb, pts: [A, B] });
    links.get(cb).push({ to: ca, pts: [B, A] });
  }
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const c = queue.shift();
    if (c === goal) break;
    for (const l of links.get(c) || []) if (!prev.has(l.to)) { prev.set(l.to, { from: c, pts: l.pts }); queue.push(l.to); }
  }
  if (!prev.has(goal)) return [];
  const out = [];
  for (let c = goal; prev.get(c); c = prev.get(c).from) out.unshift(...prev.get(c).pts);
  return out;
}

/**
 * 腳下的高度：草地 top（0.9），草地邊緣往外是小坡，再外面是沙灘 sandTop（0.6）；橋上和草地一樣高。
 * 回傳 { y, beach（是不是走在沙灘上） }
 */
export function surfaceAt(p, area, top = 0.9) {
  const grounds = groundsOf(area);
  for (const g of grounds) {
    if (g.type !== 'strip') continue;
    const dx = p.x - g.ax; const dz = p.z - g.az;
    const len = Math.hypot(g.bx - g.ax, g.bz - g.az) || 1e-9;
    const t = (dx * (g.bx - g.ax) + dz * (g.bz - g.az)) / len;
    const side = Math.abs(-dx * (g.bz - g.az) + dz * (g.bx - g.ax)) / len;
    if (t >= 0 && t <= len && side <= g.half + 1e-6) {
      // 橋頭還在草地上的那一段照草地算；離開草地以後是橋面
      const c = grounds.find((x) => x.type === 'circle' && x.grassR && Math.hypot(p.x - x.cx, p.z - x.cz) <= edgeR(x, p.x, p.z, 'grassR'));
      if (!c) return { y: top, beach: false };
    }
  }
  let best = null;
  let bestD = Infinity;
  for (const g of grounds) {
    if (g.type !== 'circle') continue;
    const d = Math.hypot(p.x - g.cx, p.z - g.cz);
    const out = d - edgeR(g, p.x, p.z);
    if (out < bestD) { bestD = out; best = { g, d }; }
  }
  if (!best || !best.g.grassR) return { y: top, beach: false };
  const { g, d } = best;
  const sand = g.sandTop ?? top;
  const gr = edgeR(g, p.x, p.z, 'grassR');
  const sr = g.slopeR ? edgeR(g, p.x, p.z, 'slopeR') : gr;
  if (d <= gr) return { y: top, beach: false };
  if (d >= sr) return { y: sand, beach: true };
  const k = (d - gr) / Math.max(1e-6, sr - gr);
  return { y: top + (sand - top) * k, beach: k > 0.5 };
}

/**
 * 走在這裡快幾倍：站在有 fast 的長條（公路）上、而且不在草地上時是 fast，其他地方是 1。
 * grounds 的長條寫 { type: 'strip', …, fast: 1.8 }。
 */
export function speedFactor(p, area) {
  const grounds = groundsOf(area);
  let k = 1;
  for (const g of grounds) {
    if (g.type !== 'strip' || !(g.fast > 1)) continue;
    const q = stripLocal(p, g);
    if (q.t < 0 || q.t > q.len || Math.abs(q.side) > g.half + 1e-6) continue;
    if (grounds.some((c) => c.type === 'circle' && Math.hypot(p.x - c.cx, p.z - c.cz) <= edgeR(c, p.x, p.z, c.grassR ? 'grassR' : 'r'))) continue;
    k = Math.max(k, g.fast);
  }
  return k;
}

/**
 * 往 dir 再走 look 公尺就離開能走的地（掉進海裡）了嗎？（2026-12-05：喝了葡萄飲料漂浮時，想漂過海就請女神阻止）
 * 站的地方本來就在地上、前面那一點不在任何一塊地上（島、橋都算地）才是 true。
 */
export function seaAhead(p, dir, area, look = 0.8, body = 0.35) {
  const len = Math.hypot(dir?.x || 0, dir?.z || 0);
  if (!len || !area) return false;
  const grounds = groundsOf(area);
  const ahead = { x: p.x + (dir.x / len) * (look + body), z: p.z + (dir.z / len) * (look + body) };
  return grounds.some((g) => onGround(p, g, 0)) && !grounds.some((g) => onGround(ahead, g, 0));
}

/** 從 p 往 dir（會先變成長度 1）走 dist 這麼遠，回傳走完的位置 */
export function step(p, dir, dist, area, body = 0.35, reach = body) {
  const len = Math.hypot(dir.x, dir.z);
  if (!len || !dist) return resolve(p, area, body, reach);
  // 一次走太遠會穿過細的東西，拆成小步
  const n = Math.max(1, Math.ceil(dist / 0.25));
  let cur = { x: p.x, z: p.z };
  for (let i = 0; i < n; i++) {
    cur = resolve({ x: cur.x + (dir.x / len) * (dist / n), z: cur.z + (dir.z / len) * (dist / n) }, area, body, reach);
  }
  return cur;
}

/** 點到的地方如果不能走（海裡、建築裡），換成最近可以走的點 */
export function clampTarget(t, area, body = 0.35, reach = body) {
  return resolve(t, area, body, reach);
}

/** 離 p 最近、在 maxDist 以內的門；沒有就回傳 null。doors = [{ kind, x, z, reach? }]，有 reach 的門用自己的距離（例如橋頭比較寬） */
export function nearestDoor(p, doors, maxDist) {
  let best = null;
  let bestD = Infinity;
  for (const d of doors || []) {
    const dist = Math.hypot(p.x - d.x, p.z - d.z);
    if (dist <= (d.reach ?? maxDist) && dist < bestD) { best = d; bestD = dist; }
  }
  return best;
}

/**
 * 畫面方向 → 地面方向。ax：右 +1、左 -1；ay：上 +1、下 -1。
 * yaw：相機在目標的哪個方位（相機位置 = 目標 + (sin yaw, cos yaw) × 距離）。
 * 畫面的「上」就是從相機看向目標的方向。
 */
export function screenToGround(ax, ay, yaw) {
  const up = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
  const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
  const x = right.x * ax + up.x * ay;
  const z = right.z * ax + up.z * ay;
  const len = Math.hypot(x, z);
  return len ? { x: x / len, z: z / len } : { x: 0, z: 0 };
}

/** 面向 dir 的角度（three.js 的 rotation.y；模型原本面向 +z） */
export function headingOf(dir) {
  return Math.atan2(dir.x, dir.z);
}

/** 角度慢慢轉向目標，走最短的方向；k 是 0～1 */
export function turnToward(from, to, k) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
}

/**
 * 一個會走路的角色：鍵盤直接走，或點地面後自己走過去，卡住會停下來。
 * opts = { speed, body, arrive, sidestep }
 * sidestep：被擋住走不動時，試試往左前方或右前方繞過去（寵物用，正面撞到小公主或別隻寵物時才不會卡住）
 */
export function createWalker(start, opts = {}) {
  const speed = opts.speed ?? 4;
  const body = opts.body ?? 0.35;
  const reach = Math.max(body, opts.reach ?? body); // 寵物：頭和尾巴伸出去多遠（離建築要留這麼遠）
  const arrive = opts.arrive ?? 0.15;
  const sidestep = !!opts.sidestep;
  const s = { x: start.x, z: start.z, heading: start.heading ?? Math.PI, target: null, via: [], stuck: 0, moving: 0, boost: 1, win: 0, ax: start.x, az: start.z, det: 0 };
  const resetStuck = () => { s.stuck = 0; s.win = 0; s.ax = s.x; s.az = s.z; };
  /**
   * 寵物卡在建築的角落（2026-12-16 家長試玩意見）：1 秒內沒走開 0.6 公尺，就先往左邊或右邊繞一個點再走，
   * 最多繞 4 次，還是過不去才停下來（寵物的腦袋等一下會挑別的地方）。
   */
  function detour(move, area) {
    if (s.det >= 4) return false;
    const goal = s.via.length ? s.via[s.via.length - 1] : s.target;
    let best = null;
    for (const sign of [1, -1]) {
      for (const dist of [2.5, 4, 6].map((d) => d + 2 * s.det)) { // 又卡住：繞遠一點
        const want = { x: s.x + (-move.z * sign) * dist - move.x * 0.5, z: s.z + (move.x * sign) * dist - move.z * 0.5 };
        const c = clampTarget(want, area, body, reach);
        const dd = Math.hypot(c.x - s.x, c.z - s.z);
        if (dd < 1) continue;
        const probe = step(s, { x: (c.x - s.x) / dd, z: (c.z - s.z) / dd }, 0.5, area, body, reach);
        if (Math.hypot(probe.x - s.x, probe.z - s.z) < 0.2) continue;
        const score = Math.hypot(goal.x - c.x, goal.z - c.z) - (s.det && sign === s.side ? 3 : 0); // 繞過一次就繼續往同一邊繞
        if (!best || score < best.score) best = { x: c.x, z: c.z, score, sign };
      }
    }
    if (!best) return false;
    s.via.unshift(s.target);
    s.target = { x: best.x, z: best.z, detour: true };
    s.det += 1;
    s.side = best.sign;
    resetStuck();
    return true;
  }
  return {
    get x() { return s.x; },
    get z() { return s.z; },
    get heading() { return s.heading; },
    /** 這一格每秒走了多遠（動畫用） */
    get moving() { return s.moving; },
    get target() { return s.target; },
    /** 暫時跑快幾倍（寵物聽到鈴鐺跑過來）；1 是平常 */
    get boost() { return s.boost; },
    set boost(v) { s.boost = Number(v) > 0 ? Number(v) : 1; },
    place(p) { s.x = p.x; s.z = p.z; if (p.heading !== undefined) s.heading = p.heading; s.target = null; s.via = []; s.moving = 0; s.det = 0; resetStuck(); },
    /** 點地面：走過去。face：到了以後要面向哪裡（例如門口要面向建築） */
    goTo(t, area, face) {
      const c = clampTarget(t, area, body, reach);
      // 正在繞路、目的地只差一點點（例如鈴鐺一直叫）：繞完再說，只換最後的目的地
      const last = s.via[s.via.length - 1];
      if (s.target?.detour && last && Math.hypot(last.x - c.x, last.z - c.z) < 2) { s.via[s.via.length - 1] = { x: c.x, z: c.z, face }; return; }
      s.det = 0;
      const via = routeVia(s, c, area); // 在別的島：先走到橋頭、過橋
      s.via = [...via.map((p) => ({ x: p.x, z: p.z })), { x: c.x, z: c.z, face }];
      s.target = s.via.shift();
      s.stuck = 0;
    },
    /** 直接面向某個方向（第一人稱：看哪裡就面向哪裡，往後退也不轉身） */
    face(h) { if (Number.isFinite(h)) s.heading = h; },
    stop() { s.target = null; s.via = []; s.det = 0; resetStuck(); },
    /** dir：鍵盤給的地面方向（長度 0 表示沒按）；回傳 { arrived } */
    update(dt, dir, area) {
      let move = null;
      let arrived = false;
      if (dir && (dir.x || dir.z)) {
        s.target = null;
        s.via = [];
        move = dir;
      } else if (s.target) {
        const dx = s.target.x - s.x;
        const dz = s.target.z - s.z;
        const d = Math.hypot(dx, dz);
        if (d <= (s.via.length ? Math.max(arrive, 0.6) : arrive)) {
          if (s.via.length) { s.target = s.via.shift(); s.stuck = 0; return { arrived }; } // 到了橋頭，接著走下一段
          if (s.target.face !== undefined) s.heading = s.target.face;
          s.target = null;
          s.det = 0;
          resetStuck();
          arrived = true;
        } else {
          move = { x: dx / d, z: dz / d };
          const want = Math.min(d, speed * s.boost * speedFactor(s, area) * dt);
          let next = step(s, move, want, area, body, reach);
          if (sidestep && Math.hypot(next.x - s.x, next.z - s.z) < want * 0.3) {
            // 正面被擋住：往左前方、右前方各試一下，挑離目標比較近的
            let best = next;
            let bestD = Math.hypot(s.target.x - next.x, s.target.z - next.z);
            for (const a of [1.1, -1.1]) {
              const c = Math.cos(a); const sn = Math.sin(a);
              const tryDir = { x: move.x * c - move.z * sn, z: move.x * sn + move.z * c };
              const q = step(s, tryDir, want, area, body, reach);
              const qd = Math.hypot(s.target.x - q.x, s.target.z - q.z);
              if (Math.hypot(q.x - s.x, q.z - s.z) > want * 0.3 && qd < bestD + want * 0.5) { best = q; bestD = qd; break; }
            }
            next = best;
          }
          const got = Math.hypot(next.x - s.x, next.z - s.z);
          s.stuck = got < want * 0.3 ? s.stuck + dt : 0;
          if (sidestep) {
            s.win += dt;
            if (Math.hypot(next.x - s.ax, next.z - s.az) > 0.6) { s.ax = next.x; s.az = next.z; s.win = 0; }
            if ((s.win > 1 || s.stuck > 0.4) && !detour(move, area)) { s.target = null; s.via = []; s.det = 0; resetStuck(); }
          } else if (s.stuck > 0.4) { s.target = null; s.via = []; } // 被擋住走不過去，就停下來
          s.moving = dt ? got / dt : 0;
          if (got > 1e-4) s.heading = turnToward(s.heading, headingOf(move), Math.min(1, dt * 12));
          s.x = next.x; s.z = next.z;
          return { arrived };
        }
      }
      if (!move) {
        const fixed = resolve(s, area, body, reach); // 換島或地形變了，確保站在能走的地方
        s.x = fixed.x; s.z = fixed.z;
        s.moving = 0;
        return { arrived };
      }
      const next = step(s, move, speed * s.boost * speedFactor(s, area) * dt, area, body, reach);
      s.moving = dt ? Math.hypot(next.x - s.x, next.z - s.z) / dt : 0;
      s.heading = turnToward(s.heading, headingOf(move), Math.min(1, dt * 12));
      s.x = next.x; s.z = next.z;
      return { arrived };
    },
  };
}
