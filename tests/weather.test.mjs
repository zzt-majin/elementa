// 用 Node 跑：node tests/weather.test.mjs
// 天氣和日夜（2026-12-22）：天氣代碼、清晨白天傍晚夜晚、讀不到就白天晴天、兩個開關、28 種天空都看得清楚、打雷不會快速閃。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, PARTS, kindOf, weatherRules, cityOf, weatherUrl, readWeather, partOf, skyNow, skyMood, flashAt } from '../engine/weather.js';
import { moodOf, mixMood, grey, shade } from '../engine/look.js';

let n = 0;
const ok = (c, name) => { assert.ok(c, name); n++; };
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const raw = JSON.parse(read('config/weather.json'));
const world = JSON.parse(read('config/world.json'));
const T = JSON.parse(read('config/text.json')).weather;
const R = weatherRules(raw, world.look.day);

// 天氣代碼（WMO）：全部 28 個都有分到，不認得的是晴天
const want = { sunny: [0, 1], cloudy: [2], overcast: [3], fog: [45, 48], rain: [51, 53, 55, 56, 57, 61, 66, 80, 71, 73, 75, 77, 85, 86], storm: [63, 65, 67, 81, 82], thunder: [95, 96, 99] };
for (const [k, list] of Object.entries(want)) for (const c of list) ok(kindOf(c) === k, c + ' 是 ' + k);
ok(kindOf(12345) === 'sunny' && kindOf(undefined) === 'sunny', '不認得的當晴天');

// 設定
ok(R.on && R.cities.length === 22 && new Set(R.cities.map((c) => c.code)).size === 22, '22 個縣市，代號不重複');
ok(R.home.code === 'taipei' && cityOf(R, 'nowhere').code === 'taipei' && cityOf(R, 'penghu').name === '澎湖縣', '沒選就用臺北');
ok(R.cities.every((c) => c.lat > 21.8 && c.lat < 26.5 && c.lon > 118 && c.lon < 122.1), '位置都在臺灣');
ok(R.cities.every((c) => !c.name.includes('台')), '縣市用「臺」');
for (const p of Object.keys(raw.parts)) ok(PARTS.includes(p) && Object.keys(raw.parts[p]).every((k) => k in moodOf()), p + ' 的欄位都認得');
for (const k of KINDS) ok(raw.kinds[k] && Object.keys(raw.kinds[k]).every((x) => x in R.kinds[k]), k + ' 的欄位都認得');
const off = weatherRules({});
ok(!off.on && off.home === null && skyMood(off, {}).zenith === moodOf().zenith, '沒有設定檔：功能關掉，天空照舊');
ok(!weatherRules({ ...raw, api: 'http://x' }).on, '網址一定要 https');
for (const k of KINDS) ok(T.kinds[k] && T.icons[k], k + ' 有名字和圖示');
for (const p of PARTS) ok(T.parts[p], p + ' 有名字');

// 問天氣、讀回答
const u = new URL(weatherUrl(R, cityOf(R, 'tainan')));
ok(u.searchParams.get('latitude') === '22.99' && u.searchParams.get('current').includes('weather_code') && u.searchParams.get('timezone') === 'Asia/Taipei', '網址帶縣市位置和時區');
const tw = (s) => Date.parse(s + ':00+08:00');
const json = (code, wind = 10) => ({ utc_offset_seconds: 28800, current: { weather_code: code, wind_speed_10m: wind, temperature_2m: 17.6 }, daily: { sunrise: ['2026-12-22T06:34', '2026-12-23T06:35'], sunset: ['2026-12-22T17:09', '2026-12-23T17:10'] } });
const noon = tw('2026-12-22T12:00');
const D = readWeather(json(65, 45), noon, R);
ok(D.kind === 'storm' && D.windy && D.temp === 18 && D.days[0].rise === tw('2026-12-22T06:34'), '大雨、強風、溫度、日出時間都讀對');
ok(!readWeather(json(0, 38.9), noon, R).windy && readWeather(json(0, 39), noon, R).windy, '每小時 39 公里以上才算強風');
for (const bad of [null, {}, { current: {} }, { ...json(1), daily: {} }, { ...json(1), utc_offset_seconds: undefined }, { error: true }]) ok(readWeather(bad, noon, R) === null, '看不懂的回答：當作讀不到');

// 時段
const at = (s) => partOf(tw(s), D.days, R.twilight);
for (const [s, p] of [['2026-12-22T03:00', 'night'], ['2026-12-22T06:03', 'night'], ['2026-12-22T06:04', 'dawn'], ['2026-12-22T07:18', 'dawn'], ['2026-12-22T07:19', 'day'], ['2026-12-22T16:23', 'day'], ['2026-12-22T16:24', 'dusk'], ['2026-12-22T17:38', 'dusk'], ['2026-12-22T17:39', 'night'], ['2026-12-23T00:30', 'night'], ['2026-12-23T06:30', 'dawn']]) ok(at(s) === p, s + ' 是 ' + p);

// 開關和讀不到
const night = tw('2026-12-22T21:00');
const N = readWeather(json(95, 50), night, R);
const now = (o) => skyNow({ data: N, now: night, rules: R, ...o });
ok(now({}).kind === 'thunder' && now({}).part === 'night' && now({}).windy && now({}).live, '兩個都開：跟著外面');
ok(now({ real: false }).kind === 'sunny' && !now({ real: false }).windy && now({ real: false }).part === 'night', '關掉天氣：晴天，還是有晚上');
ok(now({ dayNight: false }).kind === 'thunder' && now({ dayNight: false }).part === 'day', '關掉日夜：白天，還是會下雨');
ok(now({ real: false, dayNight: false }).kind === 'sunny' && now({ real: false, dayNight: false }).part === 'day', '都關掉：白天晴天');
for (const d of [null, { ...N, at: night - R.keep - 1 }]) { const s = now({ data: d }); ok(s.kind === 'sunny' && s.part === 'day' && !s.windy && !s.live, '讀不到或太舊：白天晴天'); }
ok(now({ data: { ...N, at: night - R.keep + 1000 } }).live, '剛剛才讀到的還能用');

// 28 種天空
const lum = (h) => { const v = parseInt(h.slice(1), 16); return ((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11; };
ok(JSON.stringify({ ...moodOf(world.look.day), rain: 0, wind: 1, thunder: false, windy: false }) === JSON.stringify(skyMood(R, {})), '白天晴天和原本一模一樣');
for (const part of PARTS) for (const kind of KINDS) {
  const m = skyMood(R, { kind, part });
  ok(Object.values(m).every((v) => typeof v !== 'number' || Number.isFinite(v)) && /^#[0-9a-f]{6}$/.test(m.zenith + '') && m.sunAt[1] > 0, kind + part + ' 數字正常、太陽月亮在天上');
  ok(m.ambientPower * m.exposure >= 0.85, kind + part + ' 走路看得清楚');
  ok(m.fogFar * world.fog.far >= 50, kind + part + ' 至少看得到 50 公尺');
}
const sky = (kind, part) => skyMood(R, { kind, part });
ok(lum(sky('sunny', 'night').zenith) < lum(sky('sunny', 'day').zenith) * 0.4 && sky('sunny', 'night').moon === 1 && sky('sunny', 'night').lamps === 1, '晚上天空暗、有月亮、燈會亮');
ok(sky('storm', 'night').stars < 0.05 && sky('storm', 'day').rain > sky('rain', 'day').rain && sky('sunny', 'day').rain === 0, '下大雨看不到星星，雨比小雨大');
ok(skyMood(R, { windy: true }).wind === R.windyWind && sky('thunder', 'day').thunder && !sky('storm', 'day').thunder, '強風、打雷');

// 慢慢變
const A = sky('sunny', 'day'); const B = sky('storm', 'night');
ok(JSON.stringify(mixMood(A, B, 0).sunAt) === JSON.stringify(A.sunAt) && mixMood(A, B, 1).zenith === B.zenith && Math.abs(mixMood(A, B, 0.5).rain - 0.5) < 1e-9, '從這個天空慢慢變到那個天空');
ok(mixMood(A, B, 0.5).sunAt[1] > 0, '太陽換位置的時候不會跑到地底下');
ok(grey('#ff0000', 0) === '#ff0000' && shade('#808080', 0.5) === '#404040', '變灰、變暗');

// 打雷：最多多亮 5 成、慢慢亮慢慢暗、兩次之間至少 3 秒（不會快速閃）
{
  let last = 0; let step = 0; let peaks = []; let on = false; let end = -99; let gap = 99;
  for (let i = 0; i < 60 * 600; i++) {
    const v = flashAt(i / 60, R.flash);
    step = Math.max(step, Math.abs(v - last));
    if (v > 0 && !on) { on = true; gap = Math.min(gap, i / 60 - end); }
    if (v === 0 && on) { on = false; end = i / 60; peaks.push(end); }
    last = v;
  }
  ok(step < 0.03 && R.flash.power <= 0.5, '一格最多變 3%，不會突然閃');
  ok(gap >= 2.9 && peaks.length > 20 && peaks.length <= 600 / R.flash.every + 1, '兩次之間至少 3 秒');
  ok(weatherRules({ ...raw, flash: { every: 0.1, up: 0, power: 9 } }).flash.every >= 6, '設定寫錯也不會變成快速閃');
}

// 畫面
const html = read('index.html');
ok(html.includes('id="weather"'), '右上角有天氣按鈕');
ok(read('world/weather.js').includes("store.set('sky'") && !read('world/weather.js').includes('innerHTML'), '選擇只記在這台裝置，文字不用 innerHTML');
ok(raw.source.license === 'CC BY 4.0' && read('LICENSES.md').includes('Open-Meteo'), '有標示資料來源');
console.log('天氣和日夜：' + n + ' 項通過');
