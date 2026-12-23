// world/scene.js
// 天空、海、光線、相機。所有數字從 config/world.json 和 config/theme.json 來。
import * as THREE from 'three';
import { lookConf, calmAt, snapTo, mixMood } from '../engine/look.js'; // 光影、天空（2026-12-22）
import { fx, patchMat, softShadowEdges, canShade } from './fx.js';
import { makeSky, makeSurroundings } from './sky.js';
import { makeRain } from './rain.js'; // 雨和風裡的葉子（2026-12-22）

export function createScene(canvas, sceneColors, cfg) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.quality.maxPixelRatio));
  renderer.shadowMap.enabled = !!cfg.quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  softShadowEdges();
  const look = lookConf(cfg.look);
  let mood = look.mood;
  if (THREE.NeutralToneMapping) renderer.toneMapping = THREE.NeutralToneMapping; // 亮的地方不會整片變白

  const scene = new THREE.Scene();
  const seaSky = skyTexture(sceneColors.skyTop, sceneColors.skyBottom);
  // 遊戲世界空中模式（2026-12-03 家長定）：高空晴朗藍天漸層到柔白雲海，完全不見海洋
  const cloudSky = skyTexture('#68b8ff', '#f3faff', '#bde4ff');
  const seaFogNear = cfg.fog?.near ?? 70;
  const seaFogFar = cfg.fog?.far ?? 170;
  scene.background = seaSky;
  scene.fog = new THREE.Fog(mood.horizon, seaFogNear, seaFogFar);

  const camera = new THREE.PerspectiveCamera(cfg.camera.fov, 1, 0.1, cfg.camera.far || 400);

  const ambient = new THREE.HemisphereLight(mood.ambientSky, mood.ambientGround, mood.ambientPower);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(mood.sun, mood.sunPower);
  // 太陽跟著鏡頭看的地方移動，陰影只畫附近（島很大，整片都畫陰影會太糊、太慢）
  const SUN = new THREE.Vector3(...mood.sunAt);
  const sunFar = SUN.length(); // 時段不同，方向會變、遠近一樣
  sun.position.copy(SUN);
  sun.castShadow = !!cfg.quality.shadows;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  const half = cfg.shadow?.size || 35;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 140;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = look.shadow.normalBias;
  sun.shadow.radius = look.shadow.soft;
  scene.add(sun);
  scene.add(sun.target);

  const sea = makeSea(sceneColors, cfg.sea, look.sea);
  scene.add(sea.mesh);

  // 天空、周圍的反光、光的顏色：都照 mood（天氣和日夜就是換一種 mood，engine/weather.js 的 skyMood）
  const sky = makeSky(SUN);
  if (sky) scene.add(sky.mesh);
  let around = null;
  let rain = null;
  /** 陰影的格子對齊用：光從哪邊來，影子圖的左右和上下是哪個方向 */
  const side = new THREE.Vector3();
  const upward = new THREE.Vector3();
  const texel = (half * 2) / 2048;
  /** 換一種天空。mirror = false：先不重算反光（比較花力氣，慢慢變的時候中間不算） */
  function setMood(next, mirror = true) {
    mood = next;
    SUN.set(...mood.sunAt).normalize().multiplyScalar(sunFar);
    side.set(0, 1, 0).cross(SUN).normalize();
    upward.copy(SUN).cross(side).normalize();
    fx.wind.value = mood.wind ?? 1;
    fx.dim.value = mood.water;
    sea.setDim(mood.water);
    rain?.set({ rain: mood.rain, windy: mood.windy, gale: (fx.wind.value - 1.9) / 0.5, light: rainLight(mood) });
    sky?.setMood(mood);
    ambient.color?.set?.(mood.ambientSky);
    ambient.groundColor?.set?.(mood.ambientGround);
    ambient.intensity = mood.ambientPower;
    sun.color?.set?.(mood.sun);
    sun.intensity = mood.sunPower;
    renderer.toneMappingExposure = mood.exposure;
    const fresh = mirror ? makeSurroundings(renderer, mood) : null;
    if (fresh) {
      scene.environment = fresh.texture;
      scene.environmentIntensity = mood.reflect;
      around?.dispose();
      around = fresh;
    }
    if (backdrop === 'sea') seaFog();
  }
  function seaFog() {
    scene.fog.color?.set?.(mood.horizon);
    scene.fog.near = seaFogNear * mood.fogNear;
    scene.fog.far = seaFogFar * mood.fogFar;
  }
  const rainLight = (m) => { const c = parseInt(m.horizon.slice(1), 16); return [c >> 16 & 255, c >> 8 & 255, c & 255].map((v) => Math.min(1, (v / 255) * 0.75 + 0.3)); };

  // ---------- 天氣和日夜（2026-12-22 家長 ok）----------
  const plainMood = look.mood; // 房間、空中的遊戲世界：永遠是平常的白天
  let outside = look.mood; // 島上現在該有的天空
  let fade = null; // { from, to, t, sec, mirrored }
  let indoors = false;
  let thunder = null; // t => 打雷時多亮幾成
  let lampRoots = [];
  let lampDone = 0;
  let lampAt = 0;
  /** 窗戶和燈籠：晚上比較亮。橋和房子會重蓋，所以晚上每 2 秒再看一次有沒有新的 */
  function syncLamps(t) {
    const want = mood.lamps || 0;
    if (Math.abs(want - lampDone) < 0.02 && (want === 0 || t < lampAt)) return;
    lampDone = want;
    lampAt = t + 2;
    for (const root of lampRoots) {
      root.traverse((o) => {
        const m = o.material;
        if (!m?.emissive || !(m.emissiveIntensity > 0) || !(m.emissive.r + m.emissive.g + m.emissive.b > 0)) return;
        m.userData.glow0 ??= m.emissiveIntensity; // 白天本來多亮（合併、複製材質時會一起帶過去）
        m.emissiveIntensity = m.userData.glow0 + want * 0.9;
      });
    }
  }
  function useMood(next, sec = 0) {
    outside = next;
    if (indoors) return;
    if (!(sec > 0)) { fade = null; setMood(next); return; }
    fade = { from: mood, to: next, t: 0, sec, mirrored: false };
  }
  function stepMood(t, dt) {
    if (fade) {
      fade.t += dt / fade.sec;
      const done = fade.t >= 1;
      const k = Math.min(1, fade.t);
      const mirror = done || (!fade.mirrored && k > 0.5);
      if (mirror) fade.mirrored = true;
      setMood(done ? fade.to : mixMood(fade.from, fade.to, k * k * (3 - 2 * k)), mirror);
      if (done) fade = null;
    }
    const f = mood.thunder && thunder && !indoors ? thunder(t) : 0;
    renderer.toneMappingExposure = mood.exposure * (1 + f);
    sky?.step(dt * look.cloudSpeed * (1 + (fx.wind.value - 1) * 1.2), f);
    syncLamps(t);
  }

  let backdrop = 'sea';
  function setBackdrop(mode = 'sea') {
    backdrop = mode === 'sky' ? 'sky' : 'sea';
    const isSky = backdrop === 'sky';
    sea.mesh.visible = !isSky;
    if (sky) sky.mesh.visible = !isSky;
    scene.background = isSky ? cloudSky : seaSky;
    if (scene.fog) {
      if (isSky) { scene.fog.color?.set?.('#e4f4ff'); scene.fog.near = 62; scene.fog.far = 155; } else seaFog();
    }
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();
  setMood(mood);
  let last = 0;

  return {
    renderer, scene, camera, resize, setBackdrop, look,
    /** 島上換一種天空，sec 秒慢慢變（0 = 馬上）；mood 是 skyMood 或 moodOf 算好的 */
    setMood: useMood,
    /** 天氣要用的東西：rain { drops, leaves }、flash(t) 打雷多亮幾成、lamps 有窗戶和燈籠的群組 */
    setWeather({ rain: bits, flash = null, lamps = [] }) {
      thunder = flash;
      lampRoots = lamps;
      rain = rain || makeRain(bits);
      if (rain) scene.add(rain.group);
    },
    /** 進房間或遊戲世界：用平常的白天；出來再換回島上的天空 */
    setIndoors(on) {
      if (on === indoors) return;
      indoors = on;
      fade = null;
      setMood(on ? plainMood : outside);
    },
    mood: () => mood,
    /** 島在哪裡：[{ x, z, r }]，島旁邊的浪比較小 */
    setIslands: (list) => sea.setIslands(list),
    /** focus：鏡頭看的地方（太陽和陰影跟過去） */
    update(t, focus) {
      fx.time.value = t;
      stepMood(t, Math.min(0.5, Math.max(0, t - last)));
      last = t;
      if (backdrop === 'sea') sea.update(t);
      if (focus) {
        // 照影子圖的格子一格一格移動，走路時影子的邊邊才不會抖
        const at = sun.target.position.set(focus.x, 0, focus.z);
        const a = at.dot(side);
        const b = at.dot(upward);
        at.addScaledVector(side, snapTo(a, texel) - a).addScaledVector(upward, snapTo(b, texel) - b);
        sun.position.copy(at).add(SUN);
      }
    },
    render() { renderer.render(scene, camera); },
  };
}

function skyTexture(top, bottom, mid = '') {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  if (mid) grad.addColorStop(0.55, mid);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 程式繪製海面柔和流動波光貼圖（512×512 無縫，讓海洋有陽光波光擺動感） */
function makeSeaRippleTexture(baseColor) {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseColor || '#48b8e6';
  ctx.fillRect(0, 0, 512, 512);

  // 柔和深淺海波色塊
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * 512;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 118, 172, 0.14)';
    ctx.lineWidth = 10 + (i % 3) * 4;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const a = (x / 512) * Math.PI * 2;
      const dy = Math.sin(a * 2 + i * 1.1) * 9 + Math.cos(a * 3 - i * 0.7) * 5;
      if (x === 0) ctx.moveTo(x, y + dy);
      else ctx.lineTo(x, y + dy);
    }
    ctx.stroke();
  }

  // 陽光水面細碎亮帶
  ctx.strokeStyle = 'rgba(235, 252, 255, 0.28)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let i = 0; i < 36; i++) {
    const sx = ((i * 137) % 460) + 26;
    const sy = ((i * 89) % 480) + 16;
    const len = 26 + (i % 4) * 14;
    ctx.beginPath();
    ctx.moveTo(sx - len / 2, sy + 2);
    ctx.quadraticCurveTo(sx, sy - 4, sx + len / 2, sy + 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  if (THREE.RepeatWrapping) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
  }
  return tex;
}

/** 海面白色碎浪弧線貼圖（柔邊弧形白浪） */
function makeWaveCrestTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(16, 40);
  ctx.quadraticCurveTo(128, 12, 240, 40);
  ctx.stroke();

  ctx.strokeStyle = grad;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(44, 50);
  ctx.quadraticCurveTo(128, 30, 212, 50);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSea(colors, cfg, look) {
  const geo = new THREE.PlaneGeometry(cfg.size, cfg.size, cfg.segments || 70, cfg.segments || 70);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const base = Float32Array.from(pos.array);
  const rippleTex = canShade ? null : makeSeaRippleTexture(colors.sea);
  const material = new THREE.MeshStandardMaterial({
    color: rippleTex ? '#ffffff' : colors.sea,
    map: rippleTex || null,
    roughness: canShade ? look.shine : 0.28,
    metalness: 0.04,
    flatShading: false,
    transparent: true,
    opacity: 0.95,
  });
  // 水波和深深淺淺的藍（2026-12-22）：兩層花紋往不同方向流，太陽照到的地方會亮
  patchMat(material, 'sea', {
    uniforms: { fxDim: fx.dim, ripple: { value: look.ripple }, seaDeep: { value: new THREE.Color(colors.seaDeep) } },
    vertexHead: 'varying vec3 vSea;',
    vertex: { begin_vertex: 'vSea = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;' },
    fragmentHead: 'varying vec3 vSea;\nuniform float ripple, fxDim;\nuniform vec3 seaDeep;',
    fragment: {
      color_fragment: `
        float big = texture2D( fxNoise, vSea.xz * 0.0052 + fxTime * 0.0012 ).r;
        float mid = texture2D( fxNoise, vSea.xz * 0.021 - fxTime * vec2( 0.004, 0.0025 ) ).r;
        diffuseColor.rgb = mix( diffuseColor.rgb, seaDeep, clamp( smoothstep( 0.25, 0.8, big * 0.65 + mid * 0.35 ) * 0.6, 0.0, 1.0 ) ) * fxDim;`,
      normal_fragment_maps: `
        vec2 w1 = texture2D( fxNoise, vSea.xz * 0.045 + fxTime * vec2( 0.012, 0.007 ) ).ba - 0.502;
        vec2 w2 = texture2D( fxNoise, vSea.xz * 0.11 + fxTime * vec2( -0.016, 0.013 ) ).ba - 0.502;
        normal = normalize( normal + ( viewMatrix * vec4( w1.x + w2.x, 0.0, w1.y + w2.y, 0.0 ) ).xyz * ripple );`,
    },
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;

  // 遠處的深色海
  const deep = new THREE.Mesh(
    new THREE.PlaneGeometry(cfg.size * 3, cfg.size * 3).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: colors.seaDeep }),
  );
  deep.position.y = -1.2;
  mesh.add(deep);

  // 海面柔和碎浪白紋（2026-12-03：順海風擺動推進與淡入淡出，讓海浪擺動更生動）
  const crestCount = Number(cfg.crests) > 0 ? Math.min(80, Math.round(cfg.crests)) : 44;
  const crestTex = makeWaveCrestTexture();
  const crestGeo = new THREE.PlaneGeometry(5.6, 1.5);
  crestGeo.rotateX(-Math.PI / 2);
  const crests = [];
  for (let i = 0; i < crestCount; i++) {
    const a = i * 2.39996; // 黃金角均勻分布海上
    const dist = 28 + (i / crestCount) * 145;
    const bx = Math.cos(a) * dist;
    const bz = Math.sin(a) * dist;
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      map: crestTex || null,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const m = new THREE.Mesh(crestGeo, mat);
    const sc = 0.75 + (i % 4) * 0.25;
    m.scale.set(sc, 1, sc);
    m.rotation.y = -0.35 + (i % 5) * 0.14;
    m.position.set(bx, 0.12, bz);
    m.raycast = () => {};
    mesh.add(m);
    crests.push({ mesh: m, mat, bx, bz, phase: i * 0.87, speed: 0.85 + (i % 4) * 0.18, amp: 1.4 + (i % 3) * 0.6 });
  }

  let frame = 0;
  const waveH = Number(cfg.waveHeight) || 0.32;
  const waveS = Number(cfg.waveSpeed) || 1.15;
  const waveY = (x, z, s) => (
    Math.sin(x * 0.14 + s) * Math.cos(z * 0.11 + s * 0.72)
    + Math.sin((x * 0.09 - z * 0.12) + s * 1.35) * 0.45
  ) * waveH * 0.72;

  const size = new Float32Array(pos.count).fill(1); // 每個地方的浪多大（島旁邊比較小）
  let homes = [];

  const deepColor = new THREE.Color(colors.seaDeep);
  return {
    mesh,
    setDim(k) { deep.material.color?.copy?.(deepColor)?.multiplyScalar?.(k); },
    setIslands(list) {
      homes = list || [];
      for (let i = 0; i < pos.count; i++) size[i] = calmAt(base[i * 3], base[i * 3 + 2], homes, look);
      for (const c of crests) c.size = calmAt(c.bx, c.bz, homes, look);
    },
    update(t) {
      const s = t * waveS;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3];
        const z = base[i * 3 + 2];
        pos.array[i * 3 + 1] = waveY(x, z, s) * size[i];
      }
      pos.needsUpdate = true;
      frame += 1;
      if (frame % 2 === 0) geo.computeVertexNormals?.();
      if (rippleTex?.offset?.set) {
        rippleTex.offset.set(t * 0.018, Math.sin(t * 0.28) * 0.035 + t * 0.011);
      }
      for (const c of crests) {
        const sway = Math.sin(t * c.speed + c.phase);
        const cx = c.bx + sway * c.amp;
        const cz = c.bz + Math.cos(t * c.speed * 0.7 + c.phase) * (c.amp * 0.65);
        c.mesh.position.set(cx, waveY(cx, cz, s) * (c.size ?? 1) + 0.12, cz);
        const pulse = 0.5 + 0.5 * Math.sin(t * 0.95 + c.phase * 1.4);
        c.mat.opacity = 0.14 + pulse * 0.44;
      }
    },
  };
}
