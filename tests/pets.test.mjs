// 用 Node 跑：node tests/pets.test.mjs
// 商店的寵物：同一種可以買好幾隻、最多三隻＋增加寵物額度、改顏色、每天費用從隔天開始算（台灣時間）、錢不夠變負的、日記、名字最多 16 個字、送的臺灣土狗。
import { readFileSync } from 'node:fs';
import { petRules, ownedPets, petFees, feeSpends, shopState, petRecord, dailyFee, dayNumber, isHungry, pendingGift, giftRecord, petKey, nextPetKey, petMax, slotPrice, slotRecord, slotState, slotsBought, lookRecord, parseLook, petPalettes, recolorState, paletteSet } from '../engine/pets.js';
import { cleanBuild, createBuildBook, cleanName } from '../engine/build.js';
import { computeWallet, economyRules } from '../engine/economy.js';
import { milestones } from '../engine/diary.js';

let pass = 0;
const fail = [];
const ok = (cond, name) => { if (cond) pass++; else fail.push(name); };
const read = (p) => JSON.parse(readFileSync(new URL('../config/' + p, import.meta.url), 'utf8'));
const rules = petRules(read('pets.json'));
const text = read('text.json').calendar;
const at = (iso) => Date.parse(iso);
const B = (code) => rules.breeds.find((b) => b.code === code);

// 設定
ok(rules.breeds.map((b) => b.code + ':' + b.price).join() === 'tudog:100,tabby:100,shepherd:300,husky:500,lab:600,dragon:1000', '六種：土狗 100、虎斑貓 100、狼犬 300、哈士奇 500、拉不拉多 600、黑龍 1000（2026-12-10）');
ok(B('tabby').look === 'cat' && B('lab').look === 'lab', '虎斑貓是貓、拉不拉多有自己的樣子');
ok(rules.breeds.map((b) => b.voice).join() === 'tudog,tabby,shepherd,husky,lab,dragon', '每種的叫聲都不一樣（黑龍是吼聲）');
ok(B('tudog').say === '汪汪！' && B('tabby').say === '喵～', '叫的時候頭上的字');
ok(rules.maxOwned === 3 && rules.gift === 'tudog', '最多買三隻、送臺灣土狗');
ok(rules.sound.every.join() === '30,60' && rules.sound.hear === 30, '每 30～60 秒自己叫、30 公尺內聽得到');
ok(petRules({ gift: { breed: 'nope' }, breeds: [{ code: 'a', name: 'A', price: 1 }] }).gift === '', '送的種類不存在就不送');
ok(petRules({ breeds: [{ code: 'a', name: 'A', price: 1, look: 'cat' }] }).breeds[0].voice === 'tabby', '貓沒寫叫聲就用喵');
ok(rules.feeRate === 0.1 && rules.nameMax === 16, '每天 10%、名字 16 字');
ok(dailyFee(100, rules) === 10 && dailyFee(300, rules) === 30 && dailyFee(500, rules) === 50, '每天 10／30／50');
ok(petRules({ feeRate: 5, nameMax: 0, breeds: [{ code: 'X!', name: 'a', price: 1 }, { code: 'a', name: 'A', price: -1 }] }).breeds.length === 0 && petRules({ feeRate: 5 }).feeRate === 0.1, '不合理的設定用預設');

// 名字
ok(cleanName('  小黃  ') === '小黃', '去掉前後空白');
ok(Array.from(cleanName('一二三四五六七八九十一二三四五六七八')).length === 16, '最多 16 個字');
ok(cleanName('🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶🐶').length === 32, '表情符號一個算一個字');
ok(cleanName('<b>小黃</b>') === 'b小黃/b', '拿掉角括號');
ok(petRecord({ id: 'p1', at: 1, breed: B('tudog'), name: '   ', rules }) === null, '沒取名字不能買');
const rec = petRecord({ id: 'p1', at: at('2026-11-28T03:00:00Z'), breed: B('tudog'), name: '小黃', rules });
ok(rec && rec.key === 'pet-tudog' && rec.coins === 100 && rec.name === '小黃' && rec.kind === 'pet', '買的紀錄');
ok(cleanBuild(rec)?.name === '小黃', '建設本留著名字');
ok(cleanBuild({ ...rec, kind: 'bridge', key: 'math-chinese' }).name === undefined, '橋沒有名字欄');

// 每種一隻
const store = { d: {}, load() { return this.d; }, save(x) { this.d = x; } };
const book = createBuildBook(store);
ok(book.add('姐姐', rec) === true, '買土狗');
ok(book.add('姐姐', { ...rec, id: 'p2', name: '小白' }) === false, '同一種不能買第二隻');
ok(book.add('姐姐', petRecord({ id: 'p3', at: at('2026-11-29T15:30:00Z'), breed: B('husky'), name: '雪球', rules })) === true, '再買一隻哈士奇');
ok(ownedPets(book.effective('姐姐'), rules).map((p) => p.name + p.fee).join() === '小黃10,雪球50', '有兩隻');

// 每天的費用：買的那天不扣，隔天開始（台灣時間）
const tz = 'Asia/Taipei';
ok(dayNumber(at('2026-11-28T15:59:00Z'), tz) + 1 === dayNumber(at('2026-11-28T16:00:00Z'), tz), '台灣半夜 12 點換一天');
const list = book.effective('姐姐');
ok(petFees({ builds: list, rules, now: at('2026-11-28T15:59:00Z'), timeZone: tz }).total === 0, '買的那一天不扣');
ok(petFees({ builds: list, rules, now: at('2026-11-28T16:01:00Z'), timeZone: tz }).total === 10, '11/29 凌晨扣第一次 10');
// 哈士奇 11/29 23:30（台灣）買，11/30 開始扣
ok(petFees({ builds: list, rules, now: at('2026-11-29T15:59:00Z'), timeZone: tz }).total === 10, '11/29 只扣土狗');
ok(petFees({ builds: list, rules, now: at('2026-11-29T16:00:00Z'), timeZone: tz }).total === 20 + 50, '11/30 土狗 2 天＋哈士奇 1 天');
ok(petFees({ builds: list, rules, now: at('2026-12-04T04:00:00Z'), timeZone: tz }).pets.map((p) => p.days).join() === '6,5', '12/4：6 天、5 天');
ok(feeSpends({ builds: list, rules, now: at('2026-11-28T10:00:00Z'), timeZone: tz }).length === 0, '還沒扣就沒有花費');

// 接進錢包：買的價錢＋每天的費用；錢不夠變負的
const econ = economyRules({ earn: { firstLoginGift: 120 } });
const one = [rec];
const walletAt = (now) => computeWallet({ history: [], spends: [...one, ...feeSpends({ builds: one, rules, now, timeZone: tz })], rules: econ });
ok(walletAt(at('2026-11-28T10:00:00Z')).coins === 20, '見面禮 120 − 土狗 100 = 20');
ok(walletAt(at('2026-11-29T10:00:00Z')).coins === 10, '隔天 −10');
ok(walletAt(at('2026-12-01T10:00:00Z')).coins === -10, '錢不夠也照扣，變負的');
ok(isHungry(-10) && !isHungry(0), '負的才是肚子餓');

// 商店的狀態
const owned = ownedPets(one, rules);
ok(shopState(B('tudog'), { kid: '姐姐', coins: 999, owned }).state === 'ready' && shopState(B('tudog'), { kid: '姐姐', coins: 999, owned }).mine.length === 1, '同一種可以再買一隻（mine 是已經有的）');
ok(shopState(B('shepherd'), { kid: '姐姐', coins: 420, owned }).state === 'ready', '錢夠');
const s = shopState(B('husky'), { kid: '姐姐', coins: 420, owned });
ok(s.state === 'short' && s.short === 80, '還差 80');
ok(shopState(B('husky'), { kid: null, coins: 999, owned: [] }).state === 'locked', '沒登入');

// 最多買三隻
const three = [rec, petRecord({ id: 'q2', at: 5, breed: B('tabby'), name: '咪咪', rules }), petRecord({ id: 'q3', at: 6, breed: B('shepherd'), name: '阿勇', rules })];
const own3 = ownedPets(three, rules);
ok(shopState(B('husky'), { kid: '姐姐', coins: 9999, owned: own3, max: 3 }).state === 'full', '買滿三隻，第四種不能買');
ok(shopState(B('tabby'), { kid: '姐姐', coins: 9999, owned: own3, max: 3 }).state === 'full', '買滿了，同一種也不能再買');

// 送的臺灣土狗
const tz2 = 'Asia/Taipei';
ok(pendingGift([], rules)?.code === 'tudog', '還沒領：要送臺灣土狗');
ok(giftRecord({ id: 'g1', at: 1, breed: B('tudog'), name: ' ', rules }) === null, '沒取名字不能領');
const gift = giftRecord({ id: 'g1', at: at('2026-11-28T04:00:00Z'), breed: B('tudog'), name: '阿福', rules });
ok(gift.key === 'pet-tudog-gift' && gift.coins === 0 && gift.kind === 'pet' && gift.name === '阿福', '領取的紀錄：沒花錢');
ok(cleanBuild(gift)?.key === 'pet-tudog-gift', '建設本收得下');
ok(petKey('pet-tudog-gift').gift && petKey('pet-tudog-gift').code === 'tudog' && !petKey('pet-tudog').gift, '分得出送的和買的');
ok(pendingGift([gift], rules) === null, '領過就不再送');
ok(pendingGift([rec], rules)?.code === 'tudog', '自己買的土狗不算領過');
const gb = createBuildBook({ d: {}, load() { return this.d; }, save(x) { this.d = x; } });
ok(gb.add('妹妹', gift) && gb.add('妹妹', petRecord({ id: 'g2', at: at('2026-11-28T05:00:00Z'), breed: B('tudog'), name: '小黃', rules })), '送的土狗之外還能再買一隻土狗');
ok(gb.add('妹妹', { ...gift, id: 'g3' }) === false, '送的只能領一次');
const og = ownedPets(gb.effective('妹妹'), rules);
ok(og.length === 2 && og.find((p) => p.gift)?.fee === 10, '送的每天也扣 10');
ok(shopState(B('husky'), { kid: '妹妹', coins: 9999, owned: [...og, ...ownedPets(three.slice(1), rules)], max: 3 }).state === 'full', '送的不佔額度：買的三隻就滿');
ok(shopState(B('husky'), { kid: '妹妹', coins: 9999, owned: [ownedPets([gift], rules)[0], ...ownedPets(three.slice(1), rules)], max: 3 }).state === 'ready', '送的＋買兩隻，還能買第三隻');
ok(petFees({ builds: [gift], rules, now: at('2026-11-28T15:00:00Z'), timeZone: tz2 }).total === 0, '領的那天不扣');
ok(petFees({ builds: [gift], rules, now: at('2026-11-30T04:00:00Z'), timeZone: tz2 }).total === 20, '隔天開始每天 10');
const gw = computeWallet({ history: [], spends: [gift, ...feeSpends({ builds: [gift], rules, now: at('2026-11-28T10:00:00Z'), timeZone: tz2 })], rules: economyRules({ earn: { firstLoginGift: 120 } }) });
ok(gw.coins === 120, '領取不花錢');
const gm = milestones({ builds: [gift], text, timeZone: tz2, breeds: { tudog: '臺灣土狗' } });
ok(gm[0]?.line === '11/28 收到禮物臺灣土狗阿福！' && gm[0].title === '恭喜有了新朋友！', '日記：' + gm[0]?.line);

// 日記
const m = milestones({ builds: [rec], text, timeZone: tz, breeds: { tudog: '臺灣土狗' } });
ok(m.length === 1 && m[0].line === '11/28 買了臺灣土狗小黃！', '日記：' + m[0]?.line);
ok(m[0].title === '恭喜有了新朋友！' && m[0].body === '臺灣土狗「小黃」來到你的島上了，牠會陪小公主到處玩！', '祝賀畫面');
ok(m[0].id === 'pet-tudog' && m[0].day === '2026-11-28', '記在 11/28');
const mixed = milestones({ builds: [rec, { id: 'b', at: 2, kind: 'bridge', key: 'math-chinese', coins: 1, gems: {} }], plan: [{ key: 'math-chinese', from: 'math', to: 'chinese' }], names: { math: '數學島', chinese: '國語島' }, text, timeZone: tz, breeds: { tudog: '臺灣土狗' } });
ok(mixed.find((x) => x.id === 'bridge-1')?.title === '恭喜完成第一座橋！', '寵物不算成第幾座橋');

// 2026-11-29：大小和速度（以臺灣土狗為 1）
const rel = (c, k) => Math.round((B(c)[k] / B('tudog')[k]) * 100) / 100;
ok(rel('shepherd', 'size') === 1.5 && rel('husky', 'size') === 1.5 && rel('lab', 'size') === 2, '狼犬、哈士奇 1.5 倍大，拉不拉多 2 倍大');
ok(rel('shepherd', 'speed') === 1 && rel('husky', 'speed') === 1.5 && rel('lab', 'speed') === 0.7 && B('tabby').speed === 1, '哈士奇快 1.5 倍、狼犬和土狗一樣、拉不拉多 0.7 倍');
ok(petRules({ breeds: [{ code: 'a', name: 'A', price: 1, speed: 99 }] }).breeds[0].speed === 1, '速度不合理用 1');

// 同一種買好幾隻
const h1 = petRecord({ id: 'h1', at: 10, breed: B('husky'), name: '小白', rules, builds: [] });
const h2 = petRecord({ id: 'h2', at: 11, breed: B('husky'), name: '小灰', rules, builds: [h1] });
const h3 = petRecord({ id: 'h3', at: 12, breed: B('husky'), name: '小藍', rules, builds: [h1, h2] });
ok(h1.key === 'pet-husky' && h2.key === 'pet-husky-2' && h3.key === 'pet-husky-3', '第二隻 pet-husky-2、第三隻 pet-husky-3');
ok(petKey('pet-husky-2').code === 'husky' && petKey('pet-husky-2').n === 2 && !petKey('pet-husky-2').gift, '拆得開第幾隻');
ok(petKey('pet-husky-1') === null && petKey('pet-husky-2-gift') === null && petKey('pet-') === null, '奇怪的 key 不收');
ok(nextPetKey('tudog', [gift]) === 'pet-tudog', '送的土狗不佔「pet-tudog」');
const hb = createBuildBook({ d: {}, load() { return this.d; }, save(x) { this.d = x; } });
ok(hb.add('姐姐', h1) && hb.add('姐姐', h2) && hb.add('姐姐', h3), '建設本收得下三隻哈士奇');
const ho = ownedPets(hb.effective('姐姐'), rules);
ok(ho.length === 3 && ho.every((p) => p.code === 'husky' && p.fee === 50) && ho.map((p) => p.name).join() === '小白,小灰,小藍', '三隻都是哈士奇、各扣 50');
ok(petFees({ builds: [h1, h2], rules, now: 10 + 86400000 * 2, timeZone: 'UTC' }).total === 200, '兩隻都照天數扣');
const hm = milestones({ builds: [h2], text, timeZone: tz, breeds: { husky: '哈士奇' } });
ok(hm[0]?.line?.includes('哈士奇小灰'), '第二隻的日記也寫得出種類：' + hm[0]?.line);

// 增加寵物額度：500、1000、1500…，買滿了才出現
ok(rules.slots.coins === 500 && rules.slots.step === 500, '額度 500 起、每次多 500');
const s1 = slotRecord({ id: 's1', at: 20, builds: own3.map((p) => p.build), rules });
ok(s1.kind === 'slot' && s1.key === 'slot-1' && s1.coins === 500, '第 1 個 500');
ok(cleanBuild(s1)?.key === 'slot-1', '建設本收得下額度');
const withS1 = [...three, s1];
ok(slotsBought(withS1) === 1 && petMax(withS1, rules) === 4 && slotPrice(withS1, rules) === 1000, '買 1 個：最多 4 隻、下一個 1000');
const s2 = slotRecord({ id: 's2', at: 21, builds: withS1, rules });
ok(s2.key === 'slot-2' && s2.coins === 1000 && slotPrice([...withS1, s2], rules) === 1500, '第 2 個 1000、第 3 個 1500');
ok(!slotState({ kid: '姐姐', coins: 9999, builds: three.slice(0, 2), rules }).show, '還沒買滿：不出現');
const ss = slotState({ kid: '姐姐', coins: 300, builds: three, rules });
ok(ss.show && ss.state === 'short' && ss.short === 200 && ss.nth === 1, '買滿了才出現，錢不夠寫還差幾枚');
ok(!slotState({ kid: '姐姐', coins: 9999, builds: withS1, rules }).show, '買了額度、還有空位：不出現');
ok(shopState(B('husky'), { kid: '姐姐', coins: 9999, owned: ownedPets(withS1, rules), max: petMax(withS1, rules) }).state === 'ready', '買了額度可以買第四隻');
ok(slotState({ kid: '姐姐', coins: 300, builds: [gift, ...three], rules }).show, '送的不算：買的三隻就滿');
const sw = computeWallet({ history: [], spends: [s1], rules: economyRules({ earn: { firstLoginGift: 600 } }) });
ok(sw.coins === 100, '額度要扣歐巴幣');

// 改變寵物顏色：20 組（狗、貓各一套），每次 10 鑽石
ok(rules.palettes.dog.length === 20 && rules.palettes.cat.length === 20, '狗 20 組、貓 20 組');
ok(paletteSet(B('tabby'), rules) === rules.palettes.cat && paletteSet(B('lab'), rules) === rules.palettes.dog, '貓用貓的顏色');
ok(rules.recolor.gems.math === 10, '每次 10 鑽石');
const pet0 = ownedPets([rec], rules)[0];
const l1 = lookRecord({ id: 'l1', at: 1764300000000, pet: pet0, palette: 7, rules });
ok(l1.kind === 'look' && l1.coins === 0 && l1.gems.math === 10 && parseLook(l1.key)?.pet === 'pet-tudog' && parseLook(l1.key)?.palette === 7, '改顏色的紀錄：第 7 組、花 10 鑽石');
ok(cleanBuild(l1)?.key === l1.key && l1.key.length <= 60, '建設本收得下（key 不超過 60 字）');
ok(lookRecord({ id: 'x', at: 1, pet: pet0, palette: 21, rules }) === null && lookRecord({ id: 'x', at: 1, pet: pet0, palette: -1, rules }) === null, '沒有第 21 組');
const pc = ownedPets([rec, l1], rules)[0];
ok(pc.palette === 7 && pc.look.colors.body === rules.palettes.dog[6].body && pc.look.colors.eye === B('tudog').colors.eye && B('tudog').colors.body === '#e0a85a', '換成第 7 組（眼睛不換、設定不被改掉）');
const l2 = lookRecord({ id: 'l2', at: 1764300009000, pet: pc, palette: 0, rules });
ok(ownedPets([rec, l1, l2], rules)[0].palette === 0 && ownedPets([rec, l1, l2], rules)[0].look.colors.body === B('tudog').colors.body, '換回原本的顏色（照最後一次）');
const hk2 = ownedPets([h1, h2], rules)[1];
const l3 = lookRecord({ id: 'l3', at: 1764300001000, pet: hk2, palette: 3, rules });
ok(parseLook(l3.key).pet === 'pet-husky-2' && petPalettes([h1, h2, l3]).get('pet-husky-2') === 3 && ownedPets([h1, h2, l3], rules)[0].palette === 0, '只換第二隻哈士奇');
const lw = computeWallet({ history: [], spends: [l1, l2], rules: economyRules({ earn: { firstLoginGift: 0 } }) });
ok(lw.gems.math === -20, '每換一次扣 10 鑽石');
ok(recolorState({ kid: '姐姐', gems: { math: 9 }, rules }).state === 'short' && recolorState({ kid: '姐姐', gems: { math: 9 }, rules }).short.math === 1, '鑽石不夠：還差 1');
ok(recolorState({ kid: '姐姐', gems: { math: 10 }, rules }).state === 'ready' && recolorState({ kid: null, gems: {}, rules }).state === 'locked', '夠了可以換、沒登入不能換');
ok(milestones({ builds: [rec, s1, l1], text, timeZone: tz, breeds: { tudog: '臺灣土狗' } }).length === 1, '額度和改顏色不寫日記');

console.log(`pets: ${pass} 項通過` + (fail.length ? `，${fail.length} 項失敗：\n  ` + fail.join('\n  ') : ''));
if (fail.length) process.exit(1);
