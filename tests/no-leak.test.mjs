// tests/no-leak.test.mjs：同一份考卷不能「別題露出這題的答案」（engine/generate.js 的 leaksIn、leakGuard，2026-12-16）
// 家長回報：英語第 1 題要拼 Wednesday，第 8 題選擇題的選項就有 Wednesday，小孩切過去照抄。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadLevels } from '../engine/levels.js';
import { loadBanks } from '../engine/words.js';
import { materialize, mixLevel, leaksIn, secretsOf } from '../engine/generate.js';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const root = fileURLToPath(new URL('../', import.meta.url));
const json = async (p) => JSON.parse(await readFile(root + p, 'utf8'));

// 判斷規則
const spell = { no: '1', type: '填答', text: '拼出星期三', answers: ['Wednesday'] };
const choose = (opts) => ({ no: '8', type: '選擇', text: '日曆上寫著 Thu.，這是星期幾？', options: opts.map((t, i) => ({ text: t, correct: i === 0 })) });
ok(leaksIn([spell, choose(['Thursday', 'Wednesday', 'Friday'])]).length === 1, '選項有 Wednesday：算露答案');
ok(leaksIn([spell, choose(['Thursday', 'Tuesday', 'Friday'])]).length === 0, '選項沒有 Wednesday：沒露');
ok(leaksIn([{ no: '1', type: '填答', text: '拼 art', answers: ['art'] }, { no: '2', type: '選擇', text: 'I like party.', options: [{ text: 'a', correct: true }, { text: 'b', correct: false }] }]).length === 0, '英文照整個字比：party 不算露出 art');
ok(leaksIn([{ no: '1', type: '填答', text: '', answers: ['on'] }, { no: '2', type: '填答', text: 'on the desk', answers: ['x'] }]).length === 0, '3 個字母以下的短字不管');
ok(secretsOf({ type: '填答', parentCheck: true, answers: ['衝動'] }).length === 0, '爸媽批改的造詞造句不算要藏的答案');
const zy = { no: '1', type: '填答', text: '請寫出「衝」的注音', answers: ['ㄔㄨㄥ'], hides: [['衝', 'ㄔㄨㄥ']] };
ok(leaksIn([zy, { no: '2', type: '選擇', text: '他「衝」出去', options: [{ text: 'ㄔㄨㄥ', correct: true }, { text: 'ㄔㄨㄥˋ', correct: false }] }]).length === 1, '國語：同一題露出那個字和它的注音，算露');
ok(leaksIn([zy, { no: '2', type: '填答', text: '（ ㄔㄨㄥ ）', answers: ['充'] }]).length === 0, '國語：只有注音、沒有那個字，不算露');

// 每一關都試 40 份考卷（英語、國語、自然、社會）
const { levels } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const { banks } = await loadBanks(levels, root + 'content/words', (p) => readFile(p, 'utf8'));
const cfg = { ...(await json('config/generators/english.json')), ...(await json('config/generators/social.json')), banks };
// 題庫太小的關卡：妹妹水果、星期各 7 個字，2026-12-16 家長選「甲」改成拼字 4 題＋選擇 3 題，選擇題只考沒拼過的 3 個字（3 個選項）
const KNOWN = new Set([]);
const sel = levels.filter((l) => l.meta.make && /^(jie|mei)-\d+a-(zh|en|sci|soc)-/.test(l.meta.id));
ok(sel.length > 100, '找得到英語、國語、自然、社會的關卡');
const bad = [];
for (const l of sel) {
  if (KNOWN.has(l.meta.id)) continue;
  for (let k = 0; k < 40; k++) {
    const m = materialize(l, { seed: 500 + k, cfg });
    const lk = leaksIn(m.questions);
    if (lk.length) { bad.push(l.meta.id + ' 第 ' + lk[0].from + ' 題的答案「' + lk[0].secret + '」出現在第 ' + lk[0].to + ' 題'); break; }
    if (m.questions.some((q) => q.type === '選擇' && (q.options.length < 2 || q.options.filter((o) => o.correct).length !== 1))) { bad.push(l.meta.id + ' 拿掉選項後選擇題壞掉'); break; }
  }
}
ok(!bad.length, '每一關都不會露出別題的答案：' + bad.join('；'));
for (const id of ['mei-4a-en-u2-01', 'mei-4a-en-u3-01']) {
  const l = levels.find((x) => x.meta.id === id);
  let ok3 = true;
  for (let k = 0; k < 40; k++) {
    const m = materialize(l, { seed: 700 + k, cfg });
    const ch = m.questions.filter((q) => q.type === '選擇');
    if (m.questions.length !== 7 || ch.length !== 3 || ch.some((q) => q.options.length !== 3)) ok3 = false;
  }
  ok(ok3, id + '：拼字 4 題＋選擇 3 題，選擇題 3 個選項（家長選甲）');
}

// 綜合練習：姐姐英語 Unit 4（月份拼字＋選字）
const u4 = levels.filter((l) => /^jie-6a-en-u4-0[12]$/.test(l.meta.id));
// 選擇題的答案也不能寫在別題的題目文字裡（2026-12-17）
const ch = (no, text, right, wrongs = ['x1', 'x2', 'x3'], gen = 'sci-mcq-1') => ({ no, type: '選擇', gen, text, options: [{ text: right, correct: true }, ...wrongs.map((w) => ({ text: w, correct: false }))] });
const qBulb = ch('1', '兩個燈泡並聯，其中一個壞了，另一個燈泡會怎樣？', '還會亮', ['不會亮', '變更亮', '一閃一閃']);
ok(leaksIn([qBulb, ch('2', '【是非判斷】兩個燈泡並聯，一個壞了另一個還會亮。', '⭕ 正確', ['❌ 錯誤'], 'sci-tf-1')]).length === 1, '選擇題答案「還會亮」寫在是非題裡：算露');
ok(leaksIn([ch('1', '誰發現通電的電線會讓磁針偏轉？', '奧斯特', ['牛頓', '莫斯', '愛迪生']), ch('2', '奧斯特是哪一年發現的？', '1820 年', ['1920 年', '1620 年', '2020 年'])]).length === 1, '「奧斯特」寫在另一題的題目裡：算露');
ok(leaksIn([ch('1', '「木尺」是良導體還是不良導體？', '電的不良導體', ['電的良導體']), ch('2', '下列哪一項屬於「電的不良導體」？', '橡皮擦', ['迴紋針', '硬幣', '鐵尺'])]).length === 0, '只出現在「」裡的名稱：不算露');
ok(leaksIn([ch('1', '「沙洲」屬於哪一種？', '海積地形', ['海蝕地形']), ch('2', '「海蝕崖」屬於哪一種？', '海蝕地形', ['海積地形'])]).length === 0, '別題的選項本來就有這個答案：不算露');
ok(leaksIn([ch('1', '哪一個燈泡會亮？', '甲', ['乙', '丙', '丁']), ch('2', '甲和乙哪一個比較亮？', '乙', ['甲'])]).length === 0, '甲乙丙丁這種通用答案不管');
ok(leaksIn([ch('1', 'Q1', 'On Saturday.', ['On Sunday.'], 'en-reading'), ch('2', 'Story: ... on Saturday ... Q2', 'Amy.', ['Ben.'], 'en-reading')]).length === 0, '同一篇短文的閱讀題不算露');
ok(leaksIn([ch('1', 'What day?', 'On Saturday.', ['On Sunday.'], 'en-reading'), ch('2', 'I go to the park on Saturday.', 'park', ['zoo'], 'en-pattern')]).length === 1, '英文答案寫在別種題目裡：算露');

let mixBad = 0;
for (let k = 0; k < 30; k++) {
  const m = mixLevel([{ unit: 'Unit 4', levels: u4 }], { count: 10, seed: 900 + k, cfg });
  if (leaksIn(m.questions).length) mixBad++;
}
ok(mixBad <= 3, '綜合練習也大多不露答案（30 份裡露 ' + mixBad + ' 份）');

console.log(`no-leak: ${pass} 項通過`);
