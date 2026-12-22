// Cardless Editorial Statistics & Analytics — Real Staging Implementation
// Uses live IndexedDB domain data via computeAnalyticsSummary() & ledger.js (zero static/mock data).

import { computeAnalyticsSummary } from '../core/analytics.js';
import { formatMoney, getPrivacyDisplay, resolveBalanceMaskStyle } from '../core/currencies.js';
import { getAccountStats } from '../core/ledger.js';
import { escapeHtml, formatShortDayMonth, createDomainLookupMaps, renderTransactionRow } from './transactionsView.js';
import { icon } from './icons.js';
import { solveSquareFirstTreemap } from './homeView.js';

export const ALL_SOROTAN_IDS = ['avg', 'delta', 'topcat', 'peak', 'budget'];

const WALLET_CHART_PALETTE = ['#0a84ff', '#30d158', '#bf5af2', '#ff9f0a', '#ff453a', '#5ac8fa'];
const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function resolveSorotanOrder(domain) {
  const saved = domain?.settings?.statsSorotanOrder;
  if (!Array.isArray(saved) || !saved.length) return [...ALL_SOROTAN_IDS];
  return [
    ...saved.filter((id) => ALL_SOROTAN_IDS.includes(id)),
    ...ALL_SOROTAN_IDS.filter((id) => !saved.includes(id))
  ];
}

export function resolveWalletWidgetOrder(domain, walletIds = [], hasTransfers = false) {
  const defaultKeys = [
    'block:chart',
    ...walletIds.map((id) => `wallet:${id}`),
    ...(hasTransfers ? ['block:transfers'] : [])
  ];
  const savedRaw = domain?.settings?.statsWalletOrder;
  if (!Array.isArray(savedRaw) || !savedRaw.length) return defaultKeys;
  const normalized = savedRaw.map((k) => {
    if (k === 'block:chart' || k === 'block:transfers' || String(k).startsWith('wallet:')) return String(k);
    return `wallet:${k}`;
  });
  const validSet = new Set(defaultKeys);
  const seen = new Set();
  const ordered = [];
  for (const k of normalized) {
    if (validSet.has(k) && !seen.has(k)) {
      seen.add(k);
      ordered.push(k);
    }
  }
  for (const k of defaultKeys) {
    if (!seen.has(k)) {
      seen.add(k);
      ordered.push(k);
    }
  }
  return ordered;
}

function fmtIsoShort(iso) {
  if (!iso || typeof iso !== 'string') return '-';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${MONTHS_SHORT_ID[m - 1] || ''} ${y}`;
}

function fmtCompactMoney(amount, currency = 'IDR') {
  const abs = Math.abs(Number(amount) || 0);
  if (currency === 'IDR') {
    if (abs >= 1e9) return 'Rp' + (abs / 1e9).toFixed(abs % 1e9 === 0 ? 0 : 1).replace('.', ',') + ' M';
    if (abs >= 1e6) return 'Rp' + (abs / 1e6).toFixed(abs % 1e6 === 0 ? 0 : 1).replace('.', ',') + ' jt';
    if (abs >= 1e3) return 'Rp' + Math.round(abs / 1e3) + ' rb';
    return 'Rp' + Math.round(abs);
  }
  return formatMoney(abs, currency);
}

function niceCeil(val, tight = false) {
  if (val <= 0) return 100000;
  const exp = Math.pow(10, Math.floor(Math.log10(val)));
  const frac = val / exp;
  const steps = tight
    ? [1, 1.2, 1.4, 1.5, 1.6, 1.8, 2, 2.5, 3, 4, 5, 6, 8, 10]
    : [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const mult = steps.find((s) => frac <= s) || 10;
  return mult * exp;
}

/* Monotone Cubic Hermite Spline (Fritsch-Carlson) — smooth curve that never dips below Rp0 */
export function monotonePath(pts) {
  const n = pts.length;
  if (!n) return '';
  if (n === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  if (n === 2) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;
  const h = new Array(n - 1);
  const delta = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(0.001, pts[i + 1].x - pts[i].x);
    delta[i] = (pts[i + 1].y - pts[i].y) / h[i];
  }
  const m = new Array(n);
  m[0] = delta[0];
  m[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = delta[i - 1] * delta[i] <= 0 ? 0 : (delta[i - 1] + delta[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(delta[i]) < 1e-6) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / delta[i];
      const b = m[i + 1] / delta[i];
      const s = a * a + b * b;
      if (s > 9) {
        const tau = 3 / Math.sqrt(s);
        m[i] = tau * a * delta[i];
        m[i + 1] = tau * b * delta[i];
      }
    }
  }
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const cp1x = pts[i].x + h[i] / 3;
    const cp1y = pts[i].y + (m[i] * h[i]) / 3;
    const cp2x = pts[i + 1].x - h[i] / 3;
    const cp2y = pts[i + 1].y - (m[i + 1] * h[i]) / 3;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

function buildDailyBuckets(timeline, txList) {
  const byDateAmt = new Map();
  const byDateIds = new Map();
  for (const tx of txList) {
    byDateAmt.set(tx.date, (byDateAmt.get(tx.date) || 0) + (Number(tx.amount) || 0));
    if (!byDateIds.has(tx.date)) byDateIds.set(tx.date, []);
    byDateIds.get(tx.date).push(tx.id);
  }
  return timeline.map((pt, idx) => {
    const [y, mm, dd] = pt.date.split('-').map(Number);
    const dayNum = String(dd || 1).padStart(2, '0');
    const mShort = MONTHS_SHORT_ID[(mm || 1) - 1] || '';
    return {
      idx,
      date: pt.date,
      dayNum,
      label: `${dayNum} ${mShort}`,
      fullDate: `${dayNum} ${mShort} ${y}`,
      val: byDateAmt.get(pt.date) || 0,
      txIds: byDateIds.get(pt.date) || []
    };
  });
}

function bucketIntoWeeks(dailyList, monthShort) {
  const defs = [
    { label: 'Mgg 1', start: 0, end: 7 },
    { label: 'Mgg 2', start: 7, end: 14 },
    { label: 'Mgg 3', start: 14, end: 21 },
    { label: 'Mgg 4', start: 21, end: dailyList.length }
  ];
  return defs.map((w, idx) => {
    const slice = dailyList.slice(w.start, w.end);
    const val = slice.reduce((s, d) => s + d.val, 0);
    const txIds = slice.flatMap((d) => d.txIds);
    const rangeStr = slice.length ? `${slice[0].dayNum}–${slice[slice.length - 1].dayNum} ${monthShort}` : `${w.label} ${monthShort}`;
    return { idx, label: w.label, fullDate: `${w.label} (${rangeStr})`, date: slice[0]?.date || '', val, txIds };
  });
}

export function buildRealCashFlowModel(domain, ui, analytics) {
  const metric = ui.statsCfMetric === 'income' ? 'income' : 'spending';
  const scale = ['day', 'week', 'month'].includes(ui.statsCfScale) ? ui.statsCfScale : 'day';
  const compareOn = false;
  const compareKey = 'prev';
  const isInc = metric === 'income';
  const aFilter = ui.analyticsFilter || {};

  const curTxs = isInc ? analytics.incomeTxListCurrent : analytics.txListCurrent;
  const curTotal = isInc ? analytics.current.income : analytics.current.spending;
  const prevDate = new Date(ui.year, ui.month - 1, 1);
  const prevShort = `${MONTHS_SHORT_ID[prevDate.getMonth()]} ${prevDate.getFullYear()}`;
  const curShort = `${MONTHS_SHORT_ID[ui.month]} ${ui.year}`;
  const curLong = `${MONTHS_LONG_ID[ui.month]} ${ui.year}`;

  let compTotal = 0;
  let compLabel = prevShort;
  let compDailyVals = [];

  if (compareKey === 'prev') {
    compTotal = isInc ? analytics.previous.income : analytics.previous.spending;
    const prevTxs = isInc ? analytics.incomeTxListComparison : analytics.txListComparison;
    compDailyVals = buildDailyBuckets(analytics.timelineB, prevTxs).map((d) => d.val);
  } else {
    compLabel = 'Rata-rata 3 bln';
    const months3 = [2, 1, 0].map((offset) => {
      const dt = new Date(ui.year, ui.month - offset, 1);
      return computeAnalyticsSummary(domain, dt.getFullYear(), dt.getMonth(), {
        categoryId: aFilter.categoryId,
        accountId: aFilter.accountId
      });
    });
    const dailies = months3.map((a) => buildDailyBuckets(a.timelineA, isInc ? a.incomeTxListCurrent : a.txListCurrent));
    compTotal = Math.round(months3.reduce((s, a) => s + (isInc ? a.current.income : a.current.spending), 0) / months3.length);
    const maxLen = Math.max(1, ...dailies.map((d) => d.length));
    compDailyVals = Array.from({ length: maxLen }, (_, idx) => {
      const vals = dailies.filter((d) => idx < d.length).map((d) => d[idx].val);
      return vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : 0;
    });
  }

  const curDaily = buildDailyBuckets(analytics.timelineA, curTxs);
  let series = [];
  let hasCompData = compTotal > 0;

  if (scale === 'day') {
    series = curDaily.map((d, i) => ({ ...d, comp: i < compDailyVals.length ? compDailyVals[i] : 0 }));
  } else if (scale === 'week') {
    const curW = bucketIntoWeeks(curDaily, MONTHS_SHORT_ID[ui.month]);
    const cmpDummy = compDailyVals.map((val, idx) => ({ idx, dayNum: String(idx + 1).padStart(2, '0'), val, txIds: [] }));
    const cmpW = bucketIntoWeeks(cmpDummy, '');
    series = curW.map((w, i) => ({ ...w, comp: cmpW[i]?.val || 0 }));
  } else {
    const months3 = [2, 1, 0].map((offset) => {
      const dt = new Date(ui.year, ui.month - offset, 1);
      const a = computeAnalyticsSummary(domain, dt.getFullYear(), dt.getMonth(), {
        categoryId: aFilter.categoryId,
        accountId: aFilter.accountId
      });
      const txs = isInc ? a.incomeTxListCurrent : a.txListCurrent;
      return {
        label: MONTHS_SHORT_ID[dt.getMonth()],
        fullDate: `${MONTHS_LONG_ID[dt.getMonth()]} ${dt.getFullYear()}`,
        date: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
        val: isInc ? a.current.income : a.current.spending,
        prevVal: isInc ? a.previous.income : a.previous.spending,
        txIds: txs.map((t) => t.id)
      };
    });
    const avg3 = Math.round(months3.reduce((s, x) => s + x.val, 0) / months3.length);
    series = months3.map((x, idx) => ({
      ...x,
      idx,
      comp: compareKey === 'avg3' ? avg3 : x.prevVal
    }));
    hasCompData = series.some((s) => s.comp > 0);
  }

  return {
    metric,
    scale,
    isInc,
    compareOn,
    compareKey,
    curTotal,
    secondaryTotal: isInc ? analytics.current.spending : analytics.current.income,
    compTotal,
    compLabel,
    hasCompData,
    curShort,
    curLong,
    prevShort,
    series
  };
}

function buildDailySparklineSvg(timelineA) {
  if (!timelineA || !timelineA.length) return '';
  const maxV = Math.max(0, ...timelineA.map((p) => p.amount));
  if (maxV <= 0) return '';
  const W = 104, H = 34, pad = 3;
  const stepX = timelineA.length > 1 ? (W - pad * 2) / (timelineA.length - 1) : 0;
  const pts = timelineA.map((p, i) => ({
    x: pad + i * stepX,
    y: H - pad - (p.amount / maxV) * (H - pad * 2)
  }));
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return `
    <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="flex-shrink:0;">
      <line x1="${pad}" y1="${H - pad}" x2="${W - pad}" y2="${H - pad}" stroke="var(--ed-hairline)" stroke-width="1"/>
      <path d="${d}" fill="none" stroke="var(--semantic-red)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

function buildWalletBalanceSeries(domain, accounts, boundsA) {
  const startISO = boundsA?.startISO || '';
  const endISO = boundsA?.endISO || '';
  const txs = Array.isArray(domain?.transactions) ? domain.transactions : [];
  const startMs = Date.parse(`${startISO}T00:00:00Z`) || 0;
  const endMs = Date.parse(`${endISO}T00:00:00Z`) || startMs;
  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000));
  const checkpoints = 7;
  const sampleDates = [];
  for (let i = 0; i < checkpoints; i += 1) {
    const dayOff = Math.round((i / (checkpoints - 1)) * totalDays);
    const dt = new Date(startMs + dayOff * 86400000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    sampleDates.push({
      iso: `${y}-${m}-${d}`,
      label: `${d} ${MONTHS_SHORT_ID[dt.getUTCMonth()] || ''}`
    });
  }

  return accounts.map((acc, idx) => {
    const color = WALLET_CHART_PALETTE[idx % WALLET_CHART_PALETTE.length];
    let opening = 0;
    const periodDeltas = [];
    for (const tx of txs) {
      if (!tx.date) continue;
      let delta = 0;
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income' && tx.accountId === acc.id) delta = amt;
      else if (tx.type === 'spending' && tx.accountId === acc.id) delta = -amt;
      else if (tx.type === 'transfer') {
        if (tx.accountId === acc.id) delta -= amt;
        if (tx.toAccountId === acc.id) delta += amt;
      }
      if (!delta) continue;
      if (tx.date < startISO) opening += delta;
      else if (tx.date <= endISO) periodDeltas.push({ date: tx.date, delta });
    }
    periodDeltas.sort((a, b) => a.date.localeCompare(b.date));
    let running = opening;
    let pIdx = 0;
    const points = sampleDates.map((sd) => {
      while (pIdx < periodDeltas.length && periodDeltas[pIdx].date <= sd.iso) {
        running += periodDeltas[pIdx].delta;
        pIdx += 1;
      }
      return { iso: sd.iso, label: sd.label, balance: Math.max(0, running) };
    });
    return {
      id: acc.id,
      name: acc.name,
      archived: Boolean(acc.archived),
      color,
      points,
      startBalance: points[0]?.balance ?? opening,
      endBalance: points[points.length - 1]?.balance ?? running
    };
  });
}

function buildWalletMiniSparkSvg(points, color) {
  if (!points || points.length < 2) return '';
  const vals = points.map((p) => p.balance);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV;
  const W = 44, H = 18, pad = 2.5;
  const pts = points.map((p, i) => ({
    x: pad + (i / (points.length - 1)) * (W - pad * 2),
    y: span > 0 ? H - pad - ((p.balance - minV) / span) * (H - pad * 2) : H / 2
  }));
  const d = monotonePath(pts);
  const last = pts[pts.length - 1];
  return `
    <svg class="ed-w-spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <path d="${d}" fill="none" stroke="${color}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="2" fill="${color}"/>
    </svg>
  `;
}

function buildMultiWalletBalanceSvg(walletSeries, currency, hiddenIds, W = 346, H = 112) {
  const visible = walletSeries.filter((w) => !hiddenIds.has(w.id));
  if (!visible.length) return '<div class="ed-ins-empty" style="padding:14px 0;">Pilih minimal 1 dompet untuk menampilkan grafik saldo.</div>';
  const padL = 52, padR = 10, padT = 10, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxVal = niceCeil(Math.max(100000, ...visible.flatMap((w) => w.points.map((p) => p.balance))) * 1.08, true);
  const labels = visible[0].points.map((p) => p.label);
  const xAt = (i) => padL + (labels.length > 1 ? (i / (labels.length - 1)) * plotW : plotW / 2);
  const yAt = (v) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;
  const xTickIdx = [0, Math.floor((labels.length - 1) / 2), labels.length - 1];

  return `
    <svg class="ed-mw-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Grafik perubahan saldo multi-wallet">
      ${[0, 0.5, 1].map((t) => {
        const y = padT + plotH * (1 - t);
        const val = maxVal * t;
        return `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--ed-hairline)" stroke-width="0.85" ${t > 0 ? 'stroke-dasharray="2 4"' : ''}/>
          <text x="${padL - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--text-tertiary)" font-size="9.5" class="tabular-nums">${escapeHtml(val === 0 ? 'Rp0' : fmtCompactMoney(val, currency))}</text>
        `;
      }).join('')}
      ${visible.map((w) => {
        const pts = w.points.map((p, i) => ({ x: xAt(i), y: yAt(p.balance) }));
        const d = monotonePath(pts);
        const last = pts[pts.length - 1];
        return `
          <path d="${d}" fill="none" stroke="${w.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="2.8" fill="${w.color}"/>
        `;
      }).join('')}
      ${xTickIdx.map((idx, pos) => {
        const anchor = pos === 0 ? 'start' : pos === xTickIdx.length - 1 ? 'end' : 'middle';
        return `<text x="${xAt(idx).toFixed(1)}" y="${H - 4}" text-anchor="${anchor}" fill="var(--text-tertiary)" font-size="9.5" class="tabular-nums">${escapeHtml(labels[idx] || '')}</text>`;
      }).join('')}
    </svg>
  `;
}

function renderRefinedAreaSvg(model, currency, isMobileViewport) {
  const { series, isInc, compareOn, hasCompData, scale, curLong } = model;
  if (!series.length || model.curTotal <= 0) {
    return `<div class="ed-open-notice">Belum ada transaksi <strong>${isInc ? 'pemasukan' : 'pengeluaran'}</strong> pada periode ini.</div>`;
  }

  const showCompare = compareOn && hasCompData;
  const color = isInc ? 'var(--semantic-green)' : 'var(--semantic-red)';
  const W = isMobileViewport ? 350 : 620;
  const H = isMobileViewport ? 204 : 220;
  const padL = 56;
  const padR = 10;
  const padT = 16;
  const padB = isMobileViewport ? 30 : 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baselineY = padT + plotH;

  const rawMax = Math.max(100000, ...series.map((d) => Math.max(d.val, showCompare ? d.comp : 0)));
  const maxV = niceCeil(rawMax * (isMobileViewport ? 1.06 : 1.08), isMobileViewport);
  const xAt = (i) => padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
  const yAt = (v) => baselineY - (Math.max(0, v) / maxV) * plotH;

  const ptsCurAll = series.map((d, i) => ({ ...d, x: xAt(i), y: yAt(d.val), idx: i }));
  const ptsCmpAll = series.map((d, i) => ({ x: xAt(i), y: yAt(d.comp), val: d.comp, idx: i }));

  const useActiveDays = isMobileViewport && scale === 'day';
  const activeCur = ptsCurAll.filter((p) => p.val > 0);
  const activeCmp = ptsCmpAll.filter((p) => p.val > 0);
  const ptsCurPlot = useActiveDays && activeCur.length >= 2 ? activeCur : ptsCurAll;
  const ptsCmpPlot = useActiveDays && activeCmp.length >= 2 ? activeCmp : ptsCmpAll;

  const dCur = monotonePath(ptsCurPlot);
  const dCmp = monotonePath(ptsCmpPlot);
  const dFill = ptsCurPlot.length
    ? `${dCur} L ${ptsCurPlot[ptsCurPlot.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${ptsCurPlot[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
    : '';
  const gradId = isInc ? 'edRefinedGradIn' : 'edRefinedGradOut';

  let xTickIndices = [];
  if (scale === 'day') {
    const last = ptsCurAll.length - 1;
    xTickIndices = isMobileViewport
      ? [...new Set([0, Math.round(last * 0.33), Math.round(last * 0.67), last])]
      : [...new Set([0, Math.round(last * 0.25), Math.round(last * 0.5), Math.round(last * 0.75), last])];
  } else {
    xTickIndices = ptsCurAll.map((_, i) => i);
  }

  const encodedPts = escapeHtml(JSON.stringify(ptsCurPlot.map((p) => ({
    idx: p.idx,
    x: Number(p.x.toFixed(1)),
    y: Number(p.y.toFixed(1)),
    val: p.val,
    comp: p.comp,
    label: p.label,
    fullDate: p.fullDate,
    txIds: p.txIds
  }))));
  const encodedCmp = escapeHtml(JSON.stringify(ptsCmpAll.map((p) => ({
    x: Number(p.x.toFixed(1)),
    y: Number(p.y.toFixed(1)),
    val: p.val
  }))));

  return `
    <div class="ed-chart-stage" id="ed-cf-stage" tabindex="0" role="region"
      aria-label="Grafik Arus Kas Periode A vs Periode B ${escapeHtml(curLong)}"
      data-cf-w="${W}" data-cf-is-inc="${isInc ? '1' : '0'}" data-cf-compare="${showCompare ? '1' : '0'}"
      data-cf-comp-label="${escapeHtml(model.compLabel)}" data-cf-currency="${escapeHtml(currency)}"
      data-cf-pts="${encodedPts}" data-cf-cmp="${encodedCmp}">
      <div class="ed-floating-tooltip" id="ed-cf-tooltip" aria-live="polite">
        <div class="ed-ft-date" id="ed-ft-date"></div>
        <div class="ed-ft-val tabular-nums" id="ed-ft-val"></div>
        <div class="ed-ft-delta tabular-nums" id="ed-ft-delta"></div>
      </div>
      <svg class="ed-chart-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="var(--ed-area-top, 0.14)"/>
            <stop offset="62%" stop-color="${color}" stop-opacity="var(--ed-area-mid, 0.03)"/>
            <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${[0, 0.5, 1].map((t) => {
          const y = baselineY - plotH * t;
          const isBase = t === 0;
          return `
            <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"
              stroke="${isBase ? 'var(--ed-hairline-strong)' : 'var(--ed-hairline)'}"
              stroke-width="1"
              ${isBase ? '' : 'stroke-dasharray="2 4" opacity="0.65"'}/>
            <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-tertiary)" font-size="10.5" class="tabular-nums">${t === 0 ? 'Rp0' : escapeHtml(fmtCompactMoney(maxV * t, currency))}</text>
          `;
        }).join('')}
        ${showCompare ? `<path d="${dCmp}" fill="none" stroke="${color}" stroke-opacity="0.32" stroke-width="1.5" stroke-dasharray="4 4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
        <path d="${dFill}" fill="url(#${gradId})"/>
        <path d="${dCur}" fill="none" stroke="${color}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/>
        <line id="ed-cf-guide" x1="0" y1="${padT}" x2="0" y2="${baselineY}" stroke="var(--ed-hairline-strong)" stroke-width="1" opacity="0"/>
        ${showCompare ? `<circle id="ed-cf-cmp-dot" cx="0" cy="0" r="3" fill="var(--bg-canvas)" stroke="${color}" stroke-opacity="0.55" stroke-width="1.5" opacity="0"/>` : ''}
        <circle id="ed-cf-halo" cx="0" cy="0" r="9.5" fill="${color}" fill-opacity="0.16" opacity="0"/>
        <circle id="ed-cf-dot" cx="0" cy="0" r="4.5" fill="var(--bg-canvas)" stroke="${color}" stroke-width="2.25" opacity="0"/>
        ${xTickIndices.map((idx, pos) => {
          const p = ptsCurAll[idx];
          const anchor = pos === 0 ? 'start' : pos === xTickIndices.length - 1 ? 'end' : 'middle';
          const textLabel = scale === 'day'
            ? (pos === xTickIndices.length - 1 ? p.label : p.dayNum)
            : p.label;
          return `<text x="${p.x.toFixed(1)}" y="${H - 5}" text-anchor="${anchor}" fill="var(--text-tertiary)" font-size="10.5" class="tabular-nums">${escapeHtml(textLabel)}</text>`;
        }).join('')}
        <rect id="ed-cf-hit" x="${padL}" y="${padT - 6}" width="${plotW}" height="${plotH + 12}" fill="transparent" style="cursor:crosshair;"/>
      </svg>
    </div>
  `;
}

export function renderCardlessStatisticsPage(domain, ui, analytics, { headerHtml, belowFoldCustomHtml = '', chartWidgetSize = 'md', chartBeforeKpi = false } = {}) {
  const currency = domain.settings.currency || 'IDR';
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const aFilter = ui.analyticsFilter || {};
  const activeSecNav = ui.statsActiveSection || 'sorotan';
  const isMobileViewport = typeof window !== 'undefined' ? window.innerWidth < 640 : true;
  const hasFilterActive = Boolean(analytics.activeFilterCatId || analytics.activeFilterAccId || aFilter.startISO_A || aFilter.startISO_B);

  const curPeriodRange = `${fmtIsoShort(analytics.boundsA.startISO)} – ${fmtIsoShort(analytics.boundsA.endISO)}`;
  const prevPeriodRange = `${fmtIsoShort(analytics.boundsB.startISO)} – ${fmtIsoShort(analytics.boundsB.endISO)}`;
  const curMonthShort = `${MONTHS_SHORT_ID[ui.month]} ${ui.year}`;
  const prevDate = new Date(ui.year, ui.month - 1, 1);
  const prevMonthShort = `${MONTHS_SHORT_ID[prevDate.getMonth()]} ${prevDate.getFullYear()}`;

  // 1. SUMMARY METRICS (100% live from analytics)
  const inc = analytics.current.income;
  const spd = analytics.current.spending;
  const net = analytics.current.total;
  const totalFlow = inc + spd;
  const inPct = totalFlow > 0 ? Math.round((inc / totalFlow) * 100) : 0;
  const outPct = totalFlow > 0 ? (100 - inPct) : 0;
  const saveRate = inc > 0 ? Math.round((net / inc) * 1000) / 10 : null;
  const prevNet = analytics.previous.income - analytics.previous.spending;
  const hasPrevNet = analytics.previous.income > 0 || analytics.previous.spending > 0;

  let summaryDeltaHtml = '<span class="ed-delta-tag is-neutral">Pembanding belum tersedia</span>';
  if (hasPrevNet && prevNet !== 0) {
    const pct = ((net - prevNet) / Math.abs(prevNet)) * 100;
    const sign = pct >= 0 ? '+' : '−';
    summaryDeltaHtml = `<span class="ed-delta-tag ${pct >= 0 ? 'is-pos' : 'is-neg'} tabular-nums">${sign}${Math.abs(pct).toFixed(1).replace('.', ',')}% vs ${escapeHtml(prevMonthShort)}</span>`;
  } else if (hasPrevNet) {
    summaryDeltaHtml = `<span class="ed-delta-tag ${net >= 0 ? 'is-pos' : 'is-neg'} tabular-nums">${escapeHtml(formatMoney(net, currency, { signed: true }))} vs lalu</span>`;
  }

  const kpiInc = getPrivacyDisplay(`+${formatMoney(inc, currency)}`, hideBalances, maskStyle);
  const kpiSpd = getPrivacyDisplay(`−${formatMoney(spd, currency)}`, hideBalances, maskStyle);
  const netFormatted = net === 0 ? formatMoney(0, currency) : formatMoney(net, currency, { signed: true });
  const kpiNet = getPrivacyDisplay(netFormatted, hideBalances, maskStyle);
  const incLong = !hideBalances && kpiInc.text.length >= 14 ? ' is-long-val' : '';
  const spdLong = !hideBalances && kpiSpd.text.length >= 14 ? ' is-long-val' : '';
  const netLong = !hideBalances && kpiNet.text.length >= 14 ? ' is-long-val' : '';
  const netTone = net < 0 ? 'is-net is-neg' : 'is-net';

  // 2. CASH FLOW MODEL
  const cfModel = buildRealCashFlowModel(domain, ui, analytics);
  const cfColor = cfModel.isInc ? 'is-in' : 'is-out';
  let cfDeltaBadge = '<span class="ed-delta-tag is-neutral">Tidak ada aktivitas</span>';
  if (cfModel.curTotal > 0 && (!cfModel.hasCompData || cfModel.compTotal <= 0)) {
    cfDeltaBadge = `<span class="ed-delta-tag is-neutral">Pembanding (${escapeHtml(cfModel.compLabel)}) belum tersedia</span>`;
  } else if (cfModel.curTotal > 0) {
    const diff = cfModel.curTotal - cfModel.compTotal;
    const pct = (diff / cfModel.compTotal) * 100;
    const sign = diff >= 0 ? '+' : '−';
    const pctStr = `${sign}${Math.abs(pct).toFixed(1).replace('.', ',')}%`;
    if (cfModel.isInc) {
      cfDeltaBadge = `<span class="ed-delta-tag ${diff >= 0 ? 'is-pos' : 'is-neg'} tabular-nums">${pctStr} vs ${escapeHtml(cfModel.compLabel)}</span>`;
    } else {
      cfDeltaBadge = `<span class="ed-delta-tag ${diff <= 0 ? 'is-pos' : 'is-neg'} tabular-nums">${pctStr} ${diff <= 0 ? 'lebih hemat' : 'lebih tinggi'} vs ${escapeHtml(cfModel.compLabel)}</span>`;
    }
  }
  const cfPrimaryDisp = getPrivacyDisplay(cfModel.curTotal > 0 ? formatMoney(cfModel.curTotal, currency) : 'Belum ada data', hideBalances, maskStyle);
  const cfSecondaryDisp = getPrivacyDisplay(cfModel.secondaryTotal > 0 ? formatMoney(cfModel.secondaryTotal, currency) : 'Belum tersedia', hideBalances, maskStyle);

  // 3. SOROTAN PERIODE (100% live from analytics)
  const daysA = Math.max(1, analytics.timelineA.length);
  const daysB = Math.max(1, analytics.timelineB.length);
  const avgDaily = Math.round(analytics.avgDailySpending);
  const prevAvgDaily = analytics.previous.spending > 0 ? Math.round(analytics.previous.spending / daysB) : 0;
  const avgDiffPct = prevAvgDaily > 0 ? ((avgDaily - prevAvgDaily) / prevAvgDaily) * 100 : null;
  const deltaSpending = analytics.current.spending - analytics.previous.spending;
  const deltaSpendingPct = analytics.previous.spending > 0 ? (deltaSpending / analytics.previous.spending) * 100 : null;
  const topCat = analytics.byCategory[0] || null;
  const peakDay = analytics.peakDay || null;
  const peakCount = peakDay ? analytics.txListCurrent.filter((t) => t.date === peakDay.date).length : 0;
  const topNotes = (analytics.topNotes || []).slice(0, 5);
  const budgets = analytics.budgetAlerts || [];
  const sorotanOrder = resolveSorotanOrder(domain);
  const sorotanReordering = Boolean(ui.statsSorotanReorder);

  const sorotanCards = {
    avg: {
      cls: 'is-surface',
      title: 'Rata-rata harian',
      body: spd > 0 ? `
        <div class="ed-ins-trend-wrap">
          <div class="ed-ins-metric-body">
            <div class="ed-ins-num-xl tabular-nums">${escapeHtml(formatMoney(avgDaily, currency))}<span class="ed-ins-unit"> /hari</span></div>
            <div class="ed-ins-meta tabular-nums">Total ${escapeHtml(formatMoney(spd, currency))} dalam ${daysA} hari periode aktif</div>
          </div>
          ${buildDailySparklineSvg(analytics.timelineA)}
        </div>
      ` : '<div class="ed-ins-empty">Belum ada pengeluaran periode ini</div>'
    },
    delta: {
      cls: 'is-surface',
      title: 'Vs periode lalu',
      body: (() => {
        if (spd <= 0) return '<div class="ed-ins-empty">Belum ada pengeluaran periode ini</div>';
        if (deltaSpendingPct === null) {
          return `<div class="ed-ins-empty">Pembanding (${escapeHtml(prevMonthShort)}) belum punya data pengeluaran</div>`;
        }
        const isSaving = deltaSpending <= 0;
        const pctLabel = `${isSaving ? '−' : '+'}${Math.abs(deltaSpendingPct).toFixed(1).replace('.', ',')}%`;
        const toneColor = isSaving ? 'var(--semantic-green)' : 'var(--semantic-red)';
        const statusWord = isSaving ? 'lebih hemat' : 'lebih tinggi';
        const diffNominal = `${isSaving ? '−' : '+'}${formatMoney(Math.abs(deltaSpending), currency)}`;
        return `
          <div class="ed-ins-row-split">
            <div class="ed-ins-metric-body">
              <div class="ed-ins-sub" style="margin-top:0;color:${toneColor};">${escapeHtml(diffNominal)} ${statusWord}</div>
              <div class="ed-ins-meta tabular-nums">Periode lalu (${escapeHtml(prevMonthShort)}): ${escapeHtml(formatMoney(analytics.previous.spending, currency))}</div>
            </div>
            <div class="ed-ins-num-xl tabular-nums" style="color:${toneColor};">${pctLabel}</div>
          </div>
        `;
      })()
    },
    topcat: {
      cls: 'is-surface',
      title: 'Kategori terbesar',
      body: topCat ? `
        <div class="ed-ins-row-split">
          <div class="ed-ins-metric-body">
            <div class="ed-ins-sub ed-truncate" style="margin-top:0;">${escapeHtml(topCat.name)}</div>
            <div class="ed-ins-meta tabular-nums">${escapeHtml(formatMoney(topCat.amount, currency))} · ${topCat.count} transaksi</div>
          </div>
          <div class="ed-ins-num-xl tabular-nums">${topCat.pct}%</div>
        </div>
        <div class="ed-prog-track"><div class="ed-prog-fill" style="width:${topCat.pct}%;background:${topCat.color}"></div></div>
      ` : '<div class="ed-ins-empty">Belum ada kategori pengeluaran</div>'
    },
    peak: {
      cls: 'is-surface',
      title: 'Hari terboros',
      body: peakDay ? `
        <div class="ed-ins-row-split">
          <div class="ed-ins-metric-body">
            <div class="ed-ins-sub" style="margin-top:0;">${escapeHtml(fmtIsoShort(peakDay.date))}</div>
            <div class="ed-ins-meta tabular-nums">${peakCount} transaksi · ${(peakDay.amount / Math.max(1, analytics.avgDailySpending)).toFixed(1).replace('.', ',')}× rata-rata harian</div>
          </div>
          <div class="ed-ins-num-lg tabular-nums" style="color:var(--semantic-red);">${escapeHtml(formatMoney(peakDay.amount, currency))}</div>
        </div>
      ` : '<div class="ed-ins-empty">Belum ada hari pengeluaran</div>'
    },
    budget: {
      cls: 'is-surface',
      title: 'Status anggaran',
      body: budgets.length && spd > 0 ? `
        <div class="ed-budget-list">
          ${budgets.slice(0, 3).map((item) => {
            const b = item.budget;
            const statusTxt = item.pct >= 100 ? 'Lewat' : item.pct >= 85 ? 'Hampir' : 'Aman';
            const isWarn = item.pct >= 85;
            const barColor = item.pct >= 100 ? 'var(--semantic-red)' : isWarn ? 'var(--semantic-amber)' : (b.color || 'var(--accent-blue)');
            return `
              <div class="ed-budget-item">
                <div class="ed-budget-top">
                  <span class="ed-budget-name">${escapeHtml(b.name)}</span>
                  <span class="ed-budget-stat tabular-nums ${isWarn ? 'is-warn' : ''}">${item.pct}% · ${statusTxt} · ${escapeHtml(fmtCompactMoney(item.spent, currency))}/${escapeHtml(fmtCompactMoney(item.limit, currency))}</span>
                </div>
                <div class="ed-prog-track"><div class="ed-prog-fill" style="width:${Math.min(100, item.pct)}%;background:${barColor}"></div></div>
              </div>
            `;
          }).join('')}
          ${budgets.length > 3 ? `<div class="ed-ins-more-hint">+${budgets.length - 3} anggaran lain · ketuk untuk detail ›</div>` : ''}
        </div>
      ` : `<div class="ed-ins-empty">${budgets.length ? 'Belum ada pengeluaran terhadap anggaran periode ini' : 'Belum ada anggaran aktif yang diatur'}</div>`
    },
    notes: {
      cls: 'is-surface',
      title: 'Catatan terbesar',
      body: topNotes.length ? `
        <div class="ed-notes-list">
          ${topNotes.slice(0, 3).map((n) => `
            <div class="ed-notes-row">
              <span class="ed-notes-label">${escapeHtml(n.name)}<span class="ed-notes-count tabular-nums">${n.count}x</span></span>
              <span class="ed-notes-amt tabular-nums">${escapeHtml(formatMoney(n.amount, currency))}</span>
            </div>
          `).join('')}
        </div>
      ` : '<div class="ed-ins-empty">Belum ada catatan pengeluaran pada periode ini</div>'
    }
  };

  // 4. CATEGORY ANALYSIS (Real analytics.byCategory / incomeByCategory + Compact Single-Row Filter)
  const catTab = ui.statsCatTab === 'income' ? 'income' : 'spending';
  const catSort = ['amount', 'pct', 'count'].includes(ui.statsCatSort) ? ui.statsCatSort : 'amount';
  const catFilterId = ui.statsLocalCatId || '';
  const allCatItems = catTab === 'income' ? (analytics.incomeByCategory || []) : (analytics.byCategory || []);
  let visibleCats = catFilterId ? allCatItems.filter((c) => c.id === catFilterId) : [...allCatItems];
  if (catSort === 'pct') visibleCats.sort((a, b) => b.pct - a.pct || b.amount - a.amount);
  else if (catSort === 'count') visibleCats.sort((a, b) => b.count - a.count || b.amount - a.amount);
  else visibleCats.sort((a, b) => b.amount - a.amount);
  const maxCatAmt = Math.max(1, ...visibleCats.map((c) => c.amount));

  // 5. WALLET ANALYSIS (Real accounts + getAccountStats + analytics.byWallet + transfers)
  const walletFilterId = ui.statsLocalWalletId || '';
  const activeAccounts = (domain.accounts || []).filter((a) => !a.archived || analytics.allTxListCurrent.some((t) => t.accountId === a.id || t.toAccountId === a.id));
  const selectedAccounts = walletFilterId ? activeAccounts.filter((a) => a.id === walletFilterId) : activeAccounts;
  const walletMap = new Map((analytics.byWallet || []).map((w) => [w.accountId || w.id, w]));
  const accNameMap = new Map((domain.accounts || []).map((a) => [a.id, a.name]));
  const selectedAccIds = new Set(selectedAccounts.map((a) => a.id));
  const visibleTransfers = (analytics.transferTxListCurrent || []).filter((t) => selectedAccIds.has(t.accountId) || selectedAccIds.has(t.toAccountId));

  // 6. PRESERVED TRANSACTION LEDGER (Periode A vs Periode B)
  const txType = ui.analyticsTxType || 'all';
  const listMode = ui.analyticsListMode || 'current';
  const pickRowsByType = (isComp) => {
    if (txType === 'spending') return isComp ? analytics.txListComparison : analytics.txListCurrent;
    if (txType === 'income') return isComp ? analytics.incomeTxListComparison : analytics.incomeTxListCurrent;
    if (txType === 'transfer') return isComp ? analytics.transferTxListComparison : analytics.transferTxListCurrent;
    return isComp ? analytics.allTxListComparison : analytics.allTxListCurrent;
  };
  const currentRows = pickRowsByType(false);
  const comparisonRows = pickRowsByType(true);
  const listRows = listMode === 'comparison' ? comparisonRows : currentRows;
  const sortLabels = { 'date-desc': 'Terbaru', 'date-asc': 'Terlama', 'amount-desc': 'Terbesar', 'amount-asc': 'Terkecil' };
  const maps = createDomainLookupMaps(domain);

  const validTabs = ['sorotan', 'category', 'wallet'];
  const activeTabId = validTabs.includes(activeSecNav) ? activeSecNav : 'sorotan';
  const activeTabIdx = validTabs.indexOf(activeTabId);

  const CAT_MAX_VISIBLE = 4;
  const visibleCatsCompact = visibleCats.slice(0, CAT_MAX_VISIBLE);
  const hiddenCats = visibleCats.slice(CAT_MAX_VISIBLE);
  const hiddenCatsAmt = hiddenCats.reduce((s, c) => s + c.amount, 0);
  const catDensity = visibleCats.length >= 7 ? 'compact' : 'roomy';
  const catSortLabels = { amount: 'Nominal', pct: 'Persentase', count: 'Transaksi' };
  const catTotalAmt = visibleCats.reduce((s, c) => s + (Number(c.amount) || 0), 0);

  const buildCategoryTreemapHtml = (cats) => {
    if (!cats.length) return '';
    const MAX_BOXES = 8;
    let displayItems = [];
    if (cats.length > MAX_BOXES) {
      const head = cats.slice(0, MAX_BOXES - 1);
      const tail = cats.slice(MAX_BOXES - 1);
      const tailAmt = tail.reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const tailPct = catTotalAmt > 0 ? Math.max(1, Math.round((tailAmt / catTotalAmt) * 100)) : 0;
      displayItems = [
        ...head,
        { id: '__all_tail__', name: `+${tail.length} Lainnya`, amount: tailAmt, pct: tailPct, isTail: true }
      ];
    } else {
      displayItems = cats;
    }

    const buckets = displayItems.map((c, idx) => {
      const amt = Number(c.amount) || 0;
      const pctVal = Number(c.pct) || (catTotalAmt > 0 ? Math.max(1, Math.round((amt / catTotalAmt) * 100)) : 0);
      const weight = amt > 0 ? Math.pow(Math.max(pctVal, 1), 0.78) : 1.15;
      return {
        idx,
        id: c.id,
        isTail: Boolean(c.isTail),
        leaf: String(c.name || '').split('›').pop().trim() || c.name || 'Lainnya',
        amt,
        pctVal,
        weight
      };
    });

    const REF_W = 160;
    const REF_H = 100;
    const rects = solveSquareFirstTreemap(buckets, REF_W, REF_H);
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
      const estW = (r.w / REF_W) * 346;
      const estH = (r.h / REF_H) * 218;
      const toneCls = toneForIdx(r.idx);
      const valDisp = getPrivacyDisplay(fmtCompactMoney(r.amt, currency), hideBalances, maskStyle, '••••');
      const showVal = (estW >= 72 && estH >= 44) || (estW >= 66 && estH >= 60);
      const showName = estW >= 42 && estH >= 34;
      const compactStack = showVal && estH < 52;
      let tierCls = 'is-tier-xs';
      if (estW >= 125 && estH >= 96) tierCls = 'is-tier-lg';
      else if (estW >= 82 && estH >= 72) tierCls = 'is-tier-md';
      else if (showVal || (estW >= 56 && estH >= 44)) tierCls = 'is-tier-sm';
      const extraCls = `${compactStack ? ' is-compact-stack' : ''}${!showName ? ' is-pct-only' : ''}`;
      const tapAttr = r.isTail
        ? 'data-ed-open-all-cats="1"'
        : `data-ed-open-cat="${escapeHtml(r.id)}"`;
      return `
        <div class="hw-tm-cell" style="left:${leftPct}%;top:${topPct}%;width:${widthPct}%;height:${heightPct}%;">
          <button type="button" class="hw-tm-box ${toneCls} ${tierCls}${extraCls}" ${tapAttr} aria-label="${escapeHtml(r.leaf)} ${r.pctVal}%">
            ${showName ? `<span class="hw-tm-name">${escapeHtml(r.leaf)}</span>` : ''}
            <div class="hw-tm-foot">
              <div class="hw-tm-pct tabular-nums">${r.pctVal}%</div>
              ${showVal ? `<div class="hw-tm-val tabular-nums${valDisp.cls}"${valDisp.attr}>${valDisp.text}</div>` : ''}
            </div>
          </button>
        </div>`;
    }).join('');

    return `
      <div class="ed-cat-treemap-wrap" data-ed-cat-treemap="1">
        <div class="hw-treemap is-squarified ed-cat-treemap" role="group" aria-label="Treemap kategori ${catTab === 'income' ? 'pemasukan' : 'pengeluaran'}">
          <div class="hw-tm-stage">${cellsHtml}</div>
        </div>
      </div>`;
  };

  const walletReordering = Boolean(ui.statsWalletReorder);
  const visibleWalletsCompact = selectedAccounts.slice(0, 4);
  const hiddenWalletsCount = Math.max(0, selectedAccounts.length - 4);
  const visibleTransfersCompact = visibleTransfers.slice(0, 2);
  const hiddenTransfersCount = Math.max(0, visibleTransfers.length - 2);
  const walletSeriesAll = buildWalletBalanceSeries(domain, selectedAccounts, analytics.boundsA);
  const walletSeriesMap = new Map(walletSeriesAll.map((ws) => [ws.id, ws]));
  const hiddenMwIds = new Set(Array.isArray(ui.statsMwHiddenWallets) ? ui.statsMwHiddenWallets : []);
  const walletWidgetOrder = resolveWalletWidgetOrder(
    domain,
    visibleWalletsCompact.map((a) => a.id),
    visibleTransfers.length > 0
  );
  const visibleWalletAccMap = new Map(visibleWalletsCompact.map((a) => [a.id, a]));

  return `
    <div class="ed-stats-page" data-active-tab="${escapeHtml(activeTabId)}">
      <div class="ed-stats-top-wrap">
        ${headerHtml}
        <div class="ed-stats-subtitle tabular-nums">${escapeHtml(curPeriodRange)} · Periode A</div>
      </div>

      ${hasFilterActive ? `
        <div class="analytics-filter-banner ed-compact-banner">
          <span>Filter aktif diterapkan.</span>
          <button type="button" class="btn-link-blue" data-action="reset-analytics-all-filters">Reset Filter</button>
        </div>
      ` : ''}

      <!-- Clean 3-Tab Segmented Top Navigation (Sorotan · Kategori · Dompet) -->
      <div class="ed-sticky-nav-wrap">
        <nav class="ed-sticky-nav ed-sticky-nav--3" id="ed-stats-nav" role="tablist" aria-label="Navigasi Bagian Statistik" style="--seg-count:3;--seg-idx:${activeTabIdx};">
          <span class="ed-snav-thumb" aria-hidden="true"></span>
          <button type="button" id="ed-tab-sorotan" role="tab" aria-selected="${activeTabId === 'sorotan'}" aria-controls="stats-sec-sorotan" class="ed-snav-item ${activeTabId === 'sorotan' ? 'is-active' : ''}" data-ed-nav-sec="sorotan">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/></svg>
            <span>Sorotan</span>
          </button>
          <button type="button" id="ed-tab-category" role="tab" aria-selected="${activeTabId === 'category'}" aria-controls="stats-sec-category" class="ed-snav-item ${activeTabId === 'category' ? 'is-active' : ''}" data-ed-nav-sec="category">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="8" height="10" rx="2"/><rect x="13" y="3" width="8" height="6" rx="2"/><rect x="13" y="11" width="8" height="10" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/></svg>
            <span>Kategori</span>
          </button>
          <button type="button" id="ed-tab-wallet" role="tab" aria-selected="${activeTabId === 'wallet'}" aria-controls="stats-sec-wallet" class="ed-snav-item ${activeTabId === 'wallet' ? 'is-active' : ''}" data-ed-nav-sec="wallet">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M16 12h2"/></svg>
            <span>Dompet</span>
          </button>
        </nav>
      </div>

      <!-- Three Independent Full-Screen Views Stage -->
      <div class="ed-view-stage" id="ed-view-stage">
        <div class="ed-stats-secondary" data-stats-fold="secondary">
          <!-- 1. SOROTAN PERIODE (4 Sinyal Boros/Aman + Status Anggaran, Reorderable) -->
          <section class="ed-sec-block ed-view-panel ${activeTabId === 'sorotan' ? 'is-active' : ''}" id="stats-sec-sorotan" data-ed-view="sorotan" data-stats-sec="sorotan" data-stats-widget="highlights" role="tabpanel" aria-labelledby="ed-tab-sorotan" ${activeTabId === 'sorotan' ? '' : 'hidden'}>
            <div class="ed-sec-head ed-sorotan-head-compact" data-ed-stagger="0">
              <div>
                <h2 class="ed-sorotan-heading">Sorotan Periode</h2>
                <div class="ed-sec-sub tabular-nums">${sorotanReordering ? 'Seret widget untuk memindahkan urutan' : `${analytics.txListCurrent.length} pengeluaran · ${analytics.transferTxListCurrent.length} transfer dipisahkan`}</div>
              </div>
              ${sorotanReordering ? '<button type="button" class="ed-done-pill" data-action="toggle-sorotan-reorder">Selesai</button>' : `<button type="button" class="ed-period-inline" data-action="open-analytics-range" aria-label="Pilih periode analitik">${escapeHtml(curMonthShort)} ▾</button>`}
            </div>
            <div class="ed-sorotan-grid urp-reorder-grid ${sorotanReordering ? 'is-reordering' : ''}" data-sorotan-grid>
              ${sorotanOrder.map((id, idx) => {
                const card = sorotanCards[id];
                if (!card) return '';
                const stag = Math.min(4, idx + 1);
                return `
                  <div class="ed-ins-item urp-reorder-item ${card.cls}" data-ed-stagger="${stag}" data-sorotan-drag-item="${id}" role="button" tabindex="0" data-ed-insight="${id}" aria-label="${escapeHtml(card.title)}">
                    <div class="ed-ins-head">
                      <h3 class="ed-ins-title">${escapeHtml(card.title)}</h3>
                      <span class="ed-jiggle-grip" aria-hidden="true"><span></span><span></span><span></span></span>
                    </div>
                    ${card.body}
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <!-- 2. ANALISIS KATEGORI (Interactive Squarified Treemap + Top Summary) -->
          <section class="ed-sec-block ed-view-panel ${activeTabId === 'category' ? 'is-active' : ''}" id="stats-sec-category" data-ed-view="category" data-stats-sec="category" role="tabpanel" aria-labelledby="ed-tab-category" ${activeTabId === 'category' ? '' : 'hidden'}>
            <div class="ed-cat-controls" data-ed-stagger="0">
              <div class="ed-seg" role="tablist" aria-label="Tipe Kategori">
                <button type="button" class="${catTab === 'spending' ? 'is-active' : ''}" data-ed-cat-tab="spending">Pengeluaran</button>
                <button type="button" class="${catTab === 'income' ? 'is-active' : ''}" data-ed-cat-tab="income">Pemasukan</button>
              </div>
              <div class="ed-cat-ctrl-right">
                <button type="button" class="ed-period-inline" data-action="open-analytics-range" aria-label="Pilih periode kategori">${escapeHtml(curMonthShort)} ▾</button>
                <div class="urp-sort-wrap">
                  <button type="button" class="urp-sort-icon-btn ${ui.statsCatSortOpen ? 'is-open' : ''}" data-action="toggle-cat-sort-menu" aria-label="Urutkan Kategori (${catSortLabels[catSort]})" aria-haspopup="menu" aria-expanded="${Boolean(ui.statsCatSortOpen)}" title="Urut: ${catSortLabels[catSort]}">
                    ${icon('sort', { size: 15 })}
                  </button>
                  ${ui.statsCatSortOpen ? `
                    <div class="urp-sort-menu" role="menu" aria-label="Urutkan Kategori">
                      ${[['amount', 'Nominal'], ['pct', 'Persentase'], ['count', 'Transaksi']].map(([val, lbl]) => `
                        <button type="button" class="urp-sort-menu-item ${catSort === val ? 'is-active' : ''}" role="menuitemradio" aria-checked="${catSort === val}" data-ed-cat-sort-opt="${val}">
                          <span>${lbl}</span>${catSort === val ? '<span class="urp-sort-check" aria-hidden="true">✓</span>' : ''}
                        </button>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              </div>
            </div>
            <div class="ed-cat-stage" data-cat-density="${catDensity}" data-cat-count="${visibleCats.length}">
              ${visibleCats.length === 0
                ? `<div class="ed-open-notice" data-ed-stagger="1">Belum ada kategori <strong>${catTab === 'income' ? 'pemasukan' : 'pengeluaran'}</strong> pada periode ini.</div>`
                : `
                  <div class="ed-cat-tm-block" data-ed-stagger="1">
                    <div class="ed-cat-tm-meta tabular-nums">
                      <span>Total ${catTab === 'income' ? 'Pemasukan' : 'Pengeluaran'}</span>
                      <strong>${escapeHtml(formatMoney(catTotalAmt, currency))}</strong>
                    </div>
                    ${buildCategoryTreemapHtml(visibleCats)}
                  </div>
                  <div class="ed-hbar-list ed-cat-mini-list" data-ed-stagger="2" data-cat-density="${catDensity}" data-cat-count="${visibleCats.length}">
                    ${visibleCatsCompact.map((c) => `
                      <button type="button" class="ed-hbar-row" data-ed-open-cat="${escapeHtml(c.id)}">
                        <div class="ed-hbar-top">
                          <span class="ed-hbar-name"><span class="ed-dot-sm" style="background:${c.color}"></span><span class="ed-truncate">${escapeHtml(c.name)}</span><span class="ed-hbar-count tabular-nums">${c.count}x</span></span>
                          <span class="ed-hbar-val tabular-nums">${escapeHtml(formatMoney(c.amount, currency))} <span>· ${c.pct}%</span></span>
                        </div>
                        <div class="ed-hbar-track"><div class="ed-hbar-fill" style="width:${Math.max(4, Math.round((c.amount / maxCatAmt) * 100))}%;background:${c.color}"></div></div>
                      </button>
                    `).join('')}
                  </div>
                  <button type="button" class="ed-more-sheet-row ed-cat-full-btn" data-ed-stagger="3" data-ed-open-all-cats="1">
                    ${hiddenCats.length > 0
                      ? `<span>+${hiddenCats.length} kategori lainnya · <strong class="tabular-nums">${escapeHtml(formatMoney(hiddenCatsAmt, currency))}</strong></span><span class="ed-more-sheet-cta">Lihat Semua ›</span>`
                      : `<span>Semua kategori (${visibleCats.length})</span><span class="ed-more-sheet-cta">Tampilan Penuh ›</span>`}
                  </button>
                `
              }
            </div>
          </section>

          <!-- 5. ANALISIS DOMPET (Independent Full-Screen View — All Widgets Unified Reorderable) -->
          <section class="ed-sec-block ed-view-panel ${activeTabId === 'wallet' ? 'is-active' : ''}" id="stats-sec-wallet" data-ed-view="wallet" data-stats-sec="wallet" role="tabpanel" aria-labelledby="ed-tab-wallet" ${activeTabId === 'wallet' ? '' : 'hidden'}>
            <div class="ed-sec-head ed-wallet-head-compact" data-ed-stagger="0">
              <div>
                <h2 class="ed-sorotan-heading">Dompet</h2>
                <div class="ed-sec-sub tabular-nums">${walletReordering ? 'Seret widget untuk memindahkan urutan' : `${selectedAccounts.length} dompet${visibleTransfers.length ? ` · ${visibleTransfers.length} perpindahan` : ''}`}</div>
              </div>
              ${walletReordering ? '<button type="button" class="ed-done-pill" data-action="toggle-wallet-reorder">Selesai</button>' : ''}
            </div>
            <div class="ed-desktop-chips" data-ed-stagger="0">
              <button type="button" class="ed-chip ${!walletFilterId ? 'is-active' : ''}" data-ed-wallet-chip="">Semua Dompet</button>
              ${activeAccounts.map((a) => `
                <button type="button" class="ed-chip ${walletFilterId === a.id ? 'is-active' : ''}" data-ed-wallet-chip="${escapeHtml(a.id)}">
                  <span class="ed-dot-sm" style="background:${a.color || 'var(--accent-blue)'}"></span>${escapeHtml(a.name)}${a.archived ? ' (Arsip)' : ''}
                </button>
              `).join('')}
            </div>
            <div class="ed-wallet-stack urp-reorder-grid ${walletReordering ? 'is-reordering' : ''}" data-wallet-grid>
              ${walletWidgetOrder.map((wKey, idx) => {
                const stag = Math.min(4, idx + 1);
                if (wKey === 'block:chart') {
                  return `
                    <div class="ed-mw-chart-block urp-reorder-item" data-ed-stagger="${stag}" data-wallet-drag-item="block:chart">
                      <div class="ed-mw-head">
                        <span class="ed-sub-group-title" style="margin:0;">Perubahan Saldo</span>
                        <button type="button" class="ed-text-action" data-ed-open-wallet-balance="1" data-no-reorder-hold="1">Perbesar ›</button>
                      </div>
                      ${buildMultiWalletBalanceSvg(walletSeriesAll, currency, hiddenMwIds, isMobileViewport ? 346 : 520, isMobileViewport ? 104 : 148)}
                      ${walletSeriesAll.length > 1 ? `
                        <div class="ed-mw-legend">
                          ${walletSeriesAll.map((ws) => `
                            <button type="button" class="ed-mw-leg-btn ${hiddenMwIds.has(ws.id) ? 'is-off' : ''}" data-ed-mw-toggle="${escapeHtml(ws.id)}" data-no-reorder-hold="1">
                              <span class="ed-dot-sm" style="background:${ws.color}"></span><span>${escapeHtml(ws.name)}</span>
                            </button>
                          `).join('')}
                        </div>
                      ` : ''}
                    </div>
                  `;
                }
                if (wKey === 'block:transfers') {
                  if (!visibleTransfers.length) return '';
                  return `
                    <div class="ed-transfer-block urp-reorder-item" data-ed-stagger="${stag}" data-wallet-drag-item="block:transfers">
                      <div class="ed-sub-group-title">Perpindahan Antar-Wallet</div>
                      ${visibleTransfersCompact.map((t) => `
                        <div class="ed-transfer-row">
                          <span class="ed-truncate">${escapeHtml(accNameMap.get(t.accountId) || 'Dompet')} → ${escapeHtml(accNameMap.get(t.toAccountId) || 'Dompet')}</span>
                          <strong class="tabular-nums">${escapeHtml(formatMoney(t.amount, currency))}</strong>
                        </div>
                      `).join('')}
                      ${hiddenTransfersCount > 0 ? `
                        <button type="button" class="ed-more-sheet-row" data-ed-open-txlist="transfer" data-no-reorder-hold="1">
                          <span>+${hiddenTransfersCount} transfer lainnya</span>
                          <span class="ed-more-sheet-cta">Lihat Semua ›</span>
                        </button>
                      ` : ''}
                    </div>
                  `;
                }
                if (wKey.startsWith('wallet:')) {
                  const accId = wKey.slice(7);
                  const a = visibleWalletAccMap.get(accId);
                  if (!a) return '';
                  const st = getAccountStats(domain, a.id);
                  const wPeriod = walletMap.get(a.id) || { income: 0, spending: 0, count: 0 };
                  const ws = walletSeriesMap.get(a.id);
                  const accentCol = ws?.color || a.color || 'var(--accent-blue)';
                  const balDisp = getPrivacyDisplay(formatMoney(st.balance, currency), hideBalances, maskStyle);
                  return `
                    <button type="button" class="ed-wallet-row urp-reorder-item" data-ed-stagger="${stag}" data-ed-open-wallet="${escapeHtml(a.id)}" data-wallet-drag-item="wallet:${escapeHtml(a.id)}">
                      <div class="ed-w-left">
                        <span class="ed-w-accent" style="background:${accentCol}"></span>
                        <div class="ed-w-info">
                          <div class="ed-w-name">${escapeHtml(a.name)}${a.archived ? ' <span class="ed-archive-tag">Arsip</span>' : ''}</div>
                          <div class="ed-w-meta tabular-nums">${wPeriod.count} aktivitas periode ini</div>
                        </div>
                      </div>
                      <div class="ed-w-mid">
                        ${ws ? buildWalletMiniSparkSvg(ws.points, accentCol) : ''}
                      </div>
                      <div class="ed-w-right tabular-nums">
                        <div class="ed-w-bal${balDisp.cls}"${balDisp.attr}>${balDisp.text}</div>
                        <div class="ed-w-io"><span class="is-in">+${escapeHtml(fmtCompactMoney(wPeriod.income, currency))}</span> · <span class="is-out">−${escapeHtml(fmtCompactMoney(wPeriod.spending, currency))}</span></div>
                      </div>
                    </button>
                  `;
                }
                return '';
              }).join('')}
              ${selectedAccounts.length === 0 ? '<div class="ed-open-notice">Belum ada dompet aktif.</div>' : ''}
              ${hiddenWalletsCount > 0 ? `
                <button type="button" class="ed-more-sheet-row" data-ed-open-all-wallets="1">
                  <span>+${hiddenWalletsCount} dompet lainnya</span>
                  <span class="ed-more-sheet-cta">Lihat Semua ›</span>
                </button>
              ` : ''}
            </div>
          </section>

          <!-- Preserved Transaction Ledger & Custom Widgets Anchor (non-scrolling modal trigger on mobile) -->
          <div class="ed-auxiliary-anchor" data-stats-widget="txlist" hidden>
            ${belowFoldCustomHtml}
          </div>
        </div>
      </div>

      ${renderStatsDetailSheet(domain, ui, analytics, maps, hideBalances)}
    </div>
  `;
}

function renderStatsDetailSheet(domain, ui, analytics, maps, hideBalances) {
  const sheet = ui.statsDetailSheet;
  if (!sheet) return '';
  const currency = domain.settings.currency || 'IDR';
  const allById = new Map((domain.transactions || []).map((t) => [t.id, t]));
  const curPeriodRange = `${fmtIsoShort(analytics.boundsA.startISO)} – ${fmtIsoShort(analytics.boundsA.endISO)}`;
  const prevPeriodRange = `${fmtIsoShort(analytics.boundsB.startISO)} – ${fmtIsoShort(analytics.boundsB.endISO)}`;

  let title = 'Detail Statistik';
  let kpis = [];
  let desc = '';
  let txs = [];

  if (sheet.kind === 'day') {
    const isInc = Boolean(sheet.isInc);
    title = `Detail ${isInc ? 'Pemasukan' : 'Pengeluaran'} · ${sheet.fullDate || sheet.label || ''}`;
    txs = (sheet.txIds || []).map((id) => allById.get(id)).filter(Boolean);
    kpis = [
      { label: `Total ${sheet.label || ''}`, val: formatMoney(sheet.val || 0, currency) },
      { label: 'Jumlah Transaksi', val: `${txs.length} transaksi` }
    ];
    desc = `Transaksi aktual ${isInc ? 'pemasukan' : 'pengeluaran'} yang tercatat pada ${sheet.fullDate || sheet.label || 'tanggal ini'}.`;
  } else if (sheet.kind === 'insight') {
    const id = sheet.id;
    const daysA = Math.max(1, analytics.timelineA.length);
    const daysB = Math.max(1, analytics.timelineB.length);
    if (id === 'avg') {
      title = 'Rata-rata pengeluaran harian';
      txs = analytics.txListCurrent;
      kpis = [
        { label: `Rata-rata (${daysA} hari)`, val: formatMoney(Math.round(analytics.avgDailySpending), currency) },
        { label: 'Total pengeluaran', val: formatMoney(analytics.current.spending, currency) },
        { label: `Pembanding (${daysB} hari)`, val: analytics.previous.spending > 0 ? `${formatMoney(Math.round(analytics.previous.spending / daysB), currency)}/hari` : 'Belum tersedia' },
        { label: 'Transfer dipisahkan', val: `${analytics.transferTxListCurrent.length} transaksi` }
      ];
      desc = `Total pengeluaran (${formatMoney(analytics.current.spending, currency)}) dibagi ${daysA} hari pada ${curPeriodRange}. Transfer internal tidak dihitung.`;
    } else if (id === 'delta') {
      const delta = analytics.current.spending - analytics.previous.spending;
      const pct = analytics.previous.spending > 0 ? (delta / analytics.previous.spending) * 100 : null;
      title = 'Perubahan pengeluaran vs pembanding';
      txs = analytics.txListCurrent;
      kpis = [
        { label: 'Periode aktif', val: formatMoney(analytics.current.spending, currency) },
        { label: 'Periode pembanding', val: analytics.previous.spending > 0 ? formatMoney(analytics.previous.spending, currency) : 'Belum tersedia' },
        { label: 'Selisih nominal', val: analytics.previous.spending > 0 ? formatMoney(delta, currency, { signed: true }) : 'Belum tersedia' },
        { label: 'Selisih persentase', val: pct !== null ? `${delta <= 0 ? '−' : '+'}${Math.abs(pct).toFixed(1).replace('.', ',')}%` : 'Belum tersedia' }
      ];
      desc = `Perbandingan murni total pengeluaran ${curPeriodRange} terhadap ${prevPeriodRange}.`;
    } else if (id === 'topcat') {
      const top = analytics.byCategory[0];
      title = top ? `Kategori terbesar: ${top.name}` : 'Kategori terbesar';
      txs = top ? analytics.txListCurrent.filter((t) => (t.categoryId || 'cat_sys_others') === top.id) : [];
      kpis = top ? [
        { label: 'Total kategori', val: formatMoney(top.amount, currency) },
        { label: 'Proporsi', val: `${top.pct}% dari pengeluaran` },
        { label: 'Transaksi', val: `${top.count} transaksi` },
        { label: 'Rata-rata / trx', val: formatMoney(Math.round(top.amount / Math.max(1, top.count)), currency) }
      ] : [];
      desc = 'Kategori pengeluaran peringkat pertama pada periode aktif.';
    } else if (id === 'peak') {
      const pk = analytics.peakDay;
      title = pk ? `Hari terboros · ${fmtIsoShort(pk.date)}` : 'Hari terboros';
      txs = pk ? analytics.txListCurrent.filter((t) => t.date === pk.date) : [];
      kpis = pk ? [
        { label: 'Total tanggal ini', val: formatMoney(pk.amount, currency) },
        { label: 'Transaksi', val: `${txs.length} transaksi` },
        { label: 'Rasio vs harian', val: `${(pk.amount / Math.max(1, analytics.avgDailySpending)).toFixed(1).replace('.', ',')}×` },
        { label: 'Tanggal', val: pk.date }
      ] : [];
      desc = 'Tanggal dengan akumulasi pengeluaran tertinggi pada periode aktif.';
    } else if (id === 'budget') {
      const bAlerts = analytics.budgetAlerts || [];
      const spent = bAlerts.reduce((s, b) => s + b.spent, 0);
      const limit = bAlerts.reduce((s, b) => s + b.limit, 0);
      const trackedCats = new Set((domain.categories || []).filter((c) => c.budgetId).map((c) => c.id));
      txs = analytics.txListCurrent.filter((t) => trackedCats.has(t.categoryId) || bAlerts.some((b) => b.budget.id === t.budgetId));
      title = 'Status anggaran periode';
      kpis = [
        { label: 'Total terpakai', val: formatMoney(spent, currency) },
        { label: 'Total batas', val: formatMoney(limit, currency) },
        { label: 'Sisa anggaran', val: formatMoney(limit - spent, currency) },
        { label: 'Jumlah anggaran', val: `${bAlerts.length} aktif` }
      ];
      desc = 'Progres anggaran aktual pada rentang periode aktif.';
    } else if (id === 'notes') {
      const notes = (analytics.topNotes || []).slice(0, 5);
      const catMap = new Map((domain.categories || []).map((c) => [c.id, c.name]));
      txs = analytics.txListCurrent.filter((t) => notes.some((n) => n.name === (t.note || catMap.get(t.categoryId) || 'Others')));
      title = 'Catatan pengeluaran terbesar';
      kpis = [
        { label: 'Top catatan', val: notes[0] ? notes[0].name : '-' },
        { label: 'Transaksi terkait', val: `${txs.length} transaksi` }
      ];
      desc = 'Maksimal 5 catatan pengeluaran terbesar berdasarkan akumulasi nominal periode aktif.';
    }
  } else if (sheet.kind === 'category') {
    const isInc = sheet.catTab === 'income';
    const list = isInc ? (analytics.incomeByCategory || []) : (analytics.byCategory || []);
    const c = list.find((x) => x.id === sheet.catId);
    title = c ? `${c.name} (${isInc ? 'Pemasukan' : 'Pengeluaran'})` : 'Detail Kategori';
    const srcTxs = isInc ? analytics.incomeTxListCurrent : analytics.txListCurrent;
    txs = c ? srcTxs.filter((t) => (t.categoryId || 'cat_sys_others') === c.id) : [];
    kpis = c ? [
      { label: 'Total Nominal', val: formatMoney(c.amount, currency) },
      { label: 'Kontribusi', val: `${c.pct}%` },
      { label: 'Transaksi', val: `${c.count} transaksi` },
      { label: 'Rata-rata / trx', val: formatMoney(Math.round(c.amount / Math.max(1, c.count)), currency) }
    ] : [];
    desc = c ? `Seluruh transaksi berkategori ${c.name} pada periode aktif.` : '';
  } else if (sheet.kind === 'wallet') {
    const acc = (domain.accounts || []).find((a) => a.id === sheet.walletId);
    title = acc ? `Detail Dompet · ${acc.name}` : 'Detail Dompet';
    txs = acc ? analytics.allTxListCurrent.filter((t) => t.accountId === acc.id || t.toAccountId === acc.id) : [];
    const st = acc ? getAccountStats(domain, acc.id) : { balance: 0 };
    kpis = acc ? [
      { label: 'Saldo Saat Ini', val: formatMoney(st.balance, currency) },
      { label: 'Aktivitas Periode', val: `${txs.length} transaksi` }
    ] : [];
    desc = acc ? `Seluruh transaksi terkait dompet ${acc.name} pada periode aktif.` : '';
  } else if (sheet.kind === 'txlist') {
    const txType = ui.analyticsTxType || 'all';
    const listMode = ui.analyticsListMode || 'current';
    const pickRows = (isComp) => {
      if (txType === 'spending') return isComp ? analytics.txListComparison : analytics.txListCurrent;
      if (txType === 'income') return isComp ? analytics.incomeTxListComparison : analytics.incomeTxListCurrent;
      if (txType === 'transfer') return isComp ? analytics.transferTxListComparison : analytics.transferTxListCurrent;
      return isComp ? analytics.allTxListComparison : analytics.allTxListCurrent;
    };
    const curRows = pickRows(false);
    const cmpRows = pickRows(true);
    const rows = listMode === 'comparison' ? cmpRows : curRows;
    const sortLabels = { 'date-desc': 'Terbaru', 'date-asc': 'Terlama', 'amount-desc': 'Terbesar', 'amount-asc': 'Terkecil' };
    return `
      <div class="sheet-backdrop sheet-backdrop--bottom" data-action="close-stats-detail-sheet">
        <section class="urp-modal-card ed-detail-sheet" role="dialog" aria-modal="true" aria-label="Daftar Transaksi Periode">
          <div class="urp-modal-header">
            <div style="width:44px"></div>
            <h3 class="subpage-title">Daftar Transaksi</h3>
            <button type="button" class="manual-cancel-btn" data-action="close-stats-detail-sheet">Tutup</button>
          </div>
          <div class="urp-modal-body urp-modal-body--scroll">
            <div class="analytics-list-header" style="margin-bottom:8px;">
              <span class="ed-sec-kicker">${escapeHtml(curPeriodRange)}</span>
              <div class="analytics-filter-icons">
                <button type="button" class="circle-filter-btn ${analytics.activeFilterCatId ? 'is-active' : ''}" data-action="open-analytics-filter-cat" aria-label="Filter kategori">${icon('filter', { size: 14 })}</button>
                <button type="button" class="circle-filter-btn ${analytics.activeFilterAccId ? 'is-active' : ''}" data-action="open-analytics-filter-acc" aria-label="Filter akun">${icon('wallet', { size: 14 })}</button>
                <button type="button" class="urp-sort-icon-btn" data-action="cycle-analytics-sort" aria-label="Urutkan (${sortLabels[ui.analyticsFilter?.sortBy || 'date-desc']})" title="Urut: ${sortLabels[ui.analyticsFilter?.sortBy || 'date-desc']}">${icon('sort', { size: 15 })}</button>
              </div>
            </div>
            <div class="wc-chip-row" style="margin:6px 0 8px;">
              ${[['all', 'Semua'], ['spending', 'Pengeluaran'], ['income', 'Pemasukan'], ['transfer', 'Transfer']].map(([id, label]) => `
                <button type="button" class="wc-filter-chip ${txType === id ? 'is-active' : ''}" data-analytics-tx-type="${id}">${label}</button>
              `).join('')}
            </div>
            <div class="segmented" role="tablist" style="width:100%;margin:6px 0 10px;">
              <button type="button" class="seg-btn ${listMode === 'current' ? 'is-active' : ''}" data-analytics-list="current" style="font-size:12.5px;font-weight:600;">Saat Ini (${curRows.length})</button>
              <button type="button" class="seg-btn ${listMode === 'comparison' ? 'is-active' : ''}" data-analytics-list="comparison" style="font-size:12.5px;font-weight:600;">Perbandingan (${cmpRows.length})</button>
            </div>
            ${rows.length === 0
              ? '<p class="tx-meta" style="text-align:center;padding:18px 0;">Tidak ada transaksi pada periode &amp; filter ini.</p>'
              : `<div class="tx-flat-list">${rows.map((tx) => renderTransactionRow(tx, domain, maps, null, hideBalances)).join('')}</div>`
            }
          </div>
        </section>
      </div>
    `;
  } else if (sheet.kind === 'all-categories') {
    const isInc = ui.statsCatTab === 'income';
    const catSort = ['amount', 'pct', 'count'].includes(ui.statsCatSort) ? ui.statsCatSort : 'amount';
    const list = [...(isInc ? (analytics.incomeByCategory || []) : (analytics.byCategory || []))];
    if (catSort === 'pct') list.sort((a, b) => b.pct - a.pct || b.amount - a.amount);
    else if (catSort === 'count') list.sort((a, b) => b.count - a.count || b.amount - a.amount);
    else list.sort((a, b) => b.amount - a.amount);
    const maxAmt = Math.max(1, ...list.map((c) => c.amount));
    return `
      <div class="sheet-backdrop sheet-backdrop--bottom" data-action="close-stats-detail-sheet">
        <section class="urp-modal-card ed-detail-sheet" role="dialog" aria-modal="true" aria-label="Semua Kategori">
          <div class="urp-modal-header">
            <div style="width:44px"></div>
            <h3 class="subpage-title">Semua Kategori (${list.length})</h3>
            <button type="button" class="manual-cancel-btn" data-action="close-stats-detail-sheet">Tutup</button>
          </div>
          <div class="urp-modal-body urp-modal-body--scroll">
            <div class="ed-hbar-list">
              ${list.map((c) => `
                <button type="button" class="ed-hbar-row" data-ed-open-cat="${escapeHtml(c.id)}">
                  <div class="ed-hbar-top">
                    <span class="ed-hbar-name"><span class="ed-dot-sm" style="background:${c.color}"></span><span>${escapeHtml(c.name)}</span><span class="ed-hbar-count tabular-nums">${c.count}x</span></span>
                    <span class="ed-hbar-val tabular-nums">${escapeHtml(formatMoney(c.amount, currency))} <span>· ${c.pct}%</span></span>
                  </div>
                  <div class="ed-hbar-track"><div class="ed-hbar-fill" style="width:${Math.max(4, Math.round((c.amount / maxAmt) * 100))}%;background:${c.color}"></div></div>
                </button>
              `).join('')}
            </div>
          </div>
        </section>
      </div>
    `;
  } else if (sheet.kind === 'wallet-balance') {
    const activeAccounts = (domain.accounts || []).filter((a) => !a.archived || analytics.allTxListCurrent.some((t) => t.accountId === a.id || t.toAccountId === a.id));
    const series = buildWalletBalanceSeries(domain, activeAccounts, analytics.boundsA);
    const hidden = new Set(Array.isArray(ui.statsMwHiddenWallets) ? ui.statsMwHiddenWallets : []);
    return `
      <div class="sheet-backdrop sheet-backdrop--bottom" data-action="close-stats-detail-sheet">
        <section class="urp-modal-card ed-detail-sheet" role="dialog" aria-modal="true" aria-label="Perubahan Saldo Multi-Wallet">
          <div class="urp-modal-header">
            <div style="width:44px"></div>
            <h3 class="subpage-title">Perubahan Saldo</h3>
            <button type="button" class="manual-cancel-btn" data-action="close-stats-detail-sheet">Tutup</button>
          </div>
          <div class="urp-modal-body urp-modal-body--scroll">
            ${buildMultiWalletBalanceSvg(series, currency, hidden, 346, 172)}
            <div class="ed-wallet-stack" style="margin-top:12px;">
              ${series.map((ws) => {
                const diff = ws.endBalance - ws.startBalance;
                return `
                  <div class="ed-transfer-row">
                    <span class="ed-hbar-name"><span class="ed-dot-sm" style="background:${ws.color}"></span><span>${escapeHtml(ws.name)}</span></span>
                    <span class="tabular-nums" style="text-align:right;">
                      <strong>${escapeHtml(formatMoney(ws.endBalance, currency))}</strong>
                      <div class="ed-w-meta" style="color:${diff >= 0 ? 'var(--semantic-green)' : 'var(--semantic-red)'};">${escapeHtml(formatMoney(diff, currency, { signed: true }))}</div>
                    </span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </section>
      </div>
    `;
  } else if (sheet.kind === 'all-wallets') {
    const activeAccounts = (domain.accounts || []).filter((a) => !a.archived || analytics.allTxListCurrent.some((t) => t.accountId === a.id || t.toAccountId === a.id));
    const walletMap = new Map((analytics.byWallet || []).map((w) => [w.accountId || w.id, w]));
    return `
      <div class="sheet-backdrop sheet-backdrop--bottom" data-action="close-stats-detail-sheet">
        <section class="urp-modal-card ed-detail-sheet" role="dialog" aria-modal="true" aria-label="Semua Dompet">
          <div class="urp-modal-header">
            <div style="width:44px"></div>
            <h3 class="subpage-title">Semua Dompet (${activeAccounts.length})</h3>
            <button type="button" class="manual-cancel-btn" data-action="close-stats-detail-sheet">Tutup</button>
          </div>
          <div class="urp-modal-body urp-modal-body--scroll">
            <div class="ed-wallet-stack">
              ${activeAccounts.map((a) => {
                const st = getAccountStats(domain, a.id);
                const wPeriod = walletMap.get(a.id) || { income: 0, spending: 0, count: 0 };
                return `
                  <button type="button" class="ed-wallet-row" data-ed-open-wallet="${escapeHtml(a.id)}">
                    <div class="ed-w-left">
                      <span class="ed-w-accent" style="background:${a.color || 'var(--accent-blue)'}"></span>
                      <div>
                        <div class="ed-w-name">${escapeHtml(a.name)}${a.archived ? ' <span class="ed-archive-tag">Arsip</span>' : ''}</div>
                        <div class="ed-w-meta tabular-nums">${wPeriod.count} aktivitas periode ini</div>
                      </div>
                    </div>
                    <div class="ed-w-right tabular-nums">
                      <div class="ed-w-bal">${escapeHtml(formatMoney(st.balance, currency))}</div>
                      <div class="ed-w-io"><span class="is-in">+${escapeHtml(fmtCompactMoney(wPeriod.income, currency))}</span> · <span class="is-out">−${escapeHtml(fmtCompactMoney(wPeriod.spending, currency))}</span></div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </section>
      </div>
    `;
  }

  return `
    <div class="sheet-backdrop sheet-backdrop--bottom" data-action="close-stats-detail-sheet">
      <section class="urp-modal-card ed-detail-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="urp-modal-header">
          <div style="width:44px"></div>
          <h3 class="subpage-title">${escapeHtml(title)}</h3>
          <button type="button" class="manual-cancel-btn" data-action="close-stats-detail-sheet">Tutup</button>
        </div>
        <div class="urp-modal-body urp-modal-body--scroll">
          ${kpis.length ? `
            <div class="ed-sheet-kpis">
              ${kpis.map((k) => `<div class="ed-sheet-kpi"><small>${escapeHtml(k.label)}</small><strong class="tabular-nums">${escapeHtml(k.val)}</strong></div>`).join('')}
            </div>
          ` : ''}
          ${desc ? `<p class="tx-meta" style="margin:0 0 12px;line-height:1.45;">${escapeHtml(desc)}</p>` : ''}
          <div class="ed-sub-group-title" style="margin-bottom:6px;">Transaksi Pendukung (${txs.length})</div>
          ${txs.length === 0
            ? '<p class="tx-meta" style="padding:12px 0;">Tidak ada transaksi terkait.</p>'
            : `<div class="tx-flat-list">${txs.map((tx) => renderTransactionRow(tx, domain, maps, null, hideBalances)).join('')}</div>`
          }
        </div>
      </section>
    </div>
  `;
}

export function bindStatisticsEditorialInteractions(root, { onOpenDaySheet } = {}) {
  const stage = root.querySelector('#ed-cf-stage');
  if (!stage) return;
  const hit = stage.querySelector('#ed-cf-hit');
  const tip = stage.querySelector('#ed-cf-tooltip');
  const guide = stage.querySelector('#ed-cf-guide');
  const halo = stage.querySelector('#ed-cf-halo');
  const dot = stage.querySelector('#ed-cf-dot');
  const cmpDot = stage.querySelector('#ed-cf-cmp-dot');
  if (!hit || !tip) return;

  let pts = [];
  let cmpPts = [];
  try { pts = JSON.parse(stage.dataset.cfPts || '[]'); } catch {}
  try { cmpPts = JSON.parse(stage.dataset.cfCmp || '[]'); } catch {}
  if (!pts.length) return;

  const W = Number(stage.dataset.cfW || 350);
  const isInc = stage.dataset.cfIsInc === '1';
  const showCompare = stage.dataset.cfCompare === '1';
  const compLabel = stage.dataset.cfCompLabel || 'Pembanding';
  const currency = stage.dataset.cfCurrency || 'IDR';
  const color = isInc ? 'var(--semantic-green)' : 'var(--semantic-red)';
  let activeIdx = -1;
  let moved = false;

  const showPoint = (idx) => {
    const p = pts[idx];
    if (!p) return;
    activeIdx = idx;
    const prevVal = idx > 0 ? pts[idx - 1].val : null;
    const diffComp = showCompare ? p.val - (p.comp || 0) : null;

    const dateEl = stage.querySelector('#ed-ft-date');
    const valEl = stage.querySelector('#ed-ft-val');
    const deltaEl = stage.querySelector('#ed-ft-delta');
    if (dateEl) dateEl.textContent = `${p.fullDate} · ${isInc ? 'Pemasukan' : 'Pengeluaran'}`;
    if (valEl) {
      valEl.textContent = formatMoney(p.val, currency);
      valEl.style.color = color;
    }
    if (deltaEl) {
      let meta = `${p.txIds.length} transaksi`;
      if (showCompare && diffComp !== null) {
        const sign = diffComp >= 0 ? '+' : '−';
        meta = `${sign}${fmtCompactMoney(Math.abs(diffComp), currency)} vs ${compLabel} · ${p.txIds.length} trx`;
      } else if (prevVal !== null) {
        const d = p.val - prevVal;
        meta = `${d >= 0 ? '+' : '−'}${fmtCompactMoney(Math.abs(d), currency)} vs sebelumnya · ${p.txIds.length} trx`;
      }
      deltaEl.textContent = meta;
    }

    guide?.setAttribute('x1', String(p.x));
    guide?.setAttribute('x2', String(p.x));
    guide?.setAttribute('opacity', '1');
    halo?.setAttribute('cx', String(p.x));
    halo?.setAttribute('cy', String(p.y));
    halo?.setAttribute('opacity', '1');
    dot?.setAttribute('cx', String(p.x));
    dot?.setAttribute('cy', String(p.y));
    dot?.setAttribute('opacity', '1');
    if (cmpDot && cmpPts[p.idx]) {
      cmpDot.setAttribute('cx', String(cmpPts[p.idx].x));
      cmpDot.setAttribute('cy', String(cmpPts[p.idx].y));
      cmpDot.setAttribute('opacity', cmpPts[p.idx].val > 0 ? '1' : '0');
    }

    const rect = stage.getBoundingClientRect();
    const px = (p.x / Math.max(1, W)) * rect.width;
    const tipW = Math.min(220, Math.max(168, tip.offsetWidth || 184));
    const desiredLeft = px > rect.width * 0.6 ? px - tipW - 10 : px + 10;
    tip.style.left = Math.max(6, Math.min(rect.width - tipW - 6, desiredLeft)) + 'px';
    tip.classList.add('is-visible');
  };

  const hidePoint = () => {
    activeIdx = -1;
    tip.classList.remove('is-visible');
    guide?.setAttribute('opacity', '0');
    halo?.setAttribute('opacity', '0');
    dot?.setAttribute('opacity', '0');
    cmpDot?.setAttribute('opacity', '0');
  };

  const nearestIdx = (clientX) => {
    const rect = stage.getBoundingClientRect();
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.abs(pts[i].x - relX);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };

  hit.addEventListener('pointermove', (e) => {
    if (e.buttons > 0) moved = true;
    showPoint(nearestIdx(e.clientX));
  });
  hit.addEventListener('pointerdown', (e) => {
    moved = false;
    showPoint(nearestIdx(e.clientX));
  });
  hit.addEventListener('click', (e) => {
    const idx = nearestIdx(e.clientX);
    showPoint(idx);
    if (!moved && typeof onOpenDaySheet === 'function' && pts[idx]) {
      onOpenDaySheet({ ...pts[idx], isInc });
    }
  });
  stage.addEventListener('pointerleave', hidePoint);
  stage.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      showPoint(Math.min(pts.length - 1, activeIdx < 0 ? 0 : activeIdx + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      showPoint(Math.max(0, activeIdx < 0 ? pts.length - 1 : activeIdx - 1));
    } else if (e.key === 'Enter' && activeIdx >= 0 && typeof onOpenDaySheet === 'function') {
      e.preventDefault();
      onOpenDaySheet({ ...pts[activeIdx], isInc });
    } else if (e.key === 'Escape') {
      hidePoint();
    }
  });
}
