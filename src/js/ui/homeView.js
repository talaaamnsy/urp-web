// uRP Home View — Full Original Feature Parity (6 Real-Data Dashboard Widgets + Charts + 5 Recent Tx)
import { icon } from './icons.js';
import { formatMoney, resolveBalanceMaskStyle, getPrivacyDisplay } from '../core/currencies.js';
import { getPeriodBounds } from '../core/dateCycle.js';
import { getAccountStats } from '../core/ledger.js';
import {
  HOME_CASHFLOW_MODES,
  HOME_WIDGET_PERIODS,
  buildHomeWidgetRenderEntries,
  getSelectedHomeWallets,
  renderWalletCardsStack,
  resolveHomeCashflowMode,
  resolveHomeTreemapPeriod,
  resolveHomeWidgetPeriod,
  resolveHomeWidgetScope,
  resolveHomeWidgets
} from './walletCards.js';
import { escapeHtml, formatShortDayMonth, createDomainLookupMaps } from './transactionsView.js';

const CLEAN_BREAKDOWN_PALETTE = ['#ff9f0a', '#0a84ff', '#bf5af2', '#30d158', '#ff453a', '#636366'];

function formatCompactRingMoney(amount, currency = 'IDR') {
  const abs = Math.abs(Number(amount) || 0);
  if (currency === 'IDR') {
    if (abs >= 1e9) return `Rp${(abs / 1e9).toFixed(1).replace(/\.0$/, '')}M`;
    if (abs >= 1e6) return `Rp${(abs / 1e6).toFixed(1).replace(/\.0$/, '')}jt`;
    if (abs >= 1e3) return `Rp${Math.round(abs / 1e3)}rb`;
  }
  return formatMoney(abs, currency);
}

function buildBreakdownRingSvg(breakdown, hideBalances, totalSpending, currency, maskStyle = 'blur', { showTotal = true } = {}) {
  const r = 35;
  const c = Number((2 * Math.PI * r).toFixed(2));
  const strokeWidth = 10;
  const isEmptyPreview = totalSpending <= 0 && breakdown.length > 0;
  const activeSlices = isEmptyPreview
    ? breakdown.length
    : breakdown.filter((item) => (Number(item.amount) || 0) > 0).length;
  const gap = activeSlices > 1 ? 3 : 0;
  const equalPct = isEmptyPreview ? (100 / breakdown.length) : 0;

  let offset = 0;
  const segs = breakdown.map((item, idx) => {
    const amt = Number(item.amount) || 0;
    if (!isEmptyPreview && amt <= 0) return '';
    const color = item.color || CLEAN_BREAKDOWN_PALETTE[idx % CLEAN_BREAKDOWN_PALETTE.length];
    const effectivePct = isEmptyPreview ? equalPct : item.pct;
    const len = Math.max(2, (effectivePct / 100) * c);
    const drawLen = Math.max(1.5, len - gap);
    const dashOffset = -offset;
    offset += len;
    const opacityAttr = isEmptyPreview ? ' stroke-opacity="0.24"' : '';
    return `<circle cx="48" cy="48" r="${r}" fill="none" stroke="${color}"${opacityAttr} stroke-width="${strokeWidth}" stroke-linecap="round" stroke-dasharray="${drawLen.toFixed(2)} ${(c - drawLen).toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 48 48)"/>`;
  }).join('');

  const topPct = totalSpending > 0 && breakdown[0]?.pct ? `${breakdown[0].pct}%` : '0%';
  const pctView = getPrivacyDisplay(topPct, hideBalances, maskStyle, '••');
  const totView = getPrivacyDisplay(formatCompactRingMoney(totalSpending, currency), hideBalances, maskStyle, '••••');
  return `
    <div class="hw-ring-wrap">
      <svg viewBox="0 0 96 96" class="hw-ring-svg" role="img" aria-label="Grafik komposisi pengeluaran">
        <circle cx="48" cy="48" r="${r}" fill="none" stroke="var(--bg-surface-elevated)" stroke-width="${strokeWidth}"/>
        ${segs}
      </svg>
      <div class="hw-ring-center">
        <strong class="tabular-nums${pctView.cls}"${pctView.attr}>${pctView.text}</strong>
        ${showTotal ? `<span class="${totView.cls.trim()}"${totView.attr}>${totView.text}</span>` : ''}
      </div>
    </div>
  `;
}

const TX_EMOJI_RULES = [
  [/kopi|coffee|starbucks|point coffee|kenangan|fore|kafe|cafe|espresso|latte/, '☕️'],
  [/boba|chatime|mixue|teh|tea|matcha|jus|juice|minum/, '🧋'],
  [/burger|mcd|kfc|bk|pizza/, '🍔'],
  [/mie|bakmi|ramen|bakso|soto/, '🍜'],
  [/sushi|jepang/, '🍣'],
  [/roti|bakery|kue|cake|donat|jajan|snack/, '🥐'],
  [/makan|restoran|resto|warung|warteg|nasi|ayam|gofood|grabfood|kuliner|dinner|lunch|sarapan/, '🍽️'],
  [/parkir|tol|toll|e-toll|flazz/, '🅿️'],
  [/bensin|bbm|pertamina|shell|spbu|solar/, '⛽️'],
  [/gojek|ojek|ojol|motor|grab bike/, '🛵'],
  [/jaket|baju|kaos|celana|pakaian|fashion|uniqlo|zara|h&m/, '🧥'],
  [/sepatu|sneaker|sandal/, '👟'],
  [/tokopedia|shopee|lazada|blibli|belanja|mall|online|indomaret|alfamart|supermarket|groceries|mart/, '🛍️'],
  [/grab|gocar|taxi|taksi|bluebird|mobil|servis|bengkel/, '🚗'],
  [/kereta|krl|mrt|lrt|transjakarta|bus|tiket/, '🚆'],
  [/pesawat|flight|garuda|airasia|traveloka|liburan|hotel|wisata|vacation|trip/, '✈️'],
  [/dokter|obat|apotek|rs|rumah sakit|klinik|medis|kesehatan|vitamin|gigi/, '💊'],
  [/gym|fitness|olahraga|sport|padel|futsal|lari/, '🏋️'],
  [/salon|barber|potong rambut|skincare|kosmetik/, '🧴'],
  [/listrik|pln|air|pdam|gas/, '⚡️'],
  [/internet|wifi|indihome|biznet|pulsa|kuota|telkomsel|xl|indosat/, '📶'],
  [/netflix|spotify|youtube|icloud|apple|claude|chatgpt|langganan|subscription|bioskop|xxi|cgv|hiburan|game|steam/, '🎬'],
  [/kost|kos|sewa|kontrakan|rumah|apartemen|furniture|ikea/, '🏠'],
  [/buku|kuliah|sekolah|kursus|pendidikan|edukasi/, '📚'],
  [/kado|hadiah|donasi|sedekah|zakat|amal/, '🎁'],
  [/cicilan|kpr|kredit|angsuran|paylater|kartu kredit/, '💳'],
  [/lainnya|other|misc|umum/, '📦']
];

function resolveTransactionEmoji(tx, cat) {
  if (tx?.type === 'transfer') return '🔄';
  const noteText = String(tx?.note || '').toLowerCase();
  const catText = String(cat?.name || '').toLowerCase();
  if (tx?.type === 'income') {
    const combined = `${noteText} ${catText}`;
    if (/gaji|salary|bonus|thr/.test(combined)) return '💰';
    if (/dividen|investasi|saham|bunga/.test(combined)) return '📈';
    return '💵';
  }
  for (const [re, emoji] of TX_EMOJI_RULES) {
    if (re.test(noteText)) return emoji;
  }
  for (const [re, emoji] of TX_EMOJI_RULES) {
    if (re.test(catText)) return emoji;
  }
  return '💸';
}

export function resolveUserDisplayName(domain, ui = {}) {
  const customName = String(domain?.personalInfo?.name || '').trim();
  if (customName) return customName;
  const syncName = String(ui?.cloudSync?.identity?.name || '').trim();
  if (syncName) return syncName;
  return 'uRP';
}

function getGreeting(now = new Date()) {
  const h = now.getHours();
  if (h < 11) return 'Selamat pagi,';
  if (h < 15) return 'Selamat siang,';
  if (h < 19) return 'Selamat sore,';
  return 'Selamat malam,';
}

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolvePeriodRange(periodId, domain, ui, now) {
  const year = ui.year ?? now.getFullYear();
  const month = ui.month ?? now.getMonth();
  if (periodId === '7d') {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    return { startISO: toISODate(start), endISO: toISODate(end), bucketCount: 7, bucketLabel: '7 Hari terakhir' };
  }
  if (periodId === 'year') {
    return { startISO: `${year}-01-01`, endISO: `${year}-12-31`, bucketCount: 12, bucketLabel: 'Jan–Des' };
  }
  const bounds = getPeriodBounds(year, month, domain.settings?.monthlyStartDay || 1);
  return { startISO: bounds.startISO, endISO: bounds.endISO, bucketCount: 4, bucketLabel: 'Minggu 1–4' };
}

function buildSparklineSvg(values, isPositive, { height = 46, uid = 'main' } = {}) {
  const w = 220;
  const h = height;
  const padX = 6;
  const padY = 7;
  const count = Math.max(values.length, 2);
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 0);
  const span = maxVal - minVal || 1;

  const pts = values.map((v, i) => {
    const x = padX + (i / (count - 1)) * (w - padX * 2);
    const y = h - padY - ((v - minVal) / span) * (h - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = Number(((prev.x + curr.x) / 2).toFixed(1));
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const last = pts[pts.length - 1];
  const areaD = `${d} L ${last.x} ${h - 2} L ${pts[0].x} ${h - 2} Z`;
  const strokeColor = isPositive ? 'var(--accent-blue)' : 'var(--semantic-red)';
  const zeroY = (h - padY - ((0 - minVal) / span) * (h - padY * 2)).toFixed(1);
  return `
    <svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" class="home-spark-svg" aria-label="Grafik tren arus kas">
      <defs>
        <linearGradient id="hw-spark-fill-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <line x1="${padX}" y1="${zeroY}" x2="${w - padX}" y2="${zeroY}" stroke="var(--hairline)" stroke-width="1" stroke-dasharray="3 3"/>
      <path d="${areaD}" fill="url(#hw-spark-fill-${uid})"/>
      <path d="${d}" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last.x}" cy="${last.y}" r="6" fill="${strokeColor}" opacity="0.2"/>
      <circle cx="${last.x}" cy="${last.y}" r="3.4" fill="${strokeColor}"/>
    </svg>
  `;
}

export function computeHomeWidgetMetrics(domain, ui = {}, selectedWallets = [], overrides = {}) {
  const now = ui.today || new Date();
  const periodId = overrides.periodId || resolveHomeWidgetPeriod(domain);
  const periodLabel = HOME_WIDGET_PERIODS.find((p) => p.id === periodId)?.label || 'Bulan Ini';
  const treemapPeriodId = overrides.treemapPeriodId || resolveHomeTreemapPeriod(domain.settings?.homeTreemapPeriod);
  const scopeId = overrides.scopeId || resolveHomeWidgetScope(domain);
  const allAccounts = Array.isArray(domain.accounts) ? domain.accounts : [];
  const scopedWallets = scopeId === 'all' ? allAccounts : selectedWallets;
  const scopedIds = new Set(scopedWallets.map((a) => a.id));
  const scopeLabel = scopeId === 'all'
    ? `Semua Dompet (${allAccounts.length})`
    : `Terpilih (${selectedWallets.length})`;

  const totalBalance = scopedWallets.reduce((sum, w) => sum + getAccountStats(domain, w.id).balance, 0);
  const range = resolvePeriodRange(periodId, domain, ui, now);
  const maps = createDomainLookupMaps(domain);

  let income = 0;
  let spending = 0;
  let incomeCount = 0;
  let spendingCount = 0;
  const byCategory = new Map();
  const monthBounds = getPeriodBounds(ui.year ?? now.getFullYear(), ui.month ?? now.getMonth(), domain.settings?.monthlyStartDay || 1);
  const treemapByCat = new Map();
  let treemapSpending = 0;
  let earliestSpendMs = Infinity;
  const buckets = Array.from({ length: range.bucketCount }, () => 0);

  const startMs = Date.parse(`${range.startISO}T00:00:00Z`);
  const endMs = Date.parse(`${range.endISO}T00:00:00Z`);
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);

  for (const tx of domain.transactions || []) {
    if (!tx.date) continue;
    if (tx.type === 'transfer') continue;
    if (scopedIds.size > 0 && tx.accountId && !scopedIds.has(tx.accountId)) continue;

    const amt = Number(tx.amount) || 0;
    if (tx.type === 'spending') {
      const inTreemapScope = treemapPeriodId === 'all'
        || (tx.date >= monthBounds.startISO && tx.date <= monthBounds.endISO);
      if (inTreemapScope) {
        treemapSpending += amt;
        const tCat = maps.catMap.get(tx.categoryId);
        const tKey = tx.categoryId || 'uncat';
        const tPrev = treemapByCat.get(tKey) || { id: tCat?.id || tKey, name: tCat?.name || 'Lainnya', amount: 0 };
        tPrev.amount += amt;
        treemapByCat.set(tKey, tPrev);
        const tMs = Date.parse(`${tx.date}T00:00:00Z`);
        if (Number.isFinite(tMs) && tMs < earliestSpendMs) earliestSpendMs = tMs;
      }
    }

    if (tx.date < range.startISO || tx.date > range.endISO) continue;

    const txMs = Date.parse(`${tx.date}T00:00:00Z`);
    let bIdx = 0;
    if (periodId === 'year') {
      const m = Number(tx.date.slice(5, 7)) || 1;
      bIdx = Math.min(11, Math.max(0, m - 1));
    } else {
      const dayOffset = Math.max(0, Math.floor((txMs - startMs) / 86400000));
      bIdx = Math.min(range.bucketCount - 1, Math.floor((dayOffset / totalDays) * range.bucketCount));
    }

    if (tx.type === 'income') {
      income += amt;
      incomeCount += 1;
      buckets[bIdx] += amt;
    } else if (tx.type === 'spending') {
      spending += amt;
      spendingCount += 1;
      buckets[bIdx] -= amt;
      const cat = maps.catMap.get(tx.categoryId);
      const key = tx.categoryId || 'uncat';
      const prev = byCategory.get(key) || { id: cat?.id || key, name: cat?.name || 'Lainnya', amount: 0 };
      prev.amount += amt;
      byCategory.set(key, prev);
    }
  }

  // Cumulative cashflow curve across buckets
  const cumulative = [];
  let running = 0;
  for (const delta of buckets) {
    running += delta;
    cumulative.push(running);
  }

  const sortedCats = [...byCategory.values()].sort((a, b) => b.amount - a.amount);
  let breakdown = [];
  if (sortedCats.length > 0) {
    const topCats = sortedCats.slice(0, 5);
    if (sortedCats.length > 5) {
      const restAmt = sortedCats.slice(5).reduce((s, c) => s + c.amount, 0);
      if (restAmt > 0) topCats.push({ name: 'Lainnya', amount: restAmt });
    } else if (topCats.length < 5) {
      // Keep remaining default/configured spending categories visible at Rp0 so Home composition never collapses
      const usedIds = new Set(topCats.map((c) => c.id).filter(Boolean));
      const usedNames = new Set(topCats.map((c) => String(c.name || '').trim().toLowerCase()));
      const unusedRefs = (domain.categories || []).filter(
        (c) =>
          c &&
          c.type === 'spending' &&
          !c.isSystem &&
          !usedIds.has(c.id) &&
          !usedNames.has(String(c.name || '').trim().toLowerCase())
      );
      for (const ref of unusedRefs) {
        if (topCats.length >= 5) break;
        topCats.push({ id: ref.id, name: ref.name, amount: 0, isPlaceholder: true });
      }
    }
    breakdown = topCats.map((c, idx) => ({
      ...c,
      pct: spending > 0 && c.amount > 0 ? Math.max(1, Math.round((c.amount / spending) * 100)) : 0,
      color: c.name === 'Lainnya' && idx === 5 ? '#636366' : CLEAN_BREAKDOWN_PALETTE[idx % CLEAN_BREAKDOWN_PALETTE.length]
    }));
  } else {
    // Follow spending categories configured in Settings so new/empty periods always display reference composition + donut
    const refCats = (domain.categories || [])
      .filter((c) => c && c.type === 'spending' && !c.isSystem)
      .slice(0, 5);
    breakdown = refCats.map((c, idx) => ({
      id: c.id,
      name: c.name,
      amount: 0,
      pct: 0,
      isPlaceholder: true,
      color: CLEAN_BREAKDOWN_PALETTE[idx % CLEAN_BREAKDOWN_PALETTE.length]
    }));
  }

  const sortedTreemapCats = [...treemapByCat.values()].sort((a, b) => b.amount - a.amount);
  const DEFAULT_TREEMAP_CATS = ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan', 'Langganan', 'Internet', 'Hiburan'];
  let treemapItems = [];
  if (sortedTreemapCats.length > 0) {
    const topSix = sortedTreemapCats.slice(0, 6);
    if (sortedTreemapCats.length > 7) {
      const tailAmt = sortedTreemapCats.slice(6).reduce((s, c) => s + c.amount, 0);
      treemapItems = [...topSix, ...(tailAmt > 0 ? [{ name: 'Lainnya', amount: tailAmt }] : [])];
    } else {
      treemapItems = sortedTreemapCats.slice(0, 7);
    }
  } else {
    const usedTmNames = new Set();
    const domainUnused = (domain.categories || []).filter(
      (c) => c && c.type === 'spending' && !c.isSystem
    );
    for (const ref of domainUnused) {
      if (treemapItems.length >= 7) break;
      const leafKey = String(ref.name || '').split('›').pop().trim().toLowerCase();
      if (!leafKey || usedTmNames.has(leafKey)) continue;
      usedTmNames.add(leafKey);
      treemapItems.push({ id: ref.id, name: ref.name, amount: 0, isPlaceholder: true });
    }
    for (const fallbackName of DEFAULT_TREEMAP_CATS) {
      if (treemapItems.length >= 7) break;
      if (usedTmNames.has(fallbackName.toLowerCase())) continue;
      usedTmNames.add(fallbackName.toLowerCase());
      treemapItems.push({ name: fallbackName, amount: 0, isPlaceholder: true });
    }
  }
  treemapItems = treemapItems
    .slice(0, 7)
    .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))
    .map((c) => ({
      ...c,
      pct: treemapSpending > 0 && c.amount > 0 ? Math.max(1, Math.round((c.amount / treemapSpending) * 100)) : 0
    }));

  const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.max(1, Math.round((endMs - todayUTC) / 86400000) + 1);
  const daysElapsed = todayUTC < startMs
    ? 1
    : todayUTC > endMs
      ? totalDays
      : Math.max(1, Math.round((todayUTC - startMs) / 86400000) + 1);
  const avgDailySpend = spending > 0 ? Math.round(spending / daysElapsed) : 0;
  const tmDays = treemapPeriodId === 'all' && Number.isFinite(earliestSpendMs)
    ? Math.max(1, Math.round((todayUTC - earliestSpendMs) / 86400000) + 1)
    : daysElapsed;
  const treemapAvgDaily = treemapSpending > 0 ? Math.round(treemapSpending / tmDays) : 0;
  const defaultBudget = (domain.budgets || []).find((b) => b && b.isDefault && Number(b.amount) > 0)
    || (domain.budgets || []).find((b) => b && Number(b.amount) > 0);
  const basePool = defaultBudget ? (Number(defaultBudget.amount) - spending) : (income - spending);
  const safeDaily = basePool > 0 ? Math.floor(basePool / daysLeft) : 0;
  const isOverBudget = Boolean(defaultBudget && basePool < 0);
  const safeSource = defaultBudget ? 'dari budget' : 'sisa bersih';

  return {
    periodId,
    periodLabel,
    scopeId,
    scopeLabel,
    walletCount: scopedWallets.length,
    bucketLabel: range.bucketLabel,
    totalBalance,
    income,
    spending,
    incomeCount,
    spendingCount,
    net: income - spending,
    daysLeft,
    daysElapsed,
    avgDailySpend,
    safeDaily,
    isOverBudget,
    safeSource,
    breakdown,
    treemapPeriodId,
    treemapSpending,
    treemapAvgDaily,
    treemapItems,
    sparklineValues: cumulative,
    maps
  };
}

function formatCompactMoney(amount, currency = 'IDR') {
  const n = Math.abs(Number(amount) || 0);
  if (currency === 'IDR') {
    if (n >= 1000000000) return `Rp${(n / 1000000000).toFixed(1).replace('.', ',')}M`;
    if (n >= 10000000) return `Rp${(n / 1000000).toFixed(1).replace('.', ',')}jt`;
    if (n >= 1000000) return `Rp${(n / 1000000).toFixed(2).replace(/\.00$/, '').replace('.', ',')}jt`;
    if (n >= 10000) return `Rp${Math.round(n / 1000)}rb`;
    if (n >= 1000) return `Rp${(n / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}rb`;
    return `Rp${Math.round(n)}`;
  }
  return formatMoney(amount, currency);
}

export function solveSquareFirstTreemap(items, width, height) {
  if (!items.length) return [];
  const memo = new Map();
  const solve = (start, end, w, h) => {
    const n = end - start;
    if (n === 1) {
      const ar = Math.max(w / Math.max(1e-6, h), h / Math.max(1e-6, w));
      // Penalize tall portrait tiles (h > w) so big hero blocks stay visually square
      const portraitPen = h > w ? (h / Math.max(1e-6, w) - 1) * 0.65 : 0;
      const pen = ar + portraitPen;
      return { rects: [{ ...items[start], x: 0, y: 0, w, h }], worst: ar, penWorst: pen, sumAr: pen };
    }
    const key = `${start}-${end}|${Math.round(w * 2)}x${Math.round(h * 2)}`;
    const cached = memo.get(key);
    if (cached) return cached;

    let total = 0;
    for (let i = start; i < end; i++) total += items[i].weight;
    let best = null;

    for (const vertical of [true, false]) {
      let acc = 0;
      for (let split = start + 1; split < end; split++) {
        acc += items[split - 1].weight;
        const f = acc / Math.max(1e-6, total);
        let r1;
        let r2;
        let dx = 0;
        let dy = 0;
        if (vertical) {
          const w1 = w * f;
          r1 = solve(start, split, w1, h);
          r2 = solve(split, end, w - w1, h);
          dx = w1;
        } else {
          const h1 = h * f;
          r1 = solve(start, split, w, h1);
          r2 = solve(split, end, w, h - h1);
          dy = h1;
        }
        const worst = Math.max(r1.worst, r2.worst);
        const penWorst = Math.max(r1.penWorst, r2.penWorst);
        const sumAr = r1.sumAr + r2.sumAr;
        const score = penWorst * 2.2 + (sumAr / n);
        if (!best || score < best.score) {
          const shifted = r2.rects.map((r) => ({ ...r, x: r.x + dx, y: r.y + dy }));
          best = { worst, penWorst, sumAr, score, rects: [...r1.rects, ...shifted] };
        }
      }
    }
    memo.set(key, best);
    return best;
  };
  return solve(0, items.length, width, height).rects;
}

export function buildSpendingTreemapHtml(itemsInput, totalSpending, currency, hideBalances, maskStyle) {
  const raw = Array.isArray(itemsInput) ? itemsInput : [];
  if (!raw.length) return '';
  const hasSpend = Number(totalSpending) > 0;
  const EMPTY_DEFAULT_PCTS = [57, 22, 6, 5, 4, 3, 2];
  const buckets = raw.slice(0, 7).map((c, idx) => {
    const amt = Number(c.amount) || 0;
    const pctVal = Number(c.pct) || 0;
    const weight = hasSpend
      ? (amt > 0 ? Math.pow(Math.max(pctVal, 1), 0.78) : 1.15)
      : Math.pow(EMPTY_DEFAULT_PCTS[idx] || 2, 0.78);
    return {
      idx,
      leaf: String(c.name || '').split('›').pop().trim() || c.name || 'Lainnya',
      amt,
      pctVal,
      weight
    };
  });

  // Reference aspect ratio 1.94 (matches iPhone 346x174 = 1.99 and Galaxy A55 368x194 = 1.90)
  const REF_W = 194;
  const REF_H = 100;
  const rects = solveSquareFirstTreemap(buckets, REF_W, REF_H);
  const fmtVal = (amt) => getPrivacyDisplay(formatCompactMoney(amt, currency), hideBalances, maskStyle, '••••');
  const toneForIdx = (i) => {
    if (i === 0) return 'is-top';
    if (i === 1) return 'is-mid';
    if (i <= 3) return 'is-step2';
    if (i <= 5) return 'is-step3';
    return 'is-step4';
  };

  const cellsHtml = rects.map((r) => {
    const leftPct = ((r.x / REF_W) * 100).toFixed(3);
    const topPct = ((r.y / REF_H) * 100).toFixed(3);
    const widthPct = ((r.w / REF_W) * 100).toFixed(3);
    const heightPct = ((r.h / REF_H) * 100).toFixed(3);
    const wShare = (r.w / REF_W) * 100;
    const hShare = (r.h / REF_H) * 100;
    // Conservative pixel dimensions on compact iPhone (346x174) gate text cleanly with zero clipping
    const estW = (wShare / 100) * 346;
    const estH = (hShare / 100) * 174;
    const zeroCls = !hasSpend || r.amt <= 0 ? ' is-zero' : '';
    const toneCls = toneForIdx(r.idx);
    const v = fmtVal(r.amt);

    const showVal = hasSpend && ((estW >= 64 && estH >= 42) || (estW >= 54 && estH >= 56));
    const showName = estW >= 42 && estH >= 36;
    const compactStack = showVal && estH < 50;

    let tierCls = 'is-tier-xs';
    if (estW >= 125 && estH >= 96) {
      tierCls = 'is-tier-lg';
    } else if (estW >= 82 && estH >= 72) {
      tierCls = 'is-tier-md';
    } else if (showVal || (estW >= 56 && estH >= 44)) {
      tierCls = 'is-tier-sm';
    }

    const extraCls = `${compactStack ? ' is-compact-stack' : ''}${!showName ? ' is-pct-only' : ''}`;
    const nameHtml = showName ? `<span class="hw-tm-name">${escapeHtml(r.leaf)}</span>` : '';
    const valHtml = showVal
      ? `<div class="hw-tm-val tabular-nums${v.cls}"${v.attr}>${v.text}</div>`
      : '';

    return `
      <div class="hw-tm-cell" style="left:${leftPct}%;top:${topPct}%;width:${widthPct}%;height:${heightPct}%;">
        <button type="button" class="hw-tm-box ${toneCls} ${tierCls}${extraCls}${zeroCls}" data-action="open-all-transactions" aria-label="${escapeHtml(r.leaf)} ${r.pctVal}% — Lihat riwayat transaksi">
          ${nameHtml}
          <div class="hw-tm-foot">
            <div class="hw-tm-pct tabular-nums">${r.pctVal}%</div>
            ${valHtml}
          </div>
        </button>
      </div>`;
  }).join('');

  return `
    <div class="hw-treemap is-squarified" role="img" aria-label="Treemap proporsional pengeluaran">
      <div class="hw-tm-stage">${cellsHtml}</div>
    </div>`;
}

export function renderFinancialSummaryWidgetInner(id, metrics, {
  currency = 'IDR',
  hideBalances = false,
  maskStyle = 'blur',
  shape = 'wide',
  size = 'md',
  insideCombined = false,
  isNarrowCombined = false,
  uidPrefix = 'home',
  cashflowMode = 'net'
} = {}) {
  const totalFlow = metrics.income + metrics.spending;
  const inPct = totalFlow > 0 ? Math.round((metrics.income / totalFlow) * 100) : 50;
  const isCompactSquare = shape === 'square' && !insideCombined;
  const isTall = shape === 'tall' && !insideCombined;
  const isNarrowSlot = isCompactSquare || isTall || insideCombined;
  const isNetPos = metrics.net >= 0;
  const netView = getPrivacyDisplay(`${isNetPos ? '+' : '−'}${formatMoney(Math.abs(metrics.net), currency)}`, hideBalances, maskStyle, '••••');
  const balView = getPrivacyDisplay(formatMoney(metrics.totalBalance, currency), hideBalances, maskStyle, '••••••••');
  const incView = getPrivacyDisplay(`+${formatMoney(metrics.income, currency)}`, hideBalances, maskStyle);
  const spdView = getPrivacyDisplay(`−${formatMoney(metrics.spending, currency)}`, hideBalances, maskStyle);
  const tallIncView = getPrivacyDisplay(`+${formatMoney(metrics.income, currency)}`, hideBalances, maskStyle, '••••');
  const tallSpdView = getPrivacyDisplay(`−${formatMoney(metrics.spending, currency)}`, hideBalances, maskStyle, '••••');

  if (id === 'balance') {
    return `
      <div class="home-widget-top">
        <span class="home-widget-label"><span class="hw-badge-dot"></span>${isNarrowSlot ? 'Total Saldo' : 'Total Saldo Terpilih'}</span>
        <span class="home-widget-meta tabular-nums">${escapeHtml(metrics.scopeLabel)}</span>
      </div>
      <div class="hw-balance-hero">
        <div class="home-summary-big tabular-nums${balView.cls}" data-home-total-bal="${metrics.totalBalance}"${balView.attr}>${balView.text}</div>
        <div class="hw-delta-pill ${isNetPos ? 'is-pos' : 'is-neg'} tabular-nums">
          <span>${escapeHtml(metrics.periodLabel)}:</span>
          <strong class="${netView.cls.trim()}"${netView.attr}>${netView.text}</strong>
        </div>
      </div>
      ${isTall ? `
        <div class="hw-tall-stats">
          <div class="hw-tall-row"><span>Pemasukan</span><strong class="is-in tabular-nums${tallIncView.cls}"${tallIncView.attr}>${tallIncView.text}</strong></div>
          <div class="hw-tall-row"><span>Pengeluaran</span><strong class="is-out tabular-nums${tallSpdView.cls}"${tallSpdView.attr}>${tallSpdView.text}</strong></div>
        </div>
      ` : !isCompactSquare && size !== 'sm' ? `
        <div class="home-widget-footnote">Transfer internal tidak dihitung sebagai arus kas baru.</div>
      ` : `
        <div class="home-ratio-bar hw-accent-bar" role="presentation"><div class="home-ratio-seg is-in" style="width:${inPct}%;"></div><div class="home-ratio-seg is-out" style="width:${100 - inPct}%;"></div></div>
      `}
    `;
  }
  if (id === 'income-expense') {
    const hideTopHeader = insideCombined && !isNarrowCombined;
    const savedPct = metrics.income > 0 && metrics.net > 0 ? Math.round((metrics.net / metrics.income) * 100) : 0;
    const incCompact = getPrivacyDisplay(formatCompactMoney(metrics.income, currency), hideBalances, maskStyle, '••••');
    const spdCompact = getPrivacyDisplay(formatCompactMoney(metrics.spending, currency), hideBalances, maskStyle, '••••');
    const netCompact = getPrivacyDisplay(`${isNetPos ? '+' : '−'}${formatCompactMoney(Math.abs(metrics.net), currency)}`, hideBalances, maskStyle, '••••');
    const avgDailyCompact = getPrivacyDisplay(formatCompactMoney(metrics.avgDailySpend, currency), hideBalances, maskStyle, '••••');
    const safeDailyCompact = getPrivacyDisplay(formatCompactMoney(metrics.safeDaily, currency), hideBalances, maskStyle, '••••');

    let heroView = netView;
    let pillText = metrics.net < 0 ? 'Defisit' : (savedPct > 0 ? `${savedPct}% tersimpan` : `${inPct}% masuk`);
    let pillCls = metrics.net < 0 ? ' is-neg' : '';
    let inlineHtml = `
      <span>Masuk <strong class="${incCompact.cls.trim()}"${incCompact.attr}>${incCompact.text}</strong></span>
      <span class="hw-cf-dot" aria-hidden="true">|</span>
      <span>Keluar <strong class="${spdCompact.cls.trim()}"${spdCompact.attr}>${spdCompact.text}</strong></span>
    `;
    let progressHtml = '';

    if (cashflowMode === 'income') {
      heroView = incView;
      pillText = `${metrics.incomeCount} trx masuk`;
      pillCls = '';
      inlineHtml = `
        <span>Periode <strong>${escapeHtml(metrics.periodLabel)}</strong></span>
        <span class="hw-cf-dot" aria-hidden="true">|</span>
        <span>Bersih <strong class="${netCompact.cls.trim()}"${netCompact.attr}>${netCompact.text}</strong></span>
      `;
    } else if (cashflowMode === 'spending') {
      heroView = getPrivacyDisplay(formatMoney(metrics.spending, currency), hideBalances, maskStyle, '••••');
      pillText = `${metrics.spendingCount} trx keluar`;
      pillCls = '';
      inlineHtml = `
        <span>Rata-rata <strong class="${avgDailyCompact.cls.trim()}"${avgDailyCompact.attr}>${avgDailyCompact.text}/hr</strong></span>
        <span class="hw-cf-dot" aria-hidden="true">|</span>
        <span>${escapeHtml(metrics.periodLabel)}</span>
      `;
    } else if (cashflowMode === 'savings') {
      const saveBarPct = metrics.income > 0 ? Math.max(0, Math.min(100, savedPct)) : 0;
      pillText = metrics.net < 0 ? 'Defisit' : (metrics.income > 0 ? `${savedPct}% tersimpan` : '0% tersimpan');
      progressHtml = `
        <div class="hw-cf-prog-track" role="progressbar" aria-valuenow="${saveBarPct}" aria-valuemin="0" aria-valuemax="100">
          <div class="hw-cf-prog-fill" style="width:${saveBarPct}%;"></div>
        </div>
      `;
      inlineHtml = `
        <span>Sisa aman <strong class="${safeDailyCompact.cls.trim()}"${safeDailyCompact.attr}>${safeDailyCompact.text}/hr</strong></span>
        <span class="hw-cf-dot" aria-hidden="true">|</span>
        <span>${escapeHtml(metrics.safeSource)}</span>
      `;
    }

    return `
      ${hideTopHeader ? '' : `
      <div class="home-widget-top">
        <span class="home-widget-label">${isNarrowSlot ? 'Arus Kas' : 'Pemasukan vs Pengeluaran'}</span>
        <span class="home-widget-meta">${escapeHtml(metrics.periodLabel)}</span>
      </div>`}
      <div class="hw-ledger-hero">
        <div class="hw-cf-top">
          <div class="hw-cf-main">
            <div class="hw-ledger-hero-val tabular-nums${heroView.cls}"${heroView.attr}>${heroView.text}</div>
          </div>
          <span class="hw-cf-pill${pillCls} tabular-nums">${pillText}</span>
        </div>
        ${progressHtml}
        <div class="hw-cf-inline tabular-nums">
          ${inlineHtml}
        </div>
      </div>
      <div class="home-ie-grid ${isCompactSquare || isTall || isNarrowCombined ? 'is-stacked' : 'is-split'}">
        <div class="home-ie-item">
          <div class="home-ie-label"><span class="home-ie-dot is-in"></span>Pemasukan</div>
          <div class="home-ie-val is-in tabular-nums${incView.cls}" data-home-income="${metrics.income}"${incView.attr}>${incView.text}</div>
        </div>
        <div class="home-ie-item">
          <div class="home-ie-label"><span class="home-ie-dot is-out"></span>Pengeluaran</div>
          <div class="home-ie-val is-out tabular-nums${spdView.cls}" data-home-spending="${metrics.spending}"${spdView.attr}>${spdView.text}</div>
        </div>
      </div>
      <div class="hw-ratio-footer">
        <div class="home-ratio-bar" role="img" aria-label="Rasio pemasukan dan pengeluaran">
          <div class="home-ratio-seg is-in" style="width:${inPct}%;"></div>
          <div class="home-ratio-seg is-out" style="width:${100 - inPct}%;"></div>
        </div>
        ${size !== 'sm' || isTall ? `<div class="hw-ratio-caption tabular-nums"><span>Masuk ${inPct}%</span><span>Selisih <span class="${netView.cls.trim()}"${netView.attr}>${netView.text}</span></span></div>` : ''}
      </div>
    `;
  }
  if (id === 'breakdown') {
    const maxCats = isCompactSquare ? 2 : (size === 'sm' ? 3 : 6);
    const visibleBreakdown = metrics.breakdown.slice(0, maxCats);
    const breakdownShape = isNarrowCombined ? 'square' : shape;
    const hideTopHeader = insideCombined && !isNarrowCombined;
    const useAppleStacked = visibleBreakdown.length > 0 && !isCompactSquare && !isNarrowCombined && (insideCombined || size !== 'sm');
    const totalOutView = getPrivacyDisplay(formatMoney(metrics.treemapSpending ?? metrics.spending, currency), hideBalances, maskStyle, '••••');
    const tmScopeTag = metrics.treemapPeriodId === 'all' ? ' · Semua waktu' : '';
    const tmDailyVal = metrics.treemapAvgDaily ?? metrics.avgDailySpend;
    return `
      ${hideTopHeader ? '' : `
      <div class="home-widget-top">
        <span class="home-widget-label">${isNarrowSlot ? 'Komposisi' : 'Komposisi Pengeluaran'}</span>
        <span class="home-widget-meta">${escapeHtml(metrics.periodLabel)}</span>
      </div>`}
      ${visibleBreakdown.length === 0 && (metrics.treemapSpending ?? metrics.spending) <= 0 ? `
        <div class="home-widget-footnote">Belum ada pengeluaran pada periode ${escapeHtml(metrics.periodLabel)}.</div>
      ` : useAppleStacked ? `
        <div class="hw-exp-stacked is-shape-${breakdownShape} is-size-${size}">
          <div class="hw-exp-head-row">
            ${buildBreakdownRingSvg(visibleBreakdown, hideBalances, metrics.spending, currency, maskStyle, { showTotal: false })}
            <div class="hw-exp-head-meta">
              <div class="hw-exp-head-top">
                <span class="hw-exp-head-lbl">Total keluar${escapeHtml(tmScopeTag)}${tmDailyVal > 0 ? (() => {
                  const avgCompact = getPrivacyDisplay(formatCompactMoney(tmDailyVal, currency), hideBalances, maskStyle, '••••');
                  return ` <span class="hw-exp-daily tabular-nums${avgCompact.cls}"${avgCompact.attr}>· ${avgCompact.text}/hr</span>`;
                })() : ''}</span>
                <strong class="tabular-nums${totalOutView.cls}"${totalOutView.attr}>${totalOutView.text}</strong>
              </div>
              <div class="home-ratio-bar hw-breakdown-bar" role="img" aria-label="Bar komposisi pengeluaran">
                ${visibleBreakdown.map((c, idx) => {
                  const barWidth = metrics.spending > 0 ? c.pct : (100 / Math.max(1, visibleBreakdown.length));
                  const barOpacity = metrics.spending > 0 ? '' : 'opacity:0.24;';
                  return `<div class="home-ratio-seg" style="width:${barWidth}%;${barOpacity}background:${c.color || CLEAN_BREAKDOWN_PALETTE[idx % CLEAN_BREAKDOWN_PALETTE.length]};"></div>`;
                }).join('')}
              </div>
            </div>
          </div>
          ${buildSpendingTreemapHtml(metrics.treemapItems || visibleBreakdown, metrics.treemapSpending ?? metrics.spending, currency, hideBalances, maskStyle)}
          <div class="hw-exp-list">
            ${visibleBreakdown.map((c, idx) => {
              const leafName = String(c.name || '').split('›').pop().trim() || c.name;
              const catEmoji = resolveTransactionEmoji({ note: c.name, type: 'spending' }, { name: c.name });
              const catValView = getPrivacyDisplay(`${c.pct}% · ${formatMoney(c.amount, currency)}`, hideBalances, maskStyle, '••••');
              return `
                <div class="home-cat-row ${isTall ? 'is-tall-row' : ''}">
                  <span class="home-cat-left"><span class="home-cat-emoji" aria-hidden="true">${catEmoji}</span><span class="home-cat-name">${escapeHtml(leafName)}</span></span>
                  <span class="home-cat-right tabular-nums${catValView.cls}"${catValView.attr}>${catValView.text}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : `
        <div class="hw-breakdown-layout is-shape-${breakdownShape} is-size-${size}">
          ${buildBreakdownRingSvg(visibleBreakdown, hideBalances, metrics.spending, currency, maskStyle)}
          <div class="hw-breakdown-details">
            <div class="home-ratio-bar hw-breakdown-bar" role="img" aria-label="Bar komposisi pengeluaran">
              ${visibleBreakdown.map((c, idx) => {
                const barWidth = metrics.spending > 0 ? c.pct : (100 / Math.max(1, visibleBreakdown.length));
                const barOpacity = metrics.spending > 0 ? '' : 'opacity:0.24;';
                return `<div class="home-ratio-seg" style="width:${barWidth}%;${barOpacity}background:${c.color || CLEAN_BREAKDOWN_PALETTE[idx % CLEAN_BREAKDOWN_PALETTE.length]};"></div>`;
              }).join('')}
            </div>
            <div class="home-cat-list">
              ${visibleBreakdown.map((c, idx) => {
                const catValView = getPrivacyDisplay(isCompactSquare ? `${c.pct}%` : `${c.pct}% · ${formatMoney(c.amount, currency)}`, hideBalances, maskStyle, '••••');
                return `
                  <div class="home-cat-row ${isTall ? 'is-tall-row' : ''}">
                    <span class="home-cat-left"><span class="home-ie-dot" style="background:${c.color || CLEAN_BREAKDOWN_PALETTE[idx % CLEAN_BREAKDOWN_PALETTE.length]};"></span><span>${escapeHtml(c.name)}</span></span>
                    <span class="home-cat-right tabular-nums${catValView.cls}"${catValView.attr}>${catValView.text}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `}
    `;
  }
  if (id === 'cashflow') {
    const sparkHeight = isTall || size === 'lg' ? 64 : isCompactSquare ? 44 : size === 'sm' ? 34 : 46;
    const uid = `${uidPrefix}-${insideCombined ? 'comb-cf' : `main-${shape}`}`;
    return `
      <div class="home-widget-top">
        <span class="home-widget-label">${isNarrowSlot ? 'Arus Kas' : 'Tren Arus Kas'}</span>
        <span class="home-widget-meta tabular-nums" style="color:${isNetPos ? 'var(--semantic-green)' : 'var(--semantic-red)'};"><span class="${netView.cls.trim()}"${netView.attr}>${netView.text}</span>${isNarrowSlot ? '' : ' bersih'}</span>
      </div>
      <div class="home-spark-wrap ${isNarrowSlot || isTall ? 'is-stacked' : ''}">
        ${buildSparklineSvg(metrics.sparklineValues, isNetPos, { height: sparkHeight, uid })}
        <div class="hw-spark-meta">
          <span class="home-widget-meta tabular-nums">${escapeHtml(metrics.bucketLabel)}</span>
          ${isTall || (!isNarrowSlot && size === 'lg') ? `<span class="home-widget-meta tabular-nums">${metrics.incomeCount + metrics.spendingCount} trx</span>` : ''}
        </div>
      </div>
    `;
  }
  if (id === 'income-only') {
    return `
      <div class="home-widget-top">
        <span class="home-widget-label">${insideCombined ? 'Pemasukan' : 'Ringkasan Pemasukan'}</span>
        <span class="home-widget-meta">${escapeHtml(metrics.periodLabel)}</span>
      </div>
      <div class="hw-single-flow">
        <div class="home-ie-val is-in tabular-nums hw-flow-num${incView.cls}" data-home-income="${metrics.income}"${incView.attr}>${incView.text}</div>
        <div class="hw-flow-meta tabular-nums">${metrics.incomeCount} transaksi · ${inPct}%${isCompactSquare ? '' : ' porsi arus'}</div>
      </div>
      <div class="home-ratio-bar" role="presentation"><div class="home-ratio-seg is-in" style="width:${inPct}%;"></div></div>
    `;
  }
  if (id === 'expense-only') {
    const outPct = totalFlow > 0 ? 100 - inPct : 0;
    return `
      <div class="home-widget-top">
        <span class="home-widget-label">${insideCombined ? 'Pengeluaran' : 'Ringkasan Pengeluaran'}</span>
        <span class="home-widget-meta">${escapeHtml(metrics.periodLabel)}</span>
      </div>
      <div class="hw-single-flow">
        <div class="home-ie-val is-out tabular-nums hw-flow-num${spdView.cls}" data-home-spending="${metrics.spending}"${spdView.attr}>${spdView.text}</div>
        <div class="hw-flow-meta tabular-nums">${metrics.spendingCount} transaksi · ${outPct}%${isCompactSquare ? '' : ' porsi arus'}</div>
      </div>
      <div class="home-ratio-bar" role="presentation"><div class="home-ratio-seg is-out" style="width:${outPct}%;"></div></div>
    `;
  }
  return '';
}

export function renderHomeView(domain, ui = {}) {
  const now = ui.today || new Date();
  const currency = domain.settings?.currency || 'IDR';
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);

  const displayName = resolveUserDisplayName(domain, ui);

  const selectedWallets = getSelectedHomeWallets(domain, ui);
  const metrics = computeHomeWidgetMetrics(domain, ui, selectedWallets);
  const totalFlow = metrics.income + metrics.spending;
  const inPct = totalFlow > 0 ? Math.round((metrics.income / totalFlow) * 100) : 50;

  const recentTxs = [...(domain.transactions || [])]
    .sort((a, b) => {
      const da = `${a.date || ''} ${a.time || '00:00'}`;
      const db = `${b.date || ''} ${b.time || '00:00'}`;
      return db.localeCompare(da);
    })
    .slice(0, 10);

  const widgets = resolveHomeWidgets(domain);
  const widgetEntries = buildHomeWidgetRenderEntries(widgets);
  const showRecent = widgets.find((w) => w.id === 'recent')?.enabled !== false;

  const walletSectionHtml = selectedWallets.length > 0
    ? renderWalletCardsStack(domain, ui)
    : `
      <section class="home-section">
        <div class="home-state-card">
          <div class="home-state-icon">${icon('bank', { size: 26 })}</div>
          <div class="home-state-title">Belum Ada Dompet di Home</div>
          <div class="home-state-desc">Tambahkan dompet untuk menampilkan tumpukan kartu dan total saldo di halaman Home.</div>
          <button type="button" class="home-primary-cta" data-action="go-accounts-setup">Tambah Dompet</button>
        </div>
      </section>
    `;

  const cashflowMode = resolveHomeCashflowMode(domain.settings?.homeCashflowMode);
  const renderWidgetInner = (id, { shape = 'wide', size = 'md', insideCombined = false, isNarrowCombined = false } = {}) =>
    renderFinancialSummaryWidgetInner(id, metrics, {
      currency,
      hideBalances,
      maskStyle,
      shape,
      size,
      insideCombined,
      isNarrowCombined,
      uidPrefix: 'home',
      cashflowMode
    });

  const homeReordering = Boolean(ui.homeWidgetReorder);
  const renderEntryCard = (entry) => {
    if (entry.kind === 'group') {
      const layoutMode = entry.groupLayout || 'stack';
      const isCols2 = layoutMode === 'row' && entry.shape === 'wide' && entry.members.length === 2;
      const groupLayoutClass = isCols2 ? 'is-cols-2' : 'is-cols-1';
      return `
        <div class="home-widget-card home-widget-combined urp-reorder-item is-shape-${entry.shape} is-size-${entry.size}" data-home-widget-hold="true" data-home-drag-item="${escapeHtml(entry.groupId)}" data-widget-group="${escapeHtml(entry.groupId)}" data-widget-shape="${entry.shape}" data-widget-size="${entry.size}" data-group-layout="${isCols2 ? 'row' : 'stack'}">
          <div class="home-combined-slots ${groupLayoutClass}">
            ${entry.members.map((m) => `
              <div class="home-combined-pane" data-widget-card="${m.id}">
                ${renderWidgetInner(m.id, { shape: entry.shape, size: entry.size, insideCombined: true, isNarrowCombined: isCols2 })}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }
    const w = entry.widget;
    return `
      <div class="home-widget-card urp-reorder-item is-shape-${entry.shape} is-size-${entry.size}" data-home-widget-hold="true" data-home-drag-item="${escapeHtml(w.id)}" data-widget-card="${w.id}" data-widget-shape="${entry.shape}" data-widget-size="${entry.size}">
        ${renderWidgetInner(w.id, { shape: entry.shape, size: entry.size, insideCombined: false, isNarrowCombined: false })}
      </div>
    `;
  };

  const recentIndex = widgets.findIndex((w) => w.id === 'recent');
  const firstOverviewIndex = widgets.findIndex((w) => w.id !== 'recent' && w.enabled);
  const recentFirst = recentIndex >= 0 && firstOverviewIndex >= 0 && recentIndex < firstOverviewIndex;

  const nowDate = new Date();
  const todayISO = toISODate(nowDate);
  const yesterdayDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - 1);
  const yesterdayISO = toISODate(yesterdayDate);
  const lang = domain.settings?.language || 'id';

  const recentGroups = [];
  const recentGroupMap = new Map();
  for (const tx of recentTxs) {
    const key = tx.date || '';
    let group = recentGroupMap.get(key);
    if (!group) {
      const label = key === todayISO
        ? 'Hari Ini'
        : key === yesterdayISO
          ? 'Kemarin'
          : (key ? formatShortDayMonth(key, lang) : 'Lainnya');
      group = { key, label, net: 0, items: [] };
      recentGroupMap.set(key, group);
      recentGroups.push(group);
    }
    group.items.push(tx);
    if (tx.type === 'income') group.net += Number(tx.amount) || 0;
    else if (tx.type !== 'transfer') group.net -= Number(tx.amount) || 0;
  }

  const recentSectionHtml = showRecent ? `
    <section class="home-section ${recentFirst ? 'home-overview-section' : ''}" aria-label="Transaksi Terbaru">
      <div class="home-section-head">
        <h2 class="home-section-title">Transaksi Terbaru</h2>
        <button type="button" class="home-section-link" data-action="open-all-transactions">Lihat Semua ›</button>
      </div>
      ${recentTxs.length === 0 ? `
        <div class="home-state-card" style="padding:16px 14px;">
          <div class="home-state-desc">Belum ada transaksi. Ketuk tombol + di tengah bawah untuk mencatat transaksi pertama.</div>
        </div>
      ` : `
        <div class="home-tx-card">
          ${recentGroups.map((group) => {
            const netSign = group.net > 0 ? '+' : group.net < 0 ? '−' : '';
            const netView = getPrivacyDisplay(`${netSign}${formatMoney(Math.abs(group.net), currency)}`, hideBalances, maskStyle);
            const showSubtotal = group.net !== 0;
            return `
              <div class="home-tx-group">
                <div class="home-tx-date-head">
                  <span>${escapeHtml(group.label)}</span>
                  ${showSubtotal ? `<span class="home-tx-date-total tabular-nums${netView.cls}"${netView.attr}>${netView.text}</span>` : ''}
                </div>
                <div class="home-tx-group-list">
                  ${group.items.map((tx) => {
                    const cat = metrics.maps.catMap.get(tx.categoryId);
                    const acc = metrics.maps.accMap.get(tx.accountId);
                    const isInc = tx.type === 'income';
                    const isTransfer = tx.type === 'transfer';
                    const title = tx.note?.trim() || cat?.name || (isTransfer ? 'Transfer' : 'Transaksi');
                    const sign = isInc ? '+' : isTransfer ? '' : '−';
                    const catLeaf = String(cat?.name || '').split('›').pop().trim();
                    const catPart = catLeaf && catLeaf.toLowerCase() !== title.toLowerCase() ? catLeaf : '';
                    const subText = [catPart, acc?.name || ''].filter(Boolean).join(' · ');
                    const txAmtView = getPrivacyDisplay(`${sign}${formatMoney(tx.amount, currency)}`, hideBalances, maskStyle);
                    const toneCls = isInc ? 'is-in' : isTransfer ? 'is-transfer' : 'is-out';
                    const badgeInner = `<span class="home-tx-emoji" aria-hidden="true">${resolveTransactionEmoji(tx, cat)}</span>`;
                    return `
                      <button type="button" class="home-tx-item tx-row-flat ${ui.recentTxId === tx.id ? 'is-tx-entering' : ''}" data-edit-tx="${escapeHtml(tx.id)}">
                        <div class="home-tx-left">
                          <span class="home-tx-icon ${toneCls}">
                            ${badgeInner}
                          </span>
                          <div class="home-tx-info">
                            <div class="home-tx-name">${escapeHtml(title)}</div>
                            ${subText ? `<div class="home-tx-sub">${escapeHtml(subText)}</div>` : ''}
                          </div>
                        </div>
                        <div class="home-tx-right">
                          <span class="home-tx-amt tabular-nums ${toneCls}${txAmtView.cls}"${txAmtView.attr}>
                            ${txAmtView.text}
                          </span>
                          ${tx.time ? `<span class="home-tx-time tabular-nums">${escapeHtml(tx.time)}</span>` : ''}
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </section>
  ` : '';

  const overviewTitle = cashflowMode === 'net'
    ? 'Ringkasan Keuangan'
    : (HOME_CASHFLOW_MODES.find((m) => m.id === cashflowMode)?.label || 'Ringkasan Keuangan');
  const overviewSectionHtml = `
    <section class="home-section ${!recentFirst ? 'home-overview-section' : ''}" id="home-overview-sec" aria-label="Ringkasan Keuangan" data-motion-stagger="2">
      <div class="home-section-head">
        <h2 class="home-section-title">${escapeHtml(overviewTitle)}</h2>
      </div>
      ${widgetEntries.length > 0 ? `
        <div class="home-widgets-grid urp-reorder-grid" data-home-reorder-grid>
          ${widgetEntries.map(renderEntryCard).join('')}
        </div>
      ` : `
        <div class="home-state-card" style="padding:14px;">
          <div class="home-state-desc">Semua widget ringkasan disembunyikan.</div>
          <button type="button" class="home-primary-cta" style="margin-top:8px;" data-action="open-widget-config">Atur Widget</button>
        </div>
      `}
    </section>
  `;

  const primarySectionHtml = recentFirst ? recentSectionHtml : overviewSectionHtml;
  const secondarySectionHtml = recentFirst ? overviewSectionHtml : recentSectionHtml;

  const pairingSession = ui.devicePairingSession || null;
  const incomingRequests = Array.isArray(ui.incomingPairingRequests) ? ui.incomingPairingRequests : [];
  const needsDeviceConnect = Boolean(
    !pairingSession &&
    ui.cloudSync?.identity &&
    ui.vaultLockState === 'locked' &&
    ui.pwa?.isOnline !== false
  );
  const homeSyncBannerHtml = pairingSession ? `
    <section class="home-sync-card" aria-label="Hubungkan Perangkat Ini">
      <div class="home-sync-card-head">
        <strong>Hubungkan Perangkat Ini</strong>
        <button type="button" class="btn-chip-sm" data-action="cancel-device-pairing">Batal</button>
      </div>
      <p class="home-sync-card-desc">Buka uRP di perangkat Anda yang lain, lalu masukkan kode verifikasi ini agar data langsung tersinkron.</p>
      <div class="home-sync-code tabular-nums" data-pairing-code>${escapeHtml(pairingSession.formattedCode)}</div>
      <span class="field-hint">Menunggu persetujuan otomatis…</span>
    </section>
  ` : incomingRequests.length > 0 ? `
    <section class="home-sync-card" aria-label="Permintaan Perangkat Baru">
      ${incomingRequests.map((req) => `
        <form data-approve-pairing-form="${escapeHtml(req.requestId)}" class="home-sync-approve-form">
          <div class="home-sync-card-head">
            <strong>${escapeHtml(req.deviceLabel || 'Perangkat Baru')} ingin terhubung</strong>
            <button type="button" class="btn-chip-sm" data-dismiss-pairing-req="${escapeHtml(req.requestId)}">Tutup</button>
          </div>
          <p class="home-sync-card-desc">Masukkan 6 digit kode yang tampil di layar perangkat tersebut.</p>
          <div class="home-sync-approve-row">
            <input class="field-input tabular-nums" type="text" inputmode="numeric" maxlength="7" name="code6" placeholder="000 000" required style="flex:1;letter-spacing:2px;">
            <button type="submit" class="btn-chip-sm" style="background:var(--accent-blue);color:#fff;">Setujui</button>
          </div>
        </form>
      `).join('')}
    </section>
  ` : needsDeviceConnect ? `
    <section class="home-sync-card" aria-label="Hubungkan Sinkronisasi">
      <div class="home-sync-card-head">
        <div>
          <strong>Lanjutkan Sinkronisasi Perangkat</strong>
          <p class="home-sync-card-desc">Ketuk sekali untuk menghubungkan perangkat ini ke akun Google Anda.</p>
        </div>
        <button type="button" class="btn-chip-sm" style="background:var(--accent-blue);color:#fff;" data-action="unified-sync">Sync</button>
      </div>
    </section>
  ` : '';

  const home1BodyHtml = `
    <header class="home-header-bar" data-motion-stagger="0">
      <div class="home-greeting">
        <div class="home-greeting-sub">${getGreeting(now)}</div>
        <h1 class="home-greeting-name" data-home-greeting-name>${escapeHtml(displayName)}</h1>
      </div>
      <div class="home-header-actions">
        <button type="button" class="home-icon-btn" data-action="quick-scan-receipt" aria-label="Scan SS atau foto struk" title="Scan SS / Struk">
          ${icon('camera', { size: 18 })}
        </button>
        <button type="button" class="home-icon-btn" data-action="open-home-search" aria-label="Cari transaksi">
          ${icon('search', { size: 18 })}
        </button>
      </div>
    </header>

    ${homeSyncBannerHtml}
    <div data-motion-stagger="1">${walletSectionHtml}</div>
    ${primarySectionHtml}
  `;

  if (!secondarySectionHtml) {
    return `<div class="home-view-scroll home-fold-screen">${home1BodyHtml}</div>`;
  }

  const activeFold = ui.homeFoldPage === 1 ? 1 : 0;
  return `
    <div class="home-pager-viewport" data-home-pager data-home-fold-page="${activeFold}">
      <div class="home-pager-track ${activeFold === 1 ? 'is-page-1' : ''}" data-home-pager-track>
        <div class="home-fold-pane is-pane-0" data-home-fold-pane="0">
          <div class="home-view-scroll home-fold-screen">
            ${home1BodyHtml}
          </div>
        </div>
        <div class="home-fold-pane is-pane-1" data-home-fold-pane="1">
          <div class="home-below-fold" data-motion-stagger="3">
            ${secondarySectionHtml}
          </div>
        </div>
      </div>
    </div>
  `;
}
