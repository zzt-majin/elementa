// engine/weather.js
// 天氣和日夜（2026-12-22 家長 ok）。純計算，不碰畫面、不連網路。說明在 docs/天氣和日夜.md。
//   weatherRules   config/weather.json 讀成規則（少寫、亂寫都有預設值）
//   weatherUrl     要去哪裡問天氣；readWeather 把回答變成 { kind, windy, temp, days }
//   kindOf         天氣代碼（WMO）→ 7 種天氣；partOf 日出日落 → 清晨、白天、傍晚、夜晚
//   skyNow         現在島上該是什麼樣子（小孩可以把「真的天氣」「白天黑夜」各自關掉；讀不到就是白天晴天）
//   skyMood        時段 × 天氣 → 天空、光、霧、雨的數字（給 world/scene.js 的 setMood）
//   flashAt        打雷時柔柔亮一下（不會快速閃）
import { moodOf, mixMood, grey, shade } from './look.js';

export const KINDS = ['sunny', 'cloudy', 'overcast', 'fog', 'rain', 'storm', 'thunder'];
export const PARTS = ['dawn', 'day', 'dusk', 'night'];

const CODES = {
  cloudy: [2], overcast: [3], fog: [45, 48],
  rain: [51, 53, 55, 56, 57, 61, 66, 80, 71, 73, 75, 77, 85, 86], // 雪先當小雨
  storm: [63, 65, 67, 81, 82], thunder: [95, 96, 99],
};
const num = (v, d, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const MIN = 60000;

/** 天氣代碼 → 哪一種天氣；不認得的當晴天 */
export function kindOf(code) {
  for (const k of KINDS) if (CODES[k]?.includes(code)) return k;
  return 'sunny';
}

export function weatherRules(raw, day = null) {
  const c = raw || {};
  const cities = (Array.isArray(c.cities) ? c.cities : [])
    .filter((x) => x && /^[a-z0-9-]{1,30}$/.test(x.code) && x.name && Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180)
    .map((x) => ({ code: x.code, name: String(x.name), lat: x.lat, lon: x.lon }));
  const base = moodOf(day);
  const parts = {};
  for (const p of PARTS) parts[p] = p === 'day' ? base : moodOf({ ...day, ...(c.parts?.[p] || {}) });
  const kinds = {};
  for (const k of KINDS) {
    const m = c.kinds?.[k] || {};
    kinds[k] = {
      clouds: k === 'sunny' ? null : num(m.clouds, 0.7, 0, 1),
      grey: num(m.grey, 0, 0, 1),
      sky: num(m.sky, 1, 0.2, 1),
      sun: num(m.sun, 1, 0, 2),
      ambient: num(m.ambient, 1, 0, 2),
      exposure: num(m.exposure, 1, 0.3, 1.5),
      fogNear: num(m.fogNear, 1, 0.01, 1),
      fogFar: num(m.fogFar, 1, 0.05, 1),
      rain: num(m.rain, 0, 0, 1),
      wind: num(m.wind, 1, 0, 6),
    };
  }
  const f = c.flash || {};
  return {
    on: !!c.api && /^https:\/\//.test(c.api) && cities.length > 0,
    api: String(c.api || ''),
    timeZone: String(c.timeZone || 'Asia/Taipei'),
    refresh: num(c.refreshMinutes, 30, 5, 720) * MIN,
    retry: num(c.retryMinutes, 10, 1, 720) * MIN,
    keep: num(c.keepMinutes, 180, 0, 1440) * MIN,
    windyFrom: num(c.windyFrom, 39, 1, 300),
    windyWind: num(c.windyWind, 2.6, 1, 6),
    twilight: { before: num(c.twilight?.before, 30, 0, 120) * MIN, after: num(c.twilight?.after, 45, 0, 120) * MIN },
    fade: num(c.fadeSeconds, 4, 0, 60),
    cities,
    home: cities.find((x) => x.code === c.city) || cities[0] || null,
    parts, kinds,
    flash: { every: num(f.every, 14, 6, 120), up: num(f.up, 0.5, 0.3, 5), down: num(f.down, 1.4, 0.3, 10), power: num(f.power, 0.3, 0, 0.5) },
    rain: { drops: Math.round(num(c.rain?.drops, 1400, 0, 6000)), leaves: Math.round(num(c.rain?.leaves, 40, 0, 400)) },
  };
}

export const cityOf = (rules, code) => rules.cities.find((c) => c.code === code) || rules.home;

export function weatherUrl(rules, city) {
  const q = new URLSearchParams({
    latitude: String(city.lat), longitude: String(city.lon),
    current: 'weather_code,wind_speed_10m,temperature_2m', daily: 'sunrise,sunset',
    timezone: rules.timeZone, wind_speed_unit: 'kmh', forecast_days: '2',
  });
  return rules.api + '?' + q;
}

/** 「2026-12-22T06:36」（當地時間）→ 毫秒 */
function localMs(s, offsetSec) {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(String(s || ''));
  return m ? Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) - offsetSec * 1000 : NaN;
}

/** 天氣網站的回答 → { at, kind, windy, wind, temp, days: [{ rise, set }] }；看不懂就回傳 null */
export function readWeather(json, now, rules) {
  const c = json?.current;
  const off = Number(json?.utc_offset_seconds);
  if (!c || !Number.isFinite(c.weather_code) || !Number.isFinite(off)) return null;
  const rise = json.daily?.sunrise || [];
  const set = json.daily?.sunset || [];
  const days = rise.map((r, i) => ({ rise: localMs(r, off), set: localMs(set[i], off) })).filter((d) => d.rise < d.set);
  if (!days.length) return null;
  const wind = Number.isFinite(c.wind_speed_10m) ? c.wind_speed_10m : 0;
  return { at: now, kind: kindOf(c.weather_code), windy: wind >= rules.windyFrom, wind, temp: Number.isFinite(c.temperature_2m) ? Math.round(c.temperature_2m) : null, days };
}

/** 現在是清晨、白天、傍晚還是夜晚 */
export function partOf(now, days, { before = 30 * MIN, after = 45 * MIN } = {}) {
  for (const d of days || []) {
    if (now >= d.rise - before && now < d.rise + after) return 'dawn';
    if (now >= d.rise + after && now < d.set - after) return 'day';
    if (now >= d.set - after && now < d.set + before) return 'dusk';
  }
  return 'night';
}

/**
 * 現在島上的樣子：data 最近一次問到的天氣（沒有就 null）；real 跟著真的天氣、dayNight 跟著白天黑夜。
 * 資料太舊（超過 keep）也當作讀不到。回傳 { kind, part, windy, live, temp }，live = false 表示用的是「白天晴天」
 */
export function skyNow({ data, real = true, dayNight = true, now, rules }) {
  const fresh = !!data && now - data.at <= rules.keep && now >= data.at - 5 * MIN;
  return {
    kind: fresh && real ? data.kind : 'sunny',
    windy: !!(fresh && real && data.windy),
    part: fresh && dayNight ? partOf(now, data.days, rules.twilight) : 'day',
    live: fresh,
    temp: fresh ? data.temp : null,
  };
}

/** 時段 × 天氣（＋強風）→ 一份天空設定，多了 rain（雨多大）、wind（風多大）、thunder、windy */
export function skyMood(rules, { kind = 'sunny', part = 'day', windy = false } = {}) {
  const m = { ...(rules.parts[part] || rules.parts.day) };
  const k = rules.kinds[kind] || rules.kinds.sunny;
  for (const c of ['zenith', 'horizon', 'cloud', 'cloudShade', 'sun', 'ambientSky']) m[c] = shade(grey(m[c], k.grey), c === 'sun' || c === 'ambientSky' ? 1 : k.sky);
  if (k.grey > 0) { // 雲變多的時候頭頂也變淡，不會一塊藍一塊灰
    m.zenith = mixMood(m, { ...m, zenith: m.horizon }, k.grey * 0.55).zenith;
    m.cloud = mixMood(m, { ...m, cloud: m.horizon }, k.grey * 0.5).cloud;
  }
  if (k.clouds !== null) m.clouds = k.clouds;
  m.water *= k.sky;
  m.sunPower *= k.sun;
  m.ambientPower *= k.ambient;
  m.exposure *= k.exposure;
  m.fogNear *= k.fogNear;
  m.fogFar *= k.fogFar;
  const clear = 1 - k.grey;
  m.stars *= clear * clear;
  m.disc *= clear * clear;
  return { ...m, rain: k.rain, wind: windy ? Math.max(rules.windyWind, k.wind) : k.wind, thunder: kind === 'thunder', windy: !!windy };
}

/** 打雷：t 秒的時候要多亮幾成（0～power）。每 every 秒最多一次，慢慢亮、慢慢暗 */
export function flashAt(t, { every, up, down, power }) {
  const n = Math.floor(t / every);
  const start = ((n * 7919) % 97) / 97 * Math.max(0, every - up - down - 3); // 每次時間不一樣，兩次之間至少隔 3 秒
  const s = t - n * every - start;
  if (s <= 0 || s >= up + down) return 0;
  const k = s < up ? s / up : 1 - (s - up) / down;
  return power * k * k * (3 - 2 * k);
}
