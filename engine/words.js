// engine/words.js
// 教材檔（content/words/*.md）：讀檔、解析，和把教材變成學習卡。
// 教材檔只放單字、句型等內容；怎麼出題寫在 engine/generators/english.js。格式見 docs/英語島.md。
// 純邏輯，瀏覽器和 Node 都能用；不含任何英文題目或小孩資料。

/**
 * 解析教材檔文字 → { meta, sections }
 * sections[段代號] = { title, items: [{ cols: [固定欄位…], opts: { 名稱: 值 } }] }
 */
export function parseBank(text) {
  const src = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error('教材檔開頭要有 --- 資料區');
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  if (!meta.id) throw new Error('教材檔缺 id');
  const sections = {};
  let cur = null;
  for (const raw of m[2].split('\n')) {
    const line = raw.trim();
    const h = line.match(/^##\s+([a-z0-9-]+)\s*(.*)$/i);
    if (h) { cur = sections[h[1]] = { title: h[2].trim(), items: [] }; continue; }
    if (!cur || !line.startsWith('- ')) continue;
    const cols = [];
    const opts = {};
    for (const part of line.slice(2).split('|').map((s) => s.trim())) {
      const kv = part.match(/^([a-zA-Z0-9]+)=(.*)$/);
      if (kv) opts[kv[1]] = kv[2].trim();
      else cols.push(part);
    }
    if (cols.length && cols[0]) cur.items.push({ cols, opts });
  }
  return { meta, sections };
}

/** 某一段的項目（沒有這一段回傳空陣列） */
export const sectionItems = (bank, key) => bank?.sections?.[key]?.items || [];

/** 這個關卡用到的教材檔代號（沒有寫 bank 回傳空字串） */
export const bankOf = (level) => String(level?.meta?.bank || '').trim();

/**
 * 讀關卡用到的所有教材檔。回傳 { banks: { 代號: 教材 }, errors: [{ file, message }] }。
 * fetchText 可以換掉（測試時從硬碟讀）。
 */
export async function loadBanks(levels, folder, fetchText) {
  const base = folder.endsWith('/') ? folder : folder + '/';
  const ids = [...new Set(levels.map(bankOf).filter(Boolean))];
  const banks = {};
  const errors = [];
  await Promise.all(ids.map(async (id) => {
    try {
      const b = parseBank(await fetchText(base + id + '.md'));
      if (b.meta.id !== id) throw new Error('檔名和 id 不同（' + b.meta.id + '）');
      banks[id] = b;
    } catch (err) { errors.push({ file: id + '.md', message: err.message }); }
  }));
  return { banks, errors };
}

// ---------- 學習卡 ----------

const VOWEL_NAME = { a: '長母音 a（/eɪ/）', e: '長母音 e（/i/）', i: '長母音 i（/aɪ/）', o: '長母音 o（/oʊ/）', u: '長母音 u（/u/、/ju/）' };
const cap1 = (w) => String(w).charAt(0).toUpperCase() + String(w).slice(1);
const SOFT_TIP = 'c 後面接 e、i、y 時唸 /s/（軟 c）。';
const HARD_TIP = 'c 後面接 a、o、u、子音或在字尾時唸 /k/（硬 c）。';

/**
 * 教材檔變成學習卡。sections：要哪幾段（「places, activities」或陣列）。
 * 每張卡 { front, answer, tip, image, speech, options: [] }；no 由外面補。
 * picPath：圖片放哪（config/generators/english.json 的 picPath）。
 */
export function bankCards(bank, sections, { picPath = '' } = {}) {
  const keys = Array.isArray(sections) ? sections : String(sections || '').split(/[,，、\s]+/).filter(Boolean);
  if (bank?.meta?.subject === '國語') return chineseBankCards(bank, keys);
  if (bank?.meta?.subject === '自然') return scienceBankCards(bank, keys);
  if (bank?.meta?.subject === '社會') return socialBankCards(bank, keys, { picPath });
  if (bank?.meta?.subject === '數學') return mathBankCards(bank, keys);
  const pic = (name) => (name ? picPath + name + '.svg' : '');
  const out = [];
  for (const key of keys) {
    for (const { cols, opts } of sectionItems(bank, key)) {
      const [a, b = '', c = ''] = cols;
      let card;
      if (key === 'verbs') card = { front: a + ' → ' + b, speech: a + ', ' + b, answer: c, tip: (opts.kind || '') + (opts.obj ? '　例：' + b + ' ' + opts.obj : '') };
      else if (key === 'activities') card = { front: a, speech: a, answer: b, tip: '原形：' + (opts.base || a) + (opts.s ? '；he/she 現在式：' + opts.s : ''), image: pic(opts.pic) };
      else if (key === 'places') card = { front: a, speech: a, answer: b, tip: 'I went to the ' + a + ' last weekend.', image: pic(opts.pic) };
      else if (key === 'drinks') card = { front: a, speech: a, answer: b, tip: 'Do you like ' + a + '?', image: pic(opts.pic) };
      else if (key === 'fruits') card = { front: a + (opts.sg ? '（單數 ' + opts.sg + '）' : ''), speech: a, answer: b, tip: 'How many ' + a + ' do you need?', image: pic(opts.pic) };
      else if (key === 'days') card = { front: a + (opts.abbr ? '（' + opts.abbr + '）' : ''), speech: a, answer: b, tip: opts.tip || ('What day is today? It\'s ' + a + '.') };
      else if (key === 'months') card = { front: a + (opts.abbr && opts.abbr !== a ? '（' + opts.abbr + '）' : ''), speech: a, answer: b, tip: (opts.tip ? opts.tip + '　' : '') + 'My birthday is in ' + a + '.' };
      else if (key === 'proper') card = { front: a + '（專有名詞）', speech: a, answer: b + '　字首大寫', tip: '類別：' + (opts.cat || '專有名詞') + '，不管在句中哪裡字首都一定要大寫！' };
      else if (key === 'common') card = { front: a + '（一般名詞）', speech: a, answer: b + '　句中小寫', tip: '一般名詞不是特定名稱，不在句首時字首用小寫。' };
      else if (key === 'long-e') card = { front: a, speech: a, answer: b, tip: '長母音 e（唸 /i/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'short') card = { front: a, speech: a, answer: b, tip: '短母音，不是長 e' + (opts.long ? '；' + opts.long + ' 的音比較長。' : '。') };
      else if (key === 'long-i') card = { front: a, speech: a, answer: b, tip: '長母音 i（唸 /aɪ/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'short-i') card = { front: a, speech: a, answer: b, tip: '不是長母音 i' + (opts.long ? '；和 ' + opts.long + ' 聽起來不同。' : '。') };
      else if (key === 'long-o') card = { front: a, speech: a, answer: b, tip: '長母音 o（唸 /oʊ/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'short-o') card = { front: a, speech: a, answer: b, tip: '不是長母音 o' + (opts.long ? '；和 ' + opts.long + ' 聽起來不同。' : '。') };
      else if (key === 'vowel-a') card = { front: a, speech: a, answer: b, tip: '長母音 a（唸 /eɪ/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'vowel-e') card = { front: a, speech: a, answer: b, tip: '長母音 e（唸 /i/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'vowel-i') card = { front: a, speech: a, answer: b, tip: '長母音 i（唸 /aɪ/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'vowel-triples') card = { front: a + ' ／ ' + b + ' ／ ' + c, speech: a + ', ' + b + ', ' + c, answer: opts.zh || (a + '、' + b + '、' + c), tip: '依序是' + String(opts.v || 'a,e,i').split(',').map((k) => VOWEL_NAME[k.trim()] || '').join(' → ') + '，按喇叭聽聽三個音的差別！' };
      else if (key === 'vowel-o') card = { front: a, speech: a, answer: b, tip: '長母音 o（唸 /oʊ/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'vowel-u' || key === 'long-u') card = { front: a, speech: a, answer: b, tip: '長母音 u（唸 /u/ 或 /ju/），寫成 ' + (opts.spell || '') + '。' };
      else if (key === 'short-u') card = { front: a, speech: a, answer: b, tip: '不是長母音 u' + (opts.long ? '；和 ' + opts.long + ' 聽起來不同。' : '。') };
      else if (key === 'subjects') card = { front: a, speech: a, answer: b, tip: (opts.tip ? opts.tip + '　' : '') + 'My favorite subject is ' + a + '.', image: pic(opts.pic) };
      else if (key === 'possess') card = { front: a + ' → ' + b, speech: a + ', ' + b, answer: (c || '') + ' → ' + (cols[3] || ''), tip: '例：' + cap1(b) + ' favorite subject is art.' };
      else if (key === 'sentences') card = { front: a, speech: a, answer: b, tip: c };
      else if (key === 'quantities') card = { front: a, speech: a, answer: b, tip: (opts.tip ? opts.tip + '　' : '') + "I'd like " + a + '.', image: pic(opts.pic) };
      else if (key === 'containers') card = { front: a + ' → ' + (opts.pl || a + 's'), speech: a + ', ' + (opts.pl || a + 's'), answer: '一' + b + ' → 兩' + b + (opts.cue ? '（' + opts.cue + '）' : ''), tip: 'a ' + a + ' of … → two ' + (opts.pl || a + 's') + ' of …（量詞變複數，後面的東西不用改）' };
      else if (key === 'foods') card = { front: a, speech: a, answer: b, tip: 'a ' + (opts.c || '') + ' of ' + a };
      else if (key === 'silent') card = { front: a, speech: a, answer: b, tip: '不發音的字母：' + String(opts.sil || '').replace(/,/g, '、') + '（' + String(opts.spell || '').replace(/,/g, '、') + '）' };
      else if (key === 'silent-rules') card = { front: a, speech: a, answer: b, tip: '' };
      else if (key === 'silent-pairs') card = { front: a + ' ／ ' + b, speech: a + ', ' + b, answer: c, tip: '按喇叭聽聽兩個字的差別！' };
      else if (key === 'soft-c') card = { front: a, speech: a, answer: b, tip: SOFT_TIP + (opts.hard ? '（' + a + ' 的第二個 c 唸 /k/）' : '') };
      else if (key === 'hard-c') card = { front: a, speech: a, answer: b, tip: HARD_TIP };
      else card = { front: a, speech: a, answer: b, tip: c };
      out.push({ options: [], image: '', lang: 'en', ...card });
    }
  }
  return out;
}

/** 國語教材檔 → 學習卡（生字卡、多音字卡、形近字對照卡、語詞疊字卡、句型示範卡） */
function chineseBankCards(bank, keys) {
  const splitList = (s) => String(s || '').split(';;').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const key of keys) {
    if (key === 'similar') {
      // 同組形近字合併成一張清楚的對照卡（每個字只取 1 句代表例句，題庫擴充時卡片仍維持精簡）
      const grouped = new Map();
      for (const { cols, opts } of sectionItems(bank, key)) {
        const [pair, sent = '', right = ''] = cols;
        if (!grouped.has(pair)) grouped.set(pair, { pair, lines: [], tips: [], seenRight: new Set() });
        const g = grouped.get(pair);
        if (right && sent && !g.seenRight.has(right)) {
          g.seenRight.add(right);
          g.lines.push(`${right}：${sent.replace(/＿＿|__/g, right)}`);
        }
        if (opts.tip && !g.tips.includes(opts.tip)) g.tips.push(opts.tip);
      }
      for (const g of grouped.values()) {
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: `形近字比一比\n${g.pair}`,
          answer: g.lines.slice(0, 4).join('\n'),
          tip: g.tips[0] || '注意觀察部首和字義，就不容易寫錯！',
          speech: '',
        });
      }
      continue;
    }
    const items = sectionItems(bank, key);
    // 句型卡與語文辨析卡若標有 card=1，學習屋只收精華卡片，不隨題庫擴充暴增
    const hasFeatured = (key === 'patterns' || key === 'usage') && items.some((x) => x.opts.card === '1');
    for (const { cols, opts } of items) {
      if (opts.card === '0') continue;
      if (hasFeatured && opts.card !== '1') continue;
      if (key === 'chars') {
        const [ch, zy = '', rad = '', strokes = '', mean = ''] = cols;
        const words = splitList(opts.words);
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: `${ch}\n（${rad}部・共 ${strokes} 畫）`,
          answer: `${ch}[${zy}]　${mean}`,
          tip: words.length ? '常見例詞：' + words.slice(0, 4).join('、') : '',
          speech: words.length ? `${ch}，${words[0]}` : ch,
        });
      } else if (key === 'poly') {
        const ch = cols[0];
        const parts = [];
        const speakParts = [];
        for (let i = 1; i < cols.length; i++) {
          const m = cols[i].match(/^([^=]+)=(.+)$/);
          if (m) {
            const ws = splitList(m[2]);
            parts.push(`「${m[1].trim()}」：${ws.join('、')}`);
            if (ws[0]) speakParts.push(ws[0]);
          }
        }
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: `多音字\n${ch}`,
          answer: parts.join('\n'),
          tip: opts.tip || '看語詞的意思來判斷讀音。',
          speech: speakParts.join('、'),
        });
      } else if (key === 'words') {
        const [word, zy = '', mean = ''] = cols;
        const cat = opts.cat ? `【${opts.cat}】\n` : '';
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: `${cat}${word}`,
          answer: `${zy ? zy + '　' : ''}${mean}`,
          tip: opts.ex ? '例句：' + opts.ex : '',
          speech: word,
        });
      } else if (key === 'patterns') {
        const [prompt = '', example = ''] = cols;
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: prompt.replace(/\\n/g, '\n'),
          answer: example,
          tip: opts.tip || '試著換成生活中的新情境造句看看！',
          speech: example,
        });
      } else if (key === 'synant') {
        const [w1 = '', w2 = ''] = cols;
        const kind = opts.kind || '相似';
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: `${kind}詞配對\n${w1}`,
          answer: `${w1} ${kind === '相反' ? '↔' : '＝'} ${w2}`,
          tip: opts.tip || `「${w1}」與「${w2}」是${kind}詞。`,
          speech: `${w1}、${w2}`,
        });
      } else if (key === 'usage') {
        const [cat = '語文辨析', question = '', right = ''] = cols;
        out.push({
          options: [],
          image: '',
          lang: 'zh',
          front: `【${cat}】\n${question.replace(/\\n/g, '\n')}`,
          answer: right,
          tip: opts.tip || '',
          speech: '',
        });
      }
    }
  }
  return out;
}

/** 自然教材檔 → 學習屋重點卡（標題＋重點結論＋記憶小秘訣，支援台灣國語朗讀） */
function scienceBankCards(bank, keys) {
  const out = [];
  for (const key of keys) {
    const secTitle = bank?.sections?.[key]?.title || '';
    for (const { cols, opts } of sectionItems(bank, key)) {
      const [title = '', answer = ''] = cols;
      if (!title || !answer) continue;
      const head = opts.tag || secTitle;
      out.push({
        options: [],
        image: '',
        lang: 'zh',
        front: (head ? `【${head}】\n` : '') + title.replace(/\\n/g, '\n'),
        answer: answer.replace(/\\n/g, '\n'),
        tip: (opts.tip || '').replace(/\\n/g, '\n'),
        speech: `${title}。${answer}`.replace(/\\n/g, '，'),
      });
    }
  }
  return out;
}

/** 社會教材檔 → 學習屋重點卡（支援台灣國語朗讀與原創模擬地圖大圖展示） */
function socialBankCards(bank, keys, { picPath = '' } = {}) {
  const base = picPath || 'assets/pics/soc/';
  const out = [];
  for (const key of keys) {
    const secTitle = bank?.sections?.[key]?.title || '';
    for (const { cols, opts } of sectionItems(bank, key)) {
      const [title = '', answer = ''] = cols;
      if (!title || !answer) continue;
      const head = opts.tag || secTitle;
      const image = opts.pic ? base + opts.pic + '.svg' : '';
      out.push({
        options: [],
        image,
        ...(image ? { widePic: true } : {}),
        lang: 'zh',
        front: (head ? `【${head}】\n` : '') + title.replace(/\\n/g, '\n'),
        answer: answer.replace(/\\n/g, '\n'),
        tip: (opts.tip || '').replace(/\\n/g, '\n'),
        speech: `${title}。${answer}`.replace(/\\n/g, '，'),
      });
    }
  }
  return out;
}

/** 數學重點避雷教材檔 → 學習屋重點卡（支援台灣國語朗讀） */
function mathBankCards(bank, keys) {
  const out = [];
  for (const key of keys) {
    const secTitle = bank?.sections?.[key]?.title || '';
    for (const { cols, opts } of sectionItems(bank, key)) {
      const [title = '', answer = ''] = cols;
      if (!title || !answer) continue;
      const head = opts.tag || secTitle;
      out.push({
        options: [],
        image: '',
        lang: 'zh',
        front: (head ? `【${head}】\n` : '') + title.replace(/\\n/g, '\n'),
        answer: answer.replace(/\\n/g, '\n'),
        tip: (opts.tip || '').replace(/\\n/g, '\n'),
        speech: `${title}。${answer}`.replace(/\\n/g, '，'),
      });
    }
  }
  return out;
}
