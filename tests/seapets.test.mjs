// 用 Node 跑：node tests/seapets.test.mjs
// 收服錯題小怪當海洋寵物（2026-12-09）：五種動物、收服和放回大海的紀錄、每天 30 木材＋30 石材、岸邊等著被收服的小怪。
import { readFileSync } from 'node:fs';
import { seaRules, speciesOf, seaKey, parseSeaKey, seaPets, nextSeaN, catchRecord, releaseRecord, seaFees, seaHungry, catchState, waitingSea } from '../engine/seapets.js';
import { petRules, ownedPets, petFees, lookRecord, paletteSet, petPalettes, recolored } from '../engine/pets.js';
import { milestones } from '../engine/diary.js';
import { walletStatement, economyRules } from '../engine/economy.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const read = (f) => JSON.parse(readFileSync(new URL('../config/' + f, import.meta.url), 'utf8'));
const monCfg = read('monsters.json');
const petCfg = read('pets.json');
const text = read('text.json');
const R = seaRules(monCfg);
const P = petRules(petCfg);

// 設定
ok(R.species.map((x) => x.name).join() === '章魚,烏賊,水母,海星,海鰻', '五種：章魚、烏賊、水母、海星、海鰻');
ok(R.fee.wood === 30 && R.fee.stone === 30, '每天 30 木材＋30 石材');
ok(R.landSpeed === 0.5 && R.seaSpeed === 1, '陸地是土狗的 0.5 倍、海裡一樣快');
ok(R.needItems.join() === 'axe,shovel', '要先有斧頭和鏟子');
ok(P.palettes.sea.length === 20, '海洋寵物有 20 組顏色');
ok(paletteSet({ look: 'sea' }, P) === P.palettes.sea && paletteSet({ look: 'cat' }, P) === P.palettes.cat, '海洋寵物用 sea 那套顏色');
ok(seaRules({}).fee.wood === 30 && seaRules({ sea: { fee: { wood: -1 } } }).fee.wood === 30, '亂填用預設');

// 哪一種動物
const skills = Object.keys(read('skills.json').names);
ok(skills.every((c) => speciesOf(c, R).code === speciesOf(c, R).code), '同一種題型永遠是同一種動物');
const kinds = new Set(skills.map((c) => speciesOf(c, R).code));
ok(kinds.size === 5, '全站題型五種動物都會出現：' + [...kinds]);

// key
ok(seaKey(1, 'factor-gcd') === 'pet-sea-1-factor-gcd', '收服的 key');
ok(JSON.stringify(parseSeaKey('pet-seaoff-2-factor-gcd')) === JSON.stringify({ n: 2, code: 'factor-gcd', off: true }), '放回大海的 key');
ok(parseSeaKey('pet-tudog') === null && parseSeaKey('pet-sea-0-x') === null && parseSeaKey('pet-sea-1-中文') === null, '不是海洋寵物的 key');

// 收服、放回大海、再收服
const D = (d, h = 10) => Date.UTC(2026, 11, d, h - 8); // 台灣時間 12/d h 點
let list = [{ id: 'g', at: D(1), kind: 'pet', key: 'pet-tudog-gift', coins: 0, gems: {}, name: '阿福' }];
const c1 = catchRecord({ id: 'c1', at: D(9), code: 'factor-gcd', name: '  小藍 ', builds: list, rules: R });
ok(c1 && c1.kind === 'pet' && c1.key === 'pet-sea-1-factor-gcd' && c1.coins === 0 && c1.name === '小藍', '收服記成寵物、不花錢、名字去掉空白');
ok(catchRecord({ id: 'x', at: D(9), code: 'factor-gcd', name: '', builds: list, rules: R }) === null, '沒有名字不能收服');
ok(catchRecord({ id: 'x', at: D(9), code: 'BAD code', name: 'a', builds: list, rules: R }) === null, '題型代號不對不能收服');
list = [...list, c1];
ok(catchRecord({ id: 'x', at: D(9), code: 'factor-gcd', name: '又一隻', builds: list, rules: R }) === null, '同一種題型已經有一隻，不能再收服');
let sp = seaPets(list, R);
ok(sp.active.length === 1 && sp.active[0].name === '小藍' && sp.active[0].species.code === speciesOf('factor-gcd', R).code, '養了一隻');
ok(ownedPets(list, P).length === 1 && ownedPets(list, P)[0].key === 'pet-tudog-gift', '海洋寵物不算貓狗（不佔 3 隻名額）');
ok(petFees({ builds: list, rules: P, now: D(12) }).pets.length === 1, '海洋寵物不扣歐巴幣');
const off = releaseRecord({ id: 'o1', at: D(12, 9), pet: sp.active[0] });
ok(off && off.key === 'pet-seaoff-1-factor-gcd' && off.coins === 0, '放回大海的紀錄');
list = [...list, off];
sp = seaPets(list, R);
ok(sp.active.length === 0 && sp.released.length === 1 && sp.released[0].offAt === D(12, 9), '放回大海以後沒有養了');
ok(nextSeaN('factor-gcd', list) === 2, '再收服是第 2 次');
const c2 = catchRecord({ id: 'c2', at: D(14), code: 'factor-gcd', name: '小藍二號', builds: list, rules: R });
ok(c2 && c2.key === 'pet-sea-2-factor-gcd', '放回大海以後可以再收服');
list = [...list, c2];
ok(seaPets(list, R).active.length === 1 && seaPets(list, R).released.length === 1, '再收服的那隻在養');

// 木材石材
let f = seaFees({ builds: [c1], rules: R, now: D(9, 23) });
ok(f.wood === 0 && f.stone === 0, '收服那天不扣');
f = seaFees({ builds: [c1], rules: R, now: D(11, 8) });
ok(f.wood === 60 && f.stone === 60 && f.pets[0].days === 2, '隔天開始每天 30＋30');
f = seaFees({ builds: list, rules: R, now: D(16) });
ok(f.pets.find((x) => x.key === c1.key).days === 3, '放回大海那天為止（12/9 收服、12/12 放回 = 3 天）');
ok(f.pets.find((x) => x.key === c2.key).days === 2 && f.wood === 150 && f.stone === 150, '再收服的從那天重新算');
ok(seaHungry({ wood: -1, stone: 5 }) && seaHungry({ wood: 5, stone: -30 }) && !seaHungry({ wood: 0, stone: 0 }), '木材或石材是負的就沒力氣');

// 道具
ok(catchState(['axe', 'shovel'], R) === 'ready' && catchState(['axe'], R) === 'tools' && catchState([], R) === 'tools', '要有斧頭和鏟子');

// 岸邊等著被收服的
const status = { learned: [
  { code: 'factor-gcd', learnedAt: D(9) },
  { code: 'factor-lcm', learnedAt: D(8) },
  { code: 'factor-prime', learnedAt: D(1) },
] };
const from = D(7, 17.5);
let w = waitingSea(status, { builds: [], rules: R, from });
ok(w.map((x) => x.code).join() === 'factor-gcd,factor-lcm', '小怪上線以後學會的才在岸邊等');
ok(w[0].species.code === speciesOf('factor-gcd', R).code, '等的小怪是那一種動物');
w = waitingSea(status, { builds: [c1], rules: R, from });
ok(w.map((x) => x.code).join() === 'factor-lcm', '已經收服的不再等');
w = waitingSea(status, { builds: [c1, off], rules: R, from });
ok(w.map((x) => x.code).join() === 'factor-gcd,factor-lcm', '放回大海以後又在岸邊等');
w = waitingSea(status, { builds: [], rules: R, from, later: (c) => c === 'factor-gcd' });
ok(w.map((x) => x.code).join() === 'factor-lcm', '今天按過「下次再說」的明天再來');
ok(waitingSea(status, { builds: [], rules: R, from, max: 1 }).length === 1, '一座島最多 max 隻');

// 換顏色
const seaPet = { key: c1.key, look: { look: 'sea', species: 'star', colors: { body: '#8fd4f5', dark: '#000', light: '#fff' } } };
const look = lookRecord({ id: 'l', at: D(10), pet: seaPet, palette: 3, rules: P });
ok(look && look.kind === 'look' && look.gems.math === 10, '海洋寵物可以換顏色（10 鑽石）');
ok(petPalettes([c1, look]).get(c1.key) === 3, '換了第 3 組');
ok(recolored(seaPet.look, 3, P).colors.body === P.palettes.sea[2].body, '換成海洋配色');
ok(lookRecord({ id: 'l', at: D(10), pet: { key: 'pet-sea-1-x', look: { look: 'sea' } }, palette: 21, rules: P }) === null, '沒有第 21 組');

// 日記：海洋寵物不寫成「買了寵物」（world/main.js 另外寫）
const ev = milestones({ builds: [c1, off], text: text.calendar || {}, breeds: {}, timeZone: 'Asia/Taipei' });
ok(!(ev || []).some((e) => String(e.id).startsWith('pet-sea')), '日記不把收服寫成買寵物');

// 收支明細：資源頁
const st = walletStatement({ history: [], rules: economyRules(read('economy.json')), materialFees: seaFees({ builds: [c1], rules: R, now: D(11, 8) }).pets.map((x) => ({ ...x, name: '小藍' })), now: D(11, 8) });
ok(st.materials.spent.wood === 60 && st.materials.wood === -60, '資源明細扣掉海洋寵物吃的');
ok(st.rows.some((r) => r.type === 'seaFee' && r.group === 'material' && r.name === '小藍' && r.days === 2), '明細有一列海洋寵物飼料');

// 畫面文字
const T = text.monster;
const keys = ['waitSign', 'waitDoor', 'catchAsk', 'catchLead', 'catchFee', 'catchTotal', 'catchLaterNote', 'catchChip', 'catchOk', 'catchLater', 'catchLaterFlash', 'catchNeedTools', 'catchDone', 'releaseDone', 'releaseSheet', 'seaCatchTitle', 'seaCatchBody', 'seaCatchDiary', 'seaOffTitle', 'seaOffBody', 'seaOffDiary', 'seaTiredBubble', 'seaBellTired'];
ok(keys.every((k) => typeof T[k] === 'string' && T[k]), 'text.json 的 monster 有收服的字');
ok(!!(text.shop.seaRelease && text.shop.seaReleaseNote) && JSON.stringify(text).includes('"seaFee"'), 'text.json 有放回大海、海洋寵物飼料的字');
ok(/30 木材|{wood} 木材/.test(T.catchFee), '收服視窗寫清楚每天吃多少');

if (fail.length) { console.error('失敗：\n' + fail.join('\n')); console.log(`seapets: 通過 ${pass} 項，失敗 ${fail.length} 項`); process.exit(1); }
console.log(`seapets: ${pass} 項通過`);
