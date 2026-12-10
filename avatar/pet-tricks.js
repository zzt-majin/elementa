// avatar/pet-tricks.js
// 寵物停下來休息時的隨機小動作（2026-12-09 家長決定）。純計算，不碰 three.js 和 DOM，可以用 Node 測。
//   狗狗：追尾巴轉圈（spin）、伸懶腰（stretch）、快快搖尾巴（wag）
//   貓咪：打哈欠（yawn）、伸懶腰（stretch）、快速往前衝（dash）
//   黑龍（2026-12-10）：起飛繞島一圈（fly，怎麼飛在 engine/dragon.js）、搖尾巴（wag）、拍動翅膀（flap）
// 機率、秒數、圈數、速度都在 config/world.json 的 pets.tricks，這裡只放規則。

/** 這種寵物是狗、貓還是龍（config/pets.json 的 look：cat 是貓，dragon 是黑龍，其他都是狗） */
export function trickKind(look) {
  const l = look && typeof look === 'object' ? look.look : look;
  return l === 'cat' ? 'cat' : l === 'dragon' ? 'dragon' : 'dog';
}

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
/** [最少, 最多] 之間隨機一個數（整數 int=true） */
function between(range, rand, int = false) {
  const [a, b] = Array.isArray(range) ? [num(range[0], 0), num(range[1], range[0])] : [num(range, 0), num(range, 0)];
  if (int) return Math.floor(a + (b - a + 1) * rand());
  return a + (b - a) * rand();
}

/**
 * 停下來的時候要不要做動作、做哪一個。
 * conf：config/world.json 的 pets.tricks；kind：'dog' 或 'cat'；rand：0～1 的亂數。
 * 回傳 null（不做）或 { name, t: 0, dur, turns?, dist?, speed? }
 */
export function pickTrick(conf, kind, rand = Math.random) {
  if (!conf || !(rand() < num(conf.chance, 0))) return null;
  const list = conf[kind];
  if (!list || typeof list !== 'object') return null;
  const names = Object.keys(list).filter((k) => !k.startsWith('_') && list[k] && typeof list[k] === 'object');
  if (!names.length) return null;
  const name = names[Math.floor(rand() * names.length) % names.length];
  const c = list[name];
  const trick = { name, t: 0 };
  if (name === 'spin') {
    trick.turns = Math.max(1, between(c.turns ?? [3, 5], rand, true));
    trick.dur = trick.turns * num(c.perTurn, 0.7);
  } else if (name === 'dash') {
    trick.dist = between(c.dist ?? [4, 6], rand);
    trick.speed = num(c.speed, 3);
    trick.dur = num(c.maxTime, 3);
  } else {
    trick.dur = between(c.time ?? 2, rand);
  }
  if (!(trick.dur > 0)) return null;
  return trick;
}

/** 進場、退場各花 ramp 秒，中間是 1 */
export function trickEnvelope(t, dur, ramp = 0.35) {
  if (!(dur > 0) || t <= 0 || t >= dur) return 0;
  const r = Math.min(ramp, dur / 2);
  return Math.max(0, Math.min(1, t / r, (dur - t) / r));
}

/** 慢慢開始、慢慢停下來的 0～1 */
const easeInOut = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/**
 * 動作做到第 t 秒時，身體要怎麼變（交給 avatar/pet-pose.js 的 stepPetPose）。
 * 回傳：
 *   spinY 多轉幾度（弧度，整個身體原地轉）、legSpeed 原地踏步的速度、
 *   bow 伸懶腰（0～1，前低後高）、tailUp 尾巴豎直（0～1）、
 *   wagMul 搖尾巴快幾倍、wagSizeMul 搖多大、roll 屁股扭（弧度）、
 *   yawn 嘴巴張多大（0～1）、headUp 抬頭（弧度）、closeEyes 閉眼、flap 拍翅膀（0～1，黑龍）
 */
export function trickMods(trick) {
  const none = { spinY: 0, legSpeed: 0, bow: 0, tailUp: 0, wagMul: 1, wagSizeMul: 1, roll: 0, yawn: 0, headUp: 0, closeEyes: false, flap: 0 };
  if (!trick) return none;
  const { name, t, dur } = trick;
  const e = trickEnvelope(t, dur);
  switch (name) {
    case 'spin':
      return { ...none, spinY: easeInOut(Math.max(0, Math.min(1, t / dur))) * (trick.turns || 1) * Math.PI * 2, legSpeed: 1.6 * e, wagMul: 1 + 1.5 * e };
    case 'stretch':
      return { ...none, bow: e, tailUp: e, wagMul: 1 + 0.5 * e };
    case 'wag':
      return { ...none, wagMul: 1 + 1.5 * e, wagSizeMul: 1 + 0.5 * e, roll: 0.08 * e };
    case 'flap':
      return { ...none, flap: e, headUp: 0.25 * e };
    case 'yawn':
      return { ...none, yawn: e, headUp: 0.45 * e, closeEyes: e > 0.3 };
    default:
      return none; // dash：只是跑得很快，身體照跑步的樣子
  }
}
