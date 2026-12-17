// engine/generators/circuit.js
// 四上自然「好玩的電路」看圖題（2026-12-17 家長 ok）：程式畫電路圖，每次重做都是新的接法。
//   sci-circuit-light：一個電池一個燈泡，兩條電線接哪裡，燈泡會不會亮
//   sci-circuit-cell：電池串聯、並聯（比亮度、認接法、有一段沒接好）
//   sci-circuit-bulb：燈泡串聯、並聯（比亮度、認接法、一個燈泡壞了）
//   sci-circuit-motor：小馬達（電池反接轉向、誰轉最快、誰不會轉）
// 有圖的題目 noRace（遊戲帳篷只出文字題）。不出正負極相反、互相抵消的接法（四上沒教）。
import { retry } from './math.js';
import { circuitSvg } from './circuit-svg.js';

const LABELS = ['甲', '乙', '丙', '丁'];
/** 燈泡亮度：數字越大越亮（和「一個電池一個燈泡」比） */
export const BRIGHT = { S1: 2, CS: 3, CP: 2, BS: 1, BP: 2 };
const NAME = { S1: '一個電池、一個燈泡', CS: '電池串聯', CP: '電池並聯', BS: '燈泡串聯', BP: '燈泡並聯' };
const WHY = {
  S1: '一個電池、一個燈泡是原本的亮度',
  CS: '電池串聯，燈泡比只接一個電池更亮',
  CP: '電池並聯，燈泡和只接一個電池一樣亮',
  BS: '燈泡串聯，每個燈泡都比只接一個燈泡暗',
  BP: '燈泡並聯，每個燈泡和只接一個燈泡一樣亮',
};

const pickOne = (rng, arr) => arr[rng.int(0, arr.length - 1)];
const fixedOpts = (labels, right) => labels.map((t) => ({ text: t, correct: t === right }));
const shuffled = (rng, right, wrongs) => rng.shuffle([right, ...wrongs]).map((t) => ({ text: t, correct: t === right }));
const pic = (cells) => ({ image: circuitSvg(cells), widePic: cells.length >= 4, noRace: true });

// ---------------------------------------------------------------------
// 燈泡接法
// ---------------------------------------------------------------------
/** 每種接法：wires、會不會亮、原因 */
export function lightCase(rng, kind) {
  const other = { L: 'R', R: 'L' };
  const e = pickOne(rng, ['L', 'R']);
  const t = pickOne(rng, ['S', 'T']);
  const tt = t === 'S' ? 'T' : 'S';
  if (kind === 'good') return { wires: [{ e, t }, { e: other[e], t: tt }], lit: true };
  if (kind === 'sameBulb') return { wires: [{ e, t }, { e: other[e], t }], lit: false };
  if (kind === 'sameEnd') return { wires: [{ e, t }, { e, t: tt }], lit: false };
  const w = [{ e, t }, { e: other[e], t: tt }];
  w[rng.int(0, 1)].gap = true;
  return { wires: w, lit: false };
}
const LIGHT_WHY = {
  good: '會亮，電池的正極、負極分別接到燈泡的螺紋金屬體和接點，形成通路',
  sameBulb: '不會亮，兩條電線都接到燈泡的同一個地方',
  sameEnd: '不會亮，兩條電線都接在電池的同一極',
  gap: '不會亮，有一條電線沒有接好，形成斷路',
};

function sciCircuitLight(rng) {
  const v = rng.int(0, 2);
  if (v < 2) {
    // 四格：哪一個會亮（3 個不亮）／哪一個不會亮（3 個會亮）
    const askLit = v === 0;
    const kinds = askLit ? rng.shuffle(['good', ...rng.shuffle(['sameBulb', 'sameEnd', 'gap', 'sameBulb', 'sameEnd']).slice(0, 3)])
      : rng.shuffle(['good', 'good', 'good', pickOne(rng, ['sameBulb', 'sameEnd', 'gap'])]);
    const cells = [];
    const seen = new Set();
    kinds.forEach((k, i) => {
      let c; let key; let guard = 0;
      do {
        c = { ...lightCase(rng, k), plusRight: rng.int(0, 1) === 1 };
        key = JSON.stringify([c.wires, c.plusRight]);
      } while (seen.has(key) && guard++ < 30);
      if (seen.has(key)) retry();
      seen.add(key);
      cells.push({ label: LABELS[i], light: { wires: c.wires, plusRight: c.plusRight }, k, lit: c.lit });
    });
    const target = cells.find((c) => c.lit === askLit);
    if (cells.filter((c) => c.lit === askLit).length !== 1) retry();
    return {
      type: '選擇',
      text: askLit ? '下面四種接法，哪一個燈泡會亮？' : '下面四種接法，哪一個燈泡「不會」亮？',
      options: fixedOpts(LABELS, target.label),
      tip: `${target.label}：${LIGHT_WHY[target.k]}。燈泡要亮，兩條電線要分別接電池的正極、負極，另一頭分別接燈泡的螺紋金屬體和接點。`,
      ...pic(cells.map(({ label, light }) => ({ label, light }))),
    };
  }
  // 一格：這樣接會不會亮、為什麼
  const k = pickOne(rng, ['good', 'good', 'sameBulb', 'sameEnd', 'gap']);
  const c = lightCase(rng, k);
  const right = LIGHT_WHY[k];
  return {
    type: '選擇',
    text: '照圖這樣接，燈泡會亮嗎？',
    options: shuffled(rng, right, Object.keys(LIGHT_WHY).filter((x) => x !== k).map((x) => LIGHT_WHY[x])),
    tip: `${right}。（紅線、黑線各是一條電線；燈泡側面一圈一圈的是螺紋金屬體，最下面的小尖點是接點。）`,
    ...pic([{ light: { wires: c.wires, plusRight: rng.int(0, 1) === 1 } }]),
  };
}

// ---------------------------------------------------------------------
// 電池、燈泡的串聯和並聯
// ---------------------------------------------------------------------
const flipO = (rng, o = {}) => ({ ...o, flip: rng.int(0, 3) === 0 });

/** 四格比亮度：target 一定要是唯一最亮（max）或唯一最暗（min） */
function fourBright(rng, target, others, askMax) {
  const kinds = rng.shuffle([target, ...rng.shuffle(others).slice(0, 3)]);
  const cells = kinds.map((k, i) => ({ label: LABELS[i], kind: k, o: flipO(rng) }));
  const ans = LABELS[kinds.indexOf(target)];
  return {
    type: '選擇',
    text: askMax ? '下面四個電路用的電池、燈泡都一樣，哪一個電路的燈泡最亮？' : '下面四個電路用的電池、燈泡都一樣，哪一個電路的燈泡最暗？',
    options: fixedOpts(LABELS, ans),
    tip: kinds.map((k, i) => `${LABELS[i]}是${WHY[k]}`).join('；') + `。所以${askMax ? '最亮' : '最暗'}的是${ans}。`,
    ...pic(cells),
  };
}

/** 兩格比亮度 */
function twoBright(rng, pool) {
  const [a, b] = rng.shuffle(pool).slice(0, 2);
  const cells = [{ label: '甲', kind: a, o: flipO(rng) }, { label: '乙', kind: b, o: flipO(rng) }];
  const right = BRIGHT[a] === BRIGHT[b] ? '一樣亮' : BRIGHT[a] > BRIGHT[b] ? '甲' : '乙';
  return {
    type: '選擇',
    text: '甲、乙兩個電路用的電池、燈泡都一樣，哪一個電路的燈泡比較亮？',
    options: fixedOpts(['甲', '乙', '一樣亮', '兩個都不會亮'], right),
    tip: `甲是${WHY[a]}；乙是${WHY[b]}。所以答案是「${right}」。`,
    ...pic(cells),
  };
}

const KIND4 = ['電池串聯', '電池並聯', '燈泡串聯', '燈泡並聯'];

function sciCircuitCell(rng) {
  const v = rng.int(0, 4);
  if (v === 0) return fourBright(rng, 'CS', ['S1', 'CP', 'BP', 'BS'], true);
  if (v === 4) return twoBright(rng, ['S1', 'CS', 'CP']);
  const k = pickOne(rng, ['CS', 'CP']);
  if (v === 1) {
    return {
      type: '選擇',
      text: '圖中兩個電池是怎樣連接的？',
      options: shuffled(rng, NAME[k], KIND4.filter((x) => x !== NAME[k])),
      tip: k === 'CS' ? '一個電池的正極接另一個電池的負極，排成一條，叫做電池串聯。' : '兩個電池的正極接正極、負極接負極，分成兩條路，叫做電池並聯。',
      ...pic([{ kind: k, o: flipO(rng) }]),
    };
  }
  if (v === 2) {
    const right = k === 'CS' ? '比較亮' : '一樣亮';
    return {
      type: '選擇',
      text: '和只接一個電池比起來，圖中的燈泡亮度會怎樣？',
      options: shuffled(rng, right, ['比較亮', '一樣亮', '比較暗', '不會亮'].filter((x) => x !== right)),
      tip: `這是${NAME[k]}。${WHY[k]}。`,
      ...pic([{ kind: k, o: flipO(rng) }]),
    };
  }
  // 有一段電線沒接好
  const gapRow = 'bot';
  const right = k === 'CS' ? '不會亮' : '還會亮';
  return {
    type: '選擇',
    text: '圖中最下面那一排有一段電線沒有接好（斷開了），燈泡會怎樣？',
    options: shuffled(rng, right, ['不會亮', '還會亮', '變得更亮', '一閃一閃的'].filter((x) => x !== right)),
    tip: k === 'CS'
      ? '這是電池串聯，只有一條通路，有一個地方沒接好，整個電路就斷了，燈泡不會亮。'
      : '這是電池並聯，有兩條通路，斷掉的那一條不能用，另一個電池的通路還是接好的，燈泡還會亮。',
    ...pic([{ kind: k, o: flipO(rng, { gap: gapRow }) }]),
  };
}

function sciCircuitBulb(rng) {
  const v = rng.int(0, 4);
  if (v === 0) return fourBright(rng, 'BS', ['S1', 'CP', 'BP', 'CS'], false);
  if (v === 4) return twoBright(rng, ['S1', 'BS', 'BP']);
  const k = pickOne(rng, ['BS', 'BP']);
  if (v === 1) {
    return {
      type: '選擇',
      text: '圖中兩個燈泡是怎樣連接的？',
      options: shuffled(rng, NAME[k], KIND4.filter((x) => x !== NAME[k])),
      tip: k === 'BS' ? '兩個燈泡接在同一條通路上，叫做燈泡串聯。' : '兩個燈泡分別和電池連接，各有自己的通路，叫做燈泡並聯。',
      ...pic([{ kind: k, o: flipO(rng) }]),
    };
  }
  if (v === 2) {
    const right = k === 'BS' ? '比較暗' : '一樣亮';
    return {
      type: '選擇',
      text: '和只接一個燈泡比起來，圖中每個燈泡的亮度會怎樣？',
      options: shuffled(rng, right, ['比較亮', '一樣亮', '比較暗', '不會亮'].filter((x) => x !== right)),
      tip: `這是${NAME[k]}。${WHY[k]}。`,
      ...pic([{ kind: k, o: flipO(rng) }]),
    };
  }
  const right = k === 'BS' ? '不會亮' : '還會亮';
  return {
    type: '選擇',
    text: '圖中打叉的燈泡壞掉了，另一個燈泡會怎樣？',
    options: shuffled(rng, right, ['不會亮', '還會亮', '變得更亮', '一閃一閃的'].filter((x) => x !== right)),
    tip: k === 'BS'
      ? '這是燈泡串聯，只有一條通路，一個燈泡壞了，電流就不能通過，另一個燈泡也不會亮。'
      : '這是燈泡並聯，兩個燈泡各有自己的通路，一個壞了，另一個燈泡還會亮。',
    ...pic([{ kind: k, o: flipO(rng, { broken: rng.int(0, 1) }) }]),
  };
}

// ---------------------------------------------------------------------
// 小馬達
// ---------------------------------------------------------------------
function sciCircuitMotor(rng) {
  const v = rng.int(0, 2);
  if (v === 0) {
    const flipA = rng.int(0, 1) === 1;
    const reverse = rng.int(0, 2) > 0;
    const cells = [
      { label: '甲', kind: 'M1', o: { flip: flipA, arrow: 1 } },
      { label: '乙', kind: 'M1', o: { flip: reverse ? !flipA : flipA } },
    ];
    const right = reverse ? '和甲相反的方向' : '和甲一樣的方向';
    return {
      type: '選擇',
      text: '甲的小馬達照紅色箭頭的方向轉動。乙用一樣的電池和小馬達，乙的小馬達會往哪個方向轉？',
      options: shuffled(rng, right, ['和甲相反的方向', '和甲一樣的方向', '不會轉', '一下正轉、一下反轉'].filter((x) => x !== right)),
      tip: reverse
        ? '看電池的正極：乙的電池正極、負極和甲反過來接，電流方向改變，小馬達就往相反的方向轉。'
        : '看電池的正極：乙的電池和甲接的方向一樣，電流方向相同，小馬達轉的方向也一樣。',
      ...pic(cells),
    };
  }
  const askFast = v === 1;
  const kinds = rng.shuffle(['M1', 'MCS', 'MCP', 'GAP']);
  const cells = kinds.map((k, i) => ({ label: LABELS[i], kind: k === 'GAP' ? 'M1' : k, o: { flip: rng.int(0, 3) === 0, gap: k === 'GAP' ? 'bot' : '' } }));
  const ans = LABELS[kinds.indexOf(askFast ? 'MCS' : 'GAP')];
  return {
    type: '選擇',
    text: askFast ? '下面四個電路用的電池、小馬達都一樣，哪一個小馬達轉得最快？' : '下面四個電路用的電池、小馬達都一樣，哪一個小馬達「不會」轉？',
    options: fixedOpts(LABELS, ans),
    tip: askFast
      ? `${ans}是電池串聯，串聯的電池越多，小馬達轉得越快；電池並聯和只接一個電池一樣快。`
      : `${ans}有一段電線沒有接好（斷路），電流不能通過，小馬達不會轉。`,
    ...pic(cells),
  };
}

export const CIRCUIT_TYPES = {
  'sci-circuit-light': sciCircuitLight,
  'sci-circuit-cell': sciCircuitCell,
  'sci-circuit-bulb': sciCircuitBulb,
  'sci-circuit-motor': sciCircuitMotor,
};
