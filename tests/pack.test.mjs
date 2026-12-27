// 發佈時合成一個檔（2026-12-27，engine/pack.js、tools/pack.mjs）
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createSiteFetch, packFiles, PACK_URL } from '../engine/pack.js';
import { buildPack } from '../tools/pack.mjs';
import { loadLevels } from '../engine/levels.js';
import { loadBanks } from '../engine/words.js';
import { VERSION } from '../engine/version.js';

const root = new URL('../', import.meta.url);
const file = (p) => readFileSync(new URL(p, root), 'utf8');
let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; } catch (e) { console.error('✗ ' + name + '\n  ' + e.message); process.exitCode = 1; }
}
const res = (body, status = 200) => ({ ok: status < 400, status, text: async () => body, json: async () => JSON.parse(body) });
const pack = buildPack(root);
/** 假的網站：packBody 是合併檔的內容（null＝沒有這個檔），asked 記下問過哪些檔 */
function site(packBody) {
  const asked = [];
  const fetchFn = async (url) => {
    asked.push(url);
    if (url === PACK_URL) { if (packBody === null) return res('', 404); if (packBody instanceof Error) throw packBody; return res(packBody); }
    try { return res(file(url)); } catch { return res('', 404); }
  };
  return { asked, get: createSiteFetch({ fetchFn }) };
}
const textOf = (get) => async (url) => { const r = await get(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.text(); };
const loadAll = async (get) => {
  const l = await loadLevels('content/levels/', textOf(get));
  const b = await loadBanks(l.levels, 'content/words/', textOf(get));
  return { levels: l.levels, banks: b.banks, errors: [...l.errors, ...b.errors] };
};

await test('關卡、教材、設定、公告都在合併檔裡，內容一模一樣', () => {
  assert.equal(pack.version, VERSION);
  for (const n of JSON.parse(file('content/levels/index.json'))) assert.equal(pack.files['content/levels/' + n], file('content/levels/' + n));
  for (const n of readdirSync(new URL('content/words/', root)).filter((f) => f.endsWith('.md'))) assert.ok(pack.files['content/words/' + n], n);
  for (const n of ['config/text.json', 'config/backend.json', 'config/generators/math.json', 'content/updates.md']) assert.equal(pack.files[n], file(n));
});
await test('本機設定 config/local*.json 不會放進去', () => assert.deepEqual(Object.keys(pack.files).filter((k) => /local|private/.test(k)), []));
await test('有合併檔：全部關卡和教材只問 1 次，結果和一個一個讀一樣', async () => {
  const a = site(JSON.stringify(pack));
  const b = site(null);
  const [x, y] = [await loadAll(a.get), await loadAll(b.get)];
  assert.deepEqual(a.asked, [PACK_URL]);
  assert.ok(b.asked.length > 250);
  assert.deepEqual(x, y);
  assert.deepEqual(x.errors, []);
});
await test('合併檔壞掉、連不上、比程式舊：照舊一個一個讀', async () => {
  for (const bad of ['<html>', '{"version":"v0.0.1","files":{"config/text.json":"舊"}}', 'null', '{"files":{}}', new Error('斷線')]) {
    const s = site(bad);
    assert.equal(await (await s.get('config/text.json')).text(), file('config/text.json'));
    assert.deepEqual(s.asked, [PACK_URL, 'config/text.json']);
  }
});
await test('合併檔裡沒有的檔（每天的日曆、不存在的檔）去網站讀', async () => {
  const s = site(JSON.stringify(pack));
  assert.equal((await s.get('content/calendar/12-27.md')).status, 200);
  assert.equal((await s.get('content/levels/no.md')).status, 404);
  assert.equal((await s.get('toString')).status, 404);
});
await test('合併檔比程式新可以用（剛發佈，程式還是瀏覽器留著的）', () => {
  assert.ok(packFiles({ version: 'v99.0.0', files: {} }));
  assert.equal(packFiles({ version: 'v0.1.0', files: {} }), null);
});
await test('發佈流程會合成，而且失敗也照樣發佈；產生的檔不進 repo', () => {
  const y = file('.github/workflows/pages.yml');
  assert.match(y, /node tools\/pack\.mjs\n\s+continue-on-error: true/);
  assert.ok(y.indexOf('tools/pack.mjs\n') < y.indexOf('upload-pages-artifact'));
  assert.match(file('.gitignore'), /^content\/pack\.json$/m);
});

console.log(process.exitCode ? passed + ' 項通過，有失敗' : 'pack: ' + passed + ' 項通過');
