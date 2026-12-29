// engine/economy.js
// 歐巴幣和寶石的帳本。不另外記「餘額」：每次都從作答紀錄照 config/economy.json 的規則重新算出賺了多少，
// 再扣掉蓋橋、蓋公路花掉的。這樣平板、電腦算出來一定一樣，同一筆成績也不會被加兩次。
// 純邏輯，不碰畫面、不含小孩名字；作答紀錄存在哪裡由外面決定（createLedger 的 storage）。
//
// 一筆作答紀錄（entry）：
//   { id, at: 毫秒, level: 關卡代號, island: 島的代號（math…）, score, total, kind: 'level' | 'retry' | 'game',
//     timeUp: 時間到自動交卷, blanks: 沒寫的題數（舊紀錄沒有） }
//   id 和送到試算表的編號一樣，本機和雲端的紀錄靠它合併。
// 一筆花費（spend）：{ id, at, coins, gems: { math: 60 } }
//
// 測驗的歐巴幣（2026-11-27 家長定）：一關的「完整歐巴幣」= 第一次交卷 + 每題 × 題數（7 題 = 45）。
// 全對拿完整；錯 1 題 9 折、錯 2 題 5 折（無條件捨去）。
// 錯 3 題以上（2026-11-28 家長改）：全部寫完 2 枚、時間到還沒寫完 1 枚、還沒寫完就自己交卷 0 枚（manyWrong）。
// 紀錄沒有記「沒寫幾題」（blanks）的舊作答，錯 3 題以上照舊 0 枚。
// 半分（英語句子只錯大寫或標點）：打折時半對算錯一題，寶石照分數取整數，要每一題都整題對才算全對。
// 之後寫得更好，補發差額（最多補到完整）。已全對過的關卡，每天再寫一次也照同樣的折扣給「每天再全對」那一份。
// coinsResetAt：這個時間以前的作答不算歐巴幣（也不給見面禮），以前寫過的關卡可以重新拿第一次的獎勵；寶石照算。
// 搶答賽「打破最高紀錄」照全部紀錄的最高分比（和畫面上的個人最高紀錄一樣），只是歸零以前的不給歐巴幣。
//
// 重做同一關（2026-12-01 家長決定，repeatRulesFrom 以後寫的才照這個算，以前的照上面的舊規則）：
//   每次寫都照「每題 levelFirstPerfectPerQuestion 枚」給，錯題照 wrongRates／manyWrong 打折；第一次交卷的 levelFirstSubmit 只給一次。
//   同一關一天最多 repeat.dailyMax 次（畫面擋住；萬一兩台裝置都寫，第 6 次以後也不給歐巴幣）。綜合練習照它的代號一樣算。
//   全對過以後再寫，限時打 repeat.rate 折；第 repeat.lateFrom 次起打 repeat.lateRate 折（repeatInfo）。
//   熟練度（engine/mastery.js）是「不熟」或「該複習了」的關：正常的以外 +mastery.bonus，全對再 +mastery.perfectBonus，每關每天一次。
//
// 探險新關卡（2026-12-04 家長決定，exploreRulesFrom 以後寫的才照這個算；綜合練習不算）：
//   熟練、精通（而且不是「該複習了」）的關：同一關當天第 1 次溫習照 explore.familiarFirstRate（5 折），第 2 次起每次 explore.familiarFloor（2 枚）。
//   新關卡（第一次寫是在 exploreRulesFrom 以後）：第一次寫完沒有空白題 +explore.brave（探險勇敢獎）；第一次全對 +explore.firstClear（首通開荒獎）。
//   每日探險任務：每天最先完成的 explore.taskDaily 關「新關卡」或「不熟／該複習了的關」（寫完沒有空白題），每關再 +explore.taskPerLevel。
//   搶答賽：每天前 explore.raceFreeGames 場照常給；之後要先寫完 1 關「不是已熟練」的關（新關卡、不熟、練習中、該複習了），才會再給歐巴幣（一天上限不變）。
//
// 搶答賽正確率和弱點題型（2026-12-07 家長定，模組 E；raceRulesFrom 以後玩的才照這個算）：
//   一場答對的比例不到 earn.quizGameMinAccuracy（5 成）：這一場不給歐巴幣（打破紀錄也不給），寶石照給、最高紀錄照記。
//   弱點題型（紀錄的 skills，只有弱點題型的對錯）每答對 1 題多 earn.quizGameWeakBonus 枚（算在一天上限裡）。
//
// 錯題小怪和每日任務（2026-12-07 家長定，模組 B＋D；monsterRulesFrom 以後的才照這個算）：
//   打贏小怪（kind: 'monster'，3 題全對）+earn.monsterWin，同一種題型一天一次；打輸 0 枚。不給寶石。
//   已經學會的題型（岸邊等收服的小怪，2026-12-09 家長定）：打贏 +earn.monsterLearnedWin（1），不限次數，不算探險任務。
//   2026-12-15 家長改（monsterLearnedFrom 以後）：新規則的小怪 3 題全對時，3 題都是「學會了」的題目（knowTracker：不同 3 天答對、又錯重算）→ +monsterLearnedWin；
//   有任何一題還沒學會 → 照 12-12 規則（每天前 monsterDailyFull 次 +monsterWin，之後 +monsterExtraWin）。探險任務那一格照舊。
//   每日探險任務還是一天 explore.taskDaily（2）格：有小怪可以打（有弱點題型今天還沒答對過）的時候，最後一格留給「打敗 1 隻小怪」，
//   關卡只能拿前面的格子；沒有小怪時照舊全部給關卡。「有沒有小怪」照那一筆以前的作答紀錄算，所以以前的歐巴幣不會變。
//   要算有沒有小怪，rules.skillRules 要放 engine/skills.js 的 skillRules()（world/main.js 放的）；沒放就照舊。
//
// 期末模擬考（2026-12-26 家長定，mockExam.from 以後寫的才照這個算）：題數在 mockExam.counts 裡的綜合練習代號（…-mix-25、…-mix-35）。
//   換算 100 分（和成績單同一個算法）：100 分每題 levelFirstPerfectPerQuestion 枚，其他照 mockExam.bands 給固定的枚數；
//   不到最低那一段：全部寫完 mockExam.done 枚，沒寫完照 manyWrong。不另外給第一次交卷的錢，所以畫面寫幾枚就是幾枚。
//
// 一般綜合練習（2026-12-26 家長定，mix.from 以後寫的才照這個算）：錯 0～2 題照舊打折；錯更多題時照 mix.bands 看分數給，不到最低那一段照 manyWrong。
import { masteryRules, masteryOf, needsBonus } from './mastery.js';
import { points } from './exam.js';

export const DEFAULTS = {
  firstLoginGift: 50,
  levelFirstSubmit: 10,
  levelFirstPerfectPerQuestion: 5,
  levelRepeatPerfectDaily: 5,
  retryPerfectDaily: 5,
  quizGamePerCorrect: 1,
  quizGameNewRecord: 15,
  quizGameDailyCap: 50,
  quizGameMinAccuracy: 0.5,
  quizGameWeakBonus: 1,
  monsterWin: 8,
  monsterLearnedWin: 1,
  monsterDailyFull: 5,
  monsterExtraWin: 1,
  gemPerCorrect: 1,
  gemFirstPerfectBonus: 5,
  gemGameEvery: 5,
  gemDailyCapPerIsland: 30,
  wrongRates: [1, 0.9, 0.5],
  manyWrong: { done: 2, timeUp: 1, submitEarly: 0 },
  repeat: { dailyMax: 5, restAfter: 0, rate: 0.9, lateRate: 0.8, lateFrom: 50 },
  explore: { familiarFirstRate: 0.5, familiarFloor: 2, brave: 10, firstClear: 20, taskPerLevel: 20, taskDaily: 2, raceFreeGames: 2, focusSubjects: [] },
  statementMax: 100,
};

/** 綜合練習的代號（jie-6a-math-mix-10）：沒有熟練度、不多給不熟的錢 */
export const isMixId = (id) => /-mix-\d+$/.test(String(id || ''));

/** 期末模擬考的代號：綜合練習，而且題數是模擬考的題數 */
export const isMockId = (id, rules) => isMixId(id) && !!rules?.mockExam?.counts.includes(Number(String(id).split('-').pop()));

const bandOf = (bands, e) => { const p = points(e.score, e.total); return bands.find((b) => p >= b.min) || null; };

/** 一般綜合練習（不是模擬考）錯太多題時，照分數給幾枚；不是綜合練習、規則開始以前、不到最低那一段，回傳 null（照 manyWrong） */
export function mixCoins(e, rules) {
  const m = rules?.mix;
  if (!m || !(e.at >= m.from) || !isMixId(e.level) || isMockId(e.level, rules)) return null;
  return bandOf(m.bands, e)?.coins ?? null;
}

/** 這麼多題的綜合練習，錯太多題時還拿得到的那幾段（10 題錯 3 題最多 70 分，拿不到 80 分那一段）；規則還沒開始是空的 */
export function mixBands(levelId, total, rules, now = Date.now()) {
  const m = rules?.mix;
  const right = total - (rules?.wrongRates?.length ?? 0);
  if (!m || now < m.from || right <= 0 || !isMixId(levelId) || isMockId(levelId, rules)) return [];
  return m.bands.filter((b) => points(right, total) >= b.min);
}

/** 期末模擬考這一次給幾枚；不是模擬考、或規則開始以前寫的，回傳 null（照一般算法） */
export function mockCoins(e, rules) {
  const m = rules?.mockExam;
  if (!m || !(e.at >= m.from) || !isMockId(e.level, rules)) return null;
  const full = rules.levelFirstPerfectPerQuestion * e.total;
  if (points(e.score, e.total) >= 100) return full;
  const band = bandOf(m.bands, e);
  return Math.min(full, band ? band.coins : e.blanks === 0 ? m.done : manyWrongCoins(e, rules));
}

/** 把 config/economy.json 讀成規則；數字不合理就用預設 */
export function economyRules(raw = {}) {
  const earn = obj(raw.earn);
  const gem = obj(raw.gemEarn);
  const n = (v, min, max, d) => (v !== '' && v !== null && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Math.round(Number(v)) : d);
  const D = DEFAULTS;
  const rules = {
    firstLoginGift: n(earn.firstLoginGift, 0, 10000, D.firstLoginGift),
    levelFirstSubmit: n(earn.levelFirstSubmit, 0, 1000, D.levelFirstSubmit),
    levelFirstPerfectPerQuestion: n(earn.levelFirstPerfectPerQuestion, 0, 1000, D.levelFirstPerfectPerQuestion),
    levelRepeatPerfectDaily: n(earn.levelRepeatPerfectDaily, 0, 1000, D.levelRepeatPerfectDaily),
    retryPerfectDaily: n(earn.retryPerfectDaily, 0, 1000, D.retryPerfectDaily),
    quizGamePerCorrect: n(earn.quizGamePerCorrect, 0, 100, D.quizGamePerCorrect),
    quizGameNewRecord: n(earn.quizGameNewRecord, 0, 1000, D.quizGameNewRecord),
    quizGameDailyCap: n(earn.quizGameDailyCap, 0, 10000, D.quizGameDailyCap),
    // 0 = 不管正確率
    quizGameMinAccuracy: earn.quizGameMinAccuracy !== '' && earn.quizGameMinAccuracy !== null && Number.isFinite(Number(earn.quizGameMinAccuracy)) && Number(earn.quizGameMinAccuracy) >= 0 && Number(earn.quizGameMinAccuracy) <= 1 ? Number(earn.quizGameMinAccuracy) : D.quizGameMinAccuracy,
    quizGameWeakBonus: n(earn.quizGameWeakBonus, 0, 100, D.quizGameWeakBonus),
    monsterWin: n(earn.monsterWin, 0, 1000, D.monsterWin),
    monsterLearnedWin: n(earn.monsterLearnedWin, 0, 1000, D.monsterLearnedWin),
    monsterDailyFull: n(earn.monsterDailyFull, 0, 100, D.monsterDailyFull),
    monsterExtraWin: n(earn.monsterExtraWin, 0, 1000, D.monsterExtraWin),
    gemPerCorrect: n(gem.perCorrect, 0, 100, D.gemPerCorrect),
    gemFirstPerfectBonus: n(gem.firstPerfectBonus, 0, 1000, D.gemFirstPerfectBonus),
    gemGameEvery: n(gem.gameEveryCorrect, 0, 100, D.gemGameEvery), // 0 表示搶答賽不給寶石
    gemDailyCapPerIsland: n(gem.dailyCapPerIsland, 0, 10000, D.gemDailyCapPerIsland), // 0 表示沒有上限
    statementMax: n(raw.statementMax, 1, 10000, D.statementMax), // 明細畫面預設只顯示最近幾筆（後台仍存完整紀錄）
  };
  // 錯幾題拿幾成：[全對, 錯 1 題, 錯 2 題, …]，後面沒寫的都是 0
  const rates = Array.isArray(earn.wrongRates) ? earn.wrongRates : null;
  rules.wrongRates = rates && rates.length && rates.length <= 50 && rates.every((v) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1)
    ? rates.map(Number) : D.wrongRates.slice();
  // 錯太多題時給幾枚：寫完、時間到、沒寫完就交卷
  const mw = obj(earn.manyWrong);
  rules.manyWrong = {
    done: n(mw.done, 0, 1000, D.manyWrong.done),
    timeUp: n(mw.timeUp, 0, 1000, D.manyWrong.timeUp),
    submitEarly: n(mw.submitEarly, 0, 1000, D.manyWrong.submitEarly),
  };
  // 期末模擬考照分數給（2026-12-26）；沒寫時間就照一般綜合練習
  const mx = obj(raw.mockExam);
  const fromOf = (v) => { const t = typeof v === 'string' && v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : Infinity; };
  const bandsOf = (v) => (Array.isArray(v) ? v : []).map((b) => ({ min: n(b?.min, 1, 99, 0), coins: n(b?.coins, 0, 1000, 0) })).filter((b) => b.min).sort((a, b) => b.min - a.min);
  rules.mockExam = {
    from: fromOf(mx.from),
    counts: (Array.isArray(mx.counts) ? mx.counts : []).map(Number).filter((v) => Number.isInteger(v) && v > 0),
    bands: bandsOf(mx.bands),
    done: n(mx.done, 0, 1000, rules.manyWrong.done),
  };
  // 一般綜合練習錯太多題時看分數（2026-12-26）；沒寫時間就照舊
  rules.mix = { from: fromOf(raw.mix?.from), bands: bandsOf(raw.mix?.bands) };
  // 歐巴幣歸零的時間：ISO 時間字串，例如 2026-11-27T18:00:00+08:00；空白就不歸零
  const resetAt = typeof raw.coinsResetAt === 'string' && raw.coinsResetAt ? Date.parse(raw.coinsResetAt) : NaN;
  rules.coinsResetAt = Number.isFinite(resetAt) ? resetAt : 0;
  // 重做同一關的新規則從什麼時候開始（2026-12-01）；沒寫就一直照舊規則
  const repFrom = typeof raw.repeatRulesFrom === 'string' && raw.repeatRulesFrom ? Date.parse(raw.repeatRulesFrom) : NaN;
  rules.repeatFrom = Number.isFinite(repFrom) ? repFrom : Infinity;
  // 錯題重練訂正全對獎勵從什麼時候開始（2026-12-04）；沒寫就不給（向下相容舊紀錄）
  const retryFrom = typeof raw.retryBonusFrom === 'string' && raw.retryBonusFrom ? Date.parse(raw.retryBonusFrom) : NaN;
  rules.retryBonusFrom = Number.isFinite(retryFrom) ? retryFrom : Infinity;
  const rp = obj(raw.repeat);
  const rate = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 1 && v !== '' && v !== null ? Number(v) : d);
  rules.repeat = {
    dailyMax: n(rp.dailyMax, 0, 1000, D.repeat.dailyMax), // 0 = 不限
    restAfter: n(rp.restAfter, 0, 1000, D.repeat.restAfter), // 今天寫滿幾次還沒熟練就建議休息；0 = 不提醒
    rate: rate(rp.rate, D.repeat.rate),
    lateRate: rate(rp.lateRate, D.repeat.lateRate),
    lateFrom: n(rp.lateFrom, 1, 100000, D.repeat.lateFrom),
  };
  rules.mastery = masteryRules(raw.mastery);
  // 搶答賽正確率、弱點題型（2026-12-07）；沒寫時間就一直照舊
  const raceFrom = typeof raw.raceRulesFrom === 'string' && raw.raceRulesFrom ? Date.parse(raw.raceRulesFrom) : NaN;
  rules.raceFrom = Number.isFinite(raceFrom) ? raceFrom : Infinity;
  // 錯題小怪、每日任務 1 關＋1 小怪（2026-12-07 模組 B＋D）；沒寫時間就一直不開
  const monFrom = typeof raw.monsterRulesFrom === 'string' && raw.monsterRulesFrom ? Date.parse(raw.monsterRulesFrom) : NaN;
  rules.monsterFrom = Number.isFinite(monFrom) ? monFrom : Infinity;
  // 2026-12-12 家長改：小怪不綁題型、連勝 3 次收服；打贏每天前 monsterDailyFull 次 +monsterWin，之後每次 +monsterExtraWin
  const stFrom = typeof raw.monsterStreakFrom === 'string' && raw.monsterStreakFrom ? Date.parse(raw.monsterStreakFrom) : NaN;
  rules.monsterStreakFrom = Number.isFinite(stFrom) ? stFrom : Infinity;
  // 2026-12-15 家長改：小怪 3 題都是「學會了」的題目，打贏只給 monsterLearnedWin（1）；有還沒學會的照舊（每天前 monsterDailyFull 次 +monsterWin）
  const lnFrom = typeof raw.monsterLearnedFrom === 'string' && raw.monsterLearnedFrom ? Date.parse(raw.monsterLearnedFrom) : NaN;
  rules.monsterLearnedFrom = Number.isFinite(lnFrom) ? lnFrom : Infinity;
  // 探險新關卡（2026-12-04）；沒寫時間就一直不開
  const exFrom = typeof raw.exploreRulesFrom === 'string' && raw.exploreRulesFrom ? Date.parse(raw.exploreRulesFrom) : NaN;
  rules.exploreFrom = Number.isFinite(exFrom) ? exFrom : Infinity;
  const ex = obj(raw.explore);
  const DX = D.explore;
  rules.explore = {
    familiarFirstRate: Number.isFinite(Number(ex.familiarFirstRate)) && ex.familiarFirstRate !== '' && ex.familiarFirstRate !== null && Number(ex.familiarFirstRate) >= 0 && Number(ex.familiarFirstRate) <= 1 ? Number(ex.familiarFirstRate) : DX.familiarFirstRate,
    familiarFloor: n(ex.familiarFloor, 0, 1000, DX.familiarFloor),
    brave: n(ex.brave, 0, 1000, DX.brave),
    firstClear: n(ex.firstClear, 0, 1000, DX.firstClear),
    taskPerLevel: n(ex.taskPerLevel, 0, 1000, DX.taskPerLevel),
    taskDaily: n(ex.taskDaily, 0, 50, DX.taskDaily),
    raceFreeGames: n(ex.raceFreeGames, 0, 100, DX.raceFreeGames),
    // 重點科目的預設（科目名稱，例如 ["數學", "英語"]）；家長在試算表「設定」填的優先
    focusSubjects: Array.isArray(ex.focusSubjects) ? ex.focusSubjects.filter((x) => typeof x === 'string' && x).slice(0, 10) : [],
  };
  // 寶石名稱：每座島一種（照 subjects.json 的島代號）
  rules.gems = {};
  for (const [code, g] of Object.entries(obj(raw.gems))) {
    if (/^[a-z0-9-]{1,30}$/.test(code) && g && typeof g.name === 'string') rules.gems[code] = { name: g.name, color: typeof g.color === 'string' ? g.color : '' };
  }
  // 建設價格
  rules.build = {};
  for (const [kind, p] of Object.entries(obj(raw.build))) {
    if (!/^[a-z0-9-]{1,30}$/.test(kind) || !p || typeof p !== 'object') continue; // 跳過 _說明
    const gems = {};
    for (const [code, v] of Object.entries(obj(p?.gems))) { const k = n(v, 0, 100000, 0); if (k) gems[code] = k; }
    rules.build[kind] = { coins: n(p?.coins, 0, 100000, 0), step: n(p?.step, 0, 100000, 0), gems };
  }
  return rules;
}

/** 某個時間是哪一天（這台裝置的時區），例如 2026-11-25 */
export function localDay(ms = Date.now()) {
  const d = new Date(ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/**
 * 題型對錯（2026-12-07 弱點題型）：{ 題型代號: [答對幾題, 答錯幾題] }。
 * 可以是物件或 JSON 字串（試算表那一欄）；不合格的題型丟掉，一個都沒有回傳 null。
 */
export function cleanSkills(v) {
  let o = v;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch { return null; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out = {};
  let n = 0;
  for (const [k, x] of Object.entries(o)) {
    if (n >= 60 || !/^[a-z0-9-]{1,60}$/.test(k) || !Array.isArray(x) || x.length !== 2) continue;
    const r = Number(x[0]);
    const w = Number(x[1]);
    if (!Number.isInteger(r) || !Number.isInteger(w) || r < 0 || w < 0 || r > 200 || w > 200 || r + w === 0) continue;
    out[k] = [r, w];
    n += 1;
  }
  return n ? out : null;
}

/**
 * 什麼叫「學會」一種題目（2026-12-15 家長定，小怪的歐巴幣用）：同一種題目在不同的 learnDays（3）天都答對，就算學會。
 * 同一天對很多次只算 1 天；又寫錯就從 0 重新算。從來沒寫錯過的題目也一樣要對 3 天。只看 kinds 裡的作答（錯題重練不算）。
 * 回傳 { add(作答紀錄, 日期), known(題型), days(題型) }，作答紀錄要照時間先後 add。
 */
export function knowTracker(learnDays = 3, kinds = ['level']) {
  const st = new Map(); // 題型 → 答對的日期（最後一次寫錯以後）
  return {
    add(e, day) {
      if (!e || !kinds.includes(e.kind)) return;
      const s = cleanSkills(e.skills);
      if (!s) return;
      for (const [code, [right, wrong]] of Object.entries(s)) {
        let x = st.get(code);
        if (!x) { x = new Set(); st.set(code, x); }
        if (wrong > 0) x.clear();
        else if (right > 0) x.add(day);
      }
    },
    known: (code) => (st.get(code)?.size || 0) >= learnDays,
    days: (code) => Math.min(learnDays, st.get(code)?.size || 0),
  };
}

/** 這一場小怪的題目是不是全部都學會了。skills：這一場的題型 { 代號: [對, 錯] }；沒有題型就當作還沒學會 */
export function battleAllKnown(skills, tracker) {
  const codes = Object.keys(cleanSkills(skills) || {});
  return codes.length > 0 && !!tracker && codes.every((c) => tracker.known(c));
}

/** 搶答賽這一場答對的比例不到門檻（2026-12-07）：不給歐巴幣。e：作答紀錄（at、score、total） */
export function raceLowAccuracy(e, rules) {
  const r = rules || economyRules({});
  const at = Number(e?.at);
  return Number.isFinite(at) && at >= r.raceFrom && r.quizGameMinAccuracy > 0 && Number(e.total) > 0 && Number(e.score) < Number(e.total) * r.quizGameMinAccuracy;
}

/** 搶答賽答對幾題弱點題型（紀錄的 skills 加起來，不超過答對題數） */
export function raceWeakRight(e) {
  if (!e?.skills) return 0;
  let n = 0;
  for (const v of Object.values(e.skills)) n += Number(v?.[0]) || 0;
  return Math.max(0, Math.min(n, Math.floor(Number(e.score) || 0)));
}

/** 整理一筆作答紀錄；不合格回傳 null */
export function cleanEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const at = Number(e.at);
  const total = Math.floor(Number(e.total));
  // 測驗可以有半分（英語句子只錯大寫或標點），搶答賽是整數
  const score = e.kind === 'game' || e.kind === 'monster' ? Math.floor(Number(e.score)) : Math.round(Number(e.score) * 2) / 2;
  const kind = ['level', 'retry', 'game', 'monster'].includes(e.kind) ? e.kind : null;
  if (!kind || !Number.isFinite(at) || !(total >= 1 && total <= 200) || !(score >= 0 && score <= (kind === 'game' ? 1000 : total))) return null;
  if (typeof e.id !== 'string' || !e.id || typeof e.level !== 'string' || !e.level) return null;
  const out = { id: e.id, at, level: e.level, island: typeof e.island === 'string' ? e.island : '', score, total, kind };
  if (e.timeUp === true) out.timeUp = true;
  const blanks = e.blanks === '' || e.blanks === null || e.blanks === undefined ? NaN : Number(e.blanks);
  if (Number.isInteger(blanks) && blanks >= 0 && blanks <= Math.ceil(total - score)) out.blanks = blanks;
  // 用了幾秒、限時幾秒（熟練度的「精通」看這個；舊紀錄沒有）
  for (const k of ['used', 'limit']) {
    const v = e[k] === '' || e[k] === null || e[k] === undefined ? NaN : Number(e[k]);
    if (Number.isFinite(v) && v >= 0 && v <= 36000) out[k] = Math.round(v);
  }
  // 題型對錯（2026-12-07；以前的紀錄沒有）。搶答賽只記弱點題型的對錯
  if (e.skills && kind !== 'retry') { const sk = cleanSkills(e.skills); if (sk) out.skills = sk; }
  return out;
}

/**
 * 錯太多題（超過 wrongRates）時這一次給幾枚：全部寫完 done、時間到還沒寫完 timeUp、沒寫完就交卷 submitEarly。
 * 沒有記 blanks 的舊紀錄給 0。
 */
export function manyWrongCoins(e, rules) {
  const m = rules?.manyWrong || DEFAULTS.manyWrong;
  if (!Number.isInteger(e?.blanks)) return 0;
  if (e.blanks === 0) return m.done;
  return e.timeUp ? m.timeUp : m.submitEarly;
}

/**
 * 算出某個小孩現在有多少歐巴幣和寶石。
 * history：作答紀錄；spends：花費；bonuses：其他獎勵 [{ id, coins }]（每日登入）；rules：economyRules()；
 * islandOf(entry)：這筆是哪座島（紀錄本身有 island 就不用）
 * 回傳 { coins, gems: { math: 12 }, earned: { coins, gems }, spent: { coins, gems }, events: [{ id, coins, gems }] }
 * events 是每一筆作答各賺了多少，交卷畫面拿來顯示「獲得 +45 歐巴幣」。
 */
export function computeWallet({ history = [], spends = [], bonuses = [], rules, islandOf = () => '', dayOf = localDay }) {
  const r = rules || economyRules({});
  const list = history.map(cleanEntry).filter(Boolean).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const levels = new Map(); // 關卡代號 → { gemDay, gemBest }（寶石）
  const coinLv = new Map(); // 關卡代號 → { paid 第一次的獎勵已給多少, perfect, perfectDay, day, dayPaid }（歐巴幣，歸零後才開始記）
  const gameBest = new Map(); // 島 → 最高分（照全部紀錄算，和畫面上的個人最高紀錄一樣）
  const gameCoinsByDay = new Map();
  const gemsByDay = new Map(); // 島|日期 → 已拿幾顆
  const reset = r.coinsResetAt || 0;
  const earned = { coins: reset ? 0 : r.firstLoginGift, gems: {} };
  const rates = r.wrongRates || DEFAULTS.wrongRates;
  // 錯幾題：半對的題目當成錯一題（7.5 / 10 → 錯 3 題）
  const rateOf = (score, total) => rates[Math.ceil(total - score)] ?? 0;
  /** 這一次照錯幾題應該拿到多少（full 是全對的數字）；錯太多題時照 manyWrong，但不超過 full */
  const dueOf = (e, full) => {
    if (e.score >= e.total) return full;
    const rate = rateOf(e.score, e.total);
    return rate > 0 ? Math.floor(full * rate) : Math.min(full, mixCoins(e, r) ?? manyWrongCoins(e, r));
  };
  const events = [];
  const M = r.mastery || masteryRules({});
  const byLevel = new Map(); // 關卡代號 → 之前的作答（熟練度用）
  const retryLv = new Map(); // 關卡代號 → { hasWrong: 曾寫錯過, paidDay: 最後一次領訂正獎勵的日期 }
  const X = r.explore || DEFAULTS.explore;
  const exFrom = Number.isFinite(r.exploreFrom) ? r.exploreFrom : Infinity;
  const exLv = new Map(); // 關卡代號 → { firstAt, brave, clear, famDay, famN, taskDay }（探險新關卡）
  const exploreDays = {}; // 日期 → { task: 今天完成幾關任務, games: 今天玩幾場搶答賽, unlocked: 搶答賽解鎖了沒 }
  const exDay = (day) => (exploreDays[day] ||= { task: 0, games: 0, unlocked: false, monTask: 0 });
  // 錯題小怪（模組 B＋D）：一路記每一種題型的狀態，算「現在有沒有小怪可以打」
  const SR = r.skillRules && Array.isArray(r.skillRules.kinds) ? r.skillRules : null;
  const monFrom = Number.isFinite(r.monsterFrom) ? r.monsterFrom : Infinity;
  const skillSt = new Map(); // 題型 → { wrongAt, days: Set, learned }
  const monPaid = new Set(); // 題型|日期：打贏小怪的歐巴幣已經給過
  const stFrom = Number.isFinite(r.monsterStreakFrom) ? r.monsterStreakFrom : Infinity;
  const monWins = new Map(); // 日期 → 今天打贏幾次（2026-12-12 新規則）
  const lnFrom = Number.isFinite(r.monsterLearnedFrom) ? r.monsterLearnedFrom : Infinity;
  const know = SR ? knowTracker(SR.learnDays, SR.kinds) : null; // 每一種題目學會了沒（2026-12-15）
  /** 有沒有弱點題型今天還沒答對過（＝島上有小怪） */
  const fightable = (day) => {
    for (const x of skillSt.values()) if (x.wrongAt && !x.learned && !x.days.has(day)) return true;
    return false;
  };
  const trackSkills = (e, day) => {
    if (know) know.add(e, day);
    if (!SR || !SR.kinds.includes(e.kind) || !e.skills) return;
    for (const [code, [right, wrong]] of Object.entries(e.skills)) {
      let x = skillSt.get(code);
      if (!x) { x = { wrongAt: 0, days: new Set(), learned: false }; skillSt.set(code, x); }
      if (wrong > 0) { x.wrongAt = e.at; x.days = new Set(); x.learned = false; continue; }
      if (right > 0 && x.wrongAt) { x.days.add(day); if (x.days.size >= SR.learnDays) x.learned = true; }
    }
  };
  /** 今天的任務格子還能不能給關卡：有小怪可以打、小怪那一格還沒完成時，最後一格留給小怪 */
  const levelTaskOk = (xd, e, day) => {
    if (xd.task >= X.taskDaily) return false;
    if (!SR || e.at < monFrom || xd.monTask) return true;
    return !(xd.task >= X.taskDaily - 1 && (e.at >= stFrom || fightable(day))); // 新規則：島上一直有小怪
  };

  for (const e of list) {
    const island = e.island || islandOf(e) || '';
    const day = dayOf(e.at);
    let coins = 0;
    let gems = 0;
    const coinsCount = e.at >= reset; // 歸零以前的作答不算歐巴幣
    if (e.kind === 'monster' && e.at >= stFrom) {
      // 2026-12-12 新規則：3 題全對，每天前 monsterDailyFull 次 +monsterWin，之後每次 +monsterExtraWin；探險任務的小怪那一格照舊
      let mp = null;
      if (e.score >= e.total && e.total > 0) {
        if (e.at >= lnFrom && battleAllKnown(e.skills, know)) {
          // 2026-12-15：3 題都是學會了的題目 → +monsterLearnedWin，不限次數，不佔每天前 5 次
          if (coinsCount && r.monsterLearnedWin > 0) { coins += r.monsterLearnedWin; mp = { known: r.monsterLearnedWin }; }
        } else {
          const nWin = (monWins.get(day) || 0) + 1;
          monWins.set(day, nWin);
          const c = nWin <= r.monsterDailyFull ? r.monsterWin : r.monsterExtraWin;
          if (coinsCount && c > 0) { coins += c; mp = nWin <= r.monsterDailyFull ? { monster: c } : { learned: c }; }
        }
        const xd = exDay(day);
        if (coinsCount && X.taskPerLevel > 0 && !xd.monTask && xd.task < X.taskDaily) {
          xd.monTask = 1; xd.task += 1; coins += X.taskPerLevel; mp = { ...mp, task: X.taskPerLevel };
        }
      }
      trackSkills(e, day);
      earned.coins += coins;
      events.push(mp ? { id: e.id, coins, gems: {}, parts: mp } : { id: e.id, coins, gems: {} });
      continue;
    }
    if (e.kind === 'monster') {
      // 錯題小怪（模組 B）：3 題全對 +monsterWin（同一種題型一天一次），探險任務的小怪那一格 +taskPerLevel
      let mp = null;
      if (e.score >= e.total && e.at >= monFrom) {
        const code = Object.keys(e.skills || {})[0] || e.level;
        const learnedFight = !!(SR && skillSt.get(code)?.learned);
        if (learnedFight) {
          // 已經學會的題型（岸邊等收服的小怪）：+monsterLearnedWin，不限次數，不算探險任務
          if (coinsCount && r.monsterLearnedWin > 0) { coins += r.monsterLearnedWin; mp = { learned: r.monsterLearnedWin }; }
        } else if (coinsCount && r.monsterWin > 0 && !monPaid.has(code + '|' + day)) {
          monPaid.add(code + '|' + day);
          coins += r.monsterWin;
          mp = { monster: r.monsterWin };
        }
        const xd = exDay(day);
        if (!learnedFight && coinsCount && X.taskPerLevel > 0 && !xd.monTask && xd.task < X.taskDaily) {
          xd.monTask = 1; xd.task += 1; coins += X.taskPerLevel; mp = { ...mp, task: X.taskPerLevel };
        }
      }
      trackSkills(e, day);
      earned.coins += coins;
      events.push(mp ? { id: e.id, coins, gems: {}, parts: mp } : { id: e.id, coins, gems: {} });
      continue;
    }
    if (e.kind === 'retry') {
      // 錯題重練（2026-12-04 家長定）：retryBonusFrom 之後，同一關先寫錯過再訂正全部答對，每關每天領一次 retryPerfectDaily（不給寶石、不算進熟練度與每日次數）
      const rs = retryLv.get(e.level);
      if (coinsCount && e.at >= r.retryBonusFrom && r.retryPerfectDaily > 0 && e.score >= e.total && rs?.hasWrong && rs.paidDay !== day) {
        coins = r.retryPerfectDaily;
        rs.paidDay = day;
      }
      earned.coins += coins;
      events.push({ id: e.id, coins, gems: {} });
      continue;
    }
    let parts = null;
    if (e.kind === 'game') {
      const prev = gameBest.get(island);
      // 搶答賽（探險規則）：每天前幾場照給，之後要先寫完 1 關不是已熟練的關才給
      let locked = false;
      if (e.at >= exFrom) {
        const xd = exDay(day);
        xd.games += 1;
        locked = xd.games > X.raceFreeGames && !xd.unlocked;
        if (locked) parts = { locked: true };
      }
      // 正確率不到門檻：這一場沒有歐巴幣（寶石、最高紀錄照舊）
      const low = raceLowAccuracy(e, r);
      if (low) parts = { ...parts, lowAccuracy: true };
      const weakRight = e.at >= r.raceFrom ? raceWeakRight(e) : 0;
      if (coinsCount && !locked && !low) {
        let c = e.score * r.quizGamePerCorrect + weakRight * r.quizGameWeakBonus + (prev !== undefined && e.score > prev ? r.quizGameNewRecord : 0);
        const usedToday = gameCoinsByDay.get(day) || 0;
        c = Math.max(0, Math.min(c, r.quizGameDailyCap - usedToday));
        gameCoinsByDay.set(day, usedToday + c);
        coins += c;
      }
      if (prev === undefined || e.score > prev) gameBest.set(island, e.score);
      if (r.gemGameEvery > 0) gems += Math.floor(e.score / r.gemGameEvery);
    } else {
      let s = levels.get(e.level);
      if (!s) { s = { perfect: false, gemDay: '', gemBest: 0 }; levels.set(e.level, s); }
      const perfect = e.score >= e.total;
      if (!perfect) {
        let rs = retryLv.get(e.level);
        if (!rs) { rs = { hasWrong: false, paidDay: '' }; retryLv.set(e.level, rs); }
        rs.hasWrong = true;
      }
      if (perfect && !s.perfect) { s.perfect = true; gems += r.gemFirstPerfectBonus; }
      // 探險新關卡：這一關第一次寫的時間、寫之前的熟練度
      const mix = isMixId(e.level);
      let xs = exLv.get(e.level);
      if (!xs) { xs = { firstAt: e.at, brave: false, clear: false, famDay: '', famN: 0, taskDay: '' }; exLv.set(e.level, xs); }
      const exOn = e.at >= exFrom && !mix;
      const mBefore = mix ? null : masteryOf(byLevel.get(e.level) || [], { now: e.at, rules: M });
      const familiar = !!mBefore && (mBefore.rank === 'good' || mBefore.rank === 'master') && !mBefore.stale;
      const completed = perfect || e.blanks === 0;
      if (exOn && completed && !familiar) exDay(day).unlocked = true;
      if (coinsCount) {
        let c = coinLv.get(e.level);
        if (!c) { c = { paid: 0, perfect: false, perfectDay: '', day: '', dayPaid: 0, submitPaid: false, nDay: '', n: 0, bDay: '', bPaid: 0 }; coinLv.set(e.level, c); }
        if (e.at >= r.repeatFrom) {
          // 新規則：每次都照每題給（第一次交卷的錢只給一次），一天最多 dailyMax 次
          if (c.nDay !== day) { c.nDay = day; c.n = 0; }
          c.n += 1;
          if (!r.repeat.dailyMax || c.n <= r.repeat.dailyMax) {
            const full = r.levelFirstPerfectPerQuestion * e.total + (c.submitPaid ? 0 : r.levelFirstSubmit);
            let base = mockCoins(e, r) ?? dueOf(e, full); // 期末模擬考照分數給
            // 已熟練、精通的關（探險規則）：當天第 1 次溫習打折，第 2 次起保底幾枚
            if (exOn && familiar) {
              if (xs.famDay !== day) { xs.famDay = day; xs.famN = 0; }
              xs.famN += 1;
              base = xs.famN === 1 ? Math.floor(base * X.familiarFirstRate) : Math.min(base, X.familiarFloor);
              parts = { ...parts, familiar: xs.famN === 1 ? 'first' : 'floor' };
            }
            coins += base;
            if (perfect || rateOf(e.score, e.total) > 0) c.submitPaid = true; // 錯太多題只拿 manyWrong 的話，第一次交卷的錢留到下次
            // 不熟、該複習了：多給（每關每天一次，同一天寫更好補差額）
            if (!isMixId(e.level)) {
              const m = masteryOf(byLevel.get(e.level) || [], { now: e.at, rules: M });
              if (c.bDay !== day) { c.bDay = day; c.bPaid = 0; }
              if (needsBonus(m)) {
                const due = M.bonus + (perfect ? M.perfectBonus : 0);
                if (due > c.bPaid) { coins += due - c.bPaid; c.bPaid = due; }
              }
            }
          }
          // 探險新關卡：勇敢獎、首通開荒獎、每日探險任務（每關各一次）
          if (exOn && (!r.repeat.dailyMax || c.n <= r.repeat.dailyMax)) {
            const isNew = xs.firstAt >= exFrom;
            let taskOk = false;
            if (isNew && !xs.brave && completed) { xs.brave = true; coins += X.brave; parts = { ...parts, brave: X.brave }; taskOk = true; }
            if (isNew && !xs.clear && perfect) { xs.clear = true; coins += X.firstClear; parts = { ...parts, clear: X.firstClear }; }
            if (!taskOk && completed && needsBonus(mBefore) && xs.taskDay !== day) taskOk = true;
            const xd = exDay(day);
            if (taskOk && X.taskPerLevel > 0 && levelTaskOk(xd, e, day) && xs.taskDay !== day) {
              xd.task += 1; xs.taskDay = day; coins += X.taskPerLevel; parts = { ...parts, task: X.taskPerLevel };
            }
          }
          if (perfect && !c.perfect) { c.perfect = true; c.perfectDay = day; }
        } else if (!c.perfect) {
          // 還沒全對過：完整 = 第一次交卷 + 每題 × 題數，照錯幾題打折，補發比之前多的部分
          const full = r.levelFirstSubmit + r.levelFirstPerfectPerQuestion * e.total;
          const due = dueOf(e, full);
          if (due > c.paid) { coins += due - c.paid; c.paid = due; }
          if (perfect || rateOf(e.score, e.total) > 0) c.submitPaid = true;
          if (perfect) { c.perfect = true; c.perfectDay = day; } // 第一次全對那天，不再給「每天再全對」
        } else if (c.perfectDay !== day) {
          // 已全對過：每天一份「再全對」，一樣照錯幾題打折，當天寫更好就補差額
          if (c.day !== day) { c.day = day; c.dayPaid = 0; }
          const due = dueOf(e, r.levelRepeatPerfectDaily);
          if (due > c.dayPaid) { coins += due - c.dayPaid; c.dayPaid = due; }
        }
      }
      // 寶石：每關每天只算當天最好的一次（多答對的題數才補給）
      if (s.gemDay !== day) { s.gemDay = day; s.gemBest = 0; }
      // 寶石照分數取整數（7.5 分算 7 題）
      const whole = Math.floor(e.score);
      if (whole > s.gemBest) { gems += (whole - s.gemBest) * r.gemPerCorrect; s.gemBest = whole; }
      if (!byLevel.has(e.level)) byLevel.set(e.level, []);
      byLevel.get(e.level).push(e);
    }
    trackSkills(e, day);
    if (island && gems > 0 && r.gemDailyCapPerIsland > 0) {
      const key = island + '|' + day;
      const got = gemsByDay.get(key) || 0;
      gems = Math.max(0, Math.min(gems, r.gemDailyCapPerIsland - got));
      gemsByDay.set(key, got + gems);
    }
    if (!island) gems = 0; // 不知道是哪一科，不給寶石
    earned.coins += coins;
    if (gems) earned.gems[island] = (earned.gems[island] || 0) + gems;
    events.push(parts ? { id: e.id, coins, gems: gems ? { [island]: gems } : {}, parts } : { id: e.id, coins, gems: gems ? { [island]: gems } : {} });
  }

  // 不是作答賺的歐巴幣（每日登入獎勵、累計登入成就，engine/login.js 算好的 [{ id, coins }]）
  for (const b of Array.isArray(bonuses) ? bonuses : []) {
    earned.coins += Math.max(0, Math.floor(Number(b?.coins)) || 0);
    // 2026-12-17：潛水寶箱也會給寶石（engine/diving.js 的 diveBonuses）
    for (const [k, v] of Object.entries(obj(b?.gems))) { const n = Math.max(0, Math.floor(Number(v)) || 0); if (n) earned.gems[k] = (earned.gems[k] || 0) + n; }
  }

  const spent = { coins: 0, gems: {} };
  for (const s of spends) {
    if (!s || typeof s !== 'object') continue;
    spent.coins += Math.max(0, Math.floor(Number(s.coins)) || 0);
    for (const [k, v] of Object.entries(obj(s.gems))) spent.gems[k] = (spent.gems[k] || 0) + Math.max(0, Math.floor(Number(v)) || 0);
  }
  const gems = {};
  for (const k of new Set([...Object.keys(earned.gems), ...Object.keys(spent.gems)])) gems[k] = (earned.gems[k] || 0) - (spent.gems[k] || 0);
  return { coins: earned.coins - spent.coins, gems, earned, spent, events, exploreDays };
}

/**
 * 探險新關卡的今天狀態（畫面用）：levels 是這個小孩可以寫的關卡代號（照清單順序，不含綜合練習），
 * 回傳 { on, newIds: 還沒寫過的關, written, total, task, taskMax, games, freeGames, unlocked }
 */
export function exploreStatus({ history = [], levelIds = [], wallet, rules, now = Date.now(), dayOf = localDay, fightable = false }) {
  const r = rules || economyRules({});
  const X = r.explore || DEFAULTS.explore;
  const done = new Set(history.map(cleanEntry).filter((e) => e && e.kind === 'level' && e.at <= now).map((e) => e.level));
  const ids = levelIds.filter((id) => !isMixId(id));
  const newIds = ids.filter((id) => !done.has(id));
  const d = (wallet?.exploreDays || {})[dayOf(now)] || { task: 0, games: 0, unlocked: false, monTask: 0 };
  // 錯題小怪（模組 D）：有小怪可以打、或今天已經打敗 1 隻 → 任務是「1 關新關卡＋打敗 1 隻小怪」
  const monOn = now >= r.monsterFrom && !!r.skillRules;
  return {
    on: now >= r.exploreFrom,
    monster: monOn && (!!fightable || !!d.monTask),
    monTask: d.monTask || 0,
    newIds,
    written: ids.length - newIds.length,
    total: ids.length,
    task: d.task,
    taskMax: X.taskDaily,
    games: d.games,
    freeGames: X.raceFreeGames,
    unlocked: d.unlocked,
  };
}

/**
 * 重點科目（2026-12-07 模組 D）：sheet 是試算表「設定」的「重點科目」（["數學","英語"] 或 "數學、英語"），
 * 沒填就用 rules.explore.focusSubjects。subjects：全部科目名稱（只留認得的）。回傳科目名稱的陣列。
 */
export function focusSubjects(sheet, rules, subjects = []) {
  const known = new Set(subjects);
  const parse = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[、,，\s/／]+/) : [])
    .map((x) => String(x).trim()).filter((x) => x && (!known.size || known.has(x)));
  const fromSheet = parse(sheet);
  const list = fromSheet.length || (Array.isArray(sheet) || (typeof sheet === 'string' && sheet.trim())) ? fromSheet : parse(rules?.explore?.focusSubjects || []);
  return [...new Set(list)];
}

/**
 * 「出發探險」要先去哪裡：這座島是重點科目就先這座島；不是的話先去重點科目的島，再這座島、再別的島。
 * here：這座島的科目；all：全部科目（照島的順序）；focus：focusSubjects()。回傳科目名稱的順序。
 */
export function exploreOrder(here, all = [], focus = []) {
  const f = all.filter((s) => focus.includes(s));
  const first = focus.includes(here) ? [here, ...f.filter((s) => s !== here)] : [...f, here];
  return [...new Set([...first, ...all])];
}

/**
 * 整理這個小孩的歐巴幣和寶石收支明細（2026-12-01：點選畫面上方歐巴幣數字打開）。
 * 直接重用 computeWallet 的結果，確保明細加總與畫面上方餘額完全一致，不另存一份帳本。
 * 回傳 { wallet, rows（全部，最新在前）, earned（只看獲得）, spent（只看花費）, pendingLogin（先不領暫存） }
 */
export function walletStatement({
  history = [],
  spends = [],
  fees = [],
  login = null,
  extraBonuses = [],
  materialBuilds = [],
  materialFees = [],
  bag = null,
  rules,
  islandOf = () => '',
  dayOf = localDay,
  now = Date.now(),
  limit,
} = {}) {
  const r = rules || economyRules({});
  const max = limit !== undefined
    ? Math.max(1, Math.floor(Number(limit)) || (r.statementMax || DEFAULTS.statementMax))
    : (r.statementMax || DEFAULTS.statementMax);
  const feeList = (Array.isArray(fees) ? fees : [])
    .filter((f) => f && Math.floor(Number(f.coins)) > 0)
    .map((f) => ({ ...f, coins: Math.floor(Number(f.coins)) }));
  const spendList = Array.isArray(spends) ? spends : [];
  const extraBonusList = (Array.isArray(extraBonuses) ? extraBonuses : [])
    .filter((b) => b && (Math.floor(Number(b.coins)) > 0 || Object.values(obj(b.gems)).some((v) => Math.floor(Number(v)) > 0)));
  const bonuses = [...(Array.isArray(login?.bonuses) ? login.bonuses : []), ...extraBonusList];

  const wallet = computeWallet({
    history,
    spends: [...spendList, ...feeList.map((f) => ({ id: 'fee-' + (f.key || ''), coins: f.coins, gems: {} }))],
    bonuses,
    rules: r,
    islandOf,
    dayOf,
  });

  const evById = new Map(wallet.events.map((ev) => [ev.id, ev]));
  const rows = [];

  // 1. 見面禮（未設歸零時間才會有）
  if (!r.coinsResetAt && r.firstLoginGift > 0) {
    rows.push({ id: 'first-login-gift', dir: 'in', type: 'gift', at: 0, coins: r.firstLoginGift, gems: {} });
  }

  // 2. 作答、錯題訂正全對與搶答賽獲得的歐巴幣／寶石
  for (const raw of Array.isArray(history) ? history : []) {
    const e = cleanEntry(raw);
    if (!e) continue;
    const ev = evById.get(e.id);
    if (!ev) continue;
    const gems = ev.gems && Object.keys(ev.gems).length ? { ...ev.gems } : {};
    if (!ev.coins && !Object.keys(gems).length) continue;
    rows.push({
      id: e.id,
      dir: 'in',
      type: e.kind,
      at: e.at,
      level: e.level,
      island: e.island || islandOf(e) || '',
      score: e.score,
      total: e.total,
      coins: ev.coins,
      gems,
    });
  }

  // 3. 每日登入獎勵與累計登入成就（已領取才算入錢包）
  for (const d of Array.isArray(login?.days) ? login.days : []) {
    if (!d?.paid || !(d.coins > 0)) continue;
    rows.push({
      id: 'login-day-' + d.day,
      dir: 'in',
      type: 'login',
      at: Number(d.at) || 0,
      day: d.day,
      n: d.n,
      coins: Math.floor(d.coins),
      gems: {},
    });
  }
  for (const m of Array.isArray(login?.milestones) ? login.milestones : []) {
    if (!m?.paid || !(m.coins > 0)) continue;
    rows.push({
      id: 'login-' + m.days,
      dir: 'in',
      type: 'milestone',
      at: Number(m.at) || 0,
      day: m.day,
      days: m.days,
      coins: Math.floor(m.coins),
      gems: {},
    });
  }
  // 3b. 遊戲世界獎勵收入（例如大老二獲勝淨賺，2026-12-03）
  for (const b of extraBonusList) {
    rows.push({
      id: String(b.id || ''),
      dir: 'in',
      type: String(b.type || 'gwWin'),
      game: String(b.game || ''),
      diff: String(b.diff || ''),
      diffLabel: String(b.diffLabel || ''),
      bet: Math.floor(Number(b.bet)) || 0,
      payout: Math.floor(Number(b.payout)) || 0,
      ...(b.meters ? { meters: Math.floor(Number(b.meters)) || 0 } : {}), // 雲端快跑
      ...(b.score ? { score: Math.floor(Number(b.score)) || 0 } : {}), // 守護神彈珠台
      at: Number(b.at) || 0,
      coins: Math.floor(Number(b.coins)) || 0,
      gems: { ...obj(b.gems) },
    });
  }

  // 4. 建設與商店花費（橋、公路、寵物、道具、額度、改毛色）
  for (const s of spendList) {
    if (!s || typeof s !== 'object') continue;
    const coins = Math.max(0, Math.floor(Number(s.coins)) || 0);
    const gems = {};
    for (const [k, v] of Object.entries(obj(s.gems))) {
      const n = Math.max(0, Math.floor(Number(v)) || 0);
      if (n) gems[k] = n;
    }
    if (!coins && !Object.keys(gems).length) continue;
    rows.push({
      id: String(s.id || s.key || ''),
      dir: 'out',
      type: 'spend',
      kind: String(s.kind || ''),
      key: String(s.key || ''),
      name: String(s.name || ''),
      at: Number(s.at) || 0,
      coins,
      gems,
    });
  }

  // 5. 寵物每天的飼料和清潔費
  for (const f of feeList) {
    rows.push({
      id: 'fee-' + (f.key || ''),
      dir: 'out',
      type: 'fee',
      key: String(f.key || ''),
      name: String(f.name || ''),
      breed: String(f.breed || ''),
      days: Math.max(0, Math.floor(Number(f.days)) || 0),
      at: Number(now) || 0,
      coins: f.coins,
      gems: {},
    });
  }

  // 6. 資源（木材、石材）獲得與消費明細（2026-12-03：harvest 砍樹撿石頭、craft 魔杖蓋建築、bag 尚未同步袋子）
  const matTotals = {
    wood: 0,
    stone: 0,
    earned: { wood: 0, stone: 0 },
    spent: { wood: 0, stone: 0 },
  };
  for (const r of rows) r.group = 'money';
  for (const b of Array.isArray(materialBuilds) ? materialBuilds : []) {
    if (!b || typeof b !== 'object') continue;
    if (b.kind !== 'harvest' && b.kind !== 'craft') continue;
    const wood = Math.max(0, Math.floor(Number(b.gems?.wood)) || 0);
    const stone = Math.max(0, Math.floor(Number(b.gems?.stone)) || 0);
    if (!wood && !stone) continue;
    const isIn = b.kind === 'harvest';
    if (isIn) {
      matTotals.earned.wood += wood;
      matTotals.earned.stone += stone;
    } else {
      matTotals.spent.wood += wood;
      matTotals.spent.stone += stone;
    }
    const materials = {};
    if (wood) materials.wood = wood;
    if (stone) materials.stone = stone;
    rows.push({
      id: String(b.id || b.key || ''),
      dir: isIn ? 'in' : 'out',
      type: isIn ? 'harvest' : 'craft',
      group: 'material',
      kind: b.kind,
      key: String(b.key || ''),
      name: String(b.name || ''),
      at: Number(b.at) || 0,
      coins: 0,
      gems: {},
      materials,
    });
  }
  // 收服的海洋寵物每天吃的木材石材（2026-12-09，engine/seapets.js 的 seaFees().pets）：一隻一列
  for (const f of Array.isArray(materialFees) ? materialFees : []) {
    const wood = Math.max(0, Math.floor(Number(f?.wood)) || 0);
    const stone = Math.max(0, Math.floor(Number(f?.stone)) || 0);
    if (!wood && !stone) continue;
    matTotals.spent.wood += wood;
    matTotals.spent.stone += stone;
    const materials = {};
    if (wood) materials.wood = wood;
    if (stone) materials.stone = stone;
    rows.push({
      id: 'seafee-' + String(f.key || ''),
      dir: 'out',
      type: 'seaFee',
      group: 'material',
      key: String(f.key || ''),
      name: String(f.name || ''),
      days: Math.max(0, Math.floor(Number(f.days)) || 0),
      at: Number(now) || 0,
      coins: 0,
      gems: {},
      materials,
    });
  }
  const bagWood = Math.max(0, Math.floor(Number(bag?.wood)) || 0);
  const bagStone = Math.max(0, Math.floor(Number(bag?.stone)) || 0);
  if (bagWood || bagStone) {
    matTotals.earned.wood += bagWood;
    matTotals.earned.stone += bagStone;
    const materials = {};
    if (bagWood) materials.wood = bagWood;
    if (bagStone) materials.stone = bagStone;
    rows.push({
      id: 'harvest-bag',
      dir: 'in',
      type: 'harvestBag',
      group: 'material',
      at: Number(now) || Number(bag?.since) || 0,
      coins: 0,
      gems: {},
      materials,
    });
  }
  matTotals.wood = matTotals.earned.wood - matTotals.spent.wood;
  matTotals.stone = matTotals.earned.stone - matTotals.spent.stone;

  // 最新的排最上面；同時間用 id 穩定排序
  rows.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));

  const sliceGroup = (list) => {
    const ins = list.filter((x) => x.dir === 'in');
    const outs = list.filter((x) => x.dir === 'out');
    return {
      totalRows: list.length,
      totalEarned: ins.length,
      totalSpent: outs.length,
      rows: list.slice(0, max),
      earned: ins.slice(0, max),
      spent: outs.slice(0, max),
    };
  };
  const allGrp = sliceGroup(rows);
  const moneyGrp = sliceGroup(rows.filter((x) => x.group === 'money'));
  const matGrp = sliceGroup(rows.filter((x) => x.group === 'material'));

  return {
    wallet,
    materials: matTotals,
    limit: max,
    totalRows: allGrp.totalRows,
    totalEarned: allGrp.totalEarned,
    totalSpent: allGrp.totalSpent,
    truncated: rows.length > max,
    rows: allGrp.rows,
    earned: allGrp.earned,
    spent: allGrp.spent,
    byGroup: {
      all: allGrp,
      money: moneyGrp,
      material: matGrp,
    },
    pendingLogin: Math.max(0, Math.floor(Number(login?.pending)) || 0),
  };
}

/**
 * 如果現在交出 entry（{ level, island, score, total, kind }），會拿到多少？畫面上「這一關全對 +45」用。
 * 照 computeWallet 一樣的規則算（把它當成最新的一筆），所以補差額、每天上限、歸零都會算進去。
 */
export function previewEarn({ history = [], rules, islandOf = () => '', dayOf = localDay, entry, now = Date.now() }) {
  const id = '~preview';
  const w = computeWallet({ history: [...history, { ...entry, id, at: now }], rules, islandOf, dayOf });
  const ev = w.events.find((x) => x.id === id);
  return ev ? { coins: ev.coins, gems: ev.gems } : { coins: 0, gems: {} };
}

/**
 * 現在要開始寫 levelId：第幾次、全對過沒有、限時打幾折、今天寫了幾次、能不能開始。
 * history：這個小孩的作答紀錄；回傳 { nth, perfectBefore, rate, today, dailyMax, blocked }
 * 「第幾次」= 這一關的測驗總次數（含沒全對的、含舊規則的，不含錯題重練）＋ 1。
 * rate：全對過以後 repeat.rate（9 折）；第 lateFrom 次起 lateRate（8 折）；沒全對過 1。
 * blocked：今天已經寫了 dailyMax 次（新規則開始以後才擋）。
 */
export function repeatInfo({ history = [], levelId, rules, now = Date.now(), dayOf = localDay }) {
  const r = rules || economyRules({});
  const rp = r.repeat || DEFAULTS.repeat;
  const list = history.map(cleanEntry).filter((e) => e && e.kind === 'level' && e.level === levelId && e.at <= now);
  const nth = list.length + 1;
  const perfectBefore = list.some((e) => e.score >= e.total);
  const rate = !perfectBefore ? 1 : nth >= rp.lateFrom ? rp.lateRate : rp.rate;
  const today = list.filter((e) => dayOf(e.at) === dayOf(now)).length;
  const on = now >= r.repeatFrom;
  return { nth, perfectBefore, rate: on ? rate : 1, today, dailyMax: rp.dailyMax, blocked: on && rp.dailyMax > 0 && today >= rp.dailyMax };
}

/** 夠不夠付 price（{ coins, gems }）；回傳 { ok, short: { coins, gems } } 差多少 */
export function canAfford(wallet, price) {
  const short = { coins: Math.max(0, (price?.coins || 0) - wallet.coins), gems: {} };
  for (const [k, v] of Object.entries(obj(price?.gems))) {
    const lack = v - (wallet.gems[k] || 0);
    if (lack > 0) short.gems[k] = lack;
  }
  return { ok: short.coins === 0 && !Object.keys(short.gems).length, short };
}

/**
 * 某個小孩的作答紀錄本。storage 要有 load() / save(obj)（和 engine/progress.js 一樣）。
 * 資料格式：{ 小孩: [entry, …] }
 */
export function createLedger(storage) {
  let data = obj(storage.load());
  const listOf = (kid) => (Array.isArray(data[kid]) ? data[kid] : []);
  return {
    history: (kid) => listOf(kid).slice(),
    /** 這台裝置剛交的卷 */
    add(kid, entry) {
      const e = cleanEntry(entry);
      if (!kid || !e || listOf(kid).some((x) => x.id === e.id)) return false;
      data = { ...data, [kid]: [...listOf(kid), e] };
      storage.save(data);
      return true;
    },
    /** 合併試算表回傳的作答紀錄（同一個 id 只留一筆）。回傳有沒有多出新的 */
    merge(kid, remote) {
      if (!kid || !Array.isArray(remote)) return false;
      const have = new Set(listOf(kid).map((x) => x.id));
      const extra = [];
      for (const r of remote) {
        const e = cleanEntry(r);
        if (e && !have.has(e.id)) { have.add(e.id); extra.push(e); }
      }
      if (!extra.length) return false;
      data = { ...data, [kid]: [...listOf(kid), ...extra] };
      storage.save(data);
      return true;
    },
  };
}

/** 一筆作答的唯一編號（和送到試算表的一樣） */
export function newEntryId(now = Date.now(), rand = Math.random) {
  return now + '-' + rand().toString(36).slice(2, 8);
}

function obj(x) { return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; }
