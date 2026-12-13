// 快捷列和道具輪盤（engine/hotbar.js）
import { keyToSlot, slotLabel, frisbeeCodes, slotCode, hotbarRules, normalizeBar, loadBar, slotOf, assignSlot, pressSlot, barView, wheelList } from '../engine/hotbar.js';
import { readFileSync } from 'node:fs';
import { toyRules } from '../engine/toys.js';

let pass = 0;
let fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('  失敗：' + msg); } };

const items = [
  { code: 'frisbee', type: 'frisbee' }, { code: 'frisbee-silver', type: 'frisbee' }, { code: 'frisbee-gold', type: 'frisbee' },
  { code: 'bell', type: '' }, { code: 'axe', type: '' }, { code: 'shovel', type: '' }, { code: 'wand', type: '' },
];

ok(keyToSlot('Digit1') === 0 && keyToSlot('Digit9') === 8 && keyToSlot('Digit0') === 9 && keyToSlot('Numpad3') === 2 && keyToSlot('KeyE') === -1, '數字鍵對到第幾格');
ok(slotLabel(0) === '1' && slotLabel(9) === '0', '格子上的數字');
ok(frisbeeCodes(items).join() === 'frisbee,frisbee-silver,frisbee-gold', '飛盤類照順序');
ok(slotCode('frisbee-gold', items) === 'frisbee' && slotCode('bell', items) === 'bell' && slotCode('nope', items) === '', '飛盤類存成同一格、不認識的變空的');

const R = hotbarRules({ defaults: ['frisbee', 'bell', 'axe', 'shovel', 'wand', 'skateboard'] }, items);
ok(R.size === 10 && R.defaults.length === 10 && R.defaults.slice(0, 6).join() === 'frisbee,bell,axe,shovel,wand,', '預設排法（還沒有的道具先空著）');
ok(normalizeBar(['bell', 'bell', 'frisbee-silver', 'frisbee'], items).slice(0, 4).join() === 'bell,,frisbee,', '重複的只留第一個');
ok(loadBar(null, R, items).join() === R.defaults.join() && loadBar('壞掉', R, items).join() === R.defaults.join(), '沒存過、壞掉用預設');
ok(loadBar(JSON.stringify(['wand', 'axe']), R, items).slice(0, 3).join() === 'wand,axe,', '讀存過的排法');

const bar = R.defaults.slice();
ok(slotOf(bar, 'frisbee-gold', items) === 0 && slotOf(bar, 'wand', items) === 4 && slotOf(bar, 'nope', items) === -1, '道具在第幾格');
const b2 = assignSlot(bar, 7, 'bell', items);
ok(b2[7] === 'bell' && b2[1] === '' && bar[1] === 'bell', '放到別格：原本那格空出來、不改原本的陣列');
ok(assignSlot(b2, 7, 'bell', items)[7] === '', '再按一次同一格：拿掉');
ok(assignSlot(bar, 9, 'frisbee-silver', items)[9] === 'frisbee' && assignSlot(bar, 9, 'frisbee-silver', items)[0] === '', '飛盤類搬格子');

const own = ['frisbee', 'frisbee-gold', 'bell', 'axe'];
ok(pressSlot('', { owned: own, items }).why === 'empty', '空的格子');
ok(pressSlot('wand', { owned: own, items }).why === 'notOwned', '還沒有魔杖');
ok(pressSlot('bell', { owned: own, items }).code === 'bell' && pressSlot('bell', { held: 'bell', owned: own, items }).act === 'putAway', '按一次拿出來、再按一次收起來');
ok(pressSlot('axe', { held: 'bell', owned: own, items }).code === 'axe', '換拿別的');
ok(pressSlot('frisbee', { owned: own, items }).code === 'frisbee', '飛盤格：先拿第一種有的');
ok(pressSlot('frisbee', { held: 'frisbee', owned: own, items }).code === 'frisbee-gold', '再按：跳過沒有的銀飛盤，換金飛盤');
ok(pressSlot('frisbee', { held: 'frisbee-gold', owned: own, items }).act === 'putAway', '最後一種再按：收起來');
ok(pressSlot('frisbee', { owned: ['bell'], items }).why === 'notOwned', '一種飛盤都沒有');

const v = barView(bar, { held: 'frisbee-gold', owned: own, items });
ok(v[0].show === 'frisbee-gold' && v[0].held && v[1].owned && !v[4].owned && v[9].code === '', '快捷列畫什麼：拿著金飛盤就畫金飛盤');
ok(barView(bar, { owned: ['frisbee-silver'], items })[0].show === 'frisbee-silver', '只有銀飛盤：畫銀飛盤');
ok(wheelList(own, items).join() === 'frisbee,frisbee-gold,bell,axe', '輪盤：每種飛盤分開列');

// 真的設定檔
const toys = JSON.parse(readFileSync(new URL('../config/toys.json', import.meta.url), 'utf8'));
const real = toyRules(toys);
const RR = hotbarRules(toys.hotbar, real.items);
ok(RR.defaults.slice(0, 5).join() === 'frisbee,bell,axe,shovel,wand', '設定檔：預設 1 飛盤、2 鈴鐺、3 斧頭、4 鏟子、5 魔杖');

if (fail) console.log(`hotbar: ${pass} 項通過，${fail} 項失敗`);
else console.log(`hotbar: ${pass} 項通過`);
