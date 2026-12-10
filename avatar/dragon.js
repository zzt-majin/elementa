// avatar/dragon.js
// 黑龍的 3D 模型（2026-12-10 家長看過示意圖；Claude 原創造型，不照任何電影角色）：
//   深紫黑色身體、淡紫色肚皮、金色彎角兩支、琥珀色眼睛、背上一排小尖刺、尾巴尖端一顆金色星星、
//   蝙蝠型翅膀（翅膀裡有淡紫色的骨線）。全部用圓球、膠囊、圓錐和自己畫的翅膀膜組成，沒有外部素材。
// 顏色從 config/pets.json 讀（colors 和 palettes.dragon）：body 身體、light 肚皮和翅膀骨線、dark 角和星星、eye 眼睛。
// 大小：size 1 大約和一隻土狗一樣長（約 1.3），黑龍的 size 是 5.4（土狗的 6 倍）。腳底在 y = 0、臉朝 +z。
// 回傳 { group, animate(dt, speed, hungry, mods), hop()（吼：抬頭張嘴）, setFlight(lift) }，和貓狗一樣給 world/main.js 管。
import * as THREE from 'three';

const TAU = Math.PI * 2;
const INK = '#1a1420';

/** #rrggbb 乘上 k 變深（k < 1）或變淺（k > 1） */
function shade(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}
function capsuleGeo(r, len, a = 8, b = 14) {
  return typeof THREE.CapsuleGeometry === 'function' ? new THREE.CapsuleGeometry(r, len, a, b) : new THREE.CylinderGeometry(r, r, len + r * 2, b);
}
const lerp = (a, b, k) => a + (b - a) * k;

export function makeDragon(breed, scale = 1) {
  const c = breed?.colors || {};
  const BODY = c.body || '#2e2440';
  const LIGHT = c.light || '#b9a3e3';
  const GOLD = c.dark || '#e8b84a';
  const EYE = c.eye || '#f2a93b';
  const mats = new Map();
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...extra }));
    return mats.get(key);
  };
  const mesh = (geo, color, x = 0, y = 0, z = 0, extra) => {
    const o = new THREE.Mesh(geo, mat(color, extra));
    o.position.set(x, y, z);
    o.castShadow = true;
    return o;
  };
  const ball = (r, color, x, y, z, extra) => mesh(new THREE.SphereGeometry(r, 16, 12), color, x, y, z, extra);

  const group = new THREE.Group();
  group.name = 'pet';
  const body = new THREE.Group(); // 整隻（縮放、跳、飛起來的高度由 world/main.js 管 group）
  group.add(body);
  const s = (breed?.size || 1) * scale;
  body.scale.setScalar(s);

  // ---- 身體 ----
  const torso = new THREE.Group();
  torso.position.y = 0.4;
  body.add(torso);
  const trunk = mesh(capsuleGeo(0.17, 0.4), BODY);
  trunk.rotation.x = Math.PI / 2;
  trunk.scale.set(1, 1, 0.95);
  torso.add(trunk);
  const belly = ball(0.15, LIGHT, 0, -0.06, 0.02);
  belly.scale.set(0.95, 0.7, 1.75);
  torso.add(belly);
  // 背上一排小尖刺
  for (let i = 0; i < 5; i++) {
    const sp = mesh(new THREE.ConeGeometry(0.035, 0.09, 8), shade(BODY, 1.6), 0, 0.17 - Math.abs(i - 1.5) * 0.004, 0.2 - i * 0.1);
    sp.rotation.x = -0.35;
    torso.add(sp);
  }

  // ---- 脖子和頭 ----
  const neck = new THREE.Group();
  neck.position.set(0, 0.08, 0.27);
  torso.add(neck);
  const neckMesh = mesh(capsuleGeo(0.095, 0.16), BODY, 0, 0.1, 0.04);
  neckMesh.rotation.x = 0.55;
  neck.add(neckMesh);
  const neckSpike = mesh(new THREE.ConeGeometry(0.03, 0.08, 8), shade(BODY, 1.6), 0, 0.2, -0.03);
  neckSpike.rotation.x = -0.5;
  neck.add(neckSpike);
  const head = new THREE.Group();
  head.position.set(0, 0.24, 0.12);
  neck.add(head);
  const skull = ball(0.13, BODY, 0, 0, 0);
  skull.scale.set(1, 0.9, 1.05);
  head.add(skull);
  const snout = ball(0.095, BODY, 0, -0.035, 0.12);
  snout.scale.set(1, 0.75, 1.1);
  head.add(snout);
  head.add(ball(0.013, INK, 0.035, -0.005, 0.215), ball(0.013, INK, -0.035, -0.005, 0.215)); // 鼻孔
  // 下巴（吼的時候張開）
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.06, 0.04);
  head.add(jaw);
  const jawMesh = ball(0.075, LIGHT, 0, -0.012, 0.09);
  jawMesh.scale.set(1, 0.45, 1.2);
  jaw.add(jawMesh);
  const mouthIn = ball(0.06, '#7a2a4a', 0, 0.004, 0.08);
  mouthIn.scale.set(0.95, 0.3, 1.15);
  jaw.add(mouthIn);
  // 琥珀色大眼睛（直的瞳孔、白色眼神光）
  const eyes = [];
  for (const sx of [1, -1]) {
    const e = new THREE.Group();
    e.position.set(sx * 0.075, 0.035, 0.085);
    e.rotation.y = sx * 0.45;
    e.add(ball(0.045, EYE, 0, 0, 0, { roughness: 0.3 }));
    const pupil = ball(0.024, INK, 0, 0, 0.03);
    pupil.scale.set(0.45, 1.15, 0.6);
    e.add(pupil);
    e.add(ball(0.011, '#ffffff', 0.014, 0.018, 0.04, { roughness: 0.2 }));
    head.add(e);
    eyes.push(e);
    // 金色彎角：兩節，往後彎
    const horn = new THREE.Group();
    horn.position.set(sx * 0.07, 0.1, -0.04);
    horn.rotation.set(-0.9, 0, sx * -0.25);
    const h1 = mesh(new THREE.ConeGeometry(0.03, 0.12, 10), GOLD, 0, 0.06, 0, { roughness: 0.35, metalness: 0.3 });
    horn.add(h1);
    const h2 = mesh(new THREE.ConeGeometry(0.019, 0.08, 10), GOLD, 0, 0.13, -0.012, { roughness: 0.35, metalness: 0.3 });
    h2.rotation.x = -0.5;
    horn.add(h2);
    head.add(horn);
    // 小耳鰭
    const fin = mesh(new THREE.ConeGeometry(0.03, 0.08, 6), LIGHT, sx * 0.12, 0.03, -0.05);
    fin.rotation.set(-1.2, 0, sx * -1.1);
    fin.scale.set(1, 1, 0.4);
    head.add(fin);
  }

  // ---- 四隻腳 ----
  const legs = [];
  for (const [x, z, front] of [[0.12, 0.17, 1], [-0.12, 0.17, 1], [0.12, -0.16, 0], [-0.12, -0.16, 0]]) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.08, z);
    torso.add(hip);
    hip.add(mesh(capsuleGeo(front ? 0.055 : 0.065, 0.16), BODY, 0, -0.12, 0));
    const foot = ball(0.06, BODY, 0, -0.29, 0.03);
    foot.scale.set(1, 0.6, 1.3);
    hip.add(foot);
    for (const cx of [-0.025, 0, 0.025]) hip.add(ball(0.013, '#f6eedd', cx, -0.3, 0.105)); // 小爪子
    legs.push({ hip, front, side: x > 0 ? 1 : -1 });
  }

  // ---- 尾巴（一節一節，尖端金色星星）----
  const tail = [];
  let parent = torso;
  let tz = -0.28;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.02 : 0, tz);
    parent.add(seg);
    const r = 0.1 * (1 - i * 0.13);
    const m = mesh(capsuleGeo(r, 0.06), BODY, 0, 0, -0.06);
    m.rotation.x = Math.PI / 2;
    seg.add(m);
    if (i < 4) {
      const sp = mesh(new THREE.ConeGeometry(0.022 * (1 - i * 0.15), 0.06, 6), shade(BODY, 1.6), 0, r, -0.06);
      sp.rotation.x = -0.5;
      seg.add(sp);
    }
    tail.push(seg);
    parent = seg;
    tz = -0.12;
  }
  const star = new THREE.Group();
  star.position.set(0, 0, -0.1);
  parent.add(star);
  star.add(ball(0.04, GOLD, 0, 0, 0, { roughness: 0.3, metalness: 0.35, emissive: GOLD, emissiveIntensity: 0.25 }));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    const pt = mesh(new THREE.ConeGeometry(0.03, 0.08, 4), GOLD, Math.sin(a) * 0.055, Math.cos(a) * 0.055, 0, { roughness: 0.3, metalness: 0.35, emissive: GOLD, emissiveIntensity: 0.25 });
    pt.rotation.z = -a;
    pt.scale.set(1, 1, 0.45);
    star.add(pt);
  }

  // ---- 蝙蝠型翅膀（左右各一，右邊照左邊鏡射）----
  const wings = [];
  const side = (typeof THREE.DoubleSide !== 'undefined') ? THREE.DoubleSide : 2;
  for (const sx of [1, -1]) {
    const mirror = new THREE.Group();
    mirror.scale.x = sx;
    mirror.position.set(0, 0.12, 0.08);
    torso.add(mirror);
    const pivot = new THREE.Group(); // 肩膀：y 往後收、z 往上拍
    pivot.position.x = 0.12;
    mirror.add(pivot);
    const spread = new THREE.Group(); // 收起來時 x 縮短
    pivot.add(spread);
    // 上臂骨（身體色）
    const arm = mesh(capsuleGeo(0.025, 0.5), BODY, 0.27, 0.01, 0);
    arm.rotation.z = Math.PI / 2;
    spread.add(arm);
    spread.add(ball(0.035, GOLD, 0.53, 0.01, 0, { roughness: 0.35, metalness: 0.3 })); // 翅膀前端的小金爪
    // 翅膀膜：自己畫的扇形，後緣有三個弧
    if (typeof THREE.Shape === 'function') {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.lineTo(0.55, 0);
      sh.quadraticCurveTo(0.5, 0.2, 0.52, 0.42);
      sh.quadraticCurveTo(0.4, 0.3, 0.33, 0.42);
      sh.quadraticCurveTo(0.24, 0.28, 0.16, 0.36);
      sh.quadraticCurveTo(0.08, 0.2, 0, 0.22);
      sh.lineTo(0, 0);
      const memb = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10), mat(shade(BODY, 1.25), { side, transparent: true, opacity: 0.95 }));
      memb.rotation.x = -Math.PI / 2; // 平放：往 +x 是翅膀尖、往 -z 是後面
      memb.castShadow = true;
      spread.add(memb);
    }
    // 翅膀裡的淡紫色骨線
    for (const [ex, ez] of [[0.52, 0.42], [0.33, 0.42], [0.16, 0.36]]) {
      const len = Math.hypot(ex - 0.53, ez);
      const bone = mesh(capsuleGeo(0.009, len), LIGHT, (ex + 0.53) / 2, 0.012, -ez / 2);
      // 骨線要躺平：膠囊本來直立，先轉成往 +z（x 轉 90 度），再轉向骨線末端（y）
      bone.rotation.order = 'YXZ';
      bone.rotation.set(Math.PI / 2, Math.atan2(ex - 0.53, -ez), 0);
      spread.add(bone);
    }
    wings.push({ pivot, spread, sx });
  }

  // ---- 動畫狀態 ----
  let t = Math.random() * 10;
  let walkPhase = 0;
  let wagPhase = 0;
  let flapPhase = 0;
  let lie = 0; // 0 站著、1 趴著（肚子餓）
  let fly = 0; // 0 地上、1 在天上
  let flightLift = 0;
  let roarT = 0;
  let open = 0;
  let fold = 1;

  return {
    group,
    /** 吼：抬頭、張嘴（點牠、自己吼、搖鈴繞圈時） */
    hop() { roarT = 1.4; },
    /** world/main.js 每一格告訴牠飛多高（0 在地上，1 在最高的地方）；有值就是在飛 */
    setFlight(lift) { flightLift = lift == null ? 0 : Math.max(0, Math.min(1, lift)); fly = lift == null ? 0 : 1; },
    animate(dt, speed = 0, hungry = false, mods = null) {
      const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
      t += step;
      const k = Math.min(1, step * 4);
      lie = lerp(lie, hungry && !fly ? 1 : 0, Math.min(1, step * 2.5));
      roarT = Math.max(0, roarT - step);
      const flapMod = mods?.flap || 0;
      const roar = roarT > 0 ? Math.sin(Math.min(1, (1.4 - roarT) / 0.25) * Math.PI / 2) * Math.min(1, roarT / 0.3) : 0;
      open = lerp(open, Math.max(roar, mods?.yawn || 0), Math.min(1, step * 10));

      // 走路：腳前後擺、身體微微上下
      const moving = !fly && !hungry && speed > 0.2;
      walkPhase += step * (moving ? 6.5 : 0);
      const sw = moving ? 0.5 : 0;
      for (const L of legs) {
        const ph = walkPhase + (L.front ? 0 : Math.PI) + (L.side > 0 ? 0 : Math.PI);
        const walkA = Math.sin(ph) * sw;
        // 飛：腳往後收；趴：前腳往前伸、後腳往後
        const tuck = L.front ? 0.9 : -1.0;
        const lieA = L.front ? -1.35 : 1.35;
        L.hip.rotation.x = lerp(lerp(walkA, tuck, fly), lieA, lie);
        L.hip.rotation.z = lie * L.side * 0.25;
      }
      torso.position.y = lerp(0.4 + (moving ? Math.abs(Math.sin(walkPhase)) * 0.015 : Math.sin(t * 1.6) * 0.006), 0.2, lie);
      torso.rotation.x = lerp(-0.04 * fly, 0, lie) - (mods?.bow || 0) * 0.2;

      // 頭：吼的時候抬頭；趴著時頭放低
      neck.rotation.x = lerp(-0.35 * roar - (mods?.headUp || 0), 0.75, lie);
      head.rotation.x = lerp(-0.25 * roar, -0.45, lie);
      jaw.rotation.x = open * 0.6;
      const blink = !hungry && (t % 4.3) < 0.12;
      for (const e of eyes) e.scale.y = blink ? 0.15 : lie > 0.5 ? 0.45 : 1;

      // 尾巴：平常慢慢擺；搖尾巴時又快又大；飛的時候輕輕上下；趴著時貼地
      const wagSpeed = (mods?.wagMul || 1) * (moving ? 3.2 : 1.8);
      wagPhase += step * wagSpeed;
      const wagSize = 0.12 * (mods?.wagSizeMul || 1) * (1 - lie * 0.8);
      for (let i = 0; i < tail.length; i++) {
        tail[i].rotation.y = Math.sin(wagPhase - i * 0.6) * wagSize * (1 + i * 0.25) * (1 - fly * 0.6);
        tail[i].rotation.x = lerp(fly ? Math.sin(t * 3 - i * 0.5) * 0.06 : (i === 0 ? 0.25 : -0.06), i === 0 ? 0.05 : 0, lie);
      }
      torso.rotation.z = (mods?.roll || 0);

      // 翅膀：在天上張開拍；拍翅膀動作時原地拍；平常收在身體旁邊；趴著時垂下來
      const spreadTarget = fly ? 1 : flapMod;
      fold = lerp(fold, 1 - spreadTarget, k);
      flapPhase += step * (fly ? (flightLift > 0.95 ? 4.2 : 7.5) : 6);
      const beat = Math.sin(flapPhase) * (fly ? (flightLift > 0.95 ? 0.45 : 0.75) : 0.6 * flapMod);
      // 收起來（fold 1）：翅膀骨往後貼著身體側面、翅膀膜往下垂（x 轉 -90 度、z 轉 90 度）；張開（fold 0）：平放、照 beat 上下拍
      for (const w of wings) {
        w.pivot.rotation.x = (-Math.PI / 2 + 0.2) * fold;
        w.pivot.rotation.y = 0;
        w.pivot.rotation.z = lerp(beat + 0.1, Math.PI / 2, fold) - lie * 0.3 * fold;
        w.pivot.position.x = 0.12 + 0.07 * fold;
        w.spread.scale.x = 1 - 0.45 * fold;
        w.spread.scale.z = 1 - 0.35 * fold;
      }
    },
  };
}
