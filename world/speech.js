// world/speech.js
// 語音朗讀：用瀏覽器內建的 Web Speech API（speechSynthesis），免費、不用伺服器、沒有素材版權問題。
// 同時支援英語（en-US）與台灣國語（zh-TW），依傳入的 lang 挑選最適合的本機語音。
// 2026-12-03 修正：台灣國語明確排除粵語／港澳語音（zh-HK、zh-Hant-HK、yue），並支援 Android 常見的 cmn-Hant-TW。
// 參數在 config/speech.json：lang（預設 en-US）、rate（正常速度）、slowRate（慢速）。

const normLang = (lang) => String(lang || '').trim().toLowerCase().replace(/_/g, '-');

/** 判斷是不是粵語／香港／澳門語音（避免台灣國語誤播成粵語） */
export function isCantoneseVoice(v) {
  const lang = normLang(v?.lang);
  const name = String(v?.name || '').toLowerCase();
  if (/(^|-)hk($|-)|(^|-)mo($|-)|(^|-)yue($|-)/.test(lang)) return true;
  if (/cantonese|hong\s*kong|macau|macao|\byue\b|粵|粤|廣東|广东|香港|sin-?ji|hiugaai|hiumaan|wanlung|\btracy\b|\bdanny\b/.test(name)) return true;
  return false;
}

const isTaiwanName = (name) => /taiwan|臺灣|台灣|國語|国语|meijia|hsiaochen|hsiaoyu|yunjhe|zhiwei|hanhan|yating/i.test(String(name || ''));

/**
 * 從瀏覽器語音清單挑出最適合 targetLang 的聲音（純函式，方便 Node 測試）。
 * 台灣國語（zh-TW / zh）優先序：
 *   1. 台灣國語（zh-TW / zh-Hant-TW / cmn-Hant-TW / cmn-TW）
 *   2. 其他非港粵繁體中文（zh-Hant / cmn-Hant 或名稱明確標示台灣／國語）
 *   3. 其他華語（zh-CN / zh-SG / cmn / zh，仍嚴格排除粵語）
 */
export function pickVoiceFromList(allVoices = [], targetLang = 'en-US') {
  const all = Array.isArray(allVoices) ? allVoices : [];
  const want = normLang(targetLang || 'en-US');
  const prefix = want.split('-')[0];

  if (prefix === 'zh' || prefix === 'cmn') {
    // 若明確要台灣國語（或一般中文），嚴格排除粵語／香港／澳門語音
    const wantCantonese = /(^|-)hk($|-)|(^|-)mo($|-)|(^|-)yue($|-)/.test(want);
    const pool = all.filter((v) => {
      const l = normLang(v?.lang);
      if (!/^(zh|cmn)($|-)/.test(l)) return false;
      if (!wantCantonese && isCantoneseVoice(v)) return false;
      return true;
    });
    if (!pool.length) return null;

    const score = (v) => {
      const l = normLang(v?.lang);
      const name = String(v?.name || '');
      let s = 0;
      if (/^(zh|cmn)(-hant)?-tw($|-)/.test(l)) s = 300;
      else if (/^(zh|cmn)-hant($|-)/.test(l) || isTaiwanName(name)) s = 200;
      else if (/^(zh|cmn)(-hans)?-(cn|sg)($|-)/.test(l)) s = 100;
      else s = 50;
      if (isTaiwanName(name)) s += 20;
      if (v?.localService) s += 5;
      return s;
    };

    let best = pool[0];
    let bestScore = score(best);
    for (let i = 1; i < pool.length; i++) {
      const sc = score(pool[i]);
      if (sc > bestScore) { best = pool[i]; bestScore = sc; }
    }
    return best;
  }

  const matching = all.filter((v) => normLang(v?.lang).startsWith(prefix));
  return matching.find((v) => normLang(v?.lang) === want) || matching[0] || null;
}

export function createSpeaker(config = {}, synth = globalThis.speechSynthesis) {
  const defaultLang = config.lang || 'en-US';
  const rate = Number(config.rate) > 0 ? Number(config.rate) : 0.9;
  const slowRate = Number(config.slowRate) > 0 ? Number(config.slowRate) : 0.6;
  const voiceCache = new Map();
  let checked = false;

  function pickVoice(targetLang = defaultLang) {
    if (!synth || typeof synth.getVoices !== 'function') return null;
    const all = synth.getVoices() || [];
    const want = normLang(targetLang || defaultLang);
    const exact = pickVoiceFromList(all, want);
    if (all.length) {
      checked = true;
      voiceCache.set(want, exact);
    }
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
      const key = normLang(targetLang || defaultLang);
      const v = voiceCache.has(key) ? voiceCache.get(key) : pickVoice(targetLang);
      return !!synth && (!!v || !checked);
    },
    /** 唸一段文字；slow：慢速；lang：可指定 'zh-TW' 或 'en-US'。回傳 false 表示這台裝置唸不出來 */
    say(text, { slow = false, lang = defaultLang } = {}) {
      if (!synth || !text || typeof SpeechSynthesisUtterance === 'undefined') return false;
      const target = lang || defaultLang;
      const key = normLang(target);
      const v = voiceCache.has(key) ? voiceCache.get(key) : pickVoice(target);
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
