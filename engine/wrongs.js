// engine/wrongs.js
// 錯題本（2026-12-25）：交卷時把答錯、半對、沒寫的題目整理成一題一筆，存到家長試算表的「錯題本」工作表，
// 讓家長看得到「錯的是哪一題、寫了什麼」。純整理，不碰畫面、不碰網路。
// 補充文字（有圖、朗讀內容、選項）從 config/text.json 的 quiz.wrongLog 來。

/** 一次最多送幾題、每一欄最多幾個字（後台 backend/Code.gs 的 wrongs_ 也擋一次） */
export const WRONG_MAX = { items: 60, text: 500, answer: 120, skill: 60 };

const one = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** 太長的題目（閱讀短文）留開頭和最後面：問題在最後，開頭看得出是哪一篇 */
export function shortText(v, max = WRONG_MAX.text) {
  const s = one(v);
  if (s.length <= max) return s;
  const head = Math.floor(max * 0.2);
  return s.slice(0, head) + ' … ' + s.slice(-(max - head - 3));
}

/**
 * items：engine/quiz.js grade() 的 items。
 * labels：{ pic, hear, options }，{x} 換成內容；沒給就不加。nameOf(題目)：題型的名字。
 * 回傳 [{ n 第幾題, skill 題型, q 題目, given 寫的答案（沒寫是空字串）, right 正確答案 }]
 */
export function wrongList(items, { labels = {}, nameOf = () => '' } = {}) {
  const put = (t, x = '') => (t ? ' ' + String(t).replace('{x}', () => x) : '');
  const out = [];
  (items || []).forEach((it, i) => {
    if (!it || it.ok || out.length >= WRONG_MAX.items) return;
    const q = it.question || {};
    const hear = one(q.speech);
    const opts = q.type === '選擇' ? (q.options || []).map((o) => one(o?.text)).filter(Boolean).join('／') : '';
    const extra = (q.image ? put(labels.pic) : '') + (hear ? put(labels.hear, cut(hear, 80)) : '') + (opts ? put(labels.options, cut(opts, 160)) : '');
    out.push({
      n: i + 1,
      skill: cut(one(nameOf(q)), WRONG_MAX.skill),
      q: (shortText(q.text, WRONG_MAX.text - extra.length) + extra).trim(),
      given: cut(one(it.givenText), WRONG_MAX.answer),
      right: cut(one(it.rightText), WRONG_MAX.answer),
    });
  });
  return out;
}
