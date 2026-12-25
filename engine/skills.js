// engine/skills.js
// 弱點題型（2026-12-07 家長定案，模組 A）：每次測驗交卷，照「題型」記下答對幾題、答錯幾題，
// 算出哪些題型是弱點、哪些已經學會。純計算，不碰畫面、不含小孩名字、題目和數字（數字在 config/skills.json）。
//
//   題型代號：出題程式的代號（q.gen）照 config/skills.json 合併；自然、社會照教材檔第幾部分分
//             （例如 soc-mei-4a-soc-mid-3），國語「修辭、一字多義…」照題目的類別（q.topic）分。
//   一次交卷的紀錄：skills = { 題型代號: [答對幾題, 答錯幾題] }（沒寫的題目不算）
//   弱點題型：答錯過的題型。
//   學會：最後一次答錯以後，在 learnDays 個不同的日子都答對（同一天對很多次只算 1 天）。答錯就重新算。
//   錯題重練不算（看完答案馬上再做，會做對不代表學會）。
import { localDay, cleanSkills, knowTracker } from './economy.js';

export const SKILL_DEFAULTS = { learnDays: 3, kinds: ['level'], showMax: 8 };
const CODE = /^[a-z0-9-]{1,60}$/;

/** 把 config/skills.json 讀成規則；亂填就用預設 */
export function skillRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const int = (v, lo, hi, d) => (Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : d);
  let bank = null;
  try { bank = r.bankTopics ? new RegExp(r.bankTopics) : null; } catch { bank = null; }
  const merge = [];
  for (const [re, code] of Object.entries(r.merge || {})) {
    try { merge.push([new RegExp(re), String(code)]); } catch { /* 寫錯的就跳過 */ }
  }
  return {
    learnDays: int(r.learnDays, 1, 30, SKILL_DEFAULTS.learnDays),
    showMax: int(r.showMax, 1, 50, SKILL_DEFAULTS.showMax),
    kinds: Array.isArray(r.kinds) && r.kinds.length ? r.kinds.map(String) : SKILL_DEFAULTS.kinds.slice(),
    skip: new Set(Array.isArray(r.skip) ? r.skip.map(String) : []),
    gens: r.gens && typeof r.gens === 'object' ? r.gens : {},
    topics: r.topics && typeof r.topics === 'object' ? r.topics : {},
    topicDefault: r.topicDefault && typeof r.topicDefault === 'object' ? r.topicDefault : {},
    bank,
    bankFallback: typeof r.bankTopicFallback === 'string' ? r.bankTopicFallback : '第 {n} 部分',
    merge,
    retired: new Set(Array.isArray(r.retired) ? r.retired.map(String) : []), // 不再用的題型：舊紀錄不列進弱點和學會
    names: r.names && typeof r.names === 'object' ? r.names : {},
  };
}

/** 這一題是哪一種題型；不記題型的回傳空字串 */
export function skillOf(q, rules) {
  const gen = String(q?.gen || '');
  if (!gen || rules.skip.has(gen)) return '';
  // 國語「修辭、一字多義…」：照題目的類別
  if (Array.isArray(rules.topics[gen])) {
    const topic = String(q.topic || '');
    const hit = rules.topics[gen].find((p) => Array.isArray(p) && topic.includes(String(p[0])));
    const code = hit ? String(hit[1]) : String(rules.topicDefault[gen] || gen);
    return CODE.test(code) ? code : '';
  }
  // 自然、社會：照教材檔的第幾部分
  const m = rules.bank ? gen.match(rules.bank) : null;
  if (m && q.bankId) {
    const code = m[1] + '-' + q.bankId + '-' + m[2];
    return CODE.test(code) ? code : '';
  }
  for (const [re, code] of rules.merge) if (re.test(gen)) return code;
  const code = String(rules.gens[gen] || gen);
  return CODE.test(code) ? code : '';
}

/**
 * 這個出題程式出的題目，有沒有可能是 codes（Set）裡的題型。搶答賽挑弱點題型用（2026-12-07 模組 E）。
 * 國語照類別分、自然社會照教材檔第幾部分分的，出題以前不知道會是哪一種，只要有可能就算。
 */
export function genMayBe(gen, codes, rules) {
  const g = String(gen || '');
  if (!g || rules.skip.has(g) || !codes || !codes.size) return false;
  if (Array.isArray(rules.topics[g])) {
    const all = rules.topics[g].filter(Array.isArray).map((p) => String(p[1])).concat(String(rules.topicDefault[g] || g));
    return all.some((c) => codes.has(c));
  }
  const m = rules.bank ? g.match(rules.bank) : null;
  if (m) {
    const pre = m[1] + '-';
    const post = '-' + m[2];
    for (const c of codes) if (c.startsWith(pre) && c.endsWith(post)) return true;
  }
  return codes.has(skillOf({ gen: g }, rules));
}

/** 題型的名字（寫給小孩看）；banks 是 { 教材檔代號: parseBank() }，自然、社會的部分名稱從教材檔來 */
export function skillName(code, rules, banks = {}) {
  if (rules.names[code]) return String(rules.names[code]);
  const m = String(code).match(/^(sci|soc)-(.+)-(\d+)$/);
  if (m) {
    const s = banks?.[m[2]]?.sections || {};
    const title = s['cards-' + m[3]]?.title || s['mcq-' + m[3]]?.title || '';
    return title || String(rules.bankFallback).replace('{n}', m[3]);
  }
  return code;
}

/** 一次交卷的題型對錯：items 是 engine/quiz.js grade() 的 items。沒寫的題目不算；半對算錯 */
export function tallySkills(items, rules) {
  const out = {};
  for (const x of items || []) {
    const given = x?.given;
    if (given === undefined || given === null || given === '') continue;
    const code = skillOf(x.question, rules);
    if (!code) continue;
    const t = out[code] || (out[code] = [0, 0]);
    if (x.ok) t[0] += 1; else t[1] += 1;
  }
  return out;
}

/**
 * 每一種題型的狀態。history：作答紀錄（cleanEntry 的格式，含 skills）。island：只看這座島（不給就全部）。
 * 回傳 { weak: [...], learned: [...] }，每一筆 { code, days, need, today, lastWrongAt, wrongs, rights, learnedAt }
 *   days：最後一次答錯以後答對了幾天；need：還要再對幾天；today：今天已經算過 1 天了
 * weak 照「還要幾天」少的在前面、再照最近答錯的在前面。learned 照學會的時間新的在前面。
 */
export function skillStatus(history, { rules, island = '', now = Date.now() } = {}) {
  const list = (history || [])
    .filter((e) => e && rules.kinds.includes(e.kind) && e.skills && (!island || e.island === island) && e.at <= now)
    .sort((a, b) => a.at - b.at);
  const today = localDay(now);
  const map = new Map();
  for (const e of list) {
    const s = cleanSkills(e.skills);
    if (!s) continue;
    const day = localDay(e.at);
    for (const [code, [right, wrong]] of Object.entries(s)) {
      if (rules.retired?.has(code)) continue;
      let st = map.get(code);
      if (!st) { st = { code, wrongs: 0, rights: 0, lastWrongAt: 0, days: new Set(), learnedAt: 0 }; map.set(code, st); }
      st.rights += right;
      st.wrongs += wrong;
      if (wrong > 0) { st.lastWrongAt = e.at; st.days = new Set(); st.learnedAt = 0; continue; }
      if (right > 0 && st.lastWrongAt) {
        st.days.add(day);
        if (!st.learnedAt && st.days.size >= rules.learnDays) st.learnedAt = e.at;
      }
    }
  }
  const weak = [];
  const learned = [];
  for (const st of map.values()) {
    if (!st.lastWrongAt) continue; // 從來沒錯過：不是弱點
    const row = {
      code: st.code, days: Math.min(st.days.size, rules.learnDays), need: Math.max(0, rules.learnDays - st.days.size),
      today: st.days.has(today), lastWrongAt: st.lastWrongAt, wrongs: st.wrongs, rights: st.rights, learnedAt: st.learnedAt,
    };
    (st.learnedAt ? learned : weak).push(row);
  }
  weak.sort((a, b) => a.need - b.need || b.lastWrongAt - a.lastWrongAt || a.code.localeCompare(b.code));
  learned.sort((a, b) => b.learnedAt - a.learnedAt || a.code.localeCompare(b.code));
  return { weak, learned };
}

/**
 * 每一種題目學會了沒（2026-12-15，小怪的歐巴幣用；規則見 engine/economy.js 的 knowTracker）。
 * history：作答紀錄（cleanEntry 的格式）。回傳 knowTracker（known(題型)、days(題型)）。
 */
export function skillKnow(history, { rules, now = Date.now() } = {}) {
  const t = knowTracker(rules?.learnDays, rules?.kinds);
  const list = (history || []).filter((e) => e && e.at <= now).sort((a, b) => a.at - b.at);
  for (const e of list) t.add(e, localDay(e.at));
  return t;
}
