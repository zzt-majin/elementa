// world/zhuyin.js
// 國語島專用畫面小工具（2026-12-02）：
//   1. 只在進入國語島學習卡、測驗或搶答賽時才載入 Bpmf Huninn（注音粉圓，SIL OFL 1.1）。
//   2. 安全把「字[ㄓㄨㄥˋ]」轉成 <ruby> 節點（全部用 textContent，不當 HTML）。
//   3. 螢幕注音小鍵盤（聲母／介音／韻母／聲調）與常用中文標點快捷鍵。
import {
  parseRuby, applyZhuyinKey,
  ZHUYIN_INITIALS, ZHUYIN_MEDIALS, ZHUYIN_FINALS, ZHUYIN_TONES, ZH_PUNCT_KEYS,
} from '../engine/chinese.js';

let fontLoaded = false;

/** 只在國語島需要顯示注音時動態載入 Bpmf Huninn（注音粉圓，SIL OFL 1.1） */
export function ensureZhuyinFont() {
  if (fontLoaded || typeof document === 'undefined' || !document.head) return;
  fontLoaded = true;
  if (document.getElementById('bpmf-huninn-font')) return;
  const link = document.createElement('link');
  link.id = 'bpmf-huninn-font';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Bpmf+Huninn&display=swap';
  document.head.append(link);
}

/** 安全將含「字[ㄓㄨㄥˋ]」的文字放進容器（完全用 textContent，支援多行） */
export function appendRubyText(el, text) {
  el.replaceChildren();
  const parts = parseRuby(text);
  for (const p of parts) {
    if (p.rt) {
      const ruby = document.createElement('ruby');
      ruby.textContent = p.text;
      const rt = document.createElement('rt');
      rt.textContent = p.rt;
      ruby.append(rt);
      el.append(ruby);
    } else if (p.text) {
      el.append(document.createTextNode(p.text));
    }
  }
  return el;
}

/** 建立觸控友善的螢幕注音小鍵盤（平板、手機、電腦都能點） */
export function buildZhuyinKeypad({ getValue, setValue, labels = {} }) {
  const wrap = document.createElement('div');
  wrap.className = 'zy-pad';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', labels.padLabel || '螢幕注音鍵盤');

  const press = (key) => {
    const next = applyZhuyinKey(getValue(), key);
    setValue(next);
  };

  const makeRow = (cls, items) => {
    const row = document.createElement('div');
    row.className = 'zy-row ' + cls;
    for (const item of items) {
      const text = typeof item === 'string' ? item : item.label;
      const val = typeof item === 'string' ? item : item.mark;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'zy-key' + (typeof item === 'object' ? ' zy-tone' : '');
      b.textContent = text;
      b.addEventListener('click', () => press(val));
      row.append(b);
    }
    return row;
  };

  wrap.append(
    makeRow('zy-initials', ZHUYIN_INITIALS),
    makeRow('zy-medials', [...ZHUYIN_MEDIALS, ...ZHUYIN_FINALS]),
  );

  const toneRow = makeRow('zy-tones', ZHUYIN_TONES);
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'zy-key zy-act';
  back.textContent = labels.back || '⌫ 退格';
  back.addEventListener('click', () => press('BACK'));
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'zy-key zy-act';
  clear.textContent = labels.clear || '清空';
  clear.addEventListener('click', () => press('CLEAR'));
  toneRow.append(back, clear);
  wrap.append(toneRow);

  return wrap;
}

/** 常用中文標點快捷鍵列（方便平板造句一鍵補標點） */
export function buildPunctBar({ onPick, label = '常用標點：' }) {
  const row = document.createElement('div');
  row.className = 'zh-punct-bar';
  const span = document.createElement('span');
  span.className = 'muted';
  span.textContent = label;
  row.append(span);
  for (const ch of ZH_PUNCT_KEYS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'zh-punct-key';
    b.textContent = ch;
    b.addEventListener('click', () => onPick(ch));
    row.append(b);
  }
  return row;
}
