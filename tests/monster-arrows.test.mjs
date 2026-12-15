// tests/monster-arrows.test.mjs：小怪箭頭（engine/monster-arrows.js）
import { arrowRules, arrowMarks, ARROW_DEFAULTS } from '../engine/monster-arrows.js';
import { readFileSync } from 'node:fs';

let pass = 0;
function ok(cond, msg) { if (!cond) { console.error('失敗：' + msg); process.exit(1); } pass++; }
const near = (a, b, e = 0.01) => Math.abs(a - b) < e;

// 規則
const r = arrowRules({});
ok(r.max === 5 && r.fade === ARROW_DEFAULTS.fade, '預設最多 5 個');
ok(arrowRules({ max: 'x', fade: 9, side: -1 }).max === 5 && arrowRules({ fade: 9 }).fade === ARROW_DEFAULTS.fade, '亂填用預設');
ok(arrowRules({ max: 3 }).max === 3, '可以改最多幾個');

const W = 1000, H = 600;
const R = arrowRules({ side: 40, top: 80, bottom: 120, bottomHot: 160 });
const m = (o) => ({ key: o.key || 'a', name: '章魚', color: '#ffd95a', today: false, dist: 42.4, sx: 0, sy: 0, front: true, dx: 0, dy: 0, ...o });

// 在畫面裡：頭上的三角形
let out = arrowMarks([m({ sx: 500, sy: 300 })], { w: W, h: H, rules: R });
ok(out.length === 1 && out[0].kind === 'head' && out[0].x === 500 && out[0].y === 300, '畫面裡換成頭上三角形');
ok(out[0].text === '章魚 42 公尺', '文字：名字＋距離（四捨五入）');
ok(out[0].color === '#ffd95a' && out[0].faded === false, '顏色和小怪一樣');

// 右邊畫面外：箭頭在右邊框
out = arrowMarks([m({ sx: 1500, sy: 300, dx: 1, dy: 0 })], { w: W, h: H, rules: R });
ok(out[0].kind === 'edge' && near(out[0].x, 960) && near(out[0].angle, 0), '右邊畫面外：箭頭在右邊、指右');
ok(near(out[0].y, (80 + 480) / 2), '右邊箭頭在留白後的中間高度');

// 左上
out = arrowMarks([m({ sx: -500, sy: -900, dx: -1, dy: -1 })], { w: W, h: H, rules: R });
ok(near(out[0].y, 80) && out[0].x > 40 && out[0].x < 500, '左上：碰到上面的留白');
ok(near(out[0].angle, -3 * Math.PI / 4), '左上：箭頭指左上');

// 在鏡頭後面：照鏡頭方向（不照投影出來的鏡像點）
out = arrowMarks([m({ front: false, sx: 500, sy: 300, dx: 0.2, dy: 1 })], { w: W, h: H, rules: R });
ok(out[0].kind === 'edge' && near(out[0].y, 480) && out[0].x > 500, '在後面：不會當成在畫面裡，指下面偏右');
out = arrowMarks([m({ front: false, sx: 500, sy: 300, dx: 0, dy: 0 })], { w: W, h: H, rules: R });
ok(out[0].kind === 'edge' && near(out[0].angle, Math.PI / 2), '正後方：指下面');

// 有快捷列：下面多讓一點
out = arrowMarks([m({ sx: 500, sy: 2000, dx: 0, dy: 1 })], { w: W, h: H, hot: true, rules: R });
ok(near(out[0].y, 440), '有快捷列時箭頭往上讓');

// 最多 5 個，最近的優先
const many = Array.from({ length: 8 }, (_, i) => m({ key: 'k' + i, dist: 80 - i * 10, sx: 500, sy: 300 }));
out = arrowMarks(many, { w: W, h: H, rules: R });
ok(out.length === 5 && out[0].key === 'k7' && out[4].key === 'k3', '最多 5 個、最近的先');

// A（2026-12-15）：今天算過連勝的不顯示；最近一隻有完整牌子，其他畫面外的是小圓點（一個字）
out = arrowMarks([m({ today: true, sx: 1500, dx: 1 })], { w: W, h: H, rules: R });
ok(out.length === 0, '今天算過連勝的不顯示');
out = arrowMarks([
  m({ key: 'far', name: '海鰻', short: '鰻', dist: 90, sx: -900, sy: 300, dx: -1, dy: 0 }),
  m({ key: 'near', name: '章魚', dist: 30, sx: 1500, sy: 300, dx: 1, dy: 0 }),
  m({ key: 'mid', name: '水母', dist: 50, sx: 500, sy: 2000, dx: 0, dy: 1 }),
], { w: W, h: H, rules: R });
const by = Object.fromEntries(out.map((x) => [x.key, x]));
ok(by.near.kind === 'edge' && by.near.text === '章魚 30 公尺', '最近的那一隻：完整牌子');
ok(by.far.kind === 'dot' && by.far.text === '鰻', '其他：小圓點，寫 short 的一個字');
ok(by.mid.kind === 'dot' && by.mid.text === '水', '沒有 short 就用名字第一個字');
out = arrowMarks([m({ key: 'a', dist: 10, sx: 500, sy: 300 }), m({ key: 'b', dist: 20, sx: 1500, dx: 1 })], { w: W, h: H, rules: R });
ok(out.find((x) => x.key === 'a').kind === 'head' && out.find((x) => x.key === 'b').kind === 'dot', '最近的在畫面裡（頭上三角形）：畫面外的都是小圓點');

// B（2026-12-15）：避開按鈕方塊、兩個太近的錯開
const RB = arrowRules({ side: 40, top: 80, bottom: 120, gap: 46, pad: 10, step: 4 });
const btn = { x: 900, y: 200, w: 100, h: 200 }; // 右邊按鈕列
out = arrowMarks([m({ sx: 1500, sy: 300, dx: 1, dy: 0 })], { w: W, h: H, rules: RB, avoid: [btn] });
ok(near(out[0].x, 960) && (out[0].y < 200 - 10 || out[0].y > 400 + 10), '碰到右邊按鈕列：沿著邊框移到按鈕外面');
ok(near(out[0].angle, 0), '移開以後還是指右邊');
out = arrowMarks([m({ key: 'p', dist: 10, sx: 1500, sy: 300, dx: 1, dy: 0 }), m({ key: 'q', dist: 20, sx: 1500, sy: 300, dx: 1, dy: 0.01 })], { w: W, h: H, rules: RB });
const [p1, p2] = out;
ok(Math.hypot(p1.x - p2.x, p1.y - p2.y) >= 46 - 0.01, '兩個方向差不多的標示錯開，不會疊在一起');
ok(near(p1.y, (80 + 480) / 2), '最近的那一隻先放，留在原本的位置');
out = arrowMarks([m({ sx: 1500, sy: 300, dx: 1, dy: 0 })], { w: W, h: H, rules: RB, avoid: [{ x: 'x' }, null] });
ok(out.length === 1 && near(out[0].x, 960), '壞掉的方塊不管');
ok(arrowRules({}).gap === ARROW_DEFAULTS.gap && arrowRules({ gap: -3 }).gap === ARROW_DEFAULTS.gap, 'gap 亂填用預設');

// 壞資料
ok(arrowMarks(null, { w: W, h: H }).length === 0 && arrowMarks([m({})], { w: 0, h: H }).length === 0, '沒畫面大小或沒清單：什麼都不畫');
ok(arrowMarks([m({ dist: NaN })], { w: W, h: H }).length === 0, '距離算不出來的不畫');

// 設定檔和文字
const cfg = JSON.parse(readFileSync(new URL('../config/monsters.json', import.meta.url), 'utf8'));
ok(cfg.arrows && arrowRules(cfg.arrows).max === 5, 'config/monsters.json 有 arrows，最多 5 個');
const text = JSON.parse(readFileSync(new URL('../config/text.json', import.meta.url), 'utf8'));
ok(/\{name\}/.test(text.monster.arrowLabel) && /\{m\}/.test(text.monster.arrowLabel), 'text.json 有 monster.arrowLabel');

console.log(`monster-arrows: ${pass} 項通過`);
