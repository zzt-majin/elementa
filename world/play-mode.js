// world/play-mode.js
// 三個遊樂設施怎麼玩（2026-11-29 家長決定，第 3 段）。走到建築前面按「盪鞦韆」「溜滑梯」「溜索」（空白鍵）開始。
//   盪鞦韆（節奏版）：坐上去自己盪；盪到後面最高點、黃圈亮的時候按空白鍵（平板點畫面或「用力盪」）越盪越高，
//     太早太晚加得少；下方有高度條、最高紀錄，破紀錄跳「新紀錄！」。「下來」（Esc）。
//   溜滑梯：走到後面爬梯子、溜下來、落地有煙塵；「再溜一次」（空白鍵）「不玩了」（Esc）。前後左右四面都能開始（2026-12-05）。
//     鏡頭：爬梯子時從背後拉近照，爬上去繞到前面特寫、小公主對鏡頭揮手，溜下來恢復正常（config/toys.json 的 play.slide）。
//     附近自己的狗跑到底下等（world/main.js 的 dogsWait、dogsLanded）。
//   溜索：爬上高台、抓住把手溜到對面（比走路快 3 倍）、走下樓梯。兩頭都能溜。
// 玩不花也不給歐巴幣。數字在 config/toys.json 的 play，規則在 engine/playground.js，模型尺寸在 world/crafts.js。
// 小公主這時候不照走路的規則動，由這裡直接擺位置；玩完由 ctx.finish 放回地上。
import { swingStart, swingStep, swingPump, swingAngle, heightOf, ringOn, zipSeconds, cycleOf, carouselGreetStart, carouselGreetStep } from '../engine/playground.js';
import { SWING_GEO, SLIDE_GEO, ZIP_GEO, makeRing, makeDust } from './crafts.js';
import { readStart, readStep, readPose, camWide, camYaw, wallsHid, DESK_GEO } from '../engine/reading.js';
import { sitSkirt } from './sit-skirt.js';
import { createRides } from './play-rides.js';
import { createHomeFun } from './play-home.js';
import { SEAT_UP, zipHang, zipArmOut, ZIP_INSET } from '../engine/headroom.js';
import { watchBarHeight } from './bar-height.js';

const TOP = 0.9;
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
const lerp = (a, b, k) => a + (b - a) * k;

/** 建築自己的座標 → 世界座標。rc：{ cx, cz, a }（世界座標的方塊） */
export function toWorld(rc, x, y, z) {
  const c = Math.cos(rc.a || 0);
  const s = Math.sin(rc.a || 0);
  return { x: rc.cx + x * c + z * s, y: TOP + y, z: rc.cz - x * s + z * c };
}

export function createPlayMode(ctx) {
  const { scene, canvas, hud, root, rules, touch } = ctx;
  const T = () => ctx.text() || {};
  const L = (k) => (touch && T()[k + 'Touch']) || T()[k] || '';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const P = () => ctx.princess(); // 小公主的模型 { group, parts, animate }

  let state = null;
  const ring = makeRing();
  scene.add(ring);
  const dust = makeDust();
  scene.add(dust.group);

  // ---------- 下方的操作列 ----------
  const bar = el('div', 'playbar');
  bar.hidden = true;
  const status = el('p', 'play-status');
  status.setAttribute('aria-live', 'polite');
  const meter = el('div', 'play-meter');
  const fillBar = el('span', 'play-fill');
  const bestMark = el('span', 'play-best');
  meter.append(fillBar, bestMark);
  meter.hidden = true;
  const note = el('p', 'play-note');
  const btns = el('div', 'play-btns');
  bar.append(note, status, meter, btns);
  root.append(bar);
  watchBarHeight(root, bar);
  function setButtons(list) {
    btns.replaceChildren(...list.map(([label, cls, fn]) => {
      const b = el('button', 'btn ' + cls, label);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.preventDefault(); fn(); });
      return b;
    }));
  }
  let noteUntil = 0;
  function say(text, ms = 900, cls = '') {
    note.textContent = text;
    note.className = 'play-note show ' + cls;
    noteUntil = performance.now() + ms;
  }

  // ---------- 小公主照著一段一段的路線走（建築自己的座標換成世界座標） ----------
  /** steps：[{ to: {x,y,z}, dur, walk（擺腳）, face（固定面向，沒給就面向走的方向）, ease, then() }] */
  function run(steps, done) {
    const g = P().group;
    state.path = { list: steps, i: 0, t: 0, from: { x: g.position.x, y: g.position.y, z: g.position.z }, done };
  }
  function stepPath(dt) {
    const p = state?.path;
    if (!p) return false;
    const g = P().group;
    const s = p.list[p.i];
    if (!s) { state.path = null; p.done?.(); return true; }
    p.t += dt;
    const k = Math.min(1, s.dur > 0 ? p.t / s.dur : 1);
    const e = s.ease === 'in' ? k * k : s.ease === 'out' ? 1 - (1 - k) * (1 - k) : s.ease === 'both' ? k * k * (3 - 2 * k) : k;
    const x = lerp(p.from.x, s.to.x, e);
    const z = lerp(p.from.z, s.to.z, e);
    const y = lerp(p.from.y, s.to.y, e) + (s.hop ? Math.sin(k * Math.PI) * s.hop : 0);
    const dx = s.to.x - p.from.x;
    const dz = s.to.z - p.from.z;
    const heading = s.face ?? (Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : g.rotation.y);
    g.position.set(x, y, z);
    g.rotation.y = heading;
    state.heading = heading;
    state.moving = s.walk ? (ctx.speed() || 3) : 0;
    s.each?.(e);
    if (k >= 1) {
      p.i += 1;
      p.t = 0;
      p.from = { x: s.to.x, y: s.to.y, z: s.to.z };
      s.then?.();
    }
    return true;
  }
  const walkDur = (a, b, speed) => Math.hypot(b.x - a.x, b.z - a.z, (b.y - a.y) * 0.5) / Math.max(0.3, speed);
  /** 走路：從現在的位置一點一點走過去（pts 是世界座標） */
  function walkSteps(pts, speed, from) {
    let prev = from;
    return pts.map((q) => { const s = { to: q, dur: walkDur(prev, q, speed), walk: true }; prev = q; return s; });
  }
  const here = () => { const g = P().group.position; return { x: g.x, y: g.y, z: g.z }; };
  /** 地上能站的地方（建築、樹旁邊推開一點），玩完放回去的位置 */
  const spot = (p) => { const r = ctx.resolve({ x: p.x, z: p.z }); return { x: r.x, y: TOP, z: r.z }; };

  function enterUI(kind) {
    bar.hidden = false;
    bar.dataset.mode = kind;
    meter.hidden = kind !== 'swing';
    note.textContent = '';
    note.className = 'play-note';
    ctx.followPrincess();
  }
  function exitUI() {
    bar.hidden = true;
    ring.visible = false;
    state = null;
    ctx.restoreHint();
  }

  // ---------- 盪鞦韆 ----------
  function startSwing(door) {
    const info = ctx.craftOf(door);
    if (!info) return false;
    const geo = SWING_GEO(info.size.d);
    const seats = [];
    info.obj.traverse((o) => { if (o.name === 'seat') seats.push(o); });
    if (!seats.length) return false;
    // 坐門口那一邊的鞦韆（+z）
    const seat = seats.reduce((a, b) => ((b.userData.z ?? b.position.z) > (a.userData.z ?? a.position.z) ? b : a));
    const sz = seat.userData.z ?? seat.position.z;
    const sc = P().group.scale.x || 1;
    state = {
      kind: 'swing', door, info, geo, seat, sz, sc, s: swingStart(rules), phase: 'walk', moving: 0, heading: 0,
      best: ctx.best(), told: false, exit: { ...spot(door), heading: door.face },
    };
    enterUI('swing');
    ctx.setHint(L('playSwingHint'));
    setButtons([]);
    setStatus();
    const rc = info.rect;
    const start = here();
    const stand = toWorld(rc, 0, 0, sz + 0.55);
    // 四邊都能開始（2026-12-16 家長試玩意見）：從旁邊或後面來的，先走到側邊外面、沿著側邊繞到前面，不穿過鞦韆架
    const frontZ = geo.seats[1] + 1.6;
    const ca = Math.cos(rc.a || 0);
    const sa = Math.sin(rc.a || 0);
    const lx = (start.x - rc.cx) * ca - (start.z - rc.cz) * sa;
    const lz = (start.x - rc.cx) * sa + (start.z - rc.cz) * ca;
    const hw = info.size.w / 2 + 0.75;
    const side = lx < 0 ? -hw : hw;
    const around = lz < frontZ - 0.3 ? [...(Math.abs(lx) < hw ? [toWorld(rc, side, 0, lz)] : []), toWorld(rc, side, 0, frontZ)] : [];
    run([...walkSteps([...around, toWorld(rc, 0, 0, frontZ), stand], ctx.speed(), start)], () => {
      state.phase = 'sit';
      ctx.onFirst('swing');
      setButtons([[L('playPump'), 'go pump', pump], [L('playCam'), 'ghost cam', camKey], [L('playOff'), 'ghost off', stop]]);
    });
    return true;
  }
  // 盪鞦韆按 C 換鏡頭（2026-12-16 家長試玩意見）：一般 → 正面看小公主 → 小公主的眼睛 → 一般
  function swingCam(st) {
    const g = () => P().group;
    const S = rules.swing;
    if (st.camView === 1) ctx.slideCam?.({ ...S.camFront, yaw: () => g().rotation.y, lock: true });
    else if (st.camView === 2) {
      const sc = st.sc || 1;
      const h = () => g().rotation.y;
      const eyeAhead = () => {
        const p = g().position;
        const fx = Math.sin(h());
        const fz = Math.cos(h());
        const k = S.eye.ahead * sc + S.eye.look;
        return { x: p.x + fx * k, y: p.y + S.eye.up * sc, z: p.z + fz * k };
      };
      ctx.zipCam?.(eyeAhead, { distance: S.eye.look, height: 0, lookHeight: 0, yaw: () => h() + Math.PI, lock: true, snap: true, fixed: true });
    } else ctx.followPrincess();
  }
  /** C 鍵／🎥 按鈕：盪鞦韆換鏡頭；溜索在特寫前按，等一下就會看特寫 */
  function camKey() {
    const st = state;
    if (!st) return false;
    if (st.kind === 'swing' && st.phase === 'sit') {
      st.camView = ((st.camView || 0) + 1) % 3;
      swingCam(st);
      const names = T().playCamNames || [];
      if (names[st.camView]) say(names[st.camView], 1200);
      return true;
    }
    if (st.kind === 'read' && st.phase === 'read') {
      st.camView = (st.camView + 1) % ctx.readRules.cams.length;
      readCam(st);
      const names = ctx.readText().camNames || [];
      if (names[st.camView]) say(names[st.camView], 1200);
      return true;
    }
    if (st.fun) return fun.camKey(st);
    if (st.ride) return rides.camKey(st);
    if (st.kind === 'zipline' && st.closeOpen && !st.wantClose) {
      st.wantClose = true;
      say(T().playZipCloseOn || '', 1500);
      btns.querySelector('.cam')?.classList.add('on');
      return true;
    }
    return false;
  }
  function seatPoint(st, th) {
    const { geo, sz, sc } = st;
    const x = geo.drop * Math.sin(th);
    const y = geo.H - geo.drop * Math.cos(th) - 0.47 * sc;
    return toWorld(st.info.rect, x, y, sz);
  }
  function stepSwing(dt, t) {
    const st = state;
    if (st.phase !== 'sit') return;
    swingStep(st.s, dt, rules);
    const th = swingAngle(st.s);
    st.seat.rotation.z = th;
    const p = seatPoint(st, th);
    const g = P().group;
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = (st.info.rect.a || 0) + Math.PI / 2;
    st.heading = g.rotation.y;
    st.moving = 0;
    // 黃圈：在後面最高點的地方
    const on = ringOn(st.s, rules);
    ring.visible = on;
    if (on) {
      const q = seatPoint(st, -st.s.amp * Math.PI / 180);
      ring.position.set(q.x, q.y + 0.75 * st.sc, q.z);
      ring.rotation.y = st.info.rect.a || 0;
      const k = 1 + Math.sin(t * 14) * 0.08;
      ring.scale.set(k, k, k);
    }
    bar.classList.toggle('ring', on);
    if (!st.told && st.best > 0 && st.s.top > st.best) { st.told = true; say(fill(T().playNewBest, { cm: st.s.top }), 2200, 'best'); }
    setStatus();
  }
  function setStatus() {
    const st = state;
    if (!st) return;
    if (st.kind === 'swing') {
      const now = heightOf(st.s.amp, rules.swing.rope); // 這一下盪多高
      const best = Math.max(st.best, st.s.top);
      const txt = fill(T().playHeight, { cm: now }) + '・' + (best > 0 ? fill(T().playBest, { cm: best }) : T().playNoBest || '');
      if (status.textContent !== txt) status.textContent = txt;
      const max = heightOf(rules.swing.max, rules.swing.rope) || 1;
      fillBar.style.width = Math.round((now / max) * 100) + '%';
      bestMark.style.left = Math.round((best / max) * 100) + '%';
      bestMark.hidden = !(best > 0);
    }
  }
  function pump() {
    const st = state;
    if (st?.kind !== 'swing' || st.phase !== 'sit') return false;
    const r = swingPump(st.s, rules);
    if (r === 'wait') return false;
    ctx.active();
    const key = { great: 'playGreat', early: 'playEarly', late: 'playLate', miss: 'playMiss' }[r];
    say(T()[key] || '', r === 'miss' ? 1200 : 800, r);
    return r;
  }

  // ---------- 溜滑梯 ----------
  function startSlide(door) {
    const info = ctx.craftOf(door);
    if (!info) return false;
    const geo = SLIDE_GEO(info.size.d);
    ctx.putAway?.(); // 2026-12-05 家長：溜滑梯時手上拿的道具（飛盤、鈴鐺、斧頭…）自動收起來
    state = { kind: 'slide', door, info, geo, phase: 'walk', moving: 0, heading: 0, n: 0, exit: { ...spot(door), heading: door.face } };
    enterUI('slide');
    ctx.setHint(L('playSlideHint'));
    slideOnce();
    return true;
  }
  function slideOnce() {
    const st = state;
    const { geo, info } = st;
    const rc = info.rect;
    const S = rules.slide;
    const ca = Math.cos(rc.a || 0);
    const sa = Math.sin(rc.a || 0);
    const hw = info.size.w / 2 + 0.75;
    const hd = info.size.d / 2 + 0.6;
    const start = here();
    // 現在在溜滑梯的哪一邊（建築自己的座標）。2026-12-05 家長：前面、後面、左右兩邊都能開始
    const lx = (start.x - rc.cx) * ca - (start.z - rc.cz) * sa;
    const lz = (start.x - rc.cx) * sa + (start.z - rc.cz) * ca;
    const side = lx < 0 ? -hw : hw;
    const back = toWorld(rc, 0, 0, -hd);
    const ladder = toWorld(rc, 0, 0, geo.ladderBottom - 0.15);
    let pts;
    if (lz <= -hd + 0.3) pts = [back, ladder]; // 後面：直接走到梯子
    else if (lz <= info.size.d / 2) {
      // 旁邊（不管偏前還是偏後）：先往外站到側邊，再沿著側邊直接往後走，不會先往溜下來那頭走（2026-12-05 家長）
      pts = [...(Math.abs(lx) < hw ? [toWorld(rc, side, 0, lz)] : []), toWorld(rc, side, 0, -hd), back, ladder];
    } else pts = [toWorld(rc, side, 0, Math.min(hd, geo.z1 + 0.9)), toWorld(rc, side, 0, -hd), back, ladder]; // 前面：從靠近的那一邊繞過去
    st.phase = 'walk';
    status.textContent = T().playClimb || '';
    setButtons([[L('playStop'), 'ghost off', stop]]);
    ctx.dogsWait(toWorld(rc, 0, 0, geo.z1 + 1.1), (rc.a || 0));
    const face = rc.a || 0;
    const top = 0.1;
    // 鏡頭（2026-12-05 家長）：爬梯子時從背後拉近照 → 爬上去以後繞到前面特寫 → 對鏡頭揮手 → 溜下來恢復正常
    const cam = { yaw: face + Math.PI };
    st.cam = cam;
    const yaw = () => cam.yaw;
    const across = 0.6;
    const panAt = (k) => { const e = Math.min(1, Math.max(0, k)); cam.yaw = face + Math.PI - Math.PI * (e * e * (3 - 2 * e)); };
    const edge = toWorld(rc, 0, geo.H + top, geo.z0 - 0.15);
    run([
      ...walkSteps(pts, S.walk, start),
      {
        to: toWorld(rc, 0, geo.H + top, geo.ladderTop + 0.1), dur: S.climb, walk: true, face,
        each: () => { if (st.phase !== 'climb') { st.phase = 'climb'; cam.yaw = face + Math.PI; ctx.slideCam?.({ ...S.camBack, yaw }); } },
      },
      {
        to: edge, dur: across, walk: true, face,
        each: (e) => {
          if (st.phase !== 'top') { st.phase = 'top'; ctx.slideCam?.({ ...S.camFront, yaw }); }
          panAt((e * across) / (across + S.pan));
        },
      },
      { to: edge, dur: S.pan, face, each: (e) => panAt((across + e * S.pan) / (across + S.pan)) },
      {
        to: edge, dur: S.wave, face,
        each: () => { if (st.phase !== 'wave') { st.phase = 'wave'; st.waveT = 0; panAt(1); status.textContent = T().playWave || ''; } },
      },
      {
        to: toWorld(rc, 0, 0.28, geo.z1), dur: S.slide, ease: 'in', face,
        // 開始溜的時候說「咻——！」，鏡頭恢復正常
        each: (e) => { if (e > 0 && st.phase !== 'slide') { st.phase = 'slide'; status.textContent = T().playWhee || ''; ctx.onFirst('slide'); ctx.followPrincess(); } },
      },
      { to: toWorld(rc, 0, 0, geo.z1 + 0.9), dur: 0.28, face, hop: 0.25 },
    ], landed);
  }
  function landed() {
    const st = state;
    if (!st) return;
    st.n += 1;
    st.phase = 'land';
    const g = P().group.position;
    dust.puff(g.x, g.y, g.z);
    ctx.dogsLanded();
    status.textContent = fill(T().playLanded, { n: st.n });
    st.wait = rules.slide.land;
    setButtons([[L('playAgain'), 'go again', again], [L('playStop'), 'ghost off', stop]]);
  }
  function again() {
    const st = state;
    if (st?.kind !== 'slide' || st.phase !== 'land' || st.wait > 0) return false;
    ctx.active();
    slideOnce();
    return true;
  }

  // ---------- 溜索 ----------
  function startZip(door) {
    const z = ctx.zipOf(door);
    if (!z) return false;
    const geo = ZIP_GEO(z.size.d);
    const sc = P().group.scale.x || 1;
    const far = spot(z.door);
    const Z = rules.zipline;
    state = { kind: 'zipline', door, z, geo, phase: 'up', moving: 0, heading: 0, waveT: 0, exit: { ...spot(door), heading: door.face } };
    const st = state;
    enterUI('zipline');
    ctx.setHint(L('playZipHint'));
    setButtons([]);
    status.textContent = T().playZipUp || '';
    const A = z.from;
    const B = z.to;
    const deckY = geo.H + 0.11;
    const face = A.a || 0;
    const hang = zipHang(sc); // 滑輪到小公主腳底（吊環在頭的兩邊，2026-12-22）
    const secs = zipSeconds(z.len, ctx.speed(), rules);
    const rideFace = Math.atan2(z.end.x - z.start.x, z.end.z - z.start.z);
    // 兩頭各留 ZIP_INSET 公尺，和滑輪停的地方一樣，手才對得到吊環
    const inset = ZIP_INSET / Math.max(1, z.len);
    const cableAt = (k) => ({ x: lerp(z.start.x, z.end.x, k), y: lerp(z.start.y, z.end.y, k) - hang, z: lerp(z.start.z, z.end.z, k) });
    const p0 = cableAt(inset);
    const p1 = cableAt(1 - inset);
    const at = (k) => ({ x: lerp(p0.x, p1.x, k), y: lerp(p0.y, p1.y, k), z: lerp(p0.z, p1.z, k) });
    // 鏡頭（2026-12-12 家長試玩意見）：爬樓梯從背後拉近照 → 上了高台繞到前面特寫（和溜滑梯一樣）→
    // 溜到一半鏡頭拉近、小公主面對鏡頭一手抓溜索一手揮手，鏡頭跟著移動 closeSec 秒 → 鏡頭轉向對面高台 → 抵達後馬力歐跳
    const cam = { yaw: face + Math.PI };
    st.cam = cam;
    const yaw = () => cam.yaw;
    const across = 0.5;
    const panAt = (k) => { const e = Math.min(1, Math.max(0, k)); cam.yaw = face + Math.PI - Math.PI * (e * e * (3 - 2 * e)); };
    const k1 = Z.closeAt;
    const k2 = Math.min(0.95, Z.closeAt + Z.closeMeters / Math.max(1, z.len)); // 揮手這段只溜 closeMeters 公尺，溜得慢、鏡頭跟得上（2026-12-12）
    const closeYaw = rideFace + Math.PI / 2; // 從側面拍，小公主轉過來面對鏡頭
    const arriveYaw = rideFace + Z.arriveTurn; // 對面高台斜前方，看得到她溜過來、跳起來
    const landAt = toWorld(B, 0, deckY, geo.edge);
    const ride = (ka, kb, dur, faceTo, first) => ({
      to: at(kb), dur, face: faceTo,
      each: (e) => { z.setHandle(ka + (kb - ka) * e); st.hang = true; first?.(); },
    });
    // 溜到一半的特寫：要按 C（或點「🎥 特寫」）才有（2026-12-16 家長試玩意見）；沒按就照平常的速度直接溜過去
    // 2026-12-17 修正：下面的 each 會蓋掉 ride() 的 each，所以開始特寫（轉鏡頭、揮手）要在 each 裡自己叫，
    // 不然按了 C 只會變慢、鏡頭沒有拉近
    const startWave = () => {
      if (st.phase === 'wave') return;
      st.phase = 'wave';
      st.waveT = 0;
      status.textContent = T().playZipWave || '';
      ctx.slideCam?.({ ...Z.close, yaw: closeYaw, snap: true, lock: true }); // 鎖住：鏡頭正中央一直是小公主的臉
    };
    const closeStep = {
      ...ride(k1, k2, Z.closeSec, closeYaw, startWave),
      each: (e) => {
        startWave();
        z.setHandle(k1 + (k2 - k1) * e);
        st.hang = true;
      },
    };
    const plainStep = ride(k1, k2, Math.max(0.2, secs * (k2 - k1)), rideFace);
    run([
      ...walkSteps([toWorld(A, 0, 0, geo.stairBottom - 0.2)], ctx.speed(), here()),
      {
        to: toWorld(A, 0, deckY, geo.stairTop + 0.15), dur: Z.climb, walk: true, face,
        each: () => {
          if (st.phase !== 'climb') {
            st.phase = 'climb'; cam.yaw = face + Math.PI; ctx.slideCam?.({ ...Z.camBack, yaw });
            // 爬樓梯起到溜到一半之前都可以按（時間比較夠）
            st.closeOpen = true;
            setButtons([[L('playZipClose'), 'ghost cam', camKey]]);
          }
        },
      },
      {
        to: toWorld(A, 0, deckY, geo.edge), dur: across, walk: true, face,
        each: (e) => {
          if (st.phase !== 'top') { st.phase = 'top'; ctx.slideCam?.({ ...Z.camFront, yaw }); }
          panAt((e * across) / (across + Z.pan));
        },
      },
      { to: toWorld(A, 0, deckY, geo.edge), dur: Z.pan, face, each: (e) => panAt((across + e * Z.pan) / (across + Z.pan)) },
      {
        to: p0, dur: 0.3, face: rideFace,
        each: () => { z.setHandle(0); st.hang = true; },
        then: () => {
          ctx.onFirst('zipline'); status.textContent = T().playZipGo || ''; st.phase = 'ride'; z.setHandle(0); ctx.followPrincess();
        },
      },
      {
        ...ride(0, k1, Math.max(0.4, secs * k1), rideFace),
        then: () => {
          st.closeOpen = false;
          setButtons([]);
          if (!st.wantClose) { for (const key of Object.keys(closeStep)) delete closeStep[key]; Object.assign(closeStep, plainStep); }
        },
      },
      closeStep,
      ride(k2, 1, Math.max(Z.arriveMin, secs * (1 - k2)), rideFace, () => {
        if (st.phase === 'arrive') return;
        st.phase = 'arrive';
        status.textContent = T().playZipGo || '';
        ctx.zipCam?.(() => landAt, { ...Z.arrive, yaw: arriveYaw });
      }),
      {
        to: landAt, dur: 0.35, face: arriveYaw,
        then: () => { st.hang = false; st.phase = 'jump'; status.textContent = T().playZipJump || ''; st.exit = { x: far.x, z: far.z, heading: (B.a || 0) + Math.PI }; },
      },
      { to: landAt, dur: Z.jumpSec, face: arriveYaw, hop: Z.jump },
      {
        to: landAt, dur: 0.4, face: arriveYaw,
        then: () => { st.phase = 'down'; status.textContent = T().playZipDown || ''; ctx.followPrincess(); },
      },
      { to: toWorld(B, 0, deckY, geo.stairTop + 0.15), dur: 0.5, walk: true, face: (B.a || 0) + Math.PI },
      { to: toWorld(B, 0, 0, geo.stairBottom - 0.2), dur: Z.down, walk: true, face: (B.a || 0) + Math.PI },
      ...walkSteps([far], ctx.speed(), toWorld(B, 0, 0, geo.stairBottom - 0.2)),
    ], () => {
      const toName = z.toName;
      finish(true);
      hud.flash(fill(T().playZipDone, { to: toName }), 4500);
    });
    return true;
  }

  // ---------- 遊戲世界遊樂園：可實際搭乘的旋轉木馬與摩天輪（2026-12-03 家長定）----------
  const GWT = () => ctx.gwText?.() || {};
  function refreshParkRideButtons() {
    const st = state;
    if (!st || (st.kind !== 'carousel' && st.kind !== 'ferris')) return;
    const G = GWT();
    const fast = (st.park.speedMult?.() || 1) > 1.3;
    const speedBtn = [fast ? (G.rideSlow || '🌸 切回悠閒速度') : (G.rideFast || '⚡ 切換輕快速度'), 'go', () => {
      st.park.setSpeed(fast ? 1 : 2.15);
      refreshParkRideButtons();
    }];
    const list = [];
    if (st.kind === 'ferris') {
      list.push([st.wide ? (G.rideViewClose || '👑 近看小公主') : (G.rideViewWide || '🔭 遠景俯瞰樂園'), 'ghost', () => {
        st.wide = !st.wide;
        ctx.parkPanoramic?.(st.wide);
        refreshParkRideButtons();
      }]);
    } else {
      list.push(
        [st.closeView ? (G.rideCarouselNormal || '🌸 切回一般視角') : (G.rideCarouselClose || '✨ 近距離欣賞'), 'ghost', () => {
          st.closeView = !st.closeView;
          ctx.parkCarouselClose?.(st.closeView, st.park);
          refreshParkRideButtons();
        }],
        [G.rideNextHorse || '🐴 換一匹小馬', 'ghost', () => {
          st.seatIdx = (st.seatIdx + 1) % 6;
        }],
      );
    }
    list.push(speedBtn, [G.rideOff || '下來', 'ghost off', stop]);
    setButtons(list);
  }
  function startParkRide(kind, door) {
    if (state || !ctx.canPlay()) return false;
    const info = ctx.parkRide?.(kind);
    if (!info || !info.ride) return false;
    const G = GWT();
    const ride = info.ride;
    const seatIdx = kind === 'ferris' ? ride.nearestCab() : ride.nearestPony(here().x, here().z);
    const exitPos = door ? { ...spot(door), heading: door.face ?? 0 } : info.exit;
    state = {
      kind,
      park: ride, // 不能叫 ride：有 ride 的會被當成橋旁邊的設施（纜車、大砲、傳送門），畫面會整個停住（2026-12-25 修正）
      seatIdx,
      wide: false,
      closeView: kind === 'carousel',
      waveT: 0,
      greet: kind === 'carousel' ? carouselGreetStart() : null,
      greetPose: null,
      phase: 'ride',
      moving: 0,
      heading: 0,
      exit: exitPos,
    };
    enterUI(kind);
    ctx.setHint(G.rideHint || '按「下來」或 Esc 鍵可以回到地面');
    status.textContent = kind === 'ferris'
      ? (G.rideFerrisStatus || '🎡 正在搭摩天輪看風景！')
      : (G.rideCarouselStatus || '🎠 正在搭巴洛克旋轉木馬！');
    refreshParkRideButtons();
    if (kind === 'ferris') for (const c of P().parts?.capes || []) c.visible = false; // 披風、禮物袋會穿過椅背，坐著先收起來
    stepParkRide(0);
    if (kind === 'carousel') ctx.parkCarouselClose?.(true, ride);
    return true;
  }
  function stepParkRide(dt) {
    const st = state;
    if (!st || (st.kind !== 'carousel' && st.kind !== 'ferris')) return;
    st.waveT += dt;
    const seat = st.park.getSeatWorld(st.seatIdx);
    const g = P().group;
    g.position.set(seat.x, seat.y, seat.z);
    g.rotation.y = seat.heading;
    st.heading = seat.heading;
    st.moving = 0;
    if (st.kind === 'carousel' && st.greet) {
      const cam = ctx.cameraPos?.();
      let relYaw = 0;
      let pitch = 0;
      if (cam && Number.isFinite(cam.x)) {
        const dx = cam.x - seat.x;
        const dz = cam.z - seat.z;
        const dy = cam.y - (seat.y + 1.66 * (g.scale?.x || 1));
        relYaw = Math.atan2(dx, dz) - seat.heading;
        const horiz = Math.max(0.2, Math.hypot(dx, dz));
        pitch = -Math.atan2(dy, horiz); // head.rotation.x 負值抬頭、正值低頭
      }
      st.greetPose = carouselGreetStep(st.greet, dt, { relYaw, pitch });
    }
  }

  // ---------- 坐在書桌看書（2026-12-23 家長 ok；小木屋房間裡，規則在 engine/reading.js） ----------
  // 走到椅子旁邊 → 坐上去 → 雙手拿起桌上的書 → 隔幾秒隨機翻一頁。C 換鏡頭，空白鍵、方向鍵、Esc 站起來。
  const RT = (k) => { const t = ctx.readText?.() || {}; return (touch && t[k + 'Touch']) || t[k] || ''; };
  function startRead(door) {
    const info = ctx.deskOf?.();
    const book = info?.obj.userData.book;
    if (!book) return false;
    ctx.putAway?.();
    const G = DESK_GEO;
    const rc = info.rect;
    const start = here();
    const ca = Math.cos(rc.a || 0);
    const sa = Math.sin(rc.a || 0);
    const lx = (start.x - rc.cx) * ca - (start.z - rc.cz) * sa;
    const lz = (start.x - rc.cx) * sa + (start.z - rc.cz) * ca;
    const sc = P().group.scale.x || 1;
    const face = (rc.a || 0) + Math.PI; // 面向書桌
    // 從沒有抽屜櫃的左邊坐進去，裙子才不會掃過抽屜櫃（2026-12-23）；從右邊來的先繞過椅子後面，後面站不下才從右邊
    const rear = (sd) => toWorld(rc, sd * 0.75, 0, info.size.d / 2 + 0.2);
    const side = lx < 0 || [-1, 1].every((sd) => ctx.canStand(rear(sd))) ? -1 : 1;
    const beside = toWorld(rc, side * 0.66, 0, G.chairZ + 0.2); // 離桌邊遠一點，裙襬才不會碰到桌腳
    const seat = toWorld(rc, 0, G.seat - SEAT_UP * sc, G.chairZ);
    state = { kind: 'read', door, info, book, sc, side, face, beside, seat, phase: 'walk', moving: 0, heading: face, camView: 0, hold: 0, s: null, shown: '',
      home: { p: book.group.position.clone(), r: book.group.rotation.clone() }, exit: { x: start.x, z: start.z, heading: face } };
    enterUI('read');
    ctx.setHint(RT('hint'));
    status.textContent = '';
    setButtons([]);
    // 從椅子後面、右邊來的：先繞到椅子旁邊，不穿過椅背
    const round = lx > 0.66 && side < 0 ? [rear(1), rear(-1)] : lz > info.size.d / 2 - 0.1 && Math.abs(lx) < 0.66 ? [rear(side)] : [];
    run([
      ...walkSteps([...round, beside], ctx.speed() * 0.7, start),
      { to: beside, dur: 0.15, face },
      { to: seat, dur: ctx.readRules.sit, face, hop: 0.12, each: (e) => { state.sit = e; } },
    ], () => {
      state.sit = 1;
      state.phase = 'pick';
      readCam(state);
      say(RT('start'), 1800);
      setButtons([[RT('cam'), 'ghost cam', camKey], [RT('stand'), 'go off', stop]]);
    });
    return true;
  }
  function readCam(st) {
    const c = ctx.readRules.cams[st.camView] || ctx.readRules.cams[0];
    P().parts.head.visible = !c.page; // 看書頁時頭藏起來，才不會擋住
    const wide = camWide(ctx.aspect());
    if (c.page) {
      // 看書頁：從小公主眼睛的地方看下去
      const at = () => { const b = toWorld(st.info.rect, 0, 0, DESK_GEO.chairZ - DESK_GEO.book.z * st.sc); return { x: b.x, y: st.seat.y + DESK_GEO.book.y * st.sc, z: b.z }; };
      ctx.hideWalls({});
      ctx.zipCam?.(at, { distance: c.distance, height: c.height * wide, lookHeight: 0, yaw: st.face + Math.PI, lock: true, snap: true, fixed: true });
      return;
    }
    const half = ctx.roomHalf();
    const yaw = camYaw(st.seat, st.face, c, half);
    const distance = c.distance * wide;
    ctx.hideWalls(wallsHid(st.seat, yaw, distance * 1.4, half)); // 1.4：小孩把鏡頭拉到最遠時
    ctx.zipCam?.(() => P().group.position, { distance, height: c.height * wide, lookHeight: c.lookHeight, yaw });
  }
  function stepRead(dt) {
    const st = state;
    const R = ctx.readRules;
    if (st.phase === 'pick') {
      st.hold = Math.min(1, st.hold + dt / Math.max(0.05, R.pick));
      if (st.hold >= 1) { st.phase = 'read'; st.s = readStart(R); }
    } else if (st.phase === 'read') {
      const r = readStep(st.s, dt, R);
      if (r) ctx.active();
    } else if (st.phase === 'put') {
      st.hold = Math.max(0, st.hold - dt / 0.4);
      if (st.hold <= 0) { st.phase = 'off'; run([
        { to: st.beside, dur: 0.4, face: st.face, hop: 0.12, each: (e) => { st.sit = 1 - e; } },
        ...walkSteps([toWorld(st.info.rect, st.side * (st.info.size.w / 2 + 0.5), 0, DESK_GEO.chairZ)].filter((q) => ctx.canStand(q)), ctx.speed(), st.beside),
      ], () => { const p = here(); st.exit = ctx.canStand(p) ? { x: p.x, z: p.z, heading: P().group.rotation.y } : st.exit; finish(true); }); }
    }
    const txt = st.s ? fill(RT('status'), { n: st.s.page }) : '';
    if (status.textContent !== txt) status.textContent = txt;
    if (st.s) st.book.show(st.s.page, st.s.flip);
    placeBook(st);
  }
  /** 書從桌上拿到小公主面前（書桌自己的座標） */
  function placeBook(st) {
    const G = DESK_GEO;
    const k = st.hold * st.hold * (3 - 2 * st.hold);
    const b = st.book.group;
    const y = G.seat - SEAT_UP * st.sc + G.book.y * st.sc;
    b.position.set(0, lerp(st.home.p.y, y, k), lerp(st.home.p.z, G.chairZ - G.book.z * st.sc, k));
    b.rotation.x = lerp(-Math.PI / 2, -0.75, k); // 平放 → 斜斜立起來，書頁朝著小公主
  }

  // ---------- 橋旁邊的新設施：觀光纜車…（2026-12-23，world/play-rides.js） ----------
  const rides = createRides({
    ctx, P, T, L: (k) => L(k), toWorld, run, walkSteps, here, spot, say, setButtons, enterUI, finish, camKey,
    setStatus: (s) => { status.textContent = s; },
    set: (st) => { state = st; },
  });

  // ---------- 小木屋的床、沙發…（2026-12-23，world/play-home.js） ----------
  const fun = createHomeFun({
    ctx, P, toWorld, run, here, say, setButtons, enterUI, finish, camKey, touch,
    stop: () => stop(),
    setStatus: (s) => { status.textContent = s; },
    get: () => state,
    set: (st) => { state = st; },
  });

  // ---------- 開始、結束 ----------
  function start(door) {
    if (state || !door) return false;
    if (door.kind === 'gw-carousel') return startParkRide('carousel', door);
    if (door.kind === 'gw-ferris') return startParkRide('ferris', door);
    if (door.kind !== 'play' && door.kind !== 'read' && door.kind !== 'fun') return false;
    if (!ctx.canPlay()) { hud.flash(T().playBusy || '', 3000); return false; }
    if (door.kind === 'read') return startRead(door);
    if (door.kind === 'fun') return fun.start(door);
    if (door.ride && door.ride !== 'zipline') return rides.start(door);
    const fn = { swing: startSwing, slide: startSlide, zipline: startZip }[door.craft];
    return fn ? fn(door) : false;
  }
  /** 結束：小公主放回地上（ok = 正常玩完；false = 被打斷） */
  function finish(ok = true) {
    const st = state;
    if (!st) return;
    if (st.kind === 'swing' || st.kind === 'slide') sitSkirt(P(), 0);
    if (st.kind === 'swing') {
      st.seat.rotation.z = 0;
      if (ok && st.s.top > st.best) ctx.onBest(st.s.top);
      if (st.camView) ctx.followPrincess();
    }
    if (st.kind === 'read') {
      st.book.show(1);
      st.book.group.position.copy(st.home.p);
      st.book.group.rotation.copy(st.home.r);
      sitSkirt(P(), 0);
      P().parts.head.visible = true;
      ctx.hideWalls({});
    }
    if (st.ride) rides.end(st);
    if (st.fun) fun.end(st);
    if (st.kind === 'slide') {
      ctx.dogsRelease(rules.slide.dogStay);
      const p = P().parts;
      if (p?.armR) p.armR.rotation.z = 0;
      if (p?.elbowR) p.elbowR.rotation.z = 0;
    }
    if (st.kind === 'carousel' || st.kind === 'ferris') {
      st.park?.setSpeed?.(1);
      for (const c of P().parts?.capes || []) c.visible = true;
      ctx.parkPanoramic?.(false);
      ctx.parkCarouselClose?.(false);
      const p = P().parts;
      if (p) {
        if (p.head) p.head.rotation.y = 0;
        if (p.legL) p.legL.rotation.z = 0;
        if (p.legR) p.legR.rotation.z = 0;
        if (p.armL) p.armL.rotation.z = 0;
        if (p.armR) p.armR.rotation.z = 0;
        if (p.elbowL) p.elbowL.rotation.z = 0;
        if (p.elbowR) p.elbowR.rotation.z = 0;
      }
    }
    const exit = st.exit;
    exitUI();
    ctx.finish(exit);
  }
  /** 「下來」「不玩了」（Esc）：走回門口再結束；溜索溜到一半不能停 */
  function stop() {
    const st = state;
    if (!st || st.kind === 'zipline' || st.ride) return false;
    if (st.fun) return fun.stop(st);
    if (st.kind === 'read') {
      if (st.phase !== 'read' && st.phase !== 'pick') return false;
      if (st.s) st.s.flip = null;
      st.phase = 'put';
      setButtons([]);
      P().parts.head.visible = true;
      ctx.hideWalls({});
      ctx.followPrincess();
      return true;
    }
    if (st.leaving) return true;
    st.leaving = true;
    ring.visible = false;
    setButtons([]);
    if (st.kind === 'carousel' || st.kind === 'ferris') {
      const p = spot(st.exit);
      P().group.position.set(p.x, TOP, p.z);
      st.exit = { x: p.x, z: p.z, heading: st.exit.heading ?? 0 };
      finish(true);
      return true;
    }
    if (st.kind === 'swing') {
      const top = st.s.top;
      const best = top > st.best && top > 0;
      if (top > 0) say(fill(best ? T().playSwingByeBest : T().playSwingBye, { cm: top }), 2500, best ? 'best' : '');
      st.phase = 'off';
      st.seat.rotation.z = 0;
      if (st.camView) { st.camView = 0; ctx.followPrincess(); }
      const rc = st.info.rect;
      run(walkSteps([toWorld(rc, 0, 0, st.sz + 0.6), toWorld(rc, 0, 0, st.geo.seats[1] + 1.6), st.exit], ctx.speed(), seatPoint(st, 0)), () => finish(true));
      // 坐著的地方先放回地面高度，才不會從空中滑下來
      const g = P().group;
      const p0 = seatPoint(st, 0);
      g.position.set(p0.x, TOP, p0.z);
      state.path.from = { x: p0.x, y: TOP, z: p0.z };
      return true;
    }
    // 溜滑梯：在地上就走回前面；爬到一半、溜到一半就直接放到滑梯前面
    const face = (st.info.rect.a || 0) + Math.PI;
    if (st.phase === 'land') { st.exit = { ...spot(here()), heading: face }; finish(true); return true; }
    const p = spot(toWorld(st.info.rect, 0, 0, st.geo.z1 + 0.9));
    P().group.position.set(p.x, TOP, p.z);
    st.exit = { x: p.x, z: p.z, heading: face };
    finish(true);
    return true;
  }

  // ---------- 鍵盤、點畫面 ----------
  window.addEventListener('keydown', (e) => {
    if (!state) return;
    const tg = e.target;
    if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
    if (e.ctrlKey || e.metaKey || e.altKey || ctx.blocked()) return;
    let used = true;
    if (e.code === 'Space' || e.code === 'Enter') {
      if (tg && tg.tagName === 'BUTTON') return; // 焦點在按鈕上：讓按鈕自己處理
      if (!e.repeat) { if (state.kind === 'swing') pump(); else if (state.kind === 'slide') again(); else if (state.kind === 'read' || state.fun) stop(); }
    } else if (e.code === 'Escape') stop();
    else if (e.code === 'KeyC') { if (!e.repeat) camKey(); }
    else if (e.code === 'KeyV' && state.fun) { if (!e.repeat) fun.swap(); }
    else if ((state.kind === 'read' || state.fun) && /^(Arrow|Key[WASD]$)/.test(e.code)) { if (!e.repeat) stop(); }
    else if (/^(Arrow|Key[WASD]$)/.test(e.code)) { /* 玩的時候方向鍵不走路 */ }
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, { capture: true });
  canvas.addEventListener('pointerdown', (e) => {
    if (state?.kind === 'swing' && state.phase === 'sit' && (e.pointerType !== 'mouse' || touch)) pump();
  });

  return {
    active: () => !!state,
    kind: () => state?.kind || '',
    moving: () => state?.moving || 0,
    start,
    pump,
    again,
    stop,
    /** 島要重畫了（換小孩、雲端合併）、按地圖：馬上結束，放回門口 */
    abort() { if (state) { if (state.kind === 'swing') state.seat.rotation.z = 0; finish(false); } },
    /** 每一格：小公主的位置和動作 */
    update(dt, t) {
      dust.update(dt);
      if (!state) return;
      if (noteUntil && performance.now() > noteUntil) { noteUntil = 0; note.className = 'play-note'; }
      if (state.wait > 0) state.wait -= dt;
      if (state.kind === 'slide' || state.kind === 'zipline' || state.ride) state.waveT = (state.waveT || 0) + dt;
      if (state.ride) rides.update(state, dt);
      if (state.fun) fun.update(state, dt);
      const moved = stepPath(dt);
      if (!moved && state?.kind === 'swing') stepSwing(dt, t);
      if (!moved && state?.kind === 'read') stepRead(dt);
      if (!moved && state?.fun) fun.step(state, dt);
      if (!moved && (state?.kind === 'carousel' || state?.kind === 'ferris')) stepParkRide(dt);
    },
    /** 小公主擺好動作（在 princess.animate 之後叫）：坐鞦韆腳往前伸、溜索手舉高、旋轉木馬騎坐扶杆、摩天輪坐著揮手 */
    pose() {
      if (!state) return;
      const p = P().parts;
      if (!p) return;
      if (state.ride) { rides.pose(state, p); return; }
      if (state.fun) { fun.pose(state, p); return; }
      if (state.kind === 'swing' || state.kind === 'slide') sitSkirt(P(), state.phase === (state.kind === 'swing' ? 'sit' : 'slide') ? 1 : 0); // 裙子鋪在大腿上，腿才不會穿出來（2026-12-24）
      if (state.kind === 'swing' && state.phase === 'sit') {
        const th = swingAngle(state.s);
        p.legL.rotation.x = -1.35 - th * 0.4;
        p.legR.rotation.x = -1.35 - th * 0.4;
        if (p.kneeL && p.kneeR) { p.kneeL.rotation.x = 0.52; p.kneeR.rotation.x = 0.52; }
        p.armL.rotation.x = -0.5;
        p.armR.rotation.x = -0.5;
        if (p.elbowL && p.elbowR) { p.elbowL.rotation.x = -0.68; p.elbowR.rotation.x = -0.68; }
      } else if (state.kind === 'read') {
        const k = state.sit || 0;
        const q = readPose(state.s, state.hold);
        for (const l of [p.legL, p.legR]) l.rotation.x = lerp(l.rotation.x, q.leg, k);
        for (const l of [p.kneeL, p.kneeR]) if (l) l.rotation.x = lerp(l.rotation.x, q.knee, k);
        sitSkirt(P(), k);
        if (state.phase === 'pick' || state.phase === 'read' || state.phase === 'put') {
          p.armL.rotation.set(q.armLX, 0, q.armLZ);
          p.armR.rotation.set(q.armRX, 0, q.armRZ);
          if (p.elbowL && p.elbowR) { p.elbowL.rotation.set(q.elbowX, 0, q.elbowLZ); p.elbowR.rotation.set(q.elbowX, 0, q.elbowRZ); }
          p.head.rotation.x = q.headX;
          p.head.rotation.y = q.headY;
        }
      } else if (state.kind === 'carousel') {
        // 騎小木馬：雙腿微張跨坐馬鞍，平時雙手前伸扶著金色立柱；隨機轉頭面向鏡頭並舉起靠鏡頭那一側的手揮手（2026-12-03）
        p.legL.rotation.x = -0.95;
        p.legR.rotation.x = -0.95;
        p.legL.rotation.z = 0.28;
        p.legR.rotation.z = -0.28;
        if (p.kneeL && p.kneeR) { p.kneeL.rotation.x = 0.78; p.kneeR.rotation.x = 0.78; }
        p.armL.rotation.x = -0.92;
        p.armR.rotation.x = -0.92;
        p.armL.rotation.z = 0;
        p.armR.rotation.z = 0;
        if (p.elbowL && p.elbowR) {
          p.elbowL.rotation.x = -0.35;
          p.elbowR.rotation.x = -0.35;
          p.elbowL.rotation.z = 0;
          p.elbowR.rotation.z = 0;
        }
        const gp = state.greetPose;
        if (gp && gp.blend > 0.001) {
          const k = gp.blend;
          if (p.head) {
            p.head.rotation.y = gp.headY;
            p.head.rotation.x += gp.headX;
            p.head.rotation.z += gp.headZ;
          }
          const useR = gp.side >= 0;
          const arm = useR ? p.armR : p.armL;
          const elbow = useR ? p.elbowR : p.elbowL;
          const out = useR ? 1 : -1; // armR 在 +x：正 Z 往外；armL 在 -x：負 Z 往外（2026-12-05 修正：以前方向反了，手會穿過頭）
          const swing = Math.sin(gp.wavePhase);
          const swingElbow = Math.sin(gp.wavePhase - 0.55);
          arm.rotation.x = lerp(-0.92, -2.42, k);
          arm.rotation.z = lerp(0, out * (0.7 + swing * 0.2), k);
          if (elbow) {
            elbow.rotation.x = lerp(-0.35, -0.45, k);
            elbow.rotation.z = lerp(0, out * (0.15 + swingElbow * 0.3), k);
          }
        }
      } else if (state.kind === 'ferris') {
        // 搭摩天輪：坐長椅上，右手開心輕輕朝天空與樂園揮手
        p.legL.rotation.x = -1.32;
        p.legR.rotation.x = -1.32;
        if (p.kneeL && p.kneeR) { p.kneeL.rotation.x = 1.12; p.kneeR.rotation.x = 1.12; }
        p.armL.rotation.x = -0.28;
        p.armR.rotation.x = -2.35 + Math.sin(state.waveT * 4.2) * 0.26;
        p.armR.rotation.z = 0.55; // 往外側舉，不會穿過頭（2026-12-05）
        if (p.elbowL) p.elbowL.rotation.x = -0.2;
        if (p.elbowR) p.elbowR.rotation.x = -0.35;
      } else if (state.kind === 'slide' && state.phase === 'wave') {
        // 站在溜滑梯上面，舉起右手對鏡頭揮手（2026-12-05）
        const w = state.waveT || 0;
        const up = Math.min(1, w / 0.3);
        // 右手在 +x：rotation.z 正的才是往外（負的會往頭那邊擺，手穿過頭）。手一直留在頭的外側左右擺。
        p.armR.rotation.x = lerp(0, -2.5, up);
        p.armR.rotation.z = (0.7 + Math.sin(w * 9) * 0.2) * up;
        if (p.elbowR) {
          p.elbowR.rotation.x = -0.3 * up;
          p.elbowR.rotation.z = (0.15 + Math.sin(w * 9 - 0.55) * 0.3) * up;
        }
      } else if (state.kind === 'slide' && state.phase === 'slide' && state.path) {
        p.armR.rotation.z = 0;
        if (p.elbowR) p.elbowR.rotation.z = 0;
        p.legL.rotation.x = -1.3;
        p.legR.rotation.x = -1.3;
        if (p.kneeL && p.kneeR) { p.kneeL.rotation.x = 0.18; p.kneeR.rotation.x = 0.18; }
        p.armL.rotation.x = -2.45;
        p.armR.rotation.x = -2.45;
        if (p.elbowL && p.elbowR) { p.elbowL.rotation.x = -0.25; p.elbowR.rotation.x = -0.25; }
      } else if (state.kind === 'zipline' && state.phase === 'jump') {
        // 抵達對面高台：馬力歐跳，右手握拳往上舉、左手往下往後、右腳膝蓋縮起來（2026-12-12）
        p.armR.rotation.x = -2.95;
        p.armR.rotation.z = 0.18;
        p.armL.rotation.x = 0.45;
        p.armL.rotation.z = -0.35;
        if (p.elbowL && p.elbowR) {
          p.elbowR.rotation.x = -0.05; p.elbowR.rotation.z = 0;
          p.elbowL.rotation.x = -0.35; p.elbowL.rotation.z = 0;
        }
        p.legR.rotation.x = -1.05;
        p.legL.rotation.x = 0.2;
        if (p.kneeL && p.kneeR) { p.kneeR.rotation.x = 1.25; p.kneeL.rotation.x = 0.15; }
      } else if (state.kind === 'zipline' && state.hang && state.phase === 'wave') {
        // 溜到一半面對鏡頭：左手抓著溜索、右手向螢幕揮手（2026-12-12）
        const w = state.waveT || 0;
        const up = Math.min(1, w / 0.25);
        // 左手抓著左邊的吊環（2026-12-22 吊環在頭的兩邊，身體不用再往旁邊移）
        state.z.turnGrips?.(P().group.rotation.y);
        p.armL.rotation.x = Math.PI;
        p.armL.rotation.z = -zipArmOut();
        p.armR.rotation.x = lerp(Math.PI, -2.5, up);
        p.armR.rotation.z = (0.7 + Math.sin(w * 9) * 0.2) * up;
        if (p.elbowL && p.elbowR) {
          p.elbowL.rotation.x = 0; p.elbowL.rotation.z = 0;
          p.elbowR.rotation.x = -0.3 * up;
          p.elbowR.rotation.z = (0.15 + Math.sin(w * 9 - 0.55) * 0.3) * up;
        }
        p.legL.rotation.x = -0.35;
        p.legR.rotation.x = -0.2;
        if (p.kneeL && p.kneeR) { p.kneeL.rotation.x = 0.35; p.kneeR.rotation.x = 0.25; }
      } else if (state.kind === 'zipline' && state.hang) {
        state.z.turnGrips?.(P().group.rotation.y);
        p.armL.rotation.x = Math.PI;
        p.armR.rotation.x = Math.PI;
        p.armL.rotation.z = -zipArmOut(); // 兩手往外斜，抓住頭兩邊的吊環
        p.armR.rotation.z = zipArmOut();
        if (p.elbowL && p.elbowR) {
          p.elbowL.rotation.x = 0; p.elbowR.rotation.x = 0;
          p.elbowL.rotation.z = 0; p.elbowR.rotation.z = 0;
        }
        p.legL.rotation.x = -0.35;
        p.legR.rotation.x = -0.2;
        if (p.kneeL && p.kneeR) { p.kneeL.rotation.x = 0.35; p.kneeR.rotation.x = 0.25; }
      }
    },
    debug: () => {
      if (!state) return { mode: '' };
      const base = { mode: state.kind, phase: state.phase, status: status.textContent, note: note.textContent, step: state.path ? state.path.i : -1 };
      if (state.kind === 'swing') return { ...base, amp: state.s.amp, angle: swingAngle(state.s), top: state.s.top, best: state.best, ring: ring.visible, cycle: state.s.cycle };
      if (state.kind === 'slide') return { ...base, n: state.n, wait: state.wait || 0, camYaw: state.cam?.yaw ?? null, face: state.info.rect.a || 0 };
      if (state.kind === 'read') return { ...base, cam: state.camView, page: state.s?.page || 0, flip: !!state.s?.flip, hold: state.hold };
      if (state.kind === 'carousel' || state.kind === 'ferris') return { ...base, seatIdx: state.seatIdx, wide: !!state.wide, speed: state.park?.speedMult?.() || 1 };
      if (state.fun) return { ...base, furn: state.fun, act: state.act || '', cam: state.camView, t: state.t, k: state.k ?? state.u };
      if (state.ride) return { ...base, cam: state.camView, sit: state.sit, link: state.z.link.k?.() };
      return { ...base, hang: !!state.hang, len: state.z.len, to: state.z.toName, camYaw: state.cam?.yaw ?? null };
    },
    /** 檢查用：把盪鞦韆轉到後面最高點前 sec 秒（負的是過了） */
    seek(sec) {
      if (state?.kind !== 'swing') return;
      const s = state.s;
      const base = (cycleOf(s.phase) + 1) * Math.PI * 2; // 下一輪
      s.phase = base + (3 * Math.PI) / 2 - (sec / rules.swing.period) * Math.PI * 2;
      s.cycle = cycleOf(s.phase);
    },
  };
}
