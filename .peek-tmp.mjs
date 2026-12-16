import { readFile } from 'node:fs/promises';
import { loadLevels } from './engine/levels.js';
import { loadBanks } from './engine/words.js';
import { generateQuestion } from './engine/generate.js';
import { createRng } from './engine/rng.js';
const root=process.cwd()+'/';
const { levels: raw } = await loadLevels(root + 'content/levels', (p) => readFile(p, 'utf8'));
const { banks } = await loadBanks(raw, root + 'content/words', (p) => readFile(p, 'utf8'));
const [bank, ...types]=process.argv.slice(2); const rng=createRng(99);
for (const t of types) for (let i=0;i<3;i++){ const q=generateQuestion(t,rng,{bank:banks[bank]}); console.log(t,'|',q.text.replace(/\n/g,' / ').slice(0,90),'|',(q.options||[]).map(o=>(o.correct?'*':'')+o.text).join(' ; '), q.answers||''); }
