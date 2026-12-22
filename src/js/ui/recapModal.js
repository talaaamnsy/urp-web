// Streak Sheet, Duolingo-Style Streak Celebration & Spotify/Receiptify Monthly Recap Modal
import { icon } from './icons.js';
import { escapeHtml } from './transactionsView.js';
import {
  MASCOT_EVENT_THEMES,
  MASCOT_FX,
  MASCOT_HATS,
  MASCOT_MOODS,
  renderCoinMascotSvg,
  resolveContextualCoinMood,
  resolveMascotConfig,
  resolveMascotTheme
} from './mascot.js';
import { buildMonthlyRecapReceipt, computeLoggingStreak } from '../core/recapAndStreak.js';
import { formatMoney, resolveBalanceMaskStyle, getPrivacyDisplay } from '../core/currencies.js';
import { toISODate } from '../core/dateCycle.js';

export function renderStreakBadgeHtml(domain, ui = {}) {
  const streak = computeLoggingStreak(domain, toISODate(new Date()));
  const active = streak.currentStreak > 0;
  const cfg = resolveMascotConfig(domain);
  const { mood } = resolveContextualCoinMood(domain, ui, { streak });
  return `
    <button
      type="button"
      class="home-streak-pill ${active ? 'is-active' : 'is-dormant'} ${streak.loggedToday ? 'is-today-done' : ''}"
      data-action="open-streak-sheet"
      aria-label="Streak catat ${streak.currentStreak} hari"
      title="Streak & Rekap"
    >
      <span class="home-streak-mascot" aria-hidden="true">
        ${renderCoinMascotSvg({ mood, size: 22, eventTheme: cfg.eventTheme, hat: cfg.hat, fx: 'none' })}
      </span>
      <span class="home-streak-num tabular-nums">${streak.currentStreak}</span>
    </button>
  `;
}

export function renderStreakSheetModal(domain, ui = {}) {
  if (!ui.streakSheetOpen) return '';
  const streak = computeLoggingStreak(domain, toISODate(new Date()));
  const cfg = resolveMascotConfig(domain);
  const { mood, reason } = resolveContextualCoinMood(domain, ui, { streak });
  const themes = Object.values(MASCOT_EVENT_THEMES);

  return `
    <div class="sheet-backdrop sheet-backdrop--centered" data-action="close-streak-sheet">
      <section class="urp-modal-card urp-streak-sheet" role="dialog" aria-modal="true" aria-label="Streak Catat Harian">
        <div class="urp-modal-header">
          <button type="button" class="manual-cancel-btn" data-action="close-streak-sheet">Tutup</button>
          <h3 class="subpage-title">Streak &amp; Maskot</h3>
          <button type="button" class="btn-link-blue" data-action="open-monthly-receipt">Struk</button>
        </div>

        <div class="urp-streak-sheet-body">
          <button type="button" class="urp-streak-hero-stage" data-action="poke-mascot" aria-label="Sentuh maskot uRP">
            <span class="urp-streak-halo ${streak.currentStreak > 0 ? 'is-lit' : ''}" aria-hidden="true"></span>
            ${renderCoinMascotSvg({ mood, size: 104, eventTheme: cfg.eventTheme, hat: cfg.hat, fx: cfg.fx, animated: true })}
          </button>
          <span class="urp-streak-reason-pill">${escapeHtml(reason)}</span>

          <div class="urp-streak-counter-row">
            <span class="urp-streak-big tabular-nums">${streak.currentStreak}</span>
            <span class="urp-streak-unit">Hari Beruntun</span>
          </div>
          <p class="urp-streak-sub">${escapeHtml(streak.milestoneLabel)} · Rekor terbaik ${streak.longestStreak} hari (${streak.activeDaysTotal} hari tercatat)</p>

          <div class="urp-streak-week-card" role="group" aria-label="Streak 7 hari terakhir">
            ${streak.weekDays.map((d) => `
              <div class="urp-streak-day ${d.done ? 'is-done' : ''} ${d.isToday ? 'is-today' : ''}">
                <span class="urp-streak-day-dot">${d.done ? icon('check', { size: 13, strokeWidth: 2.8 }) : ''}</span>
                <span class="urp-streak-day-lbl">${escapeHtml(d.label)}</span>
              </div>
            `).join('')}
          </div>

          <div class="urp-mascot-customizer" aria-label="Aksesori Maskot">
            <div class="urp-mc-row">
              <span class="urp-mc-label">Muka</span>
              <div class="urp-mc-pills">
                ${MASCOT_MOODS.map((m) => `
                  <button type="button" class="urp-mc-pill ${cfg.mood === m.id ? 'is-active' : ''}" data-mascot-cfg-key="mood" data-mascot-cfg-val="${m.id}">${escapeHtml(m.label)}</button>
                `).join('')}
              </div>
            </div>
            <div class="urp-mc-row">
              <span class="urp-mc-label">Topi</span>
              <div class="urp-mc-pills">
                ${MASCOT_HATS.map((h) => `
                  <button type="button" class="urp-mc-pill ${cfg.hat === h.id ? 'is-active' : ''}" data-mascot-cfg-key="hat" data-mascot-cfg-val="${h.id}">${escapeHtml(h.label)}</button>
                `).join('')}
              </div>
            </div>
            <div class="urp-mc-row">
              <span class="urp-mc-label">Efek</span>
              <div class="urp-mc-pills">
                ${MASCOT_FX.map((f) => `
                  <button type="button" class="urp-mc-pill ${cfg.fx === f.id ? 'is-active' : ''}" data-mascot-cfg-key="fx" data-mascot-cfg-val="${f.id}">${escapeHtml(f.label)}</button>
                `).join('')}
              </div>
            </div>
            <div class="urp-mc-row">
              <span class="urp-mc-label">Warna</span>
              <div class="urp-mc-pills">
                ${themes.map((th) => `
                  <button type="button" class="urp-mc-pill ${cfg.eventTheme === th.id ? 'is-active' : ''}" data-mascot-cfg-key="eventTheme" data-mascot-cfg-val="${th.id}">${escapeHtml(th.label)}</button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="urp-streak-sheet-actions">
            <button type="button" class="urp-streak-btn-primary" data-action="open-monthly-receipt">
              ${icon('doc', { size: 16 })}
              <span>Buka Struk Bulanan</span>
            </button>
            <button type="button" class="urp-streak-btn-secondary" data-action="preview-streak-celebration">
              ${icon('sparkles', { size: 15 })}
              <span>Putar Animasi Streak</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  `;
}

export function renderStreakCelebrationModal(celebration, domain = null) {
  if (!celebration?.triggered) return '';
  const streakCount = celebration.streakCount || 1;
  const cfg = resolveMascotConfig(domain);
  const weekDays = Array.isArray(celebration.after?.weekDays) ? celebration.after.weekDays : [];
  const celebMood = celebration.txType === 'income' ? 'payday' : 'celebrate';

  const headline = celebration.txType === 'income'
    ? 'Pemasukan Masuk!'
    : celebration.isNewRecord
      ? 'Rekor Streak Baru!'
      : streakCount <= 1
        ? 'Streak Dimulai!'
        : `${streakCount} Hari Menyala!`;

  return `
    <div class="urp-celeb-backdrop" data-action="close-streak-celebration" role="dialog" aria-modal="true" aria-label="Perayaan Streak">
      <div class="urp-celeb-card" data-celeb-card>
        <div class="urp-celeb-confetti" aria-hidden="true">
          <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
        </div>

        <div class="urp-celeb-mascot-stage">
          <div class="urp-celeb-ring" aria-hidden="true"></div>
          <div class="urp-celeb-mascot-bounce">
            ${renderCoinMascotSvg({ mood: celebMood, size: 122, eventTheme: cfg.eventTheme, hat: cfg.hat, fx: cfg.fx === 'none' ? 'confetti' : cfg.fx, animated: true })}
          </div>
        </div>

        <div class="urp-celeb-count-pill tabular-nums">
          <span class="urp-celeb-count-num">${streakCount}</span>
          <span>HARI</span>
        </div>

        <h2 class="urp-celeb-title">${escapeHtml(headline)}</h2>
        <p class="urp-celeb-desc">Transaksi hari ini tercatat. Jaga konsistensi dompetmu biar streak gak putus.</p>

        ${weekDays.length ? `
          <div class="urp-celeb-week" role="group" aria-label="Minggu ini">
            ${weekDays.map((d) => `
              <div class="urp-streak-day ${d.done ? 'is-done' : ''} ${d.isToday ? 'is-today is-just-lit' : ''}">
                <span class="urp-streak-day-dot">${d.done ? icon('check', { size: 13, strokeWidth: 2.8 }) : ''}</span>
                <span class="urp-streak-day-lbl">${escapeHtml(d.label)}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="urp-celeb-actions">
          <button type="button" class="urp-celeb-cta" data-action="close-streak-celebration">Mantap</button>
          <button type="button" class="urp-celeb-link" data-action="open-monthly-receipt-from-celeb">Lihat Struk Bulanan</button>
        </div>
      </div>
    </div>
  `;
}

export function renderMonthlyReceiptModal(domain, ui = {}) {
  if (!ui.monthlyReceiptModal) return '';
  const year = Number.isFinite(ui.monthlyReceiptModal.year) ? ui.monthlyReceiptModal.year : ui.year;
  const monthIndex = Number.isFinite(ui.monthlyReceiptModal.month) ? ui.monthlyReceiptModal.month : ui.month;
  const recap = buildMonthlyRecapReceipt(domain, {
    year,
    monthIndex,
    hideBalances: Boolean(ui.hideBalances)
  });

  const currency = recap.currency;
  const maskStyle = resolveBalanceMaskStyle(domain);
  const fmtMoneyMasked = (amt) => getPrivacyDisplay(formatMoney(amt, currency), ui.hideBalances, maskStyle).text;
  const cfg = resolveMascotConfig(domain);

  let barcodeX = 4;
  const barcodeRects = recap.barcodeBars.map((w) => {
    const pxW = w * 2.1;
    const x = barcodeX;
    barcodeX += pxW + 2.2;
    return `<rect x="${x.toFixed(1)}" y="0" width="${pxW.toFixed(1)}" height="32" fill="#171717"/>`;
  }).join('');
  const barcodeSvgWidth = Math.ceil(barcodeX + 2);

  const receiptMood = recap.totalCount === 0
    ? 'sleepy'
    : recap.netTotal < 0
      ? 'worried'
      : (recap.savingsRatePct !== null && recap.savingsRatePct >= 30)
        ? 'payday'
        : 'happy';

  return `
    <div class="sheet-backdrop sheet-backdrop--centered urp-recap-backdrop" data-action="close-monthly-receipt">
      <div class="urp-recap-shell" role="dialog" aria-modal="true" aria-label="Struk Rekap Bulanan">
        <div class="urp-printer-slot" aria-hidden="true"><span></span></div>
        <div class="urp-recap-scroll">
          <article class="urp-receipt-paper is-printing" data-monthly-receipt-paper>
            <div class="urp-receipt-edge is-top" aria-hidden="true"></div>

            <div class="urp-receipt-head">
              <div class="urp-receipt-stamp">
                ${renderCoinMascotSvg({ mood: receiptMood, size: 48, eventTheme: cfg.eventTheme, hat: cfg.hat, fx: 'none' })}
              </div>
              <div class="urp-receipt-brand">uRP · REKAP BULANAN</div>
              <div class="urp-receipt-period">${escapeHtml(recap.periodLabel)}</div>
              <div class="urp-receipt-meta tabular-nums">
                <span>${escapeHtml(recap.serialCode)}</span>
                <span>•</span>
                <span>${escapeHtml(recap.ownerName.toUpperCase())}</span>
              </div>
            </div>

            <div class="urp-receipt-rule" aria-hidden="true"></div>

            <div class="urp-receipt-persona">
              <span class="urp-receipt-persona-tag">${escapeHtml(recap.persona.tag)}</span>
              <strong class="urp-receipt-persona-title">${escapeHtml(recap.persona.title)}</strong>
              <span class="urp-receipt-persona-sub">${escapeHtml(recap.persona.subtitle)}</span>
            </div>

            <div class="urp-receipt-rule" aria-hidden="true"></div>

            <div class="urp-receipt-sec-head tabular-nums">
              <span>QTY &nbsp;KATEGORI</span>
              <span>JUMLAH</span>
            </div>

            ${recap.topCategories.length === 0 ? `
              <div class="urp-receipt-empty">Belum ada pengeluaran pada bulan ini.</div>
            ` : `
              <ul class="urp-receipt-items">
                ${recap.topCategories.map((cat) => `
                  <li class="urp-receipt-item tabular-nums">
                    <span class="urp-receipt-item-qty">${String(cat.count).padStart(2, '0')}x</span>
                    <span class="urp-receipt-item-name">${escapeHtml(cat.name)}</span>
                    <span class="urp-receipt-item-pct">${cat.pct}%</span>
                    <span class="urp-receipt-item-amt">${escapeHtml(fmtMoneyMasked(cat.amount))}</span>
                  </li>
                `).join('')}
              </ul>
            `}

            ${recap.topMerchants.length > 0 ? `
              <div class="urp-receipt-rule is-light" aria-hidden="true"></div>
              <div class="urp-receipt-sec-head">
                <span>SOROTAN CATATAN</span>
                <span>FREK</span>
              </div>
              <ul class="urp-receipt-items is-compact">
                ${recap.topMerchants.map((m) => `
                  <li class="urp-receipt-item tabular-nums">
                    <span class="urp-receipt-item-name">${escapeHtml(m.name)}</span>
                    <span class="urp-receipt-item-pct">${m.count}x</span>
                    <span class="urp-receipt-item-amt">${escapeHtml(fmtMoneyMasked(m.amount))}</span>
                  </li>
                `).join('')}
              </ul>
            ` : ''}

            <div class="urp-receipt-rule" aria-hidden="true"></div>

            <div class="urp-receipt-totals tabular-nums">
              <div class="urp-receipt-total-row is-hero">
                <span>TOTAL KELUAR (${recap.spendingCount})</span>
                <strong>${escapeHtml(recap.formatted.spending)}</strong>
              </div>
              <div class="urp-receipt-total-row">
                <span>TOTAL MASUK (${recap.incomeCount})</span>
                <span>${escapeHtml(recap.formatted.income)}</span>
              </div>
              <div class="urp-receipt-total-row">
                <span>SELISIH BERSIH</span>
                <span>${escapeHtml(recap.formatted.net)}</span>
              </div>
              ${recap.savingsRatePct !== null ? `
                <div class="urp-receipt-total-row">
                  <span>RASIO SIMPANAN</span>
                  <span>${String(recap.savingsRatePct).replace('.', ',')}%</span>
                </div>
              ` : ''}
              <div class="urp-receipt-total-row">
                <span>RATA-RATA / HARI AKTIF</span>
                <span>${escapeHtml(recap.formatted.avgDaily)}</span>
              </div>
              ${recap.peakDay ? `
                <div class="urp-receipt-total-row">
                  <span>HARI TERTINGGI (${escapeHtml(recap.peakDay.shortDate)})</span>
                  <span>${escapeHtml(fmtMoneyMasked(recap.peakDay.amount))}</span>
                </div>
              ` : ''}
            </div>

            <div class="urp-receipt-rule" aria-hidden="true"></div>

            <div class="urp-receipt-barcode-wrap">
              <div class="urp-receipt-ink-stamp" aria-hidden="true">TERCATAT</div>
              <svg class="urp-receipt-barcode" viewBox="0 0 ${barcodeSvgWidth} 32" width="180" height="32" aria-hidden="true">
                ${barcodeRects}
              </svg>
              <div class="urp-receipt-footer-code tabular-nums">${escapeHtml(recap.serialCode)} · ${recap.totalCount} TRX</div>
              <div class="urp-receipt-thanks">TERIMA KASIH · TETAP SADAR RUPIAH</div>
            </div>

            <div class="urp-receipt-edge is-bottom" aria-hidden="true"></div>
          </article>
        </div>

        <div class="urp-recap-toolbar">
          <button type="button" class="urp-recap-tool-btn" data-action="close-monthly-receipt" aria-label="Tutup Struk">Tutup</button>
          <div class="urp-recap-month-nav">
            <button type="button" class="urp-recap-step-btn" data-receipt-recap-shift="-1" aria-label="Bulan sebelumnya">‹</button>
            <span class="tabular-nums">${escapeHtml(recap.periodShort)}</span>
            <button type="button" class="urp-recap-step-btn" data-receipt-recap-shift="1" aria-label="Bulan berikutnya">›</button>
          </div>
          <button type="button" class="urp-recap-tool-btn is-primary" data-action="download-monthly-receipt">Simpan PNG</button>
        </div>
      </div>
    </div>
  `;
}

function drawFlatMascotOnCanvas(ctx, cx, cy, size, theme, hat = 'none', mood = 'happy') {
  const s = size / 128;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2 + (hat && hat !== 'none' ? 5 * s : 0));
  ctx.scale(s, s);

  // Peeking slate-navy blue card behind sleeve
  ctx.beginPath();
  ctx.roundRect(27, 21.5, 74, 28, 8);
  ctx.fillStyle = theme.cardTop || '#354C70';
  ctx.fill();
  ctx.strokeStyle = theme.cardHighlight || '#7A97C4';
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Ivory satin rounded square card-sleeve body with top thumb-notch
  ctx.beginPath();
  ctx.moveTo(38, 29);
  ctx.lineTo(46, 29);
  ctx.bezierCurveTo(49, 29, 50.2, 30.2, 51.8, 33.1);
  ctx.lineTo(53.2, 35.4);
  ctx.bezierCurveTo(54.2, 37, 55.5, 37.6, 57.6, 37.6);
  ctx.lineTo(70.4, 37.6);
  ctx.bezierCurveTo(72.5, 37.6, 73.8, 37, 74.8, 35.4);
  ctx.lineTo(76.2, 33.1);
  ctx.bezierCurveTo(77.8, 30.2, 79, 29, 82, 29);
  ctx.lineTo(90, 29);
  ctx.arcTo(104, 29, 104, 43, 14);
  ctx.lineTo(104, 93);
  ctx.arcTo(104, 107, 90, 107, 14);
  ctx.lineTo(38, 107);
  ctx.arcTo(24, 107, 24, 93, 14);
  ctx.lineTo(24, 43);
  ctx.arcTo(24, 29, 38, 29, 14);
  ctx.closePath();
  ctx.fillStyle = theme.dishBot;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = theme.rimEdge;
  ctx.stroke();

  if (mood === 'worried') {
    ctx.strokeStyle = theme.eye;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(64, 84, 6.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.fillStyle = theme.eye;
    ctx.beginPath();
    ctx.roundRect(50, 63.5, 7, 12.5, 3.5);
    ctx.roundRect(71, 63.5, 7, 12.5, 3.5);
    ctx.fill();
  } else if (mood === 'sleepy') {
    ctx.fillStyle = theme.eye;
    ctx.beginPath();
    ctx.arc(64, 82, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.eye;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(47, 68);
    ctx.quadraticCurveTo(53, 74, 59, 68);
    ctx.moveTo(69, 68);
    ctx.quadraticCurveTo(75, 74, 81, 68);
    ctx.stroke();
  } else {
    // Minimal dark-navy pill eyes (matches app icon cleanly)
    ctx.fillStyle = theme.eye;
    ctx.beginPath();
    ctx.roundRect(50.1, 60, 7.4, 16.5, 3.7);
    ctx.roundRect(70.5, 60, 7.4, 16.5, 3.7);
    ctx.fill();
    if (mood === 'happy' || mood === 'payday') {
      ctx.strokeStyle = theme.eye;
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 77.5, 5.5, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  }

  // Optional hat on coin crown
  if (hat === 'mandarin') {
    ctx.beginPath();
    ctx.moveTo(39, 29);
    ctx.bezierCurveTo(41, 16, 52, 11, 64, 11);
    ctx.bezierCurveTo(76, 11, 87, 16, 89, 29);
    ctx.closePath();
    ctx.fillStyle = '#232632';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(37, 27, 54, 6.5, 3.25);
    ctx.fillStyle = '#D63E3A';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 9.5, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#E8C268';
    ctx.fill();
  } else if (hat === 'santa') {
    ctx.save();
    ctx.translate(64, 25);
    ctx.rotate(0.19);
    ctx.translate(-64, -25);
    ctx.beginPath();
    ctx.moveTo(41, 30);
    ctx.quadraticCurveTo(50, 10, 79, 11);
    ctx.lineTo(80, 30);
    ctx.closePath();
    ctx.fillStyle = '#D9383A';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(38, 27, 48, 8, 4);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(87, 21, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (hat === 'party') {
    ctx.save();
    ctx.translate(64, 26);
    ctx.rotate(-0.17);
    ctx.translate(-64, -26);
    ctx.beginPath();
    ctx.moveTo(64, 4);
    ctx.lineTo(47, 31);
    ctx.lineTo(81, 31);
    ctx.closePath();
    ctx.fillStyle = '#E8C268';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(64, 4.5, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF8';
    ctx.fill();
    ctx.restore();
  } else if (hat === 'crown') {
    ctx.beginPath();
    ctx.moveTo(43, 30);
    ctx.lineTo(46, 13);
    ctx.lineTo(56, 21);
    ctx.lineTo(64, 10);
    ctx.lineTo(72, 21);
    ctx.lineTo(82, 13);
    ctx.lineTo(85, 30);
    ctx.closePath();
    ctx.fillStyle = '#F2C864';
    ctx.fill();
  } else if (hat === 'headband') {
    ctx.beginPath();
    ctx.roundRect(32, 27, 64, 7, 3.5);
    ctx.fillStyle = '#D63E3A';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(57, 23, 14, 8, 2);
    ctx.fillStyle = '#E8C268';
    ctx.fill();
  }

  ctx.restore();
}

export function exportMonthlyReceiptPng(domain, { year, monthIndex, hideBalances = false } = {}) {
  if (typeof document === 'undefined') return false;
  const recap = buildMonthlyRecapReceipt(domain, { year, monthIndex, hideBalances });
  const currency = recap.currency;
  const maskStyle = resolveBalanceMaskStyle(domain);
  const fmtMoneyMasked = (amt) => getPrivacyDisplay(formatMoney(amt, currency), hideBalances, maskStyle).text;
  const cfg = resolveMascotConfig(domain);
  const theme = resolveMascotTheme(cfg.eventTheme);

  const W = 900;
  const H = 1360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Crisp studio dark slate backdrop
  ctx.fillStyle = '#0D0E12';
  ctx.fillRect(0, 0, W, H);

  const px = 90;
  const py = 74;
  const pw = 720;
  const ph = 1212;

  // Thermal receipt paper + serrated zig-zag top & bottom edges
  ctx.fillStyle = '#FAF7F0';
  ctx.beginPath();
  const teeth = 36;
  const step = pw / teeth;
  ctx.moveTo(px, py + 12);
  for (let i = 0; i < teeth; i += 1) {
    ctx.lineTo(px + (i + 0.5) * step, py);
    ctx.lineTo(px + (i + 1) * step, py + 12);
  }
  ctx.lineTo(px + pw, py + ph - 12);
  for (let i = teeth; i > 0; i -= 1) {
    ctx.lineTo(px + (i - 0.5) * step, py + ph);
    ctx.lineTo(px + (i - 1) * step, py + ph - 12);
  }
  ctx.closePath();
  ctx.fill();

  const lx = px + 44;
  const rx = px + pw - 44;
  let y = py + 82;

  const pngMood = recap.totalCount === 0 ? 'sleepy' : recap.netTotal < 0 ? 'worried' : 'happy';
  drawFlatMascotOnCanvas(ctx, W / 2, y, 88, theme, cfg.hat, pngMood);
  y += 74;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#14151B';
  ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('uRP · REKAP BULANAN', W / 2, y);
  y += 32;
  ctx.fillStyle = '#52525B';
  ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(recap.periodLabel, W / 2, y);
  y += 28;
  ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${recap.serialCode}  •  ${recap.ownerName.toUpperCase()}`, W / 2, y);
  y += 30;

  const drawDashedRule = () => {
    ctx.strokeStyle = '#C7C2B6';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(lx, y);
    ctx.lineTo(rx, y);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 34;
  };

  drawDashedRule();

  ctx.fillStyle = theme.walletFold;
  ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(recap.persona.tag, W / 2, y);
  y += 32;
  ctx.fillStyle = '#14151B';
  ctx.font = '800 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(recap.persona.title, W / 2, y);
  y += 26;
  ctx.fillStyle = '#52525B';
  ctx.font = '500 17px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(recap.persona.subtitle, W / 2, y);
  y += 32;

  drawDashedRule();

  ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#71717A';
  ctx.textAlign = 'left';
  ctx.fillText('QTY   KATEGORI', lx, y);
  ctx.textAlign = 'right';
  ctx.fillText('JUMLAH', rx, y);
  y += 32;

  if (recap.topCategories.length === 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#71717A';
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Belum ada pengeluaran bulan ini.', W / 2, y + 10);
    y += 56;
  } else {
    for (const cat of recap.topCategories) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#14151B';
      ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${String(cat.count).padStart(2, '0')}x`, lx, y);
      ctx.fillText(cat.name.slice(0, 20), lx + 64, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#52525B';
      ctx.fillText(`${cat.pct}%`, rx - 180, y);
      ctx.fillStyle = '#14151B';
      ctx.fillText(fmtMoneyMasked(cat.amount), rx, y);
      y += 36;
    }
    y += 10;
  }

  drawDashedRule();

  const drawRow = (label, val, isHero = false) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = isHero ? '#14151B' : '#3F3F46';
    ctx.font = `${isHero ? '800 22px' : '600 18px'} ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(label, lx, y);
    ctx.textAlign = 'right';
    ctx.fillText(val, rx, y);
    y += isHero ? 40 : 32;
  };

  drawRow(`TOTAL KELUAR (${recap.spendingCount})`, recap.formatted.spending, true);
  drawRow(`TOTAL MASUK (${recap.incomeCount})`, recap.formatted.income);
  drawRow('SELISIH BERSIH', recap.formatted.net);
  if (recap.savingsRatePct !== null) {
    drawRow('RASIO SIMPANAN', `${String(recap.savingsRatePct).replace('.', ',')}%`);
  }
  drawRow('RATA-RATA / HARI AKTIF', recap.formatted.avgDaily);
  if (recap.peakDay) {
    drawRow(`HARI TERTINGGI (${recap.peakDay.shortDate})`, fmtMoneyMasked(recap.peakDay.amount));
  }

  y += 14;
  drawDashedRule();

  const totalBarW = recap.barcodeBars.reduce((sum, b) => sum + b * 4.5 + 4, 0);
  let bx = (W - totalBarW) / 2;
  ctx.fillStyle = '#14151B';
  for (const w of recap.barcodeBars) {
    const bw = w * 4.5;
    ctx.fillRect(bx, y, bw, 58);
    bx += bw + 4;
  }
  y += 86;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#52525B';
  ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`${recap.serialCode} · ${recap.totalCount} TRX`, W / 2, y);
  y += 28;
  ctx.fillStyle = '#14151B';
  ctx.font = '700 17px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('TERIMA KASIH · TETAP SADAR RUPIAH', W / 2, y);

  const link = document.createElement('a');
  link.download = `urp-struk-${recap.year}-${String(recap.monthIndex + 1).padStart(2, '0')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}
