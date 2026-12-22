// avatar/seal.js
// 衣服、帽子、頭髮不破洞（2026-12-22 家長：衣服會變透明）。不 import three，Node 可以直接測。
// 3D 的一片東西平常只畫「外面」，從背面或下面看就是空的，看起來像破洞、變透明。
// 開口的形狀（沒有蓋子的圓筒和圓錐、半顆球、平面）用兩面都畫的材質，封起來的形狀照舊（比較省）。

const FULL = Math.PI * 2 - 1e-3;
const DOUBLE = 2; // THREE.DoubleSide

/** 這個形狀是不是有開口（看得到裡面） */
export function isOpenGeo(geo) {
  const p = geo?.parameters || {};
  switch (geo?.type) {
    case 'CylinderGeometry':
    case 'ConeGeometry':
      return !!p.openEnded || (p.thetaLength ?? FULL + 1) < FULL;
    case 'SphereGeometry':
      return (p.phiLength ?? FULL + 1) < FULL || (p.thetaLength ?? Math.PI) < Math.PI - 1e-3;
    case 'PlaneGeometry':
    case 'CircleGeometry':
    case 'RingGeometry':
    case 'ShapeGeometry':
      return true;
    default:
      return false;
  }
}

/** 給這個形狀用的材質：有開口就換成兩面都畫的同色材質（同一個材質只複製一次） */
export function sealMat(geo, material) {
  if (!material || material.side === DOUBLE || !isOpenGeo(geo) || typeof material.clone !== 'function') return material;
  const box = material.userData || (material.userData = {});
  if (!box.twin) {
    const twin = material.clone();
    twin.userData = {};
    twin.side = DOUBLE;
    box.twin = twin;
  }
  return box.twin;
}
