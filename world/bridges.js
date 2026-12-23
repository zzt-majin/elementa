// world/bridges.js
// 島和島之間的橋（世界設定第 4 步；2026-12-01 家長確認示意圖精緻升級）：
//   還沒蓋：海上兩條虛線標出橋的位置，中間一個浮標「蓋橋」，點它打開建設面板。
//   蓋好：深淺木紋橋板一片一片落下長出來，搭配入海圓木橋墩、圓頂木柱、垂弧麻繩與暖黃小燈籠。
//   還沒連上的島：周圍一圈淡淡的霧。
// 數字都從 config/world.json 的 bridge / road 來；顏色從 theme 的場景色＋公主色來；相容 fake-three。
import * as THREE from 'three';
import { smoothMat, shadeHex, mixHex, torusGeo, strutMesh, textTexture } from './buildings.js';
import { mergeStatic } from './merge.js'; // 合併小零件（2026-12-22）
import { fx, patchMat } from './fx.js';
import { shapeFor, edgeK, warpPositions } from '../engine/island-shape.js'; // 島的形狀（2026-12-12）

const TOP = 0.9; // 草地表面的高度（和 islands.js 一樣）
const DECK_LIFT = 0.05; // 2026-12-03：橋面略高於草地 5 公分，避免橋頭伸進草地時與草地重疊產生 Z-fighting 破圖閃爍
export const BRIDGE_DECK_TOP = TOP + DECK_LIFT;

export const BRIDGE_DEFAULTS = {
  width: 3, // 橋面寬（公尺）
  overlap: 1.5, // 兩頭伸進草地多深
  plank: 0.9, // 一片木板多長（沿著橋）
  gap: 0.12, // 木板之間的縫
  postEvery: 3, // 每幾片木板一根欄杆柱
  growSeconds: 3, // 蓋橋動畫幾秒
  dash: 1.4, // 虛線一段多長
  dashGap: 1.0,
  deck: '#d9a86c',
  rail: '#b07a4f',
  dashColor: '#ffffff',
  mist: { opacity: 0.32, height: 10, extra: 1.06, color: '#ffffff' },
};

const woodTexCache = new Map();

export function bridgeConfig(raw = {}) {
  const c = { ...BRIDGE_DEFAULTS, ...(raw || {}) };
  c.mist = { ...BRIDGE_DEFAULTS.mist, ...((raw && raw.mist) || {}) };
  return c;
}

/**
 * 一座橋在世界裡的位置（純計算）。from／to 是 subjects.json 的兩座島；island 是 world.json 的 island。
 * 回傳 a、b（兩頭，在草地裡）、u（方向）、len、half（半寬）、seaFrom／seaTo（從 a 量起，哪一段在海上）
 */
export function bridgeLine(from, to, island, cfg) {
  const base = island?.radius || 5.2;
  const rA = base * (from.size || 1);
  const rB = base * (to.size || 1);
  const [x1, z1] = from.position;
  const [x2, z2] = to.position;
  const d = Math.hypot(x2 - x1, z2 - z1) || 1;
  const u = { x: (x2 - x1) / d, z: (z2 - z1) / d };
  // 島的形狀（2026-12-12）：往橋的方向，邊緣是半徑 × k
  const kA = edgeK(shapeFor(island, from.code), u.x, u.z);
  const kB = edgeK(shapeFor(island, to.code), -u.x, -u.z);
  const eA = rA * 0.84 * kA - cfg.overlap; // 草地半徑 = 島半徑 × 0.84（islands.js）
  const eB = rB * 0.84 * kB - cfg.overlap;
  const a = { x: x1 + u.x * eA, z: z1 + u.z * eA };
  const b = { x: x2 - u.x * eB, z: z2 - u.z * eB };
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  return { a, b, u, len, half: cfg.width / 2, seaFrom: rA * kA - eA, seaTo: d - rB * kB - eA, mid: { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } };
}

/** 走路用的長條地（avatar/walk.js 的 strip） */
export function bridgeStrip(line) {
  return { type: 'strip', ax: line.a.x, az: line.a.z, bx: line.b.x, bz: line.b.z, half: line.half };
}

/** 把群組放在 a、讓它的 +z 朝向 b */
function placeAlong(g, line) {
  g.position.set(line.a.x, 0, line.a.z);
  g.rotation.y = Math.atan2(line.u.x, line.u.z);
}

/** 程式繪製溫潤木紋橋板貼圖（含柔和橫向木紋與兩端小銅釘，省幾何數量） */
function makeWoodPlankTexture(baseCol, variant = 0) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const key = `plank|${baseCol}|${variant}`;
  if (woodTexCache.has(key)) return woodTexCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const dark = shadeHex(baseCol, 0.86);
  const light = mixHex(baseCol, '#fff7e6', 0.16);
  ctx.fillStyle = baseCol;
  ctx.fillRect(0, 0, 256, 64);

  // 柔和深淺木紋線條
  let s = (variant + 3) * 1337;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 14; i++) {
    const y = rand() * 64;
    ctx.strokeStyle = i % 2 ? dark : light;
    ctx.globalAlpha = 0.24 + rand() * 0.16;
    ctx.lineWidth = 1.5 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + (rand() - 0.5) * 6, 170, y + (rand() - 0.5) * 6, 256, y + (rand() - 0.5) * 4);
    ctx.stroke();
  }
  // 邊緣些微立體倒角陰影
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 256, 4);
  ctx.fillRect(0, 60, 256, 4);

  // 兩端小圓銅釘
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = shadeHex(baseCol, 0.52);
  for (const nx of [18, 238]) {
    for (const ny of [16, 48]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  woodTexCache.set(key, tex);
  return tex;
}

/** 圓頂木柱（含底座套環、圓頂球頭、選配暖黃小燈籠） */
function makePostUnit(side, z, lineHalf, mats, withLantern) {
  const g = new THREE.Group();
  const x = side * (lineHalf - 0.10);
  g.position.set(x, BRIDGE_DECK_TOP, z);

  // 底部加固座＋圓柱柱身＋頂部領環＋溫潤圓頂帽
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.13, 0.10, 10), mats.railDark);
  base.position.y = 0.05;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.092, 0.84, 10), mats.rail);
  shaft.position.y = 0.44;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  g.add(shaft);

  const collar = new THREE.Mesh(torusGeo(0.088, 0.02, 6, 12), mats.railDark);
  collar.position.y = 0.82;
  collar.rotation.x = Math.PI / 2;
  g.add(collar);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), mats.railLight);
  dome.position.y = 0.88;
  dome.scale.set(1, 0.85, 1);
  dome.castShadow = true;
  g.add(dome);

  // 暖黃小燈籠（懸掛於木柱外側微上方的小彎勾）
  if (withLantern) {
    const dir = side; // 掛在橋外側一點點，不擋小公主走路
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), mats.bronze);
    arm.position.set(dir * 0.14, 0.90, 0);
    g.add(arm);

    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.10, 6), mats.bronze);
    hook.position.set(dir * 0.24, 0.84, 0);
    g.add(hook);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 8), mats.bronze);
    cap.position.set(dir * 0.24, 0.78, 0);
    g.add(cap);

    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), mats.lanternGlow);
    globe.position.set(dir * 0.24, 0.67, 0);
    globe.scale.set(0.95, 1.15, 0.95);
    g.add(globe);

    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.045, 8), mats.bronze);
    foot.position.set(dir * 0.24, 0.56, 0);
    g.add(foot);
  }
  return g;
}

/** 一組入海圓木橋墩（左右兩根深扎海底的圓木樁＋水面深色浸濕帶＋橋底橫樑） */
function makeSeaPiling(z, lineHalf, mats) {
  const g = new THREE.Group();
  g.position.set(0, 0, z);
  const px = lineHalf - 0.24;

  // 橋底橫向枕木
  const beam = new THREE.Mesh(new THREE.BoxGeometry(lineHalf * 2 + 0.16, 0.18, 0.24), mats.railDark);
  beam.position.set(0, BRIDGE_DECK_TOP - 0.24, 0);
  beam.castShadow = true;
  beam.receiveShadow = true;
  g.add(beam);

  for (const side of [-1, 1]) {
    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.175, 3.1, 10), mats.piling);
    pile.position.set(side * px, BRIDGE_DECK_TOP - 1.72, 0);
    pile.castShadow = true;
    pile.receiveShadow = true;
    g.add(pile);

    // 貼近海面的濕木紋深色帶
    const wet = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.172, 0.58, 10), mats.pilingWet);
    wet.position.set(side * px, 0.02, 0);
    g.add(wet);
  }
  return g;
}

/** 兩根木柱之間的雙層垂弧麻繩（上主繩＋下護繩，相容 fake-three） */
function makeRopeSpan(z1, z2, lineHalf, ropeMat) {
  const g = new THREE.Group();
  const segs = 6;
  const dist = Math.abs(z2 - z1);
  const topSag = Math.min(0.24, dist * 0.055);
  const lowSag = Math.min(0.14, dist * 0.032);

  for (const side of [-1, 1]) {
    const x = side * (lineHalf - 0.10);
    for (const [yBase, sag, rad] of [[BRIDGE_DECK_TOP + 0.78, topSag, 0.028], [BRIDGE_DECK_TOP + 0.42, lowSag, 0.020]]) {
      const pt = (k) => ({ x, y: yBase - 4 * sag * k * (1 - k), z: z1 + (z2 - z1) * k });
      let prev = pt(0);
      for (let s = 1; s <= segs; s++) {
        const cur = pt(s / segs);
        g.add(strutMesh(prev, cur, rad, ropeMat, 6, false));
        prev = cur;
      }
    }
  }
  return g;
}

/**
 * 蓋好的橋。回傳 { group, grow(p) }：p 從 0 到 1，木板一片一片出現（最新那片從上面落下來）。
 * 一開始就蓋好的橋直接 grow(1)，再叫 settle() 把幾百個零件合成幾個（合併以後就不能再 grow）。
 */
export function makeBridge(line, colors, cfg, key) {
  const g = new THREE.Group();
  placeAlong(g, line);
  g.userData = { bridge: key, built: true };

  const step = cfg.plank + cfg.gap;
  const n = Math.max(1, Math.ceil(line.len / step));
  const planks = [];
  const spans = [];

  // 三種深淺溫潤木紋橋板材質
  const deckShades = [
    shadeHex(cfg.deck, 0.91),
    cfg.deck,
    mixHex(cfg.deck, '#fff4dc', 0.16),
  ];
  const deckMats = deckShades.map((col, idx) => {
    const tex = makeWoodPlankTexture(col, idx);
    return tex
      ? smoothMat('#ffffff', { map: tex, roughness: 0.78 })
      : smoothMat(col, { roughness: 0.78 });
  });

  const mats = {
    rail: smoothMat(cfg.rail, { roughness: 0.76 }),
    railDark: smoothMat(shadeHex(cfg.rail, 0.78), { roughness: 0.82 }),
    railLight: smoothMat(mixHex(cfg.rail, '#fff0d8', 0.22), { roughness: 0.70 }),
    piling: smoothMat(shadeHex(cfg.rail, 0.74), { roughness: 0.86 }),
    pilingWet: smoothMat(shadeHex(cfg.rail, 0.48), { roughness: 0.62 }),
    rope: smoothMat('#e4cfa4', { roughness: 0.86 }),
    bronze: smoothMat('#5a4638', { roughness: 0.42, metalness: 0.35 }),
    lanternGlow: smoothMat('#ffec9e', { roughness: 0.2, emissive: '#ffca45', emissiveIntensity: 0.68 }),
  };

  const plankGeo = new THREE.BoxGeometry(cfg.width, 0.18, cfg.plank);
  let lastPostZ = null;
  let postIdx = 0;

  for (let i = 0; i < n; i++) {
    const z = i * step + cfg.plank / 2;
    const p = new THREE.Mesh(plankGeo, deckMats[(i * 5 + (i % 3)) % deckMats.length]);
    p.position.set(0, BRIDGE_DECK_TOP - 0.09, z);
    // 頭尾兩片貼岸木板保持水平，中間木板微微歪斜更自然且不會下沉碰到草地
    p.rotation.z = (i === 0 || i === n - 1) ? 0 : (((i * 7) % 3 - 1) * 0.012);
    p.castShadow = true;
    p.receiveShadow = true;
    g.add(p);

    const extras = [];
    const isPost = (i % cfg.postEvery === 0 || i === n - 1);
    if (isPost) {
      // 暖黃小燈籠：首尾與間隔一組木柱掛上暖燈籠，溫暖又清爽
      const withLantern = postIdx % 2 === 0 || i === n - 1;
      for (const side of [-1, 1]) {
        const post = makePostUnit(side, z, line.half, mats, withLantern);
        g.add(post);
        extras.push(post);
      }
      // 在海上這一段加上入海圓木橋墩
      const overSea = (line.seaTo > line.seaFrom)
        ? (z >= line.seaFrom - 1.2 && z <= line.seaTo + 1.2)
        : (i > 0 && i < n - 1);
      if (overSea) {
        const piling = makeSeaPiling(z, line.half, mats);
        g.add(piling);
        extras.push(piling);
      }
      // 與前一根木柱之間拉起雙層垂弧麻繩
      if (lastPostZ !== null) {
        const ropeSpan = makeRopeSpan(lastPostZ, z, line.half, mats.rope);
        g.add(ropeSpan);
        spans.push({ group: ropeSpan, atIndex: i });
      }
      lastPostZ = z;
      postIdx += 1;
    }
    planks.push({ mesh: p, extras, z });
  }

  // 橋底兩條縱向支撐大木樑（長度跟著動畫拉長）
  const stringers = [-1, 1].map((side) => {
    const geo = new THREE.BoxGeometry(0.18, 0.16, 1);
    geo.translate(0, 0, 0.5); // 原點在一頭，scale.z 就是長度
    const r = new THREE.Mesh(geo, mats.railDark);
    r.position.set(side * (line.half - 0.24), BRIDGE_DECK_TOP - 0.24, 0);
    r.castShadow = true;
    r.receiveShadow = true;
    g.add(r);
    return r;
  });

  g.traverse((o) => { o.userData.bridge = key; });

  let settled = false;
  function grow(p) {
    if (settled) return;
    const k = Math.max(0, Math.min(1, p));
    const shown = k * n;
    planks.forEach((pl, i) => {
      const f = Math.max(0, Math.min(1, shown - i)); // 這一片落下來的進度
      const vis = f > 0;
      pl.mesh.visible = vis;
      pl.mesh.position.y = BRIDGE_DECK_TOP - 0.09 + (1 - easeOut(f)) * 1.6;
      for (const ex of pl.extras) { ex.visible = f >= 1; }
    });
    for (const sp of spans) {
      sp.group.visible = shown - sp.atIndex >= 1;
    }
    const reach = Math.max(0.001, Math.min(line.len, Math.floor(shown) * step));
    for (const r of stringers) { r.scale.z = reach; r.visible = shown >= 1; }
  }
  function settle() {
    settled = true;
    mergeStatic(g);
    g.traverse((o) => { o.userData.bridge = key; });
  }
  grow(1);
  return { group: g, grow, settle };
}

/**
 * 還沒蓋的橋：海上兩條虛線＋中間的浮標「蓋橋・120 歐巴幣」。全部的物件 userData.bridge = key，點到就打開建設面板。
 * labelText／labelSub：浮標上的字。
 */
export function makeBridgeSite(line, colors, cfg, key, labelText, labelSub) {
  const g = new THREE.Group();
  placeAlong(g, line);
  g.userData = { bridge: key, built: false };
  const dashMat = new THREE.MeshBasicMaterial({ color: cfg.dashColor, transparent: true, opacity: 0.85 });
  const from = Math.max(0, line.seaFrom - 0.5);
  const to = Math.min(line.len, line.seaTo + 0.5);
  for (let z = from; z + cfg.dash <= to; z += cfg.dash + cfg.dashGap) {
    for (const side of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, cfg.dash), dashMat);
      d.position.set(side * line.half, 0.32, z + cfg.dash / 2);
      g.add(d);
    }
  }
  // 點擊範圍：整條橋的位置（看不見，只用來被點到；平板手指比較好點）
  const hit = new THREE.Mesh(new THREE.BoxGeometry(line.half * 2 + 3, 1.2, Math.max(1, to - from)), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.position.set(0, 0.6, (from + to) / 2);
  g.add(hit);
  // 中間的浮標：圓潤浮筒＋白環＋告示牌
  const buoy = new THREE.Group();
  buoy.name = 'buoy';
  buoy.position.set(0, 0, line.len / 2);
  const float = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.72, 18), smoothMat(colors.main, { roughness: 0.45 }));
  float.position.y = 0.35;
  float.castShadow = true;
  buoy.add(float);
  const band = new THREE.Mesh(torusGeo(0.98, 0.06, 8, 20), smoothMat('#ffffff', { roughness: 0.5 }));
  band.position.y = 0.42;
  band.rotation.x = Math.PI / 2;
  buoy.add(band);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 10), smoothMat(cfg.rail));
  pole.position.y = 1.7;
  buoy.add(pole);
  const tex = textTexture(labelText, { fg: colors.label || '#4a3343', bg: 'rgba(255,255,255,0.95)', w: 512, h: 220, size: 92, sub: labelSub, round: true, border: colors.main });
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ toneMapped: false, map: tex, depthWrite: false }));
  sign.scale.set(5, 5 * (220 / 512), 1);
  sign.position.y = 3.9;
  sign.renderOrder = 9;
  buoy.add(sign);
  // 浮標比較大，平板好點：再加一個看不見的大圓柱
  const buoyHit = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 6, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  buoyHit.position.y = 2.6;
  buoy.add(buoyHit);
  g.add(buoy);
  g.traverse((o) => { o.userData.bridge = key; });
  return { group: g, buoy };
}

/** 還沒連上的島周圍的淡霧：一圈往上變透明的霧牆。點不到（不擋點擊） */
export function makeMist(def, island, cfg) {
  const m = cfg.mist;
  const r = (island?.radius || 5.2) * (def.size || 1) * m.extra;
  const tex = mistTexture();
  const material = new THREE.MeshBasicMaterial({ color: m.color, map: tex, transparent: true, opacity: m.opacity, depthWrite: false, side: THREE.DoubleSide, fog: true });
  // 霧牆轉彎的地方（從旁邊看過去）慢慢變透明，上面的邊高高低低、慢慢飄，才不會有直直的邊（2026-12-22）
  patchMat(material, 'mist', {
    vertexHead: 'varying vec3 vMist;\nvarying vec3 vMistN;\nvarying float vMistH;',
    vertex: { begin_vertex: 'vMist = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vMistN = normalize( mat3( modelMatrix ) * normal ); vMistH = uv.y;' },
    uniforms: { fxDim: fx.dim },
    fragmentHead: 'uniform float fxDim;\nvarying vec3 vMist;\nvarying vec3 vMistN;\nvarying float vMistH;',
    fragment: {
      map_fragment: `
        float face = abs( dot( normalize( ( cameraPosition - vMist ).xz ), normalize( vMistN.xz ) ) );
        float puffs = texture2D( fxNoise, vec2( vMist.x + vMist.z, vMist.y * 1.6 ) * 0.011 + vec2( fxTime * 0.004, 0.0 ) ).r;
        diffuseColor.rgb *= vec3( fxDim, fxDim, mix( 1.0, fxDim, 0.75 ) );
        diffuseColor.a *= 1.7 * smoothstep( 0.02, 0.5, face ) * smoothstep( 0.0, 0.5, puffs * 1.1 - vMistH * 0.8 + 0.2 );`,
    },
  });
  const wall = new THREE.Mesh(warpPositions(new THREE.CylinderGeometry(r, r * 1.04, m.height, 144, 1, true), shapeFor(island, def.code)), material);
  wall.position.set(def.position[0], m.height / 2 - 0.6, def.position[1]);
  wall.raycast = () => {}; // 不擋住點擊島和建築
  wall.renderOrder = 5;
  wall.userData = { mist: def.code };
  return wall;
}

function mistTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 木板落下的動畫曲線：先快後慢 */
function easeOut(t) { return 1 - (1 - t) ** 3; }
