// 用 Node 跑：node tests/skills.test.mjs
// 弱點題型（2026-12-07 模組 A）：每一題都分得到題型、題型都有名字、交卷記對錯、學會＝最後一次錯以後不同的 3 天答對。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadLevels } from '../engine/levels.js';
import { materialize, levelCfg, parseMake, generateQuestion } from '../engine/generate.js';
import { createRng } from '../engine/rng.js';
import { loadBanks } from '../engine/words.js';
import { cleanEntry, cleanSkills } from '../engine/economy.js';
import { skillRules, skillOf, skillName, tallySkills, skillStatus } from '../engine/skills.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}

const root = fileURLToPath(new URL('../', import.meta.url));
const rules = skillRules(JSON.parse(await readFile(root + 'config/skills.json', 'utf8')));
const { levels: raw } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const islands = JSON.parse(await readFile(root + 'config/subjects.json', 'utf8')).islands;
const { banks } = await loadBanks(raw, root + 'content/words', (p) => readFile(p, 'utf8'));
const genCfg = {};
for (const i of islands) {
  try { genCfg[i.subject] = JSON.parse(await readFile(root + 'config/generators/' + i.code + '.json', 'utf8')); } catch { genCfg[i.subject] = {}; }
  genCfg[i.subject].banks = banks;
}

test('config：學會要 3 天、只算整關（含綜合練習）、造詞造句不記', () => {
  assert.equal(rules.learnDays, 3);
  assert.deepEqual(rules.kinds, ['level', 'monster']); // 2026-12-07 模組 B：打贏錯題小怪也算
  assert.ok(rules.skip.has('zh-make-word') && rules.skip.has('zh-make-sentence'));
  assert.equal(skillRules({}).learnDays, 3);
  assert.equal(skillRules({ learnDays: 'x' }).learnDays, 3);
});

// 每一關、每一種出題程式都出幾題，題型都要有名字（不能顯示英文代號給小孩看）
const seen = new Map();
test('全站每一關的每一題都分得到題型，而且題型有中文名字', () => {
  const bad = [];
  raw.forEach((l, k) => {
    for (let s = 0; s < 3; s++) {
      const lv = materialize(l, { seed: 500 + k * 7 + s, cfg: genCfg[l.meta.subject] || {} });
      for (const q of lv.questions) {
        const code = skillOf(q, rules);
        if (!code) { if (!rules.skip.has(q.gen)) bad.push(l.meta.id + ' ' + q.gen + '：沒有題型'); continue; }
        const name = skillName(code, rules, banks);
        if (!name || /^[a-z0-9-]+$/.test(name) || name.startsWith('第 ')) bad.push(l.meta.id + ' ' + code + '：沒有名字');
        seen.set(code, name);
      }
    }
  });
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(seen.size >= 60, '題型 ' + seen.size + ' 種');
});

test('分類：數學合併相近題型、國語修辭照類別、社會自然照教材檔第幾部分', () => {
  assert.equal(skillOf({ gen: 'frac-div-mixed' }, rules), 'frac-div');
  assert.equal(skillOf({ gen: 'dec-div' }, rules), 'dec-div');
  assert.equal(skillOf({ gen: 'zh-usage-choose', topic: '修辭辨析' }, rules), 'zh-rhetoric');
  assert.equal(skillOf({ gen: 'zh-usage-choose', topic: '三國成語' }, rules), 'zh-idiom');
  assert.equal(skillOf({ gen: 'zh-usage-choose', topic: '說理策略' }, rules), 'zh-usage');
  assert.equal(skillOf({ gen: 'soc-tf-3', bankId: 'mei-4a-soc-mid' }, rules), 'soc-mei-4a-soc-mid-3');
  assert.equal(skillOf({ gen: 'soc-mcq-3', bankId: 'mei-4a-soc-mid' }, rules), 'soc-mei-4a-soc-mid-3');
  assert.equal(skillOf({ gen: 'soc-map-5', bankId: 'mei-4a-soc-mid' }, rules), 'soc-map');
  assert.equal(skillOf({ gen: 'sci-odd-4', bankId: 'mei-4a-sci-u3' }, rules), 'sci-mei-4a-sci-u3-4');
  assert.equal(skillName('soc-mei-4a-soc-mid-3', rules, banks), '家鄉交通與河運變遷');
  assert.equal(skillName('zh-rhetoric', rules, banks), '修辭');
  assert.equal(skillOf({ gen: 'zh-make-sentence' }, rules), '');
  assert.equal(skillOf({}, rules), '');
});

test('出題：題目帶著 gen 和 bankId（題庫題），數學題沒有 bankId', () => {
  const soc = raw.find((l) => l.meta.subject === '社會');
  const t = parseMake(soc.meta.make)[0].type;
  const q = generateQuestion(t, createRng(3), levelCfg(soc, genCfg['社會']));
  assert.equal(q.gen, t);
  assert.equal(q.bankId, soc.meta.bank);
  const m = generateQuestion('dec-div', createRng(3), genCfg['數學']);
  assert.equal(m.bankId, undefined);
});

const item = (gen, ok, given = '1', extra = {}) => ({ question: { gen, ...extra }, ok, given });
test('交卷記題型對錯：沒寫的不算、半對算錯、不記的題型跳過', () => {
  const t = tallySkills([
    item('dec-div', true), item('dec-div', false), item('dec-div', false, ''), item('frac-div-mixed', true),
    item('frac-div', true), item('zh-make-word', false), item('dec-round', false, null),
  ], rules);
  assert.deepEqual(t, { 'dec-div': [1, 1], 'frac-div': [2, 0] });
});

test('紀錄整理：cleanSkills 接受物件或 JSON 字串、丟掉不合格的；cleanEntry 留著 skills', () => {
  assert.deepEqual(cleanSkills('{"dec-div":[2,1]}'), { 'dec-div': [2, 1] });
  assert.deepEqual(cleanSkills({ 'dec-div': [2, 1], 'BAD KEY': [1, 0], x: [0, 0], y: [1.5, 0], z: [1] }), { 'dec-div': [2, 1] });
  assert.equal(cleanSkills('亂寫'), null);
  assert.equal(cleanSkills({}), null);
  const e = cleanEntry({ id: 'a', at: 1, level: 'l', score: 1, total: 2, kind: 'level', skills: { 'dec-div': [1, 1] } });
  assert.deepEqual(e.skills, { 'dec-div': [1, 1] });
  const g = cleanEntry({ id: 'g', at: 1, level: 'game-x', score: 1, total: 2, kind: 'game', skills: { 'dec-div': [1, 1] } });
  assert.deepEqual(g.skills, { 'dec-div': [1, 1] }, '搶答賽記弱點題型的對錯（2026-12-07 模組 E）');
  assert.equal(skillStatus([{ ...g, island: 'math' }], { rules: skillRules({}) }).weak.length, 0, '搶答賽不算進弱點和學會');
  const old = cleanEntry({ id: 'o', at: 1, level: 'l', score: 1, total: 2, kind: 'level' });
  assert.equal(old.skills, undefined);
});

// 時間：台北時間
const T = (d, h = 10) => Date.parse(`2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00+08:00`);
let seq = 0;
const ent = (at, skills, kind = 'level', island = 'math') => ({ id: 'e' + (++seq), at, level: 'lv', island, score: 1, total: 2, kind, skills });
const st = (h, now, island = '') => skillStatus(h, { rules, now, island });

test('答錯過的才是弱點；從來沒錯過的不顯示', () => {
  const s = st([ent(T(8), { 'dec-div': [3, 0], 'dec-round': [1, 1] })], T(8, 12));
  assert.deepEqual(s.weak.map((x) => x.code), ['dec-round']);
  assert.equal(s.weak[0].need, 3);
  assert.equal(s.learned.length, 0);
});

test('最後一次錯以後，不同的 3 天答對才算學會；同一天對很多次只算 1 天', () => {
  const h = [
    ent(T(8, 9), { 'dec-round': [0, 2] }),
    ent(T(8, 11), { 'dec-round': [2, 0] }), // 第 1 天（同一天錯了以後再對也算）
    ent(T(8, 15), { 'dec-round': [2, 0] }), // 同一天：還是 1 天
    ent(T(9), { 'dec-round': [1, 0] }), // 第 2 天
  ];
  let s = st(h, T(9, 12));
  assert.equal(s.weak[0].days, 2);
  assert.equal(s.weak[0].need, 1);
  assert.equal(s.weak[0].today, true);
  s = st([...h, ent(T(11), { 'dec-round': [1, 0] })], T(11, 12));
  assert.equal(s.weak.length, 0);
  assert.equal(s.learned[0].code, 'dec-round');
  assert.equal(s.learned[0].learnedAt, T(11));
});

test('答錯就重新算（同一次交卷又對又錯也算錯）；學會以後又錯，變回弱點', () => {
  const h = [
    ent(T(1), { 'dec-round': [0, 1] }), ent(T(2), { 'dec-round': [1, 0] }), ent(T(3), { 'dec-round': [1, 0] }),
    ent(T(4), { 'dec-round': [3, 1] }), // 又錯了
    ent(T(5), { 'dec-round': [1, 0] }),
  ];
  let s = st(h, T(5, 12));
  assert.equal(s.weak[0].days, 1);
  const h2 = [...h, ent(T(6), { 'dec-round': [1, 0] }), ent(T(7), { 'dec-round': [1, 0] })];
  s = st(h2, T(7, 12));
  assert.equal(s.learned.length, 1);
  s = st([...h2, ent(T(8), { 'dec-round': [0, 1] })], T(8, 12));
  assert.equal(s.learned.length, 0);
  assert.equal(s.weak[0].need, 3);
});

test('錯題重練、搶答賽不算；沒有 skills 的舊紀錄當沒資料；只看這座島', () => {
  const h = [
    ent(T(1), { 'dec-round': [0, 1] }),
    ent(T(2), { 'dec-round': [1, 0] }, 'retry'), ent(T(3), { 'dec-round': [1, 0] }, 'retry'), ent(T(4), { 'dec-round': [1, 0] }, 'retry'),
    { id: 'old', at: T(4), level: 'lv', island: 'math', score: 1, total: 1, kind: 'level' },
    ent(T(4), { 'en-tiles': [0, 1] }, 'level', 'english'),
  ];
  const s = st(h, T(5), 'math');
  assert.deepEqual(s.weak.map((x) => [x.code, x.days]), [['dec-round', 0]]);
  assert.deepEqual(st(h, T(5), 'english').weak.map((x) => x.code), ['en-tiles']);
  assert.equal(st(h, T(5)).weak.length, 2);
});

test('排序：快學會的在前面，一樣的話最近錯的在前面', () => {
  const h = [
    ent(T(1), { a: [0, 1] }), ent(T(2), { b: [0, 1] }), ent(T(3), { c: [0, 1] }), ent(T(4), { a: [1, 0] }),
  ];
  assert.deepEqual(st(h, T(5)).weak.map((x) => x.code), ['a', 'c', 'b']);
});

test('長母音分三種記（2026-12-25）：舊的「長母音」不再列進弱點和學會', () => {
  const code = (gen) => skillOf({ gen }, rules);
  for (const v of ['long-e', 'long-i', 'long-o', 'long-u']) assert.deepEqual(['find', 'spell', 'listen'].map((p) => code('en-' + v + '-' + p)), ['en-vowel-find', 'en-vowel-spell', 'en-vowel-listen']);
  assert.deepEqual(['find', 'listen'].map((p) => code('en-vowel-mix-' + p)), ['en-vowel-find', 'en-vowel-listen']);
  assert.equal(skillName('en-vowel-listen', rules), '長母音：聽音');
  const e2 = (at, skills) => ({ id: 'z' + at, kind: 'level', level: 'a', island: 'english', at, score: 1, total: 2, skills });
  const h = [e2(T(1), { 'en-long-e': [1, 7] }), e2(T(2), { 'en-vowel-find': [2, 0], 'en-vowel-spell': [3, 0], 'en-vowel-listen': [1, 2] })];
  assert.deepEqual(skillStatus(h, { rules, now: T(3) }).weak.map((x) => x.code), ['en-vowel-listen']);
  assert.deepEqual(skillStatus(h, { rules, now: T(3) }).learned, []);
});

// 後台（backend/Code.gs）的 skills_ 和網站的 cleanSkills 規則一樣
const gs = await readFile(root + 'backend/Code.gs', 'utf8');
test('Code.gs：作答紀錄第 12 欄「題型對錯」，skills_ 整理成 JSON、錯題重練不記', () => {
  assert.match(gs, /'沒寫題數', '題型對錯'\]/);
  assert.match(gs, /const skillsCell = !retry \? skills_\(d\.skills\) : '';/); // 搶答賽記弱點題型（2026-12-07 模組 E）
  assert.match(gs, /e\.skills = JSON\.parse\(String\(r\[11\]\)\)/);
  const src = gs.match(/function skills_\(v\) \{[\s\S]*?\n\}/)[0];
  const skills_ = new Function(src + '; return skills_;')();
  assert.equal(skills_({ 'dec-div': [2, 1], 'BAD': [1, 0], x: [0, 0], y: [1.5, 1] }), '{"dec-div":[2,1]}');
  assert.equal(skills_(null), '');
  assert.equal(skills_('{"a":[1,0]}'), '');
  assert.equal(skills_({}), '');
  assert.deepEqual(cleanSkills(skills_({ 'en-tiles': [0, 3] })), { 'en-tiles': [0, 3] });
});

console.log('skills: ' + passed + ' 項通過' + (process.exitCode ? '，有失敗' : ''));
