// world/grass.js
// 草地上的草（2026-12-22 家長 ok）：短短的、圓圓的，被風吹會輕輕搖。一座島一次畫完，離得遠就畫少一點。
// 長在哪裡在 engine/look.js 的 grassSpots；數字在 config/world.json 的 look.grass。
import * as THREE from 'three';
import { mixHex } from './buildings.js';
import { canShade, patchMat } from './fx.js';

let tuft = null;
/** 一叢 3 片草：高 1、寬約 1，之後照大小縮放。底下的顏色和草地一樣，上面亮一點 */
function tuftGeo() {
  if (tuft) return tuft;
  const pos = [];
  const color = [];
  const index = [];
  for (let b = 0; b < 3; b++) {
    const a = b * 2.1 + 0.4;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const h = [1, 0.78, 0.88][b];
    const at = pos.length / 3;
    // [左右多寬, 多高, 往外倒多少]：尖端留一點寬度，看起來圓圓的
    for (const [w, y, out] of [[0.15, -0.06, 0.12], [0.16, 0.5, 0.26], [0.055, 1, 0.52]]) {
      for (const s of [-1, 1]) {
        pos.push(cx * out - cz * w * s, y * h, cz * out + cx * w * s);
        const k = 0.9 + 0.22 * Math.max(0, y);
        color.push(k, k, k * 0.97);
      }
    }
    index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2, at + 2, at + 3, at + 4, at + 3, at + 5, at + 4);
  }
  tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tuft.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // 都朝上：亮度和草地一樣
  tuft.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  tuft.setIndex(index);
  return tuft;
}

let mat = null;
function grassMat(sway) {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
  return patchMat(mat, 'grass', {
    uniforms: { sway: { value: sway } },
    vertexHead: 'uniform float sway;',
    vertex: {
      begin_vertex: `
        vec3 root = instanceMatrix[3].xyz;
        float gust = sin( fxTime * 1.7 + root.x * 0.35 + root.z * 0.22 ) + 0.5 * sin( fxTime * 3.1 + root.x * 0.9 - root.z * 0.6 );
        mat3 turn = mat3( instanceMatrix );
        transformed += ( vec3( 1.0, 0.0, 0.4 ) * turn ) * gust * sway * fxWind * transformed.y * transformed.y / max( dot( turn[0], turn[0] ), 0.0001 ); // 大家往同一個方向倒`,
    },
    // 兩面都當成朝上，背面才不會變黑
    fragment: { normal_fragment_begin: 'normal = normalize( vNormal );' },
  });
}

/** 一座島的草；spots 是 grassSpots 算好的。做不出來回傳 null */
export function makeGrass(spots, { top, height, sway, grass, grassDark }) {
  if (!canShade || typeof THREE.InstancedMesh !== 'function' || !spots.length) return null;
  const im = new THREE.InstancedMesh(tuftGeo(), grassMat(sway), spots.length);
  const o = new THREE.Object3D();
  const cols = [0, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Color(mixHex(mixHex(grassDark, grass, 0.6), mixHex(grass, '#f0ffb0', 0.16), t)));
  spots.forEach((p, i) => {
    o.position.set(p.x, top, p.z);
    o.rotation.y = p.a;
    o.scale.set(height * p.s, height * p.s * 0.9, height * p.s);
    o.updateMatrix();
    im.setMatrixAt(i, o.matrix);
    im.setColorAt(i, cols[Math.min(4, Math.floor(p.c * 5))]);
  });
  im.receiveShadow = true;
  im.raycast = () => {}; // 點草地走路不會被草擋住
  im.userData.full = spots.length;
  return im;
}
