// world/santa.js
// 會發禮物的聖誕老人的畫面（2026-12-24 家長看過示意圖 ok，docs/聖誕老人.md）：
//   天上繞 8 字、登入時正對鏡頭打招呼（含「怎樣算熟練？」）、發 10 個禮物、走過去打開、抬頭看天空的鏡頭、上面的小標籤。
// 什麼時候在、發幾個、開到什麼都在 engine/santa.js；模型在 world/santa3d.js；數字在 config/santa.json。
import * as THREE from 'three';
import { flyAt, dropTimes, keepOut } from '../engine/santa.js';
import { makeTeam, giftModel } from './santa3d.js';
import { makeLambTeam } from './lamb3d.js'; // 羊年小天使（2026-12-27）

const fill = (s, v) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
/** 誰來發禮物 → 模型、叫聲、打招呼時放大幾倍；沒寫的照聖誕老人 */
const GUESTS = { santa: { make: makeTeam, sound: 'hoho', hello: 1 }, lamb: { make: makeLambTeam, sound: 'baa', hello: 1.35 } };
const guestOf = (who) => GUESTS[who] || GUESTS.santa;
const PAPER = ['#e8515f', '#fff3c4'];

/**
 * h：{ scene, camera, root, rules, text(who), ruleVals, center()（繞哪座島）, tower()（{ base, h }）, ground(p)（那裡多高）, onOpen(gift) → { n, what, last }, sfx(name, { delay }) → 幾秒 }
 */
export function createSanta(h) {
  const R = h.rules;
  const group = new THREE.Group();
  group.name = 'santa-world';
  h.scene.add(group);
  let team = null; // 要用才做：現在畫面上的那一個
  let who = 'santa'; // 誰在發禮物
  const teams = new Map();
  let here = false; // 現在是活動時間
  let hidden = false; // 遊戲世界、小木屋房間裡
  let hello = null; // 正在打招呼：{ c }
  let drop = null; // 正在發：{ list, t, done }
  let lookLeft = 0;
  let lookK = 0;
  let backEl = null; // 打招呼、「如何得到禮物」的卡片；被別的畫面收掉時要知道（2026-12-26）
  let asking = false; // 看聖誕老人的時候，打開「如何得到禮物」
  let stay = 0; // 禮物都放出來以後，聖誕老人再飛一下
  const c = { x: 0, z: 0, set: false };
  const gifts = new Map(); // key → { key, gift, x, y, z, m, ring, falling, t }
  const side = { x: 0, z: 1 }; // 看聖誕老人的鏡頭在雪橇的哪一邊（慢慢轉）
  const v3 = new THREE.Vector3();
  const q1 = new THREE.Quaternion();
  const ringGeo = new THREE.CylinderGeometry(0.75, 0.75, 5, 20, 1, true);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#fff0a0', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });

  // 金色星光：跟在雪橇後面，一次畫完
  const N = 60;
  const stars = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: '#fff0a8' }), N);
  stars.frustumCulled = false;
  stars.name = 'santa-stars';
  stars.raycast = () => {};
  group.add(stars);
  const bits = Array.from({ length: N }, () => ({ t: 9, x: 0, y: -99, z: 0 }));
  let nextBit = 0;
  let owe = 0;
  const m4 = new THREE.Matrix4();

  /** 「Ho Ho Ho～」（world/sfx.js 的 hoho，2026-12-25 家長要的）：打招呼、發禮物、按「看聖誕老人」時笑；正在笑就不疊在一起 */
  let laughEnd = 0;
  function laugh(delay = 0) {
    const now = performance.now() / 1000;
    if (now + delay < laughEnd) return;
    const sec = h.sfx(guestOf(who).sound, { delay });
    if (sec > 0) laughEnd = now + delay + sec;
  }

  // ---------- 上面的小標籤 ----------
  const bar = el('div', 'santa-bar');
  bar.hidden = true;
  const lookBtn = el('button', 'santa-look');
  lookBtn.type = 'button';
  lookBtn.addEventListener('click', () => { lookLeft = lookLeft > 0 ? 0 : R.look.button; if (lookLeft > 0) laugh(0.4); lookBtn.blur(); });
  const left = el('div', 'santa-left');
  const leftN = el('span', '');
  const arrow = el('span', 'santa-arrow', '➤');
  const far = el('span', '');
  left.append(leftN, arrow, far);
  const askBtn = el('button', 'santa-look santa-ask'); // 看聖誕老人的時候才有（2026-12-24 家長要的）
  askBtn.type = 'button';
  askBtn.addEventListener('click', () => { askBtn.blur(); ask(); });
  bar.append(lookBtn, askBtn, left);
  const banner = el('div', 'santa-banner');
  banner.setAttribute('role', 'status');
  banner.hidden = true;
  const got = el('div', 'santa-got');
  got.setAttribute('role', 'status');
  got.hidden = true;
  h.root.append(bar, banner, got);
  let gotT = 0;

  function ensure() {
    if (!teams.has(who)) {
      const made = guestOf(who).make();
      made.group.scale.setScalar(R.fly.scale);
      group.add(made.group);
      teams.set(who, made);
    }
    const now = teams.get(who);
    if (team !== now) { if (team) team.group.visible = false; team = now; }
    return team;
  }

  /** 地上（或正在掉）的一個禮物 */
  function put(g, falling, wait = 0) {
    if (gifts.has(g.key)) return;
    const col = R.colors[g.i % (R.colors.length || 1)] || PAPER;
    const m = giftModel(col[0], col[1]);
    const y = h.ground(g.at);
    m.group.rotation.y = (g.i * 1.7) % 6.28;
    m.group.scale.setScalar(0.95);
    m.chute.visible = falling;
    m.group.visible = !falling;
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.raycast = () => {};
    ring.renderOrder = 2;
    ring.position.set(g.at.x, y + 2.5, g.at.z);
    ring.visible = !falling;
    m.group.position.set(g.at.x, y + (falling ? R.gift.fallFrom : 0), g.at.z);
    group.add(m.group, ring);
    gifts.set(g.key, { g, x: g.at.x, z: g.at.z, y, m, ring, falling, wait });
  }
  function take(key) {
    const o = gifts.get(key);
    if (!o) return;
    group.remove(o.m.group, o.ring);
    gifts.delete(key);
  }

  /** 每次要顯示哪些禮物（換小孩、同步回來、打開以後都叫這個）；正在發的那幾個不動 */
  function sync(list) {
    const want = new Set(list.map((g) => g.key));
    for (const k of [...gifts.keys()]) if (!want.has(k)) take(k);
    for (const g of list) if (!gifts.has(g.key)) put(g, false);
  }

  /** 發禮物：上面跳「聖誕老人發禮物囉！」，5～10 秒內一個一個從高空飄下來 */
  function start(list, by = who) {
    if (drop || !list.length) return false;
    who = by || who;
    const times = dropTimes(list.length, R);
    list.forEach((g, i) => put(g, true, times[i]));
    drop = { end: times[times.length - 1] + 1.5, t: 0 };
    lookLeft = R.look.drop;
    banner.textContent = words().banner;
    banner.hidden = false;
    h.sfx('fanfare');
    laugh(1.8); // 喇叭吹完再笑
    return true;
  }

  /** 現在這一位的文字；{who} 換成名字 */
  function words() {
    const T = h.text(who);
    return { ...T, banner: fill(T.banner, { who: T.who }) };
  }
  /** 說明卡「如何得到禮物」的每一頁：寫哪一種題目、什麼時候寫 → 熟練、精通怎樣算、發幾個 → 怎麼知道成功、發幾次 */
  function howPages(T) {
    const say = (s) => fill(s, { ...h.ruleVals, who: T.who, when: T.when });
    const cards = (T.howCards || []).map((k) => {
      const box = el('section', 'santa-gain');
      const head = el('div', 'santa-gain-head');
      head.append(el('b', '', say(k.title)), ...(k.gift ? [el('span', 'santa-gain-gift', say(k.gift))] : []));
      const ul = el('ul', '');
      ul.append(...(k.lines || []).map((s) => el('li', '', say(s))));
      box.append(head, ul);
      return box;
    });
    const pages = (T.howPages || [cards.length]).map((n) => cards.splice(0, n));
    pages[pages.length - 1].push(...cards, ...(T.howNotes || []).map((s) => el('p', 'santa-gain-note', say(s))));
    return pages;
  }
  /** 翻頁看說明：大按鈕「上一頁」「下一頁」，最後一頁才是「我懂了」（2026-12-24 家長要的） */
  function showHow(c, done) {
    const T = words();
    const pages = howPages(T);
    const go = (i) => {
      const last = i === pages.length - 1;
      c.page(T.howTitle || '', [...(pages.length > 1 ? [el('p', 'santa-page', fill(T.howPage, { i: i + 1, all: pages.length }))] : []), ...pages[i]], [
        ...(i ? [c.btn('btn santa-turn prev', T.howPrev || '', () => go(i - 1))] : []),
        last ? c.btn('btn intro-ok', T.howOk || '', done) : c.btn('btn santa-turn', T.howNext || '', () => go(i + 1)),
      ]);
    };
    go(0);
  }

  /** 卡片：page(標題, 內容, 按鈕) 換一頁 */
  function card(cls) {
    const back = el('div', 'intro-back santa-back' + cls);
    const box = el('section', 'intro santa-card');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    back.append(box);
    const btn = (c, txt, fn) => { const b = el('button', c, txt); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const page = (title, nodes, btns) => {
      box.setAttribute('aria-label', title);
      const row = el('div', 'notice-actions');
      row.append(...btns);
      box.replaceChildren(el('h2', '', title), ...nodes, row);
      box.scrollTop = 0;
      setTimeout(() => btns[btns.length - 1].focus({ preventScroll: true }), 50);
    };
    return { back, btn, page };
  }

  /** 看聖誕老人的時候按「如何得到禮物」：看完回到剛才的鏡頭 */
  function ask() {
    if (asking || hello) return;
    asking = true;
    const c = card(' reading');
    showHow(c, () => { c.back.remove(); asking = false; });
    h.root.append(c.back);
    backEl = c.back;
  }

  /** 登入時正對鏡頭打招呼 */
  function greet(onDone) {
    if (hello) return;
    ensure();
    hello = { t: 0 };
    lookLeft = 0;
    laugh(0.7); // 雪橇飛到面前的時候
    document.body.classList.add('santa-hello');
    const T = words();
    const { back, btn, page } = card('');
    const close = () => { back.remove(); document.body.classList.remove('santa-hello'); hello = null; team.setPose('fly'); onDone?.(); };
    const rules = () => {
      back.classList.add('reading');
      showHow({ btn, page }, close);
    };
    page(T.helloTitle || '', [el('p', 'intro-lead', fill(T.helloBody, h.ruleVals))], [btn('btn ghost santa-how', T.how || '', rules), btn('btn intro-ok', T.ok || '', close)]);
    h.root.append(back);
    backEl = back;
  }

  function sparkle(dt, p) {
    owe += p ? dt * 22 : 0;
    while (owe >= 1) {
      owe -= 1;
      const b = bits[nextBit];
      nextBit = (nextBit + 1) % N;
      Object.assign(b, { t: 0, x: p.x + (Math.random() - 0.5) * 3, y: p.y + 0.8 + (Math.random() - 0.5) * 2, z: p.z + (Math.random() - 0.5) * 3 });
    }
    let any = false;
    bits.forEach((b, i) => {
      b.t += dt;
      const s = b.t < 2.4 ? 1 - b.t / 2.4 : 0;
      if (s) any = true;
      m4.makeScale(s, s, s).setPosition(b.x, b.y - b.t * 0.6, b.z);
      stars.setMatrixAt(i, m4);
    });
    stars.visible = any;
    stars.instanceMatrix.needsUpdate = true;
  }

  function pose(dt, t) {
    const at = h.center();
    if (!c.set) { Object.assign(c, at, { set: true }); } else { const k = 1 - Math.exp(-0.5 * dt); c.x += (at.x - c.x) * k; c.z += (at.z - c.z) * k; } // 小公主到別的島，慢慢飛過去
    const g = team.group;
    team.legs.forEach((l) => { l.rotation.x = l.userData.base + Math.sin(t * (hello ? 3 : 9) + l.userData.phase) * (hello ? 0.12 : 0.42); });
    if (team.wave) team.wave.rotation.z = -2.35 + Math.sin(t * 5) * 0.28;
    if (team.nod) team.nod.rotation.z = Math.sin(t * 1.7) * 0.05;
    (team.wings || []).forEach((w) => { w.rotation.y = w.userData.base + w.userData.s * (0.15 + Math.sin(t * (hello ? 4 : 7)) * 0.32); }); // 拍翅膀
    if (hello) {
      hello.t += dt;
      const near = Math.max(0, 1 - hello.t / 1.6);
      team.setPose('hello');
      g.scale.setScalar(guestOf(who).hello);
      g.position.set(at.x, 13.5 + near * near * 7 + Math.sin(t * 1.4) * 0.12, at.z + 34 - near * near * 16);
      g.rotation.set(0, 0.1 + Math.sin(t * 0.8) * 0.04, 0);
      return null;
    }
    const o = { R, ...h.tower() };
    const p = flyAt(t, o);
    const n = flyAt(t + 0.12, o);
    g.scale.setScalar(R.fly.scale);
    g.position.set(c.x + p.x, p.y, c.z + p.z);
    g.rotation.order = 'YXZ';
    g.rotation.set(-Math.atan2(n.y - p.y, Math.hypot(n.x - p.x, n.z - p.z)) * 0.6, Math.atan2(n.x - p.x, n.z - p.z), 0);
    return g.position;
  }

  /** 一格。me 是小公主的位置；free 是可以撿禮物（在走路、沒有打開別的畫面） */
  function update(dt, t, me, free) {
    group.visible = !hidden;
    if ((hello || asking) && !backEl?.isConnected) { // 卡片被別的畫面收掉：不要一直停在打招呼
      if (hello) { document.body.classList.remove('santa-hello'); hello = null; team?.setPose('fly'); }
      asking = false;
    }
    if (stay > 0) stay -= dt;
    const show = !hidden && (here || !!hello || !!drop || stay > 0);
    if (show) ensure();
    if (team) team.group.visible = show;
    const p = show ? pose(dt, t) : null;
    if (team?.turn && show) { // 小天使：看牠的時候，轉過來面對鏡頭
      const g = team.group;
      const want = !hello && lookK > 0.02 ? Math.atan2(h.camera.position.x - g.position.x, h.camera.position.z - g.position.z) - g.rotation.y : 0;
      const d = want - team.turn.rotation.y;
      team.turn.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-5 * dt));
    }
    sparkle(dt, p);
    if (drop) {
      drop.t += dt;
      if (drop.t > drop.end) { drop = null; stay = 12; banner.hidden = true; }
    }
    let opened = false; // 一格只開一個，兩張特殊服裝卡片才不會疊在一起
    for (const o of [...gifts.values()]) {
      if (o.falling) {
        if (o.wait > 0) { o.wait -= dt; if (o.wait > 0) continue; o.m.group.visible = true; }
        const y = Math.max(o.y, o.m.group.position.y - R.gift.fallSpeed * dt);
        o.m.group.position.y = y;
        o.m.group.visible = o.m.group.position.distanceTo(h.camera.position) > 4 || y <= o.y; // 鏡頭飛回來時不要穿過禮物
        o.m.group.rotation.z = Math.sin(t * 2 + o.g.i) * 0.12 * Math.min(1, (y - o.y) / 3);
        if (y <= o.y) { o.falling = false; o.m.chute.visible = false; o.m.group.rotation.z = 0; o.ring.visible = true; }
        if (y - o.y > R.gift.catch) continue; // 快到地上時小公主站在下面：直接接住，不會穿過她
      }
      if (opened || !free || hidden || Math.hypot(me.x - o.x, me.z - o.z) > R.gift.touch) continue;
      const r = h.onOpen(o.g);
      if (!r) continue;
      opened = true;
      take(o.g.key);
      h.sfx('card');
      if (!r.say) continue; // 開到特殊服裝：跳大卡片（world/main.js）
      got.textContent = '🎁 ' + r.say;
      got.hidden = false;
      gotT = 2.6;
    }
    if (gotT > 0) { gotT -= dt; if (gotT <= 0) got.hidden = true; }
    // 小標籤：最近的禮物在哪個方向、幾公尺
    const T = words();
    const canLook = here && !hidden && !hello;
    const n = gifts.size;
    bar.hidden = hidden || !!hello || asking || !!drop || !free || (!canLook && !n);
    if (!bar.hidden) {
      lookBtn.hidden = !canLook;
      if (lookBtn.textContent !== T.look) lookBtn.textContent = T.look || '';
      askBtn.hidden = !canLook || lookLeft <= 0;
      if (askBtn.textContent !== T.how) askBtn.textContent = T.how || '';
      left.hidden = !n;
      if (n) {
        let best = null; let bd = Infinity;
        for (const o of gifts.values()) { const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < bd) { bd = d; best = o; } }
        const a = fill(T.left, { n }); const b = fill(T.far, { d: Math.max(1, Math.round(bd)) });
        if (leftN.textContent !== a) leftN.textContent = a;
        if (far.textContent !== b) far.textContent = b;
        h.camera.getWorldDirection(v3);
        const turn = Math.atan2(best.x - me.x, best.z - me.z) - Math.atan2(v3.x, v3.z);
        arrow.style.transform = 'rotate(' + Math.round((-turn * 180) / Math.PI - 90) + 'deg)';
      }
    }
  }

  /** 禮物是實心的：小公主太靠近時，回傳要站到哪裡（2026-12-26 家長回報會穿過去）；沒有碰到回傳 null */
  function push(me) {
    if (hidden) return null;
    return keepOut(me, [...gifts.values()].filter((o) => !o.falling), R.gift.body);
  }

  /** 鏡頭：打招呼時正對聖誕老人；看聖誕老人時飛到雪橇旁邊看。在 rig.update 之後叫 */
  function camera(dt, moving) {
    const cam = h.camera;
    if (hello) {
      const at = h.center();
      const wide = Math.max(1, 1.1 / (cam.aspect || 1));
      cam.position.set(at.x + 0.5, 16 + wide * 0.4, at.z + 34 + 9 * wide);
      cam.lookAt(at.x + 0.35, 14.1 - wide * 0.25, at.z + 34);
      lookK = 0;
      return;
    }
    if (lookLeft > 0) lookLeft = moving || hidden || !team?.group.visible ? 0 : lookLeft - (asking ? 0 : dt); // 看說明卡的時候先停住
    lookK += ((lookLeft > 0 ? 1 : 0) - lookK) * (1 - Math.exp(-3.5 * dt));
    if (lookK < 0.01) { lookK = 0; return; }
    if (!team) return;
    // 飛到雪橇外側、稍微前面一點看：看得到聖誕老人，後面是島和正在飄下來的禮物
    const s = team.group.position;
    const far = 20 * Math.max(1, 1.15 / (cam.aspect || 1));
    let ox = s.x - c.x; let oz = s.z - c.z;
    const len = Math.hypot(ox, oz);
    if (len > 3) { ox /= len; oz /= len; side.x += (ox - side.x) * Math.min(1, dt * 1.5); side.z += (oz - side.z) * Math.min(1, dt * 1.5); }
    const sl = Math.hypot(side.x, side.z) || 1;
    const ry = team.group.rotation.y;
    v3.set(s.x + (side.x / sl) * far + Math.sin(ry) * far * 0.45, s.y + 5.5, s.z + (side.z / sl) * far + Math.cos(ry) * far * 0.45);
    q1.copy(cam.quaternion);
    const p = cam.position.clone().lerp(v3, lookK);
    cam.position.copy(p);
    cam.lookAt(s.x + Math.sin(ry) * 2.5, s.y + 1.5, s.z + Math.cos(ry) * 2.5);
    const q2 = cam.quaternion.clone();
    cam.quaternion.copy(q1).slerp(q2, lookK);
  }

  return {
    sync, start, greet, update, camera, push,
    /** 現在誰在發禮物（engine/santa.js 的 santaWho），沒有人是 '' */
    setHere(v) { here = !!v; if (v && !drop && !hello) who = v; },
    setHidden(v) { hidden = !!v; group.visible = !hidden; },
    busy: () => !!drop,
    greeting: () => !!hello || asking,
    looking: () => lookLeft > 0,
    debug: () => ({ who, here, hidden, hello: !!hello, drop: !!drop, look: lookLeft, team: team ? team.group.position.toArray() : null, gifts: [...gifts.values()].map((o) => ({ key: o.g.key, x: o.x, z: o.z, y: o.m.group.position.y, falling: o.falling, chute: o.m.chute.visible })) }),
  };
}
