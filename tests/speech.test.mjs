// 用 Node 跑：node tests/speech.test.mjs
// 語音朗讀選聲測試（world/speech.js）：台灣國語必須正確選中 zh-TW / cmn-Hant-TW，絕不誤播香港粵語。
import { pickVoiceFromList, isCantoneseVoice, createSpeaker } from '../world/speech.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

// 1. 粵語辨識
ok(isCantoneseVoice({ lang: 'zh-HK', name: 'Google 粵語（香港）' }), 'zh-HK 辨識為粵語');
ok(isCantoneseVoice({ lang: 'zh-Hant-HK', name: 'Cantonese (Hong Kong)' }), 'zh-Hant-HK 辨識為粵語');
ok(isCantoneseVoice({ lang: 'yue-Hant-HK', name: '粵語' }), 'yue-Hant-HK 辨識為粵語');
ok(isCantoneseVoice({ lang: 'zh_MO', name: 'Chinese (Macao)' }), 'zh_MO 辨識為粵語');
ok(isCantoneseVoice({ lang: 'zh', name: 'Sin-ji' }), 'Sin-ji 辨識為粵語');
ok(isCantoneseVoice({ lang: 'zh-HK', name: 'Microsoft Tracy' }), 'Microsoft Tracy 辨識為粵語');
ok(!isCantoneseVoice({ lang: 'zh-TW', name: 'Google 國語（臺灣）' }), 'zh-TW 不是粵語');
ok(!isCantoneseVoice({ lang: 'cmn-Hant-TW', name: 'Mandarin (Taiwan)' }), 'cmn-Hant-TW 不是粵語');

// 2. Android Chrome：zh-Hant-HK 排在 zh-TW / cmn-Hant-TW 前面時，必須選台灣國語
const androidVoices = [
  { lang: 'en-US', name: 'Google US English' },
  { lang: 'zh-Hant-HK', name: 'Google 粵語（香港）' },
  { lang: 'zh-HK', name: 'Cantonese' },
  { lang: 'cmn-Hant-TW', name: 'Google 國語（臺灣）' },
];
const v1 = pickVoiceFromList(androidVoices, 'zh-TW');
ok(v1 && v1.lang === 'cmn-Hant-TW', 'Android 清單有 zh-Hant-HK 與 cmn-Hant-TW 時選 cmn-Hant-TW');

// 3. Samsung / 底線格式 zh_HK 與 zh_TW
const samsungVoices = [
  { lang: 'zh_HK', name: 'Samsung Cantonese' },
  { lang: 'zh_TW', name: 'Samsung Chinese (Taiwan)' },
];
const v2 = pickVoiceFromList(samsungVoices, 'zh-TW');
ok(v2 && v2.lang === 'zh_TW', '底線格式 zh_TW 勝過 zh_HK');

// 4. Windows / Edge：HsiaoChen (zh-TW) vs HiuGaai (zh-HK) vs Xiaoxiao (zh-CN)
const winVoices = [
  { lang: 'zh-HK', name: 'Microsoft HiuGaai Online' },
  { lang: 'zh-CN', name: 'Microsoft Xiaoxiao Online' },
  { lang: 'zh-TW', name: 'Microsoft HsiaoChen Online' },
];
const v3 = pickVoiceFromList(winVoices, 'zh-TW');
ok(v3 && v3.lang === 'zh-TW' && v3.name.includes('HsiaoChen'), 'Windows 優先選 zh-TW HsiaoChen');

// 5. 沒有 zh-TW 但有 zh-HK 與 zh-CN 時，寧可退回華語 zh-CN 也絕不播粵語 zh-HK
const noTwVoices = [
  { lang: 'zh-HK', name: 'Google 粵語（香港）' },
  { lang: 'zh-CN', name: 'Google 普通话（中国大陆）' },
];
const v4 = pickVoiceFromList(noTwVoices, 'zh-TW');
ok(v4 && v4.lang === 'zh-CN', '缺 zh-TW 時選華語 zh-CN，不選粵語 zh-HK');

// 6. 只有粵語語音時回傳 null，絕不硬播粵語
const onlyCantonese = [
  { lang: 'en-US', name: 'English' },
  { lang: 'zh-HK', name: 'Google 粵語（香港）' },
  { lang: 'zh-Hant-HK', name: 'Cantonese' },
];
ok(pickVoiceFromList(onlyCantonese, 'zh-TW') === null, '只有粵語時不綁定粵語語音');

// 7. 英語選聲不受影響
const vEn = pickVoiceFromList(androidVoices, 'en-US');
ok(vEn && vEn.lang === 'en-US', '英語仍正確選到 en-US');

// 8. createSpeaker 整合測試（模擬 speechSynthesis）
const spoken = [];
const prevUtter = globalThis.SpeechSynthesisUtterance;
globalThis.SpeechSynthesisUtterance = class {
  constructor(t) { this.text = t; this.lang = ''; this.voice = null; this.rate = 1; }
};
try {
  const mockSynth = {
    getVoices: () => androidVoices,
    cancel() {},
    speak(u) { spoken.push(u); },
  };
  const sp = createSpeaker({ lang: 'en-US', rate: 0.9, slowRate: 0.6 }, mockSynth);
  ok(sp.canSpeak('zh-TW'), '有台灣國語時 canSpeak(zh-TW) 為 true');
  ok(sp.say('折返', { lang: 'zh-TW' }) === true, 'say 唸台灣國語回傳 true');
  ok(spoken.length === 1 && spoken[0].voice.lang === 'cmn-Hant-TW' && !isCantoneseVoice(spoken[0].voice), '實際送出台灣國語語音而非粵語');

  const cantoneseOnlySynth = { getVoices: () => onlyCantonese, cancel() {}, speak() {} };
  const sp2 = createSpeaker({ lang: 'en-US' }, cantoneseOnlySynth);
  ok(!sp2.canSpeak('zh-TW'), '只有粵語時 canSpeak(zh-TW) 為 false');
  ok(sp2.say('折返', { lang: 'zh-TW' }) === false, '只有粵語時不播粵語並回傳 false');
} finally {
  if (prevUtter === undefined) delete globalThis.SpeechSynthesisUtterance;
  else globalThis.SpeechSynthesisUtterance = prevUtter;
}

console.log(`speech: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
