// engine/bake.js
// 把很多小零件的形狀烤成一個（2026-12-22，畫面變順）。純計算，不 import three，Node 可以直接測。
// 顯示卡一次畫一個大東西，比分幾千次畫小東西快很多。位置、方向、大小先算進頂點裡，顏色也寫在頂點上，看起來一樣。

/** 4×4 矩陣（three.js 的順序：一行一行直的放）左上 3×3 的行列式；小於 0 是鏡像 */
export function det3(m) {
  return m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
}

/**
 * parts：[{ position, normal, uv?, index?, matrix（16 個數字）, color: [r, g, b] }]
 * opts.uv：要不要留貼圖座標。回傳 { position, normal, color, uv?, index }（都是一長串數字的陣列）
 */
export function bakeParts(parts, { uv = false } = {}) {
  let nv = 0;
  let ni = 0;
  for (const p of parts) {
    nv += p.position.length / 3;
    ni += p.index ? p.index.length : p.position.length / 3;
  }
  const position = new Float32Array(nv * 3);
  const normal = new Float32Array(nv * 3);
  const color = new Float32Array(nv * 3);
  const uvs = uv ? new Float32Array(nv * 2) : null;
  const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let i = 0;
  for (const p of parts) {
    const m = p.matrix;
    const flip = det3(m) < 0; // 鏡像：三角形的方向要反過來，不然會變成只看得到裡面
    const s = flip ? -1 : 1;
    // 法線用「餘因子矩陣」轉，壓扁、拉長的零件光影才會對
    const n00 = (m[5] * m[10] - m[6] * m[9]) * s; const n10 = (m[6] * m[8] - m[4] * m[10]) * s; const n20 = (m[4] * m[9] - m[5] * m[8]) * s;
    const n01 = (m[2] * m[9] - m[1] * m[10]) * s; const n11 = (m[0] * m[10] - m[2] * m[8]) * s; const n21 = (m[1] * m[8] - m[0] * m[9]) * s;
    const n02 = (m[1] * m[6] - m[2] * m[5]) * s; const n12 = (m[2] * m[4] - m[0] * m[6]) * s; const n22 = (m[0] * m[5] - m[1] * m[4]) * s;
    const count = p.position.length / 3;
    for (let k = 0; k < count; k++) {
      const x = p.position[k * 3]; const y = p.position[k * 3 + 1]; const z = p.position[k * 3 + 2];
      const o = (v + k) * 3;
      position[o] = m[0] * x + m[4] * y + m[8] * z + m[12];
      position[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      position[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      const a = p.normal[k * 3]; const b = p.normal[k * 3 + 1]; const c = p.normal[k * 3 + 2];
      const nx = n00 * a + n01 * b + n02 * c;
      const ny = n10 * a + n11 * b + n12 * c;
      const nz = n20 * a + n21 * b + n22 * c;
      const len = Math.hypot(nx, ny, nz) || 1;
      normal[o] = nx / len; normal[o + 1] = ny / len; normal[o + 2] = nz / len;
      color[o] = p.color[0]; color[o + 1] = p.color[1]; color[o + 2] = p.color[2];
      if (uvs && p.uv) { uvs[(v + k) * 2] = p.uv[k * 2]; uvs[(v + k) * 2 + 1] = p.uv[k * 2 + 1]; }
    }
    const len = p.index ? p.index.length : count;
    for (let k = 0; k < len; k += 3) {
      const at = (q) => v + (p.index ? p.index[q] : q);
      index[i++] = at(k);
      index[i++] = at(flip ? k + 2 : k + 1);
      index[i++] = at(flip ? k + 1 : k + 2);
    }
    v += count;
  }
  return { position, normal, color, ...(uvs ? { uv: uvs } : {}), index };
}

/** 粗糙度接近的材質放在一起：'gloss' 亮亮的（水果、金屬球）、'matte' 霧霧的（木頭、葉子、布） */
export function finishOf(roughness = 1, metalness = 0) {
  return metalness > 0.25 ? 'metal' : roughness < 0.5 ? 'gloss' : 'matte';
}

/** 小花、草叢、貝殼要不要畫：鏡頭離島邊超過 far 公尺就太小看不到，不畫 */
export function decorSeen(cam, island, far) {
  return Math.hypot(cam.x - island.x, cam.z - island.z, cam.y) - island.r <= far;
}
