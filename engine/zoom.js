// engine/zoom.js
// 作答、學習卡、期末考卡片的放大按鈕（2026-12-28 家長 ok）：有哪幾段、按一下換到哪一段。純計算，不碰 DOM。
// 段數寫在 config/quiz.json 的 zoom.steps（百分比，第一個一定是 100）。

/** 整理設定：從小排到大，一定有 100 */
export function zoomSteps(raw) {
  const list = (Array.isArray(raw?.steps) ? raw.steps : [100, 115, 130, 150]).map((v) => Math.round(Number(v))).filter((v) => v >= 100 && v <= 200);
  return [...new Set([100, ...list])].sort((a, b) => a - b);
}
/** 裝置上記的數字 → 最接近的一段（亂寫的當成 100） */
export function cleanZoom(value, steps) {
  const n = Number(value);
  if (!(n >= 100)) return steps[0];
  return steps.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), steps[0]);
}
/** 按 ＋（dir 1）或 －（dir -1）之後是哪一段；到頭了就不動 */
export function nextZoom(now, dir, steps) {
  const i = steps.indexOf(cleanZoom(now, steps));
  return steps[Math.max(0, Math.min(steps.length - 1, i + dir))];
}
