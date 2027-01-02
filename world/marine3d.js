// world/marine3d.js
// 鯨魚、海豚、大彩虹的 3D 樣子（2027-01-01 家長看示意圖 ok）。全部自己用程式組的，沒有外部素材。
// 長度都是 1、臉朝 +z，用的時候再放大；怎麼游、怎麼跳在 engine/sea-life.js，畫面在 world/sea-life.js。
import * as THREE from 'three';
import { mergeStatic } from './merge.js';

const TAU = Math.PI * 2;
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra });

/** 長條身體：profile 是 [[z, 半徑, 中心高度, 寬度倍數]]，背和肚子不同色 */
function bodyGeo(profile, back, belly, line, seg, steps) {
  const n = profile.length - 1;
  const at = (i) => profile[Math.max(0, Math.min(n, i))];
  const curve = (i) => { // 通過每一點的平滑曲線（Catmull-Rom）
    const f = (i / steps) * n;
    const a = Math.min(n - 1, Math.floor(f));
    const t = f - a;
    return [0, 1, 2, 3].map((j) => {
      const [p0, p1, p2, p3] = [at(a - 1)[j], at(a)[j], at(a + 1)[j], at(a + 2)[j]];
      return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    });
  };
  const pos = []; const col = []; const idx = [];
  const cb = new THREE.Color(back); const cl = new THREE.Color(belly); const c = new THREE.Color();
  for (let i = 0; i <= steps; i++) {
    const [z, r0, y, w] = curve(i);
    const r = Math.max(0.0001, r0);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU;
      const up = Math.cos(a);
      pos.push(Math.sin(a) * r * w, y + up * r, z);
      c.copy(cl).lerp(cb, THREE.MathUtils.smoothstep(up, line - 0.1, line + 0.1));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j; const b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function fin(points, depth, color) {
  const s = new THREE.Shape();
  s.moveTo(...points[0]);
  for (let i = 1; i < points.length; i += 2) s.quadraticCurveTo(...points[i], ...points[i + 1]);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.5, bevelSize: depth * 0.5, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, std(color, { side: THREE.DoubleSide }));
}
/** 水平的尾鰭，往 -z 張開 */
function fluke(w, color) {
  const m = fin([[0, 0], [w * 0.3, w * 0.02], [w, w * 0.42], [w * 0.55, w * 0.36], [0, w * 0.3], [-w * 0.55, w * 0.36], [-w, w * 0.42], [-w * 0.3, w * 0.02], [0, 0]], w * 0.05, color);
  m.rotation.x = -Math.PI / 2;
  const g = new THREE.Group();
  g.name = 'fluke'; // 會動
  g.add(m);
  return g;
}
function addEye(g, r, x, y, z) {
  const e = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), std('#2b2233', { roughness: 0.2 }));
  e.position.set(x, y, z);
  const d = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 8, 6), std('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.5 }));
  d.position.set(x + Math.sign(x) * r * 0.62, y + r * 0.45, z + r * 0.5);
  g.add(e, d);
}
function addBlush(g, r, x, y, z) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), std('#ffadc0'));
  b.scale.set(0.38, 0.6, 1);
  b.position.set(x, y, z);
  g.add(b);
}
function finish(g) {
  mergeStatic(g);
  g.traverse((o) => { o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; });
  return g;
}

/** 鯨魚：噴水孔在 WHALE_BLOW */
export const WHALE_BLOW = [0, 0.165, 0.24];
export function makeWhale() {
  const g = new THREE.Group();
  const BACK = '#86b9e6';
  const prof = [[0.5, 0, -0.01, 1.15], [0.485, 0.06, -0.01, 1.15], [0.42, 0.125, 0, 1.15], [0.28, 0.165, 0, 1.12], [0.1, 0.165, 0, 1.08], [-0.1, 0.125, 0.008, 1], [-0.28, 0.07, 0.03, 0.9], [-0.42, 0.034, 0.055, 0.8], [-0.5, 0.018, 0.07, 0.8]];
  g.add(new THREE.Mesh(bodyGeo(prof, BACK, '#f6fbff', -0.12, 36, 48), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })));
  const fl = fluke(0.17, BACK);
  fl.position.set(0, 0.07, -0.47);
  fl.rotation.x = 0.35;
  g.add(fl);
  for (const s of [-1, 1]) {
    const f = fin([[0, 0], [0.1, 0.03], [0.24, -0.03], [0.2, -0.075], [0.02, -0.075], [0, -0.06], [0, 0]], 0.014, BACK);
    f.scale.x = s;
    f.position.set(s * 0.155, -0.05, 0.2);
    f.rotation.set(0.5, s * 0.5, s * -0.45);
    g.add(f);
    addEye(g, 0.017, s * 0.166, 0, 0.345);
    addBlush(g, 0.02, s * 0.176, -0.04, 0.318);
  }
  const d = fin([[0, 0], [0.01, 0.05], [-0.045, 0.06], [-0.05, 0.02], [-0.085, 0], [-0.04, 0], [0, 0]], 0.012, BACK);
  d.rotation.y = -Math.PI / 2;
  d.position.set(0, 0.115, -0.12);
  g.add(d);
  // 嘴巴的線、肚子的摺線
  const tube = (pts, r, c) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 6), std(c));
  const mouth = [];
  for (let i = 0; i <= 24; i++) { const a = -1.28 + (2.56 * i) / 24; mouth.push([Math.sin(a) * 0.187, -0.03 - Math.cos(a) * 0.012 + Math.abs(a) * 0.006, 0.305 + Math.cos(a) * 0.19]); }
  g.add(tube(mouth, 0.0035, '#2f547f'));
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.24;
    const P = [];
    for (let k = 0; k <= 10; k++) { const z = 0.42 - k * 0.034; const r = 0.125 + 0.042 * Math.sin(Math.min(1, (0.42 - z) / 0.16) * 1.57); P.push([Math.sin(a) * r * 1.13, -Math.cos(a) * r - 0.001, z]); }
    g.add(tube(P, 0.0025, '#b9d3e6'));
  }
  const hole = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.006, 6, 14), std('#37618f'));
  hole.rotation.x = Math.PI / 2;
  hole.position.set(0, WHALE_BLOW[1] - 0.001, WHALE_BLOW[2]);
  g.add(hole);
  return finish(g);
}

/** 海豚 */
export const DOLPHIN_COLORS = ['#6fa3c9', '#7fb2d6', '#5f93bd', '#8abbe0', '#75aacf'];
export function makeDolphin(back = DOLPHIN_COLORS[0]) {
  const g = new THREE.Group();
  const prof = [[0.5, 0, -0.035, 1], [0.49, 0.018, -0.035, 1.2], [0.42, 0.026, -0.03, 1.25], [0.375, 0.055, -0.012, 1.05], [0.32, 0.085, 0, 1], [0.18, 0.118, 0, 1], [0.02, 0.118, 0, 0.98], [-0.16, 0.082, 0.004, 0.9], [-0.33, 0.038, 0.01, 0.8], [-0.47, 0.014, 0.015, 0.9]];
  g.add(new THREE.Mesh(bodyGeo(prof, back, '#f4f9fc', -0.2, 24, 40), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 })));
  const fl = fluke(0.16, back);
  fl.position.set(0, 0.015, -0.44);
  g.add(fl);
  const d = fin([[0, 0], [0, 0.09], [-0.09, 0.13], [-0.075, 0.04], [-0.14, 0], [-0.07, -0.01], [0, 0]], 0.014, back);
  d.rotation.y = -Math.PI / 2;
  d.position.set(0, 0.105, 0.07);
  g.add(d);
  for (const s of [-1, 1]) {
    const f = fin([[0, 0], [0.07, 0], [0.15, -0.07], [0.08, -0.07], [0, -0.055], [0, -0.03], [0, 0]], 0.012, back);
    f.scale.x = s;
    f.position.set(s * 0.1, -0.04, 0.2);
    f.rotation.set(0.5, s * 0.6, s * -0.6);
    g.add(f);
    addEye(g, 0.014, s * 0.073, 0.012, 0.34);
    addBlush(g, 0.014, s * 0.083, -0.02, 0.315);
  }
  return finish(g);
}

/** 大彩虹：半圓，中心在海平面；userData.alpha.value 是多清楚 */
export function makeRainbow(r, w) {
  const alpha = { value: 0 };
  const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 96, 1, 0, Math.PI), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { r: { value: r }, w: { value: w }, alpha },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `varying vec2 p; uniform float r, w, alpha;
      vec3 pick( float t ) {
        vec3 c[7];
        c[0] = vec3(.72,.47,.95); c[1] = vec3(.42,.5,1.); c[2] = vec3(.35,.78,1.); c[3] = vec3(.42,.92,.55); c[4] = vec3(1.,.93,.4); c[5] = vec3(1.,.68,.32); c[6] = vec3(1.,.42,.46);
        float f = clamp( t, 0., .999 ) * 6.; int i = int( f ); float k = smoothstep( .2, .8, fract( f ) );
        vec3 a = c[0], b = c[1];
        for ( int j = 0; j < 6; j ++ ) { if ( j == i ) { a = c[j]; b = c[j+1]; } }
        return mix( a, b, k );
      }
      void main() {
        float t = ( length( p ) - ( r - w ) ) / w;
        float e = smoothstep( 0., .12, t ) * smoothstep( 1., .88, t );
        gl_FragColor = vec4( pick( t ), alpha * e * smoothstep( 0., r * .12, p.y ) );
      }`,
  }));
  m.renderOrder = 3;
  m.raycast = () => {};
  m.userData.alpha = alpha;
  return m;
}
