// 用 Node 跑：node tests/news.test.mjs
// 版本更新公告：讀 content/updates.md、今天要不要跳（有新版時每天第一次跳，最多連跳 showDays 天）、歷史清單分頁
import { readFileSync } from 'node:fs';
import { newsRules, parseUpdates, readSeen, newsToShow, historyPage, NEWS_DEFAULTS } from '../engine/news.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const conf = JSON.parse(readFileSync(new URL('../config/updates.json', import.meta.url), 'utf8'));
const rules = newsRules(conf);
const src = readFileSync(new URL('../' + rules.file, import.meta.url), 'utf8');
const list = parseUpdates(src);

// ---------- 設定 ----------
ok(rules.file === 'content/updates.md' && rules.showDays === 3 && rules.historyMax === 10, '設定檔：' + JSON.stringify(rules));
ok(JSON.stringify(newsRules({ showDays: -1, historyMax: 'x', file: '../secret.md' })) === JSON.stringify(NEWS_DEFAULTS), '不合理的數字和路徑用預設');
ok(newsRules({ showDays: 0 }).showDays === 0, 'showDays 0 = 不自己跳');
ok(newsRules({ file: 'http://evil.test/a.md' }).file === NEWS_DEFAULTS.file, '不能讀別的網站');

// ---------- 讀真的公告檔 ----------
ok(list.length >= 8, '公告有 ' + list.length + ' 版');
ok(list[0].date >= '2026-12-01', '最上面是最新的一版：' + list[0].id);
const v0 = list.find((v) => v.id === '2026-11-30 遊樂設施開放了！') || list[0]; // 11/30 那一版的內容（家長改過的句子）
ok(v0.id === '2026-11-30 遊樂設施開放了！' && v0.date === '2026-11-30' && v0.m === 11 && v0.d === 30 && v0.title === '遊樂設施開放了！', '11/30 那一版：' + v0.id);
ok(v0.items.length === 4 && v0.items[0].head === '盪鞦韆' && v0.items[0].text.startsWith('坐上去以後'), '第一項「盪鞦韆：…」分成粗體和內容');
ok(v0.items[3].head === '怎麼蓋' && v0.items[3].text === '當你蓋好四座橋，就會得到斧頭、鏟子和魔杖。要先用斧頭和鏟子取得木材和石材，累積到一定的量，就能用魔杖把它們蓋出來囉！', '家長改的那一句：' + v0.items[3].text);
const i30 = list.indexOf(v0); // 11/30 那一版後面接著是 11/29 晚上（同一天兩版）
ok(list[i30 + 1].title === '晚上 斧頭、鏟子和魔杖' && list[i30 + 1].date === '2026-11-29', '同一天兩版：' + list[i30 + 1].id + '／' + list[i30 + 2].id);
ok(new Set(list.map((v) => v.id)).size === list.length, '每一版的 id 不重複');
ok(list.every((v, i) => i === 0 || v.date <= list[i - 1].date), '最新的在最上面');
ok(!src.includes('## 日期') || list.every((v) => !v.title.includes('日期')), '說明裡的「## 日期 標題」（在註解裡）不會變成一版');
ok(list.every((v) => v.items.every((it) => it.text.length > 0)), '每一項都有內容');

// ---------- 解析的細節 ----------
const t = parseUpdates([
  '# 標題',
  '<!-- ## 2026-01-01 註解裡的 -->',
  '## 2026-1-5 新年快樂',
  '- 第一項：內容一',
  '  接著寫的字',
  '- 沒有冒號的一項',
  '- 冒號太後面的一項一二三四五六七八九十一二三：內容',
  '',
  '## 2026-01-05 新年快樂',
  '- 重複的不要',
  '## 2026-01-03 沒有項目的不要',
  '## 不是日期',
  '- 不是任何一版的',
  '## 2026-01-02',
  '* 只有日期也可以',
].join('\r\n'));
ok(t.length === 2, '只留有項目、不重複、是日期開頭的版本：' + t.map((v) => v.id).join('|'));
ok(t[0].date === '2026-01-05' && t[0].m === 1 && t[0].d === 5, '日期補零');
ok(t[0].items[0].head === '第一項' && t[0].items[0].text === '內容一接著寫的字', '換行接著寫的字接到上一項：' + t[0].items[0].text);
ok(t[0].items[1].head === '' && t[0].items[2].head === '', '沒有冒號、冒號太後面：不分粗體');
ok(t[1].title === '2026-01-02' && t[1].items[0].text === '只有日期也可以', '沒有標題就用日期');
ok(parseUpdates('').length === 0 && parseUpdates(null).length === 0, '空的檔');

// ---------- 今天要不要跳 ----------
let seen = readSeen(null);
ok(seen.id === '' && seen.days.length === 0, '沒看過');
ok(readSeen('壞掉{').id === '' && readSeen({ id: 1 }).id === '', '壞掉的紀錄當作沒看過');
let r = newsToShow({ list, seen, today: '2026-11-30', rules });
ok(r.show && r.latest === list[0] && r.seen.id === list[0].id && r.seen.days.join() === '2026-11-30', '第 1 天：跳');
seen = readSeen(JSON.stringify(r.seen));
r = newsToShow({ list, seen, today: '2026-11-30', rules });
ok(!r.show, '同一天第二次：不跳');
r = newsToShow({ list, seen, today: '2026-12-01', rules }); seen = r.seen;
ok(r.show && seen.days.length === 2, '第 2 天：跳');
r = newsToShow({ list, seen, today: '2026-12-03', rules }); seen = r.seen;
ok(r.show && seen.days.length === 3, '第 3 天（中間隔一天也算）：跳');
r = newsToShow({ list, seen, today: '2026-12-04', rules });
ok(!r.show && r.seen.days.length === 3, '跳滿 3 天：不再跳');
// 出了新版：從頭算
const newer = [{ id: '2026-12-05 新東西', date: '2026-12-05', m: 12, d: 5, title: '新東西', items: [{ head: '', text: 'x' }] }, ...list];
r = newsToShow({ list: newer, seen, today: '2026-12-05', rules });
ok(r.show && r.latest.id === '2026-12-05 新東西' && r.seen.days.join() === '2026-12-05', '有新版：又跳，天數重新算');
ok(!newsToShow({ list, seen: readSeen(null), today: '2026-11-30', rules: newsRules({ showDays: 0 }) }).show, 'showDays 0：不跳');
ok(!newsToShow({ list: [], seen: readSeen(null), today: '2026-11-30', rules }).show, '沒有公告：不跳');
ok(!newsToShow({ list, seen: readSeen(null), today: '', rules }).show, '不知道今天是哪天：不跳');

// ---------- 歷史清單 ----------
const many = Array.from({ length: 14 }, (_, i) => ({ id: 'v' + i }));
let p = historyPage(many, rules);
ok(p.shown.length === 10 && p.more === 4 && p.shown[0].id === 'v0', '先列 10 版，還有 4 版更早的');
p = historyPage(many, rules, true);
ok(p.shown.length === 14 && p.more === 0, '看更早的：全部');
p = historyPage(list, rules);
ok(p.more === Math.max(0, list.length - 10), '真的公告檔：' + p.shown.length + ' 版＋更早的 ' + p.more);

// 「**」拿掉（2026-12-16 深夜）
const star = parseUpdates('## 2026-12-16 星號\n- 🏠 **蓋小木屋**：要 **熟練** 喔\n');
ok(star[0]?.items[0]?.head === '🏠 蓋小木屋' && star[0].items[0].text === '要 熟練 喔', '公告的 ** 會拿掉');
ok(list.every((v) => v.items.every((i) => !(i.head + i.text).includes('**'))), 'updates.md 每一項都沒有 **');

// 活動公告的「到期」（2026-12-26 家長：過了 12/25 還會跳聖誕節的公告）
const xm = parseUpdates('## 2026-12-25 聖誕\n到期：2026-12-25\n- 🎅 來了：發禮物\n');
ok(xm[0].until === '2026-12-25' && xm[0].items.length === 1, '讀到「到期」，不會變成公告的一項');
ok(newsToShow({ list: xm, today: '2026-12-25', rules }).show && !newsToShow({ list: xm, today: '2026-12-26', rules }).show, '到期那天還會跳，隔天就不跳');
ok(list.filter((v) => v.until).length === 6 && list.filter((v) => v.until).every((v) => /聖誕|禮物|小天使|海洋冒險隊/.test(v.title)), '真的公告檔：聖誕節的 4 則和小天使、海洋冒險隊那 2 則有寫到期');

console.log(fail.length ? '失敗：\n- ' + fail.join('\n- ') : '', '\n通過 ' + pass + ' 項，失敗 ' + fail.length + ' 項');
if (fail.length) process.exit(1);
