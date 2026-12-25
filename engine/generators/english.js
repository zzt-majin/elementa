// engine/generators/english.js
// 英語題型產生器（代號 en- 開頭）。題目的英文全部從教材檔來（cfg.bank，見 engine/words.js），
// 這裡只寫「怎麼出題」：看圖拼字、填空、單選、聽寫、看中文寫英文、Do／Does、長母音 e、點字卡重組句子。
// 每個產生器回傳 { type: '選擇'|'填答', text, options, answers, tip, lang: 'en', … }：
//   image：圖片網址；speech：要唸的英文；speechOnly：題目只用聽的（聽寫）；
//   sentence：答案是整句（判分時另外看第一個字大寫和句尾標點，見 engine/quiz.js）；
//   tiles：點字卡（作答畫面顯示字卡讓小孩點，排好的句子當作答案，見 world/quiz-ui.js）。
import { retry } from './math.js';
import { sectionItems } from '../words.js';

// ---------- 小工具 ----------

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fillT = (tpl, v) => String(tpl).replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined ? '{' + k + '}' : v[k]));
const tidy = (s) => s.replace(/\s+/g, ' ').replace(/\s+([.?!,])/g, '$1').trim();

function need(cfg) {
  if (!cfg?.bank) throw new Error('英語題目要有教材檔（關卡檔的 bank 欄位）');
  return cfg.bank;
}
function items(bank, key, filter) {
  const list = sectionItems(bank, key).filter((x) => !filter || filter(x));
  if (!list.length) throw new Error('教材檔沒有「' + key + '」這一段');
  return list;
}
const picUrl = (cfg, name) => (name ? (cfg.picPath || '') + name + '.svg' : '');

/** 日曆的字：教材檔有 days 段考星期，沒有就考 months 段的月份 */
function calendarOf(bank) {
  if (has(bank, 'days')) return { list: items(bank, 'days'), word: '星期', ask: '星期幾', now: '今天', after: '隔天', before: '前一天' };
  return { list: items(bank, 'months'), word: '月份', ask: '幾月', now: '這個月', after: '下一個月', before: '上一個月' };
}

/** 選擇題選項：正確的放一個，錯的去掉重複和跟正確一樣的，最多 4 個，打亂 */
function choice(rng, right, wrongs, max = 4) {
  const seen = new Set([right.toLowerCase()]);
  const ws = [];
  for (const w of wrongs) {
    const k = String(w).toLowerCase();
    if (w && !seen.has(k) && !/\{\w+\}/.test(w)) { seen.add(k); ws.push(w); }
  }
  if (!ws.length) retry();
  return rng.shuffle([{ text: right, correct: true }, ...rng.shuffle(ws).slice(0, max - 1).map((t) => ({ text: t, correct: false }))]);
}

/** 字數提示：flew a kite → f _ _ _　a　k _ _ _（兩個字母以下的字直接給；整個答案就是兩個字母的 PE 要藏起來 → P _） */
export function letterHint(en) {
  if (en.length === 2) return en[0] + ' _';
  return en.split(' ').map((w) => (w.length <= 2 ? w : w[0] + ' _'.repeat(w.length - 1))).join('　　');
}

const pastTimes = (bank) => items(bank, 'times', (x) => !x.opts.now);
const nowTimes = (bank) => items(bank, 'times', (x) => x.opts.now);

const has = (bank, key) => sectionItems(bank, key).length > 0;
const isThird = (x) => x.opts.pron === 'he' || x.opts.pron === 'she';
/** 中文名字後面空一格：「Kate 喜歡…」；中文稱呼（媽媽）不空 */
const zhName = (zh) => zh + (/[A-Za-z]$/.test(zh) ? ' ' : '');

/** 是誰的（教材檔 possess 段）：{ I: { poss: 'my', zh: '我', possZh: '我的' }, … } */
function possMap(bank) {
  const out = {};
  for (const x of items(bank, 'possess')) out[x.cols[0]] = { poss: x.cols[1], zh: x.cols[2] || '', possZh: x.cols[3] || '' };
  return out;
}

/** 長母音字挖空（一般寫法）：u_e → c _ t _；ue → bl _ _；ui → fr _ _ t */
function vowelBlank(word, spell) {
  if (/^[a-z]_e$/.test(spell)) {
    const m = word.match(new RegExp('^(.*)' + spell[0] + '([^aeiou])e$', 'i'));
    return m ? (m[1] + ' _ ' + m[2] + ' _').trim() : '';
  }
  const i = word.toLowerCase().indexOf(spell);
  if (i < 0) return '';
  return (word.slice(0, i) + ' ' + spell.split('').map(() => '_').join(' ') + ' ' + word.slice(i + spell.length)).replace(/\s+/g, ' ').trim();
}

/** 量詞（教材檔 containers 段）：{ bowl: { sg: 'bowl', pl: 'bowls', zh: '碗', cue: '' }, … } */
function containerMap(bank) {
  const out = {};
  for (const x of items(bank, 'containers')) out[x.cols[0]] = { sg: x.cols[0], pl: x.opts.pl || x.cols[0] + 's', zh: x.cols[1] || '', cue: x.opts.cue || '' };
  return out;
}
/** 一份吃的或喝的：a bowl of soup／two glasses of juice（中文：一碗湯／兩杯果汁） */
function qPhrase(cm, food, num) {
  const ct = cm[food.opts.c];
  if (!ct) throw new Error('教材檔 foods 的 ' + food.cols[0] + ' 量詞 c=' + food.opts.c + ' 不在 containers 段');
  const many = Number(num.opts.n) > 1;
  const c = many ? ct.pl : ct.sg;
  return { en: num.cols[0] + ' ' + c + ' of ' + food.cols[0], zh: num.cols[1] + ct.zh + food.cols[1], n: num.cols[0], nZh: num.cols[1], c, cZh: ct.zh, food: food.cols[0], foodZh: food.cols[1], ct, many };
}
const listOpt = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
const PRON_ZH = { he: '他', she: '她' };

/** 序數的字尾：1st、2nd、3rd、4th…；11、12、13 例外是 th（21st、22nd、23rd 又照規則） */
export function ordSuffix(n) {
  const k = n % 100;
  if (k >= 11 && k <= 13) return 'th';
  return { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
}
const ordinal = (n) => n + ordSuffix(n);
// 容易寫錯的日子：個位數 1、2、3 和 11、12、13（多抽一點）
const TRICKY_DAYS = [1, 2, 3, 11, 12, 13, 21, 22, 23, 30, 31];
/** 月份（教材檔 months 段）：[{ en, zh, abbr, n, days }] */
function monthList(bank) {
  return items(bank, 'months').map((x, i) => ({ en: x.cols[0], zh: x.cols[1], abbr: x.opts.abbr || x.cols[0], n: Number(x.opts.n) || i + 1, days: Number(x.opts.days) || 30, tip: x.opts.tip || '' }));
}
/** 這個月隨機一天（一半機率抽容易寫錯的日子） */
function pickDay(rng, m) {
  const tricky = TRICKY_DAYS.filter((d) => d <= m.days);
  return rng.chance(0.5) ? rng.pick(tricky) : rng.int(1, m.days);
}
const dateEn = (m, d) => m.en + ' ' + ordinal(d);
const dateZh = (m, d) => m.n + ' 月 ' + d + ' 日';

/** 飲料課／水果課／星期課／科目課／總複習：組出隨機飲料、水果、數量、星期、科目、人物與群組 */
function foodScene(rng, bank) {
  const v = {};
  let third = null;
  if (has(bank, 'people')) {
    third = rng.pick(items(bank, 'people', isThird));
    const group = rng.pick(items(bank, 'people', (x) => x.opts.pron === 'they'));
    v.who = third.cols[0]; v.whoZh = zhName(third.cols[1]); v.pron = third.opts.pron; v.Pron = cap(third.opts.pron);
    v.group = group.cols[0]; v.groupZh = zhName(group.cols[1]); v.Group = cap(group.cols[0]);
  }
  if (has(bank, 'drinks')) {
    const [d1, d2] = rng.shuffle(items(bank, 'drinks'));
    v.drink = d1.cols[0]; v.drinkZh = d1.cols[1];
    v.drink2 = d2?.cols[0] || d1.cols[0]; v.drink2Zh = d2?.cols[1] || d1.cols[1];
  }
  if (has(bank, 'fruits')) {
    const [f1, f2] = rng.shuffle(items(bank, 'fruits'));
    const nums = sectionItems(bank, 'numbers').filter((x) => Number(x.opts.n) >= 2);
    const num = nums.length ? rng.pick(nums) : { cols: ['two', '兩'], opts: { n: '2' } };
    v.fruit = f1.cols[0]; v.fruitSg = f1.opts.sg || f1.cols[0].replace(/s$/, '');
    v.fruitZh = f1.cols[1]; v.fruitUnit = f1.opts.unit || '個';
    v.fruit2 = f2?.cols[0] || f1.cols[0]; v.fruit2Sg = f2?.opts.sg || v.fruit2.replace(/s$/, '');
    v.fruit2Zh = f2?.cols[1] || f1.cols[1];
    v.num = num.cols[0]; v.numZh = num.cols[1];
  }
  if (has(bank, 'days')) {
    const ds = items(bank, 'days');
    const idx = rng.int(0, ds.length - 1);
    const d1 = ds[idx];
    const prev = ds[(idx + ds.length - 1) % ds.length];
    const next = ds[(idx + 1) % ds.length];
    const d2 = rng.pick(ds.filter((x) => x !== d1));
    v.day = d1.cols[0]; v.dayZh = d1.cols[1]; v.dayAbbr = d1.opts.abbr || '';
    v.day2 = d2.cols[0]; v.day2Zh = d2.cols[1]; v.day2Abbr = d2.opts.abbr || '';
    v.prevDay = prev.cols[0]; v.prevDayZh = prev.cols[1]; v.prevAbbr = prev.opts.abbr || '';
    v.nextDay = next.cols[0]; v.nextDayZh = next.cols[1]; v.nextAbbr = next.opts.abbr || '';
  }
  if (has(bank, 'subjects')) {
    const [s1, s2] = rng.shuffle(items(bank, 'subjects'));
    v.subject = s1.cols[0]; v.subjectZh = s1.cols[1];
    v.subject2 = s2?.cols[0] || s1.cols[0]; v.subject2Zh = s2?.cols[1] || s1.cols[1];
  }
  if (has(bank, 'foods')) {
    // 六上 Unit 3：吃的（{meal}）和喝的（{sip}）＋量詞，點字卡用拆開的 {n} {c} {food}
    const cm = containerMap(bank);
    const nums = items(bank, 'numbers');
    const [e1, e2] = rng.shuffle(items(bank, 'foods', (x) => x.opts.kind === 'eat'));
    const [d1, d2] = rng.shuffle(items(bank, 'foods', (x) => x.opts.kind === 'drink'));
    const m1 = qPhrase(cm, e1, rng.pick(nums));
    const m2 = qPhrase(cm, e2 || e1, rng.pick(nums));
    const s1 = qPhrase(cm, d1, rng.pick(nums));
    const s2 = qPhrase(cm, d2 || d1, rng.pick(nums));
    Object.assign(v, {
      meal: m1.en, mealZh: m1.zh, meal2: m2.en, meal2Zh: m2.zh, sip: s1.en, sipZh: s1.zh, sip2: s2.en, sip2Zh: s2.zh,
      n: m1.n, nZh: m1.nZh, c: m1.c, cZh: m1.cZh, food: m1.food, foodZh: m1.foodZh,
      sn: s1.n, snZh: s1.nZh, sc: s1.c, scZh: s1.cZh, sfood: s1.food, sfoodZh: s1.foodZh,
    });
    if (third) {
      v.Pd = cap(third.opts.pron) + "'d"; v.Pd2 = third.opts.pron === 'he' ? "She'd" : "He'd"; v.pronZh = PRON_ZH[third.opts.pron] || '';
    }
  }
  if (has(bank, 'months')) {
    // 六上 Unit 4：{month}／{monthZh}、{nth} 10th、{date} April 10th、{dateZh} 4 月 10 日；{month2}／{date2} 是另一個月
    const [m1, m2] = rng.shuffle(monthList(bank));
    const d1 = pickDay(rng, m1);
    const d2 = pickDay(rng, m2);
    Object.assign(v, {
      month: m1.en, monthZh: m1.zh, nth: ordinal(d1), date: dateEn(m1, d1), dateZh: dateZh(m1, d1),
      month2: m2.en, month2Zh: m2.zh, nth2: ordinal(d2), date2: dateEn(m2, d2), date2Zh: dateZh(m2, d2),
    });
    if (third) { v.whoS = third.opts.s || third.cols[0] + "'s"; v.WhoS = cap(v.whoS); v.whoSZh = zhName(third.cols[1]) + '的'; }
  }
  if (third && has(bank, 'possess')) {
    // 是誰的：he → his、she → her（{Poss2} 是另一個，給錯選項用）
    const pm = possMap(bank);
    const other = pm[third.opts.pron === 'he' ? 'she' : 'he'];
    v.poss = pm[third.opts.pron].poss; v.Poss = cap(v.poss); v.Poss2 = cap(other.poss); v.pronZh = pm[third.opts.pron].zh;
  }
  // 造句的 {Who} 一定是 he／she（He likes… / He needs…），所以 who 也給同一個人
  return { v, who: third };
}

/** 一組隨機的人、地方、事情、時間，給句型和造句用 */
function scene(rng, bank, { whoFilter } = {}) {
  if ((has(bank, 'drinks') || has(bank, 'fruits') || has(bank, 'days') || has(bank, 'subjects') || has(bank, 'foods') || has(bank, 'months')) && !has(bank, 'places')) return foodScene(rng, bank);
  const places = items(bank, 'places');
  const acts = items(bank, 'activities');
  const people = items(bank, 'people', whoFilter);
  const [p1, p2] = rng.shuffle(places);
  const [a1, a2] = rng.shuffle(acts);
  const t = rng.pick(pastTimes(bank));
  const who = rng.pick(people);
  const third = rng.pick(items(bank, 'people', (x) => x.opts.pron === 'he' || x.opts.pron === 'she'));
  const v = {
    place: p1.cols[0], placeZh: p1.cols[1], place2: p2?.cols[0] || '', place2Zh: p2?.cols[1] || '',
    act: a1.cols[0], actZh: a1.cols[1], actBase: a1.opts.base || a1.cols[0], actS: a1.opts.s || a1.cols[0],
    act2: a2?.cols[0] || '', act2Zh: a2?.cols[1] || '',
    time: t.cols[0], timeZh: t.cols[1],
    // {who} 在句型裡是「別人」（he／she），造句時是任何人
    who: third.cols[0], whoZh: third.cols[1] + (third.opts.name ? ' ' : ''), // 英文名字後面空一格：Tina 昨天… pron: third.opts.pron, Pron: cap(third.opts.pron),
  };
  return { v, who };
}

/** 造句的人放進變數：{Who} 開頭大寫、{whoZh} 中文 */
function withSubject(v, who) {
  if (!who) return v;
  return { ...v, Who: cap(who.cols[0]), whoZh: zhName(who.cols[1]) };
}

/** 整句答案的其他寫法：時間詞放到句首（Yesterday, I rode a bike.） */
function sentenceVariants(en, v) {
  const out = [en];
  const t = v.time;
  const endT = ' ' + t + '.';
  if (t && en.endsWith(endT)) {
    const body = en.slice(0, -endT.length);
    const first = body.split(' ')[0];
    const keep = first === 'I' || v.whoIsName;
    const rest = keep ? body : body.charAt(0).toLowerCase() + body.slice(1);
    out.push(cap(t) + ', ' + rest + '.');
  }
  return out;
}

function makeSentence(rng, bank) {
  const { v, who } = scene(rng, bank);
  const vv = { ...withSubject(v, who), whoIsName: !!who?.opts?.name };
  const tpl = rng.pick(items(bank, 'make'));
  const en = tidy(fillT(tpl.cols[0], vv));
  const zh = fillT(tpl.cols[1] || '', vv).replace(/\s+/g, '');
  return { en, zh: zh.replace(/^([A-Za-z]+)/, '$1 '), answers: sentenceVariants(en, vv) };
}

const SENT_TIP = '整句要注意三件事：每個字拼對、第一個字大寫、句尾加句點（問句加問號）。';

// 有圖的段：看圖拼字和看圖選字從這幾段抽
const PIC_KEYS = ['places', 'activities', 'drinks', 'fruits', 'subjects', 'quantities'];
const PIC_ASK = { places: '（這是什麼地方）', activities: '（做了什麼事，用過去式）', drinks: '（這是什麼飲料）', fruits: '（這是什麼水果，用複數）', subjects: '（這是什麼科目）', quantities: '（用 a ___ of ___ 說說看）' };
const PIC_CHOOSE = { places: '看圖選出這是什麼地方：', activities: '看圖選出他們做了什麼事：', drinks: '看圖選出這是什麼飲料：', fruits: '看圖選出這是什麼水果：', subjects: '看圖選出這是什麼科目：', quantities: '看圖選出正確的量詞說法：' };

/** he、she 和一個人的名字（一個別人）用 does、likes、needs；I、you、we、they 用 do、like、need */
const DO_RULE = 'I、you、we、they 用 do；he、she 和一個人的名字用 does。';
// 點字卡的「容易搞混」那一張
const TILE_PAIRS = {
  Do: 'Does', Does: 'Do', do: 'does', does: 'do',
  like: 'likes', likes: 'like', need: 'needs', needs: 'need',
  "don't": "doesn't", "doesn't": "don't",
  is: "isn't", "isn't": 'is', "It's": 'Is', Is: "It's", in: 'on', on: 'in', When: 'What', "What's": "When's",
  'Yes,': 'No,', 'No,': 'Yes,',
  his: 'her', her: 'his', His: 'Her', Her: 'His', My: 'I', Their: 'They',
  "I'd": 'I', "He'd": "She'd", "She'd": "He'd", "We'd": "They'd", "They'd": "We'd", eat: 'drink', drink: 'eat',
  bag: 'bags', bags: 'bag', box: 'boxes', boxes: 'box', piece: 'pieces', pieces: 'piece', bowl: 'bowls', bowls: 'bowl',
  plate: 'plates', plates: 'plate', cup: 'cups', cups: 'cup', glass: 'glasses', glasses: 'glass', bottle: 'bottles', bottles: 'bottle',
};

/** 長母音 i 的字挖空：b _ t _、p _ _、l _ _ _ t */
function longIBlank(word, spell) {
  if (spell === 'i_e') {
    const m = word.match(/^(.*)i([^aeiou])e$/i);
    return m ? (m[1] + ' _ ' + m[2] + ' _').trim() : '';
  }
  const i = word.toLowerCase().indexOf(spell);
  if (i < 0) return '';
  const blanks = spell.split('').map(() => '_').join(' ');
  return (word.slice(0, i) + ' ' + blanks + ' ' + word.slice(i + spell.length)).replace(/\s+/g, ' ').trim();
}

/** 長母音 o 的字挖空：h _ l _、b _ _ t、sn _ _ */
function longOBlank(word, spell) {
  if (spell === 'o_e') {
    const m = word.match(/^(.*)o([^aeiou])e$/i);
    return m ? (m[1] + ' _ ' + m[2] + ' _').trim() : '';
  }
  const i = word.toLowerCase().indexOf(spell);
  if (i < 0) return '';
  return (word.slice(0, i) + ' _ _ ' + word.slice(i + 2)).replace(/\s+/g, ' ').trim();
}

/** 長 e 的字挖空：r _ _ d、th _ s _ */
function longEBlank(word, spell) {
  if (spell === 'e_e') {
    const m = word.match(/^(.*)e([^aeiou])e$/i);
    return m ? (m[1] + ' _ ' + m[2] + ' _').trim() : '';
  }
  const i = word.toLowerCase().indexOf(spell);
  return i < 0 ? '' : word.slice(0, i) + ' _ _ ' + word.slice(i + 2);
}

const VOWEL_LABEL = {
  a: '長母音 a（/eɪ/，像 cake、rain、play）', e: '長母音 e（/i/，像 tree、tea、these）', i: '長母音 i（/aɪ/，像 bite、pie、night）',
  o: '長母音 o（/oʊ/，像 home、boat、snow）', u: '長母音 u（/u/、/ju/，像 cute、blue、fruit）',
};
const VOWEL_SHORT = { a: '長母音 a（/eɪ/）', e: '長母音 e（/i/）', i: '長母音 i（/aɪ/）', o: '長母音 o（/oʊ/）', u: '長母音 u（/u/、/ju/）' };

// ---------- 題型 ----------

/** 長母音的三種練習：找字、拼法、聽音（順序＝出題程式裡的 mode） */
export const VOWEL_PARTS = ['find', 'spell', 'listen'];

export const ENGLISH_TYPES = {
  /** A 看圖拼字：圖＋字數提示，寫出地方或做的事（過去式） */
  'en-pic-spell'(rng, cfg) {
    const bank = need(cfg);
    const pool = PIC_KEYS.flatMap((k) => sectionItems(bank, k).map((x) => ({ ...x, key: k }))).filter((x) => x.opts.pic);
    if (!pool.length) throw new Error('教材檔沒有有圖的單字（places、activities 或 drinks）');
    const it = rng.pick(pool);
    const en = it.cols[0];
    const isAct = !!it.opts.base;
    return {
      type: '填答', lang: 'en', image: picUrl(cfg, it.opts.pic), speech: '',
      text: '看圖寫英文' + PIC_ASK[it.key] + '：\n' + letterHint(en)
        + '\n✏️ 要寫出完整的英文，提示裡已經給的字母也要寫（一條底線是一個字母，例如 c _ t 要寫 cat）。',
      answers: [en],
      tip: en + '（' + it.cols[1] + '）' + (isAct ? '。原形是 ' + it.opts.base + '，過去式是 ' + en + '。' : '。') + (it.opts.tip || ''),
    };
  },

  /** C 看圖選字 */
  'en-pic-choose'(rng, cfg) {
    const bank = need(cfg);
    const key = rng.pick(PIC_KEYS.filter((k) => sectionItems(bank, k).some((x) => x.opts.pic)));
    if (!key) throw new Error('教材檔沒有有圖的單字（places、activities 或 drinks）');
    const pool = items(bank, key).filter((x) => x.opts.pic);
    const it = rng.pick(pool);
    const others = items(bank, key).filter((x) => x !== it).map((x) => x.cols[0]);
    return {
      type: '選擇', lang: 'en', image: picUrl(cfg, it.opts.pic), speech: '',
      text: PIC_CHOOSE[key],
      options: choice(rng, it.cols[0], others),
      tip: it.cols[0] + ' 是「' + it.cols[1] + '」。' + (it.opts.tip || ''),
    };
  },

  /** B 動詞填空：過去式（多數）或 he/she 現在式加 s */
  'en-verb-fill'(rng, cfg) {
    const bank = need(cfg);
    const vb = rng.pick(items(bank, 'verbs'));
    const [base, past, zh] = vb.cols;
    const now = rng.chance(0.25) && nowTimes(bank).length;
    if (now) {
      const who = rng.pick(items(bank, 'people', (x) => x.opts.pron === 'he' || x.opts.pron === 'she'));
      const t = rng.pick(nowTimes(bank));
      return {
        type: '填答', lang: 'en', speech: '',
        text: '填入正確的動詞：\n' + cap(who.cols[0]) + ' ___ ' + (vb.opts.obj || '') + ' ' + t.cols[0] + '.（' + base + '）',
        answers: [vb.opts.s || base + 's'],
        tip: t.cols[0] + '（' + t.cols[1] + '）是現在式，主詞 ' + who.cols[0] + ' 是 ' + who.opts.pron + '，動詞要加 s：' + base + ' → ' + (vb.opts.s || base + 's') + '。',
      };
    }
    const who = rng.pick(items(bank, 'people'));
    const t = rng.pick(pastTimes(bank));
    const subj = who.cols[0] === 'I' || who.opts.name ? who.cols[0] : cap(who.cols[0]);
    return {
      type: '填答', lang: 'en', speech: '',
      text: '填入正確的動詞：\n' + subj + ' ___ ' + (vb.opts.obj || '') + ' ' + t.cols[0] + '.（' + base + '）',
      answers: [past],
      tip: t.cols[0] + '（' + t.cols[1] + '）是過去的時間，要用過去式：' + base + '（' + zh + '）→ ' + past + '，' + (vb.opts.kind || '') + '。過去式不管主詞是誰都一樣。',
    };
  },

  /** B 看圖填地方：I went to the ___ last weekend. */
  'en-place-fill'(rng, cfg) {
    const bank = need(cfg);
    const it = rng.pick(items(bank, 'places').filter((x) => x.opts.pic));
    const t = rng.pick(pastTimes(bank));
    return {
      type: '填答', lang: 'en', image: picUrl(cfg, it.opts.pic), speech: '',
      text: '看圖填空：\nI went to the ___ ' + t.cols[0] + '.',
      answers: [it.cols[0]],
      tip: '圖是' + it.cols[1] + '：' + it.cols[0] + '。I went to the ' + it.cols[0] + ' ' + t.cols[0] + '.（我' + t.cols[1] + '去了' + it.cols[1] + '。）',
    };
  },

  /** C 句型問答：選出正確的回答 */
  'en-pattern-choose'(rng, cfg) {
    const bank = need(cfg);
    const pat = rng.pick(items(bank, 'patterns'));
    const { v } = scene(rng, bank);
    const q = tidy(fillT(pat.cols[0], v));
    const right = tidy(fillT(pat.cols[1], v));
    const wrongs = String(pat.opts.wrong || '').split(';;').map((s) => tidy(fillT(s.trim(), v))).filter(Boolean);
    const ctx = pat.opts.ctx ? fillT(pat.opts.ctx, v) + '\n' : '';
    const isWh = /^(Where|What|When|Who|How)\b/.test(q);
    return {
      type: '選擇', lang: 'en', speech: q,
      text: ctx + q,
      options: choice(rng, right, wrongs),
      tip: pat.opts.tip ? fillT(pat.opts.tip, v) : isWh
        ? '問「' + q.split(' ')[0] + '」不能用 Yes／No 回答；問句用 did，回答要用過去式：' + right
        : 'Did 開頭的問句，用 Yes, … did. 或 No, … didn\'t. 回答（didn\'t ＝ did not）。正確答案：' + right,
    };
  },

  /** C 軟 c 和硬 c */
  'en-c-sound'(rng, cfg) {
    const bank = need(cfg);
    const soft = items(bank, 'soft-c');
    const hard = items(bank, 'hard-c');
    const mode = rng.int(0, 2);
    if (mode === 2) {
      // 這個字的 c 唸什麼？（只出只有一種 c 的字）
      const isSoft = rng.chance(0.5);
      const w = rng.pick(isSoft ? soft.filter((x) => !x.opts.hard) : hard).cols[0];
      const right = isSoft ? '/s/（軟 c）' : '/k/（硬 c）';
      return {
        type: '選擇', lang: 'en', speech: w,
        text: w + ' 裡的 c 唸什麼音？',
        options: rng.shuffle([{ text: '/s/（軟 c）', correct: isSoft }, { text: '/k/（硬 c）', correct: !isSoft }]),
        tip: (isSoft ? 'c 後面接 e、i、y 唸 /s/：' : 'c 後面接 a、o、u、子音或在字尾唸 /k/：') + w + '。',
      };
    }
    const wantSoft = mode === 0;
    const sample = rng.pick(wantSoft ? soft.filter((x) => !x.opts.hard) : hard).cols[0];
    const rightPool = (wantSoft ? soft : hard).filter((x) => x.cols[0] !== sample);
    const right = rng.pick(rightPool).cols[0];
    // 問硬 c 時，裡面也有硬 c 的軟 c 字（cycle）不能當錯的選項
    const wrongPool = (wantSoft ? hard : soft.filter((x) => !x.opts.hard)).map((x) => x.cols[0]);
    return {
      type: '選擇', lang: 'en', speech: '',
      text: '哪一個字裡的 c 和 ' + sample + ' 的 c 一樣，唸 ' + (wantSoft ? '/s/' : '/k/') + '？',
      options: choice(rng, right, rng.shuffle(wrongPool), 3),
      tip: wantSoft
        ? 'c 後面接 e、i、y 唸 /s/（軟 c），像 ' + sample + '、' + right + '；candy、coat 的 c 唸 /k/。'
        : 'c 後面接 a、o、u、子音或在字尾唸 /k/（硬 c），像 ' + sample + '、' + right + '；city、ice 的 c 唸 /s/。',
    };
  },

  /** D 聽寫：單字片語或整句，網站唸，小孩打出來 */
  'en-dictation'(rng, cfg) {
    const bank = need(cfg);
    if (has(bank, 'make') && rng.chance(0.4)) {
      const s = makeSentence(rng, bank);
      return {
        type: '填答', lang: 'en', speech: s.en, speechOnly: true, sentence: true,
        text: '聽寫：按「🔊 聽」，寫出聽到的整句英文。',
        answers: s.answers,
        tip: s.en + '（' + s.zh + '）' + SENT_TIP,
      };
    }
    const pool = [...sectionItems(bank, 'places'), ...sectionItems(bank, 'activities'), ...sectionItems(bank, 'drinks'),
      ...sectionItems(bank, 'fruits'), ...sectionItems(bank, 'days'), ...sectionItems(bank, 'subjects'), ...sectionItems(bank, 'quantities'), ...sectionItems(bank, 'months'), ...sectionItems(bank, 'times').filter((x) => !x.opts.now)];
    if (!pool.length) throw new Error('教材檔沒有可以聽寫的單字');
    const it = rng.pick(pool);
    return {
      type: '填答', lang: 'en', speech: it.cols[0], speechOnly: true,
      text: '聽寫：按「🔊 聽」，寫出聽到的英文。',
      answers: [it.cols[0]],
      tip: it.cols[0] + '（' + it.cols[1] + '）',
    };
  },

  /** 單字填進句子（2026-12-23）：教材檔 fill 段寫「句子（___ 是空格）| 單字從哪一段抽」，給中文和字數提示 */
  'en-word-fill'(rng, cfg) {
    const bank = need(cfg);
    const tpl = rng.pick(items(bank, 'fill'));
    const it = rng.pick(items(bank, tpl.cols[1]));
    const line = tidy(fillT(tpl.cols[0], scene(rng, bank).v));
    return {
      type: '填答', lang: 'en', speech: '', freshAnswer: true,
      text: '看中文，把英文填進句子裡：\n' + line + '（' + it.cols[1] + '）\n' + letterHint(it.cols[0])
        + '\n✏️ 只要寫空格裡的英文，提示裡已經給的字母也要寫（一條底線是一個字母）。',
      answers: [it.cols[0]],
      tip: line.replace('___', it.cols[0]) + '　' + it.cols[1] + ' ＝ ' + it.cols[0] + '。' + (it.opts.tip || ''),
    };
  },

  /** 聽單字拼字（2026-12-23）：只唸一個單字，給字數提示；單字從教材檔 fill 段用到的那幾段抽 */
  'en-word-listen'(rng, cfg) {
    const bank = need(cfg);
    const keys = [...new Set(items(bank, 'fill').map((x) => x.cols[1]))];
    const it = rng.pick(keys.flatMap((k) => items(bank, k)));
    return {
      type: '填答', lang: 'en', speech: it.cols[0], speechOnly: true, freshAnswer: true,
      text: '聽一聽，拼拼看：按「🔊 聽」，寫出聽到的英文。\n' + letterHint(it.cols[0]),
      answers: [it.cols[0]],
      tip: it.cols[0] + '（' + it.cols[1] + '）。' + (it.opts.tip || ''),
    };
  },

  /** E 看中文寫英文：片語（過去式）或整句 */
  'en-zh-en'(rng, cfg) {
    const bank = need(cfg);
    if (rng.chance(0.5)) {
      const s = makeSentence(rng, bank);
      return {
        type: '填答', lang: 'en', speech: '', sentence: true,
        text: '看中文寫英文（寫整句）：\n' + s.zh,
        answers: s.answers,
        tip: s.en + '　' + SENT_TIP + '時間詞放句首或句尾都可以。',
      };
    }
    const isAct = rng.chance(0.65);
    const it = rng.pick(items(bank, isAct ? 'activities' : 'places'));
    return {
      type: '填答', lang: 'en', speech: '',
      text: '看中文寫英文：' + it.cols[1] + (isAct ? '（過去式）' : ''),
      answers: [it.cols[0]],
      tip: it.cols[1] + ' ＝ ' + it.cols[0] + (isAct ? '（原形 ' + it.opts.base + '）' : '') + '。',
    };
  },

  /** F Do 還是 Does、do／does／don't／doesn't、like 還是 likes */
  'en-do-does'(rng, cfg) {
    const bank = need(cfg);
    const people = items(bank, 'people', (x) => x.opts.pron !== 'I');
    const p = rng.pick(people);
    const third = isThird(p);
    const d = rng.pick(items(bank, 'drinks'));
    const subj = p.cols[0];
    const zh = zhName(p.cols[1]);
    const mode = rng.int(0, 3);
    if (mode === 0) {
      // ___ Kate like tea?
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字：\n___ ' + subj + ' like ' + d.cols[0] + '?',
        options: rng.shuffle([{ text: 'Do', correct: !third }, { text: 'Does', correct: third }]),
        tip: subj + (third ? ' 是 ' + p.opts.pron + '，用 Does：Does ' : ' 用 Do：Do ') + subj + ' like ' + d.cols[0] + '?　' + DO_RULE,
      };
    }
    if (mode === 1) {
      // Does Kate like tea? Yes, she ___.／No, she ___.
      const ansWho = p.opts.pron === 'you' ? 'I' : p.opts.pron;
      const yes = rng.chance(0.5);
      const q = (third ? 'Does ' : 'Do ') + subj + ' like ' + d.cols[0] + '?';
      const right = yes ? (third ? 'does' : 'do') : (third ? "doesn't" : "don't");
      const wrong = yes ? (third ? 'do' : 'does') : (third ? "don't" : "doesn't");
      return {
        type: '選擇', lang: 'en', speech: q,
        text: '選出正確的字：\n' + q + '\n' + (yes ? 'Yes, ' : 'No, ') + ansWho + ' ___.',
        options: rng.shuffle([{ text: right, correct: true }, { text: wrong, correct: false }]),
        tip: (third ? 'Does 問、does 答' : 'Do 問、do 答') + '：' + (yes ? 'Yes, ' : 'No, ') + ansWho + ' ' + right + '.'
          + (yes ? '' : third ? "（doesn't ＝ does not）" : "（don't ＝ do not）"),
      };
    }
    if (mode === 2) {
      // Kate ___ tea.（like／likes）
      const all = items(bank, 'people');
      const pp = rng.pick(all);
      const t3 = isThird(pp);
      const s = pp.opts.name || pp.cols[0] === 'I' ? pp.cols[0] : cap(pp.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字：\n' + s + ' ___ ' + d.cols[0] + '.\n（' + zhName(pp.cols[1]) + '喜歡' + d.cols[1] + '。）',
        options: rng.shuffle([{ text: 'like', correct: !t3 }, { text: 'likes', correct: t3 }]),
        tip: t3 ? pp.cols[0] + ' 是 ' + pp.opts.pron + '，like 要加 s：' + s + ' likes ' + d.cols[0] + '.'
          : pp.cols[0] + ' 不是 he、she，like 不加 s：' + s + ' like ' + d.cols[0] + '.',
      };
    }
    // Does Kate ___ tea?（問句裡用原形）
    return {
      type: '選擇', lang: 'en', speech: '',
      text: '選出正確的字：\n' + (third ? 'Does ' : 'Do ') + subj + ' ___ ' + d.cols[0] + '?',
      options: rng.shuffle([{ text: 'like', correct: true }, { text: 'likes', correct: false }]),
      tip: 'do、does 後面的動詞用原形：' + (third ? 'Does ' : 'Do ') + subj + ' like ' + d.cols[0] + '?' + (third ? '（s 已經跑到 does 上了，like 不再加 s）' : ''),
    };
  },

  /** G 長母音 e：e_e、ea、ee 都唸 /i/；分辨短母音 */
  'en-long-e'(rng, cfg) {
    const bank = need(cfg);
    const longs = items(bank, 'long-e');
    const shorts = items(bank, 'short');
    const mode = cfg._part ? VOWEL_PARTS.indexOf(cfg._part) : rng.int(0, 2);
    if (mode === 0) {
      // 哪一個字有長 e 的音？
      const it = rng.pick(longs);
      const wrongs = rng.shuffle(shorts).slice(0, 3).map((x) => x.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '哪一個字裡有長母音 e（唸 /i/，像 tea、tree、these）？',
        options: choice(rng, it.cols[0], wrongs),
        tip: it.cols[0] + '（' + it.cols[1] + '）的 ' + it.opts.spell + ' 唸長長的 /i/。e_e、ea、ee 都是長 e；pet、bed 的 e 是短 e。',
      };
    }
    if (mode === 1) {
      // r _ _ d（閱讀）要填哪一組？
      const it = rng.pick(longs);
      const blank = longEBlank(it.cols[0], it.opts.spell);
      if (!blank) retry();
      return {
        type: '選擇', lang: 'en', speech: it.cols[0],
        text: '按「🔊 聽」，空格要填哪一組字母？\n' + blank + '（' + it.cols[1] + '）',
        options: rng.shuffle(['e_e', 'ea', 'ee'].map((x) => ({ text: x, correct: x === it.opts.spell }))),
        tip: it.cols[0] + '（' + it.cols[1] + '）寫成 ' + it.opts.spell + '。三種寫法唸起來一樣，要多看幾次記住拼法。',
      };
    }
    // 聽音分辨：pet 還是 Pete？
    const pairs = shorts.filter((x) => x.opts.long);
    const sh = rng.pick(pairs);
    const lg = longs.find((x) => x.cols[0] === sh.opts.long);
    if (!lg) retry();
    const sayLong = rng.chance(0.5);
    const said = sayLong ? lg : sh;
    return {
      type: '選擇', lang: 'en', speech: said.cols[0], speechOnly: true,
      text: '按「🔊 聽」，選出你聽到的字：',
      options: rng.shuffle([{ text: lg.cols[0], correct: sayLong }, { text: sh.cols[0], correct: !sayLong }]),
      tip: said.cols[0] + '（' + said.cols[1] + '）。' + lg.cols[0] + ' 的音拉長（/i/），' + sh.cols[0] + ' 的音短短的。',
    };
  },

  /** H 點字卡重組句子：看中文，把字卡排成英文句子（多一張容易搞混的字卡和一個用不到的標點） */
  'en-tiles'(rng, cfg) {
    const bank = need(cfg);
    const { v, who } = scene(rng, bank);
    const vv = withSubject(v, who);
    const tpl = rng.pick(items(bank, 'make'));
    const raw = tpl.cols[0].trim();
    const punct = /[.?!]$/.test(raw) ? raw.slice(-1) : '.';
    const body = raw.replace(/[.?!]$/, '');
    // {drink}、{group} 這種一個變數是一張卡（bubble tea、my friends），其他照空格分開
    const tiles = body.split(' ').filter(Boolean).map((t) => fillT(t, vv));
    const en = tidy(tiles.join(' ') + punct);
    const zh = fillT(tpl.cols[1] || '', vv).trim();
    const swaps = tiles.filter((t) => TILE_PAIRS[t]);
    const extra = swaps.length ? [TILE_PAIRS[rng.pick(swaps)]] : [];
    const all = [...tiles, ...extra, punct, punct === '?' ? '.' : '?'];
    let shuffled = rng.shuffle(all);
    for (let i = 0; i < 5 && shuffled.slice(0, tiles.length).join(' ') === tiles.join(' '); i++) shuffled = rng.shuffle(all);
    const verbHint = /\bbirthday\b|\bdate\b|\d(st|nd|rd|th)\b/.test(en)
      ? 'in／on（只有月份用 in，有幾月幾日用 on）和 When／What'
      : /'d like|\bwould\b/.test(en)
      ? "I'd／He'd／She'd／They'd 和量詞單複數（bowl／bowls）"
      : /\bfavorite\b|\bclass\b/.test(en)
      ? 'my／your／his／her／their（是誰的）'
      : /\bneeds?\b/.test(en)
      ? 'do／does、need／needs 和單複數'
      : /\b(day|today|isn't|It's)\b/i.test(en)
        ? "問句開頭（What day / Is it）和 is／isn't"
        : 'do／does、like／likes';
    return {
      type: '填答', lang: 'en', speech: '', sentence: true, tiles: shuffled,
      text: '把字卡排成英文句子：\n' + zh + '\n（有一張字卡和一個標點用不到）',
      answers: [en],
      tip: en + '　先找誰（主詞），再決定 ' + verbHint + '；問句後面放問號，其他放句點。',
    };
  },

  /** I How many ＋ need／needs ＋ 單複數（四上 Unit 2 核心文法，4 種變化） */
  'en-how-many'(rng, cfg) {
    const bank = need(cfg);
    const fruits = items(bank, 'fruits');
    const f = rng.pick(fruits);
    const plural = f.cols[0];
    const sg = f.opts.sg || plural.replace(/s$/, '');
    const unit = f.opts.unit || '個';
    const nums = sectionItems(bank, 'numbers').filter((x) => Number(x.opts.n) >= 2);
    const num = nums.length ? rng.pick(nums) : { cols: ['three', '三'], opts: { n: '3' } };
    const people = items(bank, 'people', (x) => x.opts.pron !== 'I');
    const p = rng.pick(people);
    const third = isThird(p);
    const subj = p.cols[0];
    const mode = rng.int(0, 3);
    if (mode === 0) {
      // How many ___ do/does <subj> need?（一定要用複數）
      const aux = third ? 'does' : 'do';
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字：\nHow many ___ ' + aux + ' ' + subj + ' need?',
        options: rng.shuffle([{ text: plural, correct: true }, { text: sg, correct: false }]),
        tip: 'How many（多少）後面的名詞一定要用複數（加 s）：How many ' + plural + ' ' + aux + ' ' + subj + ' need?',
      };
    }
    if (mode === 1) {
      // How many apples ___ Kate need?（do / does）
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字：\nHow many ' + plural + ' ___ ' + subj + ' need?',
        options: rng.shuffle([{ text: 'do', correct: !third }, { text: 'does', correct: third }]),
        tip: subj + (third ? ' 是 ' + p.opts.pron + '，用 does：How many ' + plural + ' does ' : ' 用 do：How many ' + plural + ' do ')
          + subj + ' need?　' + DO_RULE,
      };
    }
    if (mode === 2) {
      // Kate ___ three apples.（need / needs）
      const pp = rng.pick(items(bank, 'people'));
      const t3 = isThird(pp);
      const s = pp.opts.name || pp.cols[0] === 'I' ? pp.cols[0] : cap(pp.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字：\n' + s + ' ___ ' + num.cols[0] + ' ' + plural + '.\n（' + zhName(pp.cols[1]) + '需要' + num.cols[1] + unit + f.cols[1] + '。）',
        options: rng.shuffle([{ text: 'need', correct: !t3 }, { text: 'needs', correct: t3 }]),
        tip: t3
          ? pp.cols[0] + ' 是 ' + pp.opts.pron + '，肯定句 need 要加 s：' + s + ' needs ' + num.cols[0] + ' ' + plural + '.'
          : pp.cols[0] + ' 不是 he、she，need 不加 s：' + s + ' need ' + num.cols[0] + ' ' + plural + '.',
      };
    }
    // She needs one ___. vs She needs four ___.（單複數切換）
    const pp = rng.pick(items(bank, 'people'));
    const t3 = isThird(pp);
    const s = pp.opts.name || pp.cols[0] === 'I' ? pp.cols[0] : cap(pp.cols[0]);
    const verb = t3 ? 'needs' : 'need';
    const isOne = rng.chance(0.5);
    const qtyEn = isOne ? 'one' : num.cols[0];
    const qtyZh = isOne ? '一' : num.cols[1];
    return {
      type: '選擇', lang: 'en', speech: '',
      text: '選出正確的字：\n' + s + ' ' + verb + ' ' + qtyEn + ' ___.\n（' + zhName(pp.cols[1]) + '需要' + qtyZh + unit + f.cols[1] + '。）',
      options: rng.shuffle([{ text: sg, correct: isOne }, { text: plural, correct: !isOne }]),
      tip: isOne
        ? '只有 1 個（one）的時候水果用單數、不加 s：' + s + ' ' + verb + ' one ' + sg + '.'
        : '數量 2 個以上（' + qtyEn + '）的時候水果要用複數、加 s：' + s + ' ' + verb + ' ' + qtyEn + ' ' + plural + '.',
    };
  },

  /** J 長母音 i：i_e、ie、igh 都唸 /aɪ/；分辨非長母音 i */
  'en-long-i'(rng, cfg) {
    const bank = need(cfg);
    const longs = items(bank, 'long-i');
    const shorts = items(bank, 'short-i');
    const mode = cfg._part ? VOWEL_PARTS.indexOf(cfg._part) : rng.int(0, 2);
    if (mode === 0) {
      const it = rng.pick(longs);
      const wrongs = rng.shuffle(shorts).slice(0, 3).map((x) => x.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '哪一個字裡有長母音 i（唸 /aɪ/，像 bite、pie、night）？',
        options: choice(rng, it.cols[0], wrongs),
        tip: it.cols[0] + '（' + it.cols[1] + '）的 ' + it.opts.spell + ' 唸長母音 /aɪ/。i_e、ie、igh 都是長母音 i。',
      };
    }
    if (mode === 1) {
      const it = rng.pick(longs);
      const blank = longIBlank(it.cols[0], it.opts.spell);
      if (!blank) retry();
      return {
        type: '選擇', lang: 'en', speech: it.cols[0],
        text: '按「🔊 聽」，空格要填哪一組字母？\n' + blank + '（' + it.cols[1] + '）',
        options: rng.shuffle(['i_e', 'ie', 'igh'].map((x) => ({ text: x, correct: x === it.opts.spell }))),
        tip: it.cols[0] + '（' + it.cols[1] + '）寫成 ' + it.opts.spell + '。i_e、ie、igh 唸起來都是長母音 /aɪ/，要記住拼法。',
      };
    }
    const pairs = shorts.filter((x) => x.opts.long);
    const sh = rng.pick(pairs);
    const lg = longs.find((x) => x.cols[0] === sh.opts.long);
    if (!lg) retry();
    const sayLong = rng.chance(0.5);
    const said = sayLong ? lg : sh;
    return {
      type: '選擇', lang: 'en', speech: said.cols[0], speechOnly: true,
      text: '按「🔊 聽」，選出你聽到的字：',
      options: rng.shuffle([{ text: lg.cols[0], correct: sayLong }, { text: sh.cols[0], correct: !sayLong }]),
      tip: said.cols[0] + '（' + said.cols[1] + '）。' + lg.cols[0] + ' 唸長母音 /aɪ/，' + sh.cols[0] + ' 唸的音不同喔。',
    };
  },

  /** K Review 1 長母音 a／e／i 三音綜合辨別（同音好朋友、分類辨音、聽音三選一） */
  'en-vowel-mix'(rng, cfg) {
    const bank = need(cfg);
    // 有哪幾段就考哪幾種長母音（Review 1：a、e、i；Review 2：a、e、i、o、u）
    const groups = ['a', 'e', 'i', 'o', 'u']
      .map((k) => ({ k, label: VOWEL_LABEL[k], shortLabel: VOWEL_SHORT[k], items: sectionItems(bank, 'vowel-' + k) }))
      .filter((g) => g.items.length);
    if (groups.length < 2) throw new Error('教材檔至少要有兩段 vowel-a／vowel-e／vowel-i／vowel-o／vowel-u');
    const triples = sectionItems(bank, 'vowel-triples');
    const mode = cfg._part === 'listen' ? 2 : cfg._part || !triples.length ? rng.int(0, 1) : rng.int(0, 2);
    if (mode === 2 && !triples.length) throw new Error('教材檔沒有 vowel-triples，出不了聽音題');
    if (mode === 0) {
      // 哪一個字和 <sample> 有相同的長母音？
      const g = rng.pick(groups);
      const [sample, right] = rng.shuffle(g.items);
      if (!sample || !right) retry();
      const others = groups.filter((x) => x !== g).map((x) => rng.pick(x.items).cols[0]);
      return {
        type: '選擇', lang: 'en', speech: sample.cols[0],
        text: '哪一個字的長母音和 ' + sample.cols[0] + ' 一樣？',
        options: choice(rng, right.cols[0], others, 3),
        tip: sample.cols[0] + '（' + sample.opts.spell + '）和 ' + right.cols[0] + '（' + right.opts.spell + '）都是' + g.shortLabel + '。',
      };
    }
    if (mode === 1) {
      // 這個字唸哪一種長母音？（選項最多 4 個）
      const g = rng.pick(groups);
      const it = rng.pick(g.items);
      const opts = groups.length <= 4 ? groups : [g, ...rng.shuffle(groups.filter((x) => x !== g)).slice(0, 3)];
      return {
        type: '選擇', lang: 'en', speech: it.cols[0],
        text: '「' + it.cols[0] + '」（' + it.cols[1] + '）裡面的母音唸哪一種長母音？',
        options: rng.shuffle(opts.map((x) => ({ text: x.label, correct: x === g }))),
        tip: it.cols[0] + '（' + it.cols[1] + '）的 ' + it.opts.spell + ' 唸' + g.shortLabel + '。',
      };
    }
    // 聽音三選一（例如 bait / beat / bite；v=a,o,i 寫三個字各是哪一種）
    const tr = rng.pick(triples);
    const words = [tr.cols[0], tr.cols[1], tr.cols[2]];
    const idx = rng.int(0, 2);
    const said = words[idx];
    const vs = String(tr.opts.v || 'a,e,i').split(',').map((x) => x.trim());
    return {
      type: '選擇', lang: 'en', speech: said, speechOnly: true,
      text: '按「🔊 聽」，選出你聽到的字：',
      options: rng.shuffle(words.map((w, i) => ({ text: w, correct: i === idx }))),
      tip: '剛才唸的是 ' + said + '（' + (VOWEL_SHORT[vs[idx]] || '') + '）。' + (tr.opts.zh || ''),
    };
  },

  /** L 英語短文閱讀理解（原創短文／對話，支援 _batch 同篇連答；標記 noRace 不進 60 秒搶答賽） */
  'en-reading'(rng, cfg) {
    const bank = need(cfg);
    const passages = items(bank, 'passages');
    const qs = items(bank, 'reading');
    const pMap = new Map(passages.map((p) => [p.cols[0], p]));
    let item = null;
    if (cfg?._batch) {
      if (!cfg._batch.queue) {
        // 把有題目的短文隨機洗牌，每篇依序排進佇列，確保一次讀完 1 篇再換下一篇
        const byP = new Map();
        for (const q of qs) {
          const pid = q.cols[0];
          if (!pMap.has(pid)) continue;
          if (!byP.has(pid)) byP.set(pid, []);
          byP.get(pid).push(q);
        }
        const queue = [];
        for (const pid of rng.shuffle([...byP.keys()])) queue.push(...byP.get(pid));
        cfg._batch.queue = queue;
        cfg._batch.idx = 0;
      }
      if (cfg._batch.queue.length) {
        item = cfg._batch.queue[cfg._batch.idx % cfg._batch.queue.length];
        cfg._batch.idx++;
      }
    }
    if (!item) item = rng.pick(qs);
    const p = pMap.get(item.cols[0]);
    if (!p) retry();
    const title = p.cols[1] || '';
    const body = String(p.cols[2] || '').replace(/\\n/g, '\n');
    const qText = item.cols[1];
    const right = item.cols[2];
    const wrongs = String(item.opts.wrong || '').split(';;').map((s) => s.trim()).filter(Boolean);
    return {
      type: '選擇', lang: 'en', speech: body.replace(/\n+/g, ' '), noRace: true,
      text: '【閱讀短文】' + title + '\n' + body + '\n\n問題：' + qText,
      options: choice(rng, right, wrongs),
      tip: item.opts.tip || ('正確答案：' + right),
    };
  },

  /** M 星期／月份拼字：給中文＋英文縮寫＋字數底線提示，寫出完整的字（教材檔有 days 考星期，有 months 考月份） */
  'en-day-spell'(rng, cfg) {
    const bank = need(cfg);
    const c = calendarOf(bank);
    // May 的縮寫就是 May，提示會直接露出答案，不考
    const it = rng.pick(c.list.filter((x) => String(x.opts.abbr || '').replace('.', '') !== x.cols[0]));
    const en = it.cols[0];
    return {
      type: '填答', lang: 'en', speech: '',
      text: '看中文和縮寫，拼出' + c.word + '的完整英文（首字要大寫）：\n' + it.cols[1] + '（縮寫：' + it.opts.abbr + '）\n' + letterHint(en)
        + '\n✏️ 要寫出完整的英文，提示裡已經給的字母也要寫（一條底線是一個字母）。',
      answers: [en],
      tip: en + '（' + it.cols[1] + '，縮寫 ' + it.opts.abbr + '）。' + (it.opts.tip || c.word + '是專有名詞，首字一定要大寫喔！'),
    };
  },

  /** N 星期／月份選字：看日曆縮寫或前後順序選出正確的字 */
  'en-day-choose'(rng, cfg) {
    const bank = need(cfg);
    const c = calendarOf(bank);
    const ds = c.list;
    const idx = rng.int(0, ds.length - 1);
    const it = ds[idx];
    const prev = ds[(idx + ds.length - 1) % ds.length];
    const next = ds[(idx + 1) % ds.length];
    const others = ds.filter((x) => x !== it).map((x) => x.cols[0]);
    if (rng.chance(0.5) && it.opts.abbr !== it.cols[0]) {
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '日曆上寫著「' + it.opts.abbr + '」（' + it.cols[1] + '），這是' + c.ask + '？',
        options: choice(rng, it.cols[0], others),
        tip: it.opts.abbr + ' 是 ' + it.cols[0] + '（' + it.cols[1] + '）的縮寫。' + (it.opts.tip || ''),
      };
    }
    return {
      type: '選擇', lang: 'en', speech: '',
      text: '【日曆順序】' + prev.opts.abbr + '（' + prev.cols[1] + '）→［' + c.now + '］→ ' + next.opts.abbr + '（' + next.cols[1] + '）\n' + c.now + '是' + c.ask + '？',
      options: choice(rng, it.cols[0], others),
      tip: prev.cols[1] + '的' + c.after + '、' + next.cols[1] + '的' + c.before + '是' + it.cols[1] + '：' + it.cols[0] + '。',
    };
  },

  /** O 專有名詞與大小寫（一般名詞 vs 專有名詞、句子填空大小寫、星期推算＋大寫） */
  'en-proper-noun'(rng, cfg) {
    const bank = need(cfg);
    const propers = items(bank, 'proper');
    const commons = items(bank, 'common');
    const ds = sectionItems(bank, 'days');
    const mode = ds.length ? rng.int(0, 2) : rng.int(0, 1);
    if (mode === 0) {
      // 哪一個字是專有名詞，字首一定要大寫？（全部先用小寫呈現，考觀念）
      const p = rng.pick(propers);
      const wrongs = rng.shuffle(commons).slice(0, 3).map((x) => x.cols[0].toLowerCase());
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '下面哪一個字是「專有名詞」，字首字母一定要大寫？',
        options: choice(rng, p.cols[0].toLowerCase(), wrongs),
        tip: p.cols[0] + '（' + p.cols[1] + '）是「' + (p.opts.cat || '專有名詞') + '」，字首一定要大寫！其他三個是一般名詞，在句中用小寫。',
      };
    }
    if (mode === 1) {
      // 句子填空選正確大小寫寫法
      const isProp = rng.chance(0.5);
      const it = rng.pick((isProp ? propers : commons).filter((x) => x.opts.sent));
      if (!it) retry();
      const right = isProp ? it.cols[0] : it.cols[0].toLowerCase();
      const wrong = isProp ? it.cols[0].toLowerCase() : cap(it.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出大小寫正確的字填入空格：\n' + it.opts.sent,
        options: rng.shuffle([{ text: right, correct: true }, { text: wrong, correct: false }]),
        tip: isProp
          ? right + '（' + it.cols[1] + '）是「' + (it.opts.cat || '專有名詞') + '」，字首一定要大寫：' + right + '。'
          : right + '（' + it.cols[1] + '）是一般名詞，不在句首時用小寫：' + right + '。',
      };
    }
    // 星期推算＋正確大小寫
    const idx = rng.int(0, ds.length - 1);
    const it = ds[idx];
    const prev = ds[(idx + ds.length - 1) % ds.length];
    const wrongDay = rng.pick(ds.filter((x) => x !== it && x !== prev));
    return {
      type: '選擇', lang: 'en', speech: '',
      text: '昨天是 ' + prev.opts.abbr + '（' + prev.cols[1] + '），今天是星期幾？（注意大小寫）',
      options: rng.shuffle([
        { text: it.cols[0], correct: true },
        { text: it.cols[0].toLowerCase(), correct: false },
        { text: wrongDay.cols[0], correct: false },
      ]),
      tip: prev.cols[1] + '的隔天是' + it.cols[1] + '，而且星期是專有名詞，字首要大寫：' + it.cols[0] + '。',
    };
  },

  /** P 長母音 o：o_e、oa、ow 都唸 /oʊ/；分辨非長母音 o */
  'en-long-o'(rng, cfg) {
    const bank = need(cfg);
    const longs = items(bank, 'long-o');
    const shorts = items(bank, 'short-o');
    const mode = cfg._part ? VOWEL_PARTS.indexOf(cfg._part) : rng.int(0, 2);
    if (mode === 0) {
      const it = rng.pick(longs);
      const wrongs = rng.shuffle(shorts).slice(0, 3).map((x) => x.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '哪一個字裡有長母音 o（唸 /oʊ/，像 hole、boat、snow）？',
        options: choice(rng, it.cols[0], wrongs),
        tip: it.cols[0] + '（' + it.cols[1] + '）的 ' + it.opts.spell + ' 唸長母音 /oʊ/。o_e、oa、ow 都是長母音 o。',
      };
    }
    if (mode === 1) {
      const it = rng.pick(longs);
      const blank = longOBlank(it.cols[0], it.opts.spell);
      if (!blank) retry();
      return {
        type: '選擇', lang: 'en', speech: it.cols[0],
        text: '按「🔊 聽」，空格要填哪一組字母？\n' + blank + '（' + it.cols[1] + '）',
        options: rng.shuffle(['o_e', 'oa', 'ow'].map((x) => ({ text: x, correct: x === it.opts.spell }))),
        tip: it.cols[0] + '（' + it.cols[1] + '）寫成 ' + it.opts.spell + '。o_e、oa、ow 都唸長母音 /oʊ/，要多看幾次記住拼法。',
      };
    }
    const pairs = shorts.filter((x) => x.opts.long);
    const sh = rng.pick(pairs);
    const lg = longs.find((x) => x.cols[0] === sh.opts.long);
    if (!lg) retry();
    const sayLong = rng.chance(0.5);
    const said = sayLong ? lg : sh;
    return {
      type: '選擇', lang: 'en', speech: said.cols[0], speechOnly: true,
      text: '按「🔊 聽」，選出你聽到的字：',
      options: rng.shuffle([{ text: lg.cols[0], correct: sayLong }, { text: sh.cols[0], correct: !sayLong }]),
      tip: said.cols[0] + '（' + said.cols[1] + '）。' + lg.cols[0] + ' 唸長母音 /oʊ/，' + sh.cols[0] + ' 唸的音不同喔。',
    };
  },

  /** Q 長母音 u：u_e、ue、ui 都唸 /u/ 或 /ju/；分辨不是長母音 u 的字 */
  'en-long-u'(rng, cfg) {
    const bank = need(cfg);
    const longs = items(bank, 'long-u');
    const shorts = items(bank, 'short-u');
    const mode = cfg._part ? VOWEL_PARTS.indexOf(cfg._part) : rng.int(0, 2);
    if (mode === 0) {
      const it = rng.pick(longs);
      const wrongs = rng.shuffle(shorts).slice(0, 3).map((x) => x.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '哪一個字裡有長母音 u（唸 /u/ 或 /ju/，像 cute、blue、fruit）？',
        options: choice(rng, it.cols[0], wrongs),
        tip: it.cols[0] + '（' + it.cols[1] + '）的 ' + it.opts.spell + ' 唸長母音 u。u_e、ue、ui 都是長母音 u。',
      };
    }
    if (mode === 1) {
      const it = rng.pick(longs);
      const blank = vowelBlank(it.cols[0], it.opts.spell);
      if (!blank) retry();
      return {
        type: '選擇', lang: 'en', speech: it.cols[0],
        text: '按「🔊 聽」，空格要填哪一組字母？\n' + blank + '（' + it.cols[1] + '）',
        options: rng.shuffle(['u_e', 'ue', 'ui'].map((x) => ({ text: x, correct: x === it.opts.spell }))),
        tip: it.cols[0] + '（' + it.cols[1] + '）寫成 ' + it.opts.spell + '。u_e、ue、ui 都唸長母音 u，要多看幾次記住拼法。',
      };
    }
    const pairs = shorts.filter((x) => x.opts.long);
    const sh = rng.pick(pairs);
    const lg = longs.find((x) => x.cols[0] === sh.opts.long);
    if (!lg) retry();
    const sayLong = rng.chance(0.5);
    const said = sayLong ? lg : sh;
    return {
      type: '選擇', lang: 'en', speech: said.cols[0], speechOnly: true,
      text: '按「🔊 聽」，選出你聽到的字：',
      options: rng.shuffle([{ text: lg.cols[0], correct: sayLong }, { text: sh.cols[0], correct: !sayLong }]),
      tip: said.cols[0] + '（' + said.cols[1] + '）。' + lg.cols[0] + ' 唸長母音 u，' + sh.cols[0] + ' 唸的音不同喔。',
    };
  },

  /** R 是誰的：I → my、you → your、he → his、she → her、we → our、they → their（教材檔 possess 段） */
  'en-possessive'(rng, cfg) {
    const bank = need(cfg);
    const pm = possMap(bank);
    const people = items(bank, 'people', (x) => pm[x.opts.pron]);
    const subj = rng.pick(items(bank, 'subjects'));
    const sub = subj.cols[0];
    const rule = '主詞和「誰的」要配好：' + Object.entries(pm).map(([k, x]) => k + ' → ' + x.poss).join('、') + '。';
    // 錯選項：容易搞混的（his／her、主詞本身）＋其他「誰的」
    const opts = (pron, capFirst) => {
      const right = pm[pron].poss;
      const pair = { I: 'you', you: 'I', he: 'she', she: 'he', we: 'they', they: 'he' }[pron];
      const near = [pron, pm[pair]?.poss];
      const others = Object.values(pm).map((x) => x.poss).filter((w) => w !== right && !near.includes(w));
      const wrongs = [...near.filter(Boolean), rng.pick(others)].filter((w) => w !== right);
      const f = (w) => (capFirst ? cap(w) : w);
      return choice(rng, f(right), wrongs.map(f));
    };
    const mode = rng.int(0, 2);
    if (mode === 0) {
      // Amy likes art the best. → ___ favorite subject is art.
      const p = rng.pick(people);
      const pron = p.opts.pron;
      const third = pron === 'he' || pron === 'she';
      const who = p.cols[0] === 'I' || p.opts.name ? p.cols[0] : cap(p.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字填入空格：\n' + who + ' ' + (third ? 'likes' : 'like') + ' ' + sub + ' the best.\n→ ___ favorite subject is ' + sub + '.',
        options: opts(pron, true),
        tip: (p.cols[0] === pron ? '' : p.cols[0] + ' 是 ' + pron + '，') + pron + '（' + pm[pron].zh + '）→ ' + pm[pron].poss + '（' + pm[pron].possZh + '）。句子開頭要大寫：' + cap(pm[pron].poss) + ' favorite subject is ' + sub + '.',
      };
    }
    if (mode === 1) {
      // What's Ben's favorite subject? → ___ favorite subject is PE.
      const p = rng.pick(people.filter((x) => x.opts.pron !== 'I' && x.opts.pron !== 'we'));
      const pron = p.opts.pron;
      const ask = p.cols[0] === pron ? (pron === 'you' ? 'your' : pm[pron].poss) : (p.opts.name ? p.cols[0] : p.cols[0]) + "'s";
      const ans = pron === 'you' ? 'I' : pron;
      return {
        type: '選擇', lang: 'en', speech: "What's " + ask + ' favorite subject?',
        text: '選出正確的字填入空格：\nWhat\'s ' + ask + ' favorite subject?\n___ favorite subject is ' + sub + '.（' + subj.cols[1] + '）',
        options: opts(ans, true),
        tip: (pron === 'you' ? '別人問 your（你的），回答自己的要用 my（我的）。' : (p.cols[0] === pron ? '' : p.cols[0] + ' 是 ' + pron + '，') + pron + ' → ' + pm[pron].poss + '（' + pm[pron].possZh + '）。')
          + '答案：' + cap(pm[ans].poss) + ' favorite subject is ' + sub + '.',
      };
    }
    // 主詞 → 誰的
    const pron = rng.pick(Object.keys(pm));
    return {
      type: '選擇', lang: 'en', speech: '',
      text: '「' + pron + '」（' + pm[pron].zh + '）的「' + pm[pron].possZh + '」要用哪一個字？\n例：___ favorite subject is ' + sub + '.',
      options: opts(pron, false),
      tip: rule,
    };
  },

  /** P 量詞和單複數（六上 Unit 3）：three ___ of cake、什麼食物配什麼量詞、整個片語、餓了吃／渴了喝、看中文寫片語 */
  'en-quantity'(rng, cfg) {
    const bank = need(cfg);
    const cm = containerMap(bank);
    const nums = items(bank, 'numbers');
    const food = rng.pick(items(bank, 'foods'));
    const ct = cm[food.opts.c];
    const no = listOpt(food.opts.no).filter((k) => cm[k]);
    if (!ct || !no.length) throw new Error('教材檔 foods 的 ' + food.cols[0] + ' 要有 c= 和 no=');
    const cue = (p) => p.zh + (p.ct.cue ? '，' + p.ct.cue : '');
    const mode = rng.int(0, 4);
    if (mode === 0) {
      // 量詞變複數：I'd like three ___ of cake.
      const num = rng.pick(nums.filter((x) => Number(x.opts.n) >= 2));
      const p = qPhrase(cm, food, num);
      const es = /es$/.test(ct.pl);
      const wrongs = [ct.sg, ...(/x$/.test(ct.sg) ? [ct.sg + 's'] : []), ...rng.shuffle(no.map((k) => cm[k].pl))].slice(0, 3);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出正確的字（' + cue(p) + '）：\nI\'d like ' + num.cols[0] + ' ___ of ' + food.cols[0] + '.',
        options: rng.shuffle([{ text: ct.pl, correct: true }, ...wrongs.map((t) => ({ text: t, correct: false }))]),
        tip: '兩個以上，量詞要變複數：' + ct.sg + ' → ' + ct.pl + (es ? '（字尾是 x、s，加 es）' : '（加 s）') + '。' + p.en + '（' + p.zh + '）',
      };
    }
    if (mode === 1) {
      // 什麼食物配什麼量詞：I'd like a ___ of soup.
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '選出合適的量詞（' + food.cols[1] + '）：\nI\'d like a ___ of ' + food.cols[0] + '.',
        options: choice(rng, ct.sg, no, 4),
        tip: food.cols[0] + '（' + food.cols[1] + '）常用 a ' + ct.sg + ' of（一' + ct.zh + '）：a ' + ct.sg + ' of ' + food.cols[0] + '。',
      };
    }
    if (mode === 2) {
      // 整個片語哪一個對：兩碗湯
      const num = rng.pick(nums);
      const p = qPhrase(cm, food, num);
      const bad = cm[rng.pick(no)];
      const wrongs = p.many
        ? [num.cols[0] + ' ' + ct.sg + ' of ' + food.cols[0], 'a ' + ct.pl + ' of ' + food.cols[0], num.cols[0] + ' ' + bad.pl + ' of ' + food.cols[0]]
        : ['a ' + ct.pl + ' of ' + food.cols[0], 'a ' + bad.sg + ' of ' + food.cols[0], ct.sg + ' of ' + food.cols[0]];
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '「' + cue(p) + '」英文怎麼說？',
        options: choice(rng, p.en, wrongs),
        tip: p.many ? '兩個以上，量詞加 s 或 es：' + p.en + '。' : '只有一個，前面用 a，量詞不加 s：' + p.en + '。',
      };
    }
    if (mode === 3) {
      // 餓了要吃、渴了要喝
      const thirsty = rng.chance(0.5);
      const pick = (kind) => qPhrase(cm, rng.pick(items(bank, 'foods', (x) => x.opts.kind === kind)), rng.pick(nums)).en;
      const right = pick(thirsty ? 'drink' : 'eat');
      const wrongs = [pick(thirsty ? 'eat' : 'drink'), pick(thirsty ? 'eat' : 'drink'), pick(thirsty ? 'eat' : 'drink'), pick(thirsty ? 'eat' : 'drink')];
      const p = rng.pick(items(bank, 'people', isThird));
      const who = p.opts.name ? p.cols[0] : cap(p.cols[0]);
      return {
        type: '選擇', lang: 'en', speech: '',
        text: who + ' is ' + (thirsty ? 'thirsty' : 'hungry') + '. ' + cap(p.opts.pron) + '\'d like ___.',
        options: choice(rng, right, wrongs),
        tip: thirsty ? 'thirsty 是口渴，要選喝的東西：' + right + '。' : 'hungry 是肚子餓，要選吃的東西：' + right + '。',
      };
    }
    // 看中文寫片語：兩杯果汁（玻璃杯）
    const p = qPhrase(cm, food, rng.pick(nums));
    return {
      type: '填答', lang: 'en', speech: '',
      text: '看中文寫英文（用 a ___ of ___ 的說法）：\n' + cue(p),
      answers: [p.en],
      tip: p.en + '。' + (p.many ? '兩個以上，量詞要變複數（' + ct.sg + ' → ' + ct.pl + '）。' : '一個用 a，量詞不加 s。'),
    };
  },

  /** Q 不發音的字母（六上 Unit 3 kn-、-mb；Unit 4 gh、wr-；Review 2 混合） */
  'en-silent'(rng, cfg) {
    const bank = need(cfg);
    const words = items(bank, 'silent');
    const rules = Object.fromEntries(items(bank, 'silent-rules').map((x) => [x.cols[0], { text: x.cols[1] || '', alt: listOpt(x.opts.alt) }]));
    const ruleOf = (sp) => rules[sp]?.text || '';
    const pairs = sectionItems(bank, 'silent-pairs');
    const mode = rng.int(0, pairs.length ? 3 : 2);
    if (mode === 0) {
      // 這個字的 kn／mb／wr／gh 裡，哪個字母不發音？
      const w = rng.pick(words.filter((x) => listOpt(x.opts.sil).length === 1));
      const sp = listOpt(w.opts.spell)[0];
      const sil = w.opts.sil;
      const other = sp.split('').filter((ch) => !sil.includes(ch));
      const cons = [...new Set(w.cols[0].toLowerCase().split('').filter((ch) => /[bcdfgjklmnpqrstvxz]/.test(ch) && !sp.includes(ch)))];
      const wrongs = [...new Set([...other, ...rng.shuffle(cons)])].slice(0, 2);
      if (!wrongs.length) retry();
      return {
        type: '選擇', lang: 'en', speech: w.cols[0],
        text: '按「🔊 聽」，' + w.cols[0] + '（' + w.cols[1] + '）裡哪一個字母不發音？',
        options: rng.shuffle([{ text: sil, correct: true }, ...wrongs.map((t) => ({ text: t, correct: false }))]),
        tip: ruleOf(sp) + '（' + w.cols[0] + ' 的 ' + sil + ' 不發音）',
      };
    }
    if (mode === 1) {
      // 填字母：la＿（小羊）→ mb
      const w = rng.pick(words);
      const sp = rng.pick(listOpt(w.opts.spell));
      const i = w.cols[0].toLowerCase().indexOf(sp);
      if (i < 0) retry();
      const blank = w.cols[0].slice(0, i) + '＿' + w.cols[0].slice(i + sp.length);
      const others = Object.keys(rules).filter((k) => k !== sp);
      const wrongs = [...(rules[sp]?.alt || []), ...rng.shuffle(others)];
      return {
        type: '選擇', lang: 'en', speech: w.cols[0],
        text: '按「🔊 聽」，空格要填什麼？\n' + blank + '（' + w.cols[1] + '）',
        options: choice(rng, sp, wrongs),
        tip: w.cols[0] + '（' + w.cols[1] + '）。' + ruleOf(sp),
      };
    }
    if (mode === 2) {
      // 哪一個字有不發音的 k？
      const w = rng.pick(words.filter((x) => listOpt(x.opts.sil).length === 1));
      const sp = listOpt(w.opts.spell)[0];
      const plain = pairs.map((x) => x.cols[0]);
      const otherWords = words.filter((x) => !listOpt(x.opts.spell).includes(sp)).map((x) => x.cols[0]);
      const wrongs = [...rng.shuffle(plain), ...rng.shuffle(otherWords)].filter((x) => !x.toLowerCase().includes(sp));
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '哪一個字裡有不發音的「' + w.opts.sil + '」（' + sp + '）？',
        options: choice(rng, w.cols[0], wrongs.slice(0, 6)),
        tip: w.cols[0] + '（' + w.cols[1] + '）。' + ruleOf(sp),
      };
    }
    // 聽音分辨：kit／knit
    const pr = rng.pick(pairs);
    const idx = rng.int(0, 1);
    const said = pr.cols[idx];
    return {
      type: '選擇', lang: 'en', speech: said, speechOnly: true,
      text: '按「🔊 聽」，選出你聽到的字：',
      options: rng.shuffle([0, 1].map((k) => ({ text: pr.cols[k], correct: k === idx }))),
      tip: '剛才唸的是 ' + said + '。' + (pr.cols[2] || ''),
    };
  },

  /** R 序數日期（六上 Unit 4）：看日曆選寫法、選字尾、寫日期、推算明天昨天、英文看幾月幾日 */
  'en-date'(rng, cfg) {
    const bank = need(cfg);
    const ms = monthList(bank);
    const mi = rng.int(0, ms.length - 1);
    const m = ms[mi];
    const near = [ms[(mi + 1) % ms.length], ms[(mi + ms.length - 1) % ms.length]];
    const d = pickDay(rng, m);
    const right = dateEn(m, d);
    const suf = ordSuffix(d);
    const badSuf = rng.shuffle(['st', 'nd', 'rd', 'th'].filter((x) => x !== suf));
    const RULE = '日期要用序數：1、21、31 加 st，2、22 加 nd，3、23 加 rd，其他加 th；11、12、13 是例外，也加 th。';
    const why = d + ' → ' + ordinal(d) + '。';
    const badOf = (n) => rng.pick(['st', 'nd', 'rd', 'th'].filter((x) => x !== ordSuffix(n)));
    const mode = rng.int(0, 4);
    if (mode === 0) {
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '📅 日曆上圈起來的日子是「' + dateZh(m, d) + '」，英文怎麼寫？',
        options: choice(rng, right, [m.en + ' ' + d + badSuf[0], m.en + ' ' + d + badSuf[1], rng.pick(near).en + ' ' + ordinal(d)]),
        tip: m.zh + '是 ' + m.en + '，' + why + RULE,
      };
    }
    if (mode === 1) {
      return {
        type: '選擇', lang: 'en', speech: '',
        text: '「' + d + ' 日」的英文序數，哪一個寫法對？',
        options: rng.shuffle(['st', 'nd', 'rd', 'th'].map((x) => ({ text: d + x, correct: x === suf }))),
        tip: why + RULE,
      };
    }
    if (mode === 2) {
      const ans = [...new Set([right, m.abbr + ' ' + ordinal(d), m.abbr.replace('.', '') + ' ' + ordinal(d)])];
      return {
        type: '填答', lang: 'en', speech: '',
        text: '寫出英文日期（月份要寫出來，日期用 1st、2nd、3rd、4th 的寫法）：\n' + dateZh(m, d),
        answers: ans,
        tip: right + (m.abbr !== m.en ? '（月份也可以寫縮寫：' + m.abbr + ' ' + ordinal(d) + '）' : '') + '。' + RULE,
      };
    }
    if (mode === 3) {
      // 明天、昨天：月底會跳到下個月 1 日，月初的昨天跳回上個月最後一天
      const next = ms[(mi + 1) % ms.length];
      const prev = ms[(mi + ms.length - 1) % ms.length];
      const tomorrow = rng.chance(0.5);
      let day = d;
      if (rng.chance(0.25)) day = tomorrow ? m.days : 1;
      const today = dateEn(m, day);
      let ans; let wrongs; let note = '';
      if (tomorrow) {
        if (day === m.days) {
          ans = dateEn(next, 1); note = '（' + m.en + ' 有 ' + m.days + ' 天）';
          wrongs = [m.en + ' ' + ordinal(day + 1), next.en + ' 1th', next.en + ' ' + ordinal(2)];
        } else {
          ans = dateEn(m, day + 1);
          wrongs = [m.en + ' ' + (day + 1) + badOf(day + 1), m.en + ' ' + ordinal(day > 1 ? day - 1 : day + 2), next.en + ' ' + ordinal(day + 1)];
        }
      } else if (day === 1) {
        ans = dateEn(prev, prev.days); note = '（' + prev.en + ' 有 ' + prev.days + ' 天）';
        wrongs = [prev.en + ' ' + prev.days + badOf(prev.days), prev.en + ' ' + ordinal(prev.days - 1), m.en + ' ' + ordinal(2)];
      } else {
        ans = dateEn(m, day - 1);
        wrongs = [m.en + ' ' + ordinal(day + 1 <= m.days ? day + 1 : day - 2), prev.en + ' ' + ordinal(day - 1), m.en + ' ' + (day - 1) + badOf(day - 1)];
      }
      return {
        type: '選擇', lang: 'en', speech: '',
        text: 'Today is ' + today + '.' + note + '\n' + (tomorrow ? '明天（tomorrow）' : '昨天（yesterday）') + '是幾月幾日？',
        options: choice(rng, ans, wrongs),
        tip: '今天是 ' + today + '，' + (tomorrow ? '明天' : '昨天') + '是 ' + ans + '。' + RULE,
      };
    }
    // 英文看幾月幾日
    const other = rng.pick(near);
    const d2 = d + 10 <= m.days ? d + 10 : d - 10;
    return {
      type: '選擇', lang: 'en', speech: right,
      text: right + ' 是幾月幾日？',
      options: choice(rng, dateZh(m, d), [dateZh(other, d), dateZh(m, d2 > 0 ? d2 : d + 1), dateZh(other, d2 > 0 ? d2 : d + 1)]),
      tip: m.en + ' 是' + m.zh + '，' + ordinal(d) + ' 是 ' + d + ' 日：' + dateZh(m, d) + '。',
    };
  },
};

// ---------- 長母音分三種練、分開記錄（2026-12-25 家長 ok） ----------
// en-long-o-find 找字、en-long-o-spell 拼法、en-long-o-listen 聽音（e、i、o、u 都有）；五種混合的 en-vowel-mix 沒有拼法題。
// 題目多帶 part（find／spell／listen）：作答畫面的小標籤和成績的「三種分開看」用。沒有加後面那段的代號照舊三種混著出。
for (const base of ['en-long-e', 'en-long-i', 'en-long-o', 'en-long-u', 'en-vowel-mix']) {
  for (const part of VOWEL_PARTS) {
    if (base === 'en-vowel-mix' && part === 'spell') continue;
    ENGLISH_TYPES[base + '-' + part] = (rng, cfg) => ({ ...ENGLISH_TYPES[base](rng, { ...cfg, _part: part }), part });
  }
}
