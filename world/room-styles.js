// world/room-styles.js
// 小木屋「改變設計」的牆壁、地板圖案（2026-12-23，全部用程式畫，沒有用外面的圖片）。
// 每一種樣式 { p: 畫法, c: [底色, …] } 寫在 config/home.json 的 styles；一張圖 256×256，會重複貼滿整面。
import * as THREE from 'three';

const S = 256;
const TAU = Math.PI * 2;
const dot = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill(); };
function star(x, a, b, r) {
  x.beginPath();
  for (let i = 0; i < 10; i++) { const q = (i * TAU) / 10 - Math.PI / 2; const s = i % 2 ? r * 0.48 : r; x[i ? 'lineTo' : 'moveTo'](a + Math.cos(q) * s, b + Math.sin(q) * s); }
  x.closePath(); x.fill();
}
function heart(x, a, b, r) {
  x.beginPath(); x.moveTo(a, b + r);
  x.bezierCurveTo(a - r * 2, b - r * 0.4, a - r * 0.8, b - r * 1.5, a, b - r * 0.4);
  x.bezierCurveTo(a + r * 0.8, b - r * 1.5, a + r * 2, b - r * 0.4, a, b + r);
  x.fill();
}
function flower(x, a, b, r, petal, mid) {
  x.fillStyle = petal;
  for (let i = 0; i < 5; i++) dot(x, a + Math.cos((i * TAU) / 5 - 1.57) * r * 0.62, b + Math.sin((i * TAU) / 5 - 1.57) * r * 0.62, r * 0.46);
  x.fillStyle = mid; dot(x, a, b, r * 0.36);
}
function cloud(x, a, b, r) { dot(x, a, b, r); dot(x, a - r * 1.1, b + r * 0.3, r * 0.7); dot(x, a + r * 1.1, b + r * 0.3, r * 0.7); x.fillRect(a - r * 1.1, b + r * 0.3, r * 2.2, r * 0.7); }
function bow(x, a, b, r) {
  for (const s of [-1, 1]) {
    x.beginPath(); x.moveTo(a, b);
    x.quadraticCurveTo(a + s * r * 0.7, b - r, a + s * r * 1.3, b - r * 0.6);
    x.quadraticCurveTo(a + s * r * 1.5, b, a + s * r * 1.3, b + r * 0.6);
    x.quadraticCurveTo(a + s * r * 0.7, b + r, a, b);
    x.fill();
  }
  dot(x, a, b, r * 0.32);
}
/** 大的畫在兩個角、小的畫在另外兩個角 */
const twoSizes = (draw, big, small) => (x, c) => {
  x.fillStyle = c[1]; draw(x, 64, 64, big); draw(x, 192, 192, big);
  x.fillStyle = c[2]; draw(x, 192, 64, small); draw(x, 64, 192, small);
};
const shade = (h, k) => '#' + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0')).join('');
/** 固定的亂數：每次畫出來都一樣 */
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

const PAINT = {
  plain: () => {},
  stripe: (x, c) => { x.fillStyle = c[1]; for (let i = 0; i < 4; i++) x.fillRect(i * 64, 0, 32, S); },
  dots: (x, c) => { x.fillStyle = c[1]; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) dot(x, i * 64 + (j % 2 ? 48 : 16), j * 64 + 32, 9); },
  stars: twoSizes(star, 26, 15),
  hearts: twoSizes(heart, 20, 13),
  bows: twoSizes(bow, 25, 15),
  flowers: (x, c) => { flower(x, 64, 64, 34, c[1], c[2]); flower(x, 192, 192, 34, c[3], c[4]); flower(x, 192, 64, 22, c[5], c[6]); flower(x, 64, 192, 22, c[7], c[8]); },
  clouds: (x, c) => { x.fillStyle = c[1]; cloud(x, 64, 64, 20); cloud(x, 192, 192, 20); },
  check: (x, c) => { x.fillStyle = c[1]; for (let i = 0; i < 2; i++) { x.fillRect(i * 128, 0, 64, S); x.fillRect(0, i * 128, S, 64); } },
  waves: (x, c) => {
    x.lineWidth = 9;
    for (let j = 0; j < 4; j++) { x.strokeStyle = c[1 + (j % 2)]; x.beginPath(); for (let i = 0; i <= S; i += 4) x.lineTo(i, j * 64 + 32 + Math.sin((i / S) * TAU * 2) * 12); x.stroke(); }
  },
  wood: (x, c) => {
    for (let i = 0; i < 4; i++) {
      x.fillStyle = shade(c[0], [1, 0.94, 1.04, 0.97][i]); x.fillRect(i * 64, 0, 64, S);
      x.fillStyle = shade(c[0], 0.76); x.fillRect(i * 64, 0, 3, S); x.fillRect(i * 64, [40, 170, 100, 225][i], 64, 3);
      x.strokeStyle = shade(c[0], 0.88); x.lineWidth = 1.5;
      for (let k = 0; k < 2; k++) { x.beginPath(); for (let y = 0; y <= S; y += 8) x.lineTo(i * 64 + 20 + k * 24 + Math.sin((y / S) * TAU + i) * 4, y); x.stroke(); }
    }
  },
  herring: (x, c) => { // 人字拼：左右兩排斜斜的木板，181×181 剛好接得起來
    for (let r = -2; r < 10; r++) for (const s of [0, 1]) {
      x.save(); x.translate(s ? 90.5 : 0, r * 45.25); x.transform(1, s ? -1 : 1, 0, 1, 0, s ? 90.5 : 0);
      x.fillStyle = shade(c[0], [1, 0.9, 1.06, 0.95][(r + 4 + s * 2) % 4]); x.fillRect(0, 0, 90.5, 45.25);
      x.strokeStyle = shade(c[0], 0.7); x.lineWidth = 2.5; x.strokeRect(0, 0, 90.5, 45.25);
      x.restore();
    }
  },
  tile: (x, c) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      x.fillStyle = shade(c[0], (i + j) % 2 ? 0.97 : 1.02); x.fillRect(i * 128, j * 128, 128, 128);
      x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(i * 128 + 14, j * 128 + 14); x.lineTo(i * 128 + 60, j * 128 + 14); x.lineTo(i * 128 + 14, j * 128 + 60); x.fill();
    }
    x.fillStyle = shade(c[0], 0.8);
    for (let i = 0; i < 2; i++) { x.fillRect(i * 128 - 2, 0, 5, S); x.fillRect(0, i * 128 - 2, S, 5); }
  },
  chess: (x, c) => { x.fillStyle = c[1]; x.fillRect(0, 0, 128, 128); x.fillRect(128, 128, 128, 128); },
  carpet: (x, c) => {
    const r = seeded(3);
    x.lineWidth = 2;
    for (let i = 0; i < 2600; i++) { x.strokeStyle = shade(c[0], 0.86 + r() * 0.24); const a = r() * S, b = r() * S; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 8 - 4, b + r() * 8 - 4); x.stroke(); }
  },
  grass: (x, c) => {
    const r = seeded(9);
    x.lineWidth = 2.5;
    for (let i = 0; i < 900; i++) { x.strokeStyle = c[1 + (i % 3)]; const a = r() * S, b = r() * S; x.beginPath(); x.moveTo(a, b); x.lineTo(a + r() * 6 - 3, b - 9); x.stroke(); }
    flower(x, 60, 70, 13, c[4], c[5]); flower(x, 190, 150, 13, c[6], c[7]); flower(x, 90, 205, 11, c[8], c[9]);
  },
  night: (x, c) => {
    const r = seeded(5);
    for (let i = 0; i < 46; i++) { x.fillStyle = c[1 + (i % 3)]; dot(x, r() * S, r() * S, 1 + r() * 2.2); }
    x.fillStyle = c[4]; star(x, 70, 80, 17); star(x, 190, 180, 12);
    x.fillStyle = c[5]; star(x, 190, 60, 9);
  },
};
const SIZE = { herring: 181 };

/** 一種樣式畫成一張可以重複貼的圖 */
export function paintStyle(def) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE[def.p] || S;
  const x = cv.getContext('2d');
  if (x) { x.fillStyle = def.c?.[0] || '#ffffff'; x.fillRect(0, 0, cv.width, cv.height); (PAINT[def.p] || PAINT.plain)(x, def.c || []); }
  return cv;
}

/** 面板上的小圖（data URL）；scale 越小看到越多 */
const pics = new Map();
export function stylePicture(def, w = 144, h = 96, scale = 0.42) {
  if (pics.has(def)) return pics.get(def);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  if (x) { x.scale(scale, scale); x.fillStyle = x.createPattern(paintStyle(def), 'repeat'); x.fillRect(0, 0, w / scale, h / scale); }
  const url = cv.toDataURL('image/png');
  pics.set(def, url);
  return url;
}

/** 牆壁、地板的材質（同一種只做一次）。貼幾次由模型的 UV 決定（tileBox） */
const mats = new Map();
export function styleMat(def, extra = {}) {
  if (mats.has(def)) return mats.get(def);
  const map = new THREE.CanvasTexture(paintStyle(def));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, ...extra });
  mats.set(def, m);
  return m;
}

/** 方塊的每一面都照公尺貼圖：per 公尺貼一張（長的牆、短的牆圖案一樣大） */
export function tileBox(mesh, w, h, d, per) {
  const uv = mesh.geometry.attributes?.uv;
  if (!uv) return mesh;
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const [a, b] = size[Math.floor(i / 4)] || [1, 1]; uv.setXY(i, (uv.getX(i) * a) / per, (uv.getY(i) * b) / per); }
  uv.needsUpdate = true;
  return mesh;
}
