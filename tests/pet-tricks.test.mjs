// 用 Node 跑：node tests/pet-tricks.test.mjs
// 寵物停下來時的隨機小動作（2026-12-09）：狗狗追尾巴轉圈、伸懶腰、快快搖尾巴；貓咪打哈欠、伸懶腰、快速往前衝。
import { readFileSync } from 'node:fs';
import { trickKind, pickTrick, trickEnvelope, trickMods } from '../avatar/pet-tricks.js';
import { createPetBrain, dashSpot } from '../avatar/pet-walk.js';
import { createWalker } from '../avatar/walk.js';
import { createPetMotionState, stepPetPose } from '../avatar/pet-pose.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
let seed = 11;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const world = JSON.parse(readFileSync(new URL('../config/world.json', import.meta.url), 'utf8'));
const conf = world.pets.tricks;

// 設定檔
ok(conf && conf.chance > 0 && conf.chance <= 1, 'world.json 有 pets.tricks.chance');
ok(['spin', 'stretch', 'wag'].every((k) => conf.dog[k]), '狗狗有追尾巴、伸懶腰、搖尾巴');
ok(['yawn', 'stretch', 'dash'].every((k) => conf.cat[k]), '貓咪有打哈欠、伸懶腰、往前衝');

// 狗還是貓
ok(trickKind('cat') === 'cat' && trickKind({ look: 'cat' }) === 'cat', '貓是 cat');
ok(['tudog', 'shepherd', 'husky', 'lab', undefined].every((l) => trickKind(l) === 'dog'), '其他都是狗');

// 挑動作
ok(pickTrick({ ...conf, chance: 0 }, 'dog', rand) === null, '機率 0 不做');
const all = { ...conf, chance: 1 };
const seen = { dog: new Set(), cat: new Set() };
let badSpin = null; let badDash = null; let badTime = null;
for (let i = 0; i < 600; i++) {
  for (const kind of ['dog', 'cat']) {
    const tr = pickTrick(all, kind, rand);
    seen[kind].add(tr.name);
    if (tr.name === 'spin' && !(tr.turns >= 3 && tr.turns <= 5 && Number.isInteger(tr.turns) && Math.abs(tr.dur - tr.turns * 0.7) < 1e-9)) badSpin = tr;
    if (tr.name === 'dash' && !(tr.dist >= 4 && tr.dist <= 6 && tr.speed === 3 && tr.dur === 3)) badDash = tr;
    if (['stretch', 'wag', 'yawn'].includes(tr.name) && !(tr.dur >= 1.8 && tr.dur <= 2.8)) badTime = tr;
  }
}
ok([...seen.dog].sort().join() === 'spin,stretch,wag', '狗狗只做狗狗的三個動作，三個都會出現：' + [...seen.dog]);
ok([...seen.cat].sort().join() === 'dash,stretch,yawn', '貓咪只做貓咪的三個動作，三個都會出現：' + [...seen.cat]);
ok(!badSpin, '追尾巴轉 3～5 圈、一圈 0.7 秒');
ok(!badDash, '往前衝 4～6 公尺、3 倍速、最多 3 秒');
ok(!badTime, '伸懶腰、搖尾巴、打哈欠的秒數在設定範圍');
let hits = 0;
for (let i = 0; i < 4000; i++) if (pickTrick(conf, 'dog', rand)) hits++;
ok(hits > 1400 && hits < 1800, '大約四成會做動作：' + hits + '/4000');
ok(pickTrick({ chance: 1, dog: { spin: conf.dog.spin } }, 'cat', rand) === null, '沒有貓咪清單就不做');

// 進場退場
ok(trickEnvelope(0, 2) === 0 && trickEnvelope(2, 2) === 0 && trickEnvelope(1, 2) === 1, '開始和結束是 0，中間是 1');

// 每個動作的樣子
const spin = { name: 'spin', t: 0, dur: 2.8, turns: 4 };
ok(trickMods({ ...spin, t: 0 }).spinY === 0, '追尾巴開始時沒轉');
ok(Math.abs(trickMods({ ...spin, t: 2.8 }).spinY - 4 * Math.PI * 2) < 1e-9, '追尾巴轉完剛好 4 圈（面向和原來一樣）');
ok(trickMods({ ...spin, t: 1.4 }).legSpeed > 0, '轉圈時腳在踏步');
ok(trickMods({ name: 'stretch', t: 1, dur: 2 }).bow === 1, '伸懶腰中間身體壓到最低');
ok(trickMods({ name: 'wag', t: 1.2, dur: 2.5 }).wagMul === 2.5, '快快搖尾巴是 2.5 倍快');
const yawn = trickMods({ name: 'yawn', t: 1, dur: 2 });
ok(yawn.yawn === 1 && yawn.closeEyes && yawn.headUp > 0, '打哈欠：張嘴、閉眼、抬頭');
ok(trickMods(null).bow === 0 && trickMods(null).wagMul === 1, '沒有動作就是平常的樣子');

// 姿勢計算
{
  const base = stepPetPose(createPetMotionState(), 0.05, 0, false);
  const bow = stepPetPose(createPetMotionState(), 0.05, 0, false, {}, { bow: 1, tailUp: 1 });
  ok(base.bodyPitch === 0 && bow.bodyPitch > 0.2, '伸懶腰：身體往前低');
  ok(bow.legFLX < base.legFLX - 0.5 && bow.legFRX < base.legFRX - 0.5, '伸懶腰：前腳往前伸');
  ok(Math.abs(bow.legBLX + bow.bodyPitch) < 1e-9, '伸懶腰：後腳轉回來站直');
  ok(bow.bodyY < base.bodyY, '伸懶腰：身體壓低一點');
  ok(Math.abs(bow.tailX + bow.bodyPitch) < 1e-9, '貓伸懶腰尾巴豎直');
  const y = stepPetPose(createPetMotionState(), 0.05, 0, false, {}, { yawn: 1, headUp: 0.45, closeEyes: true });
  ok(y.mouthOpen === 1 && y.blink && y.headRotX < base.headRotX - 0.3, '打哈欠：嘴巴張開、閉眼、抬頭');
  ok(base.mouthOpen === 0, '平常嘴巴不張開');
  const a = createPetMotionState(); const b = createPetMotionState();
  for (let i = 0; i < 10; i++) { stepPetPose(a, 0.05, 0, false); stepPetPose(b, 0.05, 0, false, {}, { wagMul: 2.5 }); }
  ok(Math.abs(b.wag - a.wag * 2.5) < 1e-9, '尾巴搖 2.5 倍快');
  const r = createPetMotionState(); let maxRoll = 0;
  for (let i = 0; i < 20; i++) maxRoll = Math.max(maxRoll, Math.abs(stepPetPose(r, 0.03, 0, false, {}, { roll: 0.08 }).bodyRoll));
  ok(maxRoll > 0.03, '快快搖尾巴屁股會扭');
  const h = createPetMotionState(); let hp;
  for (let i = 0; i < 40; i++) hp = stepPetPose(h, 0.05, 0, true, {}, { bow: 1, yawn: 1, legSpeed: 3 });
  ok(hp.bodyPitch === 0 && hp.mouthOpen === 0, '肚子餓時不做動作');
  const leg = stepPetPose(createPetMotionState(), 0.1, 0, false, {}, { legSpeed: 1.6 });
  ok(Math.abs(leg.legFLX) > 0.01, '轉圈時原地踏步');
}

// 寵物的腦袋
const home = { type: 'circle', cx: 0, cz: 0, r: 24, grassR: 21, slopeR: 22.5, sandTop: 0.6, island: 'math' };
const area = { grounds: [home], obstacles: [] };
function runTo(brain, w, secs, hungry = false) { for (let i = 0; i < secs / 0.05; i++) brain.update(0.05, area, hungry); }
{
  // 狗狗：每次停下來都轉圈
  const w = createWalker({ x: 0, z: 0 }, { speed: 2.6, body: 0.28 });
  const brain = createPetBrain(w, { rest: [0.5, 0.6], range: 8, hop: 0, rand, tricks: { chance: 1, dog: { spin: conf.dog.spin } }, kind: 'dog' });
  let got = null;
  for (let i = 0; i < 600 && !got; i++) { brain.update(0.05, area, false); if (brain.trick) got = { ...brain.trick, x: w.x, z: w.z }; }
  ok(got && got.name === 'spin', '跑到地方停下來就開始轉圈');
  let moved = 0; let n = 0;
  while (brain.trick && n < 200) { const x0 = w.x; const z0 = w.z; brain.update(0.05, area, false); moved += Math.hypot(w.x - x0, w.z - z0); n++; }
  ok(moved < 1e-6, '轉圈時待在原地');
  ok(!brain.trick && Math.abs(n * 0.05 - got.dur) < 0.11, '轉完就結束');
  ok(brain.wait > 0, '轉完再休息一下才出發');
}
{
  // 肚子餓：馬上停
  const w = createWalker({ x: 0, z: 0 }, { speed: 2.6, body: 0.28 });
  const brain = createPetBrain(w, { rand, tricks: conf, kind: 'dog' });
  ok(brain.forceTrick('wag', area) && brain.trick?.name === 'wag', '可以叫狗狗搖尾巴（檢查用）');
  ok(!brain.forceTrick('yawn', area), '狗狗不會打哈欠');
  brain.update(0.05, area, true);
  ok(brain.trick === null, '肚子餓時動作馬上停');
}
{
  // 貓咪往前衝
  const w = createWalker({ x: 0, z: 0, heading: 0 }, { speed: 2.6, body: 0.2 });
  const brain = createPetBrain(w, { rand, tricks: conf, kind: 'cat' });
  ok(brain.forceTrick('dash', area) && w.boost === 3 && w.target, '往前衝：3 倍速往前跑');
  let maxSpd = 0; let n = 0;
  while (brain.trick && n < 200) { brain.update(0.05, area, false); maxSpd = Math.max(maxSpd, w.moving); n++; }
  ok(maxSpd > 2.6 * 2.5, '衝的時候比平常快很多：' + maxSpd.toFixed(1));
  ok(w.z > 3.5 && Math.abs(w.x) < 1, '往面向的方向衝 4～6 公尺：' + w.z.toFixed(1));
  ok(!brain.trick && w.boost === 1 && !w.target, '衝完速度變回來、停下來');
  ok(n * 0.05 <= 3.05, '最多衝 3 秒');
  // 面向海：轉不過去就不衝
  ok(dashSpot(area, { x: 0, z: 22 }, 0, 5) === null, '前面是海就不衝');
  ok(dashSpot(area, { x: 0, z: 0 }, 0, 5) !== null, '前面是地就衝');
  const w2 = createWalker({ x: 0, z: 22, heading: 0 }, { speed: 2.6, body: 0.2 });
  const b2 = createPetBrain(w2, { rand, tricks: conf, kind: 'cat' });
  ok(!b2.forceTrick('dash', area) && w2.boost === 1, '在海邊面向海時不衝');
  // 鈴鐺改了速度：停掉動作時不要改回來
  const w3 = createWalker({ x: 0, z: 0, heading: 0 }, { speed: 2.6, body: 0.2 });
  const b3 = createPetBrain(w3, { rand, tricks: conf, kind: 'cat' });
  b3.forceTrick('dash', area);
  w3.boost = 1.6;
  b3.cancelTrick();
  ok(w3.boost === 1.6 && b3.trick === null, '鈴鐺叫過來時不會把速度改掉');
  const w4 = createWalker({ x: 0, z: 0, heading: 0 }, { speed: 2.6, body: 0.2 });
  const b4 = createPetBrain(w4, { rand, tricks: conf, kind: 'cat' });
  b4.forceTrick('dash', area);
  b4.cancelTrick();
  ok(w4.boost === 1, '停掉衝刺時速度改回來');
}
{
  // 沒有設定：照舊亂跑，不做動作
  const w = createWalker({ x: 0, z: 0 }, { speed: 2.6, body: 0.28 });
  const brain = createPetBrain(w, { rest: [0.5, 0.6], range: 8, hop: 0, rand });
  let any = false;
  for (let i = 0; i < 800; i++) { brain.update(0.05, area, false); if (brain.trick) any = true; }
  ok(!any, '沒有 tricks 設定就不做動作');
}

if (fail.length) { console.error('失敗：\n' + fail.join('\n')); console.log(`pet-tricks: 通過 ${pass} 項，失敗 ${fail.length} 項`); process.exit(1); }
console.log(`pet-tricks: ${pass} 項通過`);
