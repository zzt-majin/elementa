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

// 常用部首對應國小常見國字（依教育部標準部首整理，供部首 3 種問法出題；不寫死特定課文或小孩資料）
const RADICAL_CHARS = {
  人: ['他', '你', '休', '作', '位', '住', '伴', '信', '借', '假'],
  刀: ['切', '分', '刻', '刷', '剪', '刮', '割', '別', '利', '到'],
  力: ['功', '加', '助', '努', '動', '勇', '勝', '勸', '辦', '勵'],
  又: ['友', '反', '叔', '取', '受', '及', '叉', '叛'],
  口: ['吃', '喝', '唱', '吹', '叫', '喊', '吐', '咬', '呼', '問'],
  囗: ['國', '園', '圓', '圍', '圖', '團', '困', '因', '回', '圈'],
  土: ['地', '坡', '城', '場', '塊', '壁', '塔', '堆', '坐', '境'],
  宀: ['家', '安', '守', '定', '完', '室', '客', '害', '容', '實'],
  尸: ['尺', '尼', '尾', '局', '居', '屋', '層', '展', '屬', '屏'],
  广: ['店', '座', '庭', '床', '度', '庫', '府', '底', '康', '廳'],
  心: ['想', '思', '感', '忙', '怕', '快', '情', '忘', '急', '懂'],
  手: ['打', '推', '拉', '抱', '拍', '抓', '摘', '提', '找', '排'],
  攴: ['放', '改', '教', '救', '收', '故', '政', '效', '數', '敏'],
  斗: ['料', '斜'],
  日: ['明', '早', '春', '暖', '星', '晚', '晨', '暗', '時', '昨'],
  木: ['樹', '林', '桌', '椅', '橋', '校', '松', '果', '杯', '枝'],
  欠: ['歡', '歌', '次', '欣', '欲', '歐', '欺', '歇', '歉'],
  水: ['河', '海', '洗', '清', '流', '泳', '湯', '溫', '汽', '湖'],
  火: ['燈', '燒', '烤', '炎', '熱', '照', '煮', '煙', '燃', '炒'],
  牛: ['物', '牧', '特', '牽', '牢', '牠'],
  犬: ['狗', '貓', '狼', '獅', '猴', '猜', '獨', '猛', '獲', '狂'],
  目: ['眼', '看', '睡', '眉', '盯', '眨', '睜', '睛', '盼', '瞄'],
  示: ['祝', '福', '禮', '神', '票', '祭', '祥', '祖', '社', '祈'],
  穴: ['空', '穿', '突', '窗', '究', '窮', '窄', '窩', '窺'],
  竹: ['筆', '笑', '答', '算', '簡', '箱', '籃', '等', '第', '笛'],
  米: ['粉', '粒', '粗', '精', '糖', '糕', '糊', '粥', '粹', '粽'],
  糸: ['紅', '線', '紙', '細', '綠', '結', '給', '練', '級', '約'],
  肉: ['胖', '背', '肩', '胃', '肚', '胸', '腳', '腰', '肌', '肥'],
  舟: ['船', '航', '般', '艦', '艙', '艇'],
  艸: ['花', '草', '茶', '菜', '芽', '葉', '芳', '藍', '苗', '蘋'],
  行: ['街', '術', '衛', '衝', '衍'],
  衣: ['衫', '袖', '袋', '裝', '製', '複', '補', '裙', '裡', '襪'],
  足: ['跑', '跳', '踢', '踩', '踏', '路', '跟', '跌', '跨', '距'],
  辵: ['遠', '近', '送', '迎', '進', '退', '追', '逃', '迷', '連'],
  金: ['銀', '銅', '鐵', '鐘', '鏡', '針', '釣', '鈴', '錯', '鋼'],
  阜: ['陽', '陰', '階', '院', '降', '隊', '陸', '除', '附', '險'],
  革: ['鞋', '鞭', '靴', '勒', '靶', '鞘'],
  頁: ['頭', '頂', '項', '順', '須', '領', '題', '顏', '願', '顆'],
  食: ['飯', '飲', '飽', '餅', '養', '餐', '飾', '館', '餘', '餓'],
  髟: ['髮', '鬆', '鬍', '髦'],
  里: ['重', '野', '量'],
  丿: ['乖', '久', '之', '乒', '乓'],
  麥: ['麥'],
  鼎: ['鼎'],
};

const normRad = (r) => String(r || '').trim().replace(/部$/, '');

// ---------- 1. 看注音寫國字（方案 B：平板系統手寫進輸入框／鍵盤打字，系統自動判分） ----------
function zhWriteChar(rng, cfg) {
  const rows = need(cfg, 'chars').filter((x) => x.opts.ctx && x.cols[0] && x.cols[1]);
  // 展開成「生字 × 每個原創句」，讓每個情境句被抽到的機率均等
  const pool = [];
  for (const it of rows) {
    for (const sentence of list(it.opts.ctx)) pool.push({ it, sentence });
  }
  const { it, sentence } = pick(rng, pool);
  const [ch, zy, rad = '', strokes = '', mean = ''] = it.cols;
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
    hides: [[ch, normalizeZhuyin(zy)]], // 別題同時露出這個字和它的注音才算露答案（generate.js 的 leakGuard）
    tip: `「${w}」的「${ch}」唸「${zy}」${mean ? '（' + mean + '）' : ''}。`,
  };
}

// ---------- 3. 多音字情境辨音（選擇題，可進搶答賽） ----------
function zhPolyChoose(rng, cfg) {
  const rows = need(cfg, 'poly');
  const extraZys = sectionItems(cfg?.bank, 'chars').map((c) => normalizeZhuyin(c.cols[1])).filter(Boolean);
  // 展開所有多音字例句，避免句數多的主多音字（例如第七課「禁」）權重被稀釋
  const pool = [];
  for (const it of rows) {
    const ch = it.cols[0];
    const readings = [];
    for (let i = 1; i < it.cols.length; i++) {
      const m = it.cols[i].match(/^([^=]+)=(.+)$/);
      if (m) readings.push({ zy: normalizeZhuyin(m[1]), words: list(m[2]) });
    }
    const allZys = readings.map((r) => r.zy);
    const qs = list(it.opts.q);
    if (qs.length) {
      for (const raw of qs) {
        const [sent, ans] = raw.split('=>').map((s) => s.trim());
        if (sent && ans) pool.push({ ch, allZys, tip: it.opts.tip, sent, right: normalizeZhuyin(ans) });
      }
    } else {
      for (const r of readings) {
        for (const w of r.words) pool.push({ ch, allZys, tip: it.opts.tip, word: w, right: r.zy });
      }
    }
  }
  const item = pick(rng, pool);
  const otherZys = extraZys.filter((z) => !item.allZys.includes(z) && z !== item.right);
  const wrongs = [...item.allZys.filter((z) => z !== item.right), ...rng.shuffle(otherZys).slice(0, 2)];
  if (item.sent) {
    return {
      type: '選擇',
      lang: 'zh',
      text: `下面句子中「${item.ch}」的讀音是什麼？\n${item.sent}`,
      options: opts(rng, item.right, wrongs),
      tip: item.tip || `多音字「${item.ch}」在這裡唸「${item.right}」。`,
    };
  }
  return {
    type: '選擇',
    lang: 'zh',
    text: `語詞「${item.word}」中，「${item.ch}」的讀音是什麼？`,
    options: opts(rng, item.right, wrongs),
    tip: item.tip || `「${item.word}」的「${item.ch}」唸「${item.right}」。`,
  };
}

// ---------- 4. 生字部首辨識（3 種問法：直接問部首、找同部首字、挑哪一個部首不同；可進搶答賽） ----------
function zhRadicalChoose(rng, cfg) {
  const rows = need(cfg, 'chars').filter((x) => x.cols[0] && x.cols[2]);
  const it = pick(rng, rows);
  const [ch, zy, rawRad, strokes = ''] = it.cols;
  const rad = normRad(rawRad);
  const radText = rad + '部';

  // 收集和本生字同部首的其他字（本課同部首生字 + 教材選填 same + 常用部首字庫）
  const sameInLesson = rows.filter((r) => r.cols[0] !== ch && normRad(r.cols[2]) === rad).map((r) => r.cols[0]);
  const sameExtra = list(it.opts.same);
  const sameCommon = (RADICAL_CHARS[rad] || []).filter((c) => c !== ch);
  const samePool = [...new Set([...sameInLesson, ...sameExtra, ...sameCommon])].filter((c) => c && c !== ch);

  // 收集不同部首的字（優先本課其他生字，再補其他部首常見字）
  const diffRows = rows.filter((r) => normRad(r.cols[2]) !== rad);
  const diffFromLesson = diffRows.map((r) => ({ ch: r.cols[0], rad: normRad(r.cols[2]) }));
  const diffFromCommon = Object.entries(RADICAL_CHARS)
    .filter(([r]) => r !== rad)
    .flatMap(([r, cs]) => cs.map((c) => ({ ch: c, rad: r })))
    .filter((x) => x.ch !== ch && !samePool.includes(x.ch));

  // 可用問法：0=直接問部首、1=找同部首字、2=挑哪一個部首不同
  const modes = [0];
  if (samePool.length >= 1 && (diffFromLesson.length + diffFromCommon.length) >= 3) modes.push(1);
  if (samePool.length >= 2 && (diffFromLesson.length + diffFromCommon.length) >= 1) modes.push(2);
  const mode = pick(rng, modes);

  if (mode === 1) {
    const rightChar = pick(rng, samePool);
    const diffCandidates = [...rng.shuffle(diffFromLesson), ...rng.shuffle(diffFromCommon)];
    const wrongChars = [];
    const usedRads = new Set([rad]);
    for (const d of diffCandidates) {
      if (wrongChars.length >= 3) break;
      if (d.ch === ch || d.ch === rightChar || wrongChars.includes(d.ch)) continue;
      // 盡量讓三個干擾字的部首彼此也不同，題目更乾淨
      if (usedRads.has(d.rad) && diffCandidates.length > 8) continue;
      usedRads.add(d.rad);
      wrongChars.push(d.ch);
    }
    if (wrongChars.length < 3) {
      for (const d of diffCandidates) {
        if (wrongChars.length >= 3) break;
        if (d.ch !== ch && d.ch !== rightChar && !wrongChars.includes(d.ch)) wrongChars.push(d.ch);
      }
    }
    return {
      type: '選擇',
      lang: 'zh',
      text: `下面哪一個字和「${ch}」（${zy}）屬於同一個部首？`,
      options: opts(rng, rightChar, wrongChars),
      tip: `「${ch}」和「${rightChar}」都是「${radText}」喔！`,
    };
  }

  if (mode === 2) {
    const peers = rng.shuffle(samePool).slice(0, 2);
    const triad = [ch, ...peers];
    const oddSource = diffFromLesson.length ? diffFromLesson : diffFromCommon;
    const odd = pick(rng, oddSource);
    const askByName = rng.int(0, 1) === 1;
    const text = askByName
      ? `下面哪一個字的部首「不是」${radText}？`
      : '下面四個字中，哪一個字的部首和其他三個不同？';
    return {
      type: '選擇',
      lang: 'zh',
      text,
      options: opts(rng, odd.ch, triad),
      tip: `「${odd.ch}」是「${odd.rad}部」，其他三個字（${triad.join('、')}）都是「${radText}」。`,
    };
  }

  const pool = [...new Set(rows.map((r) => normRad(r.cols[2]) + '部'))].filter((r) => r !== radText);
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
  // 展開「語詞 × 每個情境句」，讓每句原創題都有同等抽中機率
  const sentPool = [];
  for (const r of rows) {
    for (const s of list(r.opts.ctx)) sentPool.push({ it: r, sent: s });
  }
  const { it, sent } = pick(rng, sentPool);
  const [word, zy = '', mean = ''] = it.cols;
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

// ---------- 8. 相似詞與相反詞配對（支援雙向出題，選擇題，可進搶答賽） ----------
function zhSynAntChoose(rng, cfg) {
  const rows = need(cfg, 'synant');
  const it = pick(rng, rows);
  const [w1, w2] = it.cols;
  const kind = it.opts.kind || '相似';
  const askOpposite = kind === '相反';
  const wrongs1 = list(it.opts.wrong);
  const wrongs2 = list(it.opts.wrong2);
  // 雙向出題：相似詞天然對稱；相反詞在有專屬 wrong2 時才反問，避免反向干擾詞撞到正解
  const canReverse = it.opts.oneWay !== '1' && (!askOpposite || wrongs2.length >= 3);
  const reverse = canReverse && rng.int(0, 1) === 1;
  const askWord = reverse ? w2 : w1;
  const rightWord = reverse ? w1 : w2;
  const baseWrongs = reverse ? (wrongs2.length ? wrongs2 : wrongs1) : wrongs1;
  const fromBank = sectionItems(cfg?.bank, 'words').map((r) => r.cols[0]).filter((w) => w && w !== w1 && w !== w2);
  const safeWrongs = baseWrongs.filter((w) => w && w !== askWord && w !== rightWord);
  return {
    type: '選擇',
    lang: 'zh',
    text: `哪一個語詞和「${askWord}」的意思最${askOpposite ? '相反' : '相近'}？`,
    options: opts(rng, rightWord, [...safeWrongs, ...fromBank]),
    tip: it.opts.tip || `「${w1}」和「${w2}」是一組${askOpposite ? '相反詞' : '相似詞'}。`,
  };
}

// ---------- 9. 原創短文／童詩閱讀理解（同一關先隨機抽定 1 篇完整文本連答 5 題；標記 noRace 不進搶答賽） ----------
function zhReadingChoose(rng, cfg) {
  const rows = need(cfg, 'reading');
  let it;
  if (cfg?._batch && cfg._batchCount > 1) {
    if (!cfg._batch.reading) {
      // 依標題將短文／童詩分組，隨機鎖定 1 篇題數足夠的完整文本
      const groups = new Map();
      for (const r of rows) {
        const title = r.cols[0];
        if (!title) continue;
        if (!groups.has(title)) groups.set(title, []);
        groups.get(title).push(r);
      }
      const allGroups = [...groups.values()];
      const maxLen = Math.max(...allGroups.map((g) => g.length));
      const eligible = allGroups.filter((g) => g.length >= Math.min(cfg._batchCount, maxLen));
      const chosen = pick(rng, eligible.length ? eligible : allGroups);
      cfg._batch.reading = { items: chosen, next: 0 };
    }
    const state = cfg._batch.reading;
    it = state.items[state.next % state.items.length];
    state.next += 1;
  } else {
    it = pick(rng, rows);
  }
  const [title, passage, question, right] = it.cols;
  if (!passage || !question || !right) retry();
  const body = passage.replace(/\\n/g, '\n');
  const wrongs = list(it.opts.wrong);
  return {
    type: '選擇',
    lang: 'zh',
    noRace: true,
    passageTitle: title,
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

// ---------- 12. 修辭、一字多義與成語諺語辨析（高年級進階選擇題，可進搶答賽） ----------
function zhUsageChoose(rng, cfg) {
  const rows = need(cfg, 'usage');
  const it = pick(rng, rows);
  const [cat, question, right] = it.cols;
  if (!question || !right) retry();
  const wrongs = list(it.opts.wrong);
  const head = cat ? `【${cat}】\n` : '';
  return {
    type: '選擇',
    lang: 'zh',
    text: `${head}${question.replace(/\\n/g, '\n')}`,
    options: opts(rng, right, wrongs),
    topic: cat || '', // 弱點題型照類別分（修辭、一字多義、成語…）
    tip: it.opts.tip || `正確答案是「${right}」。`,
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
  'zh-usage-choose': zhUsageChoose,
};

export { isRetry };
