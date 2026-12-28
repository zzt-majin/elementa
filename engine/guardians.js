// engine/guardians.js
// 十二生肖守護神在遊戲世界散步、坐雲飛一圈、跟小公主打招呼的規則（2026-12-28 家長要的，docs/遊戲世界與大老二.md「十二生肖守護神」）。
// 純計算：不碰 DOM、不碰 three.js。數字在 config/gameworld.json 的 guardians；模型在 world/zodiac3d.js、畫面在 world/guardians.js。
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const pair = (v, d, lo, hi) => {
  const a = Array.isArray(v) ? v : d;
  const x = num(a[0], d[0], lo, hi);
  return [x, Math.max(x, num(a[1], d[1], lo, hi))];
};
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (k) => k * k * (3 - 2 * k);

/** 設定檔整理好；寫錯的用預設值 */
export function guardianRules(raw = {}) {
  const r = isObj(raw) ? raw : {};
  const w = isObj(r.walk) ? r.walk : {};
  const g = isObj(r.greet) ? r.greet : {};
  const f = isObj(r.fly) ? r.fly : {};
  const h = isObj(r.home) ? r.home : {};
  const path = (Array.isArray(f.path) ? f.path : []).filter((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
  return {
    on: r.on !== false,
    list: [...new Set((Array.isArray(r.list) ? r.list : []).filter((s) => typeof s === 'string' && s))],
    scale: num(r.scale, 0.62, 0.2, 2),
    walk: { speed: num(w.speed, 0.95, 0.1, 5), turn: num(w.turn, 3.2, 0.5, 20), body: num(w.body, 0.5, 0.1, 2), rest: pair(w.rest, [1.2, 4], 0, 60), door: num(w.door, 1.7, 0, 5) },
    home: { x: num(h.x, 0, -60, 60), z: num(h.z, 6, -60, 60), r: num(h.r, 11, 1, 60), share: num(h.share, 0.75, 0, 1) },
    greet: { near: num(g.near, 2.3, 0.5, 8), leave: num(g.leave, 3.6, 0.5, 12), time: num(g.time, 3.4, 0.5, 20), again: num(g.again, 12, 0, 600), gap: num(g.gap, 2.2, 0, 60), level: num(g.level, 0.7, 0, 1) },
    fly: { max: path.length >= 4 ? Math.round(num(f.max, 2, 0, 12)) : 0, every: pair(f.every, [6, 14], 0, 600), speed: num(f.speed, 3.4, 0.2, 20), rise: num(f.rise, 2.6, 0.3, 20), path },
  };
}

/** 飛行路線：頭尾相接的平滑曲線，切成一小段一小段（s 是從頭走了多遠） */
export function flightLoop(points, per = 24) {
  const n = points.length;
  const out = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    for (let j = 0; j < per; j++) {
      const t = j / per;
      const q = [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
      const last = out[out.length - 1];
      if (last) s += Math.hypot(q[0] - last.x, q[1] - last.y, q[2] - last.z);
      out.push({ x: q[0], y: q[1], z: q[2], s });
    }
  }
  const e = out[out.length - 1];
  return { pts: out, length: s + Math.hypot(out[0].x - e.x, out[0].y - e.y, out[0].z - e.z) };
}
/** 路線上走了 s 公尺的地方（超過一圈就接著繞）和面對的方向 */
export function onLoop(loop, s) {
  const L = loop.length;
  const u = ((s % L) + L) % L;
  const p = loop.pts;
  let lo = 0;
  let hi = p.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p[m].s <= u) lo = m; else hi = m - 1; }
  const a = p[lo];
  const b = p[(lo + 1) % p.length];
  const k = (u - a.s) / (((lo + 1 < p.length ? b.s : L) - a.s) || 1);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, heading: Math.atan2(b.x - a.x, b.z - a.z) };
}

/**
 * area：遊樂園能走的地方（{ grounds, obstacles, doors, top }）；resolve：avatar/walk.js 的 resolve；rng：0～1 的亂數。
 * 回傳 { list, loop, step(dt, { player, free }) → 這一格打招呼的 id[] }。
 * list 每一隻：{ id, x, y, z, heading, mode, phase（走路的腳）, t（這個動作幾秒） }
 * mode：rest 休息、walk 散步、toFly 走去起飛的地方、greet 打招呼、rise 上升、fly 飛、land 降落
 */
export function createGuardians({ rules, area, resolve, rng = Math.random }) {
  const R = rules;
  const body = R.walk.body;
  const ground = area.grounds[0];
  const top = area.top;
  const between = ([a, b]) => a + (b - a) * rng();
  const free = (p, pad = body) => { const q = resolve(p, area, pad); return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6; };
  const atDoor = (p) => (area.doors || []).some((d) => Math.hypot(p.x - d.x, p.z - d.z) < R.walk.door);

  /** 隨便挑一個可以站的地方：多半在前面的廣場，不擋門口 */
  function spot() {
    for (let i = 0; i < 40; i++) {
      const c = rng() < R.home.share ? R.home : { x: ground.cx, z: ground.cz, r: ground.r - 1 };
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * c.r;
      const p = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d };
      if (free(p, body + 0.1) && !atDoor(p)) return p;
    }
    return resolve({ x: R.home.x, z: R.home.z }, area, body);
  }

  const loop = R.fly.max ? flightLoop(R.fly.path) : null;
  // 可以起飛、降落的地方：在廣場上、下面沒有東西、不是門口
  const pads = loop ? loop.pts.filter((p) => Math.hypot(p.x - R.home.x, p.z - R.home.z) <= R.home.r && free(p, body + 0.3) && !atDoor(p)) : [];

  const list = R.list.map((id) => {
    let p = spot();
    for (let i = 0; i < 20 && made().some((o) => Math.hypot(o.x - p.x, o.z - p.z) < body * 3); i++) p = spot();
    const o = { id, x: p.x, y: top, z: p.z, heading: rng() * Math.PI * 2 - Math.PI, mode: 'rest', phase: 0, t: 0, wait: between(R.walk.rest), to: null, met: false, cool: 0, s: 0, s0: 0, back: 0, best: 0 };
    made().push(o);
    return o;
  });
  function made() { return (made.list ||= []); }

  let flyIn = between(R.fly.every);
  let gap = 0;
  const flying = () => list.filter((o) => ['toFly', 'rise', 'fly', 'land'].includes(o.mode)).length;
  const onFoot = (o) => o.mode === 'rest' || o.mode === 'walk' || o.mode === 'toFly' || o.mode === 'greet';
  const set = (o, mode) => { o.mode = mode; o.t = 0; };
  const rest = (o) => { set(o, 'rest'); o.wait = between(R.walk.rest); o.to = null; };
  const go = (o, mode, to) => { set(o, mode); o.to = to; o.best = Infinity; o.back = 0; };
  const face = (o, a, dt) => { const d = angle(a - o.heading); const m = R.walk.turn * dt; o.heading = angle(o.heading + Math.max(-m, Math.min(m, d))); return Math.abs(d); };

  function walk(o, dt) {
    const dx = o.to.x - o.x;
    const dz = o.to.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.12) return true;
    const off = face(o, Math.atan2(dx, dz), dt);
    const v = Math.min(d, R.walk.speed * dt * Math.max(0, Math.cos(off))); // 先轉過去再走，不會橫著滑
    const q = resolve({ x: o.x + (dx / d) * v, z: o.z + (dz / d) * v }, area, body);
    o.phase += v;
    o.x = q.x;
    o.z = q.z;
    // 被東西擋住、1.5 秒都沒有更靠近：換個地方去
    if (d < o.best - 0.05) { o.best = d; o.back = 0; } else o.back += dt;
    if (o.back > 1.5) { rest(o); o.wait = 0.2; }
    return false;
  }

  function step(dt, { player = null, free: canGreet = true } = {}) {
    const calls = [];
    gap = Math.max(0, gap - dt);
    if (loop && pads.length) {
      flyIn -= dt;
      if (flyIn <= 0) {
        flyIn = between(R.fly.every);
        const who = list.filter((o) => o.mode === 'rest' || o.mode === 'walk');
        if (who.length && flying() < R.fly.max) {
          const o = who[Math.floor(rng() * who.length)];
          const p = pads[Math.floor(rng() * pads.length)];
          o.s0 = p.s;
          go(o, 'toFly', { x: p.x, z: p.z });
        }
      }
    }
    // 走到旁邊：最近的那一隻停下來揮手、叫一聲
    if (player) {
      let near = null;
      let nd = R.greet.near;
      for (const o of list) {
        o.cool = Math.max(0, o.cool - dt);
        const d = Math.hypot(player.x - o.x, player.z - o.z);
        if (d > R.greet.leave) o.met = false;
        if (canGreet && !gap && !o.met && !o.cool && (o.mode === 'rest' || o.mode === 'walk') && d < nd) { near = o; nd = d; }
      }
      if (near) {
        set(near, 'greet');
        near.met = true;
        near.cool = R.greet.again;
        gap = R.greet.gap;
        calls.push(near.id);
      }
    }
    for (const o of list) {
      o.t += dt;
      if (o.mode === 'rest') { if (o.t >= o.wait) go(o, 'walk', spot()); }
      else if (o.mode === 'walk') { if (walk(o, dt)) rest(o); }
      else if (o.mode === 'toFly') { if (walk(o, dt)) set(o, 'rise'); }
      else if (o.mode === 'greet') {
        if (player) face(o, Math.atan2(player.x - o.x, player.z - o.z), dt * 1.6);
        if (o.t >= R.greet.time) rest(o);
      } else {
        const p = onLoop(loop, o.s0 + (o.mode === 'fly' ? o.s : 0));
        if (o.mode === 'fly') {
          o.s += R.fly.speed * dt * smooth(Math.min(1, 0.25 + o.t / 2)); // 慢慢起步
          if (o.s >= loop.length) { set(o, 'land'); o.s = 0; }
          Object.assign(o, { x: p.x, y: p.y, z: p.z });
          face(o, p.heading, dt);
        } else {
          const k = smooth(Math.min(1, o.t / R.fly.rise));
          Object.assign(o, { x: p.x, z: p.z, y: top + (p.y - top) * (o.mode === 'rise' ? k : 1 - k) });
          face(o, p.heading, dt);
          if (o.t >= R.fly.rise) { if (o.mode === 'rise') { set(o, 'fly'); o.s = 0; } else { o.y = top; rest(o); } }
        }
      }
    }
    // 不疊在一起；小公主走過來會讓路（不會擋住小公主）
    const foot = list.filter(onFoot);
    for (let i = 0; i < foot.length; i++) {
      const a = foot[i];
      let mx = 0;
      let mz = 0;
      const push = (x, z, min, share) => {
        const dx = a.x - x;
        const dz = a.z - z;
        const d = Math.hypot(dx, dz);
        if (d >= min) return;
        const k = ((min - d) * share) / (d || 1);
        mx += (d ? dx : 1) * k;
        mz += dz * k;
      };
      for (let j = 0; j < foot.length; j++) if (j !== i) push(foot[j].x, foot[j].z, body * 2, 0.5);
      for (const f of list) if ((f.mode === 'land' || f.mode === 'rise') && f.y < top + 2) push(f.x, f.z, body * 2, 0.5);
      if (player) push(player.x, player.z, body + 0.45, 1);
      if (!mx && !mz) continue;
      const m = Math.hypot(mx, mz);
      const lim = Math.min(m, 5 * dt); // 慢慢讓開，不會跳一下
      const q = resolve({ x: a.x + (mx / m) * lim, z: a.z + (mz / m) * lim }, area, body);
      a.x = q.x;
      a.z = q.z;
    }
    return calls;
  }
  return { list, loop, pads, step };
}
