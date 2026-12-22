// Pure Streak Engine & Spotify/Receiptify-Style Monthly Recap Receipt Model
import { getPeriodBounds, toISODate } from './dateCycle.js';
import { formatMoney, resolveBalanceMaskStyle, getPrivacyDisplay } from './currencies.js';

const MONTHS_FULL_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const DAY_INITIALS_ID = ['M', 'S', 'S', 'R', 'K', 'J', 'S']; // Sun..Sat -> M S S R K J S

function addDaysISO(iso, deltaDays) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d + deltaDays);
  return toISODate(dt);
}

function getUniqueSortedTxDates(domain, maxDateISO = '') {
  const set = new Set();
  for (const tx of domain?.transactions || []) {
    if (!tx?.date || !/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) continue;
    if (maxDateISO && tx.date > maxDateISO) continue;
    set.add(tx.date);
  }
  return Array.from(set).sort();
}

export function computeLoggingStreak(domain, todayISO = toISODate(new Date())) {
  const validDates = getUniqueSortedTxDates(domain, todayISO);
  const dateSet = new Set(validDates);
  const loggedToday = dateSet.has(todayISO);
  const yesterdayISO = addDaysISO(todayISO, -1);

  let anchorISO = '';
  if (loggedToday) anchorISO = todayISO;
  else if (dateSet.has(yesterdayISO)) anchorISO = yesterdayISO;

  let currentStreak = 0;
  if (anchorISO) {
    let cursor = anchorISO;
    while (dateSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysISO(cursor, -1);
    }
  }

  let longestStreak = 0;
  let run = 0;
  let prev = '';
  for (const iso of validDates) {
    if (prev && addDaysISO(prev, 1) === iso) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prev = iso;
  }

  // Build rolling 7-day check-in strip ending on todayISO
  const weekDays = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const iso = addDaysISO(todayISO, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const dayIdx = new Date(y, m - 1, d).getDay();
    weekDays.push({
      iso,
      label: DAY_INITIALS_ID[dayIdx] || '•',
      done: dateSet.has(iso),
      isToday: offset === 0
    });
  }

  let milestone = 'spark';
  let milestoneLabel = 'Mulai Streak';
  if (currentStreak >= 30) {
    milestone = 'gold';
    milestoneLabel = 'Legenda 30+ Hari';
  } else if (currentStreak >= 14) {
    milestone = 'jade';
    milestoneLabel = 'Konsisten 2 Minggu';
  } else if (currentStreak >= 7) {
    milestone = 'flame';
    milestoneLabel = '7 Hari Menyala';
  } else if (currentStreak >= 3) {
    milestone = 'flame';
    milestoneLabel = `${currentStreak} Hari Beruntun`;
  } else if (currentStreak >= 1) {
    milestone = 'spark';
    milestoneLabel = loggedToday ? 'Hari Ini Tercatat' : 'Jaga Streak Hari Ini';
  }

  return {
    todayISO,
    currentStreak,
    longestStreak,
    loggedToday,
    activeDaysTotal: validDates.length,
    weekDays,
    milestone,
    milestoneLabel
  };
}

export function detectStreakCelebration(prevDomain, nextDomain, todayISO = toISODate(new Date())) {
  const before = computeLoggingStreak(prevDomain, todayISO);
  const after = computeLoggingStreak(nextDomain, todayISO);
  const earnedToday = after.loggedToday && !before.loggedToday;
  const streakIncreased = after.currentStreak > before.currentStreak;
  if (!earnedToday && !streakIncreased) {
    return { triggered: false, before, after };
  }
  return {
    triggered: true,
    streakCount: after.currentStreak,
    isNewRecord: after.currentStreak > 1 && after.currentStreak >= after.longestStreak && after.longestStreak > before.longestStreak,
    isFirstToday: earnedToday,
    milestoneLabel: after.milestoneLabel,
    before,
    after
  };
}

function resolveMonthlyPersona({ spendingTotal, incomeTotal, topCategoryName, activeDays, txCount }) {
  if (txCount === 0) {
    return { title: 'LEMBAR BERSIH', tag: 'SIAP DICATAT', subtitle: 'Belum ada transaksi di bulan ini.' };
  }
  const catLower = String(topCategoryName || '').toLowerCase();
  const saveRatio = incomeTotal > 0 ? (incomeTotal - spendingTotal) / incomeTotal : 0;

  if (incomeTotal > 0 && saveRatio >= 0.4 && txCount >= 4) {
    return { title: 'PENABUNG DISIPLIN', tag: 'SURPLUS KUAT', subtitle: 'Arus kas tetap hijau sepanjang bulan.' };
  }
  if (/makan|minum|kopi|food|f&b|kuliner/.test(catLower)) {
    return { title: 'KURATOR KULINER', tag: 'TOP: F&B', subtitle: 'Sebagian besar rupiah mampir ke meja makan & kopi.' };
  }
  if (/belanja|shopping|retail/.test(catLower)) {
    return { title: 'KOLEKTOR GAYA', tag: 'TOP: BELANJA', subtitle: 'Checkout & retail jadi sorotan utama bulan ini.' };
  }
  if (/internet|langganan|subs|pulsa/.test(catLower)) {
    return { title: 'WARGA DIGITAL', tag: 'ALWAYS ONLINE', subtitle: 'Langganan & konektivitas tetap nomor satu.' };
  }
  if (/transport|bensin|ojek/.test(catLower)) {
    return { title: 'PENJELAJAH AKTIF', tag: 'ON THE MOVE', subtitle: 'Mobilitas tinggi sepanjang bulan berjalan.' };
  }
  if (activeDays >= 18) {
    return { title: 'JURU CATAT TELITI', tag: 'DISIPLIN HARIAN', subtitle: 'Hampir setiap hari terdokumentasi rapi.' };
  }
  return { title: 'NAVIGATOR RUPIAH', tag: 'SEIMBANG', subtitle: 'Catatan keuangan bulan ini terkendali.' };
}

function buildBarcodeBars(seedStr) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars = [];
  for (let i = 0; i < 34; i += 1) {
    hash ^= (hash << 13);
    hash ^= (hash >>> 17);
    hash ^= (hash << 5);
    const val = Math.abs(hash) % 10;
    bars.push(val >= 7 ? 3 : val >= 3 ? 2 : 1);
  }
  return bars;
}

export function buildMonthlyRecapReceipt(domain, {
  year,
  monthIndex,
  today = new Date(),
  hideBalances = false
} = {}) {
  const safeYear = Number.isFinite(year) ? year : today.getFullYear();
  const safeMonth = Number.isFinite(monthIndex) ? monthIndex : today.getMonth();
  const bounds = getPeriodBounds(safeYear, safeMonth, 1);
  const currency = domain?.settings?.currency || 'IDR';
  const maskStyle = resolveBalanceMaskStyle(domain);

  const monthTxs = (domain?.transactions || []).filter((tx) => (
    tx?.date && tx.date >= bounds.startISO && tx.date <= bounds.endISO
  ));

  const catMap = new Map((domain?.categories || []).map((c) => [c.id, c]));
  const accMap = new Map((domain?.accounts || []).map((a) => [a.id, a]));

  let spendingTotal = 0;
  let incomeTotal = 0;
  let transferTotal = 0;
  let spendingCount = 0;
  let incomeCount = 0;
  let transferCount = 0;

  const catTotals = new Map();
  const merchantTotals = new Map();
  const walletUsage = new Map();
  const daySpending = new Map();
  const activeDateSet = new Set();

  for (const tx of monthTxs) {
    const amt = Number(tx.amount) || 0;
    if (tx.date) activeDateSet.add(tx.date);

    if (tx.type === 'spending') {
      spendingTotal += amt;
      spendingCount += 1;

      const catObj = catMap.get(tx.categoryId);
      const catKey = catObj?.id || 'uncat';
      const catName = catObj?.name || 'Lainnya';
      const prevCat = catTotals.get(catKey) || { id: catKey, name: catName, amount: 0, count: 0 };
      prevCat.amount += amt;
      prevCat.count += 1;
      catTotals.set(catKey, prevCat);

      const noteName = String(tx.note || '').trim();
      if (noteName) {
        const key = noteName.toLowerCase();
        const prevM = merchantTotals.get(key) || { name: noteName, amount: 0, count: 0 };
        prevM.amount += amt;
        prevM.count += 1;
        merchantTotals.set(key, prevM);
      }

      if (tx.date) {
        const prevD = daySpending.get(tx.date) || { date: tx.date, amount: 0, count: 0 };
        prevD.amount += amt;
        prevD.count += 1;
        daySpending.set(tx.date, prevD);
      }

      if (tx.accountId) {
        const accName = accMap.get(tx.accountId)?.name || 'Dompet';
        const prevW = walletUsage.get(tx.accountId) || { id: tx.accountId, name: accName, amount: 0, count: 0 };
        prevW.amount += amt;
        prevW.count += 1;
        walletUsage.set(tx.accountId, prevW);
      }
    } else if (tx.type === 'income') {
      incomeTotal += amt;
      incomeCount += 1;
    } else if (tx.type === 'transfer') {
      transferTotal += amt;
      transferCount += 1;
    }
  }

  const netTotal = incomeTotal - spendingTotal;
  const savingsRatePct = incomeTotal > 0 ? Math.round((netTotal / incomeTotal) * 1000) / 10 : null;

  const topCategories = Array.from(catTotals.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count)
    .slice(0, 5)
    .map((item) => ({
      ...item,
      pct: spendingTotal > 0 ? Math.max(1, Math.round((item.amount / spendingTotal) * 100)) : 0
    }));

  const topMerchants = Array.from(merchantTotals.values())
    .sort((a, b) => b.count - a.count || b.amount - a.amount)
    .slice(0, 3);

  const topWallet = Array.from(walletUsage.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count)[0] || null;

  const peakDayRaw = Array.from(daySpending.values())
    .sort((a, b) => b.amount - a.amount || b.count - a.count)[0] || null;

  let peakDay = null;
  if (peakDayRaw) {
    const [, mm, dd] = peakDayRaw.date.split('-').map(Number);
    peakDay = {
      ...peakDayRaw,
      shortDate: `${dd} ${MONTHS_SHORT_ID[(mm || 1) - 1] || ''}`
    };
  }

  const persona = resolveMonthlyPersona({
    spendingTotal,
    incomeTotal,
    topCategoryName: topCategories[0]?.name || '',
    activeDays: activeDateSet.size,
    txCount: monthTxs.length
  });

  const streak = computeLoggingStreak(domain, toISODate(today));
  const serialCode = `URP-${safeYear}${String(safeMonth + 1).padStart(2, '0')}`;
  const periodLabel = `${MONTHS_FULL_ID[safeMonth] || 'Bulan'} ${safeYear}`.toUpperCase();
  const periodShort = `${MONTHS_SHORT_ID[safeMonth] || ''} ${safeYear}`;

  const fmtVal = (val, { signed = false } = {}) => {
    const text = val === 0 && signed
      ? formatMoney(0, currency)
      : formatMoney(val, currency, { signed });
    return getPrivacyDisplay(text, hideBalances, maskStyle).text;
  };

  return {
    year: safeYear,
    monthIndex: safeMonth,
    periodLabel,
    periodShort,
    rangeLabel: `${bounds.startISO} .. ${bounds.endISO}`,
    serialCode,
    currency,
    ownerName: String(domain?.personalInfo?.name || 'uRP').trim() || 'uRP',
    spendingTotal,
    incomeTotal,
    transferTotal,
    netTotal,
    savingsRatePct,
    spendingCount,
    incomeCount,
    transferCount,
    totalCount: monthTxs.length,
    activeDaysCount: activeDateSet.size,
    avgDailySpending: activeDateSet.size > 0 ? Math.round(spendingTotal / activeDateSet.size) : 0,
    formatted: {
      spending: fmtVal(spendingTotal),
      income: `+${fmtVal(incomeTotal)}`,
      net: fmtVal(netTotal, { signed: true }),
      avgDaily: fmtVal(activeDateSet.size > 0 ? Math.round(spendingTotal / activeDateSet.size) : 0)
    },
    topCategories,
    topMerchants,
    topWallet,
    peakDay,
    persona,
    streak,
    barcodeBars: buildBarcodeBars(`${serialCode}|${spendingTotal}|${monthTxs.length}`)
  };
}
