// engine/legs.js
// 小公主的腿怎麼擺才像真人（2026-12-24 家長：走路和坐著的腳不像正常人）。純計算，不碰 three.js。
// 3D 的腿有三節：大腿上段（高 0.74～0.48）、中間一節（0.48～0.27）、下面一節（0.27～0.06）。
// 以前大腿上段不會動，走路只從 0.48 往下擺，看起來像膝蓋在張開；坐著時大腿從屁股下面伸出來，太短又太低。
// 全部的動作（走路、盪鞦韆、看書、沙發…）還是只寫「髖 hip、膝 knee」兩個角度，最後在這裡換算：
//   擺動小（走路、站著）：整條腿從胯下一起擺，膝蓋的彎曲分給兩節，看起來膝蓋在腿的中間。
//   抬很高（坐著）：大腿上段往前伸平，下面兩節變成小腿；身體往下沉 drop，屁股才坐在椅子上（椅子的高度沒有改）。
export const LEG = { top: 0.74, joint: 0.48, part: 0.21, swing: 0.72, sitFrom: 0.75, sitTo: 1.25, sitThigh: 0.92, thighLong: 1.25, shinLong: 0.9, drop: 0.15 };
/** 沒有換算的樣子 */
export const LEG_REST = Object.freeze({ thigh: 0, y: LEG.joint, z: 0, hip: 0, knee: 0, long: 1, thighLong: 1, drop: 0 });

/**
 * 回傳 { thigh 大腿上段的角度, y、z 第一個關節的位置, hip、knee 兩個關節的角度,
 *   thighLong、long 大腿上段和下面兩節拉長幾倍, drop 身體往下沉幾公尺（兩隻腳都坐著才沉，取比較小的） }
 */
export function naturalLeg(hip, knee) {
  const k = Math.min(1, Math.max(0, (Math.abs(hip) - LEG.sitFrom) / (LEG.sitTo - LEG.sitFrom)));
  const sit = k * k * (3 - 2 * k);
  const mix = (a, b) => a + (b - a) * sit;
  const thigh = hip * mix(LEG.swing, LEG.sitThigh);
  const thighLong = mix(1, LEG.thighLong);
  const up = (LEG.top - LEG.joint) * thighLong;
  return {
    thigh,
    y: LEG.top - up * Math.cos(thigh),
    z: -up * Math.sin(thigh),
    hip: mix(thigh + knee / 2, hip + knee),
    knee: mix(knee / 2, 0),
    long: mix(1, LEG.shinLong),
    thighLong,
    drop: LEG.drop * sit,
  };
}
