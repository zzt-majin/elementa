// 用 Node 跑：node tests/costume.test.mjs
// 聖誕禮物的特殊服裝（2026-12-24）：30% 開到（2026-12-25 以前是 5%）、不重複、穿上脫下不用錢、原本的造型留著。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { costumeList, startedCostumes, costumeOrder, ownedCostumes, wornCostume, costumeRecord, isCostumeGift } from '../engine/costume.js';
import { santaRules, openGift, giftRecord, giftsLeft, santaBonuses } from '../engine/santa.js';
import { salonRules, defaultStyle, applyChoice, salonRecord, salonPrice, currentStyle, sameStyle } from '../engine/salon.js';
import { cleanBuild, effectiveBuilds } from '../engine/build.js';
import { computeWallet, economyRules } from '../engine/economy.js';
import { milestones } from '../engine/diary.js';

let n = 0;
const test = (name, fn) => { fn(); n++; };
const json = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const raw = json('config/salon.json');
const L = costumeList(raw);
const S = salonRules(raw);
const R = santaRules(json('config/santa.json'));
const T = json('config/text.json');
const KIDS = ['姐姐', '妹妹'];
const FROM = Date.parse(L.find((c) => c.id === 6).from);
const SEA_IDS = [8, 9, 10, 11, 12, 13]; // 海洋冒險隊（2027-01-01）
const ALL = L.length;
const SEA = Date.parse(L.find((c) => c.id === 8).from);
const LAMB = Date.parse(L.find((c) => c.id === 7).from);

test('十三套、名字和編號不重複；壞掉的設定不收', () => {
  assert.equal(L.length, 13);
  assert.equal(new Set(L.map((c) => c.name)).size, ALL);
  assert.equal(new Set(L.map((c) => c.style)).size, ALL);
  assert.deepEqual(costumeList({}), []);
  assert.equal(costumeList({ costumes: [{ id: 1, name: 'a' }, { id: 1, name: 'b' }, { id: 0, name: 'c' }, null, { id: 2 }] }).length, 1);
});
test('每個禮物 30% 開到；全部都有了就不會再開到；其他禮物和以前一樣', () => {
  assert.equal(R.gift.costumeShare, 0.3);
  let hit = 0;
  const N = 20000;
  for (let i = 0; i < N; i++) {
    const o = { kid: 'k', level: 'l' + i, i: i % 10, at: 1000 + i, R, gemKeys: ['math'] };
    const g = openGift({ ...o, costumesLeft: 5 });
    assert.deepEqual(g, openGift({ ...o, costumesLeft: 1 }));
    const old = openGift(o);
    assert.ok(!old.costume && (old.coins || old.gems.math));
    if (g.costume) { hit++; assert.equal(g.coins, 0); assert.deepEqual(g.gems, {}); } else assert.deepEqual(g, old);
  }
  assert.ok(Math.abs(hit / N - 0.3) < 0.012, String(hit / N));
});
test('一直開到全部都有：每次都是新的一套，不重複', () => {
  for (const kid of KIDS) {
    const book = [];
    const got = [];
    for (let k = 0; k < 3000 && got.length < ALL; k++) {
      const have = ownedCostumes(book, kid, L);
      const g = openGift({ kid, level: 'x-' + Math.floor(k / 10), i: k % 10, at: 5, R, gemKeys: ['math'], costumesLeft: ALL - have.length });
      const rec = giftRecord({ id: 'g' + k, at: SEA + k, level: 'x-' + Math.floor(k / 10), i: k % 10, ...g });
      assert.ok(cleanBuild(rec));
      book.push(rec);
      const now = ownedCostumes(book, kid, L);
      assert.equal(now.length, have.length + (g.costume ? 1 : 0));
      if (g.costume) { const id = now.find((x) => !have.includes(x)); assert.ok(!got.includes(id)); got.push(id); }
    }
    assert.equal(got.length, ALL);
    assert.deepEqual(got, [...SEA_IDS, 7, 6, ...costumeOrder(kid, L)]);
    assert.deepEqual([...got].sort((a, b) => a - b), L.map((c) => c.id));
    // 開到服裝的禮物也算打開過；收支明細不列
    assert.equal(giftsLeft([{ level: 'x-0' }], book, R).length, 0);
    assert.equal(santaBonuses(book).length, book.length - ALL);
    // 兩台裝置都開了同一個禮物：只算一套
    const c = book.find(isCostumeGift);
    assert.equal(ownedCostumes([c, { ...c, id: 'other', at: c.at + 9 }], kid, L).length, 1);
  }
});
test('後來才加的聖誕老公公裝：已經開到的不會變，之後第一次開到的就是它（2026-12-25）', () => {
  const old = L.filter((c) => c.id !== 6);
  for (const kid of KIDS) for (let had = 0; had <= 5; had++) {
    const book = Array.from({ length: had }, (_, i) => giftRecord({ id: 'o' + i, at: FROM - 9999 + i, level: 'lv', i, coins: 0, gems: {} }));
    const before = ownedCostumes(book, kid, old);
    assert.equal(before.length, had);
    assert.deepEqual(ownedCostumes(book, kid, L), before, '已經有的一樣');
    book.push(giftRecord({ id: 'n', at: FROM + 5, level: 'lw', i: 0, coins: 0, gems: {} }));
    assert.deepEqual(ownedCostumes(book, kid, L), [...before, 6]);
    for (let i = 1; i < 9; i++) book.push(giftRecord({ id: 'n' + i, at: FROM + 5 + i, level: 'lw', i, coins: 0, gems: {} }));
    assert.deepEqual(ownedCostumes(book, kid, L), [...before, 6, ...costumeOrder(kid, L).slice(had)], '後面照原本的順序');
  }
});
test('小羊天使裝：12/31 19:00 以後第一次開到服裝就是它，已經有的不會變（2026-12-27）', () => {
  const six = L.filter((c) => c.id !== 7);
  for (const kid of KIDS) for (let had = 0; had <= 6; had++) {
    const book = Array.from({ length: had }, (_, i) => giftRecord({ id: 'o' + i, at: FROM + i, level: 'lv', i, coins: 0, gems: {} }));
    const before = ownedCostumes(book, kid, six);
    assert.equal(before.length, had);
    assert.deepEqual(ownedCostumes(book, kid, L), before);
    book.push(giftRecord({ id: 'n', at: LAMB + 5, level: 'lw', i: 0, coins: 0, gems: {} }));
    assert.deepEqual(ownedCostumes(book, kid, L), [...before, 7]);
  }
});
test('還沒開始的服裝不算、不給看：六套都有的人，12/31 以前打開禮物不會開到空的', () => {
  assert.deepEqual(startedCostumes(L, LAMB - 1).map((c) => c.id), [1, 2, 3, 4, 5, 6]);
  assert.equal(startedCostumes(L, LAMB).length, 7);
  assert.equal(startedCostumes(L, SEA - 1).length, 7);
  assert.equal(startedCostumes(L, SEA).length, ALL);
});
test('海洋冒險隊：開始以後先開到這 6 套、不重複，已經有的不會變，以前沒開到的排後面（2027-01-01）', () => {
  const old = L.filter((c) => !SEA_IDS.includes(c.id));
  for (const kid of KIDS) for (let had = 0; had <= 7; had++) {
    const book = Array.from({ length: had }, (_, i) => giftRecord({ id: 'o' + i, at: LAMB + i, level: 'lv', i, coins: 0, gems: {} }));
    const before = ownedCostumes(book, kid, old);
    assert.equal(before.length, had);
    assert.deepEqual(ownedCostumes(book, kid, L), before);
    for (let i = 0; i < 6; i++) book.push(giftRecord({ id: 's' + i, at: SEA + i, level: 'lw', i, coins: 0, gems: {} }));
    assert.deepEqual(ownedCostumes(book, kid, L), [...before, ...SEA_IDS]);
    book.push(giftRecord({ id: 't', at: SEA + 9, level: 'lw', i: 9, coins: 0, gems: {} }));
    const all = ownedCostumes(book, kid, L);
    assert.equal(new Set(all).size, all.length);
    if (had < 7) assert.ok(old.some((c) => c.id === all.at(-1)) && !before.includes(all.at(-1)));
  }
});
const gift = (k) => giftRecord({ id: 'c' + k, at: 10 + k, level: 'lv', i: k, coins: 0, gems: {} });
test('穿上、脫下不用錢，平常的造型留著', () => {
  const kid = '姐姐';
  const book = [gift(0), gift(1)];
  const own = ownedCostumes(book, kid, L);
  const worn = () => wornCostume(book, own, S);
  assert.equal(worn(), 0);
  const price = salonPrice({ kid, builds: book, rules: S });
  const style = applyChoice(defaultStyle(S), 'top', 5, S);
  book.push(salonRecord({ id: 's1', at: 100, style, price, rules: S }));
  book.push(costumeRecord({ id: 'w1', at: 200, costume: own[0], existing: book }));
  assert.equal(worn(), own[0]);
  assert.ok(sameStyle(currentStyle(book, S), style, S));
  book.push(costumeRecord({ id: 'w2', at: 200, costume: own[1], existing: book }));
  assert.equal(effectiveBuilds(book).length, book.length);
  assert.equal(worn(), own[1]);
  book.push(costumeRecord({ id: 'w3', at: 300, costume: 0, existing: book }));
  assert.equal(worn(), 0);
  assert.equal(salonPrice({ kid, builds: book, rules: S }).count, 1, '不影響平常換裝要哪種寶石');
  for (const b of book) if (b.key.startsWith('cos-')) { assert.ok(cleanBuild(b)); assert.equal(b.coins, 0); assert.deepEqual(b.gems, {}); }
  const cos = book.filter((b) => b.key.startsWith('cos-'));
  const w = computeWallet({ history: [], spends: cos, rules: economyRules(json('config/economy.json')), islandOf: () => '' });
  assert.equal(w.coins, 0);
  assert.equal(milestones({ builds: cos, plan: [], names: {}, text: T.calendar }).length, 0, '不寫日記');
});
test('穿著特殊服裝：只換臉、頭髮還是穿著；換衣服就自動脫下；沒有的穿不上', () => {
  const book = [gift(0)];
  const own = ownedCostumes(book, '妹妹', L);
  const price = salonPrice({ kid: '妹妹', builds: book, rules: S });
  book.push(costumeRecord({ id: 'w', at: 100, costume: own[0], existing: book }));
  const face = applyChoice(defaultStyle(S), 'eye', 4, S);
  book.push(salonRecord({ id: 'f', at: 200, style: face, price, rules: S }));
  assert.equal(wornCostume(book, own, S), own[0]);
  book.push(salonRecord({ id: 'g', at: 300, style: applyChoice(face, 'outfit', 3, S), price, rules: S }));
  assert.equal(wornCostume(book, own, S), 0);
  const no = L.map((c) => c.id).find((id) => !own.includes(id));
  book.push(costumeRecord({ id: 'h', at: 400, costume: no, existing: book }));
  assert.equal(wornCostume(book, own, S), 0);
});
test('文字都有，而且寫清楚不用歐巴幣和寶石', () => {
  for (const k of ['costumeTitle', 'costumeBody', 'costumeWear', 'costumeKeep', 'costumeSheet']) assert.ok(T.santa[k], k);
  for (const k of ['groupCostume', 'costumeIntro', 'costumeNone', 'costumeNow', 'costumeLockTag', 'costumeFree', 'costumeFreeSub', 'costumeLocked', 'costumePick', 'costumeSame', 'costumeApply', 'costumeOff', 'costumeDone', 'costumeOffDone', 'costumeOver', 'costumeSheet']) assert.ok(T.salon[k], k);
  for (const s of [T.santa.costumeBody, T.salon.costumeFree]) assert.ok(s.includes('不用歐巴幣') && s.includes('不用寶石'));
});
console.log('costume：' + n + ' 項通過');
