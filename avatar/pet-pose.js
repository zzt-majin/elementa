// avatar/pet-pose.js
// 3D 寵物的動作與「肚子餓趴地不動」姿勢計算（純邏輯，不碰 three.js 和 DOM，可用 Node 直接測）。
// 2026-12-01 家長決定：歐巴幣為負（肚子餓）時不要四肢站立，改成整隻趴在地上不動，前爪前伸、下巴靠爪、垂耳垂尾掉淚。

export const PET_POSE_DEFAULTS = Object.freeze({
  tailUp: -0.7,
  tailLie: -2.05,    // 趴地時尾巴平貼在後面草地
  wagFast: 11,
  wagSize: 0.45,
  stride: 0.72,
  bounce: 0.045,
  bodyDrop: 0.24,    // 趴地時身體往下貼地的距離（狗 0.24、貓 0.20）
  headDrop: 0.16,    // 趴地時頭再往下靠到前爪上
  headFwd: 0.05,     // 趴地時頭略微往前靠向雙爪
  frontLieX: -1.42,  // 前腳往前平伸貼地（rotation.x < 0 往前）
  backLieX: 1.42,    // 後腳往後平收貼地（rotation.x > 0 往後）
  earDroop: 0.48,    // 肚子餓時耳朵沒精神向後垂
  blinkPeriod: 3.8,
  blinkDuration: 0.15,
});

/** 判斷寵物目前是否處於自動眨眼瞬間（肚子餓時不眨，改掉眼淚） */
export function isPetBlinking(clock, hungry = false, cfg = PET_POSE_DEFAULTS) {
  if (hungry) return false;
  const period = cfg.blinkPeriod > 0 ? cfg.blinkPeriod : PET_POSE_DEFAULTS.blinkPeriod;
  const dur = cfg.blinkDuration > 0 ? cfg.blinkDuration : PET_POSE_DEFAULTS.blinkDuration;
  if (!(clock >= 0) || dur >= period) return false;
  return (clock % period) >= period - dur;
}

/** 建立可跨格沿用的寵物動畫狀態 */
export function createPetMotionState() {
  return { phase: 0, wag: 0, hopT: 0, lie: 0, clock: 0 };
}

/**
 * 計算寵物每一格的身體高度、四肢角度、頭部、耳朵、尾巴、眼淚與眨眼。
 * 座標約定（面向 +z、四肢往下 -y）：
 *   rotation.x < 0 往前伸；rotation.x > 0 往後伸。
 */
export function stepPetPose(state, dt, speed = 0, hungry = false, cfg = {}) {
  const C = { ...PET_POSE_DEFAULTS, ...cfg };
  const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
  const spd = Math.max(0, Number(speed) || 0);
  const isHungry = !!hungry;

  // 平滑進出「趴地」狀態（約 0.35 秒完成起身／趴下）
  state.lie += ((isHungry ? 1 : 0) - state.lie) * Math.min(1, step * 5.5);
  const lie = Math.max(0, Math.min(1, state.lie));
  const stand = 1 - lie;

  const k = Math.min(1, spd / 2.2) * stand;
  state.phase += step * (4 + spd * 4);
  state.wag += step * (isHungry ? 2 : C.wagFast);
  state.clock += step;
  state.hopT = isHungry ? 0 : Math.max(0, state.hopT - step);

  const sw = Math.sin(state.phase) * C.stride * k;
  const jump = state.hopT > 0 ? Math.sin((state.hopT / 0.4) * Math.PI) * 0.18 * stand : 0;
  const idleBreath = Math.sin(state.clock * 2.4) * 0.006 * (1 - k) * stand;

  // 身體高度：站立時隨跑步微彈＋點一下會跳；趴地時整個身體降到草地
  const bodyY = Math.abs(Math.sin(state.phase)) * C.bounce * k + jump + idleBreath - C.bodyDrop * lie;

  // 四肢：站立時對角擺動，趴地時前腳往前平伸、後腳往後平收貼地
  const legFLX = sw * stand + C.frontLieX * lie;
  const legFRX = -sw * stand + C.frontLieX * lie;
  const legBLX = -sw * stand + C.backLieX * lie;
  const legBRX = sw * stand + C.backLieX * lie;

  const frontOutZ = 0.14 * lie;
  const backOutZ = 0.18 * lie;

  // 頭部：趴地時低低靠在前爪中間；平常微微點頭呼吸
  const headDropY = -C.headDrop * lie;
  const headFwdZ = C.headFwd * lie;
  const headRotX = 0.16 * lie + Math.sin(state.clock * 2.1) * 0.025 * stand;

  // 耳朵：肚子餓時向後垂
  const earDroop = C.earDroop * lie;

  // 尾巴：開心時左右搖晃，趴地時軟軟平放地上不動
  const tailX = C.tailUp * stand + C.tailLie * lie;
  const tailZ = Math.sin(state.wag) * C.wagSize * stand;

  // 舌頭（開心露出來、肚子餓收起）與眼淚
  const showTongue = lie < 0.35;
  const showTears = isHungry;
  const tearDrop = isHungry ? ((state.wag * 0.045) % 0.075) : 0;
  const blink = isPetBlinking(state.clock, isHungry, C);

  return {
    lie,
    bodyY,
    legFLX,
    legFRX,
    legBLX,
    legBRX,
    legFLZ: -frontOutZ,
    legFRZ: frontOutZ,
    legBLZ: -backOutZ,
    legBRZ: backOutZ,
    headDropY,
    headFwdZ,
    headRotX,
    earDroop,
    tailX,
    tailZ,
    showTongue,
    showTears,
    tearDrop,
    blink,
  };
}
