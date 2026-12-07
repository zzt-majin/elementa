// engine/monsters.js
// 錯題小怪（2026-12-07 家長定案，模組 B）。純計算，不碰畫面、不含小孩名字、題目和數字（數字在 config/monsters.json）。
//
//   每一種弱點題型（engine/skills.js 的 skillStatus().weak）在它那座島上冒一隻八爪章魚小怪，一座島最多 maxPerIsland 隻。
//   今天這種題型已經答對過（today）：章魚回到海裡，今天不上岸。
//   章魚大小照「最後一次答錯以後答對了幾天」（days）：0 天最大，每多 1 天小一號（scales）。
//   挑戰：同一種題型 questions（3）題，全對才算打贏。打贏記一筆作答紀錄 kind: 'monster'，
//     skills = { 題型: [3, 0] }，所以會算進「學會要不同 3 天答對」。打輸不記題型對錯（家長定：打輸沒有懲罰）。
//   打贏讓這種題型剛好學會 → 「收服」（日記、祝賀）。
import { localDay, cleanSkills } from './economy.js';
import { skillOf } from './skills.js';
import { parseMake } from './generate.js';

export const MONSTER_DEFAULTS = { maxPerIsland: 5, questions: 3, tries: 80, scales: [1, 0.78, 0.6] };
const CODE = /^[a-z0-9-]{1,60}$/;

/** 把 config/monsters.json 讀成規則；亂填就用預設 */
export function monsterRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const int = (v, lo, hi, d) => (Number.isInteger(Number(v)) && v !== '' && v !== null && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
  const scales = Array.isArray(r.scales) && r.scales.length && r.scales.every((x) => Number(x) > 0 && Number(x) <= 3)
    ? r.scales.map(Number) : MONSTER_DEFAULTS.scales.slice();
  return {
    maxPerIsland: int(r.maxPerIsland, 0, 20, MONSTER_DEFAULTS.maxPerIsland),
    questions: int(r.questions, 1, 10, MONSTER_DEFAULTS.questions),
    tries: int(r.tries, 10, 1000, MONSTER_DEFAULTS.tries),
    scales,
  };
}

/** 作答紀錄「關卡」欄的代號：mon-題型（最多 60 字） */
export const monsterLevelId = (code) => ('mon-' + String(code || '')).slice(0, 60);
export const isMonsterLevel = (id) => /^mon-/.test(String(id || ''));

/**
 * 這座島現在上岸的小怪。status：skillStatus(history, { island }) 的回傳值。
 * canFight(code)：這種題型出得出 3 題嗎（外面照這座島的關卡判斷；不給就當都可以）。
 * 回傳 [{ code, days, need, scale }]：照 weak 的順序（還要幾天少的、最近答錯的在前面），最多 maxPerIsland 隻。
 */
export function islandMonsters(status, { rules = monsterRules({}), canFight = () => true } = {}) {
  const out = [];
  for (const w of status?.weak || []) {
    if (out.length >= rules.maxPerIsland) break;
    if (w.today) continue; // 今天對過了：回到海裡
    let ok = false;
    try { ok = !!canFight(w.code); } catch { ok = false; }
    if (!ok) continue;
    out.push({ code: w.code, days: w.days, need: w.need, scale: rules.scales[Math.min(w.days, rules.scales.length - 1)] });
  }
  return out;
}

/**
 * 這座島的關卡可以拿來出題的出題程式：[{ type, bank, subject }]（同一種只留一個）。
 * 沒有 make（手寫題目）的關卡沒有出題程式，不算。
 */
export function monsterSources(levels) {
  const out = [];
  const seen = new Set();
  for (const l of levels || []) {
    const m = l?.meta;
    if (!m?.make) continue;
    let parts = [];
    try { parts = parseMake(m.make); } catch { parts = []; }
    for (const { type } of parts) {
      const key = type + '|' + (m.bank || '');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ type, subject: m.subject || '', ...(m.bank ? { bank: m.bank } : {}) });
    }
  }
  return out;
}

/**
 * 出一場小怪挑戰的題目：同一種題型 rules.questions 題、彼此不一樣。
 * sources：monsterSources()；make(source) 出一題（外面照 source.type、source.bank 出題）；keyOf(q) 判斷兩題一不一樣；
 * mayBe(source)：這個出題程式有沒有可能出這種題型（genMayBe）。
 * 湊不到 rules.questions 題回傳 null（這種題型不冒小怪）。
 */
export function buildBattle(sources, code, { make, keyOf = (q) => JSON.stringify([q.text, q.options]), mayBe = () => true, skillRules, rules = monsterRules({}) } = {}) {
  const usable = (sources || []).filter((s) => { try { return !!mayBe(s); } catch { return false; } });
  if (!usable.length || typeof make !== 'function') return null;
  const out = [];
  const keys = new Set();
  for (let t = 0; t < rules.tries && out.length < rules.questions; t++) {
    const s = usable[t % usable.length];
    let q = null;
    try { q = make(s); } catch { q = null; }
    if (!q || skillOf(q, skillRules) !== code) continue;
    const k = keyOf(q);
    if (keys.has(k)) continue;
    keys.add(k);
    out.push(q);
  }
  if (out.length < rules.questions) return null;
  return out.map((q, i) => ({ ...q, no: String(i + 1) }));
}

/** 這一場打贏了嗎（全部答對才算；半對算錯） */
export const monsterWon = (result) => !!result && Number(result.total) > 0 && Number(result.score) >= Number(result.total);

/**
 * 一場挑戰的作答紀錄。打贏才記 skills（算進學會）；打輸只記分數。
 * 回傳 { id, at, level, island, score, total, kind: 'monster', skills? }
 */
export function monsterEntry({ id, at, code, island, score, total }) {
  if (!CODE.test(String(code || ''))) return null;
  const s = Math.max(0, Math.floor(Number(score) || 0));
  const t = Math.max(1, Math.floor(Number(total) || 0));
  const e = { id, at, level: monsterLevelId(code), island: island || '', score: Math.min(s, t), total: t, kind: 'monster' };
  if (s >= t) e.skills = { [code]: [t, 0] };
  return e;
}

/**
 * 收服紀錄：打贏小怪的那一次剛好讓這種題型學會（不同 learnDays 天答對）。
 * history：作答紀錄；skillRules：engine/skills.js 的 skillRules()（kinds 要有 monster）。
 * 回傳 [{ id: 'catch-題型-時間', code, at, island }]，照時間排好。之後又答錯、再收服一次也算新的一筆。
 */
export function monsterCatches(history, skillRules) {
  const kinds = skillRules?.kinds || ['level'];
  const need = skillRules?.learnDays || 3;
  const list = (history || []).filter((e) => e && kinds.includes(e.kind) && e.skills && Number.isFinite(Number(e.at)))
    .slice().sort((a, b) => a.at - b.at);
  const st = new Map();
  const out = [];
  for (const e of list) {
    const s = cleanSkills(e.skills);
    if (!s) continue;
    const day = localDay(e.at);
    for (const [code, [right, wrong]] of Object.entries(s)) {
      let x = st.get(code);
      if (!x) { x = { wrongAt: 0, days: new Set(), learned: false }; st.set(code, x); }
      if (wrong > 0) { x.wrongAt = e.at; x.days = new Set(); x.learned = false; continue; }
      if (!(right > 0) || !x.wrongAt || x.learned) continue;
      x.days.add(day);
      if (x.days.size >= need) {
        x.learned = true;
        if (e.kind === 'monster') out.push({ id: 'catch-' + code + '-' + e.at, code, at: e.at, island: e.island || '' });
      }
    }
  }
  return out;
}
