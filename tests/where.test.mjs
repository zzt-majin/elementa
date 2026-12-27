// tests/where.test.mjs：小公主在哪座島（engine/where.js）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whereOf, whereName } from '../engine/where.js';
let n = 0;
const test = (name, fn) => { try { fn(); n += 1; } catch (e) { console.log('✗ ' + name + '\n  ' + e.message); process.exitCode = 1; } };
const read = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const text = read('config/text.json').where;
const names = Object.fromEntries(read('config/subjects.json').islands.map((i) => [i.code, i.name]));

test('五座島都寫得出名字', () => {
  for (const [code, name] of Object.entries(names)) assert.equal(whereName(whereOf({ ground: { island: code } }), names, text), name);
  assert.equal(Object.keys(names).length, 5);
});
test('橋上、海上', () => {
  assert.equal(whereName(whereOf({ ground: { bridge: 'math-science' } }), names, text), text.bridge);
  assert.equal(whereName(whereOf({ diving: true, ground: { island: 'math' } }), names, text), text.sea);
});
test('小木屋房間、遊戲世界不顯示', () => assert.equal(whereName(whereOf({ off: true, ground: { island: 'math' }, last: { kind: 'island', island: 'math' } }), names, text), ''));
test('玩設施時沒有地面：照上一次的；從來沒有就不顯示', () => {
  const last = { kind: 'island', island: 'english' };
  assert.equal(whereOf({ last }), last);
  assert.equal(whereName(whereOf(), names, text), '');
});
test('不認得的島不顯示', () => assert.equal(whereName({ kind: 'island', island: 'x' }, names, text), ''));
test('文字都有寫', () => { for (const k of ['tag', 'bridge', 'sea', 'me']) assert.ok(text[k]); assert.ok(text.tag.includes('{name}')); });
console.log(process.exitCode ? n + ' 項通過，有失敗' : 'where: ' + n + ' 項通過');
