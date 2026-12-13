// world/skateboard3d.js
// 滑板的 3D 模型（2026-12-13，原創）：圓頭的板子＋中間一條條紋＋兩組輪架、四個輪子。
// 放在小公主的 group 裡（跟著走、跟著轉），板面頂端在 y = 0（小公主的腳底），所以踩上去時小公主要抬高 lift。
// 顏色：{ deck 板面, stripe 條紋, wheel 輪子 }（config/toys.json 的 skateboard.palettes）。
import * as THREE from 'three';
import { smoothMat } from './buildings.js';

const LEN = 0.78; // 板子長（往前 +z）
const WID = 0.27;
const THICK = 0.035;
const WHEEL_R = 0.045;

export function createSkateboard(colors = {}) {
  const group = new THREE.Group();
  group.name = 'skateboard';
  const deckMat = () => smoothMat(colors.deck || '#ff8fb1');
  // 板子：中間一塊＋前後兩個半圓頭
  const mid = new THREE.Mesh(new THREE.BoxGeometry(WID, THICK, LEN - WID), deckMat());
  mid.position.y = -THICK / 2;
  const noseGeo = new THREE.CylinderGeometry(WID / 2, WID / 2, THICK, 20, 1, false, 0, Math.PI);
  const nose = new THREE.Mesh(noseGeo, deckMat());
  nose.position.set(0, -THICK / 2, (LEN - WID) / 2);
  nose.rotation.y = -Math.PI / 2;
  const tail = new THREE.Mesh(noseGeo, deckMat());
  tail.position.set(0, -THICK / 2, -(LEN - WID) / 2);
  tail.rotation.y = Math.PI / 2;
  // 條紋（板面上薄薄一條）
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(WID * 0.28, 0.004, LEN * 0.82), smoothMat(colors.stripe || '#ffffff'));
  stripe.position.y = 0.001;
  // 輪架和輪子
  const truckMat = smoothMat('#9aa6b2');
  const wheels = [];
  const parts = [mid, nose, tail, stripe];
  for (const z of [LEN * 0.32, -LEN * 0.32]) {
    const truck = new THREE.Mesh(new THREE.BoxGeometry(WID * 0.9, 0.022, 0.05), truckMat);
    truck.position.set(0, -THICK - 0.014, z);
    parts.push(truck);
    for (const x of [WID * 0.4, -WID * 0.4]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.045, 14), smoothMat(colors.wheel || '#ffd166'));
      w.rotation.z = Math.PI / 2;
      w.position.set(x, -THICK - 0.025 - WHEEL_R + 0.02, z);
      wheels.push(w);
      parts.push(w);
    }
  }
  group.add(...parts);
  group.visible = false;
  let roll = 0;
  return {
    group,
    /** 換顏色 */
    setColors(c = {}) {
      colors = { ...colors, ...c };
      for (const m of [mid, nose, tail]) m.material = deckMat();
      stripe.material = smoothMat(colors.stripe || '#ffffff');
      for (const w of wheels) w.material = smoothMat(colors.wheel || '#ffd166');
    },
    /** 每一格：speed 每秒幾公尺，輪子跟著轉 */
    update(dt, speed) {
      roll += (Number(speed) || 0) * Math.min(dt, 0.1) / WHEEL_R;
      for (const w of wheels) w.rotation.x = roll;
    },
    show(on) { group.visible = !!on; },
  };
}
