// Stage 5: Pengaturan Tab & All Subpages (PG-12 .. PG-23, Verified + PROVISIONAL)
import { icon } from './icons.js';
import { escapeHtml, formatShortDayMonth, createDomainLookupMaps, renderTransactionRow } from './transactionsView.js';
import { resolveUserDisplayName, computeHomeWidgetMetrics, renderFinancialSummaryWidgetInner } from './homeView.js';
import {
  HOME_CASHFLOW_MODES,
  STATS_SUMMARY_WIDGET_IDS,
  TREEMAP_DARK_PALETTES,
  buildHomeWidgetRenderEntries,
  getSelectedHomeWallets,
  resolveHomeCashflowMode,
  resolveStatsWidgetPeriod,
  resolveStatsWidgetScope,
  resolveStatsWidgets,
  resolveTreemapPalette,
  WALLET_TYPES,
  WALLET_CARD_ICONS,
  resolveWalletTypeMeta,
  resolveWalletCardIcon
} from './walletCards.js';
import { deriveSyncHealthSummary } from '../platform/pwaRuntime.js';
import { deriveSyncStatus } from '../platform/firestoreTransport.js';
import { CURRENCIES, formatMoney, getCurrencyInfo, resolveBalanceMaskStyle, getPrivacyDisplay } from '../core/currencies.js';
import {
  BUDGET_COLORS,
  PRESET_SPENDING_CATEGORIES,
  PRESET_INCOME_CATEGORIES,
  getAccountStats,
  getBudgetProgress
} from '../core/ledger.js';
import { computeAnalyticsSummary, formatBytes } from '../core/analytics.js';
import { getPeriodBounds } from '../core/dateCycle.js';
import { renderCardlessStatisticsPage } from './statisticsEditorial.js';

export const APP_VERSION = 'v63.25';

export const SETTINGS_GROUPS = [
  {
    title: 'TRANSAKSI & KEUANGAN',
    items: [
      { id: 'tx-settings', label: 'Pengaturan Transaksi', icon: 'sliders', color: '#0a84ff', keywords: 'siklus tanggal periode kalkulator entri manual' },
      { id: 'accounts', label: 'Akun & Dompet', icon: 'bank', color: '#5e5ce6', keywords: 'kartu bank rekening saldo dompet custom card' },
      { id: 'budgets', label: 'Anggaran', icon: 'dollarCircle', color: '#30d158', keywords: 'budget limit batas pengeluaran' },
      { id: 'spending-cats', label: 'Kategori Pengeluaran', icon: 'folder', color: '#ff9f0a', keywords: 'kategori belanja makan transport' },
      { id: 'income-cats', label: 'Kategori Pendapatan', icon: 'folder', color: '#30d158', keywords: 'pemasukan gaji bonus kategori' },
      { id: 'analytics', label: 'Statistik & Wawasan', icon: 'chartBar', color: '#0a84ff', keywords: 'grafik treemap sorotan dompet laporan' }
    ]
  },
  {
    title: 'PREFERENSI',
    items: [
      { id: 'currency', label: 'Mata Uang', icon: 'dollarCircle', color: '#0a84ff', dynamicValue: 'currency', keywords: 'idr rupiah usd kurs currency' }
    ]
  },
  {
    title: 'AKUN, DATA & PENYIMPANAN',
    items: [
      { id: 'sync-security', label: 'Akun & Sinkronisasi', icon: 'user', color: '#0a84ff', dynamicValue: 'sync', keywords: 'google cloud sync keamanan enkripsi perangkat' },
      { id: 'backup', label: 'Data & Cadangan', icon: 'repeat', color: '#bf5af2', keywords: 'backup restore ekspor impor json urp' },
      { id: 'manage-receipts', label: 'Atur Struk', icon: 'doc', color: '#0a84ff', dynamicValue: 'storage', keywords: 'foto struk penyimpanan cache mb' }
    ]
  }
];

function getSettingValueLabel(domain, item, receipts, ui = null) {
  if (item.dynamicValue === 'currency') {
    const info = getCurrencyInfo(domain.settings.currency);
    return `${info.symbol} - ${info.name}`;
  }
  if (item.dynamicValue === 'storage') {
    const totalBytes = receipts.reduce((s, r) => s + (Number(r.sizeBytes) || 0), 0);
    return receipts.length > 0 ? `${receipts.length} file · ${formatBytes(totalBytes)}` : formatBytes(totalBytes);
  }
  if (item.dynamicValue === 'sync' && ui) {
    const showHealth = Boolean(
      ui.cloudSync?.syncEnabled ||
      ui.cloudSync?.identity ||
      ui.pwa?.isOnline === false ||
      (ui.syncStats?.unresolvedConflictCount || 0) > 0
    );
    if (showHealth) {
      return deriveSyncHealthSummary({
        cloudSync: ui.cloudSync,
        vaultLockState: ui.vaultLockState,
        syncStats: ui.syncStats,
        pwa: ui.pwa
      }).shortBadge;
    }
    return 'Lokal';
  }
  return item.value || '';
}

function renderSubpageHeader(title, rightHtml = '') {
  return `
    <div class="subpage-header">
      <button class="subpage-back-btn" type="button" data-action="close-setting" aria-label="Tutup halaman">
        ${icon('chevronLeft', { size: 20 })}
      </button>
      <h2 class="subpage-title">${escapeHtml(title)}</h2>
      <div class="subpage-right">${rightHtml}</div>
    </div>
  `;
}

function renderPersonalInfoSubpage(domain, ui = {}) {
  const p = domain.personalInfo || {};
  const info = getCurrencyInfo(domain.settings?.currency || 'IDR');
  const genderOpts = ['Tidak ditentukan', 'Laki-laki', 'Perempuan', 'Lainnya'];
  const empOpts = ['Tidak ditentukan', 'Karyawan Penuh Waktu', 'Paruh Waktu', 'Wirausaha / Freelance', 'Pelajar / Mahasiswa', 'Tidak Bekerja'];
  const eduOpts = ['Tidak ditentukan', 'SMA / Sederajat', 'Diploma', 'Sarjana (S1)', 'Pascasarjana (S2/S3)', 'Lainnya'];
  const famOpts = ['Tidak ditentukan', 'Lajang', 'Menikah', 'Menikah dengan anak', 'Lainnya'];
  const invOpts = ['Tidak ditentukan', 'Pemula', 'Menengah', 'Berpengalaman'];

  const renderSelect = (name, val, options) => `
    <select class="field-select" name="${name}">
      ${options.map((opt) => `<option value="${opt}" ${(val || 'Tidak ditentukan') === opt ? 'selected' : ''}>${opt}</option>`).join('')}
    </select>
  `;

  return `
    ${renderSubpageHeader('Informasi Pribadi', '<button type="submit" form="urp-personal-form" class="subpage-action-blue">Simpan</button>')}
    <form class="subpage-body" id="urp-personal-form">
      ${ui.personalSaved ? '<div class="success-banner">Informasi pribadi tersimpan secara lokal di perangkat Anda.</div>' : ''}
      <div class="info-callout-box">
        Bagikan informasi yang Anda rasa nyaman untuk profil keuangan pribadi Anda. Seluruh data tersimpan aman secara lokal di perangkat Anda dan tidak terhubung ke identitas online.
      </div>

      <div class="settings-group-title" style="padding-top:4px;">PROFIL &amp; SAPAAN HOME</div>
      <div class="inset-group form-group-list">
        <label class="field-row">
          <span class="field-label">Nama Profil</span>
          <input class="field-input" name="name" value="${escapeHtml(p.name || '')}" maxlength="40" placeholder="Misal: Talaa">
        </label>
      </div>
      <p class="subpage-caption">Nama ini digunakan langsung pada sapaan di Home dan kartu profil Pengaturan.</p>

      <div class="settings-group-title" style="padding-top:4px;">INFORMASI DASAR</div>
      <div class="inset-group form-group-list">
        <label class="field-row">
          <span class="field-label">Tanggal lahir</span>
          <input class="field-pill-input tabular-nums" type="date" name="birthDate" value="${escapeHtml(p.birthDate || '')}">
        </label>
        ${p.birthDate ? `
          <div class="field-row" style="min-height:36px;">
            <button type="button" class="btn-link-danger" data-action="clear-birth-date">Hapus Tanggal Lahir</button>
          </div>
        ` : ''}
        <label class="field-row"><span class="field-label">Jenis kelamin</span>${renderSelect('gender', p.gender, genderOpts)}</label>
        <label class="field-row"><span class="field-label">Pekerjaan</span><input class="field-input" name="job" value="${escapeHtml(p.job || '')}" placeholder="Opsional"></label>
        <label class="field-row"><span class="field-label">Status Ketenagakerjaan</span>${renderSelect('employmentStatus', p.employmentStatus, empOpts)}</label>
        <label class="field-row"><span class="field-label">Tingkat Pendidikan</span>${renderSelect('education', p.education, eduOpts)}</label>
        <label class="field-row"><span class="field-label">Lokasi</span><input class="field-input" name="location" value="${escapeHtml(p.location || '')}" placeholder="Opsional"></label>
        <label class="field-row"><span class="field-label">Status Keluarga</span>${renderSelect('familyStatus', p.familyStatus, famOpts)}</label>
        <label class="field-row"><span class="field-label">Jumlah Tanggungan</span><input class="field-input tabular-nums" type="number" min="0" name="dependents" value="${escapeHtml(p.dependents ?? '0')}"></label>
      </div>

      <div class="settings-group-title">INFORMASI KEUANGAN</div>
      <div class="inset-group form-group-list">
        <label class="field-row"><span class="field-label">Pendapatan Bulanan (${escapeHtml(info.symbol)})</span><input class="field-input tabular-nums" name="monthlyIncome" value="${escapeHtml(p.monthlyIncome || '')}" placeholder="Opsional"></label>
        <label class="field-row"><span class="field-label">Jumlah Hutang (${escapeHtml(info.symbol)})</span><input class="field-input tabular-nums" name="debtAmount" value="${escapeHtml(p.debtAmount || '')}" placeholder="Opsional"></label>
        <label class="field-row field-row--stacked">
          <span class="field-label" style="min-width:auto;">Jenis Hutang</span>
          <input class="field-input" style="text-align:left;" name="debtType" value="${escapeHtml(p.debtType || '')}" placeholder="misalnya, Kartu Kredit, Pinjaman Pelajar, Hipotek">
        </label>
        <label class="field-row field-row--stacked">
          <span class="field-label" style="min-width:auto;">Tujuan Keuangan</span>
          <input class="field-input" style="text-align:left;" name="goal" value="${escapeHtml(p.goal || '')}" placeholder="Saving, Investment, dana darurat, dll.">
        </label>
        <label class="field-row"><span class="field-label">Pengalaman Investasi</span>${renderSelect('investmentExperience', p.investmentExperience, invOpts)}</label>
      </div>
    </form>
  `;
}

function renderTxSettingsSubpage(domain) {
  const s = domain.settings;
  const spendCats = domain.categories.filter((c) => c.type === 'spending');
  const incomeCats = domain.categories.filter((c) => c.type === 'income');
  return `
    ${renderSubpageHeader('Pengaturan Transaksi')}
    <div class="subpage-body">
      <div class="settings-group-title" style="padding-top:2px;">SIKLUS PENAGIHAN</div>
      <div class="inset-group">
        <div class="field-row">
          <span class="field-label field-label--icon" style="min-width:auto;">
            ${icon('calendar', { size: 16 })}
            <span>Tanggal mulai bulanan</span>
            ${s.monthlyStartDay !== 1 ? '<span class="badge-provisional">PROVISIONAL</span>' : ''}
          </span>
          <select class="field-select" data-tx-setting="monthlyStartDay">
            ${Array.from({ length: 28 }, (_, i) => i + 1).map((d) => `<option value="${d}" ${s.monthlyStartDay === d ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
        </div>
      </div>
      <p class="subpage-caption">Tetapkan hari di bulan kapan anggaran Anda disetel ulang.</p>

      <div class="settings-group-title">MENAMPILKAN</div>
      <div class="inset-group">
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Awal minggu</span>
          <select class="field-select" data-tx-setting="startOfWeek">
            <option value="sunday" ${s.startOfWeek === 'sunday' ? 'selected' : ''}>Minggu</option>
            <option value="monday" ${s.startOfWeek === 'monday' ? 'selected' : ''}>Senin</option>
          </select>
        </div>
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Titik Desimal Kalkulator</span>
          <input type="checkbox" class="ios-switch" data-tx-toggle="decimalPoint" ${s.decimalPoint ? 'checked' : ''} aria-label="Titik Desimal">
        </div>
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Tampilkan spanduk anggaran</span>
          <input type="checkbox" class="ios-switch" data-tx-toggle="budgetBannerEnabled" ${s.budgetBannerEnabled ? 'checked' : ''} aria-label="Tampilkan spanduk anggaran">
        </div>
      </div>
      <p class="subpage-caption">Pilih hari untuk memulai minggu dalam tampilan kalender.</p>

      <div class="settings-group-title">OPERATOR KALKULATOR</div>
      <div class="inset-group">
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Perkalian (×)</span>
          <input type="checkbox" class="ios-switch" data-tx-toggle="calcEnableMultiply" ${s.calcEnableMultiply !== false ? 'checked' : ''} aria-label="Aktifkan tombol perkalian">
        </div>
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Pembagian (÷)</span>
          <input type="checkbox" class="ios-switch" data-tx-toggle="calcEnableDivide" ${s.calcEnableDivide !== false ? 'checked' : ''} aria-label="Aktifkan tombol pembagian">
        </div>
      </div>
      <p class="subpage-caption">Nonaktifkan perkalian atau pembagian jika tidak diperlukan. Tombol + dan − tetap aktif dan tata letak keypad menyesuaikan otomatis.</p>

      <div class="settings-group-title">DEFAULT ENTRI MANUAL</div>
      <div class="inset-group">
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Kategori Pengeluaran</span>
          <select class="field-select" data-tx-setting="defaultCategoryId">
            ${spendCats.map((c) => `<option value="${c.id}" ${s.defaultCategoryId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Kategori Pendapatan</span>
          <select class="field-select" data-tx-setting="defaultIncomeCategoryId">
            ${incomeCats.map((c) => `<option value="${c.id}" ${s.defaultIncomeCategoryId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field-row">
          <span class="field-label" style="min-width:auto;">Akun Default</span>
          <select class="field-select" data-tx-setting="defaultAccountId">
            <option value="">Tidak ada</option>
            ${domain.accounts.map((a) => `<option value="${a.id}" ${s.defaultAccountId === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('')}
          </select>
        </div>
      </div>
    </div>
  `;
}

function renderAccountsSubpage(domain, ui = {}) {
  const currency = domain.settings.currency;
  const modal = ui.settingsModal;
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const eyeBtn = `<button class="icon-btn" type="button" data-action="toggle-hide-balances" aria-pressed="${hideBalances}" aria-label="${hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}">${icon(hideBalances ? 'eyeOff' : 'eye', { size: 18 })}</button>`;

  return `
    ${renderSubpageHeader('Akun & Dompet', eyeBtn)}
    <div class="subpage-body subpage-body--with-float">
      <div class="inset-group" style="margin-bottom:12px;">
        <button type="button" class="settings-row" data-action="open-wallet-manage">
          <span class="settings-row-left">${icon('sparkles', { size: 18 })}<span>Atur Tampilan Kartu Dompet</span></span>
          <span class="settings-row-right">${icon('chevronRight', { size: 15 })}</span>
        </button>
      </div>
      ${domain.accountGroups.length === 0 ? `
        <div class="empty-state" style="padding:36px 16px;">
          <div class="empty-icon">${icon('bank', { size: 36 })}</div>
          <h3 class="empty-title">Belum Ada Akun</h3>
          <p class="empty-subtitle">Ketuk "Tambah Grup" lalu "Tambah Akun" di bawah untuk mengelola saldo, pemasukan, dan pengeluaran per akun.</p>
        </div>
      ` : domain.accountGroups.map((grp) => {
        const accs = domain.accounts.filter((a) => a.groupId === grp.id);
        return `
          <div class="settings-group-title">${escapeHtml(grp.name)}</div>
          ${accs.length === 0 ? `
            <div class="inset-group">
              <div class="settings-row">
                <span class="tx-meta">Tidak ada akun di grup ini</span>
                <button type="button" class="btn-icon-danger" data-delete-group="${grp.id}" aria-label="Hapus Grup ${escapeHtml(grp.name)}">${icon('trash', { size: 15 })}</button>
              </div>
            </div>
          ` : `
            <div class="inset-group">
              ${accs.map((acc) => {
                const st = getAccountStats(domain, acc.id);
                const balView = getPrivacyDisplay(formatMoney(st.balance, currency), hideBalances, maskStyle);
                const incView = getPrivacyDisplay(formatMoney(st.income, currency), hideBalances, maskStyle);
                const spdView = getPrivacyDisplay(formatMoney(st.spending, currency), hideBalances, maskStyle);
                return `
                  <button type="button" class="account-stat-card" data-open-account-modal="${acc.id}">
                    <div class="account-stat-info">
                      <strong class="account-stat-name">${escapeHtml(acc.name)} ${acc.excluded ? '<span class="badge-provisional">DIKECUALIKAN</span>' : ''}</strong>
                      <div class="account-stat-lines tabular-nums">
                        <div class="acc-metric-line"><span class="acc-metric-lbl">Saldo:</span> <strong class="acc-metric-num${balView.cls}"${balView.attr}>${balView.text}</strong></div>
                        <div class="acc-metric-line"><span class="acc-metric-lbl">Pemasukan:</span> <strong class="acc-metric-num is-income${incView.cls}"${incView.attr}>${incView.text}</strong></div>
                        <div class="acc-metric-line"><span class="acc-metric-lbl">Pengeluaran:</span> <strong class="acc-metric-num${spdView.cls}"${spdView.attr}>${spdView.text}</strong></div>
                      </div>
                    </div>
                    <span class="settings-row-right">${icon('chevronRight', { size: 15 })}</span>
                  </button>
                `;
              }).join('')}
            </div>
          `}
        `;
      }).join('')}

      <div class="subpage-float-pill-wrap">
        <div class="floating-pill floating-pill--subpage" role="toolbar" aria-label="Aksi Akun">
          <button type="button" class="pill-action" data-action="open-add-group-modal">${icon('folderPlus', { size: 16 })} <span>Tambah Grup</span></button>
          <span class="pill-divider" aria-hidden="true"></span>
          <button type="button" class="pill-action" data-action="open-add-account-modal">${icon('plusCircle', { size: 16 })} <span>Tambah Akun</span></button>
        </div>
      </div>

      ${modal?.kind === 'add-group' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Tambah Grup Akun">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
              <h3 class="subpage-title">Tambah Grup</h3>
              <div style="width:44px"></div>
            </div>
            <form class="urp-modal-body" id="urp-add-group-form">
              <div class="inset-group">
                <label class="field-row"><span class="field-label">Nama Grup</span><input class="field-input" name="groupName" placeholder="mis. Kartu Kredit, Bank, Tunai" required></label>
              </div>
              <button type="submit" class="btn-primary-full">Simpan Grup</button>
            </form>
          </section>
        </div>
      ` : ''}

      ${modal?.kind === 'add-account' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Tambah Akun">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
              <h3 class="subpage-title">Tambah Akun</h3>
              <div style="width:44px"></div>
            </div>
            <form class="urp-modal-body" id="urp-add-account-modal-form">
              ${domain.accountGroups.length === 0 ? `
                <div class="inset-group">
                  <label class="field-row"><span class="field-label">Nama Grup Baru</span><input class="field-input" name="groupName" placeholder="mis. Bank" value="Bank" required></label>
                  <label class="field-row"><span class="field-label">Nama Akun</span><input class="field-input" name="accountName" placeholder="mis. BCA" required></label>
                  <label class="field-row">
                    <span class="field-label">Tipe Dompet</span>
                    <select class="field-select" name="walletType">
                      ${WALLET_TYPES.map((wt) => `<option value="${wt.id}">${escapeHtml(wt.label)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="field-row">
                    <span class="field-label">Ikon Kartu</span>
                    <select class="field-select" name="walletIcon">
                      <option value="">Otomatis sesuai tipe</option>
                      ${WALLET_CARD_ICONS.map((ic) => `<option value="${ic.id}">${escapeHtml(ic.label)}</option>`).join('')}
                    </select>
                  </label>
                </div>
              ` : `
                <div class="inset-group">
                  <label class="field-row">
                    <span class="field-label">Grup</span>
                    <select class="field-select" name="groupId">
                      ${domain.accountGroups.map((g) => `<option value="${g.id}">${escapeHtml(g.name)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="field-row"><span class="field-label">Nama Akun</span><input class="field-input" name="accountName" placeholder="mis. BCA, GoPay, Cash, Pulsa" required></label>
                  <label class="field-row">
                    <span class="field-label">Tipe Dompet</span>
                    <select class="field-select" name="walletType">
                      ${WALLET_TYPES.map((wt) => `<option value="${wt.id}">${escapeHtml(wt.label)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="field-row">
                    <span class="field-label">Ikon Kartu</span>
                    <select class="field-select" name="walletIcon">
                      <option value="">Otomatis sesuai tipe</option>
                      ${WALLET_CARD_ICONS.map((ic) => `<option value="${ic.id}">${escapeHtml(ic.label)}</option>`).join('')}
                    </select>
                  </label>
                </div>
              `}
              <button type="submit" class="btn-primary-full">Simpan Akun</button>
            </form>
          </section>
        </div>
      ` : ''}

      ${modal?.kind === 'edit-account' ? (() => {
        const targetAcc = domain.accounts.find((a) => a.id === modal.accountId);
        if (!targetAcc) return '';
        const curType = resolveWalletTypeMeta(domain, targetAcc);
        const curIcon = resolveWalletCardIcon(domain, targetAcc);
        return `
          <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
            <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Edit Akun">
              <div class="urp-modal-header">
                <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
                <h3 class="subpage-title">Edit Akun</h3>
                <button type="button" class="btn-link-danger" data-delete-account="${targetAcc.id}">Hapus</button>
              </div>
              <form class="urp-modal-body" id="urp-edit-account-form" data-edit-account-id="${targetAcc.id}">
                <div class="inset-group">
                  <label class="field-row"><span class="field-label">Nama Akun</span><input class="field-input" name="accountName" value="${escapeHtml(targetAcc.name)}" required></label>
                  <label class="field-row">
                    <span class="field-label">Tipe Dompet</span>
                    <select class="field-select" name="walletType">
                      ${WALLET_TYPES.map((wt) => `<option value="${wt.id}" ${curType.id === wt.id ? 'selected' : ''}>${escapeHtml(wt.label)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="field-row">
                    <span class="field-label">Ikon Kartu</span>
                    <select class="field-select" name="walletIcon">
                      ${WALLET_CARD_ICONS.map((ic) => `<option value="${ic.id}" ${curIcon === ic.id ? 'selected' : ''}>${escapeHtml(ic.label)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="field-row">
                    <span class="field-label" style="min-width:auto;">Kecualikan dari Saldo Total</span>
                    <input type="checkbox" class="ios-switch" name="excluded" ${targetAcc.excluded ? 'checked' : ''}>
                  </label>
                </div>
                <button type="submit" class="btn-primary-full">Simpan Perubahan</button>
              </form>
            </section>
          </div>
        `;
      })() : ''}
    </div>
  `;
}

function renderBudgetsSubpage(domain, ui) {
  const currency = domain.settings.currency;
  const bounds = getPeriodBounds(ui.year, ui.month, domain.settings.monthlyStartDay || 1);
  const modal = ui.settingsModal;
  const editBudget = modal?.kind === 'edit-budget' ? domain.budgets.find((b) => b.id === modal.budgetId) : null;

  return `
    ${renderSubpageHeader('Anggaran')}
    <div class="subpage-body subpage-body--with-float">
      ${domain.budgets.length === 0 ? `
        <div class="empty-state" style="padding:36px 16px;">
          <div class="empty-icon">${icon('dollarCircle', { size: 36 })}</div>
          <h3 class="empty-title">Belum Ada Anggaran</h3>
          <p class="empty-subtitle">Ketuk "Tambah Anggaran" di bawah lalu tautkan ke kategori pengeluaran Anda.</p>
        </div>
      ` : `
        <div class="inset-group">
          ${domain.budgets.map((b) => {
            const p = getBudgetProgress(domain, b.id, bounds.startISO, bounds.endISO);
            const barPct = Math.min(100, Math.max(0, p.pct));
            const isRecurring = b.recurring !== false;
            return `
              <button type="button" class="budget-card-row" data-open-budget-modal="${b.id}">
                <div class="budget-banner-top" style="width:100%;">
                  <span class="budget-banner-name">
                    <strong>${escapeHtml(b.name)}</strong>
                    ${b.isDefault ? `<span class="budget-meta-icon is-gold" title="Anggaran utama">${icon('starFill', { size: 13 })}</span>` : ''}
                    ${isRecurring ? `<span class="budget-meta-icon is-blue" title="Anggaran berulang">${icon('repeat', { size: 13 })}</span>` : ''}
                  </span>
                  <strong class="budget-banner-val tabular-nums">${formatMoney(b.amount, currency)}</strong>
                </div>
                <div class="budget-banner-sub tabular-nums">
                  <span class="tx-meta">${formatMoney(p.spent, currency)} (${p.pct}%)</span>
                  <span class="settings-row-right">${icon('chevronRight', { size: 14 })}</span>
                </div>
                <div class="budget-bar-track" style="width:100%;height:6px;"><div class="budget-bar-fill" style="width:${barPct}%;background:${p.remaining < 0 ? 'var(--semantic-red)' : b.color}"></div></div>
              </button>
            `;
          }).join('')}
        </div>
      `}

      <div class="subpage-float-pill-wrap">
        <button type="button" class="floating-pill floating-pill--subpage pill-action" data-action="open-add-budget-modal">
          ${icon('plusCircle', { size: 17 })} <span>Tambah Anggaran</span>
        </button>
      </div>

      ${(modal?.kind === 'add-budget' || editBudget) ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="${editBudget ? 'Edit Anggaran' : 'Tambah Anggaran'}">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
              <h3 class="subpage-title">${editBudget ? 'Edit Anggaran' : 'Tambah Anggaran'}</h3>
              ${editBudget ? `<button type="button" class="btn-link-danger" data-delete-budget="${editBudget.id}">Hapus</button>` : '<div style="width:44px"></div>'}
            </div>
            <form class="urp-modal-body" id="${editBudget ? 'urp-edit-budget-form' : 'urp-add-budget-form'}" ${editBudget ? `data-edit-budget-id="${editBudget.id}"` : ''}>
              <div class="inset-group">
                <label class="field-row"><span class="field-label">Nama</span><input class="field-input" name="name" value="${escapeHtml(editBudget?.name || '')}" placeholder="mis. Makan, Internet" required></label>
                <label class="field-row"><span class="field-label">Batas Bulanan</span><input class="field-input tabular-nums" name="amount" type="number" min="0" step="1000" value="${editBudget ? escapeHtml(String(editBudget.amount)) : ''}" placeholder="500000" required></label>
                <div class="field-row">
                  <span class="field-label">Warna</span>
                  <div class="color-swatches">
                    ${BUDGET_COLORS.map((c, idx) => `
                      <label class="swatch-label">
                        <input type="radio" name="color" value="${c}" ${editBudget ? (editBudget.color === c ? 'checked' : '') : (idx === 0 ? 'checked' : '')}>
                        <span class="swatch-dot" style="background:${c}"></span>
                      </label>
                    `).join('')}
                  </div>
                </div>
                <label class="field-row">
                  <span class="field-label" style="min-width:auto;">Berulang setiap bulan</span>
                  <input type="checkbox" class="ios-switch" name="recurring" ${editBudget ? (editBudget.recurring !== false ? 'checked' : '') : 'checked'}>
                </label>
                <label class="field-row">
                  <span class="field-label" style="min-width:auto;">Jadikan Anggaran Utama (★)</span>
                  <input type="checkbox" class="ios-switch" name="isDefault" ${editBudget?.isDefault ? 'checked' : ''}>
                </label>
              </div>
              <button type="submit" class="btn-primary-full">${editBudget ? 'Simpan Perubahan' : 'Simpan Anggaran'}</button>
            </form>
          </section>
        </div>
      ` : ''}
    </div>
  `;
}

function renderCategoriesSubpage(domain, catType, ui = {}) {
  const isIncome = catType === 'income';
  const title = isIncome ? 'Kategori Pendapatan' : 'Kategori Pengeluaran';
  const list = domain.categories.filter((c) => c.type === catType);
  const budgetMap = new Map(domain.budgets.map((b) => [b.id, b]));
  const modal = ui.settingsModal;
  const presets = isIncome ? PRESET_INCOME_CATEGORIES : PRESET_SPENDING_CATEGORIES;
  const existingNames = new Set(list.map((c) => c.name.toLowerCase()));

  return `
    ${renderSubpageHeader(title)}
    <div class="subpage-body">
      <div class="settings-group-title" style="padding-top:2px;">KATEGORI</div>
      <div class="inset-group">
        ${!ui.hideCatTip ? `
          <div class="swipe-tip-row">
            <span class="swipe-tip-icon">${icon('trash', { size: 17 })}</span>
            <div class="swipe-tip-copy">
              <strong>Ketuk ikon pensil atau rantai</strong>
              <span>Ubah nama, tautkan anggaran, atau hapus kategori</span>
            </div>
            <button type="button" class="icon-btn" data-action="dismiss-cat-tip" aria-label="Tutup tips">${icon('x', { size: 15 })}</button>
          </div>
        ` : ''}
        ${list.map((cat) => {
          const b = cat.budgetId ? budgetMap.get(cat.budgetId) : null;
          return `
            <div class="settings-row">
              <div class="settings-row-left" style="min-width:0;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(cat.name)}</span>
              </div>
              <div class="settings-row-right" style="gap:6px;flex-shrink:0;">
                ${!isIncome ? `<span class="tx-meta" style="font-size:12.5px;${b ? `color:${b.color};font-weight:600;` : ''}">${b ? escapeHtml(b.name) : 'No Budget'}</span>` : ''}
                ${cat.isSystem ? `
                  <span class="cat-icon-disabled" aria-hidden="true">${icon('pencil', { size: 15 })}</span>
                  ${!isIncome ? `<span class="cat-icon-disabled" aria-hidden="true">${icon('link', { size: 15 })}</span>` : ''}
                ` : `
                  <button type="button" class="cat-action-btn" data-open-edit-cat="${cat.id}" aria-label="Ubah nama ${escapeHtml(cat.name)}">${icon('pencil', { size: 15 })}</button>
                  ${!isIncome ? `<button type="button" class="cat-action-btn" data-open-link-cat="${cat.id}" aria-label="Tautkan anggaran">${icon('link', { size: 15 })}</button>` : ''}
                  <button type="button" class="btn-icon-danger" data-delete-category="${cat.id}" aria-label="Hapus kategori">${icon('trash', { size: 15 })}</button>
                `}
              </div>
            </div>
          `;
        }).join('')}
        <button type="button" class="settings-row" data-action="open-add-cat-modal" data-cat-type="${catType}">
          <span class="settings-row-left" style="color:var(--accent-blue);font-weight:600;">
            ${icon('plusCircle', { size: 17 })}
            <span>Tambah Kategori</span>
          </span>
        </button>
      </div>
      <p class="subpage-caption">'${isIncome ? 'Lainnya' : 'Others'}' terkunci sebagai kategori sistem. Ketuk pensil untuk ubah nama atau rantai untuk tautkan anggaran.</p>

      <button type="button" class="cat-preset-card" data-action="open-preset-cats" data-cat-type="${catType}">
        <span class="cat-preset-bulb">${icon('bulb', { size: 18 })}</span>
        <span>Pilih dari Kategori Bawaan</span>
      </button>
      <p class="subpage-caption" style="text-align:center;">Tambahkan cepat kategori ${isIncome ? 'pendapatan' : 'pengeluaran'} umum</p>

      ${modal?.kind === 'add-cat' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Tambah Kategori">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
              <h3 class="subpage-title">Tambah Kategori</h3>
              <div style="width:44px"></div>
            </div>
            <form class="urp-modal-body" id="urp-add-category-form" data-cat-type="${catType}">
              <div class="inset-group">
                <label class="field-row"><span class="field-label">Nama</span><input class="field-input" name="name" placeholder="Nama kategori baru" required></label>
                ${!isIncome && domain.budgets.length > 0 ? `
                  <label class="field-row">
                    <span class="field-label">Anggaran</span>
                    <select class="field-select" name="budgetId">
                      <option value="">No Budget</option>
                      ${domain.budgets.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}
                    </select>
                  </label>
                ` : ''}
              </div>
              <button type="submit" class="btn-primary-full">Simpan Kategori</button>
            </form>
          </section>
        </div>
      ` : ''}

      ${modal?.kind === 'edit-cat' ? (() => {
        const target = domain.categories.find((c) => c.id === modal.categoryId);
        if (!target) return '';
        return `
          <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
            <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Edit Kategori">
              <div class="urp-modal-header">
                <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
                <h3 class="subpage-title">Edit Kategori</h3>
                <div style="width:44px"></div>
              </div>
              <form class="urp-modal-body" id="urp-edit-cat-form" data-edit-cat-id="${target.id}">
                <div class="inset-group">
                  <label class="field-row"><span class="field-label">Nama</span><input class="field-input" name="name" value="${escapeHtml(target.name)}" required></label>
                </div>
                <button type="submit" class="btn-primary-full">Simpan Nama</button>
              </form>
            </section>
          </div>
        `;
      })() : ''}

      ${modal?.kind === 'link-cat' ? (() => {
        const target = domain.categories.find((c) => c.id === modal.categoryId);
        if (!target) return '';
        return `
          <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
            <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Tautkan Anggaran">
              <div class="urp-modal-header">
                <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Tutup</button>
                <h3 class="subpage-title">Anggaran: ${escapeHtml(target.name)}</h3>
                <div style="width:44px"></div>
              </div>
              <div class="urp-modal-body urp-modal-body--scroll">
                <div class="inset-group">
                  <button type="button" class="settings-row" data-set-cat-budget="${target.id}" data-budget-id="">
                    <span>No Budget</span>
                    <span class="urp-check-slot">${!target.budgetId ? icon('check', { size: 16 }) : ''}</span>
                  </button>
                  ${domain.budgets.map((b) => `
                    <button type="button" class="settings-row" data-set-cat-budget="${target.id}" data-budget-id="${b.id}">
                      <span class="budget-banner-name"><span class="budget-dot" style="background:${b.color}"></span>${escapeHtml(b.name)}</span>
                      <span class="urp-check-slot">${target.budgetId === b.id ? icon('check', { size: 16 }) : ''}</span>
                    </button>
                  `).join('')}
                </div>
              </div>
            </section>
          </div>
        `;
      })() : ''}

      ${modal?.kind === 'preset-cats' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Kategori Bawaan">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Selesai</button>
              <h3 class="subpage-title">Kategori Bawaan</h3>
              <div style="width:44px"></div>
            </div>
            <div class="urp-modal-body urp-modal-body--scroll">
              <div class="inset-group">
                ${presets.map((name) => {
                  const exists = existingNames.has(name.toLowerCase());
                  return `
                    <div class="settings-row">
                      <span class="settings-row-left">${icon('tag', { size: 15 })}<span>${escapeHtml(name)}</span></span>
                      <span class="settings-row-right">
                        ${exists
                          ? '<span class="badge-system">Sudah ada</span>'
                          : `<button type="button" class="btn-link-blue" data-add-preset-cat="${escapeHtml(name)}" data-preset-type="${catType}">+ Tambah</button>`
                        }
                      </span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          </section>
        </div>
      ` : ''}
    </div>
  `;
}

function buildPolylinePoints(series, maxAmt) {
  if (!series || series.length === 0) return '';
  if (series.length === 1) {
    const y = 94 - (series[0].amount / maxAmt) * 76;
    return `14,${y.toFixed(1)} 306,${y.toFixed(1)}`;
  }
  return series.map((pt, idx) => {
    const x = 14 + (idx / (series.length - 1)) * 292;
    const y = 94 - (pt.amount / maxAmt) * 76;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

function renderAnalyticsSubpage(domain, ui) {
  const aFilter = ui.analyticsFilter || {};
  const analytics = computeAnalyticsSummary(domain, ui.year, ui.month, aFilter);
  const currency = domain.settings.currency;
  const activeChart = ui.analyticsTab || 'timeline';
  const listMode = ui.analyticsListMode || 'current';
  const txType = ui.analyticsTxType || 'all';
  const modal = ui.settingsModal;

  const maxTimeline = Math.max(
    1,
    ...analytics.timelineA.map((t) => t.amount),
    ...analytics.timelineB.map((t) => t.amount)
  );
  const pointsA = buildPolylinePoints(analytics.timelineA, maxTimeline);
  const pointsB = buildPolylinePoints(analytics.timelineB, maxTimeline);

  const deltaSpending = analytics.current.spending - analytics.previous.spending;
  const pickRowsByType = (isComp) => {
    if (txType === 'spending') return isComp ? analytics.txListComparison : analytics.txListCurrent;
    if (txType === 'income') return isComp ? analytics.incomeTxListComparison : analytics.incomeTxListCurrent;
    if (txType === 'transfer') return isComp ? analytics.transferTxListComparison : analytics.transferTxListCurrent;
    return isComp ? analytics.allTxListComparison : analytics.allTxListCurrent;
  };
  const currentRows = pickRowsByType(false);
  const comparisonRows = pickRowsByType(true);
  const listRows = listMode === 'comparison' ? comparisonRows : currentRows;
  const sortLabels = {
    'date-desc': 'Terbaru',
    'date-asc': 'Terlama',
    'amount-desc': 'Terbesar',
    'amount-asc': 'Terkecil'
  };

  const rangeTitleA = `${formatShortDayMonth(analytics.boundsA.startISO)} - ${formatShortDayMonth(analytics.boundsA.endISO)}`;
  const rangeTitleB = `${formatShortDayMonth(analytics.boundsB.startISO)} - ${formatShortDayMonth(analytics.boundsB.endISO)}`;
  const hasFilterActive = Boolean(analytics.activeFilterCatId || analytics.activeFilterAccId || aFilter.startISO_A || aFilter.startISO_B);

  const headerHtml = ui.activeNav === 'statistics'
    ? `
      <header class="analytics-large-header home-header-bar">
        <h1 class="large-title">Statistik &amp; Analitik</h1>
        <button type="button" class="ed-receipt-pill" data-action="open-monthly-receipt" aria-label="Buka Struk Bulanan">
          ${icon('doc', { size: 14 })}
          <span>Struk</span>
        </button>
      </header>
    `
    : renderSubpageHeader(
      'Statistik & Analitik',
      '<button type="button" class="ed-receipt-pill" data-action="open-monthly-receipt" aria-label="Buka Struk Bulanan">Struk</button>'
    );

  const statsWidgets = resolveStatsWidgets(ui.statsWidgetConfigOpen && ui.statsWidgetDraft?.widgets ? ui.statsWidgetDraft.widgets : domain);
  const selectedStatsWidgetId = ui.statsWidgetDraft?.selectedWidgetId || ui.statsHoldWidgetId || null;
  const activeStatsPeriod = (ui.statsWidgetConfigOpen && ui.statsWidgetDraft?.period) || resolveStatsWidgetPeriod(domain);
  const activeStatsScope = (ui.statsWidgetConfigOpen && ui.statsWidgetDraft?.scope) || resolveStatsWidgetScope(domain);
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const selectedWallets = getSelectedHomeWallets(domain, ui);
  const statsMetrics = computeHomeWidgetMetrics(domain, ui, selectedWallets, {
    periodId: activeStatsPeriod,
    scopeId: activeStatsScope
  });
  const statsEntries = buildHomeWidgetRenderEntries(statsWidgets);

  const renderSingleStatsInner = (w, { shape = 'wide', size = 'md', insideCombined = false, isNarrowCombined = false } = {}) => {
    if (STATS_SUMMARY_WIDGET_IDS.includes(w.id)) {
      const inner = renderFinancialSummaryWidgetInner(w.id, statsMetrics, {
        currency,
        hideBalances,
        maskStyle,
        shape,
        size,
        insideCombined,
        isNarrowCombined,
        uidPrefix: 'stats'
      });
      return insideCombined
        ? inner
        : `<div class="home-widget-card is-shape-${shape} is-size-${size}">${inner}</div>`;
    }
    if (w.id === 'kpi') {
      const kpiInc = getPrivacyDisplay(`+${formatMoney(analytics.current.income, currency)}`, hideBalances, maskStyle);
      const kpiSpd = getPrivacyDisplay(`−${formatMoney(analytics.current.spending, currency)}`, hideBalances, maskStyle);
      const netFormatted = analytics.current.total === 0
        ? formatMoney(0, currency)
        : formatMoney(analytics.current.total, currency, { signed: true });
      const kpiNet = getPrivacyDisplay(netFormatted, hideBalances, maskStyle);
      const incLong = !hideBalances && kpiInc.text.length >= 14 ? ' is-long-val' : '';
      const spdLong = !hideBalances && kpiSpd.text.length >= 14 ? ' is-long-val' : '';
      const netLong = !hideBalances && kpiNet.text.length >= 14 ? ' is-long-val' : '';
      const netTone = analytics.current.total < 0 ? 'is-net is-neg' : 'is-net';
      return `
        <div class="analytics-kpi-grid" aria-label="Ringkasan Keuangan Periode Ini">
          <div class="analytics-kpi-card">
            <span class="analytics-kpi-label">Pemasukan</span>
            <strong class="analytics-kpi-val is-in tabular-nums${incLong}${kpiInc.cls}"${kpiInc.attr}>${kpiInc.text}</strong>
          </div>
          <div class="analytics-kpi-card">
            <span class="analytics-kpi-label">Pengeluaran</span>
            <strong class="analytics-kpi-val is-out tabular-nums${spdLong}${kpiSpd.cls}"${kpiSpd.attr}>${kpiSpd.text}</strong>
          </div>
          <div class="analytics-kpi-card analytics-kpi-card--net">
            <span class="analytics-kpi-label">Selisih <span class="analytics-kpi-count tabular-nums">(${analytics.txCount} trx)</span></span>
            <strong class="analytics-kpi-val ${netTone} tabular-nums${netLong}${kpiNet.cls}"${kpiNet.attr}>${kpiNet.text}</strong>
          </div>
        </div>
      `;
    }
    if (w.id === 'range') {
      return `
        <button type="button" class="chart-card analytics-range-btn" data-action="open-analytics-range" aria-label="Periode A (${analytics.boundsA.rangeLabel}) vs Periode B (${analytics.boundsB.rangeLabel})">
          <div class="analytics-range-row">
            <div>
              <div class="summary-label">Rentang Tanggal</div>
              <strong class="tabular-nums" style="font-size:15px;">${rangeTitleA}</strong>
              <div class="tx-meta tabular-nums">vs ${rangeTitleB}</div>
            </div>
            <span class="settings-row-right">${icon('chevronRight', { size: 15 })}</span>
          </div>
        </button>
      `;
    }
    if (w.id === 'chart') {
      return `
        <div class="chart-card stats-primary-chart-card">
          <div class="segmented segmented--3" role="tablist" style="width:100%;margin-bottom:8px;">
            <button type="button" class="seg-btn ${activeChart === 'timeline' ? 'is-active' : ''}" data-analytics-tab="timeline">Timeline</button>
            <button type="button" class="seg-btn ${activeChart === 'category' ? 'is-active' : ''}" data-analytics-tab="category">Kategori</button>
            <button type="button" class="seg-btn ${activeChart === 'wallet' ? 'is-active' : ''}" data-analytics-tab="wallet">Dompet</button>
          </div>
          ${activeChart === 'timeline' ? `
            <div class="analytics-legend">
              <span class="legend-item"><span class="legend-dot is-blue"></span>(A) Periode Ini</span>
              <span class="legend-item"><span class="legend-dot is-amber"></span>(B) Perbandingan</span>
            </div>
            <div class="analytics-chart-wrap">
              <svg viewBox="0 0 320 110" class="urp-line-svg" aria-label="Grafik perbandingan pengeluaran A dan B">
                <line x1="14" y1="94" x2="306" y2="94" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
                <line x1="14" y1="18" x2="306" y2="18" stroke="rgba(255,255,255,0.06)" stroke-width="1" stroke-dasharray="3 3"/>
                <polyline fill="none" stroke="#ff9f0a" stroke-width="2" stroke-dasharray="4 3" stroke-linecap="round" stroke-linejoin="round" points="${pointsB}"/>
                <polyline fill="none" stroke="#0a84ff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${pointsA}"/>
              </svg>
              <div class="analytics-yaxis tabular-nums">
                <span>(A) ${formatMoney(analytics.current.spending, currency)}</span>
                <span>(B) ${formatMoney(analytics.previous.spending, currency)}</span>
              </div>
            </div>
            <div class="chart-footer tabular-nums">
              <span>(A) <strong>${analytics.current.spending > 0 ? formatMoney(analytics.current.spending, currency) : '---'}</strong> (total dari Periode Ini)</span>
              <span>Selisih: ${formatMoney(deltaSpending, currency, { signed: true })}</span>
            </div>
          ` : activeChart === 'category' ? `
            <h3 class="chart-title">Distribusi Kategori (Periode A)</h3>
            ${analytics.byCategory.length === 0 ? '<p class="tx-meta">Belum ada pengeluaran berkategori pada periode ini.</p>' : `
              <div class="cat-bars-list">
                ${analytics.byCategory.map((c) => `
                  <div class="cat-bar-item">
                    <div class="budget-banner-top">
                      <span>${escapeHtml(c.name)} (${c.count}x)</span>
                      <span class="tabular-nums">${formatMoney(c.amount, currency)} · ${c.pct}%</span>
                    </div>
                    <div class="budget-bar-track"><div class="budget-bar-fill" style="width:${c.pct}%;background:${c.color}"></div></div>
                  </div>
                `).join('')}
              </div>
            `}
          ` : `
            <h3 class="chart-title">Arus Kas per Dompet (Periode A)</h3>
            ${analytics.byWallet.length === 0 ? '<p class="tx-meta">Belum ada aktivitas dompet pada periode ini.</p>' : `
              <div>
                ${analytics.byWallet.map((wl) => `
                  <div class="analytics-wallet-row">
                    <div>
                      <strong>${escapeHtml(wl.name)}</strong>
                      <div class="analytics-wallet-meta tabular-nums">${wl.count} transaksi</div>
                    </div>
                    <div style="text-align:right;" class="tabular-nums">
                      <div class="is-income" style="font-size:12px;">+${formatMoney(wl.income, currency)}</div>
                      <div class="is-expense" style="font-size:12px;">−${formatMoney(wl.spending, currency)}</div>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          `}
        </div>
      `;
    }
    if (w.id === 'txlist') {
      return `
        <div class="chart-card">
          <div class="analytics-list-header">
            <h3 class="chart-title" style="margin:0;">Daftar Transaksi</h3>
            <div class="analytics-filter-icons">
              <button type="button" class="circle-filter-btn ${analytics.activeFilterCatId ? 'is-active' : ''}" data-action="open-analytics-filter-cat" aria-label="Filter kategori" title="Filter Kategori">${icon('filter', { size: 14 })}</button>
              <button type="button" class="circle-filter-btn ${analytics.activeFilterAccId ? 'is-active' : ''}" data-action="open-analytics-filter-acc" aria-label="Filter akun" title="Filter Akun">${icon('wallet', { size: 14 })}</button>
              <button type="button" class="urp-sort-icon-btn" data-action="cycle-analytics-sort" aria-label="Urutkan (${sortLabels[aFilter.sortBy || 'date-desc']})" title="Urutkan: ${sortLabels[aFilter.sortBy || 'date-desc']}">${icon('sort', { size: 15 })}</button>
            </div>
          </div>
          <div class="wc-chip-row" style="margin:8px 0 4px;">
            ${[
              ['all', 'Semua'],
              ['spending', 'Pengeluaran'],
              ['income', 'Pemasukan'],
              ['transfer', 'Transfer']
            ].map(([id, label]) => `
              <button type="button" class="wc-filter-chip ${txType === id ? 'is-active' : ''}" data-analytics-tx-type="${id}">${label}</button>
            `).join('')}
          </div>
          <div class="segmented" role="tablist" style="width:100%;margin:8px 0;">
            <button type="button" class="seg-btn ${listMode === 'current' ? 'is-active' : ''}" data-analytics-list="current" style="font-size:12.5px;font-weight:600;">Saat Ini (${currentRows.length})</button>
            <button type="button" class="seg-btn ${listMode === 'comparison' ? 'is-active' : ''}" data-analytics-list="comparison" style="font-size:12.5px;font-weight:600;">Perbandingan (${comparisonRows.length})</button>
          </div>
          ${listRows.length === 0
            ? '<p class="tx-meta" style="text-align:center;padding:18px 0;">Tidak ada transaksi pada periode & filter ini.</p>'
            : (() => {
                const maps = createDomainLookupMaps(domain);
                return `<div class="tx-flat-list">${listRows.map((tx) => renderTransactionRow(tx, domain, maps, null, hideBalances)).join('')}</div>`;
              })()
          }
        </div>
      `;
    }
    if (w.id === 'highlights') {
      const topCat = analytics.byCategory[0];
      return `
        <div class="chart-card" aria-label="Sorotan Periode">
          <h3 class="chart-title">Sorotan Periode (Wawasan)</h3>
          <div class="inset-group">
            <div class="settings-row">
              <span class="settings-row-left">Rata-rata pengeluaran harian</span>
              <strong class="tabular-nums">${formatMoney(Math.round(analytics.avgDailySpending), currency)}</strong>
            </div>
            <div class="settings-row">
              <span class="settings-row-left">Kategori terbesar</span>
              <strong>${topCat ? `${escapeHtml(topCat.name)} (${topCat.pct}%)` : '-'}</strong>
            </div>
            <div class="settings-row">
              <span class="settings-row-left">Hari terboros</span>
              <strong class="tabular-nums">${analytics.peakDay ? `${analytics.peakDay.date} (${formatMoney(analytics.peakDay.amount, currency)})` : '-'}</strong>
            </div>
          </div>
          ${analytics.topNotes.length > 0 ? `
            <div class="settings-group-title" style="padding:10px 4px 4px;">CATATAN TERBESAR</div>
            <div class="inset-group">
              ${analytics.topNotes.map((n) => `
                <div class="settings-row">
                  <span>${escapeHtml(n.name)} (${n.count}x)</span>
                  <strong class="tabular-nums">${formatMoney(n.amount, currency)}</strong>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }
    return '';
  };

  const renderStatsEntry = (entry) => {
    if (entry.kind === 'group') {
      const layoutMode = entry.groupLayout || 'stack';
      const isCols2 = layoutMode === 'row' && entry.shape === 'wide' && entry.members.length === 2;
      const groupLayoutClass = isCols2 ? 'is-cols-2' : 'is-cols-1';
      const leadId = entry.members[0]?.id || entry.groupId;
      const selCls = entry.members.some((m) => m.id === selectedStatsWidgetId) ? 'is-stats-widget-selected' : '';
      return `
        <div class="stats-widget-block is-shape-${entry.shape} is-size-${entry.size} ${selCls}" data-stats-widget="${escapeHtml(leadId)}" data-stats-widget-group="${escapeHtml(entry.groupId)}" data-stats-widget-size="${entry.size}">
          <div class="home-widget-card home-widget-combined is-shape-${entry.shape} is-size-${entry.size}">
            <div class="home-combined-slots ${groupLayoutClass}">
              ${entry.members.map((m) => `
                <div class="home-combined-pane" data-stats-subwidget="${escapeHtml(m.id)}">
                  ${renderSingleStatsInner(m, { shape: entry.shape, size: entry.size, insideCombined: true, isNarrowCombined: isCols2 })}
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }
    const w = entry.widget;
    const shape = w.shape || 'wide';
    const sizeCls = `is-size-${w.size || 'md'}`;
    const selCls = selectedStatsWidgetId === w.id ? 'is-stats-widget-selected' : '';
    return `
      <div class="stats-widget-block is-shape-${shape} ${sizeCls} ${selCls}" data-stats-widget="${escapeHtml(w.id)}" data-stats-widget-size="${w.size || 'md'}">
        ${renderSingleStatsInner(w, { shape, size: w.size || 'md', insideCombined: false, isNarrowCombined: false })}
      </div>
    `;
  };

  const customSummaryEntries = statsEntries.filter((entry) => {
    const ids = entry.kind === 'group' ? entry.members.map((m) => m.id) : [entry.widget.id];
    return ids.some((id) => STATS_SUMMARY_WIDGET_IDS.includes(id));
  });
  const belowFoldCustomHtml = customSummaryEntries.length > 0
    ? `<div class="subpage-body stats-widgets-grid" style="padding:16px 0 0;">${customSummaryEntries.map(renderStatsEntry).join('')}</div>`
    : '';

  const chartWidget = statsWidgets.find((w) => w.id === 'chart');
  const chartWidgetSize = chartWidget?.size || 'md';

  const chartIdx = statsWidgets.findIndex((w) => w.id === 'chart');
  const kpiIdx = statsWidgets.findIndex((w) => w.id === 'kpi');
  const chartBeforeKpi = chartIdx >= 0 && kpiIdx >= 0 && chartIdx < kpiIdx;

  return `
    ${renderCardlessStatisticsPage(domain, ui, analytics, { headerHtml, belowFoldCustomHtml, chartWidgetSize, chartBeforeKpi })}

    ${modal?.kind === 'analytics-range' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Rentang Tanggal Analitik">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Batal</button>
              <h3 class="subpage-title">Pilih Periode</h3>
              <button type="button" class="btn-link-blue" data-action="reset-analytics-range">Default</button>
            </div>
            <form class="urp-modal-body" id="urp-analytics-range-form">
              <div class="ed-preset-row">
                <button type="button" class="ed-preset-btn" data-stats-range-preset="this-month">Bulan Ini</button>
                <button type="button" class="ed-preset-btn" data-stats-range-preset="prev-month">Bulan Lalu</button>
                <button type="button" class="ed-preset-btn" data-stats-range-preset="7d">7 Hari</button>
                <button type="button" class="ed-preset-btn" data-stats-range-preset="30d">30 Hari</button>
              </div>
              <div class="inset-group">
                <label class="field-row"><span class="field-label">Mulai (A)</span><input type="date" class="field-input tabular-nums" name="startISO_A" value="${escapeHtml(analytics.boundsA.startISO)}" required></label>
                <label class="field-row"><span class="field-label">Akhir (A)</span><input type="date" class="field-input tabular-nums" name="endISO_A" value="${escapeHtml(analytics.boundsA.endISO)}" required></label>
                <label class="field-row"><span class="field-label">Mulai (B)</span><input type="date" class="field-input tabular-nums" name="startISO_B" value="${escapeHtml(analytics.boundsB.startISO)}" required></label>
                <label class="field-row"><span class="field-label">Akhir (B)</span><input type="date" class="field-input tabular-nums" name="endISO_B" value="${escapeHtml(analytics.boundsB.endISO)}" required></label>
              </div>
              <button type="submit" class="btn-primary-full" style="margin-top:14px;">Terapkan Perbandingan</button>
            </form>
          </section>
        </div>
      ` : ''}

      ${modal?.kind === 'analytics-filter-cat' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Filter Kategori Analitik">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Tutup</button>
              <h3 class="subpage-title">Filter Kategori</h3>
              <div style="width:44px"></div>
            </div>
            <div class="urp-modal-body urp-modal-body--scroll">
              <div class="inset-group">
                <button type="button" class="settings-row" data-set-analytics-cat=""><span>Semua Kategori</span><span class="urp-check-slot">${!aFilter.categoryId ? icon('check', { size: 16 }) : ''}</span></button>
                ${domain.categories.filter((c) => c.type === 'spending').map((c) => `
                  <button type="button" class="settings-row" data-set-analytics-cat="${c.id}">
                    <span>${escapeHtml(c.name)}</span>
                    <span class="urp-check-slot">${aFilter.categoryId === c.id ? icon('check', { size: 16 }) : ''}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </section>
        </div>
      ` : ''}

      ${modal?.kind === 'analytics-filter-acc' ? `
        <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-settings-modal">
          <section class="urp-modal-card settings-modal-sheet" role="dialog" aria-modal="true" aria-label="Filter Akun Analitik">
            <div class="urp-modal-header">
              <button type="button" class="manual-cancel-btn" data-action="close-settings-modal">Tutup</button>
              <h3 class="subpage-title">Filter Akun</h3>
              <div style="width:44px"></div>
            </div>
            <div class="urp-modal-body urp-modal-body--scroll">
              <div class="inset-group">
                <button type="button" class="settings-row" data-set-analytics-acc="">
                  <span>Semua Akun (${domain.accounts.length})</span>
                  <span class="urp-check-slot">${!aFilter.accountId ? icon('check', { size: 16 }) : ''}</span>
                </button>
                ${domain.accounts.map((a) => {
                  const accBal = getAccountStats(domain, a.id).balance;
                  return `
                    <button type="button" class="settings-row" data-set-analytics-acc="${a.id}">
                      <span class="urp-acc-opt-info">
                        <strong>${escapeHtml(a.name)}</strong>
                        <span class="tx-meta tabular-nums">${formatMoney(accBal, currency)}</span>
                      </span>
                      <span class="urp-check-slot">${aFilter.accountId === a.id ? icon('check', { size: 16 }) : ''}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </section>
        </div>
      ` : ''}
  `;
}

export function renderCurrencyListItems(domain, currencyQuery = '') {
  const q = String(currencyQuery || '').trim().toLowerCase();
  const list = CURRENCIES.filter((c) => !q || c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
  return list.map((c) => `
    <button type="button" class="settings-row" data-select-currency="${c.code}">
      <span class="settings-row-left"><strong>${escapeHtml(c.symbol)}</strong><span>${escapeHtml(c.code)} — ${escapeHtml(c.name)}</span></span>
      <span class="settings-row-right">${domain.settings.currency === c.code ? `<span style="color:var(--accent-blue)">${icon('check', { size: 17 })}</span>` : ''}</span>
    </button>
  `).join('');
}

function renderCurrencySubpage(domain, ui) {
  return `
    ${renderSubpageHeader('Mata Uang')}
    <div class="subpage-body">
      <label class="search-box">
        ${icon('search', { size: 15 })}
        <input class="search-input" id="urp-currency-search" placeholder="Cari mata uang (IDR, USD, SGD...)" value="${escapeHtml(ui.currencyQuery || '')}">
      </label>
      <div class="inset-group" id="urp-currency-list">
        ${renderCurrencyListItems(domain, ui.currencyQuery)}
      </div>
    </div>
  `;
}

function renderCloudSyncSection(ui) {
  const cloud = ui.cloudSync || {
    status: 'signedOut',
    clientId: '',
    identity: null,
    syncEnabled: false,
    attachmentSyncEnabled: false,
    hasValidDriveToken: false,
    tokenExpiresAtISO: null,
    lastError: null
  };
  const pwa = ui.pwa || {
    isOnline: true,
    isStandalone: false,
    storagePersisted: false,
    usageBytes: 0,
    quotaBytes: 0
  };
  const vaultState = ui.vaultLockState || 'uninitialized';
  const stats = ui.syncStats || { pendingOutboxCount: 0, unresolvedConflictCount: 0 };
  const conflicts = ui.syncConflicts || [];
  const health = deriveSyncHealthSummary({
    cloudSync: cloud,
    vaultLockState: vaultState,
    syncStats: stats,
    pwa,
    lastSyncOutcome: ui.lastSyncOutcome || 'idle'
  });

  const isSignedIn = Boolean(cloud.identity);
  const needsReauth = isSignedIn && cloud.syncEnabled && cloud.status === 'reauthenticationRequired';
  const isSyncing = cloud.status === 'syncing' || cloud.driveSessionState === 'recovering';
  const canTriggerSync = Boolean(
    pwa.isOnline !== false &&
    isSignedIn &&
    !isSyncing
  );

  const accountStatusLabel = !isSignedIn
    ? 'Belum terhubung'
    : needsReauth
      ? 'Perlu login ulang'
      : 'Terhubung';

  const pairingSession = ui.devicePairingSession || null;
  const incomingRequests = Array.isArray(ui.incomingPairingRequests) ? ui.incomingPairingRequests : [];

  return `
      <div class="settings-group-title">AKUN GOOGLE</div>
      <div class="inset-group">
        ${isSignedIn ? `
          <div class="settings-row">
            <span class="settings-row-left" style="flex-direction:column;align-items:flex-start;gap:2px;">
              <strong>${escapeHtml(cloud.identity.email || cloud.identity.name || 'Akun Google')}</strong>
              <span class="field-hint">${escapeHtml(accountStatusLabel)}</span>
            </span>
            <span class="settings-row-right" style="gap:8px;">
              ${needsReauth ? `<button type="button" class="btn-chip-sm ${ui.googleSigningIn ? 'is-loading' : ''}" style="background:var(--accent-blue);color:#fff;" data-action="google-signin" ${ui.googleSigningIn ? 'disabled' : ''}>Login kembali dengan Google</button>` : ''}
              <button type="button" class="btn-chip-sm" data-action="google-signout">Keluar</button>
            </span>
          </div>
        ` : `
          <div class="settings-row" style="flex-wrap:wrap;gap:10px;">
            <span class="settings-row-left" style="flex-direction:column;align-items:flex-start;gap:2px;">
              <strong>Masuk untuk sinkronisasi otomatis</strong>
              <span class="field-hint">Data keuangan Anda akan tersinkron otomatis di semua perangkat.</span>
            </span>
            <span class="settings-row-right">
              <button type="button" class="btn-chip-sm ${ui.googleSigningIn ? 'is-loading' : ''}" style="background:var(--accent-blue);color:#fff;padding:8px 14px;" data-action="google-signin" ${ui.googleSigningIn ? 'disabled' : ''}>${ui.googleSigningIn ? 'Menghubungkan…' : 'Login dengan Google'}</button>
            </span>
          </div>
        `}
        ${ui.accountSwitchBlocked ? `
          <div class="form-error-banner" style="display:flex;flex-direction:column;gap:8px;margin:8px 12px;">
            <span>Akun Google ini berbeda dari akun sebelumnya di perangkat ini. Simpan cadangan data terlebih dahulu sebelum mengganti akun.</span>
            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button type="button" class="btn-chip-sm" data-action="cancel-account-switch-wipe">Batal</button>
              <button type="button" class="btn-chip-sm" style="background:var(--semantic-red);color:#fff;" data-action="confirm-account-switch-wipe">Ganti Akun</button>
            </div>
          </div>
        ` : ''}
      </div>

      ${isSignedIn ? `
        <div class="settings-group-title">SINKRONISASI</div>
        <div class="inset-group">
          <div class="settings-row">
            <span class="settings-row-left">${icon('globe', { size: 18 })}<span>Status</span></span>
            <span class="settings-row-right">
              <span class="sync-health-badge is-${health.tone}">${escapeHtml(health.shortBadge)}</span>
            </span>
          </div>
          <div class="settings-row" style="gap:10px;align-items:center;">
            <span class="subpage-desc" style="flex:1;">${escapeHtml(health.headline)}</span>
            <button type="button" class="btn-chip-sm ${isSyncing ? 'is-loading' : ui.lastSyncOutcome === 'synced' && cloud.hasValidDriveToken && vaultState === 'unlocked' ? 'is-success-pill' : ''}" data-action="unified-sync" ${canTriggerSync ? '' : 'disabled'}>${isSyncing ? 'Menyinkronkan…' : 'Sync'}</button>
          </div>
        </div>
      ` : ''}

      ${pairingSession ? `
        <div class="settings-group-title">HUBUNGKAN PERANGKAT INI</div>
        <div class="inset-group">
          <div class="settings-row" style="flex-direction:column;align-items:flex-start;gap:10px;padding:14px;">
            <strong>Setujui dari perangkat Anda yang lain</strong>
            <span class="subpage-desc">Buka uRP di perangkat Anda yang sudah masuk ke akun ini, lalu masukkan kode verifikasi berikut:</span>
            <div class="tabular-nums" style="font-size:28px;font-weight:700;letter-spacing:4px;padding:10px 16px;border-radius:12px;background:var(--bg-surface-elevated);align-self:stretch;text-align:center;" data-pairing-code>${escapeHtml(pairingSession.formattedCode)}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;width:100%;gap:8px;">
              <span class="field-hint">Menunggu persetujuan otomatis…</span>
              <button type="button" class="btn-chip-sm" data-action="cancel-device-pairing">Batal</button>
            </div>
          </div>
        </div>
      ` : ''}

      ${incomingRequests.length > 0 ? `
        <div class="settings-group-title">PERMINTAAN PERANGKAT BARU</div>
        <div class="inset-group">
          ${incomingRequests.map((req) => `
            <form class="settings-row" data-approve-pairing-form="${escapeHtml(req.requestId)}" style="flex-direction:column;align-items:flex-start;gap:8px;padding:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;width:100%;gap:8px;">
                <strong>${escapeHtml(req.deviceLabel || 'Perangkat Baru')} ingin terhubung</strong>
                <button type="button" class="btn-chip-sm" data-dismiss-pairing-req="${escapeHtml(req.requestId)}">Tutup</button>
              </div>
              <span class="field-hint">Masukkan 6 digit kode yang tampil di layar perangkat baru tersebut.</span>
              <div style="display:flex;gap:8px;width:100%;align-items:center;">
                <input class="field-input tabular-nums" type="text" inputmode="numeric" maxlength="7" name="code6" placeholder="000 000" required style="flex:1;letter-spacing:2px;">
                <button type="submit" class="btn-chip-sm" style="background:var(--accent-blue);color:#fff;">Setujui</button>
              </div>
            </form>
          `).join('')}
        </div>
      ` : ''}

      ${conflicts.length > 0 ? `
        <div class="settings-group-title">PERUBAHAN PERLU DIPERIKSA</div>
        <div class="inset-group">
          ${conflicts.map((c) => `
            <div class="settings-row" style="flex-direction:column;align-items:flex-start;gap:8px;">
              <strong>${escapeHtml(c.summary || 'Perbedaan data transaksi')}</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn-chip-sm" data-resolve-conflict="${escapeHtml(c.id)}" data-conflict-choice="keepActive">Pakai Versi Ini</button>
                <button type="button" class="btn-chip-sm" data-resolve-conflict="${escapeHtml(c.id)}" data-conflict-choice="keepPreserved">Pakai Versi Lain</button>
                <button type="button" class="btn-chip-sm" data-resolve-conflict="${escapeHtml(c.id)}" data-conflict-choice="keepBoth">Simpan Keduanya</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
  `;
}

function renderSyncSecuritySubpage(ui) {
  const status = ui.backupStatus;
  return `
    ${renderSubpageHeader('Akun & Sinkronisasi')}
    <div class="subpage-body">
      ${status ? `<div class="${status.ok ? 'success-banner' : 'form-error-banner'}">${escapeHtml(status.message)}</div>` : ''}
      ${renderCloudSyncSection(ui)}
    </div>
  `;
}

function renderBackupSubpage(domain, ui, receipts = []) {
  const status = ui.backupStatus;
  const totalBytes = receipts.reduce((s, r) => s + (Number(r.sizeBytes) || 0), 0);
  return `
    ${renderSubpageHeader('Data & Cadangan')}
    <div class="subpage-body">
      ${status ? `<div class="${status.ok ? 'success-banner' : 'form-error-banner'}">${escapeHtml(status.message)}</div>` : ''}

      <button type="button" class="data-mgmt-card data-mgmt-card--stacked" data-action="export-backup">
        <span class="data-mgmt-desc">Ekspor seluruh data transaksi, anggaran, akun, pengaturan, dan foto struk ke satu file cadangan JSON lokal.</span>
        <span class="data-mgmt-action-row">${icon('upload', { size: 18 })} <strong>Export All Data</strong></span>
      </button>

      <button type="button" class="data-mgmt-card data-mgmt-card--stacked" data-action="import-backup">
        <span class="data-mgmt-desc">Pulihkan data Anda dari file backup JSON uRP v1 sebelumnya dengan rollback otomatis bila struktur tidak valid.</span>
        <span class="data-mgmt-action-row">${icon('download', { size: 18 })} <strong>Import Backup</strong></span>
      </button>

      <div class="settings-group-title">CADANGAN TERKUNCI</div>
      <div class="inset-group">
        <form id="urp-enc-export-form" class="settings-row" style="flex-wrap:wrap;gap:8px;">
          <label class="field-row" style="width:100%;margin:0;">
            <span class="field-label">Sandi Cadangan</span>
            <input class="field-input" type="password" name="passphrase" placeholder="Minimal 6 karakter" autocomplete="off" required>
          </label>
          <div style="display:flex;justify-content:flex-end;width:100%;">
            <button type="submit" class="btn-chip-sm">Ekspor Cadangan Terkunci</button>
          </div>
        </form>
        <form id="urp-enc-restore-preview-form" class="settings-row" style="flex-wrap:wrap;gap:8px;">
          <label class="field-row" style="width:100%;margin:0;">
            <span class="field-label">File Cadangan</span>
            <input class="field-input" type="file" name="encFile" accept=".enc,.json,application/json" required>
          </label>
          <label class="field-row" style="width:100%;margin:0;">
            <span class="field-label">Sandi</span>
            <input class="field-input" type="password" name="passphrase" placeholder="Sandi file cadangan" autocomplete="off" required>
          </label>
          <div style="display:flex;justify-content:flex-end;width:100%;">
            <button type="submit" class="btn-chip-sm">Pratinjau Pemulihan</button>
          </div>
        </form>
      </div>
      ${ui.encRestorePreview ? `
        <div class="inset-group" style="margin-top:8px;padding:12px;" data-enc-restore-preview>
          <div style="font-weight:700;margin-bottom:6px;">Pratinjau Pemulihan</div>
          <div class="field-hint">Tanggal Ekspor: ${escapeHtml(ui.encRestorePreview.exportedAt || '-')}</div>
          <div class="field-hint tabular-nums">${ui.encRestorePreview.transactionCount} transaksi · ${ui.encRestorePreview.accountCount} akun · ${ui.encRestorePreview.categoryCount} kategori · ${ui.encRestorePreview.receiptCount} struk</div>
          ${ui.encRestorePreview.omittedReceiptCount > 0 ? `<div class="field-hint" style="color:var(--semantic-red);">${ui.encRestorePreview.omittedReceiptCount} struk besar tidak disertakan pada ekspor ini.</div>` : ''}
          <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;">
            <button type="button" class="btn-chip-sm" data-action="cancel-enc-restore">Batal</button>
            <button type="button" class="btn-chip-sm" style="background:var(--accent-blue);color:#fff;" data-action="confirm-enc-restore">Konfirmasi Pulihkan</button>
          </div>
        </div>
      ` : ''}

      <div class="settings-group-title">PENYIMPANAN &amp; SINKRONISASI</div>
      <div class="inset-group">
        <button type="button" class="settings-row" data-setting="manage-receipts">
          <span class="settings-row-left">${icon('doc', { size: 18 })}<span>Atur Struk</span></span>
          <span class="settings-row-right tabular-nums"><span>${receipts.length} file · ${formatBytes(totalBytes)}</span>${icon('chevronRight', { size: 15 })}</span>
        </button>
        <button type="button" class="settings-row" data-setting="sync-security">
          <span class="settings-row-left">${icon('user', { size: 18 })}<span>Akun &amp; Sinkronisasi</span></span>
          <span class="settings-row-right">${icon('chevronRight', { size: 15 })}</span>
        </button>
      </div>

      <div class="settings-group-title">PEMELIHARAAN LOKAL</div>
      <div class="inset-group">
        <button type="button" class="settings-row" data-action="migrate-legacy">
          <span class="settings-row-left">${icon('repeat', { size: 18 })}<span>Impor dari Data Legacy Lokal</span></span>
          <span class="settings-row-right">${icon('chevronRight', { size: 15 })}</span>
        </button>
        <button type="button" class="settings-row" data-action="ask-reset-all-data">
          <span class="settings-row-left" style="color:var(--semantic-red);">${icon('trash', { size: 18 })}<span>Hapus Semua Data Lokal</span></span>
        </button>
      </div>
      ${ui.confirmResetData ? `
        <div class="form-error-banner" style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <span>Yakin hapus seluruh data lokal &amp; struk?</span>
          <span style="display:inline-flex;gap:8px;flex-shrink:0;">
            <button type="button" class="btn-chip-sm" data-action="cancel-reset-all-data">Batal</button>
            <button type="button" class="btn-chip-sm" style="background:var(--semantic-red);color:#fff;" data-action="confirm-reset-all-data">Hapus</button>
          </span>
        </div>
      ` : ''}
      <div class="subpage-note">Device ID lokal: <code class="tabular-nums">${escapeHtml(domain.deviceId)}</code></div>
    </div>
  `;
}

function renderReceiptsSubpage(domain, receipts, ui = {}) {
  const totalBytes = receipts.reduce((s, r) => s + (Number(r.sizeBytes) || 0), 0);
  const txByReceipt = new Map();
  for (const tx of domain.transactions) {
    for (const rid of tx.receiptIds || []) txByReceipt.set(rid, tx);
  }
  const selectMode = Boolean(ui.receiptSelectMode);
  const selectedIds = new Set(ui.selectedReceiptIds || []);
  const detailItem = ui.detailReceiptId ? receipts.find((r) => r.id === ui.detailReceiptId) : null;

  const rightControl = receipts.length === 0
    ? ''
    : selectMode
      ? `<button type="button" class="subpage-action-blue" data-action="toggle-receipt-select">Batal</button>`
      : `<button type="button" class="subpage-action-blue" data-action="toggle-receipt-select">Pilih</button>`;

  return `
    ${renderSubpageHeader('Struk', rightControl)}
    <div class="subpage-body">
      <div class="inset-group">
        <div class="settings-row">
          <span>Total file tersimpan</span>
          <strong class="tabular-nums">${receipts.length} file (${formatBytes(totalBytes)})</strong>
        </div>
      </div>
      ${selectMode ? `
        <div class="swipe-tip-banner">
          <span>Pilih satu atau beberapa foto struk untuk dihapus sekaligus (${selectedIds.size} dipilih).</span>
          ${selectedIds.size > 0 ? `<button type="button" class="btn-link-danger" data-action="delete-selected-receipts">Hapus (${selectedIds.size})</button>` : ''}
        </div>
      ` : ''}
      ${receipts.length === 0 ? `
        <div class="empty-state" style="padding:36px 16px;">
          <div class="empty-icon">${icon('doc', { size: 36 })}</div>
          <h3 class="empty-title">Belum Ada Struk</h3>
          <p class="empty-subtitle">Lampirkan foto struk saat mencatat transaksi agar tersimpan aman secara lokal.</p>
        </div>
      ` : `
        <div class="receipt-grid-3col">
          ${receipts.map((r) => {
            const isSelected = selectedIds.has(r.id);
            return `
              <button type="button" class="receipt-tile ${isSelected ? 'is-selected' : ''}" data-receipt-tap="${r.id}">
                <div class="receipt-tile-thumb">
                  ${r.dataUrl ? `<img src="${r.dataUrl}" alt="${escapeHtml(r.name || r.id)}">` : `<div class="receipt-tile-fallback">${icon('doc', { size: 26 })}</div>`}
                  ${selectMode ? `<span class="receipt-check-dot ${isSelected ? 'is-checked' : ''}">${isSelected ? icon('check', { size: 12 }) : ''}</span>` : ''}
                </div>
                <span class="receipt-tile-size tabular-nums">${formatBytes(r.sizeBytes || 0)}</span>
              </button>
            `;
          }).join('')}
        </div>
      `}

      ${detailItem ? (() => {
        const linkedTx = txByReceipt.get(detailItem.id);
        return `
          <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-receipt-detail">
            <section class="urp-modal-card receipt-detail-modal" role="dialog" aria-modal="true" aria-label="Detail Struk">
              <div class="urp-modal-header">
                <div style="width:36px"></div>
                <h3 class="subpage-title">Detail Struk</h3>
                <button type="button" class="icon-btn" data-action="close-receipt-detail" aria-label="Tutup detail struk">${icon('x', { size: 18 })}</button>
              </div>
              <div class="urp-modal-body urp-modal-body--scroll" style="text-align:center;">
                ${detailItem.dataUrl ? `<img src="${detailItem.dataUrl}" alt="${escapeHtml(detailItem.name || 'Struk')}" class="receipt-detail-preview">` : ''}
                <div class="inset-group" style="margin-top:8px;text-align:left;">
                  <div class="settings-row"><span>Nama Berkas</span><strong class="tx-meta">${escapeHtml(detailItem.name || detailItem.id)}</strong></div>
                  <div class="settings-row"><span>Ukuran</span><strong class="tabular-nums">${formatBytes(detailItem.sizeBytes || 0)}</strong></div>
                  <div class="settings-row"><span>Transaksi Tertaut</span><strong class="tx-meta">${escapeHtml(linkedTx?.note || (linkedTx ? 'Transaksi' : 'Tidak tertaut'))}</strong></div>
                </div>
                <button type="button" class="btn-link-danger" style="margin-top:8px;" data-delete-receipt-blob="${detailItem.id}">Hapus Struk Ini</button>
              </div>
            </section>
          </div>
        `;
      })() : ''}
    </div>
  `;
}

const VALID_SETTING_SUBPAGES = new Set([
  'personal-info',
  'tx-settings',
  'accounts',
  'budgets',
  'spending-cats',
  'income-cats',
  'analytics',
  'currency',
  'sync-security',
  'backup',
  'manage-receipts'
]);

function renderActiveSubpage(domain, ui, receipts) {
  switch (ui.activeSettingPage) {
    case 'personal-info': return renderPersonalInfoSubpage(domain, ui);
    case 'tx-settings': return renderTxSettingsSubpage(domain);
    case 'accounts': return renderAccountsSubpage(domain, ui);
    case 'budgets': return renderBudgetsSubpage(domain, ui);
    case 'spending-cats': return renderCategoriesSubpage(domain, 'spending', ui);
    case 'income-cats': return renderCategoriesSubpage(domain, 'income', ui);
    case 'analytics': return renderAnalyticsSubpage(domain, ui);
    case 'currency': return renderCurrencySubpage(domain, ui);
    case 'sync-security': return renderSyncSecuritySubpage(ui);
    case 'backup': return renderBackupSubpage(domain, ui, receipts);
    case 'manage-receipts': return renderReceiptsSubpage(domain, receipts, ui);
    default:
      return `
        <div class="settings-detail-placeholder">
          ${icon('gear', { size: 36, strokeWidth: 1.5 })}
          <p style="margin-top:12px;font-weight:600;color:var(--text-primary);">Pilih Menu Pengaturan</p>
          <p style="margin-top:4px;font-size:13px;max-width:300px;">Kelola akun, anggaran, kategori, mata uang, statistik, sinkronisasi, dan cadangan data dari panel kiri.</p>
        </div>
      `;
  }
}

export function renderPengaturanTab(domain, ui, receipts = []) {
  const hasDetail = VALID_SETTING_SUBPAGES.has(ui.activeSettingPage);
  const displayName = resolveUserDisplayName(domain, ui);
  const initials = String(displayName).trim().charAt(0).toUpperCase() || 'U';
  const themeMode = domain.settings?.themeMode || 'dark';
  const balanceMaskStyle = resolveBalanceMaskStyle(domain);
  const cashflowModeLabel = HOME_CASHFLOW_MODES.find((m) => m.id === resolveHomeCashflowMode(domain.settings?.homeCashflowMode))?.label || 'Arus Kas';
  const treemapPalLabel = TREEMAP_DARK_PALETTES.find((p) => p.id === resolveTreemapPalette(domain.settings?.homeTreemapPalette))?.label || 'Titanium';

  const settingsQuery = String(ui.settingsSearchQuery || '');

  const profileHeroHtml = `
    <div class="settings-search-wrap">
      <span class="settings-search-icon" aria-hidden="true">${icon('search', { size: 15 })}</span>
      <input
        id="urp-settings-search"
        class="settings-search-input"
        type="search"
        autocomplete="off"
        autocorrect="off"
        spellcheck="false"
        placeholder="Cari pengaturan..."
        aria-label="Cari pengaturan"
        value="${escapeHtml(settingsQuery)}"
      />
      <button
        type="button"
        class="settings-search-clear ${settingsQuery ? 'is-visible' : ''}"
        data-action="clear-settings-search"
        aria-label="Hapus pencarian"
      >×</button>
    </div>

    <div class="inset-group settings-profile-card-wrap" data-search-terms="profil informasi pribadi nama sapaan home">
      <button class="settings-profile-card" type="button" data-setting="personal-info">
        <span class="settings-profile-avatar">${escapeHtml(initials)}</span>
        <span class="settings-profile-meta">
          <strong class="settings-profile-name">${escapeHtml(displayName)}</strong>
          <span class="settings-profile-sub">Informasi Pribadi &amp; Sapaan Home</span>
        </span>
        <span class="settings-row-right">${icon('chevronRight', { size: 15 })}</span>
      </button>
    </div>

    <svg class="lg-svg-defs" width="0" height="0" aria-hidden="true" style="position:absolute;width:0;height:0;pointer-events:none">
      <defs>
        <filter id="urp-lg-lens" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">
          <feImage id="urp-lg-map" result="lensMap" preserveAspectRatio="none" x="0" y="0" width="100%" height="100%" href=""/>
          <feDisplacementMap in="SourceGraphic" in2="lensMap" scale="6.2" xChannelSelector="R" yChannelSelector="G" result="dispR"/>
          <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="chanR"/>
          <feDisplacementMap in="SourceGraphic" in2="lensMap" scale="5.0" xChannelSelector="R" yChannelSelector="G" result="dispG"/>
          <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="chanG"/>
          <feDisplacementMap in="SourceGraphic" in2="lensMap" scale="3.8" xChannelSelector="R" yChannelSelector="G" result="dispB"/>
          <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="chanB"/>
          <feBlend in="chanR" in2="chanG" mode="screen" result="rg"/>
          <feBlend in="rg" in2="chanB" mode="screen"/>
        </filter>
      </defs>
    </svg>

    <div class="settings-group-block" data-settings-group-block="1">
      <div class="settings-group-title">TAMPILAN</div>
      <div class="inset-group settings-group--controls">
        <div class="settings-row settings-row--static" data-search-terms="tema warna dark white cream sistem mode gelap terang">
          <span class="settings-row-left">
            <span class="settings-badge-icon" style="--icon-tint:#0a84ff">${icon('sparkles', { size: 16 })}</span>
            <span>Tema Warna</span>
          </span>
          <span class="settings-theme-seg" role="radiogroup" aria-label="Tema Warna" data-lg-seg-key="theme-mode">
            <span class="lg-seg-thumb" aria-hidden="true"></span>
            <button type="button" class="theme-seg-btn ${themeMode === 'dark' ? 'is-active' : ''}" data-set-theme-mode="dark" aria-pressed="${themeMode === 'dark'}">Dark</button>
            <button type="button" class="theme-seg-btn ${themeMode === 'light' ? 'is-active' : ''}" data-set-theme-mode="light" aria-pressed="${themeMode === 'light'}">White</button>
            <button type="button" class="theme-seg-btn ${themeMode === 'cream' ? 'is-active' : ''}" data-set-theme-mode="cream" aria-pressed="${themeMode === 'cream'}">Cream</button>
            <button type="button" class="theme-seg-btn ${themeMode === 'system' ? 'is-active' : ''}" data-set-theme-mode="system" aria-pressed="${themeMode === 'system'}">Sistem</button>
          </span>
        </div>
        <div class="settings-row settings-row--static" data-search-terms="sensor nominal blur titik privasi sembunyikan saldo">
          <span class="settings-row-left">
            <span class="settings-badge-icon" style="--icon-tint:#8e8e93">${icon('eyeOff', { size: 16 })}</span>
            <span>Sensor Nominal</span>
          </span>
          <span class="settings-theme-seg" role="radiogroup" aria-label="Sensor Nominal" data-lg-seg-key="balance-mask">
            <span class="lg-seg-thumb" aria-hidden="true"></span>
            <button type="button" class="theme-seg-btn ${balanceMaskStyle === 'blur' ? 'is-active' : ''}" data-set-balance-mask="blur" aria-pressed="${balanceMaskStyle === 'blur'}">Blur</button>
            <button type="button" class="theme-seg-btn ${balanceMaskStyle === 'dots' ? 'is-active' : ''}" data-set-balance-mask="dots" aria-pressed="${balanceMaskStyle === 'dots'}">Titik</button>
          </span>
        </div>
        <button class="settings-row" type="button" data-action="open-widget-config" data-search-terms="widget home arus kas pemasukan pengeluaran tabungan treemap titanium warna">
          <span class="settings-row-left">
            <span class="settings-badge-icon" style="--icon-tint:#3a3a3c">${icon('chartBar', { size: 16 })}</span>
            <span>Widget Home</span>
          </span>
          <span class="settings-row-right">
            <span class="settings-row-val">${escapeHtml(cashflowModeLabel)} · ${escapeHtml(treemapPalLabel)}</span>
            ${icon('chevronRight', { size: 15 })}
          </span>
        </button>
      </div>
    </div>
  `;

  const groupsHtml = SETTINGS_GROUPS.map((g) => `
    <div class="settings-group-block" data-settings-group-block="1">
      <div class="settings-group-title">${g.title}</div>
      <div class="inset-group">
        ${g.items.map((item) => {
          const val = getSettingValueLabel(domain, item, receipts, ui);
          const isActive = ui.activeSettingPage === item.id;
          return `
            <button class="settings-row ${isActive ? 'is-selected' : ''}" type="button" data-setting="${item.id}" data-search-terms="${escapeHtml(item.keywords || '')}" ${item.static ? 'disabled' : ''}>
              <span class="settings-row-left">
                <span class="settings-badge-icon" style="--icon-tint:${item.color}">${icon(item.icon, { size: 16 })}</span>
                <span>${item.label}</span>
                ${item.provisional ? '<span class="badge-provisional">PROVISIONAL</span>' : ''}
              </span>
              <span class="settings-row-right">
                ${val ? `<span class="tabular-nums">${escapeHtml(val)}</span>` : ''}
                ${item.static ? '' : icon('chevronRight', { size: 15 })}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');

  const updateStatusMap = {
    checking: 'Memeriksa…',
    ready: 'Siap diterapkan',
    latest: `${APP_VERSION} · Terbaru`,
    offline: `${APP_VERSION} · Offline`
  };
  const updateStatusLabel = updateStatusMap[ui.appUpdateStatus] || `${APP_VERSION} · Cek Update`;

  const appUpdateHtml = `
    <div class="settings-group-block" data-settings-group-block="1">
      <div class="settings-group-title">APLIKASI</div>
      <div class="inset-group">
        <button class="settings-row" type="button" data-action="check-app-update" data-search-terms="pembaruan aplikasi update versi ota sidestore v63" ${ui.appUpdateStatus === 'checking' ? 'disabled' : ''}>
          <span class="settings-row-left">
            <span class="settings-badge-icon" style="--icon-tint:#30d158">${icon('refresh', { size: 16 })}</span>
            <span>Pembaruan Aplikasi</span>
          </span>
          <span class="settings-row-right">
            <span class="settings-row-val tabular-nums">${escapeHtml(updateStatusLabel)}</span>
            ${icon('chevronRight', { size: 15 })}
          </span>
        </button>
      </div>
    </div>
    <div class="settings-search-empty" hidden>Tidak ada pengaturan yang cocok</div>
  `;

  const isStatisticsNav = ui.activeNav === 'statistics';

  return `
    <div class="large-title-wrap ${hasDetail ? 'hide-on-mobile-detail' : ''}" data-motion-stagger="0">
      <h1 class="large-title">Pengaturan</h1>
    </div>
    <div class="settings-master-detail ${hasDetail ? 'has-active-detail' : ''} ${isStatisticsNav ? 'settings-master-detail--statistics' : ''}">
      <div class="settings-shell" data-motion-stagger="1">${profileHeroHtml}${groupsHtml}${appUpdateHtml}</div>
      <div class="settings-detail-pane" ${isStatisticsNav ? '' : 'data-motion-stagger="1"'}>${renderActiveSubpage(domain, ui, receipts)}</div>
    </div>
  `;
}
