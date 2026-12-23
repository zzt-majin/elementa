// engine/headroom.js
// 頭上要留多少空間（2026-12-22 家長：頭會穿過屋頂）。純數字，不碰 DOM、不碰 three.js。
// 以前屋頂照小皇冠（2.2 公尺）算，換上巫師帽（2.5 公尺）就穿過去了。以後新帽子、新建築都照這裡，
// tests/headroom.test.mjs 會真的把每一頂帽子做出來量高度。

/** 小公主戴最高的帽子、含走路上下晃，最高到腳底往上幾公尺。有更高的帽子時測試會失敗，要改這裡和下面的高度 */
export const TALLEST = 2.56;
/** 坐著時，座位表面在腳底（模型原點）往上幾公尺 */
export const SEAT_UP = 0.47;

/** 盪鞦韆的橫樑高度（座位離地 0.68） */
export const SWING_H = 3.0;
export const SWING_SEAT = 0.68;
/** 左右兩條繩子離座位中間多遠（要比最寬的帽簷 0.48 寬） */
export const SWING_ROPE = 0.52;
/** 溜滑梯：屋頂底部在平台上面幾公尺；平台表面在 H 往上 0.08；屋簷和橫桿往下多佔 0.08 */
export const SLIDE_ROOF = 2.9;

/**
 * 溜索的吊環（在滑輪往下幾公尺）：bar 撐開的橫桿、bend 帶子開始往裡斜的地方、y 握把；
 * wide 帶子離中間多遠（比最寬的帽簷 0.48 寬）、side 握把離中間多遠、hand 小公主手舉高時握把在腳底往上幾公尺
 */
export const ZIP_GRIP = { bar: -0.26, bend: -0.92, y: -1.2, wide: 0.53, side: 0.4, hand: 1.68 };
/** 溜索高台的屋頂、立柱、鋼索升高幾公尺：小公主抓著吊環時，腳剛好在平台上 */
export const ZIP_LIFT = 2.04;
export const ZIP_DECK = 4.2 + 0.11;
export const ZIP_ANCHOR = 4.2 + 0.95 + ZIP_LIFT;
/** 滑輪到小公主腳底有多遠（sc 是小公主的大小） */
export const zipHang = (sc = 1) => -ZIP_GRIP.y + ZIP_GRIP.hand * sc;
/** 手舉高抓吊環時，手臂往外斜幾弧度（肩膀在 x 0.215、高 1.3） */
export const zipArmOut = () => Math.atan2(ZIP_GRIP.side - 0.215, ZIP_GRIP.hand - 1.3);
/** 滑輪在鋼索兩頭各留幾公尺（小公主也從這裡開始，手才對得到吊環） */
export const ZIP_INSET = 0.4;

/** 每個地方頭上的空間（腳底到上面東西的底部），測試檢查都要比 TALLEST 高 */
export const ROOMS = {
  swing: SWING_H - 0.088 - (SWING_SEAT - SEAT_UP),
  slide: SLIDE_ROOF - 0.08 - 0.08,
  zipBeam: ZIP_ANCHOR - 0.17 - ZIP_DECK,
  gondola: 2.69, // 纜車車廂裡（engine/rides.js 照這個做，2026-12-23）
  portal: 3.3, // 傳送門的水晶台到上面的金圈（engine/rides.js 照這個做，2026-12-23）
  zipBar: ZIP_ANCHOR + ZIP_GRIP.bar - 0.05 - ZIP_DECK,
};
