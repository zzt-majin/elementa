// world/main.js
// 把設定、關卡、測驗引擎和 3D 場景接在一起。index.html 只呼叫 startWorld()。
import * as THREE from 'three';
import { loadLevels, kidsIn, levelsFor, timeLimitMinutes } from '../engine/levels.js';
import { quizSettings, resultSummary, mmss, resumeDraft } from '../engine/quiz.js';
import { createProgress, localStorageStorage } from '../engine/progress.js';
import { createScene } from './scene.js';
import { createCameraRig } from './camera.js';
import { buildIsland, whatWasHit, walkAreaOf } from './islands.js';
import { freeMerged } from './merge.js'; // 合併小零件（2026-12-22）
import { decorSeen } from '../engine/bake.js';
import { grassShare } from '../engine/look.js';
import { weatherRules } from '../engine/weather.js'; // 天氣和日夜（2026-12-22）
import { createWeather } from './weather.js';
import { setUpdateHost, loadLog } from './updater.js'; // 有新版自己更新（2026-12-23）
import { createControls } from './controls.js';
import { makePrincess } from '../avatar/princess.js';
import { createWalker, screenToGround, nearestDoor, surfaceAt, groundAt as groundUnder, resolve as resolveWalk, seaAhead } from '../avatar/walk.js';
import { createShoreWaves, createFootprints, createWheelTracks } from './shore.js';
import { bridgeConfig, bridgeLine, bridgeStrip, makeBridge, makeBridgeSite, makeMist } from './bridges.js';
import { bridgePlan, reachable, canStart, createBuildBook, bridgePrice, roadPrice, ROAD_KEY } from '../engine/build.js';
import { textTexture } from './buildings.js';
import { createHud } from './hud.js';
import { createMusicBox } from './music.js';
import { clockText, msToNextMinute } from './clock.js';
import { createCalendar } from './calendar.js';
import { createPhoneUi } from './phone.js';
import { milestones } from '../engine/diary.js';
import { diveRules, suitState, claimRecord as diveClaimRecord, hasSuit, o2Status, o2Record, rollChest, boxRecord, diveBonuses, diveFirsts, firstDiveRecord, clockText as o2Clock, practiceToday, DIVE_CODE, suitColors, currentSuitColor, suitColorState, suitColorRecord } from '../engine/diving.js'; // 潛水衣（2026-12-17）
import { createDiveMode } from './dive-mode.js';
import { seaLifeRules, sawSea, firstSeaRecord } from '../engine/sea-life.js'; // 鯨魚、海豚、大彩虹（2027-01-01）
import { createSeaLife } from './sea-life.js';
import { petRules, ownedPets, petFees, feeSpends, shopState, petRecord, dailyFee, isHungry, pendingGift, giftRecord, petMax, slotState, slotRecord, recolorState, lookRecord, paletteSet, recolored, petPalettes, isDragon, breedFee } from '../engine/pets.js';
import { loginRules, loginSummary, loginRecord, loginKey, nextReward, loginStatus, waitRecord, waitKey } from '../engine/login.js';
import { newsRules, parseUpdates, readSeen, newsToShow, historyPage } from '../engine/news.js';
import { createNews } from './news.js';
import { createWalletUI } from './wallet-ui.js';
import { makePet } from '../avatar/pet.js';
import { createPetBrain } from '../avatar/pet-walk.js';
import { groundsOf } from '../avatar/walk.js';
import { islandFlight, bellFlight, flightAt, islandOf as dragonIslandOf, edgeSpot } from '../engine/dragon.js';
import { shapeFor, edgeK, edgeR, toEdge, outside as shapeOutside } from '../engine/island-shape.js'; // 島的形狀（2026-12-12） // 黑龍（2026-12-10；islandOf 改名，main.js 已經有同名的函式）
import { trickKind, trickMods } from '../avatar/pet-tricks.js';
import { createShop } from './shop.js';
import { createPetPreviewer } from './pet-preview.js';
import { toyRules, itemRecord, ownedItems, chestStates, chestSpot, shopItems, itemShopState, gatherSpots, isFrisbee } from '../engine/toys.js';
import { rpsRules, challengeOf } from '../engine/rps.js';
import { harvestRules, harvestRecord, harvestFull, materialsOf, toolsReady, cleanBag, addToBag, bagDue, cleanNature, cutOne, tickNature, isActive, pickTapHarvest, NOT_MONEY } from '../engine/harvest.js';
import { createHarvestView } from './harvest.js';
import { createToolSfx } from './sfx.js';
import { createHandTools } from './tools.js';
import { craftRules, layoutOf, sizeOf, dims, rectOf, fitCell, turnOf, ziplineRects, toLocal, craftRecord, ziplineRecord, placeRecord, lackOf, seqOf, ORIGINALS } from '../engine/craft.js';
import { makeCable, ZIP_TOP, setVendingDrinks } from './crafts.js';
import { ZIP_INSET } from '../engine/headroom.js';
import { rideOrder, rideAt } from '../engine/rides.js'; // 橋旁邊的設施是哪一種（2026-12-23）
import { makeRideLink } from './rides3d.js';
import { paradeOrder, createTrail, paradeDist } from '../engine/parade.js'; // 蘇打餅乾排隊（2026-12-10）
import { vendingRules, vendingRecord, vendingTarget, vendingShopState, drinkRecord, activeDrink, drinkState, formatLeft } from '../engine/vending.js';
import { createVendingFx } from './vending-fx.js';
import { drinkPanel } from './vending-ui.js';
import { playRules, playRecord, bestRecord, playsOf } from '../engine/playground.js';
import { createPlayMode, toWorld } from './play-mode.js';
import { readRules, readSpots } from '../engine/reading.js'; // 坐在書桌看書（2026-12-23）
import { funRules, funSpots, FUN_FURN } from '../engine/home-fun.js'; // 床、沙發、廚房、浴室可以玩（2026-12-23）
import { cookRules } from '../engine/cook.js';
import { bathRules } from '../engine/bath.js';
import { createCraftMode } from './craft-mode.js';
import { createRoomMode } from './room-mode.js'; // 小木屋房間放家具（2026-12-16）
import { makeRoom, ROOM_TOP } from './room3d.js';
import { makeFurniture, createFurniturePics } from './furniture.js'; // 2026-12-23
import { stylePicture } from './room-styles.js'; // 改變設計（2026-12-23）
import { styleRules, styleOf, stylePicks, currentStyles, openStyleRecord, setStyleRecord } from '../engine/room-style.js';
import { createBell } from './bell.js';
import { createEquip, itemPicture } from './equip.js';
import { createHotbar } from './hotbar-ui.js';
import { createWhereTag } from './where-tag.js';
import { whereOf, whereName } from '../engine/where.js';
import { createMonsterArrows } from './monster-arrows-ui.js';
import { arrowRules, arrowMarks } from '../engine/monster-arrows.js';
import { homeRules, homeShare, newUnlocks, unlockRecord as homeUnlockRecord, nextGoal, unlockList, hasCabin, furnitureRecord, furniturePlaceRecord, roomLayout, furnRect } from '../engine/home.js'; // 蓋房子（2026-12-16）
import { examRules, examPhase, levelExamState, scopeOf, examSubjects, examProgress, examPlan, examSchedule, datesText, afterKey, examFixes, fixTip, weakNext, examMock, mockReport, mockCount, points, idInScope, myPlan } from '../engine/exam.js'; // 期末考倒數（2026-12-14）
import { skateRules, trackRules, isBoard, rideBoost, currentBoard, boardState, boardRecord, hasRidden, firstRideRecord, createSkateState, skatePose } from '../engine/skateboard.js';
import { createSkateboard } from './skateboard3d.js';
import { hotbarRules, loadBar, assignSlot, slotOf, pressSlot, barView, wheelList, slotLabel } from '../engine/hotbar.js';
import { createChestView } from './chest.js';
import { createFrisbeePlay } from './frisbee.js';
import { createRpsUI } from './rps-ui.js';
import { createPetVoice } from './pet-voice.js';
import { createQuizUI } from './quiz-ui.js';
import { createCardsUI } from './cards-ui.js';
import { cardSettings, ruleFor, cardState } from '../engine/cards.js';
import { materialize, mixLevel, levelCfg, generateQuestion, questionKey } from '../engine/generate.js';
import { monsterRules, monsterSources, monsterWon, monsterCatches, streakRules, pickSubject, speciesLevelId, speciesOfLevel, monsterStreaks, buildMixedBattle, battleSkills } from '../engine/monsters.js'; // 錯題小怪（2026-12-07 模組 B）
import { createMonsterView } from './monster3d.js';
import { seaRules, speciesOf, seaPets, catchRecord, releaseRecord, seaFees, seaHungry, catchState } from '../engine/seapets.js'; // 收服小怪當海洋寵物（2026-12-09）
import { battleHead } from './monster-ui.js';
import { wrongList } from '../engine/wrongs.js';
import { skillRules, tallySkills, skillStatus, skillName, skillOf, genMayBe, skillKnow } from '../engine/skills.js';
import { buildRetryLevel } from '../engine/retry.js';
import { createRng, newSeed } from '../engine/rng.js';
import { loadBanks } from '../engine/words.js';
import { createSpeaker } from './speech.js';
import { raceSettings, rulesFor, raceId, poolState, buildPool, createDrawer, raceSummary, shouldRecord } from '../games/quiz-race/race.js';
import { createRaceUI } from '../games/quiz-race/race-ui.js';
import { siteFetch } from '../engine/pack.js'; // 發佈時合成一個檔，沒有就一個一個讀
import { economyRules, computeWallet, walletStatement, createLedger, newEntryId, previewEarn, canAfford, repeatInfo, cleanEntry, exploreStatus, raceLowAccuracy, focusSubjects, exploreOrder, battleAllKnown, isMockId, mixBands } from '../engine/economy.js';
import { localDate } from '../engine/lunar.js';
import { masteryOf, masterGoal, restKind, alreadyPerfect, everGood, masteryUps, recommend, sortTowerLevels, towerSections, needsBonus, subjectProgress } from '../engine/mastery.js';
import { createParentPin, createPendingStore } from '../engine/chinese.js';
import { ensureZhuyinFont } from './zhuyin.js';
import {
  gameWorldRules, entryStateOf, canAffordCost, unlockRecord, dailyEntryRecord,
  bigTwoResultRecord, scoreResultRecord, cardGameOpen, cloudRunOpen, cloudRunWeek, pinballOpen, pinballWeek, bigTwoWeekStatus, weekGoods, openStateOf, gameWorldRecords, gameWorldWalletAdjust, isGameWorldUnlocked,
} from '../engine/gameworld.js';
import { makeMagicPortal, buildGameWorldPark } from './gameworld-3d.js';
import { createGuardianView } from './guardians.js'; // 十二生肖守護神（2026-12-28）
import { createSkyBirds } from './sky-birds.js';
import { createSanta } from './santa.js';
import { santaRules, santaWho, santaLevels, santaExtra, giftsLeft, openGift, giftRecord as santaRecord, santaBonuses, giftSpot } from '../engine/santa.js';
import { createBigTwoUI, buildRecordsNodes, buildWeekNode } from '../games/big-two/bigtwo-ui.js';
import { createCardGameUI } from '../games/poker/kit.js';
import { createPokerRoom } from '../games/poker/room-ui.js';
import { createCloudRunUI, runRecordsNode } from '../games/cloud-run/cloudrun-ui.js'; // 雲端快跑（2026-12-28）
import { createRunScene } from '../games/cloud-run/scene.js';
import { runRecord, runRecords } from '../engine/cloudrun.js';
import { createPinballUI, pinRecordsNode } from '../games/pinball/pinball-ui.js'; // 守護神彈珠台（2026-12-28）
import { createPinScene } from '../games/pinball/scene.js';
import { pinRecord, pinRecords } from '../engine/pinball.js';
import { createRedDotsTable } from '../games/poker/reddots-ui.js';
import { createHoldemTable } from '../games/poker/holdem-ui.js';
import { createOldMaidTable } from '../games/poker/oldmaid-ui.js';
import { createBoardBook } from '../engine/board.js';
import { createBoardUI } from './board-ui.js';
import { createSecretTrigger, createMemoryStorage, createMemoryBookStorage, buildTestModeBuilds, applyTestWallet, applyTestMaterials } from '../engine/test-mode.js';
import { salonRules, currentStyle, salonState, salonRecord, sameStyle } from '../engine/salon.js';
import { createReadZoom } from './read-zoom.js'; // 放大按鈕（2026-12-28）
import { createSalonUI } from './salon-ui.js';
import { createCostumePreviewer } from './costume-preview.js';
import { costumeList, startedCostumes, ownedCostumes, wornCostume, costumeRecord } from '../engine/costume.js';

const store = {
  get(k) { try { return localStorage.getItem('elementa.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('elementa.' + k, v); } catch { /* 沒有也沒關係 */ } },
};

const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

async function getJSON(url) {
  const res = await siteFetch(url, { cache: 'no-cache' }); // 伺服器忙碌（503）時自動再試
  if (!res.ok) throw new Error(url + ' 讀不到（' + res.status + '）');
  return res.json();
}

/**
 * hooks（都可以不給）：登入／雲端進度、歐巴幣、錯題小怪模組從這裡接上，不用改這個檔案。
 *   onReady(world)：群島畫好後呼叫一次。world = { progress, text, kids, kid(), refresh(), ledger, refreshWallet(), wallet(kid) }
 *     refresh()：成績從別處合併進來後呼叫，打開中的測驗塔清單會重畫。
 *   onKidChange(kid)：切換小孩時呼叫。
 *   onResult(summary, info)：每次交卷後呼叫。summary 是 resultSummary() 的精簡紀錄，info 是 progress.record() 的回傳。
 *   settingsOf(kid)：家長在試算表「設定」填的規則（登入模組提供）；沒有就用 config 的預設。
 *     學習屋用 cards，遊戲帳篷用 gameSeconds、wrongPenalty、gamePool。
 *   搶答賽結束也會呼叫 onResult，summary.kind 是 'game'，關卡代號是 game-<島的代號>。
 *   summary.id 是這筆作答的編號，送到試算表時一起存，帳本靠它合併本機和雲端的紀錄。
 *   world.ledger.merge(kid, history)＋world.refreshWallet()：雲端回傳作答紀錄時，合併後重算歐巴幣和寶石。
 *   onBuild(kid, build)：蓋好一座橋時呼叫（存到試算表「建設」），build 的格式見 engine/build.js。
 *   world.builds.merge(kid, builds)＋world.refreshBuilds(kid)：雲端回傳建設時，合併後重畫橋、重算歐巴幣。
 *     公路兩人共有：家裡其他小孩的建設也合併進 world.builds（world.kids 是全部的小孩），再呼叫 world.refreshBuilds()。
 *   公路（世界設定第 5 步）：姐妹的群島放在 world.json 的 road.offset，蓋好公路才能走過去；
 *     在她的島上寫測驗、看學習卡、玩搶答賽都不記成績、不給歐巴幣和寶石，也不呼叫 onResult。
 */
export async function startWorld({ canvas, hudRoot, quizRoot, cardsRoot, gameRoot, configPath = 'config/', levelsPath = 'content/levels/', wordsPath = 'content/words/', hooks: rawHooks = {} }) {
  // 2026-12-03：隱藏測試模式狀態與記憶體沙盒（宣告在最前面，避免 TDZ；啟用後所有寫入皆只留在記憶體，不碰 localStorage 與雲端）
  let testMode = false;
  const testMatStart = new Map(); // 測試模式：每個小孩剛進去時有多少木材石材（當作 9999）
  let testMemStore = null;
  let testProgress = null;
  let testLedger = null;
  let testBuilds = null;
  let testPending = null;
  let testBoard = null;
  let savedKidBeforeTest = null;
  let testBarEl = null;
  const secretTrigger = createSecretTrigger();
  const store = {
    get(k) {
      if (testMode && testMemStore) return testMemStore.getItem('elementa.' + k);
      try { return localStorage.getItem('elementa.' + k); } catch { return null; }
    },
    set(k, v) {
      if (testMode && testMemStore) { testMemStore.setItem('elementa.' + k, String(v)); return; }
      try { localStorage.setItem('elementa.' + k, v); } catch { /* 沒有也沒關係 */ }
    },
  };
  const hooks = {
    ...rawHooks,
    onResult: (...a) => { if (!testMode) return rawHooks.onResult?.(...a); },
    onBuild: (...a) => { if (!testMode) return rawHooks.onBuild?.(...a); },
    onNote: (...a) => { if (!testMode) return rawHooks.onNote?.(...a); },
    onKidChange: (...a) => { if (!testMode) return rawHooks.onKidChange?.(...a); },
  };
  const proxyTo = (getTarget) => new Proxy({}, {
    get(_, prop) {
      const t = getTarget();
      const v = t[prop];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  const liveLocalStorage = {
    getItem: (k) => (testMode && testMemStore ? testMemStore.getItem(k) : (globalThis.localStorage?.getItem?.(k) ?? null)),
    setItem: (k, v) => { if (testMode && testMemStore) testMemStore.setItem(k, String(v)); else globalThis.localStorage?.setItem?.(k, v); },
    removeItem: (k) => { if (testMode && testMemStore) testMemStore.removeItem(k); else globalThis.localStorage?.removeItem?.(k); },
  };

  const [subjects, theme, world, text, quizConfig, cardsConfig, mixConfig, gameConfig, economyConfig, familyConfig, musicLoaded, calendarConfig, petsConfig, speechConfig, toysConfig, updatesConfig, gameWorldConfig, salonConfig, skillsConfig, monstersConfig, examConfig, homeConfig, weatherConfig, santaConfig] = await Promise.all([
    ...['subjects', 'theme', 'world', 'text'].map((n) => getJSON(configPath + n + '.json')),
    getJSON(configPath + 'quiz.json').catch(() => ({})), // 沒有 quiz.json 就用引擎預設
    getJSON(configPath + 'cards.json').catch(() => ({})), // 沒有 cards.json 就用引擎預設
    getJSON(configPath + 'mix.json').catch(() => ({})),
    getJSON(configPath + 'game.json').catch(() => ({})), // 沒有 game.json 就用搶答賽預設
    getJSON(configPath + 'economy.json').catch(() => ({})), // 歐巴幣、寶石、建設價格
    getJSON(configPath + 'family.json').catch(() => ({})), // 家裡有哪些小孩（還沒有關卡的也能登入）
    getJSON(configPath + 'music.json').catch(() => ({})), // 背景音樂的歌單和時鐘的時區
    getJSON(configPath + 'calendar.json').catch(() => ({})), // 左上角的日曆：國定假日、每天的名人和紀念日放哪
    getJSON(configPath + 'pets.json').catch(() => ({})), // 商店的寵物：價錢、每天的費用
    getJSON(configPath + 'speech.json').catch(() => ({})), // 英語朗讀：語言、速度
    getJSON(configPath + 'toys.json').catch(() => ({})), // 寶箱、裝備、飛盤、海邊女神
    getJSON(configPath + 'updates.json').catch(() => ({})), // 版本更新公告：跳幾天、歷史清單先列幾版
    getJSON(configPath + 'gameworld.json').catch(() => ({})), // 遊戲世界（任意門、3D 遊樂園、大老二）
    getJSON(configPath + 'salon.json').catch(() => ({})), // 商店「造型室」（臉部與服裝各 20 種）
    getJSON(configPath + 'skills.json').catch(() => ({})), // 弱點題型（2026-12-07）：題型怎麼分、學會要幾天
    getJSON(configPath + 'monsters.json').catch(() => ({})), // 錯題小怪（2026-12-07 模組 B）：幾隻、幾題、章魚的樣子
    getJSON(configPath + 'exam.json').catch(() => ({})), // 期末考倒數和範圍（2026-12-14）
    getJSON(configPath + 'home.json').catch(() => ({})), // 小木屋和房間家具（2026-12-16）
    getJSON(configPath + 'weather.json').catch(() => ({})), // 天氣和日夜（2026-12-22）
    getJSON(configPath + 'santa.json').catch(() => ({})), // 會發禮物的聖誕老人（2026-12-24）
  ]);
  const skillR = skillRules(skillsConfig);
  var examR = examRules(examConfig); // 期末考（2026-12-14，engine/exam.js）
  // 錯題重練換數字（2026-12-07）：config/quiz.json 的 retryRemake
  const retryR = quizConfig?.retryRemake || {};
  const gwConf = gameWorldRules(gameWorldConfig);
  const salonConf = salonRules(salonConfig);
  const GW = () => text.gameWorld || {};
  const SL = () => text.salon || {};
  const TM = () => text.testMode || {};
  const BD = () => text.board || {};
  // 綜合練習的題數和限時：先看 mix.json 的 byGrade（四上的英語放寬），再看 bySubject（英語 4 題 4 分…），沒有就用 presets
  const cleanPresets = (list) => (Array.isArray(list) ? list : [])
    .map((p) => ({ count: Math.round(Number(p.count)), minutes: Number(p.minutes) }))
    .filter((p) => p.count >= 1 && p.count <= 60 && p.minutes > 0);
  const basePresets = cleanPresets(mixConfig?.presets);
  const presetsFor = (subject, grade = '') => {
    const byGrade = grade ? cleanPresets(mixConfig?.byGrade?.[grade]?.[subject]) : [];
    if (byGrade.length) return byGrade;
    const own = cleanPresets(mixConfig?.bySubject?.[subject]);
    return own.length ? own : basePresets;
  };
  const speaker = createSpeaker(speechConfig || {});
  const settings = quizSettings(quizConfig);
  const cardConf = cardSettings(cardsConfig);
  const raceConf = raceSettings(gameConfig);
  const hud = createHud(hudRoot, text);
  // 左上角的日曆（傳統臺灣撕日曆）：點人名或節日跳出介紹；每天的資料讀 content/calendar/月-日.md
  const calendarRoot = hudRoot.querySelector('#calendar');
  const calendar = calendarRoot ? createCalendar(calendarRoot, hudRoot, {
    text: text.calendar || {},
    config: calendarConfig || {},
    fetchText: async (url) => { const r = await siteFetch(url, { cache: 'no-cache' }).catch(() => null); return r?.ok ? r.text() : null; },
    onDayChange: () => { refreshDiary(); showWallet(); setTimeout(checkCelebrate, 800); }, // 過了半夜：日記換一天、寵物的費用多扣一天、新的一天跳領獎
    onNews: () => openHistory(), // 日曆下面的「更新公告」
    onClaim: () => { if (!calendar.isOpen()) checkLogin(true); }, // 日曆上的「領獎勵」
    onLoginInfo: () => openLoginInfo(), // 日曆上的「看獎勵和學習進度」（2026-12-10）
  }) : { isOpen: () => false, close() {}, setDiary() {}, setLogin() {}, dialog: null, celebrate(m, done) { done?.(); }, today: () => null };
  // 版本更新公告（content/updates.md）和每日登入領獎的小視窗（world/news.js）
  const newsConf = newsRules(updatesConfig);
  const readZoom = createReadZoom({ config: quizConfig.zoom, text, store });
  const news = calendar.dialog ? createNews({ dialog: calendar.dialog, text, zoom: readZoom }) : null;
  let newsList = [];
  let newsReady = false;

  // 手機版：日曆、姐妹切換、時鐘收起來，點了才打開（world/phone.js；電腦和平板不受影響）
  createPhoneUi(hudRoot, { text: text.phone || {}, today: () => calendar.today?.(), canvas });
  const loading = hudRoot.querySelector('#loading');
  loading.textContent = text.loading;

  if (!webglOK()) { loading.textContent = text.noWebGL; return; }

  let levels = [];
  const loadErrors = [];
  const genCfg = {};
  try {
    const r = await loadLevels(levelsPath);
    loadErrors.push(...r.errors);
    // 出題模組的數字範圍：config/generators/<島的代號>.json（例如 math.json），只讀有出題關卡的科目
    const need = new Set(r.levels.filter((l) => l.meta.make).map((l) => l.meta.subject));
    await Promise.all(subjects.islands.filter((i) => need.has(i.subject)).map(async (i) => {
      genCfg[i.subject] = await getJSON(configPath + 'generators/' + i.code + '.json').catch(() => ({}));
    }));
    // 英語的教材檔（content/words/<關卡檔 bank 欄位>.md）：放進那一科的出題參數，出題和學習卡都讀它
    const fetchText = async (url) => { const res = await siteFetch(url, { cache: 'no-cache' }); if (!res.ok) throw new Error(url + ' 讀不到（' + res.status + '）'); return res.text(); };
    const b = await loadBanks(r.levels, wordsPath, fetchText);
    loadErrors.push(...b.errors);
    for (const subj of Object.keys(genCfg)) genCfg[subj] = { ...genCfg[subj], banks: b.banks };
    // 有 make 的關卡先出一份題目，題數、學習卡、搶答賽題庫才算得出來；每次開始測驗會再出新的
    for (const l of r.levels) {
      try { levels.push(materialize(l, { cfg: genCfg[l.meta.subject] })); } catch (err) { loadErrors.push({ file: l.file, message: err.message }); }
    }
  } catch (err) {
    loadErrors.push({ file: 'index.json', message: err.message });
  }
  hud.showErrors(loadErrors);

  // 等字型載好再畫島名，避免先出現系統字
  await Promise.race([
    document.fonts ? document.fonts.load('700 48px "LXGW WenKai TC"') : Promise.resolve(),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});

  const princessKey = store.get('princess') || theme.defaultPrincess;
  const princess = theme.princesses[princessKey] || Object.values(theme.princesses)[0];
  const colors = { ...theme.scene, ...princess };
  document.documentElement.style.setProperty('--main', princess.main);
  document.documentElement.style.setProperty('--soft', princess.soft);
  document.documentElement.style.setProperty('--deep', princess.deep);

  const view = createScene(canvas, theme.scene, world);
  const rig = createCameraRig(view.camera, canvas, world.camera);
  const islandsGroup = new THREE.Group();
  view.scene.add(islandsGroup);
  // 錯題小怪的 3D 八爪章魚（2026-12-07 模組 B，world/monster3d.js）；哪些要出現在下面「錯題小怪」那一段算
  const monR = monsterRules(monstersConfig);
  const stR = streakRules(monstersConfig); // 2026-12-12：連勝幾次收服、科目的機率
  const seaIslandOf = new Map(); // 剛收服的海洋寵物 key → 在哪座島收服的（顏色照那座島）
  const monSpawn = new Map(); // 小孩 → { 動物: 島代號 }（打完一場就重新抽，2026-12-12）
  const seaR = seaRules(monstersConfig); // 收服的海洋寵物（2026-12-09）：五種動物、每天的木材石材、速度
  let seaTired = false; // 木材或石材是負的：海洋寵物沒力氣（stepPets 每 2 秒更新）
  let seaTiredAt = 0;
  const monView = createMonsterView({ scene: view.scene, look: monstersConfig?.look || {} });
  const monFightCache = new Map(); // 小孩|島|題型 → 出得了 3 題嗎（出一次就記住）
  let monRefreshAt = 0; // 下一次重算島上小怪的時間（0 = 下一格馬上算）
  let pendingFlee = null; // 剛打贏的小怪：回到島上時讓牠跳回海裡
  let pendingCatch = null; // 剛打贏岸邊學會了的小怪：回到島上時問要不要收服（2026-12-09）
  let lastMonLv = null; // 最近一場挑戰（畫面檢查用 __w.debug.battle()）
  const zipGroup = new THREE.Group(); // 溜索的鋼索（兩頭的高台在島上）
  view.scene.add(zipGroup);
  const craftConf = craftRules(toysConfig?.craft);
  // 小木屋（2026-12-16，config/home.json、engine/home.js）：大小和名字跟著 home.json、text.json 的 home
  const homeR = homeRules(homeConfig);
  const homeColors = homeConfig?.colors || {};
  const styleR = styleRules(homeConfig?.styles); // 改變設計：牆壁、地板的樣式（2026-12-23）
  const homeOn = homeConfig?.open !== false; // home.json 的 open：false 時先藏起來（畫面檢查前）
  Object.assign(craftConf.types.cabin, { w: homeR.cabin.w, h: homeR.cabin.h, wood: 0, stone: 0, name: text.home?.unlocks?.cabin || craftConf.types.cabin.name, colors: homeColors.cabin || {} });
  // 商店的販賣機和飲料（2026-12-05 事件 2，engine/vending.js）：販賣機的大小、顏色在 craftConf.types.vending
  const vendConf = vendingRules(toysConfig?.vending);
  setVendingDrinks(vendConf.drinks);
  const VT = () => text.vending || {};
  const playConf = playRules(toysConfig?.play); // 三個遊樂設施怎麼玩（第 3 段）
  let layoutNow = { originals: {}, crafts: [], ziplines: [] }; // 建築擺在哪裡（engine/craft.js 的 layoutOf）
  let buriedIds = new Set(); // 被建築蓋住的樹和石頭：不長回來
  let craft = null; // 用魔杖蓋建築、調整位置（world/craft-mode.js），下面建好
  let playMode = null; // 玩盪鞦韆、溜滑梯、溜索（world/play-mode.js，第 3 段），下面建好
  let needRebuild = false; // 玩到一半雲端合併進來的建設：玩完再重畫島
  const zipInfo = new Map(); // 溜索的鋼索：橋的 key → { a, b（兩頭綁鋼索的地方）, cable }
  // 沙灘邊的海浪（一圈一圈白色浪花往外推）和小公主在沙灘上的足跡（3 秒後慢慢消失）
  const waves = createShoreWaves(view.scene, world.shore);
  const footprints = createFootprints(view.scene, world.footprints);
  var wheelTracks = createWheelTracks(view.scene, trackRules(toysConfig?.skateboard?.tracks)); // 滑板在沙灘上的輪子痕跡（2026-12-13）
  const bridgesGroup = new THREE.Group(); // 蓋好的橋、還沒蓋的虛線和浮標
  view.scene.add(bridgesGroup);
  const mistGroup = new THREE.Group(); // 還沒連上的島周圍的淡霧
  view.scene.add(mistGroup);
  // 2026-12-03：刪除連接姐妹島嶼的公路，改於數學島南岸放「魔法任意門」通往獨立 3D 遊樂園
  const visitRoot = new THREE.Group();
  visitRoot.visible = false;
  view.scene.add(visitRoot);
  const visitIslands = new THREE.Group();
  const visitBridges = new THREE.Group();
  const visitMist = new THREE.Group();
  visitRoot.add(visitIslands, visitBridges, visitMist);
  const roadGroup = new THREE.Group();
  roadGroup.visible = false;
  view.scene.add(roadGroup);
  const portalGroup = new THREE.Group(); // 數學島南岸魔法任意門
  view.scene.add(portalGroup);
  const parkGroup = new THREE.Group(); // 獨立 3D 遊戲世界遊樂園（進入時顯示）
  parkGroup.visible = false;
  view.scene.add(parkGroup);
  const skyBirds = createSkyBirds(world.skyBirds, subjects.islands); // 故事島天空海鷗與鴿子（進遊戲世界隱藏）
  view.scene.add(skyBirds.group);
  const roadRaw = world.road || {};
  const [roadOx, roadOz] = Array.isArray(roadRaw.offset) && roadRaw.offset.length === 2 ? roadRaw.offset.map(Number) : [0, 150];
  const visitDefs = subjects.islands.map((d) => ({ ...d, position: [d.position[0] + roadOx, d.position[1] + roadOz] }));

  // 小孩：config/family.json 列的，加上關卡檔裡出現的（還沒有關卡的小孩也能登入，看到建造中的島）
  const familyKids = (Array.isArray(familyConfig?.kids) ? familyConfig.kids : []).filter((k) => typeof k === 'string' && k.trim()).map((k) => k.trim());
  const kids = [...new Set([...familyKids, ...kidsIn(levels)])];
  let kid = kids.includes(store.get('kid')) ? store.get('kid') : kids[0] || null;
  const otherKid = () => kids.find((k) => k !== kid) || null;
  waves.build(subjects.islands, world.island);
  view.setIslands?.(subjects.islands.map((d) => ({ x: d.position[0], z: d.position[1], r: (world.island?.radius || 5.2) * (d.size || 1) * 1.24 })));
  let focused = null;
  let lastBuilding = null;

  // 成績：先存在這台裝置；登入模組做好後由 hooks 同步到試算表（測試模式自動切換到記憶體沙盒）
  const realProgress = createProgress(localStorageStorage('elementa.progress'));
  const progress = proxyTo(() => (testMode && testProgress ? testProgress : realProgress));
  const minutesOf = (l) => timeLimitMinutes(l, settings.minutesPerQuestion);

  // 歐巴幣和寶石：不記餘額，每次從作答紀錄照 config/economy.json 重算（engine/economy.js）
  const econ = { ...economyRules(economyConfig), currencyName: economyConfig?.currencyName || '' };
  econ.skillRules = skillR; // 每日任務要知道「現在有沒有錯題小怪可以打」（2026-12-07 模組 D）
  const realLedger = createLedger(localStorageStorage('elementa.ledger'));
  const ledger = proxyTo(() => (testMode && testLedger ? testLedger : realLedger));
  // 蓋了哪些橋：每個小孩一份（engine/build.js）；花掉的歐巴幣從餘額扣
  const realBuilds = createBuildBook(localStorageStorage('elementa.builds'));
  const builds = proxyTo(() => (testMode && testBuilds ? testBuilds : realBuilds));
  const islandOfSubject = (s) => subjects.islands.find((i) => i.subject === s)?.code || '';
  /** 試算表來的紀錄沒有科目：從關卡代號找（一般關卡、綜合練習 xxx-mix-10、搶答賽 game-<島>） */
  function islandOf(e) {
    const m = /^game-([a-z0-9-]+)$/.exec(e.level);
    if (m) return subjects.islands.some((i) => i.code === m[1]) ? m[1] : '';
    const l = levels.find((x) => x.meta.id === e.level);
    if (l) return islandOfSubject(l.meta.subject);
    const mix = /^(.*)-mix-\d+$/.exec(e.level);
    if (mix) { const s = levels.find((x) => x.meta.id.startsWith(mix[1] + '-')); if (s) return islandOfSubject(s.meta.subject); }
    return '';
  }
  // 寵物（商店）：買的價錢記在建設本；每天的飼料和清潔費照買的那一天到今天過了幾天算（engine/pets.js）
  const petConf = petRules(petsConfig);
  const calTz = typeof calendarConfig?.timeZone === 'string' && calendarConfig.timeZone ? calendarConfig.timeZone : 'Asia/Taipei';
  // 每日登入獎勵、累計登入成就：那一天有來玩記在建設本（kind login），獎勵照 config/economy.json 的 login 算（engine/login.js）
  const loginConf = loginRules(economyConfig?.login);
  const walletOf = (k) => {
    const list = builds.effective(k);
    const loginBonuses = loginSummary({ builds: list, rules: loginConf, timeZone: calTz }).bonuses;
    const gwAdj = gameWorldWalletAdjust(list, gwConf);
    const w = computeWallet({
      history: ledger.history(k),
      spends: [...list.filter((b) => !NOT_MONEY.has(b.kind)), ...gwAdj.spends, ...feeSpends({ builds: list, rules: petConf, now: Date.now(), timeZone: calTz })],
      bonuses: [...loginBonuses, ...gwAdj.bonuses, ...diveBonuses(list), ...santaBonuses(list)], // 潛水寶箱（2026-12-17）、聖誕禮物（2026-12-24）
      rules: econ,
      islandOf,
    });
    return testMode ? applyTestWallet(w, Object.keys(econ.gems || {})) : w;
  };
  /**
   * 今天有來玩（小公主走動、點島或建築）：今天還沒領每日登入獎勵，就跳領獎視窗（2026-11-30 起按「領取」才記、才給錢）。
   * 走路的時候每一格都會叫，所以 2 秒內只看一次。
   */
  let activeLook = 0;
  function markActive() {
    if (testMode || !kid || !started || loginOpen) return;
    const t = performance.now();
    if (t - activeLook < 2000) return;
    activeLook = t;
    const has = builds.built(kid);
    if (has.has(loginKey(Date.now(), calTz)) || has.has(waitKey(Date.now(), calTz))) return; // 今天領過或按過「先不領」
    checkCelebrate();
  }
  /** 今天的登入狀態：日曆那一行、領獎視窗用 */
  const loginNow = () => loginStatus({ builds: kid ? builds.effective(kid) : [], rules: loginConf, now: Date.now(), timeZone: calTz });
  /**
   * 每日登入領獎視窗：今天還沒領就跳（開場、走動、從日曆按「領獎勵」）。按「領取」記到建設本（存到試算表「建設」，類型「登入」），
   * 下方提示「每日登入第 3 天，+10 歐巴幣！」；剛好累計 50、100…天接著跳祝賀、寫日記。回傳 true 表示跳出來了。
   */
  let loginOpen = false;
  function checkLogin(force = false) {
    if (testMode) return false;
    if (loginOpen) return true;
    if (!started || !kid || paused || growing || calendar.isOpen() || hudRoot.querySelector('.intro-back') || playMode?.active()) return false;
    if (!force && hud.isOpen()) return false; // 正在測驗、看面板：等關掉以後走動再跳
    const st = loginNow();
    if (st.claimed) return false;
    if (st.waited && !force) return false; // 今天按過「先不領」：不再自己跳，從日曆的「領獎勵」領
    if (!news) { claimLogin(); return false; } // 沒有日曆的小視窗：直接記
    loginOpen = true;
    walker.stop();
    const who = kid;
    news.login(st, econ.currencyName || '歐巴幣', () => {
      loginOpen = false;
      if (who === kid) claimLogin();
      setTimeout(checkCelebrate, 400);
    }, () => {
      loginOpen = false;
      if (who === kid) skipLogin();
      setTimeout(checkCelebrate, 400);
    }, progressNow());
    return true;
  }
  /**
   * 各科學習進度（2026-12-10，每日登入視窗下面）：每一科每一關現在的熟練度（和測驗塔一樣算），
   * 按科目按鈕到那座島的測驗塔。
   */
  function progressNow() {
    if (!kid) return null;
    const byLevel = entriesByLevel();
    const now = Date.now();
    const items = kidLevels().map((l) => ({ subject: l.meta.subject, rank: mOf(l, byLevel, now).rank }));
    const p = subjectProgress(subjects.islands.map((i) => ({ code: i.code, subject: i.subject })), items);
    return { ...p, ranks: { names: MT().names || {}, icons: MT().icons || {} }, onPick: (code) => examGo(kid, () => openBuilding(code, 'tower'), true) }; // 後面還有卡片要跳就等它關掉再過去（2026-12-28）
  }
  /** 日曆按「每日登入」（2026-12-10）：今天還沒領就跳領獎視窗；領過了打開累計天數＋學習進度 */
  function openLoginInfo() {
    if (!kid || calendar.isOpen() || loginOpen) return false;
    const st = loginNow();
    if (!st.claimed) return checkLogin(true);
    if (!news) return false;
    walker.stop();
    news.loginInfo(st, econ.currencyName || '歐巴幣', progressNow());
    return true;
  }
  /** 領獎視窗按叉叉「先不領」：今天照算登入（連續不斷），錢先存著（2026-12-01） */
  function skipLogin() {
    if (!kid) return;
    const now = Date.now();
    const key = waitKey(now, calTz);
    const has = builds.built(kid);
    if (has.has(key) || has.has(loginKey(now, calTz))) return;
    const rec = waitRecord({ id: newEntryId(now), at: now, timeZone: calTz });
    if (!builds.add(kid, rec)) return;
    try { hooks.onBuild?.(kid, { ...rec }); } catch (err) { console.error(err); }
    const st = loginNow();
    hud.flash(fill((text.dailyLogin || {}).skipFlash, { p: st.claim, coin: econ.currencyName || '歐巴幣' }), 6000);
    refreshDiary();
  }
  /** 領取今天的每日登入獎勵（連同前面沒領的）：同一天只記一筆 */
  function claimLogin() {
    if (!kid) return;
    const now = Date.now();
    const got = loginNow().claim;
    const key = loginKey(now, calTz);
    if (builds.built(kid).has(key)) return;
    const rec = loginRecord({ id: newEntryId(now), at: now, timeZone: calTz });
    if (!builds.add(kid, rec)) return;
    try { hooks.onBuild?.(kid, { ...rec }); } catch (err) { console.error(err); }
    const sum = loginSummary({ builds: builds.effective(kid), rules: loginConf, timeZone: calTz });
    const today = sum.days.find((d) => d.key === key);
    showWallet();
    if (today) {
      const L = text.dailyLogin || {};
      hud.flash(fill(L.flash, { n: today.n, coins: got || today.coins, coin: econ.currencyName || '歐巴幣', next: nextReward(today.n, loginConf) }), 7000);
    }
    refreshDiary();
  }
  /**
   * 版本更新公告：有新版時，每天第一次跳一次，最多連跳 showDays 天（跳過哪幾天記在這台裝置，每個小孩分開）。
   * 回傳 true 表示跳出來了（按「確定」以後再接著跳領獎、送狗、祝賀）。
   */
  let newsOpen = false;
  function checkNews() {
    if (testMode) return false;
    if (newsOpen) return true;
    if (!news || !newsReady || !started || !kid || paused || growing || calendar.isOpen() || hudRoot.querySelector('.intro-back') || hud.isOpen() || playMode?.active()) return false;
    const today = todayKey();
    if (!today) return false;
    const r = newsToShow({ list: newsList, seen: readSeen(store.get('news.' + kid)), today, rules: newsConf });
    if (!r.show) return false;
    store.set('news.' + kid, JSON.stringify(r.seen));
    newsOpen = true;
    walker.stop();
    news.latest(r.latest, () => { newsOpen = false; setTimeout(checkCelebrate, 300); }, () => openHistory(() => { newsOpen = false; setTimeout(checkCelebrate, 300); }));
    return true;
  }
  /** 歷史更新清單（日曆的「更新公告」、公告視窗的「以前的更新」） */
  function openHistory(onDone = () => {}) {
    if (!news) return;
    news.history(newsList, (all) => historyPage(newsList, newsConf, all), onDone, { text: text.updater?.log, list: loadLog() });
  }
  // 點選上方歐巴幣數字打開收支明細視窗（2026-12-01；2026-12-03 補上木材與石材明細）
  const walletUI = calendar.dialog ? createWalletUI({
    dialog: calendar.dialog,
    text,
    econ,
    levels: () => levels,
    subjects,
    items: toysConfig?.items || [],
    materialMeta: {
      wood: { name: text.toys?.woodName || '木材', color: toysConfig?.harvest?.colors?.stump || '#9a6a3c' },
      stone: { name: text.toys?.stoneName || '石材', color: toysConfig?.harvest?.colors?.stone || '#f48fb1' },
    },
    craftNames: Object.fromEntries(Object.entries(toysConfig?.craft?.types || {}).map(([k, v]) => [k, v?.name || k])),
    drinkNames: Object.fromEntries(vendingRules(toysConfig?.vending).drinks.map((d) => [d.code, d.name])),
    timeZone: calTz,
  }) : null;
  function statementOf(k) {
    const list = builds.effective(k);
    const now = Date.now();
    const login = loginSummary({ builds: list, rules: loginConf, timeZone: calTz });
    const petByKey = new Map(ownedPets(list, petConf).map((p) => [p.key, p]));
    const fees = petFees({ builds: list, rules: petConf, now, timeZone: calTz }).pets.map((f) => {
      const p = petByKey.get(f.key);
      return { ...f, name: p?.name || '', breed: p?.breed || '' };
    });
    const gwAdj = gameWorldWalletAdjust(list, gwConf);
    const st = walletStatement({
      history: ledger.history(k),
      spends: [...list.filter((b) => !NOT_MONEY.has(b.kind)), ...gwAdj.spends],
      fees,
      login,
      extraBonuses: [...gwAdj.bonuses, ...diveBonuses(list), ...santaBonuses(list)],
      materialBuilds: list.filter((b) => b.kind === 'harvest' || b.kind === 'craft'),
      materialFees: seaFeeOf(k).pets, // 海洋寵物的飼料（2026-12-09）
      bag: k === kid ? bagOf() : null,
      rules: econ,
      islandOf,
      now,
    });
    if (testMode) st.wallet = applyTestWallet(st.wallet, Object.keys(econ.gems || {}));
    return st;
  }
  function openWalletLog() {
    if (!kid || !walletUI) return;
    const st = statementOf(kid);
    const gems = subjects.islands
      .filter((i) => econ.gems[i.code] && (levelsFor(levels, { kid, subject: i.subject }).count || st.wallet.gems[i.code]))
      .map((i) => ({ code: i.code, name: econ.gems[i.code].name, color: econ.gems[i.code].color, n: st.wallet.gems[i.code] || 0 }));
    const own = ownedItems(builds.effective(kid));
    const mats = materialsNow();
    const HC = harvestConf.colors || {};
    if (own.includes('axe') || mats.wood || st.materials?.earned?.wood || st.materials?.spent?.wood) {
      gems.push({ code: 'wood', name: TY().woodName || '木材', color: HC.stump || '#9a6a3c', n: mats.wood });
    }
    if (own.includes('shovel') || mats.stone || st.materials?.earned?.stone || st.materials?.spent?.stone) {
      gems.push({ code: 'stone', name: TY().stoneName || '石材', color: HC.stone || '#f48fb1', n: mats.stone });
    }
    walletUI.open(st, gems);
  }
  hud.onWallet(openWalletLog);
  let hungry = false; // 歐巴幣是負的：寵物肚子餓，不走動、哭哭
  function showWallet() {
    if (!kid) { hud.setWallet(null); return; }
    const w = walletOf(kid);
    // 有關卡的島、或已經有寶石的島，才顯示那一種寶石
    const shown = subjects.islands.filter((i) => econ.gems[i.code] && (levelsFor(levels, { kid, subject: i.subject }).count || w.gems[i.code]))
      .map((i) => ({ code: i.code, name: econ.gems[i.code].name, color: econ.gems[i.code].color, n: w.gems[i.code] || 0 }));
    // 木材、石材（2026-11-29）：拿到斧頭才出現木材、拿到鏟子才出現石材
    const own = ownedItems(builds.effective(kid));
    const mats = materialsNow();
    const HC = harvestConf.colors || {};
    if (own.includes('axe')) shown.push({ code: 'wood', name: TY().woodName || '', color: HC.stump || '#9a6a3c', n: mats.wood });
    if (own.includes('shovel')) shown.push({ code: 'stone', name: TY().stoneName || '', color: HC.stone || '#f48fb1', n: mats.stone });
    hud.setWallet({ coins: w.coins, gems: shown });
    const h = isHungry(w.coins);
    if (h !== hungry) { hungry = h; for (const p of petViews.values()) setPetTag(p); }
  }
  /** 記進帳本，回傳交卷畫面要顯示的「獲得 …」 */
  function earn(k, summary, kind) {
    const island = islandOfSubject(summary.subject);
    const entry = { id: summary.id, at: Date.parse(summary.at) || Date.now(), level: summary.level, island, score: summary.score, total: summary.total, kind };
    if (kind !== 'game') { entry.timeUp = !!summary.timeUp; entry.blanks = summary.blanks; entry.used = summary.used; entry.limit = summary.limit; }
    if ((kind === 'level' || kind === 'game' || kind === 'monster') && summary.skills) entry.skills = summary.skills; // 題型對錯（2026-12-07 弱點題型；搶答賽只有弱點題型）
    ledger.add(k, entry);
    const ev = walletOf(k).events.find((x) => x.id === summary.id);
    showWallet();
    if (!ev) return '';
    const T = text.economy || {};
    if (kind === 'retry') {
      if (!ev.coins) return '';
      const coinItem = fill(T.coins, { n: ev.coins, name: econ.currencyName || '歐巴幣' });
      return fill(text.quiz?.retryBonusReward || '訂正全對獎勵：獲得 {items}！', { items: coinItem });
    }
    const parts = [];
    if (ev.coins) parts.push(fill(T.coins, { n: ev.coins, name: econ.currencyName || '歐巴幣' }));
    for (const [code, n] of Object.entries(ev.gems)) parts.push(fill(T.gems, { n, name: econ.gems[code]?.name || '' }));
    // 錯太多題又沒寫完就交卷：告訴小孩下次寫完再交也有歐巴幣
    const early = kind === 'level' && !ev.coins && summary.blanks > 0 && !summary.timeUp && summary.total - summary.score >= econ.wrongRates.length;
    const hint = early ? fill(RW().earlyHint, { n: isMockId(entry.level, econ) ? econ.mockExam.done : econ.manyWrong.done, coin: coinName() }) : '';
    let line = parts.length ? fill(T.reward, { items: parts.join('、') }) : (early || ev.parts?.lowAccuracy ? '' : (T.noReward || '')); // 正確率不到一半：結束畫面另外說
    // 探險新關卡（2026-12-04）：勇敢獎、首通開荒獎、探險任務、熟練的關打折、搶答賽還沒解鎖
    const ET = XT();
    const P = ev.parts || {};
    const bits = [];
    if (P.monster) bits.push(fill(MON().rewardWin || '', { n: P.monster }));
    if (P.brave) bits.push(fill(ET.rewardBrave, { n: P.brave }));
    if (P.clear) bits.push(fill(ET.rewardClear, { n: P.clear }));
    if (P.task) bits.push(fill(ET.rewardTask, { n: P.task }));
    if (bits.length && line) line += fill(ET.rewardJoin, { items: bits.join('、') });
    const xhint = P.locked ? fill(ET.raceResultLocked, { coin: coinName() })
      : P.familiar === 'first' ? fill(ET.familiarFirst, { rate: discountName(econ.explore.familiarFirstRate), coin: coinName() })
        : P.familiar === 'floor' ? fill(ET.familiarFloor, { floor: econ.explore.familiarFloor, coin: coinName() }) : '';
    return [line, hint, xhint].filter(Boolean).join(' ');
  }

  let paused = false;
  const overlayChange = (open) => {
    paused = open; // 作答、看卡時 3D 場景不畫，平板比較省電
    if (!open) monRefreshAt = 0; // 關掉畫面：馬上重算錯題小怪（剛剛寫的關可能答對、答錯了某種題型）
    hudRoot.hidden = open;
    canvas.hidden = open;
  };
  const parentPin = createParentPin(liveLocalStorage);
  const realPending = createPendingStore(globalThis.localStorage);
  const pendingReviews = proxyTo(() => (testMode && testPending ? testPending : realPending));
  const realBoard = createBoardBook(globalThis.localStorage);
  const boardBook = proxyTo(() => (testMode && testBoard ? testBoard : realBoard));
  const boardUI = createBoardUI(hudRoot, {
    text: BD,
    book: () => boardBook,
    kid: () => kid,
    kids: () => kids,
    parentPin,
    useCloudParent: () => !!hooks.cloudEnabled?.(),
    verifyParent: (pw) => (hooks.verifyParent ? hooks.verifyParent(pw) : Promise.resolve({ ok: false, error: 'off' })),
    onOpen: () => { if (!testMode) hooks.syncNow?.(); },
    onOpenChange: (open) => { if (open) walker?.stop?.(); },
    onSubmit(note) {
      if (!boardBook.add(note)) return;
      try { hooks.onNote?.(kid, note); } catch (err) { console.error(err); }
      hud.flash(testMode ? (BD().savedTest || '💌 已貼上留言板（測試模式不會同步儲存）') : (BD().saved || '💌 留言已經貼上留言板囉！'), 3500);
    },
  });
  function openBoard() {
    if (offIsland() || paused || craft?.active() || playMode?.active()) return false;
    if (hud.isOpen()) backToAll();
    if (calendar.isOpen()) calendar.close();
    boardUI.open();
    return true;
  }
  var draftKid = ''; // 現在這份考卷存在哪個小孩底下
  function dropDraft(who) { store.set('quizLevel.' + who, ''); store.set('quizDraft.' + who, ''); }
  function readDraft(who) {
    try {
      const l = JSON.parse(store.get('quizLevel.' + who) || 'null');
      const d = JSON.parse(store.get('quizDraft.' + who) || 'null');
      return l && d && resumeDraft(d, l.level, { settings }) ? { level: l.level, back: l.back, d } : null;
    } catch { return null; }
  }
  const quiz = createQuizUI(quizRoot, {
    text,
    zoom: readZoom,
    settings,
    parentPin,
    pendingStore: pendingReviews,
    kidOf: () => kid,
    // 寫到一半的考卷（2026-12-25）：題目存一次，答案和剩下時間一直更新；在姐妹的島上、測試模式不存
    drafts: {
      level: (l, back) => { draftKid = !visitActivity && !testMode ? kid : ''; if (draftKid) store.set('quizLevel.' + draftKid, JSON.stringify({ level: l, back })); },
      state: (d) => { if (draftKid && d) store.set('quizDraft.' + draftKid, JSON.stringify(d)); },
      clear: () => { if (draftKid) dropDraft(draftKid); },
    },
    onPendingChange: () => { if (lastBuilding) openBuilding(lastBuilding.code, lastBuilding.kind, lastBuilding.visit); },
    useCloudParent: () => !!hooks.cloudEnabled?.(),
    verifyParent: (pw) => (hooks.verifyParent ? hooks.verifyParent(pw) : Promise.resolve({ ok: false, error: 'off' })),
    // 作答畫面最上面的歐巴幣規則（錯題重練、在姐妹的島上不顯示）
    ruleNote: (l) => (visitActivity ? '' : l?.meta?.mock ? mockCoinNote(l) : mixCoinNote(l) || fill(RW().quizNote, { w: econ.wrongRates.length, coin: coinName(), ...econ.manyWrong })),
    refresh: (l) => freshen(l), // 「整關再挑戰」出新題目
    remakeRetry: (l, wrong) => remakeRetry(l, wrong), // 錯題重練換數字、選項換位置（2026-12-07）
    // 「整關再挑戰」：一樣算第幾次、限時打折、一天 5 次（在姐妹的島上不算）
    already: (l) => alreadyView(l), // 「整關再挑戰」已經全對的關：先提醒（2026-12-26）
    prepare: (l) => (visitActivity ? { level: l } : prepareRun(l)),
    // 預估此刻把這關錯題全部訂正答對能拿幾枚歐巴幣（每關每天一次；姐妹島拜訪時為 0）
    retryBonus(lv) {
      if (visitActivity || !kid || !lv?.meta?.id) return 0;
      const island = islandOfSubject(lv.meta.subject);
      return previewEarn({
        history: ledger.history(kid),
        rules: econ,
        islandOf: () => island,
        entry: { level: lv.meta.id, island, score: 1, total: 1, kind: 'retry' },
      }).coins;
    },
    onOpenChange: overlayChange,
    // 有喇叭的題目（聽寫等）背景音樂先停，才聽得清楚
    onQuiet: (on) => { try { music.setQuiet(on); } catch { /* 音樂還沒準備好 */ } },
    speaker,
    onResult(result, level) {
      if (level?.meta?.battle) return monsterDone(result, level); // 錯題小怪（2026-12-07 模組 B）
      // 在姐妹的島上：不記成績、不給歐巴幣和寶石、不送到試算表
      if (visitActivity) return { rewardText: visitResultText() };
      const info = progress.record(level.meta.kid, level.meta.id, result);
      const summary = { ...resultSummary(result, level), id: newEntryId() };
      if (!result.retry) summary.skills = tallySkills(result.items, skillR); // 題型對錯（錯題重練不算）
      // 錯題本（2026-12-25）：錯的是哪一題，只送到家長的試算表，畫面上沒有
      try { summary.wrongs = wrongList(result.items, { labels: text.quiz?.wrongLog, nameOf: (q) => skillName(skillOf(q, skillR), skillR, monBanks()) }); } catch (err) { console.error(err); }
      const baseReward = earn(summary.kid, summary, result.retry ? 'retry' : 'level');
      const retryAlreadyGot = !!(result.retry && result.perfect && !baseReward && econ.retryPerfectDaily > 0 && Date.now() >= econ.retryBonusFrom);
      const rewardText = testMode ? [baseReward, TM().noRecord || '（測試模式：不記錄成績與收支）'].filter(Boolean).join(' ') : baseReward;
      try { hooks.onResult?.(summary, info); } catch (err) { console.error(err); }
      return { ...info, rewardText, retryAlreadyGot, rest: result.retry ? null : restView(level, result), mock: !result.retry && level.meta.mock ? mockReport(result.items, level.meta.mixUnits) : null };
    },
    onClose() {
      if (lastBuilding) openBuilding(lastBuilding.code, lastBuilding.kind, lastBuilding.visit);
    },
  });

  // 學習屋：開放時機照試算表「設定」（hooks.settingsOf），沒有就照 config/cards.json
  const cardsUI = cardsRoot ? createCardsUI(cardsRoot, {
    text,
    zoom: readZoom,
    settings: cardConf,
    speaker,
    onOpenChange: overlayChange,
    onClose() { if (lastBuilding) openBuilding(lastBuilding.code, lastBuilding.kind, lastBuilding.visit); },
  }) : null;
  // subject：科目；試算表沒填時照 config/cards.json 的 bySubject（英語一開始就打開）
  const cardRule = (subject = '') => {
    if (testMode) return { rule: 'always', from: 'default' };
    let sheet = null;
    try { sheet = hooks.settingsOf?.(kid) || null; } catch (err) { console.error(err); }
    return ruleFor(sheet, cardConf, subject);
  };

  // 遊戲帳篷（搶答賽）：秒數、扣秒、題目來源照試算表「設定」（hooks.settingsOf），沒有就照 config/game.json
  const raceUI = gameRoot ? createRaceUI(gameRoot, {
    text,
    settings: raceConf,
    onOpenChange: overlayChange,
    onClose() { if (lastBuilding) openBuilding(lastBuilding.code, lastBuilding.kind, lastBuilding.visit); },
    onResult: (result) => raceDone(result),
  }) : null;
  let raceMeta = null; // 正在比的這一場：哪個小孩、哪座島
  const raceRules = () => {
    let sheet = null;
    try { sheet = hooks.settingsOf?.(kid) || null; } catch (err) { console.error(err); }
    const r = rulesFor(sheet, raceConf);
    return testMode ? { ...r, pool: 'always' } : r;
  };

  // ---------- 3D 小公主（avatar/）----------
  // mode：'walk' 鏡頭跟著小公主，方向鍵／點地面走路，走到門口進建築；'map' 拉遠看全部的島，點島打開清單
  const av = world.avatar || {};
  const W = text.walk || {};
  const homeCode = subjects.islands.some((i) => i.code === av.homeIsland) ? av.homeIsland : subjects.islands[0]?.code;
  const princessModel = makePrincess(princess, av);
  view.scene.add(princessModel.group);
  const walker = createWalker({ x: 0, z: 0, heading: 0 }, { speed: av.speed, body: av.body });
  const doorDistance = world.village?.doorDistance ?? 1.6;
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  let mode = 'walk';
  let area = null; // 小公主能走的地方（世界座標）：數學島＋蓋好的橋連過去的島和橋
  let door = null; // 現在站在哪一個門口（建築或橋頭）
  const playerPoint = () => princessModel.group.position;
  /** 回到自己數學島的出生點（一開始、切換姐姐／妹妹） */
  function placeAtHome() {
    if (typeof diving === 'function' && diving()) diveMode.stop('quiet'); // 換小孩：先上岸（2026-12-17）
    area = computeArea();
    if (area) walker.place({ x: area.spawn.x, z: area.spawn.z, heading: 0 });
    princessModel.group.position.set(walker.x, area ? surfaceAt(walker, area, area.top).y : 0.9, walker.z);
    footprints.clear();
    wheelTracks?.clear();
    princessModel.group.rotation.y = walker.heading;
    for (const p of petViews.values()) { p.placed = false; p.prints.clear(); p.busy = false; }
    door = null;
    hud.setEnter(null);
    play?.reset();
  }

  // ---------- 寵物（商店買的狗狗）：在自己的島上亂跑、會過自己的橋、不走公路 ----------
  const pw = world.pets || {};
  const petViews = new Map(); // 小孩|key → { pet, model, walker, brain, prints, tag, tagText, placed }
  const petPrints = new Map(); // 種類 → 足跡（換小孩時重複用，不用一直加到場景裡）
  const ST = () => text.shop || {};
  function setPetTag(p) {
    // 剛叫完：頭上先寫叫聲（「汪汪！」），一下子再換回名字
    const sad = p.sea ? seaTired : hungry && !p.visit; // 姐妹的狗狗：不知道她的歐巴幣，一律當作吃飽；海洋寵物看木材石材
    const want = p.sayUntil > performance.now() && p.look.say ? p.look.say : sad ? ((p.sea ? MON().seaTiredBubble : ST().hungryBubble) || '') : p.pet.name;
    if (p.tagText === want) return;
    p.tagText = want;
    if (p.tag) { p.model.group.remove(p.tag); p.tagMat?.map?.dispose?.(); p.tagMat?.dispose?.(); }
    if (!want) { p.tag = null; return; }
    const tex = textTexture(want, { fg: sad ? '#2f5f8a' : (colors.label || '#4a3343'), bg: 'rgba(255,255,255,0.92)', w: 360, h: 96, size: 50, round: true, border: sad ? '#5aa9e6' : colors.main });
    const mat = new THREE.SpriteMaterial({ toneMapped: false, map: tex, depthWrite: false });
    const tag = new THREE.Sprite(mat);
    p.tagMat = mat;
    tag.scale.set(1.5, 0.4, 1);
    tag.position.set(0, 1.05 * (p.look.size || 1) * (Number(pw.scale) || 1), 0);
    tag.raycast = () => {};
    tag.renderOrder = 8;
    p.model.group.add(tag);
    p.tag = tag;
  }
  /**
   * 照這個小孩買過的寵物，加上新的、拿掉別人的（換小孩、雲端合併、剛買都會叫）。
   * 公路蓋好了：姐妹的狗狗也出現在她的島上（visit），會陪小公主玩飛盤。
   */
  function syncPets() {
    const owned = kid ? ownedPets(builds.effective(kid), petConf) : [];
    // 改了顏色（palette）就換一個新的 3D 模型，位置照舊
    const idOf = (who, p) => who + '|' + p.key + '|' + p.name + '|' + (p.palette || 0);
    const want = new Map(owned.map((p) => [idOf(kid, p), p]));
    for (const p of seaOwned()) want.set(idOf(kid, p), p); // 收服的海洋寵物（2026-12-09）
    const o = otherKid();
    if (o && roadInfo) for (const p of ownedPets(builds.effective(o), petConf)) want.set(idOf(o, p), { ...p, owner: o });
    const was = new Map(); // 主人|key → 舊的位置（換顏色時用）
    for (const [k, v] of petViews) {
      if (want.has(k)) continue;
      if (v.placed) was.set((v.pet.owner || kid) + '|' + v.pet.key, v.sea && v.sea.mode === 'swim' ? { x: v.sea.x, z: v.sea.z, heading: v.sea.heading, sea: true } : { x: v.walker.x, z: v.walker.z, heading: v.walker.heading });
      view.scene.remove(v.model.group);
      if (![...want.keys()].some((x) => x.startsWith(k.split('|').slice(0, 2).join('|') + '|'))) v.prints.clear();
      petViews.delete(k);
    }
    for (const [k, pet] of want) {
      if (petViews.has(k)) continue;
      const look = pet.look || petConf.breeds[0] || { look: 'tudog', size: 1, colors: { body: '#e0a85a', dark: '#8a5a2b', light: '#f6dfb4', eye: '#3b2a30' } };
      const model = makePet(look, Number(pw.scale) || 1);
      model.group.userData.petKey = k; // 點到寵物：從打到的那一塊往上找到這個
      view.scene.add(model.group);
      // 跑多快、占多大照品種（config/pets.json 的 speed、size；2026-11-29 家長：哈士奇 1.5 倍、拉不拉多 0.7 倍）
      const pwalker = createWalker({ x: 0, z: 0, heading: 0 }, { speed: (Number(pw.speed) || 2.6) * (look.speed || 1), body: petBody(look), reach: petReach(look), sidestep: true });
      // 停下來時的小動作（追尾巴、伸懶腰、打哈欠…，config/world.json 的 pets.tricks，2026-12-09）
      const brain = createPetBrain(pwalker, { rest: pw.rest, range: Number(pw.range) || 14, tricks: pet.sea ? null : pw.tricks || null, kind: trickKind(look) });
      const printKey = (pet.owner ? 'visit:' : '') + pet.code;
      if (!petPrints.has(printKey)) petPrints.set(printKey, createFootprints(view.scene, pw.footprints));
      const v = { id: k, pet, look, model, walker: pwalker, brain, prints: petPrints.get(printKey), tag: null, tagText: null, placed: false, sayUntil: 0, nextBark: performance.now() / 1000 + barkGap(), visit: !!pet.owner, busy: false, gather: null };
      // 海洋寵物（2026-12-09）：平常在海裡游（stepSea），鈴鐺響了才上岸
      if (pet.sea) v.sea = { mode: 'swim', x: 0, z: 0, tx: 0, tz: 0, heading: 0, wait: 0, moving: 0, t: 0, island: pet.island || '' };
      const old = was.get((pet.owner || kid) + '|' + pet.key);
      if (old && v.sea) { if (old.sea) { v.sea.x = old.x; v.sea.z = old.z; v.sea.tx = old.x; v.sea.tz = old.z; v.sea.heading = old.heading; v.placed = true; } }
      else if (old) { pwalker.place(old); v.placed = true; }
      setPetTag(v);
      petViews.set(k, v);
    }
  }
  /** 寵物占的圓半徑：world.json 的 pets.body × 品種大小 */
  const petBody = (look) => (Number(pw.body) || 0.28) * (look?.size || 1);
  // 頭到尾巴的一半：離建築、樹、石頭留這麼遠，頭才不會插進牆裡（2026-12-01 家長說寵物會穿越建築）
  const petReach = (look) => (Number(pw.reach) || 0.6) * (look?.size || 1);
  /**
   * 寵物不會穿過小公主、也不會疊在一起（2026-11-29）：小公主和別的寵物當作會動的擋路圓。
   * 小公主走過來時寵物被推開（讓路），小公主自己不會被寵物擋住。
   */
  function petAreaWith(p, pa) {
    const extra = [{ x: walker.x, z: walker.z, r: Number(av.body) || 0.35, soft: true }];
    for (const q of petViews.values()) if (q !== p && q.placed && q.model.group.visible && !q.dragon?.flight) extra.push({ x: q.walker.x, z: q.walker.z, r: petBody(q.look) * 0.8, soft: true });
    return { ...pa, obstacles: extra.concat(pa.obstacles || []) }; // 建築、樹放後面：最後才推，小公主擠過來也不會把寵物推進牆裡（2027-01-01）
  }
  /** 搖鈴後跑過來的寵物：跑到小公主旁邊、坐一下、再回去亂跑（回傳 true 表示這一格已經處理了） */
  function stepGather(p, dt, pa, hungryNow) {
    const g = p.gather;
    if (!g) return false;
    const end = () => { p.gather = null; p.walker.boost = 1; p.walker.stop(); };
    if (hungryNow || p.busy) { end(); return false; }
    if (g.parade) return stepParadePet(p, dt, pa); // 蘇打餅乾排隊（2026-12-10）
    g.t += dt;
    if (g.phase === 'run') {
      if (g.t > toyConf.bell.giveUp) { end(); return false; }
      // 小公主走開了：跟上去（在溜滑梯底下等的狗 fixed，不跟）
      if (!g.fixed && Math.hypot(walker.x - g.center.x, walker.z - g.center.z) > toyConf.bell.follow) { regather(); }
      if (!p.walker.target && g.spot && Math.hypot(g.spot.x - p.walker.x, g.spot.z - p.walker.z) > 1.2 && (g.tries || 0) < 4) {
        // 被擋住停下來了、還離很遠：再走一次
        g.tries = (g.tries || 0) + 1;
        p.walker.goTo(g.spot, area?.pets);
      }
      if (!p.walker.target) {
        // 到了（或試了幾次還是過不去）：在旁邊坐一下，面向小公主
        g.phase = 'sit';
        g.t = 0;
        p.walker.boost = 1;
      }
      p.walker.update(dt, null, pa);
      return true;
    }
    p.walker.update(dt, null, pa); // 坐著也會被推開
    const look = g.look || walker;
    p.model.group.rotation.y = Math.atan2(look.x - p.walker.x, look.z - p.walker.z);
    if (g.t > (g.stay ?? toyConf.bell.stay)) end();
    return true;
  }
  // ---------- 蘇打餅乾：寵物排成一直線跟在小公主後面走（2026-12-10；engine/parade.js）----------
  // 用鈴鐺的 gather 來做（gather.parade = true）：海洋寵物一樣先游到岸邊上岸（stepSea 的 'swim'）。
  let parade = null; // { kid, at（買的時間，也是隨機順序的種子）, trail（小公主走過的路） }
  let paradeKeys = '';
  let paradeOrderIds = [];
  /** 現在有沒有蘇打餅乾的效果（在遊戲世界、拜訪時不算） */
  function paradeNow() {
    if (!kid || offIsland() || onVisit) return null;
    const a = drinkNow();
    return a && a.drink.effect === 'parade' ? a : null;
  }
  const petBaseSpeed = (p) => (Number(pw.speed) || 2.6) * (p.look.speed || 1);
  /** 每一格（stepPets 最前面）：記小公主走過的路、排好順序、還沒排隊的寵物叫過來 */
  function stepParade() {
    const a = paradeNow();
    if (!a) {
      if (parade) {
        parade = null;
        for (const p of petViews.values()) if (p.gather?.parade) { p.gather = null; p.walker.boost = 1; p.walker.stop(); }
      }
      return;
    }
    const PR = vendConf.parade;
    const mine = [...petViews.values()].filter((p) => !p.visit && p.placed && !isDragon(p.look)); // 黑龍不排隊（2026-12-10）
    if (!parade || parade.kid !== kid || parade.at !== a.at) {
      for (const p of petViews.values()) if (p.gather?.parade) p.gather = null;
      parade = { kid, at: a.at, trail: createTrail(PR, PR.first + PR.gap * (mine.length + 2) + 6) };
      parade.trail.reset(walker.x, walker.z, walker.heading);
      paradeKeys = '';
    }
    // 小公主在玩盪鞦韆、溜滑梯、溜索：隊伍原地等，不記路（玩完跳很遠的話，路會重新開始）
    if (!playMode?.active()) parade.trail.push(walker.x, walker.z, walker.heading);
    // 隨機順序（用寵物的 key，換顏色也不變）
    const keys = mine.map((p) => p.pet.key).sort().join('|');
    if (keys !== paradeKeys) { paradeKeys = keys; paradeOrderIds = paradeOrder(keys ? keys.split('|') : [], a.at); }
    const tiredSea = seaTired;
    let slot = 0;
    for (const key of paradeOrderIds) {
      const p = mine.find((x) => x.pet.key === key);
      if (!p) continue;
      const able = !(p.sea ? tiredSea : hungry) && !p.busy; // 肚子餓、沒力氣的不排隊
      if (!able) { if (p.gather?.parade) { p.gather = null; p.walker.boost = 1; p.walker.stop(); } continue; }
      if (!p.gather?.parade) {
        if (p.brain?.trick) p.brain.cancelTrick();
        p.gather = { parade: true, phase: p.sea && p.sea.mode === 'swim' ? 'swim' : 'run', t: 0, center: { x: walker.x, z: walker.z }, spot: null };
      }
      if (p.gather.phase === 'swim') continue; // 還在海裡游過來：先不佔位置
      p.gather.slot = slot++;
    }
  }
  /** 排隊中的一隻寵物：走到小火車上自己的位置；到了就坐好，面向小公主那一邊 */
  function stepParadePet(p, dt, pa) {
    const g = p.gather;
    const PR = vendConf.parade;
    const spot = parade?.trail.behind(paradeDist(g.slot || 0, PR));
    if (!spot) { p.walker.update(dt, null, pa); return true; }
    const d = Math.hypot(spot.x - p.walker.x, spot.z - p.walker.z);
    const waiting = !!playMode?.active();
    const moved = !g.spot || Math.hypot(spot.x - g.spot.x, spot.z - g.spot.z) > PR.resit;
    // 被建築擋住、走不到自己的位置（4 秒都沒有更靠近）：先坐著等，小公主走開了再試
    if (moved) { g.best = d; g.stuckT = 0; }
    else if (d < (g.best ?? Infinity) - 0.3) { g.best = d; g.stuckT = 0; }
    else g.stuckT = (g.stuckT || 0) + dt;
    const giveUp = (g.stuckT || 0) > 4;
    if (!waiting && d > PR.sit && !giveUp) {
      if (moved || !p.walker.target) {
        p.walker.goTo(spot, area?.pets);
        g.spot = { x: spot.x, z: spot.z };
      }
      // 落後就跑快一點，跟得上小公主
      const want = (Number(av.speed) || 4.2) * PR.catchUp;
      p.walker.boost = d > 0.8 ? Math.max(1, Math.min(6, want / petBaseSpeed(p))) : 1;
      g.phase = 'run';
    } else if (p.walker.target && (waiting || d <= PR.sit || giveUp)) {
      p.walker.stop();
      p.walker.boost = 1;
    }
    p.walker.update(dt, null, pa);
    if (!p.walker.target) {
      g.phase = 'sit';
      p.model.group.rotation.y = spot.heading;
    }
    return true;
  }
  // ---------- 黑龍（2026-12-10 家長決定；engine/dragon.js）----------
  const dragonConf = petConf.dragon;
  /** 這個區域的島（圓），給黑龍找繞哪一座島、島邊在哪裡 */
  const islandCircles = (pa) => groundsOf(pa).filter((g) => g.type !== 'strip');
  function dragonState(p) {
    if (!p.dragon) p.dragon = { flight: null, ft: 0, baseY: 0, roared: false, edge: null, edgeT: 0 };
    return p.dragon;
  }
  /** 開始飛：plan 是 engine/dragon.js 的一趟飛行 */
  function dragonTakeOff(p, plan) {
    const D = dragonState(p);
    if (p.brain.trick) p.brain.cancelTrick();
    if (p.walker.target) p.walker.stop();
    D.flight = plan;
    D.ft = 0;
    D.roared = false;
    D.baseY = p.model.group.position.y;
  }
  /** 搖鈴：飛到小公主頭上繞一圈（正在飛的就不再飛一次） */
  function dragonBell(p) {
    const D = dragonState(p);
    if (D.flight || !p.placed) return false;
    dragonTakeOff(p, bellFlight(p.walker, walker, dragonConf.bell));
    return true;
  }
  /** 停下來時的動作「起飛」：在站的那座島上空繞一圈 */
  function dragonIslandFlight(p, pa) {
    const isl = dragonIslandOf(islandCircles(pa), p.walker);
    if (!isl) return false;
    dragonTakeOff(p, islandFlight(p.walker, isl, dragonConf.fly));
    return true;
  }
  /** 黑龍每一格：在飛就照飛行路線；肚子餓走到島邊趴著；不然照寵物的腦袋在島上走、做小動作 */
  function stepDragon(p, dt, pa, ph) {
    const D = dragonState(p);
    const g = p.model.group;
    if (D.flight) {
      D.ft += dt;
      const f = flightAt(D.flight, D.ft);
      if (D.flight.kind === 'bell' && !D.roared && D.ft >= D.flight.roarAt) { D.roared = true; bark(p, 1); }
      g.position.set(f.x, D.baseY + f.y, f.z);
      g.rotation.y = f.heading;
      p.model.setFlight?.(f.done ? null : f.lift);
      if (f.done) { D.flight = null; p.walker.place({ x: f.x, z: f.z, heading: f.heading }); }
      p.model.animate(dt, 0, false, null);
      return;
    }
    p.model.setFlight?.(null);
    const ea = petAreaWith(p, pa);
    let hungryPose = false;
    if (ph) {
      // 肚子餓：走到最近的島邊（最多走 20 秒），到了就趴著
      if (p.brain.trick) p.brain.cancelTrick();
      if (!D.edge) { D.edge = edgeSpot(islandCircles(pa), p.walker, dragonConf.edge); D.edgeT = 0; p.walker.goTo(D.edge, ea); }
      D.edgeT += dt;
      if (p.walker.target && D.edgeT > 20) p.walker.stop();
      p.walker.update(dt, null, ea);
      hungryPose = !p.walker.target;
    } else {
      D.edge = null;
      p.brain.update(dt, ea, false);
      if (p.brain.trick?.name === 'fly') { p.brain.cancelTrick(); if (dragonIslandFlight(p, pa)) { p.model.animate(dt, 0, false, null); return; } }
    }
    const ground = surfaceAt(p.walker, pa, area.top);
    const y = g.position.y;
    g.position.set(p.walker.x, Math.abs(y - ground.y) > 0.6 ? ground.y : y + (ground.y - y) * Math.min(1, dt * 12), p.walker.z);
    g.rotation.y = p.walker.heading;
    p.prints.step(p.walker, p.walker.heading, ground.beach && p.walker.moving > 0.2, ground.y);
    const mods = !ph && p.brain.trick ? trickMods(p.brain.trick) : null;
    p.model.animate(dt, p.walker.moving, hungryPose, mods);
  }
  /** 每一格：狗狗亂跑（肚子餓就坐著）、留腳印；正在追飛盤、咬回來的（busy）照 world/frisbee.js 給的目標走 */
  function stepPets(dt, t) {
    // 小木屋房間裡（2027-01-01）：寵物留在島上，不能進屋。房間蓋在數學島同一個位置，以前這裡照樣讓牠們走、又變成看得見，看起來像穿牆進來
    if (offIsland()) { for (const p of petViews.values()) p.model.group.visible = false; return; }
    let i = 0;
    // 海洋寵物有沒有力氣（木材石材是負的就沒力氣）：每 2 秒算一次就好
    if (performance.now() >= seaTiredAt) {
      seaTiredAt = performance.now() + 2000;
      const tired = seaTiredNow();
      if (tired !== seaTired) { seaTired = tired; for (const p of petViews.values()) if (p.sea) setPetTag(p); }
    }
    stepParade(); // 蘇打餅乾排隊（2026-12-10）
    for (const p of petViews.values()) {
      i += 1;
      const pa = p.visit ? area?.visitPets : area?.pets;
      if (!pa) { p.model.group.visible = false; continue; }
      p.model.group.visible = true;
      const ph = p.sea ? seaTired : hungry && !p.visit;
      // 海洋寵物在海裡：自己游（stepSea 回傳 true）；上岸以後照貓狗的方法走
      if (p.sea && stepSea(p, dt, pa, ph)) { petTail(p, ph); continue; }
      // 黑龍（2026-12-10）：自己走、會起飛繞島、肚子餓去島邊趴著（stepDragon）
      if (isDragon(p.look) && p.placed && !growing) { stepDragon(p, dt, pa, ph); petTail(p, ph); continue; }
      if (!p.placed) {
        // 出現在出生點旁邊（自己的狗在小公主的出生點、姐妹的狗在她的數學島），每隻錯開一點
        const a = i * 2.1;
        const sp = pa.spawn || area.spawn;
        p.walker.place({ x: sp.x + Math.cos(a) * 2.2, z: sp.z + Math.sin(a) * 2.2, heading: a });
        p.placed = true;
      }
      let gathered = false;
      // 鈴鐺叫過來、追飛盤時，小動作馬上停
      if ((p.gather || p.busy) && p.brain.trick) p.brain.cancelTrick();
      if (!growing) {
        const ea = petAreaWith(p, pa);
        gathered = stepGather(p, dt, ea, ph);
        if (!gathered) { if (p.busy || p.sea) p.walker.update(dt, null, ea); else p.brain.update(dt, ea, ph); }
      }
      const ground = surfaceAt(p.walker, pa, area.top);
      const y = p.model.group.position.y;
      p.model.group.position.set(p.walker.x, Math.abs(y - ground.y) > 0.6 ? ground.y : y + (ground.y - y) * Math.min(1, dt * 12), p.walker.z);
      const mods = !gathered && !p.busy && !ph && p.brain.trick ? trickMods(p.brain.trick) : null;
      if (!(gathered && p.gather?.phase === 'sit')) p.model.group.rotation.y = p.walker.heading + (mods?.spinY || 0);
      if (!p.sea) p.prints.step(p.walker, p.walker.heading, ground.beach && p.walker.moving > 0.2, ground.y);
      p.model.animate(dt, p.walker.moving, ph, mods);
      petTail(p, ph);
    }
    for (const f of petPrints.values()) f.update(t);
  }
  /** 每一隻寵物每一格最後：叫完換回名字、偶爾自己叫一聲（只在小公主附近、沒有打開面板、肚子不餓的時候；越遠越小聲） */
  function petTail(p, ph) {
    if (p.tagText !== null && p.sayUntil && p.sayUntil <= performance.now()) { p.sayUntil = 0; setPetTag(p); }
    const now = performance.now() / 1000;
    if (now >= p.nextBark) {
      p.nextBark = now + barkGap();
      const at = p.sea && p.sea.mode === 'swim' ? p.sea : p.walker;
      const d = Math.hypot(at.x - walker.x, at.z - walker.z);
      if (started && !ph && !p.busy && !hud.isOpen() && !paused && quizRoot.hidden !== false && d <= petSound.hear) bark(p, Math.max(0.15, 1 - d / petSound.hear));
    }
  }
  // ---------- 寵物的叫聲（world/pet-voice.js）：點寵物叫一聲，平常每 30～60 秒自己叫一聲 ----------
  const petSound = petConf.sound;
  const voice = createPetVoice({ volume: petSound.volume, muted: () => music.muted });
  const barkGap = () => petSound.every[0] + (petSound.every[1] - petSound.every[0]) * Math.random();
  /** 叫一聲：出聲、跳一下、頭上寫「汪汪！」 */
  function bark(p, level = 1) {
    const len = voice.play(p.look.voice, level);
    p.model.hop?.();
    p.sayUntil = performance.now() + Math.max(1.2, len + 0.6) * 1000;
    setPetTag(p);
    p.nextBark = performance.now() / 1000 + barkGap();
    return len;
  }
  /** 點畫面時有沒有點到寵物：回傳那一隻（petViews 的值）或 null */
  function petAt(e) {
    const groups = [...petViews.values()].filter((p) => p.model.group.visible).map((p) => p.model.group);
    if (!groups.length) return null;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, view.camera);
    for (const h of raycaster.intersectObjects(groups, true)) {
      for (let o = h.object; o; o = o.parent) if (o.userData?.petKey && petViews.has(o.userData.petKey)) return petViews.get(o.userData.petKey);
    }
    return null;
  }

  // ---------- 寶箱、裝備、飛盤（config/toys.json；world/chest.js、world/equip.js、world/frisbee.js）----------
  const toyConf = toyRules(toysConfig);
  const skR = skateRules(toysConfig?.skateboard); // 滑板（2026-12-13，engine/skateboard.js）
  const TY = () => text.toys || {};
  const itemOf = (code) => toyConf.items.find((x) => x.code === code) || null;
  const frisbeeItem = itemOf('frisbee') || { code: 'frisbee', name: '', colors: {} };
  const rpsConf = rpsRules(toysConfig?.rps); // 海邊女神猜拳換飛盤（2026-12-05）

  // ---------- 砍樹、撿粉紅石頭、木材石材、樹和石頭長回來（2026-11-29；engine/harvest.js、world/harvest.js）----------
  const harvestConf = { ...harvestRules(toysConfig?.harvest), colors: toysConfig?.harvest?.colors || {} };
  const harvestView = createHarvestView({ scene: view.scene, colors: harvestConf.colors, growSeconds: harvestConf.growSeconds });
  const toolSfx = createToolSfx({ volume: toysConfig?.harvest?.sound?.volume, muted: () => music.muted });
  const bagKey = () => 'bag.' + kid;
  const natureKey = () => 'nature.' + kid;
  const readJSON = (k) => { try { return JSON.parse(store.get(k) || 'null'); } catch { return null; } };
  /** 袋子：還沒記到建設本的木材石材（這台裝置） */
  const bagOf = () => cleanBag(readJSON(bagKey()));
  const setBag = (b) => store.set(bagKey(), JSON.stringify(b));
  /** 現在有多少木材、石材（建設本＋袋子；測試模式提供充裕測試建材） */
  const materialsNow = () => {
    const m = kid ? materialsOf(builds.effective(kid), bagOf()) : { wood: 0, stone: 0 };
    // 收服的海洋寵物每天吃的木材石材（2026-12-09）：可以扣到負的
    const f = kid ? seaFeeOf(kid) : { wood: 0, stone: 0 };
    const net = { wood: m.wood - f.wood, stone: m.stone - f.stone };
    if (!testMode || !kid) return net;
    if (!testMatStart.has(kid)) testMatStart.set(kid, net);
    return applyTestMaterials(net, testMatStart.get(kid));
  };
  // 樹和石頭的狀態（哪些砍掉了、玩了多久）：放在記憶體，每幾秒存一次
  let natureMem = null;
  let natureKid = '';
  let natureSaved = 0;
  const natureNow = () => {
    if (natureKid !== kid) { natureKid = kid; natureMem = cleanNature(readJSON(natureKey())); }
    return natureMem;
  };
  const saveNature = () => { if (!testMode && kid && natureMem && natureKid === kid) { store.set(natureKey(), JSON.stringify(natureMem)); natureSaved = Date.now(); } };
  // 「有在玩」：最近有按鍵盤、滑鼠或觸控
  let lastInput = 0;
  for (const ev of ['keydown', 'pointerdown', 'wheel', 'touchstart']) window.addEventListener(ev, () => { lastInput = Date.now(); }, { capture: true, passive: true });
  /** 袋子滿了（或放太久）就記成建設本的一筆、送到試算表；force：有就記（換分頁、關網頁） */
  function flushBag(force = false) {
    if (!kid || testMode) return false;
    const b = bagOf();
    if (!(force ? b.wood || b.stone : bagDue(b, Date.now(), harvestConf))) return false;
    const rec = harvestRecord({ id: newEntryId(), at: Date.now(), wood: b.wood, stone: b.stone });
    if (!rec || !builds.add(kid, rec)) return false;
    setBag(cleanBag(null));
    const T = TY();
    const name = [b.wood ? (T.woodName || '') + ' ' + b.wood : '', b.stone ? (T.stoneName || '') + ' ' + b.stone : ''].filter(Boolean).join('、');
    try { hooks.onBuild?.(kid, { ...rec, name }); } catch (err) { console.error(err); }
    return true;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { flushBag(true); saveNature(); } });
  window.addEventListener('pagehide', () => { flushBag(true); saveNature(); });

  let harvesting = null; // 正在砍的樹（撿的石頭）：{ id, kind, hits, t, who, x, z }
  let pendingHarvest = null; // 點樹／點石頭後正在走過去自動採集：{ id, kind, x, z, reach, who }
  /** 按「砍樹」「撿石頭」（或點擊樹／石頭走到旁邊後自動觸發）：面向它，斧頭砍三下（鏟子一下） */
  function harvestOne(id) {
    if (!kid || harvesting || onVisit || growing) return false;
    const held = heldItem();
    const t = harvestView.targets().find((x) => x.id === id);
    if (!t || harvestView.isCut(id)) return false;
    const kind = t.kind;
    if ((kind === 'tree' && held !== 'axe') || (kind === 'stone' && held !== 'shovel')) return false;
    // 溜滑板時不能砍樹、撿石頭（2026-12-13）：要先下來
    if (riding()) { pendingHarvest = null; hud.flash(TY().rideNoHarvest || '', 3500); return false; }
    // 木材、石材到上限（2026-12-10）：不砍，只跳訊息，用掉以後才能再砍
    if (!testMode && harvestFull(materialsNow(), kind, harvestConf)) { // 測試模式有 9999，不看上限，才能試砍樹
      pendingHarvest = null;
      hud.flash((kind === 'tree' ? TY().fullWood : TY().fullStone) || '', 3000);
      return false;
    }
    pendingHarvest = null;
    walker.stop();
    walker.place({ x: walker.x, z: walker.z, heading: Math.atan2(t.x - walker.x, t.z - walker.z) });
    princessModel.group.rotation.y = walker.heading;
    harvesting = { id, kind, hits: 0, t: 0, who: kid, x: t.x, z: t.z };
    door = null;
    hud.setEnter(null);
    markActive();
    lastInput = Date.now();
    return true;
  }
  function stepHarvest(dt) {
    const h = harvesting;
    if (!h) return;
    if (h.who !== kid) { harvesting = null; return; }
    h.t -= dt;
    if (h.t > 0) return;
    const need = h.kind === 'tree' ? harvestConf.hits : 1;
    if (h.hits < need) {
      h.hits += 1;
      handTools.swing(harvestConf.hitSeconds);
      harvestView.hit(h.id);
      toolSfx.play(h.kind === 'tree' ? 'chop' : 'dig', { delay: harvestConf.hitSeconds * 0.32 });
      h.t = harvestConf.hitSeconds;
      return;
    }
    harvesting = null;
    const mat = h.kind === 'tree' ? 'wood' : 'stone';
    const n = harvestConf[mat];
    setBag(addToBag(bagOf(), mat, n, Date.now()));
    natureMem = cutOne(natureNow(), h.id, h.kind, Date.now());
    saveNature();
    if (h.kind === 'tree') toolSfx.play('fell', { delay: 0.05 });
    harvestView.fell(h.id, () => {});
    harvestView.float(h.x, 3, h.z, fill(mat === 'wood' ? TY().gotWood : TY().gotStone, { n }));
    area = computeArea();
    showWallet();
    flushBag(false);
  }
  /** 每一格：有在玩就算時間，樹和石頭照 engine/harvest.js 長回來 */
  let natureTick = 0;
  function stepNature(dt, force = false) {
    if (!kid || !started) return;
    const now = Date.now();
    const active = force || (isActive({ visible: !document.hidden, now, lastInput, rules: harvestConf }) && !onVisit && !paused);
    const day = loginKey(now, calTz);
    const r = tickNature(natureNow(), { dt, active, day, rules: harvestConf, blocked: (id) => buriedIds.has(id) });
    natureMem = r.state;
    for (const g of r.grew) harvestView.grow(g.id);
    if (r.grew.length) { saveNature(); if (!growing) area = computeArea(); }
    else if (now - natureSaved > 5000) saveNature();
    natureTick += dt;
    if (natureTick > 1) { natureTick = 0; flushBag(false); }
  }
  // 寶箱（2026-11-29 起好幾個）：第 1 座橋飛盤、第 2 座斧頭、第 3 座鏟子、第 4 座魔杖（config/toys.json 的 chests）
  const chestViews = new Map();
  const chestViewOf = (code) => {
    if (!chestViews.has(code)) chestViews.set(code, createChestView({ scene: view.scene, rules: toyConf, item: itemOf(code) || frisbeeItem, code }));
    return chestViews.get(code);
  };
  for (const c of toyConf.chests) chestViewOf(c.item);
  const chestView = chestViewOf(toyConf.chest.item);
  /** 狗狗的清單（給飛盤用）：貓、肚子餓的由 avatar/frisbee-play.js 挑掉 */
  function dogList() {
    const out = [];
    for (const p of petViews.values()) {
      const pa = p.visit ? area?.visitPets : area?.pets;
      if (!pa || !p.placed || !p.model.group.visible || p.sea || p.gather?.parade || isDragon(p.look)) continue; // 海洋寵物、黑龍不玩飛盤；蘇打餅乾排隊中的不去撿（2026-12-10）
      const sz = (p.look.size || 1) * (Number(pw.scale) || 1);
      out.push({ id: p.id, view: p, walker: p.walker, group: p.model.group, area: pa, cat: p.look.look === 'cat', hungry: hungry && !p.visit, mouth: { y: 0.55 * sz, z: 0.64 * sz } });
    }
    return out;
  }
  // 海邊女神猜拳（2026-12-05）：飛盤丟向海邊 → 女神接住 → 猜拳畫面（world/rps-ui.js）→ 贏了記到建設本 → 女神把飛盤丟回來
  const rpsUI = createRpsUI({ root: hudRoot, text: TY(), rules: rpsConf });
  function openRps() {
    if (!kid || offIsland()) { play.goddessDone(); return; }
    const who = kid;
    walker.stop();
    door = null;
    hud.setEnter(null);
    markActive();
    rpsUI.open({
      challenge: challengeOf(ownedItems(builds.effective(kid)), rpsConf),
      items: toyConf.items,
      onWin: (code) => { if (who === kid) winPrize(code); },
      onClose: () => { play.goddessDone(); setTimeout(checkCelebrate, 1400); },
    });
  }
  /** 猜拳贏了：飛盤記到建設本（kind item、coins 0，會存到試算表），之後跳祝賀、寫日記 */
  function winPrize(code) {
    if (!kid || ownedItems(builds.effective(kid)).includes(code)) return false;
    const rec = itemRecord({ id: newEntryId(), at: Date.now(), code });
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name: itemOf(code)?.name || code }); } catch (err) { console.error(err); }
    showWallet();
    return true;
  }
  const play = createFrisbeePlay({
    scene: view.scene,
    rules: toyConf,
    items: toyConf.items.filter((x) => x.type === 'frisbee'),
    item: frisbeeItem,
    rps: rpsConf,
    onGoddess: () => openRps(),
    // 金飛盤高舉：鏡頭轉到小公主正前方特寫（2026-12-05）
    closeUp: (on) => {
      if (mode !== 'walk' || offIsland()) return;
      if (on) rig.follow(playerPoint, { distance: 3.4, height: 0.75, lookHeight: 1.75, yaw: () => walker.heading });
      else rig.follow(playerPoint);
    },
    text: TY(),
    princess: { walker, model: princessModel },
    area: () => area,
    dogs: dogList,
    bark: (v) => bark(v),
    flash: (t) => { if (t) hud.flash(t, 4000); },
    onChange: () => syncThrow(),
  });
  // 喝飲料、飲料效果（2026-12-05 事件 2）：world/vending-fx.js
  const vendFx = createVendingFx({
    scene: view.scene,
    root: hudRoot,
    rules: vendConf,
    goddess: toyConf.goddess,
    text: VT,
    princess: { walker, model: princessModel },
    area: () => area,
    sfx: toolSfx,
    active: () => drinkNow(),
    // 轉身面對鏡頭：鏡頭繞到小公主正前方（和金飛盤特寫一樣）
    closeUp: (on) => {
      if (mode !== 'walk') return;
      if (on) rig.follow(playerPoint, { distance: 3.6, height: 0.8, lookHeight: 1.6, yaw: () => walker.heading });
      else rig.follow(playerPoint);
    },
    flash: (t) => { if (t) hud.flash(t, 4500); },
  });
  let vendLift = 0; // 葡萄飲料：小公主這一格要漂多高
  // 平板：拿著飛盤時右下角的大 T 按鈕（按住蓄力、放開丟出去）
  const throwBtn = hudRoot.querySelector('#throw');
  if (throwBtn) {
    throwBtn.textContent = TY().throwKey || 'T';
    throwBtn.setAttribute('aria-label', TY().throwLabel || '');
    throwBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!canThrow() || !play.press()) return;
      throwBtn.classList.add('down');
      try { throwBtn.setPointerCapture(e.pointerId); } catch { /* 有些瀏覽器不支援 */ }
    });
    const up = (cancel) => { throwBtn.classList.remove('down'); play.letGo(cancel); };
    throwBtn.addEventListener('pointerup', () => up(false));
    throwBtn.addEventListener('pointercancel', () => up(true));
    throwBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** 現在能不能丟：走路模式、沒有打開面板、不是在作答、不是在蓋橋 */
  const canThrow = () => !offIsland() && mode === 'walk' && !paused && !hud.isOpen() && !growing && !calendar.isOpen() && !craft?.active() && !playMode?.active() && !rpsUI.isOpen();
  let throwShown = false;
  function syncThrow() {
    if (!throwBtn) return;
    const want = touch && play.held && (play.ready || play.charging) && canThrow();
    if (want === throwShown) return;
    throwShown = want;
    throwBtn.hidden = !want;
  }
  /** 這個小孩有沒有把裝備拿在手上（記在這台裝置，不上傳） */
  const heldKey = () => 'equip.' + kid;
  // 放家具、蓋小木屋時自己拿出魔杖，做完換回原本拿的道具（2026-12-23）；不改「拿在手上」的紀錄。開站就會問到，所以用 var
  var wandLoan = false;
  var wandTimer = 0;
  function hasWand() { return !!kid && ownedItems(builds.effective(kid)).includes('wand'); }
  function heldItem() {
    if (!kid) return '';
    if (typeof diving === 'function' && diving()) return ''; // 潛水時手上不拿東西（2026-12-17）
    if (wandLoan && hasWand()) return 'wand';
    const code = store.get(heldKey()) || '';
    return code && ownedItems(builds.effective(kid)).includes(code) ? code : '';
  }
  // 寵物鈴鐺（2026-11-29）：拿在手上按 R 搖鈴，自己的寵物跑過來
  const bellItem = itemOf('bell') || { code: 'bell', name: '', colors: {} };
  const rightHand = princessModel.parts?.handR || princessModel.parts?.armR || princessModel.group;
  const bell = createBell({ hand: rightHand, item: bellItem, rules: toyConf, volume: petSound.volume, muted: () => music.muted });
  /** 手上一次只拿一樣：飛盤、鈴鐺、斧頭、鏟子或魔杖 */
  const handTools = createHandTools({ hand: rightHand, items: toyConf.items });
  // ---------- 滑板（2026-12-13 家長 ok；規則 engine/skateboard.js、模型 world/skateboard3d.js、文件 docs/滑板.md）----------
  // 滑板踩在腳下、不佔手：踩著沒有記在建設本，只記在這台裝置（和「拿在手上」一樣）
  const skateView = createSkateboard(skR.palettes[0]);
  princessModel.group.add(skateView.group);
  const skState = createSkateState();
  let rideActive = false; // 這一格是不是真的站在滑板上（玩遊樂設施時先收起來）
  let boardSig = '';
  const rideKey = () => 'ride.' + kid;
  /** 這個小孩是不是踩著滑板（有買、記著踩上去、不在遊戲世界） */
  function riding() {
    if (!kid || offIsland() || store.get(rideKey()) !== '1') return false;
    if (typeof diving === 'function' && diving()) return false;
    return ownedItems(builds.effective(kid)).includes(skR.code);
  }
  /** 板子的顏色照造型室最後一次換的（有變化才換） */
  function syncBoardLook(force = false) {
    const list = kid ? builds.effective(kid) : [];
    const sig = kid + '|' + list.length;
    if (!force && sig === boardSig) return;
    boardSig = sig;
    skateView.setColors(skR.palettes[currentBoard(list, skR)] || skR.palettes[0]);
  }
  /** 踩上滑板：第一次溜記一筆（日記「第一次溜滑板！」） */
  function rideOn() {
    if (!kid || offIsland() || harvesting || !ownedItems(builds.effective(kid)).includes(skR.code)) return false;
    store.set(rideKey(), '1');
    syncBoardLook(true);
    const list = builds.effective(kid);
    if (!hasRidden(list)) {
      const now = Date.now();
      const rec = firstRideRecord({ id: newEntryId(now), at: now });
      if (builds.add(kid, rec)) {
        try { hooks.onBuild?.(kid, { ...rec, name: text.calendar?.skateTitle || '第一次溜滑板' }); } catch (err) { console.error(err); }
      }
    }
    const T = TY();
    const at = typeof barNow === 'function' ? slotOf(barNow(), skR.code, toyConf.items) : -1;
    const msg = touch && at >= 0 ? T.rideOnTouch : at >= 0 ? T.rideOn : T.rideOnNoKey;
    hud.flash(fill(msg, { times: skR.times, n: at >= 0 ? slotLabel(at) : '' }), 6000);
    if (typeof syncHotbar === 'function') syncHotbar(true);
    return true;
  }
  /** 下滑板（quiet：不跳訊息，例如進遊戲世界） */
  function rideOff(quiet = false) {
    if (!kid || store.get(rideKey()) !== '1') return false;
    store.set(rideKey(), '');
    if (!quiet) hud.flash(TY().rideOff || '', 2500);
    if (typeof syncHotbar === 'function') syncHotbar(true);
    return true;
  }
  const toggleRide = () => (riding() ? rideOff() : rideOn());
  // ---------- 潛水衣（2026-12-17 家長 ok；規則 engine/diving.js、畫面 world/dive-mode.js、文件 docs/潛水衣.md）----------
  const diveR = diveRules(toysConfig?.diving);
  function DV() { return text.dive || {}; }
  var seaLife = null; // eslint-disable-line no-var -- 鯨魚、海豚（2027-01-01），下面才做好
  var seaLifeErr = false; // eslint-disable-line no-var
  var diveMode = null; // eslint-disable-line no-var -- 做好以前 diving() 都是 false
  function diving() { return !!diveMode && diveMode.active(); }
  const islandCircle = (g) => { const w = walkAreaOf(g); return { type: 'circle', cx: w.cx, cz: w.cz, r: w.radius, shape: w.shape, island: w.island }; };
  /** 氧氣還剩幾秒（潛水中照畫面上的） */
  function o2Now() {
    if (!kid) return 0;
    if (diving()) return diveMode.left();
    return o2Status({ builds: builds.effective(kid), rules: diveR, now: Date.now(), timeZone: calTz }).left;
  }
  const gemCodes = () => Object.keys(econ.gems || {}).filter((k) => !k.startsWith('_'));
  /** 寫一筆建設本並存到試算表 */
  function diveSave(rec, name = '') {
    if (!kid || !rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, name ? { ...rec, name } : { ...rec }); } catch (err) { console.error(err); }
    return true;
  }
  diveMode = createDiveMode({
    scene: view.scene,
    root: hudRoot,
    rules: diveR,
    text: DV,
    walker,
    model: princessModel,
    gearColors: () => ({ ...(itemOf(DIVE_CODE)?.colors || {}), ...(kid ? suitColors(builds.effective(kid), diveR) : {}) }), // 造型室換的顏色（2026-12-17）
    goddess: toyConf.goddess,
    body: Number(av.body) || 0.35,
    lands: () => (area?.grounds || []).filter((g) => g.type === 'circle' && g.island),
    islands: () => islandsGroup.children.filter((g) => g.userData?.walk).map(islandCircle),
    o2Left: () => o2Now(),
    saveO2: (sec) => { const now = Date.now(); diveSave(o2Record({ id: newEntryId(now), at: now, sec, timeZone: calTz })); },
    openChest: () => {
      const roll = rollChest(Math.random, diveR, gemCodes());
      const now = Date.now();
      if (!diveSave(boxRecord({ id: newEntryId(now), at: now, coins: roll.coins, gems: roll.gems }), DV().diaryBox || '')) return null;
      showWallet();
      toolSfx.play('fanfare');
      const g = Object.keys(roll.gems)[0];
      const n = roll.coins || roll.gems[g] || 0;
      const what = roll.coins ? (DV().coins || econ.currencyName || '') : (econ.gems[g]?.name || g);
      const unit = (roll.coins ? DV().unitCoins : DV().unitGems) || '';
      setTimeout(checkCelebrate, diveR.chest.show * 1000 + 300); // 第一次開寶箱：寫進日記（等「你得到什麼」的卡片看完再跳）
      return { text: fill(DV().chest, { n, unit, what }), color: roll.coins ? '' : econ.gems[g]?.color || '' };
    },
    firstDive: () => {
      const list = builds.effective(kid);
      if (diveFirsts(list).dive) return;
      const now = Date.now();
      diveSave(firstDiveRecord({ id: newEntryId(now), at: now }), DV().diaryDive || '');
    },
    flash: (t, ms) => hud.flash(t, ms),
    onChange: (on) => {
      applyHeld();
      if (on) { rideOff(true); walker.stop(); door = null; hud.setEnter(null); }
      else setTimeout(checkCelebrate, 800);
      hud.setHint(hintNow()); // 潛水時寫怎麼游（2027-01-01）
      syncHotbar(true);
    },
    landY: (p) => (area ? surfaceAt(p, area, area.top).y : 0.6),
  });
  /** 站在沙灘邊（不是草地、不是橋上）才能下水 */
  function onBeach() {
    if (!area || offIsland() || onVisit) return false;
    const g = groundUnder(walker, area);
    if (!g || g.type !== 'circle') return false;
    return !!surfaceAt(walker, area, area.top).beach;
  }
  function diveIn() {
    if (diving() || !kid || offIsland() || !hasSuit(builds.effective(kid))) return false;
    if (playMode?.active() || vendFx.drinking() || harvesting || craft?.active()) return false;
    if (!onBeach()) { hud.flash(DV().needShore || '', 3500); return false; }
    if (!testMode && o2Now() > 0) { // 先練習再潛水（2027-01-01 家長）：今天通過 3 關才能下水；氧氣空了就照舊說明天再來
      const pr = practiceNow();
      if (!pr.ok) { askPractice(pr); return false; }
    }
    return diveMode.start();
  }
  /** 倒數卡、裝備：「今天通過 1／3 關，再通過 2 關就能去潛水」 */
  function practiceLine() { const pr = practiceNow(); return fill(pr.ok ? DV().practiceDone : DV().practiceLine, practiceVals(pr)); }
  const practiceNow = () => practiceToday({ history: kid ? ledger.history(kid) : [], rules: diveR, now: Date.now(), timeZone: calTz });
  const practiceVals = (pr = null) => ({ levels: diveR.practice.levels, tenth: Math.round(diveR.practice.pass * 100) / 10, done: pr?.done, left: pr?.left });
  /** 規則（領潛水衣的祝賀卡、裝備都用） */
  const diveRuleLines = () => (DV().rules || []).map((s) => fill(s, practiceVals()));
  /** 還沒通過 3 關：跳提醒，按「看看要練哪一關」打開期末考倒數卡（考完以後只寫說明） */
  function askPractice(pr) {
    walker.stop();
    const go = !examChip.hidden;
    hud.showNotice({ title: DV().practiceTitle, tag: '', body: fill(DV().practice, practiceVals(pr)), ok: go ? DV().practiceGo : DV().practiceOk, cancel: go ? DV().practiceLater : '' }, () => { if (go) examChip.click(); });
  }
  function diveUp() {
    if (!diving() || diveMode.rescuing()) return false;
    // 在海中間按「上岸」：自己游回最近的沙灘，碰到沙灘就上岸（不是瞬間移動）
    if (!diveMode.swimHome()) return false;
    hud.flash(DV().upGo || '', 3500);
    return true;
  }
  const toggleDive = () => (diving() ? diveUp() : diveIn());
  const applyHeld = () => {
    const h = heldItem();
    play.setHeld(isFrisbee(toyConf, h) ? h : ''); // 飛盤、銀飛盤、金飛盤
    bell.setHeld(h === 'bell');
    handTools.setHeld(h);
    syncPutAway();
    if (area && !growing) area = computeArea(); // 拿斧頭、鏟子：樹和石頭旁邊多了「砍樹」「撿石頭」
  };
  /** on：先拿出魔杖；false：換回原本的道具（ms 後，讓揮魔杖的動作做完） */
  function lendWand(on, ms = 0) {
    clearTimeout(wandTimer);
    if (on) { if (heldItem() !== 'wand' && hasWand()) { wandLoan = true; applyHeld(); } return; }
    if (wandLoan) wandTimer = setTimeout(() => { if (wandLoan) { wandLoan = false; applyHeld(); syncHotbar(); } }, ms);
  }
  /** 自己的寵物能不能走到小公主站的地方（拜訪對方的群島時走不到） */
  function canReach(pa) {
    const r = resolveWalk({ x: walker.x, z: walker.z }, { grounds: pa.grounds, obstacles: [] }, 0);
    return Math.hypot(r.x - walker.x, r.z - walker.z) < 0.8;
  }
  /** 搖鈴後，排好每隻要站哪裡（小公主走開了也叫這個重排） */
  function regather() {
    const list = [...petViews.values()].filter((p) => p.gather && p.gather.phase === 'run' && !p.gather.fixed && !p.gather.parade);
    const spots = gatherSpots(walker, walker.heading, list.map((p) => ({ id: p.id, body: petBody(p.look) })), toyConf);
    for (const p of list) {
      const sp = spots.get(p.id);
      p.walker.goTo(sp, area?.pets);
      p.walker.boost = toyConf.bell.hurry;
      p.gather.center = { x: walker.x, z: walker.z };
      p.gather.spot = { x: sp.x, z: sp.z };
      p.gather.tries = 0;
    }
  }
  /** R：搖鈴。肚子餓的、正在玩飛盤的不來；拜訪時自己的寵物在自己的島上，聽不到 */
  function ringBell() {
    if (canThrow() && paradeNow()) { hud.flash(VT().paradeBell || '', 4000); return true; } // 蘇打餅乾排隊中不能搖鈴（2026-12-10）
    if (!canThrow() || !bell.ring()) return false;
    markActive();
    const T = TY();
    const mine = [...petViews.values()].filter((p) => !p.visit && p.placed);
    if (!mine.length) { hud.flash(T.bellNone || '', 4000); return true; }
    // 肚子餓的狗貓、沒力氣的海洋寵物不來（2026-12-09）
    const tiredSea = seaTiredNow();
    const able = mine.filter((p) => !(p.sea ? tiredSea : hungry));
    if (!able.length) { hud.flash((hungry ? T.bellHungry : MON().seaBellTired) || '', 5000); return true; }
    const pa = area?.pets;
    if (!pa || !canReach(pa)) { hud.flash(T.bellFar || '', 5000); return true; }
    // 黑龍（2026-12-10）：不跑過來，飛到小公主頭上繞一圈、吼一聲再飛回去
    const dragons = able.filter((p) => isDragon(p.look));
    for (const p of dragons) dragonBell(p);
    const come = able.filter((p) => !p.busy && !isDragon(p.look));
    // 在海裡的海洋寵物：先游到小公主那座島的岸邊（phase 'swim'，stepSea 管），上岸以後再跑過來
    for (const p of come) p.gather = { phase: p.sea && p.sea.mode === 'swim' ? 'swim' : 'run', t: 0, center: { x: walker.x, z: walker.z } };
    // 旁邊的先排在前面，比較不會擠成一團
    regather();
    if (come.length) hud.flash(fill(T.bellCome, { n: come.length }), 4000);
    else hud.flash(fill(ST().dragonBell, { names: dragons.map((p) => p.pet.name).join('、') }), 4000);
    return true;
  }
  // ---------- 溜滑梯：狗狗跑到底下等（2026-11-29 第 3 段）----------
  /** 自己的狗（貓、肚子餓的、正在玩飛盤的不來）在 dogRange 公尺內的，跑到滑梯底下 point 旁邊等 */
  function dogsWait(point, heading) {
    if (hungry || onVisit) return [];
    const near = [...petViews.values()].filter((p) => !p.visit && p.placed && p.look.look !== 'cat' && !p.sea && !isDragon(p.look) && !p.busy && !p.gather?.fixed && !p.gather?.parade
      && Math.hypot(p.walker.x - point.x, p.walker.z - point.z) <= playConf.slide.dogRange);
    if (!near.length) return [];
    const all = [...petViews.values()].filter((p) => p.gather?.fixed).concat(near);
    const spots = gatherSpots(point, heading, all.map((p) => ({ id: p.id, body: petBody(p.look) })), toyConf);
    for (const p of near) {
      const sp = spots.get(p.id);
      p.gather = { phase: 'run', t: 0, center: { x: point.x, z: point.z }, fixed: true, look: { x: point.x, z: point.z }, stay: Infinity, spot: { x: sp.x, z: sp.z }, tries: 0 };
      p.walker.goTo(sp, area?.pets);
      p.walker.boost = toyConf.bell.hurry;
    }
    hud.flash(fill(TY().playDogs, { names: near.map((p) => p.pet.name).join('、') }), 4000);
    return near.map((p) => p.pet.name);
  }
  let landBarks = 0; // 檢查用：落地時狗叫了幾聲
  /** 小公主落地：等在底下的狗跳一跳、叫一聲 */
  function dogsLanded() {
    let i = 0;
    for (const p of petViews.values()) {
      if (!p.gather?.fixed || p.gather.phase !== 'sit') continue;
      p.model.hop?.();
      setTimeout(() => p.model.hop?.(), 450);
      const k = i++;
      setTimeout(() => { landBarks += 1; bark(p, 1); }, 150 + k * 260);
    }
  }
  /** 不玩了：再等 stay 秒就回去亂跑 */
  function dogsRelease(stay) {
    for (const p of petViews.values()) if (p.gather?.fixed) { p.gather.stay = stay; if (p.gather.phase === 'sit') p.gather.t = 0; }
  }

  // 平板：拿著鈴鐺時右下角的大 R 按鈕
  const ringBtn = hudRoot.querySelector('#ring');
  if (ringBtn) {
    ringBtn.textContent = TY().ringKey || 'R';
    ringBtn.setAttribute('aria-label', TY().ringLabel || '');
    ringBtn.addEventListener('click', (e) => { e.preventDefault(); ringBell(); });
  }
  // 手上有東西時：「收起來」按鈕（電腦也可以按 Q）
  const putBtn = hudRoot.querySelector('#putaway');
  if (putBtn) {
    putBtn.textContent = touch ? (TY().putAwayBtnTouch || TY().putAway || '') : (TY().putAwayBtn || TY().putAway || '');
    putBtn.classList.toggle('low', !touch);
    putBtn.addEventListener('click', (e) => { e.preventDefault(); if (heldItem()) putAway(); });
  }
  let putShown = false;
  let ringShown = false;
  function syncPutAway() {
    const ok = typeof canThrow === 'function' && canThrow();
    const wantPut = !!heldItem() && ok;
    if (putBtn && wantPut !== putShown) { putShown = wantPut; putBtn.hidden = !wantPut; }
    const wantRing = touch && heldItem() === 'bell' && ok;
    if (ringBtn && wantRing !== ringShown) { ringShown = wantRing; ringBtn.hidden = !wantRing; }
    if (typeof syncHotbar === 'function') syncHotbar();
  }
  const equipBtn = hudRoot.querySelector('#equip');
  const equip = createEquip({ button: equipBtn, root: hudRoot, hud, text: TY(), onOpen: () => openEquip() });
  function syncEquipButton() {
    if (!equipBtn) return;
    equipBtn.disabled = inGameWorld;
    equipBtn.setAttribute('aria-disabled', String(inGameWorld));
    if (inGameWorld) equipBtn.title = GW().equipDisabledTip || '遊戲世界內無法使用裝備喔！';
    else equipBtn.removeAttribute('title');
  }
  /** 進入遊戲世界前自動解除手中裝備（2026-12-03 家長定） */
  function unequipForGameWorld() {
    rideOff(true); // 滑板也先下來
    if (diving()) diveMode.stop('quiet'); // 潛水也先上岸
    if (!heldItem()) return;
    store.set(heldKey(), '');
    applyHeld();
    syncThrow();
    syncPutAway();
  }
  function equipNow() {
    return {
      items: toyConf.items,
      owned: kid ? ownedItems(builds.effective(kid)) : [],
      slots: toyConf.slots,
      inHand: heldItem(),
      riding: riding(),
      onRide: () => { toggleRide(); backToAll(); },
      // 潛水衣（2026-12-17）：「🤿 下水」「🏖️ 上岸」、氧氣還剩多少、規則 4 條
      dive: kid && hasSuit(builds.effective(kid)) ? { on: diving(), o2: fill(DV().o2, { time: o2Clock(o2Now()) }) + (o2Now() >= diveR.cap ? '（' + (DV().o2Full || '') + '）' : ''), go: DV().go, up: DV().up, rulesTitle: DV().rulesTitle, rules: diveRuleLines(), practice: diveR.practice.levels && !testMode ? practiceLine() : '', onDive: () => { backToAll(); toggleDive(); } } : null,
      onUse: (code) => useItem(code),
      onPutAway: () => putAway(),
      // 2026-12-15 改善方案 C：「🧭 小怪提示 開／關」，只記在這台裝置
      monTip: monsterOn() ? { on: monTipOn(), onToggle: () => { store.set(monTipKey(), monTipOn() ? 'off' : 'on'); openEquip(); } } : null,
      hot: (code) => {
        const bar = barNow();
        const at = slotOf(bar, code, toyConf.items);
        const T = TY();
        const n = at >= 0 ? slotLabel(at) : '';
        return {
          at,
          labels: bar.map((_, i) => slotLabel(i)),
          taken: bar.map((c) => !!c),
          title: at >= 0 ? fill((touch && T.hotInTouch) || T.hotIn, { n }) : ((touch && T.hotTitleTouch) || T.hotTitle),
          onSet: (i) => { saveBar(assignSlot(barNow(), i, code, toyConf.items)); openEquip(code); },
        };
      },
    };
  }
  var monArrowErr = false; // eslint-disable-line no-var
  var monArrowView = null; // eslint-disable-line no-var -- 小怪箭頭：做好以前每一格都先跳過
  var hotReady = false; // eslint-disable-line no-var -- 用 var：開站時比快捷列先被叫到也不會出錯
  // ---------- 快捷列和道具輪盤（2026-12-13 家長定；規則 engine/hotbar.js、畫面 world/hotbar-ui.js）----------
  // 排法只記在這台裝置（和「拿在手上」一樣）
  const hbRules = hotbarRules(toysConfig?.hotbar, toyConf.items);
  const hbKey = () => 'hotbar.' + kid;
  const barNow = () => loadBar(kid ? store.get(hbKey()) : null, hbRules, toyConf.items);
  function saveBar(b) { if (kid) store.set(hbKey(), JSON.stringify(b)); syncHotbar(true); }
  const ownedNow = () => (kid ? ownedItems(builds.effective(kid)) : []);
  const hotbar = createHotbar({
    root: hudRoot, text: TY(), touch,
    onSlot: (i) => pressHot(i),
    onAll: () => openWheel(true),
    onPick: (code) => { if (canThrow()) { if (code === DIVE_CODE) toggleDive(); else if (diving()) hud.flash(DV().noItem || '', 3000); else if (isBoard(toyConf.items, code)) toggleRide(); else if (heldItem() !== code) useItem(code); } syncHotbar(true); },
  });
  hotReady = true;
  // ---------- 小怪箭頭（2026-12-13 家長 ok；規則 engine/monster-arrows.js、畫面 world/monster-arrows-ui.js）----------
  const monArrowR = arrowRules(monstersConfig?.arrows);
  const monArrowV = new THREE.Vector3();
  // 2026-12-15 改善方案：圓點裡的一個字（config/monsters.json 的 species.short）、要避開的按鈕（半秒量一次）、「裝備」可以關掉
  const monShort = Object.fromEntries((monstersConfig?.species || []).map((s) => [s.code, String(s.short || '')]));
  const monTipKey = () => 'monTip.' + kid;
  const monTipOn = () => store.get(monTipKey()) !== 'off';
  const AVOID_SEL = '#calendar, header.top > *, .santa-bar > *, .where-tag, .update-btn, .dive-o2, .dive-got, .sea-watch, #enter, #throw, #ring, #putaway, .hotbar, .exam-chip';
  let monAvoid = [];
  let monAvoidAt = 0;
  function monAvoidBoxes(now) {
    if (now - monAvoidAt < 500) return monAvoid;
    monAvoidAt = now;
    const base = hudRoot.getBoundingClientRect();
    monAvoid = [];
    for (const e of hudRoot.querySelectorAll(AVOID_SEL)) {
      if (e.hidden || !e.getClientRects().length) continue;
      const b = e.getBoundingClientRect();
      if (b.width > 0 && b.height > 0) monAvoid.push({ x: b.left - base.left, y: b.top - base.top, w: b.width, h: b.height });
    }
    return monAvoid;
  }
  monArrowView = createMonsterArrows({ root: hudRoot, rules: monArrowR }); // 上面的東西都準備好了才打開（開站時就會被叫到）
  /** 每一格：走路模式、在自己的群島上才標；其他時候收起來 */
  function stepMonArrows() {
    if (!monArrowView) return;
    if (kid && canThrow() && showSeaArrow()) return;
    if (!kid || offIsland() || onVisit || !canThrow() || !monsterOn() || !monTipOn()) { monArrowView.hide(); return; }
    showArrows(monView.marks().map((mk) => ({ ...mk, short: monShort[mk.species] || '' })), MON().arrowLabel);
  }
  /** 鯨魚、海豚剛出現的那幾秒：箭頭先指牠們（2027-01-01） */
  function showSeaArrow() {
    if (seaLife?.watching()) { monArrowView.hide(); return true; } // 正在看：畫面乾淨一點
    const list = seaLife?.marks() || [];
    if (!list.length) return false;
    showArrows(list, MON().arrowLabel);
    return true;
  }
  /** 潛水時：海上寶箱的箭頭（2027-01-01 小孩要的，畫法和小怪一樣） */
  function stepChestArrows() {
    if (!monArrowView) return;
    if (canThrow() && showSeaArrow()) return;
    const list = diveMode.marks();
    if (!list.length || !canThrow()) { monArrowView.hide(); return; }
    showArrows(list.map((c) => ({ ...c, name: DV().chestName || '', short: DV().chestShort || '', color: '#ffc928' })), MON().arrowLabel);
  }
  /** marks：[{ key, name, short, color, x, y, z }]（世界座標）→ 畫面上的箭頭 */
  function showArrows(marks, label) {
    const cam = view.camera;
    cam.updateMatrixWorld();
    const w = hudRoot.clientWidth || window.innerWidth;
    const h = hudRoot.clientHeight || window.innerHeight;
    const p = playerPoint();
    const list = [];
    for (const mk of marks) {
      monArrowV.set(mk.x, mk.y, mk.z).applyMatrix4(cam.matrixWorldInverse);
      const front = monArrowV.z < 0;
      const dx = monArrowV.x;
      const dy = -monArrowV.y;
      monArrowV.set(mk.x, mk.y, mk.z).project(cam);
      list.push({ ...mk, dist: Math.hypot(mk.x - p.x, mk.z - p.z), sx: (monArrowV.x + 1) / 2 * w, sy: (1 - monArrowV.y) / 2 * h, front, dx, dy });
    }
    // 小公主周圍也要避開（頭頂到腳的方塊）
    const avoid = monAvoidBoxes(performance.now()).slice();
    monArrowV.set(p.x, p.y + 1.2, p.z).project(cam);
    const px = (monArrowV.x + 1) / 2 * w;
    const py = (1 - monArrowV.y) / 2 * h;
    if (monArrowV.z < 1 && princessModel.group.visible) avoid.push({ x: px - 60, y: py - 90, w: 120, h: 170 });
    monArrowView.show(arrowMarks(list, { w, h, hot: hudRoot.classList.contains('hot-on'), rules: monArrowR, label, avoid }));
  }
  /** 按快捷列第 i 格（鍵盤數字或點格子） */
  function pressHot(i) {
    if (!kid || !canThrow()) return false;
    const r = pressSlot(barNow()[i], { held: heldItem(), owned: ownedNow(), items: toyConf.items, riding: riding(), diving: diving() });
    const T = TY();
    if (r.act === 'dive') diveIn();
    else if (r.act === 'surface') diveUp();
    else if (r.why === 'diving') hud.flash(DV().noItem || '', 3000);
    else if (r.act === 'ride') rideOn();
    else if (r.act === 'getOff') rideOff();
    else if (r.act === 'use') useItem(r.code);
    else if (r.act === 'putAway') putAway();
    else if (r.why === 'notOwned') hud.flash(fill(T.hotbarNotOwned, { item: itemOf(barNow()[i])?.name || '' }), 3500);
    else hud.flash(T.hotbarEmpty || '', 4500);
    syncHotbar(true);
    return true;
  }
  /** 道具輪盤：tap = 平板點「全部」（點一下選）；false = 按住 E */
  function openWheel(tap) {
    if (!kid || !canThrow()) return false;
    const list = wheelList(ownedNow(), toyConf.items);
    if (!list.length) { hud.flash(TY().hotbarNoItems || '', 4500); return true; }
    walker.stop();
    hotbar.openWheel(list, toyConf.items, heldItem(), tap);
    return true;
  }
  let hotSig = '';
  /** 快捷列：走路模式、沒有打開面板時才出現；有變化才重畫 */
  function syncHotbar(force = false) {
    if (!hotReady) return; // 開站時 syncPutAway 會先叫到這裡，那時快捷列還沒做好
    const owned = ownedNow();
    const on = !!kid && !inGameWorld && owned.length > 0 && (canThrow() || roomFree()); // 房間裡也要能拿魔杖（2026-12-16）
    const bar = on ? barNow() : [];
    const held = heldItem();
    const ride = riding();
    const dv = diving();
    const sig = JSON.stringify([on, bar, held, owned, ride, dv]);
    if (!force && sig === hotSig) return;
    hotSig = sig;
    if (on) hotbar.render(barView(bar, { held, owned, items: toyConf.items, riding: ride, diving: dv }), toyConf.items);
    hotbar.show(on);
  }
  function openEquip(pick = '') {
    if (paused || growing || inGameWorld) return;
    focused = null;
    lastBuilding = null;
    walker.stop();
    door = null;
    hud.setEnter(null);
    equip.show(equipNow(), backToAll, pick);
    syncThrow();
  }
  /** 「使用」：拿在手上（手上原本的自動收起來），下方提示怎麼玩 */
  function useItem(code) {
    if (inGameWorld || !kid || !ownedItems(builds.effective(kid)).includes(code)) return false;
    if (code === DIVE_CODE) { backToAll(); toggleDive(); return true; } // 潛水衣不是拿在手上的
    if (diving()) { hud.flash(DV().noItem || '', 3000); return false; }
    wandLoan = false;
    store.set(heldKey(), code);
    applyHeld();
    backToAll();
    const it = itemOf(code);
    const T = TY();
    const tip = { bell: 'useHintBell', axe: 'useHintAxe', shovel: 'useHintShovel', wand: kid && toolsReady(ownedItems(builds.effective(kid))) ? 'useHintWandReady' : 'useHintWand' }[code] || 'useHint';
    const hint = (touch && T[tip + 'Touch']) || T[tip];
    hud.flash(fill(hint, { item: it?.name || '' }), 7000);
    syncThrow();
    return true;
  }
  /** 「收起來」：放回裝備 */
  function putAway() {
    if (!heldItem()) return false;
    if (wandLoan) { lendWand(false); return true; }
    const it = itemOf(heldItem());
    store.set(heldKey(), '');
    applyHeld();
    backToAll();
    if (it) hud.flash(fill(TY().putAwayDone, { item: it.name }), 3000);
    syncThrow();
  }
  /** 寶箱：蓋好第 n 座橋、還沒收下，就放在那座橋另一頭的島上（換小孩、雲端合併、蓋好橋都會叫） */
  function syncChest() {
    const states = kid ? chestStates(builds.effective(kid), toyConf) : [];
    for (const [code, v] of chestViews) {
      const cs = states.find((x) => x.item === code);
      const b = cs ? plan.find((x) => x.key === cs.bridge.key) : null;
      if (!b || !reach.has(b.to) || !reach.has(b.from)) { if (v.shown && !v.busy) v.place(null); continue; }
      if (!v.shown) placeChest(v, b);
    }
  }
  function placeChest(v, b) {
    const line = lineOf(b);
    const fromA = b.from === homeCode || !reach.has(b.to);
    // 不要和樹、建築疊在一起：疊到就往島裡面多走一點
    const far = fromA ? b.to : b.from;
    const g = islandsGroup.children.find((x) => x.userData.island === far);
    const obs = g ? walkAreaOf(g).obstacles : [];
    let sp = chestSpot(line, toyConf, fromA);
    const u = fromA ? line.u : { x: -line.u.x, z: -line.u.z };
    for (let k = 0; k < 6 && obs.some((o) => Math.hypot(o.x - sp.x, o.z - sp.z) < o.r + 1.1); k++) sp = { ...sp, x: sp.x + u.x, z: sp.z + u.z };
    v.place({ ...sp, y: 0.9 });
  }
  let chestOpen = false;
  /** 走到寶箱前面按「打開寶箱」（空白鍵）：箱蓋打開、飛盤飛出來，再跳「獲得飛盤！」 */
  function openChest(code = toyConf.chest.item) {
    const chestView = chestViewOf(code);
    if (chestOpen && !hudRoot.querySelector('.chest-back')) { chestOpen = false; for (const v of chestViews.values()) if (v.busy || v.shown) v.shut(); return; } // 視窗被別的東西關掉了
    if (!kid || chestOpen || !chestView.shown || chestView.busy) return;
    const it = itemOf(code);
    if (!it) return;
    chestOpen = true;
    walker.stop();
    door = null;
    hud.setEnter(null);
    markActive();
    const who = kid;
    chestView.open(() => {
      equip.showChest(it, () => { chestOpen = false; if (who === kid) takeChest(code); }, () => { chestOpen = false; chestView.shut(); });
    });
  }
  /** 收下：記到建設本（會存到試算表），寶箱縮小消失，日記寫「打開寶箱，拿到飛盤！」 */
  function takeChest(code) {
    const rec = itemRecord({ id: newEntryId(), at: Date.now(), code });
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name: itemOf(code)?.name || code }); } catch (err) { console.error(err); }
    chestViewOf(code).vanish();
    // 已經看過「獲得飛盤！」，不再跳祝賀畫面，直接寫進日記
    const set = celebrated();
    set.add(rec.key);
    store.set(celebratedKey(), JSON.stringify([...set]));
    refreshDiary(rec.key);
    hud.flash(fill(TY().taken, { item: itemOf(code)?.name || '' }), 6000);
    setTimeout(() => { if (!growing) area = computeArea(); }, 700);
    showWallet();
    setTimeout(checkCelebrate, 900); // 斧頭、鏟子、魔杖都拿到了：「你現在可以用魔杖蓋建築了！」
    return true;
  }

  // ---------- 商店（時鐘左邊）：寵物商店、道具、改變寵物造型、✨ 造型室 ----------
  const petPicture3D = createPetPreviewer(view.renderer);
  // 特殊服裝（2026-12-24，engine/costume.js）：聖誕老人的禮物開到的，穿上、脫下都不用錢
  const costumeAll = costumeList(salonConfig);
  const costumePicture = createCostumePreviewer({ renderer: view.renderer, themeColors: princess, avatarCfg: av, rules: salonConf });
  const costumesOf = (list) => (testMode ? costumeAll.map((c) => c.id) : ownedCostumes(list, kid, costumeAll)); // 測試模式每一套都有
  const costumeNow = (list) => (kid ? wornCostume(list, costumesOf(list), salonConf) : 0);
  const salonUI = createSalonUI({ root: hudRoot, renderer: view.renderer, themeColors: princess, avatarCfg: av, rules: salonConf, text, econ, costumePicture });
  function syncPrincessStyle() {
    const list = kid ? builds.effective(kid) : [];
    const cur = currentStyle(list, salonConf, av);
    princessModel.applyStyle?.(cur, salonConf, costumeAll.find((c) => c.id === costumeNow(list)) || null);
  }
  /** 穿上特殊服裝（0 是脫下）：不用歐巴幣和寶石 */
  function applyCostume(id) {
    if (!kid) return false;
    const list = builds.effective(kid);
    const it = costumeAll.find((c) => c.id === id);
    if (id === costumeNow(list) || (id && (!it || !costumesOf(list).includes(id)))) return false;
    if (!diveSave(costumeRecord({ id: newEntryId(), at: Date.now(), costume: id, existing: list }), SL().costumeSheet || '')) return false;
    syncPrincessStyle();
    hud.flash(id ? fill(SL().costumeDone, { name: it.name }) : SL().costumeOffDone || '', 5000);
    return true;
  }
  let costumeCard = null; // 特殊服裝的大卡片；要用 costumeOpen() 問，卡片被別的畫面收掉時才不會以為還開著（2026-12-26）
  const costumeOpen = () => !!costumeCard?.isConnected;
  /** 禮物開到特殊服裝：跳出大卡片，可以馬上穿上 */
  function showCostumeCard(it) {
    const T = text.santa || {};
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
    const who = kid;
    walker.stop();
    const back = el('div', 'intro-back');
    const box = el('section', 'intro costume-got');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', T.costumeTitle || '');
    const close = () => { back.remove(); costumeCard = null; setTimeout(checkCelebrate, 400); };
    const btn = (cls, txt, fn) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', fn); return b; };
    const row = el('div', 'notice-actions');
    const wear = btn('btn intro-ok', T.costumeWear || '', () => { close(); if (kid === who) applyCostume(it.id); });
    row.append(btn('btn ghost', T.costumeKeep || '', close), wear);
    const pic = el('div', 'costume-got-pic');
    pic.append(costumePicture(it, currentStyle(builds.effective(kid), salonConf, av), 190));
    box.append(el('h2', '', T.costumeTitle || ''), pic, el('p', 'costume-got-name', it.name), el('p', 'intro-lead', T.costumeBody || ''), row);
    back.append(box);
    back.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } });
    hudRoot.append(back);
    costumeCard = back;
    setTimeout(() => wear.focus({ preventScroll: true }), 50);
    toolSfx.play('fanfare');
  }
  function salonNow() {
    const list = kid ? builds.effective(kid) : [];
    const w = kid ? walletOf(kid) : { coins: 0, gems: {} };
    const st = salonState({ kid, wallet: w, builds: list, rules: salonConf });
    return {
      kid,
      wallet: w,
      currentStyle: currentStyle(list, salonConf, av),
      ...st,
      onApply: (draft) => applySalonStyle(draft),
      onSwitchShopTab: (t) => openShop(t),
      board: boardNow(),
      suit: suitNow(),
      costume: { list: testMode ? costumeAll : startedCostumes(costumeAll), owned: kid ? costumesOf(list) : [], current: costumeNow(list), onApply: (id) => applyCostume(id) },
    };
  }
  /** 造型室「🤿 潛水衣」頁（2026-12-17）：換潛水衣、氧氣筒、蛙鏡的顏色，價錢和換公主造型一樣；要先領潛水衣 */
  function suitNow() {
    if (!kid) return null;
    const list = builds.effective(kid);
    return { ...suitColorState({ kid, wallet: walletOf(kid), builds: list, salon: salonConf }), owned: hasSuit(list), pct: Math.round(diveR.share * 100), current: currentSuitColor(list, diveR), palettes: diveR.palettes, base: itemOf(DIVE_CODE)?.colors || {}, onApply: (i) => applySuitColor(i) };
  }
  function applySuitColor(i) {
    if (!kid) return false;
    const list = builds.effective(kid);
    if (i === currentSuitColor(list, diveR)) return false;
    const st = suitColorState({ kid, wallet: walletOf(kid), builds: list, salon: salonConf });
    if (st.state !== 'ready') return false;
    const rec = suitColorRecord({ id: newEntryId(), at: Date.now(), palette: i, price: st.price, rules: diveR, existing: list });
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name: SL().suitSheet || '換潛水衣顏色' }); } catch (err) { console.error(err); }
    showWallet();
    hud.flash(testMode ? (SL().suitDoneTest || '') : (SL().suitDone || ''), 5000);
    return true;
  }
  /** 造型室「🛹 滑板」頁（2026-12-13）：換板面和輪子的顏色，價錢和換公主造型一樣 */
  function boardNow() {
    const list = kid ? builds.effective(kid) : [];
    const w = kid ? walletOf(kid) : { coins: 0, gems: {} };
    const owned = !!kid && ownedItems(list).includes(skR.code);
    return { ...boardState({ kid, wallet: w, builds: list, salon: salonConf, owned }), owned, current: currentBoard(list, skR), palettes: skR.palettes, onApply: (i) => applyBoard(i) };
  }
  function applyBoard(i) {
    if (!kid) return false;
    const list = builds.effective(kid);
    if (i === currentBoard(list, skR)) return false;
    const st = boardState({ kid, wallet: walletOf(kid), builds: list, salon: salonConf, owned: ownedItems(list).includes(skR.code) });
    if (st.state !== 'ready') return false;
    const rec = boardRecord({ id: newEntryId(), at: Date.now(), palette: i, price: st.price, rules: skR, existing: list });
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name: SL().boardSheet || '換滑板顏色' }); } catch (err) { console.error(err); }
    showWallet();
    syncBoardLook(true);
    hud.flash(testMode ? (SL().boardDoneTest || '') : (SL().boardDone || ''), 5000);
    return true;
  }
  function openSalon() {
    if (paused || growing) return;
    hud.close();
    focused = null;
    lastBuilding = null;
    walker.stop();
    door = null;
    hud.setEnter(null);
    salonUI.open(salonNow, backToAll);
  }
  function applySalonStyle(draft) {
    if (!kid) return false;
    const list = builds.effective(kid);
    const cur = currentStyle(list, salonConf, av);
    if (sameStyle(draft, cur, salonConf)) return false;
    const w = walletOf(kid);
    const st = salonState({ kid, wallet: w, builds: list, rules: salonConf });
    if (st.state !== 'ready') return false;
    const rec = salonRecord({ id: newEntryId(), at: Date.now(), style: draft, price: st.price, rules: salonConf, existing: list });
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name: SL().sheetName || '造型室換新造型' }); } catch (err) { console.error(err); }
    showWallet();
    syncPrincessStyle();
    hud.flash(testMode ? (SL().doneTest || '✨ 換好新造型囉！（測試模式不會儲存紀錄）') : (SL().done || '✨ 換好新造型囉！小公主變得超好看！'), 5000);
    return true;
  }
  const shop = createShop({ button: hudRoot.querySelector('#shop'), root: hudRoot, hud, text: ST(), onOpen: () => openShop(), itemPicture, petPicture: petPicture3D });
  function shopNow() {
    const w = kid ? walletOf(kid) : { coins: 0 };
    const owned = kid ? ownedPets(builds.effective(kid), petConf) : [];
    const list = kid ? builds.effective(kid) : [];
    const max = petMax(list, petConf);
    const gemInfo = (k) => econ.gems[k] || { name: k, color: '#7fd4f5' };
    return {
      kid,
      coins: w.coins,
      gems: w.gems || {},
      coin: econ.currencyName || '歐巴幣',
      breeds: petConf.breeds,
      owned,
      nameMax: petConf.nameMax,
      maxOwned: max,
      hungry,
      totalFee: owned.reduce((n, p) => n + p.fee, 0),
      fee: (b) => breedFee(b, petConf),
      shopState: (b) => shopState(b, { kid, coins: w.coins, gems: w.gems || {}, owned, max }),
      // 黑龍（2026-12-10）：價錢後面加寶石「＋200 黃金＋200 鑽石」、還差多少
      gemsText: (b) => Object.entries(b.gems || {}).map(([k, n]) => fill(ST().gemsPlus, { n, gem: gemInfo(k).name })).join(''),
      shortText: (st) => [st.short ? st.short + ' ' + (econ.currencyName || '歐巴幣') : '', ...Object.entries(st.shortGems || {}).map(([k, n]) => n + ' ' + gemInfo(k).name)].filter(Boolean).join('、'),
      onBuy: (b, name) => buyPet(b.code, name),
      // 增加寵物額度：買滿了才出現
      slot: slotState({ kid, coins: w.coins, builds: list, rules: petConf }),
      onBuySlot: () => buySlot(),
      // 道具（商店賣的裝備）
      items: shopItems(toyConf).map((it) => ({ item: it, ...itemShopState(it, { kid, coins: w.coins, builds: list }) })),
      onBuyItem: (code) => buyItem(code),
      // 販賣機（2026-12-05）：100 歐巴幣＋100 黃金，買了馬上放到島上
      vending: vendingShopNow(w, list),
      onBuyVending: () => buyVending(),
      // 改變寵物顏色
      recolor: {
        price: Object.entries(petConf.recolor.gems).map(([k, n]) => ({ code: k, n, name: gemInfo(k).name, color: gemInfo(k).color })),
        ...recolorState({ kid, gems: w.gems, rules: petConf }),
        palettes: (pet) => paletteSet(pet.look, petConf),
        preview: (pet, n) => recolored(pet.base || petConf.breeds.find((b) => b.code === pet.code) || pet.look, n, petConf),
      },
      onRecolor: (pet, n) => recolorPet(pet.key, n),
      // 收服的海洋寵物也可以換顏色、放回大海（2026-12-09）
      looksOwned: kid ? [...owned, ...seaOwned()] : [],
      onRelease: (pet) => releaseSea(pet.key),
      // 造型室（臉部與服裝各 20 種）
      onOpenSalon: () => openSalon(),
    };
  }
  function openShop(tab = 'pets', pick = '') {
    if (paused || growing) return;
    focused = null;
    lastBuilding = null;
    walker.stop();
    door = null;
    hud.setEnter(null);
    shop.show(shopNow(), backToAll, tab, pick);
  }
  /** 增加寵物額度：寵物買滿了才能買，第 n 個 = 500 × n 歐巴幣，買了多養一隻 */
  function buySlot() {
    if (!kid) return false;
    const list = builds.effective(kid);
    const s = slotState({ kid, coins: walletOf(kid).coins, builds: list, rules: petConf });
    if (!s.show || s.state !== 'ready') { openShop(); return false; }
    const rec = slotRecord({ id: newEntryId(), at: Date.now(), builds: list, rules: petConf });
    if (!builds.add(kid, rec)) { openShop(); return false; }
    try { hooks.onBuild?.(kid, { ...rec, name: fill(ST().slotSheet, { n: petMax(builds.effective(kid), petConf) }) }); } catch (err) { console.error(err); }
    showWallet();
    openShop();
    hud.flash(fill(ST().slotDone, { max: petMax(builds.effective(kid), petConf) }), 5000);
    return true;
  }
  /** 買道具（寵物鈴鐺）：記到建設本（kind item，coins 是價錢），放進裝備 */
  function buyItem(code) {
    const it = shopItems(toyConf).find((x) => x.code === code);
    if (!kid || !it) return false;
    const list = builds.effective(kid);
    if (itemShopState(it, { kid, coins: walletOf(kid).coins, builds: list }).state !== 'ready') { openShop('items'); return false; }
    const rec = itemRecord({ id: newEntryId(), at: Date.now(), code, coins: it.price });
    if (!rec || !builds.add(kid, rec)) { openShop('items'); return false; }
    try { hooks.onBuild?.(kid, { ...rec, name: it.name }); } catch (err) { console.error(err); }
    showWallet();
    openShop('items');
    hud.flash(fill(ST().itemDone, { item: it.name }), 6000);
    return true;
  }
  // ---------- 販賣機和飲料（2026-12-05 事件 2；engine/vending.js、world/vending-fx.js、world/vending-ui.js）----------
  const vendGemName = (k) => econ.gems[k]?.name || k;
  const vendPrice = (coins, gems) => [coins ? coins + ' ' + (econ.currencyName || '歐巴幣') : '', ...Object.entries(gems || {}).map(([k, n]) => n + ' ' + vendGemName(k))].filter(Boolean).join('＋');
  function vendingShopNow(w, list) {
    const st = vendingShopState({ kid, wallet: w, builds: list, rules: vendConf });
    const placed = layoutNow.crafts.find((c) => c.type === 'vending');
    return {
      ...st,
      text: VT(),
      price: vendPrice(vendConf.price.coins, vendConf.price.gems),
      shortText: vendPrice(st.coins, st.gems).replace(/＋/g, '、'),
      island: placed ? islandNames[placed.island] || '' : '',
      colors: craftConf.types.vending?.colors || {},
      drinks: vendConf.drinks,
    };
  }
  /** 商店按「買販賣機」：先放（和魔杖蓋建築一樣），按「放在這裡」才真的買（取消就不扣錢） */
  function buyVending() {
    if (!kid || onVisit || offIsland()) return false;
    const list = builds.effective(kid);
    if (vendingShopState({ kid, wallet: walletOf(kid), builds: list, rules: vendConf }).state !== 'ready') { openShop('items'); return false; }
    if (!craft?.startPlace('vending', {
      here: (touch && VT().placeHereTouch) || VT().placeHere,
      hint: (touch && VT().placeHintTouch) || VT().placeHint,
      ok: VT().placeOk,
      noIsland: VT().shopNeedIsland,
      onCancel: () => hud.flash(VT().placeCancel || '', 4000),
    })) { openShop('items'); return false; }
    return true;
  }
  /** 按「放在這裡」：記兩筆（買販賣機、放在哪裡），重畫島 */
  function placeVending({ island, ci, cj, r }) {
    if (!kid || onVisit) return false;
    const list = builds.effective(kid);
    if (vendingShopState({ kid, wallet: walletOf(kid), builds: list, rules: vendConf }).state !== 'ready') { openShop('items'); return false; }
    const now = Date.now();
    const rec = vendingRecord({ id: newEntryId(now), at: now, rules: vendConf });
    const pl = placeRecord({ id: newEntryId(now + 1), at: now + 1, target: vendingTarget(island), ci, cj, r, seq: seqOf(now + 1) });
    if (!pl || !builds.add(kid, rec)) return false;
    const name = fill(VT().sheetVending, { island: islandNames[island] || '' });
    try { hooks.onBuild?.(kid, { ...rec, name }); } catch (err) { console.error(err); }
    if (builds.add(kid, pl)) { try { hooks.onBuild?.(kid, { ...pl, name }); } catch (err) { console.error(err); } }
    markActive();
    refreshOwn();
    vendCache = null;
    hud.flash(VT().bought || '', 6000);
    return true;
  }
  // 現在的飲料效果：每秒重算一次（建設本變了也重算）
  let vendCache = null;
  function drinkNow() {
    const now = Date.now();
    if (!kid) return null;
    if (!vendCache || vendCache.kid !== kid || now - vendCache.at > 1000) vendCache = { kid, at: now, list: builds.effective(kid) };
    return activeDrink(vendCache.list, now, vendConf);
  }
  const blurbOf = (d) => fill(d.effect === 'fast' ? VT().blurbFast : d.effect === 'float' ? VT().blurbFloat : d.effect === 'parade' ? VT().blurbParade : VT().blurbWings, { times: d.times });
  const effectOf = (d) => fill(d.effect === 'fast' ? VT().effectFast : d.effect === 'float' ? VT().effectFloat : d.effect === 'parade' ? VT().effectParade : VT().effectWings, { times: d.times });
  /** 走到販賣機前按「買飲料」：三種口味的面板 */
  function openVending() {
    if (!kid || paused) return false;
    walker.stop();
    door = null;
    hud.setEnter(null);
    markActive();
    const list = builds.effective(kid);
    const st = drinkState({ kid, coins: walletOf(kid).coins, builds: list, now: Date.now(), rules: vendConf });
    hud.showPanel(drinkPanel({ rules: vendConf, coin: econ.currencyName || '歐巴幣', coins: walletOf(kid).coins, state: st, colors: craftConf.types.vending?.colors || {}, blurb: blurbOf, formatLeft, sure: ST().sure }, VT(), (code) => buyDrink(code)), backToAll);
    hudRoot.querySelector('#panel .vend-buy:not(:disabled)')?.focus();
    return true;
  }
  /** 買一瓶：記到建設本（30 歐巴幣），關掉面板，小公主轉身喝掉（喇叭＋煙火），效果開始 20 分鐘 */
  function buyDrink(code) {
    if (!kid || vendFx.drinking()) return false;
    const list = builds.effective(kid);
    const now = Date.now();
    const st = drinkState({ kid, coins: walletOf(kid).coins, builds: list, now, rules: vendConf });
    const d = vendConf.drinks.find((x) => x.code === code);
    if (!d || st.state !== 'ready') { openVending(); return false; }
    const rec = drinkRecord({ id: newEntryId(now), at: now, code, rules: vendConf });
    if (!rec || !builds.add(kid, rec)) { openVending(); return false; }
    try { hooks.onBuild?.(kid, { ...rec, name: fill(VT().sheetDrink, { name: d.name }) }); } catch (err) { console.error(err); }
    vendCache = null;
    backToAll();
    showWallet();
    const who = kid;
    vendFx.drink(d, () => { if (who === kid) hud.flash(fill(VT().drank, { icon: d.icon, name: d.name, effect: effectOf(d), min: vendConf.minutes }), 6000); });
    return true;
  }

  /** 改變寵物顏色：花寶石（10 鑽石），換成第 n 組（0 是原本的），3D 模型換掉、位置照舊 */
  function recolorPet(key, n) {
    if (!kid) return false;
    const pet = [...ownedPets(builds.effective(kid), petConf), ...seaOwned()].find((p) => p.key === key);
    if (!pet || pet.palette === n) { openShop('looks', key); return false; }
    if (recolorState({ kid, gems: walletOf(kid).gems, rules: petConf }).state !== 'ready') { openShop('looks', key); return false; }
    const rec = lookRecord({ id: newEntryId(), at: Date.now(), pet, palette: n, rules: petConf });
    if (!rec || !builds.add(kid, rec)) { openShop('looks', key); return false; }
    const colorName = n > 0 ? paletteSet(pet.look, petConf)[n - 1]?.name || '' : (ST().paletteOriginal || '');
    try { hooks.onBuild?.(kid, { ...rec, name: pet.name + '：' + colorName }); } catch (err) { console.error(err); }
    showWallet();
    syncPets();
    openShop('looks', key);
    hud.flash(fill(ST().recolorDone, { name: pet.name, color: colorName }), 5000);
    return true;
  }
  /** 真的買下去：記到建設本（會存到試算表），狗狗出現在小公主旁邊，跳「恭喜有了新朋友！」 */
  function buyPet(code, name) {
    const b = petConf.breeds.find((x) => x.code === code);
    if (!kid || !b) return false;
    if (shopState(b, { kid, coins: walletOf(kid).coins, gems: walletOf(kid).gems || {}, owned: ownedPets(builds.effective(kid), petConf), max: petMax(builds.effective(kid), petConf) }).state !== 'ready') { openShop(); return false; }
    const rec = petRecord({ id: newEntryId(), at: Date.now(), breed: b, name, rules: petConf, builds: builds.effective(kid) });
    if (!rec || !builds.add(kid, rec)) { openShop(); return false; }
    try { hooks.onBuild?.(kid, { ...rec }); } catch (err) { console.error(err); }
    showWallet();
    hud.close();
    syncPets();
    const v = petViews.get(kid + '|' + rec.key + '|' + rec.name + '|0');
    if (v) { v.walker.place({ x: walker.x + 1.2, z: walker.z + 0.6, heading: walker.heading }); v.placed = true; }
    hud.flash(fill(ST().done, { name: rec.name }), 5000);
    setTimeout(checkCelebrate, 400);
    return true;
  }
  // ---------- 送的寵物（config/pets.json 的 gift）：跳視窗，按「領取」、取好名字才拿到；關掉的話這次不再問，下次刷新或登入再問 ----------
  const giftLater = new Set(); // 這次打開網站按過「等一下再領」的小孩
  let giftOpen = false;
  /** 有沒有要送的寵物還沒領：有就跳視窗，回傳 true（祝賀畫面等它關掉再跳） */
  function checkGift() {
    if (testMode) return false;
    if (giftOpen) return true;
    if (!started || !kid || paused || growing || giftLater.has(kid) || calendar.isOpen() || hudRoot.querySelector('.intro-back')) return false;
    const b = pendingGift(builds.effective(kid), petConf);
    if (!b) return false;
    giftOpen = true;
    walker.stop();
    const who = kid;
    shop.showGift({ breed: b, coin: econ.currencyName || '歐巴幣', fee: dailyFee(b.price, petConf), nameMax: petConf.nameMax, maxOwned: petConf.maxOwned },
      (name) => { giftOpen = false; if (who === kid) claimGift(name); },
      () => { giftOpen = false; giftLater.add(who); setTimeout(checkCelebrate, 300); });
    return true;
  }
  /** 領取：記到建設本（會存到試算表，coins 0），寵物出現在小公主旁邊，跳「恭喜有了新朋友！」 */
  function claimGift(name) {
    const b = kid ? pendingGift(builds.effective(kid), petConf) : null;
    if (!b) return false;
    const rec = giftRecord({ id: newEntryId(), at: Date.now(), breed: b, name, rules: petConf });
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec }); } catch (err) { console.error(err); }
    showWallet();
    syncPets();
    const v = petViews.get(kid + '|' + rec.key + '|' + rec.name + '|0');
    if (v) { v.walker.place({ x: walker.x + 1.2, z: walker.z + 0.6, heading: walker.heading }); v.placed = true; setTimeout(() => bark(v), 300); }
    hud.flash(fill(ST().done, { name: rec.name }), 5000);
    refreshDiary();
    setTimeout(checkCelebrate, 400);
    return true;
  }

  // ---------- 橋（世界設定第 4 步）----------
  const bcfg = bridgeConfig(world.bridge);
  const plan = bridgePlan(subjects, homeCode); // 可以蓋哪些橋：[{ key, from, to }]
  const isl = (code) => subjects.islands.find((i) => i.code === code);
  const lineOf = (b) => bridgeLine(isl(b.from), isl(b.to), world.island, bcfg);
  const B = () => text.bridge || {};
  let reach = new Set([homeCode]); // 現在走得到的島
  const bridgeViews = new Map(); // key → { b, line, kind: 'built'|'site', view }
  let growing = null; // 正在蓋的橋或公路：{ key, t, view, line, b, road }
  // ---------- 公路和拜訪（世界設定第 5 步）----------
  const rcfg = bridgeConfig(roadRaw);
  const roadFast = Math.max(1, Number(roadRaw.fast) || 1);
  const visitIsl = (code) => visitDefs.find((i) => i.code === code);
  const visitLineOf = (b) => bridgeLine(visitIsl(b.from), visitIsl(b.to), world.island, bcfg);
  const roadLine = null; // 2026-12-03：公路已移除，改為數學島南岸魔法任意門
  const R = () => text.road || {};
  let roadView = null; // { kind: 'built'|'site', view }
  let roadInfo = null; // 公路蓋好了：{ kid（誰蓋的）, build }
  let visitReach = new Set(); // 她的群島上走得到的島（她的數學島＋她蓋好的橋連過去的）
  let onVisit = false; // 小公主現在站在她的群島上
  /** 這座島上要留給橋的路（不種樹）：島自己的座標裡的方向。visit = 姐妹群島上的島（公路從北邊接過來） */
  function pathsFor(code) {
    const out = [];
    // 數學島南岸保留通路給魔法任意門，不種樹與粉紅石頭
    if (code === homeCode) out.push({ x: 0, z: 1, half: 2.2 });
    for (const b of plan) {
      if (b.from !== code && b.to !== code) continue;
      const u = lineOf(b).u;
      out.push(b.from === code ? { x: u.x, z: u.z, half: bcfg.width / 2 } : { x: -u.x, z: -u.z, half: bcfg.width / 2 });
    }
    return out;
  }
  // ---------- 日記（里程碑）：日曆最下面記今天完成的事；完成時先跳出「恭喜完成…」 ----------
  const islandNames = Object.fromEntries(subjects.islands.map((i) => [i.code, i.name]));
  const CT = () => text.calendar || {};
  let started = false; // 按過「點一下出發」才跳祝賀（不然會被蓋住）
  const celebratedKey = () => 'celebrated.' + kid;
  function celebrated() {
    try { const a = JSON.parse(store.get(celebratedKey()) || '[]'); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  }
  const breedNames = Object.fromEntries(petConf.breeds.map((b) => [b.code, b.name]));
  const allMilestones = () => (kid ? [...baseMilestones(), ...masteryMilestones(), ...santaMilestones(), ...monsterMilestones(), ...seaMilestones()].sort((a, b) => a.at - b.at) : []);
  const baseMilestones = () => (kid ? milestones({ builds: builds.list(kid), plan, names: islandNames, text: CT(), timeZone: calTz, other: otherKid() || '', breeds: breedNames, login: loginConf, items: Object.fromEntries(toyConf.items.map((x) => [x.code, x.name])), prizes: rpsConf.prizes.map((p) => p.item), crafts: Object.fromEntries(Object.values(craftConf.types).map((t) => [t.code, t.name])), homes: text.home?.unlocks || {}, rides: craftConf.rides }) : []);
  function todayKey() {
    const t = calendar.today?.();
    return t ? t.year + '-' + String(t.month).padStart(2, '0') + '-' + String(t.day).padStart(2, '0') : '';
  }
  /** 日曆下面的日記：全部日子都給日曆，日曆只顯示翻到的那一天。今天還在等祝賀的，按了「寫進日記」才出現 */
  function refreshDiary(fresh = '') {
    calendar.setLogin(kid ? loginNow() : null); // 日曆今天那一頁：累計登入、連續第幾天
    if (!kid) { calendar.setDiary('', []); return; }
    const done = celebrated();
    const today = todayKey();
    const list = allMilestones().filter((m) => m.day !== today || done.has(m.id)).map((m) => ({ id: m.id, day: m.day, line: m.line }));
    calendar.setDiary(fill(CT().diaryTitle, { kid }), list, fresh);
  }
  const draftSeen = new Set(); // 這次打開網站已經問過的小孩
  function checkDraft() {
    if (draftSeen.has(kid) || quiz?.open || hud.isOpen()) return false;
    const who = kid;
    draftSeen.add(who);
    const got = readDraft(who);
    if (!got) return false;
    const T = text.quiz.draft || {};
    const done = Object.values(got.d.answers || {}).filter((v) => v !== '').length;
    hud.showNotice({ title: T.title, tag: '', body: fill(T.body, { name: got.level.meta.name, done, total: got.d.order.length, t: mmss(got.d.left) }), ok: T.ok, cancel: T.cancel }, () => {
      const again = kid === who && readDraft(who);
      if (!again) return;
      visitActivity = false;
      draftKid = who;
      quiz.resume(again.level, again.d, again.back);
    }, () => { dropDraft(who); setTimeout(checkCelebrate, 400); });
    return true;
  }
  /** 有還沒祝賀的里程碑就跳出來（一次一個，按了再跳下一個） */
  function checkCelebrate() {
    if (testMode) return;
    if (!started || !kid || paused || growing || costumeOpen() || calendar.isOpen() || playMode?.active() || rpsUI.isOpen()) return; // 玩到一半不跳，玩完再跳（猜拳也是）
    if (checkDraft()) return; // 考卷寫到一半網頁被重新整理：最先問要不要接著寫（2026-12-25）
    if (checkSanta()) return; // 聖誕老人打招呼（2026-12-24，只有活動那兩天）
    if (checkExam()) return; // 期末考倒數最先（2026-12-14）
    if (checkNews()) return; // 再來版本更新公告
    if (checkLogin()) return; // 再來每日登入領獎
    if (checkGift()) return; // 送的寵物先問，領了或關掉再跳祝賀
    if (checkDiveClaim()) return; // 潛水衣可以領了（2026-12-17）
    try { checkHomeUnlock(); } catch (err) { console.error(err); } // 蓋房子解鎖（2026-12-16）：先寫紀錄，下面的祝賀就會跳
    const done = celebrated();
    const next = allMilestones().find((m) => !done.has(m.id));
    if (!next) return;
    const who = kid;
    calendar.celebrate(next, () => {
      const set = celebrated();
      set.add(next.id);
      store.set('celebrated.' + who, JSON.stringify([...set]));
      if (who === kid) refreshDiary(next.id);
      setTimeout(checkCelebrate, 400);
    });
  }

  /** 已經蓋好幾座橋（同一座只算一次） */
  const bridgesBuilt = () => (kid ? builds.effective(kid).filter((x) => x.kind === 'bridge').length : 0);
  /** 下一座橋要多少（第 n 座 = 120 × n，數字在 config/economy.json 的 build.bridge） */
  const nextPrice = () => bridgePrice(econ.build.bridge, bridgesBuilt());
  const priceText = () => fill(B().signSub, { n: nextPrice().coins, coin: econ.currencyName || '歐巴幣' });
  /** 「橋越蓋越貴囉！」說明：蓋好第 1 座以後第一次打開建設面板跳出一次（每個小孩記在這台裝置），之後按「為什麼變貴了？」再看 */
  function bridgeIntro(onDone) {
    const T = B();
    const coin = econ.currencyName || '歐巴幣';
    const done = bridgesBuilt();
    const rule = econ.build.bridge || {};
    const rows = plan.map((_, i) => ({
      n: i + 1,
      coins: bridgePrice(rule, i).coins,
      state: i < done ? 'done' : i === done ? 'now' : 'later',
    }));
    hud.showIntro({
      title: T.introTitle,
      lead: done === 1 ? T.introDone1 : fill(T.introDoneN, { done }),
      rule: fill(T.introRule, { step: rule.step || 0, coin }),
      rows,
      labels: { done: T.introBuilt, now: T.introNow, nth: T.introNth },
      unit: fill(T.introUnit, { coin }),
      tipTitle: T.introTipTitle,
      tip: fill(T.introTip, { coin }),
      ok: T.introOk,
    }, onDone);
  }
  /** 畫橋、虛線、淡霧（照這個小孩蓋過的） */
  function drawBridges() {
    freeMerged(bridgesGroup);
    freeMerged(mistGroup);
    bridgesGroup.clear();
    mistGroup.clear();
    bridgeViews.clear();
    growing = null;
    const built = kid ? builds.built(kid) : new Set();
    reach = reachable(plan, built, homeCode);
    for (const b of plan) {
      const line = lineOf(b);
      if (built.has(b.key)) {
        const v = makeBridge(line, colors, bcfg, b.key);
        v.settle();
        bridgesGroup.add(v.group);
        bridgeViews.set(b.key, { b, line, kind: 'built', view: v });
      } else if (canStart(b, reach)) {
        const v = makeBridgeSite(line, colors, bcfg, b.key, B().signTitle || '', priceText());
        bridgesGroup.add(v.group);
        bridgeViews.set(b.key, { b, line, kind: 'site', view: v });
      }
    }
    for (const def of subjects.islands) if (!reach.has(def.code)) mistGroup.add(makeMist(def, world.island, bcfg));
    drawVisit();
    syncPets();
    syncChest();
    refreshDiary();
    setTimeout(checkCelebrate, 0); // 換小孩、雲端合併進來別台蓋的橋，也看看要不要祝賀
  }
  // ---------- 遊戲世界（魔法任意門、3D 夢幻遊樂園、大老二，2026-12-03 家長定）----------
  let inGameWorld = false;
  let gwPortal = null;
  var gwGoods = { sig: '', n: 0 };
  var gwLook = 0;
  var gwSign = '';
  let parkView = null;
  let gwBarEl = null;

  function portalWorldPos() {
    const homeDef = isl(homeCode) || subjects.islands[0];
    const baseR = (world.island?.radius || 23.4) * (homeDef?.size || 1);
    const grassR = baseR * 0.84 * edgeK(shapeFor(world.island, homeDef?.code), 0, 1); // 島的形狀（2026-12-12）：南岸那個方向的草地邊緣
    return {
      x: homeDef?.position?.[0] || 0,
      z: (homeDef?.position?.[1] || 0) + grassR - gwConf.portal.offsetFromEdge,
    };
  }

  function ensureGwBar() {
    if (gwBarEl) return gwBarEl;
    const bar = document.createElement('div');
    bar.id = 'gw-bar';
    bar.className = 'gw-bar';
    bar.hidden = true;
    const tag = document.createElement('span');
    tag.className = 'gw-bar-tag';
    tag.textContent = GW().parkTag || '🎡 遊戲世界遊樂園';
    const recBtn = document.createElement('button');
    recBtn.type = 'button';
    recBtn.className = 'btn ghost small';
    recBtn.textContent = GW().recordsBtn || '🏆 遊戲成績';
    recBtn.addEventListener('click', openGameWorldRecords);
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn small';
    backBtn.textContent = GW().backHomeBtn || '🏠 返回故事島';
    backBtn.addEventListener('click', exitGameWorld);
    bar.append(tag, recBtn, backBtn);
    hudRoot.append(bar);
    gwBarEl = bar;
    return bar;
  }

  function syncGwBar() {
    const bar = ensureGwBar();
    bar.hidden = !inGameWorld;
  }

  function setWorldVisibility(showPark) {
    const off = showPark || inRoom; // 小木屋房間裡也藏起群島（2026-12-16）
    islandsGroup.visible = !off;
    bridgesGroup.visible = !off;
    mistGroup.visible = !off;
    zipGroup.visible = !off;
    portalGroup.visible = !off;
    skyBirds.group.visible = !off;
    santa?.setHidden(off);
    parkGroup.visible = showPark;
    if (roomGroup) roomGroup.visible = inRoom;
    for (const p of petViews.values()) if (p.model?.group) p.model.group.visible = !off;
    for (const v of chestViews.values()) if (v.group) v.group.visible = !off;
  }

  /** 今天的日期（遊戲世界用） */
  function gwDay() { return todayKey() || new Date().toISOString().slice(0, 10); }
  /** 今天有沒有開放（週末才開放，2026-12-27）；測試模式每天都開 */
  function gwOpen() { return testMode ? { open: true, why: '', next: gwDay() } : openStateOf(gwDay(), gwConf); }
  /** 這個週末的大老二還能玩幾局；這週新熟練幾關，作答有變才重算 */
  function gwWeek() {
    const day = gwDay();
    const list = kid ? builds.effective(kid) : [];
    if (testMode || !kid) { const st = bigTwoWeekStatus(list, { day, rules: gwConf }); return { ...st, open: true, left: st.max }; }
    const hist = ledger.history(kid);
    const sig = kid + '|' + day + '|' + hist.length + '|' + (hist[hist.length - 1]?.id || '');
    if (gwGoods.sig !== sig) {
      const by = entriesByLevel();
      gwGoods = { sig, n: weekGoods(kidLevels().filter((l) => by.has(l.meta.id)).map((l) => ({ list: by.get(l.meta.id), limitOf: limitOfFor(l) })), { day, rules: econ.mastery, timeZone: calTz }) };
    }
    return bigTwoWeekStatus(list, { day, goods: gwGoods.n, rules: gwConf });
  }
  /** 沒開放的時候：說明什麼時候開、規則、這週新熟練幾關 */
  function openGwClosed(st) {
    const W = GW().weekend || {};
    const off = st.why === 'closed';
    const p = (cls, t) => { const e = document.createElement('p'); e.className = cls; e.textContent = t; return e; };
    const [y, m, d] = st.next.split('-').map(Number);
    const nodes = [
      p('gw-closed-big', off ? W.closedBody : W.body),
      p('gw-closed-next', fill(W.next, { m, d, w: '日一二三四五六'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] })),
    ];
    if (!off && kid) nodes.push(buildWeekNode(gwWeek(), text));
    calendar.dialog?.(nodes, off ? W.closedTitle : W.title, { closeLabel: W.ok });
  }
  /** 每 2 秒看一次：換日期就換門牌；打烊了，等正在玩的玩完再回故事島 */
  function stepGwDoor(t) {
    if (t - gwLook < 2 && t >= gwLook) return;
    gwLook = t;
    const sign = gwDay() + '|' + testMode;
    if (!inGameWorld) { if (gwPortal && sign !== gwSign) drawPortal(); return; }
    if (gwOpen().open || paused || pokerRoom.isOpen || cloudRun.isOpen || pinball.isOpen || playMode?.active() || hud.isOpen() || calendar.isOpen() || hudRoot.querySelector('.intro-back')) return;
    exitGameWorld();
    hud.flash(GW().weekend?.leave || '', 6000);
  }

  function drawPortal() {
    freeMerged(portalGroup);
    portalGroup.clear();
    gwPortal = null;
    const unlocked = !!(kid && isGameWorldUnlocked(builds.effective(kid)));
    const p = portalWorldPos();
    const today = gwOpen();
    gwSign = gwDay() + '|' + testMode;
    const W = GW().weekend || {};
    gwPortal = makeMagicPortal(colors, {
      labelText: unlocked ? (GW().portalSignOpen || '遊戲世界') : (GW().portalSignLocked || '開啟遊戲世界'),
      labelSub: !today.open ? (today.why === 'closed' ? W.closedSign : W.sign) : unlocked ? (GW().portalSignSubOpen || '穿過任意門去遊樂園') : (GW().portalSignSubLocked || '免費開啟'),
      tag: 'gw-portal',
    });
    gwPortal.group.position.set(p.x, 0.9, p.z);
    portalGroup.add(gwPortal.group);
  }

  /** 一局撲克牌的紀錄（大老二記剩幾張、撿紅點記分數、德州撲克記剩下的遊戲籌碼、抓鬼牌記第幾名） */
  function cardRecord(game, opt) { return !game || game === 'bigtwo' ? bigTwoResultRecord(opt) : scoreResultRecord({ ...opt, game }); }
  function cardNameOf(game) { return GW().cards?.names?.[game || 'bigtwo'] || ''; }

  /** 若上次玩撲克牌中途關閉／重整網頁，自動結算為認輸（防逃跑洗牌） */
  function settleAbandonedMatch(k) {
    if (!k) return;
    settleAbandonedRun(k);
    settleAbandonedPin(k);
    const raw = store.get('gw.active.' + k);
    if (!raw) return;
    store.set('gw.active.' + k, '');
    try {
      const m = JSON.parse(raw);
      if (!m || !m.day || !m.bet) return;
      const rec = cardRecord(m.game, {
        id: newEntryId(m.at || Date.now()),
        at: m.at || Date.now(),
        day: m.day,
        round: m.round || 1,
        diff: m.diff || gwConf.bigTwo.defaultDifficulty,
        won: false,
        bet: m.bet,
        remaining: 13,
        rules: gwConf,
      });
      if (rec && builds.add(k, rec)) {
        try { hooks.onBuild?.(k, { ...rec, name: cardNameOf(m.game) + '中途離開' }); } catch (err) { console.error(err); }
      }
    } catch { /* 略過損壞資料 */ }
  }

  /** 雲端快跑跑到一半重新整理：算玩了 1 局、0 枚 */
  function settleAbandonedRun(k) {
    const raw = store.get('gw.run.' + k);
    if (!raw) return;
    store.set('gw.run.' + k, '');
    try {
      const m = JSON.parse(raw);
      addRun(k, { id: newEntryId(m.at || Date.now()), at: m.at || Date.now(), day: m.day, round: m.round, level: m.level, meters: 0, stars: 0 });
    } catch { /* 略過損壞資料 */ }
  }
  function addRun(k, opt) {
    const rec = runRecord({ ...opt, rules: gwConf.run });
    if (!rec || !builds.add(k, rec)) return;
    const T = GW().run || {};
    try { hooks.onBuild?.(k, { ...rec, name: fill(T.recName, { level: String(T.levels?.[opt.level] || '').replace(/^\S+\s/, ''), n: opt.meters }) }); } catch (err) { console.error(err); }
  }

  /** 彈珠台玩到一半重新整理：算玩了 1 局、0 枚 */
  function settleAbandonedPin(k) {
    const raw = store.get('gw.pin.' + k);
    if (!raw) return;
    store.set('gw.pin.' + k, '');
    try {
      const m = JSON.parse(raw);
      addPin(k, { id: newEntryId(m.at || Date.now()), at: m.at || Date.now(), day: m.day, round: m.round, level: m.level, score: 0 });
    } catch { /* 略過損壞資料 */ }
  }
  function addPin(k, opt) {
    const rec = pinRecord({ ...opt, rules: gwConf.pin });
    if (!rec || !builds.add(k, rec)) return;
    const T = GW().pin || {};
    try { hooks.onBuild?.(k, { ...rec, name: fill(T.recName, { level: String(T.levels?.[opt.level] || '').replace(/^\S+\s/, ''), n: opt.score }) }); } catch (err) { console.error(err); }
  }

  function openGameWorldRecords() {
    if (!kid || !calendar.dialog) return;
    const data = gameWorldRecords(builds.effective(kid), gwConf);
    const node = buildRecordsNodes({ recordsData: data, text, timeZone: calTz });
    node.append(runRecordsNode(runRecords(builds.effective(kid), gwConf.run), gwConf.run, text)); // 雲端快跑
    node.append(pinRecordsNode(pinRecords(builds.effective(kid)), gwConf.pin, text)); // 彈珠台
    calendar.dialog([node], GW().recordsTitle || '🏆 遊戲世界成績紀錄', { closeLabel: GW().close || '關閉' });
  }

  // Poker Room：每一種牌共用的設定（2026-12-28 加選單和撿紅點）
  const cardOpts = {
    rules: gwConf,
    text,
    timeZone: calTz,
    sfx: toolSfx,
    getState() {
      const list = kid ? builds.effective(kid) : [];
      const w = kid ? walletOf(kid) : { coins: 0, gems: {} };
      return {
        coins: w.coins,
        today: gwWeek(),
        recordsData: gameWorldRecords(list, gwConf),
      };
    },
    onMatchStart({ game, bet, diff, round }) {
      if (!kid) return;
      const day = todayKey() || new Date().toISOString().slice(0, 10);
      store.set('gw.active.' + kid, JSON.stringify({ game, day, bet, diff, round, at: Date.now() }));
    },
    onMatchEnd({ game, bet, diff, round, won, back, remaining, score }) {
      if (!kid) return { coins: 0, today: gwWeek() };
      let day = gwDay();
      try { day = JSON.parse(store.get('gw.active.' + kid) || '{}').day || day; } catch { /* 用今天 */ } // 半夜 12 點還在打：算開始那一天的
      store.set('gw.active.' + kid, '');
      const rec = cardRecord(game, {
        id: newEntryId(),
        at: Date.now(),
        day,
        round,
        diff,
        won,
        back,
        bet,
        remaining,
        score,
        rules: gwConf,
      });
      if (rec && builds.add(kid, rec)) {
        const dLabel = gwConf.bigTwo.difficulties[diff]?.label || diff;
        try { hooks.onBuild?.(kid, { ...rec, name: `${cardNameOf(game)}（${dLabel}・${won ? '勝' : back ? '退回' : '負'}）` }); } catch (err) { console.error(err); }
      }
      showWallet();
      return { coins: walletOf(kid).coins, today: gwWeek() };
    },
    onOpenChange(open) { paused = open; },
    onMenu() { pokerRoom.open(); },
    onClose() {},
  };
  const cardOpen = (id) => testMode || cardGameOpen(id, gwDay(), gwConf);
  const cardUI = (id, makeTable) => createCardGameUI(gameRoot, {
    ...cardOpts,
    id,
    makeTable,
    getState: () => ({ ...cardOpts.getState(), open: cardOpen(id) }),
  });
  const pokerRoom = createPokerRoom(gameRoot, {
    text,
    games: { bigtwo: createBigTwoUI(gameRoot, cardOpts), reddots: cardUI('reddots', createRedDotsTable), holdem: cardUI('holdem', createHoldemTable), oldmaid: cardUI('oldmaid', createOldMaidTable) },
    isOpenGame: cardOpen,
    fromOf: (id) => gwConf.cards[id]?.from || '',
    getState: cardOpts.getState,
    onOpenChange: cardOpts.onOpenChange,
  });

  // 雲端快跑（2026-12-28 家長 ok；規則 engine/cloudrun.js、畫面 games/cloud-run/）
  /** 撞到時（彈珠台是最後一顆球掉了）的 1 題：從小孩不熟的題型裡挑短的選擇題；五科都輪得到 */
  function runQuestion() {
    if (!kid) return null;
    const history = ledger.history(kid).map(cleanEntry).filter(Boolean);
    const rng = createRng(newSeed());
    const short = (q) => q && q.type === '選擇' && !q.noRace && !q.speechOnly && !q.image && !q.text.includes('🔊') && q.text.length <= 70 && q.options?.length >= 2 && q.options.length <= 4 && q.options.every((o) => o.text && o.text.length <= 16) && q.options.some((o) => o.correct);
    const defs = subjects.islands.map((def) => ({ def, weak: skillStatus(history, { rules: skillR, island: def.code }).weak.map((w) => w.code) }));
    const order = [...rng.shuffle(defs.filter((x) => x.weak.length)), ...rng.shuffle(defs.filter((x) => !x.weak.length))];
    for (const { def, weak } of order) {
      const got = buildMixedBattle(monsterSources(islandLevelsFor(def)), {
        rules: { ...monR, questions: 1 }, skillRules: skillR, keyOf: questionKey, prefer: weak,
        mayBe: (src, codes) => genMayBe(src.type, codes, skillR),
        make: (src) => { const q = generateQuestion(src.type, rng.fork(), { ...levelCfg({ meta: { bank: src.bank } }, genCfg[src.subject] || {}), _race: true }); return short(q) ? q : null; },
      });
      if (got) { if (def.subject === '國語') ensureZhuyinFont(); return { text: got[0].text, options: got[0].options }; }
    }
    return null;
  }
  const cloudRun = createCloudRunUI(gameRoot, {
    rules: gwConf.run,
    text,
    touch,
    sfx: toolSfx,
    question: runQuestion,
    makeScene: () => createRunScene({ renderer: view.renderer, princess: princessModel, home: view.scene, canvas, text: GW().run || {}, environment: () => view.scene.environment }),
    getState() {
      const list = kid ? builds.effective(kid) : [];
      const st = cloudRunWeek(list, { day: gwDay(), rules: gwConf });
      const free = testMode || cloudRunOpen(gwDay(), gwConf);
      return { today: testMode ? { ...st, open: true, left: st.max } : st, open: free, weekendOpen: true, from: gwConf.run.from, records: runRecords(list, gwConf.run) };
    },
    onStart({ level, round }) { if (kid) store.set('gw.run.' + kid, JSON.stringify({ day: gwDay(), level, round, at: Date.now() })); },
    onEnd(res) {
      if (!kid) return;
      let day = gwDay();
      try { day = JSON.parse(store.get('gw.run.' + kid) || '{}').day || day; } catch { /* 用今天 */ } // 半夜 12 點還在跑：算開始那一天的
      store.set('gw.run.' + kid, '');
      addRun(kid, { ...res, id: newEntryId(), at: Date.now(), day });
      showWallet();
    },
    onOpenChange(open) { paused = open; },
  });

  // 守護神彈珠台（2026-12-28 家長 ok；規則和物理 engine/pinball.js、畫面 games/pinball/）
  const pinball = createPinballUI(gameRoot, {
    rules: gwConf.pin,
    text,
    touch,
    sfx: toolSfx,
    question: runQuestion,
    makeScene: () => createPinScene({ renderer: view.renderer, canvas, text: GW().pin || {}, environment: () => view.scene.environment }),
    getState() {
      const list = kid ? builds.effective(kid) : [];
      const st = pinballWeek(list, { day: gwDay(), rules: gwConf });
      return { today: testMode ? { ...st, open: true, left: st.max } : st, open: testMode || pinballOpen(gwDay(), gwConf), from: gwConf.pin.from, records: pinRecords(list) };
    },
    onStart({ level, round }) { if (kid) store.set('gw.pin.' + kid, JSON.stringify({ day: gwDay(), level, round, at: Date.now() })); },
    onEnd(res) {
      if (!kid) return;
      let day = gwDay();
      try { day = JSON.parse(store.get('gw.pin.' + kid) || '{}').day || day; } catch { /* 用今天 */ } // 半夜 12 點還在玩：算開始那一天的
      store.set('gw.pin.' + kid, '');
      addPin(kid, { ...res, id: newEntryId(), at: Date.now(), day });
      showWallet();
    },
    onOpenChange(open) { paused = open; },
  });

  let guardians = null; // 十二生肖守護神：第一次進遊戲世界才做
  function enterGameWorld() {
    if (craft?.active()) craft.cancel();
    playMode?.abort();
    pendingHarvest = null;
    hud.close();
    walker.stop();
    door = null;
    hud.setEnter(null);
    unequipForGameWorld();
    if (!parkView) {
      parkView = buildGameWorldPark(colors, gwConf, {
        pokerSign: GW().pokerSign || 'Poker Room',
        bigTwoTitle: GW().bigTwoTitle || '大老二撲克牌館',
        returnPortal: GW().returnPortal || '返回故事島',
        returnPortalSub: GW().returnPortalSub || '穿過任意門回家',
        recordsLabel: '遊戲成績',
        runSign: GW().run?.sign,
        pinSign: GW().pin?.boothSign,
      });
      parkGroup.add(parkView.group);
      if (gwConf.guardians.on && gwConf.guardians.list.length) {
        guardians = createGuardianView({
          parent: parkGroup,
          area: parkView.area,
          rules: gwConf.guardians,
          text: (id) => GW().guardians?.[id],
          sfx: (kind, opt) => toolSfx.play(kind, opt),
          camera: view.camera,
        });
      }
    }
    inGameWorld = true;
    setWorldVisibility(true);
    view.setBackdrop?.('sky');
    waves.build([], world.island);
    footprints.clear();
    wheelTracks?.clear();
    area = computeArea();
    walker.place(parkView.spawn);
    princessModel.group.position.set(walker.x, 0.9, walker.z);
    princessModel.group.rotation.y = walker.heading;
    mode = 'walk';
    rig.follow(playerPoint, { snap: true });
    hud.setMap(false, () => setMode(mode === 'map' ? 'walk' : 'map'));
    syncGwBar();
    syncEquipButton();
    syncThrow();
    syncPutAway();
    toolSfx.play('portal');
    setTimeout(checkCelebrate, 300);
  }

  function exitGameWorld() {
    if (!inGameWorld) return;
    playMode?.abort();
    if (pokerRoom.isOpen) pokerRoom.close();
    if (cloudRun.isOpen) cloudRun.close();
    if (pinball.isOpen) pinball.close();
    inGameWorld = false;
    pendingHarvest = null;
    hud.close();
    walker.stop();
    door = null;
    hud.setEnter(null);
    setWorldVisibility(false);
    view.setBackdrop?.('sea');
    waves.build(subjects.islands, world.island);
    area = computeArea();
    const p = portalWorldPos();
    walker.place({ x: p.x, z: p.z - 2.6, heading: Math.PI });
    princessModel.group.position.set(walker.x, 0.9, walker.z);
    princessModel.group.rotation.y = walker.heading;
    mode = 'walk';
    rig.follow(playerPoint, { snap: true });
    hud.setMap(false, () => setMode(mode === 'map' ? 'walk' : 'map'));
    syncGwBar();
    syncEquipButton();
    syncThrow();
    syncPutAway();
    toolSfx.play('portal');
  }

  // ---------- 小木屋的房間（2026-12-16 家長 ok；world/room3d.js、world/room-mode.js、engine/home.js） ----------
  // 用 var／function：開站時 setWorldVisibility、offIsland 就會被問到
  var inRoom = false;
  var roomGroup = null;
  var roomView = null; // world/room3d.js 的 makeRoom：{ group, area, spawn }
  var roomBack = null; // 出門時站回小木屋門口外面
  var roomMode = null;
  const furnObjs = new Map(); // 'desk-room-xxxx' → 家具模型
  function offIsland() { return inGameWorld || inRoom; }
  /** 房間裡沒在放家具、沒開面板：快捷列照樣能用（拿魔杖） */
  function roomFree() { return inRoom && mode === 'walk' && !paused && !hud.isOpen() && !roomMode?.active() && !playMode?.active(); }
  function furnLayout() { return kid ? roomLayout(builds.effective(kid), homeR) : []; }
  const furnSize = (code) => { const fr = homeR.furniture[code]; return { w: fr.w * homeR.room.cell, d: fr.h * homeR.room.cell }; };
  /** 家具全部重擺；樣子照存好的樣式，look 是改變設計面板上正在看的 */
  function drawFurniture(look = null) {
    for (const o of furnObjs.values()) { o.parent?.remove(o); freeMerged(o); }
    furnObjs.clear();
    if (!roomGroup) return;
    const s = look || roomStyles();
    for (const f of furnLayout()) {
      const obj = makeFurniture(f.code, styleOf(f.code, s[f.code], styleR), furnSize(f.code));
      const rc = furnRect(f.code, f.ci, f.cj, f.r, homeR);
      obj.position.set(rc.cx, ROOM_TOP, rc.cz);
      obj.rotation.y = turnOf(f.r);
      obj.userData.furn = f.code;
      roomGroup.add(obj);
      furnObjs.set(f.target, obj);
    }
  }
  /** 房間的走路範圍：牆＋家具擋路 */
  function roomArea() {
    const extra = furnLayout().map((f) => {
      const rc = furnRect(f.code, f.ci, f.cj, f.r, homeR);
      const hw = (rc.x1 - rc.x0) / 2;
      const hh = (rc.z1 - rc.z0) / 2;
      return { type: 'rect', x: rc.cx, z: rc.cz, hw, hh, a: 0, r: Math.hypot(hw, hh), kind: 'furniture' };
    });
    const obstacles = roomView.area.obstacles.concat(extra);
    return { ...roomView.area, obstacles, doors: roomView.area.doors.concat(readDoors(obstacles), funDoors(obstacles)) };
  }
  /** 房間裡的一樣家具：模型和位置（看書、在床上玩用，2026-12-23） */
  function furnOf(code) {
    const f = furnLayout().find((x) => x.code === code);
    const obj = f && furnObjs.get(f.target);
    return obj ? { obj, rect: { cx: obj.position.x, cz: obj.position.z, a: obj.rotation.y }, size: furnSize(code) } : null;
  }
  function deskOf() { return furnOf('desk'); }
  /** 這個地方站得下小公主嗎（在房間裡、沒有家具） */
  function roomFits(p, obstacles, pad = (Number(av.body) || 0.35) - 0.05) {
    const c = homeR.room.cell / 2;
    return Math.abs(p.x) < homeR.room.w * c - pad && Math.abs(p.z) < homeR.room.h * c - pad
      && !obstacles.some((o) => o.type === 'rect' && Math.abs(p.x - o.x) < o.hw + pad && Math.abs(p.z - o.z) < o.hh + pad);
  }
  /** 按「看書」的地方：椅子後面、左邊、右邊，站得下的才算 */
  function readDoors(obstacles) {
    const d = deskOf();
    if (!d) return [];
    return readSpots(d.size).map(([x, z]) => ({ ...toWorld(d.rect, x, 0, z), kind: 'read', id: 'read', reach: 0.9 })).filter((p) => roomFits(p, obstacles));
  }
  /** 床、沙發旁邊按空白鍵的地方：四邊站得下的都可以 */
  function funDoors(obstacles) {
    return Object.entries(FUN_FURN).flatMap(([code, o]) => {
      const d = furnOf(code);
      return d ? funSpots(d.size, o).map(([x, z]) => ({ ...toWorld(d.rect, x, 0, z), kind: 'fun', furn: code, id: 'fun-' + code, reach: 0.75 })).filter((p) => roomFits(p, obstacles)) : [];
    });
  }
  /** 點到哪一樣家具（沒有回傳 ''） */
  function furnitureAt(e) {
    if (!inRoom || !furnObjs.size) return '';
    setRay(e);
    for (const h of raycaster.intersectObjects([...furnObjs.values()], true)) for (let o = h.object; o; o = o.parent) if (o.userData?.furn) return o.userData.furn;
    return '';
  }
  function roomCam(snap = false) { rig.follow(playerPoint, { snap, yaw: 0, ...homeR.room.cam }); }
  /** 改變設計：看得到整個房間；直的螢幕拉遠一點 */
  function lookCam() {
    const { z, distance, height } = homeR.room.lookCam;
    const far = Math.max(1, Math.min(2.4, 1.1 / (view.camera.aspect || 1)));
    rig.follow(() => ({ x: 0, y: ROOM_TOP, z: z * far }), { yaw: 0, distance: distance * far, height: height * far });
  }
  function enterRoom(d) {
    if (inRoom || inGameWorld || !kid || onVisit || diving()) return;
    if (craft?.active()) craft.cancel();
    playMode?.abort();
    pendingHarvest = null;
    hud.close();
    walker.stop();
    roomBack = { x: walker.x, z: walker.z, heading: Number.isFinite(d?.face) ? d.face : walker.heading + Math.PI };
    door = null;
    hud.setEnter(null);
    if (!roomGroup) { roomGroup = new THREE.Group(); roomGroup.visible = false; view.scene.add(roomGroup); }
    if (!roomView) { roomView = makeRoom(homeR.room, homeColors.room || {}); roomGroup.add(roomView.group); }
    drawRoomStyle();
    inRoom = true;
    drawFurniture();
    setWorldVisibility(false);
    waves.build([], world.island);
    footprints.clear();
    wheelTracks?.clear();
    area = computeArea();
    walker.place(roomView.spawn);
    princessModel.group.position.set(walker.x, ROOM_TOP, walker.z);
    princessModel.group.rotation.y = walker.heading;
    mode = 'walk';
    roomCam(true);
    hud.setMap(false, () => setMode(mode === 'map' ? 'walk' : 'map'));
    roomMode?.sync();
    syncEquipButton();
    syncThrow();
    syncPutAway();
    const rh = (touch && HM().roomHintTouch) || HM().roomHint;
    if (rh) hud.flash(rh, 6000); // 蓋掉島上的提示（例如剛拿魔杖時的「按建造」）
    if (freshHomeUnlock()) setTimeout(checkCelebrate, 900); // 剛好解鎖了新家具：馬上祝賀
  }
  function exitRoom() {
    if (!inRoom) return;
    playMode?.abort();
    roomMode?.abort();
    inRoom = false;
    hud.close();
    walker.stop();
    door = null;
    hud.setEnter(null);
    setWorldVisibility(false);
    waves.build(subjects.islands, world.island);
    area = computeArea();
    if (roomBack) walker.place(roomBack);
    princessModel.group.position.set(walker.x, 0.9, walker.z);
    princessModel.group.rotation.y = walker.heading;
    mode = 'walk';
    rig.follow(playerPoint, { snap: true });
    hud.setMap(false, () => setMode(mode === 'map' ? 'walk' : 'map'));
    roomMode?.sync();
    syncEquipButton();
    syncThrow();
    syncPutAway();
  }
  // 改變設計（2026-12-23，engine/room-style.js、world/room-design.js）
  function roomStyles() { return currentStyles(kid ? builds.effective(kid) : [], styleR); }
  /** 照存好的樣式畫房間；look 是面板上正在看的（還沒存） */
  function drawRoomStyle(look = null) {
    const s = look || roomStyles();
    roomView?.setStyle({ wall: styleOf('wall', s.wall, styleR), floor: styleOf('floor', s.floor, styleR) });
    if ([...furnObjs.values()].some((o) => o.userData.look !== (s[o.userData.furn] || ''))) drawFurniture(s); // 家具換了樣子才重擺
  }
  /** 期末考範圍內熟練過幾關（之後降級也算）／共幾關 */
  function everGoodCount() {
    if (!kid) return { good: 0, total: 0 };
    const byLevel = entriesByLevel();
    const items = levels.filter((l) => l.meta.kid === kid && l.questions.length).map((l) => ({ subject: l.meta.subject, id: l.meta.id, rank: everGood(byLevel.get(l.meta.id) || [], { rules: econ.mastery, limitOf: limitOfFor(l) }) ? 'good' : 'none' }));
    return homeShare(examProgress(kid, subjects.islands.map((i) => ({ code: i.code, subject: i.subject })), items, examR));
  }
  function addStyle(rec, name) {
    if (!rec || !kid || onVisit || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name }); } catch (err) { console.error(err); }
    markActive();
    return true;
  }
  const styleName = (item, code) => (HM().style?.items?.[item] || item) + '・' + (HM().style?.names?.[item]?.[code] || HM().style?.names?.furniture?.[code] || code);
  function pickStyle(item, code) {
    const now = Date.now();
    return addStyle(openStyleRecord({ id: newEntryId(now), at: now, item, code, progress: everGoodCount(), builds: builds.effective(kid), rules: styleR }), styleName(item, code));
  }
  function saveStyles(list) {
    const now = Date.now();
    let n = 0;
    list.forEach(({ item, code }, i) => { if (addStyle(setStyleRecord({ id: newEntryId(now + i), at: now + i, item, code, seq: seqOf(now + i), builds: builds.effective(kid), rules: styleR }), styleName(item, code))) n++; });
    if (n) hud.flash(HM().style?.saved || '', 4000);
  }
  /** 放好或搬好一樣家具：記一筆建設本 */
  function putFurniture({ code, target, ci, cj, r }) {
    if (!kid || onVisit || !inRoom) return false;
    const now = Date.now();
    const rec = target
      ? furniturePlaceRecord({ id: newEntryId(now), at: now, target, ci, cj, r, seq: seqOf(now) })
      : furnitureRecord({ id: newEntryId(now), at: now, code, ci, cj, r, seq: seqOf(now), rules: homeR });
    if (!rec || !builds.add(kid, rec)) return false;
    const name = (HM().furniture || {})[code] || code;
    try { hooks.onBuild?.(kid, { ...rec, name: name + '（' + ((HM().unlocks || {}).cabin || '') + '）' }); } catch (err) { console.error(err); }
    markActive();
    handTools.swing(0.6);
    drawFurniture();
    area = computeArea();
    hud.flash(fill(target ? HM().furnMoved : HM().furnDone, { name }), 4000);
    return true;
  }

  function openGameWorldPortal() {
    focused = null;
    lastBuilding = null;
    walker.stop();
    const T = GW();
    if (!kid) {
      hud.showNotice({ title: T.unlockTitle || '開啟遊戲世界', body: T.locked || '請先登入帳號喔！', ok: T.close || '我知道了' });
      return;
    }
    const openNow = gwOpen();
    if (!openNow.open) { openGwClosed(openNow); return; }
    const day = gwDay();
    const st = entryStateOf({ builds: builds.effective(kid), now: Date.now(), day });
    const hasHeld = !!heldItem();
    const unequipMsg = T.unequipNote || '進遊戲世界時會解除裝備喔！';
    if (st.state === 'free') {
      if (hasHeld) {
        hud.showNotice({
          title: T.unequipTitle || '🎡 進入遊戲世界',
          body: T.unequipBody || unequipMsg,
          ok: T.unequipOk || '確定進入',
          cancel: T.confirmCancel || '先不要',
          focusCancel: false,
        }, () => enterGameWorld());
        return;
      }
      enterGameWorld();
      return;
    }
    const isUnlock = st.state === 'locked';
    const cost = isUnlock ? gwConf.unlock : gwConf.dailyEntry;
    const w = walletOf(kid);
    const pay = canAffordCost(w, cost);
    const vals = {
      price: roadPriceText(cost) || T.free || '免費',
      have: haveText(w, cost),
      short: roadPriceText({ coins: pay.shortCoins, gems: pay.shortGems }, '、'),
    };
    const baseNote = isUnlock ? (T.unlockNote || '') : (T.ticketNote || '');
    const baseConfirmBody = fill(isUnlock ? (T.unlockConfirmBody || '開啟遊戲世界需要花費 {price}，確定要開啟嗎？') : (T.ticketConfirmBody || '今日第一次進入需要花費 {price}，確定要進入嗎？'), vals);
    hud.showBridge({
      title: isUnlock ? (T.unlockTitle || '✨ 開啟遊戲世界') : (T.ticketTitle || '🎡 進入遊戲世界'),
      body: isUnlock ? (T.unlockBody || '') : (T.ticketBody || ''),
      note: hasHeld ? (baseNote ? baseNote + ' ' + unequipMsg : unequipMsg) : baseNote,
      price: fill(T.price || '需要：{price}', vals),
      have: fill(T.have || '現在有：{have}', vals),
      short: fill(T.short || '還差 {short}', vals),
      state: pay.ok ? 'ready' : 'short',
      builtText: '',
      lockedText: T.locked || '',
      buildLabel: fill(isUnlock ? (T.unlockBuild || '開啟遊戲世界') : (T.ticketBuild || '付門票進入遊樂園'), vals),
      confirmLabel: fill(isUnlock ? (T.unlockConfirm || '確定花 {price}嗎？') : (T.ticketConfirm || '確定花 {price}嗎？'), vals),
      confirmModal: {
        title: isUnlock ? (T.unlockConfirmTitle || '確定要開啟遊戲世界嗎？') : (T.ticketConfirmTitle || '確定要購買今日門票進入遊戲世界嗎？'),
        body: hasHeld ? `${baseConfirmBody}（${unequipMsg}）` : baseConfirmBody,
        ok: isUnlock ? (T.unlockConfirmOk || '確定開啟') : (T.ticketConfirmOk || '確定進入'),
        cancel: T.confirmCancel || '先不要',
        focusCancel: true,
      },
      nthText: '',
      whyLabel: '',
      onBuild() {
        if (!kid) return;
        const cur = walletOf(kid);
        if (!canAffordCost(cur, cost).ok) { openGameWorldPortal(); return; }
        const rec = isUnlock
          ? unlockRecord({ id: newEntryId(), at: Date.now(), rules: gwConf })
          : dailyEntryRecord({ id: newEntryId(), at: Date.now(), day, rules: gwConf });
        if (!rec || !builds.add(kid, rec)) { openGameWorldPortal(); return; }
        try { hooks.onBuild?.(kid, { ...rec, name: isUnlock ? '開啟遊戲世界' : '遊戲世界每日門票' }); } catch (err) { console.error(err); }
        showWallet();
        drawPortal();
        refreshDiary();
        enterGameWorld();
      },
    }, backToAll);
  }

  /** 小公主能走的地方：在遊戲世界裡用遊樂園地形；在故事島用走得到的島＋蓋好的橋＋南岸魔法任意門 */
  function computeArea() {
    if (inRoom && roomView) return roomArea(); // 小木屋房間（2026-12-16）
    if (inGameWorld && parkView) return parkView.area;
    const groups = islandsGroup.children.filter((g) => reach.has(g.userData.island));
    if (!groups.length) return null;
    const parts = groups.map((g) => walkAreaOf(g));
    const home = parts.find((p) => p.island === homeCode) || parts[0];
    const grounds = parts.map((p) => ({ type: 'circle', cx: p.cx, cz: p.cz, r: p.radius, grassR: p.grassR, slopeR: p.slopeR, sandTop: p.sandTop, island: p.island, shape: p.shape || null }));
    const doors = parts.flatMap((p) => p.doors.map((d) => ({ ...d, id: d.island + ':' + (d.target ? d.target + ':' + (d.end || '') + (d.side ? ':' + d.side : '') : d.kind) })));
    for (const [key, v] of bridgeViews) {
      if (v.kind === 'built' && growing?.key !== key) grounds.push({ ...bridgeStrip(v.line), bridge: key });
      if (v.kind === 'site') {
        const fromSide = reach.has(v.b.from);
        const end = fromSide ? v.line.a : v.line.b;
        const dir = fromSide ? v.line.u : { x: -v.line.u.x, z: -v.line.u.z };
        doors.push({ kind: 'bridge', key, id: 'bridge:' + key, x: end.x - dir.x * 0.8, z: end.z - dir.z * 0.8, face: Math.atan2(dir.x, dir.z), reach: Math.max(doorDistance, bcfg.width) });
      }
    }
    const obstacles = parts.flatMap((p) => p.obstacles);
    for (const v of chestViews.values()) if (v.shown && v.door()) { obstacles.push(v.obstacle()); doors.push(v.door()); }
    for (let i = obstacles.length - 1; i >= 0; i--) if (obstacles[i].id && harvestView.isCut(obstacles[i].id)) obstacles.splice(i, 1);
    const held = heldItem();
    if (held === 'axe' || held === 'shovel') {
      const want = held === 'axe' ? 'tree' : 'stone';
      const mine = new Set(groups.map((g) => g.userData.island));
      for (const t of harvestView.targets()) {
        if (t.kind !== want || !mine.has(t.island) || harvestView.isCut(t.id)) continue;
        doors.push({ kind: held === 'axe' ? 'chop' : 'dig', id: 'h:' + t.id, target: t.id, x: t.x, z: t.z, reach: t.r + harvestConf.reach + (Number(av.body) || 0.35) });
      }
    }
    // 數學島南岸魔法任意門：擋路圓＋門口互動
    const pp = portalWorldPos();
    obstacles.push({ x: pp.x, z: pp.z, r: 1.4 });
    doors.push({ kind: 'gw-portal', id: 'gw-portal', x: pp.x, z: pp.z - 2.0, face: 0, reach: gwConf.portal.reach });

    const pets = { grounds: grounds.slice(), obstacles: obstacles.slice(), spawn: home.spawn };
    return { grounds, obstacles, doors, spawn: home.spawn, top: home.top, pets, visitPets: null };
  }

  /** 原公路位置改為繪製數學島南岸魔法任意門 */
  function drawVisit() {
    roadGroup.clear();
    visitBridges.clear();
    visitMist.clear();
    roadView = null;
    roadInfo = null;
    visitReach = new Set();
    drawPortal();
  }
  /** 「150 歐巴幣＋60 鑽石」 */
  function roadPriceText(p, sep) {
    const parts = [];
    if (p.coins) parts.push(p.coins + ' ' + (econ.currencyName || '歐巴幣'));
    for (const [code, n] of Object.entries(p.gems || {})) parts.push(n + ' ' + (econ.gems[code]?.name || code));
    return parts.join(sep ?? (R().joiner || '＋'));
  }
  /** 「200 歐巴幣、70 鑽石」：現在有多少 */
  function haveText(w, p) {
    const parts = [(w.coins || 0) + ' ' + (econ.currencyName || '歐巴幣')];
    for (const code of Object.keys(p.gems || {})) parts.push((w.gems[code] || 0) + ' ' + (econ.gems[code]?.name || code));
    return parts.join('、');
  }
  function openRoad() { openGameWorldPortal(); }
  function buildRoad() { return false; }
  const overviewAt = () => (inGameWorld ? { x: 0, z: 0 } : null);
  const visitNote = () => '';
  const otherEnd = (b) => (reach.has(b.from) ? b.to : b.from);

  /** 點浮標、虛線，或站在橋頭按「蓋橋」：打開建設面板 */
  function openBridge(key) {
    const v = bridgeViews.get(key);
    const b = v?.b || plan.find((x) => x.key === key);
    if (!b) return;
    focused = null;
    lastBuilding = null;
    walker.stop();
    const T = B();
    const coin = econ.currencyName || '歐巴幣';
    const fromName = isl(reach.has(b.to) && !reach.has(b.from) ? b.to : b.from)?.name || '';
    const toName = isl(otherEnd(b))?.name || '';
    const price = nextPrice();
    const w = kid ? walletOf(kid) : { coins: 0, gems: {} };
    const pay = canAfford(w, price);
    const step = econ.build.bridge?.step || 0;
    const raised = step > 0 && price.nth >= 2; // 已經蓋過，價錢開始往上加
    const built = v?.kind === 'built' || growing?.key === key;
    const state = built ? 'built' : !canStart(b, reach) ? 'locked' : pay.ok ? 'ready' : 'short';
    const target = isl(otherEnd(b));
    const hasLevels = target && levelsFor(levels, { kid, subject: target.subject }).count > 0;
    if (mode === 'map' && v) rig.focus(new THREE.Vector3(v.line.mid.x, 0, v.line.mid.z), 0.7);
    hud.showBridge({
      title: fill(T.title, { to: toName }),
      body: fill(T.body, { from: fromName, to: toName }) + (hasLevels ? '' : ' ' + fill(T.emptyIsland, { to: toName })),
      note: hasLevels && !built ? fill(T.learnNote, { to: toName }) : '',
      price: fill(T.price, { n: price.coins, coin }),
      have: fill(T.have, { n: w.coins, coin }),
      short: fill(T.short, { n: pay.short.coins, coin }),
      state,
      builtText: T.built,
      lockedText: fill(T.locked, { from: fromName }),
      buildLabel: fill(T.build, { n: price.coins, coin }),
      confirmLabel: fill(T.confirm, { n: price.coins, coin }),
      nthText: raised && state !== 'built' ? fill(T.nth, { n: price.nth }) : '',
      whyLabel: raised && state !== 'built' ? T.why : '',
      onWhy: () => bridgeIntro(() => openBridge(key)),
      onBuild: () => buildBridge(key),
    }, backToAll);
    // 蓋好第 1 座以後，第一次打開建設面板：先跳出說明
    const seenKey = 'bridgeIntro.' + kid;
    if (raised && state !== 'built' && kid && store.get(seenKey) !== '1') {
      store.set(seenKey, '1');
      bridgeIntro(null);
    }
  }

  /** 真的蓋下去：記帳、存到試算表、木板一片一片長出來，蓋好後才能走 */
  function buildBridge(key) {
    const v = bridgeViews.get(key);
    if (!kid || !v || v.kind !== 'site' || growing) return false;
    const price = nextPrice();
    if (!canAfford(walletOf(kid), price).ok || !canStart(v.b, reach)) { openBridge(key); return false; }
    const rec = { id: newEntryId(), at: Date.now(), kind: 'bridge', key, coins: price.coins, gems: price.gems || {} };
    if (!builds.add(kid, rec)) { openBridge(key); return false; }
    try { hooks.onBuild?.(kid, { ...rec, name: isl(v.b.from)?.name + '—' + isl(v.b.to)?.name }); } catch (err) { console.error(err); }
    showWallet();
    hud.close();
    door = null;
    hud.setEnter(null);
    // 虛線換成正在長的橋
    bridgesGroup.remove(v.view.group);
    const nb = makeBridge(v.line, colors, bcfg, key);
    nb.grow(0);
    bridgesGroup.add(nb.group);
    bridgeViews.set(key, { ...v, kind: 'built', view: nb });
    growing = { key, t: 0, view: nb, line: v.line, b: v.b };
    // 鏡頭飛去看橋長出來
    rig.flyTo(new THREE.Vector3(v.line.mid.x, 1, v.line.mid.z), v.line.len * 0.9 + 12, v.line.len * 0.55 + 10);
    return true;
  }
  /** 每一格：橋長出來；長好了就能走、霧散掉、鏡頭回到小公主 */
  function stepGrowing(dt) {
    if (!growing) return;
    growing.t += dt / Math.max(0.2, (growing.road ? rcfg : bcfg).growSeconds);
    growing.view.grow(growing.t);
    const to = growing.road ? '' : otherEnd(growing.b);
    const mist = growing.road ? null : mistGroup.children.find((m) => m.userData.mist === to);
    if (mist) mist.material.opacity = bcfg.mist.opacity * Math.max(0, 1 - growing.t);
    if (growing.t < 1.25) return; // 長好後停一下再回去
    const done = growing;
    const toName = done.road ? '' : isl(to)?.name || '';
    drawBridges(); // 重新算走得到的島（新的島上的橋頭、淡霧也一起更新）
    area = computeArea();
    if (mode === 'walk') rig.follow(playerPoint); else rig.focus(new THREE.Vector3(done.line.mid.x, 0, done.line.mid.z), 0.7);
    hud.flash(done.road ? fill(R().done, { other: otherKid() || '' }) : fill(B().done, { to: toName }), 5000);
    setTimeout(checkCelebrate, 300); // 橋（公路）長好了：恭喜完成第幾座橋
  }
  const showLabels = () => { for (const g of [...islandsGroup.children, ...visitIslands.children]) if (g.userData.label) g.userData.label.visible = mode === 'map'; };

  // ---------- 魔杖蓋的建築、建築擺在哪裡（2026-11-29 第 2 段；engine/craft.js、world/crafts.js、world/craft-mode.js）----------
  /** 這座島的建築擺在哪裡（島自己的座標）：調整過的原本建築、魔杖蓋的、溜索的高台 */
  function islandLayout(code, lay, zips = []) {
    const cell = craftConf.cell;
    const spots = {};
    // 島改了形狀、變大（2026-12-12）：以前擺好的剛好落在海灣裡的，往島中間挪到草地上（建設本裡的位置不改）
    const idef = isl(code);
    const gR = (world.island?.radius || 23.4) * (idef?.size || 1) * 0.84;
    const shp = shapeFor(world.island, code);
    const fit = (p, w, h) => fitCell(p.ci, p.cj, w, h, cell, gR, shp, craftConf.edge || 0);
    for (const kind of ORIGINALS) {
      const p = lay.originals[code + '-' + kind];
      if (!p) continue;
      const d = sizeOf(kind, p.r, craftConf);
      const f = fit(p, d.w, d.h);
      const rc = rectOf(f.ci, f.cj, d.w, d.h, cell);
      spots[kind] = { x: rc.cx, z: rc.cz, ry: turnOf(p.r) };
    }
    const bp = lay.originals[code + '-board'];
    if (bp) {
      const bd = sizeOf('board', bp.r, craftConf);
      const bf = fit(bp, bd.w, bd.h);
      const brc = rectOf(bf.ci, bf.cj, bd.w, bd.h, cell);
      spots.board = { x: brc.cx, z: brc.cz, ry: turnOf(bp.r) };
    }
    const crafts = lay.crafts.filter((c) => c.island === code && craftConf.types[c.type]).map((c) => {
      const t = craftConf.types[c.type];
      const d = dims(t.w, t.h, c.r);
      const cf = fit(c, d.w, d.h);
      const rc = rectOf(cf.ci, cf.cj, d.w, d.h, cell);
      return { target: c.target, type: c.type, x: rc.cx, z: rc.cz, ry: turnOf(c.r), rect: { cx: rc.cx, cz: rc.cz, hw: (t.w * cell) / 2, hh: (t.h * cell) / 2, a: turnOf(c.r) }, size: { w: t.w * cell, d: t.h * cell }, colors: t.colors, name: t.name };
    });
    return { spots, half: (craftConf.originals.w * cell) / 2, crafts, zips };
  }
  /** 重新蓋自己的五座島（建築、樹、石頭）和溜索的鋼索；小公主不動 */
  function buildOwnIslands() {
    craft?.abort();
    playMode?.abort();
    freeMerged(islandsGroup);
    islandsGroup.clear();
    freeMerged(zipGroup);
    zipGroup.clear();
    const lay = kid ? layoutOf(builds.effective(kid)) : { originals: {}, crafts: [], ziplines: [] };
    layoutNow = lay;
    const built = kid ? builds.built(kid) : new Set();
    const zipParts = {};
    const cables = [];
    const zt = craftConf.types.zipline;
    const order = rideOrder(lay.ziplines); // 第 1 座溜索、第 2 座觀光纜車…：照蓋的先後
    for (const z of lay.ziplines) {
      const ride = rideAt(order.get(z.bridge), craftConf);
      const b = plan.find((x) => x.key === z.bridge);
      if (!b || !built.has(b.key)) continue;
      const rr = ziplineRects(lineOf(b), z.side, z.n, craftConf);
      for (const [end, code, rc] of [['a', b.from, rr.a], ['b', b.to, rr.b]]) {
        const d = isl(code);
        const loc = toLocal(rc, d.position[0], d.position[1]);
        (zipParts[code] ||= []).push({ target: z.target, type: 'zipline', ride: ride.code, bridge: b.key, end, x: loc.cx, z: loc.cz, ry: rc.a, rect: loc, size: { w: zt.w * craftConf.cell, d: zt.h * craftConf.cell }, colors: end === 'b' && ride.colors.main2 ? { ...ride.colors, main: ride.colors.main2 } : ride.colors, name: ride.name });
      }
      cables.push([rr.a, rr.b, b.key, ride]);
    }
    for (const def of subjects.islands) {
      const info = levelsFor(levels, { kid, subject: def.subject });
      const g = buildIsland(def, colors, {
        island: world.island,
        village: world.village,
        levelCount: info.count,
        labels: { construction: text.construction, count: text.islandCount },
        paths: pathsFor(def.code),
        stones: { count: harvestConf.stonesPerIsland, colors: harvestConf.colors },
        grass: view.look?.grass,
        layout: islandLayout(def.code, lay, zipParts[def.code] || []),
        board: def.code === (av.homeIsland || 'math') ? {
          w: (craftConf.board?.w || 3) * craftConf.cell,
          h: (craftConf.board?.h || 1) * craftConf.cell,
          home: world.village?.board || { x: 7, z: 7, ry: 0 },
          sign: BD().sign || '💌 留言板',
        } : null,
      });
      g.userData.phase = def.position[0] * 0.3 + def.position[1] * 0.2;
      islandsGroup.add(g);
    }
    // 鋼索：兩頭高台上綁鋼索的地方（世界座標）
    const top = ZIP_TOP(zt.h * craftConf.cell);
    const anchor = (rc) => ({ x: rc.cx + Math.sin(rc.a) * top.z, y: 0.9 + top.y, z: rc.cz + Math.cos(rc.a) * top.z });
    zipInfo.clear();
    for (const [a, b, key, ride] of cables) {
      const link = ride.code === 'zipline' ? null : makeRideLink(ride.code, a, b, ride.colors, 0.9, zt.h * craftConf.cell);
      if (link) { zipGroup.add(link.group); zipInfo.set(key, { ride: ride.code, link, colors: ride.colors }); continue; }
      const cable = makeCable(anchor(a), anchor(b), zt.colors);
      zipGroup.add(cable);
      zipInfo.set(key, { a: anchor(a), b: anchor(b), cable });
    }
    buriedIds = new Set(islandsGroup.children.flatMap((g) => g.userData.walk?.buried || []));
    // 砍掉的樹、撿走的石頭照樣藏起來（換小孩時換成那個小孩的）
    harvestView.attach(islandsGroup, kid ? natureNow().cut.map((c) => c.id) : []);
    showLabels(); // 重畫以後，走路時島的名字牌照樣藏起來
  }
  /** 蓋了建築、調整好位置：重畫島、重算能走的地方（不用整個重來，小公主不回家） */
  function refreshOwn() {
    buildOwnIslands();
    drawBridges();
    area = computeArea();
    showWallet();
  }

  function rebuild() {
    if (inRoom) exitRoom();
    if (inGameWorld) exitGameWorld();
    if (kid) settleAbandonedMatch(kid);
    buildOwnIslands();
    visitIslands.clear();
    drawBridges();
    showWallet();
    syncPrincessStyle();
    placeAtHome();
    rpsUI.close(); // 換小孩：猜拳畫面關掉、女神把飛盤丟回來
    vendFx.abort(); // 換小孩：喝到一半的飲料收掉、飲料效果換成這個小孩的
    vendFx.reset();
    vendCache = null;
    play.reset();
    wandLoan = false;
    applyHeld(); // 這個小孩上次有沒有把飛盤拿在手上
    showLabels();
    hud.setKids(kids, kid, (k) => {
      kid = k; store.set('kid', k); rebuild();
      // 每人一份群島：小公主回到自己的數學島
      if (mode === 'map' && focused) openIsland(focused);
      else { focused = null; lastBuilding = null; hud.close(); if (mode === 'walk') rig.follow(playerPoint, { snap: true }); }
      try { hooks.onKidChange?.(k); } catch (err) { console.error(err); }
    });
  }
  rebuild();

  const byCode = (code) => subjects.islands.find((i) => i.code === code);
  const groupOf = (code) => islandsGroup.children.find((g) => g.userData.island === code);

  /** visit = 姐妹群島上的島：照她的關卡，島名寫「妹妹的數學島」 */
  const shownDef = (def, visit) => (visit ? { ...def, name: fill(R().islandName, { other: otherKid() || '', name: def.name }) } : def);
  const whose = (visit) => (visit ? otherKid() : kid);
  const visitGroupOf = (code) => visitIslands.children.find((g) => g.userData.island === code);

  function openIsland(code, visit = false) {
    const def = byCode(code);
    if (!def || (visit && !otherKid())) return;
    markActive();
    focused = code;
    lastBuilding = null;
    const g = visit ? visitGroupOf(code) : groupOf(code);
    if (mode === 'map' && g) rig.focus(g.position, def.size || 1);
    hud.showIsland(shownDef(def, visit), levelsFor(levels, { kid: whose(visit), subject: def.subject }), subjects.buildings, (kind) => openBuilding(code, kind, visit), backToAll, visit ? visitNote() : '');
  }

  function openBuilding(code, kind, visit = false) {
    const def = byCode(code);
    if (!def || (visit && !otherKid())) return;
    markActive();
    const who = whose(visit);
    let info = levelsFor(levels, { kid: who, subject: def.subject });
    if (!info.count) { openIsland(code, visit); return; }
    focused = code;
    lastBuilding = { code, kind, visit };
    const exam = !visit && kind === 'tower' ? examExtra(def, info) : null; // 期末考（2026-12-14）
    if (!visit && kind !== 'house') info = examInfo(info); // 測驗塔、遊戲帳篷只用期末考範圍內的關（學習卡不鎖）
    const g = visit ? visitGroupOf(code) : groupOf(code);
    if (mode === 'map' && g) rig.focus(g.position, (def.size || 1) * 0.8);
    hud.showBuilding(shownDef(def, visit), kind, subjects.buildings[kind], info, {
      minutes: minutesOf,
      mmss,
      // 在姐妹的島上：不顯示她的成績，也不寫能拿多少歐巴幣
      best: (l) => (visit ? null : progress.get(l.meta.kid, l.meta.id)),
      // 從學習屋去寫測驗：交卷後回到學習屋，剛打開的學習卡馬上看得到
      // 從遊戲帳篷去寫測驗：交卷後回到帳篷，這一關的選擇題馬上放進題庫
      onStart: (l) => { if (!visit && blockedToday(l.meta.id)) return; gate(visit, () => startQuiz(l, { backLabel: kind === 'house' ? text.cards.leave : kind === 'tent' ? text.race.leave : '' })); },
      // 第幾次挑戰、限時打幾折、今天還能寫幾次（在姐妹的島上不顯示）
      tryLine: visit ? null : (l) => tryLine(l),
      mastery: kind === 'tower' && !visit ? masteryExtra(def, info, visit) : null,
      mix: kind === 'tower' && presetsFor(def.subject).length ? mixExtra(def, info, visit) : null,
      towerReward: kind === 'tower' && !visit ? towerReward(def) : null,
      pending: kind === 'tower' && !visit ? {
        list: pendingReviews.list(kid).filter((e) => e.subject === def.subject),
        onOpen: (entry) => quiz.openPendingReview(entry),
      } : null,
      house: kind === 'house' && cardsUI ? houseExtra(code, visit, def.subject) : null,
      tent: kind === 'tent' && raceUI ? tentExtra(def, info, visit) : null,
      visitNote: visit ? visitNote() : '',
      exam,
    }, () => (mode === 'walk' ? backToAll() : openIsland(code, visit))); // 走路模式按返回：回到小公主
  }

  /**
   * 開始一個活動（測驗、學習卡、搶答賽）。在姐妹的島上先跳出提醒「這裡的活動不記成績、不拿歐巴幣和寶石」，按「我知道了，開始」才開始。
   * visitActivity：現在這個活動是不是在她的島上（交卷時看這個決定存不存）。
   */
  let visitActivity = false;
  function gate(visit, go) {
    if (!visit) { visitActivity = false; go(); return; }
    const T = R();
    const vals = { other: otherKid() || '', coin: econ.currencyName || '歐巴幣' };
    hud.showNotice({ title: fill(T.visitTitle, vals), tag: T.visitTag, body: fill(T.visitBody, vals), ok: T.visitGo, cancel: T.visitCancel }, () => { visitActivity = true; go(); });
  }
  const visitResultText = () => fill(R().visitResult, { other: otherKid() || '', coin: econ.currencyName || '歐巴幣' });

  function houseExtra(code, visit = false, subject = '') {
    // 在姐妹的島上：學習卡全部打開
    const { rule, from } = visit ? { rule: 'always', from: 'visit' } : cardRule(subject);
    const T = text.cards;
    return {
      ruleText: fill(T.ruleLine, { rule: T.ruleNames[rule] || rule }) + (from === 'visit' ? '' : from === 'sheet' ? T.ruleFromSheet : T.ruleFromDefault),
      state: (l) => cardState(l, progress.get(l.meta.kid, l.meta.id), rule),
      onCards: (l) => {
        // 打開前再檢查一次，避免清單畫好後規則變了
        if (visit || cardState(l, progress.get(l.meta.kid, l.meta.id), cardRule(subject).rule).open) gate(visit, () => cardsUI.open(safeFresh(l) || l)); // 每次看到新的例題
        else openBuilding(code, 'house');
      },
    };
  }

  /** 遊戲帳篷：規則、題庫、最高紀錄、開始 */
  // ---------- 畫面上的獎賞說明（數字都照 config/economy.json，現在能拿多少照作答紀錄試算） ----------
  const RW = () => text.reward || {};
  const coinName = () => econ.currencyName || '歐巴幣';
  // 還沒到歸零時間時，照歸零後算（不然畫面會全部寫 0）
  const preview = (entry) => previewEarn({ history: kid ? ledger.history(kid) : [], rules: econ, islandOf, entry, now: Math.max(Date.now(), econ.coinsResetAt || 0) });
  /** 0.9 → 9 折、0.85 → 85 折、0 → 沒有 */
  const discountName = (r) => {
    const n = Math.round(r * 100);
    if (n <= 0) return RW().none || '0';
    return (n % 10 === 0 ? n / 10 : n) + ' 折';
  };

  /** 作答畫面最上面：綜合練習錯太多題時，幾分以上拿幾枚（2026-12-26）；不是綜合練習、題數太少拿不到時是空的 */
  function mixCoinNote(l) {
    const T = RW();
    const bands = l?.meta?.id ? mixBands(l.meta.id, l.questions.length, econ) : [];
    return bands.length && T.mixNote ? fill(T.mixNote, { w: econ.wrongRates.length, coin: coinName(), done: econ.manyWrong.done, min: bands.at(-1).min, list: bands.map((b) => fill(T.mixBand, { min: b.min, n: b.coins })).join('、') }) : '';
  }

  /** 綜合練習題數按鈕上面的說明框：歐巴幣怎麼拿，寫給小孩看（2026-12-26 家長要的） */
  function mixHow(presets, idOf) {
    const T = RW().mixHow;
    const { bands, from } = econ.mix;
    if (!T || !bands.length || Date.now() < from) return null;
    const w = econ.wrongRates.length;
    // 例子：第一個「錯太多題還拿得到」的題數，剛好錯 w 題
    const p = presets.find((x) => mixBands(idOf(x), x.count, econ).length);
    const vals = {
      coin: coinName(), per: econ.levelFirstPerfectPerQuestion, first: econ.levelFirstSubmit, w, r1: discountName(econ.wrongRates[1] ?? 0), r2: discountName(econ.wrongRates[2] ?? 0),
      list: bands.map((b) => fill(RW().mixBand, { min: b.min, n: b.coins })).join('、'), min: bands.at(-1).min, ...econ.manyWrong,
      ...(p ? { n: p.count, k: p.count - w, p: points(p.count - w, p.count), c: mixBands(idOf(p), p.count, econ)[0].coins } : {}),
    };
    return { title: fill(T.title, vals), lines: T.lines.map((s) => fill(s, vals)), example: p ? fill(T.example, vals) : '' };
  }

  /** 測驗塔上方：歐巴幣怎麼拿（錯幾題打幾折） */
  function towerReward(def) {
    const T = RW();
    const rates = econ.wrongRates;
    const list = rates.slice(1).map((r, i) => fill(T.wrongRate, { w: i + 1, rate: discountName(r) })).join('、');
    const first = econ.levelFirstSubmit;
    const per = econ.levelFirstPerfectPerQuestion;
    return {
      title: T.towerTitle,
      rule: fill(T.towerRule, { coin: coinName(), first, per, ex: first + per * 7, ex7: per * 7, list, none: rates.length, daily: econ.levelRepeatPerfectDaily, ...econ.manyWrong,
        rate: discountName(econ.repeat.rate), late: discountName(econ.repeat.lateRate), lateFrom: econ.repeat.lateFrom, max: econ.repeat.dailyMax, bonus: econ.mastery.bonus, pbonus: econ.mastery.perfectBonus })
        + (Date.now() >= econ.mix.from && econ.mix.bands.length ? ' ' + fill(T.mixRule, { w: rates.length, list: econ.mix.bands.map((b) => fill(T.mixBand, { min: b.min, n: b.coins })).join('、') }) : '')
        + (exploreOn() ? ' ' + fill(XT().towerRule, exploreVals()) : ''),
      /** 這一關（或綜合練習）現在交卷：全對、錯 1 題、錯 2 題…各會拿多少 */
      coinLine(levelId, total) {
        const vals = rates.map((_, w) => (total - w >= 0 ? preview({ level: levelId, island: def.code, score: total - w, total, kind: 'level', blanks: 0 }).coins : 0));
        const bands = mixBands(levelId, total, econ); // 綜合練習錯太多題看分數
        const many = total >= rates.length ? preview({ level: levelId, island: def.code, score: bands.length ? 0 : total - rates.length, total, kind: 'level', blanks: 0 }).coins : 0;
        if (vals.every((v) => !v) && !many) return T.levelDone;
        const items = [...vals.map((n, w) => (w ? fill(T.wrongItem, { w, n }) : fill(T.perfectItem, { n }))), ...(bands.length ? [fill(T.mixItem, { w: rates.length, n: many, list: bands.map((b) => fill(T.mixBandItem, { min: b.min, n: b.coins })).join('、') })] : total >= rates.length ? [fill(T.manyItem, { w: rates.length, n: many })] : [])].join('・');
        return fill(T.levelLine, { items, coin: coinName() });
      },
    };
  }

  /** 遊戲帳篷：答對的獎賞、今天還能拿多少、最高紀錄的目標 */
  function tentReward(def, id, best) {
    const T = RW();
    const coin = coinName();
    const gem = econ.gems[def.code]?.name || '';
    const p = raceRules().penalty ?? 0;
    const lines = [fill(T.perCorrect, { n: econ.quizGamePerCorrect, coin })];
    if (econ.quizGameNewRecord) lines.push(fill(T.record, { n: econ.quizGameNewRecord, coin }));
    if (gem && econ.gemGameEvery) lines.push(fill(T.gemEvery, { n: econ.gemGameEvery, gem }));
    lines.push(fill(p ? T.wrong : T.wrongNoPenalty, { coin, p }));
    // 正確率門檻、弱點題型（2026-12-07 模組 E）
    if (raceRulesOn()) {
      if (econ.quizGameMinAccuracy > 0) lines.push(fill(T.accuracy, { coin }));
      if (econ.quizGameWeakBonus > 0 && raceConf.weakRate > 0) lines.push(fill(T.weakRace, { r: Math.round(raceConf.weakRate * 10), n: econ.quizGameWeakBonus, coin }));
    }
    const caps = [];
    if (econ.quizGameDailyCap) caps.push(fill(T.capCoins, { cap: econ.quizGameDailyCap, coin }));
    if (gem && econ.gemDailyCapPerIsland) caps.push(fill(T.capGems, { gcap: econ.gemDailyCapPerIsland, gem }));
    if (caps.length) lines.push(caps.join('；'));
    // 探險新關卡（2026-12-04）：每天前幾場照給，之後要先寫完 1 關新關卡或還沒熟練的關
    const xs = exploreOn() && kid ? exploreNow() : null;
    if (xs) lines.push(fill(XT().raceRule, exploreVals()) + (xs.unlocked ? ' ' + XT().raceUnlocked : ''));
    const k = Number(T.exampleCorrect) || 12;
    const a = k * econ.quizGamePerCorrect;
    const g = gem && econ.gemGameEvery ? Math.floor(k / econ.gemGameEvery) : 0;
    const gemPart = g ? fill(T.exampleGem, { g, gem }) : '';
    let example = fill(T.example, { k, a, coin, gems: gemPart });
    if (econ.quizGameNewRecord) example += fill(T.exampleRecord, { b: a + econ.quizGameNewRecord, coin, gems: gemPart });
    let today = '';
    if (econ.quizGameDailyCap) {
      const left = preview({ level: id, island: def.code, score: 1000, total: 1, kind: 'game' }).coins;
      today = left > 0 ? fill(T.todayLeft, { n: left, coin }) : fill(gem ? T.todayFull : T.todayFullNoGem, { coin, gem });
      if (xs && !xs.unlocked && xs.games >= xs.freeGames) today = fill(XT().raceLocked, { coin });
      else if (xs && !xs.unlocked && left > 0) today += ' ' + fill(XT().raceLockedSoon, { n: xs.games, m: xs.freeGames + 1, coin });
    }
    const bestText = best && econ.quizGameNewRecord ? fill(T.bestTarget, { n: best.best, m: best.best + 1, bonus: econ.quizGameNewRecord, coin }) : '';
    return { title: T.tentTitle, lines, example, today, bestText };
  }

  /** 搶答賽正確率門檻、弱點題型（2026-12-07 模組 E）開始了沒（economy.json 的 raceRulesFrom） */
  function raceRulesOn() { return Date.now() >= econ.raceFrom; }
  /** 這一場要從哪些弱點題型出題：{ rate, codeOf, mayBe }；沒有弱點題型、還沒開始、拜訪中回傳 null */
  function raceWeakFor(def, visit) {
    if (visit || !kid || !raceRulesOn() || !(raceConf.weakRate > 0)) return null;
    let codes;
    try { codes = new Set((weakSkillsOf(def)?.weak || []).map((x) => x.code)); } catch (err) { console.error(err); return null; }
    if (!codes.size) return null;
    return {
      rate: raceConf.weakRate,
      codeOf: (q) => { const c = skillOf(q, skillR); return codes.has(c) ? c : ''; },
      mayBe: (s) => (s.kind === 'gen' ? genMayBe(s.type, codes, skillR) : codes.has(skillOf(s.q, skillR))),
    };
  }

  function tentExtra(def, info, visit = false) {
    const T = text.race;
    // 在姐妹的島上：題目用她全部的關卡
    const visitRules = () => ({ ...raceRules(), pool: 'always', from: 'visit' });
    const rules = visit ? visitRules() : raceRules();
    const all = info.groups.flatMap((g) => g.items);
    const recordOf = (l) => progress.get(l.meta.kid, l.meta.id);
    const id = raceId(def.code, raceConf);
    const pool = buildPool(all, recordOf, rules.pool);
    return {
      ruleText: fill(T.tentRules, { s: rules.seconds, p: rules.penalty, pool: T.poolNames[rules.pool] || rules.pool }) + (rules.from === 'visit' ? '' : rules.from === 'sheet' ? T.fromSheet : T.fromDefault),
      poolCount: pool.levels.length,
      best: visit ? null : progress.get(kid, id),
      reward: visit ? null : tentReward(def, id, progress.get(kid, id)),
      state: (l) => poolState(l, recordOf(l), rules.pool),
      onStart() {
        // 按下去那一刻再算一次，避免清單畫好後成績或設定變了
        const r = visit ? visitRules() : raceRules();
        const p = buildPool(all, recordOf, r.pool);
        if (!p.sources.length) { openBuilding(def.code, 'tent', visit); return; }
        const shown = shownDef(def, visit);
        gate(visit, () => {
          if (def.subject === '國語') ensureZhuyinFont();
          raceMeta = { id, kid: visit ? otherKid() : kid, visit, subject: def.subject, grade: p.levels[0].meta.grade || '', name: fill(T.levelName, { island: shown.name }), source: T.title };
          raceUI.open({
            title: fill(T.screenTitle, { island: shown.name }),
            rules: r,
            poolLevels: p.levels.length,
            best: () => (visit ? null : progress.get(raceMeta.kid, id)),
            makeDrawer: () => createDrawer(p.sources, { cfgOf: (s, src) => levelCfg({ meta: { bank: src?.bank } }, genCfg[s] || {}), weak: raceWeakFor(def, visit) }),
            ...raceExtraText(visit),
          });
        });
      },
    };
  }

  /** 搶答賽準備畫面多的規則、弱點題型的標籤（2026-12-07 模組 E） */
  function raceExtraText(visit) {
    if (visit || !raceRulesOn()) return {};
    const T = text.race;
    const coin = coinName();
    const b = econ.quizGameWeakBonus;
    const extraRules = [];
    if (econ.quizGameMinAccuracy > 0) extraRules.push(fill(T.ruleAccuracy, { coin }));
    if (b > 0 && raceConf.weakRate > 0) extraRules.push(fill(T.ruleWeak, { n: b, coin }));
    return { extraRules, weakTag: b > 0 ? fill(T.weakTag, { n: b, coin }) : '', weakRight: b > 0 ? fill(T.rightWeak, { n: b, coin }) : '' };
  }

  /** 一場搶答賽結束：記最高紀錄（progress 的 game-<島>），再交給 hooks（雲端、日後的歐巴幣） */
  function raceDone(result) {
    const m = raceMeta;
    if (m?.visit) return { saved: false, note: visitResultText() }; // 在姐妹的島上：不記成績、不給資源
    if (!m || !shouldRecord(result)) return { saved: false };
    const info = progress.record(m.kid, m.id, result);
    const summary = { ...raceSummary(result, m), id: newEntryId() };
    const baseReward = earn(m.kid, summary, 'game');
    const rewardText = testMode ? [baseReward, TM().noRecord || '（測試模式：不記錄成績與收支）'].filter(Boolean).join(' ') : baseReward;
    try { hooks.onResult?.(summary, info); } catch (err) { console.error(err); }
    // 正確率不到一半、弱點題型（2026-12-07 模組 E）
    const T = text.race;
    const coin = coinName();
    const low = raceLowAccuracy({ at: Date.parse(summary.at) || Date.now(), score: result.score, total: result.total }, econ);
    const lowText = low ? fill(T.lowEnd, { n: result.score, w: result.total - result.score, coin }) : '';
    const weakT = Object.values(result.skills || {}).reduce((a, v) => a + v[0] + v[1], 0);
    let weakText = '';
    if (weakT && !low) weakText = result.weakRight ? fill(T.weakEnd, { t: weakT, n: result.weakRight, b: econ.quizGameWeakBonus, coin }) : fill(T.weakEndNone, { t: weakT });
    return { ...info, rewardText, lowText, weakText };
  }

  // ---------- 出題 ----------

  /** 同一關出一份新題目（關卡檔有 make 的才會變；綜合練習照原本勾的單元重抽） */
  function freshen(l) {
    if (l.meta.mock) return buildMock(l.meta.subject);
    if (l.meta.mix) return buildMix(l.meta.mixUnits, l.meta.mixPreset, l.meta.subject, l.meta.kid);
    return materialize(l, { cfg: genCfg[l.meta.subject] });
  }
  /** 錯題重練（2026-12-07 模組 C）：數學換新數字、題庫題選項換位置而且延後；關掉（on: false）回傳 null 照舊 */
  function remakeRetry(l, wrong) {
    if (retryR.on === false) return null;
    const subject = l.meta.subject;
    const rng = createRng(newSeed());
    const numberGens = new Set(Array.isArray(retryR.numberGens) ? retryR.numberGens : []);
    const noWarmup = new Set(Array.isArray(retryR.noWarmup) ? retryR.noWarmup : []);
    return buildRetryLevel(l, wrong, {
      rng,
      regen: (q) => generateQuestion(q.gen, rng.fork(), { ...levelCfg({ meta: { bank: q.bankId } }, genCfg[subject] || {}), _batch: {}, _batchCount: 1 }),
      isNumberGen: (g) => !/^(en|zh|sci|soc)-/.test(g) || numberGens.has(g),
      canWarmup: (g) => !noWarmup.has(g),
    });
  }
  function safeFresh(l) {
    try { return freshen(l); } catch (err) { console.error(err); hud.showErrors([{ file: l.meta.id, message: err.message }]); return null; }
  }
  function startQuiz(l, opts) {
    // 期末考範圍外的關卡鎖起來（2026-12-14）：只擋關卡檔裡的關（綜合練習照勾的單元）
    if (!visitActivity && levels.some((x) => x.meta.id === l?.meta?.id) && !examOpen(l)) { hud.flash(fill(EX().lockedFlash, { name: examR.name }), 5000); return; }
    // 已經全對的關又要寫：先提醒去補不熟的（2026-12-26）；按「還是要寫」就照樣開始
    if (!opts?.sure) {
      const n = alreadyView(l);
      if (n) { hud.showNotice({ title: n.title, tag: '', body: n.body, ok: n.ok, cancel: n.cancel }, n.go, () => startQuiz(l, { ...opts, sure: true })); return; }
    }
    const fresh = safeFresh(l);
    if (!fresh) return;
    if (visitActivity) { quiz.start(fresh, opts); return; }
    const p = prepareRun(fresh);
    if (p.block) { showBlocked(); return; }
    quiz.start(p.level, opts);
  }

  /** 「這一關你已經全對了」的提醒（2026-12-26；規則 engine/mastery.js 的 alreadyPerfect、engine/exam.js 的 weakNext，文字 text.json 的 repeat.already）；不用提醒就回傳 null */
  function alreadyView(l) {
    const T = RT().already;
    const id = l?.meta?.id;
    if (!T || !id || !kid || visitActivity || testMode || l.meta.mix || l.meta.mock || !examR.plan?.kids?.[kid]?.remindDone || !examNow().lock) return null;
    const src = levels.find((x) => x.meta.id === id);
    if (!src) return null;
    try {
      const byLevel = entriesByLevel();
      if (!alreadyPerfect({ list: byLevel.get(id) || [], m: mOf(src, byLevel), dayStart: dayStart() })) return null;
      const fixItems = examFixItems();
      if (examFixes({ kid, items: fixItems, rules: examR }).some((x) => x.id === id && x.state === 'todo')) return null; // 今天的計畫指定要寫的：熟練了也讓她寫（2026-12-31）
      const weak = weakNext({ kid, items: fixItems, rules: examR, skip: id });
      const plan = weak ? null : examPlan({ kid, items: examPlanItems(), rules: examR });
      const to = weak || plan?.next;
      const dst = to && levels.find((x) => x.meta.id === to.id);
      if (!dst) return null; // 沒有不熟的，也沒有新的：讓她寫
      const code = subjects.islands.find((i) => i.subject === to.subject)?.code || '';
      const vals = { name: src.meta.name, subject: to.subject, level: dst.meta.name };
      return { title: fill(T.title, vals), body: fill(weak ? T.body : T.bodyNew, vals), ok: weak ? T.ok : T.okNew, cancel: T.cancel, go: () => startFix(code, to.id) };
    } catch (err) { console.error(err); return null; }
  }

  // ---------- 重做同一關：第幾次、限時打折、一天幾次（2026-12-01，規則在 engine/economy.js 的 repeatInfo） ----------
  function RT() { return text.repeat || {}; }
  /** 沒打折的限時（分鐘）：綜合練習照選的題數，關卡照關卡檔 */
  function baseMinutesOf(l) { return Number.isFinite(l.meta.baseMinutes) ? l.meta.baseMinutes : l.meta.mix ? l.meta.mixPreset?.minutes || l.meta.minutes : minutesOf(l); }
  /** 秒 → 「6 分 18 秒」「7 分鐘」 */
  const limitText = (sec) => {
    const m = Math.floor(sec / 60);
    const ss = Math.round(sec - m * 60);
    return ss ? fill(RT().minSec, { m, s: ss }) : fill(RT().min, { m });
  };
  const runInfo = (id, who = kid) => repeatInfo({ history: who ? ledger.history(who) : [], levelId: id, rules: econ });
  const rateName = (rate) => (rate < 1 ? fill(RT().off, { rate: discountName(rate) }) : '');
  /** 「想升到精通：全對，而且不到 4 分 54 秒就寫完」：照這一次的限時算；綜合練習、已經精通的沒有（2026-12-24） */
  function goalText(l, sec) {
    if (!kid || testMode || l.meta.mix) return '';
    const g = masterGoal(entriesByLevel().get(l.meta.id) || [], { rules: econ.mastery, limitOf: limitOfFor(l), limit: sec });
    return g ? fill(MT().goal, { t: limitText(g.sec), k: g.left }) : '';
  }
  /** 開始一關前：照第幾次打折限時；今天寫滿了回傳 { block } */
  function prepareRun(l) {
    if (!kid || testMode) return { level: l };
    const info = runInfo(l.meta.id);
    if (l.meta.mock) return info.today ? { block: true, info } : { level: l, info }; // 模擬考：一天 1 次，時間不打折
    if (info.blocked) return { block: true, info };
    const base = baseMinutesOf(l);
    const sec = Math.round(base * 60 * info.rate);
    const tag = fill(RT().tag, { n: info.nth, t: limitText(sec), off: rateName(info.rate) });
    return { level: { ...l, meta: { ...l.meta, baseMinutes: base, minutes: sec / 60, tryText: tag, goalText: goalText(l, sec) } }, info };
  }
  /** 今天寫了好幾次還沒熟練：成績畫面的綠框（2026-12-25；規則 engine/mastery.js 的 restKind，文字 text.json 的 repeat.rest） */
  function restView(l, result) {
    if (l.meta.mock) return mockWeakView(l, result);
    const T = RT().rest;
    if (!T || !kid || testMode || l.meta.mix) return null;
    const today = runInfo(l.meta.id).today;
    const src = levels.find((x) => x.meta.id === l.meta.id) || l;
    const kind = restKind({ today, after: econ.repeat.restAfter, rank: mOf(src, entriesByLevel()).rank, perfect: result.perfect });
    if (!kind) return null;
    if (kind === 'perfect') return { title: T.perfectTitle, body: T.perfectBody };
    const canCards = !!cardsUI && cardState(src, progress.get(src.meta.kid, src.meta.id), cardRule(src.meta.subject).rule).open;
    return {
      title: fill(T.title, { n: today }),
      body: canCards ? T.body : T.noCards,
      go: canCards ? T.go : '',
      unlocked: T.unlocked,
      open: (leave) => cardsUI.open(safeFresh(src) || src, { leave, allKnown: T.allKnown }),
    };
  }
  /** 今天這一關寫滿了：跳提醒，回傳 true */
  function blockedToday(id) {
    if (!kid || testMode || !runInfo(id).blocked) return false;
    showBlocked();
    return true;
  }
  function showBlocked() {
    const T = RT();
    hud.showNotice({ title: T.fullTitle, tag: '', body: T.full, ok: T.fullOk, cancel: '' }, () => {});
  }
  /** 關卡清單每一關底下：「第 3 次挑戰・限時 6 分 18 秒（9 折）・今天還能寫 3 次」 */
  function tryLine(l, base = baseMinutesOf(l)) {
    if (!kid || testMode) return '';
    const T = RT();
    const info = runInfo(l.meta.id);
    if (info.blocked) return { text: T.full, full: true };
    const sec = Math.round(base * 60 * info.rate);
    const left = info.dailyMax ? fill(T.left, { k: info.dailyMax - info.today }) : '';
    return { text: fill(T.line, { n: info.nth, t: limitText(sec), off: rateName(info.rate) }) + left, full: false, goal: goalText(l, sec) };
  }

  // ---------- 熟練度（2026-12-01，規則在 engine/mastery.js） ----------
  function MT() { return text.mastery || {}; }
  /** 這個小孩每一關的測驗紀錄（不含錯題重練、搶答賽），舊到新 */
  function entriesByLevel(who = kid) {
    const out = new Map();
    if (!who) return out;
    const list = ledger.history(who).map(cleanEntry).filter((e) => e && e.kind === 'level').sort((a, b) => a.at - b.at);
    for (const e of list) { if (!out.has(e.level)) out.set(e.level, []); out.get(e.level).push(e); }
    return out;
  }
  /** 一關某一次的限時（秒）：沒打折的限時 × 那一次的折扣（新規則以前不打折） */
  function limitOfFor(l) {
    return (e, before) => {
      const rp = econ.repeat;
      const perfect = before.some((x) => x.score >= x.total);
      const rate = e.at >= econ.repeatFrom && perfect ? (before.length + 1 >= rp.lateFrom ? rp.lateRate : rp.rate) : 1;
      return Math.round(baseMinutesOf(l) * 60 * rate);
    };
  }
  function mOf(l, byLevel, now = Date.now()) { return masteryOf(byLevel.get(l.meta.id) || [], { now, rules: econ.mastery, limitOf: limitOfFor(l) }); }
  /** 今天一早（這台裝置的時區） */
  function dayStart() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  /** 測驗塔的熟練度：每一關的等級、今天推薦哪幾關 */
  function masteryExtra(def, info) {
    const byLevel = entriesByLevel();
    const all = info.groups.flatMap((g) => g.items).filter((l) => l.questions.length);
    const now = Date.now();
    const start = dayStart();
    const states = new Map(all.map((l) => [l.meta.id, mOf(l, byLevel, now)]));
    const rec = recommend(all.map((l) => ({ id: l.meta.id, m: mOf(l, byLevel, start - 1) })), econ.mastery, { keepNew: 1 });
    const doneToday = (id) => (byLevel.get(id) || []).some((e) => e.at >= start);
    const R = econ.mastery;
    return {
      text: MT(),
      rules: R,
      coin: coinName(),
      of: (l) => states.get(l.meta.id) || { rank: 'none', stale: false },
      rec: rec.map((x) => ({ ...x, level: all.find((l) => l.meta.id === x.id), done: doneToday(x.id) })),
      recOf: (l) => rec.find((x) => x.id === l.meta.id) || null,
      // 測驗塔「關卡」分頁排序：今天推薦 → 練習中 → 還沒做 → 不熟 → 熟練 → 精通（2026-12-01 家長決定）
      sorted: sortTowerLevels(
        info.groups.flatMap((g) => g.items.map((level) => ({
          id: level.meta.id,
          level,
          unit: g.title,
          ready: level.questions.length > 0,
          m: states.get(level.meta.id) || { rank: 'none', stale: false },
        }))),
        rec,
      ),
      groups: info.groups.map((g) => ({ title: g.title, items: g.items.filter((l) => l.questions.length) })).filter((g) => g.items.length),
      // 探險新關卡（2026-12-04）：推薦／其他／收起來的熟練精通、這座島的探險進度、今日探險任務
      sections: towerSections(
        info.groups.flatMap((g) => g.items.map((level) => ({
          id: level.meta.id, level, unit: g.title, ready: level.questions.length > 0,
          m: states.get(level.meta.id) || { rank: 'none', stale: false },
        }))),
        rec,
      ),
      explore: exploreExtra(def, all, byLevel),
      weak: weakSkillsOf(def),
      tab: () => store.get('towerTab.' + kid) || 'levels',
      setTab: (t) => store.set('towerTab.' + kid, t),
    };
  }
  /** 這座島的弱點題型（2026-12-07，規則在 engine/skills.js）：還沒學會的、已經學會的 */
  function weakSkillsOf(def) {
    if (!kid || !def) return null;
    const history = ledger.history(kid).map(cleanEntry).filter(Boolean);
    const st = skillStatus(history, { rules: skillR, island: def.code });
    const banks = Object.values(genCfg).find((c) => c?.banks)?.banks || {};
    const named = (x) => ({ ...x, name: skillName(x.code, skillR, banks) });
    return { learnDays: skillR.learnDays, showMax: skillR.showMax, weak: st.weak.map(named), learned: st.learned.map(named) };
  }
  // ---------- 期末考倒數和範圍（2026-12-14 家長 ok；規則在 engine/exam.js，設定在 config/exam.json） ----------
  // 用 function（會提早準備好）：開站時的學習進度、探險、小怪都會用到
  function EX() { return text.exam || {}; }
  function examNow() { return examPhase(Date.now(), examR, calendarConfig?.timeZone || 'Asia/Taipei'); } // 不用 calTz：開站很早就可能用到
  /** 一關的期末考狀態：'in' 範圍內、'out' 範圍外（鎖起來）、'' 沒在鎖 */
  function examState(l) { return levelExamState(l?.meta, examNow(), examR); }
  function examOpen(l) { return examState(l) !== 'out'; }
  /** 只留可以寫的關（期末考範圍外的拿掉） */
  function examInfo(info) {
    if (!examNow().lock) return info;
    const groups = info.groups.map((g) => ({ ...g, items: g.items.filter(examOpen) })).filter((g) => g.items.length);
    return { ...info, groups, count: groups.reduce((a, g) => a + g.items.length, 0) };
  }
  /** 測驗塔：上面的期末考說明、範圍內的小標籤、範圍外變灰的關 */
  function examExtra(def, info) {
    const ph = examNow();
    if (!kid || !ph.lock) return null;
    const sc = scopeOf(kid, def.subject, examR);
    if (!sc) return null;
    const T = EX();
    const off = info.groups.flatMap((g) => g.items.filter((l) => examState(l) === 'out').map((level) => ({ level, unit: g.title })));
    const inCount = info.groups.reduce((a, g) => a + g.items.filter((l) => examState(l) === 'in').length, 0);
    const vals = { name: examR.name, n: ph.days, scope: sc.label };
    return {
      note: fill(ph.phase === 'during' ? T.towerNoteToday : T.towerNote, vals) + (inCount ? '' : ' ' + T.towerNoneYet),
      level: ph.level,
      pill: T.pill || '',
      off,
      offTitle: fill(T.offTitle, { n: off.length, name: examR.name }),
      offLock: fill(T.offLock, { name: examR.name }),
      state: examState,
    };
  }
  /** 倒數卡的「今天要寫幾關、現在輪到哪一科」（2026-12-23；規則 engine/exam.js 的 examPlan） */
  function examPlanItems(now = Date.now()) {
    const byLevel = entriesByLevel();
    return levels.filter((l) => l.meta.kid === kid && l.questions.length).map((l) => {
      const at = (byLevel.get(l.meta.id) || []).map((e) => e.at).filter((t) => t > 0 && t <= now);
      const m = mOf(l, byLevel, now);
      return { subject: l.meta.subject, id: l.meta.id, rank: m.rank, old: oldGood(m), first: at.length ? Math.min(...at) : 0 };
    });
  }
  /** 本來熟練，太久沒寫才降級（不是不會）：倒數卡分開寫（2026-12-29） */
  function oldGood(m) { return !!m.stale && !['good', 'master'].includes(m.rank); }
  function examPlanView() {
    const now = Date.now();
    const items = examPlanItems(now);
    const p = examPlan({ kid, items, now, rules: examR });
    const T = EX().plan;
    if (!p || !T) return null;
    const tips = { tipsTitle: fill(T.tipsTitle, { kid }), tips: T.tips?.[kid] || [] };
    if (p.mode !== 'new') return { title: p.mode === 'all' ? T.allTitle : T.reviewTitle, line: p.todo ? fill(T.todo, p) : T.todoNone, where: p.old ? fill(T.old, p) : '', ...tips };
    const done = p.done >= p.target;
    const codeOf = (subject) => subjects.islands.find((i) => i.subject === subject)?.code || '';
    return {
      title: fill(done ? T.doneTitle : T.title, { target: p.target }),
      target: p.target,
      done: p.done,
      count: fill(T.count, p),
      line: done ? fill(T.doneNow, { label: p.now.label, left: p.now.left }) : T.next,
      where: T.where,
      list: p.list.map((x) => {
        const l = levels.find((y) => y.meta.id === x.id);
        // 練過還沒熟練：今天還沒練滿 2 遍（repeat.restAfter）就再練 1 遍，練滿了明天再補
        const ok = ['good', 'master'].includes(items.find((y) => y.id === x.id)?.rank);
        const more = x.done && !ok && runInfo(x.id).today < (econ.repeat.restAfter || 2);
        return { text: fill(T.list, { subject: x.subject, level: l?.meta.name || '' }), note: !x.done ? '→' : ok ? T.done : more ? T.again : T.tomorrow, id: x.id, code: codeOf(x.subject), done: x.done, press: !x.done || more, more };
      }),
      ...tips,
      go: done ? T.goMore : fill(T.go, { n: p.done + 1 }),
      code: codeOf(p.next.subject),
      id: p.next.id,
      finished: done,
    };
  }
  /** 倒數卡的「今天也要補 1 關」（2026-12-25；規則 engine/exam.js 的 examFix，小提醒 text.json 的 exam.fix） */
  function examFixItems(now = Date.now()) {
    const byLevel = entriesByLevel();
    const start = dayStart();
    return levels.filter((l) => l.meta.kid === kid && l.questions.length).map((l) => {
      const today = (byLevel.get(l.meta.id) || []).filter((e) => e.at >= start && e.at <= now);
      const end = today[today.length - 1];
      return { subject: l.meta.subject, id: l.meta.id, before: mOf(l, byLevel, start - 1), rank: mOf(l, byLevel, now).rank, today: today.length, perfect: !!end && end.score >= end.total };
    });
  }
  function examFixView() {
    const T = EX().fix;
    if (!T) return null;
    const now = Date.now();
    const all = examFixes({ kid, now, rules: examR, items: examFixItems(now) });
    const p = all[0];
    if (!p) return null;
    const codeOf = (subject) => subjects.islands.find((i) => i.subject === subject)?.code || '';
    const l = levels.find((x) => x.meta.id === p.id);
    if (all.length > 1) { // 一天補好幾關（2026-12-29，config/exam.json 的 fixDays）：和「今天要寫幾關」一樣列出來，按一下就開始
      const next = all.find((x) => x.state === 'todo');
      return {
        title: fill(next ? T.titleMany : T.doneMany, { n: all.length }),
        list: all.map((x) => ({
          text: fill(T.level, { subject: x.subject, level: levels.find((y) => y.meta.id === x.id).meta.name }),
          tip: x.state === 'todo' ? fill(T.tip, { tip: fixTip(x.id, T.tips, x.known ? T.known : T.other) }) : '',
          note: x.state === 'todo' ? '→' : x.state === 'good' ? T.markGood : T.markDone,
          id: x.id,
          code: codeOf(x.subject),
          done: x.state !== 'todo',
        })),
        line: T.lineMany,
        go: next ? fill(T.goMany, { k: all.indexOf(next) + 1 }) : '',
        code: next ? codeOf(next.subject) : '',
        id: next?.id || '',
        finished: !next,
      };
    }
    return {
      title: T.title,
      level: fill(T.level, { subject: p.subject, level: l.meta.name }),
      line: p.state === 'todo' ? fill(T.tip, { tip: fixTip(p.id, T.tips, p.known ? T.known : T.other) }) : T[p.state],
      go: p.state === 'todo' ? T.go : '',
      code: codeOf(p.subject),
      id: p.id,
      finished: p.state !== 'todo',
    };
  }
  /** 倒數卡按「去補這一關」：打開那座島的測驗塔，直接開始寫這一關 */
  function startFix(code, id) {
    const l = levels.find((x) => x.meta.id === id);
    openBuilding(code, 'tower');
    if (!l || blockedToday(id)) return;
    gate(false, () => startQuiz(l, { backLabel: '' }));
  }
  // ---------- 期末模擬考（2026-12-25 家長 ok；規則 engine/exam.js 的 examMock、設定 config/exam.json 的 mock、說明 docs/期末考.md） ----------
  function MK() { return EX().mock || {}; }
  /** 這個小孩這一科範圍內可以出題的關卡 */
  const mockLevels = (subject) => { const sc = scopeOf(kid, subject, examR); return sc ? levels.filter((l) => l.meta.kid === kid && l.meta.subject === subject && l.meta.unit && l.meta.make && idInScope(l.meta.id, sc.levels)) : []; };
  /** 代號和綜合練習一樣的寫法（jie-6a-math-mix-25）：歐巴幣照分數給（economy.json 的 mockExam）、不算熟練度，後台也不用改 */
  const mockId = (subject) => { const l = mockLevels(subject)[0]; return l ? l.meta.id.split('-').slice(0, 3).join('-') + '-mix-' + mockCount(subject, examR) : ''; };
  function buildMock(subject) {
    const T = MK();
    const list = mockLevels(subject);
    const units = [...new Set(list.map((l) => l.meta.unit))].map((unit) => ({ unit, levels: list.filter((l) => l.meta.unit === unit) }));
    const { minutes, warnMinutes } = examR.mock;
    const count = mockCount(subject, examR);
    return mixLevel(units, {
      count,
      cfg: genCfg[subject],
      meta: {
        id: mockId(subject), kid, grade: list[0]?.meta.grade, subject, source: T.name, name: fill(T.name, { subject }),
        why: fill(T.why, { scope: scopeOf(kid, subject, examR)?.label || '' }),
        minutes, mixUnits: units.map((u) => u.unit), mixPreset: { count, minutes },
        mock: { warnSec: warnMinutes * 60, warnMin: warnMinutes },
      },
    });
  }
  /** 作答畫面最上面：考幾分拿幾枚（2026-12-26） */
  function mockCoinNote(l) {
    const T = MK();
    const { bands, done } = econ.mockExam;
    return fill(T.coinNote, {
      coin: econ.currencyName || '', full: econ.levelFirstPerfectPerQuestion * l.questions.length, done,
      list: bands.map((b) => fill(T.coinBand, { min: b.min, n: b.coins })).join('、'), min: bands.at(-1)?.min ?? 100,
    });
  }
  /** 倒數卡的模擬考框 */
  function examMockView() {
    const T = MK();
    if (!T.title) return null;
    const ids = Object.fromEntries(examR.mock.days.map((d) => [d.subject, mockId(d.subject)]));
    const m = examMock({ kid, ids, history: ledger.history(kid), rules: examR, preview: testMode });
    if (!m) return null;
    const code = (s) => subjects.islands.find((i) => i.subject === s)?.code || '';
    const n = m.next;
    return {
      title: n ? fill(n.when === 'past' ? T.makeup : T.title, n) : T.doneTitle,
      line: n ? fill(T.line, { n: n.count, m: examR.mock.minutes }) : T.doneLine,
      go: n ? fill(T.go, n) : '',
      code: n ? code(n.subject) : '',
      finished: !n,
      rows: m.rows.map((r) => ({
        today: r.when === 'today',
        name: fill(T.row, { date: datesText([r.date]), week: (EX().scheduleWeek || [])[r.weekday] || '', subject: r.subject }),
        note: r.best !== null ? fill(T.best, { p: r.best }) : r.when === 'today' ? T.today : fill(T.count, { n: r.count }),
        go: r.open && r !== n ? (r.best === null ? T.try : T.again) : '',
        done: r.doneToday ? T.doneToday : '',
        code: code(r.subject),
      })),
    };
  }
  /** 倒數卡按「開始模擬考」：打開那座島的測驗塔，直接開始 */
  function startMock(code) {
    const subject = subjects.islands.find((i) => i.code === code)?.subject;
    let lv;
    try { lv = buildMock(subject); } catch (err) { console.error(err); hud.showErrors([{ file: MK().name, message: err.message }]); return; }
    openBuilding(code, 'tower');
    gate(false, () => {
      const r = prepareRun(lv);
      if (r.block) hud.showNotice({ title: MK().blockedTitle, tag: '', body: MK().blocked, ok: MK().blockedOk, cancel: '' }, () => {});
      else quiz.start(r.level, { backLabel: '' });
    });
  }
  /** 模擬考成績單下面的綠框：錯最多的單元，帶去看學習卡 */
  function mockWeakView(l, result) {
    const T = MK();
    const { weak } = mockReport(result.items, l.meta.mixUnits);
    if (!weak || !kid) return null;
    const src = levels.find((x) => x.meta.id === weak.from);
    const canCards = !!src && !!cardsUI && cardState(src, progress.get(src.meta.kid, src.meta.id), cardRule(src.meta.subject).rule).open;
    return {
      title: fill(T.weakTitle, { unit: weak.name }),
      body: canCards ? T.weakBody : T.weakNoCards,
      go: canCards ? T.weakGo : '',
      unlocked: RT().rest?.unlocked,
      open: (leave) => cardsUI.open(safeFresh(src) || src, { leave, allKnown: T.weakKnown }),
    };
  }
  /** 期末考範圍每科熟練幾關（倒數卡、蓋房子解鎖都用） */
  function examRows() {
    if (!kid) return [];
    const byLevel = entriesByLevel();
    const now = Date.now();
    const items = levels.filter((l) => l.meta.kid === kid && l.questions.length).map((l) => { const m = mOf(l, byLevel, now); return { subject: l.meta.subject, id: l.meta.id, rank: m.rank, old: oldGood(m) }; });
    return examProgress(kid, subjects.islands.map((i) => ({ code: i.code, subject: i.subject })), items, examR);
  }
  // ---------- 蓋房子（2026-12-16 家長 ok；規則 engine/home.js、設定 config/home.json、說明 docs/蓋房子.md） ----------
  function HM() { return text.home || {}; }
  /** 期末考的關卡熟練夠多就解鎖：寫一筆建設本（祝賀和日記跟著 engine/diary.js 的 milestones） */
  function checkHomeUnlock() {
    if (!homeOn || !kid || onVisit) return 0;
    const list = newUnlocks(examRows(), builds.effective(kid), homeR);
    const now = Date.now();
    list.forEach((code, i) => {
      const rec = homeUnlockRecord({ code, at: now + i, id: newEntryId(now + i) });
      if (!rec || !builds.add(kid, rec)) return;
      try { hooks.onBuild?.(kid, { ...rec, name: (HM().unlocks || {})[code] || code }); } catch (err) { console.error(err); }
    });
    return list.length;
  }
  /** 進房間、打開家具或建造面板前先看一次（2026-12-23）：不然會看到「再熟練 0 關」還不能按 */
  function freshHomeUnlock() { try { return checkHomeUnlock(); } catch (err) { console.error(err); return 0; } }
  /** 倒數卡那一行：「🏠 再熟練 N 關期末考的關卡，就能蓋床！」 */
  function homeGoalLine(rows) {
    if (!homeOn || !kid || !homeShare(rows).total) return '';
    const g = nextGoal(rows, builds.effective(kid), homeR);
    if (!g) return HM().allOpen || '';
    if (!g.need) return '';
    return fill(HM().goal, { n: g.need, name: (HM().unlocks || {})[g.code] || g.code });
  }
  /** 魔杖選單的小木屋卡片：{ open, need, built } */
  function homeCabin() {
    if (!homeOn || !kid) return null;
    const b = builds.effective(kid);
    const st = unlockList(examRows(), b, homeR).find((u) => u.code === 'cabin');
    return st ? { open: st.open, need: st.need, built: hasCabin(b) } : null;
  }
  // ---------- 潛水衣的認領（2026-12-17） ----------
  /** 倒數卡那一行：「🤿 期末考熟練度到 50% 可以領潛水衣（現在 N%，還差 M 關）」 */
  function diveGoalLine(rows) {
    if (!kid) return '';
    const st = suitState(rows, builds.effective(kid), diveR);
    if (st.claimed) return diveR.practice.levels ? practiceLine() : '';
    if (!st.total) return '';
    return st.ready ? (DV().examLineReady || '') : fill(DV().examLine, { pct: st.pct, need: st.need });
  }
  let diveClaimOpen = false;
  /** 期末考熟練度到 50%：跳祝賀卡（含氧氣瓶的規則），按「認領」寫一筆建設本 */
  function checkDiveClaim() {
    if (testMode) return false;
    if (diveClaimOpen) return true;
    if (!started || !kid || paused || growing || onVisit || offIsland() || calendar.isOpen() || hudRoot.querySelector('.intro-back')) return false;
    if (!suitState(examRows(), builds.effective(kid), diveR).ready) return false;
    diveClaimOpen = true;
    walker.stop();
    const who = kid;
    showDiveClaim(() => {
      diveClaimOpen = false;
      if (who !== kid || hasSuit(builds.effective(kid))) return;
      const now = Date.now();
      if (!diveSave(diveClaimRecord({ id: newEntryId(now), at: now }), itemOf(DIVE_CODE)?.name || '')) return;
      // 放進快捷列的空格（預設第 7 格已經是潛水衣就不用動）
      const bar = barNow();
      if (slotOf(bar, DIVE_CODE, toyConf.items) < 0) {
        const at = bar.findIndex((c) => !c);
        if (at >= 0) saveBar(assignSlot(bar, at, DIVE_CODE, toyConf.items));
      }
      syncHotbar(true);
      const at = slotOf(barNow(), DIVE_CODE, toyConf.items);
      hud.flash(fill(at >= 0 ? (touch ? DV().claimedTouch : DV().claimed) : DV().claimedNoKey, { n: at >= 0 ? slotLabel(at) : '' }), 7000);
      refreshDiary();
      setTimeout(checkCelebrate, 600);
    });
    return true;
  }
  /** 祝賀卡：標題、說明、氧氣瓶的規則 4 條、「認領」 */
  function showDiveClaim(onClaim) {
    const T = DV();
    const back = document.createElement('div');
    back.className = 'intro-back';
    const box = document.createElement('section');
    box.className = 'intro dive-claim';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', T.claimTitle || '');
    const add = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; box.append(e); return e; };
    const pic = add('div', 'dive-pic');
    pic.append(itemPicture(itemOf(DIVE_CODE), 96));
    add('h2', '', T.claimTitle || '');
    add('p', 'intro-lead', T.claimBody || '');
    add('h3', 'dive-rules-title', T.rulesTitle || '');
    const ul = add('ul', 'dive-rules');
    for (const r of diveRuleLines()) { const li = document.createElement('li'); li.textContent = r; ul.append(li); }
    const row = add('div', 'notice-actions');
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn intro-ok';
    ok.textContent = T.claimBtn || '';
    row.append(ok);
    back.append(box);
    hudRoot.append(back);
    ok.addEventListener('click', () => { back.remove(); onClaim(); });
    setTimeout(() => ok.focus(), 50);
  }
  /** 倒數卡上的內容 */
  function examView() {
    const ph = examNow();
    const T = EX();
    const vals = { name: examR.name, n: ph.days, dates: datesText(examR.dates) };
    const rows = examRows();
    const big = ph.phase === 'before' ? fill(T.daysLeft, vals) : ph.phase === 'during' ? (ph.last ? T.lastDay : ph.nth ? T.today : T.between) : fill(T.afterTitle, vals);
    const sched = ph.phase === 'after' ? [] : examSchedule(kid, ph.today, examR); // 哪一天考什麼（2026-12-24）
    return {
      level: ph.level,
      phase: ph.phase,
      kicker: fill(T.kicker, vals),
      big,
      bigNote: ph.phase === 'before' ? (T.bigNote || '') : '',
      dates: sched.length && sched.length === examR.dates.length ? '' : fill(T.datesLine, vals), // 日程表每天都有寫，就不用再寫一次日期
      scheduleTitle: T.scheduleTitle || '',
      schedule: sched.map((d) => ({
        when: d.when,
        day: fill(T.scheduleDay, { date: datesText([d.date]), week: (T.scheduleWeek || [])[d.weekday] || '' }),
        subjects: d.subjects,
        tag: (T.scheduleWhen || {})[d.when] || '',
      })),
      mine: myPlan(kid, ph.today, examR), // 小孩自己的複習進度表（2026-12-31）
      mineTitle: T.mineTitle || '',
      body: ph.phase === 'after' ? fill(T.afterBody, vals) : ph.lock ? fill(T.lockHint, vals) : '',
      plan: ph.phase === 'after' ? null : (() => { try { return examPlanView(); } catch (err) { console.error(err); return null; } })(), // 今天要寫幾關（2026-12-23）
      fix: ph.phase === 'after' ? null : (() => { try { return examFixView(); } catch (err) { console.error(err); return null; } })(), // 今天也要補 1 關（2026-12-25）
      mock: ph.phase === 'after' ? null : (() => { try { return examMockView(); } catch (err) { console.error(err); return null; } })(), // 期末模擬考（2026-12-25）
      rows: ph.phase === 'after' ? [] : rows,
      ranks: { names: { ...MT().names, old: MT().stale || '' }, icons: { ...MT().icons, old: T.oldIcon || '' } },
      rowText: T.rowText || '',
      oldText: T.oldText || '',
      prep: T.preparing || '',
      goLabel: T.go || '',
      close: ph.phase === 'after' ? T.afterOk : T.later,
      home: ph.phase === 'after' ? '' : (() => { try { return homeGoalLine(rows); } catch (err) { console.error(err); return ''; } })(),
      dive: ph.phase === 'after' ? '' : (() => { try { return diveGoalLine(rows); } catch (err) { console.error(err); return ''; } })(), // 潛水衣（2026-12-17）
    };
  }
  /**
   * 倒數卡按了「去寫」「去補這一關」：後面可能還有公告、每日登入、祝賀要跳，等它們都關掉再帶小孩過去（2026-12-25；以前一有公告就不會過去）。
   * 換小孩、自己打開別的畫面、等超過 3 分鐘就算了。
   * 2026-12-28 小孩說按了沒反應：按的時候測驗塔（或商店）的面板本來就開著，以前會當成「自己打開別的畫面」而放棄。
   * 現在先把舊的面板關掉再等，並且馬上寫「馬上帶你過去！」（quiet：不寫，領獎時才不會蓋掉「拿到幾枚」）。
   */
  function examGo(who, go, quiet = false) {
    if (hud.isOpen() && !hud.introOpen()) backToAll();
    if (craft?.active()) craft.cancel(); // 正在蓋東西、調整位置：先收起來
    if (!quiet && EX().going) hud.flash(EX().going, 2500);
    let clear = 0;
    let left = 600;
    const tick = () => {
      left -= 1;
      if (left <= 0 || kid !== who || (hud.isOpen() && !hud.introOpen())) return; // 跳出來的卡片也算 isOpen，要等它關掉，不能放棄（2026-12-26）
      clear = calendar.isOpen() || document.querySelector('.cal-dialog, .intro-back, .pet-gift') ? 0 : clear + 1;
      if (clear >= 3) go(); else setTimeout(tick, 300); // 一張關掉到下一張跳出來中間有空檔，連續三次都沒有才算
    };
    setTimeout(tick, 300);
  }
  let examOpenNow = false;
  const examSeen = new Set(); // 這次進故事島已經跳過倒數卡的小孩（每次進來都跳）
  /** 進故事島先跳期末考倒數（排在版本公告前面）；考完 afterDays 天內跳一次「辛苦了」。回傳 true 表示跳出來了 */
  function checkExam(force = false) {
    if (testMode && !force) return false; // 測試模式不自己跳；按小牌子可以打開（模擬考先試寫）
    if (examOpenNow) return true;
    if (!news?.exam || !started || !kid || paused || growing || calendar.isOpen() || hudRoot.querySelector('.intro-back') || playMode?.active()) return false;
    if (!force && hud.isOpen()) return false;
    const ph = examNow();
    if (ph.phase !== 'before' && ph.phase !== 'during' && ph.phase !== 'after') return false;
    if (!examSubjects(kid, subjects.islands, examR).length) return false;
    if (!force) {
      if (examSeen.has(kid)) return false;
      if (ph.phase === 'after' && store.get(afterKey(examR) + '.' + kid)) return false;
    }
    examSeen.add(kid);
    if (ph.phase === 'after') store.set(afterKey(examR) + '.' + kid, '1');
    examOpenNow = true;
    walker.stop();
    news.exam(examView(), (code, id) => examGo(kid, () => (id === 'mock' ? startMock(code) : id ? startFix(code, id) : openBuilding(code, 'tower'))), () => { examOpenNow = false; setTimeout(checkCelebrate, 300); });
    return true;
  }
  // 日曆下面的小牌子「📅 期末考 29 天」：點了再打開倒數卡
  const examChip = document.createElement('button');
  examChip.type = 'button';
  examChip.className = 'exam-chip';
  examChip.hidden = true;
  examChip.addEventListener('click', () => { if (!examOpenNow && !checkExam(true) && EX().busy) hud.flash(EX().busy, 3000); }); // 現在不能打開（例如正在玩設施）：說為什麼，不要沒反應
  hudRoot.append(examChip);
  function syncExamChip() {
    const ph = examNow();
    const show = !!kid && !offIsland() && !!calendarRoot && calendarRoot.offsetParent !== null && (ph.phase === 'before' || ph.phase === 'during') && examSubjects(kid, subjects.islands, examR).length > 0;
    examChip.hidden = !show;
    if (!show) return;
    const T = EX();
    const label = ph.phase === 'before' ? fill(T.chip, { name: examR.name, n: ph.days }) : fill(T.chipToday, { name: examR.name });
    if (examChip.textContent !== label) examChip.textContent = label;
    examChip.dataset.level = ph.level;
    examChip.style.left = calendarRoot.offsetLeft + 'px';
    examChip.style.top = (calendarRoot.offsetTop + calendarRoot.offsetHeight + 6) + 'px';
  }
  setInterval(() => { try { syncExamChip(); } catch (err) { console.error(err); } }, 1000);

  // ---------- 錯題小怪（2026-12-07 模組 B；規則在 engine/monsters.js，3D 在 world/monster3d.js，戰鬥畫面借 world/quiz-ui.js 的戰鬥模式） ----------
  function MON() { return text.monster || {}; }
  /** 錯題小怪開始了沒（economy.json 的 monsterRulesFrom） */
  function monsterOn() { return !!kid && Date.now() >= econ.monsterFrom && monR.maxPerIsland > 0; }
  // 用 function（會提早準備好）：開站時已經收服的海洋寵物，日記和祝賀（seaMilestones）比這一行早就要用到題型名字（2026-12-09 畫面檢查發現）
  function monBanks() { return Object.values(genCfg).find((c) => c?.banks)?.banks || {}; }
  /** 這個小孩在這座島的全部關卡 */
  function islandLevelsFor(def, who = kid) {
    const info = levelsFor(levels, { kid: who, subject: def.subject });
    return (info.groups || []).flatMap((g) => g.items).filter(examOpen); // 期末考範圍外的不出小怪題（2026-12-14）
  }
  // ---------- 2026-12-12 家長改：小怪不綁題型，五種各 1 隻、隨機分到科目（英語、數學為主），同一種連勝 3 次收服 ----------
  // 用 function（會提早準備好）：開站時日記、海洋寵物（seaMilestones、seaOwned）比這幾行早就要用到
  function speciesCodes() { return seaR.species.map((x) => x.code); }
  function speciesInfo(c) { return seaR.species.find((x) => x.code === c) || { code: c, name: c }; }
  /** 這座島出得了小怪的題目嗎（出一次就記住） */
  function canFightIsland(def) {
    const k = kid + '|' + def.code;
    if (!monFightCache.has(k)) {
      let ok = false;
      try { ok = !!battleQuestions(def); } catch (err) { console.error(err); }
      monFightCache.set(k, ok);
    }
    return monFightCache.get(k);
  }
  /** 抽一座島給這種小怪：照科目的機率（config/monsters.json 的 weights），出不了題目的島不抽 */
  function rollIsland(species) {
    const defs = subjects.islands.filter((d) => canFightIsland(d));
    // 科目用島的代號（english、math…，和 weights 一樣）
    const subj = pickSubject([...new Set(defs.map((d) => d.code))], stR.weights, Math.random());
    const pick = defs.filter((d) => d.code === subj);
    const def = pick[Math.floor(Math.random() * pick.length)] || null;
    let m = monSpawn.get(kid);
    if (!m) { m = {}; monSpawn.set(kid, m); }
    m[species] = def ? def.code : '';
    return m[species];
  }
  function spawnIsland(species) {
    const m = monSpawn.get(kid);
    return m && species in m ? m[species] : rollIsland(species);
  }
  /** 收服過的（照動物收服的）：[{ species, at }]，連勝從收服以後重新算 */
  function speciesCatches() {
    const { active, released } = seaPets(builds.effective(kid), seaR);
    const codes = speciesCodes();
    return [...active, ...released].filter((p) => codes.includes(p.code)).map((p) => ({ species: p.code, at: p.at }));
  }
  /** 每一種小怪的連勝：{ 動物: { n, ready, today } } */
  function streaksNow() {
    const history = ledger.history(kid).map(cleanEntry).filter(Boolean);
    return monsterStreaks(history, { species: speciesCodes(), from: econ.monsterStreakFrom, catches: speciesCatches(), need: stR.streak, now: Date.now() });
  }
  /** 出一場小怪的 3 題：這座島（科目）的題目，有弱點題型先出弱點題型；出不了回傳 null */
  function battleQuestions(def) {
    const sources = monsterSources(islandLevelsFor(def));
    if (!sources.length) return null;
    const rng = createRng(newSeed());
    let prefer = [];
    try {
      const history = ledger.history(kid).map(cleanEntry).filter(Boolean);
      prefer = skillStatus(history, { rules: skillR, island: def.code }).weak.map((w) => w.code);
    } catch (err) { console.error(err); }
    return buildMixedBattle(sources, {
      rules: monR,
      skillRules: skillR,
      keyOf: questionKey,
      prefer,
      mayBe: (src, codes) => genMayBe(src.type, codes, skillR),
      make: (src) => generateQuestion(src.type, rng.fork(), { ...levelCfg({ meta: { bank: src.bank } }, genCfg[src.subject] || {}), _batch: {}, _batchCount: 1 }),
    });
  }
  /** 這座島現在上岸的小怪：[{ code: 動物, species, n, ready, today }] */
  function monstersOf(def) {
    if (!monsterOn() || !def) return [];
    const st = streaksNow();
    const out = [];
    for (const c of speciesCodes()) {
      if (spawnIsland(c) !== def.code) continue;
      const s = st[c] || { n: 0, ready: false, today: false };
      out.push({ code: c, species: speciesInfo(c), ...s });
    }
    return out;
  }
  /** 全部島上的小怪，給 3D 畫（位置、草地大小從島來） */
  function monsterList() {
    if (!monsterOn() || offIsland()) return [];
    const out = [];
    const colors = monstersConfig?.look?.colors || {};
    const T = MON();
    for (const def of subjects.islands) {
      const g = islandsGroup.children.find((x) => x.userData.island === def.code);
      if (!g) continue;
      const wa = walkAreaOf(g);
      for (const m of monstersOf(def)) {
        const vals = { species: m.species.name, n: m.n, need: stR.streak };
        out.push({
          key: def.code + '|' + m.code, code: m.code, island: def.code, name: m.species.name, waiting: m.ready,
          waitSign: T.readySign || '', today: !!m.today, door: fill(m.ready ? T.readyDoor : T.streakDoor, vals),
          days: m.n, need: Math.max(0, stR.streak - m.n), scale: monR.scales[0], color: colors[def.code] || '#8fd4f5', species: m.code,
          cx: wa.cx, cz: wa.cz, grassR: wa.grassR, shape: wa.shape || null, top: wa.top,
          obstacles: [...wa.obstacles, ...wa.trees, ...wa.stones], reachable: reach.has(def.code),
        });
      }
    }
    return out;
  }
  /** 重算島上的小怪（剛打完、正在跳回海裡的時候先不動） */
  function refreshMonsters() {
    monView.group.visible = !offIsland();
    if (pendingFlee) return;
    try { monView.sync(monsterList()); } catch (err) { console.error(err); }
  }
  /** 這一場挑戰（給 world/quiz-ui.js 的戰鬥模式）。m：monstersOf 的一隻 */
  function monsterLevel(def, m) {
    const qs = battleQuestions(def);
    if (!qs) return null;
    const name = m.species.name;
    const color = monstersConfig?.look?.colors?.[def.code] || '#8fd4f5';
    const T0 = MON();
    const vals = { species: name, n: m.n, need: stR.streak, left: Math.max(0, stR.streak - m.n) };
    const T = { ...T0, start: fill(m.today ? T0.streakStartToday : T0.streakStart, vals) };
    // 2026-12-15：3 題都是學會了的題目 → 打贏只有 monsterLearnedWin；開場就跟小孩說，還有什麼叫「學會」
    const skills = battleSkills(qs, skillR);
    let allKnown = false;
    try {
      const history = ledger.history(kid).map(cleanEntry).filter(Boolean);
      allKnown = Date.now() >= (econ.monsterLearnedFrom ?? Infinity) && battleAllKnown(skills, skillKnow(history, { rules: skillR }));
    } catch (err) { console.error(err); }
    const coin = coinName();
    const cv = { coin, full: econ.monsterWin, daily: econ.monsterDailyFull, extra: econ.monsterExtraWin, known: econ.monsterLearnedWin, d: skillR.learnDays };
    const coinLine = Date.now() >= (econ.monsterLearnedFrom ?? Infinity) ? fill(allKnown ? T0.coinKnown || '' : T0.coinFull || '', cv) : '';
    const learnLine = coinLine ? fill(T0.learnHow || '', cv) : '';
    lastMonLv = {
      meta: {
        id: speciesLevelId(m.code, def.code), kid, grade: islandLevelsFor(def)[0]?.meta.grade || '', subject: def.subject, source: T.source || '',
        name: fill(T.streakTitle || T.title, { ...vals, name }),
        battle: {
          code: m.code, island: def.code, key: def.code + '|' + m.code, name, n: m.n, today: m.today, text: T,
          skills, allKnown, coinVals: cv,
          head: (state) => battleHead({ name, color, state, T, fill, coinLine, learnLine }),
          // 打到一半按「離開」：已經答錯 1 題就算打輸（連勝歸零），一題都沒錯就不算（2026-12-12）
          onBack: (st) => { if (st?.left && Array.isArray(st.hits) && st.hits.includes(false)) monsterLeaveLoss(lv, st.hits); monsterBack(); },
        },
      },
      questions: qs,
    };
    const lv = lastMonLv;
    return lastMonLv;
  }
  /** 走到小怪旁邊按「挑戰」、或點小怪（連勝滿了直接問要不要收服） */
  function startMonster(island, code) {
    if (!monsterOn() || quiz.open) return false;
    const def = subjects.islands.find((i) => i.code === island);
    const m = def ? monstersOf(def).find((x) => x.code === code) : null;
    if (!m) { hud.flash(MON().gone || '', 3000); monRefreshAt = 0; return false; }
    if (m.ready) return openCatch(island, code);
    const lv = monsterLevel(def, m);
    if (!lv) { hud.flash(MON().noQuestions || '', 3000); return false; }
    walker.stop();
    if (hud.isOpen()) backToAll();
    lastBuilding = null;
    quiz.start(lv);
    return true;
  }
  /** 舊的「岸邊學會了的小怪」已經拿掉（2026-12-12），留著名字給舊的按鈕 */
  function startLearned(island, code) { return startMonster(island, code); }
  /** 一場挑戰結束：記作答紀錄（打贏才記題型對錯）、算歐巴幣、連勝、交卷畫面的字 */
  function monsterDone(result, level) {
    const b = level.meta.battle;
    const T = MON();
    const coin = coinName();
    const win = monsterWon(result);
    const summary = { ...resultSummary(result, level), id: newEntryId(), kind: 'monster', score: Math.floor(result.score) };
    if (win && b.skills) summary.skills = b.skills;
    const rewardText = earn(summary.kid, summary, 'monster');
    try { hooks.onResult?.(summary, null); } catch (err) { console.error(err); }
    const backLabel = T.back || '';
    const now = streaksNow()[b.code] || { n: 0, ready: false };
    const vals = { species: b.name, n: now.n, need: stR.streak, left: Math.max(0, stR.streak - now.n), stars: '★'.repeat(now.n) + '☆'.repeat(Math.max(0, stR.streak - now.n)) };
    pendingFlee = b.key;
    if (!win) {
      const lines = [b.today ? fill(T.streakLoseToday, vals) : (b.n > 0 ? fill(T.streakReset, vals) : ''), T.loseBody].filter(Boolean);
      return {
        battle: {
          title: fill(T.streakLoseTitle, vals),
          stamp: fill(T.loseStamp, { n: summary.score, t: summary.total }),
          lines,
          backLabel,
        },
      };
    }
    const lines = [rewardText || fill(T.winNoCoin, { coin })];
    if (b.allKnown && b.coinVals) lines.push(fill(T.knownWinNote || '', b.coinVals));
    if (now.ready) { lines.push(fill(T.streakReady, vals)); pendingCatch = { island: b.island, code: b.code }; }
    else if (b.today) lines.push(fill(T.streakToday, vals));
    else lines.push(fill(T.streakWin, vals));
    if (testMode) lines.push(TM().noRecord || '');
    return { battle: { title: fill(now.ready ? T.streakReadyTitle : T.streakWinTitle, vals), stamp: T.winStamp, lines: lines.filter(Boolean), backLabel } };
  }
  /** 打到一半離開、已經答錯過：記一筆打輸（連勝歸零、不給歐巴幣），小怪游走換一座島 */
  function monsterLeaveLoss(level, hits) {
    try {
      const b = level.meta.battle;
      const right = hits.filter(Boolean).length;
      const result = { at: new Date().toISOString(), score: right, total: level.questions.length, used: 0, limit: 0, timeUp: false, retry: false, items: [] };
      const summary = { ...resultSummary(result, level), id: newEntryId(), kind: 'monster', score: right };
      earn(summary.kid, summary, 'monster');
      try { hooks.onResult?.(summary, null); } catch (err) { console.error(err); }
      pendingFlee = b.key;
    } catch (err) { console.error(err); }
  }
  /** 從戰鬥畫面回到島上：小怪跳回海裡，同一種重新抽一座島上岸；連勝滿了問要不要收服 */
  function monsterBack() {
    const key = pendingFlee;
    const c = pendingCatch;
    pendingCatch = null;
    const code = key ? key.split('|')[1] : '';
    const after = () => {
      pendingFlee = null;
      if (code && !c) rollIsland(code);
      monRefreshAt = 0;
      if (c) setTimeout(() => openCatch(c.island, c.code), 300);
      else setTimeout(checkCelebrate, 300);
    };
    if (c) { after(); return; }
    if (!key) { monRefreshAt = 0; setTimeout(checkCelebrate, 300); return; }
    if (!monView.flee(key, after)) after();
    else hud.flash(MON().fleeFlash || '', 3000);
  }
  /** 收服的日記和祝賀：「收服了『修辭』小怪！」 */
  function monsterMilestones() {
    if (!kid || !Number.isFinite(econ.monsterFrom)) return [];
    const T = MON();
    if (!T.catchTitle) return [];
    const history = ledger.history(kid).map(cleanEntry).filter(Boolean);
    return monsterCatches(history, skillR).filter((c) => c.at >= econ.monsterFrom && c.at < econ.monsterStreakFrom).map((c) => { // 2026-12-12 以後不再用「學會了收服」
      const d = localDate(c.at, calTz);
      const vals = { m: d.month, d: d.day, name: skillName(c.code, skillR, monBanks()), island: islandNames[c.island] || '' };
      return { id: c.id, at: c.at, day: d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0'), art: 'login', title: fill(T.catchTitle, vals), body: fill(T.catchBody, vals), line: fill(T.catchDiary, vals) };
    });
  }
  /** 有小怪的島（給今日探險任務寫「小怪在：數學島、英語島」） */
  function monsterIslands() {
    if (!monsterOn()) return [];
    return subjects.islands.filter((def) => { try { return monstersOf(def).length > 0; } catch { return false; } });
  }
  // ---------- 收服小怪當海洋寵物（2026-12-09 家長決定；規則在 engine/seapets.js，模型在 avatar/sea-creatures.js） ----------
  /** 十六進位顏色變深（k < 1）或變淺（k > 1） */
  function seaShade(hex, k) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))).toString(16).padStart(2, '0')).join('');
  }
  /** 這個小孩到今天，海洋寵物共吃了多少木材石材 */
  function seaFeeOf(k) {
    return k ? seaFees({ builds: builds.effective(k), rules: seaR, now: Date.now(), timeZone: calTz }) : { wood: 0, stone: 0, pets: [] };
  }
  /** 木材或石材是負的：海洋寵物沒力氣（測試模式有充裕的建材，不會沒力氣） */
  function seaTiredNow() { return !!kid && seaHungry(materialsNow()); }
  /** 這種題型是在哪座島寫的（照作答紀錄最後一次有這種題型的那一筆） */
  function islandOfSkill(history, code) {
    for (let i = history.length - 1; i >= 0; i--) { const e = history[i]; if (e?.skills && e.skills[code] && e.island) return e.island; }
    return homeCode;
  }
  /** 海洋寵物是在哪座島收服的：照動物收服的看收服前最後一場那種小怪在哪座島；舊的照題型 */
  function islandOfSea(history, p) {
    if (seaIslandOf.has(p.key)) return seaIslandOf.get(p.key);
    if (!speciesCodes().includes(p.code)) return islandOfSkill(history, p.code);
    let best = null;
    for (const e of history) {
      if (e?.kind === 'monster' && e.island && Number(e.at) <= p.at && speciesOfLevel(e.level, speciesCodes()) === p.code && (!best || e.at > best.at)) best = e;
    }
    return best ? best.island : homeCode;
  }
  /** 海洋寵物的樣子（給 avatar/pet.js 的 makePet：look 'sea'）。顏色照那座島 */
  function seaLook(species, island) {
    const body = monstersConfig?.look?.colors?.[island] || '#8fd4f5';
    const tudog = petConf.breeds.find((b) => b.code === 'tudog')?.speed || 1;
    return {
      code: 'sea-' + species.code, name: species.name, look: 'sea', species: species.code, size: seaR.size,
      speed: seaR.landSpeed * tudog, voice: seaR.voice, say: seaR.say,
      colors: { body, dark: seaShade(body, 0.8), light: seaShade(body, 1.3), eye: '#3d2a35' },
    };
  }
  /** 這個小孩現在養的海洋寵物（樣子和 ownedPets 的一隻一樣，多了 sea、island、base） */
  function seaOwned() {
    if (!kid) return [];
    const list = builds.effective(kid);
    const pals = petPalettes(list);
    const hist = ledger.history(kid);
    return seaPets(list, seaR).active.map((p) => {
      const island = islandOfSea(hist, p);
      const base = seaLook(p.species, island);
      const palette = pals.get(p.key) || 0;
      return { code: p.code, key: p.key, name: p.name, breed: p.species.name, species: p.species, at: p.at, palette, base, look: recolored(base, palette, petConf), sea: true, island };
    });
  }
  const seaLaterKey = () => 'seaLater.' + kid;
  /** 按過「下次再說」的題型：{ 題型: 'YYYY-M-D' }（這台裝置；隔天就再來） */
  const seaLaterMap = () => { const m = readJSON(seaLaterKey()); return m && typeof m === 'object' ? m : {}; };
  const todayStr = () => { const d = localDate(Date.now(), calTz); return d.year + '-' + d.month + '-' + d.day; };
  /** 舊的「學會了在岸邊等」已經拿掉（2026-12-12）：連勝滿了的小怪直接在 monstersOf 裡（ready） */
  function waitingOf() { return []; }
  /** 連勝滿了：問要不要收服（取名字）；「下次再說」連勝留著，小怪游回海裡、換一座島上岸 */
  function openCatch(island, code) {
    if (!monsterOn() || quiz.open || !kid) return false;
    const T = MON();
    const def = subjects.islands.find((i) => i.code === island);
    const m = def ? monstersOf(def).find((x) => x.code === code && x.ready) : null;
    if (!m) { hud.flash(T.gone || '', 3000); monRefreshAt = 0; return false; }
    walker.stop();
    if (hud.isOpen()) backToAll();
    const vals = { name: m.species.name, species: m.species.name, wood: seaR.fee.wood, stone: seaR.fee.stone, need: stR.streak };
    if (catchState(ownedItems(builds.effective(kid)), seaR) !== 'ready') { hud.flash(fill(T.catchNeedTools, vals), 6000); return false; }
    const n = seaPets(builds.effective(kid), seaR).active.length;
    Object.assign(vals, { n, tw: (n + 1) * seaR.fee.wood, ts: (n + 1) * seaR.fee.stone });
    const who = kid;
    const key = island + '|' + code;
    shop.showCatch({
      look: { ...seaLook(m.species, island), size: 1 },
      title: fill(T.streakCatchAsk, vals),
      lines: [fill(T.streakCatchLead, vals), fill(T.catchFee, vals), n ? fill(T.catchTotal, vals) : '', T.streakLaterNote || ''].filter(Boolean),
      chips: [fill(T.catchChip, vals)],
      max: seaR.nameMax,
      okText: T.catchOk || '收服！',
      cancelText: T.catchLater || '下次再說',
    }, (nm) => { if (who === kid) catchSea(island, code, nm); }, () => {
      if (who !== kid) return;
      const done = () => { rollIsland(code); monRefreshAt = 0; };
      if (monView.flee(key, done)) hud.flash(fill(T.streakLaterFlash, vals), 3500);
      else done();
    });
    return true;
  }
  /** 收服：記到建設本（寵物，不花錢），小怪跳回海裡，變成海洋寵物在海裡游；連勝歸零 */
  function catchSea(island, code, name) {
    if (!kid) return false;
    const rec = catchRecord({ id: newEntryId(), at: Date.now(), code, name, builds: builds.effective(kid), rules: seaR });
    if (!rec || !builds.add(kid, rec)) { hud.flash(MON().gone || '', 3000); monRefreshAt = 0; return false; }
    try { hooks.onBuild?.(kid, { ...rec }); } catch (err) { console.error(err); }
    seaIslandOf.set(rec.key, island);
    const sp = speciesOf(code, seaR);
    const done = () => { rollIsland(code); monRefreshAt = 0; };
    if (!monView.flee(island + '|' + code, done)) done();
    syncPets();
    showWallet();
    refreshDiary();
    hud.flash(fill(MON().catchDone, { name: rec.name, species: sp.name }), 6000);
    setTimeout(checkCelebrate, 3400);
    return true;
  }
  /** 放回大海（商店「改變寵物造型」）：不再聽鈴鐺、不再吃木材石材；之後還可以再收服 */
  function releaseSea(key) {
    if (!kid) return false;
    const pet = seaPets(builds.effective(kid), seaR).active.find((p) => p.key === key);
    if (!pet) { openShop('looks'); return false; }
    const rec = releaseRecord({ id: newEntryId(), at: Date.now(), pet });
    if (!rec || !builds.add(kid, rec)) { openShop('looks'); return false; }
    try { hooks.onBuild?.(kid, { ...rec, name: fill(MON().releaseSheet || '{name}', { name: pet.name }) }); } catch (err) { console.error(err); }
    syncPets();
    showWallet();
    refreshDiary();
    openShop('looks');
    hud.flash(fill(MON().releaseDone, { name: pet.name, species: pet.species.name }), 6000);
    monRefreshAt = 0;
    return true;
  }
  /** 收服、放回大海的日記和祝賀 */
  function seaMilestones() {
    const T = MON();
    if (!kid || !T.seaCatchTitle) return [];
    const { active, released } = seaPets(builds.effective(kid), seaR);
    const out = [];
    const mk = (id, at, title, body, line, vals) => {
      const d = localDate(at, calTz);
      const v = { ...vals, m: d.month, d: d.day };
      return { id, at, day: d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0'), art: 'login', title: fill(title, v), body: fill(body, v), line: fill(line, v) };
    };
    for (const p of [...active, ...released]) {
      const bySp = speciesCodes().includes(p.code); // 2026-12-12 起照動物收服（連勝 3 次）
      const vals = { name: p.name, skill: bySp ? '' : skillName(p.code, skillR, monBanks()), species: p.species.name, need: stR.streak };
      out.push(bySp ? mk(p.key, p.at, T.streakCatchTitle, T.streakCatchBody, T.streakCatchDiary, vals) : mk(p.key, p.at, T.seaCatchTitle, T.seaCatchBody, T.seaCatchDiary, vals));
      if (p.offAt) out.push(mk(p.key.replace('pet-sea-', 'pet-seaoff-'), p.offAt, T.seaOffTitle, T.seaOffBody, T.seaOffDiary, vals));
    }
    return out;
  }
  /** 群島的圓（島）：海洋寵物繞著島游 */
  const seaCircles = (pa) => (pa?.grounds || []).filter((g) => g.type !== 'strip');
  /** 離 pt 最近的島（站在島上就是那座） */
  function circleNear(pa, pt) {
    let best = null;
    let bd = Infinity;
    for (const c of seaCircles(pa)) { const d = shapeOutside(c, pt.x, pt.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  /** 從島中間往 from 的方向，離岸邊 off 公尺的點（off 負的是陸地上、正的是海裡） */
  function shorePoint(c, from, off) {
    return toEdge(c, from.x, from.z, off); // 島的形狀（2026-12-12）：照那個方向的岸邊
  }
  /** 下一個要游去的地方：在自己那座島外面 swim 公尺的海裡、繞著島走一小段；不會游進別的島 */
  function seaTarget(p, pa, first = false) {
    const cs = seaCircles(pa);
    if (!cs.length) return null;
    const home = cs.find((c) => c.island === p.sea.island) || cs[0];
    const [d0, d1] = seaR.swim;
    const a0 = first ? Math.random() * Math.PI * 2 : Math.atan2(p.sea.z - home.cz, p.sea.x - home.cx);
    for (let i = 0; i < 12; i++) {
      const a = a0 + (first ? i * 0.5 : (Math.random() - 0.5) * 1.1);
      const R = edgeR(home, home.cx + Math.cos(a), home.cz + Math.sin(a)) + d0 + (d1 - d0) * Math.random();
      const x = home.cx + Math.cos(a) * R;
      const z = home.cz + Math.sin(a) * R;
      if (cs.every((c) => shapeOutside(c, x, z) > 1)) return { x, z };
    }
    return null;
  }
  /**
   * 一隻海洋寵物這一格（stepPets 叫）：在海裡游、鈴鐺響了游到岸邊上岸、坐完走回岸邊跳回海裡。
   * 回傳 true：這一格在海裡，位置和動作都處理好了；false：在陸地上，照貓狗的方法走（鈴鐺的 gather）。
   */
  function stepSea(p, dt, pa, tired) {
    const s = p.sea;
    const sz = (p.look.size || 1) * (Number(pw.scale) || 1);
    const tudog = petConf.breeds.find((b) => b.code === 'tudog')?.speed || 1;
    const swimSpeed = (Number(pw.speed) || 2.6) * tudog * seaR.seaSpeed;
    if (!p.placed) {
      const st = seaTarget(p, pa, true);
      if (!st) return false;
      s.x = st.x; s.z = st.z; s.tx = st.x; s.tz = st.z; s.mode = 'swim'; s.wait = Math.random() * 2;
      p.placed = true;
    }
    if (s.mode === 'land') {
      if (p.gather) return false;
      // 坐完了：走回最近的岸邊
      const c = circleNear(pa, p.walker);
      s.mode = 'back';
      s.t = 0;
      if (c) p.walker.goTo(shorePoint(c, p.walker, -0.9), pa);
      return false;
    }
    if (s.mode === 'back') {
      s.t += dt;
      if (p.gather) { s.mode = 'land'; return false; } // 又搖鈴了
      if (p.walker.target && s.t < 15) return false;
      // 到岸邊了：撲通跳回海裡
      const c = circleNear(pa, p.walker);
      const out = c ? shorePoint(c, p.walker, 1.6) : { x: p.walker.x, z: p.walker.z };
      p.walker.stop();
      s.x = out.x; s.z = out.z; s.tx = out.x; s.tz = out.z; s.heading = p.walker.heading; s.mode = 'swim'; s.wait = 1;
    }
    // 在海裡
    let tx = s.tx;
    let tz = s.tz;
    const g = p.gather;
    const coming = !!g && g.phase === 'swim';
    if (coming) {
      g.t += dt;
      const c = circleNear(pa, walker); // 小公主站的那座島
      if (!c || g.t > 40) { p.gather = null; }
      else {
        const sh = shorePoint(c, s, 0.5);
        tx = sh.x; tz = sh.z;
        if (Math.hypot(tx - s.x, tz - s.z) < 0.6) {
          // 到岸邊了：上岸，跟貓狗一樣跑到小公主旁邊坐一下
          const land = shorePoint(c, s, -1.0);
          p.walker.place({ x: land.x, z: land.z, heading: s.heading });
          s.mode = 'land';
          g.phase = 'run';
          g.t = 0;
          regather();
          return false;
        }
      }
    } else if (diving() && !p.visit) {
      // 潛水時（2026-12-17）：跟在小公主後面游，一隻排一隻
      const n = [...petViews.values()].filter((q) => q.sea && !q.visit && q.sea.mode === 'swim').indexOf(p);
      const back = 2.2 + Math.max(0, n) * 1.5;
      const side = (n % 2 ? 1 : -1) * 0.8;
      tx = walker.x - Math.sin(walker.heading) * back + Math.cos(walker.heading) * side;
      tz = walker.z - Math.cos(walker.heading) * back - Math.sin(walker.heading) * side;
      s.wait = 0;
    } else if (!tired) {
      s.wait -= dt;
      if (Math.hypot(tx - s.x, tz - s.z) < 0.3 && s.wait <= 0) {
        const nt = seaTarget(p, pa);
        if (nt) { s.tx = nt.x; s.tz = nt.z; tx = nt.x; tz = nt.z; }
        s.wait = 1 + Math.random() * 3;
      }
    }
    const dx = tx - s.x;
    const dz = tz - s.z;
    const d = Math.hypot(dx, dz);
    s.moving = 0;
    const follow = diving() && !p.visit && !coming;
    if (d > 0.05 && (coming || follow || (!tired && s.wait <= 0))) {
      const step = Math.min(d, (follow ? Math.max(swimSpeed, d * 1.6) : swimSpeed) * dt);
      s.x += (dx / d) * step;
      s.z += (dz / d) * step;
      s.moving = dt ? step / dt : 0;
      let turn = Math.atan2(dx, dz) - s.heading;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      s.heading += turn * Math.min(1, dt * 6);
    }
    s.t += dt;
    // 半個身體泡在海裡，輕輕上下浮
    const bob = Math.sin(s.t * (tired ? 1 : 2.2) + p.id.length) * 0.05 * sz;
    p.model.group.position.set(s.x, -0.32 * sz + bob, s.z);
    p.model.group.rotation.y = s.heading;
    p.walker.place({ x: s.x, z: s.z, heading: s.heading }); // 點寵物、鈴鐺算距離用
    p.model.animate(dt, s.moving, tired);
    return true;
  }

  /** 重點科目（2026-12-07 模組 D）：試算表「設定」的「重點科目」，沒填用 config/economy.json 的 explore.focusSubjects */
  function focusNow() {
    let sheet = null;
    try { sheet = hooks.settingsOf?.(kid) || null; } catch (err) { console.error(err); }
    return focusSubjects(sheet?.focus ?? null, econ, subjects.islands.map((i) => i.subject));
  }

  // ---------- 探險新關卡（2026-12-04，規則在 engine/economy.js 的 computeWallet、exploreStatus） ----------
  function XT() { return text.explore || {}; }
  function exploreOn() { return Date.now() >= econ.exploreFrom; }
  /** 這個小孩全部可以寫的關（五座島，照島的順序） */
  function kidLevels(who = kid) {
    const out = [];
    for (const isl of subjects.islands) {
      const info = levelsFor(levels, { kid: who, subject: isl.subject });
      for (const g of info.groups || []) for (const l of g.items) if (l.questions.length && examOpen(l)) out.push(l); // 期末考範圍外的不算（2026-12-14）
    }
    return out;
  }
  function exploreNow(monIslands = null) {
    const fight = (monIslands || monsterIslands()).length > 0; // 有錯題小怪可以打（2026-12-07 模組 D）
    return exploreStatus({ history: ledger.history(kid), levelIds: kidLevels().map((l) => l.meta.id), wallet: walletOf(kid), rules: econ, fightable: fight });
  }
  /** 畫面文字用的數字 */
  function exploreVals() {
    const X = econ.explore;
    return { brave: X.brave, clear: X.firstClear, task: X.taskDaily, per: X.taskPerLevel, rate: discountName(X.familiarFirstRate), floor: X.familiarFloor,
      free: X.raceFreeGames, cap: econ.quizGameDailyCap, coin: coinName() };
  }
  /** 測驗塔上方：這座島的探險進度、今日探險任務（新關卡；都寫過了就換成不熟／該複習了的關） */
  function exploreExtra(def, islandLevels, byLevel) {
    if (!kid) return null;
    const monIs = monsterIslands();
    const st = exploreNow(monIs);
    const now = Date.now();
    const pool = kidLevels();
    const here = new Set(islandLevels.map((l) => l.meta.id));
    const isNew = (l) => !byLevel.has(l.meta.id);
    const weak = (l) => !isNew(l) && needsBonus(mOf(l, byLevel, now));
    const doneToday = (l) => (byLevel.get(l.meta.id) || []).some((e) => e.at >= dayStart());
    // 錯題小怪（模組 D）：任務是「1 關＋打敗 1 隻小怪」時，關卡那一格寫完了就只剩小怪
    const levelFull = st.monster && st.task - st.monTask >= st.taskMax - 1;
    let mode = st.task >= st.taskMax ? 'done' : levelFull ? 'monster' : st.newIds.length ? 'new' : pool.some((l) => weak(l) && !doneToday(l)) ? 'review' : 'none';
    if (mode === 'none' && st.monster && !st.monTask) mode = 'monster'; // 關卡都寫完了，還有小怪可以打
    // 出發探險：重點科目的島優先（2026-12-07 模組 D）；這座島是重點科目就先這座島
    const order = exploreOrder(def.subject, subjects.islands.map((i) => i.subject), focusNow());
    const pickFrom = (ok) => {
      for (const sub of order) {
        const list = sub === def.subject ? islandLevels : pool.filter((l) => l.meta.subject === sub && !here.has(l.meta.id));
        const hit = list.find(ok);
        if (hit) return hit;
      }
      return null;
    };
    const target = mode === 'new' ? pickFrom(isNew) : mode === 'review' ? pickFrom((l) => weak(l) && !doneToday(l)) : null;
    return {
      on: st.on,
      text: XT(),
      vals: exploreVals(),
      mode,
      task: Math.min(st.task, st.taskMax),
      taskMax: st.taskMax,
      monster: st.monster ? { done: !!st.monTask, where: monIs.map((i) => i.name).join('、') } : null,
      written: islandLevels.filter((l) => !isNew(l)).length,
      total: islandLevels.length,
      target,
      // 按鈕寫清楚要去哪一關；重點科目在別的島時寫島名（2026-12-10：國語島按下去跳出英語題目，小孩看不懂）
      targetName: target?.meta.name || '',
      targetIsland: target && target.meta.subject !== def.subject ? (subjects.islands.find((i) => i.subject === target.meta.subject)?.name || target.meta.subject) : '',
    };
  }

  /** 升級的日記和祝賀：「質數和質因數升到熟練了！」（新規則開始以後的升級才算） */
  function masteryMilestones() {
    if (!kid || !Number.isFinite(econ.repeatFrom)) return [];
    const byLevel = entriesByLevel();
    const mine = levels.filter((l) => l.meta.kid === kid && byLevel.has(l.meta.id));
    const ups = masteryUps(mine.map((l) => ({ id: l.meta.id, name: l.meta.name, list: byLevel.get(l.meta.id), limitOf: limitOfFor(l) })), { rules: econ.mastery, from: econ.repeatFrom });
    const T = MT();
    return ups.map((u) => {
      const d = localDate(u.at, calTz);
      const vals = { m: d.month, d: d.day, name: u.name, rank: T.names?.[u.rank] || u.rank, icon: T.icons?.[u.rank] || '' };
      return { id: u.id, at: u.at, day: d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0'), art: 'login', title: fill(T.upTitle, vals), body: fill(T.upBody, vals), line: fill(T.upDiary, vals) };
    });
  }

  // ---------- 會發禮物的聖誕老人（2026-12-24；開站時就會問到，所以用 var／function）----------
  var santa = null;
  var santaR = santaRules(santaConfig);
  var santaErr = false;
  var santaCache = null; // 作答或建設本有變才重算
  var santaLook = 0;
  var santaTall = null;
  const santaSeen = new Set(); // 這次進故事島已經打過招呼的小孩
  /** 這個小孩新熟練的關卡（won）和還沒打開的禮物（left） */
  function santaNow() {
    if (!santaR?.on || !kid || testMode) return { won: [], left: [] };
    const list = builds.effective(kid);
    const hist = ledger.history(kid);
    const sig = kid + '|' + hist.length + '|' + (hist[hist.length - 1]?.id || '') + '|' + list.length;
    if (santaCache?.sig === sig) return santaCache;
    const byLevel = entriesByLevel();
    const won = [...santaExtra(kid, santaR), ...santaLevels(kidLevels().filter((l) => byLevel.has(l.meta.id)).map((l) => ({ id: l.meta.id, name: l.meta.name, list: byLevel.get(l.meta.id), limitOf: limitOfFor(l) })), { R: santaR, rules: econ.mastery, timeZone: calTz })]; // 補發的（extra）放前面
    santaCache = { sig, won, left: giftsLeft(won, list, santaR) };
    return santaCache;
  }
  /** 誰發的禮物就用誰的文字；沒寫的用聖誕老人的 */
  const santaTexts = new Map(); // 每一格都會問，合好的留著用
  function santaText(who = 'santa') {
    if (!santaTexts.has(who)) santaTexts.set(who, { ...(text.santa || {}), ...((who !== 'santa' && text[who]) || {}) });
    return santaTexts.get(who);
  }
  /** 第一次寫就熟練的關卡，日記原本不會寫（不算「升級」）：活動時補上，也跳祝賀 */
  function santaMilestones() {
    return santaNow().won.filter((w) => w.first).map((w) => {
      const T = santaText(w.who);
      const d = localDate(w.at, calTz);
      const vals = { m: d.month, d: d.day, name: w.name, who: T.who };
      return { id: 'santa-' + w.level, at: w.at, day: d.year + '-' + String(d.month).padStart(2, '0') + '-' + String(d.day).padStart(2, '0'), art: 'login', title: fill(T.upTitle, vals), body: fill(T.upBody, vals), line: fill(T.upDiary, vals) };
    });
  }
  /** 哪幾關的禮物已經從天空掉下來過、掉在哪裡附近（記在這台裝置；別台裝置會再掉一次還沒撿的） */
  const santaKey = () => 'santa.' + kid;
  function santaDrops() { try { const o = JSON.parse(store.get(santaKey()) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
  /** 測驗塔多高（公尺）、地面多高：直接量畫面上的測驗塔 */
  function santaTower() {
    if (santaTall) return santaTall;
    let tower = null;
    islandsGroup.traverse((o) => { if (!tower && o.userData?.building === 'tower') tower = o; });
    const b = tower ? new THREE.Box3().setFromObject(tower) : null;
    santaTall = b && Number.isFinite(b.max.y) && b.max.y > b.min.y ? { base: b.min.y, tower: b.max.y - b.min.y } : { base: 0.9, tower: 10.8 };
    return santaTall;
  }
  /** 這裡是不是空的草地：不是海、沙灘、橋、建築、樹、石頭，也不擋在門口 */
  function santaFree(x, z, code) {
    const p = { x, z };
    for (const g of area.grounds || []) if (g.type === 'strip') {
      const dx = g.bx - g.ax; const dz = g.bz - g.az; const len = Math.hypot(dx, dz) || 1e-9;
      const t = ((x - g.ax) * dx + (z - g.az) * dz) / len;
      if (t > -2 && t < len + 2 && Math.abs(-(x - g.ax) * dz + (z - g.az) * dx) / len < g.half + 1.5) return false;
    }
    const land = (area.grounds || []).find((g) => g.type === 'circle' && g.island === code && !g.visit);
    if (!land || Math.hypot(x - land.cx, z - land.cz) > edgeR(land, x, z, 'grassR') - 1.5 || surfaceAt(p, area, area.top).beach) return false;
    const q = resolveWalk(p, area, 1.7);
    return Math.hypot(q.x - x, q.z - z) < 1e-6;
  }
  /** 還沒撿的禮物要放在哪裡（以前掉下來的那座島；那座島走不到了就放數學島） */
  function santaPlace(left, drops) {
    const out = [];
    const taken = [];
    for (const g of left) {
      const d = drops[g.level];
      if (!d) continue;
      const code = reach.has(d.s) ? d.s : homeCode;
      const at = code === d.s ? { x: d.x, z: d.z } : { x: isl(code).position[0], z: isl(code).position[1] };
      const spot = giftSpot({ seed: g.key, at, ok: (x, z) => santaFree(x, z, code), taken, R: santaR });
      if (!spot) continue;
      taken.push(spot);
      out.push({ ...g, at: spot });
    }
    return out;
  }
  let santaSig = '';
  /** 每 0.5 秒看一次：放還沒撿的禮物；有新的熟練關卡而且祝賀、日記都寫好了，就請聖誕老人發禮物 */
  function santaTick() {
    santa.setHere(!testMode && kid ? santaWho(Date.now(), santaR, calTz) : '');
    if (!area || santa.busy()) return;
    const { won, left } = santaNow();
    const drops = won.length ? santaDrops() : {};
    const sig = [santaCache?.sig, testMode, Object.keys(drops).join(','), [...reach].join(','), kid].join('|');
    if (sig !== santaSig) { santaSig = sig; santa.sync(testMode ? [] : santaPlace(left, drops)); }
    const next = won.find((w) => !drops[w.level] && left.some((g) => g.level === w.level));
    if (!next || santa.greeting() || !started || paused || growing || onVisit || offIsland() || diving() || mode !== 'walk' || hud.isOpen() || calendar.isOpen() || loginOpen || playMode?.active() || craft?.active() || hudRoot.querySelector('.intro-back') || rpsUI.isOpen() || salonUI?.isOpen || boardUI?.isOpen()) return;
    const done = celebrated();
    if (allMilestones().some((m) => !done.has(m.id))) { checkCelebrate(); return; } // 先祝賀、寫進日記
    drops[next.level] = { s: princessIsland() || homeCode, x: Math.round(walker.x * 10) / 10, z: Math.round(walker.z * 10) / 10 };
    store.set(santaKey(), JSON.stringify(drops));
    const mine = new Set(left.filter((g) => g.level === next.level).map((g) => g.key));
    const all = santaPlace(left, drops);
    santa.sync(all.filter((g) => !mine.has(g.key)));
    santa.start(all.filter((g) => mine.has(g.key)), next.who);
  }
  /** 走到禮物旁邊：打開、記到建設本（存到試算表），回傳要跳的字 */
  function takeSantaGift(g) {
    if (!kid || testMode) return null;
    const w = santaNow().won.find((x) => x.level === g.level);
    if (!w) return null;
    const T = santaText(w.who);
    const have = costumesOf(builds.effective(kid));
    const got = openGift({ kid, level: g.level, i: g.i, at: w.at, R: santaR, gemKeys: gemCodes(), costumesLeft: startedCostumes(costumeAll).length - have.length });
    const now = Date.now();
    const rec = santaRecord({ id: newEntryId(now), at: now, level: g.level, i: g.i, ...got });
    if (!diveSave(rec, (got.costume ? T.costumeSheet : T.sheet) || '')) return null;
    showWallet();
    markActive();
    if (!santaNow().left.length) {
      const by = santaWho(now, santaR, calTz); // 活動結束了就不說「還會再發」
      const D = santaText(by);
      hud.flash((by ? fill(D.allDone, { who: D.who }) : D.allDoneOver) || '', 6000);
    }
    if (got.costume) { // 特殊服裝（機會在 config/santa.json 的 costumeShare，不重複）
      const id = costumesOf(builds.effective(kid)).find((x) => !have.includes(x));
      const it = costumeAll.find((c) => c.id === id);
      if (it) showCostumeCard(it);
      return { say: '' };
    }
    const k = Object.keys(got.gems)[0];
    return { say: got.coins ? fill(T.gotCoins, { n: got.coins, what: econ.currencyName || '歐巴幣' }) : fill(T.gotGems, { n: got.gems[k], what: econ.gems[k]?.name || k }) };
  }
  /** 小孩登入（進故事島）時正對鏡頭打招呼，每次進來一次。回傳 true 表示跳出來了 */
  function checkSanta() {
    if (testMode || !santa) return false;
    if (santa.greeting()) return true;
    if (!started || !kid || santaSeen.has(kid) || !santaWho(Date.now(), santaR, calTz)) return false;
    if (paused || growing || onVisit || offIsland() || diving() || hud.isOpen() || mode !== 'walk' || hudRoot.querySelector('.intro-back')) return false;
    santaSeen.add(kid);
    santa.setHere(santaWho(Date.now(), santaR, calTz));
    walker.stop();
    santa.greet(() => setTimeout(checkCelebrate, 400));
    return true;
  }
  function stepSanta(dt, t) {
    if (!santa) return;
    if (t - santaLook > 0.5 || t < santaLook) { santaLook = t; santaTick(); }
    if (area && mode === 'walk' && !paused && !playMode?.active() && !craft?.active() && !offIsland() && !diving()) {
      const at = santa.push(walker); // 不能走進禮物裡
      if (at) { const q = resolveWalk(at, area, Number(av.body) || 0.35); walker.place(q); }
    }
    const y = area ? surfaceAt(walker, area, area.top).y : 0.9;
    const me = { x: walker.x, y, z: walker.z };
    santa.update(dt, t, me, started && mode === 'walk' && !paused && !costumeOpen() && !hud.isOpen() && !diving() && !playMode?.active() && !craft?.active() && !onVisit && !calendar.isOpen());
    if (mode === 'walk' && !playMode?.active() && !craft?.active() && !offIsland()) santa.camera(dt, walker.moving > 0.2);
  }

  /** 綜合練習的代號：同一張考卷的關卡代號去掉最後的「-來源-序號」，例如 jie-6a-math-mix-10 */
  const mixId = (sample, count) => sample.meta.id.replace(/-[a-z]+-\d+$/, '') + '-mix-' + count;

  function buildMix(unitNames, preset, subject, who = kid) {
    const all = levels.filter((l) => l.meta.kid === who && l.meta.subject === subject && l.meta.unit && l.meta.make);
    const units = unitNames.map((u) => ({ unit: u, levels: all.filter((l) => l.meta.unit === u) })).filter((u) => u.levels.length);
    if (!units.length) throw new Error(text.mix.none);
    const sample = units[0].levels[0];
    return mixLevel(units, {
      count: preset.count,
      cfg: genCfg[subject],
      meta: {
        id: mixId(sample, preset.count),
        kid: sample.meta.kid,
        grade: sample.meta.grade,
        subject,
        source: text.mix.title,
        name: fill(text.mix.name, { n: preset.count }),
        why: fill(text.mix.why, { units: units.map((u) => u.unit).join('、') }),
        minutes: preset.minutes,
        mixUnits: units.map((u) => u.unit),
        mixPreset: preset,
      },
    });
  }

  /** 測驗塔最下面的綜合練習：勾單元、選題數 */
  function mixExtra(def, info, visit = false) {
    const units = info.groups.filter((g) => g.items.some((l) => l.meta.unit && l.meta.make)).map((g) => g.title);
    if (!units.length) return null;
    const who = visit ? otherKid() : kid;
    const key = 'mix.' + kid + (visit ? '.visit' : '') + '.' + def.code;
    let saved = null;
    try { saved = JSON.parse(store.get(key) || 'null'); } catch { saved = null; }
    const selected = new Set(Array.isArray(saved) ? saved.filter((u) => units.includes(u)) : units);
    const sample = info.groups.flatMap((g) => g.items).find((l) => l.meta.unit && l.meta.make);
    return {
      units,
      selected,
      presets: presetsFor(def.subject, sample?.meta.grade),
      best: (p) => (visit ? null : progress.get(kid, mixId(sample, p.count))),
      how: visit ? null : mixHow(presetsFor(def.subject, sample?.meta.grade), (p) => mixId(sample, p.count)),
      coinLine: visit ? null : (p) => towerReward(def).coinLine(mixId(sample, p.count), p.count),
      tryLine: visit ? null : (p) => tryLine({ meta: { id: mixId(sample, p.count), mix: true, mixPreset: p, minutes: p.minutes }, questions: [] }, p.minutes),
      toggle(u, on) {
        if (on) selected.add(u); else selected.delete(u);
        store.set(key, JSON.stringify([...selected]));
      },
      start(p) {
        const chosen = units.filter((u) => selected.has(u));
        if (!chosen.length) return false;
        let lv;
        try { lv = buildMix(chosen, p, def.subject, who); } catch (err) { hud.showErrors([{ file: text.mix.title, message: err.message }]); return true; }
        if (!visit) {
          if (blockedToday(lv.meta.id)) return true;
          gate(visit, () => { const r = prepareRun(lv); if (r.block) showBlocked(); else quiz.start(r.level, { backLabel: '' }); });
          return true;
        }
        gate(visit, () => quiz.start(lv, { backLabel: '' }));
        return true;
      },
    };
  }

  function backToAll() {
    focused = null;
    lastBuilding = null;
    hud.close();
    if (mode === 'map') rig.overview(overviewAt());
  }

  /** 切換「跟著小公主」和「地圖」 */
  function setMode(m) {
    if (m === 'map' && inRoom) return; // 房間裡不開地圖
    if (craft?.active()) craft.cancel();
    playMode?.abort();
    pendingHarvest = null;
    mode = m;
    focused = null;
    lastBuilding = null;
    hud.close();
    walker.stop();
    door = null;
    hud.setEnter(null);
    showLabels();
    if (m === 'map') {
      if (inGameWorld) rig.flyTo(new THREE.Vector3(0, 0, 0), 58, 52);
      else rig.overview(overviewAt());
    } else {
      rig.follow(playerPoint);
    }
    hud.setMap(m === 'map', () => setMode(mode === 'map' ? 'walk' : 'map'));
    hud.setHint(m === 'map' ? (W.hintMap || text.hint) : hintNow());
  }

  // ---------- 隱藏測試模式（2026-12-03 家長定）：點視角重置後 8 秒內鍵盤輸入 BABA 切換；全功能解鎖、不留任何紀錄 ----------
  function ensureTestModeBar() {
    if (testBarEl) return testBarEl;
    const bar = document.createElement('div');
    bar.id = 'test-mode-bar';
    bar.className = 'test-mode-bar';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.hidden = true;
    const badge = document.createElement('span');
    badge.className = 'test-mode-badge';
    badge.textContent = TM().badge || '🧪 測試模式';
    const note = document.createElement('span');
    note.className = 'test-mode-note';
    note.textContent = TM().note || '所有道具、裝扮、關卡與建築皆可使用，不會做任何紀錄';
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'test-mode-exit';
    exitBtn.textContent = TM().exit || '離開測試模式';
    exitBtn.addEventListener('click', exitTestMode);
    bar.append(badge, note, exitBtn);
    (document.body || hudRoot).append(bar);
    testBarEl = bar;
    return bar;
  }

  function syncTestModeBar() {
    const bar = ensureTestModeBar();
    bar.hidden = !testMode;
    document.body?.classList?.toggle('test-mode', testMode);
  }

  function closeAllOverlays() {
    if (quiz?.open) quiz.close();
    if (cardsUI?.isOpen) cardsUI.close();
    if (raceUI?.isOpen) raceUI.close();
    if (pokerRoom?.isOpen) pokerRoom.close();
    if (cloudRun?.isOpen) cloudRun.close();
    if (pinball?.isOpen) pinball.close();
    if (craft?.active()) craft.cancel();
    playMode?.abort();
    if (boardUI?.isOpen()) boardUI.close();
    if (salonUI?.isOpen) salonUI.close();
    if (calendar.isOpen()) calendar.close();
    hudRoot.querySelector('.intro-back')?.remove();
    hud.close();
    focused = null;
    lastBuilding = null;
  }

  function enterTestMode() {
    if (testMode) return false;
    closeAllOverlays();
    if (inRoom) exitRoom();
    if (inGameWorld) exitGameWorld();
    savedKidBeforeTest = kid;
    const ls = globalThis.localStorage;
    const seedMem = {};
    for (const k of ['kid', 'song', 'muted']) {
      const v = ls?.getItem?.('elementa.' + k);
      if (v !== null && v !== undefined) seedMem['elementa.' + k] = v;
    }
    testMemStore = createMemoryStorage(seedMem);
    testProgress = createProgress(createMemoryBookStorage(ls?.getItem?.('elementa.progress')));
    testLedger = createLedger(createMemoryBookStorage(ls?.getItem?.('elementa.ledger')));
    testBuilds = createBuildBook(createMemoryBookStorage(ls?.getItem?.('elementa.builds')));
    testPending = createPendingStore(createMemoryStorage());
    testBoard = createBoardBook(createMemoryStorage({ 'elementa.board.v1': ls?.getItem?.('elementa.board.v1') || '[]' }));
    const now = Date.now();
    const day = todayKey() || new Date().toISOString().slice(0, 10);
    for (const k of kids) {
      const extras = buildTestModeBuilds({ plan, items: toyConf.items, existing: testBuilds.effective(k), now, day });
      for (const rec of extras) testBuilds.add(k, rec);
    }
    testMatStart.clear();
    testMode = true;
    natureKid = '';
    natureMem = null;
    syncTestModeBar();
    rebuild();
    hud.flash(TM().entered || '🧪 已進入測試模式（全功能解鎖，本次操作不會做任何紀錄）', 6000);
    return true;
  }

  function exitTestMode() {
    if (!testMode) return false;
    closeAllOverlays();
    if (inRoom) exitRoom();
    if (inGameWorld) exitGameWorld();
    testMode = false;
    testMemStore = null;
    testProgress = null;
    testLedger = null;
    testBuilds = null;
    testPending = null;
    testBoard = null;
    if (savedKidBeforeTest && kids.includes(savedKidBeforeTest)) kid = savedKidBeforeTest;
    savedKidBeforeTest = null;
    natureKid = '';
    natureMem = null;
    secretTrigger.reset();
    syncTestModeBar();
    rebuild();
    hud.flash(TM().exited || '已離開測試模式，已還原原本資料', 4000);
    return true;
  }

  // 偵測電腦鍵盤輸入「BABA」（需先點視角重置；在 capture 階段攔截，避免 A 鍵移動角色）
  window.addEventListener('keydown', (e) => {
    if (testMode) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const res = secretTrigger.feed({
      code: e.code,
      key: e.key,
      isKeyboard: true,
      repeat: !!e.repeat,
      ctrlKey: !!e.ctrlKey,
      metaKey: !!e.metaKey,
      altKey: !!e.altKey,
    }, Date.now());
    if (res.consume) {
      e.preventDefault?.();
      e.stopImmediatePropagation?.();
    }
    if (res.matched) enterTestMode();
  }, true);

  /** 視角重置（2026-12-03 家長需求）：走路與地圖模式皆常駐，一鍵還原 3D 鏡頭縮放角度與畫面尺寸 */
  function resetView() {
    if (!testMode) secretTrigger.arm(Date.now());
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
    view.resize?.();
    if (mode === 'map') {
      focused = null;
      lastBuilding = null;
      hud.close();
      if (inGameWorld) rig.flyTo(new THREE.Vector3(0, 0, 0), 58, 52);
      else rig.resetView(overviewAt());
    } else {
      rig.resetView();
    }
    const zoomed = typeof window !== 'undefined' && (window.visualViewport?.scale || 1) > 1.05;
    hud.flash(zoomed ? (W.resetViewZoomed || W.resetViewDone || '') : (W.resetViewDone || ''), zoomed ? 6000 : 2800);
  }

  /** 走到門口後按「進入」或空白鍵 */
  function startParkRideByKind(kind) {
    if (!inGameWorld || !parkView) return false;
    const d = parkView.area.doors.find((x) => x.kind === kind);
    if (d && playMode?.start(d)) {
      door = null;
      hud.setEnter(null);
      return true;
    }
    return false;
  }
  function openCloudRun() { if (paused) return; playMode?.abort(); cloudRun.open(); }
  function openPinball() { if (paused) return; playMode?.abort(); pinball.open(); }
  function enterDoor() {
    if (mode !== 'walk' || !door || hud.isOpen() || paused) return;
    walker.stop();
    if (door.kind === 'bridge') openBridge(door.key);
    else if (door.kind === 'gw-portal' || door.kind === 'road') openGameWorldPortal();
    else if (door.kind === 'gw-bigtwo') { playMode?.abort(); pokerRoom.open(); }
    else if (door.kind === 'gw-carousel' || door.kind === 'gw-ferris') { if (playMode.start(door)) { door = null; hud.setEnter(null); } }
    else if (door.kind === 'gw-records') openGameWorldRecords();
    else if (door.kind === 'gw-run') openCloudRun();
    else if (door.kind === 'gw-pin') openPinball();
    else if (door.kind === 'gw-return') exitGameWorld();
    else if (door.kind === 'chest') openChest(door.item);
    else if (door.kind === 'chop' || door.kind === 'dig') harvestOne(door.target);
    else if (door.kind === 'play') { if (playMode.start(door)) { door = null; hud.setEnter(null); } } // 盪鞦韆、溜滑梯、溜索（第 3 段）
    else if (door.kind === 'board') openBoard();
    else if (door.kind === 'cabin') enterRoom(door); // 小木屋：進房間（2026-12-16）
    else if (door.kind === 'room-exit') exitRoom();
    else if (door.kind === 'read' || door.kind === 'fun') { if (playMode.start(door)) { door = null; hud.setEnter(null); roomMode?.sync(); } } // 坐在書桌看書（2026-12-23）
    else if (door.kind === 'vending') openVending(); // 販賣機：買飲料（2026-12-05）
    else if (door.kind === 'monster') { startMonster(door.island, door.code); } // 錯題小怪（2026-12-07）；學會了的在岸邊等收服（2026-12-09）
    else openBuilding(door.island, door.kind, !!door.visit);
  }

  const controls = createControls({
    enabled: () => mode === 'walk' && !paused && !roomMode?.active() && !hud.isOpen() && !calendar.isOpen() && !boardUI?.isOpen() && !salonUI?.isOpen && !craft?.active() && !playMode?.active() && !rpsUI.isOpen() && !play.locked && !vendFx.drinking(),
    onAction: enterDoor,
    onCamera: () => toggleEye(), // C：小公主的眼睛（2026-12-22）
    // T：拿著飛盤時按住蓄力、放開丟出去
    onThrowDown: () => (canThrow() ? play.press() : false),
    onThrowUp: (cancel) => { play.letGo(cancel); },
    // R：拿著鈴鐺時搖鈴；Q：手上的東西收起來
    onRing: () => (heldItem() === 'bell' && !inRoom ? ringBell() : false),
    onPutAway: () => (heldItem() ? putAway() : false),
    // 1～9、0：快捷列；按住 E：道具輪盤（2026-12-13）
    onSlot: (i) => pressHot(i),
    onWheel: (what) => {
      if (what === 'open') return openWheel(false);
      if (what === 'release') hotbar.releaseWheel();
      else hotbar.closeWheel();
      return true;
    },
    onEscape() {
      if (hotbar.wheelOpen()) { hotbar.closeWheel(); return; }
      if (paused || craft?.active() || playMode?.active()) return; // 玩遊樂設施時 world/play-mode.js 自己處理 Esc；作答、看卡時交給那個畫面自己處理；蓋建築、調整位置時 world/craft-mode.js 自己處理
      if (calendar.isOpen()) { calendar.close(); return; }
      if (hud.isOpen()) backToAll();
      else if (mode === 'map') setMode('walk');
    },
  });

  // 點擊：按下和放開位置差不多才算點，拖曳不算
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  function gwActionOf(obj) {
    for (let o = obj; o; o = o.parent) if (o.userData?.gwAction) return o.userData.gwAction;
    return '';
  }
  function hitAt(e) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, view.camera);
    const roots = inRoom
      ? [] // 房間裡點地板就走過去（家具由 world/room-mode.js 處理）
      : inGameWorld
      ? [...parkGroup.children]
      : [...islandsGroup.children, ...bridgesGroup.children, ...portalGroup.children];
    const hits = raycaster.intersectObjects(roots, true);
    for (const h of hits) {
      const act = gwActionOf(h.object);
      if (act) return { island: null, building: null, bridge: null, gwAction: act, point: h.point || null };
      const w = whatWasHit(h.object);
      if (w) return { ...w, visit: false, point: h.point || null };
    }
    return null;
  }
  /** 點到哪一隻錯題小怪（沒有回傳 null） */
  function monsterAt(e) {
    if (!monView.group.visible || !monView.group.children.length) return null;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, view.camera);
    for (const h of raycaster.intersectObjects(monView.group.children, true)) {
      const d = monView.pickOf(h.object);
      if (d) return d;
    }
    return null;
  }
  function isUnder(o, root) { for (let x = o; x; x = x.parent) if (x === root) return true; return false; }
  /** 點到海上：和草地同高的平面上的那一點（hitAt 之後呼叫，用同一條射線） */
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  const seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // 海面
  function groundAt() {
    const p = new THREE.Vector3();
    return raycaster.ray.intersectPlane(ground, p) ? p : null;
  }
  /** 走路模式點畫面：點建築就走到它的門口，拿斧頭／鏟子點樹／石頭自動走過去砍挖，點地面就走過去（點海裡會走到岸邊） */
  function tapWalk(e) {
    if (!area || playMode?.active()) return;
    pendingHarvest = null;
    if (hud.isOpen()) backToAll();
    const w = hitAt(e);
    if (diving()) { // 潛水：點海面就游過去（以前用陸地的範圍算，點哪裡都會被拉回岸邊，2027-01-01）
      const q = new THREE.Vector3();
      const sea = raycaster.ray.intersectPlane(seaPlane, q) ? q : null;
      const up = screenToGround(0, 1, rig.yaw()); // 點到天空：往畫面前面游一段
      diveMode.swimTo((w && w.island && w.point) || sea || { x: walker.x + up.x * 15, z: walker.z + up.z * 15 });
      return;
    }
    if (w && w.gwAction) {
      if (w.gwAction === 'gw-portal') { openGameWorldPortal(); return; }
      if (w.gwAction === 'gw-bigtwo') { playMode?.abort(); pokerRoom.open(); return; }
      if (w.gwAction === 'gw-run') { openCloudRun(); return; }
      if (w.gwAction === 'gw-carousel' || w.gwAction === 'gw-ferris') { startParkRideByKind(w.gwAction); return; }
      if (w.gwAction === 'gw-records') { openGameWorldRecords(); return; }
      if (w.gwAction === 'gw-pin') { openPinball(); return; }
      if (w.gwAction === 'gw-return') { exitGameWorld(); return; }
    }
    if (w && w.bridge) {
      if (bridgeViews.get(w.bridge)?.kind === 'site') { openBridge(w.bridge); return; }
    } else if (!offIsland() && w && w.island && !reach.has(w.island)) {
      openIsland(w.island); // 還沒蓋橋的島：直接打開清單（沒蓋橋也能學）
      return;
    } else if (!offIsland() && w && w.building === 'board') {
      openBoard();
      return;
    } else if (!offIsland() && w && w.building) {
      const d = area.doors.find((x) => x.kind === w.building && x.island === w.island);
      if (d) { walker.goTo(d, area, d.face); return; }
    }
    const p = (w && w.point) || groundAt();
    // 2026-12-03：拿斧頭點樹自動砍樹、拿鏟子點石頭自動挖石頭（平板觸控與滑鼠點擊皆適用）
    const held = heldItem();
    if (!offIsland() && !onVisit && !harvesting && !growing && (held === 'axe' || held === 'shovel')) {
      const cands = harvestView.targets().filter((t) => reach.has(t.island) && !harvestView.isCut(t.id));
      const target = pickTapHarvest({ held, hitId: w?.harvest || '', point: p, targets: cands });
      if (target) {
        const reachDist = target.r + harvestConf.reach + (Number(av.body) || 0.35);
        if (Math.hypot(walker.x - target.x, walker.z - target.z) <= reachDist) {
          harvestOne(target.id);
        } else {
          pendingHarvest = { id: target.id, kind: target.kind, x: target.x, z: target.z, reach: reachDist, who: kid };
          walker.goTo({ x: target.x, z: target.z }, area);
        }
        return;
      }
    }
    if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) walker.goTo({ x: p.x, z: p.z }, area);
  }
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY };
    // 2026-12-03：點回 3D 畫面時移開停留在 HUD／日曆按鈕上的焦點，避免空白鍵被按鈕搶走
    if (document.activeElement && document.activeElement.tagName === 'BUTTON' && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
    if (paused || craft?.active() || playMode?.active() || roomMode?.active()) return; // 蓋建築、調整位置、搭設施、放家具中不處理點擊
    if (inRoom && heldItem() === 'wand' && furnitureAt(e)) return; // 拿魔杖點家具：world/room-mode.js 開始搬動
    // 點到寵物：叫一聲（走路模式和地圖模式都一樣），不走過去
    if (!offIsland() && (!hud.isOpen() || mode === 'walk')) { const p = petAt(e); if (p) { bark(p); return; } }
    // 點到錯題小怪：直接開始挑戰（走路、地圖模式都一樣，還沒蓋橋的島也可以）
    if (!offIsland() && (!hud.isOpen() || mode === 'walk')) { const m = monsterAt(e); if (m) { startMonster(m.island, m.code); return; } }
    if (mode === 'walk') { tapWalk(e); return; }
    const w = hitAt(e);
    if (!w) return;
    if (w.gwAction) {
      if (w.gwAction === 'gw-portal') { openGameWorldPortal(); return; }
      if (w.gwAction === 'gw-bigtwo') { pokerRoom.open(); return; }
      if (w.gwAction === 'gw-run') { openCloudRun(); return; }
      if (w.gwAction === 'gw-carousel' || w.gwAction === 'gw-ferris') { setMode('walk'); startParkRideByKind(w.gwAction); return; }
      if (w.gwAction === 'gw-records') { openGameWorldRecords(); return; }
      if (w.gwAction === 'gw-pin') { openPinball(); return; }
      if (w.gwAction === 'gw-return') { exitGameWorld(); return; }
    }
    if (inGameWorld) return;
    if (w.bridge) { if (bridgeViews.get(w.bridge)?.kind === 'site') openBridge(w.bridge); return; }
    if (w.building === 'board') { openBoard(); return; }
    if (w.building) openBuilding(w.island, w.building);
    else openIsland(w.island);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    canvas.style.cursor = mode === 'walk' || hitAt(e) ? 'pointer' : 'grab';
  });

  // 音樂：第一次點畫面才開始（瀏覽器規定）。右上角：時鐘（24 小時制，config/music.json 的 timeZone，預設台灣時間）＋換歌＋關掉音樂
  const musicConfig = musicLoaded || {};
  const music = createMusicBox(musicConfig, { muted: store.get('muted') === '1', song: Number(store.get('song')) || 0 });
  const tz = typeof musicConfig.timeZone === 'string' && musicConfig.timeZone ? musicConfig.timeZone : 'Asia/Taipei';
  hud.startClock((ms) => clockText(ms, tz), text.music?.clockLabel, msToNextMinute);
  const showMusic = (flash = false) => hud.setMusic({ muted: music.muted, index: music.index, count: music.count, name: music.name, flash }, {
    prev() { music.prev(); store.set('song', String(music.index)); showMusic(true); },
    next() { music.next(); store.set('song', String(music.index)); showMusic(true); },
    toggle() {
      music.setMuted(!music.muted);
      store.set('muted', music.muted ? '1' : '0');
      music.start();
      showMusic();
    },
  });
  showMusic();
  const startGate = hudRoot.querySelector('#start');
  const startText = document.createElement('span');
  startText.textContent = text.tapToStart;
  startGate.replaceChildren(startText);
  startGate.hidden = false;
  hudRoot.classList.add('before-start'); // 還沒按出發：下面的快捷列、提示、小怪箭頭先藏起來，不蓋住出發按鈕（world/world.css，2026-12-27）
  // 版本更新公告（content/updates.md）：讀好了才跳（開始按鈕之後才會跳）
  siteFetch(newsConf.file, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => '')
    .then((src) => { newsList = parseUpdates(src); newsReady = true; setTimeout(checkCelebrate, 0); });
  startGate.addEventListener('click', () => { startGate.hidden = true; hudRoot.classList.remove('before-start'); music.start(); started = true; checkCelebrate(); }, { once: true });

  // 天氣和日夜（2026-12-22 家長 ok）：右上角「天氣」按鈕，小孩可以自己打開、關掉
  const weather = createWeather({
    rules: weatherRules(weatherConfig, world.look?.day), view, store, button: hudRoot.querySelector('#weather'), dialog: calendar.dialog,
    text: text.weather || {}, flash: (t) => hud.flash(t, 7000), source: weatherConfig?.source || {}, lamps: [islandsGroup, bridgesGroup],
    ready: () => started && !paused && !calendar.isOpen() && !hud.isOpen() && !playMode?.active(),
  });

  // ---------- 外海的鯨魚、海豚和大彩虹（2027-01-01 家長 ok；engine/sea-life.js、world/sea-life.js、docs/鯨魚和海豚.md）----------
  const SEA = () => text.seaLife || {};
  seaLife = createSeaLife({
    scene: view.scene, camera: view.camera, root: hudRoot, rules: seaLifeRules(world.seaLife), text: SEA, rig,
    from: () => playerPoint(),
    look: () => (eyeNow ? rig.yaw() + Math.PI : null), // 第一人稱：儘量出現在正在看的那一邊
    islands: () => islandsGroup.children.filter((g) => g.userData?.walk).map(islandCircle),
    lines: () => plan.map(lineOf), // 還沒蓋的橋也避開
    blocks: () => (diving() ? [] : area?.obstacles || []),
    sky: () => weather.state(),
    playing: () => started && !!kid && canThrow() && !santa?.greeting() && !costumeOpen(),
    here: () => !offIsland() && !!kid,
    canWatch: () => canThrow() && !play.locked && !vendFx.drinking(),
    diving,
    moving: () => { const a = controls.axis(); return !!(a.x || a.y || walker.target); },
    halt: () => walker.stop(),
    flash: (t, ms) => hud.flash(t, ms),
    onSeen: (kind) => {
      if (sawSea(builds.effective(kid), kind)) return;
      const now = Date.now();
      if (diveSave(firstSeaRecord({ id: newEntryId(now), at: now, kind }), SEA()[kind]?.diary || '')) setTimeout(checkCelebrate, 1500);
    },
  });

  // ---------- 會發禮物的聖誕老人（2026-12-24 家長 ok；engine/santa.js、world/santa.js、docs/聖誕老人.md）----------
  santa = createSanta({
    scene: view.scene, camera: view.camera, root: hudRoot, rules: santaR, text: santaText,
    ruleVals: { n: econ.mastery.recent, good: Math.round(econ.mastery.goodFrom * 10), tu: econ.mastery.timeUpWeak, mt: Math.round(econ.mastery.masterTime * 10), count: santaR.gift.count, master: santaR.gift.masterCount, sum: santaR.gift.count + santaR.gift.masterCount },
    center: () => { const d = isl(princessIsland() || homeCode); return { x: d.position[0], z: d.position[1] }; },
    tower: santaTower,
    ground: (p) => (area ? surfaceAt(p, area, area.top).y : 0.9),
    onOpen: takeSantaGift,
    sfx: (n, o) => toolSfx.play(n, o),
  });
  santa.setHidden(offIsland());

  loading.hidden = true;
  hud.setResetView(resetView);
  setMode('walk');
  rig.follow(playerPoint, { snap: true });

  // ---------- 用魔杖蓋建築、調整位置（2026-11-29 第 2 段）----------
  /** 現在能不能開始蓋東西（不管手上拿什麼） */
  function buildFree(o = {}) {
    return !offIsland() && !!kid && !riding() && !diving() && !onVisit && mode === 'walk' && !paused && (o.panel || !hud.isOpen()) && !growing && !harvesting && !calendar.isOpen() && !boardUI?.isOpen() && !salonUI?.isOpen && !!area && !playMode?.active();
  }
  // 小木屋解鎖了、還沒蓋：上方出現「🏠 蓋小木屋」（2026-12-23 家長 ok，手機上找不到要先拿魔杖）
  const cabinBar = document.createElement('div');
  cabinBar.className = 'room-bar cabin-bar';
  cabinBar.hidden = true;
  const cabinBtn = document.createElement('button');
  cabinBtn.type = 'button';
  cabinBtn.className = 'btn small';
  cabinBtn.textContent = HM().cabinBtn || '';
  cabinBtn.addEventListener('click', (e) => { e.preventDefault(); cabinBtn.blur(); startCabin(); });
  cabinBar.append(cabinBtn);
  hudRoot.append(cabinBar);
  let cabinLook = 0;
  let cabinTodo = false;
  /** 每一格都會叫；解鎖和蓋好了沒一秒看一次就好 */
  function syncCabinBar() {
    const free = buildFree() && !craft?.active() && !rpsUI.isOpen() && !play.locked && !vendFx.drinking();
    const now = performance.now();
    if (free && now - cabinLook > 1000) {
      cabinLook = now;
      const cab = homeCabin();
      cabinTodo = !!cab && cab.open && !cab.built;
    }
    const show = free && cabinTodo;
    if (cabinBar.hidden === show) cabinBar.hidden = !show;
  }
  function startCabin() {
    const cab = homeCabin();
    if (!buildFree() || craft?.active() || !cab?.open || cab.built) return false;
    if (!toolsReady(ownedItems(builds.effective(kid)))) { hud.flash(HM().noWand || '', 6000); return false; }
    lendWand(true);
    if (craft.startPlace('cabin')) { syncCabinBar(); return true; }
    lendWand(false);
    return false;
  }
  /** 小公主站在自己哪一座島上（站在橋上就算最近的那一座）；拜訪時回傳 '' */
  function princessIsland() {
    if (!area || onVisit) return '';
    const gr = groundUnder(walker, area);
    if (gr?.island && !gr.visit && reach.has(gr.island)) return gr.island;
    let best = '';
    let bd = Infinity;
    for (const code of reach) {
      const d = isl(code);
      const dist = Math.hypot(walker.x - d.position[0], walker.z - d.position[1]);
      if (dist < bd) { bd = dist; best = code; }
    }
    return best;
  }
  /** 這座島上蓋建築會擋到的東西（島自己的座標）：別的建築、沒砍的樹、沒撿的石頭、寶箱、小公主、橋頭和公路口 */
  function blockersOf(code, except = new Set()) {
    const g = islandsGroup.children.find((x) => x.userData.island === code);
    if (!g) return { grassR: 0, shape: null, rects: [], circles: [], paths: [] };
    const w = g.userData.walk;
    const ox = g.position.x;
    const oz = g.position.z;
    const circles = [];
    for (const t of w.trees) if (!harvestView.isCut(t.id)) circles.push({ x: t.x, z: t.z, r: t.r, kind: 'tree' });
    for (const t of w.stones) if (!harvestView.isCut(t.id)) circles.push({ x: t.x, z: t.z, r: t.r, kind: 'stone' });
    for (const v of chestViews.values()) { const o = v.shown ? v.obstacle() : null; if (o) circles.push({ x: o.x - ox, z: o.z - oz, r: o.r, kind: 'chest' }); }
    circles.push({ x: walker.x - ox, z: walker.z - oz, r: Number(av.body) || 0.35, kind: 'princess' });
    return { grassR: w.grassR, shape: w.shape || null, rects: w.rects.filter((r) => !except.has(r.target)), circles, paths: pathsFor(code) };
  }
  const craftName = (type, code) => (craftConf.types[type]?.name || '') + (code ? '（' + (islandNames[code] || code) + '）' : '');
  /** 按「蓋在這裡」：扣材料（記到建設本、送到試算表），重畫島，跳祝賀、寫日記 */
  function doCraft({ type, island, ci, cj, r }) {
    if (type === 'vending') return placeVending({ island, ci, cj, r }); // 商店買的販賣機（2026-12-05）
    if (!kid || onVisit) return false;
    if (type === 'cabin') { const cab = homeCabin(); if (!cab?.open || cab.built) { hud.flash(cab?.built ? HM().cabinHave || '' : fill(HM().locked, { n: cab?.need || 0 }) + craftConf.types.cabin.name, 4000); return false; } } // 小木屋：解鎖了、還沒蓋過才行
    if (!lackOf(materialsNow(), type, craftConf).ok) { hud.flash((TY().spotBad || {}).money || '', 4000); return false; }
    const now = Date.now();
    const rec = craftRecord({ id: newEntryId(now), at: now, type, island, ci, cj, r, rules: craftConf, seq: seqOf(now) });
    return saveCraft(rec, craftName(type, island), craftConf.types[type].name);
  }
  function doZip({ bridge, side, n }) {
    if (!kid || onVisit) return false;
    if (!lackOf(materialsNow(), 'zipline', craftConf).ok) { hud.flash((TY().spotBad || {}).money || '', 4000); return false; }
    const b = plan.find((x) => x.key === bridge);
    const now = Date.now();
    const rec = ziplineRecord({ id: newEntryId(now), at: now, bridge, side, n, rules: craftConf });
    const name = rideAt(layoutNow.ziplines.length, craftConf).name; // 這一座會是哪一種
    return saveCraft(rec, name + (b ? '（' + (islandNames[b.from] || '') + '—' + (islandNames[b.to] || '') + '）' : ''), name);
  }
  function saveCraft(rec, sheetName, name) {
    if (!rec || !builds.add(kid, rec)) return false;
    try { hooks.onBuild?.(kid, { ...rec, name: sheetName }); } catch (err) { console.error(err); }
    markActive();
    handTools.swing(0.6);
    refreshOwn();
    hud.flash(fill(TY().buildDone, { name }), 5000);
    setTimeout(checkCelebrate, 900); // 「盪鞦韆蓋好了！」，寫進日記
    return true;
  }
  /** 調整完畢：每一棟搬過的記一筆「擺放」 */
  function doPlace(list) {
    if (!kid || onVisit) { refreshOwn(); return false; }
    const now = Date.now();
    list.forEach((it, i) => {
      const rec = placeRecord({ id: newEntryId(now + i), at: now + i, target: it.target, ci: it.ci, cj: it.cj, r: it.r, seq: seqOf(now + i) });
      if (!rec || !builds.add(kid, rec)) return;
      const name = it.kind === 'board'
        ? (BD().name || '留言板') + '（' + (islandNames[it.island] || '') + '）'
        : ORIGINALS.includes(it.kind)
          ? (subjects.buildings[it.kind]?.label || it.kind) + '（' + (islandNames[it.island] || '') + '）'
          : craftName(it.kind, it.island);
      try { hooks.onBuild?.(kid, { ...rec, name }); } catch (err) { console.error(err); }
    });
    refreshOwn();
    hud.flash(TY().adjustSaved || '', 3500);
    return true;
  }
  const setRay = (e) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, view.camera);
  };
  craft = createCraftMode({
    scene: view.scene,
    canvas,
    hud,
    root: hudRoot,
    rules: craftConf,
    ghost: toysConfig?.craft?.ghost || {},
    touch,
    text: TY,
    canBuild: (o = {}) => heldItem() === 'wand' && !wandLoan && buildFree(o) && toolsReady(ownedItems(builds.effective(kid))),
    freshUnlock: freshHomeUnlock,
    placeEnd: () => lendWand(false, 900),
    hasKid: () => !!kid,
    buildBlocked: () => { if (kid && riding() && heldItem() === 'wand') hud.flash(TY().rideNoBuild || '', 3500); }, // 溜滑板時按 B：提示先下來
    showAdjust: () => !offIsland() && !!kid && mode === 'walk' && !paused && !growing && !boardUI?.isOpen() && !salonUI?.isOpen && !!area && !playMode?.active(),
    canAdjust: () => (offIsland() || !kid || !area ? 'adjustBusy' : onVisit ? 'adjustNoVisit' : mode !== 'walk' || paused || growing || harvesting || calendar.isOpen() || boardUI?.isOpen() || salonUI?.isOpen || playMode?.active() ? 'adjustBusy' : ''),
    mats: () => materialsNow(),
    princess: () => ({ x: walker.x, z: walker.z, heading: walker.heading }),
    princessIsland,
    ownCodes: () => islandsGroup.children.map((g) => g.userData.island).filter((c) => reach.has(c)),
    groupOf: (code) => islandsGroup.children.find((g) => g.userData.island === code) || null,
    islandPos: (code) => { const d = isl(code); return { x: d.position[0], z: d.position[1] }; },
    grassR: (code) => islandsGroup.children.find((g) => g.userData.island === code)?.userData.walk.grassR || 0,
    shapeOf: (code) => islandsGroup.children.find((g) => g.userData.island === code)?.userData.shape || null, // 島的形狀（2026-12-12）
    blockers: blockersOf,
    bridges: () => {
      const built = kid ? builds.built(kid) : new Set();
      return plan.filter((b) => built.has(b.key)).map((b) => ({ key: b.key, from: b.from, to: b.to, line: lineOf(b), name: fill(TY().buildZipBridge, { from: islandNames[b.from] || '', to: islandNames[b.to] || '' }), hasZip: layoutNow.ziplines.some((z) => z.bridge === b.key) }));
    },
    nameOf: (target, kind) => (kind === 'board' ? (BD().name || '留言板') : ORIGINALS.includes(kind) ? subjects.buildings[kind]?.label || kind : craftConf.types[kind]?.name || kind),
    groundPoint: (e) => { setRay(e); const p = groundAt(); return p && Number.isFinite(p.x) ? { x: p.x, z: p.z } : null; },
    pickTarget: (e) => {
      setRay(e);
      for (const h of raycaster.intersectObjects(islandsGroup.children, true)) {
        for (let o = h.object; o; o = o.parent) if (o.userData?.target) return { target: o.userData.target, zip: !!o.userData.zip, island: o.userData.island };
      }
      return null;
    },
    screenDir: (x, y) => screenToGround(x, y, rig.yaw()),
    follow: (get) => rig.follow(get),
    focus: (p, scale) => rig.focus(new THREE.Vector3(p.x, 0, p.z), scale),
    followPrincess: () => { if (mode === 'walk') rig.follow(playerPoint); },
    lockDrag: (on) => rig.lockDrag(on),
    setHint: (t) => hud.setHint(t),
    restoreHint: () => hud.setHint(mode === 'map' ? (W.hintMap || text.hint) : hintNow()),
    back: () => backToAll(),
    onCraft: doCraft,
    homeCabin, // 蓋房子（2026-12-16）
    homeText: () => HM(),
    onZip: doZip,
    /** 下一座橋旁邊會蓋出哪一種；都蓋好了就是最後一座（2026-12-23） */
    nextRide: (all) => { const n = layoutNow.ziplines.length; return { n: all ? n : n + 1, ...rideAt(all ? n - 1 : n, craftConf) }; },
    onPlace: doPlace,
    restore: () => refreshOwn(),
  });

  const furnPics = createFurniturePics(); // 改變設計面板上的家具小圖
  // 房間裡放家具（2026-12-16，world/room-mode.js）
  roomMode = createRoomMode({
    canvas,
    hud,
    root: hudRoot,
    rules: homeR,
    ghost: toysConfig?.craft?.ghost || {},
    touch,
    text: HM,
    inRoom: () => inRoom,
    leave: exitRoom,
    busy: () => !!playMode?.active(),
    canUse: () => inRoom && !!kid && !onVisit && mode === 'walk' && !playMode?.active() && !paused && !growing && !calendar.isOpen(),
    holdingWand: () => heldItem() === 'wand',
    hasWand,
    lendWand,
    freshUnlock: freshHomeUnlock,
    layout: furnLayout,
    unlock: (code) => (kid ? unlockList(examRows(), builds.effective(kid), homeR).find((u) => u.code === code) : null) || { open: false, need: 0 },
    nameOf: (code) => (HM().furniture || {})[code] || code,
    group: () => roomGroup,
    lookOf: (code) => styleOf(code, roomStyles()[code], styleR),
    hideObj: (target, hide) => { const o = furnObjs.get(target); if (o) o.visible = !hide; },
    setHint: (t) => hud.setHint(t),
    restoreHint: () => hud.setHint(hintNow()),
    princess: () => ({ x: walker.x, z: walker.z, r: Number(av.body) || 0.35, heading: walker.heading }),
    screenDir: (x, y) => screenToGround(x, y, rig.yaw()),
    floorPoint: (e) => { setRay(e); const p = groundAt(); return p && Number.isFinite(p.x) ? { x: p.x, z: p.z } : null; },
    pickFurniture: (e) => furnitureAt(e),
    design: {
      rules: styleR,
      builds: () => (kid ? builds.effective(kid) : []),
      current: roomStyles,
      picks: () => stylePicks(everGoodCount(), builds.effective(kid), styleR),
      picture: (item, s, done) => (homeR.furniture[item] ? furnPics.get(item, s, furnSize(item), done) : stylePicture(s)),
      clearPictures: (stop) => (stop ? furnPics.stop() : furnPics.clear()),
      lockText: (item) => { // 這樣家具還沒解鎖：「🔒 再熟練 N 關期末考的關卡就能蓋床」
        const f = homeR.furniture[item];
        const u = f && unlockList(examRows(), builds.effective(kid), homeR).find((x) => x.code === f.unlock);
        return f && !u?.open ? fill(HM().locked, { n: u?.need || 0 }) + ((HM().furniture || {})[item] || item) : '';
      },
      missing: (item) => !!homeR.furniture[item] && !furnLayout().some((f) => f.code === item),
      preview: drawRoomStyle,
      onPick: pickStyle,
      onSave: saveStyles,
      onToggle: (on) => { if (on) lookCam(); else if (inRoom) roomCam(); },
    },
    onPut: putFurniture,
  });

  // ---------- 玩盪鞦韆、溜滑梯、溜索（2026-11-29 第 3 段；engine/playground.js、world/play-mode.js）----------
  /** 門口那一棟（魔杖蓋的）：模型、世界座標的方塊、大小 */
  function craftOf(d) {
    for (const g of islandsGroup.children) {
      const r = (g.userData.walk?.rects || []).find((x) => x.target === d.target && (!d.end || x.end === d.end));
      if (r) return { obj: r.obj, rect: { cx: r.cx + g.position.x, cz: r.cz + g.position.z, a: r.a || 0 }, size: { w: r.hw * 2, d: r.hh * 2 }, island: g.userData.island };
    }
    return null;
  }
  /** 溜索：這一頭、對面那一頭的高台、綁鋼索的地方、把手 */
  function zipOf(d) {
    const info = zipInfo.get(d.bridge);
    const b = plan.find((x) => x.key === d.bridge);
    if (!info || !b || (d.end !== 'a' && d.end !== 'b')) return null;
    const other = d.end === 'a' ? 'b' : 'a';
    const from = craftOf(d);
    const to = craftOf({ target: d.target, end: other });
    const far = area?.doors.find((x) => x.kind === 'play' && x.target === d.target && x.end === other);
    if (!from || !to || !far) return null;
    const toName = islandNames[other === 'a' ? b.from : b.to] || '';
    if (info.link) return { ride: info.ride, link: info.link, colors: info.colors, end: d.end, from: from.rect, to: to.rect, objs: [from.obj, to.obj], size: from.size, door: { x: far.x, z: far.z }, toName };
    const start = info[d.end];
    const end = info[other];
    const len = Math.hypot(end.x - start.x, end.z - start.z);
    const handle = info.cable.getObjectByName('handle');
    const grips = info.cable.getObjectByName('grips');
    const z0 = (d.end === 'a' ? -1 : 1) * (len / 2 - ZIP_INSET);
    return {
      from: from.rect, to: to.rect, size: from.size, start, end, len, door: { x: far.x, z: far.z },
      toName,
      setHandle: (k) => { if (handle) handle.position.z = z0 + (-2 * z0) * k; },
      /** 吊環轉成和小公主同一個方向（揮手時她會轉身，2026-12-22） */
      turnGrips: (yaw) => { if (grips) grips.rotation.y = yaw - info.cable.rotation.y; },
    };
  }
  playMode = createPlayMode({
    scene: view.scene,
    sfx: toolSfx, // 大砲發射的聲音
    canvas,
    hud,
    root: hudRoot,
    rules: playConf,
    touch,
    text: TY,
    gwText: GW,
    princess: () => princessModel,
    cameraPos: () => view.camera.position,
    speed: () => Number(av.speed) || 4.2,
    canPlay: () => !!kid && mode === 'walk' && !paused && !hud.isOpen() && !growing && !harvesting && !calendar.isOpen() && !boardUI?.isOpen() && !salonUI?.isOpen && !craft?.active() && !onVisit,
    blocked: () => paused || hud.isOpen() || calendar.isOpen() || boardUI?.isOpen() || salonUI?.isOpen,
    craftOf,
    zipOf,
    parkRide(kind) {
      if (!inGameWorld || !parkView?.rides?.[kind]) return null;
      const d = parkView.area.doors.find((x) => x.kind === 'gw-' + kind);
      return {
        ride: parkView.rides[kind],
        exit: d ? { x: d.x, z: d.z, heading: d.face ?? 0 } : { ...parkView.spawn },
      };
    },
    parkPanoramic(on) {
      if (!inGameWorld) return;
      if (on) rig.flyTo(new THREE.Vector3(2, 5.5, -4), 34, 22);
      else if (mode === 'walk') rig.follow(playerPoint);
    },
    parkCarouselClose(on, ride) {
      if (!inGameWorld) return;
      if (on && ride?.centerWorld) {
        const c = ride.centerWorld();
        rig.follow(playerPoint, {
          distance: 4.7,
          height: 0.28,
          lookHeight: 1.28,
          yaw: () => {
            const p = playerPoint();
            return Math.atan2(p.x - c.x, p.z - c.z) + 0.36;
          },
          freeTurn: true,
        });
      } else if (mode === 'walk') {
        rig.follow(playerPoint);
      }
    },
    resolve: (pt) => (area ? resolveWalk(pt, area, Number(av.body) || 0.35) : pt),
    best: () => (kid ? playsOf(builds.effective(kid)).best : 0),
    onFirst(type) {
      if (!kid || type in playsOf(builds.effective(kid)).first) return;
      const now = Date.now();
      const rec = playRecord({ id: newEntryId(now), at: now, type });
      if (!rec || !builds.add(kid, rec)) return;
      try { hooks.onBuild?.(kid, { ...rec, name: fill(TY().playSheet || '第一次玩{name}', { name: craftConf.types[type]?.name || craftConf.rides.find((r) => r.code === type)?.name || type }) }); } catch (err) { console.error(err); }
    },
    onBest(cm) {
      if (!kid) return;
      const now = Date.now();
      const rec = bestRecord({ id: newEntryId(now), at: now, cm });
      if (!rec || !builds.add(kid, rec)) return;
      try { hooks.onBuild?.(kid, { ...rec, name: fill(TY().playBestSheet || '盪鞦韆最高紀錄 {cm} 公分', { cm }) }); } catch (err) { console.error(err); }
    },
    active: () => { markActive(); lastInput = Date.now(); },
    dogsWait,
    dogsLanded,
    dogsRelease,
    followPrincess: () => { if (mode === 'walk') { if (inRoom) roomCam(); else rig.follow(playerPoint); } },
    // 坐在書桌看書（2026-12-23）
    deskOf,
    readRules: readRules(homeConfig?.reading),
    readText: () => HM().read || {},
    furnOf,
    funRules: funRules(homeConfig?.fun),
    cookRules: cookRules(homeConfig?.fun?.cook),
    bathRules: bathRules(homeConfig?.fun?.bath),
    funText: () => HM().fun || {},
    floorY: () => ROOM_TOP,
    roomHalf: () => ({ w: (homeR.room.w * homeR.room.cell) / 2, h: (homeR.room.h * homeR.room.cell) / 2 }),
    aspect: () => view.camera.aspect || 1,
    hideWalls: (hid) => roomView?.showWalls(hid),
    canStand: (p) => !!area && roomFits(p, area.obstacles),
    /** 溜滑梯開始時手上有道具就收起來（2026-12-05 家長） */
    putAway: () => (heldItem() ? putAway() !== false : false),
    /** 溜滑梯的特寫鏡頭（2026-12-05）：{ distance, height, lookHeight, yaw } */
    flash: (t, ms) => hud.flash(t, ms),
    slideCam: (o) => { if (mode === 'walk') rig.follow(playerPoint, o); },
    zipCam: (getPoint, o) => { if (mode === 'walk') rig.follow(getPoint, o); }, // 溜索快到對面：鏡頭轉向對面高台（2026-12-12）
    setHint: (t) => hud.setHint(t),
    restoreHint: () => hud.setHint(mode === 'map' ? (W.hintMap || text.hint) : hintNow()),
    finish(exit) {
      // 玩完：小公主放回地上（門口），鏡頭跟著她；玩到一半雲端合併進來的建設現在重畫
      walker.stop();
      walker.place({ x: exit.x, z: exit.z, heading: exit.heading ?? walker.heading });
      door = null;
      if (needRebuild) { needRebuild = false; refreshOwn(); }
      if (mode === 'walk') { if (inRoom) roomCam(); else rig.follow(playerPoint); }
      roomMode?.sync();
      setTimeout(checkCelebrate, 700); // 第一次玩：「第一次玩盪鞦韆！」，寫進日記
    },
  });

  const api = {
    progress: realProgress,
    text,
    kids,
    kid: () => (testMode ? (savedKidBeforeTest || kid) : kid),
    ledger: realLedger,
    /** 雲端合併作答紀錄後呼叫，重算畫面上的歐巴幣和寶石 */
    refreshWallet: () => { if (!testMode) showWallet(); },
    builds: realBuilds,
    board: realBoard,
    refreshBoard: () => { if (!testMode) boardUI.refresh(); },
    /** 雲端合併建設後呼叫：重畫橋、重算走得到的島和歐巴幣 */
    refreshBuilds(k = kid) {
      if (testMode) return;
      if ((k !== kid && k !== otherKid()) || growing) { showWallet(); return; }
      if (k === kid) { if (playMode?.active()) needRebuild = true; else buildOwnIslands(); syncPrincessStyle(); } // 別台裝置蓋的建築、調整的位置與造型（玩到一半等玩完再重畫）
      drawBridges();
      area = computeArea();
      showWallet();
    },
    wallet: (k = kid) => walletOf(k),
    refresh() {
      if (testMode) return;
      if (quizRoot.hidden === false || cardsUI?.isOpen || raceUI?.isOpen || pokerRoom?.isOpen || cloudRun?.isOpen || pinball?.isOpen || salonUI?.isOpen) return; // 作答、看卡、玩牌、換造型中不動
      if (lastBuilding) openBuilding(lastBuilding.code, lastBuilding.kind, lastBuilding.visit);
    },
  };
  try { hooks.onReady?.(api); } catch (err) { console.error(err); }

  // 動畫
  const clock = new THREE.Clock();
  const bob = world.island;
  let warmAt = 0;
  view.renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (cloudRun.drawing) { try { cloudRun.frame(dt); } catch (err) { console.error(err); cloudRun.close(); } return; } // 雲端快跑：自己的場景
    if (pinball.drawing) { try { pinball.frame(dt); } catch (err) { console.error(err); pinball.close(); } return; } // 彈珠台：自己的場景
    if (paused) return;
    const t = clock.elapsedTime;
    for (const g of islandsGroup.children) {
      g.position.y = Math.sin(t * bob.bobSpeed + g.userData.phase) * (bob.bobAmount || 0);
      g.traverse((o) => {
        if (o.name === 'flag') o.rotation.y = Math.sin(t * 3 + g.userData.phase) * 0.35;
        else if (o.name === 'smoke') { o.position.y = (o.userData.baseY ?? 2.94) + Math.sin(t * 1.6 + g.userData.phase) * 0.08; o.rotation.y = t * 0.35; }
      });
    }
    for (const v of bridgeViews.values()) if (v.view.buoy) v.view.buoy.position.y = Math.sin(t * 1.6 + v.line.len) * 0.15;
    stepGwDoor(t);
    if (inGameWorld) {
      parkView?.update(t, dt);
      parkView?.signFor(view.camera.position);
      if (warmAt <= t) { warmAt = t + 0.25; if (cloudRunOpen(gwDay(), gwConf) || testMode) { if (!cloudRun.warm() && !pinball.warm()) warmAt = Infinity; } else warmAt = t + 30; } // 雲端快跑和彈珠台的守護神，有空一隻一隻先做
      guardians?.update(dt, t, mode === 'walk' && !playMode?.active() ? walker : null);
      monView.group.visible = false; // 遊戲世界裡沒有錯題小怪
    } else if (inRoom) {
      monView.group.visible = false; // 小木屋房間裡也沒有
    } else {
      gwPortal?.update(t);
      skyBirds.update(t);
    }
    stepGrowing(dt);
    stepPlay(dt, t);
    vendLift = vendFx.update(dt, { playing: !!playMode?.active() });
    // 滑板：比走路快 skR.times 倍，喝草莓飲料時照快的（vendFx 每一格會先設好 boost）
    rideActive = riding() && !playMode?.active();
    if (rideActive) { walker.boost = rideBoost(walker.boost, skR.times); syncBoardLook(); }
    skateView.show(rideActive);
    syncEye();
    stepPrincess(dt);
    diveMode.update(dt, t); // 海上的寶箱、泡泡、女神（2026-12-17）
    try { seaLife?.update(dt); } catch (err) { seaLife.stop(); if (!seaLifeErr) { seaLifeErr = true; console.error(err); } } // 鯨魚、海豚（2027-01-01）
    if (!inGameWorld) {
      // 錯題小怪：每 8 秒重算一次哪些要上岸（換小孩、換日、雲端合併紀錄都會跟上），每一格爬來爬去
      if (performance.now() >= monRefreshAt) { monRefreshAt = performance.now() + 8000; refreshMonsters(); }
      monView.update(dt, t);
      monView.group.visible = !diving(); // 潛水時小怪不出現（2026-12-17）
      stepPets(dt, t);
      for (const v of chestViews.values()) v.update(dt, t);
      stepHarvest(dt);
      stepNature(dt);
      harvestView.update(dt);
      craft?.update(dt, t);
      handTools.update(dt, t);
      play.update(dt, t);
      bell.update(dt);
    } else if (inRoom) handTools.update(dt, t); // 房間裡手上的魔杖
    if (!offIsland()) waves.update(t);
    footprints.update(t);
    wheelTracks?.update(t);
    rig.update(dt);
    stepWhere();
    try { stepSanta(dt, t); } catch (err) { if (!santaErr) { santaErr = true; console.error(err); } }
    stepDecor();
    view.setIndoors(offIsland()); // 房間、遊戲世界裡一直是白天
    weather.step();
    view.update(t, rig.target);
    view.render();
  });

  // ---------- 小公主的眼睛（第一人稱，2026-12-22 家長 ok；world/camera.js 的 setEye、engine/eye-cam.js）----------
  // 開站時 setMode 就會問到提示文字，所以用 var／function
  var eyeWant = false; // 小孩選了「小公主的眼睛」
  let eyeNow = false; // 這一格真的用第一人稱（玩設施、蓋東西、潛水、特寫時先換回來，結束再切回去）
  let camSig = '';
  function eyeAllowed() {
    return mode === 'walk' && !offIsland() && !growing && !diving() && !playMode?.active() && !craft?.active() && !play.locked && !vendFx.drinking() && !rpsUI.isOpen();
  }
  function hintNow() { if (diving()) return (touch ? DV().hintTouch : DV().hint) || text.hint; return (eyeWant ? (touch ? W.hintEyeTouch : W.hintEye) : touch ? W.hintTouch : text.hint) || text.hint; }
  /** C 鍵、「🎥 換鏡頭」 */
  function toggleEye() {
    if (!eyeAllowed()) { hud.flash(W.eyeNotHere || '', 2500); return true; }
    eyeWant = !eyeWant;
    syncEye();
    hud.setHint(hintNow());
    hud.flash((eyeWant ? (touch ? W.eyeOnTouch : W.eyeOn) : W.eyeOff) || '', eyeWant ? 5000 : 2000);
    return true;
  }
  function syncEye() {
    const can = eyeAllowed();
    const now = eyeWant && can;
    if (now !== eyeNow) {
      eyeNow = now;
      rig.setEye(now, walker.heading);
      princessModel.group.visible = !now; // 自己看不到自己的頭，不然鏡頭會在頭髮裡面
    }
    const sig = eyeWant + '|' + can;
    if (sig !== camSig) { camSig = sig; hud.setCam(eyeWant, can, toggleEye); }
  }
  // ---------- 網站有新版自己更新（2026-12-23 家長 ok；world/updater.js）----------
  /** 現在重新整理會不會打斷小孩：測驗、搶答賽、小怪、遊戲世界、小視窗、蓋東西、打字打到一半都不行 */
  function updateReady() {
    const f = document.activeElement;
    if (testMode || growing || harvesting || loginOpen || (f && /^(INPUT|TEXTAREA)$/.test(f.tagName) && f.value)) return false;
    if (paused || hud.isOpen() || calendar.isOpen() || boardUI?.isOpen() || salonUI?.isOpen || pokerRoom?.isOpen || cloudRun?.isOpen || pinball?.isOpen) return false;
    if (santa?.greeting() || santa?.busy()) return false; // 聖誕老人正在打招呼、發禮物
    return !started || eyeAllowed();
  }
  /** 「✨ 有新版本，按我換上」（2026-12-29）：走路時不自己重新整理，放按鈕讓小孩自己按 */
  const updateBtn = document.createElement('button');
  updateBtn.type = 'button';
  updateBtn.className = 'update-btn';
  updateBtn.hidden = true;
  hudRoot.append(updateBtn);
  let updateGo = null;
  updateBtn.addEventListener('click', () => { updateBtn.blur(); updateGo?.(); });
  function updateButton(state, go) {
    if (go) updateGo = go;
    updateBtn.hidden = !state;
    updateBtn.disabled = state === 'busy';
    const t = (state === 'busy' ? text.updater?.busy : text.updater?.button) || '';
    if (updateBtn.textContent !== t) updateBtn.textContent = t;
  }
  setUpdateHost({ started: () => started, button: updateButton, fail: () => hud.flash(text.updater?.fail || '', 4000), ready: updateReady, say: (sec) => hud.flash(text.updater?.notice || '', sec * 1000 + 3000) });

  // ---------- 小公主在哪座島（2026-12-27 家長 ok；engine/where.js、world/where-tag.js）----------
  const whereTag = createWhereTag({ root: hudRoot, text: text.where });
  const whereV = new THREE.Vector3();
  let whereAt = null;
  function stepWhere() {
    const p = princessModel.group.position;
    whereAt = whereOf({ off: offIsland() || !area, diving: diving(), ground: area && !playMode?.active() ? groundUnder({ x: p.x, z: p.z }, area) : null, last: whereAt });
    whereTag.show(onVisit ? '' : whereName(whereAt, islandNames, text.where));
    if (mode !== 'map' || !whereAt.kind || onVisit || hud.isOpen()) { whereTag.pin(null); return; }
    // 地圖：在島上就放在那座島的名牌上面，在橋上、海上就放在小公主頭上
    const label = islandsGroup.children.find((g) => g.userData.island === whereAt.island)?.userData.label;
    const cam = view.camera;
    let up = 8;
    if (label) {
      label.getWorldPosition(whereV);
      up += label.scale.y / 2 * cam.projectionMatrix.elements[5] * hudRoot.clientHeight / 2; // 名牌不管遠近都一樣大
    } else whereV.set(p.x, p.y + 2, p.z);
    whereV.project(cam);
    const seen = whereV.z < 1 && Math.abs(whereV.x) < 1 && Math.abs(whereV.y) < 1;
    whereTag.pin(seen ? { x: (whereV.x + 1) / 2 * hudRoot.clientWidth, y: (1 - whereV.y) / 2 * hudRoot.clientHeight - up } : null);
  }

  /** 鏡頭離得很遠的島：小花、石板、草叢不畫 */
  const decorFar = Number(world.quality?.decorDistance) || 130;
  function stepDecor() {
    const c = view.camera.position;
    for (const g of islandsGroup.children) {
      const at = { x: g.position.x, z: g.position.z, r: g.userData.radius || 0 };
      if (g.userData.decor) g.userData.decor.visible = decorSeen(c, at, decorFar);
      const grass = g.userData.grass; // 離得越遠草畫越少
      if (grass) grass.count = Math.round(grass.userData.full * grassShare(Math.hypot(c.x - at.x, c.z - at.z, c.y) - at.r, view.look.grass));
    }
  }

  /** 玩設施這一格出錯時：不要讓整個畫面停住，小公主回到地上（2026-12-25） */
  function stepPlay(dt, t) {
    try { playMode?.update(dt, t); } catch (err) {
      console.error(err);
      try { playMode.abort(); } catch (e2) { console.error(e2); }
    }
  }
  /** 每一格：小公主走路、動畫、門口按鈕 */
  function stepPrincess(dt) {
    princessModel.showProp?.(!playMode?.active() && !craft?.active() && !rpsUI.isOpen() && !vendFx.drinking()); // 特殊服裝手上的小道具：玩設施時收起來
    if (playMode?.active()) {
      // 玩遊樂設施：小公主的位置由 world/play-mode.js 擺；門口按鈕先藏起來
      princessModel.animate(dt, playMode.moving());
      playMode.pose();
      princessModel.settleLegs?.();
      syncThrow();
      syncPutAway();
      craft?.sync();
      syncCabinBar();
      if (door) { door = null; hud.setEnter(null); }
      return;
    }
    if (diving()) {
      // 潛水（2026-12-17）：海上游泳，位置、姿勢、氧氣、寶箱都在 world/dive-mode.js
      const freeSea = mode === 'walk' && !hud.isOpen() && !growing && !rpsUI.isOpen();
      const ax = controls.axis();
      const dir = freeSea ? screenToGround(ax.x, ax.y, rig.yaw()) : { x: 0, z: 0 };
      diveMode.step(dt, dir, freeSea);
      princessModel.settleLegs?.(false);
      if (diving() && walker.moving > 0.2) markActive();
      syncThrow();
      syncPutAway();
      try { stepChestArrows(); } catch (err) { monArrowView?.hide(); if (!monArrowErr) { monArrowErr = true; console.error(err); } }
      if (door) { door = null; hud.setEnter(null); }
      return;
    }
    const free = mode === 'walk' && !hud.isOpen() && !boardUI?.isOpen() && !salonUI?.isOpen && !growing && !harvesting && !craft?.active() && !roomMode?.active() && !rpsUI.isOpen() && !play.locked && !vendFx.drinking() && !santa?.greeting() && !costumeOpen(); // 放家具時門口按鈕也藏起來（2026-12-16）；喝飲料時（2026-12-05）、女神猜拳、金飛盤特寫時也不能走； 蓋橋動畫、砍樹、蓋建築、調整位置、看留言板、造型室時先不能走
    if (area) {
      const ax = controls.axis();
      // 第一人稱：上下鍵前進後退、左右鍵轉身；看哪裡就面向哪裡（往後退不轉身）
      const eyeAx = eyeNow ? rig.eyeStep(dt, free ? ax : { x: 0, y: 0 }, !!walker.target, walker.heading) : null;
      const dir = !free ? { x: 0, z: 0 } : eyeAx ? eyeAx.dir : screenToGround(ax.x, ax.y, rig.yaw());
      if (free || (walker.target && !growing)) walker.update(dt, dir, area);
      if (eyeAx && !walker.target && free) walker.face(eyeAx.yaw);
      // 葡萄飲料漂浮：想往海上漂，女神出來說「海邊很危險，不可以用漂的過去」（還是要走橋）
      if (vendLift > 0 && !offIsland() && (dir.x || dir.z) && walker.moving < 0.5 && seaAhead(walker, dir, area, vendConf.sea.look, Number(av.body) || 0.35)) vendFx.seaWarn(dir);
      // 點樹／點石頭自動走過去採集：走到範圍內立刻開砍／開挖；中途改動作或換工具則取消
      if (pendingHarvest) {
        const ph = pendingHarvest;
        const toolOk = (ph.kind === 'tree' && heldItem() === 'axe') || (ph.kind === 'stone' && heldItem() === 'shovel');
        if (!free || onVisit || ph.who !== kid || !toolOk || harvestView.isCut(ph.id) || dir.x || dir.z) {
          pendingHarvest = null;
        } else if (Math.hypot(walker.x - ph.x, walker.z - ph.z) <= ph.reach) {
          pendingHarvest = null;
          harvestOne(ph.id);
        } else if (!walker.target) {
          pendingHarvest = null;
        }
      }
      const ground = surfaceAt(walker, area, area.top);
      // 走下沙灘時慢慢降下去，不會一下子掉下去；喝了葡萄飲料漂在空中（vendLift）
      const y = princessModel.group.position.y;
      const gy = ground.y + vendLift + (rideActive ? skR.lift * princessModel.group.scale.y : 0); // 踩著滑板高一點
      princessModel.group.position.set(walker.x, Math.abs(y - gy) > 0.8 ? gy : y + (gy - y) * Math.min(1, dt * 12), walker.z);
      footprints.step(walker, walker.heading, !offIsland() && ground.beach && walker.moving > 0.2 && !vendFx.floating() && !rideActive, ground.y);
      wheelTracks?.step(walker, walker.heading, !offIsland() && ground.beach && walker.moving > 0.2 && !vendFx.floating() && rideActive, ground.y, princessModel.group.scale.x); // 滑板在沙灘上的輪子痕跡
      princessModel.group.rotation.y = walker.heading;
      if (walker.moving > 0.2) markActive(); // 今天有來玩（一天只記一次）
    }
    princessModel.animate(dt, walker.moving, rideActive ? skatePose(skState, dt, walker.moving, skR) : null);
    if (rideActive) skateView.update(dt, walker.moving);
    play?.pose(walker.moving > 0.2);
    vendFx.pose(); // 喝飲料的手勢
    princessModel.settleLegs?.(); // 腿擺得像真人（2026-12-24）
    syncThrow();
    syncPutAway();
    try { stepMonArrows(); } catch (err) { monArrowView?.hide(); if (!monArrowErr) { monArrowErr = true; console.error(err); } }
    craft?.sync();
    syncCabinBar();
    // 站在姐妹的群島上：上方中間「拜訪中・不記成績」
    const nowVisit = !!(area && roadInfo && groundUnder(walker, area)?.visit);
    if (nowVisit !== onVisit) { onVisit = nowVisit; hud.setVisit(onVisit ? R().visitTag : ''); }
    const want = free && area ? nearestDoor(walker, offIsland() ? area.doors : area.doors.concat(monView.doors()), doorDistance) : null;
    if ((want?.id || null) !== (door?.id || null)) {
      door = want;
      let label = null;
      if (want?.kind === 'gw-portal') {
        const unlocked = !!(kid && isGameWorldUnlocked(builds.effective(kid)));
        const today = gwOpen();
        const W = GW().weekend || {};
        label = !today.open ? (today.why === 'closed' ? W.closedDoor : W.door) : unlocked ? (GW().doorEnter || '🎡 進入遊戲世界') : (GW().doorUnlock || '✨ 開啟遊戲世界');
      } else if (want?.kind === 'gw-bigtwo') {
        label = GW().doorBigTwo || '🃏 進入大老二撲克牌館';
      } else if (want?.kind === 'gw-carousel') {
        label = GW().doorCarousel || '🎠 搭旋轉木馬';
      } else if (want?.kind === 'gw-ferris') {
        label = GW().doorFerris || '🎡 搭摩天輪';
      } else if (want?.kind === 'gw-records') {
        label = GW().doorRecords || '🏆 查看遊戲成績';
      } else if (want?.kind === 'gw-run') {
        label = testMode || cloudRunOpen(gwDay(), gwConf) ? GW().doorRun : GW().doorRunSoon;
      } else if (want?.kind === 'gw-pin') {
        label = testMode || pinballOpen(gwDay(), gwConf) ? GW().doorPin : GW().doorPinSoon;
      } else if (want?.kind === 'gw-return') {
        label = GW().doorReturn || '🏠 穿過任意門返回故事島';
      } else if (want?.kind === 'chest') {
        label = chestOpen || chestViewOf(want.item).busy ? null : TY().door || null;
      } else if (want?.kind === 'play') {
        label = fill(TY().playDoor || '{name}', { name: want.name || '' }) || null;
      } else if (want?.kind === 'cabin') {
        label = HM().enter || null; // 小木屋（2026-12-16）
      } else if (want?.kind === 'read') {
        label = HM().read?.door || null; // 坐在書桌看書（2026-12-23）
      } else if (want?.kind === 'fun') {
        label = HM().fun?.door?.[want.furn] || null; // 床、沙發（2026-12-23）
      } else if (want?.kind === 'room-exit') {
        label = HM().leave || null;
      } else if (want?.kind === 'vending') {
        label = VT().door || null;
      } else if (want?.kind === 'monster') {
        label = want.label || null; // 錯題小怪（2026-12-07）；學會了：收服（2026-12-09）
      } else if (want?.kind === 'chop' || want?.kind === 'dig') {
        label = harvesting ? null : (want.kind === 'chop' ? TY().chopDoor : TY().digDoor) || null;
      } else if (want?.kind === 'bridge') {
        const b = bridgeViews.get(want.key)?.b;
        label = b ? fill(B().door, { to: isl(otherEnd(b))?.name || '' }) : null;
      } else if (want?.kind === 'board') {
        label = BD().door || '💌 看留言板';
      } else if (want) {
        const b = subjects.buildings[want.kind];
        label = b ? fill(W.enter || '{name}', { name: b.label }) : null;
      }
      hud.setEnter(label, enterDoor);
    }
  }

  return {
    ...api, openIsland, openBuilding, backToAll, setMode, resetView, mode: () => mode, quiz, cards: cardsUI, race: raceUI, pokerRoom, cloudRun, pinball, boardUI, openBoard, openGameWorldPortal, enterGameWorld, exitGameWorld, openGameWorldRecords, enterTestMode, exitTestMode, testMode: () => testMode, openBridge, openRoad, calendar, openShop, buyPet, buySlot, buyItem, recolorPet, openEquip, useItem, putAway, openChest,
    /** 檢查用（自動測試讀小公主在哪、走得到哪些島）；網站本身不用 */
    debug: { seaLife: () => seaLife, guardians: () => guardians, weather, startCabin, enterRoom, roomMode, eye: () => ({ want: eyeWant, now: eyeNow }), toggleEye, monsters: () => monView.debug(), arrows: () => monArrowView?.debug() || [], ride: () => ({ on: riding(), active: rideActive, boost: walker.boost, y: princessModel.group.position.y, board: skateView.group.visible }), rideOn, rideOff, battle: () => (lastMonLv ? lastMonLv.questions.map((q) => (q.type === '選擇' ? { pick: q.options.findIndex((o) => o.correct) } : { ans: (q.answers || [])[0] ?? '' , tiles: Array.isArray(q.tiles) })) : null), monsterList, startMonster, refreshMonsters: () => { monRefreshAt = 0; }, focusNow, news: () => ({ ready: newsReady, list: newsList.map((v) => v.id), open: newsOpen, seen: kid ? readSeen(store.get('news.' + kid)) : null }), loginNow, loginOpen: () => loginOpen, openHistory, openLoginInfo, progressNow,
      footprints: () => footprints.count(), wheelTracks: () => wheelTracks?.count() || 0, walker, area: () => area, reach: () => [...reach], mist: () => mistGroup.children.map((m) => m.userData.mist), bridges: () => [...bridgeViews].map(([k, v]) => k + ':' + v.kind), growing: () => !!growing, road: () => roadView?.kind || null, roadOwner: () => roadInfo?.kid || null, visitReach: () => [...visitReach], onVisit: () => onVisit, roadLine: () => roadLine, visitRoot,
      pets: () => [...petViews.values()].map((p) => ({ key: p.pet.key, name: p.pet.name, gift: !!p.pet.gift, look: p.look.look, voice: p.look.voice, x: p.walker.x, z: p.walker.z, moving: p.walker.moving, tag: p.tagText, target: !!p.walker.target, size: p.look.size, speed: p.look.speed, body: petBody(p.look), palette: p.pet.palette || 0, color: p.look.colors.body, gather: p.gather?.phase || '', wait: !!p.gather?.fixed, parade: !!p.gather?.parade, slot: p.gather?.parade ? p.gather.slot ?? -1 : -1, cat: p.look.look === 'cat', trick: p.brain.trick ? { name: p.brain.trick.name, t: p.brain.trick.t, dur: p.brain.trick.dur } : null, rotY: p.model.group.rotation.y, heading: p.walker.heading, boost: p.walker.boost })),
      seaPets: () => [...petViews.values()].filter((p) => p.sea).map((p) => ({ key: p.pet.key, name: p.pet.name, species: p.look.species, mode: p.sea.mode, x: p.sea.x, z: p.sea.z, gather: p.gather?.phase || '', wx: p.walker.x, wz: p.walker.z, color: p.look.colors.body, palette: p.pet.palette || 0, y: p.model.group.position.y })),
      seaTired: () => seaTiredNow(), seaFee: () => seaFeeOf(kid), waiting: () => subjects.islands.map((d) => ({ island: d.code, list: waitingOf(d).map((w) => w.code) })), streaks: () => streaksNow(), spawn: () => ({ ...(monSpawn.get(kid) || {}) }), rollIsland, openCatch, startLearned, catchSea, releaseSea,
      dragons: () => [...petViews.values()].filter((p) => isDragon(p.look)).map((p) => ({ key: p.pet.key, name: p.pet.name, flight: p.dragon?.flight?.kind || '', ft: p.dragon?.ft || 0, dur: p.dragon?.flight?.duration || 0, roared: !!p.dragon?.roared, y: p.model.group.position.y, x: p.model.group.position.x, z: p.model.group.position.z, edge: p.dragon?.edge || null, wx: p.walker.x, wz: p.walker.z, target: !!p.walker.target, trick: p.brain.trick?.name || '', gather: p.gather?.phase || '', size: p.look.size, color: p.look.colors.body, eye: p.look.colors.eye })),
      dragonFly: (key) => { const p = [...petViews.values()].find((q) => q.pet.key === key && isDragon(q.look)); return !!p && !p.dragon?.flight && dragonIslandFlight(p, area?.pets); },
      petTrick: (key, name) => { const p = [...petViews.values()].find((q) => q.pet.key === key && !q.visit); return !!p && p.brain.forceTrick(name, petAreaWith(p, area?.pets)); },
      bell: () => ({ held: bell.held, ringing: bell.ringing, played: bell.played }), ringBell, putShown: () => putShown, ringShown: () => ringShown, princessAt: () => ({ x: walker.x, z: walker.z, heading: walker.heading }),
      petGroup: (key) => [...petViews.values()].find((p) => p.pet.key === key)?.model.group || null,
      barked: () => voice.played, barkSoon: () => { for (const p of petViews.values()) p.nextBark = 0; },
      giftPending: () => (kid ? pendingGift(builds.effective(kid), petConf)?.code || '' : ''), claimGift,
      petArea: () => area?.pets || null, hungry: () => hungry, petPrints: () => [...petPrints.values()].reduce((n, f) => n + f.count(), 0),
      frisbee: () => play.debug(), rpsOpen: () => rpsUI.isOpen(), goddessDone: () => play.goddessDone(), chest: () => ({ shown: chestView.shown, busy: chestView.busy, x: chestView.group.position.x, z: chestView.group.position.z, door: chestView.door() }),
      chests: () => [...chestViews].map(([code, v]) => ({ code, shown: v.shown, busy: v.busy, x: v.group.position.x, z: v.group.position.z, door: v.door() })),
      harvest: () => ({ targets: harvestView.targets().map((t) => ({ ...t, cut: harvestView.isCut(t.id) })), bag: kid ? bagOf() : null, nature: natureMem ? JSON.parse(JSON.stringify(natureMem)) : null, mats: kid ? materialsNow() : null, busy: !!harvesting, pending: pendingHarvest?.id || '', held: handTools.held, floats: harvestView.floating(), sfxPlayed: toolSfx.played }),
      harvestOne: (id) => harvestOne(id),
      vending: () => ({ ...vendFx.debug(), active: drinkNow() ? { code: drinkNow().code, left: drinkNow().left } : null, shop: kid ? vendingShopNow(walletOf(kid), builds.effective(kid)).state : '', placed: layoutNow.crafts.find((c) => c.type === 'vending') || null }), openVending, buyDrink, buyVending,
      craft: () => craft.debug(), craftMode: craft, play: () => playMode.debug(), held: () => heldItem(), cam: () => ({ x: view.camera.position.x, y: view.camera.position.y, z: view.camera.position.z, yaw: rig.yaw(), px: princessModel.group.position.x, py: princessModel.group.position.y, pz: princessModel.group.position.z }), playMode, landBarks: () => landBarks, placePet: (key, x, z) => { const p = [...petViews.values()].find((q) => q.pet.key === key && !q.visit); if (p) { p.walker.place({ x, z, heading: 0 }); p.placed = true; } return !!p; }, plays: () => (kid ? playsOf(builds.effective(kid)) : null), zipHandle: (key) => zipInfo.get(key)?.cable.getObjectByName('handle')?.position.z ?? null, layout: () => JSON.parse(JSON.stringify(layoutNow)), buried: () => [...buriedIds],
      rects: (code) => (islandsGroup.children.find((g) => g.userData.island === code)?.userData.walk.rects || []).map(({ obj, ...r }) => r),
      zipCables: () => zipGroup.children.length,
      tickNature: (secs) => { lastInput = Date.now(); for (let i = 0; i < secs; i++) stepNature(1, true); },
      flushBag: () => flushBag(true),
      throwShown: () => throwShown, press: () => (canThrow() ? play.press() : false), letGo: (c) => play.letGo(c),
      santa: () => santa?.debug(), santaApi: () => santa, santaState: () => santaNow(),
      dive: () => diveMode.debug(), diveIn, diveUp, diveDrain: () => diveMode.drain(), diveChest: () => diveMode.chestHere(), o2: () => o2Now(), diveClaim: () => checkDiveClaim(), onBeach: () => onBeach(),
      visitPets: () => [...petViews.values()].filter((p) => p.visit).map((p) => ({ name: p.pet.name, x: p.walker.x, z: p.walker.z, busy: p.busy })) },
  };
}

function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
