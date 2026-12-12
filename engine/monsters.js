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

// ---------- 2026-12-12 家長改：小怪不綁題型、五種隨機分到科目、同一種連勝 3 次收服 ----------
//   群島上同時有 5 隻（每種 1 隻）。每一隻上岸前照 weights 抽一個科目（英語、數學為主；國語、社會、自然為輔），站到那座島。
//   出題：那一科的 questions 題；這一科有弱點題型就先出弱點題型，不夠再出別的題型。
//   連勝：同一種小怪 3 題全對 +1，答錯（打輸）歸零；同一種一天最多算 1 次（今天算過以後再打，不加也不歸零）。
//   連勝到 streak（3）就可以收服（之前的連勝在收服那一刻歸零）。
export const STREAK_DEFAULTS = Object.freeze({ streak: 3, weights: { english: 30, math: 30, chinese: 14, social: 13, science: 13 } });

/** 連勝規則：{ streak, weights }（config/monsters.json 的 streak、weights） */
export function streakRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const n = Number(r.streak);
  const weights = {};
  const w = r.weights && typeof r.weights === 'object' ? r.weights : null;
  if (w) for (const [k, v] of Object.entries(w)) if (/^[a-z]{1,20}$/.test(k) && Number(v) > 0 && Number(v) <= 1000) weights[k] = Number(v);
  return {
    streak: Number.isInteger(n) && n >= 1 && n <= 10 ? n : STREAK_DEFAULTS.streak,
    weights: Object.keys(weights).length ? weights : { ...STREAK_DEFAULTS.weights },
  };
}

/**
 * 抽一個科目。subjects：這個小孩出得了題目的科目；weights：{ 科目: 權重 }；rnd：0～1。
 * 沒寫權重的科目不抽（全部都沒寫就平均抽）。出不了題目的科目不在 subjects 裡，機率自然照比例分給別科。
 */
export function pickSubject(subjects, weights, rnd = Math.random()) {
  const all = (subjects || []).filter((s) => typeof s === 'string' && s);
  const withW = all.filter((s) => Number(weights?.[s]) > 0);
  const use = withW.length ? withW : all;
  if (!use.length) return null;
  const ws = use.map((s) => (withW.length ? Number(weights[s]) : 1));
  const sum = ws.reduce((a, b) => a + b, 0);
  let x = Math.min(0.999999, Math.max(0, Number(rnd) || 0)) * sum;
  for (let i = 0; i < use.length; i++) { x -= ws[i]; if (x < 0) return use[i]; }
  return use[use.length - 1];
}

/** 新小怪的關卡代號：mon-<動物>-<科目> */
export const speciesLevelId = (species, subject) => ('mon-' + String(species || '') + '-' + String(subject || '')).slice(0, 60);
/** 作答紀錄是哪一種小怪（舊的「mon-題型」回傳 null） */
export function speciesOfLevel(id, speciesCodes = []) {
  const m = /^mon-([a-z]{1,12})-[a-z]{1,20}$/.exec(String(id || ''));
  return m && speciesCodes.includes(m[1]) ? m[1] : null;
}

/**
 * 每一種小怪的連勝。history：作答紀錄；species：動物代號；from：新規則開始的時間；
 * catches：[{ species, at }] 收服的時間（收服以前的不算）；need：幾連勝可以收服；dayOf：時間 → 日期字串。
 * 回傳 { 動物: { n, ready, today } }：n 連勝幾次、ready 可以收服了、today 今天已經算過連勝。
 */
export function monsterStreaks(history, { species = [], from = 0, catches = [], need = 3, dayOf = localDay, now = Date.now() } = {}) {
  const out = {};
  for (const s of species) {
    const since = (catches || []).filter((c) => c && c.species === s).reduce((m, c) => Math.max(m, Number(c.at) || 0), 0);
    out[s] = { n: 0, ready: false, today: false, lastDay: null, since };
  }
  const list = (history || []).filter((e) => e && e.kind === 'monster' && Number(e.at) >= from).slice().sort((a, b) => a.at - b.at);
  for (const e of list) {
    const sp = speciesOfLevel(e.level, species);
    const x = sp ? out[sp] : null;
    if (!x || e.at <= x.since || x.ready) continue;
    const day = dayOf(e.at);
    if (x.lastDay === day) continue; // 今天已經算過：再打不加也不歸零
    if (monsterWon(e)) { x.n += 1; x.lastDay = day; if (x.n >= need) x.ready = true; } else x.n = 0;
  }
  const today = dayOf(now);
  const res = {};
  for (const [s, x] of Object.entries(out)) res[s] = { n: Math.min(x.n, need), ready: x.ready, today: x.lastDay === today };
  return res;
}

/**
 * 出一場小怪的題目（不綁題型）：prefer（弱點題型）先出，不夠再出這一科別的題型；彼此不一樣。
 * sources：monsterSources()；make(source) 出一題；mayBe(source, codes)：這個出題程式可能出這些題型嗎。
 * 湊不到 rules.questions 題回傳 null。
 */
export function buildMixedBattle(sources, { make, keyOf = (q) => JSON.stringify([q.text, q.options]), mayBe = () => true, prefer = [], skillRules, rules = monsterRules({}) } = {}) {
  const all = sources || [];
  if (!all.length || typeof make !== 'function') return null;
  const want = new Set(prefer || []);
  const out = [];
  const keys = new Set();
  const take = (list, ok, tries) => {
    for (let t = 0; t < tries && out.length < rules.questions && list.length; t++) {
      const s = list[t % list.length];
      let q = null;
      try { q = make(s); } catch { q = null; }
      if (!q || !ok(q)) continue;
      const k = keyOf(q);
      if (keys.has(k)) continue;
      keys.add(k);
      out.push(q);
    }
  };
  if (want.size) {
    const pre = all.filter((s) => { try { return !!mayBe(s, want); } catch { return false; } });
    take(pre, (q) => want.has(skillOf(q, skillRules)), rules.tries);
  }
  take(all, () => true, rules.tries);
  if (out.length < rules.questions) return null;
  return out.map((q, i) => ({ ...q, no: String(i + 1) }));
}

/** 這一場每一種題型答對、答錯幾題（打贏才記，給作答紀錄的 skills） */
export function battleSkills(questions, skillRules) {
  const out = {};
  for (const q of questions || []) {
    const c = skillOf(q, skillRules);
    if (!c || !CODE.test(c)) continue;
    out[c] = [(out[c]?.[0] || 0) + 1, 0];
  }
  return Object.keys(out).length ? out : null;
}
