// Stage 4: Manual Entry Modal (PG-10), Calculator Keypad, Live Budget Banner, Edit/Delete, Receipt Attach
import { icon } from './icons.js';
import { escapeHtml } from './transactionsView.js';
import { evaluateExpression, formatExpressionPreview, hasOperator } from '../core/calculator.js';
import { formatMoney, getCurrencyInfo } from '../core/currencies.js';
import { getPeriodBounds, toISODate } from '../core/dateCycle.js';
import { addTransaction, updateTransaction, getBudgetProgress } from '../core/ledger.js';

function currentTimeHHMM(now = new Date()) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function createManualDraft(domain, opts = {}) {
  const defaultSpendCat = domain.settings?.defaultCategoryId || 'cat_sys_others';
  const defaultIncomeCat = domain.settings?.defaultIncomeCategoryId || 'cat_sys_lainnya';
  if (opts.tx) {
    const tx = opts.tx;
    const initialCat = tx.categoryId || (tx.type === 'income' ? defaultIncomeCat : defaultSpendCat);
    return {
      editingId: tx.id,
      type: tx.type,
      expr: String(tx.amount),
      date: tx.date,
      time: tx.time || '12:00',
      note: tx.note || '',
      categoryId: initialCat,
      lastSpendingCategoryId: tx.type === 'spending' ? initialCat : defaultSpendCat,
      lastIncomeCategoryId: tx.type === 'income' ? initialCat : defaultIncomeCat,
      accountId: tx.accountId || '',
      toAccountId: tx.toAccountId || '',
      receiptIds: Array.isArray(tx.receiptIds) ? [...tx.receiptIds] : [],
      receiptPreviews: opts.receiptPreviews || [],
      recurring: Boolean(tx.recurring),
      showTemplates: false,
      ocrNotice: false,
      typeSwitchAnim: false,
      confirmDiscard: false,
      error: ''
    };
  }

  const type = opts.type || 'spending';
  const todayISO = opts.date || toISODate(opts.now || new Date());
  const defaultCat = type === 'income' ? defaultIncomeCat : defaultSpendCat;
  const firstAcc = domain.accounts[0]?.id || '';
  const secondAcc = domain.accounts[1]?.id || firstAcc;
  const chosenCat = opts.categoryId || defaultCat;

  return {
    editingId: null,
    type,
    expr: opts.expr || '0',
    date: todayISO,
    time: opts.time || currentTimeHHMM(opts.now),
    note: opts.note || '',
    categoryId: chosenCat,
    lastSpendingCategoryId: type === 'spending' ? chosenCat : defaultSpendCat,
    lastIncomeCategoryId: type === 'income' ? chosenCat : defaultIncomeCat,
    accountId: opts.accountId ?? (domain.settings.defaultAccountId || firstAcc),
    toAccountId: opts.toAccountId ?? (type === 'transfer' ? secondAcc : ''),
    receiptIds: Array.isArray(opts.receiptIds) ? [...opts.receiptIds] : [],
    receiptPreviews: Array.isArray(opts.receiptPreviews) ? [...opts.receiptPreviews] : [],
    recurring: Boolean(opts.recurring),
    showTemplates: false,
    ocrNotice: Boolean(opts.ocrNotice),
    scanState: opts.scanState || null,
    previewReceiptUrl: '',
    typeSwitchAnim: false,
    confirmDiscard: false,
    error: ''
  };
}

export function switchManualDraftType(domain, draft, nextType) {
  if (!draft || !['spending', 'income', 'transfer'].includes(nextType) || draft.type === nextType) {
    return draft;
  }
  const defaultSpendCat = domain?.settings?.defaultCategoryId || 'cat_sys_others';
  const defaultIncomeCat = domain?.settings?.defaultIncomeCategoryId || 'cat_sys_lainnya';
  const lastSpendingCategoryId = draft.type === 'spending' && draft.categoryId
    ? draft.categoryId
    : (draft.lastSpendingCategoryId || defaultSpendCat);
  const lastIncomeCategoryId = draft.type === 'income' && draft.categoryId
    ? draft.categoryId
    : (draft.lastIncomeCategoryId || defaultIncomeCat);

  const nextCategoryId = nextType === 'income'
    ? lastIncomeCategoryId
    : nextType === 'spending'
      ? lastSpendingCategoryId
      : draft.categoryId;

  const accs = Array.isArray(domain?.accounts) ? domain.accounts : [];
  const firstAcc = accs[0]?.id || '';
  const fallbackSecond = accs.find((a) => a.id !== (draft.accountId || firstAcc))?.id || accs[1]?.id || firstAcc;
  const nextToAccountId = nextType === 'transfer'
    ? (draft.toAccountId && draft.toAccountId !== draft.accountId ? draft.toAccountId : fallbackSecond)
    : draft.toAccountId;

  return {
    ...draft,
    type: nextType,
    categoryId: nextCategoryId,
    lastSpendingCategoryId,
    lastIncomeCategoryId,
    toAccountId: nextToAccountId,
    typeSwitchAnim: true,
    error: ''
  };
}

export function isManualDraftDirty(draft) {
  if (!draft) return false;
  if (draft.editingId) return Boolean(draft.dirtyByUser);
  const cleanExpr = String(draft.expr || '0').trim();
  return (
    (cleanExpr !== '0' && cleanExpr !== '') ||
    String(draft.note || '').trim().length > 0 ||
    (Array.isArray(draft.receiptIds) && draft.receiptIds.length > 0)
  );
}

export function submitManualDraft(domain, draft) {
  const info = getCurrencyInfo(domain.settings?.currency || 'IDR');
  const decimals = domain.settings?.decimalPoint ? Math.max(2, info.decimals) : info.decimals;
  let evaluated;
  try {
    evaluated = evaluateExpression(draft.expr, decimals);
  } catch (err) {
    throw new Error(`VALIDATION: ${err.message}`);
  }

  if (!Number.isFinite(evaluated) || evaluated <= 0) {
    throw new Error('VALIDATION: Nominal harus lebih besar dari 0');
  }

  if (draft.type === 'transfer' && draft.accountId && draft.accountId === draft.toAccountId) {
    throw new Error('VALIDATION: Akun asal dan akun tujuan tidak boleh sama');
  }

  const payload = {
    type: draft.type,
    amount: evaluated,
    date: draft.date,
    time: draft.time || '12:00',
    note: String(draft.note || '').trim(),
    categoryId: draft.type === 'transfer' ? null : draft.categoryId,
    accountId: draft.accountId || '',
    toAccountId: draft.type === 'transfer' ? (draft.toAccountId || '') : null,
    receiptIds: Array.isArray(draft.receiptIds) ? [...draft.receiptIds] : [],
    recurring: draft.type === 'transfer' ? false : Boolean(draft.recurring)
  };

  if (draft.editingId) {
    const nextState = updateTransaction(domain, draft.editingId, payload);
    const updatedTx = nextState.transactions.find((t) => t.id === draft.editingId);
    return { state: nextState, transaction: updatedTx };
  }

  return addTransaction(domain, payload);
}

function renderBudgetBanner(domain, draft) {
  if (!domain.settings?.budgetBannerEnabled || draft.type !== 'spending') return '';
  const cat = domain.categories.find((c) => c.id === draft.categoryId);
  if (!cat?.budgetId) return '';
  const budget = domain.budgets.find((b) => b.id === cat.budgetId);
  if (!budget) return '';

  const [yStr, mStr] = (draft.date || toISODate(new Date())).split('-');
  const bounds = getPeriodBounds(Number(yStr), Number(mStr) - 1, domain.settings.monthlyStartDay || 1);
  const progress = getBudgetProgress(domain, budget.id, bounds.startISO, bounds.endISO);
  const currency = domain.settings.currency || 'IDR';
  const barPct = Math.min(100, Math.max(0, progress.pct));
  const overBudget = progress.remaining < 0;

  return `
    <div class="budget-banner ${overBudget ? 'is-over' : ''}" data-budget-banner="${budget.id}">
      <div class="budget-banner-top">
        <span class="budget-banner-name">
          <span class="budget-dot" style="background:${budget.color}"></span>
          Anggaran ${escapeHtml(budget.name)}
        </span>
        <span class="budget-banner-val tabular-nums">
          ${overBudget ? `Melebihi ${formatMoney(Math.abs(progress.remaining), currency)}` : `${formatMoney(progress.remaining, currency)} tersisa`}
        </span>
      </div>
      <div class="budget-bar-track">
        <div class="budget-bar-fill" style="width:${barPct}%;background:${overBudget ? 'var(--semantic-red)' : budget.color}"></div>
      </div>
    </div>
  `;
}

export function renderManualBudgetBannerSection(domain, draft) {
  return renderBudgetBanner(domain, draft);
}

export function renderManualFieldsSection(domain, draft) {
  const cats = domain.categories.filter((c) => c.type === (draft.type === 'income' ? 'income' : 'spending'));
  const accs = domain.accounts;
  const templates = Array.isArray(domain.settings?.noteTemplates) ? domain.settings.noteTemplates : [];
  const isTransfer = draft.type === 'transfer';

  const accountOptions = (selectedId, emptyLabel) => `
    <option value="">${emptyLabel}</option>
    ${accs.map((a) => `<option value="${a.id}" ${a.id === selectedId ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('')}
  `;

  return `
          <div class="manual-fields ${draft.typeSwitchAnim ? 'is-type-switching' : ''}" data-manual-fields-type="${draft.type}">
            ${!isTransfer ? `
              <label class="field-row">
                <span class="field-label">Kategori</span>
                <select class="field-select" data-manual-field="categoryId">
                  ${cats.map((c) => `<option value="${c.id}" ${c.id === draft.categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
                </select>
              </label>
              <label class="field-row">
                <span class="field-label">Akun</span>
                <select class="field-select" data-manual-field="accountId">
                  ${accountOptions(draft.accountId, accs.length ? 'Pilih Akun' : 'Belum ada akun')}
                </select>
              </label>
            ` : `
              <label class="field-row">
                <span class="field-label">Dari Akun</span>
                <select class="field-select" data-manual-field="accountId">
                  ${accountOptions(draft.accountId, 'Pilih Akun')}
                </select>
              </label>
              <label class="field-row">
                <span class="field-label">Ke Akun</span>
                <select class="field-select" data-manual-field="toAccountId">
                  ${accountOptions(draft.toAccountId, 'Pilih Akun')}
                </select>
              </label>
            `}

            <div class="field-row">
              <span class="field-label field-label--icon">
                <span>Nama</span>
                <button type="button" class="field-inline-icon-btn" data-action="toggle-note-templates" aria-label="Template nama transaksi" title="Template nama">${icon('book', { size: 14 })}</button>
              </span>
              <input class="field-input" type="text" placeholder="Masukkan nama" value="${escapeHtml(draft.note)}" data-manual-field="note">
            </div>
            ${draft.showTemplates ? `
              <div class="template-tray">
                ${templates.map((tpl) => `<button type="button" class="filter-chip" data-pick-template="${escapeHtml(tpl)}">${escapeHtml(tpl)}</button>`).join('')}
                ${draft.note.trim() && !templates.includes(draft.note.trim()) ? `<button type="button" class="btn-link-blue" data-action="save-note-template">+ Simpan "${escapeHtml(draft.note.trim())}"</button>` : ''}
                ${templates.length === 0 && !draft.note.trim() ? '<span class="field-hint">Isi nama transaksi untuk menyimpan template cepat.</span>' : ''}
              </div>
            ` : ''}

            <div class="field-row">
              <span class="field-label">Kapan</span>
              <div class="when-inputs">
                <input class="field-pill-input tabular-nums" type="date" value="${escapeHtml(draft.date)}" data-manual-field="date" aria-label="Tanggal">
                <input class="field-pill-input tabular-nums" type="time" value="${escapeHtml(draft.time)}" data-manual-field="time" aria-label="Waktu">
                ${!isTransfer ? `<button type="button" class="recurring-toggle-btn ${draft.recurring ? 'is-active' : ''}" data-action="toggle-manual-recurring" aria-pressed="${Boolean(draft.recurring)}" aria-label="Transaksi berulang" title="Tandai berulang">${icon('repeat', { size: 14 })}<span>Ulangi</span>${draft.recurring ? '<span class="recurring-dot"></span>' : ''}</button>` : ''}
              </div>
            </div>
            ${!isTransfer && draft.recurring ? `
              <div class="repeat-feedback-row">
                <span class="badge-system">Berulang aktif</span>
                <span class="field-hint">Ditandai sebagai transaksi berulang bulanan.</span>
              </div>
            ` : ''}

            <div class="field-row field-row--receipt">
              <span class="field-label field-label--icon">${icon('paperclip', { size: 14 })} Attachments</span>
              <div class="receipt-attach-controls">
                <button class="btn-attach" type="button" data-action="attach-receipt-file">Lampirkan</button>
                ${(draft.receiptPreviews.length > 0 || (draft.receiptLoadingCount || 0) > 0) ? `
                  <div class="receipt-thumbs">
                    ${draft.receiptPreviews.map((r) => `
                      <div class="receipt-thumb-item is-thumb-enter">
                        ${r.dataUrl ? `<img src="${r.dataUrl}" alt="${escapeHtml(r.name || 'Struk')}" class="receipt-thumb-img">` : `<span class="receipt-thumb-fallback">${icon('doc', { size: 16 })}</span>`}
                        <button class="receipt-thumb-del" type="button" data-remove-receipt="${r.id}" aria-label="Hapus struk">×</button>
                      </div>
                    `).join('')}
                    ${Array.from({ length: draft.receiptLoadingCount || 0 }, () => `<div class="receipt-thumb-item receipt-skeleton" aria-label="Memuat struk"></div>`).join('')}
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
  `;
}

export function renderAmountDisplaySection(domain, draft) {
  const currency = domain.settings?.currency || 'IDR';
  const info = getCurrencyInfo(currency);
  const decimals = domain.settings?.decimalPoint ? Math.max(2, info.decimals) : info.decimals;
  const amountPrefix = draft.type === 'income' ? '+' : draft.type === 'transfer' ? '⇄ ' : '−';

  let previewText = '';
  let previewErr = '';
  try {
    const val = evaluateExpression(draft.expr, decimals);
    previewText = formatMoney(val, currency, { decimals });
  } catch (err) {
    previewErr = err.message.includes('DIVIDE_BY_ZERO') ? 'Tidak bisa dibagi 0' : 'Ekspresi tidak valid';
  }

  const numText = previewText.startsWith(info.symbol)
    ? previewText.slice(info.symbol.length).trimStart()
    : previewText;
  const lenClass = numText.length >= 15 ? 'is-len-xl' : numText.length >= 11 ? 'is-len-lg' : '';

  return `
          <div class="amount-display-flat">
            <div class="amount-flat-main">
              <div class="amount-preview-lg tabular-nums ${lenClass} ${draft.type === 'income' ? 'is-income' : draft.type === 'transfer' ? 'is-transfer' : 'is-expense'}">
                ${previewErr ? `<span class="is-negative">${previewErr}</span>` : `<span class="amount-prefix">${amountPrefix}${escapeHtml(info.symbol)}</span> <span class="amount-num">${escapeHtml(numText)}</span>`}
              </div>
              ${hasOperator(draft.expr) ? `<div class="amount-expr tabular-nums">${escapeHtml(formatExpressionPreview(draft.expr))}</div>` : ''}
            </div>
            ${draft.expr !== '0' ? `<button class="btn-chip-sm" type="button" data-calc-key="CLEAR" aria-label="Bersihkan nominal">C</button>` : ''}
          </div>
  `;
}

function renderScanReceiptCard(draft) {
  const scan = draft.scanState;
  const firstPreview = draft.receiptPreviews?.[0];
  if (!scan && !firstPreview) return '';

  const imgSrc = firstPreview?.dataUrl || '';
  const status = scan?.status || (firstPreview ? 'idle' : '');
  const isScanning = status === 'scanning';
  const isDone = status === 'done';
  const isFallback = status === 'fallback';

  return `
    <div class="scan-receipt-card ${isScanning ? 'is-scanning' : isDone ? 'is-done' : ''}" data-scan-receipt-card>
      <button
        type="button"
        class="scan-receipt-thumb"
        ${imgSrc ? `data-preview-receipt-url="${escapeHtml(imgSrc)}"` : 'disabled'}
        aria-label="${imgSrc ? 'Lihat SS struk ukuran penuh' : 'Preview struk'}"
      >
        ${imgSrc
          ? `<img src="${imgSrc}" alt="${escapeHtml(firstPreview?.name || 'SS Struk')}">`
          : `<span class="scan-receipt-thumb-fallback">${icon('doc', { size: 18 })}</span>`}
        ${imgSrc ? `<span class="scan-thumb-zoom">${icon('search', { size: 10, strokeWidth: 2.2 })}</span>` : ''}
      </button>
      <div class="scan-receipt-body">
        ${isScanning ? `
          <div class="scan-receipt-head">
            <span class="scan-status-pill is-scanning">${icon('sparkles', { size: 12 })} Membaca SS struk…</span>
          </div>
          <div class="scan-shimmer-line"></div>
          <div class="scan-receipt-hint">Mendeteksi nominal, merchant, dan kategori…</div>
        ` : isDone ? `
          <div class="scan-receipt-head">
            <span class="scan-status-pill is-done">${icon('check', { size: 12, strokeWidth: 2.4 })} Terdeteksi otomatis</span>
            <button type="button" class="scan-retry-pill" data-action="rescan-receipt">${icon('refresh', { size: 11 })} Scan Ulang</button>
          </div>
          <div class="scan-receipt-chips">
            ${scan.categoryName ? `<span class="scan-meta-chip">${escapeHtml(scan.categoryName)}</span>` : ''}
            ${scan.accountName ? `<span class="scan-meta-chip">${escapeHtml(scan.accountName)}</span>` : ''}
            ${scan.note ? `<span class="scan-meta-chip">${escapeHtml(scan.note)}</span>` : ''}
          </div>
        ` : isFallback ? `
          <div class="scan-receipt-head">
            <span class="scan-status-pill is-fallback">Mode Manual</span>
            <button type="button" class="scan-retry-pill" data-action="rescan-receipt">${icon('refresh', { size: 11 })} Coba Scan</button>
          </div>
          <div class="scan-receipt-hint">${escapeHtml(scan.message || 'SS terlampir, silakan isi atau koreksi detail transaksi.')}</div>
        ` : `
          <div class="scan-receipt-head">
            <span class="scan-status-pill">SS / Foto Terlampir</span>
            <button type="button" class="scan-retry-pill" data-action="rescan-receipt">${icon('sparkles', { size: 11 })} Scan AI</button>
          </div>
          <div class="scan-receipt-hint">Ketuk gambar untuk memperbesar atau tekan Scan AI untuk isi otomatis.</div>
        `}
      </div>
    </div>
  `;
}

export function renderManualModal(domain, draft) {
  if (!draft) return '';
  const currency = domain.settings?.currency || 'IDR';
  const info = getCurrencyInfo(currency);

  const cats = domain.categories.filter((c) => c.type === (draft.type === 'income' ? 'income' : 'spending'));
  const accs = domain.accounts;
  const templates = Array.isArray(domain.settings?.noteTemplates) ? domain.settings.noteTemplates : [];
  const isTransfer = draft.type === 'transfer';

  const accountOptions = (selectedId, emptyLabel) => `
    <option value="">${emptyLabel}</option>
    ${accs.map((a) => `<option value="${a.id}" ${a.id === selectedId ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('')}
  `;

  const allowDivide = domain.settings?.calcEnableDivide !== false;
  const allowMultiply = domain.settings?.calcEnableMultiply !== false;
  const ops = [
    ...(allowDivide ? [{ key: '÷', symbol: '÷', label: 'Bagi' }] : []),
    ...(allowMultiply ? [{ key: '×', symbol: '×', label: 'Kali' }] : []),
    { key: '−', symbol: '−', label: 'Kurang' },
    { key: '+', symbol: '+', label: 'Tambah' }
  ];

  return `
    <div class="modal-backdrop" data-action="close-manual">
      <section class="manual-modal manual-modal--spendlimit ${draft.expanded ? 'is-expanded' : ''}" role="dialog" aria-modal="true" aria-label="${draft.editingId ? 'Edit Transaksi' : 'Tambah Transaksi'}">
        <div class="sheet-drag-zone" data-sheet-handle="manual">
          <div class="sheet-grabber" role="separator" aria-label="Geser ke bawah untuk menutup atau ke atas untuk memperluas"></div>
          ${draft.editingId ? `
            <header class="manual-header">
              <button class="manual-cancel-btn" type="button" data-action="close-manual">Batal</button>
              <h2 class="manual-title">Edit Transaksi</h2>
              <button class="manual-delete-btn" type="button" data-action="delete-editing-tx" aria-label="Hapus Transaksi">${icon('trash', { size: 17 })} Hapus</button>
            </header>
          ` : ''}
        </div>

        <div class="manual-body">
          <div class="mode-pills" role="tablist" aria-label="Jenis Transaksi" style="--mode-index:${draft.type === 'income' ? 1 : draft.type === 'transfer' ? 2 : 0}">
            <button type="button" role="tab" aria-selected="${draft.type === 'spending'}" class="mode-pill ${draft.type === 'spending' ? 'is-active is-expense' : ''}" data-manual-type="spending">Pengeluaran</button>
            <button type="button" role="tab" aria-selected="${draft.type === 'income'}" class="mode-pill ${draft.type === 'income' ? 'is-active is-income' : ''}" data-manual-type="income">Pemasukan</button>
            <button type="button" role="tab" aria-selected="${draft.type === 'transfer'}" class="mode-pill ${draft.type === 'transfer' ? 'is-active is-transfer' : ''}" data-manual-type="transfer">Transfer</button>
          </div>

          ${renderScanReceiptCard(draft)}

          ${(draft.ocrNotice && !draft.scanState && (!draft.receiptPreviews || draft.receiptPreviews.length === 0)) ? `
            <div class="provisional-notice">
              <span class="badge-provisional">PROVISIONAL</span>
              <span>Foto struk berhasil dilampirkan secara lokal. Pembacaan OCR otomatis belum aktif pada versi offline ini — silakan isi nominal secara manual.</span>
            </div>
          ` : ''}

          ${draft.confirmDiscard ? `
            <div class="form-error-banner manual-discard-banner" role="alert">
              <span>Transaksi belum disimpan. Tutup dan buang perubahan?</span>
              <div class="manual-discard-actions">
                <button type="button" class="btn-chip-sm" data-action="keep-editing-manual">Lanjut Isi</button>
                <button type="button" class="btn-chip-sm is-danger-chip" data-action="force-close-manual">Buang</button>
              </div>
            </div>
          ` : ''}

          ${draft.error ? `<div class="form-error-banner" role="alert">${escapeHtml(draft.error)}</div>` : ''}

          <div class="manual-amount-host" data-manual-amount-host>${renderAmountDisplaySection(domain, draft)}</div>

          <div class="manual-fields-host" data-manual-fields-host>${renderManualFieldsSection(domain, draft)}</div>

          <div class="manual-budget-host" data-manual-budget-host>${renderBudgetBanner(domain, draft)}</div>
        </div>

        <div class="calc-keypad-dock">
          <div class="calc-keypad-5col calc-keypad-5col--spendlimit" data-op-count="${ops.length}" role="group" aria-label="Kalkulator Nominal">
            <div class="calc-ops-col" data-op-count="${ops.length}">
              ${ops.map((op) => `<button class="calc-key is-op-dark" type="button" data-calc-key="${op.key}" aria-label="${op.label}">${op.symbol}</button>`).join('')}
            </div>

            <div class="calc-digits-grid">
              <button class="calc-key is-digit" type="button" data-calc-key="1">1</button>
              <button class="calc-key is-digit" type="button" data-calc-key="2">2</button>
              <button class="calc-key is-digit" type="button" data-calc-key="3">3</button>

              <button class="calc-key is-digit" type="button" data-calc-key="4">4</button>
              <button class="calc-key is-digit" type="button" data-calc-key="5">5</button>
              <button class="calc-key is-digit" type="button" data-calc-key="6">6</button>

              <button class="calc-key is-digit" type="button" data-calc-key="7">7</button>
              <button class="calc-key is-digit" type="button" data-calc-key="8">8</button>
              <button class="calc-key is-digit" type="button" data-calc-key="9">9</button>

              <button class="calc-key is-shortcut-key" type="button" data-calc-key="000" aria-label="Tambah tiga nol">000</button>
              <button class="calc-key is-digit" type="button" data-calc-key="0">0</button>
              <button class="calc-key is-cancel-key" type="button" data-action="close-manual">Batal</button>
            </div>

            <div class="calc-actions-col">
              <button class="calc-key is-muted-dark is-tall-action" type="button" data-calc-key="BACKSPACE" aria-label="Hapus digit">${icon('backspace', { size: 20 })}</button>
              <button class="calc-key is-submit-dark is-tall-action" type="button" data-calc-key="SUBMIT" aria-label="Simpan Transaksi">${icon('check', { size: 23, strokeWidth: 2.5 })}</button>
            </div>
          </div>
        </div>
        ${draft.previewReceiptUrl ? `
          <div class="receipt-zoom-backdrop" data-action="close-receipt-preview">
            <div class="receipt-zoom-dialog" role="dialog" aria-modal="true" aria-label="Pratinjau SS Struk">
              <button type="button" class="receipt-zoom-close" data-action="close-receipt-preview" aria-label="Tutup pratinjau">${icon('x', { size: 18 })}</button>
              <img src="${draft.previewReceiptUrl}" alt="SS Struk" class="receipt-zoom-img">
            </div>
          </div>
        ` : ''}
      </section>
    </div>
  `;
}
