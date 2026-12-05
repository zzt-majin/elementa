// avatar/slots.js
// 3D 小公主的可擴充紙娃娃插槽管理與動作計算（純規則，不碰 three.js 和 DOM，可用 Node 直接測）。
// 2026-12-01 家長決定：先有六格（髮型、頭飾、臉部、上衣、裙子、鞋子），但預留掛點與動態插槽介面，
// 日後新增翅膀／披風／眼鏡／項鍊／光環等部位時，不需修改骨架或重寫更衣室核心。

/** 骨架標準掛點名稱（包含初期六格所需與日後擴充預留） */
export const ANCHOR_NAMES = Object.freeze([
  'head',     // 頭（髮型、頭飾、臉飾／眼鏡／耳環）
  'neck',     // 脖子（預留：項鍊、圍巾）
  'torso',    // 上身（上衣、預留：胸針、斜背包）
  'back',     // 背後（預留：翅膀、披風、小書包）
  'waist',    // 腰與裙子（裙子、腰帶、預留：掛飾）
  'armL',     // 左肩／上臂（左袖子）
  'armR',     // 右肩／上臂（右袖子）
  'forearmL', // 左前臂（預留：護腕、袖套）
  'forearmR', // 右前臂（預留：護腕、袖套）
  'handL',    // 左手掌（預留：左手提物）
  'handR',    // 右手掌（飛盤、鈴鐺、斧頭、鏟子、魔杖）
  'legL',     // 左大腿
  'legR',     // 右大腿
  'footL',    // 左腳踝／腳掌（左鞋、左襪）
  'footR',    // 右腳踝／腳掌（右鞋、右襪）
  'aura',     // 腳底周身（預留：光環、漂浮特效，不隨身體上下彈跳）
]);

/** 第一階段預設的六個紙娃娃插槽定義（之後可用 registerSlot 任意新增） */
export const DEFAULT_SLOTS = Object.freeze([
  Object.freeze({ id: 'hair',     anchors: Object.freeze(['head']),                  kind: 'mesh' }),
  Object.freeze({ id: 'headwear', anchors: Object.freeze(['head']),                  kind: 'mesh' }),
  Object.freeze({ id: 'face',     anchors: Object.freeze(['head']),                  kind: 'face' }),
  Object.freeze({ id: 'top',      anchors: Object.freeze(['torso', 'armL', 'armR']), kind: 'mesh' }),
  Object.freeze({ id: 'skirt',    anchors: Object.freeze(['waist']),                 kind: 'mesh' }),
  Object.freeze({ id: 'shoes',    anchors: Object.freeze(['footL', 'footR']),        kind: 'mesh' }),
]);

/** 預設動作與眨眼參數（角度單位：弧度） */
export const MOTION_DEFAULTS = Object.freeze({
  armOutZ: 0.23,          // 雙臂自然微微往外張開，不穿過裙子
  armIdleX: 0.06,         // 站立時上臂微往後收一點
  elbowIdleX: -0.38,      // 站立時手肘往前微彎約 22 度（擺脫上下臂一直線）
  elbowIdleInZ: 0.10,     // 前臂微向內收，姿態柔和
  kneeIdleX: 0.04,        // 站立時膝蓋微鬆不僵直
  blinkPeriod: 3.6,       // 每隔幾秒眨一次眼
  blinkDuration: 0.15,    // 眨眼閉合時間（秒）
});

/**
 * 判斷目前時間是否處於眨眼閉眼瞬間（純函式，方便測試）。
 * @param {number} clock 累計秒數
 * @param {{ blinkPeriod?: number, blinkDuration?: number }} cfg
 */
export function isBlinking(clock, cfg = MOTION_DEFAULTS) {
  const period = cfg.blinkPeriod > 0 ? cfg.blinkPeriod : MOTION_DEFAULTS.blinkPeriod;
  const dur = cfg.blinkDuration > 0 ? cfg.blinkDuration : MOTION_DEFAULTS.blinkDuration;
  if (!(clock >= 0) || dur >= period) return false;
  const mod = clock % period;
  return mod >= period - dur;
}

/** 建立可跨格沿用的動作狀態 */
export function createMotionState() {
  return { phase: 0, swing: 0, idle: 0, clock: 0 };
}

/**
 * 計算小公主每一格的四肢關節角度與自然微動（純計算，不依賴 three.js）。
 * 座標約定（面向 +z、四肢往下 -y）：
 *   rotation.x < 0 往前抬／手肘往前彎；rotation.x > 0 往後擺／膝蓋往後彎。
 * @param {{ phase: number, swing: number, idle: number, clock: number }} state
 * @param {number} dt 經過秒數
 * @param {number} speed 走路速度（公尺／秒，0 = 站著）
 * @param {object} cfg
 */
export function stepPrincessPose(state, dt, speed = 0, cfg = MOTION_DEFAULTS) {
  const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
  const spd = Math.max(0, Number(speed) || 0);
  const walking = spd > 0.2;

  state.swing += ((walking ? 1 : 0) - state.swing) * Math.min(1, step * 10);
  state.phase += step * (4 + Math.min(spd, 6) * 2.2);
  state.idle += step;
  state.clock += step;

  const sw = state.swing;
  const sinP = Math.sin(state.phase);
  const cosP = Math.cos(state.phase);
  const legSwing = sinP * 0.65 * sw;
  const armSwing = sinP * 0.56 * sw;

  // 走路時抬腿那隻腳膝蓋自然往後微彎（> 0）
  const kneeL = cfg.kneeIdleX + Math.max(0, -sinP) * 0.42 * sw;
  const kneeR = cfg.kneeIdleX + Math.max(0, sinP) * 0.42 * sw;

  // 手臂往前擺時手肘多彎一點（更負），往後擺時微微打開，但仍保持柔和弧度不成一直線
  const elbowBase = cfg.elbowIdleX;
  const elbowL = elbowBase - Math.max(0, armSwing) * 0.48 + Math.max(0, -armSwing) * 0.14;
  const elbowR = elbowBase - Math.max(0, -armSwing) * 0.48 + Math.max(0, armSwing) * 0.14;

  // 左／右肩角度
  const armLX = cfg.armIdleX * (1 - sw) - armSwing;
  const armRX = cfg.armIdleX * (1 - sw) + armSwing;
  const armLZ = -cfg.armOutZ;
  const armRZ = cfg.armOutZ;

  // 待機柔和呼吸＋走路輕快上下彈跳
  const bodyY = Math.abs(sinP) * 0.055 * sw + Math.sin(state.idle * 2.1) * 0.012 * (1 - sw);
  const headZ = sinP * 0.045 * sw + Math.sin(state.idle * 1.3) * 0.015 * (1 - sw);
  const headX = Math.sin(state.idle * 2.1) * 0.012 * (1 - sw);
  const hairBackX = 0.06 + Math.abs(sinP) * 0.12 * sw + Math.sin(state.idle * 1.7) * 0.02 * (1 - sw);
  const hairBackZ = -cosP * 0.06 * sw;
  const skirtZ = -sinP * 0.04 * sw;

  return {
    bodyY,
    headX,
    headZ,
    hairBackX,
    hairBackZ,
    skirtZ,
    legLX: legSwing,
    legRX: -legSwing,
    kneeLX: kneeL,
    kneeRX: kneeR,
    armLX,
    armRX,
    armLZ,
    armRZ,
    elbowLX: elbowL,
    elbowRX: elbowR,
    elbowLZ: cfg.elbowIdleInZ * (1 - sw * 0.5),
    elbowRZ: -cfg.elbowIdleInZ * (1 - sw * 0.5),
    blink: isBlinking(state.clock, cfg),
  };
}

/** 丟飛盤動作的時間參數（秒） */
export const THROW_TIMING = Object.freeze({
  snap: 0.15,      // 放開 T 後由胸前甩直的時間
  hold: 0.15,      // 甩出後停在前方目送的時間
  recover: 0.26,   // 平順收回正常姿勢的時間
  total: 0.56,     // 整段甩臂＋收尾總長度
  catchDur: 0.28,  // 狗狗還回或撿起飛盤時的開心小動作
});

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - (1 - clamp01(k)) ** 3;
const easeInOut = (k) => { const x = clamp01(k); return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2; };

/**
 * 計算丟飛盤四段動作的目標關節角度（純計算，不碰 three.js）。
 * 座標約定：面向 +z、armR 在 +x 側、rotation.y < 0 讓右肩朝前轉（反手拉弓）。
 * @param {{ mode: 'none'|'hold'|'charge'|'throw'|'catch', charge?: number, t?: number, clock?: number, walking?: boolean }} opts
 * @returns {null | { weight: number, bodyY?: number, bodyDrop?: number, headX?: number, headY?: number, armLX?: number, armLZ?: number, elbowLX?: number, armRX?: number, armRZ?: number, elbowRX?: number, elbowRZ?: number, legAddX?: number, kneeAddX?: number, discRot?: [number, number, number] }}
 */
export function frisbeeThrowPose({ mode = 'none', charge = 0, t = 0, clock = 0, walking = false } = {}) {
  if (mode === 'hold') {
    // 平常拿在手上：右手肘微微多收一點，飛盤自然偏平斜握在腰側前方（不像盾牌直豎）
    return {
      weight: walking ? 0.35 : 0.7,
      armRX: -0.14,
      armRZ: 0.28,
      elbowRX: -0.62,
      elbowRZ: -0.14,
      discRot: [0.42, 0, -0.22],
    };
  }

  if (mode === 'charge') {
    // 按住 T 蓄力：反手拉弓（上半身左轉、右手橫過胸前蓄力、左手張開平衡、雙膝微蹲）
    const c = clamp01(charge);
    const k = 0.35 + 0.65 * easeOut(c);
    const shiver = c > 0.82 ? Math.sin((Number(clock) || 0) * 48) * 0.032 * ((c - 0.82) / 0.18) : 0;
    return {
      weight: k,
      bodyY: -0.72 * k + shiver,
      bodyDrop: walking ? 0 : -0.055 * k,
      headY: 0.58 * k - shiver * 0.5, // 眼睛仍盯著前方目標
      armRX: -0.96 + shiver,
      armRZ: -0.52,
      elbowRX: -0.98,
      elbowRZ: -0.44,
      armLX: 0.55,
      armLZ: -0.48,
      elbowLX: -0.52,
      legAddX: walking ? 0 : -0.18 * k,
      kneeAddX: walking ? 0 : 0.34 * k,
      discRot: [0.16, 0, 0.08],
    };
  }

  if (mode === 'throw') {
    // 放開 T 甩出：0~snap 快速由內向外甩直 → hold 目送 → recover 平順收回
    const elapsed = Number(t) || 0;
    if (elapsed < 0 || elapsed >= THROW_TIMING.total) return null;
    const { snap, hold, recover } = THROW_TIMING;
    const c = Math.max(0.35, clamp01(charge));
    let s = 1;
    let weight = 1;
    if (elapsed < snap) {
      s = easeOut(elapsed / snap);
    } else if (elapsed < snap + hold) {
      s = 1;
    } else {
      weight = 1 - easeInOut((elapsed - snap - hold) / recover);
    }
    return {
      weight,
      bodyY: lerp(-0.72 * c, 0.44, s),
      bodyDrop: walking ? 0 : lerp(-0.05 * c, 0.025, s),
      headY: lerp(0.56 * c, -0.34, s),
      armRX: lerp(-0.96, -1.62, s),
      armRZ: lerp(-0.52, 0.42, s),
      elbowRX: lerp(-0.98, -0.10, s),
      elbowRZ: lerp(-0.44, 0, s),
      armLX: lerp(0.55, 0.72, s),
      armLZ: lerp(-0.48, -0.54, s),
      elbowLX: lerp(-0.52, -0.32, s),
      legAddX: walking ? 0 : lerp(-0.16 * c, 0.04, s),
      kneeAddX: walking ? 0 : lerp(0.30 * c, 0, s),
    };
  }

  if (mode === 'catch') {
    // 狗狗咬回來或撿起飛盤：短短開心的伸手接回＋輕微點頭小跳
    const elapsed = Number(t) || 0;
    if (elapsed < 0 || elapsed >= THROW_TIMING.catchDur) return null;
    const bump = Math.sin((elapsed / THROW_TIMING.catchDur) * Math.PI);
    return {
      weight: bump,
      bodyDrop: walking ? 0 : 0.032 * bump,
      headX: 0.16 * bump,
      armRX: -0.72,
      armRZ: 0.16,
      elbowRX: -0.78,
      elbowRZ: -0.18,
      discRot: [0.35, 0, -0.15],
    };
  }

  if (mode === 'raise') {
    // 金飛盤丟之前（2026-12-05）：右手高高舉起金飛盤、正面朝鏡頭，抬頭挺胸；t 秒內慢慢舉上去
    const k = easeOut(clamp01((Number(t) || 0) / 0.35));
    return {
      weight: k,
      bodyDrop: walking ? 0 : 0.03 * k,
      headX: -0.18,
      armRX: -2.95,
      armRZ: 0.12,
      elbowRX: -0.12,
      elbowRZ: 0,
      armLX: 0.1,
      armLZ: -0.5,
      elbowLX: -0.3,
      discRot: [-1.45, 0, 0],
    };
  }

  return null;
}

/**
 * 可擴充紙娃娃插槽管理器：
 * - anchors：骨架掛點對照表（key → 具 add(obj)／remove(obj) 的群組物件）
 * - onFace：可選的臉部更新回呼（face 類插槽專用）
 * - initialSlots：初始註冊的插槽清單，預設為 DEFAULT_SLOTS（6 格）
 *
 * 日後要新增第 7、8… 格時，只要呼叫 registerSlot('back', { anchors: ['back'], kind: 'mesh' })
 * 再 mount('back', { id: 'fairy-wings', object: mesh }) 即可，完全不需改動骨架。
 */
export function createSlotManager({ anchors = {}, onFace = null, initialSlots = DEFAULT_SLOTS } = {}) {
  const defs = new Map();     // slotId → { id, anchors: string[], kind }
  const active = new Map();   // slotId → { id, mounted: [{ anchor, obj }], dispose? }

  function registerSlot(id, def = {}) {
    const key = String(id || '').trim();
    if (!key) throw new Error('插槽代號不能是空的');
    const list = Array.isArray(def.anchors)
      ? def.anchors.filter(Boolean)
      : (def.anchor ? [def.anchor] : ['head']);
    const entry = { id: key, anchors: [...list], kind: def.kind || 'mesh' };
    defs.set(key, entry);
    return entry;
  }

  for (const s of initialSlots) registerSlot(s.id, s);

  function clear(slotId) {
    const cur = active.get(slotId);
    if (!cur) return false;
    for (const { anchor, obj } of cur.mounted) {
      if (anchor && obj && typeof anchor.remove === 'function') anchor.remove(obj);
    }
    if (typeof cur.dispose === 'function') cur.dispose();
    active.delete(slotId);
    return true;
  }

  /**
   * 裝上某個插槽的外觀：
   * - mesh 插槽：payload 可為
   *     { id, object, dispose? }（掛在該插槽第一個 anchor）
   *     或 { id, parts: { [anchorName]: obj }, dispose? }（一次掛多處，如左右鞋、上衣＋雙袖）
   *     或直接傳入單一 3D 物件（id 預設為 'custom'）
   * - face 插槽：payload 為 { id, look }，會呼叫 onFace(payload.look)
   */
  function mount(slotId, payload) {
    if (!defs.has(slotId)) {
      throw new Error(`未註冊的紙娃娃插槽：${slotId}`);
    }
    const def = defs.get(slotId);
    clear(slotId);
    if (!payload) return null;

    if (def.kind === 'face') {
      const id = payload.id || 'default';
      if (typeof onFace === 'function') onFace(payload.look || payload);
      const record = { id, mounted: [], dispose: payload.dispose };
      active.set(slotId, record);
      return record;
    }

    const isWrapped = payload && (
      Object.prototype.hasOwnProperty.call(payload, 'object') ||
      Object.prototype.hasOwnProperty.call(payload, 'parts')
    );
    const id = isWrapped ? (payload.id || 'default') : (payload.name || 'custom');
    const dispose = isWrapped ? payload.dispose : undefined;
    const mounted = [];

    if (isWrapped && payload.parts && typeof payload.parts === 'object') {
      for (const [anchorName, obj] of Object.entries(payload.parts)) {
        if (!obj) continue;
        const target = anchors[anchorName];
        if (!target || typeof target.add !== 'function') {
          throw new Error(`找不到掛點：${anchorName}`);
        }
        target.add(obj);
        mounted.push({ anchor: target, obj, anchorName });
      }
    } else {
      const obj = isWrapped ? payload.object : payload;
      if (obj) {
        const anchorName = def.anchors[0];
        const target = anchors[anchorName];
        if (!target || typeof target.add !== 'function') {
          throw new Error(`找不到掛點：${anchorName}`);
        }
        target.add(obj);
        mounted.push({ anchor: target, obj, anchorName });
      }
    }

    const record = { id, mounted, dispose };
    active.set(slotId, record);
    return record;
  }

  return {
    anchors,
    registerSlot,
    hasSlot: (id) => defs.has(id),
    getSlot: (id) => defs.get(id) || null,
    listSlots: () => [...defs.values()].map((d) => ({ id: d.id, anchors: [...d.anchors], kind: d.kind })),
    mount,
    clear,
    /** 回傳目前每個插槽裝上的物件 id（之後更衣室存檔直接用這個格式） */
    equipped() {
      const out = {};
      for (const [k, v] of active) out[k] = v.id;
      return out;
    },
    /** 取得某插槽目前掛載的物件清單（檢查與動畫用） */
    objectsOf(slotId) {
      const cur = active.get(slotId);
      return cur ? cur.mounted.map((m) => m.obj) : [];
    },
  };
}
