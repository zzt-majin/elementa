// world/rain.js
// 雨和強風時飛的葉子（2026-12-22）：幾百個小方片一次畫完，位置在顯示卡上算，跟著鏡頭走，所以走到哪都有。
// 多大、多斜由 world/scene.js 照天氣設定（engine/weather.js 的 skyMood）。
import * as THREE from 'three';
import { fx, canShade } from './fx.js';

const VERT = `
attribute vec3 seed;
uniform float fxTime;
uniform vec3 box, vel;
uniform vec2 size;
varying float vSoft;
varying vec3 vSeed;
varying vec2 vAt;
void main() {
  vec3 p = seed * box + vel * fxTime * ( 0.85 + 0.3 * seed.x );
  #ifdef LEAF
    p.y += sin( fxTime * 2.0 + seed.z * 40.0 ) * 0.5;
  #endif
  p = cameraPosition + mod( p - cameraPosition, box ) - box * 0.5;
  vec3 eye = cameraPosition - p;
  float far = length( eye );
  #ifdef LEAF
    float a = fxTime * ( 3.0 + seed.y * 4.0 ) + seed.x * 30.0;
    vec3 u = vec3( cos( a ), sin( a ) * 0.7, sin( a * 0.7 ) );
    vec3 v = normalize( cross( u, eye ) );
    u = normalize( u );
  #else
    vec3 v = normalize( vel );
    vec3 u = normalize( cross( v, eye ) );
  #endif
  p += u * position.x * size.x + v * position.y * size.y;
  vSoft = smoothstep( 1.2, 4.0, far ) * ( 1.0 - smoothstep( box.x * 0.38, box.x * 0.5, far ) );
  vSeed = seed;
  vAt = position.xy * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`;
const FRAG = `
uniform vec3 color;
uniform float alpha;
varying float vSoft;
varying vec3 vSeed;
varying vec2 vAt;
void main() {
  #ifdef LEAF
    if ( abs( vAt.y ) > 1.0 - vAt.x * vAt.x ) discard;
    vec3 c = mix( vec3( 0.55, 0.74, 0.30 ), vec3( 0.93, 0.70, 0.30 ), vSeed.y ) * color;
    gl_FragColor = vec4( c, alpha * vSoft );
  #else
    gl_FragColor = vec4( color, alpha * vSoft * ( 1.0 - vAt.y * vAt.y ) * ( 1.0 - abs( vAt.x ) * 0.6 ) );
  #endif
}`;

function makeBits(count, { box, size, leaf }) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(count * 3);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 3));
  geo.instanceCount = 0;
  const u = {
    fxTime: fx.time, box: { value: new THREE.Vector3(...box) }, vel: { value: new THREE.Vector3(0, -1, 0) },
    size: { value: new THREE.Vector2(...size) }, color: { value: new THREE.Vector3(1, 1, 1) }, alpha: { value: 0 },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, vertexShader: VERT, fragmentShader: FRAG, defines: leaf ? { LEAF: '' } : {},
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 60; // 天空畫完再畫
  mesh.raycast = () => {};
  return { mesh, geo, u, count };
}

/** 回傳 { group, set({ rain, windy, light }) }；做不出來（檢查工具）回傳 null */
export function makeRain({ drops = 0, leaves = 0 } = {}) {
  if (!canShade || typeof THREE.InstancedBufferGeometry !== 'function') return null;
  const group = new THREE.Group();
  group.name = 'rain';
  const wet = makeBits(drops, { box: [28, 16, 28], size: [0.034, 0.75] });
  const leaf = makeBits(leaves, { box: [32, 8, 32], size: [0.24, 0.13], leaf: true });
  leaf.u.vel.value.set(8.5, -0.5, 3.2);
  group.add(wet.mesh, leaf.mesh);
  let blowing = null;
  return {
    group,
    /** rain 雨多大 0～1、gale 風多強 0～1（斜斜的雨、葉子）、light 雨滴的顏色 [r, g, b] */
    set({ rain = 0, windy = false, gale = 0, light = [1, 1, 1] }) {
      if (windy !== blowing) { blowing = windy; wet.u.vel.value.set(windy ? 7 : 1.2, -15, windy ? 2.6 : 0.5); }
      wet.geo.instanceCount = Math.round(wet.count * Math.min(1, rain));
      wet.mesh.visible = wet.geo.instanceCount > 0;
      wet.u.alpha.value = 0.42 + 0.23 * rain;
      wet.u.color.value.set(...light);
      leaf.geo.instanceCount = Math.round(leaf.count * Math.min(1, gale));
      leaf.mesh.visible = leaf.geo.instanceCount > 0;
      leaf.u.alpha.value = 0.95;
      leaf.u.color.value.set(...light);
    },
  };
}
