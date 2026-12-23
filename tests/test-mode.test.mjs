import assert from 'node:assert/strict';
import {
  TEST_MODE_DEFAULTS,
  letterFromKeyEvent,
  createSecretTrigger,
  createMemoryStorage,
  createMemoryBookStorage,
  buildTestModeBuilds,
  applyTestWallet,
  applyTestMaterials,
} from '../engine/test-mode.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

// 1. 字母擷取（包含注音輸入法下的 code 優先）
test('letterFromKeyEvent 優先辨識實體鍵位 code', () => {
  assert.equal(letterFromKeyEvent({ code: 'KeyB', key: 'Process' }), 'B');
  assert.equal(letterFromKeyEvent({ code: 'KeyA', key: 'ㄇ' }), 'A');
  assert.equal(letterFromKeyEvent({ code: '', key: 'b' }), 'B');
  assert.equal(letterFromKeyEvent({ code: '', key: 'a' }), 'A');
  assert.equal(letterFromKeyEvent({ code: 'Digit1', key: '1' }), '');
});

// 2. 未先按視角重置不會觸發
test('未 arm 直接輸入 BABA 不觸發', () => {
  const tr = createSecretTrigger();
  for (const c of ['KeyB', 'KeyA', 'KeyB', 'KeyA']) {
    const r = tr.feed({ code: c }, 1000);
    assert.equal(r.matched, false);
    assert.equal(r.consume, false);
  }
});

// 3. 按視角重置後 8 秒內連續輸入 BABA 成功觸發，且 A 鍵被攔截不讓角色移動
test('arm 後連續輸入 BABA 成功觸發並消耗按鍵', () => {
  const tr = createSecretTrigger({ windowMs: 8000 });
  tr.arm(1000);
  assert.equal(tr.isArmed(1500), true);
  assert.deepEqual(tr.feed({ code: 'KeyB', key: 'b' }, 1100), { matched: false, consume: true });
  assert.deepEqual(tr.feed({ code: 'KeyA', key: 'a' }, 1200), { matched: false, consume: true });
  assert.deepEqual(tr.feed({ code: 'KeyB', key: 'B' }, 1300), { matched: false, consume: true });
  assert.deepEqual(tr.feed({ code: 'KeyA', key: 'Process' }, 1400), { matched: true, consume: true });
  // 觸發後自動解除
  assert.equal(tr.isArmed(1500), false);
});

// 4. 支援按 Shift 或 CapsLock 不中斷
test('按 Shift 與 CapsLock 不會中斷 BABA 輸入', () => {
  const tr = createSecretTrigger();
  tr.arm(1000);
  assert.equal(tr.feed({ code: 'ShiftLeft', key: 'Shift' }, 1050).matched, false);
  assert.equal(tr.feed({ code: 'KeyB', key: 'B' }, 1100).consume, true);
  assert.equal(tr.feed({ code: 'CapsLock', key: 'CapsLock' }, 1150).consume, false);
  assert.equal(tr.feed({ code: 'KeyA', key: 'A' }, 1200).consume, true);
  assert.equal(tr.feed({ code: 'KeyB', key: 'B' }, 1300).consume, true);
  assert.equal(tr.feed({ code: 'KeyA', key: 'A' }, 1400).matched, true);
});

// 5. 超過時間視窗自動失效
test('超過 8 秒後輸入 BABA 不觸發', () => {
  const tr = createSecretTrigger({ windowMs: 8000 });
  tr.arm(1000);
  assert.equal(tr.isArmed(9001), false);
  assert.deepEqual(tr.feed({ code: 'KeyB' }, 9001), { matched: false, consume: false });
});

// 6. 中途按錯鍵立刻取消
test('中途按其他鍵會取消等待，不影響後續正常操作', () => {
  const tr = createSecretTrigger();
  tr.arm(1000);
  assert.equal(tr.feed({ code: 'KeyB' }, 1100).consume, true);
  assert.deepEqual(tr.feed({ code: 'KeyW' }, 1200), { matched: false, consume: false });
  assert.equal(tr.isArmed(1300), false);
});

// 7. 允許重複按第一個字重試（BBABA）
test('多按一次 B 再接 ABA 仍可觸發', () => {
  const tr = createSecretTrigger();
  tr.arm(1000);
  assert.equal(tr.feed({ code: 'KeyB' }, 1100).consume, true);
  assert.equal(tr.feed({ code: 'KeyB' }, 1200).consume, true);
  assert.equal(tr.feed({ code: 'KeyA' }, 1300).consume, true);
  assert.equal(tr.feed({ code: 'KeyB' }, 1400).consume, true);
  assert.equal(tr.feed({ code: 'KeyA' }, 1500).matched, true);
});

// 8. 忽略長按 repeat 與修飾組合鍵（Ctrl/Alt/Meta）與非鍵盤
test('忽略 repeat、修飾組合鍵與非鍵盤事件', () => {
  const tr = createSecretTrigger();
  tr.arm(1000);
  assert.equal(tr.feed({ code: 'KeyB', repeat: true }, 1100).consume, false);
  assert.equal(tr.feed({ code: 'KeyB', ctrlKey: true }, 1100).consume, false);
  assert.equal(tr.feed({ code: 'KeyB', isKeyboard: false }, 1100).consume, false);
  assert.equal(tr.isArmed(1200), true);
});

// 9. 純記憶體儲存不污染外部
test('createMemoryStorage 完整獨立運作', () => {
  const mem = createMemoryStorage({ a: '1' });
  assert.equal(mem.getItem('a'), '1');
  assert.equal(mem.getItem('b'), null);
  mem.setItem('b', '2');
  assert.equal(mem.getItem('b'), '2');
  mem.removeItem('a');
  assert.equal(mem.getItem('a'), null);
  assert.deepEqual(mem.snapshot(), { b: '2' });

  const book = createMemoryBookStorage(JSON.stringify({ k: [1, 2] }));
  assert.deepEqual(book.load(), { k: [1, 2] });
  book.save({ k: [1, 2, 3] });
  assert.deepEqual(book.load(), { k: [1, 2, 3] });
  const bad = createMemoryBookStorage('{not-json');
  assert.deepEqual(bad.load(), {});
});

// 10. 測試模式虛擬解鎖（全部橋、道具、遊戲世界與當日門票，不重複覆蓋已存在的）
test('buildTestModeBuilds 補齊所有橋、道具與任意門且不重複', () => {
  const plan = [{ key: 'math-chinese' }, { key: 'math-english' }];
  const items = [{ code: 'frisbee', name: '飛盤' }, { code: 'wand', name: '魔杖' }];
  const existing = [{ key: 'math-chinese' }, { key: 'item-frisbee' }];
  const recs = buildTestModeBuilds({ plan, items, existing, now: 5000, day: '2026-12-03' });
  const keys = recs.map((r) => r.key);
  assert.deepEqual(keys, ['math-english', 'item-wand', 'gw-unlock', 'gw-day-20261203']);
  for (const r of recs) {
    assert.equal(r.coins, 0);
    assert.deepEqual(r.gems, {});
  }
});

// 11. 測試資源疊加計算
test('applyTestWallet 與 applyTestMaterials 疊加測試資源且不修改原物件', () => {
  const orig = { coins: 50, gems: { math: 3 } };
  const w = applyTestWallet(orig, ['math', 'english', 'chinese']);
  assert.equal(w.coins, 50 + TEST_MODE_DEFAULTS.bonusCoins);
  assert.equal(w.gems.math, 3 + TEST_MODE_DEFAULTS.bonusGems);
  assert.equal(w.gems.english, TEST_MODE_DEFAULTS.bonusGems);
  assert.equal(w.gems.chinese, TEST_MODE_DEFAULTS.bonusGems);
  assert.equal(orig.coins, 50);
  assert.equal(orig.gems.english, undefined);

  // 木材石材：不管原本有多少（海洋寵物吃到負的也一樣），一進去就是 9999，之後照樣加減
  for (const start of [{ wood: 2, stone: 4 }, { wood: 1999, stone: 0 }, { wood: -60, stone: -710 }]) {
    assert.deepEqual(applyTestMaterials(start), { wood: 9999, stone: 9999 });
    assert.deepEqual(applyTestMaterials({ wood: start.wood - 1000, stone: start.stone + 10 }, start), { wood: 8999, stone: 10009 });
  }
});

console.log(`test-mode: ${passed} 通過`);
