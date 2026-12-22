// world/sky.js
// 天空（2026-12-22 家長 ok）：上深下淺的藍、慢慢飄的雲、太陽旁邊亮一點；全部用程式算，不用圖檔。
// 顏色在 config/world.json 的 look.day；setMood 可以換一種天空（之後的天氣和日夜用）。
import * as THREE from 'three';
import { fx, canShade, noiseTexture } from './fx.js';

const VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4( mat3( modelViewMatrix ) ) * vec4( position, 1.0 );
  gl_Position = p.xyww; // 永遠在最遠的地方
}`;
const FRAG = `
varying vec3 vDir;
uniform sampler2D fxNoise;
uniform float fxTime, clouds, speed;
uniform vec3 zenith, horizon, cloud, cloudShade, sunColor, sunDir;
float puff( vec2 q ) { return texture2D( fxNoise, q ).r * 0.72 + texture2D( fxNoise, q * 2.7 + 0.31 ).r * 0.28; }
void main() {
  vec3 d = normalize( vDir );
  float y = max( d.y, 0.0 );
  vec3 c = mix( horizon, zenith, pow( smoothstep( 0.0, 0.8, y ), 0.62 ) );
  float s = max( dot( d, sunDir ), 0.0 );
  c += sunColor * ( pow( s, 900.0 ) * 0.9 + pow( s, 24.0 ) * 0.10 );
  if ( clouds > 0.0 && d.y > 0.0 ) {
    vec2 q = d.xz / ( y + 0.22 ) * 0.16 + vec2( speed, speed * 0.4 ) * fxTime;
    float k = puff( q );
    float edge = 0.80 - clouds * 0.5;
    float m = smoothstep( edge, edge + 0.16, k ) * smoothstep( 0.03, 0.16, y );
    float lit = smoothstep( -0.10, 0.10, k - puff( q + sunDir.xz * 0.022 ) );
    c = mix( c, mix( cloudShade, cloud, lit * 0.75 + 0.25 ), m * 0.94 );
  }
  gl_FragColor = vec4( c, 1.0 );
}`;

/** 顏色照螢幕的數字用（不轉換），才會和霧的顏色一樣 */
const raw = (hex) => {
  const v = parseInt(String(hex).slice(1), 16);
  return new THREE.Vector3(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
};

/** 回傳 { mesh, setMood(mood) }；做不出來（檢查工具）回傳 null，用原本的漸層 */
export function makeSky(sunAt, speed) {
  if (!canShade) return null;
  noiseTexture();
  const u = {
    fxTime: fx.time, fxNoise: fx.noise, speed: { value: speed }, clouds: { value: 0 },
    zenith: { value: raw('#000000') }, horizon: { value: raw('#000000') }, cloud: { value: raw('#000000') }, cloudShade: { value: raw('#000000') }, sunColor: { value: raw('#000000') },
    sunDir: { value: sunAt.clone().normalize() },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 20),
    new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }),
  );
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 50; // 最後才畫，被房子、草地擋住的地方就不用算
  mesh.raycast = () => {};
  return {
    mesh,
    setMood(m) {
      for (const k of ['zenith', 'horizon', 'cloud', 'cloudShade']) u[k].value.copy(raw(m[k]));
      u.sunColor.value.copy(raw(m.sun));
      u.clouds.value = m.clouds;
    },
  };
}

/** 給金色皇冠、海面照的「周圍」：上面是天空、下面是草地沙灘。每換一種天空才算一次 */
export function makeSurroundings(renderer, mood) {
  if (!canShade || typeof THREE.PMREMGenerator !== 'function' || !(mood.reflect > 0)) return null;
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, mood.zenith);
  g.addColorStop(0.46, mood.horizon);
  g.addColorStop(0.5, '#ffffff');
  g.addColorStop(0.54, mood.ambientGround);
  g.addColorStop(1, '#a9bf86');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(10, 24, 16);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide });
  const tiny = new THREE.Scene();
  tiny.add(new THREE.Mesh(geo, mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const target = pm.fromScene(tiny, 0.03);
  pm.dispose();
  geo.dispose();
  mat.dispose();
  tex.dispose();
  return target;
}
