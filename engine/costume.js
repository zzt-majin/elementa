// engine/costume.js
// 聖誕老人禮物裡的特殊服裝（2026-12-24 家長決定）。純計算，不碰 DOM、不碰 three.js。
// 有哪幾套寫在 config/salon.json 的 costumes，3D 在 avatar/costumes.js，說明在 docs/聖誕老人.md、docs/造型室.md。
//   開到：禮物的紀錄（engine/santa.js，key 'xmas-…'）歐巴幣和寶石都是 0，就是一套服裝。
//         第幾次開到的是哪一套，照小孩排好的順序拿，所以不會重複；別台裝置算出來也一樣。
//         後來才加的服裝在 config 寫 from（從什麼時候開始）：那個時間以後第一次開到服裝就是它，已經開到的不會變。
//   穿上、脫下：建設本 kind 'look'、key 'cos-<時間>-<第幾套，0 是脫下>'，coins 0、gems 空的（不用資源）。
//   特殊服裝穿在平常造型的外面，平常的造型（'sty-'）照舊留著，脫下來就變回原本的樣子。
//   穿著特殊服裝時，在造型室花資源換了「衣服」，就算脫下特殊服裝（只換臉和頭髮不會）。
import { effectiveBuilds } from './build.js';
import { isGiftKey, seeded } from './santa.js';
import { CLOTH_CATEGORIES, defaultStyle, decodeStyleKey, isSalonBuild } from './salon.js';

const KEY = /^cos-([0-9a-z]+)-(\d{1,2})$/;

/** config/salon.json 的 costumes：[{ id: 1, name, style, … }]，id 是 1～99、不能重複 */
export function costumeList(raw) {
  const ids = new Set();
  return (Array.isArray(raw?.costumes) ? raw.costumes : []).filter((c) => {
    const ok = c && Number.isInteger(c.id) && c.id >= 1 && c.id <= 99 && typeof c.name === 'string' && c.name.trim() && !ids.has(c.id);
    if (ok) ids.add(c.id);
    return ok;
  });
}

/** 後來才加的服裝（有 from）從什麼時候開始可以開到；一開始就有的是 0 */
const startOf = (c) => Date.parse(c.from) || 0;
/** 現在開得到的服裝：from 還沒到的先不算、也先不給看（2026-12-27） */
export const startedCostumes = (list, now = Date.now()) => list.filter((c) => startOf(c) <= now);

/**
 * 一開始就有的服裝，這個小孩會照什麼順序開到（每個小孩不一樣，每次算都一樣）：回傳 id 的陣列。
 * 後來才加的（有 from）不排進來，不然順序會全部打亂，已經開到的會變成別套（2026-12-25）。
 */
export function costumeOrder(kid, list) {
  const rand = seeded('costume|' + kid);
  const out = list.filter((c) => !startOf(c)).map((c) => c.id);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(rand() * (i + 1))); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** 這筆紀錄是不是「開到服裝」的禮物 */
export const isCostumeGift = (b) => b?.kind === 'place' && isGiftKey(b.key) && !(b.coins > 0) && !Object.values(b.gems || {}).some((n) => n > 0);

/** 已經有哪幾套（照開到的先後） */
export function ownedCostumes(builds, kid, list) {
  const old = costumeOrder(kid, list);
  const added = list.filter(startOf).sort((a, b) => startOf(b) - startOf(a));
  const out = [];
  // from 以後第一次開到的，就是後來才加的那一套（好幾套都還沒有的話，最新的先）；其他的照原本的順序
  for (const b of effectiveBuilds(builds).filter(isCostumeGift).sort((a, z) => a.at - z.at)) {
    const k = added.findIndex((c) => startOf(c) <= b.at);
    if (k >= 0) out.push(added.splice(k, 1)[0].id);
    else if (old.length) out.push(old.shift());
  }
  return out;
}

/** 現在穿著哪一套特殊服裝（0 = 沒有）。owned 是 ownedCostumes 的結果 */
export function wornCostume(builds, owned, salon) {
  let on = 0;
  let clothes = null;
  const sig = (s) => CLOTH_CATEGORIES.map((k) => s[k]).join('.');
  for (const b of effectiveBuilds(builds)) {
    if (b.kind !== 'look') continue;
    const m = KEY.exec(b.key);
    if (m) { on = Number(m[2]); continue; }
    if (!isSalonBuild(b)) continue;
    const s = decodeStyleKey(b.key, salon);
    if (!s) continue;
    if (clothes === null) clothes = sig(defaultStyle(salon));
    if (sig(s) !== clothes) on = 0;
    clothes = sig(s);
  }
  return owned.includes(on) ? on : 0;
}

/** 穿上（id）或脫下（0）的一筆紀錄：不用歐巴幣、不用寶石 */
export function costumeRecord({ id, at = Date.now(), costume = 0, existing = [] }) {
  const used = new Set((existing || []).map((b) => b?.key));
  let t = Math.max(1, Math.floor(at));
  let key = '';
  do { key = 'cos-' + t.toString(36) + '-' + costume; t += 1; } while (used.has(key));
  return KEY.test(key) ? { id, at, kind: 'look', key, coins: 0, gems: {} } : null;
}
