// avatar/face-draw.js
// 小公主臉部 Canvas 繪製引擎（2026-12-03 造型室擴充）：
//   - 原創繪本風 2D Canvas 繪製，零外部圖片、零版權問題。
//   - 支援眼睛 20 種（含自訂虹膜顏色與自動眨眼）、眉毛 20 種、鼻子 20 種、嘴巴 20 種、臉型腮紅與小裝飾 20 種。
//   - 同樣提供 drawFaceFeaturePreview() 給造型室按鈕畫出清晰小預覽圖，保證所見即所得。

export function shadeHex(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return hex || '#888888';
  const n = parseInt(m[1], 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return '#' + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
}

export function mixHex(a, b, t) {
  const pa = /^#?([0-9a-f]{6})$/i.exec(String(a || ''));
  const pb = /^#?([0-9a-f]{6})$/i.exec(String(b || ''));
  if (!pa || !pb) return a || b || '#ffffff';
  const na = parseInt(pa[1], 16);
  const nb = parseInt(pb[1], 16);
  const ch = (s) => Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
}

function hexToRgb(hex, fb = [255, 159, 181]) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return fb;
  return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
}

function drawStar(ctx, x, y, rOuter, rInner, points = 4) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHeart(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y + size * 0.4);
  ctx.bezierCurveTo(x - size, y - size * 0.25, x - size * 0.55, y - size * 0.95, x, y - size * 0.35);
  ctx.bezierCurveTo(x + size * 0.55, y - size * 0.95, x + size, y - size * 0.25, x, y + size * 0.4);
  ctx.closePath();
  ctx.fill();
}

/** 畫腮紅與臉型小裝飾（20 種臉型搭配） */
export function drawCheekAndMark(ctx, cx, cy, faceShape = {}, cheekHex = '#ff9fb5') {
  const cheekType = faceShape.cheek || 'soft';
  const mark = faceShape.mark || 'none';

  const palette = {
    soft: cheekHex,
    round: '#ff96b0',
    oval: '#ffa6b8',
    apple: '#ff8aa8',
    peach: '#ffa688',
    pink: '#ff8eb6',
    rose: '#f4789c',
    coral: '#ff9484',
    subtle: '#ffb8c6',
    peachWide: '#ffa288',
    warm: '#f28b74',
    drunk: '#ff7e9e',
    doll: '#ff88ab',
  };
  const [cr, cg, cb] = hexToRgb(palette[cheekType] || cheekHex);
  const alpha = cheekType === 'subtle' ? 0.34 : (cheekType === 'doll' || cheekType === 'drunk' || cheekType === 'apple') ? 0.68 : 0.54;
  const rx = cheekType === 'peachWide' ? 40 : cheekType === 'round' || cheekType === 'doll' ? 28 : 32;
  const ry = cheekType === 'round' || cheekType === 'doll' ? 26 : 21;

  for (const s of [-1, 1]) {
    const bx = cx + s * 98;
    const by = cy + 44;
    const rg = ctx.createRadialGradient(bx, by, 3, bx, by, Math.max(rx, ry));
    rg.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha})`);
    rg.addColorStop(0.6, `rgba(${cr},${cg},${cb},${alpha * 0.4})`);
    rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (cheekType === 'drunk') {
    const rg = ctx.createRadialGradient(cx, cy + 38, 4, cx, cy + 38, 62);
    rg.addColorStop(0, `rgba(${cr},${cg},${cb},0.34)`);
    rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 38, 64, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 可愛小裝飾（雀斑、酒窩、星星、愛心、小貓鬍鬚、淚痣、OK繃、亮光、彩虹）
  if (mark === 'freckles') {
    ctx.fillStyle = 'rgba(176, 108, 76, 0.55)';
    for (const s of [-1, 1]) {
      for (const [dx, dy] of [[86, 36], [98, 42], [108, 35], [94, 50], [106, 48]]) {
        ctx.beginPath();
        ctx.arc(cx + s * dx, cy + dy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (mark === 'dimples') {
    ctx.strokeStyle = 'rgba(205, 118, 128, 0.65)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * 44, cy + 56, 6, s < 0 ? Math.PI * 0.7 : -Math.PI * 0.3, s < 0 ? Math.PI * 1.3 : Math.PI * 0.3);
      ctx.stroke();
    }
  } else if (mark === 'star') {
    ctx.fillStyle = '#ffd54d';
    drawStar(ctx, cx + 98, cy + 44, 11, 4.8, 5);
    ctx.fillStyle = '#fff9d6';
    drawStar(ctx, cx + 82, cy + 54, 5.5, 2.4, 4);
  } else if (mark === 'heart') {
    ctx.fillStyle = '#ff6a98';
    drawHeart(ctx, cx + 96, cy + 45, 9.5);
  } else if (mark === 'whiskers') {
    ctx.strokeStyle = 'rgba(116, 76, 84, 0.55)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      for (const [y1, y2] of [[36, 33], [46, 46], [56, 59]]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 80, cy + y1);
        ctx.lineTo(cx + s * 116, cy + y2);
        ctx.stroke();
      }
    }
  } else if (mark === 'mole') {
    ctx.fillStyle = '#5a3a3e';
    ctx.beginPath();
    ctx.arc(cx + 78, cy + 42, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (mark === 'bandaid') {
    ctx.save();
    ctx.translate(cx + 96, cy + 42);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#ffdfc4';
    ctx.strokeStyle = '#d8a684';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect?.(-18, -8, 36, 16, 6);
    if (!ctx.roundRect) ctx.rect(-18, -8, 36, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5ea';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
  } else if (mark === 'sparkle') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const s of [-1, 1]) {
      drawStar(ctx, cx + s * 98, cy + 36, 7, 2.2, 4);
      ctx.beginPath();
      ctx.arc(cx + s * 86, cy + 48, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mark === 'rainbow') {
    const cols = ['#ff7a8a', '#ffd05c', '#6ad49a', '#6eb8ff'];
    for (let i = 0; i < cols.length; i++) {
      ctx.strokeStyle = cols[i];
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx + 98, cy + 52, 16 - i * 3.2, Math.PI, 0);
      ctx.stroke();
    }
  }
}

/** 繪製眉毛（20 種） */
export function drawBrow(ctx, ex, eyeY, s, shape, hairHex) {
  const color = shadeHex(hairHex || '#7a4a32', 0.82);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const y = eyeY - 36;

  switch (shape) {
    case 'flat':
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex - s * 17, y + 1);
      ctx.lineTo(ex + s * 17, y);
      ctx.stroke();
      break;
    case 'perky':
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex - s * 16, y + 3);
      ctx.quadraticCurveTo(ex, y - 5, ex + s * 17, y - 6);
      ctx.stroke();
      break;
    case 'droop':
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * 15, y - 3);
      ctx.quadraticCurveTo(ex, y - 4, ex + s * 17, y + 5);
      ctx.stroke();
      break;
    case 'willow':
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(ex - s * 19, y + 3);
      ctx.quadraticCurveTo(ex, y - 8, ex + s * 20, y + 2);
      ctx.stroke();
      break;
    case 'dot':
      ctx.beginPath();
      ctx.ellipse(ex, y - 1, 7.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'short':
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(ex - s * 10, y);
      ctx.quadraticCurveTo(ex, y - 4, ex + s * 10, y + 1);
      ctx.stroke();
      break;
    case 'bold':
      ctx.lineWidth = 7.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * 17, y + 2);
      ctx.lineTo(ex + s * 5, y - 4);
      ctx.lineTo(ex + s * 18, y);
      ctx.stroke();
      break;
    case 'arch':
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(ex - s * 17, y + 4);
      ctx.quadraticCurveTo(ex + s * 2, y - 13, ex + s * 18, y + 2);
      ctx.stroke();
      break;
    case 'shy':
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(ex - s * 16, y - 6);
      ctx.quadraticCurveTo(ex, y - 1, ex + s * 16, y + 6);
      ctx.stroke();
      break;
    case 'smirk':
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      if (s > 0) {
        ctx.moveTo(ex - 16, y + 2);
        ctx.quadraticCurveTo(ex, y - 11, ex + 17, y - 4);
      } else {
        ctx.moveTo(ex + 16, y + 1);
        ctx.lineTo(ex - 16, y + 2);
      }
      ctx.stroke();
      break;
    case 'catTail':
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * 16, y + 2);
      ctx.quadraticCurveTo(ex + s * 2, y - 6, ex + s * 16, y - 1);
      ctx.lineTo(ex + s * 21, y - 6);
      ctx.stroke();
      break;
    case 'fluffy':
      ctx.lineWidth = 7.2;
      ctx.beginPath();
      ctx.moveTo(ex - s * 14, y + 1);
      ctx.quadraticCurveTo(ex, y - 6, ex + s * 14, y + 1);
      ctx.stroke();
      break;
    case 'slimArch':
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(ex - s * 18, y + 4);
      ctx.quadraticCurveTo(ex + s * 3, y - 10, ex + s * 19, y + 1);
      ctx.stroke();
      break;
    case 'angled':
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * 17, y + 6);
      ctx.lineTo(ex + s * 17, y - 6);
      ctx.stroke();
      break;
    case 'elf':
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex - s * 15, y + 4);
      ctx.lineTo(ex + s * 8, y - 7);
      ctx.lineTo(ex + s * 20, y - 2);
      ctx.stroke();
      break;
    case 'soft':
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ex - s * 15, y + 1);
      ctx.quadraticCurveTo(ex, y - 5, ex + s * 15, y + 1);
      ctx.stroke();
      break;
    case 'wave':
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(ex - s * 17, y + 2);
      ctx.bezierCurveTo(ex - s * 6, y - 8, ex + s * 6, y + 6, ex + s * 17, y - 4);
      ctx.stroke();
      break;
    case 'starDot':
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex - s * 15, y + 1);
      ctx.quadraticCurveTo(ex, y - 6, ex + s * 12, y - 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex + s * 18, y - 3, 2.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'royal':
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(ex - s * 18, y + 2);
      ctx.quadraticCurveTo(ex - s * 2, y - 7, ex + s * 18, y - 2);
      ctx.stroke();
      break;
    default: // classic
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(ex - s * 16, y + 1);
      ctx.quadraticCurveTo(ex, y - 6, ex + s * 16, y + 3);
      ctx.stroke();
  }
  ctx.restore();
}

/** 繪製眼睛（20 種＋自動眨眼＋自訂虹膜顏色） */
export function drawEye(ctx, ex, eyeY, s, shape, eyeHex, closed = false) {
  const eye = eyeHex || '#4a3343';
  const eyeDark = shadeHex(eye, 0.52);
  const eyeLight = mixHex(eye, '#ffffff', 0.44);
  const pupilCol = shadeHex(eye, 0.34);

  // 閉眼瞬間 或 純笑眼造型
  if (closed || shape === 'smileArc' || (shape === 'wink' && s > 0)) {
    ctx.save();
    ctx.strokeStyle = eyeDark;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (shape === 'wink' && !closed) {
      ctx.moveTo(ex - 16, eyeY - 2);
      ctx.quadraticCurveTo(ex, eyeY - 14, ex + 18, eyeY + 2);
    } else if (shape === 'smileArc' && !closed) {
      ctx.arc(ex, eyeY + 12, 21, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.arc(ex, eyeY + 8, 20, Math.PI * 1.15, Math.PI * 1.85);
    }
    ctx.stroke();
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(ex + s * 17, eyeY - 1);
    ctx.lineTo(ex + s * 24, eyeY - 6);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 甜美豆豆眼（極簡可愛系）
  if (shape === 'dot') {
    ctx.save();
    ctx.fillStyle = eyeDark;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 2, 13, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 3, 9.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 4, eyeY - 4, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 決定眼眶比例與傾斜角
  let rx = 23;
  let ry = 27;
  let irisRx = 19.5;
  let irisRy = 24;
  let tilt = 0;
  let sleepyTop = 0;

  if (shape === 'cat') { rx = 24; ry = 23; irisRx = 18; irisRy = 20; tilt = s * -0.18; }
  else if (shape === 'droopy') { rx = 23; ry = 25; irisRx = 19; irisRy = 22; tilt = s * 0.16; }
  else if (shape === 'round' || shape === 'deer') { rx = 26; ry = 28; irisRx = 22; irisRy = 25; }
  else if (shape === 'almond') { rx = 25; ry = 20; irisRx = 18; irisRy = 18; tilt = s * -0.15; }
  else if (shape === 'sleepy') { rx = 23; ry = 24; irisRx = 18.5; irisRy = 21; sleepyTop = 0.42; }
  else if (shape === 'sharp') { rx = 25; ry = 18; irisRx = 16; irisRy = 16; tilt = s * -0.12; }
  else if (shape === 'clear') { rx = 24; ry = 24; irisRx = 18; irisRy = 21; }
  else if (shape === 'gentle') { rx = 22; ry = 24; irisRx = 18; irisRy = 20; tilt = s * 0.08; }

  ctx.save();
  ctx.translate(ex, eyeY);
  ctx.rotate(tilt);

  // 1. 眼白
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 裁切在眼白範圍內畫虹膜、瞳孔、反光
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - 0.5, ry - 0.5, 0, 0, Math.PI * 2);
  ctx.clip();

  // 虹膜漸層
  const ig = ctx.createLinearGradient(0, -irisRy, 0, irisRy);
  ig.addColorStop(0, eyeDark);
  ig.addColorStop(0.55, eye);
  ig.addColorStop(1, eyeLight);
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.ellipse(0, 1, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // 特殊虹膜紋理（寶石、花瓣、星河、魔法環）
  if (shape === 'gem') {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.stroke();
  } else if (shape === 'flower') {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 9, 2 + Math.sin(a) * 9, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (shape === 'magic') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 2, 13, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 瞳孔
  ctx.fillStyle = pupilCol;
  if (shape === 'cat') {
    ctx.beginPath();
    ctx.ellipse(0, 1, 5.2, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 1, irisRx * 0.48, irisRy * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 下緣柔和反光月牙
  ctx.fillStyle = shape === 'clear' ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.34)';
  ctx.beginPath();
  ctx.ellipse(0, irisRy * 0.58, irisRx * 0.56, irisRy * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  // 眼神高光（依眼型變化：星星、愛心、星河、小鹿大光點…）
  ctx.fillStyle = '#ffffff';
  if (shape === 'star') {
    drawStar(ctx, -6, -8, 8.5, 3.4, 4);
    ctx.fillStyle = '#fff8c8';
    drawStar(ctx, 7, 7, 5, 2.2, 4);
  } else if (shape === 'heart') {
    ctx.fillStyle = '#fff5f8';
    drawHeart(ctx, -5, -6, 7.5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(7.5, 8, 3.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'galaxy') {
    drawStar(ctx, -6, -9, 7, 2.8, 4);
    drawStar(ctx, 6, -4, 4.5, 1.8, 4);
    ctx.beginPath();
    ctx.arc(-2, 8, 3.6, 0, Math.PI * 2);
    ctx.arc(8, 7, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'deer') {
    ctx.beginPath();
    ctx.arc(-8, -9, 8.5, 0, Math.PI * 2);
    ctx.arc(8, 8, 4.2, 0, Math.PI * 2);
    ctx.arc(-10, 5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'magic') {
    drawStar(ctx, 0, 1, 7, 2.5, 4);
    ctx.beginPath();
    ctx.arc(-8, -9, 5.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(-7, -8, 6.8, 0, Math.PI * 2);
    ctx.arc(7.5, 8, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 慵懶半瞇上眼皮遮罩
  if (sleepyTop > 0) {
    ctx.fillStyle = 'rgba(255, 224, 200, 0.92)';
    ctx.fillRect(-rx - 2, -ry - 2, (rx + 2) * 2, ry * (1 + sleepyTop) * 0.52);
  }

  ctx.restore();

  // 3. 上眼線與睫毛
  ctx.strokeStyle = eyeDark;
  ctx.lineCap = 'round';
  ctx.lineWidth = shape === 'lash' || shape === 'cat' || shape === 'almond' ? 7.6 : 6.4;
  ctx.beginPath();
  if (sleepyTop > 0) {
    ctx.moveTo(-rx, -ry * 0.22);
    ctx.quadraticCurveTo(0, -ry * 0.34, rx, -ry * 0.22);
  } else {
    ctx.ellipse(0, 1, rx + 0.5, ry - 0.5, 0, Math.PI * 1.12, Math.PI * 1.88);
  }
  ctx.stroke();

  // 外眼角睫毛（依風格單根、雙根、三根濃睫）
  ctx.lineWidth = 4.4;
  if (shape === 'lash' || shape === 'flower' || shape === 'gem') {
    for (const [ox, oy, dx, dy] of [[18, -12, 8, -7], [21, -5, 9, -4], [20, 3, 7, 1]]) {
      ctx.beginPath();
      ctx.moveTo(s * ox, oy);
      ctx.lineTo(s * (ox + dx), oy + dy);
      ctx.stroke();
    }
  } else if (shape === 'cat' || shape === 'almond' || shape === 'sharp') {
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(s * (rx - 4), -8);
    ctx.lineTo(s * (rx + 9), -16);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(s * (rx - 3), -10);
    ctx.lineTo(s * (rx + 4), -15);
    ctx.stroke();
  }

  // 溫柔下眼線點綴
  if (shape === 'gentle' || shape === 'almond' || shape === 'lash') {
    ctx.strokeStyle = shadeHex(eyeDark, 1.1);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 2, rx - 3, ry - 2, 0, Math.PI * 0.25, Math.PI * 0.75);
    ctx.stroke();
  }

  ctx.restore();
}

/** 繪製鼻子（20 種） */
export function drawNose(ctx, cx, cy, shape, skinHex) {
  const shade = shadeHex(skinHex || '#ffe0c8', 0.86);
  const deep = shadeHex(skinHex || '#ffe0c8', 0.72);
  const y = cy + 34;

  ctx.save();
  ctx.strokeStyle = deep;
  ctx.fillStyle = shade;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (shape) {
    case 'tiny':
      ctx.beginPath();
      ctx.arc(cx, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'button':
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(cx, y + 1, 5.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(cx - 1.5, y - 0.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'line':
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, y - 6);
      ctx.lineTo(cx, y + 4);
      ctx.stroke();
      break;
    case 'angle':
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 1, y - 6);
      ctx.lineTo(cx - 3, y + 2);
      ctx.lineTo(cx + 2, y + 4);
      ctx.stroke();
      break;
    case 'glow': {
      const rg = ctx.createRadialGradient(cx, y, 1, cx, y, 9);
      rg.addColorStop(0, 'rgba(255, 165, 175, 0.52)');
      rg.addColorStop(1, 'rgba(255, 165, 175, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, y - 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'curve':
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, y, 4.5, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      break;
    case 'catPink':
      ctx.fillStyle = '#f48ca4';
      ctx.beginPath();
      ctx.moveTo(cx - 5, y - 2);
      ctx.lineTo(cx + 5, y - 2);
      ctx.lineTo(cx, y + 4);
      ctx.closePath();
      ctx.fill();
      break;
    case 'bunny':
      ctx.fillStyle = '#ff98b2';
      drawHeart(ctx, cx, y + 2, 5.2);
      break;
    case 'bear':
      ctx.fillStyle = '#6c4842';
      ctx.beginPath();
      ctx.ellipse(cx, y + 1, 6.2, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(cx - 2, y - 0.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'bridge':
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 1, y - 8);
      ctx.quadraticCurveTo(cx - 3, y, cx + 1, y + 4);
      ctx.stroke();
      break;
    case 'doubleDot':
      ctx.fillStyle = deep;
      ctx.beginPath();
      ctx.arc(cx - 3.2, y + 1, 1.7, 0, Math.PI * 2);
      ctx.arc(cx + 3.2, y + 1, 1.7, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'hook':
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx, y - 5);
      ctx.quadraticCurveTo(cx + 4, y + 2, cx - 2, y + 4);
      ctx.stroke();
      break;
    case 'drop':
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(cx, y - 5);
      ctx.quadraticCurveTo(cx + 5, y + 3, cx, y + 5);
      ctx.quadraticCurveTo(cx - 5, y + 3, cx, y - 5);
      ctx.fill();
      break;
    case 'shadow':
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(cx - 5, y + 3);
      ctx.quadraticCurveTo(cx, y - 2, cx + 5, y + 3);
      ctx.quadraticCurveTo(cx, y + 6, cx - 5, y + 3);
      ctx.fill();
      break;
    case 'roundBtn':
      ctx.strokeStyle = deep;
      ctx.lineWidth = 2.4;
      ctx.fillStyle = shadeHex(skinHex || '#ffe0c8', 0.94);
      ctx.beginPath();
      ctx.arc(cx, y + 1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'highlight':
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(cx, y, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.ellipse(cx, y + 3, 3.5, 1.6, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'rosy': {
      const rg = ctx.createRadialGradient(cx, y + 1, 2, cx, y + 1, 12);
      rg.addColorStop(0, 'rgba(255, 120, 146, 0.62)');
      rg.addColorStop(1, 'rgba(255, 120, 146, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(cx, y + 1, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'elle':
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - 1, y - 5);
      ctx.lineTo(cx - 2, y + 3);
      ctx.lineTo(cx + 3, y + 3);
      ctx.stroke();
      break;
    case 'minimal':
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(cx, y, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    default: // classic
      ctx.beginPath();
      ctx.ellipse(cx, y, 4, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
  }
  ctx.restore();
}

/** 繪製嘴巴（20 種） */
export function drawMouth(ctx, cx, cy, shape) {
  const lip = '#d96b80';
  const deep = '#b2435c';
  const inner = '#e85b74';
  const tongue = '#ff96a8';
  const y = cy + 54;

  ctx.save();
  ctx.strokeStyle = lip;
  ctx.fillStyle = lip;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.8;

  switch (shape) {
    case 'cat':
      ctx.beginPath();
      ctx.arc(cx - 7.5, y - 2, 7.5, Math.PI * 0.1, Math.PI * 0.92);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 7.5, y - 2, 7.5, Math.PI * 0.08, Math.PI * 0.9);
      ctx.stroke();
      break;
    case 'grin':
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - 16, y - 4);
      ctx.lineTo(cx + 16, y - 4);
      ctx.arc(cx, y - 4, 16, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'openHappy':
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.moveTo(cx - 16, y - 5);
      ctx.lineTo(cx + 16, y - 5);
      ctx.arc(cx, y - 5, 16, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = tongue;
      ctx.beginPath();
      ctx.ellipse(cx, y + 6, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'tongue':
      ctx.beginPath();
      ctx.arc(cx, y - 6, 13, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.fillStyle = tongue;
      ctx.beginPath();
      ctx.ellipse(cx + 3, y + 8, 6.2, 7.5, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = deep;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      break;
    case 'cherry':
      ctx.fillStyle = '#ee6d88';
      ctx.beginPath();
      ctx.ellipse(cx, y + 1, 9.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx - 2.5, y - 1, 3.2, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'pout':
      ctx.beginPath();
      ctx.arc(cx, y + 10, 10, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
      break;
    case 'ooh':
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.ellipse(cx, y + 2, 7.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'wave':
      ctx.beginPath();
      ctx.moveTo(cx - 14, y + 1);
      ctx.quadraticCurveTo(cx - 7, y - 5, cx, y + 1);
      ctx.quadraticCurveTo(cx + 7, y + 7, cx + 14, y + 1);
      ctx.stroke();
      break;
    case 'flat':
      ctx.beginPath();
      ctx.moveTo(cx - 12, y + 1);
      ctx.lineTo(cx + 12, y + 1);
      ctx.stroke();
      break;
    case 'smirk':
      ctx.beginPath();
      ctx.moveTo(cx - 11, y + 3);
      ctx.quadraticCurveTo(cx + 3, y + 3, cx + 14, y - 5);
      ctx.stroke();
      break;
    case 'fang':
      ctx.beginPath();
      ctx.arc(cx, y - 6, 14, Math.PI * 0.16, Math.PI * 0.84);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx + 6, y + 5);
      ctx.lineTo(cx + 11, y + 3);
      ctx.lineTo(cx + 9.5, y + 10);
      ctx.closePath();
      ctx.fill();
      break;
    case 'gloss':
      ctx.fillStyle = '#f67e9a';
      ctx.beginPath();
      ctx.moveTo(cx - 14, y);
      ctx.quadraticCurveTo(cx, y + 11, cx + 14, y);
      ctx.quadraticCurveTo(cx, y - 4, cx - 14, y);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(cx - 3, y + 2.5, 4.5, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'heart':
      ctx.fillStyle = '#f26a8a';
      drawHeart(ctx, cx, y + 4, 9.5);
      break;
    case 'dimple':
      ctx.beginPath();
      ctx.arc(cx, y - 7, 14, Math.PI * 0.18, Math.PI * 0.82);
      ctx.stroke();
      ctx.fillStyle = lip;
      ctx.beginPath();
      ctx.arc(cx - 17, y + 1, 2.2, 0, Math.PI * 2);
      ctx.arc(cx + 17, y + 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'chirp':
      ctx.fillStyle = '#f5889c';
      ctx.beginPath();
      ctx.moveTo(cx - 8, y);
      ctx.lineTo(cx, y - 5);
      ctx.lineTo(cx + 8, y);
      ctx.lineTo(cx, y + 7);
      ctx.closePath();
      ctx.fill();
      break;
    case 'wideSmile':
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.arc(cx, y - 10, 20, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
      break;
    case 'bearSmile':
      ctx.beginPath();
      ctx.moveTo(cx, y - 12);
      ctx.lineTo(cx, y - 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 7, y - 1, 7, 0, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 7, y - 1, 7, Math.PI * 0.15, Math.PI);
      ctx.stroke();
      break;
    case 'elegant':
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 13, y + 1);
      ctx.quadraticCurveTo(cx - 5, y - 3, cx, y + 1);
      ctx.quadraticCurveTo(cx + 5, y - 3, cx + 13, y + 1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, y - 2, 10, Math.PI * 0.25, Math.PI * 0.75);
      ctx.stroke();
      break;
    case 'starSmile':
      ctx.fillStyle = inner;
      ctx.beginPath();
      ctx.ellipse(cx, y + 1, 13, 9, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe268';
      drawStar(ctx, cx + 19, y - 4, 5, 2, 4);
      break;
    default: // classic
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy + 48, 13, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
  }
  ctx.restore();
}

/**
 * 繪製完整 1024×512 等距球面臉部貼圖到傳入 canvas（或新建 canvas）。
 * look：{ skin, eye, cheek, hair, eyeShape, browShape, noseShape, mouthShape, faceShape }
 */
export function renderFaceCanvas(look, closed = false) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext?.('2d');
  if (!ctx) return null;

  const skin = look?.faceShape?.skin || look?.skin || '#ffe0c8';
  ctx.fillStyle = skin;
  ctx.fillRect(0, 0, c.width, c.height);

  const cx = 512;
  const cy = 256;
  const eyeDX = 64;
  const eyeY = cy + 12;

  drawCheekAndMark(ctx, cx, cy, look?.faceShape || {}, look?.cheek || '#ff9fb5');

  for (const s of [-1, 1]) {
    const ex = cx + s * eyeDX;
    drawBrow(ctx, ex, eyeY, s, look?.browShape || 'classic', look?.hair || '#7a4a32');
    drawEye(ctx, ex, eyeY, s, look?.eyeShape || 'classic', look?.eye || '#4a3343', closed);
  }

  drawNose(ctx, cx, cy, look?.noseShape || 'classic', skin);
  drawMouth(ctx, cx, cy, look?.mouthShape || 'classic');
  return c;
}

/**
 * 繪製造型室按鈕用的小預覽圖（64×64 Canvas）：直接重用上面五官繪圖函式，讓每款選項一眼就能辨認！
 */
export function drawFaceFeatureIcon(category, item, { eyeColor = '#4a3343', hairColor = '#7a4a32', skin = '#ffe0c8', cheek = '#ff9fb5' } = {}) {
  const cv = document.createElement('canvas');
  cv.width = 96;
  cv.height = 96;
  const ctx = cv.getContext?.('2d');
  if (!ctx) return cv;

  const bgSkin = (category === 'faceShape' && item?.skin) ? item.skin : skin;
  if (category === 'eye') {
    ctx.fillStyle = '#fff8f2';
    ctx.fillRect(0, 0, 96, 96);
    ctx.save();
    ctx.translate(48, 52);
    ctx.scale(1.15, 1.15);
    drawEye(ctx, 0, 0, 1, item?.shape || 'classic', eyeColor, false);
    ctx.restore();
  } else if (category === 'brow') {
    ctx.fillStyle = '#fff8f2';
    ctx.fillRect(0, 0, 96, 96);
    ctx.save();
    ctx.translate(48, 88);
    ctx.scale(1.25, 1.25);
    drawBrow(ctx, 0, 0, 1, item?.shape || 'classic', hairColor);
    ctx.restore();
  } else if (category === 'nose') {
    ctx.fillStyle = bgSkin;
    ctx.beginPath();
    ctx.arc(48, 48, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(48, 48);
    ctx.scale(2.1, 2.1);
    drawNose(ctx, 0, -34, item?.shape || 'classic', bgSkin);
    ctx.restore();
  } else if (category === 'mouth') {
    ctx.fillStyle = bgSkin;
    ctx.beginPath();
    ctx.arc(48, 48, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(48, 50);
    ctx.scale(1.55, 1.55);
    drawMouth(ctx, 0, -54, item?.shape || 'classic');
    ctx.restore();
  } else if (category === 'faceShape') {
    const sc = Array.isArray(item?.scale) ? item.scale : [1, 1, 1];
    ctx.save();
    ctx.translate(48, 48);
    ctx.fillStyle = bgSkin;
    ctx.strokeStyle = shadeHex(bgSkin, 0.82);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34 * sc[0], 34 * sc[1], 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.scale(0.26, 0.26);
    drawCheekAndMark(ctx, 0, -34, item || {}, cheek);
    drawMouth(ctx, 0, -34, 'classic');
    ctx.restore();
  }
  return cv;
}
