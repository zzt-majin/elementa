// world/bar-height.js
// 下方的按鈕列（蓋東西 .craftbar、玩設施 .playbar）現在多高，寫進 #hud 的 --bar-h。
// 提示字照這個放在按鈕列上面，不會疊在一起；手機按鈕變兩排、測試模式都一樣（world/world.css，2026-12-23）。
export function watchBarHeight(root, bar) {
  if (typeof ResizeObserver !== 'function') return;
  new ResizeObserver(() => { if (bar.offsetHeight) root.style.setProperty('--bar-h', bar.offsetHeight + 'px'); }).observe(bar);
}
