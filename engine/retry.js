// engine/retry.js
// 錯題重練換數字（2026-12-07 家長定案，模組 C）。純計算，不碰畫面。
//
// 以前的錯題重練是把剛剛錯的同一題原封不動再做一次，看完答案馬上做當然會對，下一次整關又錯。現在改成：
//   數學（出題程式算出來的題目）：同一種題型、換新的數字（remade: 'number'）。
//   國語、英語、自然、社會（從教材檔抽的題目）：選項換位置（點字卡也重新洗），而且延後（remade: 'shuffle'）：
//     換數字的題目先做，選項換位置的題目排在後面、順序也打亂；
//     如果最前面就是選項換位置的題目（整份都是題庫題），最前面先加 1 題同一種題型的新題目（remade: 'warmup'），
//     做完別的題目再回頭做原來那題，不是看完答案馬上照抄。
// 「訂正全對 +5」只給這個新版本全對（原來那份題目不會再出現在錯題重練）。
import { questionKey, sameQuestionKey } from './generate.js';

/** 選擇題選項、點字卡換位置；順序沒變就再洗（最多 10 次，還是一樣就整排往後移一格） */
function reorder(arr, rng) {
  if (!Array.isArray(arr) || arr.length < 2) return arr;
  const same = (b) => b.every((x, i) => x === arr[i]);
  let out = rng.shuffle(arr.slice());
  for (let t = 0; t < 10 && same(out); t++) out = rng.shuffle(arr.slice());
  if (same(out)) out = [...arr.slice(1), arr[0]];
  return out;
}

const differs = (a, b) => questionKey(a) !== questionKey(b) && sameQuestionKey(a) !== sameQuestionKey(b);

/** 出一題同題型、但跟 avoid 裡每一題都不一樣的新題目；出不來回傳 null */
function fresh(q, regen, avoid = [q]) {
  for (let t = 0; t < 30; t++) {
    let n = null;
    try { n = regen(q); } catch { return null; }
    if (n && avoid.every((x) => differs(n, x))) return n;
  }
  return null;
}

/**
 * 做一份錯題重練的題目。
 * level：剛剛那一關（questions 是整份題目）；wrong：錯題的位置（0 起算，engine/quiz.js 的 wrongIndices）。
 * regen(q)：出一題跟 q 同一種題型的新題目（外面照 q.gen、q.bankId 去出題）。
 * isNumberGen(gen)：這種題型是不是「換數字」（數學、比例尺、鏡子夾角這種算出來的題目）。
 * canWarmup(gen)：可以加暖身新題目嗎（要爸媽檢核的造詞造句不加）。
 * 回傳新的關卡物件 { ...level, questions, retryOf }：題目只有這次要練的，編號 1、2、3…。
 */
export function buildRetryLevel(level, wrong, { regen, rng, isNumberGen = () => false, canWarmup = () => true } = {}) {
  const numbers = [];
  const delayed = [];
  // 新題目不能跟這次任何一題錯題、也不能跟已經換好的新題目一樣
  const olds = (wrong || []).map((i) => level?.questions?.[i]).filter(Boolean);
  for (const i of wrong || []) {
    const q = level?.questions?.[i];
    if (!q) continue;
    if (q.gen && isNumberGen(q.gen)) {
      const n = fresh(q, regen, [...olds, ...numbers]);
      if (n) { numbers.push({ ...n, remade: 'number', fromNo: q.no }); continue; }
    }
    const copy = { ...q, remade: 'shuffle', fromNo: q.no };
    if (q.type === '選擇') copy.options = reorder(q.options, rng);
    if (Array.isArray(q.tiles)) copy.tiles = reorder(q.tiles, rng);
    delayed.push(copy);
  }
  const later = rng.shuffle(delayed);
  const out = [...numbers, ...later];
  if (!numbers.length && later.length) {
    const src = later.find((q) => q.gen && canWarmup(q.gen));
    const w = src ? fresh(src, regen, later) : null;
    if (w) out.unshift({ ...w, remade: 'warmup' });
  }
  return { ...level, retryOf: level?.meta?.id || '', questions: out.map((q, i) => ({ ...q, no: String(i + 1) })) };
}
