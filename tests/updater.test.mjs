// 網站有新版自己更新（2026-12-23，engine/updater.js）
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { updaterRules, parseVersion, versionIn, isNewer, importsIn, stylesIn, refreshAll, nextTry, updateMode, whyLoaded, pageMark, addLoadLog, readLoadLog } from '../engine/updater.js';
import { VERSION } from '../engine/version.js';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; } catch (e) { console.error('✗ ' + name + '\n  ' + e.message); process.exitCode = 1; }
}

await test('engine/version.js 和 docs/版號.md 的目前最新版一樣（每個 commit 都要改）', () => {
  assert.equal(VERSION, /目前最新版：(v[\d.]+)/.exec(file('docs/版號.md'))?.[1]);
  assert.ok(parseVersion(VERSION));
  assert.equal(versionIn(file('engine/version.js')), VERSION);
});
await test('比版號：看數字，不是看字', () => {
  assert.equal(isNewer('v5.30.0', 'v5.29.0'), true);
  assert.equal(isNewer('v5.10.0', 'v5.9.9'), true);
  assert.equal(isNewer('v6.0.0', 'v5.99.9'), true);
  assert.equal(isNewer('v5.29.0', 'v5.29.0'), false);
  assert.equal(isNewer('v5.28.9', 'v5.29.0'), false);
  for (const bad of ['', null, '<html>', 'v5.x']) assert.equal(isNewer(bad, 'v5.29.0'), false);
});
await test('設定亂寫不會壞', () => {
  assert.deepEqual(updaterRules(undefined), { on: true, everyMin: 10, backMin: 1, noticeSec: 4, maxTries: 2, awayMin: 5, logMax: 20 });
  assert.equal(updaterRules({ auto: { everyMin: 0 } }).everyMin, 1);
  assert.equal(updaterRules({ auto: { everyMin: 'x', on: false } }).on, false);
  assert.ok(updaterRules(JSON.parse(file('config/updates.json'))).on);
});
await test('同一版最多試 maxTries 次，換新版重新數', () => {
  const a = nextTry(null, 'v5.30.0', 2);
  const b = nextTry(a, 'v5.30.0', 2);
  assert.ok(a && b);
  assert.equal(nextTry(b, 'v5.30.0', 2), '');
  assert.ok(nextTry(b, 'v5.31.0', 2));
  assert.ok(nextTry('亂寫', 'v5.30.0', 2));
});
await test('找得到各種 import 和樣式檔，外面的網站不算', () => {
  assert.deepEqual(importsIn("import a from './a.js';\nimport {\n  b,\n  c as d,\n} from '../b.js'; // x\nexport { e } from './e.js';\nimport './f.js';\nimport * as THREE from 'three';\n// import z from './z.js';"), ['./a.js', '../b.js', './e.js', './f.js']);
  assert.deepEqual(stylesIn('<link rel="preconnect" href="x"><link rel="stylesheet" href="https://a.b/c.css"><link rel="stylesheet" href="w/a.css">'), ['w/a.css']);
});

const PAGE = 'https://site.test/elementa/';
const VER = PAGE + 'engine/version.js';
const onDisk = (order = []) => async (url) => { order.push(url); const p = decodeURI(url.slice(PAGE.length)); return file(p || 'index.html'); };
await test('真的網站：每個 .js、.css 都會重新問，版號檔最後', async () => {
  const order = [];
  const got = await refreshAll({ page: PAGE, versionUrl: VER, read: onDisk(order) });
  assert.equal(got.version, VERSION);
  assert.equal(order.at(-1), VER);
  assert.equal(order.length, new Set(order).size);
  const all = [];
  const walk = (d) => { for (const f of readdirSync(new URL(d, root))) { const p = d + f; if (statSync(new URL(p, root)).isDirectory()) walk(p + '/'); else if (/\.(js|css)$/.test(p)) all.push(PAGE + p); } };
  for (const d of ['world/', 'engine/', 'avatar/', 'games/']) walk(d);
  assert.deepEqual(all.filter((u) => !order.includes(u)), []);
});
await test('有一個檔失敗：丟出錯誤，而且版號檔沒有被換掉', async () => {
  const order = [];
  const read = onDisk(order);
  await assert.rejects(refreshAll({ page: PAGE, versionUrl: VER, read: (u) => (u.endsWith('/camera.js') ? Promise.reject(new Error('503')) : read(u)) }), /503/);
  assert.ok(!order.includes(VER));
});
await test('走路走到一半不會自己換，只放按鈕；還沒出發、離開很久回來才自己換', () => {
  const R = updaterRules({});
  assert.equal(updateMode({ ready: true, started: true, awayMs: 0 }, R), 'button');
  assert.equal(updateMode({ ready: true, started: true, awayMs: 4 * 60000 }, R), 'button');
  assert.equal(updateMode({ ready: true, started: true, awayMs: 5 * 60000 }, R), 'swap');
  assert.equal(updateMode({ ready: true, started: false }, R), 'swap');
  for (const started of [true, false]) assert.equal(updateMode({ ready: false, started, awayMs: 9e9 }, R), ''); // 寫測驗時什麼都不做
});
await test('重新整理的原因分得出來', () => {
  const m = (x) => pageMark({ from: 0, at: 600000, version: 'v5.73.2', ...x });
  assert.equal(whyLoaded(null, 'navigate'), '');
  assert.equal(whyLoaded('亂寫', 'reload'), '');
  assert.equal(whyLoaded(m({ end: 'update' }), 'reload'), 'update');
  assert.equal(whyLoaded(m({ end: 'bye' }), 'reload'), 'reload');
  assert.equal(whyLoaded(m({ end: 'bye' }), 'navigate'), '');
  assert.equal(whyLoaded(m({}), 'reload'), 'killed');
  assert.equal(whyLoaded(m({ hidden: true }), 'reload'), 'sleep');
  let log = '壞掉';
  for (let i = 0; i < 5; i++) log = addLoadLog(log, { at: i, why: 'killed', prev: m({}) }, 3);
  assert.deepEqual(readLoadLog(log).map((x) => x.at), [4, 3, 2]);
  assert.deepEqual(readLoadLog(log)[0], { at: 4, why: 'killed', v: 'v5.73.2', min: 10 });
  const T = JSON.parse(file('config/text.json')).updater;
  assert.ok(T.button && T.busy && T.fail);
  for (const w of ['update', 'reload', 'killed', 'sleep']) assert.ok(T.log.why[w]);
});
await test('提示的文字在 text.json', () => assert.ok(JSON.parse(file('config/text.json')).updater.notice));

console.log(process.exitCode ? passed + ' 項通過，有失敗' : 'updater: ' + passed + ' 項通過');
