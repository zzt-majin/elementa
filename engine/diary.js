// engine/diary.js
// 日記：小孩完成里程碑的那一天記一筆。現在的里程碑是「蓋好第幾座橋」「蓋好公路」「買了寵物」「累計登入 50、100…天」「打開寶箱拿到裝備」「贏了女神的猜拳拿到銀飛盤、金飛盤」「三樣工具都拿到、可以用魔杖蓋建築」「用魔杖蓋了盪鞦韆（溜滑梯、溜索）」「第一次玩盪鞦韆（溜滑梯、溜索）」，直接從建設本算出來
// （哪一天蓋了第幾座），所以不用另外存：建設本已經會存到試算表，換裝置也看得到。
// 之後別的里程碑（例如打倒魔王）也在這裡加一種。純計算，不碰畫面。
import { effectiveBuilds } from './build.js';
import { localDate } from './lunar.js';
import { loginSummary } from './login.js';
import { wandReadyAt } from './harvest.js';
import { parseCraft, layoutOf } from './craft.js';
import { firstPlayType } from './playground.js';
import { rideOrder } from './rides.js';
import { isFirstRide } from './skateboard.js';
import { isFirstSea } from './sea-life.js';
import { diveFirsts, FIRST_DIVE_KEY, DIVE_CODE } from './diving.js';

const NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 1 → 一、12 → 十二 */
export function nthZh(n) {
  if (n <= 10) return NUM[n] || String(n);
  if (n < 20) return '十' + NUM[n - 10];
  if (n < 100) return NUM[Math.floor(n / 10)] + '十' + (n % 10 ? NUM[n % 10] : '');
  return String(n);
}

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/**
 * builds：這個小孩的建設紀錄；plan：bridgePlan()（找兩頭的島）；names：島代號 → 島名；
 * text：config/text.json 的 calendar（bridgeTitle、bridgeBody、bridgeDiary）。
 * crafts：魔杖蓋的建築代號 → 名字（swing → 盪鞦韆），craft 開頭的文字是蓋建築的；
 * other：公路通到誰的群島（姐妹的稱呼）；breeds：寵物種類代號 → 名字（臺灣土狗），pet 開頭的文字是買寵物的；items：裝備代號 → 名字（飛盤），item 開頭的文字是打開寶箱的。
 * 回傳 [{ id, day: '2026-11-27', title, body, line }]，照時間排好
 */
export function milestones({ builds = [], plan = [], names = {}, text = {}, timeZone = 'Asia/Taipei', other = '', breeds = {}, login = null, items = {}, crafts = {}, prizes = [], homes = {}, rides = [] }) {
  const out = [];
  const zipOrder = rideOrder(layoutOf(effectiveBuilds(builds)).ziplines); // 橋旁邊的設施是第幾座（2026-12-23）
  // 累計登入 50、100、200…天（login 是 engine/login.js 的 loginRules()；沒給就不算）
  if (login) {
    for (const m of loginSummary({ builds, rules: login, timeZone }).milestones) {
      const vals = { m: m.m, d: m.d, n: m.days, coins: m.coins };
      out.push({ id: m.id, day: m.day, at: m.at, art: 'login', title: fill(text.loginTitle, vals), body: fill(text.loginBody, vals), line: fill(text.loginDiary, vals) });
    }
  }
  let n = 0;
  const dayOf = (d) => d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0');
  const firstBox = diveFirsts(builds).box; // 潛水衣（2026-12-17）：只有第一次在海上開寶箱寫日記
  for (const b of effectiveBuilds(builds)) {
    // 收服、放回大海的海洋寵物（pet-sea-…、pet-seaoff-…）：日記在 world/main.js 的 seaMilestones 另外寫
    if (b.kind === 'pet' && /^pet-sea(off)?-/.test(b.key)) continue;
    if (b.kind === 'pet') {
      // 買了寵物：「11/28 買了臺灣土狗小黃！」；送的（key 結尾 -gift）：「11/28 收到禮物臺灣土狗小黃！」
      const d = localDate(b.at, timeZone);
      const gift = b.key.endsWith('-gift');
      const code = b.key.replace(/^pet-/, '').replace(/-gift$/, '').replace(/-\d+$/, ''); // 同一種第二隻：pet-husky-2
      const vals = { m: d.month, d: d.day, breed: breeds[code] || '', name: b.name || '' };
      const line = gift ? (text.giftDiary || text.petDiary) : text.petDiary;
      out.push({ id: b.key, day: dayOf(d), at: b.at, title: fill(text.petTitle, vals), body: fill(text.petBody, vals), line: fill(line, vals) });
      continue;
    }
    // 解鎖遊戲世界（2026-12-03）：記進日記與祝賀；每日門票（gw-day-*）不寫日記
    if (b.kind === 'item' && b.key === 'gw-unlock') {
      if (text.gameWorldTitle) {
        const d = localDate(b.at, timeZone);
        const vals = { m: d.month, d: d.day };
        out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'gameworld', title: fill(text.gameWorldTitle, vals), body: fill(text.gameWorldBody, vals), line: fill(text.gameWorldDiary, vals) });
      }
      continue;
    }
    // 期末考複習解鎖小木屋和家具（2026-12-16，engine/home.js）：「12/20 期末考複習得很認真，解鎖了小木屋！」；homes：代號 → 名字
    if (b.kind === 'item' && b.key.startsWith('home-unlock-')) {
      const name = homes[b.key.slice('home-unlock-'.length)];
      if (text.homeTitle && name) {
        const d = localDate(b.at, timeZone);
        const vals = { m: d.month, d: d.day, name };
        out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'craft', title: fill(text.homeTitle, vals), body: fill(text.homeBody, vals), line: fill(text.homeDiary, vals) });
      }
      continue;
    }
    // 增加寵物額度、改顏色、商店買的裝備（寵物鈴鐺）、遊戲世界每日門票不寫日記
    if (b.kind === 'slot' || b.kind === 'look' || (b.kind === 'item' && b.coins > 0)) continue;
    // 期末考熟練度到 50% 領到潛水衣（2026-12-17）
    if (b.kind === 'item' && b.key === 'item-' + DIVE_CODE && text.diveClaimTitle) {
      const d = localDate(b.at, timeZone);
      const vals = { m: d.month, d: d.day };
      out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'chest', title: fill(text.diveClaimTitle, vals), body: fill(text.diveClaimBody, vals), line: fill(text.diveClaimDiary, vals) });
      continue;
    }
    if (b.kind === 'item') {
      // 打開寶箱拿到裝備：「11/28 打開寶箱，拿到飛盤！」（items：裝備代號 → 名字）
      const d = localDate(b.at, timeZone);
      const code = b.key.replace(/^item-/, '');
      const vals = { m: d.month, d: d.day, item: items[code] || '' };
      // 贏了女神的猜拳拿到的飛盤（2026-12-05）：prizes 是獎品的代號（config/toys.json 的 rps.prizes）
      if (prizes.includes(code) && text.prizeTitle) {
        out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'chest', title: fill(text.prizeTitle, vals), body: fill(text.prizeBody, vals), line: fill(text.prizeDiary, vals) });
        continue;
      }
      out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'chest', title: fill(text.itemTitle, vals), body: fill(text.itemBody, vals), line: fill(text.itemDiary, vals) });
      continue;
    }
    if (b.kind === 'craft') {
      // 用魔杖蓋的建築（2026-11-29）：「11/29 用魔杖蓋了盪鞦韆！」；調整位置（place）不寫日記
      const c = parseCraft(b);
      if (!c || !text.craftTitle) continue;
      const d = localDate(b.at, timeZone);
      const p = c.type === 'zipline' ? plan.find((x) => x.key === c.bridge) || {} : {};
      const ride = c.type === 'zipline' ? rides[zipOrder.get(c.bridge)] : null; // 第 2 座以後是觀光纜車…（2026-12-23）
      const vals = { m: d.month, d: d.day, name: ride?.name || crafts[c.type] || '', island: names[c.island] || '', from: names[p.from] || '', to: names[p.to] || '' };
      const body = c.type === 'zipline' && text.zipBody ? text.zipBody : c.type === 'cabin' && text.cabinBody ? text.cabinBody : text.craftBody; // 小木屋不花材料（2026-12-16）
      out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'craft', title: fill(text.craftTitle, vals), body: fill(body, vals), line: fill(text.craftDiary, vals) });
      continue;
    }
    if (b.kind === 'place') {
      // 第一次潛水、第一次在海上開寶箱（2026-12-17）；用掉氧氣、其他寶箱不寫日記
      if (b.key === FIRST_DIVE_KEY || (firstBox && b.id === firstBox.id)) {
        const box = b.key !== FIRST_DIVE_KEY;
        if (!text[box ? 'diveBoxTitle' : 'diveTitle']) continue;
        const d = localDate(b.at, timeZone);
        const vals = { m: d.month, d: d.day };
        const k = box ? 'diveBox' : 'dive';
        out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'craft', title: fill(text[k + 'Title'], vals), body: fill(text[k + 'Body'], vals), line: fill(text[k + 'Diary'], vals) });
        continue;
      }
      if (b.key.startsWith('dive-')) continue;
      // 第一次看到鯨魚、海豚（2027-01-01）：「1/1 第一次看到鯨魚！」
      const seen = isFirstSea(b);
      if (seen) {
        if (!text[seen + 'Title']) continue;
        const d = localDate(b.at, timeZone);
        const vals = { m: d.month, d: d.day };
        out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'craft', title: fill(text[seen + 'Title'], vals), body: fill(text[seen + 'Body'], vals), line: fill(text[seen + 'Diary'], vals) });
        continue;
      }
      // 第一次溜滑板（2026-12-13）：「12/13 第一次溜滑板！」
      if (isFirstRide(b)) {
        if (!text.skateTitle) continue;
        const d = localDate(b.at, timeZone);
        const vals = { m: d.month, d: d.day };
        out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'craft', title: fill(text.skateTitle, vals), body: fill(text.skateBody, vals), line: fill(text.skateDiary, vals) });
        continue;
      }
      // 第一次玩盪鞦韆（溜滑梯、溜索）（2026-11-29 第 3 段）：「11/29 第一次玩盪鞦韆！」；調整位置、最高紀錄不寫日記
      const type = firstPlayType(b);
      if (!type || !text.playTitle) continue;
      const d = localDate(b.at, timeZone);
      const vals = { m: d.month, d: d.day, name: crafts[type] || rides.find((r) => r.code === type)?.name || '' };
      out.push({ id: b.key, day: dayOf(d), at: b.at, art: 'craft', title: fill(text.playTitle, vals), body: fill(text.playBody, vals), line: fill(text.playDiary, vals) });
      continue;
    }
    if (b.kind === 'road') {
      // 公路（連到姐妹的群島）：other 是對方的稱呼
      const d = localDate(b.at, timeZone);
      const vals = { m: d.month, d: d.day, other };
      out.push({
        id: 'road',
        at: b.at,
        day: d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0'),
        title: fill(text.roadTitle, vals),
        body: fill(text.roadBody, vals),
        line: fill(text.roadDiary, vals),
      });
      continue;
    }
    if (b.kind !== 'bridge') continue;
    n += 1;
    const d = localDate(b.at, timeZone);
    const p = plan.find((x) => x.key === b.key) || {};
    const vals = { nth: nthZh(n), m: d.month, d: d.day, from: names[p.from] || '', to: names[p.to] || '' };
    out.push({
      id: 'bridge-' + n,
      at: b.at,
      day: d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0'),
      title: fill(text.bridgeTitle, vals),
      body: fill(text.bridgeBody, vals),
      line: fill(text.bridgeDiary, vals),
    });
  }
  // 斧頭、鏟子、魔杖都拿到（2026-11-29）：「你現在可以用魔杖蓋建築了！」
  const wand = wandReadyAt(effectiveBuilds(builds));
  if (wand && text.wandTitle) {
    const d = localDate(wand.at, timeZone);
    const vals = { m: d.month, d: d.day };
    out.push({ id: 'wand-ready', day: dayOf(d), at: wand.at + 1, art: 'chest', title: fill(text.wandTitle, vals), body: fill(text.wandBody, vals), line: fill(text.wandDiary, vals) });
  }
  return out.sort((a, b) => a.at - b.at);
}
