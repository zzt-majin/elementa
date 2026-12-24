// world/pet-preview.js
// 3D 寵物離線棚拍預覽（2026-12-03 家長要求：商店裡的寵物換成遊戲世界真實 3D 模樣）：
//   - 直接呼叫 avatar/pet.js 的 makePet() 渲染同一隻 3D 寵物，保證與島上外觀 100% 一致（含 20 組改毛色）。
//   - 共用主畫面的 Three.js WebGLRenderer 與離屏 WebGLRenderTarget（不多開 WebGL context，對平板 Safari 友善）。
//   - 依品種＋毛色快取為 PNG dataURL，開過一次就秒開；無 WebGL 環境自動退回原本的 SVG 圖。
import * as THREE from 'three';
import { makePet } from '../avatar/pet.js';

const SNAP_W = 280;
const SNAP_H = 224; // 與原 SVG 120×96（5:4）比例完全一致

// 預先建好 linear → sRGB 查表（0..255），確保離屏 RenderTarget 讀出來的顏色與主畫面一樣明亮自然
export const LIN_TO_SRGB = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  LIN_TO_SRGB[i] = Math.max(0, Math.min(255, Math.round(s * 255)));
}

function linearToSrgbByte(c) {
  const clamped = Math.max(0, Math.min(1, c));
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

/** 柔和腳底圓形接觸陰影貼圖，讓 3D 寵物在卡片裡更有立體感 */
function makeShadowTexture() {
  if (typeof document === 'undefined' || typeof THREE.CanvasTexture !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(92, 62, 42, 0.28)');
  g.addColorStop(0.65, 'rgba(92, 62, 42, 0.12)');
  g.addColorStop(1, 'rgba(92, 62, 42, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 釋放暫時建立的 3D 寵物幾何與材質，避免 GPU 記憶體累積 */
function disposeObject(root) {
  const geos = new Set();
  const mats = new Set();
  root.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m));
      else mats.add(o.material);
    }
  });
  for (const g of geos) g.dispose?.();
  for (const m of mats) m.dispose?.();
}

export function cacheKeyOf(breed) {
  const c = breed?.colors || {};
  return [breed?.look || 'tudog', breed?.species || '', c.body || '', c.dark || '', c.light || '', c.eye || ''].join('|');
}

/**
 * 建立 3D 寵物預覽產生器：
 *   const makePic = createPetPreviewer(view.renderer);
 *   const node = makePic(breed, 92, fallbackSvgFn);
 */
export function createPetPreviewer(renderer) {
  const cache = new Map();
  let rt = null;
  let studio = null;
  let cam = null;
  let shadowMesh = null;
  let pixels = null;
  let cv = null;
  let ctx = null;
  let disabled = false;

  const canRender3D = () => !disabled
    && renderer
    && typeof renderer.readRenderTargetPixels === 'function'
    && typeof renderer.setRenderTarget === 'function'
    && typeof THREE.WebGLRenderTarget === 'function'
    && typeof THREE.Box3 === 'function'
    && typeof document !== 'undefined';

  function ensureStudio() {
    if (studio) return true;
    try {
      const isWebGL2 = !!renderer.capabilities?.isWebGL2;
      rt = new THREE.WebGLRenderTarget(SNAP_W, SNAP_H, {
        depthBuffer: true,
        stencilBuffer: false,
        samples: isWebGL2 ? 4 : 0,
      });
      studio = new THREE.Scene();
      studio.add(new THREE.HemisphereLight('#fffbf2', '#e4cfb6', 1.65));
      const key = new THREE.DirectionalLight('#fff6e8', 2.05);
      key.position.set(2.4, 3.6, 3.2);
      studio.add(key);
      const fillLight = new THREE.DirectionalLight('#ffe6ef', 0.65);
      fillLight.position.set(-2.6, 1.4, 1.8);
      studio.add(fillLight);

      const sTex = makeShadowTexture();
      if (sTex) {
        const sMat = new THREE.MeshBasicMaterial({ map: sTex, transparent: true, depthWrite: false });
        shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), sMat);
        shadowMesh.rotation.x = -Math.PI / 2;
        shadowMesh.position.y = 0.002;
        studio.add(shadowMesh);
      }

      cam = new THREE.PerspectiveCamera(32, SNAP_W / SNAP_H, 0.1, 20);
      pixels = new Uint8Array(SNAP_W * SNAP_H * 4);
      cv = document.createElement('canvas');
      cv.width = SNAP_W;
      cv.height = SNAP_H;
      ctx = cv.getContext?.('2d') || null;
      return !!ctx;
    } catch {
      disabled = true;
      return false;
    }
  }

  function snapshot(breed) {
    const key = cacheKeyOf(breed);
    if (cache.has(key)) return cache.get(key);
    if (!canRender3D() || !ensureStudio()) return '';

    // 棚拍統一用標準比例 size=1，讓每種寵物在頭像框內都能清楚看見五官與毛色
    const pet = makePet({ ...breed, size: 1 }, 1);
    // 3/4 可愛側臉角度（面向右前，同時看得到雙眼神光、項圈吊牌、耳朵、花紋與尾巴）
    pet.group.rotation.y = 0.66;
    pet.group.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(pet.group);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    if (shadowMesh) {
      shadowMesh.position.set(center.x, 0.002, center.z);
      shadowMesh.scale.set(Math.max(0.7, size.x * 1.15), Math.max(0.7, size.z * 1.15), 1);
    }

    // 依包圍盒自動算最適距離（留約 14% 留白，耳朵尾巴都不會切邊）
    const fovRad = (cam.fov * Math.PI) / 180;
    const fitH = (size.y * 1.16) / (2 * Math.tan(fovRad / 2));
    const fitW = (size.x * 1.16) / (2 * Math.tan(fovRad / 2) * cam.aspect);
    const dist = Math.max(fitH, fitW, 0.9) + size.z * 0.55;
    cam.position.set(center.x, center.y + dist * 0.24, center.z + dist * 0.97);
    cam.lookAt(center.x, center.y - size.y * 0.03, center.z);
    cam.updateMatrixWorld(true);

    studio.add(pet.group);

    const prevTarget = renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();
    const prevAutoClear = renderer.autoClear;
    const prevShadow = renderer.shadowMap.enabled;

    let url = '';
    try {
      renderer.autoClear = true;
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, false);
      renderer.render(studio, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, SNAP_W, SNAP_H, pixels);

      const img = ctx.createImageData(SNAP_W, SNAP_H);
      const out = img.data;
      // 垂直翻轉（WebGL 原點在左下，Canvas 2D 在左上）＋ 解除預乘＋ linear 轉 sRGB
      for (let y = 0; y < SNAP_H; y++) {
        const srcRow = (SNAP_H - 1 - y) * SNAP_W * 4;
        const dstRow = y * SNAP_W * 4;
        for (let x = 0; x < SNAP_W * 4; x += 4) {
          const a = pixels[srcRow + x + 3];
          if (a === 0) {
            out[dstRow + x] = 0;
            out[dstRow + x + 1] = 0;
            out[dstRow + x + 2] = 0;
            out[dstRow + x + 3] = 0;
          } else if (a === 255) {
            out[dstRow + x] = LIN_TO_SRGB[pixels[srcRow + x]];
            out[dstRow + x + 1] = LIN_TO_SRGB[pixels[srcRow + x + 1]];
            out[dstRow + x + 2] = LIN_TO_SRGB[pixels[srcRow + x + 2]];
            out[dstRow + x + 3] = 255;
          } else {
            const invA = 1 / a;
            out[dstRow + x] = linearToSrgbByte(pixels[srcRow + x] * invA);
            out[dstRow + x + 1] = linearToSrgbByte(pixels[srcRow + x + 1] * invA);
            out[dstRow + x + 2] = linearToSrgbByte(pixels[srcRow + x + 2] * invA);
            out[dstRow + x + 3] = a;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
      url = cv.toDataURL('image/png');
      cache.set(key, url);
    } catch {
      disabled = true;
      url = '';
    } finally {
      studio.remove(pet.group);
      disposeObject(pet.group);
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      renderer.autoClear = prevAutoClear;
      renderer.shadowMap.enabled = prevShadow;
    }
    return url;
  }

  return function renderPetPicture(breed, w = 96, fallback = null) {
    const url = snapshot(breed);
    if (!url) return fallback ? fallback(breed, w) : document.createElement('span');
    const img = document.createElement('img');
    img.className = 'pet-3d-img';
    img.src = url;
    img.alt = breed?.name || '';
    img.width = w;
    img.height = Math.round(w * 0.8);
    img.draggable = false;
    return img;
  };
}
