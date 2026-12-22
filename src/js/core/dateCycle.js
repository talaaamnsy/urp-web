// Period cycle math & 6x7 calendar builder for uRP

function pad2(num) {
  return String(num).padStart(2, '0');
}

export function toISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatDisplayDate(date) {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatMonthHeading(year, month, locale = 'id') {
  const d = new Date(year, month, 1);
  const loc = locale === 'en' ? 'en-US' : 'id-ID';
  return d.toLocaleDateString(loc, { month: 'short', year: 'numeric' });
}

function clampDay(year, month, day) {
  const maxDay = new Date(year, month + 1, 0).getDate();
  return Math.min(Math.max(1, day), maxDay);
}

/**
 * Computes period bounds for (year, month 0..11).
 * monthlyStartDay = 1 is VERIFIED calendar-month mode.
 * monthlyStartDay > 1 is PROVISIONAL (UNKNOWN exact upstream rule).
 */
export function getPeriodBounds(year, month, monthlyStartDay = 1) {
  const day = Math.max(1, Math.min(28, Number(monthlyStartDay) || 1));

  let start;
  let end;
  if (day === 1) {
    start = new Date(year, month, 1);
    end = new Date(year, month + 1, 0);
  } else {
    start = new Date(year, month - 1, clampDay(year, month - 1, day));
    const endAnchor = new Date(year, month, clampDay(year, month, day));
    endAnchor.setDate(endAnchor.getDate() - 1);
    end = endAnchor;
  }

  return {
    startISO: toISODate(start),
    endISO: toISODate(end),
    rangeLabel: `${formatDisplayDate(start)} ~ ${formatDisplayDate(end)}`,
    isProvisionalCycle: day !== 1
  };
}

/**
 * Builds 42 cells (6 weeks x 7 days) matching PG-03 / PG-04.
 * Boundary outside days display "day/month" like "1/12".
 */
export function buildMonthCalendar(year, month, opts = {}) {
  const startOfWeek = opts.startOfWeek === 'monday' ? 'monday' : 'sunday';
  const todayISO = toISODate(opts.today || new Date());

  const firstOfMonth = new Date(year, month, 1);
  const dow = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const offset = startOfWeek === 'monday' ? (dow === 0 ? 6 : dow - 1) : dow;

  const gridStart = new Date(year, month, 1 - offset);
  const cells = [];

  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const iso = toISODate(d);
    const isOutside = d.getMonth() !== month || d.getFullYear() !== year;
    const cellDow = d.getDay();
    const dayNum = d.getDate();
    const isFirstOfMonth = dayNum === 1;

    cells.push({
      iso,
      dayNum,
      label: isFirstOfMonth ? `${dayNum}/${d.getMonth() + 1}` : String(dayNum),
      isOutside,
      isWeekend: cellDow === 0 || cellDow === 6,
      isToday: iso === todayISO
    });
  }

  return cells;
}
