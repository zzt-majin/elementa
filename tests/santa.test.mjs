// 用 Node 跑：node tests/santa.test.mjs
// 會發禮物的聖誕老人（2026-12-24）：時間、哪些關卡發禮物、開到什麼、不重複、掉在哪裡、飛多高。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { santaRules, santaTime, santaWho, santaLevels, santaExtra, giftsLeft, giftKey, isGiftKey, openGift, giftRecord, santaBonuses, dropTimes, giftSpot, flyAt, seeded, keepOut } from '../engine/santa.js';
import { masteryRules, masteryOf } from '../engine/mastery.js';
import { SFX_TYPES, createToolSfx } from '../world/sfx.js';
import { cleanBuild, effectiveBuilds } from '../engine/build.js';
import { computeWallet, economyRules } from '../engine/economy.js';

let n = 0;
const test = (name, fn) => { fn(); n++; };
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const R = santaRules(json('config/santa.json'));
const T = json('config/text.json').santa;
const econ = json('config/economy.json');
const M = masteryRules(econ.mastery);
const at = (s) => Date.parse(s + '+08:00');

test('兩天的 08:00～23:30 才在', () => {
  for (const [s, v] of [['2026-12-23T12:00', 0], ['2026-12-24T07:59', 0], ['2026-12-24T08:00', 1], ['2026-12-24T22:00', 1], ['2026-12-24T23:29:59', 1], ['2026-12-24T23:30', 0], ['2026-12-25T00:30', 0], ['2026-12-25T08:00', 1], ['2026-12-25T23:29:30', 1], ['2026-12-25T23:30', 0], ['2026-12-26T12:00', 0]]) assert.equal(santaTime(at(s), R), !!v, s);
});
test('羊年小天使：12/31 19:00～1/3 23:00 一直都在，半夜也算（2026-12-27）', () => {
  for (const [s, v] of [['2026-12-24T12:00', 'santa'], ['2026-12-26T12:00', ''], ['2026-12-31T18:59:59', ''], ['2026-12-31T19:00', 'lamb'], ['2027-01-01T00:00', 'lamb'], ['2027-01-02T03:00', 'lamb'], ['2027-01-03T22:59:59', 'lamb'], ['2027-01-03T23:00', ''], ['2027-01-04T12:00', '']]) assert.equal(santaWho(at(s), R), v, s);
  assert.deepEqual(santaRules({ on: true, spans: [{ who: 'lamb', from: 'x', to: 'y' }, { who: 'A', from: '2027-01-01', to: '2027-01-02' }, { who: 'lamb', from: '2027-01-02', to: '2027-01-01' }, null] }).on, false, '亂填的丟掉');
});
test('小天使發的禮物規則和聖誕老人一樣；聖誕節的禮物還在、不會重複', () => {
  const list = [{ id: 'x-1', list: [{ at: at('2026-12-24T19:00'), score: 10, total: 10 }] }, { id: 'x-2', list: [{ at: at('2027-01-01T01:00'), score: 10, total: 10 }] }, { id: 'x-3', list: [{ at: at('2026-12-28T10:00'), score: 10, total: 10 }] }, { id: 'x-4', list: [{ at: at('2026-12-20T10:00'), score: 10, total: 10 }, { at: at('2027-01-01T10:00'), score: 10, total: 10 }] }];
  assert.deepEqual(santaLevels(list, { R, rules: M }).map((w) => [w.level, w.who, w.count]), [['x-1', 'santa', 10], ['x-2', 'lamb', 10]], '活動以外熟練的、以前熟練過的都不發');
  const before = santaLevels(list, { R: { ...R, spans: [] }, rules: M });
  assert.deepEqual(before.map((w) => w.level), ['x-1'], '加了小天使，聖誕節的不變');
});
test('沒有設定檔就整個關掉', () => {
  const off = santaRules({});
  assert.equal(off.on, false);
  assert.equal(santaTime(at('2026-12-24T12:00'), off), false);
  assert.deepEqual(santaLevels([{ id: 'a', list: [{ at: at('2026-12-24T20:00'), score: 10, total: 10 }] }], { R: off, rules: M }), []);
});
const e = (s, score, extra = {}) => ({ at: at(s), score, total: 10, ...extra });
const won = (list) => santaLevels([{ id: 'x-1', name: '關', list }], { R, rules: M });
test('上線以後第一次熟練才發；第一次寫就 9 成也發', () => {
  assert.deepEqual(won([e('2026-12-24T19:00', 9)]).map((w) => [w.level, w.first]), [['x-1', true]]);
  assert.equal(won([e('2026-12-24T19:00', 8)]).length, 0);
  assert.equal(won([e('2026-12-24T09:00', 10)]).length, 0, '上線以前熟練的不發');
  assert.equal(won([e('2026-12-24T09:00', 10), e('2026-12-24T20:00', 10)]).length, 0, '以前熟練過的再寫不發');
  const up = won([e('2026-12-20T09:00', 8), e('2026-12-24T19:00', 10)]);
  assert.equal(up.length, 1);
  assert.equal(up[0].first, false);
  assert.equal(won([e('2026-12-24T23:30', 10)]).length, 0, '晚上十一點半以後不發');
  assert.equal(won([e('2026-12-25T10:00', 10)]).length, 1);
  assert.equal(won([e('2026-12-24T19:00', 10), e('2026-12-25T10:00', 4), e('2026-12-25T11:00', 10), e('2026-12-25T12:00', 10), e('2026-12-25T13:00', 10)]).filter((w) => !w.level.endsWith('-master')).length, 1, '掉下去再熟練一次，不重複發');
});
test('關門時間從 22:00 改到 23:30：22:00 以後熟練的自動補 10 個，已經開過的不重複', () => {
  const old = { ...R, toHour: 22 };
  const lv = [{ id: 'x-1', list: [e('2026-12-24T20:00', 10)] }, { id: 'x-2', list: [e('2026-12-24T22:10', 9)] }];
  const before = santaLevels(lv, { R: old, rules: M });
  const after = santaLevels(lv, { R, rules: M });
  assert.deepEqual(before.map((w) => w.level), ['x-1']);
  assert.deepEqual(after.map((w) => w.level), ['x-1', 'x-2']);
  const book = Array.from({ length: 10 }, (_, i) => giftRecord({ id: 'g' + i, at: at('2026-12-24T20:05') + i, level: 'x-1', i, coins: 5 }));
  assert.equal(giftsLeft(before, book, old).length, 0);
  assert.deepEqual(giftsLeft(after, book, R).map((g) => g.level), Array(10).fill('x-2'));
});
test('第一次升到精通發 5 個；和熟練的 10 個分開、都只發一次', () => {
  const lim = (list) => santaLevels([{ id: 'x-1', list, limitOf: () => 600 }], { R, rules: M }).map((w) => [w.level, w.count]);
  const q = (s, score = 10, sec = 100) => e(s, score, { seconds: sec, usedSec: sec, used: sec, sec });
  const old = [q('2026-12-20T09:00'), q('2026-12-21T09:00')];
  assert.deepEqual(lim([...old, q('2026-12-24T22:10')]), [['x-1-master', 5]], '以前就熟練，今天升到精通');
  assert.deepEqual(lim([q('2026-12-24T19:00'), q('2026-12-24T19:20'), q('2026-12-24T19:40'), q('2026-12-24T20:00')]), [['x-1', 10], ['x-1-master', 5]], '今天熟練又精通');
  assert.deepEqual(lim([q('2026-12-19T09:00'), ...old, q('2026-12-24T19:00', 2), q('2026-12-25T10:00'), q('2026-12-25T10:20'), q('2026-12-25T10:40')]), [], '以前精通過，不再發');
  assert.deepEqual(lim([...old, q('2026-12-24T19:00', 9)]), [], '沒有全對不算精通');
});
test('家長補發的禮物：只給那個小孩，打開就沒有', () => {
  assert.deepEqual(santaExtra('姐姐', R), []);
  const w = santaExtra('妹妹', R);
  const left = giftsLeft(w, [], R);
  assert.equal(left.length, 1);
  const rec = giftRecord({ id: 'g', at: w[0].at, level: left[0].level, i: left[0].i, coins: 5 });
  assert.ok(cleanBuild(rec));
  assert.equal(giftsLeft(w, [rec], R).length, 0);
  assert.equal(santaBonuses([rec]).length, 1);
  assert.deepEqual(santaRules({ on: true, days: ['2026-12-24'], extra: [{ id: 'A B', kid: 'k', at: 'x' }, null] }).extra, [], '亂填的丟掉');
});
test('時間到兩次不算熟練', () => {
  assert.equal(won([e('2026-12-24T18:00', 5, { timeUp: true }), e('2026-12-24T18:30', 10, { timeUp: true })]).length, 0);
});
const W = won([e('2026-12-24T19:00', 10)]);
test('10 個禮物，打開一個少一個，全部打開就沒有', () => {
  const book = [];
  assert.equal(giftsLeft(W, book, R).length, 10);
  for (let i = 0; i < 10; i++) {
    const g = openGift({ kid: '姐姐', level: 'x-1', i, at: W[0].at, R, gemKeys: ['math'] });
    const rec = giftRecord({ id: 'g' + i, at: W[0].at + i, level: 'x-1', i, ...g });
    assert.ok(cleanBuild(rec), '建設本收得下');
    book.push(rec);
    assert.equal(giftsLeft(W, book, R).length, 9 - i);
  }
  const b = santaBonuses(book);
  assert.equal(b.length, 10);
  const w = computeWallet({ history: [], bonuses: b, rules: economyRules(econ), islandOf: () => '' });
  assert.equal(w.coins, b.reduce((s, x) => s + x.coins, 0));
  assert.equal(santaBonuses([...book, { ...book[0], id: 'other' }]).length, 10, '兩台裝置都開同一個，只算一次');
  assert.equal(effectiveBuilds(book).length, 10);
});
test('每一關的紀錄代號都存得進試算表', () => {
  for (const id of json('content/levels/index.json').levels || json('content/levels/index.json')) {
    const s = String(id.id || id).replace(/\.md$/, '');
    for (const i of [0, 9]) for (const k of [giftKey(s, i), giftKey(s + '-master', i)]) { assert.match(k, /^[a-z0-9-]{1,60}$/); assert.ok(isGiftKey(k)); }
  }
});
test('開到 5～15 的歐巴幣或寶石，沒有木材石材；每次算都一樣', () => {
  const seen = new Set();
  let gems = 0;
  for (let i = 0; i < 4000; i++) {
    const o = { kid: 'k', level: 'l' + i, i: 1, at: 5, R, gemKeys: ['math', 'wood', 'stone', 'english'] };
    const g = openGift(o);
    assert.deepEqual(g, openGift(o));
    const v = g.coins || Object.values(g.gems)[0];
    seen.add(v);
    assert.ok(v >= 5 && v <= 15 && !g.gems.wood && !g.gems.stone);
    if (!g.coins) gems++;
  }
  assert.equal(seen.size, 11);
  assert.ok(Math.abs(gems / 4000 - R.gift.gemShare) < 0.05);
  assert.ok(openGift({ kid: 'k', level: 'l', i: 1, R, gemKeys: [] }).coins > 0, '沒有寶石可給就給歐巴幣');
});
test('10 個在 5～10 秒內陸續放完', () => {
  for (let k = 0; k < 200; k++) { const t = dropTimes(10, R); assert.equal(t.length, 10); assert.equal(t[0], 0); assert.ok(t[9] >= 5 && t[9] <= 10); assert.ok(t.every((x, i) => !i || x >= t[i - 1])); }
});
test('只掉在空的草地，禮物不疊在一起', () => {
  const ok = (x, z) => Math.hypot(x, z) < 30 && !(Math.abs(x) < 10 && Math.abs(z) < 8);
  const taken = [];
  for (let i = 0; i < 40; i++) { const p = giftSpot({ seed: 's' + i, at: { x: 25, z: 0 }, ok, taken, R }); assert.ok(p && ok(p.x, p.z)); assert.ok(taken.every((o) => Math.hypot(o.x - p.x, o.z - p.z) >= R.gift.gap)); taken.push(p); }
  assert.equal(giftSpot({ seed: 'a', at: { x: 0, z: 0 }, ok: () => false, R }), null);
});
test('繞 8 字，高度一定在測驗塔 1～4 倍，而且有高有低、不會跳', () => {
  let lo = 99; let hi = 0; let last = null;
  for (let t = 0; t < 1800; t += 0.1) {
    const p = flyAt(t, { R, base: 0.9, tower: 10.8 });
    lo = Math.min(lo, p.y); hi = Math.max(hi, p.y);
    if (last) assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 3);
    last = p;
  }
  assert.ok(lo >= 0.9 + 10.8 - 1e-9 && hi <= 0.9 + 43.2 + 1e-9);
  assert.ok(lo < 16 && hi > 38);
});
test('亂數種子', () => { assert.equal(seeded('a')(), seeded('a')()); assert.notEqual(seeded('a')(), seeded('b')()); });
test('文字都有，說明裡的數字是從設定填進去的', () => {
  for (const k of ['helloTitle', 'helloBody', 'ok', 'how', 'howTitle', 'howOk', 'banner', 'look', 'left', 'gotCoins', 'gotGems', 'allDone', 'upTitle', 'upBody', 'upDiary', 'sheet']) assert.ok(T[k], k);
  assert.equal(T.howCards.length, 4);
  assert.ok(T.howPrev && T.howNext && T.howPage.includes('{i}') && T.howPages.length > 1 && T.howPages.reduce((a, b) => a + b, 0) === T.howCards.length, '說明卡每一塊都排進頁裡');
  assert.ok(T.helloBody.includes('{count}') && T.helloBody.includes('{master}'));
  const say = JSON.stringify([T.howCards, T.howNotes]);
  for (const k of ['n', 'tu', 'count', 'master', 'sum']) assert.ok(say.includes('{' + k + '}'), k);
});
test('說明卡寫的熟練條件是真的：5～10 題的關卡都成立', () => {
  const rank = (total, wrong) => masteryOf(wrong.map((w, i) => ({ at: 1000 + i, score: total - w, total })), { now: 5000, rules: M }).rank;
  const good = (r) => r === 'good' || r === 'master';
  for (let n = 5; n <= 10; n++) {
    assert.ok(good(rank(n, [0])), n + ' 題第一次全對');
    assert.ok(good(rank(n, [1, 0])), n + ' 題錯 1 題，再寫一次全對');
    for (const w of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [5, 5, 0, 1, 0]]) assert.ok(good(rank(n, w)), n + ' 題最近 3 次最多錯 1 題');
    if (n < 10) assert.ok(!good(rank(n, [1])), n + ' 題第一次錯 1 題還不算');
  }
});
test('小天使的文字、模型、咩咩咩（2026-12-27）', () => {
  const all = json('config/text.json');
  const L = all.lamb;
  for (const k of ['who', 'when', 'helloTitle', 'helloBody', 'look', 'sheet', 'costumeSheet']) assert.ok(L[k] && T[k], k);
  assert.ok(!JSON.stringify(L).replace(L._說明, '').includes('聖誕'), '小天使的文字沒有聖誕');
  for (const k of ['howCards', 'howNotes', 'banner', 'allDone', 'upBody']) assert.ok(!JSON.stringify(T[k]).includes('聖誕老人'), k + ' 用 {who}');
  assert.ok(SFX_TYPES.includes('baa'));
  assert.equal(createToolSfx({ muted: () => true }).play('baa'), 0, '靜音不出聲');
  const src = readFileSync(new URL('../world/santa.js', import.meta.url), 'utf8');
  for (const s of R.spans) assert.ok(src.includes(s.who + ': { make:') && all[s.who], s.who + ' 有模型和文字');
});
test('聖誕老人會笑 Ho Ho Ho（2026-12-25）', () => {
  assert.ok(SFX_TYPES.includes('hoho'));
  assert.equal(createToolSfx({ muted: () => true }).play('hoho'), 0, '靜音不出聲');
  const src = readFileSync(new URL('../world/santa.js', import.meta.url), 'utf8');
  assert.ok((src.match(/laugh\(\d/g) || []).length === 3, '打招呼、發禮物、看聖誕老人都會笑');
});
// 禮物是實心的（2026-12-26 家長回報會穿過去）
{
  const B = R.gift.body;
  assert.ok(B > 0.8 && B < R.gift.touch && R.gift.catch > 0, '站得到的最近距離要比打開的距離小，不然會打不開');
  const g = [{ x: 0, z: 0 }];
  assert.equal(keepOut({ x: B, z: 0 }, g, B), null);
  for (const p of [{ x: 0.3, z: 0.2 }, { x: 0, z: 0 }, { x: -0.9, z: 0 }]) { const q = keepOut(p, g, B); assert.ok(Math.abs(Math.hypot(q.x, q.z) - B) < 1e-9); }
}

console.log('santa：' + n + ' 項通過');
