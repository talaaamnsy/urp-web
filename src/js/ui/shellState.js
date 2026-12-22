const VALID_TABS = new Set(['transaksi', 'pengaturan', 'mencari']);
const VALID_MODES = new Set(['list', 'calendar']);

export function createShellState(now = new Date()) {
  return {
    appName: 'uRP',
    activeTab: 'transaksi',
    txViewMode: 'list',
    year: now.getFullYear(),
    month: now.getMonth(), // 0-11
    todayYear: now.getFullYear(),
    todayMonth: now.getMonth(),
    todayDate: now.getDate(),
    today: now,
    monthPickerOpen: false,
    daySheetISO: null,
    activeSettingPage: null,
    manualModal: null,
    transactions: [],
    accounts: [],
    budgets: [],
    currencySymbol: 'Rp'
  };
}

export function setMonthYear(state, year, month) {
  return { ...state, year, month, monthPickerOpen: false };
}

export function setActiveTab(state, tab) {
  if (!VALID_TABS.has(tab)) return state;
  return { ...state, activeTab: tab };
}

export function setTxViewMode(state, mode) {
  if (!VALID_MODES.has(mode)) return state;
  return { ...state, txViewMode: mode };
}

export function shiftMonth(state, delta) {
  const d = new Date(state.year, state.month + delta, 1);
  return { ...state, year: d.getFullYear(), month: d.getMonth() };
}

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export function formatMonthTitle(year, month) {
  return `${MONTH_NAMES_ID[month]} ${year}`;
}

export function formatMonthRange(year, month) {
  const mm = String(month + 1).padStart(2, '0');
  const lastDay = new Date(year, month + 1, 0).getDate();
  const dd = String(lastDay).padStart(2, '0');
  return `01/${mm}/${year} ~ ${dd}/${mm}/${year}`;
}

export function buildCalendarCells(state) {
  const { year, month, todayYear, todayMonth, todayDate } = state;
  const firstDayOfWeek = new Date(year, month, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const totalCells = 42; // 6x7 grid matching iPhone reference
  const cells = [];

  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - firstDayOfWeek + 1;
    let cellYear = year;
    let cellMonth = month;
    let dayNum = dayOffset;
    let isOutside = false;

    if (dayOffset <= 0) {
      isOutside = true;
      const prev = new Date(year, month - 1, 1);
      cellYear = prev.getFullYear();
      cellMonth = prev.getMonth();
      dayNum = prevMonthDays + dayOffset;
    } else if (dayOffset > daysInMonth) {
      isOutside = true;
      const next = new Date(year, month + 1, 1);
      cellYear = next.getFullYear();
      cellMonth = next.getMonth();
      dayNum = dayOffset - daysInMonth;
    }

    const col = i % 7;
    const isWeekend = col === 0 || col === 6;
    const isToday = !isOutside && cellYear === todayYear && cellMonth === todayMonth && dayNum === todayDate;
    const label = dayNum === 1 ? `1/${cellMonth + 1}` : String(dayNum);

    cells.push({ label, dayNum, isOutside, isWeekend, isToday });
  }
  return cells;
}
