// Shared Receipt / Screenshot Extraction Normalizer & Category/Wallet Matcher

const CATEGORY_KEYWORDS = [
  {
    catHints: ['makan & minum', 'makan', 'minum', 'food', 'dining', 'kuliner', 'kopi'],
    words: [
      'kopi', 'coffee', 'cafe', 'kafe', 'kenangan', 'janji jiwa', 'starbucks', 'fore', 'tuku', 'point coffee',
      'chatime', 'mixue', 'boba', 'haus', 'warung', 'warteg', 'padang', 'bakso', 'mie', 'nasi', 'ayam',
      'geprek', 'soto', 'sate', 'ramen', 'sushi', 'mcd', 'mcdonald', 'kfc', 'burger', 'pizza', 'hokben',
      'solaria', 'resto', 'restaurant', 'bistro', 'bakery', 'roti', 'kue', 'gofood', 'grabfood', 'shopeefood',
      'makan', 'minum', 'snack', 'jajan', 'sarapan', 'lunch', 'dinner', 'qris food', 'foodcourt', 'es teh', 'martabak'
    ]
  },
  {
    catHints: ['internet', 'pulsa', 'paket data', 'komunikasi', 'telekomunikasi'],
    words: [
      'kuota', 'paket data', 'data package', 'internet', 'wifi', 'indihome', 'biznet', 'firstmedia', 'myrepublic',
      'oxygen', 'cbn', 'telkomsel', 'mytsel', 'by.u', 'byu', 'xl ', 'axiata', 'axis', 'indosat', 'im3', 'tri ',
      '3 ', 'smartfren', 'pulsa', 'isi ulang', 'topup pulsa', 'top up pulsa', 'roaming', 'esim'
    ]
  },
  {
    catHints: ['transportasi', 'transport', 'ojek', 'perjalanan', 'bensin'],
    words: [
      'gojek', 'goride', 'gocar', 'grab', 'grabbike', 'grabcar', 'maxim', 'indrive', 'bluebird', 'taksi', 'taxi',
      'pertamina', 'spbu', 'pertalite', 'pertamax', 'shell', 'bp ', 'vivo', 'bensin', 'bbm', 'parkir', 'parking',
      'secure parking', 'tol', 'e-toll', 'jasamarga', 'etoll', 'flazz', 'emoney', 'e-money', 'brizzi', 'tapcash',
      'krl', 'commuter', 'mrt', 'lrt', 'transjakarta', 'bus', 'kereta', 'kai', 'whoosh', 'tiket', 'traveloka', 'tiket.com', 'ojek'
    ]
  },
  {
    catHints: ['langganan', 'subscription', 'hiburan', 'streaming'],
    words: [
      'spotify', 'netflix', 'youtube', 'yt premium', 'disney', 'vidio', 'viu', 'apple', 'icloud', 'app store',
      'google one', 'google play', 'chatgpt', 'openai', 'claude', 'canva', 'notion', 'adobe', 'playstation', 'steam',
      'langganan', 'subscription', 'membership', 'auto debit', 'renewal', 'bioskop', 'xxi', 'cgv', 'cinepolis'
    ]
  },
  {
    catHints: ['tagihan', 'utilitas', 'listrik', 'air', 'kesehatan', 'lainnya'],
    words: [
      'pln', 'listrik', 'token', 'pdam', 'bpjs', 'asuransi', 'cicilan', 'kpr', 'sewa', 'kos',
      'apotek', 'kimia farma', 'k24', 'halodoc', 'dokter', 'klinik', 'rumah sakit'
    ]
  },
  {
    catHints: ['belanja', 'kebutuhan', 'shopping', 'retail'],
    words: [
      'indomaret', 'alfamart', 'alfamidi', 'lawson', 'familymart', 'circle k', 'supermarket', 'minimarket',
      'hypermart', 'transmart', 'superindo', 'lotte', 'hero', 'ranch market', 'farmers', 'guardian', 'watson',
      'sociolla', 'uniqlo', 'zara', 'h&m', 'miniso', 'mr diy', 'mr.diy', 'ace hardware', 'ikea', 'tokopedia',
      'shopee', 'lazada', 'blibli', 'tiktok shop', 'belanja', 'toko', 'mart', 'store'
    ]
  }
];

function norm(str) {
  return String(str || '').trim().toLowerCase();
}

export function parseFlexibleMoneyValue(raw, currency = 'IDR') {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0;
  }
  let s = String(raw || '').trim();
  if (!s) return 0;
  // Strip currency markers and whitespace
  s = s.replace(/rp|idr|usd|\$|sgd|eur|rm|myr/gi, '').replace(/\s+/g, '');
  if (!s) return 0;
  // Handle minus / plus signs safely (always positive magnitude returned)
  s = s.replace(/^[+−-]/, '');

  const isZeroDecCurrency = currency === 'IDR' || currency === 'JPY' || currency === 'KRW' || currency === 'VND';

  // Pattern like 50.000,00 (ID style) -> 50000
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    const clean = s.replace(/\./g, '').replace(',', '.');
    const n = Number(clean);
    return Number.isFinite(n) && n > 0 ? (isZeroDecCurrency ? Math.round(n) : n) : 0;
  }
  // Pattern like 50,000.00 (US style)
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) {
    const clean = s.replace(/,/g, '');
    const n = Number(clean);
    return Number.isFinite(n) && n > 0 ? (isZeroDecCurrency ? Math.round(n) : n) : 0;
  }
  // Pattern like 50000,00
  if (/^\d+,\d{1,2}$/.test(s)) {
    const n = Number(s.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? (isZeroDecCurrency ? Math.round(n) : n) : 0;
  }
  // Strip remaining thousand separators when zero-decimal
  if (isZeroDecCurrency && /^\d+\.\d{3}$/.test(s)) {
    const n = Number(s.replace(/\./g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  const clean = s.replace(/[^0-9.]/g, '');
  const n = Number(clean);
  return Number.isFinite(n) && n > 0 ? (isZeroDecCurrency ? Math.round(n) : Math.round(n * 100) / 100) : 0;
}

export function matchCategoryIdFromScan(domain, { categoryId, categoryHint, merchant, note, type } = {}) {
  const targetType = type === 'income' ? 'income' : 'spending';
  const cats = (domain?.categories || []).filter((c) => c && c.type === targetType);
  if (cats.length === 0) return '';

  if (categoryId && cats.some((c) => c.id === categoryId)) {
    return categoryId;
  }

  const hint = norm(categoryHint);
  if (hint) {
    const exact = cats.find((c) => norm(c.name) === hint);
    if (exact) return exact.id;
    const partial = cats.find((c) => !c.isSystem && (norm(c.name).includes(hint) || hint.includes(norm(c.name))));
    if (partial) return partial.id;
  }

  const textBlob = ` ${norm(merchant)} ${norm(note)} ${hint} `;
  if (targetType === 'spending') {
    for (const rule of CATEGORY_KEYWORDS) {
      if (rule.words.some((w) => textBlob.includes(w))) {
        const matched = cats.find((c) => rule.catHints.some((ch) => norm(c.name).includes(ch)));
        if (matched) return matched.id;
      }
    }
  } else {
    const incRules = [
      { hints: ['gaji', 'salary', 'payroll'], words: ['gaji', 'payroll', 'salary', 'tunjangan'] },
      { hints: ['bonus', 'hadiah'], words: ['bonus', 'cashback', 'reward', 'refund', 'dividen', 'bunga'] },
      { hints: ['freelance', 'proyek', 'usaha'], words: ['freelance', 'invoice', 'pembayaran jasa', 'transfer masuk'] }
    ];
    for (const rule of incRules) {
      if (rule.words.some((w) => textBlob.includes(w))) {
        const matched = cats.find((c) => rule.hints.some((ch) => norm(c.name).includes(ch)));
        if (matched) return matched.id;
      }
    }
  }

  const fallbackSys = targetType === 'income'
    ? (domain?.settings?.defaultIncomeCategoryId || 'cat_sys_lainnya')
    : (domain?.settings?.defaultCategoryId || 'cat_sys_others');
  return cats.find((c) => c.id === fallbackSys)?.id || cats[0].id;
}

export function matchAccountIdFromScan(domain, accountHint = '') {
  const accounts = Array.isArray(domain?.accounts) ? domain.accounts : [];
  if (accounts.length === 0) return '';
  const hint = norm(accountHint);
  if (!hint) return '';

  const exact = accounts.find((a) => norm(a.name) === hint);
  if (exact) return exact.id;
  const partial = accounts.find((a) => norm(a.name).includes(hint) || hint.includes(norm(a.name)));
  if (partial) return partial.id;

  const aliases = [
    ['seabank', ['seabank', 'sea bank']],
    ['dana', ['dana']],
    ['jago', ['jago', 'bank jago', 'kantong']],
    ['gopay', ['gopay', 'go-pay', 'gojek']],
    ['ovo', ['ovo']],
    ['bca', ['bca', 'mybca', 'm-bca', 'flazz']],
    ['mandiri', ['mandiri', 'livin']],
    ['bni', ['bni', 'wondr']],
    ['bri', ['bri', 'brimo']],
    ['shopeepay', ['shopeepay', 'spay', 'spaylater']],
    ['bsi', ['bsi', 'bank syariah', 'byond']],
    ['cimb', ['cimb', 'octo']],
    ['permata', ['permata', 'permata me']],
    ['ocbc', ['ocbc', 'nyala']],
    ['danamon', ['danamon', 'd-bank']],
    ['jenius', ['jenius', 'btpn']],
    ['blu', ['blu', 'bca digital']],
    ['linkaja', ['linkaja']],
    ['kredivo', ['kredivo']],
    ['tunai', ['tunai', 'cash']]
  ];
  for (const [key, terms] of aliases) {
    if (terms.some((t) => hint.includes(t))) {
      const hit = accounts.find((a) => norm(a.name).includes(key));
      if (hit) return hit.id;
    }
  }
  return '';
}

function normalizeDateISO(rawDate, fallbackISO) {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return fallbackISO;
}

function normalizeTimeHHMM(rawTime, fallbackTime) {
  const s = String(rawTime || '').trim().replace('.', ':');
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (m) {
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  }
  return fallbackTime;
}

export function normalizeParsedReceipt(raw = {}, domain = {}, { fallbackDate = '', fallbackTime = '' } = {}) {
  const currency = domain?.settings?.currency || 'IDR';
  const type = raw.type === 'income' || raw.type === 'transfer' ? raw.type : 'spending';
  const amount = parseFlexibleMoneyValue(raw.amount, currency);
  const merchant = String(raw.merchant || '').trim().slice(0, 64);
  const rawNote = String(raw.note || '').trim().slice(0, 80);
  const note = rawNote || merchant;

  const categoryId = type === 'transfer'
    ? ''
    : matchCategoryIdFromScan(domain, {
        categoryId: raw.categoryId,
        categoryHint: raw.categoryHint,
        merchant,
        note,
        type
      });

  const accountId = matchAccountIdFromScan(domain, raw.accountHint) || '';
  const toAccountId = type === 'transfer'
    ? (matchAccountIdFromScan(domain, raw.toAccountHint) || '')
    : '';

  const matchedCat = (domain?.categories || []).find((c) => c.id === categoryId);
  const matchedAcc = (domain?.accounts || []).find((a) => a.id === accountId);

  return {
    type,
    amount,
    expr: amount > 0 ? String(amount) : '',
    merchant,
    note,
    categoryId,
    categoryName: matchedCat?.name || String(raw.categoryHint || '').trim(),
    accountId,
    accountName: matchedAcc?.name || String(raw.accountHint || '').trim(),
    toAccountId: toAccountId && toAccountId !== accountId ? toAccountId : '',
    date: normalizeDateISO(raw.date, fallbackDate),
    time: normalizeTimeHHMM(raw.time, fallbackTime),
    confidence: Math.max(0, Math.min(1, Number(raw.confidence) || (amount > 0 ? 0.85 : 0.3)))
  };
}

// Fast zero-network parser when user pastes bank/QRIS text or when offline
export function parseReceiptTextFallback(text, domain = {}, { fallbackDate = '', fallbackTime = '' } = {}) {
  const src = String(text || '').trim();
  if (!src) return null;
  const lower = src.toLowerCase();

  let type = 'spending';
  if (/(berhasil masuk|dana masuk|transfer masuk|kredit|gaji|cashback diterima)/i.test(src)) {
    type = 'income';
  } else if (/(transfer antar rekening|pindah dana|ke rekening sendiri)/i.test(src)) {
    type = 'transfer';
  }

  let amount = 0;
  const labeledMatch = src.match(/(?:grand\s+total|total\s+belanja|total\s+tagihan|total\s+harga|total\s+transaksi|total(?:\s+bayar|\s+pembayaran)?|jumlah\s+bayar|nominal\s+transfer|nominal|jumlah|bayar|senilai)\s*[:=]?\s*(?:rp|idr)?\.?\s*([\d.,]+)/i);
  if (labeledMatch) {
    amount = parseFlexibleMoneyValue(labeledMatch[1], domain?.settings?.currency || 'IDR');
  }
  if (!amount) {
    const rpMatch = src.match(/(?:rp|idr)\.?\s*([\d.,]{3,})/i);
    if (rpMatch) amount = parseFlexibleMoneyValue(rpMatch[1], domain?.settings?.currency || 'IDR');
  }

  const lines = src.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let merchant = '';
  const merchantMatch = src.match(/(?:merchant|penerima|tujuan|ke|di)\s*[:=]\s*([^\n\r]+)/i);
  if (merchantMatch) {
    merchant = merchantMatch[1].trim().slice(0, 64);
  } else {
    const firstDescriptive = lines.find((l) => l.length >= 3 && !/^(rp|idr|\d+[.,\d]*|berhasil|sukses|qris)$/i.test(l));
    if (firstDescriptive) merchant = firstDescriptive.slice(0, 64);
  }

  let time = fallbackTime;
  const timeMatch = src.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?::\d{2})?\s*(?:wib|wita|wit)?\b/i);
  if (timeMatch) {
    time = `${String(Number(timeMatch[1])).padStart(2, '0')}:${timeMatch[2]}`;
  }

  const accountHint = ['seabank', 'dana', 'jago', 'gopay', 'ovo', 'bca', 'mandiri', 'bni', 'bri', 'shopeepay']
    .find((w) => lower.includes(w)) || '';

  return normalizeParsedReceipt(
    {
      type,
      amount,
      merchant,
      note: merchant,
      accountHint,
      date: fallbackDate,
      time,
      confidence: amount > 0 ? 0.72 : 0.25
    },
    domain,
    { fallbackDate, fallbackTime }
  );
}
