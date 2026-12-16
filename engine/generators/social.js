// engine/generators/social.js
// 社會科通用出題模組（2026-12-04 家長決定，同時支援四上與六上社會島，日後各年級單元皆可共用）：
//   - 所有題庫與知識點放在教材檔（content/words/*.md），這裡只寫通用出題方式，不寫死特定年級或小孩資料。
//   - 支援 8 種通用題型：
//       1. soc-mcq-1..6     ：四選一觀念／生活情境／素養題（## mcq-N：題目 | 正解 | 錯1;;錯2;;錯3 | tip=解析）
//       2. soc-tf-1..6      ：是非辨析題（## tf-N：敘述 | 正確或錯誤 | tip=解析）
//       3. soc-sort-1..6    ：分類配對題（## sort-N：項目 | 類別 | tip=解析 | ask=自訂問句 | wrong=額外干擾類）
//       4. soc-odd-1..6     ：同類／異類動態組題（從 ## sort-N 隨機抽 1 正 3 錯，組合數達數百種）
//       5. soc-order-1..6   ：流程步驟／歷史時間／節日日期排序題（## order-N：主題 | 項目1;;項目2;;... | kind=step／time／date | tip=解析）
//       6. soc-scale        ：動態比例尺換算題（圖上↔實際距離、公尺／公里、比值比例尺、涵蓋範圍比較）
//       7. soc-reading-1..6 ：原創社會素養短文閱讀題（## reading-N：標題 | 短文 | 問題 | 正解 | wrong=錯項 | tip=解析，noRace: true）
//       8. soc-map-1..6     ：原創模擬地圖判讀題（## map-N：圖檔名 | 問題 | 正解 | 錯1;;錯2;;錯3 | tip=解析，widePic: true, noRace: true）
//   - 純邏輯，不碰 DOM，瀏覽器和 Node 都能測。
import { isRetry } from './math.js';
import { sectionItems } from '../words.js';

const DEFAULT_PIC_PATH = 'assets/pics/soc/';
const retry = () => { const e = new Error('retry'); e.retry = true; throw e; };
const list = (s) => String(s || '').split(';;').map((x) => x.trim()).filter(Boolean);
const pick = (rng, arr) => { if (!arr.length) retry(); return arr[rng.int(0, arr.length - 1)]; };

function picUrl(cfg, name) {
  if (!name) return '';
  const base = cfg?.picPath || DEFAULT_PIC_PATH;
  return base + name + '.svg';
}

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

/** 1. 四選一觀念／生活情境／素養題 */
function makeMcq(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1] && list(x.cols[2]).length >= 2);
    const it = pick(rng, rows);
    const [q, right, rawWrongs] = it.cols;
    const tip = it.opts.tip || `正確答案是「${right}」。`;
    const image = picUrl(cfg, it.opts.pic);
    return {
      type: '選擇',
      text: q.replace(/\\n/g, '\n'),
      ...(image ? { image, widePic: true, noRace: true } : {}),
      options: opts(rng, right, list(rawWrongs)),
      tip: tip.replace(/\\n/g, '\n'),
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
    const tip = it.opts.tip || (isTrue ? '這個說法是正確的。' : '這個說法有錯喔！');
    return {
      type: '選擇',
      text: `【是非判斷】${stmt.replace(/\\n/g, '\n')}`,
      options: [
        { text: '⭕ 正確', correct: right === '⭕ 正確' },
        { text: '❌ 錯誤', correct: right === '❌ 錯誤' },
      ],
      tip: tip.replace(/\\n/g, '\n'),
    };
  };
}

/** 3. 分類配對題（給生活實例、權利義務、機關或時期，判斷屬於哪一類） */
function makeSort(sectionKey) {
  return (rng, cfg) => {
    const sec = cfg?.bank?.sections?.[sectionKey];
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1]);
    const cats = [...new Set(rows.map((x) => x.cols[1]))];
    const it = pick(rng, rows);
    const [item, cat] = it.cols;
    const extraWrongs = list(it.opts.wrong);
    const allWrongs = [...cats, ...extraWrongs].filter((c) => c !== cat);
    if (!allWrongs.length) retry();
    const prompt = it.opts.ask
      ? it.opts.ask.replace(/\{item\}/g, item).replace(/\\n/g, '\n')
      : (sec?.title ? `【${sec.title}】「${item}」屬於下列哪一項？` : `「${item}」屬於下列哪一項？`);
    const tip = it.opts.tip || `「${item}」屬於「${cat}」。`;
    return {
      type: '選擇',
      text: prompt,
      options: opts(rng, cat, allWrongs),
      tip: tip.replace(/\\n/g, '\n'),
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

    const askNot = inItems.length >= 3 && rng.int(0, 1) === 1;
    if (!askNot) {
      const ans = pick(rng, inItems);
      const wrongs = rng.shuffle(outItems).slice(0, 3).map((x) => x.cols[0]);
      const tip = ans.opts.tip || `「${ans.cols[0]}」屬於「${targetCat}」，其餘三個不是。`;
      return {
        type: '選擇',
        text: `下列哪一項屬於「${targetCat}」？`,
        options: opts(rng, ans.cols[0], wrongs),
        tip: tip.replace(/\\n/g, '\n'),
      };
    }
    const ans = pick(rng, outItems);
    const wrongs = rng.shuffle(inItems).slice(0, 3).map((x) => x.cols[0]);
    const tip = ans.opts.tip || `「${ans.cols[0]}」屬於「${ans.cols[1]}」，不是「${targetCat}」。`;
    return {
      type: '選擇',
      text: `下列哪一項「不屬於」「${targetCat}」？`,
      options: opts(rng, ans.cols[0], wrongs),
      tip: tip.replace(/\\n/g, '\n'),
    };
  };
}

/** 5. 步驟順序／歷史時間排序題（動態抽取子序列排先後，或考最早／最晚／下一步驟） */
const LABELS = ['甲', '乙', '丙', '丁'];

function makeOrder(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && list(x.cols[1]).length >= 3);
    const it = pick(rng, rows);
    const topic = it.cols[0];
    const items = list(it.cols[1]);
    const kind = it.opts.kind || 'step'; // 'time'（歷史時間）、'step'（流程步驟）或 'date'（節日、祭典在一年中的日期先後）
    const tipBase = it.opts.tip || `正確順序：${items.join(' → ')}。`;

    // 決定問法：0=排完整先後順序（甲乙丙丁）、1=誰最早/第一步、2=誰最晚/最後一步或下一步
    const mode = rng.int(0, 2);

    if (mode === 0) {
      // 從項目清單挑 3～4 個（維持原本的相對先後順序）
      const take = Math.min(4, items.length);
      const idxs = [];
      const pool = items.map((_, i) => i);
      for (let i = 0; i < take; i++) {
        const j = rng.int(0, pool.length - 1);
        idxs.push(pool.splice(j, 1)[0]);
      }
      idxs.sort((a, b) => a - b);
      const ordered = idxs.map((i) => items[i]);

      // 隨機配給甲、乙、丙、（丁）代碼
      const perm = rng.shuffle(ordered.map((_, i) => i));
      const lines = perm.map((origIdx, slot) => `${LABELS[slot]}、${ordered[origIdx]}`);
      // 正確順序對應的代碼
      const rightSeq = ordered.map((_, origIdx) => LABELS[perm.indexOf(origIdx)]).join(' → ');

      // 產生 3 個不同的錯誤排列
      const wrongSet = new Set();
      for (let t = 0; t < 30 && wrongSet.size < 3; t++) {
        const cand = rng.shuffle(LABELS.slice(0, take)).join(' → ');
        if (cand !== rightSeq) wrongSet.add(cand);
      }
      if (wrongSet.size < 3) retry();

      const askText = it.opts.ask
        ? it.opts.ask.replace(/\\n/g, '\n')
        : (kind === 'time'
          ? `【歷史時間排序】請將下列「${topic}」相關事件，依照發生時間「由早到晚」排出正確順序：`
          : kind === 'date'
            ? `【日期排序】請將下列「${topic}」，依照日期「由早到晚」排出正確順序：`
            : `【步驟排序】進行「${topic}」時，請依照「由先到後」排出正確步驟：`);
      return {
        type: '選擇',
        text: `${askText}\n${lines.join('\n')}`,
        options: opts(rng, rightSeq, [...wrongSet]),
        tip: `${tipBase.replace(/\\n/g, '\n')}\n本題順序：${ordered.join(' → ')}（${rightSeq}）。`,
      };
    }

    if (mode === 1 && items.length >= 4) {
      // 抽 4 個不同項目，問最早或最晚發生
      const pool = items.map((label, idx) => ({ label, idx }));
      const picked = rng.shuffle(pool).slice(0, 4);
      const askEarliest = rng.int(0, 1) === 0;
      picked.sort((a, b) => a.idx - b.idx);
      const target = askEarliest ? picked[0] : picked[picked.length - 1];
      const wrongs = picked.filter((x) => x !== target).map((x) => x.label);
      const ask = kind === 'time'
        ? `關於「${topic}」，下列四個歷史事件中，哪一個發生的時間「最${askEarliest ? '早' : '晚'}」？`
        : kind === 'date'
          ? `關於「${topic}」，下列四個當中，哪一個的日期「最${askEarliest ? '早' : '晚'}」？`
          : `關於「${topic}」，下列四個步驟中，哪一個應該「最${askEarliest ? '先' : '後'}」進行？`;
      return {
        type: '選擇',
        text: ask,
        options: opts(rng, target.label, wrongs),
        tip: `${tipBase.replace(/\\n/g, '\n')}`,
      };
    }

    // 問某一步驟的「下一個」或「前一個」項目（需至少 4 個項目才湊齊 3 個干擾項）
    if (items.length < 4) retry();
    const askNext = rng.int(0, 1) === 0;
    const pos = askNext ? rng.int(0, items.length - 2) : rng.int(1, items.length - 1);
    const cur = items[pos];
    const target = askNext ? items[pos + 1] : items[pos - 1];
    const wrongs = items.filter((x) => x !== target);
    const ask = kind === 'time'
      ? `在「${topic}」的歷史發展中，緊接在「${cur}」${askNext ? '之後' : '之前'}發生的是哪一件事？`
      : kind === 'date'
        ? `在「${topic}」中，日期緊接在「${cur}」${askNext ? '之後' : '之前'}的是哪一個？`
        : `進行「${topic}」時，緊接在「${cur}」${askNext ? '之後' : '之前'}的步驟是哪一個？`;
    return {
      type: '選擇',
      text: ask,
      options: opts(rng, target, wrongs),
      tip: tipBase.replace(/\\n/g, '\n'),
    };
  };
}

/** 6. 動態比例尺換算題（圖上距離↔實際距離、公尺／公里換算、比值比例尺、詳細度與範圍比較） */
const PLACES = [
  ['火車站', '圖書館'],
  ['國小校門口', '公園'],
  ['郵局', '便利商店'],
  ['文化中心', '運動場'],
  ['老街入口', '河濱碼頭'],
  ['捷運站', '夜市廣場'],
];

function fmtDist(meters) {
  if (meters >= 1000 && meters % 1000 === 0) return `${meters / 1000} 公里（${meters} 公尺）`;
  if (meters >= 1000 && meters % 500 === 0) return `${meters / 1000} 公里（${meters} 公尺）`;
  return `${meters} 公尺`;
}

function socScale(rng) {
  const [p1, p2] = pick(rng, PLACES);
  const mode = rng.int(0, 3);

  // 模式 0：圖上距離 → 實際距離（文字比例尺）
  if (mode === 0) {
    const unitM = pick(rng, [50, 100, 200, 250, 500, 1000]);
    const cm = rng.int(2, 7);
    const actual = unitM * cm;
    const unitText = unitM === 1000 ? '1 公里' : `${unitM} 公尺`;
    const right = fmtDist(actual);
    const candidates = [
      actual + unitM,
      Math.max(unitM, actual - unitM),
      actual * 2,
      Math.round(actual / 2),
      unitM + cm * 10,
      actual + unitM * 2,
    ].filter((v) => v > 0 && v !== actual).map(fmtDist);
    return {
      type: '選擇',
      text: `某張家鄉地圖的比例尺標示「圖上 1 公分代表實際距離 ${unitText}」。如果在地圖上量出「${p1}」到「${p2}」的直線距離是 ${cm} 公分，兩地的實際距離大約是多少？`,
      options: opts(rng, right, candidates),
      tip: `比例尺 1 公分代表 ${unitText}，圖上 ${cm} 公分就是 ${unitM} × ${cm} ＝ ${actual} 公尺${actual >= 1000 ? `（也就是 ${actual / 1000} 公里）` : ''}。`,
    };
  }

  // 模式 1：實際距離 → 圖上距離（反向換算）
  if (mode === 1) {
    const unitM = pick(rng, [100, 200, 250, 500]);
    const cm = rng.int(2, 8);
    const actual = unitM * cm;
    const actualText = actual >= 1000 && actual % 1000 === 0 ? `${actual / 1000} 公里（${actual} 公尺）` : `${actual} 公尺`;
    const right = `${cm} 公分`;
    const wrongs = [cm + 1, cm - 1, cm + 2, cm * 2, cm + 3]
      .filter((v) => v > 0 && v !== cm)
      .map((v) => `${v} 公分`);
    return {
      type: '選擇',
      text: `地圖的比例尺是「圖上 1 公分代表實際距離 ${unitM} 公尺」。已知「${p1}」和「${p2}」的實際距離是 ${actualText}，那麼在這張地圖上，兩地會相距幾公分？`,
      options: opts(rng, right, wrongs),
      tip: `用實際距離除以每公分代表的距離：${actual} ÷ ${unitM} ＝ ${cm} 公分。`,
    };
  }

  // 模式 2：數字比值比例尺（1 : 10000、1 : 20000、1 : 50000）
  if (mode === 2) {
    const denom = pick(rng, [5000, 10000, 20000, 50000]);
    const perCmMeters = denom / 100; // 1 公尺 = 100 公分
    const cm = rng.int(2, 6);
    const actual = perCmMeters * cm;
    const right = fmtDist(actual);
    const candidates = [
      actual * 10,
      Math.round(actual / 10),
      actual + perCmMeters,
      Math.max(50, actual - perCmMeters),
      actual * 2,
    ].filter((v) => v > 0 && v !== actual).map(fmtDist);
    return {
      type: '選擇',
      text: `一張地圖的比例尺寫著「1 : ${denom.toLocaleString('en-US')}」（表示圖上 1 公分代表實際 ${denom.toLocaleString('en-US')} 公分，也就是 ${perCmMeters} 公尺）。如果「${p1}」到「${p2}」在圖上是 ${cm} 公分，實際距離是多少？`,
      options: opts(rng, right, candidates),
      tip: `因為 1 公尺＝100 公分，所以 1 公分代表 ${denom} ÷ 100 ＝ ${perCmMeters} 公尺；圖上 ${cm} 公分就是 ${perCmMeters} × ${cm} ＝ ${actual} 公尺！`,
    };
  }

  // 模式 3：兩張地圖比例尺比較（詳細程度 vs 涵蓋範圍）
  const pairs = [
    { detail: '圖上 1 公分代表 100 公尺', wide: '圖上 1 公分代表 1 公里' },
    { detail: '圖上 1 公分代表 50 公尺', wide: '圖上 1 公分代表 500 公尺' },
    { detail: '1 : 5,000（較大比例尺）', wide: '1 : 50,000（較小比例尺）' },
  ];
  const pair = pick(rng, pairs);
  const askDetail = rng.int(0, 1) === 0;
  if (askDetail) {
    return {
      type: '選擇',
      text: `同樣大小的兩張地圖：甲圖比例尺是「${pair.detail}」，乙圖比例尺是「${pair.wide}」。哪一張地圖畫出的街道和建築物會比較「詳細」？`,
      options: opts(rng, '甲圖比較詳細', ['乙圖比較詳細', '兩張畫得一樣詳細', '比例尺和詳細程度沒有關係']),
      tip: '同樣大小的紙，1 公分代表的實際距離越短（比例尺越大），縮小倍數越少，看到的街道與地標就越詳細！',
    };
  }
  return {
    type: '選擇',
    text: `同樣大小的兩張地圖：甲圖比例尺是「${pair.detail}」，乙圖比例尺是「${pair.wide}」。哪一張地圖涵蓋的「實際區域範圍」比較大？`,
    options: opts(rng, '乙圖涵蓋範圍比較大', ['甲圖涵蓋範圍比較大', '兩張涵蓋範圍完全一樣', '兩張都只能畫一棟房子']),
    tip: '1 公分代表的實際距離越長（縮小越多倍），同一張紙就能裝下越廣大的地理範圍！',
  };
}

/** 7. 原創社會素養短文閱讀（同一關先鎖定 1 篇短文連答不重複子題；標記 noRace 不進搶答賽） */
function makeReading(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1] && x.cols[2] && x.cols[3]);
    let it;
    if (cfg?._batch && cfg._batchCount > 1) {
      const bKey = `soc_${sectionKey}`;
      if (!cfg._batch[bKey]) {
        const groups = new Map();
        for (const r of rows) {
          const title = r.cols[0];
          if (!groups.has(title)) groups.set(title, []);
          groups.get(title).push(r);
        }
        const allGroups = [...groups.values()];
        const maxLen = Math.max(...allGroups.map((g) => g.length));
        const eligible = allGroups.filter((g) => g.length >= Math.min(cfg._batchCount, maxLen));
        const chosen = pick(rng, eligible.length ? eligible : allGroups);
        cfg._batch[bKey] = { items: chosen, next: 0 };
      }
      const st = cfg._batch[bKey];
      it = st.items[st.next % st.items.length];
      st.next += 1;
    } else {
      it = pick(rng, rows);
    }
    const [title, passage, question, right] = it.cols;
    const body = passage.replace(/\\n/g, '\n');
    const wrongs = list(it.opts.wrong);
    if (wrongs.length < 2) retry();
    return {
      type: '選擇',
      noRace: true,
      passageTitle: title,
      text: `【素養短文：${title}】\n${body}\n\n問題：${question.replace(/\\n/g, '\n')}`,
      options: opts(rng, right, wrongs),
      tip: (it.opts.tip || '回頭細讀短文中的線索與關鍵事實，就能選出最合理的答案！').replace(/\\n/g, '\n'),
    };
  };
}

/** 8. 原創模擬地圖看圖判讀題（標記 widePic 顯示大張清晰 SVG 地圖、noRace 不進搶答賽） */
function makeMap(sectionKey) {
  return (rng, cfg) => {
    const rows = need(cfg, sectionKey).filter((x) => x.cols[0] && x.cols[1] && x.cols[2] && list(x.cols[3]).length >= 2);
    const it = pick(rng, rows);
    const [picName, question, right, rawWrongs] = it.cols;
    const tip = it.opts.tip || `觀察地圖上的方位標、圖例與比例尺，答案是「${right}」。`;
    return {
      type: '選擇',
      noRace: true,
      widePic: true,
      image: picUrl(cfg, picName),
      text: `【看圖判讀】${question.replace(/\\n/g, '\n')}`,
      options: opts(rng, right, list(rawWrongs)),
      tip: tip.replace(/\\n/g, '\n'),
    };
  };
}

export const SOCIAL_TYPES = {
  'soc-scale': socScale,
};
for (let i = 1; i <= 6; i++) {
  SOCIAL_TYPES[`soc-mcq-${i}`] = makeMcq(`mcq-${i}`);
  SOCIAL_TYPES[`soc-tf-${i}`] = makeTf(`tf-${i}`);
  SOCIAL_TYPES[`soc-sort-${i}`] = makeSort(`sort-${i}`);
  SOCIAL_TYPES[`soc-odd-${i}`] = makeOdd(`sort-${i}`);
  SOCIAL_TYPES[`soc-order-${i}`] = makeOrder(`order-${i}`);
  SOCIAL_TYPES[`soc-reading-${i}`] = makeReading(`reading-${i}`);
  SOCIAL_TYPES[`soc-map-${i}`] = makeMap(`map-${i}`);
}
