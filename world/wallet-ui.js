// world/wallet-ui.js
// 點選畫面上方歐巴幣數字打開的收支明細視窗（2026-12-01 家長要的）。
// 小視窗借用日曆的 calendar.dialog（Esc、焦點、背景遮罩一致）；所有文字從 config/text.json 的 walletLog 來。
// 資料由 engine/economy.js 的 walletStatement 算好，這裡只負責排版顯示，一律使用 textContent。
import { isMixId } from '../engine/economy.js';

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
 * levels：關卡陣列；subjects：subjects.json；items：toys.json 的 items；timeZone：時區。
 */
export function createWalletUI({ dialog, text = {}, econ, levels = [], subjects = {}, items = [], timeZone = 'Asia/Taipei' }) {
  const T = () => text.walletLog || {};
  const E = () => text.economy || {};
  const coinName = () => E().coinName || '歐巴幣';

  const islandName = (code) => {
    const isl = (subjects.islands || []).find((x) => x.code === code);
    return isl ? (isl.name || isl.subject || code) : (code || '');
  };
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
    if (row.type === 'game') {
      return fill(t.game || '{island}搶答賽（答對 {s} 題）', {
        island: islandName(row.island),
        s: row.score,
      });
    }
    if (row.type === 'login') return fill(t.login || '每日登入第 {n} 天', { n: row.n });
    if (row.type === 'milestone') return fill(t.milestone || '累計登入 {days} 天成就', { days: row.days });
    if (row.type === 'gwWin') {
      return fill(t.gwWin || '大老二獲勝（{diff}・下注 {bet} → 獎金 {payout}）', {
        diff: row.diffLabel || '',
        bet: row.bet || 0,
        payout: row.payout || 0,
      });
    }
    if (row.type === 'gift') return t.gift || '見面禮';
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
        return fill(t.gwLose || '大老二挑戰失敗（{diff}・下注 {bet}）', {
          diff: row.name || '',
          bet: row.coins || 0,
        });
      }
      if (row.kind === 'item') {
        if (row.key === 'gw-unlock') return t.gwUnlock || '開啟遊戲世界';
        if (String(row.key || '').startsWith('gw-day-')) return t.gwDaily || '遊戲世界每日門票';
        const nm = row.name || itemName(row.key);
        return nm ? fill(t.item || '買道具・{name}', { name: nm }) : (t.itemNoName || '買道具');
      }
      if (row.kind === 'slot') return t.slot || '增加寵物額度';
      if (row.kind === 'look') return t.look || '寵物換毛色';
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
    li.append(left, vals);
    return li;
  }

  /**
   * 打開歐巴幣與寶石明細視窗：
   * data：walletStatement() 的回傳值；visibleGems：上方列顯示的寶石清單 [{ code, name, color, n }]
   */
  function open(data, visibleGems = []) {
    if (!dialog || !data) return;
    const t = T();
    const cn = coinName();
    const titleText = fill(t.title || '{coin}和寶石明細', { coin: cn });
    const nodes = [el('h2', 'wl-title', titleText)];

    // 目前餘額卡片（歐巴幣＋各科寶石＋累計收支）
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
    sumBox.append(el('p', 'wl-totals', fill(t.summary || '累計獲得 {earned}・花費 {spent} {coin}', {
      earned: data.wallet.earned.coins,
      spent: data.wallet.spent.coins,
      coin: cn,
    })));
    if (data.pendingLogin > 0) {
      sumBox.append(el('p', 'wl-pending', fill(t.pending || '還有 {n} {coin}的登入獎勵還沒領！', { n: data.pendingLogin, coin: cn })));
    }
    nodes.push(sumBox);

    // 三個篩選分頁：全部（預設，同時看獲得與消費）／獲得／消費（畫面預設只保留最近 100 筆，後台保存完整紀錄）
    let tab = 'all';
    const max = data.limit || 100;
    const tabs = el('div', 'wl-tabs');
    tabs.setAttribute('role', 'tablist');
    const listWrap = el('div', 'wl-list-wrap');

    const tabDefs = [
      { id: 'all', label: t.tabAll || '全部', list: data.rows,   total: data.totalRows ?? data.rows.length,     empty: t.emptyAll || '目前還沒有紀錄。' },
      { id: 'in',  label: t.tabIn || '獲得',  list: data.earned, total: data.totalEarned ?? data.earned.length, empty: t.emptyIn || '還沒有獲得紀錄。' },
      { id: 'out', label: t.tabOut || '消費', list: data.spent,  total: data.totalSpent ?? data.spent.length,   empty: t.emptyOut || '還沒有消費紀錄。' },
    ];
    const btns = new Map();

    function renderList() {
      const cur = tabDefs.find((x) => x.id === tab) || tabDefs[0];
      for (const [id, b] of btns) {
        b.classList.toggle('on', id === cur.id);
        b.setAttribute('aria-selected', String(id === cur.id));
      }
      listWrap.replaceChildren();
      if (!cur.list.length) {
        listWrap.append(el('p', 'wl-empty', cur.empty));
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

    for (const td of tabDefs) {
      const b = el('button', 'wl-tab', `${td.label} (${td.total})`);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => { tab = td.id; renderList(); });
      btns.set(td.id, b);
      tabs.append(b);
    }
    renderList();
    nodes.push(tabs, listWrap);

    dialog(nodes, titleText, {
      cls: 'wallet-log',
      closeLabel: t.close || '關閉',
      closeCls: 'btn news-ok',
    });
  }

  return { open };
}
