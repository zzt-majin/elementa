// world/vending-fx.js
// 喝飲料和飲料的效果（2026-12-05 事件 2）：
//   喝飲料：小公主轉身面對鏡頭（鏡頭繞到她前面）、高舉飲料、喝掉（約 3 秒），喇叭祝賀聲＋放煙火。
//   效果 20 分鐘（從買的那一筆的時間算），畫面上方倒數：
//     草莓：走路快 3 倍（walker.boost）；葡萄：漂浮在空中（比平常高、上下輕飄），想漂過海時女神出來阻止；
//     蘋果：背上長出會拍動的天使翅膀（只有外觀）。
// 規則在 engine/vending.js；這裡只管畫面。哪一瓶在效果中由 world/main.js 從建設本算好傳進來（active()）。
import { drinkPhase, floatLift, formatLeft } from '../engine/vending.js';
import { makeBottle, makeWings, makeFireworks } from './vending3d.js';
import { makeGoddess } from '../avatar/goddess.js';
import { makeSpeech } from './toys3d.js';
import { goddessSpot } from '../avatar/frisbee-play.js';

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
const easeOut = (k) => 1 - (1 - k) * (1 - k);

/**
 * ctx = { scene, root（#hud）, rules（vendingRules）, goddess（toyRules().goddess）, text()（config/text.json 的 vending）,
 *         princess: { walker, model }, area(), sfx, active()（現在的效果或 null）, closeUp(on), flash(text) }
 */
export function createVendingFx(ctx) {
  const { scene, root, rules } = ctx;
  const T = () => ctx.text() || {};
  const fireworks = makeFireworks(scene);

  // ---------- 上方的倒數 ----------
  const timer = document.createElement('div');
  timer.className = 'drink-timer';
  timer.hidden = true;
  timer.setAttribute('role', 'status');
  root.append(timer);
  let shownTimer = '';

  const effectText = (d) => (d.effect === 'fast' ? fill(T().effectFast, { times: d.times }) : d.effect === 'float' ? T().effectFloat : d.effect === 'parade' ? T().effectParade : T().effectWings) || '';

  // ---------- 天使翅膀 ----------
  let wings = null;
  function setWings(on) {
    const back = ctx.princess.model?.parts?.anchors?.back;
    if (on && !wings && back) {
      wings = makeWings(rules.colors, rules.wings.size);
      wings.group.name = 'drink-wings';
      back.add(wings.group);
    } else if (!on && wings) {
      wings.group.parent?.remove(wings.group);
      wings = null;
    }
  }

  // ---------- 喝飲料的動畫 ----------
  let drinking = null; // { drink, t, bottle, hidden: [手上原本拿的東西] }
  function startDrink(drink, onDone = () => {}) {
    if (drinking) return false;
    const hand = ctx.princess.model?.parts?.handR;
    const bottle = makeBottle(drink, 1.6);
    bottle.name = 'drink-bottle';
    const hidden = [];
    if (hand) {
      for (const ch of hand.children) if (ch.visible) { ch.visible = false; hidden.push(ch); } // 手上拿的飛盤、工具先藏起來
      bottle.position.set(0, -0.05, 0.03);
      bottle.rotation.x = Math.PI; // 瓶口朝手指外面（舉高時瓶子是正的）
      hand.add(bottle);
    }
    drinking = { drink, t: 0, bottle, hidden, onDone, pops: 0 };
    ctx.princess.walker.stop();
    ctx.closeUp(true);
    ctx.sfx?.play?.('fanfare', { delay: 0.25 });
    return true;
  }
  function endDrink() {
    const d = drinking;
    if (!d) return;
    drinking = null;
    d.bottle.parent?.remove(d.bottle);
    for (const ch of d.hidden) ch.visible = true;
    ctx.closeUp(false);
    d.onDone();
  }
  function stepDrink(dt) {
    const d = drinking;
    d.t += dt;
    const total = rules.drinkSeconds;
    // 煙火：從 0.4 秒起，一朵一朵在小公主後面的天上開
    const due = Math.min(rules.fireworks, Math.floor(((d.t - 0.4) / Math.max(0.1, total - 0.6)) * rules.fireworks) + 1);
    const w = ctx.princess.walker;
    const cols = Array.isArray(rules.colors.fireworks) && rules.colors.fireworks.length ? rules.colors.fireworks : ['#ffd166'];
    while (d.t >= 0.4 && d.pops < due) {
      const side = d.pops % 2 ? 1 : -1;
      // 鏡頭在小公主前面，煙火開在她後面的天上（畫面裡看得到的高度）
      const back = -3 - Math.random() * 1.5;
      const off = side * (1 + Math.random() * 2);
      const sx = Math.cos(w.heading) * off;
      const sz = -Math.sin(w.heading) * off;
      fireworks.burst(w.x + Math.sin(w.heading) * back + sx, 2.8 + Math.random() * 1.2, w.z + Math.cos(w.heading) * back + sz, cols[d.pops % cols.length]);
      ctx.sfx?.play?.('firework', { delay: 0.05 });
      d.pops += 1;
    }
    if (d.t >= total) endDrink();
  }
  /** 喝的時候的手勢（接在走路動畫和飛盤動作後面） */
  function pose() {
    const d = drinking;
    const p = ctx.princess.model?.parts;
    if (!d || !p) return;
    const ph = drinkPhase(d.t, rules);
    const blend = (obj, prop, val, w) => { if (obj) obj[prop] += (val - obj[prop]) * w; };
    let w = 1;
    let arm = { x: -2.2, z: 0.15, ex: -0.9, ez: 0 };
    let head = 0;
    if (ph.phase === 'raise') { w = easeOut(ph.k); arm = { x: -2.6, z: 0.2, ex: -0.3, ez: 0 }; }
    else if (ph.phase === 'drink') { arm = { x: -1.95, z: 0.38, ex: -1.05, ez: -0.3 }; head = -0.32; } // 手拿到嘴巴前面、抬頭喝
    else if (ph.phase === 'cheer') { arm = { x: -2.95, z: 0.15, ex: -0.1, ez: 0 }; head = -0.12; }
    blend(p.armR?.rotation, 'x', arm.x, w);
    blend(p.armR?.rotation, 'z', arm.z, w);
    blend(p.elbowR?.rotation, 'x', arm.ex, w);
    blend(p.elbowR?.rotation, 'z', arm.ez, w);
    if (ph.phase === 'cheer') { blend(p.armL?.rotation, 'x', -2.6, 1); blend(p.armL?.rotation, 'z', -0.3, 1); }
    if (p.head) p.head.rotation.x += head * w;
    d.bottle.rotation.x = Math.PI - (ph.tilt * Math.PI) / 180; // 喝的時候瓶口轉向嘴巴
  }

  // ---------- 葡萄：想漂過海，女神出來阻止 ----------
  const G = ctx.goddess || {};
  const goddess = makeGoddess(G.colors || {}, G.size || 1.15);
  goddess.group.visible = false;
  goddess.group.traverse((o) => { o.raycast = () => {}; });
  scene.add(goddess.group);
  let speech = null;
  let sea = null; // { t, x, z, face }
  let seaCool = 0;
  function seaWarn(dir) {
    if (sea || seaCool > 0) return false;
    const w = ctx.princess.walker;
    const len = Math.hypot(dir.x, dir.z) || 1;
    const spot = { x: w.x + (dir.x / len) * 1.2, z: w.z + (dir.z / len) * 1.2 };
    const g = goddessSpot(spot, ctx.area(), Math.atan2(dir.x, dir.z), Math.max(1.6, (G.out || 3.2) * 0.75));
    if (!speech) {
      speech = makeSpeech(T().seaGoddess || '', 3.6);
      speech.position.set(0, 3.1, 0);
      goddess.group.add(speech);
    }
    sea = { t: 0, ...g };
    goddess.group.position.set(g.x, -2.6, g.z);
    goddess.group.rotation.y = g.face;
    goddess.group.visible = true;
    seaCool = rules.sea.cooldown + rules.sea.talkSeconds;
    ctx.flash?.(T().seaGoddess || '');
    return true;
  }
  function stepSea(dt) {
    seaCool = Math.max(0, seaCool - dt);
    if (!sea) return;
    sea.t += dt;
    const rise = G.riseSeconds || 0.6;
    const sink = G.sinkSeconds || 0.6;
    const talk = rules.sea.talkSeconds;
    let k = 1;
    if (sea.t < rise) k = easeOut(sea.t / rise);
    else if (sea.t > rise + talk) k = 1 - Math.min(1, (sea.t - rise - talk) / sink);
    goddess.group.position.y = -2.6 * (1 - k) * (G.size || 1.15);
    goddess.animate(dt);
    if (speech) speech.visible = sea.t > rise * 0.7 && sea.t < rise + talk;
    if (sea.t > rise + talk + sink) { sea = null; goddess.group.visible = false; }
  }

  // ---------- 每一格 ----------
  let lastCode = '';
  let lastName = null;
  let floatStart = -Infinity;
  let clock = 0;
  let lift = 0;
  return {
    /** 開始喝：drink 是 vending.drinks 的一種；onDone 喝完時呼叫 */
    drink: startDrink,
    drinking: () => !!drinking,
    /** 換小孩、進遊戲世界：喝到一半直接結束 */
    abort() { if (drinking) endDrink(); fireworks.clear(); if (sea) { sea = null; goddess.group.visible = false; } },
    /** 換小孩：不跳「效果結束了」 */
    reset() { lastCode = ''; lastName = null; floatStart = -Infinity; },
    /** 現在漂浮嗎（main.js 用來不留腳印） */
    floating: () => lift > 0.01,
    /** 葡萄效果時，想往海上走（main.js 判斷好再叫） */
    seaWarn,
    pose,
    /**
     * 每一格：playing 是玩遊樂設施中（那時不漂浮）。回傳這一格小公主要往上多少（漂浮）
     */
    update(dt, { playing = false } = {}) {
      clock += dt;
      if (drinking) stepDrink(dt);
      fireworks.update(dt);
      stepSea(dt);
      const a = drinking ? null : ctx.active();
      const code = a?.code || '';
      if (code !== lastCode) {
        if (!code && lastName && !drinking) ctx.flash?.(fill(T().ended, lastName));
        if (code === 'g' || (code && a.drink.effect === 'float')) floatStart = clock;
        lastCode = code;
        lastName = a ? { icon: a.drink.icon, name: a.drink.name } : null;
      }
      // 草莓：走路快幾倍
      ctx.princess.walker.boost = a?.drink.effect === 'fast' ? a.drink.times : 1;
      // 蘋果：翅膀
      setWings(a?.drink.effect === 'wings');
      if (wings) wings.flap(clock, rules.wings.flap);
      // 葡萄：漂浮
      lift = a?.drink.effect === 'float' && !playing ? floatLift(clock, rules, floatStart) : 0;
      // 上方倒數
      const label = a ? fill(T().timer, { icon: a.drink.icon, effect: effectText(a.drink), left: formatLeft(a.left) }) : '';
      if (label !== shownTimer) {
        shownTimer = label;
        timer.textContent = label;
        timer.hidden = !label;
        timer.dataset.effect = a?.drink.effect || '';
      }
      return lift;
    },
    debug: () => ({ drinking: drinking ? { code: drinking.drink.code, t: drinking.t, phase: drinkPhase(drinking.t, rules).phase } : null, timer: shownTimer, wings: !!wings, lift, fireworks: fireworks.count, sea: !!sea, seaCool, boost: ctx.princess.walker.boost }),
  };
}
