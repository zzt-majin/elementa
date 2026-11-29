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

/** 字數提示：flew a kite → f _ _ _　a　k _ _ _（兩個字母以下的字直接給） */
export function letterHint(en) {
  return en.split(' ').map((w) => (w.length <= 2 ? w : w[0] + ' _'.repeat(w.length - 1))).join('　　');
}

const pastTimes = (bank) => items(bank, 'times', (x) => !x.opts.now);
const nowTimes = (bank) => items(bank, 'times', (x) => x.opts.now);

const has = (bank, key) => sectionItems(bank, key).length > 0;
const isThird = (x) => x.opts.pron === 'he' || x.opts.pron === 'she';
/** 中文名字後面空一格：「Kate 喜歡…」；中文稱呼（媽媽）不空 */
const zhName = (zh) => zh + (/[A-Za-z]$/.test(zh) ? ' ' : '');

/** 飲料課（教材檔有 drinks）：一組隨機的飲料、一個別人、一群人 */
function drinkScene(rng, bank) {
  const [d1, d2] = rng.shuffle(items(bank, 'drinks'));
  const third = rng.pick(items(bank, 'people', isThird));
  const group = rng.pick(items(bank, 'people', (x) => x.opts.pron === 'they'));
  const v = {
    drink: d1.cols[0], drinkZh: d1.cols[1], drink2: d2.cols[0], drink2Zh: d2.cols[1],
    who: third.cols[0], whoZh: zhName(third.cols[1]), pron: third.opts.pron, Pron: cap(third.opts.pron),
    group: group.cols[0], groupZh: zhName(group.cols[1]), Group: cap(group.cols[0]),
  };
  // 造句的 {Who} 一定是 he／she（He likes…），所以 who 也給同一個人
  return { v, who: third };
}

/** 一組隨機的人、地方、事情、時間，給句型和造句用 */
function scene(rng, bank, { whoFilter } = {}) {
  if (has(bank, 'drinks') && !has(bank, 'places')) return drinkScene(rng, bank);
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
  const vv = { ...withSubject(v, who), whoIsName: !!who.opts.name };
  const tpl = rng.pick(items(bank, 'make'));
  const en = tidy(fillT(tpl.cols[0], vv));
  const zh = fillT(tpl.cols[1] || '', vv).replace(/\s+/g, '');
  return { en, zh: zh.replace(/^([A-Za-z]+)/, '$1 '), answers: sentenceVariants(en, vv) };
}

const SENT_TIP = '整句要注意三件事：每個字拼對、第一個字大寫、句尾加句點（問句加問號）。';

// 有圖的段：看圖拼字和看圖選字從這幾段抽
const PIC_KEYS = ['places', 'activities', 'drinks'];
const PIC_ASK = { places: '（這是什麼地方）', activities: '（做了什麼事，用過去式）', drinks: '（這是什麼飲料）' };
const PIC_CHOOSE = { places: '看圖選出這是什麼地方：', activities: '看圖選出他們做了什麼事：', drinks: '看圖選出這是什麼飲料：' };

/** he、she 和一個人的名字（一個別人）用 does、likes；I、you、we、they 用 do、like */
const DO_RULE = 'I、you、we、they 用 do；he、she 和一個人的名字用 does。';
// 點字卡的「容易搞混」那一張
const TILE_PAIRS = { Do: 'Does', Does: 'Do', do: 'does', does: 'do', like: 'likes', likes: 'like', "don't": "doesn't", "doesn't": "don't" };

/** 長 e 的字挖空：r _ _ d、th _ s _ */
function longEBlank(word, spell) {
  if (spell === 'e_e') {
    const m = word.match(/^(.*)e([^aeiou])e$/i);
    return m ? (m[1] + ' _ ' + m[2] + ' _').trim() : '';
  }
  const i = word.toLowerCase().indexOf(spell);
  return i < 0 ? '' : word.slice(0, i) + ' _ _ ' + word.slice(i + 2);
}

// ---------- 題型 ----------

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
      tip: en + '（' + it.cols[1] + '）' + (isAct ? '。原形是 ' + it.opts.base + '，過去式是 ' + en + '。' : '。'),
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
      tip: it.cols[0] + ' 是「' + it.cols[1] + '」。',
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
    if (rng.chance(0.4)) {
      const s = makeSentence(rng, bank);
      return {
        type: '填答', lang: 'en', speech: s.en, speechOnly: true, sentence: true,
        text: '聽寫：按「🔊 聽」，寫出聽到的整句英文。',
        answers: s.answers,
        tip: s.en + '（' + s.zh + '）' + SENT_TIP,
      };
    }
    const pool = [...sectionItems(bank, 'places'), ...sectionItems(bank, 'activities'), ...sectionItems(bank, 'drinks'),
      ...sectionItems(bank, 'times').filter((x) => !x.opts.now)];
    if (!pool.length) throw new Error('教材檔沒有可以聽寫的單字');
    const it = rng.pick(pool);
    return {
      type: '填答', lang: 'en', speech: it.cols[0], speechOnly: true,
      text: '聽寫：按「🔊 聽」，寫出聽到的英文。',
      answers: [it.cols[0]],
      tip: it.cols[0] + '（' + it.cols[1] + '）',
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
    const mode = rng.int(0, 2);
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
    return {
      type: '填答', lang: 'en', speech: '', sentence: true, tiles: shuffled,
      text: '把字卡排成英文句子：\n' + zh + '\n（有一張字卡和一個標點用不到）',
      answers: [en],
      tip: en + '　先找誰（主詞），再決定 do／does、like／likes；問句後面放問號，其他放句點。',
    };
  },
};
