// Brand-identity Bills & Subscriptions module integrated into uRP's main Calendar tab.
import { formatMoney, getPrivacyDisplay, resolveBalanceMaskStyle } from '../core/currencies.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const BRAND_SVGS = Object.freeze({
  telkomsel: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L20.5 7v10L12 22l-8.5-5V7L12 2zm0 4.2L7.2 9v6l4.8 2.8 4.8-2.8V9L12 6.2z"/></svg>',
  spotify: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5.5 9.2c4.4-1.3 9.5-.9 13.3 1.2"/><path d="M6.8 12.8c3.6-1 7.6-.7 10.6 1"/><path d="M8 16.2c2.8-.7 5.8-.5 8.1.8"/></svg>',
  youtube: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M21 8.5c-.2-1.4-1.3-2.5-2.7-2.7C16.2 5.5 12 5.5 12 5.5s-4.2 0-6.3.3C4.3 6 3.2 7.1 3 8.5 2.7 10.6 2.7 12 2.7 12s0 1.4.3 3.5c.2 1.4 1.3 2.5 2.7 2.7 2.1.3 6.3.3 6.3.3s4.2 0 6.3-.3c1.4-.2 2.5-1.3 2.7-2.7.3-2.1.3-3.5.3-3.5s0-1.4-.3-3.5zM10 15V9l5.2 3L10 15z"/></svg>',
  pln: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2L4 14h6.8L9.5 22 20 10h-6.8L13.5 2z"/></svg>',
  biznet: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 17c3.5-7 10.5-7 14 0"/><path d="M8 13c2.5-4.5 5.5-4.5 8 0"/><circle cx="12" cy="17" r="1.6" fill="currentColor"/></svg>',
  claude: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/><line x1="18.4" y1="5.6" x2="5.6" y2="18.4"/></svg>',
  netflix: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h3.6l4.8 11.4V3H18v18h-3.4L9.6 9.2V21H6V3z"/></svg>',
  icloud: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 19h9.8a4.2 4.2 0 0 0 .5-8.4A5.5 5.5 0 0 0 7 9.4 4.5 4.5 0 0 0 7.5 19z"/></svg>',
  generic: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'
});

export const DEFAULT_BILLS = Object.freeze([
  { id: 'bill-telkomsel', brand: 'telkomsel', name: 'Telkomsel Halo', category: 'Internet', day: 12, amount: 250000, color: '#dc2626', grad: 'linear-gradient(135deg,#dc2626 0%,#7f1d1d 100%)', paidMonths: {} },
  { id: 'bill-spotify', brand: 'spotify', name: 'Spotify Duo', category: 'Langganan', day: 15, amount: 86900, color: '#16a34a', grad: 'linear-gradient(135deg,#1db954 0%,#0f5132 100%)', paidMonths: {} },
  { id: 'bill-youtube', brand: 'youtube', name: 'YouTube Family', category: 'Langganan', day: 19, amount: 119000, color: '#e11d48', grad: 'linear-gradient(135deg,#e11d48 0%,#881337 100%)', paidMonths: {} },
  { id: 'bill-pln', brand: 'pln', name: 'PLN Pascabayar', category: 'Rumah', day: 21, amount: 650000, color: '#0284c7', grad: 'linear-gradient(135deg,#0284c7 0%,#0c4a6e 100%)', paidMonths: {} },
  { id: 'bill-biznet', brand: 'biznet', name: 'Biznet Home', category: 'Internet', day: 23, amount: 375000, color: '#ea580c', grad: 'linear-gradient(135deg,#1d4ed8 0%,#ea580c 115%)', paidMonths: {} },
  { id: 'bill-claude', brand: 'claude', name: 'Claude Pro', category: 'Langganan', day: 25, amount: 320000, color: '#c86d4a', grad: 'linear-gradient(135deg,#d97757 0%,#7c361e 100%)', paidMonths: {} },
  { id: 'bill-netflix', brand: 'netflix', name: 'Netflix', category: 'Langganan', day: 26, amount: 186000, color: '#b91c1c', grad: 'linear-gradient(135deg,#b91c1c 0%,#1f090b 100%)', paidMonths: {} },
  { id: 'bill-icloud', brand: 'icloud', name: 'iCloud+ 200GB', category: 'Langganan', day: 29, amount: 49000, color: '#2563eb', grad: 'linear-gradient(135deg,#3b82f6 0%,#1e3a8a 100%)', paidMonths: {} }
]);

export function resolveBillsList(domain) {
  const saved = domain?.settings?.bills;
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return DEFAULT_BILLS.map((b) => ({ ...b, paidMonths: { ...(b.paidMonths || {}) } }));
}

export function getBillMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function getBillsByDayMap(domain, year, monthIndex) {
  const map = new Map();
  const list = resolveBillsList(domain);
  const monthKey = getBillMonthKey(year, monthIndex);
  for (const b of list) {
    const day = Number(b.day) || 1;
    const paid = Boolean(b.paidMonths?.[monthKey]);
    if (!map.has(day)) map.set(day, []);
    map.get(day).push({ ...b, paid });
  }
  return map;
}

function getDueBadgeLabel(day, paid, year, monthIndex, today = new Date()) {
  if (paid) return 'Lunas';
  const curY = today.getFullYear();
  const curM = today.getMonth();
  const curD = today.getDate();
  if (year < curY || (year === curY && monthIndex < curM)) return 'Lewat';
  if (year > curY || (year === curY && monthIndex > curM)) return `Tgl ${day}`;
  const diff = day - curD;
  if (diff < 0) return `Overdue ${Math.abs(diff)}d`;
  if (diff === 0) return 'Due today';
  return `${diff}d left`;
}

function isBillOverdue(day, paid, year, monthIndex, today = new Date()) {
  if (paid) return false;
  const curY = today.getFullYear();
  const curM = today.getMonth();
  const curD = today.getDate();
  if (year < curY || (year === curY && monthIndex < curM)) return true;
  if (year > curY || (year === curY && monthIndex > curM)) return false;
  return day < curD;
}

const BILLS_SORT_LABELS = Object.freeze({
  due: 'Jatuh Tempo',
  amount: 'Termahal',
  unpaid: 'Belum Lunas'
});

export function renderCalendarBillsSection(domain, ui = {}) {
  const currency = domain?.settings?.currency || 'IDR';
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const year = Number.isFinite(ui.year) ? ui.year : new Date().getFullYear();
  const monthIndex = Number.isFinite(ui.month) ? ui.month : new Date().getMonth();
  const monthKey = getBillMonthKey(year, monthIndex);
  const today = ui.today || new Date();
  const summaryOpen = Boolean(ui.billsSummaryOpen);
  const sortMode = ui.billsSort === 'amount' || ui.billsSort === 'unpaid' ? ui.billsSort : 'due';

  const billsRaw = resolveBillsList(domain).map((b) => {
    const paid = Boolean(b.paidMonths?.[monthKey]);
    const day = Number(b.day) || 1;
    return {
      ...b,
      day,
      paid,
      overdue: isBillOverdue(day, paid, year, monthIndex, today)
    };
  });

  const bills = [...billsRaw].sort((a, b) => {
    if (sortMode === 'amount') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
    if (sortMode === 'unpaid') {
      if (a.paid !== b.paid) return a.paid ? 1 : -1;
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
    }
    return a.day - b.day;
  });

  const paidCount = bills.filter((b) => b.paid).length;
  const overdueCount = bills.filter((b) => b.overdue).length;
  const totalAmount = bills.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const unpaidTotal = bills.filter((b) => !b.paid).reduce((s, b) => s + (Number(b.amount) || 0), 0);
  const paidPct = bills.length > 0 ? Math.round((paidCount / bills.length) * 100) : 0;
  const totalView = getPrivacyDisplay(formatMoney(totalAmount, currency), hideBalances, maskStyle);
  const unpaidView = getPrivacyDisplay(formatMoney(unpaidTotal, currency), hideBalances, maskStyle);
  const sortLabel = BILLS_SORT_LABELS[sortMode] || BILLS_SORT_LABELS.due;

  const sortIconSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20V4"/><path d="M3 8l4-4 4 4"/><path d="M17 4v16"/><path d="M13 16l4 4 4-4"/></svg>';
  const eyeIconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-7 10-7 10 7 10 7-3.8 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="2.8"/></svg>';
  const chevIconSvg = '<svg class="urp-bills-summary-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

  return `
    <section class="cal-agenda-section cal-bills-section" aria-label="Langganan & Tagihan" data-motion-stagger="3">
      <div class="cal-agenda-head urp-bills-head">
        <h2 class="cal-agenda-title">Langganan &amp; Tagihan</h2>
        <div class="urp-bills-actions">
          <button type="button" class="urp-bills-sort-btn" data-bill-sort aria-label="Urutkan tagihan">
            ${sortIconSvg}
            <span>${escapeHtml(sortLabel)}</span>
          </button>
        </div>
      </div>

      <div class="urp-bills-summary-wrap ${summaryOpen ? 'is-open' : ''}">
        <button type="button" class="urp-bills-summary-toggle" data-bill-summary-toggle aria-expanded="${summaryOpen}">
          <span class="urp-bills-summary-toggle-left">
            ${eyeIconSvg}
            <span data-bill-summary-label>${summaryOpen ? 'Sembunyikan ringkasan' : 'Lihat ringkasan'}</span>
            ${overdueCount > 0 ? `<span class="urp-bills-overdue-dot ${summaryOpen ? 'is-hidden' : ''}" data-bill-overdue-pill>${overdueCount} lewat</span>` : ''}
          </span>
          ${chevIconSvg}
        </button>
        <div class="urp-bills-summary-drawer" aria-hidden="${!summaryOpen}">
          <div class="urp-bills-summary-inner">
            <div class="urp-bills-summary-grid">
              <div class="urp-bills-stat">
                <span class="urp-bills-stat-label">Total / Bulan</span>
                <span class="urp-bills-stat-val tabular-nums${totalView.cls}"${totalView.attr}>${totalView.text}</span>
              </div>
              <div class="urp-bills-stat">
                <span class="urp-bills-stat-label">Sisa Bayar</span>
                <span class="urp-bills-stat-val tabular-nums${unpaidView.cls}"${unpaidView.attr}>${unpaidView.text}</span>
              </div>
              <div class="urp-bills-stat">
                <span class="urp-bills-stat-label">Status</span>
                <span class="urp-bills-stat-val ${overdueCount > 0 ? 'is-overdue' : 'is-safe'}">${overdueCount > 0 ? `${overdueCount} lewat` : 'Aman'}</span>
                <span class="urp-bills-stat-sub tabular-nums">${paidCount}/${bills.length} lunas</span>
              </div>
            </div>
            <div class="urp-bills-progress" role="progressbar" aria-valuenow="${paidPct}" aria-valuemin="0" aria-valuemax="100">
              <span class="urp-bills-progress-fill" style="width:${paidPct}%"></span>
            </div>
          </div>
        </div>
      </div>

      <div class="urp-bills-list urp-bills-list--stack">
        ${bills.map((b) => {
          const svg = BRAND_SVGS[b.brand] || BRAND_SVGS.generic;
          const badge = getDueBadgeLabel(Number(b.day) || 1, b.paid, year, monthIndex, today);
          const amtView = getPrivacyDisplay(formatMoney(b.amount, currency), hideBalances, maskStyle);
          const isExpanded = ui.expandedBillId === b.id;
          return `
            <div class="urp-bill-card ${b.paid ? 'is-paid' : ''} ${isExpanded ? 'is-expanded' : ''}" data-bill-card="${escapeHtml(b.id)}" style="background:${escapeHtml(b.grad || 'linear-gradient(135deg,#1d4ed8,#1e3a8a)')}">
              <span class="urp-bill-wm" aria-hidden="true">${svg}</span>
              <div class="urp-bill-head">
                <div class="urp-bill-left">
                  <div class="urp-bill-ico">${svg}</div>
                  <div class="urp-bill-meta-wrap">
                    <div class="urp-bill-name">${escapeHtml(b.name)}</div>
                    <div class="urp-bill-sub">
                      <span>${escapeHtml(b.category || 'Langganan')}</span>
                    </div>
                  </div>
                </div>
                <div class="urp-bill-right">
                  <div class="urp-bill-amt tabular-nums${amtView.cls}"${amtView.attr}>${amtView.text}</div>
                  <span class="urp-bill-due">${escapeHtml(badge)}</span>
                </div>
              </div>
              <div class="urp-bill-body">
                <div class="urp-bill-body-meta">
                  <span class="urp-bill-body-label">Jatuh tempo</span>
                  <span class="urp-bill-body-val">Setiap Tgl ${Number(b.day) || 1}</span>
                </div>
                <button type="button" class="urp-bill-pay-btn ${b.paid ? 'is-done' : ''}" data-bill-pay="${escapeHtml(b.id)}">
                  ${b.paid ? 'Lunas ✓' : 'Tandai Lunas'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </section>
  `;
}
