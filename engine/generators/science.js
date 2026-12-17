// engine/generators/science.js
// 自然科出題模組（2026-12-03 家長決定，首發：四上第三單元「有趣的聲光現象」，日後各年級自然單元皆可共用）：
//   - 所有題庫與知識點放在教材檔（content/words/*.md），這裡只寫通用出題方式，不寫死特定年級或小孩資料。
//   - 支援 5 種通用題型（每個單元可依 1～6 關分區）：
//       1. sci-mcq-1..6：四選一觀念／實驗／素養題（教材檔 ## mcq-N：題目 | 正解 | 錯1;;錯2;;錯3 | tip=解析）
//       2. sci-tf-1..6：是非辨析題（教材檔 ## tf-N：敘述 | 正確或錯誤 | tip=解析）
//       3. sci-sort-1..6：現象分類題（教材檔 ## sort-N：項目或現象 | 類別 | tip=解析，自動補齊其餘類別作選項）
//       4. sci-odd-1..6：同類／異類動態組題（從 ## sort-N 隨機抽 1 正 3 錯，組合數達數百種，重做每次都是新題）
//       5. sci-mirror-angle：兩面鏡子夾角成像數（動態出不同夾角 360÷夾角-1 與平行無限多、調角增減推理）
//       6. sci-hardness：礦物硬度刻劃推理（教材檔 ## hardness：礦物 | 莫氏硬度；誰留刮痕、甲乙丙排硬度、四種裡最硬最軟）
//       7. sci-magnet：電磁鐵實驗推理（四組線圈比磁力、只改一個變因、用指北針判斷磁極和電池反接）
//       8. sci-circuit-light／cell／bulb／motor：看圖電路題（程式畫電路圖，在 circuit.js、circuit-svg.js）
//   - 純邏輯，不碰 DOM，瀏覽器和 Node 都能測。
import { retry } from './math.js'; // 用數學出題的 retry，generateQuestion 才認得、會換亂數重來（2026-12-08 修正）
import { sectionItems } from '../words.js';
import { CIRCUIT_TYPES } from './circuit.js'; // 四上第四單元看圖電路題（2026-12-17）

const list = (s) => String(s || '').split(';;').map((x) => x.trim()).filter(Boolean);
const pick = (rng, arr) => { if (!arr.length) retry(); return arr[rng.int(0, arr.length - 1)]; };

function opts(rng, right, wrongs) {
  const uniq = [...new Set(wrongs.map((w) => String(w || '').trim()).filter((w) => w && w !== right))];
  if (!uniq.length) retry();
  const chosen = rng.shuffle(uniq).slice(0, 3);
  return rng.shuffle([right, ...chosen]).map((text) => ({ text, correct: text === right }));
}

function need(cfg, key) {
  const arr = sectionItems(cfg?.bank, key);
  if (!arr.length) retry();
  return arr;
}

/** 1. 四選一觀念／實驗／素養題 */
function makeMcq(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1] && list(x.cols[2]).length >= 2);
    const it = pick(rng, rows);
    const [q, right, rawWrongs] = it.cols;
    const tip = it.opts.tip || `正確答案是「${right}」。`;
    return {
      type: '選擇',
      text: q.replace(/\\n/g, '\n'),
      options: opts(rng, right, list(rawWrongs)),
      tip,
    };
  };
}

/** 2. 是非辨析題（選項固定為 ⭕ 正確 ／ ❌ 錯誤，與測驗塔和搶答賽完全相容） */
function makeTf(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1]);
    const it = pick(rng, rows);
    const [stmt, ans] = it.cols;
    const isTrue = ans === '正確' || ans === 'O' || ans === '⭕' || ans === '是' || ans === '對';
    const right = isTrue ? '⭕ 正確' : '❌ 錯誤';
    const wrong = isTrue ? '❌ 錯誤' : '⭕ 正確';
    const tip = it.opts.tip || (isTrue ? '這個說法是正確的。' : '這個說法有錯喔！');
    return {
      type: '選擇',
      text: `【是非判斷】${stmt.replace(/\\n/g, '\n')}`,
      options: [
        { text: '⭕ 正確', correct: right === '⭕ 正確' },
        { text: '❌ 錯誤', correct: right === '❌ 錯誤' },
      ],
      tip,
    };
  };
}

/** 3. 現象分類題（給生活例子，判斷屬於哪一類） */
function makeSort(sectionKey) {
  return (rng, cfg) => {
    const sec = cfg?.bank?.sections?.[sectionKey];
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1]);
    const cats = [...new Set(rows.map((x) => x.cols[1]))];
    if (cats.length < 2) retry();
    const it = pick(rng, rows);
    const [item, cat] = it.cols;
    const extraWrongs = list(it.opts.wrong);
    const prompt = it.opts.ask
      ? it.opts.ask.replace(/\{item\}/g, item)
      : (sec?.title ? `【${sec.title}】「${item}」屬於下列哪一種？` : `「${item}」屬於下列哪一種？`);
    const tip = it.opts.tip || `「${item}」屬於「${cat}」。`;
    return {
      type: '選擇',
      text: prompt,
      options: opts(rng, cat, [...cats, ...extraWrongs]),
      tip,
    };
  };
}

/** 4. 同類／異類動態組題（從兩類以上清單隨機抽 1 正 3 錯，產生數百種不重複題目） */
function makeOdd(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1]);
    const byCat = new Map();
    for (const r of rows) {
      const k = r.cols[1];
      if (!byCat.has(k)) byCat.set(k, []);
      byCat.get(k).push(r);
    }
    const cats = [...byCat.keys()];
    if (cats.length < 2) retry();

    const targetCat = pick(rng, cats);
    const inItems = byCat.get(targetCat);
    const outItems = rows.filter((r) => r.cols[1] !== targetCat);
    if (inItems.length < 1 || outItems.length < 3) retry();

    // 50% 問「哪一項屬於 targetCat？」；50%（若同類至少有 3 項）問「哪一項不屬於 targetCat？」
    const askNot = inItems.length >= 3 && rng.int(0, 1) === 1;
    if (!askNot) {
      const ans = pick(rng, inItems);
      const wrongs = rng.shuffle(outItems).slice(0, 3).map((x) => x.cols[0]);
      const tip = ans.opts.tip || `「${ans.cols[0]}」屬於「${targetCat}」，其餘三個不是。`;
      return {
        type: '選擇',
        text: `下列哪一項屬於「${targetCat}」？`,
        options: opts(rng, ans.cols[0], wrongs),
        tip,
      };
    }
    const ans = pick(rng, outItems);
    const wrongs = rng.shuffle(inItems).slice(0, 3).map((x) => x.cols[0]);
    const tip = ans.opts.tip || `「${ans.cols[0]}」屬於「${ans.cols[1]}」，不是「${targetCat}」。`;
    return {
      type: '選擇',
      text: `下列哪一項「不屬於」「${targetCat}」？`,
      options: opts(rng, ans.cols[0], wrongs),
      tip,
    };
  };
}

/** 5. 兩面鏡子夾角成像數（動態數值題＋角度變化推理題，公式：360 ÷ 夾角 - 1） */
const MIRROR_ANGLES = [30, 36, 40, 45, 60, 72, 90, 120, 180];
const MIRROR_OBJECTS = ['小積木', '橡皮擦', '玻璃彈珠', '彩色鉛筆', '小公仔', '紙鶴'];

function sciMirrorAngle(rng) {
  const obj = pick(rng, MIRROR_OBJECTS);
  const mode = rng.int(0, 2);

  if (mode === 0) {
    // 角度變化趨勢或平行對放
    const sub = rng.int(0, 2);
    if (sub === 0) {
      return {
        type: '選擇',
        text: `把一個${obj}放在兩面鏡子中間，如果兩面鏡子「平行面對面」放好，鏡子裡會看到幾個${obj}的影像？`,
        options: opts(rng, '無限多個', ['0 個（看不見影像）', '只有 2 個', '只有 4 個']),
        tip: '兩面鏡子平行相對時，光會在兩面鏡子之間不斷來回反射，形成無限多個影像！',
      };
    }
    const smaller = sub === 1;
    const a1 = smaller ? pick(rng, [120, 90, 60]) : pick(rng, [30, 45, 60]);
    const a2 = smaller ? pick(rng, [30, 45].filter((x) => x < a1)) : pick(rng, [90, 120].filter((x) => x > a1));
    const right = smaller ? '變多' : '變少';
    return {
      type: '選擇',
      text: `實驗時把${obj}放在兩面鏡子中間，原本夾角是 ${a1} 度，後來把夾角調整成 ${a2} 度，鏡子裡看到的影像數量會怎麼變化？`,
      options: opts(rng, right, [smaller ? '變少' : '變多', '完全不變', '影像全部消失']),
      tip: `兩面鏡子的夾角越小、光反射次數越多，看到的影像越多；夾角變${smaller ? '小' : '大'}，影像數量就會${right}。`,
    };
  }

  // 公式計算題：360 ÷ 夾角 - 1
  const angle = pick(rng, MIRROR_ANGLES);
  const count = Math.round(360 / angle) - 1;
  const wrongNums = [
    count + 1,
    Math.max(0, count - 1),
    count + 2,
    count + 3,
    Math.max(1, Math.round(360 / angle) + 1),
    count * 2,
  ].filter((n) => n !== count && n >= 0);
  const rightStr = `${count} 個`;
  const wrongStrs = [...new Set(wrongNums)].map((n) => `${n} 個`);
  return {
    type: '選擇',
    text: `把${obj}放在兩面鏡子之間，可用「360 ÷ 鏡子夾角 − 1」推算鏡中影像數量。當兩面鏡子的夾角是 ${angle} 度時，鏡子裡會出現幾個${obj}的影像？`,
    options: opts(rng, rightStr, wrongStrs),
    tip: `套用公式：360 ÷ ${angle} − 1 = ${360 / angle} − 1 = ${count} 個影像。`,
  };
}

/** 6. 礦物硬度刻劃推理（2026-12-08 姐姐六上第三單元；莫氏硬度表放教材檔 ## hardness：礦物 | 硬度） */
const LABELS = ['甲', '乙', '丙', '丁'];

function sciHardness(rng, cfg) {
  const rows = need(cfg, 'hardness')
    .map((x) => ({ name: x.cols[0], h: Number(x.cols[1]) }))
    .filter((x) => x.name && Number.isFinite(x.h));
  if (rows.length < 4) retry();
  const mode = rng.int(0, 2);

  if (mode === 0) {
    // 兩種礦物互相刻劃，誰留下刮痕（一半的題目附上硬度）
    const [a, b] = rng.shuffle(rows).slice(0, 2);
    if (a.h === b.h) retry();
    const soft = a.h < b.h ? a : b;
    const hard = soft === a ? b : a;
    const showH = rng.int(0, 1) === 1;
    const hint = showH ? `（莫氏硬度：${a.name} ${a.h} 級、${b.name} ${b.h} 級）` : '';
    return {
      type: '選擇',
      text: `把「${a.name}」和「${b.name}」互相刻劃${hint}，哪一個的表面會留下刮痕？`,
      options: opts(rng, `${soft.name}的表面有刮痕`, [`${hard.name}的表面有刮痕`, '兩個都有刮痕', '兩個都沒有刮痕']),
      tip: `莫氏硬度 ${soft.name} 是 ${soft.h} 級、${hard.name} 是 ${hard.h} 級。硬度比較小的會被刻出刮痕，所以是${soft.name}有刮痕。`,
    };
  }

  if (mode === 1) {
    // 三種不知道名字的礦物，從刻劃結果排出硬度
    const order = rng.shuffle(LABELS.slice(0, 3)); // order[0] 最硬
    const pairs = rng.shuffle([[order[0], order[1]], [order[1], order[2]]]);
    const say = pairs.map(([h, s]) => (rng.int(0, 1) ? `${h}和${s}互相刻劃，${s}的表面有刮痕` : `${s}和${h}互相刻劃，${s}的表面有刮痕`));
    const askSoft = rng.int(0, 2) === 0;
    const text = `小美做礦物刻劃實驗：${say.join('；')}。${askSoft ? '甲、乙、丙三種礦物中，哪一種最軟？' : '甲、乙、丙的硬度由大到小怎麼排？'}`;
    const tipBase = `被刻出刮痕的比較軟。所以硬度由大到小是：${order.join(' ＞ ')}。`;
    if (askSoft) {
      return { type: '選擇', text, options: opts(rng, order[2], [order[0], order[1], '三種一樣硬']), tip: tipBase };
    }
    const right = order.join(' ＞ ');
    const perms = [];
    const L = LABELS.slice(0, 3);
    for (const x of L) for (const y of L) for (const z of L) if (x !== y && y !== z && x !== z) perms.push(`${x} ＞ ${y} ＞ ${z}`);
    return { type: '選擇', text, options: opts(rng, right, perms), tip: tipBase };
  }

  // 四種礦物裡哪一種最硬／最軟
  const four = rng.shuffle(rows).slice(0, 4);
  const hs = four.map((x) => x.h);
  if (new Set(hs).size < 4) retry();
  const askHard = rng.int(0, 1) === 1;
  const ans = four.reduce((m, x) => ((askHard ? x.h > m.h : x.h < m.h) ? x : m));
  return {
    type: '選擇',
    text: `依照莫氏硬度，下列哪一種礦物最${askHard ? '硬' : '軟'}？`,
    options: opts(rng, ans.name, four.map((x) => x.name)),
    tip: `莫氏硬度：${[...four].sort((p, q) => p.h - q.h).map((x) => `${x.name} ${x.h}`).join('、')}。數字愈大愈硬，所以最${askHard ? '硬' : '軟'}的是${ans.name}。`,
  };
}

/** 7. 電磁鐵實驗推理（2026-12-08 姐姐六上第四單元）：磁力比較、只改一個變因、判斷磁極 */
const COILS = [10, 20, 30, 50, 60, 90];
const CELLS = [1, 2, 3];
const setupText = (s) => `${s.core}、${s.c} 圈、${s.b > 1 ? `${s.b} 顆電池串聯` : '1 顆電池'}`;

function sciMagnet(rng) {
  const mode = rng.int(0, 2);

  if (mode === 0) {
    // 四組電磁鐵，哪一組吸起的迴紋針最多（或放木棒的最少）
    const cMax = pick(rng, COILS.filter((c) => c >= 30));
    const bMax = pick(rng, CELLS.filter((b) => b >= 2));
    const best = { core: '鐵棒', c: cMax, b: bMax };
    const others = [];
    const seen = new Set([setupText(best)]);
    let guard = 0;
    const withWood = rng.int(0, 2) === 0;
    if (withWood) {
      const w = { core: '木棒', c: cMax, b: bMax };
      others.push(w); seen.add(setupText(w));
    }
    while (others.length < 3 && guard++ < 50) {
      const s = { core: '鐵棒', c: pick(rng, COILS.filter((c) => c <= cMax)), b: pick(rng, CELLS.filter((b) => b <= bMax)) };
      if (s.c === cMax && s.b === bMax) continue;
      if (seen.has(setupText(s))) continue;
      seen.add(setupText(s)); others.push(s);
    }
    if (others.length < 3) retry();
    const all = rng.shuffle([best, ...others]);
    const lines = all.map((s, i) => `${LABELS[i]}：${setupText(s)}`).join('；');
    const askLeast = withWood && rng.int(0, 1) === 1;
    const target = askLeast ? all.find((s) => s.core === '木棒') : best;
    const ans = LABELS[all.indexOf(target)];
    return {
      type: '選擇',
      text: `用同一種漆包線做四組線圈：${lines}。通電後，哪一組吸起的迴紋針${askLeast ? '最少' : '最多'}？`,
      options: opts(rng, ans, LABELS.filter((x) => x !== ans)),
      tip: askLeast
        ? `放木棒的線圈磁力太弱，幾乎吸不起迴紋針，所以是${ans}。`
        : `線圈裡放鐵棒、圈數愈多、串聯電池愈多，磁力愈強。${ans}的圈數和電池都是最多的，所以吸起最多。`,
    };
  }

  if (mode === 1) {
    // 只改一個變因：要比較「圈數」或「電池數」，該選哪兩組
    const askCoil = rng.int(0, 1) === 1;
    const all = [];
    const seen = new Set();
    let guard = 0;
    while (all.length < 4 && guard++ < 80) {
      const s = { core: rng.int(0, 4) === 0 ? '木棒' : '鐵棒', c: pick(rng, COILS), b: pick(rng, CELLS) };
      if (seen.has(setupText(s))) continue;
      seen.add(setupText(s)); all.push(s);
    }
    if (all.length < 4) retry();
    const fair = [];
    const rest = [];
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const p = all[i]; const q = all[j];
      const name = `${LABELS[i]}和${LABELS[j]}`;
      const onlyC = p.core === q.core && p.b === q.b && p.c !== q.c;
      const onlyB = p.core === q.core && p.c === q.c && p.b !== q.b;
      if (askCoil ? onlyC : onlyB) fair.push(name); else rest.push(name);
    }
    if (fair.length !== 1) retry();
    const lines = all.map((s, i) => `${LABELS[i]}：${setupText(s)}`).join('；');
    const what = askCoil ? '線圈圈數' : '串聯電池的數量';
    return {
      type: '選擇',
      text: `有四組電磁鐵：${lines}。想知道「${what}」會不會影響磁力，應該比較哪兩組？`,
      options: opts(rng, fair[0], rest),
      tip: `做比較實驗一次只能改變一個條件。${fair[0]}只有${askCoil ? '圈數' : '電池數量'}不一樣，其他條件都相同，才能比較。`,
    };
  }

  // 用指北針判斷電磁鐵的磁極（可加上電池反接）
  const ends = rng.int(0, 1) ? ['左端', '右端'] : ['右端', '左端'];
  const attracts = rng.int(0, 1) ? '指南端' : '指北端';
  const firstPole = attracts === '指南端' ? 'N 極' : 'S 極';
  const otherPole = firstPole === 'N 極' ? 'S 極' : 'N 極';
  const flip = rng.int(0, 1) === 1;
  const askOther = rng.int(0, 1) === 1;
  const askEnd = askOther ? ends[1] : ends[0];
  let pole = askOther ? otherPole : firstPole;
  if (flip) pole = pole === 'N 極' ? 'S 極' : 'N 極';
  const why = `${attracts}是${attracts === '指南端' ? 'S' : 'N'} 極，被異極吸引，所以${ends[0]}原本是${firstPole}、${ends[1]}是${otherPole}。`;
  return {
    type: '選擇',
    text: `用指北針檢查電磁鐵，發現電磁鐵的${ends[0]}會吸引指針的「${attracts}」。${flip ? '接著把電池的正負極反過來接，' : ''}請問電磁鐵的${askEnd}${flip ? '現在' : ''}是什麼極？`,
    options: opts(rng, pole, [pole === 'N 極' ? 'S 極' : 'N 極', '沒有磁極', '正極']),
    tip: why + (flip ? `電池反接後電流方向相反，兩端的磁極對調，所以${askEnd}變成${pole}。` : ''),
  };
}

export const SCIENCE_TYPES = {
  'sci-mirror-angle': sciMirrorAngle,
  'sci-hardness': sciHardness,
  'sci-magnet': sciMagnet,
  ...CIRCUIT_TYPES,
};
for (let i = 1; i <= 6; i++) {
  SCIENCE_TYPES[`sci-mcq-${i}`] = makeMcq(`mcq-${i}`);
  SCIENCE_TYPES[`sci-tf-${i}`] = makeTf(`tf-${i}`);
  SCIENCE_TYPES[`sci-sort-${i}`] = makeSort(`sort-${i}`);
  SCIENCE_TYPES[`sci-odd-${i}`] = makeOdd(`sort-${i}`);
}
