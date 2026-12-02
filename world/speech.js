// world/speech.js
// 語音朗讀：用瀏覽器內建的 Web Speech API（speechSynthesis），免費、不用伺服器、沒有素材版權問題。
// 同時支援英語（en-US）與國語（zh-TW），依傳入的 lang 挑選最適合的本機語音。
// 參數在 config/speech.json：lang（預設 en-US）、rate（正常速度）、slowRate（慢速）。

export function createSpeaker(config = {}, synth = globalThis.speechSynthesis) {
  const defaultLang = config.lang || 'en-US';
  const rate = Number(config.rate) > 0 ? Number(config.rate) : 0.9;
  const slowRate = Number(config.slowRate) > 0 ? Number(config.slowRate) : 0.6;
  const voiceCache = new Map();
  let checked = false;

  function pickVoice(targetLang = defaultLang) {
    if (!synth || typeof synth.getVoices !== 'function') return null;
    const all = synth.getVoices() || [];
    const want = String(targetLang || defaultLang).toLowerCase().replace('_', '-');
    const prefix = want.split('-')[0];
    const matching = all.filter((v) => String(v.lang || '').toLowerCase().replace('_', '-').startsWith(prefix));
    const exact = matching.find((v) => String(v.lang || '').toLowerCase().replace('_', '-') === want)
      || (prefix === 'zh' ? matching.find((v) => /tw|hant/i.test(String(v.lang || ''))) : null)
      || matching[0]
      || null;
    if (all.length) checked = true;
    voiceCache.set(want, exact);
    return exact;
  }
  if (synth && typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', () => { voiceCache.clear(); pickVoice(defaultLang); });
  }
  pickVoice(defaultLang);

  return {
    /** 這台裝置能不能唸預設語言（或指定 lang） */
    get available() { return this.canSpeak(defaultLang); },
    canSpeak(targetLang = defaultLang) {
      const key = String(targetLang || defaultLang).toLowerCase().replace('_', '-');
      const v = voiceCache.get(key) ?? pickVoice(targetLang);
      return !!synth && (!!v || !checked);
    },
    /** 唸一段文字；slow：慢速；lang：可指定 'zh-TW' 或 'en-US'。回傳 false 表示這台裝置唸不出來 */
    say(text, { slow = false, lang = defaultLang } = {}) {
      if (!synth || !text || typeof SpeechSynthesisUtterance === 'undefined') return false;
      const target = lang || defaultLang;
      const key = String(target).toLowerCase().replace('_', '-');
      const v = voiceCache.get(key) ?? pickVoice(target);
      if (checked && !v) return false;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = v?.lang || target;
      if (v) u.voice = v;
      u.rate = slow ? slowRate : rate;
      synth.speak(u);
      return true;
    },
    stop() { try { synth?.cancel(); } catch { /* 沒有朗讀功能 */ } },
  };
}

/**
 * 一排喇叭按鈕：「🔊 聽」「🐢 慢慢聽」。唸不出來時換成一行說明。
 * labels：config/text.json 的 speech 區（listen、again、slow、none）。
 * again：聽寫題用「🔊 再聽一次」的字（第一次按完也會換成這個字）。
 * lang：可傳 'zh-TW' 唸國語，不傳就用預設英語。
 */
export function speakButtons(speaker, text, labels = {}, { again = false, lang } = {}) {
  const row = document.createElement('div');
  row.className = 'speak-row';
  const note = document.createElement('span');
  note.className = 'speak-none';
  note.setAttribute('aria-live', 'polite');
  const noneMsg = (lang && String(lang).startsWith('zh') && labels.noneZh) ? labels.noneZh : (labels.none || '');
  const make = (label, slow) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ghost small speak';
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation(); // 學習卡上按喇叭不要翻面
      const ok = speaker?.say(text, { slow, lang });
      if (!ok) { note.textContent = noneMsg; return; }
      if (!slow && labels.again) b.textContent = labels.again;
    });
    return b;
  };
  row.append(make(again ? labels.again || labels.listen : labels.listen, false), make(labels.slow, true), note);
  const can = speaker && (typeof speaker.canSpeak === 'function' ? speaker.canSpeak(lang) : speaker.available);
  if (speaker && !can) note.textContent = noneMsg;
  return row;
}
