// Local analytics, charts data, insights & storage metrics for uRP
import { getPeriodBounds, formatDisplayDate } from './dateCycle.js';
import { getBudgetProgress, BUDGET_COLORS } from './ledger.js';

export function formatBytes(bytes = 0) {
  const num = Number(bytes) || 0;
  if (num <= 0) return '0 KB';
  if (num < 1024 * 1024) {
    return `${(num / 1024).toFixed(1)} KB`;
  }
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function summarizePeriodTxs(domain, txs, startISO, endISO, catMap, accMap, budgetMap, sortBy = 'date-desc') {
  let income = 0;
  let spending = 0;
  const byCatBucket = new Map();
  const byIncomeCatBucket = new Map();
  const byDayBucket = new Map();
  const byIncomeDayBucket = new Map();
  const byNoteBucket = new Map();
  const byWalletBucket = new Map();
  const spendTxs = [];
  const incomeTxs = [];
  const transferTxs = [];
  const allTxs = [];

  const ensureWalletBucket = (accId) => {
    const key = accId || 'no_wallet';
    if (!byWalletBucket.has(key)) {
      const acc = accMap.get(accId);
      byWalletBucket.set(key, {
        accountId: accId || '',
        name: acc?.name || 'Lainnya',
        income: 0,
        spending: 0,
        net: 0,
        count: 0
      });
    }
    return byWalletBucket.get(key);
  };

  for (const tx of txs) {
    if (!tx.date || tx.date < startISO || tx.date > endISO) continue;
    allTxs.push(tx);
    const amt = Number(tx.amount) || 0;

    if (tx.type === 'transfer') {
      transferTxs.push(tx);
      if (tx.accountId) ensureWalletBucket(tx.accountId).count += 1;
      if (tx.toAccountId && tx.toAccountId !== tx.accountId) ensureWalletBucket(tx.toAccountId).count += 1;
      continue;
    }

    if (tx.type === 'income') {
      income += amt;
      incomeTxs.push(tx);
      byIncomeDayBucket.set(tx.date, (byIncomeDayBucket.get(tx.date) || 0) + amt);

      const cat = catMap.get(tx.categoryId);
      const catName = cat?.name || 'Lainnya';
      const key = cat?.id || 'cat_sys_lainnya';
      if (!byIncomeCatBucket.has(key)) {
        byIncomeCatBucket.set(key, {
          id: key,
          name: catName,
          amount: 0,
          count: 0,
          color: '#30d158'
        });
      }
      const icEntry = byIncomeCatBucket.get(key);
      icEntry.amount += amt;
      icEntry.count += 1;

      const wb = ensureWalletBucket(tx.accountId);
      wb.income += amt;
      wb.net = wb.income - wb.spending;
      wb.count += 1;
      continue;
    }

    if (tx.type !== 'spending') continue;
    spending += amt;
    spendTxs.push(tx);

    const cat = catMap.get(tx.categoryId);
    const catName = cat?.name || 'Others';
    const budget = cat?.budgetId ? budgetMap.get(cat.budgetId) : null;
    const key = cat?.id || 'cat_sys_others';
    if (!byCatBucket.has(key)) {
      byCatBucket.set(key, {
        id: key,
        name: catName,
        amount: 0,
        count: 0,
        color: budget?.color || BUDGET_COLORS[byCatBucket.size % BUDGET_COLORS.length]
      });
    }
    const cEntry = byCatBucket.get(key);
    cEntry.amount += amt;
    cEntry.count += 1;

    byDayBucket.set(tx.date, (byDayBucket.get(tx.date) || 0) + amt);

    const wb = ensureWalletBucket(tx.accountId);
    wb.spending += amt;
    wb.net = wb.income - wb.spending;
    wb.count += 1;

    const noteKey = tx.note || catName;
    if (!byNoteBucket.has(noteKey)) {
      byNoteBucket.set(noteKey, { name: noteKey, amount: 0, count: 0 });
    }
    const nEntry = byNoteBucket.get(noteKey);
    nEntry.amount += amt;
    nEntry.count += 1;
  }

  const byCategory = Array.from(byCatBucket.values())
    .sort((a, b) => b.amount - a.amount)
    .map((item) => ({
      ...item,
      pct: spending > 0 ? Math.round((item.amount / spending) * 100) : 0
    }));

  const incomeByCategory = Array.from(byIncomeCatBucket.values())
    .sort((a, b) => b.amount - a.amount)
    .map((item) => ({
      ...item,
      pct: income > 0 ? Math.round((item.amount / income) * 100) : 0
    }));

  const byWallet = Array.from(byWalletBucket.values())
    .sort((a, b) => (b.spending + b.income) - (a.spending + a.income));

  const timeline = Array.from(byDayBucket.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, amount]) => ({ date, amount }));

  const sortFn = (a, b) => {
    if (sortBy === 'date-asc') return a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '');
    if (sortBy === 'amount-desc') return b.amount - a.amount;
    if (sortBy === 'amount-asc') return a.amount - b.amount;
    return b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '');
  };

  return {
    summary: { income, spending, total: income - spending },
    byCategory,
    incomeByCategory,
    byWallet,
    byDayBucket,
    byIncomeDayBucket,
    timeline,
    topNotes: Array.from(byNoteBucket.values()).sort((a, b) => b.amount - a.amount).slice(0, 5),
    spendTxs: [...spendTxs].sort(sortFn),
    incomeTxs: [...incomeTxs].sort(sortFn),
    transferTxs: [...transferTxs].sort(sortFn),
    allTxs: [...allTxs].sort(sortFn),
    txCount: allTxs.length
  };
}

function buildDailySeries(startISO, endISO, byDayBucket) {
  const startDt = new Date(`${startISO}T00:00:00`);
  const endDt = new Date(`${endISO}T00:00:00`);
  const days = Math.max(1, Math.min(366, Math.round((endDt - startDt) / 86400000) + 1));
  const series = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    series.push({ dayIndex: i, date: iso, amount: byDayBucket.get(iso) || 0 });
  }
  return { series, days };
}

export function computeAnalyticsSummary(domain, year, month, opts = {}) {
  const startDay = domain.settings?.monthlyStartDay || 1;
  const defaultA = getPeriodBounds(year, month, startDay);
  const prevDate = new Date(year, month - 1, 1);
  const defaultB = getPeriodBounds(prevDate.getFullYear(), prevDate.getMonth(), startDay);

  const startISO_A = opts.startISO_A || defaultA.startISO;
  const endISO_A = opts.endISO_A || defaultA.endISO;
  const startISO_B = opts.startISO_B || defaultB.startISO;
  const endISO_B = opts.endISO_B || defaultB.endISO;

  const mkBounds = (s, e, base) => ({
    startISO: s,
    endISO: e,
    rangeLabel: `${formatDisplayDate(new Date(`${s}T00:00:00`))} ~ ${formatDisplayDate(new Date(`${e}T00:00:00`))}`,
    isProvisionalCycle: base.isProvisionalCycle
  });

  const boundsA = opts.startISO_A && opts.endISO_A ? mkBounds(startISO_A, endISO_A, defaultA) : defaultA;
  const boundsB = opts.startISO_B && opts.endISO_B ? mkBounds(startISO_B, endISO_B, defaultB) : defaultB;

  const catMap = new Map((domain.categories || []).map((c) => [c.id, c]));
  const accMap = new Map((domain.accounts || []).map((a) => [a.id, a]));
  const budgetMap = new Map((domain.budgets || []).map((b) => [b.id, b]));

  // Guard against stale filter IDs (e.g. after a wallet/category was deleted) so transactions aren't hidden silently
  const filterCatId = opts.categoryId && catMap.has(opts.categoryId) ? opts.categoryId : '';
  const filterAccId = opts.accountId && accMap.has(opts.accountId) ? opts.accountId : '';
  const filteredTxs = (domain.transactions || []).filter((tx) => {
    if (filterCatId && tx.categoryId !== filterCatId) return false;
    if (filterAccId && tx.accountId !== filterAccId && tx.toAccountId !== filterAccId) return false;
    return true;
  });

  const sortBy = opts.sortBy || 'date-desc';

  const resA = summarizePeriodTxs(domain, filteredTxs, boundsA.startISO, boundsA.endISO, catMap, accMap, budgetMap, sortBy);
  const resB = summarizePeriodTxs(domain, filteredTxs, boundsB.startISO, boundsB.endISO, catMap, accMap, budgetMap, sortBy);

  const seriesA = buildDailySeries(boundsA.startISO, boundsA.endISO, resA.byDayBucket);
  const seriesB = buildDailySeries(boundsB.startISO, boundsB.endISO, resB.byDayBucket);

  const avgDailySpending = resA.summary.spending / seriesA.days;
  const peakDay = resA.timeline.length
    ? [...resA.timeline].sort((a, b) => b.amount - a.amount)[0]
    : null;

  const budgetAlerts = (domain.budgets || []).map((b) => ({
    budget: b,
    ...getBudgetProgress(domain, b.id, boundsA.startISO, boundsA.endISO)
  }));

  return {
    boundsA,
    boundsB,
    activeFilterCatId: filterCatId,
    activeFilterAccId: filterAccId,
    current: resA.summary,
    previous: resB.summary,
    txCount: resA.txCount,
    txCountB: resB.txCount,
    byCategory: resA.byCategory,
    byCategoryB: resB.byCategory,
    incomeByCategory: resA.incomeByCategory,
    byWallet: resA.byWallet,
    timeline: resA.timeline,
    timelineA: seriesA.series,
    timelineB: seriesB.series,
    txListCurrent: resA.spendTxs,
    txListComparison: resB.spendTxs,
    allTxListCurrent: resA.allTxs,
    allTxListComparison: resB.allTxs,
    incomeTxListCurrent: resA.incomeTxs,
    incomeTxListComparison: resB.incomeTxs,
    transferTxListCurrent: resA.transferTxs,
    transferTxListComparison: resB.transferTxs,
    topNotes: resA.topNotes,
    avgDailySpending,
    peakDay,
    budgetAlerts
  };
}
