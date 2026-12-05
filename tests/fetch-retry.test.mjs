// 用 Node 跑：node tests/fetch-retry.test.mjs
// 讀檔失敗自動再試：503／429／網路斷掉會重試，404 不重試，最多再試 3 次。
import assert from 'node:assert/strict';
import { fetchRetry, shouldRetry, RETRY_DELAYS } from '../engine/fetch-retry.js';

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; } catch (err) { console.error('✗ ' + name + '\n  ' + err.message); process.exitCode = 1; }
}
/** 假的 fetch：照順序回傳 answers 裡的狀態碼（'net' 代表網路斷掉） */
function fake(answers) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const a = answers[Math.min(calls.length - 1, answers.length - 1)];
    if (a === 'net') throw new TypeError('Failed to fetch');
    return { ok: a >= 200 && a < 300, status: a, text: async () => 'ok' };
  };
  return { fn, calls };
}
const waits = [];
const sleep = async (ms) => { waits.push(ms); };

await test('哪些狀態碼要重試', () => {
  assert.equal(shouldRetry(503), true);
  assert.equal(shouldRetry(500), true);
  assert.equal(shouldRetry(429), true);
  assert.equal(shouldRetry(404), false);
  assert.equal(shouldRetry(403), false);
});

await test('一次就成功：不等待、只讀一次', async () => {
  const f = fake([200]);
  waits.length = 0;
  const r = await fetchRetry('a.md', {}, { fetchFn: f.fn, sleep });
  assert.equal(r.ok, true);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(waits, []);
});

await test('503 兩次後成功（手機截圖的情況）', async () => {
  const f = fake([503, 503, 200]);
  waits.length = 0;
  const r = await fetchRetry('jie-6a-math-unit-02.md', {}, { fetchFn: f.fn, sleep });
  assert.equal(r.ok, true);
  assert.equal(f.calls.length, 3);
  assert.deepEqual(waits, RETRY_DELAYS.slice(0, 2));
});

await test('網路斷掉一次後成功', async () => {
  const f = fake(['net', 200]);
  const r = await fetchRetry('a.md', {}, { fetchFn: f.fn, sleep });
  assert.equal(r.ok, true);
  assert.equal(f.calls.length, 2);
});

await test('一直 503：最多讀 4 次，回傳最後的 503', async () => {
  const f = fake([503]);
  const r = await fetchRetry('a.md', {}, { fetchFn: f.fn, sleep });
  assert.equal(r.status, 503);
  assert.equal(f.calls.length, 1 + RETRY_DELAYS.length);
});

await test('一直連不上：最後丟出錯誤', async () => {
  const f = fake(['net']);
  await assert.rejects(fetchRetry('a.md', {}, { fetchFn: f.fn, sleep }), /Failed to fetch/);
  assert.equal(f.calls.length, 4);
});

await test('404 不重試', async () => {
  const f = fake([404, 200]);
  const r = await fetchRetry('nope.md', {}, { fetchFn: f.fn, sleep });
  assert.equal(r.status, 404);
  assert.equal(f.calls.length, 1);
});

console.log(process.exitCode ? passed + ' 項通過，有失敗' : 'fetch-retry: ' + passed + ' 項通過');
