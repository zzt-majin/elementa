// 用 Node 跑：node tests/zoom.test.mjs
// 放大按鈕（2026-12-28，v5.72.0）：四段、到頭不動、記錯的數字、文字、作答和學習卡和期末考卡片都有接上、不能兩指放大。
import { readFileSync } from 'node:fs';
import { zoomSteps, cleanZoom, nextZoom } from '../engine/zoom.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const same = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name + '：' + JSON.stringify(a));
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const steps = zoomSteps(JSON.parse(read('config/quiz.json')).zoom);
same(steps, [100, 115, 130, 150], '家長決定的四段');
same([zoomSteps(null), zoomSteps({ steps: [150, 'x', 120, 50, 900, 120] })], [[100, 115, 130, 150], [100, 120, 150]], '亂填的設定：拿掉壞的、從小排到大、一定有 100');
same([null, '', 'abc', '115', '118', 999, 20].map((v) => cleanZoom(v, steps)), [100, 100, 100, 115, 115, 150, 100], '裝置上記的數字');
same([nextZoom(100, 1, steps), nextZoom('115', 1, steps), nextZoom(150, 1, steps), nextZoom(130, -1, steps), nextZoom(100, -1, steps)], [115, 130, 150, 115, 100], '按一下換一段，到頭了不動');
const T = JSON.parse(read('config/text.json')).zoom;
ok(['group', 'less', 'lessName', 'more', 'moreName'].every((k) => T[k]) && T.now.includes('{n}'), '文字都有');
for (const f of ['world/quiz-ui.js', 'world/cards-ui.js', 'world/news.js']) ok(read(f).includes('zoom.row()'), f + ' 有放大按鈕');
ok((read('world/main.js').match(/zoom: readZoom/g) || []).length === 3, '三個畫面都接上');
ok(/html \{ touch-action: pan-x pan-y; \}/.test(read('world/world.css')), '全站不能兩指放大');
ok(['.quiz-wrap', '.cards-wrap', '.exam-card'].every((c) => read('world/quiz.css').split('\n').some((l) => l.includes(c + ' > :not(') && l.includes('zoom: var(--read, 1)'))), '會放大的地方');

if (fail.length) { console.error('✗ ' + fail.join('\n✗ ')); process.exitCode = 1; }
console.log('zoom: ' + pass + ' 項通過' + (fail.length ? '，' + fail.length + ' 項失敗' : ''));
