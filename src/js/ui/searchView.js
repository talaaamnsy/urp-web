// Stage 5: Mencari Tab (PG-11 Live Cross-Period Search & Smooth Pill Filters)
import { icon } from './icons.js';
import { escapeHtml, createDomainLookupMaps, formatShortDayMonth } from './transactionsView.js';
import { formatMoney, resolveBalanceMaskStyle, getPrivacyDisplay } from '../core/currencies.js';
import { searchTransactions } from '../core/searchEngine.js';
import { groupTransactionsByDate } from '../core/ledger.js';

const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatSearchDateHeading(isoDate, locale = 'id') {
  const [y, m, d] = isoDate.split('-').map(Number);
  const shortNames = locale === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  return `${d} ${shortNames[(m || 1) - 1]} ${y}`;
}

export function createSearchUiState() {
  return {
    query: '',
    type: 'all',
    accountId: '',
    categoryId: '',
    startDate: '',
    endDate: '',
    showFilters: false
  };
}

export function getActiveSearchFilterCount(searchUi) {
  const sUi = searchUi || {};
  return (
    (sUi.type && sUi.type !== 'all' ? 1 : 0) +
    (sUi.accountId ? 1 : 0) +
    (sUi.categoryId ? 1 : 0) +
    (sUi.startDate ? 1 : 0) +
    (sUi.endDate ? 1 : 0)
  );
}

function formatFilterDateShort(isoDate, locale = 'id') {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const shortNames = locale === 'en' ? MONTHS_SHORT_EN : MONTHS_SHORT_ID;
  return `${d} ${shortNames[m - 1]} ${String(y).slice(-2)}`;
}

export function renderSearchDrawerFilterLabels(domain, searchUi) {
  const sUi = searchUi || createSearchUiState();
  const isEn = domain.settings?.language === 'en';
  const lang = domain.settings?.language || 'id';
  const accName = sUi.accountId
    ? (domain.accounts.find((a) => a.id === sUi.accountId)?.name || (isEn ? 'Account' : 'Akun'))
    : (isEn ? 'Account: All' : 'Akun: Semua');
  const catName = sUi.categoryId
    ? (domain.categories.find((c) => c.id === sUi.categoryId)?.name || (isEn ? 'Category' : 'Kategori'))
    : (isEn ? 'Category: All' : 'Kategori: Semua');
  const startLabel = sUi.startDate
    ? `${isEn ? 'From' : 'Dari'} ${formatFilterDateShort(sUi.startDate, lang)}`
    : (isEn ? 'Start date' : 'Dari tanggal');
  const endLabel = sUi.endDate
    ? `${isEn ? 'To' : 'Sampai'} ${formatFilterDateShort(sUi.endDate, lang)}`
    : (isEn ? 'End date' : 'Sampai tanggal');
  return { accName, catName, startLabel, endLabel };
}
export function renderSearchResultsSection(domain, searchUi, opts = {}) {
  const sUi = searchUi || createSearchUiState();
  const isEn = domain.settings?.language === 'en';
  const lang = domain.settings?.language || 'id';
  const currency = domain.settings?.currency || 'IDR';
  const hideBalances = Boolean(opts?.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);

  const results = searchTransactions(domain, sUi);
  const activeFilterCount = getActiveSearchFilterCount(sUi);

  if (domain.transactions.length === 0) {
    return `
      <div class="empty-state">
        <div class="empty-icon">${icon('search', { size: 42, strokeWidth: 1.5 })}</div>
        <h2 class="empty-title">${isEn ? 'No Transactions Yet' : 'Belum Ada Transaksi'}</h2>
        <p class="empty-subtitle">${isEn ? 'Add transactions first to search across notes, categories, and amounts.' : 'Ketik kata kunci untuk mencari catatan, kategori, akun, atau nominal setelah transaksi ditambahkan.'}</p>
      </div>
    `;
  }
  if (results.length === 0) {
    return `
      <div class="empty-state">
        <div class="empty-icon">${icon('search', { size: 42, strokeWidth: 1.5 })}</div>
        <h2 class="empty-title">${isEn ? 'No Matching Results' : 'Tidak Ditemukan'}</h2>
        <p class="empty-subtitle">${isEn ? 'Try another keyword or clear active filters.' : 'Coba ubah kata kunci atau bersihkan filter aktif.'}</p>
        ${activeFilterCount > 0 ? `<button type="button" class="search-reset-pill" data-action="search-reset">${isEn ? 'Reset Filters' : 'Reset Filter'}</button>` : ''}
      </div>
    `;
  }

  const maps = createDomainLookupMaps(domain);
  const groups = groupTransactionsByDate(results);
  const hasQuery = String(sUi.query || '').trim().length > 0;
  const showMeta = activeFilterCount > 0 || hasQuery;

  return `
    ${showMeta ? `
      <div class="search-meta-bar">
        <span class="tabular-nums">${results.length} ${isEn ? (results.length === 1 ? 'result' : 'results') : 'transaksi ditemukan'}</span>
        ${activeFilterCount > 0 ? `<button type="button" class="search-reset-pill" data-action="search-reset">${isEn ? 'Reset Filters' : 'Reset Filter'}</button>` : ''}
      </div>
    ` : ''}
    <div class="tx-list-groups search-results-groups">
      ${groups.map((grp) => {
        const spendView = grp.spendingTotal > 0
          ? getPrivacyDisplay(`-${formatMoney(grp.spendingTotal, currency)}`, hideBalances, maskStyle, '••••')
          : null;
        const incView = grp.incomeTotal > 0
          ? getPrivacyDisplay(`+${formatMoney(grp.incomeTotal, currency)}`, hideBalances, maskStyle, '••••')
          : null;
        return `
        <section class="tx-day-group">
          <div class="tx-day-header">
            <span class="tx-day-title">${escapeHtml(formatSearchDateHeading(grp.date, lang))}</span>
            <span class="tx-day-totals tabular-nums">
              ${spendView ? `<span class="tx-day-spend${spendView.cls}"${spendView.attr}>${spendView.text}</span>` : ''}
              ${incView ? `<span class="is-income${incView.cls}"${incView.attr}>${incView.text}</span>` : ''}
              ${!spendView && !incView ? `<span class="tx-day-spend">${escapeHtml(formatShortDayMonth(grp.date, lang))}</span>` : ''}
            </span>
          </div>
          <div class="home-tx-card search-day-card">
            ${grp.items.map((tx) => {
              const cat = maps.catMap.get(tx.categoryId);
              const acc = maps.accMap.get(tx.accountId);
              const toAcc = maps.accMap.get(tx.toAccountId);
              const isInc = tx.type === 'income';
              const isTransfer = tx.type === 'transfer';
              const sign = isInc ? '+' : isTransfer ? '' : '−';
              const title = tx.note?.trim() || (isTransfer ? `${acc?.name || (isEn ? 'Account' : 'Akun')} → ${toAcc?.name || (isEn ? 'Account' : 'Akun')}` : cat?.name || (isInc ? (isEn ? 'Other' : 'Lainnya') : (isEn ? 'Others' : 'Lainnya')));
              const iconName = isTransfer ? 'repeat' : isInc ? 'arrowUp' : 'arrowDown';
              const iconCls = isTransfer ? 'is-transfer' : isInc ? 'is-in' : 'is-out';
              const catLabel = isTransfer
                ? `${acc?.name || (isEn ? 'Account' : 'Akun')} → ${toAcc?.name || (isEn ? 'Account' : 'Akun')}`
                : (cat?.name || (isInc ? (isEn ? 'Other' : 'Lainnya') : (isEn ? 'Others' : 'Lainnya')));
              const hasReceipt = Array.isArray(tx.receiptIds) && tx.receiptIds.length > 0;
              const amtView = getPrivacyDisplay(`${sign}${formatMoney(Math.abs(tx.amount), currency)}`, hideBalances, maskStyle);
              return `
                <button type="button" class="home-tx-item tx-row-flat" data-edit-tx="${escapeHtml(tx.id)}">
                  <div class="home-tx-left">
                    <span class="home-tx-icon ${iconCls}">${icon(iconName, { size: 16 })}</span>
                    <div class="home-tx-info">
                      <div class="home-tx-name">${escapeHtml(title)}</div>
                      <div class="home-tx-sub search-tx-sub">
                        <span class="search-tx-cat">${escapeHtml(catLabel)}</span>
                        ${acc && !isTransfer ? `<span class="home-tx-wallet-tag">${escapeHtml(acc.name)}</span>` : ''}
                        ${hasReceipt ? `<span class="tx-receipt-tag" title="${isEn ? 'Receipt attached' : 'Struk terlampir'}">${icon('paperclip', { size: 11 })}</span>` : ''}
                        ${tx.recurring ? `<span class="tx-receipt-tag" title="${isEn ? 'Recurring' : 'Berulang'}">${icon('repeat', { size: 11 })}</span>` : ''}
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
        </section>
      `;
      }).join('')}
    </div>
  `;
}

export function renderMencariTab(domain, searchUi, opts = {}) {
  const sUi = searchUi || createSearchUiState();
  const isEn = domain.settings?.language === 'en';
  const activeFilterCount = getActiveSearchFilterCount(sUi);
  const hasQuery = String(sUi.query || '').trim().length > 0;
  const isOpen = Boolean(sUi.showFilters);
  const labels = renderSearchDrawerFilterLabels(domain, sUi);

  return `
    <div class="large-title-wrap search-title-wrap" data-motion-stagger="0">
      <button type="button" class="icon-btn search-back-btn" data-action="nav-back" aria-label="${isEn ? 'Back' : 'Kembali'}">${icon('chevronLeft', { size: 20 })}</button>
      <h1 class="large-title">${isEn ? 'Search' : 'Mencari'}</h1>
    </div>
    <div class="search-bar-wrap" data-motion-stagger="1">
      <div class="search-box">
        <span class="search-leading-icon" aria-hidden="true">${icon('search', { size: 16 })}</span>
        <input
          class="search-input"
          id="urp-search-input"
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          placeholder="${isEn ? 'Transactions' : 'Transaksi'}"
          value="${escapeHtml(sUi.query)}"
          aria-label="${isEn ? 'Search transactions' : 'Cari transaksi'}"
        >
        <button
          type="button"
          class="search-clear-btn ${hasQuery ? 'is-visible' : ''}"
          data-action="search-clear"
          aria-label="${isEn ? 'Clear search' : 'Hapus pencarian'}"
          ${hasQuery ? '' : 'tabindex="-1" aria-hidden="true"'}
        >${icon('x', { size: 13, strokeWidth: 2.2 })}</button>
        <button
          type="button"
          class="search-filter-trigger ${(isOpen || activeFilterCount > 0) ? 'is-active' : ''}"
          data-action="toggle-search-filters"
          aria-label="${isEn ? 'Search filters' : 'Filter pencarian'}"
          aria-expanded="${isOpen}"
          title="${isEn ? 'Filter' : 'Filter'}"
        >
          ${icon('sliders', { size: 15 })}
          <span class="search-filter-count ${activeFilterCount > 0 ? 'is-visible' : ''}">${activeFilterCount || ''}</span>
        </button>
      </div>

      <div class="search-chips-row" role="tablist" aria-label="${isEn ? 'Transaction type filter' : 'Filter jenis transaksi'}">
        ${[
          ['all', isEn ? 'All' : 'Semua'],
          ['spending', isEn ? 'Spending' : 'Pengeluaran'],
          ['income', isEn ? 'Income' : 'Pemasukan'],
          ['transfer', 'Transfer']
        ].map(([id, label]) => `
          <button type="button" role="tab" aria-selected="${sUi.type === id}" class="filter-chip ${sUi.type === id ? 'is-active' : ''}" data-search-type="${id}">${label}</button>
        `).join('')}
      </div>

      <div class="search-drawer search-uimenu ${isOpen ? 'is-open' : ''}" id="urp-search-drawer" role="menu" ${isOpen ? '' : 'aria-hidden="true"'}>
        <div class="search-drawer-inner search-uimenu-list">
          <label class="sf-pill search-uimenu-row ${sUi.accountId ? 'is-filled' : ''}" role="menuitem">
            <span class="search-uimenu-label">${isEn ? 'Wallet' : 'Dompet'}</span>
            <span class="search-uimenu-right">
              <span class="sf-pill-text search-uimenu-val" data-sf-text="accountId">${sUi.accountId ? escapeHtml(labels.accName) : ''}</span>
              <span class="search-uimenu-ico" aria-hidden="true">${icon('wallet', { size: 16 })}</span>
            </span>
            <select class="sf-pill-control" data-search-filter="accountId" aria-label="${isEn ? 'Filter by account' : 'Filter akun'}" ${isOpen ? '' : 'tabindex="-1"'}>
              <option value="">${isEn ? 'All accounts' : 'Semua akun'}</option>
              ${domain.accounts.map((a) => `<option value="${a.id}" ${a.id === sUi.accountId ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('')}
            </select>
          </label>
          <label class="sf-pill search-uimenu-row ${sUi.categoryId ? 'is-filled' : ''}" role="menuitem">
            <span class="search-uimenu-label">${isEn ? 'Category' : 'Kategori'}</span>
            <span class="search-uimenu-right">
              <span class="sf-pill-text search-uimenu-val" data-sf-text="categoryId">${sUi.categoryId ? escapeHtml(labels.catName) : ''}</span>
              <span class="search-uimenu-ico" aria-hidden="true">${icon('tag', { size: 16 })}</span>
            </span>
            <select class="sf-pill-control" data-search-filter="categoryId" aria-label="${isEn ? 'Filter by category' : 'Filter kategori'}" ${isOpen ? '' : 'tabindex="-1"'}>
              <option value="">${isEn ? 'All categories' : 'Semua kategori'}</option>
              ${domain.categories.map((c) => `<option value="${c.id}" ${c.id === sUi.categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </label>
          <label class="sf-pill search-uimenu-row ${sUi.startDate ? 'is-filled' : ''}" role="menuitem">
            <span class="search-uimenu-label">${isEn ? 'From Date' : 'Dari Tanggal'}</span>
            <span class="search-uimenu-right">
              <span class="sf-pill-text search-uimenu-val tabular-nums" data-sf-text="startDate">${sUi.startDate ? escapeHtml(labels.startLabel) : ''}</span>
              <span class="search-uimenu-ico" aria-hidden="true">${icon('calendar', { size: 16 })}</span>
            </span>
            <input class="sf-pill-control tabular-nums" type="date" value="${escapeHtml(sUi.startDate)}" data-search-filter="startDate" aria-label="${isEn ? 'Start date' : 'Dari tanggal'}" ${isOpen ? '' : 'tabindex="-1"'}>
          </label>
          <label class="sf-pill search-uimenu-row ${sUi.endDate ? 'is-filled' : ''}" role="menuitem">
            <span class="search-uimenu-label">${isEn ? 'To Date' : 'Sampai Tanggal'}</span>
            <span class="search-uimenu-right">
              <span class="sf-pill-text search-uimenu-val tabular-nums" data-sf-text="endDate">${sUi.endDate ? escapeHtml(labels.endLabel) : ''}</span>
              <span class="search-uimenu-ico" aria-hidden="true">${icon('calendar', { size: 16 })}</span>
            </span>
            <input class="sf-pill-control tabular-nums" type="date" value="${escapeHtml(sUi.endDate)}" data-search-filter="endDate" aria-label="${isEn ? 'End date' : 'Sampai tanggal'}" ${isOpen ? '' : 'tabindex="-1"'}>
          </label>
          <div class="search-uimenu-gap" aria-hidden="true"></div>
          <button type="button" class="search-uimenu-row is-destructive" data-action="search-reset" role="menuitem" ${isOpen ? '' : 'tabindex="-1"'}>
            <span class="search-uimenu-label">${isEn ? 'Reset Filters' : 'Reset Filter'}</span>
            <span class="search-uimenu-ico" aria-hidden="true">${icon('refresh', { size: 16 })}</span>
          </button>
        </div>
      </div>
    </div>
    <div id="urp-search-results" data-motion-stagger="1">${renderSearchResultsSection(domain, sUi, opts)}</div>
  `;
}
