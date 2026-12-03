// 用 Node 跑：node tests/board.test.mjs
// 測試故事島家庭留言板（engine/board.js）、1×3 格調整位置（engine/craft.js）、
// 雲端同步（engine/cloud.js）以及旋轉木馬隨機轉頭揮手（engine/playground.js）。
import { readFileSync } from 'node:fs';
import { packInk, cleanNote, makeNote, sortNotes, noteDays, notesOnDay, latestNoteDay, adjacentNoteDay, createBoardBook } from '../engine/board.js';
import { craftRules, sizeOf, placeRecord, layoutOf } from '../engine/craft.js';
import { createCloud, cloudSettings, memoryStore } from '../engine/cloud.js';
import { carouselGreetStart, carouselGreetStep } from '../engine/playground.js';
import { createMemoryStorage } from '../engine/test-mode.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };

const toysRaw = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const worldRaw = JSON.parse(readFileSync(new URL('../config/world.json', import.meta.url), 'utf8'));
const textRaw = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));

// ---- 1. 手寫筆畫壓縮與防超長 ----
ok(packInk(null) === null && packInk({ strokes: [] }) === null, '空白手寫回傳 null');
const packed = packInk({
  w: 600,
  h: 360,
  strokes: [
    { c: '#E2557A', s: 6, p: [10, 10, 10.5, 10.5, 11, 11, 50, 80, 900, -20] },
    { c: 'bad-color', s: 99, p: [20, 20] },
  ],
});
ok(packed && packed.strokes.length === 2, '合法筆畫保留');
ok(packed.strokes[0].c === '#e2557a' && packed.strokes[0].p.length < 10, '顏色正規化且過密點會精簡');
ok(packed.strokes[0].p[packed.strokes[0].p.length - 2] === 600 && packed.strokes[0].p[packed.strokes[0].p.length - 1] === 0, '座標夾在畫布範圍內');
ok(packed.strokes[1].c === '#3b2b23' && packed.strokes[1].s === 36, '不合法顏色與筆粗回退安全值');

// 超長塗鴉仍可壓縮在 maxChars 內
const hugePts = [];
for (let i = 0; i < 600; i++) hugePts.push(i % 600, (i * 7) % 360);
const shrunk = packInk({ w: 600, h: 360, strokes: [{ c: '#3b2b23', s: 4, p: hugePts }] }, { maxChars: 600 });
ok(shrunk && JSON.stringify(shrunk).length <= 600, '超長筆畫自動精簡以符合儲存格上限');

// ---- 2. 留言建立、驗證、跨天查詢與篩選 ----
const t1 = Date.parse('2026-12-01T09:00:00+08:00');
const t2 = Date.parse('2026-12-01T20:15:00+08:00');
const t3 = Date.parse('2026-12-03T14:30:00+08:00');
const n1 = makeNote({ id: 'n1', at: t1, author: '姐姐', role: 'kid', text: '爸爸早安！' });
const n2 = makeNote({ id: 'n2', at: t2, author: '爸爸', role: 'parent', text: '姐姐加油喔！', ink: packed });
const n3 = makeNote({ id: 'n3', at: t3, author: '妹妹', role: 'kid', ink: packed });
ok(n1 && n1.day === '2026-12-01' && n1.role === 'kid' && n1.ink === null, '純打字留言建立');
ok(n2 && n2.role === 'parent' && n2.text && n2.ink, '爸爸文字＋手寫留言建立');
ok(n3 && n3.day === '2026-12-03' && n3.text === '' && n3.ink, '純手寫留言建立');
ok(makeNote({ id: 'empty', at: t1, author: '姐姐', text: '   ' }) === null, '空白留言被擋下');
ok(cleanNote({ id: 'bad id!', at: t1, author: '姐姐', text: 'hi' }) === null, '不合法編號被擋下');
ok(cleanNote({ id: 'long1', at: t1, author: '姐姐', text: 'a'.repeat(500) }).text.length === 300, '留言文字上限 300 字');

const mem = createMemoryStorage();
const book = createBoardBook(mem);
ok(book.add(n3) && book.add(n1) && !book.add(n1), '加入與去重');
ok(book.merge([n2, n1]) && !book.merge([n2]), '雲端合併回傳是否有新資料');
ok(book.count() === 3, '共 3 則留言');
const days = book.days();
ok(days.length === 2 && days[0].day === '2026-12-03' && days[0].count === 1 && days[1].day === '2026-12-01' && days[1].count === 2, '依日期新到舊統計則數');
const dec1 = book.notesOn('2026-12-01');
ok(dec1.length === 2 && dec1[0].id === 'n1' && dec1[1].id === 'n2', '同一天照時間由舊到新排');
ok(book.latestDay() === '2026-12-03', '預設最近有留言的一天');
ok(/^\d{4}-\d{2}-\d{2}$/.test(latestNoteDay([])), '沒有留言時預設回傳合法 YYYY-MM-DD（不出現 NaN）');
ok(book.latestDay('爸爸') === '2026-12-01', '依作者篩選最近一天');
ok(book.adjacentDay('2026-12-03', -1) === '2026-12-01', '往前一天跳到 12-01');
ok(book.adjacentDay('2026-12-01', 1) === '2026-12-03', '往後一天跳回 12-03');
ok(book.adjacentDay('2026-12-01', -1) === '' && book.adjacentDay('2026-12-03', 1) === '', '超出範圍回傳空字串');
ok(sortNotes([n3, n1, n2]).map((x) => x.id).join(',') === 'n1,n2,n3', 'sortNotes 排序正確');
const bookReload = createBoardBook(mem);
ok(bookReload.count() === 3, '重讀 storage 保留所有留言');

// ---- 3. 留言板 1×3 格設定與調整位置 ----
const C = craftRules(toysRaw.craft);
ok(C.board.w === 3 && C.board.h === 1, 'config/toys.json 留言板 1×3 格');
ok(sizeOf('board', 0, C).w === 3 && sizeOf('board', 0, C).h === 1, '未旋轉佔 3×1 格');
ok(sizeOf('board', 1, C).w === 1 && sizeOf('board', 1, C).h === 3, '旋轉 90 度佔 1×3 格');
ok(worldRaw.village?.board && Number.isFinite(worldRaw.village.board.x), 'config/world.json 有預設留言板座標');
ok(textRaw.board?.title && textRaw.board?.door && textRaw.board?.parentAuthor, 'config/text.json 有完整留言板文字');
const placed = placeRecord({ id: 'pb1', at: 9000, target: 'math-board', ci: -4, cj: 2, r: 1, seq: 'ab1' });
const lay = layoutOf([placed]);
ok(lay.originals['math-board']?.ci === -4 && lay.originals['math-board']?.cj === 2 && lay.originals['math-board']?.r === 1, '調整位置紀錄可還原留言板座標與角度');

// ---- 4. 雲端同步（enqueueNote / onNotes / 舊後台補存） ----
const sent = [];
let syncedNotes = [];
let lastStatus = '';
let backendMode = 'old';
const cloud = createCloud({
  settings: cloudSettings({ api: 'https://script.google.com/macros/s/TEST_BOARD/exec' }),
  store: memoryStore(),
  onNotes: (list) => { syncedNotes = list; },
  onStatus: (_k, s) => { lastStatus = s; },
  fetchFn: async (_url, init) => {
    const body = JSON.parse(init.body);
    sent.push(body);
    if (body.action === 'login') return { json: async () => ({ ok: true, token: 'tok1', notes: [n1] }) };
    if (body.action === 'note' && backendMode === 'old') return { json: async () => ({ ok: false, error: 'bad' }) };
    if (body.action === 'note') return { json: async () => ({ ok: true, notes: [n1, n2] }) };
    return { json: async () => ({ ok: true }) };
  },
});
await cloud.login('姐姐', '1234');
ok(syncedNotes.length === 1 && syncedNotes[0].id === 'n1', '登入同步回傳既有留言');
ok(cloud.enqueueNote('姐姐', n2), '新留言排入雲端佇列');
await cloud.flush();
ok(lastStatus === 'oldBackend' && cloud.pending('姐姐') === 1, '舊版後台不丟棄留言，保留待補存');
backendMode = 'new';
await cloud.flush();
ok(cloud.pending('姐姐') === 0 && syncedNotes.length === 2, '升級後台後自動補存並同步');
ok(sent.some((b) => b.action === 'note' && b.id === 'n2' && b.role === 'parent'), '送出正確的 note 動作與欄位');

// ---- 5. 旋轉木馬隨機轉頭看鏡頭並揮手 ----
const greet = carouselGreetStart(() => 0.5);
ok(!greet.active && greet.wait > 0, '一開始先等待再打招呼');
// 若鏡頭在正背後，先延後一下
let gp = carouselGreetStep(greet, 10, { relYaw: Math.PI, pitch: 0 }, () => 0.5);
ok(!gp.active && greet.defer === 1, '鏡頭在正背後時會先延後再轉頭');
// 鏡頭轉到右側（+x，relYaw = 1.1 rad），觸發打招呼
gp = carouselGreetStep(greet, 0.5, { relYaw: 1.1, pitch: -0.1 }, () => 0.5);
ok(gp.active && gp.side === 1, '鏡頭在右側時觸發並選右側手揮手');
gp = carouselGreetStep(greet, 0.5, { relYaw: 1.1, pitch: -0.1 }, () => 0.5);
ok(gp.blend === 1 && Math.abs(gp.headY - 1.1) < 0.05 && gp.headX < 0, '完全展開時平順轉頭看鏡頭');
// 超過最大脖子角度會夾在 ±1.36 rad 內，不扭脖子
gp = carouselGreetStep(greet, 0.4, { relYaw: -2.4, pitch: 0.9 }, () => 0.5);
ok(gp.headY >= -1.37 && gp.headY <= 1.37 && gp.headX <= 0.23, '轉頭與仰角夾在自然範圍內');
// 持續前進直到揮手結束，平滑回到 0
for (let i = 0; i < 40; i++) gp = carouselGreetStep(greet, 0.1, { relYaw: -0.8, pitch: 0 }, () => 0.5);
ok(!gp.active && gp.blend === 0 && gp.headY === 0, '揮手結束平滑轉回前方');
// 下一輪從左側觸發選左側手
gp = carouselGreetStep(greet, 10, { relYaw: -0.9, pitch: 0 }, () => 0.5);
ok(gp.active && gp.side === -1, '鏡頭在左側時改舉左側手揮手');

if (fail.length) {
  console.error('失敗：', fail);
  process.exit(1);
}
console.log(`board: ${pass} 項通過`);
