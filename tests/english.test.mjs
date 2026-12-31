// 用 Node 跑：node tests/english.test.mjs
// 英語：教材檔解析、每種題型出很多題都合格、判分（大小寫、標點、半分、縮寫、時間詞放前後）、學習卡、綜合練習、搶答賽只抽選擇題。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseBank, bankCards, loadBanks } from '../engine/words.js';
import { letterHint, ordSuffix } from '../engine/generators/english.js';
import { generateQuestion, checkQuestion, questionKey, typeNames, materialize, mixLevel, levelCfg } from '../engine/generate.js';
import { englishCredit, creditOf, isCorrect, createSession, setAnswer, grade, wrongIndices, resultSummary, joinTiles, partsOf, partScores } from '../engine/quiz.js';
import { loadLevels } from '../engine/levels.js';
import { createRng } from '../engine/rng.js';
import { choiceSources, createDrawer } from '../games/quiz-race/race.js';
import { cardSettings, ruleFor, buildCards } from '../engine/cards.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFile(p, 'utf8');
let pass = 0;
const fails = [];
function test(name, fn) {
  try { fn(); pass++; } catch (err) { fails.push('✗ ' + name + '\n  ' + err.message); }
}
function eq(a, b, msg = '') {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(msg + ' 期望 ' + JSON.stringify(b) + '，得到 ' + JSON.stringify(a));
}
function ok(v, msg) { if (!v) throw new Error(msg); }

const bank = parseBank(await read(root + 'content/words/jie-6a-en-u1.md'));
const enCfg = JSON.parse(await read(root + 'config/generators/english.json'));
const cfg = { ...enCfg, bank };

test('教材檔解析：各段都有東西', () => {
  eq(bank.meta.id, 'jie-6a-en-u1');
  for (const [k, n] of [['places', 4], ['activities', 6], ['verbs', 11], ['times', 8], ['people', 6], ['patterns', 7], ['make', 2], ['sentences', 6], ['soft-c', 7], ['hard-c', 5], ['extras', 7]]) {
    eq(bank.sections[k]?.items.length, n, k);
  }
  const kite = bank.sections.activities.items.find((x) => x.cols[0] === 'flew a kite');
  eq(kite.opts, { base: 'fly a kite', s: 'flies a kite', pic: 'flew-a-kite' });
});

for (const it of [...bank.sections.places.items, ...bank.sections.activities.items]) {
  const f = root + 'assets/pics/en/' + it.opts.pic + '.svg';
  try { const svg = await read(f); ok(svg.includes('<svg') && !/<text/i.test(svg), it.opts.pic + ' 不是 SVG 或有字'); pass++; } catch (err) { fails.push('✗ 圖 ' + f + '\n  ' + err.message); }
}

test('字數提示', () => {
  eq(letterHint('flew a kite'), 'f _ _ _　　a　　k _ _ _');
  eq(letterHint('night market'), 'n _ _ _ _　　m _ _ _ _ _');
  eq(letterHint('PE'), 'P _', '兩個字母的答案不能直接給');
});

const EN_ALL = typeNames().filter((t) => t.startsWith('en-'));
const PART = /^en-(long-[eiou]|vowel-mix)-(find|spell|listen)$/; // 長母音分三種練（2026-12-25），另外測
test('英語題型有 26 種，長母音另外分成 14 種', () => { eq(EN_ALL.filter((t) => !PART.test(t)).length, 26); eq(EN_ALL.filter((t) => PART.test(t)).length, 14); });
// 姐姐六上 Unit 1 用的 8 種；妹妹四上 Unit 1 / Unit 2 / Review 1 / Unit 3 的另外測
const MEI_TYPES = ['en-pic-spell', 'en-pic-choose', 'en-do-does', 'en-pattern-choose', 'en-long-e', 'en-dictation', 'en-tiles'];
const EN = EN_ALL.filter((t) => !PART.test(t) && ![
  'en-do-does', 'en-long-e', 'en-tiles',
  'en-how-many', 'en-long-i', 'en-vowel-mix', 'en-reading',
  'en-day-spell', 'en-day-choose', 'en-proper-noun', 'en-long-o',
  'en-long-u', 'en-possessive', 'en-quantity', 'en-silent', 'en-date', 'en-word-fill', 'en-word-listen',
].includes(t));

const N = 1500;
for (const type of EN) {
  test(type + '：' + N + ' 題都合格', () => {
    const rng = createRng(4242);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      if (q.lang !== 'en') throw new Error('沒有 lang');
      if (/\{\w+\}/.test(q.text + (q.options || []).map((o) => o.text).join('') + q.answers.join(''))) throw new Error('有沒換掉的 {…}：' + q.text);
      if (q.type === '填答') {
        for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
        if (q.speechOnly && !q.speech) throw new Error('聽寫沒有要唸的字');
        if (q.speechOnly && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
      }
      if (q.image && !q.image.startsWith('assets/pics/en/')) throw new Error('圖片路徑：' + q.image);
      if (type === 'en-pic-spell' && q.text.includes(q.answers[0])) throw new Error('看圖拼字露出答案');
      if (type === 'en-zh-en' && /[a-z]{3,}/.test(q.text.replace(/^[^：]*：\n?/, '').replace(/Tina|Ben/g, ''))) throw new Error('中翻英題目有英文：' + q.text);
      keys.add(questionKey(q));
    }
    if (keys.size < 8) throw new Error('題目太少種：' + keys.size);
  });
}

test('軟 c／硬 c：正確選項的字真的和題目同一種', () => {
  const soft = new Set(bank.sections['soft-c'].items.map((x) => x.cols[0]));
  const rng = createRng(7);
  for (let i = 0; i < 800; i++) {
    const q = generateQuestion('en-c-sound', rng, cfg);
    const m = q.text.match(/和 (\w+) 的 c 一樣，唸 (\/[sk]\/)/);
    if (!m) continue;
    const right = q.options.find((o) => o.correct).text;
    const wantSoft = m[2] === '/s/';
    eq(soft.has(right), wantSoft, q.text + ' ' + right);
    for (const o of q.options) if (!o.correct) { eq(soft.has(o.text), !wantSoft, '錯的選項 ' + o.text); if (!wantSoft) ok(o.text !== 'cycle', 'cycle 不能當硬 c 的錯選項'); }
  }
});

test('句型問答：Where／What 的正確答案不是 Yes/No；Did 的是', () => {
  const rng = createRng(9);
  for (let i = 0; i < 800; i++) {
    const q = generateQuestion('en-pattern-choose', rng, cfg);
    const right = q.options.find((o) => o.correct).text;
    const last = q.text.split('\n').pop();
    if (/^Did /.test(last)) ok(/^(Yes|No), \w+ did(n't)?\.$/.test(right), right);
    else ok(!/^(Yes|No)/.test(right), right);
  }
});

// ---------- 妹妹四上 Unit 1（飲料、Do／Does、長母音 e、點字卡） ----------
const mei = parseBank(await read(root + 'content/words/mei-4a-en-u1.md'));
const meiCfg = { ...enCfg, bank: mei };
test('妹妹教材檔解析', () => {
  eq(mei.meta.id, 'mei-4a-en-u1');
  for (const [k, n] of [['drinks', 11], ['people', 17], ['patterns', 6], ['make', 7], ['sentences', 8], ['long-e', 20], ['short', 9], ['extras', 18]]) {
    eq(mei.sections[k]?.items.length, n, k);
  }
});
for (const it of mei.sections.drinks.items) {
  const f = root + 'assets/pics/en/' + it.opts.pic + '.svg';
  try { const svg = await read(f); ok(svg.includes('<svg') && !/<text/i.test(svg), it.opts.pic + ' 不是 SVG 或有字'); pass++; } catch (err) { fails.push('✗ 圖 ' + f + '\n  ' + err.message); }
}
for (const type of MEI_TYPES) {
  test('妹妹 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(777);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, meiCfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('') + (q.tiles || []).join('');
      if (/\{\w+\}|undefined/.test(all)) throw new Error('有沒換掉的字：' + q.text);
      if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
      if (q.speechOnly && q.type === '填答' && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
      if (type === 'en-pic-spell' && q.text.includes(q.answers[0])) throw new Error('看圖拼字露出答案');
      if (q.image && !q.image.startsWith('assets/pics/en/')) throw new Error('圖片路徑：' + q.image);
      keys.add(questionKey(q) + (q.tiles || []).join(' '));
    }
    if (keys.size < 8) throw new Error('題目太少種：' + keys.size);
  });
}
test('Do／Does：he、she、人名用 Does／does／likes；其他用 Do／do／like', () => {
  const third = new Set(mei.sections.people.items.filter((x) => ['he', 'she'].includes(x.opts.pron)).map((x) => x.cols[0].toLowerCase()));
  const rng = createRng(11);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-do-does', rng, meiCfg);
    const right = q.options.find((o) => o.correct).text;
    const line = q.text.split('\n')[1];
    let m = line.match(/^___ (.+) like /);
    if (m) { eq(right, third.has(m[1].toLowerCase()) ? 'Does' : 'Do', line); continue; }
    m = line.match(/^(.+) ___ [a-z ]+\.$/);
    if (m) { eq(right, third.has(m[1].toLowerCase()) ? 'likes' : 'like', line); continue; }
    if (/^Do(es)? .+ ___ /.test(line)) { eq(right, 'like', line); continue; }
    ok(/^Do(es)? .+\?$/.test(line), '看不懂：' + q.text);
    const ans = q.text.split('\n')[2];
    const does = line.startsWith('Does ');
    eq(right, ans.startsWith('Yes') ? (does ? 'does' : 'do') : (does ? "doesn't" : "don't"), q.text);
  }
});
test('長母音 e：填字母的題目，填進去就是那個字；聽音的兩個選項真的一長一短', () => {
  const longs = new Map(mei.sections['long-e'].items.map((x) => [x.cols[0], x.opts.spell]));
  const rng = createRng(12);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-long-e', rng, meiCfg);
    const right = q.options.find((o) => o.correct).text;
    if (q.text.includes('空格')) {
      const blank = q.text.split('\n')[1].replace(/（.*$/, '');
      const word = right === 'e_e' ? (' ' + blank).replace(' _ ', 'e').replace(' _', 'e').trim() : blank.replace(' _ _ ', right);
      eq(q.speech.toLowerCase(), word.toLowerCase(), blank + ' + ' + right);
      ok(longs.get(q.speech) === right, q.speech);
    } else if (q.speechOnly) {
      eq(right, q.speech);
      eq(q.options.filter((o) => longs.has(o.text)).length, 1, '一個長 e');
    } else {
      ok(longs.has(right), right);
      for (const o of q.options) if (!o.correct) ok(!longs.has(o.text), '錯的選項也是長 e：' + o.text);
    }
  }
});
test('點字卡：正確的字卡都在、多一張搞混的和一個標點、排對就滿分', () => {
  const rng = createRng(13);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-tiles', rng, meiCfg);
    const en = q.answers[0];
    const need = en.replace(/[.?]$/, '').split(' ');
    const pool = [...q.tiles];
    // 字卡可能是兩個字（bubble tea、my friends），從頭一張一張對
    const used = [];
    let rest = en.replace(/[.?]$/, '');
    while (rest) {
      const k = pool.findIndex((t) => t.length && (rest === t || rest.startsWith(t + ' ')));
      ok(k >= 0, '找不到字卡：' + rest + ' ← ' + q.tiles.join('|'));
      used.push(pool[k]); rest = rest.slice(pool[k].length).trim(); pool.splice(k, 1);
    }
    const pk = pool.indexOf(en.slice(-1));
    ok(pk >= 0, '少了標點');
    used.push(pool.splice(pk, 1)[0]);
    eq(joinTiles(used), en);
    eq(englishCredit(q, joinTiles(used)).credit, 1);
    eq(pool.length, need.some((w) => ['Do', 'Does', 'do', 'does', 'like', 'likes', "don't", "doesn't"].includes(w)) ? 2 : 1, '多出來的字卡：' + pool.join('|'));
    ok(pool.some((t) => /^[.?]$/.test(t)), '用不到的標點');
  }
});
test('點字卡：標點黏在字後面、排錯標點得一半', () => {
  eq(joinTiles(['Does', 'Mom', 'like', 'coffee', '?']), 'Does Mom like coffee?');
  eq(joinTiles(['I', 'like', 'bubble tea', '.']), 'I like bubble tea.');
  eq(joinTiles([]), '');
  const q = { type: '填答', lang: 'en', sentence: true, answers: ['Does Mom like coffee?'] };
  eq(englishCredit(q, joinTiles(['Does', 'Mom', 'like', 'coffee', '.'])), { credit: 0.5, notes: ['question'] });
  eq(englishCredit(q, joinTiles(['Does', 'Mom', 'likes', 'coffee', '?'])).credit, 0);
});
test('妹妹學習卡：飲料有圖、長 e 有寫法', () => {
  const d = bankCards(mei, 'drinks', enCfg);
  eq(d.length, 11);
  eq(d[0].image, 'assets/pics/en/coffee.svg');
  const l = bankCards(mei, 'long-e, short, extras, sentences', enCfg);
  eq(l.length, 20 + 9 + 18 + 8);
  ok(l[0].tip.includes('e_e'), l[0].tip);
  ok(l.every((x) => x.front && x.answer), '每張都有正反面');
});

// ---------- 妹妹四上 Unit 2（水果、How many＋need/needs、長母音 i、點字卡） ----------
const meiU2 = parseBank(await read(root + 'content/words/mei-4a-en-u2.md'));
const meiU2Cfg = { ...enCfg, bank: meiU2 };
test('妹妹 Unit 2 教材檔解析', () => {
  eq(meiU2.meta.id, 'mei-4a-en-u2');
  for (const [k, n] of [['fruits', 7], ['numbers', 10], ['people', 19], ['patterns', 9], ['make', 8], ['sentences', 8], ['long-i', 21], ['short-i', 12], ['extras', 31]]) {
    eq(meiU2.sections[k]?.items.length, n, k);
  }
});
for (const it of meiU2.sections.fruits.items) {
  const f = root + 'assets/pics/en/' + it.opts.pic + '.svg';
  try { const svg = await read(f); ok(svg.includes('<svg') && !/<text/i.test(svg), it.opts.pic + ' 不是 SVG 或有字'); pass++; } catch (err) { fails.push('✗ 圖 ' + f + '\n  ' + err.message); }
}
for (const type of ['en-pic-spell', 'en-pic-choose', 'en-how-many', 'en-pattern-choose', 'en-long-i', 'en-dictation', 'en-tiles']) {
  test('妹妹 U2 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(2026);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, meiU2Cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('') + (q.tiles || []).join('');
      if (/\{\w+\}|undefined/.test(all)) throw new Error('有沒換掉的字：' + q.text);
      if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
      if (q.speechOnly && q.type === '填答' && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
      if (type === 'en-pic-spell' && q.text.includes(q.answers[0])) throw new Error('看圖拼字露出答案');
      if (q.image && !q.image.startsWith('assets/pics/en/')) throw new Error('圖片路徑：' + q.image);
      keys.add(questionKey(q) + (q.tiles || []).join(' '));
    }
    const minKinds = type.startsWith('en-pic-') ? 7 : 8;
    if (keys.size < minKinds) throw new Error('題目太少種：' + keys.size);
  });
}
test('How many 與 need：複數名詞、do/does、need/needs、單複數切換皆正確', () => {
  const third = new Set(meiU2.sections.people.items.filter((x) => ['he', 'she'].includes(x.opts.pron)).map((x) => x.cols[0].toLowerCase()));
  const plurals = new Set(meiU2.sections.fruits.items.map((x) => x.cols[0]));
  const singulars = new Set(meiU2.sections.fruits.items.map((x) => x.opts.sg));
  const rng = createRng(21);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-how-many', rng, meiU2Cfg);
    const right = q.options.find((o) => o.correct).text;
    const line = q.text.split('\n')[1];
    if (line.startsWith('How many ___ ')) { ok(plurals.has(right), line + ' → ' + right); continue; }
    let m = line.match(/^How many [a-z]+ ___ (.+) need\?$/);
    if (m) { eq(right, third.has(m[1].toLowerCase()) ? 'does' : 'do', line); continue; }
    m = line.match(/^(.+) ___ [a-z]+ [a-z]+\.$/);
    if (m) { eq(right, third.has(m[1].toLowerCase()) ? 'needs' : 'need', line); continue; }
    m = line.match(/^.+ needs? (one|[a-z]+) ___\.$/);
    ok(!!m, '看不懂：' + line);
    if (m[1] === 'one') ok(singulars.has(right), line + ' → ' + right);
    else ok(plurals.has(right), line + ' → ' + right);
  }
});
test('長母音 i：填字母還原正確、聽音對比一長一非長', () => {
  const longs = new Map(meiU2.sections['long-i'].items.map((x) => [x.cols[0], x.opts.spell]));
  const rng = createRng(22);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-long-i', rng, meiU2Cfg);
    const right = q.options.find((o) => o.correct).text;
    if (q.text.includes('空格')) {
      const blank = q.text.split('\n')[1].replace(/（.*$/, '').trim();
      const word = right === 'i_e'
        ? (' ' + blank).replace(' _ ', 'i').replace(' _', 'e').trim()
        : blank.replace(right === 'igh' ? /\s*_ _ _\s*/ : /\s*_ _\s*/, right);
      eq(q.speech.toLowerCase(), word.toLowerCase(), blank + ' + ' + right);
      ok(longs.get(q.speech) === right, q.speech);
    } else if (q.speechOnly) {
      eq(right, q.speech);
      eq(q.options.filter((o) => longs.has(o.text)).length, 1, '一個長 i');
    } else {
      ok(longs.has(right), right);
      for (const o of q.options) if (!o.correct) ok(!longs.has(o.text), '錯的選項也是長 i：' + o.text);
    }
  }
});
test('Unit 2 點字卡與學習卡', () => {
  const rng = createRng(23);
  for (let i = 0; i < 600; i++) {
    const q = generateQuestion('en-tiles', rng, meiU2Cfg);
    const en = q.answers[0];
    const pool = [...q.tiles];
    const used = [];
    let rest = en.replace(/[.?]$/, '');
    while (rest) {
      const k = pool.findIndex((t) => t.length && (rest === t || rest.startsWith(t + ' ')));
      ok(k >= 0, '找不到字卡：' + rest + ' ← ' + q.tiles.join('|'));
      used.push(pool[k]); rest = rest.slice(pool[k].length).trim(); pool.splice(k, 1);
    }
    const pk = pool.indexOf(en.slice(-1));
    ok(pk >= 0, '少了標點');
    used.push(pool.splice(pk, 1)[0]);
    eq(joinTiles(used), en);
    eq(englishCredit(q, joinTiles(used)).credit, 1);
    eq(pool.length, 2, '多一張干擾字卡和一個標點');
  }
  const fc = bankCards(meiU2, 'fruits, long-i, short-i, sentences, extras', enCfg);
  eq(fc.length, 7 + 21 + 12 + 8 + 31);
  eq(fc[0].image, 'assets/pics/en/apples.svg');
  ok(fc[0].front.includes('apple'), fc[0].front);
});

// ---------- 妹妹四上 Review 1（飲料水果混合、長母音 a/e/i、原創小閱讀） ----------
const meiR1 = parseBank(await read(root + 'content/words/mei-4a-en-r1.md'));
const meiR1Cfg = { ...enCfg, bank: meiR1 };
test('妹妹 Review 1 教材檔解析', () => {
  eq(meiR1.meta.id, 'mei-4a-en-r1');
  for (const [k, n] of [['drinks', 11], ['fruits', 7], ['patterns', 9], ['sentences', 9], ['vowel-a', 15], ['vowel-e', 15], ['vowel-i', 14], ['vowel-triples', 8], ['passages', 6], ['reading', 18]]) {
    eq(meiR1.sections[k]?.items.length, n, k);
  }
});
for (const type of ['en-pic-choose', 'en-pic-spell', 'en-pattern-choose', 'en-vowel-mix', 'en-reading']) {
  test('妹妹 R1 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(3030);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, meiR1Cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('');
      if (/\{\w+\}|undefined/.test(all)) throw new Error('有沒換掉的字：' + q.text);
      if (type === 'en-reading') ok(q.noRace === true, '閱讀題需標記 noRace');
      keys.add(questionKey(q));
    }
    if (keys.size < 12) throw new Error('題目太少種：' + keys.size);
  });
}
test('Review 1 學習卡（三長母音與三音聽辨組）', () => {
  const rc = bankCards(meiR1, 'vowel-a, vowel-e, vowel-i, vowel-triples, sentences', enCfg);
  eq(rc.length, 15 + 15 + 14 + 8 + 9);
  ok(rc.every((x) => x.front && x.answer && x.speech), '每張都有正反面與朗讀');
});

// ---------- 妹妹四上 Unit 3（星期、專有名詞大寫、長母音 o、一週計畫閱讀） ----------
const meiU3 = parseBank(await read(root + 'content/words/mei-4a-en-u3.md'));
const meiU3Cfg = { ...enCfg, bank: meiU3 };
test('妹妹 Unit 3 教材檔解析', () => {
  eq(meiU3.meta.id, 'mei-4a-en-u3');
  for (const [k, n] of [['days', 7], ['proper', 12], ['common', 10], ['patterns', 6], ['make', 6], ['sentences', 8], ['long-o', 26], ['short-o', 15], ['extras', 28], ['passages', 7], ['reading', 21]]) {
    eq(meiU3.sections[k]?.items.length, n, k);
  }
});
for (const type of ['en-day-spell', 'en-day-choose', 'en-proper-noun', 'en-pattern-choose', 'en-long-o', 'en-dictation', 'en-tiles', 'en-reading']) {
  test('妹妹 U3 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(4040);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, meiU3Cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('') + (q.tiles || []).join('');
      if (/\{\w+\}|undefined/.test(all)) throw new Error('有沒換掉的字：' + q.text);
      if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
      if (q.speechOnly && q.type === '填答' && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
      if (type === 'en-day-spell' && q.text.includes(q.answers[0])) throw new Error('星期拼字露出答案');
      if (type === 'en-reading') ok(q.noRace === true, '閱讀題需標記 noRace');
      keys.add(questionKey(q) + (q.tiles || []).join(' '));
    }
    const minKinds = type === 'en-day-spell' ? 7 : 8;
    if (keys.size < minKinds) throw new Error('題目太少種：' + keys.size);
  });
}
test('長母音 o：填字母還原正確、聽音對比一長一非長', () => {
  const longs = new Map(meiU3.sections['long-o'].items.map((x) => [x.cols[0], x.opts.spell]));
  const rng = createRng(32);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-long-o', rng, meiU3Cfg);
    const right = q.options.find((o) => o.correct).text;
    if (q.text.includes('空格')) {
      const blank = q.text.split('\n')[1].replace(/（.*$/, '').trim();
      const word = right === 'o_e'
        ? (' ' + blank).replace(' _ ', 'o').replace(' _', 'e').trim()
        : blank.replace(/\s*_ _\s*/, right);
      eq(q.speech.toLowerCase(), word.toLowerCase(), blank + ' + ' + right);
      ok(longs.get(q.speech) === right, q.speech);
    } else if (q.speechOnly) {
      eq(right, q.speech);
      eq(q.options.filter((o) => longs.has(o.text)).length, 1, '一個長 o');
    } else {
      ok(longs.has(right), right);
      for (const o of q.options) if (!o.correct) ok(!longs.has(o.text), '錯的選項也是長 o：' + o.text);
    }
  }
});
test('Unit 3 點字卡與學習卡', () => {
  const rng = createRng(33);
  for (let i = 0; i < 600; i++) {
    const q = generateQuestion('en-tiles', rng, meiU3Cfg);
    const en = q.answers[0];
    const pool = [...q.tiles];
    const used = [];
    let rest = en.replace(/[.?]$/, '');
    while (rest) {
      const k = pool.findIndex((t) => t.length && (rest === t || rest.startsWith(t + ' ')));
      ok(k >= 0, '找不到字卡：' + rest + ' ← ' + q.tiles.join('|'));
      used.push(pool[k]); rest = rest.slice(pool[k].length).trim(); pool.splice(k, 1);
    }
    const pk = pool.indexOf(en.slice(-1));
    ok(pk >= 0, '少了標點');
    used.push(pool.splice(pk, 1)[0]);
    eq(joinTiles(used), en);
    eq(englishCredit(q, joinTiles(used)).credit, 1);
    eq(pool.length, 2, '多一張干擾字卡和一個標點');
  }
  const u3c = bankCards(meiU3, 'days, proper, common, long-o, short-o, sentences, extras', enCfg);
  eq(u3c.length, 7 + 12 + 10 + 26 + 15 + 8 + 28);
  ok(u3c[0].front.includes('SUN'), u3c[0].front);
  ok(u3c.every((x) => x.front && x.answer && x.speech), '每張都有正反面與朗讀');
});

// ---------- 妹妹四上 Unit 4（科目、是誰的、長母音 u）＋ Review 2（2026-12-08） ----------
const meiU4 = parseBank(await read(root + 'content/words/mei-4a-en-u4.md'));
const meiR2 = parseBank(await read(root + 'content/words/mei-4a-en-r2.md'));
const meiU4Cfg = { ...enCfg, bank: meiU4 };
const meiR2Cfg = { ...enCfg, bank: meiR2 };
test('妹妹 Unit 4、Review 2 教材檔解析', () => {
  eq(meiU4.meta.id, 'mei-4a-en-u4');
  for (const [k, n] of [['subjects', 8], ['people', 17], ['possess', 6], ['days', 7], ['patterns', 8], ['make', 7], ['sentences', 10], ['long-u', 19], ['short-u', 14], ['passages', 7], ['reading', 21]]) {
    eq(meiU4.sections[k]?.items.length, n, 'U4 ' + k);
  }
  eq(meiR2.meta.id, 'mei-4a-en-r2');
  for (const [k, n] of [['days', 7], ['subjects', 8], ['possess', 6], ['patterns', 9], ['vowel-a', 8], ['vowel-e', 8], ['vowel-i', 8], ['vowel-o', 8], ['vowel-u', 8], ['vowel-triples', 8], ['passages', 6], ['reading', 18]]) {
    eq(meiR2.sections[k]?.items.length, n, 'R2 ' + k);
  }
  for (const it of meiU4.sections.subjects.items) ok(it.opts.pic && it.opts.tip, it.cols[0] + ' 要有圖和提醒');
});
for (const [name, cfgX, types] of [
  ['U4', meiU4Cfg, ['en-pic-spell', 'en-pic-choose', 'en-possessive', 'en-pattern-choose', 'en-long-u', 'en-dictation', 'en-tiles', 'en-reading']],
  ['R2', meiR2Cfg, ['en-pic-choose', 'en-day-spell', 'en-pattern-choose', 'en-vowel-mix', 'en-reading']],
]) {
  for (const type of types) {
    test('妹妹 ' + name + ' ' + type + '：' + N + ' 題都合格', () => {
      const rng = createRng(4141);
      const keys = new Set();
      for (let i = 0; i < N; i++) {
        const q = generateQuestion(type, rng, cfgX);
        const bad = checkQuestion(q);
        if (bad) throw new Error(bad + '：' + q.text);
        const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('') + (q.tiles || []).join('');
        if (/\{\w+\}|undefined/.test(all)) throw new Error('有沒換掉的字：' + q.text);
        if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
        if (q.speechOnly && q.type === '填答' && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
        if (type === 'en-reading') ok(q.noRace === true, '閱讀題需標記 noRace');
        keys.add(questionKey(q) + (q.tiles || []).join(' '));
      }
      if (keys.size < 7) throw new Error('題目太少種：' + keys.size);
    });
  }
}
test('是誰的：答案和主詞配得起來', () => {
  const poss = { I: 'my', you: 'your', he: 'his', she: 'her', we: 'our', they: 'their' };
  const rng = createRng(44);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-possessive', rng, meiU4Cfg);
    const right = q.options.find((o) => o.correct).text;
    ok(Object.values(poss).includes(right.toLowerCase()), right);
    eq(q.options.filter((o) => o.text.toLowerCase() === right.toLowerCase()).length, 1, '答案只有一個');
    ok(q.options.length >= 3, '至少 3 個選項');
    const line = q.text.split('\n')[1];
    if (/ likes? .* the best\./.test(line)) {
      const subj = line.split(' likes')[0].split(' like ')[0];
      const p = meiU4.sections.people.items.find((x) => x.cols[0].toLowerCase() === subj.toLowerCase());
      eq(right, poss[p.opts.pron].replace(/^./, (c) => c.toUpperCase()), line);
    }
    if (line.startsWith("What's your")) eq(right, 'My');
  }
});
test('長母音 u：填字母還原正確、聽音對比一長一非長', () => {
  const longs = new Map(meiU4.sections['long-u'].items.map((x) => [x.cols[0], x.opts.spell]));
  const rng = createRng(45);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-long-u', rng, meiU4Cfg);
    const right = q.options.find((o) => o.correct).text;
    if (q.text.includes('空格')) {
      const blank = q.text.split('\n')[1].replace(/（.*$/, '').trim();
      const word = right === 'u_e'
        ? (' ' + blank).replace(' _ ', 'u').replace(' _', 'e').replace(/ /g, '')
        : blank.replace(/\s*_ _\s*/, right).replace(/ /g, '');
      eq(q.speech.toLowerCase(), word.toLowerCase(), blank + ' + ' + right);
      ok(longs.get(q.speech) === right, q.speech);
    } else if (q.speechOnly) {
      eq(right, q.speech);
      eq(q.options.filter((o) => longs.has(o.text)).length, 1, '一個長 u');
    } else {
      ok(longs.has(right), right);
      for (const o of q.options) if (!o.correct) ok(!longs.has(o.text), '錯的選項也是長 u：' + o.text);
    }
  }
});
test('Review 2 長母音五種：三音聽辨的提示照 v= 寫', () => {
  const rng = createRng(46);
  let seen = 0;
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-vowel-mix', rng, meiR2Cfg);
    ok(q.options.length <= 4, '選項最多 4 個');
    if (q.speechOnly && q.speech === 'true') { seen++; ok(q.tip.includes('長母音 u'), q.tip); }
  }
  ok(seen > 0, '有考到 true');
});
test('Unit 4 點字卡與學習卡', () => {
  const rng = createRng(47);
  for (let i = 0; i < 600; i++) {
    const q = generateQuestion('en-tiles', rng, meiU4Cfg);
    const en = q.answers[0];
    const pool = [...q.tiles];
    const used = [];
    let rest = en.replace(/[.?]$/, '');
    while (rest) {
      const k = pool.findIndex((t) => t.length && (rest === t || rest.startsWith(t + ' ')));
      ok(k >= 0, '找不到字卡：' + rest + ' ← ' + q.tiles.join('|'));
      used.push(pool[k]); rest = rest.slice(pool[k].length).trim(); pool.splice(k, 1);
    }
    const pk = pool.indexOf(en.slice(-1));
    ok(pk >= 0, '少了標點');
    used.push(pool.splice(pk, 1)[0]);
    eq(joinTiles(used), en);
    eq(englishCredit(q, joinTiles(used)).credit, 1);
  }
  const u4c = bankCards(meiU4, 'subjects, possess, long-u, short-u, sentences, extras', enCfg);
  eq(u4c.length, 8 + 6 + 19 + 14 + 10 + 23);
  ok(u4c[0].image.endsWith('subj-art.svg'), u4c[0].image);
  ok(u4c.every((x) => x.front && x.answer && x.speech), '每張都有正反面與朗讀');
  const r2c = bankCards(meiR2, 'vowel-o, vowel-u, vowel-triples', enCfg);
  ok(r2c.at(-1).tip.includes('長母音 u'), r2c.at(-1).tip);
});

// ---------- 判分 ----------
const word = { type: '填答', lang: 'en', answers: ['flew a kite'] };
const sent = { type: '填答', lang: 'en', sentence: true, answers: ['I rode a bike yesterday.', 'Yesterday, I rode a bike.'] };
const ask = { type: '填答', lang: 'en', sentence: true, answers: ['Where did you go last weekend?'] };
const no = { type: '填答', lang: 'en', sentence: true, answers: ["No, we didn't."] };
const c = (q, g) => englishCredit(q, g).credit;
const n = (q, g) => englishCredit(q, g).notes;

test('片語：不分大小寫、前後空白、多的空格', () => {
  eq(c(word, 'flew a kite'), 1);
  eq(c(word, '  Flew  A   KITE '), 1);
  eq(c(word, 'flew a kite.'), 1);
  eq(c(word, 'Ｆｌｅｗ　ａ　ｋｉｔｅ'), 1, '全形');
});
test('片語：拼錯或黏在一起都錯', () => {
  eq(c(word, 'flewakite'), 0);
  eq(c(word, 'flyed a kite'), 0);
  eq(c(word, 'fly a kite'), 0);
  eq(n(word, 'flw a kite'), ['spell']);
  eq(c(word, ''), 0);
  eq(isCorrect(word, 'flew a kite'), true);
  eq(isCorrect(word, 'flewakite'), false);
});
test('整句：全對 1、時間詞放前面也對、逗號可有可無', () => {
  eq(c(sent, 'I rode a bike yesterday.'), 1);
  eq(c(sent, 'Yesterday, I rode a bike.'), 1);
  eq(c(sent, 'Yesterday I rode a bike.'), 1);
  eq(c(sent, 'I  rode a bike yesterday。'), 1, '中文句號');
  eq(c(sent, 'I rode a bike yesterday．'), 1, '全形句點');
});
test('整句：只錯大寫或標點得一半，並說原因', () => {
  eq(englishCredit(sent, 'i rode a bike yesterday.'), { credit: 0.5, notes: ['cap'] });
  eq(englishCredit(sent, 'I rode a bike yesterday'), { credit: 0.5, notes: ['period'] });
  eq(englishCredit(sent, 'i rode a bike yesterday'), { credit: 0.5, notes: ['cap', 'period'] });
  eq(englishCredit(ask, 'Where did you go last weekend.'), { credit: 0.5, notes: ['question'] });
  eq(englishCredit(ask, 'Where did you go last weekend？'), { credit: 1, notes: [] }, '全形問號');
});
test('整句：拼錯就 0', () => {
  eq(englishCredit(sent, 'I ride a bike yesterday.'), { credit: 0, notes: ['spell'] });
  eq(c(sent, 'I rode bike yesterday.'), 0, '少字');
});
test("整句：didn't／did not、彎引號都一樣", () => {
  eq(c(no, "No, we didn't."), 1);
  eq(c(no, 'No, we did not.'), 1);
  eq(c(no, 'No, we didn’t.'), 1);
  eq(c(no, 'No we didn’t.'), 1);
});
test('選擇題和數學照舊只有 0／1', () => {
  const pick = { type: '選擇', lang: 'en', options: [{ text: 'a', correct: false }, { text: 'b', correct: true }] };
  eq(creditOf(pick, 1).credit, 1);
  eq(creditOf(pick, 0).credit, 0);
  eq(creditOf({ type: '填答', answers: ['0.5'] }, '1/2').credit, 0);
  eq(creditOf({ type: '填答', answers: ['12'] }, '12').credit, 1);
});

test('交卷：半分加總、要整題都對才算全對、半對的進錯題重練', () => {
  const level = { meta: { id: 'x', kid: '姐姐', subject: '英語' }, questions: [word, sent, ask, no].map((q, i) => ({ ...q, no: String(i + 1), text: 't', tip: 't', options: [] })) };
  const s = createSession(level, { now: 0 });
  setAnswer(s, 'flew a kite', 0);
  setAnswer(s, 'i rode a bike yesterday.', 1);
  setAnswer(s, 'Where did you go last weekend?', 2);
  setAnswer(s, 'no, we didnt', 3);
  const r = grade(s, level, { now: 1000 });
  eq(r.score, 2.5);
  eq(r.perfect, false);
  eq(r.items.map((x) => x.credit), [1, 0.5, 1, 0]);
  eq(r.items[1].notes, ['cap']);
  eq(wrongIndices(r), [1, 3]);
  const sum = resultSummary(r, level);
  eq(sum.score, 2.5);
  eq(sum.items[1].half, true);
  eq(sum.items[0].half, undefined);
});

// ---------- 學習卡 ----------
test('學習卡：從教材檔來，有圖、有要唸的字、背面中文', () => {
  const cards = bankCards(bank, 'places, activities, extras', enCfg);
  eq(cards.length, 4 + 6 + 7);
  eq(cards[0].front, 'department store');
  eq(cards[0].answer, '百貨公司');
  eq(cards[0].image, 'assets/pics/en/department-store.svg');
  eq(cards[0].speech, 'department store');
  ok(cards.every((x) => x.front && x.answer), '每張都有正反面');
  const v = bankCards(bank, ['verbs'], enCfg);
  eq(v[0].front, 'eat → ate');
});

test('學習卡開放：英語預設一開始、數學照舊測驗後、試算表有填照試算表', () => {
  const st = cardSettings({ defaultRule: 'afterQuiz', bySubject: { 英語: 'always', 亂填: 'xx' } });
  eq(ruleFor(null, st, '英語'), { rule: 'always', from: 'default' });
  eq(ruleFor(null, st, '數學'), { rule: 'afterQuiz', from: 'default' });
  eq(ruleFor({ cards: '全對後' }, st, '英語'), { rule: 'afterPerfect', from: 'sheet' });
  eq(st.bySubject, { 英語: 'always' });
});
test('學習卡畫面用的卡：關卡有 cards 就用教材卡', () => {
  const lv = { meta: {}, questions: [{ text: 'q', tip: 't', type: '填答', answers: ['a'], options: [] }], cards: bankCards(bank, 'places', enCfg) };
  const cs = buildCards(lv);
  eq(cs.length, 4);
  eq([cs[1].front, cs[1].answer, cs[1].lang, cs[1].no], ['night market', '夜市', 'en', '2']);
  eq(buildCards({ meta: {}, questions: lv.questions }).length, 1);
});

// ---------- 姐姐六上 Unit 3 What Would You Like to Eat?（量詞、不發音的 kn／mb，2026-12-14） ----------
const jieU3 = parseBank(await read(root + 'content/words/jie-6a-en-u3.md'));
const jieU3Cfg = { ...enCfg, bank: jieU3 };
test('姐姐 Unit 3 教材檔解析', () => {
  eq(jieU3.meta.id, 'jie-6a-en-u3');
  for (const [k, n] of [['quantities', 8], ['containers', 8], ['numbers', 5], ['foods', 21], ['people', 15], ['patterns', 13], ['make', 7], ['sentences', 8], ['silent', 13], ['silent-rules', 2], ['silent-pairs', 6], ['passages', 7], ['reading', 21]]) {
    eq(jieU3.sections[k]?.items.length, n, 'U3 ' + k);
  }
  const cs = Object.fromEntries(jieU3.sections.containers.items.map((x) => [x.cols[0], x]));
  for (const f of jieU3.sections.foods.items) {
    ok(cs[f.opts.c], f.cols[0] + ' 的量詞 ' + f.opts.c);
    for (const k of f.opts.no.split(',')) ok(cs[k.trim()] && k.trim() !== f.opts.c, f.cols[0] + ' no=' + k);
  }
});
for (const it of jieU3.sections.quantities.items) {
  const f = root + 'assets/pics/en/' + it.opts.pic + '.svg';
  try { const svg = await read(f); ok(svg.includes('<svg') && !/<text/i.test(svg), it.opts.pic + ' 不是 SVG 或有字'); pass++; } catch (err) { fails.push('✗ 圖 ' + f + '\n  ' + err.message); }
}
for (const type of ['en-pic-spell', 'en-pic-choose', 'en-quantity', 'en-pattern-choose', 'en-silent', 'en-dictation', 'en-tiles', 'en-reading']) {
  test('姐姐 U3 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(6303);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, jieU3Cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('') + (q.tiles || []).join('');
      if (/\{\w+\}|undefined|NaN/.test(all)) throw new Error('有沒換掉的字：' + q.text + ' / ' + all);
      if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
      if (q.type === '選擇') {
        eq(q.options.filter((o) => o.correct).length, 1, '正確答案只有一個：' + q.text);
        eq(new Set(q.options.map((o) => o.text.toLowerCase())).size, q.options.length, '選項重複：' + q.text);
        ok(q.options.length >= 2, '選項太少：' + q.text);
      }
      if (q.speechOnly && q.type === '填答' && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
      if (type === 'en-reading') ok(q.noRace === true, '閱讀題需標記 noRace');
      keys.add(questionKey(q) + (q.tiles || []).join(' '));
    }
    if (keys.size < 7) throw new Error('題目太少種：' + keys.size);
  });
}
test('量詞：答案的單複數和數量配得起來', () => {
  const pl = Object.fromEntries(jieU3.sections.containers.items.map((x) => [x.cols[0], x.opts.pl]));
  const rng = createRng(63);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-quantity', rng, jieU3Cfg);
    const right = q.type === '選擇' ? q.options.find((o) => o.correct).text : q.answers[0];
    const m = right.match(/^(a|two|three|four|five) (\w+) of /);
    if (m) eq(m[1] === 'a' ? Object.keys(pl).includes(m[2]) : Object.values(pl).includes(m[2]), true, right);
    if (/ ___ of /.test(q.text) && /like (two|three|four|five) ___/.test(q.text)) ok(Object.values(pl).includes(right), '要複數：' + right);
    if (/like a ___ of/.test(q.text)) ok(Object.keys(pl).includes(right), '要單數：' + right);
    if (/ is thirsty\./.test(q.text)) ok(jieU3.sections.foods.items.some((f) => f.opts.kind === 'drink' && right.endsWith(' of ' + f.cols[0])), '口渴要喝的：' + right);
    if (/ is hungry\./.test(q.text)) ok(jieU3.sections.foods.items.some((f) => f.opts.kind === 'eat' && right.endsWith(' of ' + f.cols[0])), '餓了要吃的：' + right);
  }
});
test('不發音的字母：填空還原成原來的字、選的字母真的在字裡', () => {
  const words = new Map(jieU3.sections.silent.items.map((x) => [x.cols[0], x]));
  const rng = createRng(64);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-silent', rng, jieU3Cfg);
    const right = q.options.find((o) => o.correct).text;
    if (q.text.includes('空格')) {
      const blank = q.text.split('\n')[1].replace(/（.*$/, '');
      eq(blank.replace('＿', right), q.speech, blank);
    }
    if (q.text.includes('哪一個字母不發音')) eq(words.get(q.speech).opts.sil, right, q.speech);
    if (q.text.includes('哪一個字裡有不發音')) ok(words.has(right), right);
  }
});
test('姐姐 Unit 3 學習卡', () => {
  const cs = bankCards(jieU3, 'quantities, containers, foods, silent-rules, silent, silent-pairs, sentences, extras', enCfg);
  ok(cs.length > 60, '卡片數 ' + cs.length);
  ok(cs.every((x) => x.front && x.answer && x.speech), '每張都有正反面與朗讀');
  ok(cs.filter((x) => x.image).length === 8, '量詞 8 張有圖');
});

// ---------- 姐姐六上 Unit 4 When Is Your Birthday?（月份、序數日期、in／on、不發音的 gh／wr，2026-12-14） ----------
const jieU4 = parseBank(await read(root + 'content/words/jie-6a-en-u4.md'));
const jieU4Cfg = { ...enCfg, bank: jieU4 };
const U4_MONTHS = jieU4.sections.months.items.map((x) => ({ en: x.cols[0], n: Number(x.opts.n), days: Number(x.opts.days) }));
test('姐姐 Unit 4 教材檔解析', () => {
  eq(jieU4.meta.id, 'jie-6a-en-u4');
  for (const [k, n] of [['months', 12], ['ordinals', 15], ['people', 13], ['patterns', 11], ['make', 8], ['sentences', 7], ['silent', 14], ['silent-rules', 3], ['silent-pairs', 6], ['extras', 19], ['passages', 7], ['reading', 21]]) {
    eq(jieU4.sections[k]?.items.length, n, 'U4 ' + k);
  }
  eq(U4_MONTHS.map((m) => m.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  eq(U4_MONTHS.reduce((s, m) => s + m.days, 0), 365);
  // 聽音分辨的兩個字不能是同音字（right／write、ring／wring）
  for (const p of jieU4.sections['silent-pairs'].items) ok(!['right', 'write', 'ring', 'wring', 'night', 'knight'].includes(p.cols[0]), '同音字 ' + p.cols[0]);
});
test('序數字尾：1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 31st', () => {
  eq([1, 2, 3, 4, 11, 12, 13, 20, 21, 22, 23, 24, 30, 31].map((n) => n + ordSuffix(n)).join(' '), '1st 2nd 3rd 4th 11th 12th 13th 20th 21st 22nd 23rd 24th 30th 31st');
});
for (const type of ['en-day-spell', 'en-day-choose', 'en-date', 'en-pattern-choose', 'en-silent', 'en-dictation', 'en-tiles', 'en-reading']) {
  test('姐姐 U4 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(6404);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, jieU4Cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('') + (q.tiles || []).join('');
      if (/\{\w+\}|undefined|NaN/.test(all)) throw new Error('有沒換掉的字：' + q.text + ' / ' + all);
      if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
      if (q.type === '選擇') {
        eq(q.options.filter((o) => o.correct).length, 1, '正確答案只有一個：' + q.text);
        eq(new Set(q.options.map((o) => o.text.toLowerCase())).size, q.options.length, '選項重複：' + q.text);
      }
      if (q.speechOnly && q.type === '填答' && q.text.toLowerCase().includes(q.answers[0].toLowerCase())) throw new Error('聽寫題目露出答案');
      if (type === 'en-day-spell') ok(!q.text.includes('縮寫：May'), 'May 的縮寫會露出答案');
      if (type === 'en-reading') ok(q.noRace === true, '閱讀題需標記 noRace');
      keys.add(questionKey(q) + (q.tiles || []).join(' '));
    }
    if (keys.size < 7) throw new Error('題目太少種：' + keys.size);
  });
}
test('日期題：正確答案的序數字尾對、日子沒有超過那個月、明天昨天算得對', () => {
  const byEn = Object.fromEntries(U4_MONTHS.map((m) => [m.en, m]));
  const idx = (m) => U4_MONTHS.indexOf(m);
  const rng = createRng(65);
  for (let i = 0; i < 3000; i++) {
    const q = generateQuestion('en-date', rng, jieU4Cfg);
    const right = q.type === '選擇' ? q.options.find((o) => o.correct).text : q.answers[0];
    const m = right.match(/^([A-Z][a-z]+) (\d+)(st|nd|rd|th)$/);
    if (m) {
      const mo = byEn[m[1]];
      ok(mo, '月份 ' + right);
      const d = Number(m[2]);
      eq(m[3], ordSuffix(d), right);
      ok(d >= 1 && d <= mo.days, '日子超過：' + right);
      const t = q.text.match(/^Today is ([A-Z][a-z]+) (\d+)/);
      if (t) {
        const tm = byEn[t[1]]; const td = Number(t[2]);
        const tomorrow = q.text.includes('明天');
        const exp = tomorrow
          ? (td === tm.days ? [U4_MONTHS[(idx(tm) + 1) % 12], 1] : [tm, td + 1])
          : (td === 1 ? [U4_MONTHS[(idx(tm) + 11) % 12], U4_MONTHS[(idx(tm) + 11) % 12].days] : [tm, td - 1]);
        eq(right, exp[0].en + ' ' + exp[1] + ordSuffix(exp[1]), q.text);
      }
    } else if (/^\d+(st|nd|rd|th)$/.test(right)) {
      eq(right, parseInt(right, 10) + ordSuffix(parseInt(right, 10)), right);
    } else {
      ok(/^\d+ 月 \d+ 日$/.test(right), '看不懂的答案：' + right);
      const e = q.text.match(/^([A-Z][a-z]+) (\d+)/);
      eq(right, byEn[e[1]].n + ' 月 ' + Number(e[2]) + ' 日', q.text);
    }
  }
});
test('in／on 句型：有幾月幾日用 on、只有月份用 in、今天的日期不加介系詞', () => {
  const rng = createRng(66);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-pattern-choose', rng, jieU4Cfg);
    const right = q.options.find((o) => o.correct).text;
    ok(!/\bin [A-Z][a-z]+ \d/.test(right), 'in 後面不能接日期：' + right);
    ok(!/\bon [A-Z][a-z]+\./.test(right), 'on 後面不能只有月份：' + right);
    if (/date today|Is today/.test(q.text)) ok(!/\b(on|in) [A-Z]/.test(right), '今天的日期不加 on／in：' + right);
  }
});
test('姐姐 Unit 4 學習卡', () => {
  const cs = bankCards(jieU4, 'months, ordinals, sentences, silent-rules, silent, silent-pairs, extras', enCfg);
  ok(cs.length > 70, '卡片數 ' + cs.length);
  ok(cs.every((x) => x.front && x.answer && x.speech), '每張都有正反面與朗讀');
  eq(cs[0].front, 'January（Jan.）');
  eq(cs[4].front, 'May');
});

// ---------- 姐姐六上 Review 2（Unit 3＋4 總複習，2026-12-14） ----------
const jieR2 = parseBank(await read(root + 'content/words/jie-6a-en-r2.md'));
const jieR2Cfg = { ...enCfg, bank: jieR2 };
test('姐姐 Review 2 教材檔解析（量詞、月份照抄 Unit 3、4）', () => {
  eq(jieR2.meta.id, 'jie-6a-en-r2');
  for (const [k, n] of [['containers', 8], ['numbers', 5], ['foods', 24], ['months', 12], ['ordinals', 15], ['people', 13], ['patterns', 14], ['sentences', 6], ['silent', 24], ['silent-rules', 4], ['silent-pairs', 7], ['extras', 17], ['passages', 6], ['reading', 18]]) {
    eq(jieR2.sections[k]?.items.length, n, 'R2 ' + k);
  }
  eq(JSON.stringify(jieR2.sections.months.items), JSON.stringify(jieU4.sections.months.items), '月份和 Unit 4 一樣');
  eq(JSON.stringify(jieR2.sections.containers.items), JSON.stringify(jieU3.sections.containers.items), '量詞和 Unit 3 一樣');
  eq([...new Set(jieR2.sections.silent.items.flatMap((x) => x.opts.spell.split(',')))].sort(), ['gh', 'kn', 'mb', 'wr']);
});
for (const type of ['en-quantity', 'en-day-choose', 'en-date', 'en-pattern-choose', 'en-silent', 'en-reading']) {
  test('姐姐 R2 ' + type + '：' + N + ' 題都合格', () => {
    const rng = createRng(6502);
    const keys = new Set();
    for (let i = 0; i < N; i++) {
      const q = generateQuestion(type, rng, jieR2Cfg);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      const all = q.text + q.tip + (q.options || []).map((o) => o.text).join('') + q.answers.join('');
      if (/\{\w+\}|undefined|NaN/.test(all)) throw new Error('有沒換掉的字：' + q.text + ' / ' + all);
      if (q.type === '填答') for (const a of q.answers) if (englishCredit(q, a).credit !== 1) throw new Error('標準答案自己不是滿分：' + a);
      if (q.type === '選擇') {
        eq(q.options.filter((o) => o.correct).length, 1, '正確答案只有一個：' + q.text);
        eq(new Set(q.options.map((o) => o.text.toLowerCase())).size, q.options.length, '選項重複：' + q.text);
      }
      if (type === 'en-reading') ok(q.noRace === true, '閱讀題需標記 noRace');
      keys.add(questionKey(q));
    }
    if (keys.size < 7) throw new Error('題目太少種：' + keys.size);
  });
}
test('Review 2 問答：What 問東西、When 問時間，in／on 用對', () => {
  const rng = createRng(67);
  for (let i = 0; i < 1500; i++) {
    const q = generateQuestion('en-pattern-choose', rng, jieR2Cfg);
    const right = q.options.find((o) => o.correct).text;
    ok(!/\bin [A-Z][a-z]+ \d/.test(right) && !/\bon [A-Z][a-z]+\./.test(right), 'in／on：' + right);
    if (/^When is|\nWhen is/.test(q.text)) ok(/^It's (on|in) /.test(right), 'When 要回答時間：' + right);
    if (/would .* like to (eat|drink)\?$/.test(q.text) && !q.text.includes('___')) ok(/'d like/.test(right), 'What would 要回答東西：' + right);
    if (q.text.includes('___ {month}') || /is ___ [A-Z][a-z]+\.$/.test(q.text)) eq(right, 'in', q.text);
    if (/is ___ [A-Z][a-z]+ \d+\w+\.$/.test(q.text)) eq(right, 'on', q.text);
  }
});
test('姐姐 Review 2 學習卡', () => {
  const cs = bankCards(jieR2, 'containers, months, ordinals, sentences, silent-rules, silent, silent-pairs, extras', enCfg);
  ok(cs.length > 80, '卡片數 ' + cs.length);
  ok(cs.every((x) => x.front && x.answer && x.speech), '每張都有正反面與朗讀');
});

// ---------- 關卡 ----------
const { levels: raw } = await loadLevels(root + 'content/levels', read);
const en = raw.filter((l) => l.meta.subject === '英語');
const { banks, errors } = await loadBanks(en, root + 'content/words', read);
// ---------- 單字關的新題型：單字填進句子、聽單字拼字（2026-12-23） ----------
{
  const { loadBanks } = await import('../engine/words.js');
  const WORD_LEVELS = ['mei-4a-en-u3-01', 'mei-4a-en-u4-01', 'mei-4a-en-r2-01', 'jie-6a-en-u3-01'];
  const wl = en.filter((l) => WORD_LEVELS.includes(l.meta.id));
  const { banks: wb } = await loadBanks(wl, root + 'content/words/', read);
  test('單字關 4 關都在', () => eq(wl.length, 4));
  for (const l of wl) {
    for (const type of ['en-word-fill', 'en-word-listen']) test(l.meta.id + ' ' + type + '：1500 題都合格', () => {
      const rng = createRng(99);
      const keys = new Set();
      for (let i = 0; i < 1500; i++) {
        const q = generateQuestion(type, rng, { ...enCfg, bank: wb[l.meta.bank] });
        const bad = checkQuestion(q);
        if (bad) throw new Error(bad + '：' + q.text);
        const a = q.answers[0];
        if (/\{\w+\}|undefined/.test(q.text + q.tip)) throw new Error('有沒換掉的字：' + q.text);
        if (englishCredit(q, a).credit !== 1) throw new Error('標準答案不是滿分：' + a);
        if (new RegExp('(^|[^A-Za-z])' + a + '($|[^A-Za-z])', 'i').test(q.text)) throw new Error('題目露出答案：' + q.text);
        if (type === 'en-word-fill' && (q.text.split('___').length !== 2 || !q.tip.includes(a))) throw new Error('空格不對：' + q.text);
        if (type === 'en-word-listen' && !(q.speechOnly && q.speech === a)) throw new Error('唸的字不對');
        keys.add(q.text + a);
      }
      ok(keys.size >= 7, '題目太少種：' + keys.size);
    });
    test(l.meta.id + '：同一份考卷填的字都不一樣，重寫 5 份以上才重複', () => {
      const all = new Set();
      let n = 0;
      for (let k = 0; k < 40; k++) {
        const { questions } = materialize(l, { seed: 31 + k * 7, cfg: { ...enCfg, banks: wb } });
        n = questions.length;
        const typed = questions.filter((q) => q.type === '填答').map((q) => q.answers[0]);
        const news = questions.filter((q) => q.freshAnswer).map((q) => q.answers[0]);
        for (const a of news) eq(typed.filter((x) => x === a).length, 1, '同一個字考兩次：' + a);
        for (const q of questions) all.add(q.text + (q.image || '') + q.speech);
      }
      ok(all.size >= n * 5, '只有 ' + all.size + ' 種');
    });
  }
}

test('英語關卡都讀得到教材檔（姐姐 24 關、妹妹 34 關）', () => {
  eq(en.filter((l) => l.meta.kid === '姐姐').length, 24);
  eq(en.filter((l) => l.meta.kid === '妹妹').length, 34);
  eq(errors, []);
  eq(Object.keys(banks).sort(), ['jie-6a-en-r2', 'jie-6a-en-u1', 'jie-6a-en-u3', 'jie-6a-en-u4', 'mei-4a-en-r1', 'mei-4a-en-r2', 'mei-4a-en-u1', 'mei-4a-en-u2', 'mei-4a-en-u3', 'mei-4a-en-u4']);
});
const subjCfg = { ...enCfg, banks };
test('每一關出題、學習卡都正常（含閱讀關同篇連答）', () => {
  for (const l of en) {
    for (let k = 0; k < 30; k++) {
      const m = materialize(l, { seed: 100 + k, cfg: subjCfg });
      ok(m.questions.length >= 6, l.meta.id + ' 題數');
      for (const q of m.questions) { const bad = checkQuestion(q); if (bad) throw new Error(l.meta.id + '：' + bad); }
      ok(m.cards?.length >= 6, l.meta.id + ' 學習卡');
      const keys = new Set(m.questions.map(questionKey));
      ok(keys.size === m.questions.length, l.meta.id + ' 同一關有重複題目');
      if (['mei-4a-en-r1-04', 'mei-4a-en-u3-07', 'mei-4a-en-u4-07', 'mei-4a-en-r2-04', 'jie-6a-en-u3-07', 'jie-6a-en-u4-07', 'jie-6a-en-r2-04'].includes(l.meta.id)) {
        const titles = m.questions.map((q) => q.text.split('\n')[0]);
        eq(titles[0], titles[1], '前 3 題同一篇'); eq(titles[1], titles[2], '前 3 題同一篇');
        eq(titles[3], titles[4], '後 3 題同一篇'); eq(titles[4], titles[5], '後 3 題同一篇');
        ok(titles[0] !== titles[3], '兩篇不同短文');
      }
    }
  }
});
test('沒有教材檔時講清楚', () => {
  let msg = '';
  try { levelCfg(en[0], enCfg); } catch (err) { msg = err.message; }
  ok(msg.includes('jie-6a-en-u1'), msg);
});
test('綜合練習：兩個小孩 4／10／15 題都出得來（妹妹跨 Unit 1 / Unit 2 / Review 1）', () => {
  for (const who of ['姐姐', '妹妹']) {
    const mine = en.filter((l) => l.meta.kid === who);
    const byUnit = [...new Map(mine.map((l) => [l.meta.unit, []])).keys()].map((u) => ({ unit: u, levels: mine.filter((l) => l.meta.unit === u) }));
    for (const count of [4, 10, 15]) {
      const lv = mixLevel(byUnit, { count, seed: count, cfg: subjCfg, meta: { id: 'm' } });
      eq(lv.questions.length, count);
      for (const q of lv.questions) eq(checkQuestion(q), '');
    }
  }
});
const mixConf = JSON.parse(await read(root + 'config/mix.json'));
test('綜合練習時間：四上英語放寬（mix.json 的 byGrade），姐姐照舊', () => {
  eq(mixConf.byGrade['四上']['英語'].map((p) => [p.count, p.minutes]), [[4, 5], [10, 10], [15, 15]]);
  eq(mixConf.bySubject['英語'].map((p) => [p.count, p.minutes]), [[4, 4], [10, 8], [15, 13]]);
});
test('搶答賽：只抽看題可答的選擇題（不抽純聽音與長短文閱讀）', () => {
  const lv = en.map((l, i) => materialize(l, { seed: i + 1, cfg: subjCfg }));
  const sources = lv.flatMap(choiceSources);
  eq([...new Set(sources.map((s) => s.type))].sort(), [
    'en-c-sound', 'en-date', 'en-day-choose', 'en-do-does', 'en-how-many', 'en-long-e-find', 'en-long-e-spell', 'en-long-i-find', 'en-long-i-spell', 'en-long-o-find', 'en-long-o-spell', 'en-long-u-find', 'en-long-u-spell', 'en-pattern-choose', 'en-pic-choose', 'en-possessive', 'en-proper-noun', 'en-quantity', 'en-silent', 'en-vowel-mix-find',
  ]);
  const d = createDrawer(sources, { seed: 3, cfgOf: (subject, s) => levelCfg({ meta: { bank: s?.bank } }, subjCfg) });
  for (let i = 0; i < 200; i++) {
    const q = d.next();
    eq(q.type, '選擇');
    ok(!q.speechOnly, '搶答賽不出純聽音題：' + q.text);
    ok(!q.noRace, '搶答賽不出閱讀長文題：' + q.text);
  }
});

// ---------- 長母音分成找字、拼法、聽音三種（2026-12-25 家長 ok） ----------
const isPart = (q, part) => (part === 'listen' ? !!q.speechOnly : !q.speechOnly && q.text.includes('空格') === (part === 'spell'));
for (const [base, c, parts] of [
  ['en-long-e', meiCfg, ['find', 'spell', 'listen']], ['en-long-i', meiU2Cfg, ['find', 'spell', 'listen']],
  ['en-long-o', meiU3Cfg, ['find', 'spell', 'listen']], ['en-long-u', meiU4Cfg, ['find', 'spell', 'listen']],
  ['en-vowel-mix', meiR1Cfg, ['find', 'listen']], ['en-vowel-mix', meiR2Cfg, ['find', 'listen']],
]) for (const part of parts) {
  test(base + '-' + part + '（' + c.bank.meta.id + '）：只出這一種、都合格', () => {
    const rng = createRng(77);
    const keys = new Set();
    for (let i = 0; i < 600; i++) {
      const q = generateQuestion(base + '-' + part, rng, c);
      const bad = checkQuestion(q);
      if (bad) throw new Error(bad + '：' + q.text);
      eq(q.part, part);
      eq(q.gen, base + '-' + part);
      ok(isPart(q, part), '出成別種：' + q.text);
      keys.add(questionKey(q));
    }
    ok(keys.size >= 4, '題目太少種：' + keys.size);
  });
}
test('妹妹六關長母音：每一份都是 8 題，三種的題數固定、同一種排在一起', () => {
  const want = {
    'mei-4a-en-unit-04': 'find2 spell3 listen3', 'mei-4a-en-u2-04': 'find2 spell3 listen3', 'mei-4a-en-u3-04': 'find2 spell3 listen3', 'mei-4a-en-u4-04': 'find2 spell3 listen3',
    'mei-4a-en-r1-03': 'find4 listen4', 'mei-4a-en-r2-03': 'find4 listen4',
  };
  for (const [id, line] of Object.entries(want)) {
    const l = en.find((x) => x.meta.id === id);
    for (let s = 1; s <= 40; s++) {
      const lv = materialize(l, { seed: s, cfg: subjCfg });
      eq(lv.questions.length, 8, id);
      eq(partsOf(lv.questions).map((p) => p.part + p.at.length).join(' '), line, id);
      eq(partsOf(lv.questions).flatMap((p) => p.at), [0, 1, 2, 3, 4, 5, 6, 7], id + ' 同一種排在一起');
      eq(new Set(lv.questions.map(questionKey)).size, 8, id + ' 題目重複');
    }
  }
});
test('partScores：每一種對幾題，沒寫的算沒對；不分種的關是空的', () => {
  const it = (part, ok2) => ({ question: { part }, ok: ok2 });
  eq(partScores({ items: [it('find', true), it('find', false), it('listen', true)] }), [{ part: 'find', right: 1, total: 2 }, { part: 'listen', right: 1, total: 1 }]);
  eq(partScores({ items: [it('find', true), it('find', true)] }), [], '只有一種就不用分');
  eq(partScores({ items: [it('find', true), it('spell', true), it(undefined, true)] }), [], '有的題目不分種');
  eq(partScores({ items: [] }), []);
});

if (fails.length) { console.log(fails.join('\n')); console.log(`英語：通過 ${pass} 項（有失敗）`); process.exit(1); }
console.log(`英語：全部通過（${pass} 項）`);
