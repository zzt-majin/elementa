// world/salon-ui.js
// 商店「✨ 造型室」互動視窗＋即時 3D 試穿展示台（2026-12-03 家長決定）：
//   - 共用主畫面 Three.js WebGLRenderer 與離屏 WebGLRenderTarget（不多開 WebGL context，對平板 Safari 友善）。
//   - 左側（平板上方）：可 360° 拖曳旋轉的小公主 3D 展示台，切臉部自動特寫、切服裝自動看全身。
//   - 右側（平板下方）：臉部（眼眉鼻嘴臉型髮型＋眼色髮色自訂）與服裝（套裝上衣褲子眼鏡帽子鞋子）各 20 款。
//   - 免費無限試穿，搭配滿意後按兩次「✨ 換這個造型」扣一次費（50 歐巴幣＋5 隨機寶石）；資源不夠時提醒去做題目。
import * as THREE from 'three';
import { makePrincess } from '../avatar/princess.js';
import { drawFaceFeatureIcon } from '../avatar/face-draw.js';
import { resolveColor } from '../avatar/wardrobe.js';
import { boardPicture, divePicture } from './equip.js';
import {
  FACE_CATEGORIES,
  CLOTH_CATEGORIES,
  OPTIONAL_CATEGORIES,
  applyChoice,
  sameStyle,
  diffStyle,
  randomStyle,
  normalizeStyle,
} from '../engine/salon.js';

const NS = 'http://www.w3.org/2000/svg';
const STAGE_W = 320;
const STAGE_H = 400;

const LIN_TO_SRGB = new Uint8Array(256);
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

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));
function el(tag, cls, content) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
}

/** 原創小圖示（SVG）：髮型與六類服裝的按鈕預覽 */
function drawItemSvg(category, item, { hairColor = '#7a4a32', theme = {} } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', '54');
  svg.setAttribute('height', '54');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    svg.append(n);
  };
  const ink = '#4a323e';
  const c1 = category === 'hair' ? hairColor : resolveColor(item?.c1, theme);
  const c2 = resolveColor(item?.c2, theme);
  const c3 = resolveColor(item?.c3, theme);
  const st = item?.style || '';

  if (category === 'hair') {
    // 頭與不同髮型剪影
    if (st === 'ponytail' || st === 'sidePony') {
      add('path', { d: 'M38 14c14 2 18 18 14 34-6-4-10-12-10-20', fill: c1, stroke: ink, 'stroke-width': 2.5 });
    } else if (st === 'twintails' || st === 'lowTwins' || st === 'bubbleTwins') {
      add('ellipse', { cx: 13, cy: 36, rx: 7, ry: 18, fill: c1, stroke: ink, 'stroke-width': 2.5 });
      add('ellipse', { cx: 51, cy: 36, rx: 7, ry: 18, fill: c1, stroke: ink, 'stroke-width': 2.5 });
    } else if (st === 'bun' || st === 'bowBun') {
      add('circle', { cx: 32, cy: 11, r: 9, fill: c1, stroke: ink, 'stroke-width': 2.5 });
    } else if (st === 'doubleBun') {
      add('circle', { cx: 18, cy: 14, r: 8, fill: c1, stroke: ink, 'stroke-width': 2.5 });
      add('circle', { cx: 46, cy: 14, r: 8, fill: c1, stroke: ink, 'stroke-width': 2.5 });
    } else if (st === 'sideBraid' || st === 'twinBraids') {
      const xs = st === 'twinBraids' ? [16, 48] : [46];
      for (const bx of xs) {
        for (let i = 0; i < 4; i++) add('circle', { cx: bx, cy: 30 + i * 7, r: 5 - i * 0.5, fill: c1, stroke: ink, 'stroke-width': 2 });
      }
    } else if (st === 'bob') {
      add('path', { d: 'M14 29c0-14 36-14 36 0v12c-3 4-7 5-10 4v-8H24v8c-3 1-7 0-10-4z', fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
    } else if (st === 'lowBun') {
      add('circle', { cx: 32, cy: 48, r: 8, fill: c1, stroke: ink, 'stroke-width': 2.4 });
    } else if (st === 'curlyShort') {
      for (const [cx, cy] of [[15, 27], [49, 27], [15, 37], [49, 37], [22, 16], [42, 16]]) {
        add('circle', { cx, cy, r: 6.5, fill: c1, stroke: ink, 'stroke-width': 2.2 });
      }
    } else if (st !== 'pixie') {
      add('path', { d: 'M14 28c0-14 36-14 36 0v25c-8 4-28 4-36 0z', fill: c1, stroke: ink, 'stroke-width': 2.5 });
    }
    add('circle', { cx: 32, cy: 31, r: 15, fill: '#ffe4cf', stroke: ink, 'stroke-width': 2.2 });
    add('path', { d: 'M16 30c0-13 32-13 32 0-4-6-10-8-16-8s-12 2-16 8z', fill: c1, stroke: ink, 'stroke-width': 2.4 });
  } else if (category === 'outfit') {
    const isPants = ['explorer', 'astronaut', 'tracksuit', 'pajama', 'knight'].includes(st);
    add('path', { d: 'M20 12l12 4 12-4 7 10-7 5-3-5v11H23V22l-3 5-7-5z', fill: c1, stroke: ink, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    if (isPants) {
      add('path', { d: 'M23 33h18l3 24h-9l-3-14-3 14h-9z', fill: c1, stroke: ink, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
    } else {
      add('path', { d: 'M23 33h18l11 23H12z', fill: c1, stroke: ink, 'stroke-width': 2.4, 'stroke-linejoin': 'round' });
      add('path', { d: 'M15 52h34', stroke: c2, 'stroke-width': 4, 'stroke-linecap': 'round' });
    }
    add('rect', { x: 22, y: 31, width: 20, height: 4, rx: 2, fill: c3 });
  } else if (category === 'top') {
    add('path', { d: 'M20 14l12 5 12-5 10 11-7 6-5-5v26H22V26l-5 5-7-6z', fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
    add('path', { d: 'M26 16l6 7 6-7', fill: c2, stroke: ink, 'stroke-width': 2, 'stroke-linejoin': 'round' });
    add('circle', { cx: 32, cy: 33, r: 4, fill: c3 });
  } else if (category === 'bottom') {
    if (st === 'classicSkirt' || st === 'pleatedSkirt' || st === 'tulleSkirt') {
      add('path', { d: 'M21 16h22l11 34H10z', fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
      add('rect', { x: 20, y: 14, width: 24, height: 6, rx: 2, fill: c3, stroke: ink, 'stroke-width': 2 });
      add('path', { d: 'M14 45h36', stroke: c2, 'stroke-width': 3.5, 'stroke-linecap': 'round' });
    } else {
      const isShort = ['shorts', 'sportShorts', 'bloomers', 'overallsShort'].includes(st);
      const yEnd = isShort ? 44 : 56;
      add('path', { d: `M19 16h26l3 ${yEnd - 16}H35l-3-16-3 16H16z`, fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
      add('rect', { x: 18, y: 14, width: 28, height: 6, rx: 2, fill: c2, stroke: ink, 'stroke-width': 2 });
      if (st === 'overalls' || st === 'overallsShort') {
        add('path', { d: 'M24 14V6M40 14V6', stroke: c1, 'stroke-width': 4, 'stroke-linecap': 'round' });
      }
    }
  } else if (category === 'glasses') {
    const lens = item?.lens || '#e8f6ff';
    if (st === 'square' || st === 'shades') {
      add('rect', { x: 8, y: 24, width: 20, height: 15, rx: 3, fill: lens, 'fill-opacity': 0.75, stroke: c1, 'stroke-width': 3.2 });
      add('rect', { x: 36, y: 24, width: 20, height: 15, rx: 3, fill: lens, 'fill-opacity': 0.75, stroke: c1, 'stroke-width': 3.2 });
    } else if (st === 'monocle') {
      add('circle', { cx: 36, cy: 31, r: 12, fill: lens, 'fill-opacity': 0.7, stroke: c1, 'stroke-width': 3.2 });
      add('path', { d: 'M48 34c2 10-2 18-6 22', fill: 'none', stroke: c1, 'stroke-width': 2.2 });
    } else {
      add('circle', { cx: 19, cy: 32, r: 11, fill: lens, 'fill-opacity': 0.72, stroke: c1, 'stroke-width': 3.2 });
      add('circle', { cx: 45, cy: 32, r: 11, fill: lens, 'fill-opacity': 0.72, stroke: c1, 'stroke-width': 3.2 });
    }
    if (st !== 'monocle') add('path', { d: 'M29 31h6', stroke: c1, 'stroke-width': 3.2 });
  } else if (category === 'hat') {
    if (st === 'crown' || st === 'tiara') {
      add('path', { d: 'M12 46l4-22 10 10 6-14 6 14 10-10 4 22z', fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
      add('circle', { cx: 32, cy: 37, r: 4, fill: c2 });
    } else if (st === 'bunnyEars' || st === 'catEars' || st === 'unicorn') {
      add('path', { d: 'M14 48a18 18 0 0 1 36 0', fill: 'none', stroke: c3, 'stroke-width': 4 });
      add('ellipse', { cx: 22, cy: 22, rx: 5, ry: 12, fill: c1, stroke: ink, 'stroke-width': 2.4 });
      add('ellipse', { cx: 42, cy: 22, rx: 5, ry: 12, fill: c1, stroke: ink, 'stroke-width': 2.4 });
    } else if (st === 'halo') {
      add('ellipse', { cx: 32, cy: 32, rx: 20, ry: 8, fill: 'none', stroke: c1, 'stroke-width': 5 });
    } else {
      add('ellipse', { cx: 32, cy: 44, rx: 24, ry: 7, fill: c1, stroke: ink, 'stroke-width': 2.4 });
      add('path', { d: 'M16 42c0-16 32-16 32 0z', fill: c1, stroke: ink, 'stroke-width': 2.4 });
      add('rect', { x: 17, y: 36, width: 30, height: 5, rx: 2, fill: c2 });
    }
  } else if (category === 'shoes') {
    const isBoot = ['boot', 'snowBoot', 'rainBoot', 'hiTop'].includes(st);
    if (isBoot) {
      add('path', { d: 'M18 14h16v22c8 0 16 4 16 12v4H16V14z', fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
      add('rect', { x: 16, y: 12, width: 20, height: 6, rx: 2, fill: c2, stroke: ink, 'stroke-width': 2 });
    } else {
      add('path', { d: 'M14 30h16c4 6 12 8 22 10 2 6-2 12-8 12H14z', fill: c1, stroke: ink, 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
      add('rect', { x: 14, y: 48, width: 36, height: 4, rx: 2, fill: c3 });
      add('circle', { cx: 34, cy: 38, r: 3.5, fill: c2 });
    }
  }
  return svg;
}

/**
 * 建立造型室控制器：
 *   root：#hud；renderer：主場景的 WebGLRenderer；themeColors：小公主代表色；avatarCfg：world.json 的 avatar；
 *   rules：salonRules()；text：config/text.json；econ：economyRules()
 */
export function createSalonUI({ root, renderer, themeColors, avatarCfg, rules, text = {}, econ, costumePicture = null }) {
  const T = () => text.salon || {};
  const ST = () => text.shop || {};
  const coinName = () => econ?.currencyName || '歐巴幣';
  const gemInfo = (code) => econ?.gems?.[code] || { name: code, color: '#7fd4f5' };

  let openOverlay = null;
  let studioState = null;

  function canRender3D() {
    return renderer
      && typeof renderer.readRenderTargetPixels === 'function'
      && typeof renderer.setRenderTarget === 'function'
      && typeof THREE.WebGLRenderTarget === 'function'
      && typeof document !== 'undefined';
  }

  /** 建立造型室專屬 3D 展示台（共用主畫面 renderer，零額外 WebGL context） */
  function createStudio(displayCanvas, initialStyle, initialCostume = null) {
    if (!canRender3D()) return null;
    try {
      const isWebGL2 = !!renderer.capabilities?.isWebGL2;
      const rt = new THREE.WebGLRenderTarget(STAGE_W, STAGE_H, {
        depthBuffer: true,
        stencilBuffer: false,
        samples: isWebGL2 ? 4 : 0,
      });
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight('#fffbf5', '#f2dce6', 1.65));
      const keyLight = new THREE.DirectionalLight('#fff8ee', 2.0);
      keyLight.position.set(2.2, 3.8, 3.6);
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight('#ffd8ec', 0.9);
      rimLight.position.set(-2.5, 2.2, -1.8);
      scene.add(rimLight);

      // 粉嫩旋轉小圓台
      const baseGeo = new THREE.CylinderGeometry(0.68, 0.76, 0.12, 32);
      const baseMat = new THREE.MeshStandardMaterial({ color: '#fff3f8', roughness: 0.45, metalness: 0.08 });
      const ped = new THREE.Mesh(baseGeo, baseMat);
      ped.position.y = -0.06;
      scene.add(ped);
      const ringGeo = new THREE.TorusGeometry(0.70, 0.025, 8, 36);
      const ringMat = new THREE.MeshStandardMaterial({ color: '#ffd366', roughness: 0.3, metalness: 0.45 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.0;
      scene.add(ring);

      const previewPrincess = makePrincess(themeColors, { ...avatarCfg, scale: 1 });
      previewPrincess.applyStyle(initialStyle, rules, initialCostume);
      scene.add(previewPrincess.group);

      const cam = new THREE.PerspectiveCamera(32, STAGE_W / STAGE_H, 0.1, 30);
      const pixels = new Uint8Array(STAGE_W * STAGE_H * 4);
      const ctx = displayCanvas.getContext?.('2d');
      if (!ctx) {
        previewPrincess.dispose?.();
        rt.dispose?.();
        return null;
      }
      const imgData = ctx.createImageData(STAGE_W, STAGE_H);

      let yaw = 0.18;
      let zoomMode = 'face'; // 'face' | 'full'
      let curY = 1.64;
      let curDist = 1.95;
      let curLookY = 1.56;
      let lastFrame = 0;
      let rafId = 0;
      let dirty = true;
      let alive = true;

      function targetCamera() {
        if (zoomMode === 'face') return { y: 1.72, dist: 1.88, lookY: 1.62 };
        return { y: 1.48, dist: 4.15, lookY: 1.02 };
      }

      function renderOnce(dt = 0) {
        if (!alive) return;
        previewPrincess.animate(dt, 0);
        previewPrincess.group.rotation.y = yaw;

        const tg = targetCamera();
        const k = dt > 0 ? Math.min(1, dt * 10) : 1;
        curY += (tg.y - curY) * k;
        curDist += (tg.dist - curDist) * k;
        curLookY += (tg.lookY - curLookY) * k;

        cam.position.set(0, curY, curDist);
        cam.lookAt(0, curLookY, 0);
        cam.updateMatrixWorld(true);

        const prevTarget = renderer.getRenderTarget();
        const prevClearColor = new THREE.Color();
        renderer.getClearColor(prevClearColor);
        const prevClearAlpha = renderer.getClearAlpha();
        const prevAutoClear = renderer.autoClear;
        const prevShadow = renderer.shadowMap.enabled;

        try {
          renderer.autoClear = true;
          renderer.shadowMap.enabled = false;
          renderer.setRenderTarget(rt);
          renderer.setClearColor(0x000000, 0);
          renderer.clear(true, true, false);
          renderer.render(scene, cam);
          renderer.readRenderTargetPixels(rt, 0, 0, STAGE_W, STAGE_H, pixels);

          const out = imgData.data;
          for (let y = 0; y < STAGE_H; y++) {
            const srcRow = (STAGE_H - 1 - y) * STAGE_W * 4;
            const dstRow = y * STAGE_W * 4;
            for (let x = 0; x < STAGE_W * 4; x += 4) {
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
          ctx.putImageData(imgData, 0, 0);
        } finally {
          renderer.setRenderTarget(prevTarget);
          renderer.setClearColor(prevClearColor, prevClearAlpha);
          renderer.autoClear = prevAutoClear;
          renderer.shadowMap.enabled = prevShadow;
        }
      }

      function tick(now) {
        if (!alive) return;
        rafId = requestAnimationFrame(tick);
        const elapsed = lastFrame ? (now - lastFrame) / 1000 : 0.05;
        // 拖曳或切換時立即繪製，平時約 15fps 呈現呼吸與眨眼，平板更省電流暢
        if (dirty || elapsed >= 0.065) {
          lastFrame = now;
          dirty = false;
          renderOnce(Math.min(0.1, elapsed));
        }
      }
      renderOnce(0);
      rafId = requestAnimationFrame(tick);

      return {
        setStyle(s, costume = null) {
          previewPrincess.applyStyle(s, rules, costume);
          dirty = true;
          renderOnce(0);
        },
        setZoom(mode) {
          zoomMode = mode === 'full' ? 'full' : 'face';
          dirty = true;
        },
        rotateBy(dx) {
          yaw += dx * 0.012;
          dirty = true;
          renderOnce(0);
        },
        resetYaw() {
          yaw = 0.18;
          dirty = true;
          renderOnce(0);
        },
        dispose() {
          alive = false;
          if (rafId) cancelAnimationFrame(rafId);
          previewPrincess.dispose?.();
          baseGeo.dispose();
          baseMat.dispose();
          ringGeo.dispose();
          ringMat.dispose();
          rt.dispose?.();
        },
      };
    } catch {
      return null;
    }
  }

  function close() {
    if (studioState) {
      studioState.dispose();
      studioState = null;
    }
    if (openOverlay) {
      openOverlay.remove();
      openOverlay = null;
    }
  }

  /**
   * 打開造型室：
   *   st = { kid, wallet, currentStyle, state, price, short, onApply(draftStyle), onSwitchShopTab(tab), onClose() }
   */
  function open(getState, onClose = () => {}) {
    close();
    let st = getState();
    let saved = normalizeStyle(st.currentStyle, rules);
    let draft = { ...saved };
    const memory = {
      top: saved.top > 0 ? saved.top : rules.defaults.top,
      bottom: saved.bottom > 0 ? saved.bottom : rules.defaults.bottom,
    };

    let groupTab = 'face'; // 'face' | 'cloth' | 'board'（滑板顏色，2026-12-13）
    let boardDraft = st.board ? st.board.current : 0;
    let boardArmed = false;
    let suitDraft = st.suit ? st.suit.current : 0; // 🤿 潛水衣顏色（2026-12-17）
    let suitArmed = false;
    let costumeDraft = st.costume?.current || 0; // 🎁 特殊服裝（2026-12-24）
    let activeCat = 'eye';
    let zoomMode = 'face';
    let armed = false;

    const t = T();
    const catLabels = {
      eye: t.catEye || '眼睛',
      brow: t.catBrow || '眉毛',
      nose: t.catNose || '鼻子',
      mouth: t.catMouth || '嘴巴',
      faceShape: t.catFaceShape || '臉型',
      hair: t.catHair || '髮型',
      outfit: t.catOutfit || '套裝',
      top: t.catTop || '上衣',
      bottom: t.catBottom || '褲子',
      glasses: t.catGlasses || '眼鏡',
      hat: t.catHat || '帽子',
      shoes: t.catShoes || '鞋子',
    };
    const noneLabels = {
      outfit: t.noneOutfit || '不穿套裝',
      glasses: t.noneGlasses || '不戴眼鏡',
      hat: t.noneHat || '不戴帽子',
    };

    const back = el('div', 'salon-back');
    const modal = el('section', 'salon-modal');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', t.title || '造型室');

    // ---------- 頂部標題與商店分頁快捷列 ----------
    const header = el('header', 'salon-head');
    const headLeft = el('div', 'salon-head-left');
    headLeft.append(el('h2', 'salon-title', t.title || '✨ 造型室'));
    const shopSwitch = el('div', 'salon-shop-tabs');
    for (const [code, label] of [
      ['pets', ST().tabPets || '寵物商店'],
      ['items', ST().tabItems || '道具'],
      ['looks', ST().tabLooks || '改變寵物造型'],
    ]) {
      const b = el('button', 'salon-shop-tab', label);
      b.type = 'button';
      b.addEventListener('click', () => {
        close();
        st.onSwitchShopTab?.(code);
      });
      shopSwitch.append(b);
    }
    const curTab = el('span', 'salon-shop-tab on', ST().tabCloset || '✨ 造型室');
    shopSwitch.append(curTab);
    headLeft.append(shopSwitch);

    const closeBtn = el('button', 'btn ghost salon-close', t.close || '回到群島');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => { close(); onClose(); });
    header.append(headLeft, closeBtn);

    // ---------- 主體：左 3D 展示台 ＋ 右造型選單 ----------
    const body = el('div', 'salon-body');

    // 左欄：3D 展示台
    const stageCol = el('div', 'salon-stage-col');
    const stageWrap = el('div', 'salon-stage-wrap');
    const stageCanvas = document.createElement('canvas');
    stageCanvas.className = 'salon-stage-canvas';
    stageCanvas.width = STAGE_W;
    stageCanvas.height = STAGE_H;
    stageWrap.append(stageCanvas);
    stageWrap.append(el('span', 'salon-drag-hint', t.dragHint || '↔ 拖曳可 360° 旋轉小公主'));

    // 拖曳旋轉（滑鼠＋觸控）
    let dragging = false;
    let lastX = 0;
    stageCanvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      stageCanvas.setPointerCapture?.(e.pointerId);
    });
    stageCanvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      studioState?.rotateBy(dx);
    });
    const endDrag = () => { dragging = false; };
    stageCanvas.addEventListener('pointerup', endDrag);
    stageCanvas.addEventListener('pointercancel', endDrag);

    const stageTools = el('div', 'salon-stage-tools');
    const btnZoomFace = el('button', 'salon-tool-btn on', t.zoomFace || '🔍 臉部特寫');
    const btnZoomFull = el('button', 'salon-tool-btn', t.zoomFull || '👗 全身穿搭');
    const btnRandom = el('button', 'salon-tool-btn', t.random || '🎲 隨機試搭');
    const btnReset = el('button', 'salon-tool-btn', t.reset || '↩ 還原');
    for (const b of [btnZoomFace, btnZoomFull, btnRandom, btnReset]) b.type = 'button';

    /** 展示台上穿什麼：特殊服裝頁穿點選的那一套，服裝頁看平常的衣服，其他頁照現在穿的 */
    function showStage() {
      const id = groupTab === 'costume' ? costumeDraft : groupTab === 'cloth' ? 0 : st.costume?.current || 0;
      studioState?.setStyle(draft, st.costume?.list.find((c) => c.id === id) || null);
    }
    function setZoom(mode) {
      zoomMode = mode;
      btnZoomFace.classList.toggle('on', mode === 'face');
      btnZoomFull.classList.toggle('on', mode === 'full');
      studioState?.setZoom(mode);
    }
    btnZoomFace.addEventListener('click', () => setZoom('face'));
    btnZoomFull.addEventListener('click', () => setZoom('full'));
    btnRandom.addEventListener('click', () => {
      if (groupTab === 'costume') { groupTab = 'cloth'; activeCat = 'outfit'; } // 隨機搭的是平常的衣服
      draft = randomStyle(rules);
      if (draft.top > 0) memory.top = draft.top;
      if (draft.bottom > 0) memory.bottom = draft.bottom;
      armed = false;
      showStage();
      renderControls();
      renderFooter();
    });
    btnReset.addEventListener('click', () => {
      draft = { ...saved };
      costumeDraft = st.costume?.current || 0;
      armed = false;
      showStage();
      studioState?.resetYaw();
      renderControls();
      renderFooter();
    });

    stageTools.append(btnZoomFace, btnZoomFull, btnRandom, btnReset);
    stageCol.append(stageWrap, stageTools);

    // 右欄：大分類 → 子分類 → 顏色列 → 20 款網格
    const pickerCol = el('div', 'salon-picker-col');
    const groupBar = el('div', 'salon-group-bar');
    const btnFace = el('button', 'salon-group-btn on', t.groupFace || '😊 臉部造型');
    const btnCloth = el('button', 'salon-group-btn', t.groupCloth || '👗 服裝穿搭');
    btnFace.type = 'button';
    btnCloth.type = 'button';
    groupBar.append(btnFace, btnCloth);
    // 🛹 滑板（2026-12-13）：買了滑板才有這一頁
    const btnBoard = el('button', 'salon-group-btn', t.groupBoard || '🛹 滑板');
    btnBoard.type = 'button';
    if (st.board?.owned) groupBar.append(btnBoard);
    // 🤿 潛水衣（2026-12-17）：登入就有這一頁；還沒領潛水衣可以看顏色，不能換
    const btnSuit = el('button', 'salon-group-btn', t.groupSuit || '🤿 潛水衣');
    btnSuit.type = 'button';
    if (st.suit) groupBar.append(btnSuit);
    // 🎁 特殊服裝（2026-12-24）：聖誕禮物開到的，換上不用錢；還沒開到的可以先試穿看看
    const btnCostume = el('button', 'salon-group-btn', t.groupCostume || '');
    btnCostume.type = 'button';
    if (st.costume?.list.length) groupBar.append(btnCostume);

    const subBar = el('div', 'salon-sub-bar');
    const noteLine = el('p', 'salon-note');
    const colorBar = el('div', 'salon-color-bar');
    const grid = el('div', 'salon-grid');

    pickerCol.append(groupBar, subBar, noteLine, colorBar, grid);
    body.append(stageCol, pickerCol);

    // ---------- 底部結帳列 ----------
    const footer = el('footer', 'salon-footer');

    modal.append(header, body, footer);
    back.append(modal);
    root.append(back);
    openOverlay = back;

    // 啟動 3D 展示台
    studioState = createStudio(stageCanvas, draft, st.costume?.list.find((c) => c.id === st.costume.current) || null);
    if (!studioState) {
      stageWrap.append(el('div', 'salon-no3d', t.no3d || '（3D 預覽載入中）'));
    }

    function selectCategory(cat) {
      activeCat = cat;
      const wantZoom = ['outfit', 'top', 'bottom', 'shoes'].includes(cat) ? 'full' : 'face';
      setZoom(wantZoom);
      renderControls();
    }

    btnBoard.addEventListener('click', () => {
      groupTab = 'board';
      boardDraft = getState().board?.current ?? 0;
      boardArmed = false;
      renderControls();
      renderFooter();
    });
    btnSuit.addEventListener('click', () => {
      groupTab = 'suit';
      suitDraft = getState().suit?.current ?? 0;
      suitArmed = false;
      renderControls();
      renderFooter();
    });
    btnCostume.addEventListener('click', () => {
      st = getState();
      groupTab = 'costume';
      costumeDraft = st.costume.current;
      setZoom('full');
      showStage();
      renderControls();
      renderFooter();
    });
    btnFace.addEventListener('click', () => {
      groupTab = 'face';
      if (!FACE_CATEGORIES.includes(activeCat)) selectCategory('eye');
      else renderControls();
      showStage();
      renderFooter();
    });
    btnCloth.addEventListener('click', () => {
      groupTab = 'cloth';
      if (!CLOTH_CATEGORIES.includes(activeCat)) selectCategory('outfit');
      else renderControls();
      showStage();
      renderFooter();
    });

    function onPick(category, value) {
      if (draft.top > 0) memory.top = draft.top;
      if (draft.bottom > 0) memory.bottom = draft.bottom;
      draft = applyChoice(draft, category, value, rules, memory);
      if (draft.top > 0) memory.top = draft.top;
      if (draft.bottom > 0) memory.bottom = draft.bottom;
      armed = false;
      showStage();
      renderControls();
      renderFooter();
    }

    /** 滑板顏色：12 組卡片（板面＋輪子） */
    function renderBoard() {
      const b = getState().board || { palettes: [], current: 0 };
      subBar.replaceChildren();
      colorBar.hidden = true;
      noteLine.hidden = false;
      noteLine.textContent = t.boardIntro || '';
      grid.replaceChildren();
      b.palettes.forEach((pal, i) => {
        const on = i === boardDraft;
        const card = el('button', 'salon-card board-card' + (on ? ' on' : ''));
        card.type = 'button';
        card.dataset.id = String(i);
        card.setAttribute('aria-pressed', String(on));
        const pic = el('div', 'salon-card-pic');
        pic.append(boardPicture(pal, 64));
        card.append(pic, el('span', 'salon-card-name', pal.name));
        if (i === b.current) card.append(el('span', 'salon-card-now', t.boardNow || ''));
        card.addEventListener('click', () => { boardDraft = i; boardArmed = false; renderBoard(); renderFooter(); });
        grid.append(card);
      });
    }

    /** 潛水衣顏色：12 組卡片（潛水衣、條紋、氧氣筒、蛙鏡） */
    function renderSuit() {
      const d = getState().suit || { palettes: [], current: 0 };
      subBar.replaceChildren();
      colorBar.hidden = true;
      noteLine.hidden = false;
      noteLine.textContent = d.owned ? (t.suitIntro || '') : fill(t.suitLocked || '', { pct: d.pct ?? 50 });
      grid.replaceChildren();
      d.palettes.forEach((pal, i) => {
        const on = i === suitDraft;
        const card = el('button', 'salon-card board-card suit-card' + (on ? ' on' : ''));
        card.type = 'button';
        card.dataset.id = String(i);
        card.setAttribute('aria-pressed', String(on));
        const pic = el('div', 'salon-card-pic');
        pic.append(divePicture({ ...(d.base || {}), ...pal }, 64));
        card.append(pic, el('span', 'salon-card-name', pal.name));
        if (d.owned && i === d.current) card.append(el('span', 'salon-card-now', t.suitNow || ''));
        card.addEventListener('click', () => { suitDraft = i; suitArmed = false; renderSuit(); renderFooter(); });
        grid.append(card);
      });
    }

    /** 🎁 特殊服裝：第一張是「不穿」，後面是每一套（還沒開到的有鎖頭，可以點來試穿） */
    function renderCostume() {
      const c = st.costume;
      subBar.replaceChildren();
      colorBar.hidden = true;
      noteLine.hidden = false;
      noteLine.textContent = fill(t.costumeIntro || '', { n: c.owned.length, all: c.list.length });
      grid.replaceChildren();
      const add = (id, name, pic, extra = '') => {
        const on = id === costumeDraft;
        const card = el('button', 'salon-card costume-card' + extra + (on ? ' on' : ''));
        card.type = 'button';
        card.dataset.id = String(id);
        card.setAttribute('aria-pressed', String(on));
        card.append(pic, el('span', 'salon-card-name', name));
        card.addEventListener('click', () => { costumeDraft = id; showStage(); renderCostume(); renderFooter(); });
        grid.append(card);
        return card;
      };
      const none = add(0, t.costumeNone || '', el('span', 'salon-none-icon', '✕'));
      if (!c.current) none.append(el('span', 'salon-card-now', t.costumeNow || ''));
      for (const it of c.list) {
        const has = c.owned.includes(it.id);
        const pic = el('div', 'costume-pic');
        if (costumePicture) pic.append(costumePicture(it, saved, 92));
        const card = add(it.id, it.name, pic, has ? '' : ' locked');
        if (!has) card.append(el('span', 'salon-card-now not-yet', t.costumeLockTag || ''));
        else if (it.id === c.current) card.append(el('span', 'salon-card-now', t.costumeNow || ''));
      }
    }

    function renderControls() {
      btnCostume.classList.toggle('on', groupTab === 'costume');
      if (groupTab === 'costume') {
        for (const b of [btnFace, btnCloth, btnBoard, btnSuit]) b.classList.remove('on');
        renderCostume();
        return;
      }
      btnSuit.classList.toggle('on', groupTab === 'suit');
      if (groupTab === 'suit') {
        btnFace.classList.remove('on');
        btnCloth.classList.remove('on');
        btnBoard.classList.remove('on');
        renderSuit();
        return;
      }
      btnFace.classList.toggle('on', groupTab === 'face');
      btnCloth.classList.toggle('on', groupTab === 'cloth');
      btnBoard.classList.toggle('on', groupTab === 'board');
      if (groupTab === 'board') { renderBoard(); return; }

      // 子分類頁籤
      const cats = groupTab === 'face' ? FACE_CATEGORIES : CLOTH_CATEGORIES;
      subBar.replaceChildren();
      for (const c of cats) {
        const b = el('button', 'salon-sub-btn' + (c === activeCat ? ' on' : ''), catLabels[c] || c);
        b.type = 'button';
        b.dataset.cat = c;
        b.setAttribute('aria-pressed', String(c === activeCat));
        b.addEventListener('click', () => selectCategory(c));
        subBar.append(b);
      }

      // 套裝與上衣／褲子互斥小提示
      if (groupTab === 'cloth' && st.costume?.current) { // 穿著特殊服裝：平常的衣服在裡面
        noteLine.hidden = false;
        noteLine.textContent = t.costumeOver || '';
      } else if (activeCat === 'outfit') {
        noteLine.hidden = false;
        noteLine.textContent = t.outfitNote || '套裝包含上衣和褲子，穿上套裝會自動卸下原本的上衣與褲子喔！';
      } else if ((activeCat === 'top' || activeCat === 'bottom') && draft.outfit > 0) {
        noteLine.hidden = false;
        noteLine.textContent = t.topBottomNote || '目前穿著套裝，點選上衣或褲子就會自動卸下套裝並換上喔！';
      } else {
        noteLine.hidden = true;
      }

      // 眼睛／髮型自訂顏色列
      if (activeCat === 'eye' || activeCat === 'hair') {
        colorBar.hidden = false;
        colorBar.replaceChildren();
        const isEye = activeCat === 'eye';
        const colorKey = isEye ? 'eyeColor' : 'hairColor';
        const curHex = draft[colorKey];
        const presets = rules.colorPresets[isEye ? 'eye' : 'hair'] || [];

        colorBar.append(el('span', 'salon-color-label', isEye ? (t.eyeColorLabel || '眼睛顏色：') : (t.hairColorLabel || '頭髮顏色：')));
        const swatches = el('div', 'salon-swatches');
        for (const p of presets) {
          const sw = el('button', 'salon-swatch' + (curHex.toLowerCase() === p.hex.toLowerCase() ? ' on' : ''));
          sw.type = 'button';
          sw.title = p.name;
          sw.setAttribute('aria-label', p.name);
          sw.style.background = p.hex;
          sw.addEventListener('click', () => onPick(colorKey, p.hex));
          swatches.append(sw);
        }
        const customWrap = el('label', 'salon-color-custom');
        const customInput = document.createElement('input');
        customInput.type = 'color';
        customInput.value = curHex;
        customInput.setAttribute('aria-label', t.customColor || '自訂顏色');
        customInput.addEventListener('input', (e) => {
          draft = applyChoice(draft, colorKey, e.target.value, rules, memory);
          armed = false;
          showStage();
          renderFooter();
        });
        customInput.addEventListener('change', () => renderControls());
        customWrap.append(customInput, el('span', '', t.customColor || '🎨 自訂顏色'));
        swatches.append(customWrap);
        colorBar.append(swatches);
      } else {
        colorBar.hidden = true;
      }

      // 項目卡片網格（可摘下分類多一張 0 號卡）
      grid.replaceChildren();
      const items = rules.catalog[activeCat] || [];
      if (OPTIONAL_CATEGORIES.includes(activeCat)) {
        const isNone = draft[activeCat] === 0;
        const card = el('button', 'salon-card none-card' + (isNone ? ' on' : ''));
        card.type = 'button';
        card.dataset.id = '0';
        card.setAttribute('aria-pressed', String(isNone));
        card.append(el('span', 'salon-none-icon', '✕'), el('span', 'salon-card-name', noneLabels[activeCat] || '不穿戴'));
        card.addEventListener('click', () => onPick(activeCat, 0));
        grid.append(card);
      }

      for (const it of items) {
        const selected = draft[activeCat] === it.id;
        const card = el('button', 'salon-card' + (selected ? ' on' : ''));
        card.type = 'button';
        card.dataset.id = String(it.id);
        card.setAttribute('aria-pressed', String(selected));
        const pic = el('div', 'salon-card-pic');
        if (['eye', 'brow', 'nose', 'mouth', 'faceShape'].includes(activeCat)) {
          pic.append(drawFaceFeatureIcon(activeCat, it, {
            eyeColor: draft.eyeColor,
            hairColor: draft.hairColor,
            skin: avatarCfg?.skin || '#ffe0c8',
            cheek: avatarCfg?.cheek || '#ff9fb5',
          }));
        } else {
          pic.append(drawItemSvg(activeCat, it, { hairColor: draft.hairColor, theme: themeColors }));
        }
        card.append(pic, el('span', 'salon-card-name', it.name));
        card.addEventListener('click', () => onPick(activeCat, it.id));
        grid.append(card);
      }
    }

    /** 滑板頁的結帳列：價錢和換公主造型一樣 */
    function renderBoardFooter() {
      const b = st.board;
      const cn = coinName();
      const gCode = b.price?.gemCode || 'math';
      const gInfo = gemInfo(gCode);
      const gCount = b.price?.gemCount || 0;
      const priceText = gCount > 0 ? `${b.price.coins} ${cn} ＋ ${gCount} ${gInfo.name}` : `${b.price.coins} ${cn}`;
      footer.replaceChildren();
      const info = el('div', 'salon-foot-info');
      const costRow = el('div', 'salon-cost-line');
      costRow.append(el('strong', '', fill(t.boardCost || '{price}', { price: priceText })));
      const haveRow = el('div', 'salon-have-line');
      haveRow.textContent = fill(t.haveLine || '', { coins: st.wallet?.coins || 0, coin: cn, gemN: st.wallet?.gems?.[gCode] || 0, gem: gInfo.name });
      info.append(costRow, haveRow);
      const act = el('div', 'salon-foot-act');
      const same = boardDraft === b.current;
      if (b.state === 'locked' || b.state === 'notOwned') {
        act.append(el('span', 'salon-warn', t.locked || ''));
      } else if (same) {
        act.append(el('span', 'salon-same', t.boardSame || ''));
      } else if (b.state === 'short') {
        const lacks = [];
        if (b.short?.coins > 0) lacks.push(`${b.short.coins} ${cn}`);
        for (const [k, v] of Object.entries(b.short?.gems || {})) if (v > 0) lacks.push(`${v} 顆${gemInfo(k).name}`);
        const btn = el('button', 'btn salon-apply', fill(t.boardApply || '', { price: priceText }));
        btn.type = 'button';
        btn.disabled = true;
        act.append(el('p', 'salon-warn', fill(t.shortPrompt || '', { short: lacks.join('、') })), btn);
      } else {
        const btn = el('button', 'btn salon-apply' + (boardArmed ? ' sure' : ''), boardArmed ? (t.applySure || '') : fill(t.boardApply || '', { price: priceText }));
        btn.type = 'button';
        btn.addEventListener('click', () => {
          if (!boardArmed) { boardArmed = true; renderFooter(); return; }
          btn.disabled = true;
          b.onApply?.(boardDraft);
          boardArmed = false;
          renderControls();
          renderFooter();
        });
        act.append(btn);
      }
      footer.append(info, act);
    }

    /** 潛水衣頁的結帳列：價錢和換公主造型一樣 */
    function renderSuitFooter() {
      const d = st.suit;
      const cn = coinName();
      const gCode = d.price?.gemCode || 'math';
      const gInfo = gemInfo(gCode);
      const gCount = d.price?.gemCount || 0;
      const priceText = gCount > 0 ? `${d.price.coins} ${cn} ＋ ${gCount} ${gInfo.name}` : `${d.price.coins} ${cn}`;
      footer.replaceChildren();
      const info = el('div', 'salon-foot-info');
      const costRow = el('div', 'salon-cost-line');
      costRow.append(el('strong', '', fill(t.suitCost || '{price}', { price: priceText })));
      const haveRow = el('div', 'salon-have-line');
      haveRow.textContent = fill(t.haveLine || '', { coins: st.wallet?.coins || 0, coin: cn, gemN: st.wallet?.gems?.[gCode] || 0, gem: gInfo.name });
      info.append(costRow, haveRow);
      const act = el('div', 'salon-foot-act');
      const same = suitDraft === d.current;
      if (d.state === 'locked') {
        act.append(el('span', 'salon-warn', t.locked || ''));
      } else if (d.state === 'notOwned') {
        act.append(el('span', 'salon-warn', fill(t.suitLocked || '', { pct: d.pct ?? 50 })));
      } else if (same) {
        act.append(el('span', 'salon-same', t.suitSame || ''));
      } else if (d.state === 'short') {
        const lacks = [];
        if (d.short?.coins > 0) lacks.push(`${d.short.coins} ${cn}`);
        for (const [k, v] of Object.entries(d.short?.gems || {})) if (v > 0) lacks.push(`${v} 顆${gemInfo(k).name}`);
        const btn = el('button', 'btn salon-apply', fill(t.suitApply || '', { price: priceText }));
        btn.type = 'button';
        btn.disabled = true;
        act.append(el('p', 'salon-warn', fill(t.shortPrompt || '', { short: lacks.join('、') })), btn);
      } else {
        const btn = el('button', 'btn salon-apply' + (suitArmed ? ' sure' : ''), suitArmed ? (t.applySure || '') : fill(t.suitApply || '', { price: priceText }));
        btn.type = 'button';
        btn.addEventListener('click', () => {
          if (!suitArmed) { suitArmed = true; renderFooter(); return; }
          btn.disabled = true;
          d.onApply?.(suitDraft);
          suitArmed = false;
          renderControls();
          renderFooter();
        });
        act.append(btn);
      }
      footer.append(info, act);
    }

    /** 特殊服裝的結帳列：不用錢，所以按一次就換 */
    function renderCostumeFooter() {
      const c = st.costume;
      const it = c.list.find((x) => x.id === costumeDraft);
      const info = el('div', 'salon-foot-info');
      const line = el('div', 'salon-cost-line');
      line.append(el('strong', 'costume-free', t.costumeFree || ''));
      info.append(line, el('div', 'salon-have-line', t.costumeFreeSub || ''));
      const act = el('div', 'salon-foot-act');
      if (st.state === 'locked') act.append(el('span', 'salon-warn', t.locked || ''));
      else if (it && !c.owned.includes(it.id)) act.append(el('span', 'salon-warn', t.costumeLocked || ''));
      else if (costumeDraft === c.current) act.append(el('span', 'salon-same', it ? t.costumeSame || '' : t.costumePick || ''));
      else {
        const btn = el('button', 'btn salon-apply', it ? fill(t.costumeApply || '', { name: it.name }) : t.costumeOff || '');
        btn.type = 'button';
        btn.addEventListener('click', () => {
          btn.disabled = true;
          c.onApply?.(costumeDraft);
          renderFooter();
          renderControls();
        });
        act.append(btn);
      }
      footer.replaceChildren(info, act);
    }

    function renderFooter() {
      st = getState();
      if (groupTab === 'costume' && st.costume) { renderCostumeFooter(); return; }
      if (groupTab === 'board' && st.board) { renderBoardFooter(); return; }
      if (groupTab === 'suit' && st.suit) { renderSuitFooter(); return; }
      const cn = coinName();
      const gCode = st.price?.gemCode || 'math';
      const gInfo = gemInfo(gCode);
      const gCount = st.price?.gemCount || 0;
      const priceText = gCount > 0
        ? `${st.price.coins} ${cn} ＋ ${gCount} ${gInfo.name}`
        : `${st.price.coins} ${cn}`;
      const haveCoins = st.wallet?.coins || 0;
      const haveGem = st.wallet?.gems?.[gCode] || 0;
      const changed = diffStyle(draft, saved, rules);
      const isSame = changed.length === 0;

      footer.replaceChildren();

      const info = el('div', 'salon-foot-info');
      const costRow = el('div', 'salon-cost-line');
      costRow.append(el('strong', '', fill(t.costLine || '本次換裝：{price}', { price: priceText })));
      if (!isSame) {
        costRow.append(el('span', 'salon-diff-badge', fill(t.diffBadge || '已調整 {n} 項', { n: changed.length })));
      }
      const haveRow = el('div', 'salon-have-line');
      haveRow.textContent = fill(t.haveLine || '目前持有：{coins} {coin}、{gemN} 顆{gem}（每天不限換裝次數）', {
        coins: haveCoins,
        coin: cn,
        gemN: haveGem,
        gem: gInfo.name,
      });
      info.append(costRow, haveRow);

      const act = el('div', 'salon-foot-act');
      if (st.state === 'locked') {
        const msg = el('span', 'salon-warn', t.locked || '要先登入才能換造型喔！');
        act.append(msg);
      } else if (st.state === 'short') {
        const lacks = [];
        if (st.short?.coins > 0) lacks.push(`${st.short.coins} ${cn}`);
        for (const [k, v] of Object.entries(st.short?.gems || {})) {
          if (v > 0) lacks.push(`${v} 顆${gemInfo(k).name}`);
        }
        const warn = el('p', 'salon-warn', fill(
          t.shortPrompt || '資源還不夠喔（還差 {short}）！快去測驗塔寫題目或玩搶答賽累積資源吧！',
          { short: lacks.join('、') }
        ));
        const btn = el('button', 'btn salon-apply', fill(t.applyBtn || '✨ 換這個造型（{price}）', { price: priceText }));
        btn.type = 'button';
        btn.disabled = true;
        act.append(warn, btn);
      } else if (isSame) {
        act.append(el('span', 'salon-same', t.sameHint || '點選上面任何造型來試穿吧！（目前就是這個造型）'));
      } else {
        const btn = el('button', 'btn salon-apply' + (armed ? ' sure' : ''), armed
          ? (t.applySure || '確定要換嗎？再按一次')
          : fill(t.applyBtn || '✨ 換這個造型（{price}）', { price: priceText }));
        btn.type = 'button';
        btn.addEventListener('click', () => {
          if (!armed) {
            armed = true;
            renderFooter();
            return;
          }
          btn.disabled = true;
          const ok = st.onApply?.(draft);
          if (ok) {
            saved = { ...draft };
            armed = false;
            renderFooter();
            renderControls();
          } else {
            armed = false;
            renderFooter();
          }
        });
        act.append(btn);
      }

      footer.append(info, act);
    }

    back.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
        onClose();
        return;
      }
      e.stopPropagation();
    });

    renderControls();
    renderFooter();
    closeBtn.focus();
  }

  return {
    open,
    close,
    get isOpen() { return !!openOverlay; },
  };
}
