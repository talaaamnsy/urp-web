// Stage 3: Transaksi Tab (List, 6x7 Calendar, Month/Year Picker PG-05, Day Detail Sheet PG-06)
import { icon } from './icons.js';
import { formatMonthTitle } from './shellState.js';
import { formatMoney, getCurrencyInfo, resolveBalanceMaskStyle, getPrivacyDisplay } from '../core/currencies.js';
import { getPeriodBounds, buildMonthCalendar } from '../core/dateCycle.js';
import { getPeriodSummary, groupTransactionsByDate } from '../core/ledger.js';
import { getBillsByDayMap, renderCalendarBillsSection } from './billsSection.js';

const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function computeDailyAggregates(transactions = []) {
  const map = new Map();
  for (const tx of transactions) {
    if (!map.has(tx.date)) {
      map.set(tx.date, { income: 0, spending: 0, transferCount: 0, items: [] });
    }
    const bucket = map.get(tx.date);
    if (tx.type === 'income') bucket.income += tx.amount;
    else if (tx.type === 'spending') bucket.spending += tx.amount;
    else if (tx.type === 'transfer') bucket.transferCount += 1;
    bucket.items.push(tx);
  }
  return map;
}

function formatDayGroupHeading(isoDate, locale = 'id') {
  const [y, m, d] = isoDate.split('-').map(Number);
  const shortNames = locale === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  return `${d} ${shortNames[(m || 1) - 1]} ${y}`;
}

export function formatShortDayMonth(isoDate, locale = 'id') {
  const [, m, d] = isoDate.split('-').map(Number);
  const shortNames = locale === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  return `${String(d).padStart(2, '0')} ${shortNames[(m || 1) - 1]}`;
}

function formatCompactCellAmount(amount, decimals = 0) {
  const abs = Math.abs(Number(amount) || 0);
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${val}jt`;
  }
  if (abs >= 100_000) {
    return `${Math.round(abs / 1_000)}rb`;
  }
  return abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function renderMonthPickerPopover(year, month, lang = 'id', today = new Date()) {
  const shortNames = lang === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  return `
    <div class="popover-backdrop" data-action="close-month-picker">
      <div class="month-picker-popover" data-month-picker role="dialog" aria-label="Pilih Bulan dan Tahun">
        <div class="mp-caret" aria-hidden="true"></div>
        <div class="mp-year-row">
          <button class="icon-btn" type="button" data-action="mp-prev-year" aria-label="Tahun Sebelumnya">${icon('chevronLeft', { size: 16 })}</button>
          <span class="mp-year-title tabular-nums">${year}</span>
          <button class="icon-btn" type="button" data-action="mp-next-year" aria-label="Tahun Berikutnya">${icon('chevronRight', { size: 16 })}</button>
        </div>
        <div class="mp-grid">
          ${shortNames.map((label, idx) => {
            const isSelected = idx === month;
            const isCurrentReal = year === todayYear && idx === todayMonth && !isSelected;
            return `<button class="mp-month-btn ${isSelected ? 'is-active' : ''} ${isCurrentReal ? 'is-today-month' : ''}" type="button" data-mp-month="${idx}">${label}</button>`;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

export function createDomainLookupMaps(domain) {
  return {
    catMap: new Map((domain?.categories || []).map((c) => [c.id, c])),
    accMap: new Map((domain?.accounts || []).map((a) => [a.id, a])),
    budgetMap: new Map((domain?.budgets || []).map((b) => [b.id, b])),
    currency: domain?.settings?.currency || 'IDR',
    lang: domain?.settings?.language || 'id'
  };
}

export function renderTransactionRow(tx, domain, maps = null, recentTxId = null, hideBalances = false) {
  const { catMap, accMap, budgetMap, currency, lang } = maps || createDomainLookupMaps(domain);

  const cat = catMap.get(tx.categoryId);
  const acc = accMap.get(tx.accountId);
  const toAcc = accMap.get(tx.toAccountId);
  const budget = cat?.budgetId ? budgetMap.get(cat.budgetId) : null;

  const isTransfer = tx.type === 'transfer';
  const isIncome = tx.type === 'income';
  const isRecent = Boolean(recentTxId && tx.id === recentTxId);

  const subParts = [];
  if (isTransfer) {
    subParts.push('Transfer');
    subParts.push(`${acc?.name || 'Akun'} → ${toAcc?.name || 'Akun'}`);
    if (tx.note) subParts.push(tx.note);
  } else {
    subParts.push(cat?.name || (isIncome ? 'Lainnya' : 'Others'));
    if (tx.note) subParts.push(tx.note);
  }

  const amountClass = isTransfer ? 'is-transfer' : isIncome ? 'is-income' : 'is-expense';
  const amountText = formatMoney(Math.abs(tx.amount), currency);
  const hasReceipt = Array.isArray(tx.receiptIds) && tx.receiptIds.length > 0;
  const shortDate = formatShortDayMonth(tx.date, lang);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const amtView = getPrivacyDisplay(amountText, hideBalances, maskStyle);

  return `
    <button class="tx-row tx-row-flat ${isRecent ? 'is-tx-entering' : ''}" type="button" data-edit-tx="${tx.id}">
      <span class="tx-flat-left">
        <span class="tx-amount-lg tabular-nums ${amountClass}${amtView.cls}"${amtView.attr}>${amtView.text}</span>
        <span class="tx-flat-sub">
          <span class="tx-flat-subtext">${escapeHtml(subParts.join(' | '))}</span>
          ${hasReceipt ? `<span class="tx-receipt-tag" title="Struk terlampir">${icon('paperclip', { size: 12 })}</span>` : ''}
          ${tx.recurring ? `<span class="tx-receipt-tag" title="Berulang">${icon('repeat', { size: 12 })}</span>` : ''}
        </span>
      </span>
      <span class="tx-flat-right">
        ${budget ? `<span class="budget-pill" style="--pill-color:${budget.color}">${escapeHtml(budget.name)}</span>` : '<span></span>'}
        <span class="tx-flat-date tabular-nums">${shortDate}</span>
      </span>
    </button>
  `;
}

function renderListBody(domain, periodTxs, monthTitle, recentTxId = null, hideBalances = false) {
  if (periodTxs.length === 0) {
    return `
      <div class="empty-state">
        <div class="empty-icon">${icon('inbox', { size: 46, strokeWidth: 1.5 })}</div>
        <h2 class="empty-title">Tidak Ada Transaksi</h2>
        <p class="empty-subtitle">Anda belum mencatat transaksi apa pun untuk ${monthTitle}.</p>
      </div>
    `;
  }

  const maps = createDomainLookupMaps(domain);
  const { currency, lang } = maps;
  const groups = groupTransactionsByDate(periodTxs);
  const maskStyle = resolveBalanceMaskStyle(domain);

  return `
    <div class="tx-list-groups">
      ${groups.map((grp) => {
        const spendView = getPrivacyDisplay(`-${formatMoney(grp.spendingTotal, currency)}`, hideBalances, maskStyle, '••••');
        const incView = getPrivacyDisplay(`+${formatMoney(grp.incomeTotal, currency)}`, hideBalances, maskStyle, '••••');
        return `
        <section class="tx-day-group">
          <div class="tx-day-header">
            <span class="tx-day-title">${escapeHtml(formatDayGroupHeading(grp.date, lang))}</span>
            <span class="tx-day-totals tabular-nums">
              <span class="tx-day-spend${spendView.cls}"${spendView.attr}>${spendView.text}</span>
              <span class="is-income${incView.cls}"${incView.attr}>${incView.text}</span>
            </span>
          </div>
          <div class="tx-flat-list">
            ${grp.items.map((tx) => renderTransactionRow(tx, domain, maps, recentTxId, hideBalances)).join('')}
          </div>
        </section>
      `;
      }).join('')}
    </div>
  `;
}

function renderCalendarGrid(domain, ui) {
  const startOfWeek = domain.settings?.startOfWeek || 'sunday';
  const currency = domain.settings?.currency || 'IDR';
  const info = getCurrencyInfo(currency);
  const dailyMap = computeDailyAggregates(domain.transactions);
  const billsByDay = getBillsByDayMap(domain, ui.year, ui.month);
  const cells = buildMonthCalendar(ui.year, ui.month, {
    startOfWeek,
    today: ui.today || new Date()
  });

  const weekdays = startOfWeek === 'monday'
    ? [
        { label: 'Sen', weekend: false },
        { label: 'Sel', weekend: false },
        { label: 'Rab', weekend: false },
        { label: 'Kam', weekend: false },
        { label: 'Jum', weekend: false },
        { label: 'Sab', weekend: true },
        { label: 'Min', weekend: true }
      ]
    : [
        { label: 'Min', weekend: true },
        { label: 'Sen', weekend: false },
        { label: 'Sel', weekend: false },
        { label: 'Rab', weekend: false },
        { label: 'Kam', weekend: false },
        { label: 'Jum', weekend: false },
        { label: 'Sab', weekend: true }
      ];

  return `
    <div class="calendar-wrap" data-motion-stagger="2">
      <div class="calendar-weekdays">
        ${weekdays.map((w) => `<div class="calendar-weekday ${w.weekend ? 'is-weekend' : ''}">${w.label}</div>`).join('')}
      </div>
      <div class="calendar-grid">
        ${cells.map((c) => {
          const agg = dailyMap.get(c.iso);
          const dayBills = !c.isOutside ? (billsByDay.get(c.day) || []) : [];
          const selectedISO = ui.daySheetISO || ui.selectedCalDate || null;
          const isSelected = selectedISO === c.iso;
          const hasTx = Boolean(agg && agg.items && agg.items.length > 0);
          const hasActivity = agg && (agg.income > 0 || agg.spending > 0);
          const net = hasActivity ? (agg.income - agg.spending) : 0;
          const netClass = net < 0 ? 'is-negative' : 'is-income';
          return `
            <button type="button" class="cal-cell ${c.isOutside ? 'is-outside' : ''} ${c.isWeekend ? 'is-weekend' : ''} ${c.isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${hasTx ? 'has-tx' : ''}" data-cal-day="${c.iso}">
              <span class="cal-day-num tabular-nums">${c.label}</span>
              ${dayBills.length > 0 ? `<span class="cal-bill-dots" aria-hidden="true">${dayBills.slice(0, 3).map((b) => `<i style="background:${b.paid ? 'var(--text-tertiary)' : b.color}"></i>`).join('')}</span>` : (hasTx ? '<span class="cal-tx-dot" aria-hidden="true"></span>' : '')}
              ${agg?.income > 0 ? `<span class="cal-amt is-income tabular-nums">${info.symbol}${formatCompactCellAmount(agg.income, info.decimals)}</span>` : ''}
              ${agg?.spending > 0 ? `<span class="cal-amt is-cal-spend tabular-nums">${info.symbol}${formatCompactCellAmount(agg.spending, info.decimals)}</span>` : ''}
              ${hasActivity ? `<span class="cal-amt ${netClass} tabular-nums">${net >= 0 ? '+' : '-'}${info.symbol}${formatCompactCellAmount(Math.abs(net), info.decimals)}</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderCalendarAgendaSection(domain, ui, periodTxs = []) {
  const maps = createDomainLookupMaps(domain);
  const { currency, lang } = maps;
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const activeFilter = ui.calAgendaFilter === 'spending' || ui.calAgendaFilter === 'income' ? ui.calAgendaFilter : 'all';
  const sortedTxs = [...periodTxs].sort(
    (a, b) => `${b.date || ''} ${b.time || '00:00'}`.localeCompare(`${a.date || ''} ${a.time || '00:00'}`)
  );
  const spendCount = sortedTxs.filter((tx) => tx.type === 'spending').length;
  const incomeCount = sortedTxs.filter((tx) => tx.type === 'income').length;
  const filteredTxs = activeFilter === 'all'
    ? sortedTxs
    : sortedTxs.filter((tx) => tx.type === activeFilter);

  return `
    <section class="cal-agenda-section" aria-label="Ringkasan Aktivitas Periode" data-motion-stagger="3">
      <div class="cal-agenda-head">
        <div>
          <h2 class="cal-agenda-title">Aktivitas Bulan Ini</h2>
          <span class="cal-agenda-meta tabular-nums">${sortedTxs.length} transaksi tercatat</span>
        </div>
        <button type="button" class="home-section-link" data-action="open-all-transactions">Lihat Semua ›</button>
      </div>
      ${sortedTxs.length > 0 ? `
        <div class="cal-agenda-filters" role="group" aria-label="Filter aktivitas">
          <button type="button" class="cal-filter-pill ${activeFilter === 'all' ? 'is-active' : ''}" data-cal-agenda-filter="all">Semua (${sortedTxs.length})</button>
          <button type="button" class="cal-filter-pill ${activeFilter === 'spending' ? 'is-active' : ''}" data-cal-agenda-filter="spending">Keluar (${spendCount})</button>
          <button type="button" class="cal-filter-pill ${activeFilter === 'income' ? 'is-active' : ''}" data-cal-agenda-filter="income">Masuk (${incomeCount})</button>
        </div>
      ` : ''}
      ${filteredTxs.length === 0 ? `
        <div class="cal-agenda-empty">${sortedTxs.length === 0 ? 'Ketuk tanggal mana pun untuk mencatat atau meninjau transaksi harian.' : 'Tidak ada transaksi pada filter ini.'}</div>
      ` : `
        <div class="cal-agenda-list home-tx-card">
          ${filteredTxs.slice(0, 9).map((tx) => {
            const cat = maps.catMap.get(tx.categoryId);
            const acc = maps.accMap.get(tx.accountId);
            const toAcc = maps.accMap.get(tx.toAccountId);
            const isInc = tx.type === 'income';
            const isTransfer = tx.type === 'transfer';
            const sign = isInc ? '+' : isTransfer ? '' : '−';
            const title = tx.note?.trim() || (isTransfer ? `${acc?.name || 'Akun'} → ${toAcc?.name || 'Akun'}` : cat?.name || (isInc ? 'Lainnya' : 'Others'));
            const iconName = isTransfer ? 'repeat' : isInc ? 'arrowUp' : 'arrowDown';
            const iconCls = isTransfer ? 'is-transfer' : isInc ? 'is-in' : 'is-out';
            const dateLabel = `${formatShortDayMonth(tx.date, lang)}${cat?.name && tx.note?.trim() ? ` · ${cat.name}` : ''}`;
            const hasReceipt = Array.isArray(tx.receiptIds) && tx.receiptIds.length > 0;
            const amtView = getPrivacyDisplay(`${sign}${formatMoney(Math.abs(tx.amount), currency)}`, hideBalances, maskStyle);
            return `
              <button type="button" class="home-tx-item tx-row-flat ${ui.recentTxId === tx.id ? 'is-tx-entering' : ''}" data-edit-tx="${escapeHtml(tx.id)}">
                <div class="home-tx-left">
                  <span class="home-tx-icon ${iconCls}">${icon(iconName, { size: 16 })}</span>
                  <div class="home-tx-info">
                    <div class="home-tx-name">${escapeHtml(title)}</div>
                    <div class="home-tx-sub">
                      <span>${escapeHtml(dateLabel)}</span>
                      ${acc && !isTransfer ? `<span class="home-tx-wallet-tag">${escapeHtml(acc.name)}</span>` : ''}
                      ${hasReceipt ? `<span class="tx-receipt-tag" title="Struk">${icon('paperclip', { size: 11 })}</span>` : ''}
                      ${tx.recurring ? `<span class="tx-receipt-tag" title="Berulang">${icon('repeat', { size: 11 })}</span>` : ''}
                    </div>
                  </div>
                </div>
                <span class="home-tx-amt tabular-nums ${isInc ? 'is-in' : isTransfer ? 'is-transfer' : 'is-out'}${amtView.cls}"${amtView.attr}>
                  ${amtView.text}
                </span>
              </button>
            `;
          }).join('')}
        </div>
      `}
    </section>
  `;
}

function renderDayDetailSheet(domain, isoDate, hideBalances = false) {
  if (!isoDate) return '';
  const maps = createDomainLookupMaps(domain);
  const { currency, lang } = maps;
  const dayTxs = domain.transactions
    .filter((tx) => tx.date === isoDate)
    .sort((a, b) => (b.time || '').localeCompare(a.time || ''));

  const dayIncome = dayTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const daySpending = dayTxs.filter((t) => t.type === 'spending').reduce((s, t) => s + t.amount, 0);
  const dayTotal = dayIncome - daySpending;
  const totalClass = dayTotal < 0 ? 'is-negative' : 'is-income';
  const totalFormatted = dayTotal === 0
    ? `+${formatMoney(0, currency)}`
    : formatMoney(dayTotal, currency, { signed: true });
  const maskStyle = resolveBalanceMaskStyle(domain);
  const incView = getPrivacyDisplay(formatMoney(dayIncome, currency), hideBalances, maskStyle);
  const spdView = getPrivacyDisplay(formatMoney(daySpending, currency), hideBalances, maskStyle);
  const totView = getPrivacyDisplay(totalFormatted, hideBalances, maskStyle);

  return `
    <div class="sheet-backdrop" data-action="close-day-sheet">
      <section class="day-sheet" data-day-sheet="${isoDate}" role="dialog" aria-modal="true" aria-label="Detail Transaksi Harian">
        <div class="sheet-drag-zone" data-sheet-handle="day">
          <div class="sheet-grabber" role="separator" aria-label="Geser ke bawah untuk menutup"></div>
          <div class="day-sheet-header day-sheet-header--centered">
            <div style="width:36px"></div>
            <h2 class="day-sheet-title">${escapeHtml(formatDayGroupHeading(isoDate, lang))}</h2>
            <button class="icon-btn" type="button" data-action="close-day-sheet" aria-label="Tutup">
              ${icon('x', { size: 18 })}
            </button>
          </div>
        </div>
        <div class="summary-strip summary-strip--sheet ${hideBalances ? 'is-balances-hidden' : ''}">
          <div class="summary-col">
            <span class="summary-label">${lang === 'en' ? 'Income' : 'Pemasukan'}</span>
            <span class="summary-value is-income tabular-nums${incView.cls}"${incView.attr}>${incView.text}</span>
          </div>
          <div class="summary-col">
            <span class="summary-label">${lang === 'en' ? 'Spending' : 'Pengeluaran'}</span>
            <span class="summary-value is-expense tabular-nums${spdView.cls}"${spdView.attr}>${spdView.text}</span>
          </div>
          <div class="summary-col">
            <span class="summary-label">Total</span>
            <span class="summary-value ${totalClass} tabular-nums${totView.cls}"${totView.attr}>${totView.text}</span>
          </div>
        </div>
        <div class="day-sheet-body">
          ${dayTxs.length === 0
            ? `<div class="day-sheet-empty">${icon('inbox', { size: 32, strokeWidth: 1.5 })}<h3 class="empty-title" style="font-size:17px;">Tidak Ada Transaksi</h3><p class="empty-subtitle">Anda belum mencatat transaksi apa pun untuk ${escapeHtml(formatDayGroupHeading(isoDate, lang))}.</p></div>`
            : `<div class="tx-flat-list">${dayTxs.map((tx) => renderTransactionRow(tx, domain, maps, null, hideBalances)).join('')}</div>`
          }
        </div>
      </section>
    </div>
  `;
}

export function renderTransaksiTab(domain, ui) {
  const startDay = domain.settings?.monthlyStartDay || 1;
  const currency = domain.settings?.currency || 'IDR';
  const lang = domain.settings?.language || 'id';
  const bounds = getPeriodBounds(ui.year, ui.month, startDay);
  const monthTitle = formatMonthTitle(ui.year, ui.month);
  const summary = getPeriodSummary(domain, bounds.startISO, bounds.endISO);

  const periodTxs = domain.transactions.filter(
    (tx) => tx.date >= bounds.startISO && tx.date <= bounds.endISO
  );

  const totalClass = summary.total < 0 ? 'is-negative' : 'is-income';
  const totalFormatted = summary.total === 0
    ? `+${formatMoney(0, currency)}`
    : formatMoney(summary.total, currency, { signed: true });

  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const sumIncView = getPrivacyDisplay(formatMoney(summary.income, currency), hideBalances, maskStyle);
  const sumSpdView = getPrivacyDisplay(formatMoney(summary.spending, currency), hideBalances, maskStyle);
  const sumTotView = getPrivacyDisplay(totalFormatted, hideBalances, maskStyle);
  const isListMode = ui.txViewMode === 'list';

  const titleLabel = isListMode && ui.activeNav === 'transactions' ? 'Transaksi' : 'Calendar';

  const topChromeHtml = `
    <header class="cal-header-bar home-header-bar">
      <h1 class="cal-header-title">${titleLabel}</h1>
      <div class="home-header-actions">
        <button class="home-icon-btn" type="button" data-action="toggle-hide-balances" aria-pressed="${hideBalances}" aria-label="${hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}" title="${hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}">
          ${icon(hideBalances ? 'eyeOff' : 'eye', { size: 18 })}
        </button>
      </div>
    </header>

    <div class="month-nav-wrap" data-motion-stagger="0">
      <div class="month-nav">
        <button class="month-trigger" type="button" aria-label="Pilih Bulan dan Tahun" data-action="open-month-picker" aria-expanded="${Boolean(ui.monthPickerOpen)}">
          <span class="month-label-row">${monthTitle} ${icon('chevronDown', { size: 14 })}</span>
          ${bounds.isProvisionalCycle ? '<span class="month-range"><span class="badge-provisional">PROVISIONAL</span></span>' : ''}
        </button>
        <div class="month-nav-arrows" role="group" aria-label="Navigasi Bulan">
          <button class="icon-btn month-arrow-btn" type="button" aria-label="Bulan Sebelumnya" data-action="prev-month">
            ${icon('chevronLeft', { size: 18 })}
          </button>
          <button class="icon-btn month-arrow-btn" type="button" aria-label="Bulan Berikutnya" data-action="next-month">
            ${icon('chevronRight', { size: 18 })}
          </button>
        </div>
      </div>
      ${ui.monthPickerOpen ? renderMonthPickerPopover(ui.year, ui.month, lang, ui.today || new Date()) : ''}
    </div>
  `;

  if (isListMode) {
    return `
      ${topChromeHtml}
      ${renderListBody(domain, periodTxs, monthTitle, ui.recentTxId, hideBalances)}
      ${renderDayDetailSheet(domain, ui.daySheetISO, hideBalances)}
    `;
  }

  return `
    <div class="cal-fold-screen" data-motion-stagger="0">
      ${topChromeHtml}
      ${renderCalendarGrid(domain, ui)}
    </div>
    ${renderCalendarBillsSection(domain, ui)}
    ${renderDayDetailSheet(domain, ui.daySheetISO, hideBalances)}
  `;
}

export function renderDeleteConfirmModal(domain, tx) {
  if (!tx) return '';
  const currency = domain.settings?.currency || 'IDR';
  const cat = domain.categories.find((c) => c.id === tx.categoryId);
  const title = tx.note || cat?.name || (tx.type === 'income' ? 'Pemasukan' : tx.type === 'transfer' ? 'Transfer' : 'Pengeluaran');
  const amountText = formatMoney(Math.abs(tx.amount), currency);

  return `
    <div class="confirm-backdrop" data-action="cancel-delete-tx">
      <section class="confirm-dialog" data-delete-confirm-modal="${tx.id}" role="alertdialog" aria-modal="true" aria-labelledby="urp-del-title">
        <div class="confirm-icon">${icon('trash', { size: 22 })}</div>
        <h3 class="confirm-title" id="urp-del-title">Hapus Transaksi?</h3>
        <p class="confirm-desc">
          <strong>${escapeHtml(title)}</strong> · <span class="tabular-nums">${escapeHtml(amountText)}</span>
        </p>
        <div class="confirm-actions">
          <button type="button" class="confirm-btn is-cancel" data-action="cancel-delete-tx">Batal</button>
          <button type="button" class="confirm-btn is-danger" data-action="confirm-delete-tx" data-tx-id="${tx.id}">Hapus</button>
        </div>
      </section>
    </div>
  `;
}
