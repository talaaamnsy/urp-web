// 17 VERIFIED currencies from physical iPhone SpendLimit (25_notifikasi.png)

export const CURRENCIES = [
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'HKD', name: 'Hong Kong Dollar', symbol: 'HK$', decimals: 2 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', decimals: 0 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0 },
  { code: 'MYR', name: 'Malaysian Ringgit', symbol: 'RM', decimals: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2 },
  { code: 'TWD', name: 'New Taiwan Dollar', symbol: 'NT$', decimals: 0 },
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'VND', name: 'Vietnamese Dong', symbol: '₫', decimals: 0 }
];

const CURRENCY_BY_CODE = new Map(CURRENCIES.map((c) => [c.code, c]));

export function getCurrencyInfo(code = 'IDR') {
  return CURRENCY_BY_CODE.get(code) || CURRENCY_BY_CODE.get('IDR');
}

export function formatMoney(amount, currencyCode = 'IDR', opts = {}) {
  const info = getCurrencyInfo(currencyCode);
  const decimals = typeof opts.decimals === 'number' ? opts.decimals : info.decimals;
  const numeric = Number(amount) || 0;
  const absVal = Math.abs(numeric);

  const formattedNumber = absVal.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });

  let prefix = '';
  if (numeric < 0) {
    prefix = '-';
  } else if (opts.signed && numeric > 0) {
    prefix = '+';
  }

  return `${prefix}${info.symbol}${formattedNumber}`;
}

export function resolveBalanceMaskStyle(domain) {
  return domain?.settings?.balanceMaskStyle === 'dots' ? 'dots' : 'blur';
}

export function getPrivacyDisplay(formattedText, hideBalances, maskStyle = 'blur', dots = '••••••') {
  if (!hideBalances) {
    return { text: formattedText, cls: '', attr: '' };
  }
  if (maskStyle === 'dots') {
    return { text: dots, cls: '', attr: ' aria-label="Saldo disembunyikan"' };
  }
  return { text: formattedText, cls: ' is-balance-blurred', attr: ' aria-label="Saldo disembunyikan"' };
}
