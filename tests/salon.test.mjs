// 用 Node 跑：node tests/salon.test.mjs
// 商店「✨ 造型室」單元測試（2026-12-03）：設定檔、20×12 項目、套裝與上衣／褲子互斥、自訂眼色髮色、隨機寶石扣款、帳本與明細、免改後台編解碼、不寫日記。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FACE_CATEGORIES,
  CLOTH_CATEGORIES,
  ALL_CATEGORIES,
  salonRules,
  defaultStyle,
  normalizeStyle,
  applyChoice,
  diffStyle,
  sameStyle,
  encodeStyleKey,
  decodeStyleKey,
  isSalonBuild,
  salonHistory,
  currentStyle,
  nextGemForSalon,
  salonPrice,
  salonState,
  salonRecord,
  randomStyle,
} from '../engine/salon.js';
import { cleanBuild, createBuildBook } from '../engine/build.js';
import { economyRules, computeWallet, walletStatement } from '../engine/economy.js';
import { petRules, ownedPets } from '../engine/pets.js';
import { milestones } from '../engine/diary.js';

const salonRaw = JSON.parse(readFileSync(new URL('../config/salon.json', import.meta.url), 'utf8'));
const econRaw = JSON.parse(readFileSync(new URL('../config/economy.json', import.meta.url), 'utf8'));
const petsRaw = JSON.parse(readFileSync(new URL('../config/pets.json', import.meta.url), 'utf8'));
const textRaw = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));

const rules = salonRules(salonRaw);
const econ = economyRules(econRaw);
const pRules = petRules(petsRaw);

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (err) { console.error('✗', name, '\n ', err.message); process.exitCode = 1; }
}

// ---------- 1. 設定檔與文案完整性 ----------
test('config/salon.json 費用、寶石池與 12 類各 20 款完整', () => {
  assert.equal(rules.price.coins, 50);
  assert.equal(rules.price.gemCount, 5);
  assert.deepEqual(rules.price.gemPool, ['math', 'english']);
  assert.equal(rules.price.dailyMax, 0);
  assert.equal(FACE_CATEGORIES.length, 6);
  assert.equal(CLOTH_CATEGORIES.length, 6);
  for (const cat of ALL_CATEGORIES) {
    assert.equal(rules.catalog[cat].length, 20, `${cat} 初始應有 20 款`);
    const ids = new Set(rules.catalog[cat].map((x) => x.id));
    assert.equal(ids.size, 20, `${cat} 編號不可重複`);
    for (const it of rules.catalog[cat]) assert.ok(it.name && it.name.trim(), `${cat} #${it.id} 應有名稱`);
  }
  assert.ok(rules.colorPresets.eye.length >= 10, '應提供多組眼睛推薦色票');
  assert.ok(rules.colorPresets.hair.length >= 10, '應提供多組髮色推薦色票');
});

test('config/text.json 更衣室已改名「造型室」且文案齊全', () => {
  assert.ok(textRaw.shop.tabCloset.includes('造型室'));
  assert.ok(!textRaw.shop.tabCloset.includes('更衣室'));
  assert.ok(textRaw.walletLog.salon);
  for (const k of ['title', 'shortPrompt', 'outfitNote', 'done', 'applyBtn']) {
    assert.ok(textRaw.salon?.[k], `缺少 salon.${k}`);
  }
});

// ---------- 2. 套裝 = 上衣 + 褲子 互斥規則 ----------
test('穿上上衣與褲子後，改選套裝會自動卸下上衣與褲子', () => {
  const base = defaultStyle(rules);
  assert.equal(base.outfit, 0);
  assert.equal(base.top, 1);
  assert.equal(base.bottom, 1);

  const s1 = applyChoice(base, 'top', 7, rules);
  const s2 = applyChoice(s1, 'bottom', 4, rules);
  assert.equal(s2.top, 7);
  assert.equal(s2.bottom, 4);

  const worn = applyChoice(s2, 'outfit', 12, rules);
  assert.equal(worn.outfit, 12);
  assert.equal(worn.top, 0, '穿上套裝後上衣應自動卸下');
  assert.equal(worn.bottom, 0, '穿上套裝後褲子應自動卸下');
});

test('穿著套裝時再選上衣或褲子，會自動卸下套裝並補上另一件', () => {
  const dressed = applyChoice(defaultStyle(rules), 'outfit', 5, rules);
  assert.equal(dressed.outfit, 5);

  const pickTop = applyChoice(dressed, 'top', 9, rules, { top: 7, bottom: 4 });
  assert.equal(pickTop.outfit, 0, '選上衣應卸下套裝');
  assert.equal(pickTop.top, 9);
  assert.equal(pickTop.bottom, 4, '應優先補回上次記住的褲子');

  const pickBot = applyChoice(dressed, 'bottom', 15, rules, { top: 8, bottom: 2 });
  assert.equal(pickBot.outfit, 0, '選褲子應卸下套裝');
  assert.equal(pickBot.bottom, 15);
  assert.equal(pickBot.top, 8, '應優先補回上次記住的上衣');

  const takeOffOutfit = applyChoice(dressed, 'outfit', 0, rules, { top: 3, bottom: 6 });
  assert.equal(takeOffOutfit.outfit, 0);
  assert.equal(takeOffOutfit.top, 3);
  assert.equal(takeOffOutfit.bottom, 6);
});

test('normalizeStyle 強制維持套裝與上下身互斥不變量', () => {
  const conflict = normalizeStyle({ outfit: 3, top: 8, bottom: 9 }, rules);
  assert.equal(conflict.outfit, 3);
  assert.equal(conflict.top, 0);
  assert.equal(conflict.bottom, 0);

  const naked = normalizeStyle({ outfit: 0, top: 0, bottom: 0 }, rules);
  assert.equal(naked.outfit, 0);
  assert.ok(naked.top >= 1 && naked.bottom >= 1, '不能沒穿上衣或褲子');
});

// ---------- 3. 眼鏡／帽子可摘下、眼睛／髮型自訂顏色 ----------
test('眼鏡與帽子可設為 0（不戴），眼睛與髮色可任意自訂色碼', () => {
  let s = defaultStyle(rules);
  s = applyChoice(s, 'glasses', 13, rules);
  assert.equal(s.glasses, 13);
  s = applyChoice(s, 'glasses', 0, rules);
  assert.equal(s.glasses, 0);

  s = applyChoice(s, 'hat', 0, rules);
  assert.equal(s.hat, 0);
  s = applyChoice(s, 'hat', 20, rules);
  assert.equal(s.hat, 20);

  s = applyChoice(s, 'eyeColor', '#12AB89', rules);
  s = applyChoice(s, 'hairColor', '#FF55AA', rules);
  assert.equal(s.eyeColor, '#12ab89');
  assert.equal(s.hairColor, '#ff55aa');

  const badColor = applyChoice(s, 'eyeColor', 'not-a-color', rules);
  assert.equal(badColor.eyeColor, '#12ab89', '不合法色碼應維持原色');
});

test('diffStyle 與 sameStyle 正確比較變更項目', () => {
  const a = defaultStyle(rules);
  assert.equal(sameStyle(a, { ...a }, rules), true);
  const b = applyChoice(applyChoice(a, 'eye', 18, rules), 'hairColor', '#3366cc', rules);
  assert.equal(sameStyle(a, b, rules), false);
  const diffs = diffStyle(a, b, rules);
  assert.deepEqual(diffs.sort(), ['eye', 'hairColor']);
});

// ---------- 4. 免改後台 key 編解碼（相容 backend/Code.gs） ----------
test('encodeStyleKey 與 decodeStyleKey 完整還原且符合後台 60 字元規則', () => {
  const sample = normalizeStyle({
    eye: 20, brow: 19, nose: 18, mouth: 17, faceShape: 16, hair: 15,
    eyeColor: '#22aaee', hairColor: '#cc4499',
    outfit: 0, top: 14, bottom: 20, glasses: 11, hat: 0, shoes: 19,
  }, rules);
  const key = encodeStyleKey({ at: 1796300000000, style: sample, rules });
  assert.ok(/^[a-z0-9-]{1,60}$/.test(key), `key 不符合後台格式：${key}`);
  assert.ok(key.length <= 50, `key 長度應遠小於 60，實際 ${key.length}`);
  const decoded = decodeStyleKey(key, rules);
  assert.deepEqual(decoded, sample);

  // 驗證穿套裝時的編解碼
  const outfitSample = applyChoice(sample, 'outfit', 20, rules);
  const key2 = encodeStyleKey({ at: 1796300000123, style: outfitSample, rules });
  assert.deepEqual(decodeStyleKey(key2, rules), outfitSample);
});

test('預留日後擴充個別購買服裝（每類超過 35 款仍可無痛編解碼）', () => {
  const expanded = salonRules({
    ...salonRaw,
    catalog: {
      ...salonRaw.catalog,
      outfit: Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: `套裝${i + 1}` })),
    },
  });
  const s = applyChoice(defaultStyle(expanded), 'outfit', 120, expanded);
  const key = encodeStyleKey({ at: 1796300000999, style: s, rules: expanded });
  assert.ok(/^[a-z0-9-]{1,60}$/.test(key));
  const decoded = decodeStyleKey(key, expanded);
  assert.equal(decoded.outfit, 120);
  assert.equal(decoded.top, 0);
  assert.equal(decoded.bottom, 0);
});

// ---------- 5. 隨機寶石（鑽石／黃金）、資源不足檢查與每天不限次數 ----------
test('隨機寶石只從鑽石（math）與黃金（english）抽出，且同一換裝次數固定不洗籤', () => {
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const g1 = nextGemForSalon({ kid: '妹妹', count: i, rules });
    const g2 = nextGemForSalon({ kid: '妹妹', count: i, rules });
    assert.equal(g1, g2, '同一次換裝重開造型室不應洗掉原本抽到的寶石');
    assert.ok(['math', 'english'].includes(g1), `不應抽出設定池以外的寶石：${g1}`);
    seen.add(g1);
  }
  assert.ok(seen.has('math') && seen.has('english'), '多次換裝後兩種寶石皆應有機會抽到');
});

test('資源充足與不足判定（含歐巴幣不足、隨機寶石不足、未登入）', () => {
  const p = salonPrice({ kid: '姐姐', builds: [], rules });
  assert.equal(p.coins, 50);
  assert.equal(p.gemCount, 5);
  assert.equal(p.gems[p.gemCode], 5);

  const locked = salonState({ kid: '', wallet: { coins: 999, gems: { math: 99, english: 99 } }, builds: [], rules });
  assert.equal(locked.state, 'locked');

  const ok = salonState({ kid: '姐姐', wallet: { coins: 50, gems: { [p.gemCode]: 5 } }, builds: [], rules });
  assert.equal(ok.state, 'ready');

  const shortCoins = salonState({ kid: '姐姐', wallet: { coins: 30, gems: { [p.gemCode]: 10 } }, builds: [], rules });
  assert.equal(shortCoins.state, 'short');
  assert.equal(shortCoins.short.coins, 20);
  assert.deepEqual(shortCoins.short.gems, {});

  const shortBoth = salonState({ kid: '姐姐', wallet: { coins: 15, gems: { [p.gemCode]: 2 } }, builds: [], rules });
  assert.equal(shortBoth.state, 'short');
  assert.equal(shortBoth.short.coins, 35);
  assert.equal(shortBoth.short.gems[p.gemCode], 3);
});

test('同一天無限次換裝皆可入帳、扣錢、還原最新造型，且不影響寵物與日記', () => {
  let mem = {};
  const book = createBuildBook({ load: () => mem, save: (d) => { mem = d; } });
  const baseAt = Date.parse('2026-12-03T18:30:00+08:00');

  // 先買一隻寵物，確認造型室紀錄不會干擾寵物系統
  book.add('妹妹', { id: 'p1', at: baseAt - 5000, kind: 'pet', key: 'pet-tudog', coins: 100, gems: {}, name: '小黃' });

  let lastStyle = defaultStyle(rules);
  let totalGemSpent = { math: 0, english: 0 };
  for (let i = 0; i < 6; i++) {
    const list = book.effective('妹妹');
    const p = salonPrice({ kid: '妹妹', builds: list, rules });
    const next = applyChoice(lastStyle, i % 2 === 0 ? 'eye' : 'hat', (i + 2), rules);
    // 刻意用同一個毫秒測試 seq 去重機制
    const rec = salonRecord({ id: 'sty-id-' + i, at: baseAt, style: next, price: p, rules, existing: list });
    assert.ok(cleanBuild(rec), '紀錄應通過 cleanBuild 驗證');
    assert.equal(book.add('妹妹', rec), true, `第 ${i + 1} 次換裝應成功`);
    lastStyle = next;
    totalGemSpent[p.gemCode] += 5;
  }

  const eff = book.effective('妹妹');
  assert.equal(salonHistory(eff, rules).length, 6, '一天連換 6 次不應被擋');
  assert.deepEqual(currentStyle(eff, rules), lastStyle, '目前造型應為最新一次');
  assert.equal(ownedPets(eff, pRules).length, 1, '寵物紀錄不受造型室影響');
  assert.equal(ownedPets(eff, pRules)[0].palette, 0, '寵物毛色不受造型室 sty- 影響');

  // 驗證不寫入日記
  const diaryEntries = milestones({ builds: eff, plan: [], text: textRaw.calendar || {} });
  assert.equal(diaryEntries.filter((m) => m.id?.startsWith('sty-')).length, 0, '造型室不寫進日記');

  // 驗證錢包扣款與明細
  const w = computeWallet({
    history: [],
    bonuses: [{ id: 'b1', coins: 1000 }],
    spends: eff,
    rules: econ,
  });
  assert.equal(w.spent.coins, 100 + 6 * 50, '共扣 100（寵物）＋ 300（6次換裝）');
  assert.equal(w.spent.gems.math || 0, totalGemSpent.math);
  assert.equal(w.spent.gems.english || 0, totalGemSpent.english);

  const st = walletStatement({ history: [], spends: eff, rules: econ, now: baseAt + 1000 });
  const salonRows = st.spent.filter((r) => isSalonBuild({ kind: r.kind, key: r.key }));
  assert.equal(salonRows.length, 6, '收支明細應列出 6 筆造型室消費');
});

test('randomStyle 連續產生 100 套皆合法且維持互斥規則', () => {
  let seed = 42;
  const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let sawOutfit = false;
  let sawSplit = false;
  for (let i = 0; i < 100; i++) {
    const s = randomStyle(rules, rng);
    if (s.outfit > 0) {
      sawOutfit = true;
      assert.equal(s.top, 0);
      assert.equal(s.bottom, 0);
    } else {
      sawSplit = true;
      assert.ok(s.top >= 1 && s.top <= 20);
      assert.ok(s.bottom >= 1 && s.bottom <= 20);
    }
    assert.ok(/^#[0-9a-f]{6}$/.test(s.eyeColor));
    assert.ok(/^#[0-9a-f]{6}$/.test(s.hairColor));
  }
  assert.ok(sawOutfit && sawSplit, '隨機試搭應同時涵蓋套裝與上下身搭配');
});

console.log(`salon: ${passed} 項通過`);
