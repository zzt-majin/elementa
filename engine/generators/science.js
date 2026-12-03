// engine/generators/science.js
// 自然科出題模組（2026-12-03 家長決定，首發：四上第三單元「有趣的聲光現象」，日後各年級自然單元皆可共用）：
//   - 所有題庫與知識點放在教材檔（content/words/*.md），這裡只寫通用出題方式，不寫死特定年級或小孩資料。
//   - 支援 5 種通用題型（每個單元可依 1～6 關分區）：
//       1. sci-mcq-1..6：四選一觀念／實驗／素養題（教材檔 ## mcq-N：題目 | 正解 | 錯1;;錯2;;錯3 | tip=解析）
//       2. sci-tf-1..6：是非辨析題（教材檔 ## tf-N：敘述 | 正確或錯誤 | tip=解析）
//       3. sci-sort-1..6：現象分類題（教材檔 ## sort-N：項目或現象 | 類別 | tip=解析，自動補齊其餘類別作選項）
//       4. sci-odd-1..6：同類／異類動態組題（從 ## sort-N 隨機抽 1 正 3 錯，組合數達數百種，重做每次都是新題）
//       5. sci-mirror-angle：兩面鏡子夾角成像數（動態出不同夾角 360÷夾角-1 與平行無限多、調角增減推理）
//   - 純邏輯，不碰 DOM，瀏覽器和 Node 都能測。
import { isRetry } from './math.js';
import { sectionItems } from '../words.js';

const retry = () => { const e = new Error('retry'); e.retry = true; throw e; };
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

export const SCIENCE_TYPES = {
  'sci-mirror-angle': sciMirrorAngle,
};
for (let i = 1; i <= 6; i++) {
  SCIENCE_TYPES[`sci-mcq-${i}`] = makeMcq(`mcq-${i}`);
  SCIENCE_TYPES[`sci-tf-${i}`] = makeTf(`tf-${i}`);
  SCIENCE_TYPES[`sci-sort-${i}`] = makeSort(`sort-${i}`);
  SCIENCE_TYPES[`sci-odd-${i}`] = makeOdd(`sort-${i}`);
}
