// engine/chinese.js
// 國語島純邏輯引擎（2026-12-02 家長決定）：
//   1. 注音破音字標記解析（字[ㄓㄨㄥˋ]）、注音標準化、螢幕注音鍵盤字表。
//   2. 國語作答自動檢查：寫國字（系統手寫框/鍵盤）、寫注音、造詞（常用詞庫自動過，創意詞交爸媽核對）、
//      照樣寫短語／造句（系統先檢查指定詞、標點、句型結構與字數，語意由爸媽輸入 PIN 核對）。
//   3. 本機家長 PIN 碼（方案 2，免改後台 Code.gs，只存雜湊值於本機）與「先暫存、等爸媽來再批改」清單。
// 純邏輯，不碰 DOM，瀏覽器和 Node 都能直接測試。

export const ZHUYIN_INITIALS = ['ㄅ', 'ㄆ', 'ㄇ', 'ㄈ', 'ㄉ', 'ㄊ', 'ㄋ', 'ㄌ', 'ㄍ', 'ㄎ', 'ㄏ', 'ㄐ', 'ㄑ', 'ㄒ', 'ㄓ', 'ㄔ', 'ㄕ', 'ㄖ', 'ㄗ', 'ㄘ', 'ㄙ'];
export const ZHUYIN_MEDIALS = ['ㄧ', 'ㄨ', 'ㄩ'];
export const ZHUYIN_FINALS = ['ㄚ', 'ㄛ', 'ㄜ', 'ㄝ', 'ㄞ', 'ㄟ', 'ㄠ', 'ㄡ', 'ㄢ', 'ㄣ', 'ㄤ', 'ㄥ', 'ㄦ'];
export const ZHUYIN_TONES = [
  { label: '一聲', mark: '' },
  { label: 'ˊ 二聲', mark: 'ˊ' },
  { label: 'ˇ 三聲', mark: 'ˇ' },
  { label: 'ˋ 四聲', mark: 'ˋ' },
  { label: '˙ 輕聲', mark: '˙' },
];
export const ZH_PUNCT_KEYS = ['，', '、', '。', '！', '？', '「', '」'];

const ZHUYIN_RE = /[ㄅ-ㄩˊˇˋ˙]/;
const CJK_RE = /[\u4e00-\u9fff]/g;

/**
 * 解析破音字／注音標記「字[ㄓㄨㄥˋ]」成安全片段陣列 [{ text, rt? }]，
 * 讓畫面用 textContent 組 <ruby>，完全不把教材文字當 HTML。
 */
export function parseRuby(src) {
  const s = String(src ?? '');
  const out = [];
  const re = /(.)\[([ㄅ-ㄩˊˇˋ˙\s]+)\]/g;
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: m[1], rt: normalizeZhuyin(m[2]) });
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out.length ? out : [{ text: '' }];
}

/** 去掉「字[ㄓㄨㄥˋ]」裡的注音標記，只留純國字（給朗讀或比對用） */
export function stripRuby(src) {
  return String(src ?? '').replace(/(.)\[[ㄅ-ㄩˊˇˋ˙\s]+\]/g, '$1');
}

/**
 * 標準化單個注音音節：
 *   - 去掉空白，全形聲調統一
 *   - 輕聲「˙」無論寫在開頭（˙ㄋㄜ）或結尾（ㄋㄜ˙）都統一成「˙ㄋㄜ」
 *   - 「一聲」不帶符號
 */
export function normalizeZhuyin(s) {
  let t = String(s ?? '')
    .replace(/\s+/g, '')
    .replace(/ˉ/g, '')
    .replace(/´/g, 'ˊ')
    .replace(/`/g, 'ˋ')
    .replace(/·/g, '˙');
  if (!t) return '';
  // 輕聲若寫在結尾，移到最前面（台灣標準寫法為 ˙ 在前，但小孩常最後才按輕聲）
  if (t.endsWith('˙') && !t.startsWith('˙')) t = '˙' + t.slice(0, -1);
  // 若聲調不小心重複，只留最後一個有效聲調（ˊˇˋ）
  const body = t.replace(/[ˊˇˋ˙]/g, '');
  if (!body) return '';
  if (t.includes('˙')) return '˙' + body;
  const tones = t.match(/[ˊˇˋ]/g);
  return tones ? body + tones[tones.length - 1] : body;
}

/** 在注音輸入欄點一個按鍵後的新字串（自動處理聲調切換，不讓聲調疊在一起） */
export function applyZhuyinKey(current, key) {
  const cur = String(current ?? '');
  if (key === 'BACK') return [...cur].slice(0, -1).join('');
  if (key === 'CLEAR') return '';
  if (key === '') return cur.replace(/[ˊˇˋ˙]/g, ''); // 一聲：清除聲調
  if (key === '˙') return '˙' + cur.replace(/[ˊˇˋ˙]/g, '');
  if (/[ˊˇˋ]/.test(key)) return cur.replace(/[ˊˇˋ˙]/g, '') + key;
  // 一般符號（聲母/介音/韻母）：插入在結尾聲調前
  const lead = cur.startsWith('˙') ? '˙' : '';
  const tail = /[ˊˇˋ]$/.test(cur) ? cur.slice(-1) : '';
  const body = cur.replace(/[ˊˇˋ˙]/g, '');
  if ([...body].length >= 3) return cur; // 單個注音最多三拼（聲＋介＋韻）
  return lead + body + key + tail;
}

/** 清理中文文字（全形空白／一般空白去掉，保留國字與標點） */
export function cleanChinese(s) {
  return String(s ?? '')
    .replace(/\r\n?/g, '')
    .replace(/[\s　]+/g, '')
    .trim();
}

/** 計算字串裡的國字數量 */
export function countCjk(s) {
  return (String(s ?? '').match(CJK_RE) || []).length;
}

/** 將半形標點對應成中文全形標點（小孩平板手寫有時會帶出半形 , . ! ?） */
export function normalizeChinesePunct(s) {
  return cleanChinese(s)
    .replace(/,/g, '，')
    .replace(/\./g, '。')
    .replace(/!/g, '！')
    .replace(/\?/g, '？');
}

/**
 * 檢查一題國語填答題。
 * 回傳 {
 *   credit: 0 | 1,         // 目前系統可確定的分數（needsParent 為 true 時先算 0，待爸媽核對）
 *   needsParent: boolean,  // 是否需要爸媽檢核語意
 *   autoPass: boolean,     // 是否已由系統直接判定通過（例如寫國字、寫注音、常用詞庫造詞）
 *   checks: [{ ok: boolean, text: string }], // 系統自動檢查項目（顯示給爸媽與小孩看）
 * }
 */
export function checkChineseAnswer(q, given) {
  const raw = String(given ?? '').trim();
  const mode = q?.zhMode || '';
  if (!raw) {
    return {
      credit: 0,
      needsParent: false,
      autoPass: false,
      checks: [{ ok: false, text: '還沒作答' }],
    };
  }

  // 1. 寫國字（方案 B：系統手寫框或鍵盤輸入，系統 100% 自動判分）
  if (mode === 'char') {
    const g = cleanChinese(raw);
    const ok = (q.answers || []).some((a) => cleanChinese(a) === g);
    return {
      credit: ok ? 1 : 0,
      needsParent: false,
      autoPass: ok,
      checks: [{ ok, text: ok ? '國字正確' : '國字不正確' }],
    };
  }

  // 2. 寫注音（螢幕注音小鍵盤或鍵盤輸入，系統 100% 自動判分）
  if (mode === 'zhuyin') {
    const g = normalizeZhuyin(raw);
    const ok = !!g && ZHUYIN_RE.test(g) && (q.answers || []).some((a) => normalizeZhuyin(a) === g);
    return {
      credit: ok ? 1 : 0,
      needsParent: false,
      autoPass: ok,
      checks: [{ ok, text: ok ? '注音完全正確' : '注音或聲調不對' }],
    };
  }

  // 3. 給生字造詞：先驗必含生字＋字數；若在常用詞庫內直接自動給分，創意詞交給爸媽核對
  if (mode === 'word') {
    const g = cleanChinese(raw).replace(/[，、。！？「」『』.,!?]/g, '');
    const target = String(q.targetChar || '').trim();
    const len = countCjk(g);
    const onlyCjk = len > 0 && len === [...g].length;
    const hasChar = !target || g.includes(target);
    const lenOk = onlyCjk && len >= 2 && len <= 4;
    const checks = [
      { ok: hasChar, text: hasChar ? `有包含生字「${target}」` : `少了指定生字「${target}」` },
      { ok: lenOk, text: lenOk ? `詞長 ${len} 字，格式正確` : '請造 2～4 個國字的語詞（不要夾雜注音或符號）' },
    ];
    if (!hasChar || !lenOk) {
      return { credit: 0, needsParent: false, autoPass: false, checks };
    }
    const dict = (q.dict || q.answers || []).map((w) => cleanChinese(w));
    const inDict = dict.includes(g);
    if (inDict) {
      checks.push({ ok: true, text: '在常見語詞庫內（系統直接通過！）' });
      return { credit: 1, needsParent: false, autoPass: true, checks };
    }
    checks.push({ ok: true, text: '自創或課外語詞，請爸媽幫忙確認是否通順' });
    return { credit: 0, needsParent: true, autoPass: false, checks };
  }

  // 4. 照樣寫短語 / 造句：系統先查指定詞、不照抄範例、字數、標點，語意交爸媽核對
  if (mode === 'phrase' || mode === 'sentence') {
    const g = normalizeChinesePunct(raw);
    const checks = [];

    // 4a. 必含語詞／句型關鍵字（依序出現）
    const must = Array.isArray(q.must) ? q.must.filter(Boolean) : [];
    let pos = 0;
    let allMustOk = true;
    const missing = [];
    for (const kw of must) {
      const idx = g.indexOf(kw, pos);
      if (idx < 0) {
        allMustOk = false;
        missing.push(kw);
      } else {
        pos = idx + kw.length;
      }
    }
    if (must.length) {
      checks.push({
        ok: allMustOk,
        text: allMustOk
          ? `指定語詞／句型正確（${must.join('…')}）`
          : `少了或寫錯：${missing.join('、')}`,
      });
    }

    // 4b. 不能直接抄題目範例
    const forbid = (q.forbid || []).map((x) => normalizeChinesePunct(x).replace(/[，、。！？]/g, ''));
    const gNoPunct = g.replace(/[，、。！？「」]/g, '');
    const copied = forbid.some((f) => f && gNoPunct === f);
    if (copied) {
      checks.push({ ok: false, text: '不能照抄題目原本的範例，請自己想一個新句子喔！' });
    }

    // 4c. 國字數檢查（不可只寫指定詞就交卷）
    const minLen = Number(q.minLen) || (mode === 'sentence' ? 8 : 5);
    const cjkLen = countCjk(g);
    const lenOk = cjkLen >= minLen;
    checks.push({
      ok: lenOk,
      text: lenOk ? `字數足夠（共 ${cjkLen} 個國字）` : `內容太短（至少要 ${minLen} 個國字，目前 ${cjkLen} 字）`,
    });

    // 4d. 標點符號檢查（造句一定要有句尾標點；照樣寫短語依題目決定）
    const punct = String(q.endPunct || (mode === 'sentence' ? '。！？' : ''));
    let punctOk = true;
    if (punct) {
      const last = g.slice(-1);
      punctOk = punct.includes(last);
      checks.push({
        ok: punctOk,
        text: punctOk ? `句尾標點正確（「${last}」）` : `句尾請加上正確標點（${[...punct].join(' / ')}）`,
      });
    }
    if (q.needComma) {
      const hasComma = g.includes('，') || g.includes('、');
      if (!hasComma) punctOk = false;
      checks.push({
        ok: hasComma,
        text: hasComma ? '句中有加上逗號停頓' : '這個句型中間要加上逗號「，」喔',
      });
    }

    // 照抄範例直接不通過；其餘進爸媽檢核（系統的綠勾／紅叉清單會清楚提示爸媽！）
    const hardPass = allMustOk && !copied && lenOk && punctOk;
    if (copied) {
      return { credit: 0, needsParent: false, autoPass: false, checks };
    }
    return {
      credit: 0,
      needsParent: true,
      autoPass: false,
      structOk: hardPass,
      checks,
    };
  }

  return { credit: 0, needsParent: false, autoPass: false, checks: [] };
}

/** 判斷這一關是否包含需要爸媽檢核的題目 */
export function levelNeedsParentCheck(level) {
  if (!level) return false;
  if (level.meta?.parentCheck === true || String(level.meta?.parentCheck) === 'true') return true;
  return (level.questions || []).some((q) => q.parentCheck || q.zhMode === 'word' || q.zhMode === 'phrase' || q.zhMode === 'sentence');
}

/**
 * 評估一場含國語手寫／造句題的作答：
 *   回傳 { needsParent, items, used, limit, timeUp, retry, at, levelId }
 *   其中每項 item 附帶 autoCheck（系統檢查結果）與 needsParent 旗標。
 */
export function evaluateForReview(session, level, { now = Date.now(), timeUp = false } = {}) {
  const used = Math.min(session.limit, Math.max(0, Math.round((now - session.startedAt) / 1000)));
  const items = session.order.map((index) => {
    const q = level.questions[index];
    const given = session.answers[index];
    const check = q.lang === 'zh' && q.type !== '選擇'
      ? checkChineseAnswer(q, given)
      : { credit: 0, needsParent: false, autoPass: false, checks: [] };
    return {
      index,
      no: q.no,
      question: q,
      given: given ?? '',
      givenText: String(given ?? ''),
      rightText: (q.answers && q.answers[0]) || '',
      check,
      needsParent: !!check.needsParent,
      ok: !!check.autoPass,
      credit: check.credit || 0,
      notes: [],
    };
  });
  return {
    levelId: level.meta.id,
    levelName: level.meta.name || '',
    used,
    limit: session.limit,
    timeUp: !!timeUp,
    retry: !!session.retry,
    at: new Date(now).toISOString(),
    needsParent: items.some((x) => x.needsParent),
    items,
  };
}

/**
 * 爸媽完成檢核後，依 decisions（{ [questionIndex]: true | false }）產出與 engine/quiz.js grade() 完全相同格式的成績物件，
 * 可直接交給 onResult 計算歐巴幣、寶石、熟練度與同步雲端！
 */
export function finalizeParentReview(review, decisions = {}) {
  const items = review.items.map((x) => {
    if (!x.needsParent) return { ...x };
    const ok = decisions[x.index] === true;
    return {
      ...x,
      ok,
      credit: ok ? 1 : 0,
      parentJudged: true,
    };
  });
  const score = Math.round(items.reduce((s, x) => s + x.credit, 0) * 2) / 2;
  return {
    levelId: review.levelId,
    score,
    total: items.length,
    perfect: items.every((x) => x.ok),
    used: review.used,
    limit: review.limit,
    timeUp: review.timeUp,
    retry: review.retry,
    at: review.at,
    parentReviewed: true,
    items,
  };
}

// ---------- 本機家長 PIN 碼（方案 2，只存雜湊不存明碼） ----------

const PIN_KEY = 'elementa.parentPin.v1';

/** 輕量多輪雜湊（純 JS、同步、瀏覽器與 Node 一致） */
export function hashPin(pin, salt = 'el-p2-2026') {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const src = `${salt}:${String(pin)}:${salt.split('').reverse().join('')}`;
  for (let round = 0; round < 64; round++) {
    for (let i = 0; i < src.length; i++) {
      const c = src.charCodeAt(i) ^ ((round * 31) & 0xff);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function validPinFormat(pin) {
  return /^\d{4,8}$/.test(String(pin ?? '').trim());
}

/** 建立本機家長 PIN 碼管理器（相容瀏覽器 localStorage 與測試用 memoryStorage） */
export function createParentPin(storage) {
  const read = () => {
    try {
      if (!storage) return '';
      if (typeof storage.getItem === 'function') return storage.getItem(PIN_KEY) || '';
      if (typeof storage.get === 'function') return storage.get(PIN_KEY) || '';
      return '';
    } catch { return ''; }
  };
  const write = (v) => {
    try {
      if (!storage) return;
      if (typeof storage.setItem === 'function') storage.setItem(PIN_KEY, v);
      else if (typeof storage.set === 'function') storage.set(PIN_KEY, v);
    } catch { /* 忽略儲存錯誤 */ }
  };
  return {
    hasPin: () => !!read(),
    setPin(pin) {
      const p = String(pin ?? '').trim();
      if (!validPinFormat(p)) return { ok: false, error: 'PIN 碼請輸入 4～8 位數字' };
      write(hashPin(p));
      return { ok: true };
    },
    verify(pin) {
      const saved = read();
      if (!saved) return false;
      return hashPin(String(pin ?? '').trim()) === saved;
    },
    changePin(oldPin, newPin) {
      if (!this.verify(oldPin)) return { ok: false, error: '原本的家長 PIN 碼不正確' };
      return this.setPin(newPin);
    },
  };
}

// ---------- 待家長檢核暫存清單（本機 localStorage，讓小孩先存起來等爸媽有空再改） ----------

const PENDING_KEY = 'elementa.pendingReviews.v1';

export function createPendingStore(storage) {
  const loadAll = () => {
    try {
      const raw = typeof storage?.getItem === 'function'
        ? storage.getItem(PENDING_KEY)
        : (typeof storage?.get === 'function' ? storage.get(PENDING_KEY) : null);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  };
  const saveAll = (arr) => {
    try {
      const str = JSON.stringify(arr.slice(0, 30));
      if (typeof storage?.setItem === 'function') storage.setItem(PENDING_KEY, str);
      else if (typeof storage?.set === 'function') storage.set(PENDING_KEY, str);
    } catch { /* 忽略儲存錯誤 */ }
  };
  return {
    list(kid) {
      return loadAll().filter((e) => !kid || e.kid === kid);
    },
    save(kid, level, review) {
      const all = loadAll();
      const id = 'pr-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
      const entry = {
        id,
        kid: kid || level?.meta?.kid || '',
        levelId: level?.meta?.id || review.levelId,
        levelName: level?.meta?.name || review.levelName,
        subject: level?.meta?.subject || '國語',
        unit: level?.meta?.unit || '',
        at: review.at,
        level,
        review,
      };
      all.unshift(entry);
      saveAll(all);
      return entry;
    },
    remove(id) {
      saveAll(loadAll().filter((e) => e.id !== id));
    },
    count(kid) {
      return this.list(kid).length;
    },
  };
}
