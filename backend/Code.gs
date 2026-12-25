// 考卷補分站：進度後台（貼到 Google 試算表的 Apps Script 裡）
// 五個工作表：「帳號」放小孩名字和密碼，「設定」是爸媽可以調整的規則，
// 「進度」是每一關的最佳成績，「作答紀錄」是每一次作答（測驗和搶答賽），
// 「建設」是蓋了哪些橋和公路、買了哪些寵物、寶箱裡拿到的裝備、花了多少歐巴幣（第一次有人蓋橋時會自動建立）。
// 寵物的「名稱」欄是小孩取的名字；每天的飼料和清潔費由網站從買的那一天算，不另外記。
// 「錯題本」是答錯的題目，一題一列（2026-12-25；第一次有人答錯時會自動建立，網站不會讀回去）。
// 「登入」是那一天有來玩，一天一筆；每日登入獎勵由網站從這些紀錄算，不另外記。

const ACCOUNTS = '帳號';
const PARENT_ACCOUNT = '家長';
const SETTINGS = '設定';
const PROGRESS = '進度';
const LOG = '作答紀錄';
const BUILDS = '建設';
const BUILD_HEADERS = ['時間', '小孩', '類型', '代號', '名稱', '歐巴幣', '寶石', '編號'];
const WRONGS = '錯題本';
const WRONG_HEADERS = ['時間', '小孩', '關卡名稱', '類型', '第幾題', '題型', '題目', '小孩寫的答案', '正確答案', '編號'];
const BOARD = '留言板';
const BOARD_HEADERS = ['時間', '日期', '作者', '身分', '文字', '手寫資料', '編號'];
// 建設的「類型」對應網站的 kind
// 「登入」是那一天有來玩（網站照這個算每日登入獎勵），一天一筆，歐巴幣欄是 0
// 「裝備」是寶箱裡拿到的東西（代號 item-frisbee 是飛盤），歐巴幣欄是 0
// 「額度」是商店買的增加寵物額度（代號 slot-1、slot-2…）；「造型」是改寵物顏色（代號 look-…，寶石欄是花的鑽石）；
// 商店買的裝備（寵物鈴鐺 item-bell）一樣是「裝備」，歐巴幣欄是價錢（2026-11-29）
// 2026-11-29：「材料」是撿到的木材石材（寶石欄寫 {"wood":30,"stone":10}，是拿到的、不是花掉的）；
// 「建築」「擺放」給之後的魔杖蓋建築用（建築的寶石欄是花掉的木材石材）
const BUILD_KINDS = { '橋': 'bridge', '公路': 'road', '寵物': 'pet', '登入': 'login', '裝備': 'item', '額度': 'slot', '造型': 'look', '材料': 'harvest', '建築': 'craft', '擺放': 'place' };
// 2026-12-07：第 12 欄「題型對錯」，寫 {"題型代號":[答對幾題,答錯幾題]}（弱點題型用；只有整關和綜合練習有，以前的紀錄空白）
const LOG_HEADERS = ['時間', '小孩', '關卡代號', '關卡名稱', '答對', '題數', '用時（秒）', '時間到', '類型', '編號', '沒寫題數', '題型對錯'];
// 作答紀錄的「類型」對應網站帳本的 kind（歐巴幣、寶石照這個算）
const KINDS = { '整關': 'level', '錯題重練': 'retry', '搶答賽': 'game', '錯題小怪': 'monster' }; // 錯題小怪：2026-12-07 模組 B

// 設定項目：程式用的代號、表上的名稱、預設值、可以填的值
const SETTING_DEFS = [
  { key: 'cards', label: '學習卡開放', def: '測驗後', allowed: ['一開始', '測驗後', '全對後'] },
  { key: 'gamePool', label: '搶答賽題目', def: '測驗後', allowed: ['一開始', '測驗後', '全對後'] },
  { key: 'gameSeconds', label: '搶答賽秒數', def: 60, min: 30, max: 300 },
  { key: 'wrongPenalty', label: '搶答答錯扣秒', def: 3, min: 0, max: 10 },
  // 重點科目（2026-12-07 模組 D）：可以填好幾科，用頓號隔開，例如「數學、英語」；空白 = 沒有重點科目
  { key: 'focus', label: '重點科目', def: '', list: ['數學', '英語', '國語', '社會', '自然'] }
];

// 第一次使用時手動執行一次：建立工作表（重複執行不會覆蓋已填的內容）
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const a = sheet_(ss, ACCOUNTS, ['小孩', '密碼（爸媽在這一欄設定）']);
  a.getRange('B:B').setNumberFormat('@');
  if (a.getLastRow() < 2) a.getRange(2, 1, 3, 1).setValues([['姐姐'], ['妹妹'], [PARENT_ACCOUNT]]);
  const s = sheet_(ss, SETTINGS, ['設定', '姐姐', '妹妹', '可以填的值']);
  if (s.getLastRow() < 2) {
    s.getRange(2, 1, SETTING_DEFS.length, 4).setValues(SETTING_DEFS.map(function (d) {
      const hint = settingHint_(d);
      return [d.label, d.def, d.def, hint];
    }));
  }
  sheet_(ss, PROGRESS, ['小孩', '關卡代號', '關卡名稱', '最佳答對', '題數', '最佳用時（秒）', '挑戰次數', '最後作答時間']);
  const log = sheet_(ss, LOG, LOG_HEADERS);
  if (!String(log.getRange(1, 10).getValue())) log.getRange(1, 10).setValue('編號'); // 舊的表補上第 10 欄
  sheet_(ss, BUILDS, BUILD_HEADERS);
  sheet_(ss, BOARD, BOARD_HEADERS);
  sheet_(ss, WRONGS, WRONG_HEADERS);
  secret_();
}

function settingHint_(d) {
  if (d.list) return '可以填好幾科，用「、」隔開：' + d.list.join('、') + '（空白 = 沒有）';
  return d.allowed ? d.allowed.join('／') : d.min + '～' + d.max;
}

// 讀出某個小孩的設定；欄位空白或填錯就用預設值
function settings_(name) {
  const out = {};
  SETTING_DEFS.forEach(function (d) { out[d.key] = d.list ? [] : d.def; });
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SETTINGS);
  if (!sh) return out;
  let rows = sh.getDataRange().getDisplayValues();
  // 新加的設定（例如 2026-12-07 的「重點科目」）：表上還沒有這一行就自動補上，爸媽直接在表上填
  const have = rows.map(function (r) { return String(r[0]).trim(); });
  const add = SETTING_DEFS.filter(function (d) { return have.indexOf(d.label) < 0; });
  if (add.length && rows.length >= 1) {
    const width = rows[0].length;
    add.forEach(function (d) {
      const row = [];
      for (let c = 0; c < width; c++) row.push('');
      row[0] = d.label;
      for (let c = 1; c < width; c++) row[c] = String(rows[0][c]).trim() === '可以填的值' ? settingHint_(d) : (d.list ? '' : d.def);
      sh.appendRow(row);
    });
    rows = sh.getDataRange().getDisplayValues();
  }
  const col = rows[0].map(function (h) { return String(h).trim(); }).indexOf(name);
  if (col < 0) return out;
  for (let i = 1; i < rows.length; i++) {
    const d = SETTING_DEFS.filter(function (x) { return x.label === String(rows[i][0]).trim(); })[0];
    if (!d) continue;
    const v = String(rows[i][col]).trim();
    if (d.list) {
      out[d.key] = v.split(/[、,，\s\/／]+/).filter(function (x, k, a) { return d.list.indexOf(x) >= 0 && a.indexOf(x) === k; });
    } else if (d.allowed) {
      if (d.allowed.indexOf(v) >= 0) out[d.key] = v;
    } else {
      const n = Number(v);
      if (v !== '' && isFinite(n) && n >= d.min && n <= d.max) out[d.key] = Math.round(n);
    }
  }
  return out;
}

function doGet() {
  return ContentService.createTextOutput('考卷補分站的進度後台運作中');
}

function doPost(e) {
  let out;
  try {
    out = handle_(JSON.parse(e.postData.contents));
  } catch (err) {
    out = { ok: false, error: 'bad' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(d) {
  // 家長驗證碼（國語造詞／造句檢核用，2026-12-02）：在「帳號」工作表新增一列「家長」與密碼即可，不回傳密碼
  if (d.action === 'verifyParent') {
    const ppw = password_(PARENT_ACCOUNT);
    if (ppw === null || !ppw) return { ok: false, error: 'nopw' };
    if (String(d.password || '').trim() !== ppw) {
      Utilities.sleep(500);
      return { ok: false, error: 'auth' };
    }
    return { ok: true };
  }

  const name = String(d.name || '').trim();
  const pw = password_(name);
  if (pw === null) {
    Utilities.sleep(500);
    return { ok: false, error: 'auth' };
  }
  if (!pw) return { ok: false, error: 'nopw' };
  const tok = token_(name, pw);

  if (d.action === 'login') {
    if (String(d.password || '') !== pw) {
      Utilities.sleep(500);
      return { ok: false, error: 'auth' };
    }
    return { ok: true, token: tok, progress: progress_(name), settings: settings_(name), history: history_(name), builds: builds_(name), family: familyBuilds_(name), notes: notes_() };
  }
  if (d.token !== tok) return { ok: false, error: 'auth' };
  if (d.action === 'load') return { ok: true, progress: progress_(name), settings: settings_(name), history: history_(name), builds: builds_(name), family: familyBuilds_(name), notes: notes_() };
  if (d.action === 'save') return save_(name, d);
  if (d.action === 'build') return build_(name, d);
  if (d.action === 'note') return addNote_(name, d);
  return { ok: false, error: 'bad' };
}

function save_(name, d) {
  const level = String(d.level || '');
  // 分數可以有半分（英語句子拼字對、只錯大寫或標點得一半，2026-11-28 加），四捨五入到 0.5
  const score = Math.round(Number(d.score) * 2) / 2;
  const total = Math.floor(Number(d.total));
  const used = Math.floor(Number(d.used));
  if (!/^[a-z0-9-]{1,60}$/.test(level)) return { ok: false, error: 'bad' };
  if (!(total >= 1 && total <= 200 && score >= 0 && score <= total && used >= 0 && used <= 36000)) {
    return { ok: false, error: 'bad' };
  }
  const levelName = clean_(d.levelName);
  const game = d.kind === 'game';
  if (game !== /^game-/.test(level)) return { ok: false, error: 'bad' };
  // 錯題小怪（2026-12-07 模組 B）：代號是 mon-題型，不記進「進度」工作表
  const monster = d.kind === 'monster';
  if (monster !== /^mon-/.test(level)) return { ok: false, error: 'bad' };
  const retry = !game && !monster && d.retry === true;
  const kind = game ? '搶答賽' : monster ? '錯題小怪' : retry ? '錯題重練' : '整關';
  const id = /^[\w-]{1,40}$/.test(String(d.id || '')) ? String(d.id) : '';
  // 沒寫幾題（2026-11-28 加：錯 3 題以上時，寫完、時間到、沒寫完就交卷給的歐巴幣不一樣）；舊版網站沒送就空白
  const blanks = Number(d.blanks);
  const blanksCell = !game && !monster && Number.isInteger(blanks) && blanks >= 0 && blanks <= Math.ceil(total - score) ? blanks : '';
  // 題型對錯（2026-12-07）：整關和綜合練習記每一題；搶答賽只記弱點題型（答對的多給歐巴幣）；錯題重練不記；舊版網站沒送就空白
  const skillsCell = !retry ? skills_(d.skills) : '';
  const now = new Date();
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const log = ss.getSheetByName(LOG);
    // 同一個編號已經存過（例如上次其實存好了、但網路斷了沒收到回覆）就不再存一次
    if (id && log.getLastRow() > 1 && log.getRange(2, 10, log.getLastRow() - 1, 1).getDisplayValues().some(function (r) { return r[0] === id; })) {
      return { ok: true, progress: progress_(name), history: history_(name) };
    }
    if (log.getRange(1, 11).getValue() === '') log.getRange(1, 11).setValue(LOG_HEADERS[10]); // 舊的工作表補上「沒寫題數」標題
    if (log.getRange(1, 12).getValue() === '') log.getRange(1, 12).setValue(LOG_HEADERS[11]); // 舊的工作表補上「題型對錯」標題
    log.appendRow([now, name, level, levelName, score, total, used, d.timeUp === true ? '是' : '', kind, id, blanksCell, skillsCell]);
    // 錯題本寫不進去也不能影響成績
    if (!game && !monster) { try { wrongs_(ss, d.wrongs, [now, name, levelName, kind], id); } catch (err) { console.error(err); } }
    if (!retry && !monster) {
      const sh = ss.getSheetByName(PROGRESS);
      const rows = sh.getDataRange().getValues();
      let at = -1;
      for (let i = 1; i < rows.length; i++) {
        if (String(rows[i][0]) === name && String(rows[i][1]) === level) { at = i; break; }
      }
      if (at < 0) {
        sh.appendRow([name, level, levelName, score, total, used, 1, now]);
      } else {
        const best = Number(rows[at][3]) || 0;
        const bestUsed = Number(rows[at][5]) || 0;
        const tries = (Number(rows[at][6]) || 0) + 1;
        const better = score > best || (score === best && used < bestUsed);
        const row = better
          ? [name, level, levelName, score, total, used, tries, now]
          : [name, level, rows[at][2], best, rows[at][4], bestUsed, tries, now];
        sh.getRange(at + 1, 1, 1, 8).setValues([row]);
      }
    }
  } finally {
    lock.releaseLock();
  }
  return { ok: true, progress: progress_(name), history: history_(name), builds: builds_(name), family: familyBuilds_(name) };
}

// 蓋橋、蓋公路、買寵物：記到「建設」工作表。同一個編號、或同一個小孩已經蓋過同一個代號，就不再記
// （兩台裝置都按了蓋同一座橋，只算一次）。餘額由網站從作答紀錄算，這裡只記花了多少。
function build_(name, d) {
  const kind = String(d.kind || '');
  const type = Object.keys(BUILD_KINDS).filter(function (k) { return BUILD_KINDS[k] === kind; })[0];
  const key = String(d.key || '');
  const coins = Math.floor(Number(d.coins));
  const id = String(d.id || '');
  if (!type || !/^[a-z0-9-]{1,60}$/.test(key) || !/^[\w-]{1,40}$/.test(id) || !(coins >= 0 && coins <= 100000)) return { ok: false, error: 'bad' };
  const gems = {};
  const raw = d.gems && typeof d.gems === 'object' ? d.gems : {};
  Object.keys(raw).slice(0, 10).forEach(function (k) {
    const n = Math.floor(Number(raw[k]));
    if (/^[a-z0-9-]{1,30}$/.test(k) && n > 0 && n <= 100000) gems[k] = n;
  });
  const at = Number(d.at);
  const when = isFinite(at) && at > 0 ? new Date(at) : new Date();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(ss, BUILDS, BUILD_HEADERS);
    const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 8).getDisplayValues() : [];
    // 公路是兩人共有，但照樣記在蓋的人名下：兩台裝置沒連網時兩個人都蓋了，兩筆都記（兩個人都扣錢，和網站上看到的一樣）
    const dup = rows.some(function (r) { return r[7] === id || (r[1] === name && r[3] === key); });
    if (!dup) sh.appendRow([when, name, type, key, clean_(d.keyName), coins, Object.keys(gems).length ? JSON.stringify(gems) : '', id]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, builds: builds_(name), family: familyBuilds_(name) };
}

// 故事島家庭留言板（2026-12-03 家長決定）：支援文字與手寫筆畫 JSON，跨裝置共用。同一個編號只存一次。
function addNote_(name, d) {
  const id = String(d.id || '').trim();
  const day = String(d.day || '').trim();
  const role = d.role === 'parent' ? 'parent' : 'kid';
  const author = clean_(d.author || name).slice(0, 24);
  const text = cleanNoteText_(d.text);
  let inkStr = '';
  if (d.ink && typeof d.ink === 'object') {
    inkStr = JSON.stringify(d.ink);
  } else if (typeof d.ink === 'string' && d.ink.trim()) {
    inkStr = d.ink.trim();
  }
  if (inkStr && (inkStr.length > 46000 || inkStr.charAt(0) !== '{')) return { ok: false, error: 'bad' };
  if (!/^[\w-]{1,40}$/.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !author || (!text && !inkStr)) {
    return { ok: false, error: 'bad' };
  }
  const at = Number(d.at);
  const when = isFinite(at) && at > 0 ? new Date(at) : new Date();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(ss, BOARD, BOARD_HEADERS);
    const dup = sh.getLastRow() > 1 && sh.getRange(2, 7, sh.getLastRow() - 1, 1).getDisplayValues().some(function (r) { return r[0] === id; });
    if (!dup) sh.appendRow([when, day, author, role === 'parent' ? '家長' : '小孩', text, inkStr, id]);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, notes: notes_() };
}

// 讀出全部家庭留言（最新 400 則），讓爸爸和小孩在不同裝置都能看到
function notes_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BOARD);
  if (!sh || sh.getLastRow() < 2) return [];
  const total = sh.getLastRow() - 1;
  const start = Math.max(2, sh.getLastRow() - 400 + 1);
  const rows = sh.getRange(start, 1, sh.getLastRow() - start + 1, 7).getValues();
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const at = r[0] instanceof Date ? r[0].getTime() : new Date(r[0]).getTime();
    const day = r[1] instanceof Date ? Utilities.formatDate(r[1], Session.getScriptTimeZone() || 'Asia/Taipei', 'yyyy-MM-dd') : String(r[1] || '').trim();
    const author = String(r[2] || '').trim();
    const role = String(r[3] || '').trim() === '家長' ? 'parent' : 'kid';
    const text = String(r[4] || '');
    const inkRaw = String(r[5] || '').trim();
    const id = String(r[6] || '').trim() || ('note-' + at + '-' + (start + i));
    if (!isFinite(at) || !author || (!text && !inkRaw)) continue;
    let ink = null;
    if (inkRaw) { try { ink = JSON.parse(inkRaw); } catch (err) { ink = null; } }
    if (!text && !ink) continue;
    out.push({ id: id, at: at, day: day, author: author, role: role, text: text, ink: ink });
  }
  return out;
}

function cleanNoteText_(v) {
  return String(v || '').replace(/\r\n?/g, '\n').trim().slice(0, 300).replace(/^[=+\-@]+/, '');
}

// 某個小孩蓋過的東西，給網站畫橋、扣歐巴幣
function builds_(name) {
  return buildRows_(function (who) { return who === name; })[name] || [];
}

// 家裡其他小孩蓋過的東西（公路是兩人共有，對方的橋要畫在對方的群島上）。
// 只回傳建設本身（蓋了哪座橋、花多少），不回傳成績和密碼。回傳 { 妹妹: [...] }
function familyBuilds_(name) {
  return buildRows_(function (who) { return who !== name; }, true);
}

function buildRows_(want, noLogin) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BUILDS);
  if (!sh || sh.getLastRow() < 2) return {};
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues();
  const all = {};
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const who = String(r[1]);
    if (!who || !want(who)) continue;
    const out = all[who] || (all[who] = []);
    const kind = BUILD_KINDS[String(r[2])];
    const at = r[0] instanceof Date ? r[0].getTime() : new Date(r[0]).getTime();
    if (!kind || !isFinite(at)) continue;
    if (noLogin && kind === 'login') continue; // 對方哪幾天來玩不用給
    let gems = {};
    try { gems = r[6] ? JSON.parse(String(r[6])) : {}; } catch (err) { gems = {}; }
    const item = { id: String(r[7] || '') || 'row-' + at + '-' + r[3], at: at, kind: kind, key: String(r[3]), coins: Number(r[5]) || 0, gems: gems };
    if (kind === 'pet') item.name = String(r[4] || '').slice(0, 40); // 寵物的名字
    out.push(item);
  }
  return all;
}

// 某個小孩的每一次作答，給網站算歐巴幣和寶石。沒有編號的舊紀錄用「時間＋關卡」當編號
function history_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LOG);
  if (!sh || sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 12).getValues();
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (String(r[1]) !== name) continue;
    const kind = KINDS[String(r[8])];
    const at = r[0] instanceof Date ? r[0].getTime() : new Date(r[0]).getTime();
    if (!kind || !isFinite(at)) continue;
    const e = { id: String(r[9] || '') || 'row-' + at + '-' + r[2], at: at, level: String(r[2]), score: Number(r[4]) || 0, total: Number(r[5]) || 0, kind: kind };
    if (String(r[7]) === '是') e.timeUp = true;
    if (r[10] !== '' && r[10] !== null && isFinite(Number(r[10]))) e.blanks = Number(r[10]);
    if (r[6] !== '' && r[6] !== null && isFinite(Number(r[6]))) e.used = Number(r[6]); // 用時（熟練度的「精通」看這個，2026-12-01）
    if (r[11]) { try { e.skills = JSON.parse(String(r[11])); } catch (err) { /* 壞掉的就當沒有 */ } } // 題型對錯（2026-12-07）
    out.push(e);
  }
  return out;
}

function progress_(name) {
  const rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PROGRESS).getDataRange().getValues();
  const out = {};
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === name) {
      out[String(rows[i][1])] = { best: Number(rows[i][3]) || 0, total: Number(rows[i][4]) || 0, used: Number(rows[i][5]) || 0 };
    }
  }
  return out;
}

// 找不到這個小孩回傳 null；找到但還沒設定密碼回傳空字串
function password_(name) {
  if (!name) return null;
  const rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ACCOUNTS).getDataRange().getDisplayValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === name) return String(rows[i][1]).trim();
  }
  return null;
}

function token_(name, pw) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, name + '|' + pw + '|' + secret_(), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}

function secret_() {
  const p = PropertiesService.getScriptProperties();
  let v = p.getProperty('SECRET');
  if (!v) {
    v = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('SECRET', v);
  }
  return v;
}

function sheet_(ss, name, headers) {
  let s = ss.getSheetByName(name);
  if (!s) s = ss.insertSheet(name);
  if (s.getLastRow() === 0) {
    s.appendRow(headers);
    s.setFrozenRows(1);
  }
  return s;
}

// 題型對錯：{ 題型代號: [答對, 答錯] } 整理成 JSON 文字；不合格的題型丟掉，一個都沒有回傳空白
function skills_(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return '';
  const out = {};
  let n = 0;
  Object.keys(v).forEach(function (k) {
    const x = v[k];
    if (n >= 60 || !/^[a-z0-9-]{1,60}$/.test(k) || !Array.isArray(x) || x.length !== 2) return;
    const r = Number(x[0]);
    const w = Number(x[1]);
    if (!(Math.floor(r) === r && Math.floor(w) === w && r >= 0 && w >= 0 && r <= 200 && w <= 200 && r + w > 0)) return;
    out[k] = [r, w];
    n++;
  });
  return n ? JSON.stringify(out) : '';
}

// 錯題本：一題一列，一次寫進去。前面加 ' 是告訴試算表「這是文字」，3/7 才不會變成日期、-5 和 =… 也不會被當成公式
function wrongs_(ss, list, head, id) {
  if (!Array.isArray(list) || !list.length) return;
  const cell = function (v, max) {
    const s = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
    return s ? "'" + s : '';
  };
  const rows = list.slice(0, 60).filter(function (x) { return x && typeof x === 'object' && x.q; }).map(function (x) {
    const n = Math.floor(Number(x.n));
    return head.concat([n >= 1 && n <= 200 ? n : '', cell(x.skill, 60), cell(x.q, 500), cell(x.given, 120) || '（沒寫）', cell(x.right, 120), id]);
  });
  if (!rows.length) return;
  const sh = sheet_(ss, WRONGS, WRONG_HEADERS);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, WRONG_HEADERS.length).setValues(rows);
}

// 寫進試算表前先整理文字，避免被當成公式
function clean_(v) {
  return String(v || '').slice(0, 80).replace(/^[=+\-@\s]+/, '');
}
