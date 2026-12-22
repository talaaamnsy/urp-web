// Live cross-period search engine for uRP (PG-11 Mencari)

export function searchTransactions(state, filters = {}) {
  const query = String(filters.query || '').trim().toLowerCase();
  const startDate = filters.startDate || '';
  const endDate = filters.endDate || '';
  const categoryId = filters.categoryId || '';
  const accountId = filters.accountId || '';
  const type = filters.type || 'all';

  const catMap = new Map(state.categories.map((c) => [c.id, c.name.toLowerCase()]));
  const accMap = new Map(state.accounts.map((a) => [a.id, a.name.toLowerCase()]));

  const matches = state.transactions.filter((tx) => {
    if (type !== 'all' && tx.type !== type) return false;
    if (startDate && tx.date < startDate) return false;
    if (endDate && tx.date > endDate) return false;
    if (categoryId && tx.categoryId !== categoryId) return false;
    if (accountId && tx.accountId !== accountId && tx.toAccountId !== accountId) return false;

    if (query) {
      const noteMatch = (tx.note || '').toLowerCase().includes(query);
      const amountMatch = String(tx.amount).includes(query);
      const catMatch = (catMap.get(tx.categoryId) || '').includes(query);
      const accMatch = (accMap.get(tx.accountId) || '').includes(query);
      const toAccMatch = (accMap.get(tx.toAccountId) || '').includes(query);
      if (!noteMatch && !amountMatch && !catMatch && !accMatch && !toAccMatch) {
        return false;
      }
    }
    return true;
  });

  return matches.sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    return (b.time || '').localeCompare(a.time || '');
  });
}
