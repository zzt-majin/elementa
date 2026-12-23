// world/fx.js
// 光影、草、海水、沙灘共用的小工具（2026-12-22）：花紋圖、時間和風、柔和的陰影邊。花紋怎麼算在 engine/look.js。
// 假的 three.js（檢查工具）沒有這些功能，會直接跳過，畫面還是出得來。
import * as THREE from 'three';
import { noiseTile } from '../engine/look.js';

/** 每一格更新一次，草、水、雲都看這裡；天氣會改 wind（風）和 dim（海水、島邊的霧多亮） */
export const fx = { time: { value: 0 }, wind: { value: 1 }, dim: { value: 1 }, noise: { value: null } };

export const canShade = typeof THREE.DataTexture === 'function' && typeof THREE.ShaderMaterial === 'function' && !!THREE.ShaderChunk;

export function noiseTexture() {
  if (!canShade) return null;
  if (!fx.noise.value) {
    const size = 256;
    const t = new THREE.DataTexture(noiseTile(size), size, size, THREE.RGBAFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    fx.noise.value = t;
  }
  return fx.noise.value;
}

/**
 * 在 three.js 的材質裡多加幾行：
 *   key 材質的名字（一樣的會共用）；uniforms 多的數字；vertex／fragment：{ 'project_vertex': '接在這一段後面的程式' }
 */
export function patchMat(material, key, { uniforms = {}, vertexHead = '', vertex = {}, fragmentHead = '', fragment = {} }) {
  if (!canShade) return material;
  noiseTexture();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { fxTime: fx.time, fxWind: fx.wind, fxNoise: fx.noise }, uniforms);
    const add = (src, head, parts) => {
      let s = src.replace('#include <common>', `#include <common>\nuniform float fxTime;\nuniform float fxWind;\n${head}`);
      for (const [name, code] of Object.entries(parts)) s = s.replace(`#include <${name}>`, `#include <${name}>\n${code}`);
      return s;
    };
    shader.vertexShader = add(shader.vertexShader, vertexHead, vertex);
    shader.fragmentShader = add(shader.fragmentShader, 'uniform sampler2D fxNoise;\n' + fragmentHead, fragment);
  };
  material.customProgramCacheKey = () => 'fx-' + key;
  return material;
}

let softened = false;
/** three.js 的陰影邊每一點都用不同的亂數，看起來一顆一顆的；改成固定的，邊邊就平順 */
export function softShadowEdges() {
  const chunk = THREE.ShaderChunk;
  if (softened || !chunk?.shadowmap_pars_fragment) return;
  softened = true;
  chunk.shadowmap_pars_fragment = chunk.shadowmap_pars_fragment
    .replaceAll('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * 6.28318530718;', 'float phi = 0.6;');
}
