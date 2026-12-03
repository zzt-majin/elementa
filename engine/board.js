// engine/board.js
// 故事島「留言板」純計算與資料管理（2026-12-03 家長決定）：
//   - 家庭共用留言板（預設擺在首頁島，大小 1×3 格，可透過調整位置移動與旋轉）。
//   - 支援平板手寫塗鴉（精簡向量筆畫 JSON）與打字留言，也可同時手寫＋打字。
//   - 依日期（本地 YYYY-MM-DD）歸檔，方便爸爸或小孩切換閱讀不同天的內容。
//   - 不碰 DOM、不碰 three.js、不含小孩名字，Node 可直接測試。
import { localDay } from './economy.js';

export const BOARD_DEFAULTS = {
  maxText: 300,
  maxNotes: 400,
  maxInkChars: 42000, // 留裕度以安全存入 Google 試算表單一儲存格（上限 50,000 字）
  canvasW: 600,
  canvasH: 360,
  minPointDist: 2.5,
  colors: ['#3b2b23', '#e2557a', '#2b7cd3', '#2e9e5b', '#8e44ad', '#e67e22'],
  sizes: [3, 6, 11],
};

const ID_RE = /^[\w-]{1,40}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** 清理並壓縮一組手寫筆畫：{ w, h, strokes: [{ c, s, p: [x0,y0,...] }] }；沒有筆畫回傳 null */
export function packInk(raw, { maxChars = BOARD_DEFAULTS.maxInkChars, minDist = BOARD_DEFAULTS.minPointDist } = {}) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.strokes)) return null;
  const w = Math.max(100, Math.min(2000, Math.round(Number(raw.w) || BOARD_DEFAULTS.canvasW)));
  const h = Math.max(100, Math.min(2000, Math.round(Number(raw.h) || BOARD_DEFAULTS.canvasH)));
  const clampX = (x) => Math.max(0, Math.min(w, Math.round(Number(x) || 0)));
  const clampY = (y) => Math.max(0, Math.min(h, Math.round(Number(y) || 0)));

  const cleanStrokes = (stepDist) => {
    const out = [];
    for (const st of raw.strokes) {
      if (!st || !Array.isArray(st.p) || st.p.length < 2) continue;
      const c = COLOR_RE.test(String(st.c || '')) ? String(st.c).toLowerCase() : BOARD_DEFAULTS.colors[0];
      const s = Math.max(1, Math.min(36, Math.round(Number(st.s) || 4)));
      const pts = [];
      const n = Math.floor(st.p.length / 2);
      for (let i = 0; i < n; i++) {
        const x = clampX(st.p[i * 2]);
        const y = clampY(st.p[i * 2 + 1]);
        if (pts.length === 0) {
          pts.push(x, y);
        } else {
          const lx = pts[pts.length - 2];
          const ly = pts[pts.length - 1];
          const isLast = i === n - 1;
          if (isLast || Math.hypot(x - lx, y - ly) >= stepDist) {
            if (x !== lx || y !== ly) pts.push(x, y);
          }
        }
      }
      if (pts.length >= 2) out.push({ c, s, p: pts });
    }
    return out;
  };

  let dist = Math.max(0, Number(minDist) || 0);
  let packed = { w, h, strokes: cleanStrokes(dist) };
  if (!packed.strokes.length) return null;

  // 若筆畫超多接近試算表儲存格上限，逐步加大點距精簡，確保一定存得下
  for (let round = 0; round < 6 && JSON.stringify(packed).length > maxChars; round++) {
    dist = Math.max(4, dist * 1.85);
    packed = { w, h, strokes: cleanStrokes(dist) };
  }
  while (packed.strokes.length > 1 && JSON.stringify(packed).length > maxChars) {
    packed.strokes.pop();
  }
  return packed.strokes.length && JSON.stringify(packed).length <= maxChars ? packed : null;
}

/** 驗證與正規化單則留言；不合格回傳 null */
export function cleanNote(raw, maxText = BOARD_DEFAULTS.maxText) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const at = Number(raw.at);
  const author = String(raw.author || '').trim().slice(0, 24);
  if (!ID_RE.test(id) || !Number.isFinite(at) || at <= 0 || !author) return null;
  const role = raw.role === 'parent' ? 'parent' : 'kid';
  const day = DAY_RE.test(String(raw.day || '')) ? String(raw.day) : localDay(at);
  const text = String(raw.text || '').replace(/\r\n?/g, '\n').trim().slice(0, maxText);
  let inkRaw = raw.ink;
  if (typeof inkRaw === 'string' && inkRaw.trim()) {
    try { inkRaw = JSON.parse(inkRaw); } catch { inkRaw = null; }
  }
  const ink = inkRaw ? packInk(inkRaw) : null;
  if (!text && !ink) return null;
  return { id, at: Math.round(at), day, author, role, text, ink };
}

/** 建立一則新留言（自動產生 id、day 與壓縮手寫資料）；內容全空回傳 null */
export function makeNote({ id, at = Date.now(), author, role = 'kid', text = '', ink = null, rand = Math.random } = {}) {
  const ts = Number.isFinite(Number(at)) && Number(at) > 0 ? Math.round(Number(at)) : Date.now();
  const noteId = ID_RE.test(String(id || '')) ? String(id) : ts + '-' + Math.floor(rand() * 0x1000000).toString(36).padStart(5, '0');
  return cleanNote({ id: noteId, at: ts, day: localDay(ts), author, role, text, ink });
}

/** 依時間整理留言清單（去重、由舊到新） */
export function sortNotes(list) {
  const byId = new Map();
  for (const r of Array.isArray(list) ? list : []) {
    const n = cleanNote(r);
    if (n && !byId.has(n.id)) byId.set(n.id, n);
  }
  return [...byId.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** 列出所有有留言的日期（由新到舊）：[{ day, count }] */
export function noteDays(notes, filterAuthor = '') {
  const counts = new Map();
  for (const n of Array.isArray(notes) ? notes : []) {
    if (filterAuthor && n.author !== filterAuthor) continue;
    counts.set(n.day, (counts.get(n.day) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([day, count]) => ({ day, count }))
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

/** 取出某一天的留言（由舊到新，方便順著看對話與回覆） */
export function notesOnDay(notes, day, filterAuthor = '') {
  return (Array.isArray(notes) ? notes : [])
    .filter((n) => n.day === day && (!filterAuthor || n.author === filterAuthor))
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** 最近有留言的一天；完全沒有留言時回傳 today */
export function latestNoteDay(notes, filterAuthor = '', today = localDay(Date.now())) {
  const ds = noteDays(notes, filterAuthor);
  return ds.length ? ds[0].day : (DAY_RE.test(String(today || '')) ? String(today) : localDay(Date.now()));
}

/** 在有留言的日期之間往前（dir = -1，較早）或往後（dir = +1，較晚）跳一天；沒有就回傳 '' */
export function adjacentNoteDay(notes, currentDay, dir, filterAuthor = '') {
  const ds = noteDays(notes, filterAuthor).map((x) => x.day); // 新到舊
  if (!ds.length) return '';
  if (dir < 0) {
    // 找比 currentDay 更早（字串較小）的第一天
    return ds.find((d) => d < currentDay) || '';
  }
  // 找比 currentDay 更晚（字串較大）的最接近一天
  const newer = ds.filter((d) => d > currentDay);
  return newer.length ? newer[newer.length - 1] : '';
}

/**
 * 留言本（家庭共用，存在 localStorage 或記憶體沙盒）。
 * storage：localStorage 或 { getItem, setItem }
 */
export function createBoardBook(storage, key = 'elementa.board.v1', maxNotes = BOARD_DEFAULTS.maxNotes) {
  let cache = load();

  function load() {
    try {
      const raw = storage?.getItem?.(key);
      if (raw) return sortNotes(JSON.parse(raw)).slice(-maxNotes);
    } catch { /* 損毀就重來 */ }
    return [];
  }

  function save() {
    try { storage?.setItem?.(key, JSON.stringify(cache)); } catch { /* 滿了或停用就只留記憶體 */ }
  }

  return {
    all: () => cache.slice(),
    count: () => cache.length,
    add(raw) {
      const n = cleanNote(raw);
      if (!n || cache.some((x) => x.id === n.id)) return false;
      cache = sortNotes([...cache, n]).slice(-maxNotes);
      save();
      return true;
    },
    merge(list) {
      if (!Array.isArray(list) || !list.length) return false;
      const before = new Set(cache.map((x) => x.id));
      const merged = sortNotes([...cache, ...list]).slice(-maxNotes);
      const changed = merged.length !== cache.length || merged.some((x) => !before.has(x.id));
      if (!changed) return false;
      cache = merged;
      save();
      return true;
    },
    days: (filterAuthor = '') => noteDays(cache, filterAuthor),
    notesOn: (day, filterAuthor = '') => notesOnDay(cache, day, filterAuthor),
    latestDay: (filterAuthor = '', today = localDay(Date.now())) => latestNoteDay(cache, filterAuthor, today),
    adjacentDay: (day, dir, filterAuthor = '') => adjacentNoteDay(cache, day, dir, filterAuthor),
  };
}
