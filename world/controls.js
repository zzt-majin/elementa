// world/controls.js
// 鍵盤：方向鍵和 WASD 走路（照畫面方向），空白鍵（或 Enter）＝畫面下方的「進入」按鈕，Esc 關掉面板。
// T：拿著飛盤時按住蓄力、放開丟出去（onThrowDown／onThrowUp；視窗失去焦點時 onThrowUp(true) 取消）。
// R：拿著寵物鈴鐺時搖鈴（onRing）；Q：手上的東西收起來（onPutAway）。
// 1～9、0：快捷列第幾格（onSlot）；按住 E 打開道具輪盤、放開 E 選（onWheel('open'／'release'／'cancel')）（2026-12-13）。
// C：換鏡頭（從後面看／小公主的眼睛，onCamera，2026-12-22）。
// enabled() 回傳 false 時（作答、看卡、面板打開、地圖模式）不攔鍵盤，方向鍵照常捲動頁面。
import { keyToSlot } from '../engine/hotbar.js';

const KEYS = {
  ArrowUp: [0, 1], KeyW: [0, 1],
  ArrowDown: [0, -1], KeyS: [0, -1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createControls({ enabled = () => true, onAction = () => {}, onEscape = () => {}, onThrowDown = () => {}, onThrowUp = () => {}, onRing = () => false, onPutAway = () => false, onSlot = () => false, onWheel = () => false, onCamera = () => false } = {}) {
  const down = new Set();
  const typing = (e) => {
    const t = e.target;
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  };
  window.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (e.code === 'Escape') { onEscape(); return; }
    if (!enabled()) { down.clear(); return; }
    if (e.code === 'KeyT') {
      if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && onThrowDown() !== false) e.preventDefault();
      return;
    }
    if ((e.code === 'KeyR' || e.code === 'KeyQ') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat && (e.code === 'KeyR' ? onRing() : onPutAway()) !== false) e.preventDefault();
      return;
    }
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat && onCamera() !== false) e.preventDefault();
      return;
    }
    const slot = keyToSlot(e.code);
    if (slot >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat && onSlot(slot) !== false) e.preventDefault();
      return;
    }
    if (e.code === 'KeyE' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (!e.repeat && onWheel('open') !== false) e.preventDefault();
      return;
    }
    if (KEYS[e.code]) {
      // 2026-12-03：開始走路就移開停留在 HUD／日曆按鈕上的焦點，避免走到樹或石頭前按空白鍵變成誤按該按鈕
      if (document.activeElement && document.activeElement.tagName === 'BUTTON' && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      e.preventDefault();
      down.add(e.code);
      return;
    }
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
      // 焦點在按鈕上時，讓按鈕自己處理（不然會按兩次）
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      onAction();
    }
  });
  window.addEventListener('keyup', (e) => {
    down.delete(e.code);
    if (e.code === 'KeyT') onThrowUp(false);
    if (e.code === 'KeyE') onWheel('release');
  });
  window.addEventListener('blur', () => { down.clear(); onThrowUp(true); onWheel('cancel'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { down.clear(); onThrowUp(true); } });

  return {
    /** 畫面方向：{ x：右 +1、左 -1, y：上 +1、下 -1 } */
    axis() {
      if (!enabled()) { down.clear(); return { x: 0, y: 0 }; }
      let x = 0;
      let y = 0;
      for (const k of down) { x += KEYS[k][0]; y += KEYS[k][1]; }
      return { x: Math.sign(x), y: Math.sign(y) };
    },
  };
}
