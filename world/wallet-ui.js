// world/wallet-ui.js
// 點選畫面上方歐巴幣數字打開的收支明細視窗（2026-12-01 家長要的）。
// 小視窗借用日曆的 calendar.dialog（Esc、焦點、背景遮罩一致）；所有文字從 config/text.json 的 walletLog 來。
// 資料由 engine/economy.js 的 walletStatement 算好，這裡只負責排版顯示，一律使用 textContent。
import { isMixId } from '../engine/economy.js';
import { cardGameOfKey } from '../engine/gameworld.js';

const el = (tag, cls, content) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content !== undefined) e.textContent = content;
  return e;
};
const fill = (s, vals) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vals[k] ?? ''));

/** 把毫秒時間換成「M/D HH:MM」（或只有日期時顯示「M/D」），照時區算 */
function formatTime(ms, dayStr, timeZone) {
  if (dayStr && /^\d{4}-\d{2}-\d{2}$/.test(dayStr)) {
    const [, m, d] = dayStr.split('-');
    return Number(m) + '/' + Number(d);
  }
  if (!Number.isFinite(ms) || ms <= 0) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone || 'Asia/Taipei',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    const hh = p.hour === '24' ? '00' : p.hour;
    return `${p.month}/${p.day} ${hh}:${p.minute}`;
  } catch {
    const d = new Date(ms);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

/**
 * dialog：calendar.dialog；text：完整 text.json；econ：economyRules()；
 * levels：關卡陣列；subjects：subjects.json；items：toys.json 的 items；
 * materialMeta：{ wood: { name, color }, stone: { name, color } }；craftNames：{ swing: '盪鞦韆', ... }；timeZone：時區。
 */
export function createWalletUI({ dialog, text = {}, econ, levels = [], subjects = {}, items = [], materialMeta = {}, craftNames = {}, drinkNames = {}, timeZone = 'Asia/Taipei' }) {
  const T = () => text.walletLog || {};
  const E = () => text.economy || {};
  const TY = () => text.toys || {};
  const coinName = () => E().coinName || '歐巴幣';
  const matInfo = (code) => {
    const m = materialMeta?.[code] || {};
    if (code === 'wood') return { name: m.name || TY().woodName || '木材', color: m.color || '#9a6a3c' };
    if (code === 'stone') return { name: m.name || TY().stoneName || '石材', color: m.color || '#f48fb1' };
    return { name: m.name || code, color: m.color || '' };
  };
  const craftNameOf = (row) => {
    if (row.name) return row.name;
    const m = /^craft-([a-z0-9]+)-/.exec(String(row.key || ''));
    return (m && craftNames?.[m[1]]) || '';
  };

  const islandName = (code) => {
    const isl = (subjects.islands || []).find((x) => x.code === code);
    return isl ? (isl.name || isl.subject || code) : (code || '');
  };
  const cardGameName = (id) => text.gameWorld?.cards?.names?.[id || 'bigtwo'] || '大老二'; // 哪一種撲克牌（2026-12-28）
  const levelName = (id) => {
    const list = typeof levels === 'function' ? levels() : levels;
    const lv = (Array.isArray(list) ? list : []).find((x) => x.meta?.id === id);
    return lv?.meta?.name || id;
  };
  const itemName = (key) => {
    const code = String(key || '').replace(/^item-/, '');
    const it = items.find((x) => x.code === code);
    return it?.name || '';
  };

  /** 把一筆明細轉成小朋友看得懂的標題 */
  function describe(row) {
    const t = T();
    if (row.type === 'level') {
      if (isMixId(row.level)) {
        return fill(t.mix || '綜合練習・{island}（{s}/{t} 題）', {
          island: islandName(row.island),
          s: row.score,
          t: row.total,
        });
      }
      return fill(t.level || '{name}（{s}/{t} 題）', {
        name: levelName(row.level),
        s: row.score,
        t: row.total,
      });
    }
    if (row.type === 'retry') {
      if (isMixId(row.level)) {
        return fill(t.mixRetry || '綜合練習・{island}錯題訂正全對（{s}/{t} 題）', {
          island: islandName(row.island),
          s: row.score,
          t: row.total,
        });
      }
      return fill(t.retry || '{name}・錯題訂正全對（{s}/{t} 題）', {
        name: levelName(row.level),
        s: row.score,
        t: row.total,
      });
    }
    if (row.type === 'game') {
      return fill(t.game || '{island}搶答賽（答對 {s} 題）', {
        island: islandName(row.island),
        s: row.score,
      });
    }
    if (row.type === 'monster') {
      // 錯題小怪（2026-12-07 模組 B）：mon-題型
      return fill(t.monster || '{island}・打敗錯題小怪', { island: islandName(row.island) });
    }
    if (row.type === 'login') return fill(t.login || '每日登入第 {n} 天', { n: row.n });
    if (row.type === 'milestone') return fill(t.milestone || '累計登入 {days} 天成就', { days: row.days });
    if (row.type === 'gwWin') {
      return fill(t.gwWin || '{game}獲勝（{diff}・下注 {bet} → 獎金 {payout}）', {
        game: cardGameName(row.game),
        diff: row.diffLabel || '',
        bet: row.bet || 0,
        payout: row.payout || 0,
      });
    }
    if (row.type === 'gwRun') return fill(t.gwRun, { m: row.meters || 0 }); // 雲端快跑（2026-12-28）
    if (row.type === 'gwPin') return fill(t.gwPin, { n: Number(row.score || 0).toLocaleString('en-US') }); // 守護神彈珠台（2026-12-28）
    if (row.type === 'gwRefund') return t.gwRefund || '退還遊戲世界的開通費'; // 2026-12-27
    if (row.type === 'diveChest') return t.diveChest || '潛水時打開海上的寶箱';
    if (row.type === 'santaGift') return t.santaGift || '打開聖誕老人的禮物'; // 2026-12-24
    if (row.type === 'gift') return t.gift || '見面禮';
    if (row.type === 'harvest') {
      const hasW = !!(row.materials?.wood);
      const hasS = !!(row.materials?.stone);
      const vals = { woodName: matInfo('wood').name, stoneName: matInfo('stone').name };
      if (hasW && hasS) return fill(t.harvestBoth || '砍樹與撿石頭', vals);
      if (hasW) return fill(t.harvestWood || '砍樹得{woodName}', vals);
      return fill(t.harvestStone || '撿粉紅石頭得{stoneName}', vals);
    }
    if (row.type === 'harvestBag') return t.harvestBag || '剛剛採集（尚未結算）';
    if (row.type === 'seaFee') return fill(t.seaFee || '海洋寵物飼料・{name}（{days} 天）', { name: row.name || '', days: row.days });
    if (row.type === 'craft') {
      const nm = craftNameOf(row);
      return nm ? fill(t.craft || '魔杖蓋建築・{name}', { name: nm }) : (t.craftNoName || '魔杖蓋建築');
    }
    if (row.type === 'fee') {
      const nm = row.name || row.breed || '';
      return nm
        ? fill(t.fee || '寵物飼料費・{name}（{days} 天）', { name: nm, days: row.days })
        : fill(t.feeNoName || '寵物飼料費（{days} 天）', { days: row.days });
    }
    if (row.type === 'spend') {
      if (row.kind === 'bridge') return t.bridge || '蓋橋';
      if (row.kind === 'road') return t.road || '蓋公路';
      if (row.kind === 'pet') return row.name ? fill(t.pet || '買寵物・{name}', { name: row.name }) : (t.petNoName || '買寵物');
      if (row.kind === 'gwLose') {
        return fill(t.gwLose || '{game}挑戰失敗（{diff}・下注 {bet}）', {
          game: cardGameName(cardGameOfKey(row.key)),
          diff: row.name || '',
          bet: row.coins || 0,
        });
      }
      if (row.kind === 'item') {
        if (row.key === 'gw-unlock') return t.gwUnlock || '開啟遊戲世界';
        if (String(row.key || '').startsWith('gw-day-')) return t.gwDaily || '遊戲世界每日門票';
        // 販賣機和飲料（2026-12-05）
        if (row.key === 'item-vending') return t.vending || '買販賣機';
        const dm = /^drink-([a-z])-/.exec(String(row.key || ''));
        if (dm) return fill(t.drink || '買飲料・{name}', { name: drinkNames[dm[1]] || '' });
        const nm = row.name || itemName(row.key);
        return nm ? fill(t.item || '買道具・{name}', { name: nm }) : (t.itemNoName || '買道具');
      }
      if (row.kind === 'slot') return t.slot || '增加寵物額度';
      if (row.kind === 'look') {
        if (String(row.key || '').startsWith('sty-')) return t.salon || '造型室換新造型';
        if (String(row.key || '').startsWith('cos-')) return t.costumeLook || '造型室換特殊服裝'; // 2026-12-24（不用錢）
        if (String(row.key || '').startsWith('sk8-')) return t.boardLook || '造型室換滑板顏色';
        if (String(row.key || '').startsWith('suit-')) return t.suitLook || '造型室換潛水衣顏色'; // 2026-12-17
        if (String(row.key || '').startsWith('room-')) return t.roomLook || '小木屋改變設計'; // 2026-12-23（不花歐巴幣，平常不會出現）
        return t.look || '寵物換毛色';
      }
      return t.spendOther || '建設花費';
    }
    return '';
  }

  /** 建立一筆明細列 */
  function rowNode(row) {
    const li = el('li', 'wl-row ' + (row.dir === 'out' ? 'out' : 'in'));
    const left = el('div', 'wl-main');
    left.append(el('span', 'wl-name', describe(row)));
    const when = formatTime(row.at, row.type === 'login' || row.type === 'milestone' ? row.day : '', timeZone);
    if (when) left.append(el('span', 'wl-time', when));

    const vals = el('div', 'wl-vals');
    const sign = row.dir === 'out' ? '-' : '+';
    if (row.coins) {
      const chip = el('span', 'wl-val ' + (row.dir === 'out' ? 'neg' : 'pos'));
      chip.append(el('i', 'w-icon coin-icon'), el('b', '', sign + row.coins));
      vals.append(chip);
    }
    for (const [code, n] of Object.entries(row.gems || {})) {
      if (!n) continue;
      const info = econ?.gems?.[code] || { name: code, color: '' };
      const chip = el('span', 'wl-val ' + (row.dir === 'out' ? 'neg' : 'pos'));
      const ic = el('i', 'w-icon gem-icon');
      if (info.color) ic.style.setProperty('--gem', info.color);
      chip.title = info.name;
      chip.append(ic, el('b', '', sign + n));
      vals.append(chip);
    }
    for (const [code, n] of Object.entries(row.materials || {})) {
      if (!n) continue;
      const info = matInfo(code);
      const chip = el('span', 'wl-val ' + (row.dir === 'out' ? 'neg' : 'pos'));
      const ic = el('i', 'w-icon gem-icon');
      if (info.color) ic.style.setProperty('--gem', info.color);
      chip.title = info.name;
      chip.append(ic, el('b', '', sign + n));
      vals.append(chip);
    }
    li.append(left, vals);
    return li;
  }

  /**
   * 打開歐巴幣、寶石與建材明細視窗：
   * data：walletStatement() 的回傳值；visibleGems：上方列顯示的寶石與建材清單 [{ code, name, color, n }]
   */
  function open(data, visibleGems = []) {
    if (!dialog || !data) return;
    const t = T();
    const cn = coinName();
    const woodName = matInfo('wood').name;
    const stoneName = matInfo('stone').name;
    const titleText = fill(t.title || '{coin}、寶石與建材明細', { coin: cn });
    const nodes = [el('h2', 'wl-title', titleText)];

    // 目前餘額卡片（歐巴幣＋各科寶石＋木材石材＋累計收支）
    const sumBox = el('div', 'wl-summary');
    const balRow = el('div', 'wl-bal');
    const cChip = el('span', 'w-item coin');
    cChip.append(el('i', 'w-icon coin-icon'), el('b', '', String(data.wallet.coins)));
    balRow.append(cChip);
    for (const g of visibleGems) {
      const s = el('span', 'w-item gem');
      s.title = g.name;
      const ic = el('i', 'w-icon gem-icon');
      if (g.color) ic.style.setProperty('--gem', g.color);
      s.append(ic, el('b', '', String(g.n)));
      balRow.append(s);
    }
    sumBox.append(balRow);
    sumBox.append(el('p', 'wl-totals', fill(t.summary || '累計獲得 {earned}・消費 {spent} {coin}', {
      earned: data.wallet.earned.coins,
      spent: data.wallet.spent.coins,
      coin: cn,
    })));
    const mat = data.materials;
    const hasMat = mat && (mat.earned.wood || mat.spent.wood || mat.earned.stone || mat.spent.stone || visibleGems.some((g) => g.code === 'wood' || g.code === 'stone'));
    if (hasMat) {
      sumBox.append(el('p', 'wl-mat-totals', fill(t.materialSummary || '{woodName}：獲得 {woodIn}・消費 {woodOut}｜{stoneName}：獲得 {stoneIn}・消費 {stoneOut}', {
        woodName,
        stoneName,
        woodIn: mat.earned.wood || 0,
        woodOut: mat.spent.wood || 0,
        stoneIn: mat.earned.stone || 0,
        stoneOut: mat.spent.stone || 0,
      })));
    }
    if (data.pendingLogin > 0) {
      sumBox.append(el('p', 'wl-pending', fill(t.pending || '還有 {n} {coin}的登入獎勵還沒領！', { n: data.pendingLogin, coin: cn })));
    }
    nodes.push(sumBox);

    // 篩選類別（全部資源／歐巴幣・寶石／木材・石材）＋ 方向分頁（全部／獲得／消費）
    let group = 'all';
    let tab = 'all';
    const max = data.limit || 100;
    const groups = data.byGroup || {
      all: { rows: data.rows, earned: data.earned, spent: data.spent, totalRows: data.totalRows ?? data.rows.length, totalEarned: data.totalEarned ?? data.earned.length, totalSpent: data.totalSpent ?? data.spent.length },
      money: { rows: data.rows, earned: data.earned, spent: data.spent, totalRows: data.totalRows ?? data.rows.length, totalEarned: data.totalEarned ?? data.earned.length, totalSpent: data.totalSpent ?? data.spent.length },
      material: { rows: [], earned: [], spent: [], totalRows: 0, totalEarned: 0, totalSpent: 0 },
    };

    const filterRow = el('div', 'wl-filters');
    const filterDefs = [
      { id: 'all', label: t.filterAll || '全部資源' },
      { id: 'money', label: fill(t.filterMoney || '{coin}・寶石', { coin: cn }) },
      { id: 'material', label: fill(t.filterMaterial || '{woodName}・{stoneName}', { woodName, stoneName }) },
    ];
    const filterBtns = new Map();
    const tabs = el('div', 'wl-tabs');
    tabs.setAttribute('role', 'tablist');
    const listWrap = el('div', 'wl-list-wrap');
    const btns = new Map();
    const tabMeta = [
      { id: 'all', label: t.tabAll || '全部', empty: t.emptyAll || '目前還沒有紀錄。' },
      { id: 'in',  label: t.tabIn || '獲得',  empty: t.emptyIn || '還沒有獲得紀錄。' },
      { id: 'out', label: t.tabOut || '消費', empty: t.emptyOut || '還沒有消費紀錄。' },
    ];

    function renderList() {
      const g = groups[group] || groups.all;
      for (const [id, fb] of filterBtns) {
        fb.classList.toggle('on', id === group);
        fb.setAttribute('aria-pressed', String(id === group));
      }
      const tabData = {
        all: { list: g.rows,   total: g.totalRows },
        in:  { list: g.earned, total: g.totalEarned },
        out: { list: g.spent,  total: g.totalSpent },
      };
      for (const tm of tabMeta) {
        const b = btns.get(tm.id);
        if (!b) continue;
        b.textContent = `${tm.label} (${tabData[tm.id].total})`;
        b.classList.toggle('on', tm.id === tab);
        b.setAttribute('aria-selected', String(tm.id === tab));
      }
      const curMeta = tabMeta.find((x) => x.id === tab) || tabMeta[0];
      const cur = tabData[curMeta.id] || tabData.all;
      listWrap.replaceChildren();
      if (!cur.list.length) {
        listWrap.append(el('p', 'wl-empty', curMeta.empty));
        return;
      }
      const ul = el('ul', 'wl-list');
      for (const row of cur.list) ul.append(rowNode(row));
      listWrap.append(ul);
      const foot = cur.total > cur.list.length
        ? fill(t.limitNote || '畫面只顯示最近 {max} 筆（共 {total} 筆，完整紀錄仍保存在後台）', { max, total: cur.total })
        : fill(t.limitHint || '畫面最多顯示最近 {max} 筆，完整紀錄保存在後台', { max });
      listWrap.append(el('p', 'wl-foot', foot));
    }

    for (const fd of filterDefs) {
      const fb = el('button', 'wl-filter', fd.label);
      fb.type = 'button';
      fb.addEventListener('click', () => { group = fd.id; renderList(); });
      filterBtns.set(fd.id, fb);
      filterRow.append(fb);
    }
    for (const tm of tabMeta) {
      const b = el('button', 'wl-tab', tm.label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => { tab = tm.id; renderList(); });
      btns.set(tm.id, b);
      tabs.append(b);
    }
    renderList();
    if (hasMat) nodes.push(filterRow);
    nodes.push(tabs, listWrap);

    dialog(nodes, titleText, {
      cls: 'wallet-log',
      closeLabel: t.close || '關閉',
      closeCls: 'btn news-ok',
    });
  }

  return { open };
}
