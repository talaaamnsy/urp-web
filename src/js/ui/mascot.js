// Modular 2.5D Plain Blue-Top Card-Sleeve Wallet Mascot, Expression Pack & Event Accessories for uRP
// Clean ivory-satin notched sleeve with slate-navy peeking card and minimal dark-navy pill eyes.

import { getBudgetProgress } from '../core/ledger.js';

export const MASCOT_EVENT_THEMES = Object.freeze({
  default: {
    id: 'default',
    label: 'Ivory Biru',
    bgTop: '#181B22',
    bgBot: '#111419',
    rimLight: '#FFFFFF',
    rimDark: '#DDD7CB',
    dishTop: '#EDE9E0',
    dishBot: '#FAF8F3',
    rimEdge: '#C8C1B4',
    cardTop: '#354C70',
    cardBot: '#203049',
    cardHighlight: '#7A97C4',
    holeBevel: '#C8C1B4',
    hole: '#1A2538',
    eye: '#1A2538',
    spark: '#60A5FA'
  },
  platinum: {
    id: 'platinum',
    label: 'Obsidian',
    bgTop: '#1A1C23',
    bgBot: '#0D0E13',
    rimLight: '#64748B',
    rimDark: '#1E2433',
    dishTop: '#242B3A',
    dishBot: '#333D52',
    rimEdge: '#0F172A',
    cardTop: '#4A6FA5',
    cardBot: '#284166',
    cardHighlight: '#93C5FD',
    holeBevel: '#475569',
    hole: '#E2E8F0',
    eye: '#F8FAFC',
    spark: '#93C5FD'
  },
  gold: {
    id: 'gold',
    label: 'Emas Hoki',
    bgTop: '#19150E',
    bgBot: '#0C0A06',
    rimLight: '#FEF08A',
    rimDark: '#C4922E',
    dishTop: '#E5BE5C',
    dishBot: '#FCE293',
    rimEdge: '#9E711C',
    cardTop: '#354C70',
    cardBot: '#1E2E47',
    cardHighlight: '#7A97C4',
    holeBevel: '#B07D1E',
    hole: '#1B1407',
    eye: '#241906',
    spark: '#FFF9E2'
  },
  christmas: {
    id: 'christmas',
    label: 'Natal',
    bgTop: '#12221B',
    bgBot: '#09110D',
    rimLight: '#FECACA',
    rimDark: '#8F1D22',
    dishTop: '#B9252B',
    dishBot: '#D94145',
    rimEdge: '#7A161A',
    cardTop: '#1F6F4E',
    cardBot: '#10442E',
    cardHighlight: '#6EE7B7',
    holeBevel: '#8F1D22',
    hole: '#FFFDF8',
    eye: '#FFFDF8',
    spark: '#FDE047'
  },
  newyear: {
    id: 'newyear',
    label: 'Tahun Baru',
    bgTop: '#17182B',
    bgBot: '#0A0B14',
    rimLight: '#FEF9C3',
    rimDark: '#1E2A4A',
    dishTop: '#24325B',
    dishBot: '#354880',
    rimEdge: '#141D36',
    cardTop: '#EAB308',
    cardBot: '#A16207',
    cardHighlight: '#FEF08A',
    holeBevel: '#FDE047',
    hole: '#FEF08A',
    eye: '#FFFFFF',
    spark: '#FDE047'
  },
  cny: {
    id: 'cny',
    label: 'Imlek',
    bgTop: '#260B0D',
    bgBot: '#120405',
    rimLight: '#FDE68A',
    rimDark: '#8E1315',
    dishTop: '#B91C1C',
    dishBot: '#DC2626',
    rimEdge: '#7A1012',
    cardTop: '#F59E0B',
    cardBot: '#B45309',
    cardHighlight: '#FDE68A',
    holeBevel: '#991B1B',
    hole: '#FFFBEB',
    eye: '#FFFBEB',
    spark: '#FDE047'
  },
  ramadan: {
    id: 'ramadan',
    label: 'Ramadan',
    bgTop: '#0E241C',
    bgBot: '#06110D',
    rimLight: '#A7F3D0',
    rimDark: '#065F46',
    dishTop: '#0F9B6E',
    dishBot: '#17B983',
    rimEdge: '#046144',
    cardTop: '#1E3A5F',
    cardBot: '#11223A',
    cardHighlight: '#60A5FA',
    holeBevel: '#065F46',
    hole: '#ECFDF5',
    eye: '#ECFDF5',
    spark: '#FDE047'
  }
});

export const MASCOT_HATS = Object.freeze([
  { id: 'none', label: 'Polos' },
  { id: 'mandarin', label: 'Mandarin' },
  { id: 'santa', label: 'Natal' },
  { id: 'party', label: 'Tahun Baru' },
  { id: 'crown', label: 'Mahkota' },
  { id: 'headband', label: 'Pita Streak' }
]);

export const MASCOT_FX = Object.freeze([
  { id: 'none', label: 'Bersih' },
  { id: 'sparkle', label: 'Kilau' },
  { id: 'streak', label: 'Api Streak' },
  { id: 'confetti', label: 'Confetti' },
  { id: 'halo', label: 'Ring Aura' }
]);

export const MASCOT_MOODS = Object.freeze([
  { id: 'auto', label: 'Otomatis' },
  { id: 'calm', label: 'Tenang' },
  { id: 'happy', label: 'Menyala' },
  { id: 'payday', label: 'Bintang' },
  { id: 'wink', label: 'Wink' },
  { id: 'cool', label: 'Boss' },
  { id: 'shocked', label: 'Kaget' },
  { id: 'worried', label: 'Cemas' },
  { id: 'sleepy', label: 'Ngantuk' }
]);

export function resolveMascotTheme(eventId = 'default') {
  return MASCOT_EVENT_THEMES[eventId] || MASCOT_EVENT_THEMES.default;
}

export function resolveMascotConfig(domain) {
  const cfg = domain?.settings?.mascotConfig || {};
  const legacyTheme = domain?.settings?.mascotEventTheme;
  return {
    eventTheme: MASCOT_EVENT_THEMES[cfg.eventTheme || legacyTheme] ? (cfg.eventTheme || legacyTheme) : 'default',
    hat: MASCOT_HATS.some((h) => h.id === cfg.hat) ? cfg.hat : 'none',
    fx: MASCOT_FX.some((f) => f.id === cfg.fx) ? cfg.fx : 'sparkle',
    mood: MASCOT_MOODS.some((m) => m.id === cfg.mood) ? cfg.mood : 'auto'
  };
}

/**
 * Contextual emotion resolver based on current financial & streak state.
 */
export function resolveContextualCoinMood(domain, ui = {}, { streak = null } = {}) {
  if (ui?.mascotWinking) {
    return { mood: 'wink', reason: 'Disapa · Wink' };
  }
  const cfg = resolveMascotConfig(domain);
  if (cfg.mood && cfg.mood !== 'auto') {
    const found = MASCOT_MOODS.find((m) => m.id === cfg.mood);
    return { mood: cfg.mood, reason: `Ekspresi Manual · ${found?.label || cfg.mood}` };
  }
  if (ui?.hideBalances) {
    return { mood: 'cool', reason: 'Mode Rahasia · Boss' };
  }

  const budgets = Array.isArray(domain?.budgets) ? domain.budgets : [];
  let maxBudgetPct = 0;
  for (const b of budgets) {
    try {
      const prog = getBudgetProgress(domain, b.id, new Date());
      if (prog && prog.limit > 0 && prog.pct > maxBudgetPct) {
        maxBudgetPct = prog.pct;
      }
    } catch {}
  }
  if (maxBudgetPct >= 100) {
    return { mood: 'worried', reason: 'Anggaran Terlampaui · Cemas' };
  }
  if (maxBudgetPct >= 85) {
    return { mood: 'shocked', reason: 'Anggaran Hampir Penuh · Kaget' };
  }

  if (streak) {
    if ((streak.currentStreak || 0) === 0) {
      return { mood: 'sleepy', reason: 'Belum Catat · Ngantuk' };
    }
    if ((streak.currentStreak || 0) >= 14 && streak.loggedToday) {
      return { mood: 'cool', reason: `${streak.currentStreak} Hari · Boss` };
    }
    if (streak.loggedToday) {
      return { mood: 'happy', reason: 'Hari Ini Tercatat · Menyala' };
    }
  }

  return { mood: 'calm', reason: 'Kondisi Stabil · Tenang' };
}

let uidCounter = 0;

/**
 * Renders minimal eyes (and optional subtle mouth for non-calm moods) on the sleeve front.
 * In 'calm' (default app icon), strictly shows the 2 clean pill eyes matching the approved wallet icon.
 */
function renderSleeveFaceAndProps(mood, t) {
  const m = mood === 'celebrate' ? 'happy' : mood === 'idle' ? 'calm' : mood;
  const eye = t.eye;

  if (m === 'happy') {
    return {
      eyes: `
        <path d="M47 68C49 60.5 57 60.5 59 68" fill="none" stroke="${eye}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M69 68C71 60.5 79 60.5 81 68" fill="none" stroke="${eye}" stroke-width="4.2" stroke-linecap="round"/>
      `,
      mouth: `
        <path class="urp-mascot-coin-hole" d="M58.5 76C60.5 81 67.5 81 69.5 76" fill="none" stroke="${eye}" stroke-width="3" stroke-linecap="round"/>
      `,
      prop: ''
    };
  }

  if (m === 'payday') {
    return {
      eyes: `
        <path d="M53.5 58L55.6 64.2L61.8 66.3L55.6 68.4L53.5 74.6L51.4 68.4L45.2 66.3L51.4 64.2Z" fill="${t.spark}"/>
        <path d="M74.5 58L76.6 64.2L82.8 66.3L76.6 68.4L74.5 74.6L72.4 68.4L66.2 66.3L72.4 64.2Z" fill="${t.spark}"/>
      `,
      mouth: `
        <path class="urp-mascot-coin-hole" d="M58.5 80.5C60.8 84 67.2 84 69.5 80.5" fill="none" stroke="${eye}" stroke-width="2.8" stroke-linecap="round"/>
      `,
      prop: ''
    };
  }

  if (m === 'wink') {
    return {
      eyes: `
        <rect x="49.8" y="60" width="7.4" height="16.5" rx="3.7" fill="${eye}"/>
        <path d="M69 68.5C71 61.5 79 61.5 81 68.5" fill="none" stroke="${eye}" stroke-width="4.2" stroke-linecap="round"/>
      `,
      mouth: `
        <path class="urp-mascot-coin-hole" d="M59 82C61.8 85 66.5 84.5 69.2 81" fill="none" stroke="${eye}" stroke-width="2.8" stroke-linecap="round"/>
      `,
      prop: ''
    };
  }

  if (m === 'shocked') {
    return {
      eyes: `
        <circle cx="53.2" cy="66.5" r="5.6" fill="${eye}"/>
        <circle cx="74.8" cy="66.5" r="5.6" fill="${eye}"/>
      `,
      mouth: `
        <ellipse class="urp-mascot-coin-hole" cx="64" cy="82.2" rx="4.2" ry="5.2" fill="${eye}"/>
      `,
      prop: ''
    };
  }

  if (m === 'worried') {
    return {
      eyes: `
        <path d="M47 60L57.5 56.5" stroke="${eye}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M81 60L70.5 56.5" stroke="${eye}" stroke-width="2.8" stroke-linecap="round"/>
        <rect x="50" y="63.5" width="7" height="12.5" rx="3.5" fill="${eye}"/>
        <rect x="71" y="63.5" width="7" height="12.5" rx="3.5" fill="${eye}"/>
      `,
      mouth: `
        <path class="urp-mascot-coin-hole" d="M58 84C60.5 79.5 67.5 79.5 70 84" fill="none" stroke="${eye}" stroke-width="3" stroke-linecap="round"/>
      `,
      prop: ''
    };
  }

  if (m === 'cool') {
    return {
      eyes: `
        <rect x="38" y="60.5" width="22" height="13.5" rx="4.8" fill="#111827"/>
        <rect x="68" y="60.5" width="22" height="13.5" rx="4.8" fill="#111827"/>
        <rect x="59" y="63.5" width="10" height="3.2" fill="#111827"/>
        <line x1="42.5" y1="63.5" x2="49.5" y2="70.5" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="72.5" y1="63.5" x2="79.5" y2="70.5" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="1.8" stroke-linecap="round"/>
      `,
      mouth: `
        <path class="urp-mascot-coin-hole" d="M59.2 82.2H68.8" fill="none" stroke="${eye}" stroke-width="2.8" stroke-linecap="round"/>
      `,
      prop: ''
    };
  }

  if (m === 'sleepy') {
    return {
      eyes: `
        <path d="M47 68C49 74 57 74 59 68" fill="none" stroke="${eye}" stroke-width="3.8" stroke-linecap="round"/>
        <path d="M69 68C71 74 79 74 81 68" fill="none" stroke="${eye}" stroke-width="3.8" stroke-linecap="round"/>
      `,
      mouth: `
        <circle class="urp-mascot-coin-hole" cx="64" cy="82" r="3" fill="${eye}"/>
      `,
      prop: ''
    };
  }

  // Classic 'calm' plain blue-top card-sleeve wallet: strictly 2 minimal pill eyes, zero mouth clutter
  return {
    eyes: `
      <rect x="50.1" y="60" width="7.4" height="16.5" rx="3.7" fill="${eye}"/>
      <rect x="70.5" y="60" width="7.4" height="16.5" rx="3.7" fill="${eye}"/>
    `,
    mouth: '',
    prop: ''
  };
}

function renderHat(hatId) {
  if (hatId === 'mandarin') {
    return `
      <g class="urp-mascot-hat">
        <path d="M42 25C44 14 53 9.5 64 9.5C75 9.5 84 14 86 25H42Z" fill="#232632"/>
        <rect x="40" y="23" width="48" height="5.5" rx="2.75" fill="#D63E3A"/>
        <line x1="64" y1="10.5" x2="64" y2="23" stroke="#E8C268" stroke-opacity="0.7" stroke-width="1.3"/>
        <circle cx="64" cy="8.2" r="3.6" fill="#E8C268"/>
      </g>
    `;
  }
  if (hatId === 'santa') {
    return `
      <g class="urp-mascot-hat" transform="rotate(10 64 21)">
        <path d="M44 26C47 13.5 59 7 77 10C81.5 11 84.5 14.5 83 19.5L77.5 26H44Z" fill="#D9383A"/>
        <circle cx="84" cy="18.8" r="4.8" fill="#FFFDF8"/>
        <rect x="41.5" y="23.5" width="41" height="6.8" rx="3.4" fill="#FFFDF8"/>
      </g>
    `;
  }
  if (hatId === 'party') {
    return `
      <g class="urp-mascot-hat" transform="rotate(-10 64 22)">
        <polygon points="64,3 49,26 79,26" fill="#E8C268"/>
        <line x1="56.5" y1="14.5" x2="71.5" y2="14.5" stroke="#181A24" stroke-opacity="0.45" stroke-width="2.5"/>
        <line x1="52.5" y1="20.5" x2="75.5" y2="20.5" stroke="#D63E3A" stroke-width="2.5"/>
        <circle cx="64" cy="3.8" r="3.6" fill="#FFFDF8"/>
      </g>
    `;
  }
  if (hatId === 'crown') {
    return `
      <g class="urp-mascot-hat">
        <path d="M45 26L48 11.5L56.5 18.5L64 8.5L71.5 18.5L80 11.5L83 26H45Z" fill="#F2C864"/>
        <rect x="45" y="23" width="38" height="4" rx="2" fill="#D9A338"/>
      </g>
    `;
  }
  if (hatId === 'headband') {
    return `
      <g class="urp-mascot-hat">
        <path d="M27 38C36 28 49 24 64 24C79 24 92 28 101 38L96.5 42C89 33.5 77 30 64 30C51 30 39 33.5 31.5 42Z" fill="#D63E3A"/>
        <rect x="57.5" y="23.5" width="13" height="6.5" rx="2" fill="#E8C268"/>
      </g>
    `;
  }
  return '';
}

function renderFx(fxId, sparkColor) {
  if (fxId === 'sparkle') {
    return `
      <g class="urp-mascot-fx urp-mascot-sparks">
        <path d="M108 22L110 27.5L115.5 29.5L110 31.5L108 37L106 31.5L100.5 29.5L106 27.5Z" fill="${sparkColor}" opacity="0.92"/>
        <path d="M19 36L20.5 39.5L24 41L20.5 42.5L19 46L17.5 42.5L14 41L17.5 39.5Z" fill="#FDE047" opacity="0.85"/>
      </g>
    `;
  }
  if (fxId === 'streak') {
    return `
      <g class="urp-mascot-fx urp-mascot-sparks">
        <path d="M17 64C17 36 38 15 64 15C90 15 111 36 111 64" fill="none" stroke="#FF9F0A" stroke-opacity="0.38" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M103 24C107.5 17.5 113 21 111 28.5C114.5 27.8 115.5 33.2 110 35.8C104 37.6 100.5 31.5 103 24Z" fill="#FF9F0A"/>
        <path d="M105.8 28.5C107.5 25.8 109.5 27.5 108.6 31C106.8 32.8 105 31 105.8 28.5Z" fill="#FFE082"/>
      </g>
    `;
  }
  if (fxId === 'confetti') {
    return `
      <g class="urp-mascot-fx urp-mascot-sparks">
        <rect x="16" y="24" width="5.5" height="5.5" rx="1.4" transform="rotate(24 18.7 26.7)" fill="#F4CD6A"/>
        <rect x="106" y="26" width="5.5" height="5.5" rx="1.4" transform="rotate(-18 108.7 28.7)" fill="#EF4444"/>
        <circle cx="19" cy="98" r="2.8" fill="#4ADE80"/>
        <circle cx="109" cy="96" r="3" fill="#F4CD6A"/>
        <path d="M103 14L104.6 18L108.6 19.6L104.6 21.2L103 25.2L101.4 21.2L97.4 19.6L101.4 18Z" fill="#FFFDF8"/>
      </g>
    `;
  }
  if (fxId === 'halo') {
    return `
      <g class="urp-mascot-fx">
        <circle cx="64" cy="64" r="54" fill="none" stroke="${sparkColor}" stroke-opacity="0.52" stroke-width="1.8" stroke-dasharray="6 5"/>
      </g>
    `;
  }
  return '';
}

/**
 * Renders the Plain Blue-Top Card-Sleeve Wallet Mascot SVG with 2.5D parallax face hooks.
 */
export function renderCoinMascotSvg({
  mood = 'calm',
  eventTheme = 'default',
  hat = 'none',
  fx = 'sparkle',
  size = 64,
  withBackground = false,
  animated = false,
  className = ''
} = {}) {
  const t = resolveMascotTheme(eventTheme);
  const uid = `cm_${++uidCounter}`;
  const effectiveFx = (mood === 'celebrate' || mood === 'payday') && fx === 'none' ? 'confetti' : fx;
  const yOffset = hat !== 'none' ? 5 : 0;
  const face = renderSleeveFaceAndProps(mood, t);

  const cls = ['urp-mascot-svg', animated ? 'is-animated' : '', `is-mood-${mood}`, className]
    .filter(Boolean)
    .join(' ');

  // Clean ivory-satin rounded square sleeve (x=24..104, y=29..107, r=14) with centered top thumb-notch
  const sleevePath = [
    'M38 29',
    'H46',
    'C49 29 50.2 30.2 51.8 33.1',
    'L53.2 35.4',
    'C54.2 37 55.5 37.6 57.6 37.6',
    'H70.4',
    'C72.5 37.6 73.8 37 74.8 35.4',
    'L76.2 33.1',
    'C77.8 30.2 79 29 82 29',
    'H90',
    'A14 14 0 0 1 104 43',
    'V93',
    'A14 14 0 0 1 90 107',
    'H38',
    'A14 14 0 0 1 24 93',
    'V43',
    'A14 14 0 0 1 38 29',
    'Z'
  ].join(' ');

  return `
    <svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 128 128" fill="none" role="img" aria-label="Maskot Dompet uRP">
      <defs>
        <linearGradient id="${uid}_bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${t.bgTop}"/>
          <stop offset="100%" stop-color="${t.bgBot}"/>
        </linearGradient>
        <radialGradient id="${uid}_shadow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stop-color="#000000" stop-opacity="0.48"/>
          <stop offset="68%" stop-color="#000000" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${uid}_card" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${t.cardTop}"/>
          <stop offset="100%" stop-color="${t.cardBot}"/>
        </linearGradient>
        <linearGradient id="${uid}_sleeve" x1="0.14" y1="0.06" x2="0.86" y2="0.96">
          <stop offset="0%" stop-color="${t.dishBot}"/>
          <stop offset="62%" stop-color="${t.dishTop}"/>
          <stop offset="100%" stop-color="${t.rimDark}"/>
        </linearGradient>
        <linearGradient id="${uid}_rim" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stop-color="${t.rimLight}" stop-opacity="0.95"/>
          <stop offset="48%" stop-color="${t.rimLight}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${t.rimEdge}" stop-opacity="0.85"/>
        </linearGradient>
      </defs>
      ${withBackground ? `
        <rect width="128" height="128" fill="url(#${uid}_bg)"/>
        <ellipse cx="64" cy="110.5" rx="38" ry="6.5" fill="url(#${uid}_shadow)"/>
      ` : ''}
      <g class="urp-mascot-body" ${yOffset ? `transform="translate(0, ${yOffset})"` : ''}>
        <g class="urp-mascot-coin urp-mascot-coin-disc urp-mascot-chassis">
          <rect ${face.mouth ? '' : 'class="urp-mascot-coin-hole" '}x="27" y="21.5" width="74" height="28" rx="8" fill="url(#${uid}_card)" stroke="${t.cardHighlight}" stroke-opacity="0.42" stroke-width="0.9"/>
          <path d="${sleevePath}" fill="url(#${uid}_sleeve)" stroke="url(#${uid}_rim)" stroke-width="1.2"/>
          <path d="M38 29.8H46C48.5 29.8 49.6 30.8 51.1 33.4L52.5 35.7C53.7 37.5 55.2 38.3 57.6 38.3H70.4C72.8 38.3 74.3 37.5 75.5 35.7L76.9 33.4C78.4 30.8 79.5 29.8 82 29.8H90" fill="none" stroke="${t.rimLight}" stroke-opacity="0.72" stroke-width="1.1" stroke-linecap="round"/>
        </g>
        <g class="urp-mascot-face-parallax">
          <g class="urp-mascot-eyes">
            ${face.eyes}
          </g>
          ${face.mouth}
        </g>
        ${face.prop ? `<g class="urp-mascot-prop">${face.prop}</g>` : ''}
        ${renderHat(hat)}
      </g>
      ${renderFx(effectiveFx, t.spark)}
    </svg>
  `.trim();
}

export const renderWalletMascotSvg = renderCoinMascotSvg;
