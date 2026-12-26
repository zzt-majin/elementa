// engine/news.js
// 版本更新公告。純計算，不碰畫面、不含小孩名字。
//
// 公告寫在 content/updates.md（家長可以自己改）：每一版「## 2026-11-30 標題」開頭，下面每一行「- 」是一項。
// 最上面那一版是「最近一版」。小孩登入時：有新版就跳，每天第一次跳一次，最多連跳 showDays 天（config/updates.json）；
// 之後不再自己跳，想看再從日曆的「更新公告」打開（歷史清單）。
// 跳過哪幾天記在這台裝置（localStorage），不送到試算表。

// 活動的公告可以在標題下面寫一行「到期：2026-12-25」：那天過了就不再自己跳，歷史清單還是看得到（2026-12-26）。

export const NEWS_DEFAULTS = { file: 'content/updates.md', showDays: 3, historyMax: 10 };

/** 把 config/updates.json 讀成規則；數字不合理就用預設 */
export function newsRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const D = NEWS_DEFAULTS;
  const n = (v, min, max, d) => (v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : d);
  const file = typeof r.file === 'string' && /^[\w./-]+\.md$/.test(r.file) && !r.file.includes('..') ? r.file : D.file;
  return { file, showDays: n(r.showDays, 0, 365, D.showDays), historyMax: n(r.historyMax, 1, 500, D.historyMax) };
}

const MAX_ITEMS = 30;
const MAX_LEN = 300;
const clip = (s) => String(s).trim().slice(0, MAX_LEN);

/**
 * 讀 updates.md：回傳 [{ id, date: '2026-11-30', m, d, title, items: [{ head, text }] }]（照檔案的順序，最新的在最前面）。
 * id 是「## 」後面整行（同一天兩版標題不同就不會撞）。「：」前面（最多 12 個字）當作粗體的 head；「**」會拿掉。
 * HTML 註解 <!-- --> 和不是「## 日期」開頭的段落都略過。
 */
export function parseUpdates(src) {
  const text = String(src || '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '');
  const list = [];
  let cur = null;
  const seen = new Set();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const h = /^##\s+(\d{4})-(\d{1,2})-(\d{1,2})\s*(.*)$/.exec(line);
    if (h) {
      const date = h[1] + '-' + h[2].padStart(2, '0') + '-' + h[3].padStart(2, '0');
      const id = clip(date + ' ' + h[4]).trim();
      if (seen.has(id)) { cur = null; continue; }
      seen.add(id);
      cur = { id, date, m: Number(h[2]), d: Number(h[3]), title: clip(h[4]) || date, items: [] };
      list.push(cur);
      continue;
    }
    if (/^#{1,2}\s/.test(line)) { cur = null; continue; }
    if (!cur) continue;
    const end = /^到期：\s*(\d{4}-\d{2}-\d{2})$/.exec(line);
    if (end) { cur.until = end[1]; continue; }
    const it = /^[-*]\s+(.+)$/.exec(line);
    if (it && cur.items.length < MAX_ITEMS) {
      const body = clip(it[1].replace(/\*\*/g, '')); // 「**」不會變粗體，拿掉（2026-12-16 深夜：以前的公告畫面上都看得到 **）
      const k = body.indexOf('：');
      if (k > 0 && k <= 12) cur.items.push({ head: body.slice(0, k), text: body.slice(k + 1).trim() });
      else cur.items.push({ head: '', text: body });
    } else if (line && cur.items.length) {
      // 接在上一項後面的字（換行寫的）
      const last = cur.items[cur.items.length - 1];
      last.text = clip(last.text + line);
    }
  }
  return list.filter((v) => v.items.length);
}

/** 這台裝置記的「跳過了哪幾天」：{ id 最近一版, days: ['2026-11-30', …] }；讀不懂就當作沒看過 */
export function readSeen(raw) {
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (v && typeof v.id === 'string' && Array.isArray(v.days)) return { id: v.id, days: v.days.filter((d) => typeof d === 'string').slice(-60) };
  } catch { /* 壞掉的紀錄 */ }
  return { id: '', days: [] };
}

/**
 * 今天要不要跳最近一版的公告。
 * list：parseUpdates 的結果；seen：readSeen 的結果；today：'2026-11-30'。
 * 回傳 { show, latest, seen 跳了以後要存的紀錄 }。
 * 最近一版寫了「到期」而且已經過了那一天 → 不跳。
 * 規則：最近一版和記的不一樣 → 從頭算；今天還沒跳過、跳過的天數還不到 showDays → 跳。
 */
export function newsToShow({ list = [], seen = { id: '', days: [] }, today = '', rules } = {}) {
  const r = rules || newsRules({});
  const latest = list[0] || null;
  if (!latest || !today || r.showDays <= 0) return { show: false, latest, seen };
  if (latest.until && today > latest.until) return { show: false, latest, seen };
  const days = seen.id === latest.id ? seen.days : [];
  if (days.includes(today) || days.length >= r.showDays) return { show: false, latest, seen: { id: latest.id, days } };
  return { show: true, latest, seen: { id: latest.id, days: [...days, today] } };
}

/** 歷史清單：先列 historyMax 版，按「看更早的」再全部列出 */
export function historyPage(list = [], rules, all = false) {
  const r = rules || newsRules({});
  return { shown: all ? list.slice() : list.slice(0, r.historyMax), more: all ? 0 : Math.max(0, list.length - r.historyMax) };
}
