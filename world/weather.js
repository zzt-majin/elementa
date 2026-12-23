// world/weather.js
// 天氣和日夜（2026-12-22 家長 ok）：去問真的天氣、記住小孩的選擇、右上角的按鈕和小卡片。
// 規則在 engine/weather.js、數字在 config/weather.json、文字在 config/text.json 的 weather。
// 選的縣市和開關只記在這台裝置（elementa.sky），不會上傳；問天氣只送縣市的大概位置。
import { KINDS, PARTS, cityOf, weatherUrl, readWeather, skyNow, skyMood, flashAt } from '../engine/weather.js';

const el = (tag, cls, content) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
};
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/**
 * rules：weatherRules(config)；view：createScene 的回傳；store：{ get, set }；button：右上角的按鈕；
 * dialog：calendar.dialog（小卡片借用日曆的）；flash(t)：畫面下面的提示；source：資料來源 { name, url, license }
 * ready()：現在可以跳提示嗎（小視窗開著的時候先不跳）
 * 回傳 { step(now) 每一格叫一次, open() 打開小卡片, state(), force(樣子) 檢查用 }
 */
export function createWeather({ rules, view, store, button, dialog, text = {}, flash = () => {}, source = {}, lamps = [], ready = () => true, fetcher = (u, o) => fetch(u, o) }) {
  if (!rules.on) return { step() {}, open() {}, state: () => null, force() {} };
  const T = text;
  const calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let pick = { city: '', real: true, day: true };
  try { pick = { ...pick, ...JSON.parse(store.get('sky') || '{}') }; } catch { /* 亂掉就用預設 */ }
  const save = () => store.set('sky', JSON.stringify(pick));
  const city = () => cityOf(rules, pick.city);
  let data = null;
  let askAt = 0; // 下一次什麼時候問
  let asking = 0; // 第幾次問（換縣市後，前一個縣市晚回來的答案不要用）
  let failed = false;
  let told = false; // 讀不到的提示只跳一次
  let checkAt = 0;
  let sig = '';
  let forced = null;
  let started = false;
  let redraw = null; // 小卡片打開時重畫

  view.setWeather({ rain: rules.rain, lamps, flash: calm ? null : (t) => flashAt(t, rules.flash) });

  const wanted = () => pick.real || pick.day;
  const now = () => forced || skyNow({ data, real: !!pick.real, dayNight: !!pick.day, now: Date.now(), rules });

  async function ask() {
    const me = ++asking;
    askAt = Date.now() + rules.retry;
    let got = null;
    try {
      const stop = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined;
      const res = await fetcher(weatherUrl(rules, city()), { signal: stop, referrerPolicy: 'no-referrer' });
      if (res.ok) got = readWeather(await res.json(), Date.now(), rules);
    } catch { /* 沒有網路：等一下再問 */ }
    if (me !== asking) return;
    failed = !got;
    if (got) { data = got; told = false; askAt = Date.now() + rules.refresh; }
    apply();
  }

  /** 天空跟現在的樣子不一樣才換 */
  function apply(fast = false) {
    const s = now();
    const next = [s.kind, s.part, s.windy].join('|');
    if (next !== sig) {
      sig = next;
      view.setMood(skyMood(rules, s), fast || !started ? 0 : rules.fade);
      started = true;
    }
    showButton(s);
    redraw?.();
  }

  const iconOf = (s) => (s.part === 'night' && ['sunny', 'cloudy'].includes(s.kind) ? T.nightIcon : T.icons?.[s.kind]) || '';
  function showButton(s) {
    if (!button) return;
    const on = wanted();
    button.replaceChildren(el('span', 'wx-icon', (on ? iconOf(s) : T.offIcon) || ''), el('span', '', T.button || ''));
    button.setAttribute('aria-label', T.buttonLabel || T.button || '');
    button.title = T.buttonLabel || '';
    button.classList.toggle('off', !on);
  }

  function lineOf(s) {
    if (!wanted()) return T.lineOff;
    if (!s.live) return failed ? T.lineFailed : T.lineWait;
    const real = readNow();
    const parts = [T.kinds?.[real.kind], real.windy ? T.windy : '', T.parts?.[real.part]].filter(Boolean).join(T.join || '、');
    return fill(real.temp === null ? T.lineNoTemp : T.line, { city: city().name, what: parts, temp: real.temp });
  }
  /** 小卡片寫的是真正的天氣（關掉其中一個開關也看得到） */
  const readNow = () => forced || skyNow({ data, now: Date.now(), rules });

  function sw(label, note, on, onClick) {
    const b = el('button', 'wx-switch' + (on ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(on));
    const words = el('span', 'wx-words');
    words.append(el('b', '', label), el('small', '', note));
    b.append(words, el('span', 'wx-state', on ? T.on : T.off));
    b.addEventListener('click', onClick);
    return b;
  }

  function open() {
    if (!dialog) return;
    const box = el('div', 'wx-box');
    const draw = () => {
      const s = now();
      const at = [...box.querySelectorAll('.wx-switch')].indexOf(document.activeElement);
      const big = el('p', 'wx-now');
      big.append(el('span', 'wx-big', (wanted() ? iconOf(readNow()) : T.offIcon) || ''), el('span', '', lineOf(s)));
      const flip = (k) => () => {
        pick[k] = !pick[k];
        save();
        if (wanted() && !readNow().live && Date.now() >= askAt - rules.retry + 3000) askAt = 0;
        apply(true);
        checkAt = 0;
      };
      const row = el('label', 'wx-city');
      const sel = el('select');
      for (const c of rules.cities) { const o = el('option', '', c.name); o.value = c.code; sel.append(o); }
      sel.value = city().code;
      sel.addEventListener('change', () => { pick.city = sel.value; save(); data = null; failed = false; told = false; if (wanted()) ask(); draw(); });
      row.append(el('span', '', T.city || ''), sel);
      const from = el('p', 'wx-from', T.source || '');
      if (/^https:\/\//.test(source.url || '')) {
        const a = el('a', '', source.name || '');
        a.href = source.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        from.append(a, source.license ? '（' + source.license + '）' : '');
      }
      box.replaceChildren(big,
        sw(T.realTitle || '', T.realNote || '', !!pick.real, flip('real')),
        sw(T.dayTitle || '', T.dayNote || '', !!pick.day, flip('day')),
        row, from);
      if (at >= 0) box.querySelectorAll('.wx-switch')[at]?.focus({ preventScroll: true });
    };
    draw();
    let last = '';
    // 選縣市的清單打開時不要重畫，不然清單會自己關掉
    redraw = () => { const n = JSON.stringify([now(), readNow(), pick, failed]); if (n !== last && document.activeElement?.tagName !== 'SELECT') { last = n; draw(); } else if (n !== last) { last = n; const t = box.querySelector('.wx-now span:last-child'); if (t) t.textContent = lineOf(now()); const i = box.querySelector('.wx-big'); if (i) i.textContent = (wanted() ? iconOf(readNow()) : T.offIcon) || ''; } };
    dialog([el('h2', '', T.title || ''), box], T.title || '', { cls: 'wx', closeLabel: T.close, onClose: () => { redraw = null; } });
  }
  if (button) { button.hidden = false; button.onclick = open; }
  showButton(now());

  return {
    /** 每一格叫一次：兩秒看一次要不要問天氣、時段有沒有變 */
    step() {
      const t = Date.now();
      if (t < checkAt) return;
      checkAt = t + 2000;
      if (wanted() && !forced && t >= askAt) ask();
      apply();
      if (failed && !told && wanted() && !now().live && ready()) { told = true; flash(T.failed || ''); }
    },
    open,
    state: () => ({ ...now(), pick: { ...pick }, city: city().code, failed }),
    force(s) { forced = s && KINDS.includes(s.kind) && PARTS.includes(s.part) ? { windy: false, temp: null, live: true, ...s } : null; apply(true); },
  };
}
