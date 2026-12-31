// world/calendar.js
// 群島左上角的日曆（傳統臺灣撕日曆的樣子）：民國年、干支生肖、月份、節氣、大大的日期（週末和國定假日紅字）、
// 星期、農曆、日干支；下面是「今天生日」「今天是什麼日子」，點了跳出小視窗用小學生看得懂的話介紹。
// 日期和農曆在 engine/lunar.js 算，每天的名人和紀念日讀 content/calendar/月-日.md（engine/daybook.js）。
// 所有從檔案來的文字都用 textContent 放進畫面，不會被當成 HTML。
import { calendarDay } from '../engine/lunar.js';
import { parseDaybook, subtitleOf, diaryPages, diaryTail } from '../engine/daybook.js';

const NS = 'http://www.w3.org/2000/svg';
// 100 種圖案：本專案自己畫的簡單線條圖（viewBox 0 0 64 64），fill 的部分用 [d, 'fill'] 表示
const ICON_PATHS = {
  功夫: ['M38 12m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0', 'M36 19l-6 16 10 8 4 14', 'M30 35l-12 10', 'M34 24l14-4', 'M34 24l-16-6', ['M23 31h16v5H23z', '#f2b829']],
  吉他: ['M40 10l14 14', 'M44 14L28 30', ['M28 30c-6-4-14-2-16 4-2 5 2 8 1 12s3 9 8 8 6-6 10-6 9-3 8-10-5-6-11-8z', '#fff'], 'M24 42m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  鍵盤: [['M8 20h48v26H8z', '#fff'], 'M16 20v26M24 20v26M32 20v26M40 20v26M48 20v26', ['M14 20h4v14h-4zM22 20h4v14h-4zM38 20h4v14h-4zM46 20h4v14h-4z', '#3b2a30']],
  麥克風: [['M24 8h16v24a8 8 0 0 1-16 0z', '#fff'], 'M16 30a16 16 0 0 0 32 0', 'M32 46v10M22 56h20'],
  書: [['M8 14c8-3 16-3 24 2v36c-8-5-16-5-24-2z', '#fff'], ['M56 14c-8-3-16-3-24 2v36c8-5 16-5 24-2z', '#fff']],
  畫筆: ['M48 8l8 8-26 26-10 2 2-10z', ['M14 46c-6 2-6 8-8 10 6 0 12-2 14-6', '#e8506a']],
  教師: [['M8 46l24 8 24-8V22l-24 8-24-8z', '#fff'], 'M32 30v24', ['M32 16m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#e8506a'], 'M32 8c0-3 2-5 5-5'],
  科學: ['M24 8h16', 'M27 8v16L12 52a4 4 0 0 0 4 6h32a4 4 0 0 0 4-6L37 24V8', ['M17 44h30l4 8a2 2 0 0 1-2 3H15a2 2 0 0 1-2-3z', '#7fd4f5']],
  地球: [['M32 32m-22 0a22 22 0 1 0 44 0a22 22 0 1 0-44 0', '#c9e7ff'], ['M20 18c6 2 8 8 4 12s2 8 6 10-2 10-6 12', '#9fdc8c'], ['M40 14c-4 6 4 8 8 12s-2 10 4 12', '#9fdc8c']],
  火箭: [['M32 6c10 8 12 22 8 34H24C20 28 22 14 32 6z', '#fff'], 'M32 22m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M24 40l-8 10 10-2M40 40l8 10-10-2', ['M28 44h8l-4 12z', '#f2b829']],
  運動: [['M32 32m-22 0a22 22 0 1 0 44 0a22 22 0 1 0-44 0', '#fff'], 'M32 10v44M10 32h44', 'M16 16c8 8 8 24 0 32M48 16c-8 8-8 24 0 32'],
  電影: [['M8 20h48v32H8z', '#fff'], 'M8 20l6-10h40l-6 10', 'M22 10l-6 10M34 10l-6 10M46 10l-6 10', ['M28 30l12 6-12 6z', '#3b2a30']],
  愛心: [['M32 54S8 40 8 24a12 12 0 0 1 24-4 12 12 0 0 1 24 4c0 16-24 30-24 30z', '#ff8fab']],
  花: [['M32 20m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M20 28m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M44 28m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M25 40m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M39 40m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0', '#ffb7c5'], ['M32 31m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#f2b829'], 'M32 48v12'],
  樹: [['M32 6L12 34h12L14 48h36L40 34h12z', '#9fdc8c'], 'M32 48v12'],
  旗子: ['M14 58V6', ['M14 8h34l-8 10 8 10H14', '#e8506a']],
  蛋糕: [['M10 34h44v22H10z', '#fff'], 'M10 42c6 4 10 4 14 0s10-4 14 0 10 4 16 0', 'M22 34v-8M32 34v-8M42 34v-8', ['M22 20c-2-2-2-4 0-6 2 2 2 4 0 6zM32 20c-2-2-2-4 0-6 2 2 2 4 0 6zM42 20c-2-2-2-4 0-6 2 2 2 4 0 6z', '#f2b829']],
  星星: [['M32 6l7 16 18 2-13 12 4 18-16-9-16 9 4-18L7 24l18-2z', '#ffd34d']],
  // 2026-11-27 晚上加的 12 種（11-28～11-30 用到的）
  皇冠: [['M10 46l-2-28 13 12 11-18 11 18 13-12-2 28z', '#f2b829'], ['M10 46h44v8H10z', '#ffd34d'], ['M32 34m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#e8506a']],
  帆船: [['M32 8v36', 'none'], ['M34 10c10 8 14 20 14 30H34z', '#fff'], ['M30 16c-6 6-10 14-10 24h10z', '#ffd3e0'], ['M8 44h48l-8 10H16z', '#d9a86c'], 'M4 58c5-2 8 2 13 0s8-2 13 0 8 2 13 0 8-2 13 0'],
  木筏: [['M8 40h48v8H8z', '#d9a86c'], 'M16 40v8M24 40v8M32 40v8M40 40v8M48 40v8', 'M32 40V12', ['M32 12l16 8-16 8z', '#e8506a'], 'M4 56c5-2 8 2 13 0s8-2 13 0 8 2 13 0 8-2 13 0'],
  獅子: [['M32 32m-22 0a22 22 0 1 0 44 0a22 22 0 1 0-44 0', '#f2b829'], ['M32 34m-13 0a13 13 0 1 0 26 0a13 13 0 1 0-26 0', '#ffe08a'], ['M27 30m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M37 30m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#3b2a30'], ['M29 37h6l-3 3z', '#3b2a30'], 'M32 40v3M28 44c2 2 6 2 8 0'],
  聲波: [['M8 26h8l10-10v32L16 38H8z', '#fff'], 'M34 24c4 4 4 12 0 16', 'M42 18c8 8 8 20 0 28', 'M50 12c11 11 11 29 0 40'],
  留聲機: [['M14 44h30v12H14z', '#d9a86c'], ['M18 42h22l-2-4H20z', '#3b2a30'], 'M29 38V28', ['M28 30L44 10c8 4 12 12 12 20z', '#f2b829'], 'M44 10l-4 8M50 14l-6 8M55 22l-8 6'],
  望遠鏡: [['M10 30l34-14 5 11-34 14z', '#c9e7ff'], ['M44 16l8-3 5 11-8 3z', '#fff'], 'M28 34l-10 22M30 34l4 22M29 34l-2 22', ['M8 30l4-2 5 11-4 2z', '#3b2a30']],
  放大鏡: [['M26 26m-16 0a16 16 0 1 0 32 0a16 16 0 1 0-32 0', '#e4f4ff'], 'M20 18a9 9 0 0 1 10-2', ['M37 37l6-6 15 15-6 6z', '#b07a4f']],
  鋼筆: [['M40 6l18 18-24 24-12 4 4-12z', '#7fa8e8'], ['M22 40l-8 16 16-8', '#f2b829'], 'M18 50l6-6', 'M34 12l18 18'],
  草帽: [['M6 42c0-6 52-6 52 0s-52 6-52 0z', '#f2d38a'], ['M18 40c0-14 4-22 14-22s14 8 14 22z', '#f2d38a'], ['M18 34h28v5H18z', '#e8506a'], 'M24 26l2 8M32 22v12M40 26l-2 8'],
  鎖頭: ['M20 30V20a12 12 0 0 1 24 0v10', ['M12 30h40v26H12z', '#f2b829'], ['M32 41m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', '#3b2a30'], 'M32 45v5'],
  電腦: [['M8 10h48v32H8z', '#c9e7ff'], 'M8 36h48', ['M26 42h12l2 8H24z', '#fff'], ['M16 50h32v6H16z', '#fff'], 'M16 20l6 5-6 5M26 30h10'],
  // 2026-11-28 加的 19 種（12-01～12-15 用到的；別的寫法在 engine/daybook.js 的 ICON_ALIASES）
  獎盃: [['M20 10h24v14a12 12 0 0 1-24 0z', '#f2b829'], 'M20 14h-8c0 8 4 12 10 12M44 14h8c0 8-4 12-10 12', 'M32 36v10', ['M22 46h20v8H22z', '#d9a86c']],
  音符: [['M22 46m-7 0a7 6 0 1 0 14 0a7 6 0 1 0-14 0', '#3b2a30'], ['M46 40m-7 0a7 6 0 1 0 14 0a7 6 0 1 0-14 0', '#3b2a30'], 'M29 46V14l24-6v32', ['M29 14l24-6v8l-24 6z', '#3b2a30']],
  貓: [['M14 26l2-18 12 10h8l12-10 2 18c4 6 4 18-4 24-6 4-22 4-28 0-8-6-8-18-4-24z', '#f2b829'], ['M24 32m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M40 32m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#3b2a30'], ['M30 39h4l-2 3z', '#e88a8a'], 'M32 42c-2 3-6 3-8 1M32 42c2 3 6 3 8 1', 'M6 38l12 2M6 44l12-1M58 38l-12 2M58 44l-12-1'],
  燈泡: [['M32 6a16 16 0 0 0-10 28c3 3 4 6 4 10h12c0-4 1-7 4-10A16 16 0 0 0 32 6z', '#ffe08a'], ['M26 44h12v8H26z', '#d9d2cc'], 'M28 56h8', 'M28 30l4-6 4 6'],
  城堡: [['M10 24h8v-6h4v6h4v-6h12v6h4v-6h4v6h8v32H10z', '#fff'], ['M26 56V46a6 6 0 0 1 12 0v10z', '#d9a86c'], ['M15 32h6v6h-6zM43 32h6v6h-6z', '#c9e7ff'], 'M32 18V6', ['M32 6l10 4-10 4z', '#e8506a']],
  鴿子: [['M10 36c6-12 20-14 30-8l10-6-2 10c2 10-8 18-20 18-8 0-14-4-18-14z', '#fff'], ['M24 30c4-10 12-16 20-16-2 8-8 14-16 18z', '#fff'], ['M50 22l8-2-6 6z', '#f2b829'], ['M45 27m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', '#3b2a30'], ['M6 46c4 0 8-2 10-6 0 4 2 8 6 8', '#9fdc8c']],
  天秤: ['M32 10v42', ['M20 52h24v6H20z', '#d9a86c'], 'M12 18h40', 'M12 18l-7 16M12 18l7 16M52 18l-7 16M52 18l7 16', ['M4 34h16a8 8 0 0 1-16 0zM44 34h16a8 8 0 0 1-16 0z', '#f2b829'], ['M32 10m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#f2b829']],
  商店: [['M10 26h44v30H10z', '#fff'], ['M8 26l4-14h40l4 14z', '#e8506a'], 'M19 12l-2 14M27 12l-1 14M37 12l1 14M45 12l2 14', ['M16 34h14v10H16z', '#c9e7ff'], ['M36 34h12v22H36z', '#d9a86c']],
  雕像: [['M32 18m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#fff'], ['M20 44c0-10 6-16 12-16s12 6 12 16z', '#fff'], ['M16 44h32v6H16zM20 50h24v6H20z', '#d9d2cc']],
  鐵塔: ['M32 4v8', ['M28 12h8l10 44H18z', '#d9a86c'], 'M22 40h20M25 27h14', ['M26 56c0-8 12-8 12 0z', '#fff']],
  高山: [['M4 54l18-30 10 14 10-20 18 36z', '#9fdc8c'], ['M42 18l-6 12 4-2 4 4 4-4z', '#fff']],
  企鵝: [['M32 6c10 0 14 10 14 22s4 20-2 26H20c-6-6-2-14-2-26S22 6 32 6z', '#3b2a30'], ['M32 20c6 0 8 8 8 16s0 14-8 14-8-6-8-14 2-16 8-16z', '#fff'], ['M27 15m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M37 15m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', '#fff'], ['M29 21h6l-3 4z', '#f2b829'], ['M20 54h9l-4 5zM35 54h9l-4 5z', '#f2b829']],
  禮帽: [['M20 8h24v32H20z', '#3b2a30'], ['M8 40h48v6H8z', '#3b2a30'], ['M20 32h24v6H20z', '#e8506a'], ['M24 52l8 4 8-4v8l-8-4-8 4z', '#e8506a']],
  蠟燭: [['M24 26h16v30H24z', '#fff'], ['M32 6c6 6 6 12 0 16-6-4-6-10 0-16z', '#f2b829'], 'M32 22v4', ['M18 56h28v4H18z', '#d9a86c']],
  禮物: [['M10 26h44v10H10z', '#e8506a'], ['M14 36h36v20H14z', '#ff8fab'], 'M32 26v30', ['M32 26c-4-10-16-10-14-2 2 4 10 2 14 2zM32 26c4-10 16-10 14-2-2 4-10 2-14 2z', '#f2b829']],
  紅綠燈: [['M22 6h20v44H22z', '#3b2a30'], ['M32 15m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#e8506a'], ['M32 28m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#f2b829'], ['M32 41m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#3fbf7a'], 'M32 50v10'],
  禁止: [['M32 32m-22 0a22 22 0 1 0 44 0a22 22 0 1 0-44 0', '#e8506a'], ['M32 32m-15 0a15 15 0 1 0 30 0a15 15 0 1 0-30 0', '#fff'], ['M19 23l4-4 22 22-4 4z', '#e8506a']],
  冰箱: [['M16 6h32v52H16z', '#e4f4ff'], 'M16 24h32', 'M22 12v6M22 30v10'],
  對話框: [['M8 12h48v28H28l-12 12V40H8z', '#fff'], 'M18 22h28M18 30h18'],
  // 2026-12-15 加的 14 種（12-16～12-21 用到的）
  火車: [['M8 14h18v32H8z', '#e8506a'], ['M26 26h26v20H26z', '#7fa8e8'], ['M42 14h8v12h-8z', '#3b2a30'], ['M12 19h10v9H12z', '#fff'], ['M16 50m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M34 50m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M48 50m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#3b2a30'], 'M4 58h56'],
  茶葉箱: [['M8 16h48v8H8z', '#b07a4f'], ['M10 24h44v32H10z', '#d9a86c'], ['M22 44c4-10 16-12 22-10-2 10-12 14-22 10z', '#9fdc8c'], 'M22 44l12-6'],
  火山: [['M26 14a5 5 0 0 1 8-6 5 5 0 0 1 8 4 4 4 0 0 1-2 8H28a4 4 0 0 1-2-6z', '#d9d2cc'], ['M4 56l18-30h20l18 30z', '#b07a4f'], ['M22 26h20l-5 10 3 8-7-5-4 7-1-10z', '#e8506a']],
  蚊子: [['M36 28c-4-10 0-18 6-18 2 6 0 14-6 18z', '#e4f4ff'], ['M40 30c2-10 10-14 14-12-2 6-8 12-14 12z', '#e4f4ff'], ['M22 32c6-4 20-4 26 2-4 6-20 6-26-2z', '#3b2a30'], ['M18 32m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#3b2a30'], 'M13 34L4 40', 'M28 36l-6 14M34 37l-2 14M40 36l4 14'],
  電視: ['M24 18l-8-12M40 18l8-12', ['M8 18h48v32H8z', '#fff'], ['M14 24h28v20H14z', '#c9e7ff'], ['M50 28m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M50 38m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#3b2a30'], 'M16 50l-4 8M48 50l4 8'],
  行李箱: ['M24 20v-8h16v8', ['M10 20h44v34H10z', '#7fa8e8'], 'M20 20v34M44 20v34', ['M26 30h12v10H26z', '#ffd34d'], ['M16 58m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M48 58m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#3b2a30']],
  芭蕾舞鞋: ['M24 30c-4-8-10-14-16-18M30 30c2-10 8-16 16-20', ['M6 42c0-6 6-12 16-12h18c10 0 18 6 18 12s-6 8-14 8H16c-6 0-10-2-10-8z', '#ffb3c7'], ['M18 34c4-4 16-4 20 0-4 4-16 4-20 0z', '#ff8fab'], 'M46 32c4 2 6 6 6 10', 'M12 46h36'],
  鎖鏈: [['M14 26h10a6 6 0 0 1 0 12H14a6 6 0 0 1 0-12z', '#d9d2cc'], ['M36 30c0-3 2-4 4-4h10a6 6 0 0 1 0 12H40c-2 0-4-1-4-4', '#d9d2cc'], 'M30 16l2 6M37 15l-1 7M29 48l3-5M36 49l-1-6'],
  盾牌: [['M32 6l22 8v16c0 14-10 22-22 28C20 52 10 44 10 30V14z', '#7fa8e8'], ['M32 18l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z', '#ffd34d']],
  蘋果: ['M32 18c0-6 2-10 4-12', ['M32 18c-8-6-22-4-22 12 0 14 10 26 22 22 12 4 22-8 22-22 0-16-14-18-22-12z', '#e8506a'], ['M36 12c4-6 12-6 14-2-4 4-10 4-14 2z', '#9fdc8c']],
  衛星: [['M6 28h16v8H6zM42 28h16v8H42z', '#7fa8e8'], 'M14 28v8M50 28v8M22 32h4M38 32h4', ['M26 26h12v12H26z', '#d9d2cc'], 'M32 26v-8', ['M26 16c0 3 12 3 12 0z', '#fff'], 'M44 12c4 2 6 6 6 10M48 6c6 4 10 10 10 16'],
  飛機: [['M8 28l-2-12h6l10 12z', '#e8506a'], ['M6 34c0-4 4-6 10-6h30c6 0 12 3 12 6s-6 6-12 6H16c-6 0-10-2-10-6z', '#fff'], ['M26 36l-6 16h8l12-16z', '#7fa8e8'], 'M34 32h2M40 32h2M46 32h2'],
  郵輪: [['M34 12h8v10h-8z', '#e8506a'], ['M20 22h24v8H20z', '#fff'], ['M14 30h36v10H14z', '#c9e7ff'], ['M4 40h56l-8 14H12z', '#fff'], 'M18 46h2M28 46h2M38 46h2M48 46h2', 'M4 60c5-3 9-3 14 0s9 3 14 0 9-3 14 0 9 3 14 0'],
  聖誕樹: [['M28 54h8v6h-8z', '#b07a4f'], ['M32 8L18 24h8L14 40h10L10 54h44L40 40h10L38 24h8z', '#5cbf6b'], ['M26 32m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M38 44m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M24 48m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#e8506a'], ['M32 2l2 4h4l-3 3 1 4-4-2-4 2 1-4-3-3h4z', '#ffd34d']],
  // 2026-12-22 加的 26 種（12-22～12-31 用到的）
  甲蟲: ['M18 26l-9-5M16 36H6M18 45l-9 6M46 26l9-5M48 36h10M46 45l9 6', 'M28 12l-5-6M36 12l5-6', ['M32 17m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#3b2a30'], ['M32 22c12 0 16 8 16 17S42 58 32 58 16 48 16 39s4-17 16-17z', '#e8506a'], 'M32 22v36', ['M24 34m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M40 34m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M25 46m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M39 46m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', '#3b2a30']],
  計算機: [['M14 6h36v52H14z', '#7fa8e8'], ['M20 12h24v11H20z', '#dff5d8'], ['M20 29h6v6h-6zM29 29h6v6h-6zM20 38h6v6h-6zM29 38h6v6h-6zM20 47h6v6h-6zM29 47h6v6h-6z', '#fff'], ['M38 29h6v6h-6zM38 38h6v15h-6z', '#f2b829']],
  湯圓: [['M22 14c-3-3 3-5 0-9M32 14c-3-3 3-5 0-9M42 14c-3-3 3-5 0-9', 'none'], ['M20 28m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M44 28m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#fff'], ['M32 25m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0', '#ffb3c7'], ['M6 32h52c0 14-10 22-26 22S6 46 6 32z', '#7fa8e8'], ['M22 54h20v5H22z', '#fff'], 'M14 41c4 4 8 4 12 0s8-4 12 0 8 4 12 0'],
  尺規: [['M8 58V18l40 40z', '#ffd34d'], ['M17 49V38l11 11z', '#fff'], 'M8 28h4M8 36h4M8 44h4', ['M42 12l-10 34M44 12l12 34', 'none'], ['M43 10m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#e8506a'], 'M34 34h18'],
  齒輪: [['M48.5 28.0L56.6 27.8L56.6 36.2L48.5 36.0L46.5 40.8L52.4 46.4L46.4 52.4L40.8 46.5L36.0 48.5L36.2 56.6L27.8 56.6L28.0 48.5L23.2 46.5L17.6 52.4L11.6 46.4L17.5 40.8L15.5 36.0L7.4 36.2L7.4 27.8L15.5 28.0L17.5 23.2L11.6 17.6L17.6 11.6L23.2 17.5L28.0 15.5L27.8 7.4L36.2 7.4L36.0 15.5L40.8 17.5L46.4 11.6L52.4 17.6L46.5 23.2z', '#d9d2cc'], ['M32 32m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#fff']],
  金字塔: [['M50 14m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0', '#ffd34d'], ['M30 12L4 54h52z', '#ffd34d'], ['M30 12l10 42h16z', '#f2b829'], 'M21 27h13M13 40h23', 'M2 58h60'],
  小魚: [['M44 32l14-13v26z', '#f2b829'], ['M6 32c8-16 30-18 42 0-12 18-34 16-42 0z', '#ffb38a'], ['M24 20c4-8 12-8 14-6-2 4-4 7-6 8z', '#f2b829'], ['M17 29m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', '#3b2a30'], 'M26 24c4 5 4 11 0 16', 'M34 27c2 3 2 7 0 10'],
  溫度計: [['M26 10a6 6 0 0 1 12 0v28a11 11 0 1 1-12 0z', '#fff'], ['M32 47m-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0M30 22h4v22h-4z', '#e8506a'], 'M42 14h6M42 22h4M42 30h6'],
  鈴鐺: [['M32 10m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', '#ffd34d'], ['M32 12c12 0 15 10 15 20 0 8 3 11 6 14H11c3-3 6-6 6-14 0-10 3-20 15-20z', '#f2b829'], ['M32 51m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#b07a4f'], 'M14 40h36', 'M8 20c0-4 2-7 4-9M56 20c0-4-2-7-4-9'],
  蜂蜜罐: [['M14 22h36c5 8 5 24-2 34H16c-7-10-7-26-2-34z', '#d9a86c'], ['M12 14h40v8H12z', '#b07a4f'], ['M14 22h36c1 4 1 8 0 10-3 0-3 6-6 6s-3-5-6-5-3 9-6 9-3-9-6-9-3 5-6 5-3-6-6-6c-1-2-1-6 0-10z', '#ffd34d']],
  手機: [['M14 4h36v56H14z', '#3b2a30'], ['M18 10h28v40H18z', '#c9e7ff'], ['M32 55m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0', '#fff'], ['M24 32c0-10 16-10 16 0 0 6-6 8-10 7l-5 3 1-5c-1-1-2-3-2-5z', '#fff'], 'M29 31h6', 'M23 16h10'],
  戲劇面具: [['M28 22c8 3 22 2 30-3 2 20-2 34-14 38-10-2-16-16-16-35z', '#7fa8e8'], ['M6 10c10 5 22 5 32 0 1 20-4 34-16 38C10 44 5 30 6 10z', '#ffd34d'], 'M13 24c2-3 5-3 7 0M25 24c2-3 5-3 7 0', ['M14 32c5 3 11 3 16 0-1 8-15 8-16 0z', '#fff'], 'M42 32c2 2 4 2 6 0M50 30c2 1 3 1 5-1M40 49c3-4 8-5 12-2'],
  行星: ['M12 40C2 48 2 54 10 52c14-4 40-22 46-34 2-6-4-6-14-2', ['M32 32m-16 0a16 16 0 1 0 32 0a16 16 0 1 0-32 0', '#ffb38a'], 'M18 26c8 3 18 2 26-4M17 36c10 2 20 0 29-6', 'M10 52c14-4 40-22 46-34', ['M12 14m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M54 48m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#ffd34d']],
  牛奶瓶: [['M25 14h14v8c0 5 7 7 7 14v22H18V36c0-7 7-9 7-14z', '#fff'], ['M18 38c6 3 8-2 14 0s8 3 14 0v20H18z', '#c9e7ff'], ['M23 6h18v8H23z', '#e8506a']],
  圓頂建築: ['M32 10V4', ['M12 34a20 22 0 0 1 40 0z', '#ffd34d'], ['M10 34h44v22H10z', '#fff'], ['M27 56V46a5 5 0 0 1 10 0v10z', '#d9a86c'], ['M16 40h5v8h-5zM43 40h5v8h-5z', '#c9e7ff'], 'M20 34c1-10 4-18 12-22M44 34c-1-10-4-18-12-22', 'M4 56h56', ['M2 56V22l3-6 3 6v34zM56 56V22l3-6 3 6v34z', '#fff']],
  英雄面罩: [['M4 24c10-6 20-4 28 2 8-6 18-8 28-2 0 14-8 22-16 22-6 0-9-4-12-8-3 4-6 8-12 8-8 0-16-8-16-22z', '#e8506a'], ['M12 30c5-2 10-1 13 4-4 4-11 3-13-4zM52 30c-5-2-10-1-13 4 4 4 11 3 13-4z', '#fff'], ['M32 6l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z', '#ffd34d']],
  電話: [['M16 34h32l8 22H8z', '#e8506a'], ['M32 44m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#fff'], ['M32 44m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0', '#3b2a30'], ['M6 24c0-16 52-16 52 0v6H44v-6c-6-3-18-3-24 0v6H6z', '#e8506a']],
  輪胎: [['M32 32m-26 0a26 26 0 1 0 52 0a26 26 0 1 0-52 0', '#3b2a30'], ['M32 32m-15 0a15 15 0 1 0 30 0a15 15 0 1 0-30 0', '#d9d2cc'], ['M32 32m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#fff'], 'M32 27V17M32 47V37M27 32H17M47 32H37', ['M52.0 32.0L55.0 32.0M49.3 42.0L51.9 43.5M42.0 49.3L43.5 51.9M32.0 52.0L32.0 55.0M22.0 49.3L20.5 51.9M14.7 42.0L12.1 43.5M12.0 32.0L9.0 32.0M14.7 22.0L12.1 20.5M22.0 14.7L20.5 12.1M32.0 12.0L32.0 9.0M42.0 14.7L43.5 12.1M49.3 22.0L51.9 20.5', 'none']],
  炸雞塊: [['M12 24c2-8 14-10 20-5 6 4 4 14-3 16-8 3-19-2-17-11z', '#f2b829'], ['M32 18c4-8 18-8 21 1 3 8-4 15-12 14-7 0-12-8-9-15z', '#f2b829'], ['M20 36c4-8 20-9 24-1 3 8-4 14-13 14s-14-6-11-13z', '#ffd34d'], 'M18 24h3M24 28h2M40 18h3M45 25h2M28 38h3M36 41h2', ['M6 42h52l-6 16H12z', '#e8506a'], 'M22 42l2 16M42 42l-2 16'],
  熊與狼: [['M9 20m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M27 20m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0', '#b07a4f'], ['M18 30m-13 0a13 13 0 1 0 26 0a13 13 0 1 0-26 0', '#b07a4f'], ['M12 35a6 5 0 1 0 12 0a6 5 0 1 0-12 0', '#ffd34d'], ['M13 27m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M23 27m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M18 33m-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0', '#3b2a30'], ['M34 24l2-12 7 7h6l7-7 2 12c2 8-2 16-12 24-10-8-14-16-12-24z', '#d9d2cc'], ['M41 36h10l-5 11z', '#fff'], ['M41 30m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M51 30m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M46 45m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#3b2a30'], ['M4 58c8-6 14 0 20-3s14 3 20 0 10-2 16 3z', '#9fdc8c']],
  高爾夫球: [['M32 26m-20 0a20 20 0 1 0 40 0a20 20 0 1 0-40 0', '#fff'], ['M26 18m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M34 15m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M41 20m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M24 27m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M32 24m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M40 29m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M30 34m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M38 38m-1.2 0a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0', '#d9d2cc'], ['M25 46h14l-4 5v9h-6v-9z', '#e8506a'], 'M6 60h52'],
  高速公路: [['M4 58h56V34H4z', '#9fdc8c'], ['M24 20h16l16 38H8z', '#8a8590'], ['M31 26h2l.5 6h-3zM30 38h4l.5 7h-5zM29 50h6l.7 8h-7.4z', '#fff'], ['M8 6h48v13H8z', '#3fbf7a'], 'M12 19v16M52 19v16', 'M16 12h20M42 12h6M45 9l4 3-4 3'],
  剪刀: ['M42 6L26 40M22 6l16 34', ['M40 6c4 4 3 10 0 14L30 36l-3-4zM24 6c-4 4-3 10 0 14l10 16 3-4z', '#d9d2cc'], ['M20 48m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M20 48m-4 0a4 4 0 1 1 8 0a4 4 0 1 1-8 0M44 48m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M44 48m-4 0a4 4 0 1 1 8 0a4 4 0 1 1-8 0', '#e8506a'], ['M32 34m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#3b2a30']],
  墨鏡: ['M6 26L12 14M58 26l-6-12', ['M6 24h22c2 12-2 20-10 20S6 38 6 24zM36 24h22c0 14-4 20-12 20s-12-8-10-20z', '#3b2a30'], 'M28 27c3-3 5-3 8 0'],
  煙火: [['M31.0 24.0L41.0 24.0M29.7 28.1L37.8 34.0M26.2 30.7L29.3 40.2M21.8 30.7L18.7 40.2M18.3 28.1L10.2 34.0M17.0 24.0L7.0 24.0M18.3 19.9L10.2 14.0M21.8 17.3L18.7 7.8M26.2 17.3L29.3 7.8M29.7 19.9L37.8 14.0', 'none'], ['M24 24m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0', '#e8506a'], ['M51.0 40.0L58.0 40.0M49.5 43.5L54.5 48.5M46.0 45.0L46.0 52.0M42.5 43.5L37.5 48.5M41.0 40.0L34.0 40.0M42.5 36.5L37.5 31.5M46.0 35.0L46.0 28.0M49.5 36.5L54.5 31.5', 'none'], ['M46 40m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#7fa8e8'], ['M46 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M10 46m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M28 52m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M58 22m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0', '#ffd34d'], 'M24 46v12M46 55v5'],
  摩天大樓: ['M32 10V3', ['M29 10h6v6h-6z', '#d9d2cc'], ['M25 16h14l2 7H23zM25 23h14l2 7H23zM25 30h14l2 7H23zM25 37h14l2 7H23z', '#7fd4c5'], ['M24 44h16l3 14H21z', '#7fd4c5'], ['M4 38h13v20H4zM47 32h13v26H47z', '#fff'], 'M8 44h5M8 50h5M51 38h5M51 44h5M51 50h5', 'M2 58h60'],
  // 2026-12-31 加的 11 種（1/1～1/5 用到的）
  蝦子: ['M44 14C54 6 60 8 62 14M42 13C46 4 54 2 60 4', 'M24 41l-5 7M31 40l-1 8M38 37l3 7M44 31l6 5', ['M10 50L3 45l1 8-2 7 9-2z', '#e8506a'], ['M48 12c8 6 8 18 0 25C40 45 26 48 14 57L8 50C16 44 24 36 30 26 34 16 40 10 48 12z', '#ff9d86'], 'M37 15c6 5 10 12 10 22M31 24c5 5 8 10 8 18M25 33c4 4 6 7 6 13M18 41c3 3 5 5 5 9', ['M46 19m-2.2 0a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0', '#3b2a30']],
  硬幣: [['M42 24m-17 0a17 17 0 1 0 34 0a17 17 0 1 0-34 0', '#f2b829'], ['M24 38m-20 0a20 20 0 1 0 40 0a20 20 0 1 0-40 0', '#ffd34d'], ['M24 38m-14.5 0a14.5 14.5 0 1 0 29.0 0a14.5 14.5 0 1 0-29.0 0', '#fff2c9'], 'M31 31c-7-6-14-1-14 7s7 13 14 7M13 35h13M13 41h12'],
  房屋: [['M43 12h7v14h-7z', '#d9d2cc'], ['M12 30h40v28H12z', '#fff2c9'], ['M32 8L4 34h56z', '#e8506a'], ['M27 40h10v18H27z', '#b07a4f'], ['M16 38h7v8h-7zM41 38h7v8h-7z', '#d6f3ff'], ['M32 29c-7-5-6-10-3-10 2 0 3 2 3 2s1-2 3-2c3 0 4 5-3 10z', '#fff'], 'M2 58h60'],
  機器人: ['M32 14V7', ['M32 6m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#e8506a'], ['M7 24h6v12H7zM51 24h6v12h-6z', '#d9d2cc'], ['M18 14h28c4 0 6 2 6 6v18c0 4-2 6-6 6H18c-4 0-6-2-6-6V20c0-4 2-6 6-6z', '#7fd4c5'], ['M24 26m-4.5 0a4.5 4.5 0 1 0 9.0 0a4.5 4.5 0 1 0-9.0 0M40 26m-4.5 0a4.5 4.5 0 1 0 9.0 0a4.5 4.5 0 1 0-9.0 0', '#fff'], ['M24 26m-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M40 26m-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0', '#3b2a30'], ['M23 35h18v5H23z', '#fff'], 'M29 35v5M35 35v5', ['M20 46h24l3 14H17z', '#9fdc8c'], ['M32 53m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#ffd34d']],
  戒指: [['M32 40m-20 0a20 20 0 1 0 40 0a20 20 0 1 0-40 0M32 40m-13 0a13 13 0 1 1 26 0a13 13 0 1 1-26 0', '#ffd34d'], ['M22 8h20l6 8-16 14L16 16z', '#7fd4c5'], 'M16 16h32M27 8l-3 8 8 14 8-14-3-8', 'M8 14l-4-2M56 14l4-2M10 26l-4 2M54 26l4 2'],
  賽車: [['M2 22h13v5H2z', '#3b2a30'], 'M8 27v9', ['M4 36c8-3 14-4 20-4l4-7h9l5 8c8 1 14 3 19 7v5H4z', '#e8506a'], ['M33 24m-5.5 0a5.5 5.5 0 1 0 11.0 0a5.5 5.5 0 1 0-11.0 0', '#ffd34d'], 'M34 24h5', ['M52 45h11v3H52z', '#3b2a30'], ['M16 45m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M47 46m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0', '#3b2a30'], ['M16 45m-3.5 0a3.5 3.5 0 1 0 7.0 0a3.5 3.5 0 1 0-7.0 0M47 46m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', '#fff'], 'M2 56h60', ['M31 38m-3.5 0a3.5 3.5 0 1 0 7.0 0a3.5 3.5 0 1 0-7.0 0', '#fff']],
  吸管: [['M30 30L40 6l14-4 2 5-11 4-9 21z', '#fff'], 'M39 9l5 2M36 16l5 2M33 23l5 2M47 4l2 5', ['M12 22h38l-5 38H17z', '#d6f3ff'], ['M14 34h34l-3.4 26H17.4z', '#ffb38a'], ['M21 40h8v8h-8zM33 46h8v8h-8z', '#fff'], 'M10 22h42'],
  點字: [['M12 4h40c3 0 5 2 5 5v46c0 3-2 5-5 5H12c-3 0-5-2-5-5V9c0-3 2-5 5-5z', '#fff'], ['M22 16m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M42 16m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M22 32m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M42 48m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0', '#e8506a'], ['M42 32m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M22 48m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0', '#fff']],
  義大利麵: [['M4 38h56c0 12-10 20-28 20S4 50 4 38z', '#fff'], ['M10 38c0-12 10-18 22-18s22 6 22 18z', '#ffd34d'], 'M15 36c2-9 9-12 16-12M22 37c1-6 6-8 11-8s9 3 10 8M29 37c1-3 6-3 7 0M40 26c5 2 8 5 9 10', ['M20 24c2-8 22-8 24 0 1 5-4 4-6 7-2 2-5 1-7-1-4 3-12 1-11-6z', '#e8506a'], ['M32 19c-2-6 2-10 9-11 0 7-3 11-9 11z', '#9fdc8c'], 'M2 38h60'],
  紙飛機: [['M60 6L4 28l18 9z', '#fff'], ['M60 6L22 37l3 19 10-12z', '#d9d2cc'], ['M60 6L29 41l17 12z', '#fff'], 'M14 46c-3 1-5 3-6 5M6 56c0 1 0 2 1 3'],
  小鳥: ['M4 54c18-3 38-3 56 0', 'M27 46v7M35 46v7', ['M12 32L2 22l1 15 10 5z', '#7fa8e8'], ['M10 34c0-6 8-10 16-11 2-10 10-15 18-13 8 2 11 9 9 17-2 12-10 20-22 20-11 0-21-5-21-13z', '#7fa8e8'], ['M34 46c10-1 17-8 19-18-8-1-16 4-20 9-2 3-2 6 1 9z', '#fff2c9'], ['M53 18l9 3-9 4z', '#f2b829'], ['M45 19m-2.2 0a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0-4.4 0', '#3b2a30'], ['M16 33c6-4 14-4 18 0-3 8-12 9-18 0z', '#4f7fc9'], ['M50 54c2-6 7-7 10-5-1 5-5 7-10 5z', '#9fdc8c']],
};
// 圖案後面的圓形底色
const ICON_BG = { 功夫: '#ffe08a', 吉他: '#c9e7ff', 鍵盤: '#e3d6ff', 麥克風: '#ffd3e0', 書: '#fff2c9', 畫筆: '#ffe3ea', 教師: '#c9f0d2', 科學: '#d6f3ff', 地球: '#e4f4ff', 火箭: '#e3d6ff', 運動: '#c9f0d2', 電影: '#ffe3c9', 愛心: '#ffe3ea', 花: '#fff2c9', 樹: '#dff5d8', 旗子: '#ffe3ea', 蛋糕: '#fff2c9', 星星: '#fff2c9',
  皇冠: '#fff2c9', 帆船: '#d6f3ff', 木筏: '#d6f3ff', 獅子: '#ffe3c9', 聲波: '#e3d6ff', 留聲機: '#ffe3ea', 望遠鏡: '#e4f4ff', 放大鏡: '#dff5d8', 鋼筆: '#e3d6ff', 草帽: '#c9f0d2', 鎖頭: '#ffe08a', 電腦: '#e4f4ff',
  獎盃: '#fff2c9', 音符: '#e3d6ff', 貓: '#ffe3c9', 燈泡: '#fff2c9', 城堡: '#e4f4ff', 鴿子: '#d6f3ff', 天秤: '#ffe3c9', 商店: '#fff2c9', 雕像: '#e3d6ff', 鐵塔: '#e4f4ff', 高山: '#d6f3ff', 企鵝: '#d6f3ff', 禮帽: '#ffe3ea', 蠟燭: '#ffe3ea', 禮物: '#c9f0d2', 紅綠燈: '#e4f4ff', 禁止: '#fff2c9', 冰箱: '#dff5d8', 對話框: '#ffd3e0',
  火車: '#e4f4ff', 茶葉箱: '#dff5d8', 火山: '#ffe3c9', 蚊子: '#dff5d8', 電視: '#ffe3c9', 行李箱: '#fff2c9', 芭蕾舞鞋: '#ffe3ea', 鎖鏈: '#e3d6ff', 盾牌: '#fff2c9', 蘋果: '#dff5d8', 衛星: '#e3d6ff', 飛機: '#d6f3ff', 郵輪: '#d6f3ff', 聖誕樹: '#ffe3ea',
  甲蟲: '#dff5d8', 計算機: '#fff2c9', 湯圓: '#ffe3ea', 尺規: '#e4f4ff', 齒輪: '#ffe3c9', 金字塔: '#e4f4ff', 小魚: '#d6f3ff', 溫度計: '#d6f3ff', 鈴鐺: '#c9f0d2', 蜂蜜罐: '#fff2c9', 手機: '#ffe3ea', 戲劇面具: '#e3d6ff', 行星: '#e3d6ff', 牛奶瓶: '#d6f3ff', 圓頂建築: '#ffe3c9', 英雄面罩: '#e4f4ff', 電話: '#fff2c9', 輪胎: '#c9f0d2', 炸雞塊: '#fff2c9', 熊與狼: '#dff5d8', 高爾夫球: '#c9f0d2', 高速公路: '#e4f4ff', 剪刀: '#fff2c9', 墨鏡: '#ffd3e0', 煙火: '#e3d6ff', 摩天大樓: '#ffe3c9',
  蝦子: '#fff2c9', 硬幣: '#dff5d8', 房屋: '#ffe3c9', 機器人: '#e4f4ff', 戒指: '#e3d6ff', 賽車: '#c9f0d2', 吸管: '#ffd3e0', 點字: '#fff2c9', 義大利麵: '#dff5d8', 紙飛機: '#d6f3ff', 小鳥: '#e4f4ff',
};

/** 祝賀畫面的橋（拱橋＋水＋星星） */
/** 打開寶箱的祝賀圖：紅藍同心圓、中間白色星星的飛盤 */
function chestArt() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', '84');
  svg.setAttribute('height', '84');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); svg.append(e); };
  add('circle', { cx: 32, cy: 34, r: 27, fill: '#a82424' });
  add('circle', { cx: 32, cy: 32, r: 27, fill: '#d32f2f' });
  add('circle', { cx: 32, cy: 32, r: 17, fill: '#1e6fd9' });
  add('path', { d: 'M32 20l3.4 7.4 8 .8-6 5.4 1.8 7.9-7.2-4.2-7.2 4.2 1.8-7.9-6-5.4 8-.8z', fill: '#fff' });
  return svg;
}

function bridgeArt() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', '84');
  svg.setAttribute('height', '84');
  svg.setAttribute('aria-hidden', 'true');
  const parts = [
    ['M4 44c8-14 48-14 56 0', 'none', '#b07a4f', 3], ['M6 40h52', 'none', '#b07a4f', 4],
    ['M12 40v-8M22 40v-12M32 40v-13M42 40v-12M52 40v-8', 'none', '#b07a4f', 2.5],
    ['M2 52c6-3 10 3 16 0s10-3 16 0 10 3 16 0 10-3 12 0', 'none', '#5fb8dc', 3],
    ['M32 6l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z', '#ffd34d', '#3b2a30', 2],
  ];
  for (const [d, fillC, stroke, w] of parts) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d); p.setAttribute('fill', fillC); p.setAttribute('stroke', stroke);
    p.setAttribute('stroke-width', String(w)); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    svg.append(p);
  }
  return svg;
}

/** 畫一個圖案（SVG） */
export function iconSvg(name, size = 60) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  for (const p of ICON_PATHS[name] || ICON_PATHS.星星) {
    const path = document.createElementNS(NS, 'path');
    const [d, fill] = Array.isArray(p) ? p : [p, 'none'];
    path.setAttribute('d', d);
    path.setAttribute('fill', fill);
    path.setAttribute('stroke', '#3b2a30');
    path.setAttribute('stroke-width', '3');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
  }
  return svg;
}

const CAKE = ['M4 21h16v-8H4z', 'M4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0', 'M12 13V9', 'M12 6.5c.8-1 .8-2 0-3-.8 1-.8 2 0 3z'];
const FLAG = ['M5 21V4', 'M5 4h12l-2 4 2 4H5'];
const BOOK = ['M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z', 'M9 8h6M9 12h6'];
function smallIcon(paths) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

/**
 * root：日曆放在哪（#calendar）；host：小視窗放在哪（#hud）；text：config/text.json 的 calendar；
 * config：config/calendar.json；fetchText(url) → 檔案文字或 null（沒有檔案）
 */
export function createCalendar(root, host, { text = {}, config = {}, fetchText, now = () => Date.now(), onDayChange, onNews = null, onClaim = null, onLoginInfo = null } = {}) {
  const T = text;
  const tz = config.timeZone || 'Asia/Taipei';
  const folder = typeof config.folder === 'string' && /^[\w./-]*$/.test(config.folder) ? config.folder : 'content/calendar/';
  const books = new Map(); // 月-日 → { people, days }（讀過就記著）
  let shownKey = '';
  let todayKey = ''; // 真正的今天（換日、日記看這個）
  let offset = 0; // 往前往後看了幾天（0 = 今天）
  let dialog = null;
  let lastFocus = null;
  let info = null;
  let diary = { title: '', entries: [], fresh: '' }; // 日記：{ title, entries: [{ id, day: '2026-11-27', line }]（全部的日子）, fresh 剛寫進去、要閃一下的 id }
  let diarySet = null; // 小日曆上日記的畫面零件（fitDiary 用）
  let diaryBook = null; // 打開中的日記本：重新分頁的函式
  let onDialogClose = null;
  let login = null; // 今天的登入狀態（engine/login.js 的 loginStatus）：日曆今天那一頁顯示「累計登入 23 天・連續第 3 天」

  const el = (tag, cls, content) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (content !== undefined) e.textContent = content;
    return e;
  };
  const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

  async function bookOf(key) {
    if (books.has(key)) return books.get(key);
    let src = null;
    try { src = await fetchText(folder + key + '.md'); } catch { src = null; }
    const b = parseDaybook(src || '', { maxPeople: config.maxPeople, maxDays: config.maxDays });
    books.set(key, b);
    return b;
  }

  /** 往前（-1）往後（+1）翻一頁；0 = 回到今天 */
  function go(step) {
    offset = step === 0 ? 0 : Math.max(-366, Math.min(366, offset + step));
    render();
    // 2026-12-03：滑鼠翻日曆後不強制停留焦點，避免接著在 3D 島按空白鍵誤觸日曆按鈕
  }
  function navButton(cls, label, glyph, step) {
    const b = el('button', 'cal-nav-btn ' + cls, glyph);
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => go(step));
    return b;
  }

  function render() {
    // 中午 12 點算，往前往後翻日子時不會被夏令時間之類的事影響
    todayKey = calendarDay(now(), { timeZone: tz, holidays: {} }).key;
    info = calendarDay(now() + offset * 86400000, { timeZone: tz, holidays: config.holidays || {} });
    shownKey = info.key;
    const page = el('div', 'cal-page' + (info.red ? ' red' : ''));
    // 上面紅色年份條（兩個裝訂孔）
    const head = el('div', 'cal-head');
    head.append(el('span', 'cal-hole left'), el('span', 'cal-hole right'), el('div', 'cal-roc', info.rocText));
    head.append(el('div', 'cal-gz', fill(T.yearLine, { y: info.year, gz: info.yearGanzhi, animal: info.animal })));
    const month = el('div', 'cal-month');
    const mz = el('span', 'cal-month-zh', info.monthZh + ' ');
    mz.append(el('small', '', info.monthEn));
    month.append(mz, el('span', 'cal-term' + (info.termToday ? ' today' : ''), info.term));
    // 中間：直寫農曆｜大日期、星期｜直寫日干支
    const body = el('div', 'cal-body');
    const mid = el('div', 'cal-mid');
    mid.append(el('div', 'cal-day', String(info.day)), el('div', 'cal-week', info.weekdayZh), el('div', 'cal-week-en', info.weekdayEn));
    if (info.holiday) mid.append(el('div', 'cal-holiday', info.holiday));
    body.append(el('div', 'cal-lunar', info.lunarText), mid, el('div', 'cal-daygz', info.dayGanzhi));
    // 左右箭頭：往前往後看別天（沒有那一天的 .md 檔，就只顯示日曆，不顯示名人和紀念日）
    const nav = el('div', 'cal-nav');
    nav.append(navButton('cal-prev', T.prevDay || '前一天', '◀', -1));
    if (offset) {
      const back = el('button', 'cal-today', T.backToday || '回到今天');
      back.type = 'button';
      back.addEventListener('click', () => go(0));
      nav.append(back);
    } else nav.append(el('span', 'cal-is-today', T.isToday || '今天'));
    nav.append(navButton('cal-next', T.nextDay || '後一天', '▶', 1));
    page.append(head, month, nav, body);
    if (!offset) page.append(renderLogin());
    if (offset) page.classList.add('other-day');
    const foot = el('div', 'cal-foot');
    foot.hidden = true;
    // 日記：翻到哪一天就放那一天的
    page.append(foot, renderDiary());
    if (onNews) {
      // 更新公告（歷史清單）：平常想看的時候從這裡打開
      const nb = el('button', 'cal-news', T.news || '更新公告');
      nb.type = 'button';
      nb.addEventListener('click', () => onNews());
      page.append(nb);
    }
    root.replaceChildren(page);
    fitDiary();
    root.setAttribute('aria-label', fill(T.label, { date: info.rocText + info.monthZh + info.day + '日' + info.weekdayZh }));
    const key = info.key;
    bookOf(key).then((b) => { if (shownKey === key) { renderFoot(foot, b); fitDiary(); } });
  }

  /**
   * 日曆今天那一頁：「累計登入 23 天・連續第 3 天」＋一輪 7 個小圓點（連續第幾天就亮幾個）。
   * 今天還沒領獎勵：多一顆「領獎勵」按鈕（領獎視窗沒跳出來、或被關掉時從這裡領）。
   */
  function renderLogin() {
    const box = el('div', 'cal-login');
    if (!login) { box.hidden = true; return box; }
    const line = el('div', 'cal-login-line');
    line.append(el('span', 'cal-login-count', fill(T.loginCount, { n: login.count })), el('span', 'cal-login-dot-sep', '・'),
      el('span', 'cal-login-streak', login.streak ? fill(T.loginStreak, { n: login.streak }) : (T.loginNoStreak || '')));
    const dots = el('div', 'cal-login-dots');
    dots.setAttribute('aria-hidden', 'true');
    const len = (login.cycle || []).length || 7;
    for (let i = 1; i <= len; i++) dots.append(el('span', 'cal-login-dot' + (i <= login.streak ? ' on' : '')));
    box.append(line, dots);
    if (onLoginInfo) {
      // 2026-12-10：每日登入的地方可以打開「獎勵和學習進度」
      const o = el('button', 'cal-login-open', T.loginOpen || '');
      o.type = 'button';
      o.addEventListener('click', () => onLoginInfo());
      box.append(o);
    }
    if (!login.claimed && login.waited && login.claim > 0) box.append(el('p', 'cal-login-wait', fill(T.loginWaiting, { p: login.claim, coin: T.coin || '歐巴幣' })));
    if (!login.claimed && onClaim) {
      const b = el('button', 'cal-login-claim', T.loginClaim || '領獎勵');
      b.type = 'button';
      b.addEventListener('click', () => onClaim());
      box.append(b);
    }
    return box;
  }

  /** 現在顯示的那一天：'2026-11-27'（和日記的 day 一樣的寫法） */
  const shownDay = () => (info ? info.year + '-' + String(info.month).padStart(2, '0') + '-' + String(info.day).padStart(2, '0') : '');
  /** 日曆最下面的日記（橫線紙）：顯示的那一天完成的里程碑 */
  function renderDiary() {
    const box = el('div', 'cal-diary');
    diarySet = null;
    if (!diary.title) { box.hidden = true; return box; }
    const t = el('div', 'cal-diary-title');
    t.append(smallIcon(BOOK), el('span', '', diary.title));
    box.append(t);
    const day = shownDay();
    const list = diary.entries.filter((e) => !e.day || e.day === day);
    if (!list.length) box.append(el('p', 'cal-diary-empty', offset ? (T.diaryEmptyOther || T.diaryEmpty) : T.diaryEmpty));
    const lines = list.map((e) => el('p', 'cal-diary-line' + (e.id === diary.fresh ? ' fresh' : ''), e.line));
    // 放不下：只放最新的幾則，按這個打開日記本看全部（2026-12-26）
    const all = el('button', 'cal-diary-all', fill(T.diaryAll, { n: list.length }));
    all.type = 'button';
    all.hidden = true;
    all.addEventListener('click', () => openDiary(list));
    box.append(...lines, all);
    diarySet = { title: t, lines, all, fresh: list.findIndex((e) => e.id === diary.fresh) };
    return box;
  }

  /** 日曆最多能多高：到畫面下面為止；蓋得到的快捷列、日曆下面的期末考小牌子要先扣掉 */
  function roomForCalendar() {
    const H = host.getBoundingClientRect();
    const C = root.getBoundingClientRect();
    let bottom = H.bottom - 14;
    const bar = host.querySelector('.hotbar');
    const B = bar?.offsetParent ? bar.getBoundingClientRect() : null;
    if (B?.height && B.left < C.right && B.right > C.left) bottom = Math.min(bottom, B.top - 8);
    const tag = host.querySelector('.exam-chip');
    if (tag?.offsetParent) bottom = Math.min(bottom, H.bottom - tag.offsetHeight - 14);
    return bottom - C.top;
  }
  /** 照畫面剩下的高度決定小日曆放幾則日記；日曆自己就比畫面高時（手機橫拿），整張日曆可以上下捲 */
  function fitDiary() {
    if (!root.offsetHeight) return; // 手機收起來的時候量不到，打開時再算（下面的 ResizeObserver）
    const room = roomForCalendar();
    const S = diarySet;
    root.classList.remove('tall');
    if (S?.lines.length) {
      S.title.hidden = false;
      S.all.hidden = false;
      for (const p of S.lines) p.hidden = false;
      const tops = [...S.lines, S.all].map((p) => p.getBoundingClientRect().top);
      const heights = S.lines.map((_, i) => tops[i + 1] - tops[i]);
      const sum = heights.reduce((a, b) => a + b, 0);
      const rest = root.offsetHeight - sum; // 日記以外的高度（含「看全部」按鈕）
      const fits = rest - S.all.offsetHeight + sum <= room;
      const end = S.fresh >= 0 ? S.fresh : S.lines.length - 1;
      const from = fits ? 0 : diaryTail(heights, room - rest, end);
      S.lines.forEach((p, i) => { p.hidden = !fits && (i < from || i > end); });
      S.all.hidden = fits;
      S.title.hidden = !fits && from > end; // 一則都放不下：只留按鈕，省一行
    }
    root.style.setProperty('--cal-max', Math.max(160, Math.floor(room)) + 'px');
    root.classList.toggle('tall', root.offsetHeight > room + 1);
  }

  /** 日記本：大字，一頁放不下就用「上一頁」「下一頁」翻（2026-12-26 家長要的）。打開先看最新的那一頁 */
  function openDiary(list) {
    const lines = list.map((e) => el('p', 'diary-line', e.line));
    const page = el('div', 'diary-page');
    page.append(...lines);
    const turn = (label, step) => {
      const b = el('button', 'diary-turn', label);
      b.type = 'button';
      b.addEventListener('click', () => { at += step; show(); });
      return b;
    };
    const prev = turn(T.diaryPrev, -1);
    const next = turn(T.diaryNext, 1);
    const count = el('span', 'diary-count');
    count.setAttribute('aria-live', 'polite');
    const pager = el('div', 'diary-pager');
    pager.append(prev, count, next);
    let pages = [];
    let at = -1; // -1：最後一頁
    const show = () => {
      if (at < 0 || at >= pages.length) at = pages.length - 1;
      lines.forEach((p, i) => { p.hidden = !pages[at].includes(i); });
      count.textContent = fill(T.diaryPage, { i: at + 1, all: pages.length });
      prev.disabled = at === 0;
      next.disabled = at === pages.length - 1;
    };
    const layout = () => {
      const first = pages[at]?.[0]; // 轉方向時留在剛才看的地方
      page.style.height = '';
      pager.hidden = false;
      for (const p of lines) p.hidden = false;
      const heights = lines.map((p) => p.offsetHeight + (parseFloat(getComputedStyle(p).marginTop) || 0));
      const box = page.parentElement;
      const room = Math.min(460, host.clientHeight - 64 - (box.scrollHeight - page.offsetHeight));
      pages = diaryPages(heights, Math.max(90, room)); // 64：外框的留白，和 .cal-dialog 的 max-height 一樣
      pager.hidden = pages.length < 2;
      page.style.height = Math.max(...pages.map((g) => g.reduce((a, i) => a + heights[i], 0))) + 'px'; // 每一頁一樣高，按鈕才不會跳來跳去
      if (first !== undefined) at = pages.findIndex((g) => g.includes(first));
      show();
    };
    openDialog([el('h2', 'diary-head', diary.title), el('p', 'diary-sub', fill(T.diarySub, { m: info.month, d: info.day, n: list.length })), page, pager], diary.title, { cls: 'diary-book', onClose: () => { diaryBook = null; } });
    diaryBook = layout;
    layout();
  }

  function chip(item, cls) {
    const b = el('button', 'cal-chip ' + cls, item.name);
    b.type = 'button';
    b.addEventListener('click', () => openItem(item));
    return b;
  }

  function renderFoot(foot, b) {
    if (!b.people.length && !b.days.length) { foot.hidden = true; return; }
    foot.hidden = false;
    foot.replaceChildren();
    // 電腦、平板：直接列出人名和節日
    const full = el('div', 'cal-lists');
    if (b.people.length) {
      const t = el('div', 'cal-sec birthday');
      t.append(smallIcon(CAKE), el('span', '', T.birthdays));
      const row = el('div', 'cal-chips');
      for (const p of b.people) row.append(chip(p, 'birthday'));
      full.append(t, row);
    }
    if (b.days.length) {
      const t = el('div', 'cal-sec day');
      t.append(smallIcon(FLAG), el('span', '', T.days));
      const row = el('div', 'cal-chips');
      for (const d of b.days) row.append(chip(d, 'day'));
      full.append(t, row);
    }
    // 手機：一個按鈕，按了列出全部
    const more = el('button', 'cal-more', fill(T.more, { n: b.people.length + b.days.length }));
    more.type = 'button';
    more.addEventListener('click', () => openList(b));
    foot.append(full, more);
  }

  function openDialog(nodes, label, opts = {}) {
    closeDialog(false, true); // 換成另一個小視窗：前一個的 onClose 不呼叫（例如公告 → 歷史清單，等歷史清單關掉才接下去）
    lastFocus = document.activeElement;
    onDialogClose = opts.onClose || null;
    const back = el('div', 'cal-back' + (opts.cls ? ' ' + opts.cls + '-back' : ''));
    const box = el('section', 'cal-dialog' + (opts.cls ? ' ' + opts.cls : ''));
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', label);
    const close = el('button', opts.closeCls || 'cal-close', opts.closeLabel || T.close);
    close.type = 'button';
    close.addEventListener('click', () => closeDialog());
    box.append(...nodes, close);
    if (opts.confetti) {
      // 彩帶：幾條彩色紙片從上面飄下來
      const colors = ['#ff7fa8', '#f5c842', '#7fd4f5', '#9fdc8c', '#d7c2ff'];
      for (let i = 0; i < 14; i++) {
        const c = el('span', 'cel-conf');
        c.style.left = (4 + i * 7) + '%';
        c.style.background = colors[i % colors.length];
        c.style.animationDelay = ((i * 0.37) % 2.4).toFixed(2) + 's';
        back.append(c);
      }
    }
    back.append(box);
    back.addEventListener('click', (e) => { if (e.target === back && !opts.modal) closeDialog(); });
    back.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDialog(); }
      if (e.key === 'Tab') {
        // 焦點留在小視窗裡
        const f = [...box.querySelectorAll('button, select, a[href]')];
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    host.append(back);
    dialog = back;
    (box.querySelector('.cal-pick') || close).focus();
  }

  function closeDialog(restore = true, silent = false) {
    if (!dialog) return;
    dialog.remove();
    dialog = null;
    // 2026-12-03：關閉日曆故事／彈窗後移開按鈕焦點，避免接著按空白鍵砍樹／挖石頭時又誤開日曆故事
    if (restore && lastFocus && lastFocus.tagName !== 'BUTTON' && typeof lastFocus.focus === 'function') lastFocus.focus();
    else if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    lastFocus = null;
    const done = onDialogClose;
    onDialogClose = null;
    if (!silent) done?.();
  }

  /** 祝賀畫面：m = { title, body, line }；按「寫進日記」（或 Esc）後呼叫 onDone */
  function celebrate(m, onDone) {
    const badge = el('div', 'cel-badge');
    badge.append(m.art === 'login' || m.art === 'craft' || m.art === 'gameworld' ? iconSvg('星星', 84) : m.art === 'chest' ? chestArt() : bridgeArt());
    const note = el('div', 'cel-note');
    note.append(smallIcon(BOOK), el('span', '', T.willWrite), el('b', '', m.line));
    openDialog([badge, el('p', 'cel-kicker', T.milestone), el('h2', '', m.title), el('p', 'cel-body', m.body), note], m.title,
      { cls: 'cel', closeLabel: T.write, closeCls: 'btn cel-write', confetti: true, modal: true, onClose: onDone });
  }

  function openItem(item) {
    const head = el('div', 'cal-d-head');
    const badge = el('div', 'cal-badge');
    badge.style.background = ICON_BG[item.icon] || '#fff2c9';
    badge.append(iconSvg(item.icon, 60));
    const names = el('div', 'cal-d-names');
    names.append(el('h2', '', item.name));
    if (item.foreign) names.append(el('p', 'cal-d-foreign', item.foreign));
    names.append(el('p', 'cal-d-sub', subtitleOf(item, info.month, info.day)));
    head.append(badge, names);
    const nodes = [head, el('p', 'cal-d-text', item.text)];
    if (item.fact) {
      const f = el('div', 'cal-d-fact');
      f.append(el('b', '', T.fact), item.fact);
      nodes.push(f);
    }
    openDialog(nodes, item.name);
  }

  function openList(b) {
    const nodes = [el('h2', '', fill(T.listTitle, { m: info.month, d: info.day }))];
    const add = (title, items, cls) => {
      if (!items.length) return;
      nodes.push(el('h3', 'cal-l-title ' + cls, title));
      const row = el('div', 'cal-chips big');
      for (const x of items) {
        const b2 = chip(x, cls + ' cal-pick');
        row.append(b2);
      }
      nodes.push(row);
    };
    add(T.birthdays, b.people, 'birthday');
    add(T.days, b.days, 'day');
    openDialog(nodes, fill(T.listTitle, { m: info.month, d: info.day }));
  }

  render();
  // 打開日曆（手機）、轉方向、視窗變大變小時重新算
  const refit = () => { try { fitDiary(); } catch (err) { console.error(err); } };
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => requestAnimationFrame(refit)).observe(root);
    new ResizeObserver(() => requestAnimationFrame(() => { refit(); if (dialog?.querySelector('.diary-book')) diaryBook?.(); })).observe(host);
  }
  // 換日：每分鐘看一下日期有沒有變（過了台灣時間半夜 12 點就換一頁）
  const timer = setInterval(() => {
    const k = calendarDay(now(), { timeZone: tz, holidays: {} }).key;
    if (k !== todayKey) { offset = 0; if (!dialog?.querySelector('.cel')) closeDialog(false); render(); onDayChange?.(); }
  }, 60000);

  return {
    render,
    celebrate,
    /** 日曆最下面的日記：title 例如「姐姐的日記」；entries 全部日子的 [{ id, day: '2026-11-27', line }]（只顯示翻到的那一天）；fresh 剛寫進去的 id（閃一下） */
    setDiary(title, entries, fresh = '') {
      diary = { title: title || '', entries: Array.isArray(entries) ? entries : [], fresh };
      const old = root.querySelector('.cal-diary');
      if (old) { old.replaceWith(renderDiary()); fitDiary(); }
    },
    isOpen: () => !!dialog,
    /** 今天的登入狀態（null = 不顯示）：{ claimed, count, streak, cycle } */
    setLogin(status) {
      login = status || null;
      const old = root.querySelector('.cal-login');
      if (old) { old.replaceWith(renderLogin()); fitDiary(); }
    },
    /** 借用日曆的小視窗（更新公告、每日登入領獎）：nodes、label、opts 同 openDialog（cls、closeLabel、closeCls、modal、onClose） */
    dialog: (nodes, label, opts) => openDialog(nodes, label, opts),
    close: () => closeDialog(),
    /** 真正的今天（日記用；翻到別天也一樣是今天） */
    today: () => calendarDay(now(), { timeZone: tz, holidays: config.holidays || {} }),
    /** 現在顯示的那一天（檢查用） */
    shown: () => info,
    /** 往前往後翻：step = -1、1，0 = 回到今天 */
    go,
    stop: () => clearInterval(timer),
  };
}
