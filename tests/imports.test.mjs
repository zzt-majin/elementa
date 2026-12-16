// 瀏覽器載入前的檢查（2026-12-16 深夜：world/main.js 同一個名字 import 兩次，網站卡在「群島正在浮出海面…」，
// node --check 和其他測試都抓不到，所以加這支）。
// 檢查 world、engine、avatar、games 每個 .js：
//   1. 同一個名字 import 兩次（例如 unlockRecord 從兩個檔 import）
//   2. import 的名字和這個檔頂層的 const／let／var／function／class 撞名
//   3. import { 名字 } from './x.js' 的名字，那個檔真的有 export
//   4. 用 Node 當成 ES 模組解析一次（語法錯就會被抓到；不執行）
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
const fails = [];
function ok(cond, msg) { if (!cond) fails.push(msg); else pass++; }
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
for (const d of ['world', 'engine', 'avatar', 'games']) if (existsSync(join(ROOT, d))) walk(join(ROOT, d));
ok(files.length > 50, '找到 .js 檔（' + files.length + ' 個）');

const exportsCache = new Map();
function exportsOf(file) {
  if (exportsCache.has(file)) return exportsCache.get(file);
  const s = readFileSync(file, 'utf8');
  const names = new Set();
  for (const m of s.matchAll(/^export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+(\w+)/gm)) names.add(m[1]);
  for (const m of s.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const part of m[1].split(',')) { const t = part.trim(); if (!t) continue; const as = t.match(/\bas\s+(\w+)$/); names.add(as ? as[1] : t); }
  if (/^export\s+default\b/m.test(s)) names.add('default');
  exportsCache.set(file, names);
  return names;
}
function importsOf(s) {
  const list = [];
  for (const m of s.matchAll(/^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/gm)) {
    const spec = m[1];
    const from = m[2];
    const star = spec.match(/\*\s+as\s+(\w+)/);
    if (star) list.push({ local: star[1], name: '*', from });
    const def = spec.match(/^(\w+)/);
    if (def && !star) list.push({ local: def[1], name: 'default', from });
    const br = spec.match(/\{([\s\S]*)\}/);
    if (br) for (const part of br[1].split(',')) {
      const t = part.replace(/\/\/.*$/gm, '').trim();
      if (!t) continue;
      const as = t.match(/^(\w+)\s+as\s+(\w+)$/);
      list.push(as ? { local: as[2], name: as[1], from } : { local: t, name: t, from });
    }
  }
  return list;
}
for (const f of files) {
  const rel = f.slice(ROOT.length + 1);
  const s = readFileSync(f, 'utf8');
  const imps = importsOf(s);
  const seen = new Set();
  for (const i of imps) { ok(!seen.has(i.local), rel + '：「' + i.local + '」import 了兩次'); seen.add(i.local); }
  for (const m of s.matchAll(/^(?:export\s+)?(?:async\s+)?(?:const|let|var|function\*?|class)\s+(\w+)/gm)) ok(!seen.has(m[1]), rel + '：import 的「' + m[1] + '」和檔案裡的宣告撞名');
  for (const i of imps) {
    if (!i.from.startsWith('.') || i.name === '*') continue;
    const target = resolve(dirname(f), i.from);
    if (!existsSync(target)) { ok(false, rel + '：找不到 ' + i.from); continue; }
    ok(exportsOf(target).has(i.name), rel + '：' + i.from + ' 沒有 export「' + i.name + '」');
  }
}
// 4. 語法：把每個檔當 ES 模組 --check（Node 22 用 --input-type 要從 stdin 讀）
for (const f of files) {
  const rel = f.slice(ROOT.length + 1);
  try { execFileSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(f), stdio: ['pipe', 'ignore', 'pipe'] }); ok(true, ''); }
  catch (err) { ok(false, rel + '：語法錯誤 ' + String(err.stderr || err.message).split('\n').find((l) => /Error/.test(l))); }
}
if (fails.length) { for (const m of fails) console.error('失敗：' + m); process.exit(1); }
console.log(`imports: ${pass} 項通過`);
