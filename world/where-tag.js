// world/where-tag.js
// 「📍 數學島」小牌子和地圖上的「👸 我在這裡」（2026-12-27 家長 ok，手機、電腦都有）。規則 engine/where.js、文字 config/text.json 的 where。
// 只給人看，不能點；放在哪裡、避開飲料倒數和小天使按鈕寫在 world/world.css。
export function createWhereTag({ root, text = {} }) {
  const make = (cls) => { const e = document.createElement('p'); e.className = cls; e.hidden = true; root.append(e); return e; };
  const tag = make('where-tag');
  const pin = make('where-pin');
  pin.textContent = text.me || '';
  pin.setAttribute('aria-hidden', 'true');
  let shown = '';
  return {
    /** name：現在在哪裡（'' 就藏起來） */
    show(name) {
      if (name === shown) return;
      shown = name;
      tag.hidden = !name;
      tag.textContent = name ? (text.tag || '{name}').replace('{name}', () => name) : '';
    },
    /** 地圖上的牌子：at 是牌子尖端在畫面上的位置 { x, y }（px），null 就藏起來 */
    pin(at) {
      const on = !!at && !!text.me;
      if (pin.hidden === on) pin.hidden = !on;
      if (on) pin.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
    },
  };
}
