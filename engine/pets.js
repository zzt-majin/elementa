// engine/pets.js
// 商店的寵物：有哪幾種、買了哪幾隻、每天的飼料和清潔費。純計算，不碰畫面、不含小孩名字。
// 買寵物記在建設本（engine/build.js，kind 'pet'，key 'pet-<種類>'，name 是取的名字），會存到試算表「建設」工作表。
// 每天的費用不另外記：照買的那一天到今天過了幾天算（和歐巴幣一樣，每次重算，換裝置也一樣）。
//   買的那一天不扣，隔天開始每天扣 price × feeRate；歐巴幣不夠也照扣，餘額會變負的。
// 送的寵物（config/pets.json 的 gift）也記在建設本：key 'pet-<種類>-gift'、coins 0（沒花錢），
//   不佔「最多買幾隻」，還能再買一隻同一種；每天的費用照那一種的價錢算，領的隔天開始扣。
// 同一種可以買好幾隻（2026-11-29 家長決定）：第一隻 key 'pet-husky'，第二隻 'pet-husky-2'，第三隻 'pet-husky-3'…
// 增加寵物額度（kind 'slot'，key 'slot-1'、'slot-2'…）：買一個多養一隻，第 n 個 = slots.coins + slots.step × (n − 1)。
// 改變寵物顏色（kind 'look'，key 'look-<時間>-<第幾組>-<寵物 key 去掉 pet->'）：每改一次花 recolor 的寶石；
//   第 0 組是原本的顏色，1～20 是 config/pets.json 的 palettes（狗一套、貓一套）。同一隻照最後改的那一次。
import { effectiveBuilds, cleanName } from './build.js';
import { localDate } from './lunar.js';

export const PET_PREFIX = 'pet-';
export const GIFT_SUFFIX = '-gift';
const LOOKS = ['tudog', 'shepherd', 'husky', 'lab', 'cat', 'dragon'];
const VOICES = ['tudog', 'shepherd', 'husky', 'lab', 'tabby', 'dragon'];
const COLOR = /^#[0-9a-fA-F]{3,8}$/;

/** 把 config/pets.json 讀成規則；數字不合理就用預設 */
export function petRules(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const rate = Number(r.feeRate);
  const max = Math.round(Number(r.nameMax));
  const breeds = [];
  const seen = new Set();
  for (const b of Array.isArray(r.breeds) ? r.breeds : []) {
    if (!b || typeof b.code !== 'string' || !/^[a-z0-9]{1,20}$/.test(b.code) || seen.has(b.code)) continue;
    const price = Math.round(Number(b.price));
    if (!(price >= 0 && price <= 100000) || typeof b.name !== 'string' || !b.name) continue;
    seen.add(b.code);
    const c = b.colors && typeof b.colors === 'object' ? b.colors : {};
    const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : d);
    const size = Number(b.size);
    const speed = Number(b.speed);
    // 黑龍（2026-12-10）：價錢可以再加寶石（gems），每天的費用可以是固定的（fee，不照 feeRate 算）
    const bGems = {};
    for (const [k, v] of Object.entries(b.gems && typeof b.gems === 'object' ? b.gems : {})) {
      const n = Math.round(Number(v));
      if (/^[a-z0-9-]{1,30}$/.test(k) && n > 0 && n <= 100000) bGems[k] = n;
    }
    const fixedFee = Math.round(Number(b.fee));
    breeds.push({
      code: b.code,
      name: b.name.slice(0, 20),
      price,
      gems: bGems,
      fee: b.fee !== undefined && fixedFee >= 0 && fixedFee <= 100000 ? fixedFee : null,
      look: LOOKS.includes(b.look) ? b.look : 'tudog',
      blurb: typeof b.blurb === 'string' ? b.blurb.slice(0, 60) : '',
      size: size >= 0.3 && size <= 10 ? size : 1,
      speed: speed >= 0.2 && speed <= 5 ? speed : 1,
      voice: VOICES.includes(b.voice) ? b.voice : (LOOKS.includes(b.look) && b.look !== 'cat' ? b.look : b.look === 'cat' ? 'tabby' : 'tudog'),
      say: typeof b.say === 'string' ? b.say.slice(0, 12) : '',
      colors: { body: col(c.body, '#e0a85a'), dark: col(c.dark, '#8a5a2b'), light: col(c.light, '#f6dfb4'), eye: col(c.eye, '#3b2a30') },
    });
  }
  const most = Math.round(Number(r.maxOwned));
  const giftCode = typeof r.gift?.breed === 'string' ? r.gift.breed : '';
  const snd = r.sound && typeof r.sound === 'object' ? r.sound : {};
  const vol = Number(snd.volume);
  const every = Array.isArray(snd.every) && snd.every.length === 2 ? snd.every.map(Number) : [];
  const hear = Number(snd.hear);
  const sl = r.slots && typeof r.slots === 'object' ? r.slots : {};
  const slCoins = Math.round(Number(sl.coins));
  const slStep = Math.round(Number(sl.step));
  const rc = r.recolor && typeof r.recolor === 'object' ? r.recolor : {};
  const rcGems = {};
  for (const [k, v] of Object.entries(rc.gems && typeof rc.gems === 'object' ? rc.gems : {})) {
    const n = Math.round(Number(v));
    if (/^[a-z0-9-]{1,30}$/.test(k) && n > 0 && n <= 100000) rcGems[k] = n;
  }
  const pal = r.palettes && typeof r.palettes === 'object' ? r.palettes : {};
  const palList = (list) => (Array.isArray(list) ? list : []).filter((c) => c && COLOR.test(c.body) && COLOR.test(c.dark) && COLOR.test(c.light))
    .slice(0, 40).map((c) => ({ name: typeof c.name === 'string' ? c.name.slice(0, 12) : '', body: c.body, dark: c.dark, light: c.light, ...(COLOR.test(c.eye) ? { eye: c.eye } : {}) }));
  return {
    feeRate: rate >= 0 && rate <= 1 ? rate : 0.1,
    nameMax: max >= 1 && max <= 40 ? max : 16,
    maxOwned: most >= 1 && most <= 50 ? most : 3,
    slots: { coins: slCoins >= 0 && slCoins <= 100000 ? slCoins : 500, step: slStep >= 0 && slStep <= 100000 ? slStep : 500 },
    recolor: { gems: Object.keys(rcGems).length ? rcGems : { math: 10 } },
    palettes: { dog: palList(pal.dog), cat: palList(pal.cat), sea: palList(pal.sea), dragon: palList(pal.dragon) },
    dragon: dragonConf(r.dragon),
    gift: breeds.some((b) => b.code === giftCode) ? giftCode : '',
    sound: {
      volume: vol >= 0 && vol <= 1 ? vol : 0.6,
      every: every.length === 2 && every[0] >= 3 && every[1] >= every[0] ? every : [30, 60],
      hear: hear > 0 ? hear : 30,
    },
    breeds,
  };
}

/**
 * 建設本的 key 拆成種類、第幾隻、是不是送的：
 * 'pet-tudog' → { code: 'tudog', n: 1, gift: false }，'pet-husky-2' → { code: 'husky', n: 2, gift: false }，
 * 'pet-tudog-gift' → { code: 'tudog', n: 1, gift: true }
 */
export function petKey(key) {
  if (typeof key !== 'string' || !key.startsWith(PET_PREFIX)) return null;
  const m = /^([a-z0-9]{1,20})(?:-(\d{1,3}))?(-gift)?$/.exec(key.slice(PET_PREFIX.length));
  if (!m) return null;
  const n = m[2] ? Number(m[2]) : 1;
  if (m[2] && (n < 2 || m[3])) return null;
  return { code: m[1], n, gift: !!m[3] };
}

/** 同一種再買一隻要用哪個 key：還沒有就 'pet-husky'，有了就 'pet-husky-2'、'pet-husky-3'… */
export function nextPetKey(code, builds) {
  const have = new Set(effectiveBuilds(builds).filter((b) => b.kind === 'pet').map((b) => b.key));
  if (!have.has(PET_PREFIX + code)) return PET_PREFIX + code;
  for (let n = 2; n < 1000; n++) if (!have.has(PET_PREFIX + code + '-' + n)) return PET_PREFIX + code + '-' + n;
  return '';
}

/** 這一種用哪一套顏色：貓用 cat，收服的海洋寵物用 sea（2026-12-09），黑龍用 dragon（2026-12-10，連眼睛一起換），其他用 dog */
export const paletteSet = (breed, rules) => (['cat', 'sea', 'dragon'].includes(breed?.look) ? rules?.palettes?.[breed.look] : rules?.palettes?.dog) || [];

/** 是不是黑龍（會飛、不撿飛盤、不排隊、搖鈴時在頭上繞一圈） */
export const isDragon = (look) => (look && typeof look === 'object' ? look.look : look) === 'dragon';

/**
 * config/pets.json 的 dragon（黑龍怎麼飛，2026-12-10）：數字不合理就用預設。
 * fly：在島上空繞一圈（height 飛多高、speed 每秒幾公尺、out 繞的圈比島的邊緣再往外幾公尺）；
 * bell：搖鈴時飛到小公主頭上繞一圈（height、radius 圈的半徑、speed）；edge：肚子餓時趴在離島邊緣幾公尺的地方。
 */
export function dragonConf(raw = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const n = (v, d, lo, hi) => { const x = Number(v); return Number.isFinite(x) && x >= lo && x <= hi ? x : d; };
  const f = r.fly && typeof r.fly === 'object' ? r.fly : {};
  const b = r.bell && typeof r.bell === 'object' ? r.bell : {};
  return {
    fly: { height: n(f.height, 9, 1, 60), speed: n(f.speed, 7, 0.5, 60), out: n(f.out, 2, -20, 30) },
    bell: { height: n(b.height, 7, 1, 60), radius: n(b.radius, 6, 1, 40), speed: n(b.speed, 8, 0.5, 60) },
    edge: n(r.edge, 1, 0, 20),
  };
}

/** 改顏色的 key：look-<時間（36 進位）>-<第幾組>-<寵物 key 去掉 pet->，例如 look-mf3k2a-7-husky-2 */
export function lookKey(at, palette, pet) {
  return 'look-' + Math.max(0, Math.floor(Number(at) || 0)).toString(36) + '-' + palette + '-' + String(pet).slice(PET_PREFIX.length);
}
/** 拆開改顏色的 key：回傳 { palette, pet（寵物的 key） } 或 null */
export function parseLook(key) {
  const m = /^look-[a-z0-9]{1,12}-(\d{1,2})-([a-z0-9-]{1,40})$/.exec(String(key || ''));
  return m ? { palette: Number(m[1]), pet: PET_PREFIX + m[2] } : null;
}
/** 每隻寵物現在是第幾組顏色（照最後改的那一次）：Map(寵物 key → 第幾組，0 是原本的) */
export function petPalettes(builds) {
  const out = new Map();
  for (const b of effectiveBuilds(builds)) {
    const l = b.kind === 'look' ? parseLook(b.key) : null;
    if (l) out.set(l.pet, l.palette);
  }
  return out;
}
/** 那一種寵物換成第 palette 組以後的樣子（0 或找不到就是原本的） */
export function recolored(breed, palette, rules) {
  const c = palette > 0 ? paletteSet(breed, rules)[palette - 1] : null;
  if (!breed || !c) return breed;
  return { ...breed, colors: { ...breed.colors, body: c.body, dark: c.dark, light: c.light, ...(c.eye ? { eye: c.eye } : {}) } };
}
/** 改顏色的一筆（給建設本）：花 rules.recolor 的寶石 */
export function lookRecord({ id, at, pet, palette, rules }) {
  const p = Math.floor(Number(palette));
  // 收服的海洋寵物（key 是 pet-sea-…，engine/seapets.js）也可以換顏色
  const sea = /^pet-sea-\d{1,3}-[a-z0-9-]{1,40}$/.test(String(pet?.key || ''));
  if ((!petKey(pet?.key) && !sea) || !(p >= 0 && p <= paletteSet(pet.look, rules).length)) return null;
  return { id, at, kind: 'look', key: lookKey(at, p, pet.key), coins: 0, gems: { ...(rules?.recolor?.gems || { math: 10 }) } };
}
/** 改顏色能不能改：寶石夠不夠。gems 是錢包的寶石。回傳 { state: 'ready'|'short'|'locked', short: { math: 3 } } */
export function recolorState({ kid, gems, rules }) {
  if (!kid) return { state: 'locked', short: {} };
  const short = {};
  for (const [k, n] of Object.entries(rules?.recolor?.gems || {})) { const lack = n - (Number(gems?.[k]) || 0); if (lack > 0) short[k] = lack; }
  return { state: Object.keys(short).length ? 'short' : 'ready', short };
}

/** 買了幾個「增加寵物額度」 */
export const slotsBought = (builds) => effectiveBuilds(builds).filter((b) => b.kind === 'slot').length;
/** 最多可以買幾隻（送的不算）：maxOwned ＋ 買了的額度 */
export const petMax = (builds, rules) => (rules?.maxOwned ?? 3) + slotsBought(builds);
/** 下一個額度多少：第 n 個 = coins + step × (n − 1)（現在是 500、1000、1500…） */
export function slotPrice(builds, rules) {
  const s = rules?.slots || { coins: 500, step: 500 };
  return s.coins + s.step * slotsBought(builds);
}
/** 新買的額度（給建設本）：key 'slot-<第幾個>' */
export function slotRecord({ id, at, builds, rules }) {
  return { id, at, kind: 'slot', key: 'slot-' + (slotsBought(builds) + 1), coins: slotPrice(builds, rules), gems: {} };
}
/**
 * 「增加寵物額度」現在的狀態：寵物買滿了才出現（show）。
 * 回傳 { show, state: 'ready'|'short'|'locked', price, short, nth（這是第幾個額度） }
 */
export function slotState({ kid, coins, builds, rules }) {
  const bought = ownedPets(builds, rules).filter((p) => !p.gift).length;
  const show = bought >= petMax(builds, rules);
  const price = slotPrice(builds, rules);
  const nth = slotsBought(builds) + 1;
  if (!kid) return { show, state: 'locked', price, short: 0, nth };
  const short = Math.max(0, price - (Number(coins) || 0));
  return { show, state: short ? 'short' : 'ready', price, short, nth };
}

/** 一隻寵物每天多少錢（四捨五入） */
export const dailyFee = (price, rules) => Math.round(Math.max(0, Number(price) || 0) * (rules?.feeRate ?? 0.1));
/** 這一種買了以後每天多少錢：有固定的 fee（黑龍）就用它，不然照價錢 × feeRate */
export const breedFee = (breed, rules) => (breed?.fee != null ? breed.fee : dailyFee(breed?.price, rules));

/** 某個時間是哪一天，換成「從 1970-01-01 起第幾天」（照 timeZone，預設台灣時間） */
export function dayNumber(ms, timeZone = 'Asia/Taipei') {
  const d = localDate(ms, timeZone);
  return Math.round(Date.UTC(d.year, d.month - 1, d.day) / 86400000);
}

/**
 * 這個小孩有哪些寵物（照買的時間排）：builds 是他的建設紀錄。
 * 回傳 [{ code, key, gift（是不是送的）, name, breed（種類的名字）, at, price（買的時候花的）, fee（每天多少）, build }]
 * config 裡已經拿掉的種類照樣算錢（不會因為改設定就少扣），畫面用 tudog 的樣子。
 */
export function ownedPets(builds, rules) {
  const out = [];
  const pals = petPalettes(builds);
  for (const b of effectiveBuilds(builds)) {
    const k = b.kind === 'pet' ? petKey(b.key) : null;
    if (!k) continue;
    const { code, gift } = k;
    const breed = rules?.breeds?.find((x) => x.code === code) || null;
    // 送的沒花錢，每天的費用照那一種現在的價錢算；買的照買的時候花的算
    const feeBase = gift ? (breed?.price || 0) : b.coins;
    // 黑龍：固定每天 fee（2026-12-10 家長：固定 100）
    const palette = pals.get(b.key) || 0;
    out.push({ code, key: b.key, gift, name: b.name || '', breed: breed?.name || code, look: recolored(breed, palette, rules), palette, at: b.at, price: b.coins, fee: breed?.fee != null ? breed.fee : dailyFee(feeBase, rules), build: b });
  }
  return out;
}

/**
 * 到 now 為止，每隻寵物扣了幾天、共多少。買的那一天不扣，隔天開始每天扣一次。
 * 回傳 { total, pets: [{ key, days, coins }] }
 */
export function petFees({ builds = [], rules, now = Date.now(), timeZone = 'Asia/Taipei' }) {
  const today = dayNumber(now, timeZone);
  let total = 0;
  const pets = [];
  for (const p of ownedPets(builds, rules)) {
    const days = Math.max(0, today - dayNumber(p.at, timeZone));
    const coins = days * p.fee;
    total += coins;
    pets.push({ key: p.key, days, coins });
  }
  return { total, pets };
}

/** 給 computeWallet 的花費：每隻寵物到今天的飼料和清潔費（一筆一隻） */
export function feeSpends(opts) {
  return petFees(opts).pets.filter((p) => p.coins > 0).map((p) => ({ id: 'fee-' + p.key, coins: p.coins, gems: {} }));
}

/**
 * 商店裡一種寵物現在的狀態：'full' 已經買滿 max 隻、'ready' 可以買、'short' 錢不夠、'locked' 沒登入（沒有小孩）。
 * 同一種可以再買（2026-11-29）。送的不算（不佔 max）。max 是 petMax()（maxOwned ＋ 買了的額度）。
 * 回傳 { state, short（還差幾枚）, mine（這一種已經有的，含送的） }
 */
export function shopState(breed, { kid, coins, gems = {}, owned, max = 3 }) {
  const bought = (owned || []).filter((p) => !p.gift);
  const mine = (owned || []).filter((p) => p.code === breed.code);
  if (!kid) return { state: 'locked', short: 0, shortGems: {}, mine };
  if (bought.length >= max) return { state: 'full', short: 0, shortGems: {}, mine };
  const short = Math.max(0, breed.price - (Number(coins) || 0));
  // 要寶石的（黑龍）：每一種寶石還差幾顆（2026-12-10）
  const shortGems = {};
  for (const [k, n] of Object.entries(breed.gems || {})) { const lack = n - (Number(gems?.[k]) || 0); if (lack > 0) shortGems[k] = lack; }
  return { state: short || Object.keys(shortGems).length ? 'short' : 'ready', short, shortGems, mine };
}

/** 新買的一筆（給建設本）：名字整理過、空的就不收（回傳 null）。builds 是現在的建設本（同一種第二隻用 'pet-husky-2'） */
export function petRecord({ id, at, breed, name, rules, builds = [] }) {
  const n = cleanName(name, rules?.nameMax ?? 16);
  if (!n || !breed) return null;
  const key = nextPetKey(breed.code, builds);
  if (!key) return null;
  return { id, at, kind: 'pet', key, coins: breed.price, gems: { ...(breed.gems || {}) }, name: n };
}

/** 送的寵物還沒領：config 有 gift、這個小孩的建設本裡還沒有 'pet-<種類>-gift'。回傳那一種（petRules 的一種）或 null */
export function pendingGift(builds, rules) {
  if (!rules?.gift) return null;
  const key = PET_PREFIX + rules.gift + GIFT_SUFFIX;
  if (effectiveBuilds(builds).some((b) => b.key === key)) return null;
  return rules.breeds.find((b) => b.code === rules.gift) || null;
}

/** 領取送的寵物（給建設本）：沒花錢（coins 0），名字整理過、空的就不收（回傳 null） */
export function giftRecord({ id, at, breed, name, rules }) {
  const n = cleanName(name, rules?.nameMax ?? 16);
  if (!n || !breed) return null;
  return { id, at, kind: 'pet', key: PET_PREFIX + breed.code + GIFT_SUFFIX, coins: 0, gems: {}, name: n };
}

/** 歐巴幣是負的：寵物肚子餓（不走動、哭哭） */
export const isHungry = (coins) => Number(coins) < 0;
