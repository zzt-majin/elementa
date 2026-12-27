// tools/pack.mjs
// 把關卡、教材、設定合成 content/pack.json 一個檔，網站重新整理就不用問幾百次（docs/網站載入變快.md）。
// GitHub 發佈時自己跑（.github/workflows/pages.yml），家長不用做；產生的檔不放進 repo。
//   node tools/pack.mjs            寫到 content/pack.json
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../engine/version.js';
import { PACK_URL } from '../engine/pack.js';

// 資料夾 → 哪些檔。config/local*.json 是本機設定，絕對不放進來
const PARTS = [
  ['config/', /^(?!local).+\.json$/],
  ['config/generators/', /\.json$/],
  ['content/levels/', /\.(?:md|json)$/],
  ['content/words/', /\.md$/],
  ['content/', /^updates\.md$/],
];

export function buildPack(root) {
  const files = {};
  for (const [dir, want] of PARTS) {
    for (const d of readdirSync(new URL(dir, root), { withFileTypes: true })) {
      if (d.isFile() && want.test(d.name)) files[dir + d.name] = readFileSync(new URL(dir + d.name, root), 'utf8').replace(/^\uFEFF/, '');
    }
  }
  return { version: VERSION, files };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = new URL('../', import.meta.url);
  const pack = buildPack(root);
  const text = JSON.stringify(pack);
  writeFileSync(new URL(PACK_URL, root), text);
  console.log(`${PACK_URL}：${Object.keys(pack.files).length} 個檔，${Math.round(Buffer.byteLength(text) / 1024)} KB，${pack.version}`);
}
