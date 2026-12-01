// 用 Node 跑：node tests/princess.test.mjs
// 3D 小公主動作計算（站立手肘微彎、走路關節擺動、自動眨眼）與可擴充紙娃娃插槽管理（先六格＋動態新增）
import assert from 'node:assert/strict';
import {
  ANCHOR_NAMES,
  DEFAULT_SLOTS,
  MOTION_DEFAULTS,
  THROW_TIMING,
  isBlinking,
  createMotionState,
  stepPrincessPose,
  frisbeeThrowPose,
  createSlotManager,
} from '../avatar/slots.js';

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (err) { console.error('✗', name, '\n ', err.message); process.exitCode = 1; }
}

function fakeGroup(name) {
  return {
    name,
    children: [],
    add(o) { this.children.push(o); },
    remove(o) { const i = this.children.indexOf(o); if (i >= 0) this.children.splice(i, 1); },
  };
}

function makeAnchors() {
  const map = {};
  for (const n of ANCHOR_NAMES) map[n] = fakeGroup(n);
  return map;
}

// ---------- 1. 骨架掛點與初期六格 ----------
test('初期六格插槽定義完整且都對應有效掛點', () => {
  assert.equal(DEFAULT_SLOTS.length, 6);
  const ids = DEFAULT_SLOTS.map((s) => s.id);
  assert.deepEqual(ids, ['hair', 'headwear', 'face', 'top', 'skirt', 'shoes']);
  for (const s of DEFAULT_SLOTS) {
    for (const a of s.anchors) assert.ok(ANCHOR_NAMES.includes(a), `未知掛點 ${a}`);
  }
});

test('骨架預留日後擴充掛點（back、neck、handR、forearm、aura）', () => {
  for (const k of ['back', 'neck', 'handL', 'handR', 'forearmL', 'forearmR', 'aura']) {
    assert.ok(ANCHOR_NAMES.includes(k), `缺少預留掛點 ${k}`);
  }
});

// ---------- 2. 可擴充插槽管理器 ----------
test('單掛點插槽裝上、替換與釋放資源（dispose）', () => {
  const anchors = makeAnchors();
  const sm = createSlotManager({ anchors });
  let disposed = 0;
  const h1 = { name: 'long-hair' };
  const h2 = { name: 'twin-tails' };

  sm.mount('hair', { id: 'long', object: h1, dispose: () => { disposed++; } });
  assert.deepEqual(anchors.head.children, [h1]);
  assert.equal(sm.equipped().hair, 'long');

  sm.mount('hair', { id: 'twintails', object: h2 });
  assert.equal(disposed, 1, '換髮型時應呼叫舊髮型的 dispose');
  assert.deepEqual(anchors.head.children, [h2]);
  assert.equal(sm.equipped().hair, 'twintails');
});

test('多掛點插槽（上衣＋左右袖、左右鞋）一次掛載與卸除', () => {
  const anchors = makeAnchors();
  const sm = createSlotManager({ anchors });
  const bodice = { name: 'bodice' };
  const slL = { name: 'sleeveL' };
  const slR = { name: 'sleeveR' };
  sm.mount('top', { id: 'puff', parts: { torso: bodice, armL: slL, armR: slR } });
  assert.deepEqual(anchors.torso.children, [bodice]);
  assert.deepEqual(anchors.armL.children, [slL]);
  assert.deepEqual(anchors.armR.children, [slR]);

  const sL = { name: 'shoeL' };
  const sR = { name: 'shoeR' };
  sm.mount('shoes', { id: 'maryjane', parts: { footL: sL, footR: sR } });
  assert.deepEqual(anchors.footL.children, [sL]);
  assert.deepEqual(anchors.footR.children, [sR]);

  sm.clear('top');
  assert.equal(anchors.torso.children.length, 0);
  assert.equal(anchors.armL.children.length, 0);
  assert.equal(anchors.armR.children.length, 0);
  assert.equal(sm.equipped().top, undefined);
});

test('face 插槽呼叫 onFace 更新臉部設定', () => {
  const anchors = makeAnchors();
  let got = null;
  const sm = createSlotManager({ anchors, onFace: (look) => { got = look; } });
  sm.mount('face', { id: 'starry', look: { eye: '#3b6ea5' } });
  assert.equal(got?.eye, '#3b6ea5');
  assert.equal(sm.equipped().face, 'starry');
});

test('動態擴充第 7、8、9 格（翅膀、眼鏡、光環）不需修改原六格', () => {
  const anchors = makeAnchors();
  const sm = createSlotManager({ anchors });
  sm.registerSlot('back', { anchors: ['back'], kind: 'mesh' });
  sm.registerSlot('glasses', { anchor: 'head', kind: 'mesh' });
  sm.registerSlot('aura', { anchor: 'aura', kind: 'mesh' });

  assert.equal(sm.listSlots().length, 9);
  assert.equal(DEFAULT_SLOTS.length, 6, '預設清單維持乾淨不被污染');

  const wings = { name: 'fairy-wings' };
  const spec = { name: 'round-glasses' };
  const halo = { name: 'star-aura' };
  sm.mount('back', { id: 'fairy', object: wings });
  sm.mount('glasses', { id: 'round', object: spec });
  sm.mount('aura', { id: 'stars', object: halo });

  assert.deepEqual(anchors.back.children, [wings]);
  assert.deepEqual(anchors.head.children, [spec]);
  assert.deepEqual(anchors.aura.children, [halo]);
  assert.deepEqual(sm.equipped(), { back: 'fairy', glasses: 'round', aura: 'stars' });
});

test('掛載未註冊插槽或未知掛點會報錯', () => {
  const anchors = makeAnchors();
  const sm = createSlotManager({ anchors });
  assert.throws(() => sm.mount('unknown-slot', { id: 'x', object: {} }));
  assert.throws(() => sm.mount('top', { id: 'bad', parts: { nowhere: {} } }));
});

test('直接傳入純物件也可掛到該插槽預設第一個掛點', () => {
  const anchors = makeAnchors();
  const sm = createSlotManager({ anchors });
  const crown = { name: 'gold-crown' };
  sm.mount('headwear', crown);
  assert.deepEqual(anchors.head.children, [crown]);
  assert.equal(sm.equipped().headwear, 'gold-crown');
  assert.deepEqual(sm.objectsOf('headwear'), [crown]);
});

// ---------- 3. 手臂關節、走路擺動與自動眨眼 ----------
test('站立時手肘自然往前微彎，上下臂不成一直線', () => {
  const st = createMotionState();
  const p = stepPrincessPose(st, 0.016, 0);
  assert.ok(p.elbowLX <= -0.3 && p.elbowRX <= -0.3, `手肘應往前微彎（負值），目前 L=${p.elbowLX} R=${p.elbowRX}`);
  assert.ok(p.armLZ < -0.15 && p.armRZ > 0.15, '手臂應略往兩側張開避免穿裙');
  assert.ok(p.elbowLZ > 0 && p.elbowRZ < 0, '前臂微微向內收');
});

test('走路時四肢對稱擺動、手肘與膝蓋隨步伐彎曲', () => {
  const st = createMotionState();
  let maxKnee = 0;
  let minElbow = 0;
  let maxHairZ = 0;
  let maxSkirtZ = 0;
  let sawOppositeLegs = false;
  for (let i = 0; i < 60; i++) {
    const p = stepPrincessPose(st, 0.03, 4.2);
    maxKnee = Math.max(maxKnee, p.kneeLX, p.kneeRX);
    minElbow = Math.min(minElbow, p.elbowLX, p.elbowRX);
    maxHairZ = Math.max(maxHairZ, Math.abs(p.hairBackZ));
    maxSkirtZ = Math.max(maxSkirtZ, Math.abs(p.skirtZ));
    if (Math.abs(p.legLX) > 0.25 && Math.sign(p.legLX) === -Math.sign(p.legRX)) sawOppositeLegs = true;
    // 即使向後擺臂，手肘也不會過度反向折彎（維持 <= -0.15）
    assert.ok(p.elbowLX < -0.15 && p.elbowRX < -0.15, '手肘不應反折');
  }
  assert.ok(sawOppositeLegs, '左右腿應前後交替擺動');
  assert.ok(maxKnee > 0.25, '走路抬腳時膝蓋應彎曲');
  assert.ok(minElbow < MOTION_DEFAULTS.elbowIdleX - 0.12, '手臂往前擺時手肘應更彎');
  assert.ok(maxHairZ > 0.02 && maxSkirtZ > 0.01, '後長髮與裙擺應隨走路輕輕晃動');
});

test('停下後平順回到站立姿勢', () => {
  const st = createMotionState();
  for (let i = 0; i < 20; i++) stepPrincessPose(st, 0.05, 4.2);
  for (let i = 0; i < 30; i++) stepPrincessPose(st, 0.05, 0);
  const p = stepPrincessPose(st, 0.05, 0);
  assert.ok(Math.abs(p.legLX) < 0.01 && Math.abs(p.legRX) < 0.01, '停下後雙腿收回');
  assert.ok(Math.abs(p.elbowLX - MOTION_DEFAULTS.elbowIdleX) < 0.02, '手肘回到自然微彎');
});

test('自動眨眼只在每個週期末段短暫閉眼', () => {
  assert.equal(isBlinking(0), false);
  assert.equal(isBlinking(1.5), false);
  assert.equal(isBlinking(3.4), false);
  assert.equal(isBlinking(3.5), true);
  assert.equal(isBlinking(3.59), true);
  assert.equal(isBlinking(3.65), false);
  assert.equal(isBlinking(7.1), true);
});

// ---------- 4. 丟飛盤四段動作（2026-12-01） ----------
test('丟飛盤拿在手上：手肘微微收彎、飛盤偏水平斜握', () => {
  const hold = frisbeeThrowPose({ mode: 'hold', walking: false });
  assert.ok(hold && hold.weight > 0.5);
  assert.ok(hold.elbowRX < -0.5, '拿飛盤時手肘應微微收彎');
  assert.ok(Array.isArray(hold.discRot) && hold.discRot[0] < 0.8, '飛盤應偏水平而非垂直盾牌');
});

test('丟飛盤蓄力：力量越滿拉弓轉身越深、快滿有輕微震動、走路時不強迫蹲低', () => {
  const low = frisbeeThrowPose({ mode: 'charge', charge: 0.05, clock: 0, walking: false });
  const mid = frisbeeThrowPose({ mode: 'charge', charge: 0.5, clock: 0, walking: false });
  const full1 = frisbeeThrowPose({ mode: 'charge', charge: 1.0, clock: 0.01, walking: false });
  const full2 = frisbeeThrowPose({ mode: 'charge', charge: 1.0, clock: 0.05, walking: false });
  const walkCh = frisbeeThrowPose({ mode: 'charge', charge: 1.0, clock: 0, walking: true });

  assert.ok(mid.bodyY < low.bodyY && full1.bodyY < mid.bodyY, '蓄力越久上半身轉越深');
  assert.ok(full1.headY > 0.4, '轉身蓄力時頭部應反向補償盯著前方');
  assert.ok(full1.armRZ < -0.4 && full1.elbowRX < -0.8, '右手應橫收胸前拉弓');
  assert.ok(full1.bodyDrop < -0.04 && full1.kneeAddX > 0.25, '站立蓄力時雙膝應微微蹲低');
  assert.notEqual(full1.bodyY, full2.bodyY, '快蓄滿時應有輕微蓄力震動');
  assert.equal(walkCh.bodyDrop, 0, '邊走邊蓄力時不強迫蹲低');
  assert.equal(walkCh.kneeAddX, 0, '邊走邊蓄力時不覆蓋走路腳步');
});

test('丟飛盤甩出與收尾：從胸前快速甩直並轉向右前方，最後平滑淡出結束', () => {
  const t0 = frisbeeThrowPose({ mode: 'throw', charge: 1, t: 0 });
  const snapEnd = frisbeeThrowPose({ mode: 'throw', charge: 1, t: THROW_TIMING.snap });
  const holdMid = frisbeeThrowPose({ mode: 'throw', charge: 1, t: THROW_TIMING.snap + THROW_TIMING.hold * 0.5 });
  const recMid = frisbeeThrowPose({ mode: 'throw', charge: 1, t: THROW_TIMING.snap + THROW_TIMING.hold + THROW_TIMING.recover * 0.5 });
  const done = frisbeeThrowPose({ mode: 'throw', charge: 1, t: THROW_TIMING.total + 0.01 });

  assert.ok(t0.bodyY < -0.5 && snapEnd.bodyY > 0.3, '身體應由左轉快速甩向右轉');
  assert.ok(t0.armRZ < -0.4 && snapEnd.armRZ > 0.3, '右手應由胸前橫掃甩向右前方');
  assert.ok(t0.elbowRX < -0.8 && snapEnd.elbowRX > -0.2, '甩出瞬間手肘應快速打開伸直');
  assert.equal(holdMid.weight, 1, '目送階段保持完整姿勢');
  assert.ok(recMid.weight > 0.1 && recMid.weight < 0.9, '收尾階段應平滑淡出');
  assert.equal(done, null, '超過總時間後結束動畫');
});

test('狗狗還回／撿起飛盤：短暫開心接回小動作並自動結束', () => {
  const mid = frisbeeThrowPose({ mode: 'catch', t: THROW_TIMING.catchDur * 0.5 });
  const done = frisbeeThrowPose({ mode: 'catch', t: THROW_TIMING.catchDur + 0.01 });
  assert.ok(mid.weight > 0.9 && mid.bodyDrop > 0.02 && mid.headX > 0.1);
  assert.equal(done, null);
  assert.equal(frisbeeThrowPose({ mode: 'none' }), null);
});

console.log(`princess: ${passed} 項通過`);
