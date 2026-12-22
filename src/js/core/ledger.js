// Pure state transitions & financial calculations for uRP (local-first)

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export const SYSTEM_CATEGORIES = [
  { id: 'cat_sys_others', name: 'Others', type: 'spending', isSystem: true, budgetId: null, icon: 'other' },
  { id: 'cat_sys_lainnya', name: 'Lainnya', type: 'income', isSystem: true, budgetId: null, icon: 'income' }
];

export const STARTER_WALLETS = Object.freeze([
  {
    id: 'acc_starter_seabank',
    name: 'SeaBank',
    walletType: 'bank',
    walletIcon: 'bank',
    cardStyle: 'navy',
    cardPattern: 'metal-mesh',
    cardCustomBg: '#050609',
    cardGlowColor: '#e4d5bc',
    cardGlowPos: 'top-right'
  },
  {
    id: 'acc_starter_dana',
    name: 'DANA',
    walletType: 'ewallet',
    walletIcon: 'ewallet',
    cardStyle: 'navy',
    cardPattern: 'metal-mesh',
    cardCustomBg: '#050609',
    cardGlowColor: '#e4d5bc',
    cardGlowPos: 'top-right'
  },
  {
    id: 'acc_starter_jago',
    name: 'Jago',
    walletType: 'bank',
    walletIcon: 'bank',
    cardStyle: 'navy',
    cardPattern: 'metal-mesh',
    cardCustomBg: '#050609',
    cardGlowColor: '#e4d5bc',
    cardGlowPos: 'top-right'
  }
]);

export const STARTER_SPENDING_CATEGORIES = Object.freeze([
  { id: 'cat_starter_makan', name: 'Makan & Minum', icon: 'tag' },
  { id: 'cat_starter_transport', name: 'Transportasi', icon: 'tag' },
  { id: 'cat_starter_internet', name: 'Internet', icon: 'globe' },
  { id: 'cat_starter_subs', name: 'Langganan', icon: 'repeat' },
  { id: 'cat_starter_belanja', name: 'Belanja', icon: 'tag' }
]);

export const PRESET_SPENDING_CATEGORIES = [
  'Makan & Minum',
  'Transportasi',
  'Internet',
  'Langganan',
  'Belanja',
  'Food & Beverage',
  'Entertainment',
  'Transportation',
  'Shopping',
  'Maintenance',
  'Tagihan',
  'Kesehatan',
  'Pendidikan',
  'Emergency Fund'
];

export const PRESET_INCOME_CATEGORIES = [
  'Add Balance',
  'Bisnis',
  'Bonus',
  'Freelance',
  'Gaji',
  'Hadiah',
  'Investasi',
  'Komisi',
  'Lain-lain',
  'Tunjangan'
];

export const BUDGET_COLORS = [
  '#ff9f0a',
  '#30d158',
  '#0a84ff',
  '#bf5af2',
  '#ff453a',
  '#64d2ff',
  '#ffd60a'
];

export function createEmptyState(now = new Date()) {
  const deviceId = createId('dev');
  const isoNow = now.toISOString();
  return {
    schemaVersion: 1,
    deviceId,
    updatedAt: isoNow,
    transactions: [],
    accountGroups: [],
    accounts: [],
    budgets: [],
    categories: SYSTEM_CATEGORIES.map((c) => ({ ...c })),
    receipts: [],
    personalInfo: {
      birthDate: '',
      gender: 'Tidak ditentukan',
      job: '',
      employmentStatus: 'Tidak ditentukan',
      education: 'Tidak ditentukan',
      location: '',
      familyStatus: 'Tidak ditentukan',
      dependents: '0',
      monthlyIncome: '',
      debtAmount: '',
      debtType: '',
      goal: '',
      investmentExperience: 'Tidak ditentukan'
    },
    settings: {
      currency: 'IDR',
      language: 'id',
      monthlyStartDay: 1,
      startOfWeek: 'sunday',
      decimalPoint: false,
      calcEnableMultiply: true,
      calcEnableDivide: true,
      walletCardStyle: 'pink-confetti',
      walletCardAnim: 'counter-glide',
      homeCashflowMode: 'net',
      homeTreemapPalette: 'obsidian',
      homeTreemapPeriod: 'month',
      balanceMaskStyle: 'blur',
      homeWalletIds: [],
      defaultCategoryId: 'cat_sys_others',
      defaultIncomeCategoryId: 'cat_sys_lainnya',
      defaultAccountId: '',
      defaultBudgetId: '',
      budgetBannerEnabled: true,
      notificationsEnabled: false,
      notificationHour: 20,
      notificationMinute: 0,
      subscriptionTier: 'gratis',
      noteTemplates: []
    }
  };
}

export function seedStarterCatalogIfEmpty(state) {
  if (!state || typeof state !== 'object') return state;
  if (state.settings?.starterCatalogSeeded) return state;
  const hasAccounts = Array.isArray(state.accounts) && state.accounts.length > 0;
  const hasTx = Array.isArray(state.transactions) && state.transactions.length > 0;
  if (hasAccounts || hasTx) return state;

  const nowISO = state.updatedAt || new Date().toISOString();
  const prevGroups = Array.isArray(state.accountGroups) ? state.accountGroups : [];
  const groupId = prevGroups[0]?.id || 'grp_starter_bank';
  const accountGroups = prevGroups.length > 0
    ? prevGroups
    : [{ id: groupId, name: 'Bank & E-Wallet', order: 0 }];

  const accounts = STARTER_WALLETS.map((w) => ({
    id: w.id,
    groupId,
    name: w.name,
    walletType: w.walletType,
    walletIcon: w.walletIcon,
    cardStyle: w.cardStyle,
    cardPattern: w.cardPattern,
    cardCustomBg: w.cardCustomBg,
    cardGlowColor: w.cardGlowColor,
    cardGlowPos: w.cardGlowPos,
    cardHideChip: false,
    excluded: false,
    createdAt: nowISO
  }));

  const existingCats = Array.isArray(state.categories) ? state.categories : SYSTEM_CATEGORIES.map((c) => ({ ...c }));
  const existingNames = new Set(existingCats.filter((c) => c.type === 'spending').map((c) => c.name.toLowerCase()));
  const starterCats = STARTER_SPENDING_CATEGORIES
    .filter((c) => !existingNames.has(c.name.toLowerCase()))
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: 'spending',
      isSystem: false,
      budgetId: null,
      icon: c.icon
    }));
  const sysSpend = existingCats.filter((c) => c.type === 'spending' && c.isSystem);
  const nonSysSpend = existingCats.filter((c) => c.type === 'spending' && !c.isSystem);
  const otherTypes = existingCats.filter((c) => c.type !== 'spending');

  return {
    ...state,
    accountGroups,
    accounts,
    categories: [...starterCats, ...nonSysSpend, ...sysSpend, ...otherTypes],
    settings: {
      ...(state.settings || {}),
      homeWalletIds: accounts.map((a) => a.id),
      defaultAccountId: accounts[0]?.id || '',
      starterCatalogSeeded: true
    }
  };
}

function touchState(state, partial) {
  return {
    ...state,
    ...partial,
    updatedAt: new Date().toISOString()
  };
}

export function addAccountGroup(state, { name }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('VALIDATION: Group name is required');
  const group = { id: createId('grp'), name: cleanName, order: state.accountGroups.length };
  return {
    state: touchState(state, { accountGroups: [...state.accountGroups, group] }),
    group
  };
}

export function deleteAccountGroup(state, groupId) {
  const remainingAccounts = state.accounts.filter((a) => a.groupId !== groupId);
  return touchState(state, {
    accountGroups: state.accountGroups.filter((g) => g.id !== groupId),
    accounts: remainingAccounts
  });
}

export function addAccount(state, { groupId, name, walletType, walletIcon, cardStyle, cardPattern, cardCustomBg, cardGlowColor, cardGlowPos, cardHideChip } = {}) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('VALIDATION: Account name is required');
  if (!state.accountGroups.some((g) => g.id === groupId)) {
    throw new Error('VALIDATION: Account group does not exist');
  }
  const account = {
    id: createId('acc'),
    groupId,
    name: cleanName,
    ...(walletType ? { walletType: String(walletType) } : {}),
    ...(walletIcon ? { walletIcon: String(walletIcon) } : {}),
    ...(cardStyle ? { cardStyle: String(cardStyle) } : {}),
    ...(cardPattern ? { cardPattern: String(cardPattern) } : {}),
    ...(cardCustomBg ? { cardCustomBg: String(cardCustomBg) } : {}),
    ...(cardGlowColor ? { cardGlowColor: String(cardGlowColor) } : {}),
    ...(cardGlowPos ? { cardGlowPos: String(cardGlowPos) } : {}),
    ...(cardHideChip !== undefined ? { cardHideChip: Boolean(cardHideChip) } : {}),
    excluded: false,
    createdAt: new Date().toISOString()
  };
  return {
    state: touchState(state, { accounts: [...state.accounts, account] }),
    account
  };
}

export function updateAccount(state, accountId, patch) {
  return touchState(state, {
    accounts: state.accounts.map((a) => (a.id === accountId ? { ...a, ...patch } : a))
  });
}

export function deleteAccount(state, accountId) {
  return touchState(state, {
    accounts: state.accounts.filter((a) => a.id !== accountId)
  });
}

export function addBudget(state, { name, amount, color = BUDGET_COLORS[0], isDefault = false, recurring = true }) {
  const cleanName = String(name || '').trim();
  const numericAmount = Number(amount);
  if (!cleanName) throw new Error('VALIDATION: Budget name is required');
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    throw new Error('VALIDATION: Budget amount must be non-negative');
  }

  const budget = {
    id: createId('bdg'),
    name: cleanName,
    amount: numericAmount,
    color,
    isDefault: Boolean(isDefault),
    recurring: recurring !== false
  };

  const prevBudgets = isDefault
    ? state.budgets.map((b) => ({ ...b, isDefault: false }))
    : state.budgets;

  const nextSettings = isDefault
    ? { ...state.settings, defaultBudgetId: budget.id }
    : state.settings;

  return {
    state: touchState(state, {
      budgets: [...prevBudgets, budget],
      settings: nextSettings
    }),
    budget
  };
}

export function updateBudget(state, budgetId, patch) {
  const cleanPatch = { ...patch };
  if (cleanPatch.name !== undefined) {
    const trimmed = String(cleanPatch.name || '').trim();
    if (!trimmed) throw new Error('VALIDATION: Budget name is required');
    cleanPatch.name = trimmed;
  }
  if (cleanPatch.amount !== undefined) {
    const numeric = Number(cleanPatch.amount);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new Error('VALIDATION: Budget amount must be non-negative');
    }
    cleanPatch.amount = numeric;
  }

  const settingDefault = cleanPatch.isDefault === true;
  const budgets = state.budgets.map((b) => {
    if (b.id === budgetId) return { ...b, ...cleanPatch };
    return settingDefault ? { ...b, isDefault: false } : b;
  });
  const settings = settingDefault
    ? { ...state.settings, defaultBudgetId: budgetId }
    : state.settings;
  return touchState(state, { budgets, settings });
}

export function deleteBudget(state, budgetId) {
  return touchState(state, {
    budgets: state.budgets.filter((b) => b.id !== budgetId),
    categories: state.categories.map((c) => (c.budgetId === budgetId ? { ...c, budgetId: null } : c))
  });
}

export function addCategory(state, { name, type = 'spending', budgetId = null, icon = 'tag' }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('VALIDATION: Category name is required');
  const category = {
    id: createId('cat'),
    name: cleanName,
    type: type === 'income' ? 'income' : 'spending',
    isSystem: false,
    budgetId: budgetId || null,
    icon
  };
  return {
    state: touchState(state, { categories: [...state.categories, category] }),
    category
  };
}

export function updateCategory(state, categoryId, patch) {
  const target = state.categories.find((c) => c.id === categoryId);
  if (!target) return state;
  if (target.isSystem && patch.name !== undefined && String(patch.name).trim() !== target.name) {
    throw new Error('SYSTEM_CATEGORY_PROTECTED: System category cannot be renamed');
  }
  const cleanPatch = { ...patch };
  if (cleanPatch.name !== undefined) {
    const trimmed = String(cleanPatch.name || '').trim();
    if (!trimmed) throw new Error('VALIDATION: Category name is required');
    cleanPatch.name = trimmed;
  }
  return touchState(state, {
    categories: state.categories.map((c) => (c.id === categoryId ? { ...c, ...cleanPatch, isSystem: c.isSystem } : c))
  });
}

export function deleteCategory(state, categoryId) {
  const target = state.categories.find((c) => c.id === categoryId);
  if (!target) return state;
  if (target.isSystem) {
    throw new Error('SYSTEM_CATEGORY_PROTECTED: System category cannot be deleted');
  }
  const fallbackId = target.type === 'income' ? 'cat_sys_lainnya' : 'cat_sys_others';
  return touchState(state, {
    categories: state.categories.filter((c) => c.id !== categoryId),
    transactions: state.transactions.map((t) => (t.categoryId === categoryId ? { ...t, categoryId: fallbackId } : t))
  });
}

export function addTransaction(state, input) {
  const type = ['spending', 'income', 'transfer'].includes(input.type) ? input.type : 'spending';
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('VALIDATION: Transaction amount must be greater than zero');
  }
  if (!input.date) {
    throw new Error('VALIDATION: Transaction date is required');
  }
  if (type === 'transfer' && input.accountId && input.accountId === input.toAccountId) {
    throw new Error('VALIDATION: Source and destination account cannot be the same');
  }

  const defaultCat = type === 'income' ? 'cat_sys_lainnya' : type === 'spending' ? 'cat_sys_others' : null;
  const transaction = {
    id: input.id || createId('tx'),
    type,
    amount,
    date: input.date,
    time: input.time || '12:00',
    note: String(input.note || '').trim(),
    categoryId: input.categoryId ?? defaultCat,
    accountId: input.accountId || '',
    toAccountId: type === 'transfer' ? input.toAccountId || '' : null,
    receiptIds: Array.isArray(input.receiptIds) ? [...input.receiptIds] : [],
    recurring: Boolean(input.recurring),
    createdAt: input.createdAt || new Date().toISOString()
  };

  return {
    state: touchState(state, { transactions: [transaction, ...state.transactions] }),
    transaction
  };
}

export function updateTransaction(state, txId, patch) {
  return touchState(state, {
    transactions: state.transactions.map((t) => (t.id === txId ? { ...t, ...patch } : t))
  });
}

export function deleteTransaction(state, txId) {
  return touchState(state, {
    transactions: state.transactions.filter((t) => t.id !== txId)
  });
}

export function getPeriodSummary(state, startISO, endISO) {
  let income = 0;
  let spending = 0;
  for (const tx of state.transactions) {
    if (tx.date < startISO || tx.date > endISO) continue;
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'spending') spending += tx.amount;
    // Transfers MUST NOT affect income/spending summary
  }
  return {
    income,
    spending,
    total: income - spending
  };
}

export function getAccountStats(state, accountId) {
  let income = 0;
  let spending = 0;
  let balance = 0;
  let count = 0;

  for (const tx of state.transactions) {
    if (tx.type === 'income' && tx.accountId === accountId) {
      income += tx.amount;
      balance += tx.amount;
      count += 1;
    } else if (tx.type === 'spending' && tx.accountId === accountId) {
      spending += tx.amount;
      balance -= tx.amount;
      count += 1;
    } else if (tx.type === 'transfer') {
      if (tx.accountId === accountId) {
        balance -= tx.amount;
        count += 1;
      }
      if (tx.toAccountId === accountId) {
        balance += tx.amount;
        if (tx.accountId !== accountId) count += 1;
      }
    }
  }

  return { balance, income, spending, count };
}

export function getBudgetProgress(state, budgetId, startISO, endISO) {
  const budget = state.budgets.find((b) => b.id === budgetId);
  const limit = budget ? budget.amount : 0;
  const catIds = new Set(
    state.categories.filter((c) => c.budgetId === budgetId).map((c) => c.id)
  );

  let spent = 0;
  for (const tx of state.transactions) {
    if (tx.type !== 'spending') continue;
    if (tx.date < startISO || tx.date > endISO) continue;
    if (catIds.has(tx.categoryId) || tx.budgetId === budgetId) {
      spent += tx.amount;
    }
  }

  const remaining = limit - spent;
  const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
  return { spent, remaining, pct, limit };
}

export function groupTransactionsByDate(transactions) {
  const map = new Map();
  for (const tx of transactions) {
    if (!map.has(tx.date)) {
      map.set(tx.date, {
        date: tx.date,
        spendingTotal: 0,
        incomeTotal: 0,
        items: []
      });
    }
    const bucket = map.get(tx.date);
    if (tx.type === 'spending') bucket.spendingTotal += tx.amount;
    else if (tx.type === 'income') bucket.incomeTotal += tx.amount;
    bucket.items.push(tx);
  }

  return Array.from(map.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((group) => ({
      ...group,
      items: [...group.items].sort((a, b) => (b.time || '').localeCompare(a.time || ''))
    }));
}
