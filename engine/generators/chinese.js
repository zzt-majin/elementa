// engine/generators/chinese.js
// 國語出題模組（2026-12-02 家長決定）：
//   所有生字、多音字、形近字、改錯字、語詞、相似相反詞、原創短文與句型都放在教材檔（content/words/*.md），
//   這裡只寫出題方式，不寫死任何課文、年級或小孩資料。
//   純邏輯，不碰 DOM，瀏覽器和 Node 都能測。
import { isRetry } from './math.js';
import { sectionItems } from '../words.js';
import { normalizeZhuyin, stripRuby } from '../chinese.js';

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

// ---------- 1. 看注音寫國字（方案 B：平板系統手寫進輸入框／鍵盤打字，系統自動判分） ----------
function zhWriteChar(rng, cfg) {
  const rows = need(cfg, 'chars').filter((x) => x.opts.ctx && x.cols[0] && x.cols[1]);
  const it = pick(rng, rows);
  const [ch, zy, rad = '', strokes = '', mean = ''] = it.cols;
  const ctxList = list(it.opts.ctx);
  const sentence = pick(rng, ctxList);
  const prompt = sentence.replace(/＿＿|__/g, `（ ${zy} ）`);
  const words = list(it.opts.words).slice(0, 3).join('、');
  return {
    type: '填答',
    lang: 'zh',
    zhMode: 'char',
    text: `看注音寫國字：\n${prompt}`,
    answers: [ch],
    speech: stripRuby(sentence.replace(/＿＿|__/g, ch)),
    tip: `「${ch}」（${zy}），${rad ? rad + '部、共 ' + strokes + ' 畫，' : ''}意思是「${mean}」${words ? '，例如：' + words : ''}。`,
  };
}

// ---------- 2. 看國字寫注音（螢幕注音小鍵盤填寫，系統 100% 自動判分） ----------
function zhWriteZhuyin(rng, cfg) {
  const rows = need(cfg, 'chars').filter((x) => x.cols[0] && x.cols[1] && list(x.opts.words).length);
  const it = pick(rng, rows);
  const [ch, zy, , , mean = ''] = it.cols;
  const w = pick(rng, list(it.opts.words));
  const highlighted = w.includes(ch) ? w.replace(ch, `「${ch}」`) : `${w} 的「${ch}」`;
  return {
    type: '填答',
    lang: 'zh',
    zhMode: 'zhuyin',
    text: `請寫出 ${highlighted} 中「${ch}」的注音：`,
    answers: [normalizeZhuyin(zy)],
    tip: `「${w}」的「${ch}」唸「${zy}」${mean ? '（' + mean + '）' : ''}。`,
  };
}

// ---------- 3. 多音字情境辨音（選擇題，可進搶答賽） ----------
function zhPolyChoose(rng, cfg) {
  const rows = need(cfg, 'poly');
  const it = pick(rng, rows);
  const ch = it.cols[0];
  const readings = [];
  for (let i = 1; i < it.cols.length; i++) {
    const m = it.cols[i].match(/^([^=]+)=(.+)$/);
    if (m) readings.push({ zy: normalizeZhuyin(m[1]), words: list(m[2]) });
  }
  const qs = list(it.opts.q);
  const allZys = readings.map((r) => r.zy);
  // 額外從本課其他生字補干擾音，讓選項豐富不單調
  const extraZys = sectionItems(cfg?.bank, 'chars').map((c) => normalizeZhuyin(c.cols[1])).filter((z) => z && !allZys.includes(z));
  if (qs.length) {
    const raw = pick(rng, qs);
    const [sent, ans] = raw.split('=>').map((s) => s.trim());
    if (!sent || !ans) retry();
    const right = normalizeZhuyin(ans);
    const wrongs = [...allZys.filter((z) => z !== right), ...rng.shuffle(extraZys).slice(0, 2)];
    return {
      type: '選擇',
      lang: 'zh',
      text: `下面句子中「${ch}」的讀音是什麼？\n${sent}`,
      options: opts(rng, right, wrongs),
      tip: it.opts.tip || `多音字「${ch}」在這裡唸「${right}」。`,
    };
  }
  const chosen = pick(rng, readings);
  const w = pick(rng, chosen.words);
  const wrongs = [...allZys.filter((z) => z !== chosen.zy), ...rng.shuffle(extraZys).slice(0, 2)];
  return {
    type: '選擇',
    lang: 'zh',
    text: `語詞「${w}」中，「${ch}」的讀音是什麼？`,
    options: opts(rng, chosen.zy, wrongs),
    tip: it.opts.tip || `「${w}」的「${ch}」唸「${chosen.zy}」。`,
  };
}

// ---------- 4. 生字部首辨識（選擇題，可進搶答賽） ----------
function zhRadicalChoose(rng, cfg) {
  const rows = need(cfg, 'chars').filter((x) => x.cols[0] && x.cols[2]);
  const it = pick(rng, rows);
  const [ch, zy, rad, strokes = ''] = it.cols;
  const radText = rad.endsWith('部') ? rad : rad + '部';
  const pool = [...new Set(rows.map((r) => (r.cols[2].endsWith('部') ? r.cols[2] : r.cols[2] + '部')))].filter((r) => r !== radText);
  const extras = ['手部', '木部', '水部', '糸部', '目部', '心部', '人部', '阜部', '广部', '足部', '刀部', '攴部'].filter((r) => r !== radText && !pool.includes(r));
  return {
    type: '選擇',
    lang: 'zh',
    text: `國字「${ch}」（${zy}）的部首是哪一個？`,
    options: opts(rng, radText, [...pool, ...extras]),
    tip: `「${ch}」屬於「${radText}」${strokes ? '，總共 ' + strokes + ' 畫' : ''}。`,
  };
}

// ---------- 5. 形近字選字填空（選擇題，可進搶答賽） ----------
function zhSimilarChoose(rng, cfg) {
  const rows = need(cfg, 'similar');
  const it = pick(rng, rows);
  const [pair, sent, right] = it.cols;
  if (!sent || !right) retry();
  const wrongs = [...list(it.opts.wrong), ...pair.split(/[\/／、]/).map((s) => s.trim())].filter((w) => w && w !== right);
  return {
    type: '選擇',
    lang: 'zh',
    text: `選出正確的國字填入空格：\n${sent}`,
    options: opts(rng, right, wrongs),
    tip: it.opts.tip || `這裡要填「${right}」，注意分辨 ${pair} 的部首和字義喔！`,
  };
}

// ---------- 6. 句子改錯字（選擇題，可進搶答賽） ----------
function zhTypoChoose(rng, cfg) {
  const rows = need(cfg, 'typo');
  const it = pick(rng, rows);
  const [sent, wrongChar, rightChar] = it.cols;
  if (!sent || !wrongChar || !rightChar) retry();
  const distractors = list(it.opts.wrong);
  const rightOpt = `${wrongChar} → ${rightChar}`;
  const wrongOpts = distractors.length
    ? distractors
    : [
        `${rightChar} → ${wrongChar}`,
        ...list(it.opts.other || ''),
      ];
  // 若沒有額外干擾項，從句子裡隨機挑 2 個正常的字做成錯誤修改選項
  const chars = [...sent].filter((c) => /[\u4e00-\u9fff]/.test(c) && c !== wrongChar && c !== rightChar);
  const extras = [];
  for (const c of rng.shuffle(chars)) {
    if (extras.length >= 3) break;
    const fake = pick(rng, ['的', '地', '得', '在', '再', '作', '做', '以', '已'].filter((x) => x !== c));
    extras.push(`${c} → ${fake}`);
  }
  return {
    type: '選擇',
    lang: 'zh',
    text: `下面句子有一個錯別字，哪一個改法才正確？\n「${sent}」`,
    options: opts(rng, rightOpt, [...wrongOpts, ...extras]),
    tip: it.opts.tip || `句子裡的「${wrongChar}」寫錯了，應該改成「${rightChar}」。`,
  };
}

// ---------- 7. 語詞與疊字詞情境應用（選擇題，可進搶答賽） ----------
function zhWordChoose(rng, cfg) {
  const rows = need(cfg, 'words').filter((x) => x.cols[0] && x.opts.ctx);
  const it = pick(rng, rows);
  const [word, zy = '', mean = ''] = it.cols;
  const sent = pick(rng, list(it.opts.ctx));
  const cat = it.opts.cat || '';
  // 優先挑同類別語詞當干擾項（例如疊字詞配疊字詞、感受語詞配感受語詞），題目更有鑑別度
  const sameCat = rows.filter((r) => r.cols[0] !== word && (!cat || r.opts.cat === cat)).map((r) => r.cols[0]);
  const otherWords = rows.filter((r) => r.cols[0] !== word).map((r) => r.cols[0]);
  const pool = sameCat.length >= 3 ? sameCat : [...sameCat, ...otherWords];
  return {
    type: '選擇',
    lang: 'zh',
    text: `選出最適合填入空格的語詞：\n${sent}`,
    options: opts(rng, word, pool),
    tip: `「${word}」${zy ? '（' + zy + '）' : ''}的意思是：${mean}。`,
  };
}

// ---------- 8. 相似詞與相反詞配對（選擇題，可進搶答賽） ----------
function zhSynAntChoose(rng, cfg) {
  const rows = need(cfg, 'synant');
  const it = pick(rng, rows);
  const [w1, w2] = it.cols;
  const kind = it.opts.kind || '相似';
  const wrongs = list(it.opts.wrong);
  const fromBank = sectionItems(cfg?.bank, 'words').map((r) => r.cols[0]).filter((w) => w && w !== w1 && w !== w2);
  const askOpposite = kind === '相反';
  return {
    type: '選擇',
    lang: 'zh',
    text: `哪一個語詞和「${w1}」的意思最${askOpposite ? '相反' : '相近'}？`,
    options: opts(rng, w2, [...wrongs, ...fromBank]),
    tip: it.opts.tip || `「${w1}」和「${w2}」是一組${askOpposite ? '相反詞' : '相似詞'}。`,
  };
}

// ---------- 9. 原創短文／童詩閱讀理解（選擇題，標記 noRace 不進 60 秒搶答賽） ----------
function zhReadingChoose(rng, cfg) {
  const rows = need(cfg, 'reading');
  const it = pick(rng, rows);
  const [title, passage, question, right] = it.cols;
  if (!passage || !question || !right) retry();
  const body = passage.replace(/\\n/g, '\n');
  const wrongs = list(it.opts.wrong);
  return {
    type: '選擇',
    lang: 'zh',
    noRace: true,
    text: `【${title}】\n${body}\n\n問題：${question}`,
    options: opts(rng, right, wrongs),
    tip: it.opts.tip || '回頭讀短文中的關鍵句，就能找到答案喔！',
  };
}

// ---------- 10. 給生字造詞（常見詞庫自動給分，創意好詞交爸媽核對） ----------
function zhMakeWord(rng, cfg) {
  const rows = need(cfg, 'chars').filter((x) => x.cols[0] && list(x.opts.words).length >= 2);
  const it = pick(rng, rows);
  const [ch, zy = '', , , mean = ''] = it.cols;
  const dict = list(it.opts.words);
  return {
    type: '填答',
    lang: 'zh',
    zhMode: 'word',
    parentCheck: true,
    targetChar: ch,
    dict,
    text: `請用生字「${ch}」（${zy}）造一個 2～4 字的語詞：`,
    answers: dict,
    tip: `「${ch}」（${mean}）常見語詞參考：${dict.slice(0, 4).join('、')}。`,
  };
}

// ---------- 11. 照樣寫短語／造句（系統先檢指定詞、標點、結構、字數，語意由爸媽 PIN 核對） ----------
function zhMakeSentence(rng, cfg) {
  const rows = need(cfg, 'patterns');
  const it = pick(rng, rows);
  const [prompt, example] = it.cols;
  if (!prompt || !example) retry();
  const mode = it.opts.mode === 'phrase' ? 'phrase' : 'sentence';
  const must = list(it.opts.must);
  const forbid = list(it.opts.forbid);
  const endPunct = it.opts.punct ?? (mode === 'sentence' ? '。！？' : '');
  const needComma = it.opts.needComma === '1';
  const minLen = Number(it.opts.minLen) || (mode === 'sentence' ? 8 : 5);
  return {
    type: '填答',
    lang: 'zh',
    zhMode: mode,
    parentCheck: true,
    must,
    forbid,
    endPunct,
    needComma,
    minLen,
    text: prompt.replace(/\\n/g, '\n'),
    answers: [example],
    tip: it.opts.tip || `參考寫法：${example}`,
  };
}

export const CHINESE_TYPES = {
  'zh-write-char': zhWriteChar,
  'zh-write-zhuyin': zhWriteZhuyin,
  'zh-poly-choose': zhPolyChoose,
  'zh-radical-choose': zhRadicalChoose,
  'zh-similar-choose': zhSimilarChoose,
  'zh-typo-choose': zhTypoChoose,
  'zh-word-choose': zhWordChoose,
  'zh-synant-choose': zhSynAntChoose,
  'zh-reading-choose': zhReadingChoose,
  'zh-make-word': zhMakeWord,
  'zh-make-sentence': zhMakeSentence,
};

export { isRetry };
