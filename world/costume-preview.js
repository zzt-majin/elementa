// world/costume-preview.js
// 特殊服裝的 3D 小圖（2026-12-24）：造型室「🎁 特殊服裝」的卡片、聖誕禮物開到服裝時的卡片。
// 用小孩自己的臉和頭髮穿給她看；和寵物小圖（world/pet-preview.js）一樣借主畫面的 renderer 拍一張照片，拍過就留著。
import * as THREE from 'three';
import { makePrincess } from '../avatar/princess.js';
import { LIN_TO_SRGB } from './pet-preview.js';
import { FACE_CATEGORIES } from '../engine/salon.js';

const W = 280;
const H = 392;

/** 回傳 picture(costume, style, 寬度) → <img>；不能拍照時回傳空的 <span> */
export function createCostumePreviewer({ renderer, themeColors, avatarCfg, rules }) {
  const cache = new Map();
  let kit = null;

  function snap(costume, style) {
    const key = [costume.id, ...FACE_CATEGORIES.map((k) => style[k]), style.eyeColor, style.hairColor, style.glasses].join('|');
    if (cache.has(key)) return cache.get(key);
    if (typeof renderer?.readRenderTargetPixels !== 'function' || typeof THREE.WebGLRenderTarget !== 'function') return '';
    const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadow: renderer.shadowMap.enabled };
    let doll = null;
    let url = '';
    try {
      if (!kit) {
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight('#fffbf5', '#f2dce6', 1.65));
        const sun = new THREE.DirectionalLight('#fff8ee', 2);
        sun.position.set(2.2, 3.8, 3.6);
        scene.add(sun);
        const cv = document.createElement('canvas');
        cv.width = W;
        cv.height = H;
        kit = { scene, cv, ctx: cv.getContext('2d'), rt: new THREE.WebGLRenderTarget(W, H, { samples: renderer.capabilities?.isWebGL2 ? 4 : 0 }), cam: new THREE.PerspectiveCamera(28, W / H, 0.1, 30), px: new Uint8Array(W * H * 4) };
        kit.cam.position.set(0, 1.5, 5.3);
        kit.cam.lookAt(0, 1.17, 0);
        kit.cam.updateMatrixWorld(true);
      }
      doll = makePrincess(themeColors, { ...avatarCfg, scale: 1 });
      doll.applyStyle(style, rules, costume);
      doll.animate(0, 0);
      doll.group.rotation.y = -0.3;
      kit.scene.add(doll.group);
      renderer.autoClear = true;
      renderer.shadowMap.enabled = false;
      renderer.setRenderTarget(kit.rt);
      renderer.setClearColor(new THREE.Color(costume.bg || '#fff3f8'), 1);
      renderer.clear(true, true, false);
      renderer.render(kit.scene, kit.cam);
      renderer.readRenderTargetPixels(kit.rt, 0, 0, W, H, kit.px);
      const img = kit.ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const s = ((H - 1 - y) * W + x) * 4;
        const d = (y * W + x) * 4;
        for (let c = 0; c < 3; c++) img.data[d + c] = LIN_TO_SRGB[kit.px[s + c]];
        img.data[d + 3] = 255;
      }
      kit.ctx.putImageData(img, 0, 0);
      url = kit.cv.toDataURL('image/png');
      cache.set(key, url);
    } catch (err) {
      console.error(err);
    } finally {
      if (doll) { kit?.scene.remove(doll.group); doll.dispose(); }
      renderer.setRenderTarget(before.target);
      renderer.setClearColor(before.color, before.alpha);
      renderer.autoClear = before.auto;
      renderer.shadowMap.enabled = before.shadow;
    }
    return url;
  }

  return function picture(costume, style, width = 96) {
    const url = snap(costume, style);
    const o = document.createElement(url ? 'img' : 'span');
    if (url) { o.src = url; o.alt = costume.name; o.width = width; o.height = Math.round(width * H / W); }
    return o;
  };
}
