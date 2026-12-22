// uRP Home Wallet Cards Stack, Unified Custom Card Sheet & Home Widget Customizer
// 5 Original Heritage Dual-Mode Colors + 4 Distinct Pink Styles (Pure CSS + Inline SVG)
import { icon } from './icons.js';
import { formatMoney, resolveBalanceMaskStyle, getPrivacyDisplay } from '../core/currencies.js';
import { getAccountStats } from '../core/ledger.js';

export const DEFAULT_WALLET_CARD_STYLE = 'pink-confetti';
export const WALLET_HOLD_DURATION_MS = 1400;
export const WALLET_HOLD_FLASH_MS = 110;

export const CLASSIC_WALLET_COLORS = Object.freeze([
  { id: 'navy', name: 'Navy', desc: 'Biru klasik heritage' },
  { id: 'forest', name: 'Forest', desc: 'Hijau zamrud gelap' },
  { id: 'charcoal', name: 'Charcoal', desc: 'Abu obsidian elegan' },
  { id: 'burgundy', name: 'Burgundy', desc: 'Merah anggur klasik' },
  { id: 'camel', name: 'Camel', desc: 'Cokelat kulit hangat' }
]);

export const WALLET_CARD_STYLES = Object.freeze([
  {
    id: 'pink-confetti',
    name: 'Pink Confetti',
    desc: 'Blush lembut dengan bintik & kapsul confetti abstrak.'
  },
  {
    id: 'pink-liquid',
    name: 'Pink Liquid',
    desc: 'Gradasi pink halus dengan gelombang liquid organik.'
  },
  {
    id: 'pink-noise',
    name: 'Pink Noise',
    desc: 'Dusty mauve editorial dengan tekstur grain mikro.'
  },
  {
    id: 'pink-orbit',
    name: 'Pink Orbit',
    desc: 'Pastel pink asimetris dengan cincin orbit futuristik.'
  }
]);

export const ALL_WALLET_CARD_STYLES = Object.freeze([
  ...CLASSIC_WALLET_COLORS,
  ...WALLET_CARD_STYLES
]);

export const CARD_PATTERNS = Object.freeze([
  { id: 'metal-mesh', label: 'Faceted Mesh', desc: 'Jaring segitiga metalik berfaset' },
  { id: 'brushed-metal', label: 'Brushed Metal', desc: 'Guratan titanium horizontal halus' },
  { id: 'topo-contour', label: 'Topografi', desc: 'Garis kontur berlapis modern' },
  { id: 'orbital-rings', label: 'Orbit', desc: 'Cincin geometris minimalis' },
  { id: 'silk-waves', label: 'Silk Wave', desc: 'Gelombang cairan lembut' },
  { id: 'clean', label: 'Polos', desc: 'Permukaan satin polos bersih' }
]);

export const METAL_CARD_PALETTES = Object.freeze([
  { id: 'obsidian-gold', name: 'Metal Reserve', desc: 'Hitam obsidian, slate biru & kilau champagne', bg: '#050609', glow: '#e4d5bc', glowPos: 'top-right', styleId: 'navy', pattern: 'metal-mesh' },
  { id: 'graphite-titanium', name: 'Titanium Carbon', desc: 'Abu obsidian & pantulan perak', bg: '#11141a', glow: '#dce5f2', glowPos: 'top-right', styleId: 'charcoal', pattern: 'metal-mesh' },
  { id: 'cobalt-aurora', name: 'Cobalt Metal', desc: 'Biru dalam & cahaya es biru', bg: '#08142b', glow: '#7dd3fc', glowPos: 'top-right', styleId: 'navy', pattern: 'metal-mesh' },
  { id: 'emerald-obsidian', name: 'Emerald Noir', desc: 'Zamrud gelap & aksen mint', bg: '#06140e', glow: '#86efac', glowPos: 'top-right', styleId: 'forest', pattern: 'metal-mesh' },
  { id: 'bronze-noir', name: 'Bronze Gold', desc: 'Hitam perunggu & kilau emas hangat', bg: '#130e0a', glow: '#f3c882', glowPos: 'top-right', styleId: 'camel', pattern: 'metal-mesh' },
  { id: 'crimson-velvet', name: 'Crimson Carbon', desc: 'Anggur gelap & kilau rose gold', bg: '#17080e', glow: '#fda4af', glowPos: 'top-right', styleId: 'burgundy', pattern: 'metal-mesh' }
]);

export const CARD_ART_CATEGORIES = Object.freeze([
  { id: 'all', label: 'Semua' },
  { id: 'dark', label: 'Dark & Metal' },
  { id: 'batik', label: 'Batik' },
  { id: 'light', label: 'Silver & Light' },
  { id: 'vibrant', label: 'Color & Silk' }
]);

export const CARD_ART_ASSETS = Object.freeze([
  // Dark & Sculpted Metal (16)
  { id: 'brushed-steel-curve', name: 'Obsidian Petal', category: 'dark', src: './assets/cards/card_brushed_steel_curve.jpg', bg: '#101012', isLight: false },
  { id: 'poly-obsidian', name: 'Poly Obsidian', category: 'dark', src: './assets/cards/card_poly_obsidian.jpg', bg: '#0f1214', isLight: false },
  { id: 'slash-noir', name: 'Noir Slash', category: 'dark', src: './assets/cards/card_slash_noir.jpg', bg: '#151618', isLight: false },
  { id: 'poly-charcoal', name: 'Carbon Facet', category: 'dark', src: './assets/cards/card_poly_charcoal.jpg', bg: '#1a1e20', isLight: false },
  { id: 'arch-slate', name: 'Arch Slate', category: 'dark', src: './assets/cards/card_arch_slate.jpg', bg: '#3c474d', isLight: false },
  { id: 'arch-gold', name: 'Arch Gold', category: 'dark', src: './assets/cards/card_arch_gold.jpg', bg: '#b08834', isLight: false },
  { id: 'prioritas-bronze', name: 'Espresso Bronze', category: 'dark', src: './assets/cards/card_prioritas_bronze.jpg', bg: '#311f15', isLight: false },
  { id: 'royal-cobalt-glass', name: 'Cobalt Glass', category: 'dark', src: './assets/cards/card_royal_cobalt_glass.jpg', bg: '#042556', isLight: false },
  { id: 'cimb-accor-dark', name: 'Accor Noir', category: 'dark', src: './assets/cards/card_cimb_accor_dark.jpg', bg: '#141518', isLight: false },
  { id: 'dbs-travel-black', name: 'Globe Mesh Noir', category: 'dark', src: './assets/cards/card_dbs_travel_black.jpg', bg: '#181a1d', isLight: false },
  { id: 'permata-dot-noir', name: 'Dot Starburst', category: 'dark', src: './assets/cards/card_permata_dot_noir.jpg', bg: '#111113', isLight: false },
  { id: 'danamon-gold-waves', name: 'Gold Frequency', category: 'dark', src: './assets/cards/card_danamon_gold_waves.jpg', bg: '#121214', isLight: false },
  { id: 'maybank-skyline-noir', name: 'Skyline Noir', category: 'dark', src: './assets/cards/card_maybank_skyline_noir.jpg', bg: '#1d1b1a', isLight: false },
  { id: 'mega-navy-gold-ribbon', name: 'Navy Gold Silk', category: 'dark', src: './assets/cards/card_mega_navy_gold_ribbon.jpg', bg: '#091838', isLight: false },
  { id: 'blu-garuda-night', name: 'Midnight Arc', category: 'dark', src: './assets/cards/card_blu_garuda_night.jpg', bg: '#142030', isLight: false },
  { id: 'blu-cyan-wave', name: 'Obsidian Cyan Wave', category: 'dark', src: './assets/cards/card_blu_cyan_wave.jpg', bg: '#181c22', isLight: false },

  // Batik & Heritage (10)
  { id: 'navy-gold-batik', name: 'Batik Royal', category: 'batik', src: './assets/cards/card_navy_gold_batik.jpg', bg: '#0f1820', isLight: false },
  { id: 'silver-pearl-batik', name: 'Batik Silver', category: 'batik', src: './assets/cards/card_silver_pearl_batik.jpg', bg: '#c6c7ca', isLight: true },
  { id: 'megamendung-noir', name: 'Megamendung', category: 'batik', src: './assets/cards/card_megamendung_noir.jpg', bg: '#141518', isLight: false },
  { id: 'obsidian-batik-trim', name: 'Obsidian Trim', category: 'batik', src: './assets/cards/card_obsidian_batik_trim.jpg', bg: '#0b0c0e', isLight: false },
  { id: 'crimson-batik-gold', name: 'Crimson Batik', category: 'batik', src: './assets/cards/card_crimson_batik_gold.jpg', bg: '#5e0709', isLight: false },
  { id: 'royal-blue-batik', name: 'Azure Batik', category: 'batik', src: './assets/cards/card_royal_blue_batik.jpg', bg: '#0b327b', isLight: false },
  { id: 'songket-crimson', name: 'Songket Maroon', category: 'batik', src: './assets/cards/card_songket_crimson.jpg', bg: '#120606', isLight: false },
  { id: 'parang-bronze-gold', name: 'Parang Gold', category: 'batik', src: './assets/cards/card_parang_bronze_gold.jpg', bg: '#1d0d04', isLight: false },
  { id: 'cimb-seigaiha', name: 'Seigaiha Gold', category: 'batik', src: './assets/cards/card_cimb_seigaiha.jpg', bg: '#585a5e', isLight: false },
  { id: 'mega-merah-putih', name: 'Merah Putih', category: 'batik', src: './assets/cards/card_mega_merah_putih.jpg', bg: '#b21e22', isLight: true },

  // Silver & Light (17)
  { id: 'silver-petal', name: 'Silver Petal', category: 'light', src: './assets/cards/card_silver_petal.jpg', bg: '#f2f3f5', isLight: true },
  { id: 'silk-loop-white', name: 'Pearl Ribbon', category: 'light', src: './assets/cards/card_silk_loop_white.jpg', bg: '#eef2f6', isLight: true },
  { id: 'paper-space', name: 'Ice Cosmos', category: 'light', src: './assets/cards/card_paper_space.jpg', bg: '#e1f2fc', isLight: true },
  { id: 'arch-silver', name: 'Arch Silver', category: 'light', src: './assets/cards/card_arch_silver.jpg', bg: '#c6c8cc', isLight: true },
  { id: 'globe-platinum', name: 'Platinum Globe', category: 'light', src: './assets/cards/card_globe_platinum.jpg', bg: '#d4d7dc', isLight: true },
  { id: 'silver-guilloche', name: 'Silver Filigree', category: 'light', src: './assets/cards/card_silver_guilloche.jpg', bg: '#cdd4dc', isLight: true },
  { id: 'danamon-gold-filigree', name: 'Gold Filigree', category: 'light', src: './assets/cards/card_danamon_gold_filigree.jpg', bg: '#ccb672', isLight: true },
  { id: 'danamon-rosegold-filigree', name: 'Rose Filigree', category: 'light', src: './assets/cards/card_danamon_rosegold_filigree.jpg', bg: '#cfa898', isLight: true },
  { id: 'silver-constellation', name: 'Constellation', category: 'light', src: './assets/cards/card_silver_constellation.jpg', bg: '#c3c8ce', isLight: true },
  { id: 'sage-wireframe', name: 'Sage Mesh', category: 'light', src: './assets/cards/card_sage_wireframe.jpg', bg: '#c0d1cb', isLight: true },
  { id: 'poly-ice', name: 'Ice Facet', category: 'light', src: './assets/cards/card_poly_ice.jpg', bg: '#e7ebf6', isLight: true },
  { id: 'bri-ovo-cream', name: 'Warm Arch', category: 'light', src: './assets/cards/card_bri_ovo_cream.jpg', bg: '#f8eedf', isLight: true },
  { id: 'cimb-accor-silver', name: 'Accor Silver', category: 'light', src: './assets/cards/card_cimb_accor_silver.jpg', bg: '#9ea2a6', isLight: true },
  { id: 'mandiri-silver-weave', name: 'Silver Weave', category: 'light', src: './assets/cards/card_mandiri_silver_weave.jpg', bg: '#c8cacd', isLight: true },
  { id: 'ocbc-sail-silver', name: 'Sail Silver', category: 'light', src: './assets/cards/card_ocbc_sail_silver.jpg', bg: '#c9cdd2', isLight: true },
  { id: 'dbs-travel-white', name: 'Globe Mesh White', category: 'light', src: './assets/cards/card_dbs_travel_white.jpg', bg: '#eef0f2', isLight: true },
  { id: 'paspor-gold-squares', name: 'Paspor Gold Glass', category: 'light', src: './assets/cards/card_paspor_gold_squares.jpg', bg: '#c8b26e', isLight: true },

  // Color & Silk (21)
  { id: 'cyan-petal', name: 'Cyan Petal', category: 'vibrant', src: './assets/cards/card_cyan_petal.jpg', bg: '#073660', isLight: false },
  { id: 'silk-loop-cobalt', name: 'Cobalt Ribbon', category: 'vibrant', src: './assets/cards/card_silk_loop_cobalt.jpg', bg: '#0f47b8', isLight: false },
  { id: 'cerulean-silk', name: 'Cerulean Silk', category: 'vibrant', src: './assets/cards/card_cerulean_silk.jpg', bg: '#0e7cc4', isLight: false },
  { id: 'cobalt-prism-arc', name: 'Prism Arc', category: 'vibrant', src: './assets/cards/card_cobalt_prism_arc.jpg', bg: '#02255c', isLight: false },
  { id: 'paper-universe', name: 'Aurora Cosmos', category: 'vibrant', src: './assets/cards/card_paper_universe.jpg', bg: '#042e57', isLight: false },
  { id: 'aurora-nex', name: 'Aurora Aqua', category: 'vibrant', src: './assets/cards/card_aurora_nex.jpg', bg: '#2cc7c7', isLight: false },
  { id: 'prism-vibe', name: 'Prism Mosaic', category: 'vibrant', src: './assets/cards/card_prism_vibe.jpg', bg: '#27c4e8', isLight: false },
  { id: 'bri-easycard', name: 'Aqua Split', category: 'vibrant', src: './assets/cards/card_bri_easycard.jpg', bg: '#216ce8', isLight: false },
  { id: 'cimb-cathay-teal', name: 'Cathay Teal', category: 'vibrant', src: './assets/cards/card_cimb_cathay_teal.jpg', bg: '#166876', isLight: false },
  { id: 'ocbc-90n-flare', name: 'Starburst Blue', category: 'vibrant', src: './assets/cards/card_ocbc_90n_flare.jpg', bg: '#0d46a8', isLight: false },
  { id: 'ocbc-sail-blue', name: 'Sail Cobalt', category: 'vibrant', src: './assets/cards/card_ocbc_sail_blue.jpg', bg: '#1462c4', isLight: false },
  { id: 'uob-preferred-wave', name: 'Ocean Pulse', category: 'vibrant', src: './assets/cards/card_uob_preferred_wave.jpg', bg: '#0a3a8a', isLight: false },
  { id: 'uob-tmrw-aurora', name: 'Neon Sunset', category: 'vibrant', src: './assets/cards/card_uob_tmrw_aurora.jpg', bg: '#c83498', isLight: false },
  { id: 'hsbc-live-prism', name: 'Prism Flare', category: 'vibrant', src: './assets/cards/card_hsbc_live_prism.jpg', bg: '#c23456', isLight: false },
  { id: 'permata-sakura-blue', name: 'Sakura Cobalt', category: 'vibrant', src: './assets/cards/card_permata_sakura_blue.jpg', bg: '#1242b4', isLight: false },
  { id: 'permata-emerald-leaf', name: 'Emerald Leaf', category: 'vibrant', src: './assets/cards/card_permata_emerald_leaf.jpg', bg: '#104e5e', isLight: false },
  { id: 'paspor-blue-squares', name: 'Paspor Blue Glass', category: 'vibrant', src: './assets/cards/card_paspor_blue_squares.jpg', bg: '#3298dc', isLight: false },
  { id: 'jenius-wave-blue', name: 'Wave Cyan', category: 'vibrant', src: './assets/cards/card_jenius_wave_blue.jpg', bg: '#22a8e8', isLight: false },
  { id: 'jenius-wave-green', name: 'Wave Emerald', category: 'vibrant', src: './assets/cards/card_jenius_wave_green.jpg', bg: '#5cb434', isLight: false },
  { id: 'jenius-wave-orange', name: 'Wave Tangerine', category: 'vibrant', src: './assets/cards/card_jenius_wave_orange.jpg', bg: '#f07414', isLight: false },
  { id: 'jenius-wave-yellow', name: 'Wave Amber', category: 'vibrant', src: './assets/cards/card_jenius_wave_yellow.jpg', bg: '#f4c018', isLight: true }
]);

export function resolveCardArtId(val) {
  return CARD_ART_ASSETS.some((a) => a.id === val) ? val : '';
}

export const CARD_GLOW_POSITIONS = Object.freeze([
  { id: 'top-right', label: 'Kanan Atas', xPct: 90, yPct: 10 },
  { id: 'top-left', label: 'Kiri Atas', xPct: 12, yPct: 12 },
  { id: 'bottom-right', label: 'Kanan Bawah', xPct: 88, yPct: 88 },
  { id: 'center', label: 'Tengah', xPct: 54, yPct: 40 },
  { id: 'none', label: 'Mati', xPct: 90, yPct: 10 }
]);

export const CARD_GLOW_COLORS = Object.freeze([
  { id: 'champagne', name: 'Champagne', hex: '#e8d2ac' },
  { id: 'silver', name: 'Perak', hex: '#dbe6f5' },
  { id: 'cyan', name: 'Es Biru', hex: '#7dd3fc' },
  { id: 'gold', name: 'Emas', hex: '#f3c882' },
  { id: 'rose', name: 'Rose Gold', hex: '#fbcfe8' },
  { id: 'mint', name: 'Mint', hex: '#86efac' }
]);

export const WALLET_TYPES = Object.freeze([
  { id: 'bank', label: 'Bank', defaultIcon: 'bank' },
  { id: 'ewallet', label: 'E-Wallet', defaultIcon: 'ewallet' },
  { id: 'cash', label: 'Cash', defaultIcon: 'cash' },
  { id: 'card', label: 'Kartu', defaultIcon: 'creditCard' },
  { id: 'pulsa', label: 'Pulsa & Paket', defaultIcon: 'pulsa' },
  { id: 'savings', label: 'Tabungan', defaultIcon: 'savings' },
  { id: 'invest', label: 'Investasi', defaultIcon: 'trendingUp' },
  { id: 'other', label: 'Lainnya', defaultIcon: 'wallet' }
]);

export const WALLET_CARD_ICONS = Object.freeze([
  { id: 'bank', label: 'Bank' },
  { id: 'ewallet', label: 'E-Wallet' },
  { id: 'cash', label: 'Cash' },
  { id: 'creditCard', label: 'Kartu' },
  { id: 'pulsa', label: 'Pulsa' },
  { id: 'savings', label: 'Tabungan' },
  { id: 'trendingUp', label: 'Investasi' },
  { id: 'wallet', label: 'Dompet' }
]);

export function resolveWalletTypeId(acc, groupName = '') {
  const explicit = acc?.walletType;
  if (explicit && WALLET_TYPES.some((t) => t.id === explicit)) return explicit;
  const hay = `${acc?.name || ''} ${groupName || ''}`.toLowerCase();
  if (/\b(gopay|ovo|dana|shopeepay|linkaja|isaku|sakuku|ewallet|e-wallet)\b/.test(hay)) return 'ewallet';
  if (/\b(cash|tunai|uang tunai|kas)\b/.test(hay)) return 'cash';
  if (/\b(pulsa|telkomsel|indosat|xl|tri|smartfren|by\.u|axis|kuota)\b/.test(hay)) return 'pulsa';
  if (/\b(tabungan|saving|deposito|darurat|vault)\b/.test(hay)) return 'savings';
  if (/\b(invest|saham|reksadana|bibit|bareksa|crypto|emas|stock)\b/.test(hay)) return 'invest';
  if (/\b(kartu|credit|kredit|debit|visa|mastercard|flazz|emoney|e-money|brizzi)\b/.test(hay)) return 'card';
  return 'bank';
}

export function resolveWalletTypeMeta(domain, acc, overrideTypeId = null) {
  const group = (domain?.accountGroups || []).find((g) => g.id === acc?.groupId);
  const typeId = (overrideTypeId && WALLET_TYPES.some((t) => t.id === overrideTypeId))
    ? overrideTypeId
    : resolveWalletTypeId(acc, group?.name || '');
  return WALLET_TYPES.find((t) => t.id === typeId) || WALLET_TYPES[0];
}

export function resolveWalletCardIcon(domain, acc, overrideIcon = null, overrideTypeId = null) {
  const validIcon = (id) => id && WALLET_CARD_ICONS.some((ic) => ic.id === id);
  if (validIcon(overrideIcon)) return overrideIcon;
  if (validIcon(acc?.walletIcon)) return acc.walletIcon;
  return resolveWalletTypeMeta(domain, acc, overrideTypeId).defaultIcon;
}

export const WIDGET_SHAPES = Object.freeze([
  { id: 'square', label: 'Kotak' },
  { id: 'wide', label: 'Horizontal' },
  { id: 'tall', label: 'Vertikal' }
]);

export const WIDGET_SIZES = Object.freeze([
  { id: 'sm', label: 'S', desc: 'Ringkas' },
  { id: 'md', label: 'M', desc: 'Sedang' },
  { id: 'lg', label: 'L', desc: 'Besar' }
]);

export const BREAKDOWN_VISUAL_STYLES = Object.freeze([
  { id: 'electric-amber', name: 'Electric Amber', desc: 'Ring emas hangat dengan aksen energi amber' },
  { id: 'neon-spectrum', name: 'Neon Spectrum', desc: 'Spektrum multi-warna tegas berpresisi tinggi' },
  { id: 'aurora', name: 'Aurora', desc: 'Aliran gradien zamrud, cyan, dan indigo halus' },
  { id: 'prism', name: 'Prism', desc: 'Segmen kristal refraksi dengan kilau spektral' }
]);

export const DEFAULT_BREAKDOWN_STYLE = 'electric-amber';

export const DEFAULT_HOME_WIDGETS = Object.freeze([
  { id: 'balance', label: 'Balance Summary', subtitle: 'Total Saldo Terpilih', enabled: false, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'income-expense', label: 'Income vs Expense', subtitle: 'Pemasukan vs Pengeluaran', enabled: true, shape: 'wide', size: 'md', groupId: 'grp_default_overview', groupLayout: 'stack' },
  { id: 'breakdown', label: 'Expense Breakdown', subtitle: 'Grafik Komposisi Pengeluaran', enabled: true, shape: 'wide', size: 'md', groupId: 'grp_default_overview', groupLayout: 'stack' },
  { id: 'cashflow', label: 'Cashflow Trend', subtitle: 'Grafik Tren Arus Kas', enabled: false, shape: 'wide', size: 'md', groupId: null },
  { id: 'income-only', label: 'Income Summary', subtitle: 'Ringkasan Pemasukan', enabled: false, shape: 'square', size: 'md', groupId: null },
  { id: 'expense-only', label: 'Expense Summary', subtitle: 'Ringkasan Pengeluaran', enabled: false, shape: 'square', size: 'md', groupId: null },
  { id: 'recent', label: '5 Transaksi Terbaru', subtitle: 'Aktivitas transaksi terakhir', enabled: true, shape: 'wide', size: 'md', groupId: null }
]);

export const WIDGET_COMBINE_PRESETS = Object.freeze([
  { id: 'ie-duo', label: 'Pemasukan + Pengeluaran', memberIds: ['income-only', 'expense-only'], shape: 'wide' },
  { id: 'cash-income', label: 'Cashflow + Income', memberIds: ['cashflow', 'income-only'], shape: 'wide' },
  { id: 'break-flow', label: 'Breakdown + Arus Kas', memberIds: ['breakdown', 'cashflow'], shape: 'tall' }
]);

export const HOME_WIDGET_PERIODS = Object.freeze([
  { id: '7d', label: '7 Hari' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'year', label: 'Tahun Ini' }
]);

export const HOME_CASHFLOW_MODES = Object.freeze([
  { id: 'net', label: 'Arus Kas', desc: 'Selisih bersih · Masuk & keluar' },
  { id: 'income', label: 'Pemasukan', desc: 'Total dana masuk periode ini' },
  { id: 'spending', label: 'Pengeluaran', desc: 'Total belanja & rata-rata/hr' },
  { id: 'savings', label: 'Tabungan', desc: 'Progress simpanan & sisa aman/hr' }
]);

export const TREEMAP_DARK_PALETTES = Object.freeze([
  { id: 'obsidian', label: 'Titanium', desc: 'Titanium gelap matte', swatch: 'linear-gradient(155deg,#27272c 0%,#1b1b1f 100%)', accent: '#141417' },
  { id: 'navy', label: 'Midnight Navy', desc: 'Biru malam tenang', swatch: '#1a2b42', accent: '#14171e' },
  { id: 'bronze', label: 'Bronze', desc: 'Titanium hangat', swatch: '#3c342a', accent: '#191715' },
  { id: 'emerald', label: 'Emerald', desc: 'Zamrud gelap', swatch: '#193228', accent: '#161919' },
  { id: 'burgundy', label: 'Burgundy', desc: 'Merah anggur', swatch: '#3a1c25', accent: '#181618' }
]);

export const HOME_TREEMAP_PERIODS = Object.freeze([
  { id: 'month', label: 'Bulan Ini', desc: 'Pengeluaran bulan berjalan' },
  { id: 'all', label: 'Semua Waktu', desc: 'Akumulasi selama pakai app' }
]);

export const DEFAULT_TREEMAP_PALETTE = 'obsidian';

export function resolveHomeCashflowMode(val) {
  return HOME_CASHFLOW_MODES.some((m) => m.id === val) ? val : 'net';
}

export function resolveTreemapPalette(val) {
  return TREEMAP_DARK_PALETTES.some((p) => p.id === val) ? val : DEFAULT_TREEMAP_PALETTE;
}

export function resolveHomeTreemapPeriod(val) {
  return val === 'all' ? 'all' : 'month';
}

export function resolveWidgetShape(shape, fallback = 'wide') {
  return WIDGET_SHAPES.some((s) => s.id === shape) ? shape : fallback;
}

export function resolveWidgetSize(size, fallback = 'md') {
  return WIDGET_SIZES.some((s) => s.id === size) ? size : fallback;
}

export function resolveWidgetGroupLayout(layout, fallback = 'stack') {
  return layout === 'row' || layout === 'stack' ? layout : fallback;
}

export function resolveBreakdownStyle(source) {
  const val = typeof source === 'string' ? source : (source?.breakdownStyle || source?.settings?.homeBreakdownStyle);
  return BREAKDOWN_VISUAL_STYLES.some((s) => s.id === val) ? val : DEFAULT_BREAKDOWN_STYLE;
}

export function resolveHomeWidgetPeriod(domain) {
  const val = domain?.settings?.homeWidgetPeriod;
  return HOME_WIDGET_PERIODS.some((p) => p.id === val) ? val : 'month';
}

export function resolveHomeWidgetScope(domain) {
  return domain?.settings?.homeWidgetScope === 'all' ? 'all' : 'selected';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveWalletCardStyle(styleId) {
  const valid = ALL_WALLET_CARD_STYLES.some((s) => s.id === styleId);
  return valid ? styleId : DEFAULT_WALLET_CARD_STYLE;
}

export function resolveAccountCardStyle(domain, acc) {
  const perWallet = acc?.id ? domain?.settings?.walletCardStylesById?.[acc.id] : null;
  if (perWallet && ALL_WALLET_CARD_STYLES.some((s) => s.id === perWallet)) {
    return perWallet;
  }
  if (acc?.cardStyle && ALL_WALLET_CARD_STYLES.some((s) => s.id === acc.cardStyle)) {
    return acc.cardStyle;
  }
  return resolveWalletCardStyle(domain?.settings?.walletCardStyle);
}

export function getWalletStyleMeta(styleId) {
  const id = resolveWalletCardStyle(styleId);
  return ALL_WALLET_CARD_STYLES.find((s) => s.id === id) || WALLET_CARD_STYLES[0];
}

export function normalizeHexColor(val, fallback = '') {
  const clean = String(val || '').trim();
  return /^#[0-9a-f]{6}$/i.test(clean) ? clean.toLowerCase() : fallback;
}

function hexToRgb(hex) {
  const h = normalizeHexColor(hex, '#091326').slice(1);
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16)
  };
}

function rgbToCss({ r, g, b }, alpha = 1) {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return alpha >= 1 ? `rgb(${cr}, ${cg}, ${cb})` : `rgba(${cr}, ${cg}, ${cb}, ${alpha})`;
}

function mixRgb(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  };
}

function getRelativeLuminance({ r, g, b }) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function resolveCardPattern(patternId, fallback = 'auto') {
  if (patternId === 'auto') return 'auto';
  if (patternId === 'sapphire-mesh') return 'metal-mesh';
  return CARD_PATTERNS.some((p) => p.id === patternId) ? patternId : fallback;
}

export function resolveGlowPosMeta(posId) {
  return CARD_GLOW_POSITIONS.find((p) => p.id === posId) || CARD_GLOW_POSITIONS[0];
}

export function resolveCardAppearance(domain, acc, overrideDraft = null) {
  const styleId = resolveWalletCardStyle(overrideDraft?.styleId || resolveAccountCardStyle(domain, acc));
  const rawPattern = overrideDraft?.cardPattern ?? acc?.cardPattern ?? 'auto';
  const patternId = resolveCardPattern(rawPattern, 'auto');
  const customBg = normalizeHexColor(overrideDraft?.cardCustomBg ?? acc?.cardCustomBg, '');
  const glowColor = normalizeHexColor(overrideDraft?.cardGlowColor ?? acc?.cardGlowColor, '') || (customBg ? '#e8d2ac' : '');
  const glowPosId = CARD_GLOW_POSITIONS.some((p) => p.id === (overrideDraft?.cardGlowPos ?? acc?.cardGlowPos))
    ? (overrideDraft?.cardGlowPos ?? acc?.cardGlowPos)
    : 'top-right';
  const glowMeta = resolveGlowPosMeta(glowPosId);
  const hideChip = Boolean(overrideDraft?.cardHideChip ?? acc?.cardHideChip);
  const cardArtId = resolveCardArtId(overrideDraft?.cardArtId ?? acc?.cardArtId);
  const artMeta = cardArtId ? CARD_ART_ASSETS.find((a) => a.id === cardArtId) : null;

  let inlineStyle = '';
  let isLightSurface = false;

  if (artMeta) {
    isLightSurface = Boolean(artMeta.isLight);
    if (isLightSurface) {
      inlineStyle = `--wc-ink:#111827;--wc-border:rgba(15,23,42,0.14);--wc-pill:rgba(15,23,42,0.09);--wc-sheen:rgba(255,255,255,0.42);background-image:linear-gradient(115deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.06) 54%, rgba(255,255,255,0.16) 100%), url('${artMeta.src}');background-size:cover;background-position:center;`;
    } else {
      inlineStyle = `--wc-ink:#f6f8fc;--wc-border:rgba(255,255,255,0.20);--wc-pill:rgba(255,255,255,0.14);--wc-sheen:rgba(255,255,255,0.22);background-image:linear-gradient(115deg, rgba(6,8,14,0.34) 0%, rgba(6,8,14,0.08) 54%, rgba(6,8,14,0.18) 100%), url('${artMeta.src}');background-size:cover;background-position:center;`;
    }
  } else if (customBg) {
    const baseRgb = hexToRgb(customBg);
    const gRgb = hexToRgb(glowColor || '#e4d5bc');
    const lum = getRelativeLuminance(baseRgb);
    isLightSurface = lum > 0.42;
    const stopDeep = mixRgb(baseRgb, { r: 0, g: 0, b: 0 }, isLightSurface ? 0.14 : 0.45);
    const isExactReserve = !isLightSurface && (customBg === '#050609' || customBg === '#091326');
    const midTint = isExactReserve
      ? { r: 16, g: 29, b: 48 }
      : mixRgb(baseRgb, gRgb, 0.14);
    const cornerTint = isExactReserve
      ? { r: 44, g: 60, b: 82 }
      : mixRgb(baseRgb, { r: 255, g: 255, b: 255 }, isLightSurface ? 0.16 : 0.14);
    const ink = isLightSurface ? '#111827' : '#f6f8fc';
    const border = isLightSurface ? 'rgba(15, 23, 42, 0.16)' : rgbToCss(mixRgb(gRgb, { r: 255, g: 255, b: 255 }, 0.35), 0.2);
    const pill = isLightSurface ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.1)';
    const sheen = rgbToCss(gRgb, glowPosId === 'none' ? 0 : (isLightSurface ? 0.35 : 0.28));
    const glowLayer = glowPosId === 'none'
      ? ''
      : `radial-gradient(ellipse 52% 48% at ${glowMeta.xPct}% ${glowMeta.yPct}%, ${rgbToCss(gRgb, isLightSurface ? 0.38 : 0.52)}, ${rgbToCss(gRgb, isLightSurface ? 0.12 : 0.2)} 38%, ${rgbToCss(midTint, 0.15)} 65%, transparent 86%), `;
    const bgCss = `${glowLayer}linear-gradient(52deg, ${rgbToCss(stopDeep)} 0%, ${rgbToCss(baseRgb)} 34%, ${rgbToCss(midTint)} 68%, ${rgbToCss(cornerTint)} 100%)`;
    inlineStyle = `--wc-ink:${ink};--wc-border:${border};--wc-pill:${pill};--wc-sheen:${sheen};background:${bgCss};`;
  } else if (glowColor && glowPosId !== 'none') {
    const gRgb = hexToRgb(glowColor);
    const sheen = rgbToCss(gRgb, 0.24);
    inlineStyle = `--wc-sheen:${sheen};--wc-glow-overlay:radial-gradient(ellipse 70% 64% at ${glowMeta.xPct}% ${glowMeta.yPct}%, ${rgbToCss(gRgb, 0.28)}, transparent 68%);`;
  }

  const presetMetal = METAL_CARD_PALETTES.find((m) => m.bg === customBg && m.glow === glowColor);
  const tagLabel = artMeta
    ? artMeta.name
    : presetMetal
      ? presetMetal.name
      : customBg
        ? (CARD_PATTERNS.find((p) => p.id === patternId)?.label || 'Custom')
        : getWalletStyleMeta(styleId).name;

  return {
    styleId,
    patternId,
    cardArtId,
    customBg,
    glowColor: glowColor || '#e8d2ac',
    glowPosId,
    glowMeta,
    hideChip,
    isLightSurface,
    hasCustomSurface: Boolean(artMeta || customBg || (glowColor && glowPosId !== 'none')),
    inlineStyle,
    tagLabel
  };
}

export function resolveHomeWidgets(source) {
  const raw = Array.isArray(source) ? source : source?.settings?.homeWidgets;
  const saved = Array.isArray(raw) ? raw : [];
  if (saved.length === 0) return DEFAULT_HOME_WIDGETS.map((w) => ({ ...w }));
  const byId = new Map(DEFAULT_HOME_WIDGETS.map((w) => [w.id, w]));
  const result = [];
  for (const item of saved) {
    if (item && byId.has(item.id) && !result.some((r) => r.id === item.id)) {
      const def = byId.get(item.id);
      const isRecent = item.id === 'recent';
      const groupId = !isRecent && typeof item.groupId === 'string' && item.groupId.trim() ? item.groupId.trim() : null;
      result.push({
        id: item.id,
        label: def.label,
        subtitle: def.subtitle,
        enabled: item.enabled !== false,
        shape: isRecent ? 'wide' : resolveWidgetShape(item.shape, def.shape || 'wide'),
        size: resolveWidgetSize(item.size, def.size || 'md'),
        groupId,
        groupShape: groupId ? resolveWidgetShape(item.groupShape, 'wide') : undefined,
        groupSize: groupId ? resolveWidgetSize(item.groupSize, 'md') : undefined,
        groupLayout: groupId ? resolveWidgetGroupLayout(item.groupLayout, 'stack') : undefined
      });
    }
  }
  for (const def of DEFAULT_HOME_WIDGETS) {
    if (!result.some((r) => r.id === def.id)) {
      result.push({ ...def });
    }
  }
  // Normalize single-member orphan groups back to standalone
  const groupCounts = new Map();
  for (const item of result) {
    if (item.groupId && item.enabled) {
      groupCounts.set(item.groupId, (groupCounts.get(item.groupId) || 0) + 1);
    }
  }
  return result.map((item) => {
    if (item.groupId && (groupCounts.get(item.groupId) || 0) < 2) {
      const copy = { ...item, groupId: null };
      delete copy.groupShape;
      delete copy.groupSize;
      delete copy.groupLayout;
      return copy;
    }
    return item;
  });
}

export function buildHomeWidgetRenderEntries(widgets = []) {
  const overview = widgets.filter((w) => w.enabled && w.id !== 'recent');
  const entries = [];
  const seenGroups = new Set();
  for (const w of overview) {
    if (w.groupId) {
      if (seenGroups.has(w.groupId)) continue;
      seenGroups.add(w.groupId);
      const members = overview.filter((m) => m.groupId === w.groupId);
      if (members.length >= 2) {
        entries.push({
          kind: 'group',
          key: w.groupId,
          groupId: w.groupId,
          shape: resolveWidgetShape(w.groupShape, 'wide'),
          size: resolveWidgetSize(w.groupSize, 'md'),
          groupLayout: resolveWidgetGroupLayout(w.groupLayout, 'stack'),
          members
        });
        continue;
      }
    }
    entries.push({
      kind: 'single',
      key: w.id,
      widget: w,
      shape: resolveWidgetShape(w.shape, 'wide'),
      size: resolveWidgetSize(w.size, 'md')
    });
  }
  return entries;
}

export function createHomeWidgetDraft(domain) {
  return {
    period: resolveHomeWidgetPeriod(domain),
    scope: resolveHomeWidgetScope(domain),
    cashflowMode: resolveHomeCashflowMode(domain?.settings?.homeCashflowMode),
    treemapPalette: resolveTreemapPalette(domain?.settings?.homeTreemapPalette),
    treemapPeriod: resolveHomeTreemapPeriod(domain?.settings?.homeTreemapPeriod),
    breakdownStyle: resolveBreakdownStyle(domain),
    widgets: resolveHomeWidgets(domain).map((w) => ({ ...w })),
    combinePickIds: []
  };
}

export function resetHomeWidgetDraft() {
  return {
    period: 'month',
    scope: 'selected',
    cashflowMode: 'net',
    treemapPalette: DEFAULT_TREEMAP_PALETTE,
    treemapPeriod: 'month',
    breakdownStyle: DEFAULT_BREAKDOWN_STYLE,
    widgets: DEFAULT_HOME_WIDGETS.map((w) => ({ ...w })),
    combinePickIds: []
  };
}

export function combineWidgetsInDraft(draft, memberIds = [], opts = {}) {
  const validIds = [...new Set(memberIds)].filter((id) => id && id !== 'recent');
  if (validIds.length < 2) return draft;
  const widgets = resolveHomeWidgets(draft.widgets).map((w) => ({ ...w }));
  const pickedSet = new Set(validIds);
  const pickedItems = widgets.filter((w) => pickedSet.has(w.id));
  if (pickedItems.length < 2) return draft;

  const firstIdx = widgets.findIndex((w) => pickedSet.has(w.id));
  const newGroupId = `grp_${validIds.join('_').slice(0, 24)}_${Date.now().toString(36).slice(-4)}`;
  const groupShape = resolveWidgetShape(opts.shape, 'wide');
  const groupSize = resolveWidgetSize(opts.size, 'md');
  const groupLayout = resolveWidgetGroupLayout(opts.groupLayout, 'stack');

  const remaining = widgets.filter((w) => !pickedSet.has(w.id));
  const mergedItems = pickedItems.map((w) => ({
    ...w,
    enabled: true,
    groupId: newGroupId,
    groupShape,
    groupSize,
    groupLayout
  }));
  remaining.splice(Math.min(firstIdx, remaining.length), 0, ...mergedItems);
  return {
    ...draft,
    widgets: resolveHomeWidgets(remaining),
    combinePickIds: []
  };
}

export function splitWidgetGroupInDraft(draft, groupId) {
  if (!groupId) return draft;
  const widgets = resolveHomeWidgets(draft.widgets).map((w) => {
    if (w.groupId !== groupId) return w;
    const copy = { ...w, groupId: null };
    delete copy.groupShape;
    delete copy.groupSize;
    delete copy.groupLayout;
    return copy;
  });
  return {
    ...draft,
    widgets,
    combinePickIds: []
  };
}

export function reorderWidgetsInDraft(draft, fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return draft;
  const widgets = resolveHomeWidgets(draft.widgets).map((w) => ({ ...w }));
  const keyOf = (w) => (w.groupId && w.enabled ? w.groupId : w.id);

  // Extract ordered blocks keeping members grouped contiguously
  const blocks = [];
  const seen = new Set();
  for (const w of widgets) {
    const k = keyOf(w);
    if (seen.has(k)) continue;
    seen.add(k);
    blocks.push({ key: k, items: widgets.filter((x) => keyOf(x) === k) });
  }
  const fromIdx = blocks.findIndex((b) => b.key === fromKey);
  const toIdx = blocks.findIndex((b) => b.key === toKey);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return draft;

  const [moved] = blocks.splice(fromIdx, 1);
  blocks.splice(toIdx, 0, moved);
  return {
    ...draft,
    widgets: blocks.flatMap((b) => b.items)
  };
}

function detHash(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const sapphireMeshUrlCache = new Map();

function renderSapphireMeshSvg({ uid = 'card', glowHex = '#e4d5bc', glowPosId = 'top-right' } = {}) {
  const cacheKey = `${glowHex}|${glowPosId}`;
  let cachedSrc = sapphireMeshUrlCache.get(cacheKey);
  if (!cachedSrc) {
    // Ultra-fine machined 3D triangular tessellation (46x28 micro-cells, ~2,576 micro-triangles):
    // Pure alternating diagonal split (no 4-way star centers -> zero dot/circle moire artifact),
    // subtle facet luminance shift + razor-thin 0.26px specular bevel edges fading smoothly from glow corner.
    const cols = 46;
    const rows = 28;
    const w = 360;
    const h = 216;
    const posMeta = resolveGlowPosMeta(glowPosId);
    const lx = glowPosId === 'none' ? w * 0.92 : (posMeta.xPct / 100) * w;
    const ly = glowPosId === 'none' ? h * 0.04 : (posMeta.yPct / 100) * h;

    const pts = [];
    for (let r = 0; r <= rows; r += 1) {
      const row = [];
      for (let c = 0; c <= cols; c += 1) {
        const u = c / cols;
        const v = r / rows;
        const offsetRow = (r % 2 === 1 && c > 0 && c < cols) ? 0.35 / cols : 0;
        const jx = (c === 0 || c === cols) ? 0 : (detHash(c + 3, r + 5) - 0.5) * 1.4;
        const jy = (r === 0 || r === rows) ? 0 : (detHash(r + 19, c + 37) - 0.5) * 1.4;
        const x = Math.max(0, Math.min(w, (u + offsetRow) * w + jx));
        const y = Math.max(0, Math.min(h, v * h + jy));
        row.push([Number(x.toFixed(1)), Number(y.toFixed(1))]);
      }
      pts.push(row);
    }

    const tris = [];
    const addTri = (p0, p1, p2, orient, r, c) => {
      const cx = (p0[0] + p1[0] + p2[0]) / 3;
      const cy = (p0[1] + p1[1] + p2[1]) / 3;
      const dist = Math.hypot(cx - lx, cy - ly);
      const falloff = Math.max(0, 1 - dist / 245);
      if (falloff <= 0.012) return;

      const hVal = detHash(r * 53 + c * 7, orient);
      const lit = ((orient + ((r + c) & 1)) % 2 === 0);
      const fillHex = lit ? glowHex : '#03060c';
      const fillOp = lit
        ? (falloff * falloff * (0.03 + hVal * 0.13)).toFixed(3)
        : (falloff * (0.12 + hVal * 0.16)).toFixed(3);
      const strokeOp = (falloff * (0.11 + hVal * 0.18)).toFixed(3);
      const points = `${p0[0]},${p0[1]} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`;
      tris.push(`<polygon points="${points}" fill="${fillHex}" fill-opacity="${fillOp}" stroke="${glowHex}" stroke-opacity="${strokeOp}" stroke-width="0.26" stroke-linejoin="round"/>`);
    };

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const tl = pts[r][c];
        const tr = pts[r][c + 1];
        const bl = pts[r + 1][c];
        const br = pts[r + 1][c + 1];
        if ((r + c) % 2 === 0) {
          addTri(tl, tr, br, 0, r, c);
          addTri(tl, br, bl, 1, r, c);
        } else {
          addTri(tl, tr, bl, 0, r, c);
          addTri(tr, br, bl, 1, r, c);
        }
      }
    }

    const svgNs = ['http:', '//www.w3.org/2000/svg'].join('');
    const svgDoc = `<svg xmlns="${svgNs}" viewBox="0 0 360 216" preserveAspectRatio="none"><defs><radialGradient id="m" cx="${posMeta.xPct}%" cy="${posMeta.yPct}%" r="66%"><stop offset="0%" stop-color="#fff" stop-opacity="1"/><stop offset="44%" stop-color="#fff" stop-opacity="0.7"/><stop offset="80%" stop-color="#fff" stop-opacity="0.16"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="k"><rect width="360" height="216" fill="url(#m)"/></mask></defs><g mask="url(#k)">${tris.join('')}</g></svg>`;
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob === 'function') {
      cachedSrc = URL.createObjectURL(new Blob([svgDoc], { type: 'image/svg+xml' }));
    } else {
      cachedSrc = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgDoc)}`;
    }
    sapphireMeshUrlCache.set(cacheKey, cachedSrc);
  }
  return `<img class="wc-art wc-art-mesh" src="${cachedSrc}" decoding="async" alt="" aria-hidden="true">`;
}

function renderCustomPatternArtwork(patternId, { uid = 'card', glowHex = '#e8d2ac', glowPosId = 'top-right' } = {}) {
  const safeUid = String(uid || 'card').replace(/[^a-zA-Z0-9_-]/g, '');
  if (patternId === 'metal-mesh') {
    return renderSapphireMeshSvg({ uid: safeUid, glowHex, glowPosId });
  }
  if (patternId === 'brushed-metal') {
    const lines = [];
    for (let y = 6; y < 216; y += 5) {
      const op = (0.035 + detHash(y, 7) * 0.065).toFixed(3);
      lines.push(`<line x1="0" y1="${y}" x2="360" y2="${y}" stroke="${glowHex}" stroke-opacity="${op}" stroke-width="0.8"/>`);
    }
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="wc-brush-sheen-${safeUid}" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="${glowHex}" stop-opacity="0"/>
            <stop offset="55%" stop-color="${glowHex}" stop-opacity="0.06"/>
            <stop offset="100%" stop-color="${glowHex}" stop-opacity="0.18"/>
          </linearGradient>
        </defs>
        <rect width="360" height="216" fill="url(#wc-brush-sheen-${safeUid})"/>
        ${lines.join('')}
      </svg>
    `;
  }
  if (patternId === 'topo-contour') {
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <path d="M180 -20 C 210 40, 270 50, 310 100 C 345 145, 320 200, 380 230" fill="none" stroke="${glowHex}" stroke-opacity="0.2" stroke-width="1"/>
        <path d="M210 -20 C 235 30, 290 42, 330 88 C 360 124, 345 170, 380 198" fill="none" stroke="${glowHex}" stroke-opacity="0.16" stroke-width="0.9"/>
        <path d="M242 -20 C 264 20, 310 30, 352 74 C 370 96, 368 134, 382 152" fill="none" stroke="${glowHex}" stroke-opacity="0.22" stroke-width="0.9"/>
        <path d="M276 -14 C 294 14, 334 24, 368 58" fill="none" stroke="${glowHex}" stroke-opacity="0.26" stroke-width="0.9"/>
        <path d="M-20 156 C 42 132, 94 172, 160 226" fill="none" stroke="currentColor" stroke-opacity="0.11" stroke-width="0.9"/>
        <path d="M-20 182 C 30 162, 74 192, 118 228" fill="none" stroke="currentColor" stroke-opacity="0.08" stroke-width="0.9"/>
      </svg>
    `;
  }
  if (patternId === 'orbital-rings') {
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <ellipse cx="300" cy="64" rx="124" ry="56" transform="rotate(-18 300 64)" fill="none" stroke="${glowHex}" stroke-opacity="0.22" stroke-width="1.15"/>
        <ellipse cx="300" cy="64" rx="80" ry="35" transform="rotate(-18 300 64)" fill="none" stroke="${glowHex}" stroke-opacity="0.34" stroke-width="1"/>
        <circle cx="300" cy="64" r="18" fill="${glowHex}" fill-opacity="0.14" stroke="${glowHex}" stroke-opacity="0.28" stroke-width="0.9"/>
        <circle cx="192" cy="96" r="3" fill="${glowHex}" opacity="0.5"/>
        <circle cx="342" cy="24" r="2.5" fill="currentColor" opacity="0.45"/>
      </svg>
    `;
  }
  if (patternId === 'silk-waves') {
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <path d="M206 -22 C 288 -10, 372 38, 366 122 C 360 186, 280 210, 224 176 C 170 144, 146 52, 206 -22 Z" fill="${glowHex}" opacity="0.16"/>
        <path d="M262 14 C 324 28, 356 92, 326 148 C 298 202, 220 194, 206 140 C 192 88, 214 4, 262 14 Z" fill="currentColor" opacity="0.09"/>
        <path d="M-26 130 C 38 106, 118 148, 136 220 L -26 220 Z" fill="${glowHex}" opacity="0.12"/>
      </svg>
    `;
  }
  return '';
}

export function renderCardStyleArtwork(styleId, opts = {}) {
  const patternId = opts?.patternId ? resolveCardPattern(opts.patternId, 'auto') : 'auto';
  if (patternId !== 'auto') {
    return renderCustomPatternArtwork(patternId, {
      uid: opts.uid || styleId,
      glowHex: opts.glowColor || '#e8d2ac',
      glowPosId: opts.glowPosId || 'top-right'
    });
  }
  const id = resolveWalletCardStyle(styleId);
  if (CLASSIC_WALLET_COLORS.some((c) => c.id === id)) {
    return '';
  }
  if (id === 'pink-confetti') {
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="312" cy="34" r="10" fill="currentColor" opacity="0.16"/>
        <circle cx="280" cy="62" r="5" fill="#f472b6" opacity="0.38"/>
        <rect x="324" y="76" width="12" height="4.5" rx="2.2" transform="rotate(-24 324 76)" fill="#ec4899" opacity="0.42"/>
        <circle cx="244" cy="26" r="6" fill="currentColor" opacity="0.14"/>
        <rect x="196" y="36" width="10" height="4" rx="2" transform="rotate(18 196 36)" fill="#f472b6" opacity="0.32"/>
        <circle cx="64" cy="176" r="8" fill="#ec4899" opacity="0.24"/>
        <circle cx="98" cy="192" r="4" fill="currentColor" opacity="0.18"/>
        <circle cx="298" cy="168" r="13" fill="#f472b6" opacity="0.18"/>
        <rect x="254" y="184" width="11" height="4" rx="2" transform="rotate(-15 254 184)" fill="currentColor" opacity="0.2"/>
        <circle cx="340" cy="138" r="5.5" fill="#ec4899" opacity="0.28"/>
        <circle cx="44" cy="50" r="4" fill="currentColor" opacity="0.14"/>
        <circle cx="154" cy="186" r="3.2" fill="#f472b6" opacity="0.3"/>
      </svg>
    `;
  }
  if (id === 'pink-liquid') {
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <path d="M206 -22 C 288 -10, 372 38, 366 122 C 360 186, 280 210, 224 176 C 170 144, 146 52, 206 -22 Z" fill="#ec4899" opacity="0.22"/>
        <path d="M262 14 C 324 28, 356 92, 326 148 C 298 202, 220 194, 206 140 C 192 88, 214 4, 262 14 Z" fill="currentColor" opacity="0.1"/>
        <path d="M-26 130 C 38 106, 118 148, 136 220 L -26 220 Z" fill="#f472b6" opacity="0.18"/>
      </svg>
    `;
  }
  if (id === 'pink-noise') {
    return `
      <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <filter id="urp-pink-grain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.88" numOctaves="2" stitchTiles="stitch"/>
            <feColorMatrix type="saturate" values="0.2"/>
          </filter>
        </defs>
        <rect width="360" height="216" filter="url(#urp-pink-grain)" opacity="0.17"/>
        <path d="M0 156 Q 120 132, 240 164 T 360 148 L 360 216 L 0 216 Z" fill="currentColor" opacity="0.06"/>
        <circle cx="294" cy="44" r="1.8" fill="currentColor" opacity="0.34"/>
        <circle cx="318" cy="68" r="1.4" fill="#ec4899" opacity="0.4"/>
        <circle cx="272" cy="92" r="2" fill="#f472b6" opacity="0.36"/>
        <circle cx="334" cy="122" r="1.5" fill="currentColor" opacity="0.3"/>
      </svg>
    `;
  }
  return `
    <svg class="wc-art" viewBox="0 0 360 216" preserveAspectRatio="none" aria-hidden="true">
      <ellipse cx="290" cy="88" rx="114" ry="52" transform="rotate(-18 290 88)" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.25"/>
      <ellipse cx="290" cy="88" rx="72" ry="32" transform="rotate(-18 290 88)" fill="none" stroke="#ec4899" stroke-opacity="0.42" stroke-width="1.15"/>
      <circle cx="290" cy="88" r="17" fill="#f472b6" fill-opacity="0.2" stroke="currentColor" stroke-opacity="0.26" stroke-width="1"/>
      <circle cx="184" cy="118" r="3.6" fill="currentColor" opacity="0.5"/>
      <circle cx="338" cy="42" r="3" fill="#ec4899" opacity="0.65"/>
      <circle cx="236" cy="46" r="2.2" fill="currentColor" opacity="0.38"/>
    </svg>
  `;
}

export function getSelectedHomeWallets(domain, ui = {}) {
  const allAccounts = Array.isArray(domain.accounts) ? domain.accounts : [];
  if (allAccounts.length === 0) return [];

  const configured = Array.isArray(domain.settings?.homeWalletIds) ? domain.settings.homeWalletIds : [];
  const validConfigured = configured
    .map((id) => allAccounts.find((a) => a.id === id))
    .filter(Boolean)
    .slice(0, 3);

  const baseList = validConfigured.length > 0 ? validConfigured : allAccounts.slice(0, 3);
  const offset = ((Number(ui.walletCycleOffset) || 0) % baseList.length + baseList.length) % baseList.length;
  return [...baseList.slice(offset), ...baseList.slice(0, offset)];
}

export const WALLET_CARD_ANIMATIONS = [
  {
    id: 'counter-glide',
    label: 'Counter-Glide',
    subtitle: 'Geser horizontal penuh lalu menyelip ke belakang'
  },
  {
    id: 'vault-flip',
    label: '3D Vault Flip',
    subtitle: 'Angkat vertikal 3D lalu selip mulus ke belakang'
  }
];

export function resolveWalletCardAnim(val) {
  return val === 'vault-flip' ? 'vault-flip' : 'counter-glide';
}

export function createCustomCardDraft(domain, targetWalletId = null) {
  const allAccounts = Array.isArray(domain.accounts) ? domain.accounts : [];
  const selectedIds = Array.isArray(domain.settings?.homeWalletIds) && domain.settings.homeWalletIds.length > 0
    ? [...domain.settings.homeWalletIds].filter((id) => allAccounts.some((a) => a.id === id)).slice(0, 3)
    : allAccounts.slice(0, 3).map((a) => a.id);
  const activeId = (targetWalletId && allAccounts.some((a) => a.id === targetWalletId))
    ? targetWalletId
    : (selectedIds[0] || allAccounts[0]?.id || 'preview');

  const walletsDraft = {};
  for (const acc of allAccounts) {
    const typeMeta = resolveWalletTypeMeta(domain, acc);
    walletsDraft[acc.id] = {
      name: acc.name || '',
      styleId: resolveAccountCardStyle(domain, acc),
      walletType: typeMeta.id,
      walletIcon: resolveWalletCardIcon(domain, acc),
      cardPattern: resolveCardPattern(acc.cardPattern || 'auto', 'auto'),
      cardCustomBg: normalizeHexColor(acc.cardCustomBg, ''),
      cardGlowColor: normalizeHexColor(acc.cardGlowColor, ''),
      cardGlowPos: acc.cardGlowPos || 'top-right',
      cardHideChip: Boolean(acc.cardHideChip),
      cardArtId: resolveCardArtId(acc.cardArtId)
    };
  }
  return {
    editingWalletId: activeId,
    walletsDraft,
    homeWalletIds: selectedIds,
    walletCardAnim: resolveWalletCardAnim(domain.settings?.walletCardAnim),
    fallbackStyleId: resolveWalletCardStyle(domain.settings?.walletCardStyle)
  };
}

export function renderWalletCardsStack(domain, ui = {}) {
  const cards = getSelectedHomeWallets(domain, ui);
  const currency = domain.settings?.currency || 'IDR';
  const hideBalances = Boolean(ui.hideBalances);
  const maskStyle = resolveBalanceMaskStyle(domain);
  const cycleDir = ui.walletCycleAnim || '';

  if (cards.length === 0) {
    return '';
  }

  const padTop = cards.length >= 3 ? 24 : cards.length === 2 ? 13 : 0;

  return `
    <section class="urp-wallet-stage" style="padding-top:${padTop}px;" data-active-wallet-id="${escapeHtml(cards[0]?.id || '')}" data-wallet-count="${cards.length}" aria-label="Wallet Cards">
      <div class="urp-wallet-stack ${cycleDir ? `is-cycling-${cycleDir}` : ''}" data-stack-size="${cards.length}">
        ${cards.map((acc, depth) => {
          const app = resolveCardAppearance(domain, acc);
          const stats = getAccountStats(domain, acc.id);
          const balView = getPrivacyDisplay(formatMoney(stats.balance, currency), hideBalances, maskStyle, '••••••••');
          const typeMeta = resolveWalletTypeMeta(domain, acc);
          const cardIcon = resolveWalletCardIcon(domain, acc);
          return `
            <article class="urp-wallet-card wc-style-${app.styleId} ${app.hasCustomSurface ? 'has-custom-surface' : ''} ${app.isLightSurface ? 'is-light-surface' : ''}" data-depth="${depth}" data-wallet-card-id="${escapeHtml(acc.id)}" data-card-style="${app.styleId}" data-card-pattern="${app.patternId}" data-wallet-type="${escapeHtml(typeMeta.id)}" ${app.inlineStyle ? `style="${escapeHtml(app.inlineStyle)}"` : ''}>
              ${app.cardArtId ? '' : renderCardStyleArtwork(app.styleId, { uid: acc.id, patternId: app.patternId, glowColor: app.glowColor, glowPosId: app.glowPosId })}
              <div class="wc-top-row">
                <div class="wc-brand">
                  <span class="wc-icon-badge" data-wallet-icon="${escapeHtml(cardIcon)}">${icon(cardIcon, { size: 16 })}</span>
                  <div class="wc-name-wrap">
                    <div class="wc-name">${escapeHtml(acc.name)}</div>
                    <div class="wc-sub">${escapeHtml(typeMeta.label)}</div>
                  </div>
                </div>
                ${app.hideChip ? '' : `
                  <div class="wc-chip-wrap" aria-hidden="true">
                    <span class="wc-chip"></span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" opacity="0.72"><path d="M8.5 16.5a5 5 0 0 1 0-9"/><path d="M12 19a8.5 8.5 0 0 1 0-14"/><path d="M15.5 21a11.5 11.5 0 0 1 0-18"/></svg>
                  </div>
                `}
              </div>
              <div class="wc-mid-row">
                <div>
                  <div class="wc-bal-label">Saldo Dompet</div>
                  <div class="wc-bal-val tabular-nums${balView.cls}"${balView.attr}>${balView.text}</div>
                </div>
                ${depth === 0 ? `
                  <button type="button" class="wc-eye-btn" data-action="toggle-hide-balances" aria-label="${hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}" aria-pressed="${hideBalances}">
                    ${icon(hideBalances ? 'eyeOff' : 'eye', { size: 16 })}
                  </button>
                ` : ''}
              </div>
              <div class="wc-bot-row">
                <span class="wc-meta tabular-nums">${Number(stats.count ?? stats.txCount ?? 0)} transaksi</span>
              </div>
              <svg class="wc-energy-svg" viewBox="0 0 344 199" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="wc-energy-grad-${escapeHtml(acc.id)}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#fde047"/>
                    <stop offset="45%" stop-color="#38bdf8"/>
                    <stop offset="100%" stop-color="#a855f7"/>
                  </linearGradient>
                </defs>
                <path class="wc-energy-glow" d="M 21 2 H 323 A 19 19 0 0 1 342 21 V 178 A 19 19 0 0 1 323 197 H 21 A 19 19 0 0 1 2 178 V 21 A 19 19 0 0 1 21 2 Z" stroke="url(#wc-energy-grad-${escapeHtml(acc.id)})"/>
                <path class="wc-energy-core" d="M 21 2 H 323 A 19 19 0 0 1 342 21 V 178 A 19 19 0 0 1 323 197 H 21 A 19 19 0 0 1 2 178 V 21 A 19 19 0 0 1 21 2 Z"/>
                <path class="wc-energy-spark" d="M 21 2 H 323 A 19 19 0 0 1 342 21 V 178 A 19 19 0 0 1 323 197 H 21 A 19 19 0 0 1 2 178 V 21 A 19 19 0 0 1 21 2 Z"/>
                <path class="wc-energy-branch" d=""/>
                <circle class="wc-energy-head" cx="21" cy="2" r="4"/>
              </svg>
            </article>
          `;
        }).join('')}
      </div>
    </section>
  `;
}

function buildSlateSkinCatalog(cat = 'all') {
  const activeCat = cat || 'all';
  const items = [];
  if (activeCat === 'all' || activeCat === 'metal') {
    for (const p of METAL_CARD_PALETTES) {
      items.push({
        key: `metal:${p.id}`,
        kind: 'metal',
        id: p.id,
        name: p.name,
        bg: p.bg,
        glow: p.glow,
        isLight: false,
        palette: p
      });
    }
  }
  if (activeCat !== 'metal') {
    for (const art of CARD_ART_ASSETS) {
      if (activeCat !== 'all' && art.category !== activeCat) continue;
      items.push({
        key: `art:${art.id}`,
        kind: 'art',
        id: art.id,
        name: art.name,
        bg: art.bg,
        src: art.src,
        isLight: Boolean(art.isLight)
      });
    }
  }
  return items;
}

function resolveActiveSkinKey(items, app = {}) {
  if (app.cardArtId) {
    const found = items.find((i) => i.kind === 'art' && i.id === app.cardArtId);
    if (found) return found.key;
  } else {
    const found = items.find(
      (i) => i.kind === 'metal' && i.palette.pattern === app.patternId && String(app.customBg || '').toLowerCase() === String(i.palette.bg || '').toLowerCase()
    );
    if (found) return found.key;
  }
  return items[0]?.key || '';
}

export function renderSlateSkinCardsHtml(domain, editingAcc, accDraft, currency, cat = 'all') {
  const items = buildSlateSkinCatalog(cat);
  const currentApp = resolveCardAppearance(domain, editingAcc, accDraft);
  const activeKey = resolveActiveSkinKey(items, currentApp);
  const dType = resolveWalletTypeMeta(domain, editingAcc, accDraft?.walletType);
  const dIcon = resolveWalletCardIcon(domain, editingAcc, accDraft?.walletIcon, dType.id);
  const dStats = editingAcc?.id === 'preview'
    ? { balance: 12500000, income: 14900000, spending: 2400000, count: 8 }
    : getAccountStats(domain, editingAcc.id);
  const dName = accDraft?.name ?? editingAcc?.name ?? 'Dompet';
  const dBal = formatMoney(dStats.balance, currency);

  return items.map((item) => {
    const patch = item.kind === 'art'
      ? { cardArtId: item.id }
      : {
          cardArtId: '',
          styleId: item.palette.styleId,
          cardPattern: item.palette.pattern,
          cardCustomBg: item.palette.bg,
          cardGlowColor: item.palette.glow,
          cardGlowPos: item.palette.glowPos || 'top-right'
        };
    const dApp = resolveCardAppearance(domain, editingAcc, { ...accDraft, ...patch });
    const isAct = item.key === activeKey;
    const artMarkup = item.kind === 'art'
      ? `<img class="wc-art wc-art-photo" src="${escapeHtml(item.src)}" loading="lazy" decoding="async" alt="" aria-hidden="true">`
      : renderCardStyleArtwork(dApp.styleId, { uid: `sl_${item.id}`, patternId: dApp.patternId, glowColor: dApp.glowColor, glowPosId: dApp.glowPosId });

    return `
      <button type="button" class="cc-slate-vcard wc-style-${dApp.styleId} ${dApp.hasCustomSurface ? 'has-custom-surface' : ''} ${dApp.isLightSurface ? 'is-light-surface' : ''} ${isAct ? 'is-active' : ''}" data-slate-skin-key="${escapeHtml(item.key)}" data-slate-skin-kind="${item.kind}" data-slate-skin-id="${escapeHtml(item.id)}" data-slate-skin-name="${escapeHtml(item.name)}" ${dApp.inlineStyle ? `style="${escapeHtml(dApp.inlineStyle)}"` : ''} aria-label="${escapeHtml(item.name)}" aria-pressed="${isAct}">
        ${artMarkup}
        <div class="cc-slate-vtop">
          <span class="wc-icon-badge">${icon(dIcon, { size: 15 })}</span>
          ${dApp.hideChip ? '' : '<span class="wc-chip" aria-hidden="true"></span>'}
        </div>
        <div class="cc-slate-vmid">
          <div class="cc-slate-vtype">${escapeHtml(dType.label)}</div>
          <div class="cc-slate-vname">${escapeHtml(dName)}</div>
        </div>
        <div class="cc-slate-vbot">
          <div class="wc-bal-label">Saldo Dompet</div>
          <div class="cc-slate-vbal tabular-nums">${dBal}</div>
        </div>
      </button>
    `;
  }).join('');
}

export function renderSlateMiniSkinStrip(cat = 'all', app = {}) {
  const items = buildSlateSkinCatalog(cat);
  const activeKey = resolveActiveSkinKey(items, app);
  return items.map((item) => {
    const isAct = item.key === activeKey;
    if (item.kind === 'metal') {
      return `
        <button type="button" class="cc-mini-vcard ${isAct ? 'is-active' : ''}" data-slate-mini-key="${escapeHtml(item.key)}" data-slate-pick-metal="${escapeHtml(item.id)}" data-skin-name="${escapeHtml(item.name)}" style="background:${escapeHtml(item.bg)};" aria-label="${escapeHtml(item.name)}" aria-pressed="${isAct}">
          <span class="cc-mini-metal-glow" style="background:radial-gradient(circle at 80% 18%, ${escapeHtml(item.glow)}, transparent 70%);"></span>
          <span class="cc-mini-chip"></span>
          <span class="cc-mini-line"></span>
        </button>
      `;
    }
    return `
      <button type="button" class="cc-mini-vcard ${item.isLight ? 'is-light' : ''} ${isAct ? 'is-active' : ''}" data-slate-mini-key="${escapeHtml(item.key)}" data-slate-pick-art="${escapeHtml(item.id)}" data-skin-name="${escapeHtml(item.name)}" style="background:${escapeHtml(item.bg)};" aria-label="${escapeHtml(item.name)}" aria-pressed="${isAct}">
        <img class="cc-mini-art-img" src="${escapeHtml(item.src)}" loading="lazy" decoding="async" alt="" aria-hidden="true">
        <span class="cc-mini-chip"></span>
        <span class="cc-mini-line"></span>
      </button>
    `;
  }).join('');
}

export function renderWalletManageSheet(domain, ui = {}) {
  if (!ui.walletManageOpen) return '';
  const currency = domain.settings?.currency || 'IDR';
  const allAccounts = Array.isArray(domain.accounts) ? domain.accounts : [];

  const draft = ui.customCardDraft || createCustomCardDraft(domain, ui.editingWalletId);
  const selectedIds = Array.isArray(draft.homeWalletIds) && draft.homeWalletIds.length > 0
    ? draft.homeWalletIds
    : allAccounts.slice(0, 3).map((a) => a.id);

  const editingAcc = allAccounts.find((a) => a.id === (draft.editingWalletId || ui.editingWalletId))
    || allAccounts.find((a) => a.id === selectedIds[0])
    || allAccounts[0]
    || { id: 'preview', name: 'Dompet Utama', groupId: null };

  const accDraft = editingAcc.id !== 'preview' && draft.walletsDraft?.[editingAcc.id]
    ? draft.walletsDraft[editingAcc.id]
    : { name: editingAcc.name, styleId: draft.fallbackStyleId || resolveWalletCardStyle(domain.settings?.walletCardStyle) };

  const activeName = accDraft.name ?? editingAcc.name ?? 'Dompet Utama';
  const activeStyleId = resolveWalletCardStyle(accDraft.styleId);
  const activeTypeMeta = resolveWalletTypeMeta(domain, editingAcc, accDraft.walletType);
  const activeIcon = resolveWalletCardIcon(domain, editingAcc, accDraft.walletIcon, activeTypeMeta.id);
  const app = resolveCardAppearance(domain, editingAcc, accDraft);
  const previewStats = editingAcc.id === 'preview'
    ? { balance: 12500000, income: 14900000, spending: 2400000, count: 8 }
    : getAccountStats(domain, editingAcc.id);
  const group = (domain.accountGroups || []).find((g) => g.id === editingAcc.groupId);

  const activeCcTab = ui.customCardTab === 'identity' || ui.customCardTab === 'order' ? ui.customCardTab : 'appearance';
  const isSlateShowcase = ui.customCardViewMode === 'slate';
  const fmtMiniMoney = (amt) => {
    const n = Math.abs(Number(amt) || 0);
    if (currency === 'IDR') {
      if (n >= 1000000000) return `Rp${(n / 1000000000).toFixed(1).replace('.', ',')}M`;
      if (n >= 10000000) return `Rp${(n / 1000000).toFixed(1).replace('.', ',')}jt`;
      if (n >= 1000000) return `Rp${(n / 1000000).toFixed(2).replace(/\.00$/, '').replace('.', ',')}jt`;
      if (n >= 10000) return `Rp${Math.round(n / 1000)}rb`;
      if (n >= 1000) return `Rp${(n / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',')}rb`;
    }
    return formatMoney(n, currency);
  };

  const slateSkinCat = ui.slateSkinCat || 'all';
  const activeArtAsset = app.cardArtId ? CARD_ART_ASSETS.find((a) => a.id === app.cardArtId) : null;
  const activeMetalPalette = !activeArtAsset
    ? METAL_CARD_PALETTES.find((p) => p.pattern === app.patternId && String(app.customBg || '').toLowerCase() === String(p.bg || '').toLowerCase())
    : null;
  const activeSkinName = activeArtAsset?.name || activeMetalPalette?.name || app.tagLabel || 'Custom Skin';

  const slateCarouselHtml = isSlateShowcase ? `
    <div class="cc-slate-showcase" data-slate-showcase>
      <div class="cc-slate-hero">
        <div class="cc-slate-hero-name" data-slate-hero-name>${escapeHtml(activeName || 'Dompet')}</div>
        <div class="cc-slate-hero-sub tabular-nums">
          <span data-slate-skin-title>${escapeHtml(activeSkinName)}</span>
          <span aria-hidden="true"> · </span>
          <span data-slate-hero-bal>${formatMoney(previewStats.balance, currency)}</span>
        </div>
      </div>
      <div class="cc-slate-track" data-slate-track>
        ${renderSlateSkinCardsHtml(domain, editingAcc, accDraft, currency, slateSkinCat)}
      </div>
      <div class="cc-slate-bottom-dock" data-slate-bottom-dock>
        <div class="cc-tray-cats" role="tablist" aria-label="Kategori skin kartu">
          ${[...CARD_ART_CATEGORIES, { id: 'metal', label: 'Metal' }].map((cat) => `
            <button type="button" class="cc-tray-cat ${slateSkinCat === cat.id ? 'is-active' : ''}" data-slate-skin-cat="${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</button>
          `).join('')}
        </div>
        <div class="cc-mini-skin-strip" data-slate-skin-strip>
          ${renderSlateMiniSkinStrip(slateSkinCat, app)}
        </div>
      </div>
    </div>
  ` : '';

  return `
    <div class="sheet-backdrop sheet-backdrop--animated" data-action="cancel-custom-card">
      <section class="day-sheet custom-card-sheet cc-unslop-sheet ${isSlateShowcase ? 'is-slate-mode' : ''}" id="urp-custom-card-sheet" role="dialog" aria-modal="true" aria-label="Custom Card">
        <div class="sheet-drag-zone cc-sticky-chrome" data-sheet-drag>
          <div class="sheet-grabber"></div>
          <div class="day-sheet-header custom-card-header">
            <button type="button" class="cc-header-btn is-cancel" data-action="cancel-custom-card">${isSlateShowcase ? 'Tutup' : 'Batal'}</button>
            <div class="cc-header-titles">
              <h3 class="subpage-title">Custom Card</h3>
            </div>
            <button type="button" class="cc-header-btn is-save ${isSlateShowcase ? 'is-save-pill' : ''}" data-action="save-custom-card">Simpan</button>
          </div>
        </div>

        <div class="cc-sticky-stage">
          ${isSlateShowcase ? slateCarouselHtml : `
          ${allAccounts.length > 1 ? `
            <div class="wc-target-chips cc-wallet-pills" role="tablist" aria-label="Pilih dompet yang diatur">
              ${allAccounts.map((acc) => {
                const dName = draft.walletsDraft?.[acc.id]?.name || acc.name;
                return `
                  <button type="button" class="wc-target-chip ${editingAcc.id === acc.id ? 'is-active' : ''}" data-select-editing-wallet="${escapeHtml(acc.id)}">
                    ${escapeHtml(dName)}
                  </button>
                `;
              }).join('')}
            </div>
          ` : ''}

          <article class="urp-wallet-card wc-style-${app.styleId} ${app.hasCustomSurface ? 'has-custom-surface' : ''} ${app.isLightSurface ? 'is-light-surface' : ''} wc-preview-card" id="urp-cc-live-preview" data-card-style="${app.styleId}" data-card-pattern="${app.patternId}" ${app.inlineStyle ? `style="${escapeHtml(app.inlineStyle)}"` : ''}>
            ${app.cardArtId ? '' : renderCardStyleArtwork(app.styleId, { uid: `prev_${editingAcc.id}`, patternId: app.patternId, glowColor: app.glowColor, glowPosId: app.glowPosId })}
            <div class="wc-top-row">
              <div class="wc-brand">
                <span class="wc-icon-badge" id="urp-cc-preview-icon">${icon(activeIcon, { size: 15 })}</span>
                <div class="wc-name-wrap">
                  <div class="wc-name" id="urp-cc-preview-name">${escapeHtml(activeName || 'Dompet')}</div>
                  <div class="wc-sub" id="urp-cc-preview-type">${escapeHtml(activeTypeMeta.label)}</div>
                </div>
              </div>
              ${app.hideChip ? '' : `
                <div class="wc-chip-wrap" aria-hidden="true">
                  <span class="wc-chip"></span>
                </div>
              `}
            </div>
            <div class="wc-mid-row">
              <div>
                <div class="wc-bal-label">Saldo Dompet</div>
                <div class="wc-bal-val tabular-nums" style="font-size:21px;">${formatMoney(previewStats.balance, currency)}</div>
              </div>
              <span class="wc-style-tag">${escapeHtml(app.tagLabel)}</span>
            </div>
          </article>

          <div class="cc-inline-stats tabular-nums" aria-label="Informasi Saldo dan Transaksi Dompet">
            <span>Masuk <strong>+${fmtMiniMoney(previewStats.income || 0)}</strong></span>
            <span class="cc-inline-dot" aria-hidden="true">·</span>
            <span>Keluar <strong>−${fmtMiniMoney(previewStats.spending || 0)}</strong></span>
            <span class="cc-inline-dot" aria-hidden="true">·</span>
            <span><strong>${Number(previewStats.count ?? 0)}</strong> trx</span>
          </div>

          <div class="cc-studio-tabs" role="tablist" aria-label="Kategori pengaturan kartu" style="--seg-count:3;--seg-idx:${activeCcTab === 'identity' ? 1 : activeCcTab === 'order' ? 2 : 0};">
            <span class="cc-seg-thumb" aria-hidden="true"></span>
            <button type="button" class="cc-studio-tab ${activeCcTab === 'appearance' ? 'is-active' : ''}" data-cc-tab="appearance" role="tab" aria-selected="${activeCcTab === 'appearance'}">Tampilan</button>
            <button type="button" class="cc-studio-tab ${activeCcTab === 'identity' ? 'is-active' : ''}" data-cc-tab="identity" role="tab" aria-selected="${activeCcTab === 'identity'}">Identitas</button>
            <button type="button" class="cc-studio-tab ${activeCcTab === 'order' ? 'is-active' : ''}" data-cc-tab="order" role="tab" aria-selected="${activeCcTab === 'order'}">Urutan</button>
          </div>
          `}
        </div>

        ${isSlateShowcase ? '' : `
        <div class="day-sheet-body custom-card-body">
          <div class="cc-studio-pane ${activeCcTab === 'appearance' ? 'is-active' : ''}" data-cc-pane="appearance">
            <div class="cc-sec-head">
              <span class="cc-sec-lbl">Koleksi Desain (${CARD_ART_ASSETS.length})</span>
            </div>
            <div class="cc-art-cats" role="tablist" aria-label="Filter kategori desain kartu">
              ${CARD_ART_CATEGORIES.map((cat) => {
                const activeArtCat = ui.customCardArtCat || 'all';
                const isActCat = activeArtCat === cat.id;
                const count = cat.id === 'all' ? CARD_ART_ASSETS.length : CARD_ART_ASSETS.filter((a) => a.category === cat.id).length;
                return `<button type="button" class="cc-art-cat-pill ${isActCat ? 'is-active' : ''}" data-cc-art-cat="${cat.id}" role="tab" aria-selected="${isActCat}">${escapeHtml(cat.label)} <span>${count}</span></button>`;
              }).join('')}
            </div>
            <div class="cc-swatch-grid cc-art-grid">
              ${CARD_ART_ASSETS.map((art) => {
                const activeArtCat = ui.customCardArtCat || 'all';
                const hidden = activeArtCat !== 'all' && art.category !== activeArtCat;
                const isAct = app.cardArtId === art.id;
                return `
                  <button type="button" class="cc-swatch-tile cc-art-tile ${isAct ? 'is-active' : ''}" data-pick-card-art="${art.id}" data-art-cat="${art.category}" data-wallet-target="${escapeHtml(editingAcc.id)}" aria-pressed="${isAct}" ${hidden ? 'hidden' : ''}>
                    <span class="cc-swatch-visual" style="background:${art.bg};">
                      <img src="${art.src}" alt="${escapeHtml(art.name)}" loading="lazy" decoding="async">
                    </span>
                    <span class="cc-swatch-name">${escapeHtml(art.name)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <div class="cc-sec-head">
              <span class="cc-sec-lbl">Opsi Kartu</span>
            </div>
            <div class="inset-group cc-inset">
              <div class="settings-row">
                <span class="settings-row-left">
                  <div>
                    <div>Mode polos tanpa chip</div>
                    <div class="field-hint">Sembunyikan chip kartu</div>
                  </div>
                </span>
                <button type="button" class="pill-toggle ${app.hideChip ? 'is-on' : ''}" data-toggle-card-chip="${escapeHtml(editingAcc.id)}" aria-pressed="${app.hideChip}">
                  ${app.hideChip ? 'Polos' : 'Tampil'}
                </button>
              </div>
            </div>
          </div>

          <div class="cc-studio-pane ${activeCcTab === 'identity' ? 'is-active' : ''}" data-cc-pane="identity">
            ${editingAcc.id !== 'preview' ? `
              <div class="cc-sec-head"><span class="cc-sec-lbl">Detail dompet</span></div>
              <div class="inset-group cc-inset">
                <label class="field-row">
                  <span class="field-label">Nama</span>
                  <input
                    type="text"
                    class="field-input cc-name-input"
                    data-cc-wallet-name="${escapeHtml(editingAcc.id)}"
                    value="${escapeHtml(activeName)}"
                    maxlength="32"
                    placeholder="Nama dompet"
                  >
                </label>
                <div class="field-row">
                  <span class="field-label">Grup</span>
                  <span class="cc-readonly-val">${escapeHtml(group?.name || 'Dompet')}</span>
                </div>
              </div>

              <div class="cc-sec-head"><span class="cc-sec-lbl">TIPE DOMPET</span></div>
              <div class="wc-type-chips" role="radiogroup" aria-label="Pilih tipe dompet">
                ${WALLET_TYPES.map((wt) => `
                  <button type="button" class="wc-type-chip ${activeTypeMeta.id === wt.id ? 'is-active' : ''}" data-pick-wallet-type="${wt.id}" data-wallet-target="${escapeHtml(editingAcc.id)}" aria-pressed="${activeTypeMeta.id === wt.id}">
                    ${icon(wt.defaultIcon, { size: 14 })}
                    <span>${escapeHtml(wt.label)}</span>
                  </button>
                `).join('')}
              </div>

              <div class="cc-sec-head"><span class="cc-sec-lbl">IKON KARTU</span></div>
              <div class="wc-icon-picker" role="radiogroup" aria-label="Pilih ikon kartu">
                ${WALLET_CARD_ICONS.map((ic) => `
                  <button type="button" class="wc-icon-opt ${activeIcon === ic.id ? 'is-active' : ''}" data-pick-wallet-icon="${ic.id}" data-wallet-target="${escapeHtml(editingAcc.id)}" aria-pressed="${activeIcon === ic.id}" title="${escapeHtml(ic.label)}" aria-label="${escapeHtml(ic.label)}">
                    ${icon(ic.id, { size: 17 })}
                    <span>${escapeHtml(ic.label)}</span>
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>

          <div class="cc-studio-pane ${activeCcTab === 'order' ? 'is-active' : ''}" data-cc-pane="order">
            ${(() => {
              const activeCardAnim = resolveWalletCardAnim(draft.walletCardAnim || domain.settings?.walletCardAnim);
              return `
                <div class="cc-sec-head">
                  <span class="cc-sec-lbl">Animasi Kartu (2)</span>
                </div>
                <div class="cc-anim-grid" role="radiogroup" aria-label="Pilih animasi kartu">
                  ${WALLET_CARD_ANIMATIONS.map((an) => {
                    const on = activeCardAnim === an.id;
                    return `
                      <button type="button" class="cc-anim-tile ${on ? 'is-active' : ''}" data-pick-card-anim="${an.id}" aria-pressed="${on}">
                        <span class="cc-anim-title">${escapeHtml(an.label)}</span>
                        <span class="cc-anim-sub">${escapeHtml(an.subtitle)}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              `;
            })()}
            ${allAccounts.length > 0 ? `
              <div class="cc-sec-head">
                <span class="cc-sec-lbl">Tampilan &amp; urutan Home (${selectedIds.length}/3)</span>
              </div>
              <div class="inset-group cc-inset">
                ${allAccounts.map((acc) => {
                  const idx = selectedIds.indexOf(acc.id);
                  const isSelected = idx >= 0;
                  const accStyle = resolveWalletCardStyle(draft.walletsDraft?.[acc.id]?.styleId || resolveAccountCardStyle(domain, acc));
                  const dName = draft.walletsDraft?.[acc.id]?.name || acc.name;
                  return `
                    <div class="settings-row">
                      <span class="wc-home-row-label">
                        <span class="wc-home-dot wc-style-${accStyle}"></span>
                        <span>${escapeHtml(dName)}</span>
                      </span>
                      <span class="cc-order-actions">
                        ${isSelected && idx > 0 ? `
                          <button type="button" class="cc-move-btn" data-move-home-wallet="${escapeHtml(acc.id)}" data-dir="-1" aria-label="Naikkan urutan">↑</button>
                        ` : ''}
                        <button type="button" class="pill-toggle ${isSelected ? 'is-on' : ''}" data-toggle-home-wallet="${escapeHtml(acc.id)}" aria-pressed="${isSelected}">
                          ${isSelected ? 'Tampil' : 'Sembunyi'}
                        </button>
                      </span>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </div>
        </div>
        `}
      </section>
    </div>
  `;
}

export function renderHomeWidgetSheet(domain, ui = {}) {
  if (!ui.widgetConfigOpen) return '';
  const draft = ui.widgetDraft || createHomeWidgetDraft(domain);
  const widgets = resolveHomeWidgets(draft.widgets);
  const period = HOME_WIDGET_PERIODS.some((p) => p.id === draft.period) ? draft.period : resolveHomeWidgetPeriod(domain);
  const scope = draft.scope === 'all' ? 'all' : 'selected';
  const cashflowMode = resolveHomeCashflowMode(draft.cashflowMode ?? domain.settings?.homeCashflowMode);
  const treemapPalette = resolveTreemapPalette(draft.treemapPalette ?? domain.settings?.homeTreemapPalette);
  const treemapPeriod = resolveHomeTreemapPeriod(draft.treemapPeriod ?? domain.settings?.homeTreemapPeriod);
  const recentItem = widgets.find((w) => w.id === 'recent');
  const recentEnabled = recentItem ? Boolean(recentItem.enabled) : true;
  const allAccounts = Array.isArray(domain.accounts) ? domain.accounts : [];
  const selectedCount = getSelectedHomeWallets(domain, ui).length;
  const totalCount = allAccounts.length;
  const activeModeMeta = HOME_CASHFLOW_MODES.find((m) => m.id === cashflowMode) || HOME_CASHFLOW_MODES[0];
  const activePalMeta = TREEMAP_DARK_PALETTES.find((p) => p.id === treemapPalette) || TREEMAP_DARK_PALETTES[0];
  const activeTmPeriodMeta = HOME_TREEMAP_PERIODS.find((p) => p.id === treemapPeriod) || HOME_TREEMAP_PERIODS[0];
  const activeWgTab = ui.widgetConfigTab === 'data' ? 'data' : 'appearance';
  const pvTitle = cashflowMode === 'net' ? 'Ringkasan Keuangan' : activeModeMeta.label;
  const pvAmount = cashflowMode === 'spending' ? 'Rp19,4jt' : cashflowMode === 'income' ? '+Rp41,0jt' : '+Rp21,5jt';
  const pvBadge = cashflowMode === 'spending' ? '24 trx keluar' : cashflowMode === 'income' ? '4 trx masuk' : '53% tersimpan';

  return `
    <div class="sheet-backdrop sheet-backdrop--animated" data-action="close-widget-config">
      <section class="day-sheet custom-card-sheet cc-unslop-sheet" id="urp-widget-config-sheet" role="dialog" aria-modal="true" aria-label="Atur Widget Home">
        <div class="sheet-drag-zone cc-sticky-chrome" data-sheet-drag>
          <div class="sheet-grabber"></div>
          <div class="day-sheet-header custom-card-header">
            <button type="button" class="cc-header-btn is-cancel" data-action="cancel-widget-config">Batal</button>
            <div class="cc-header-titles">
              <h3 class="subpage-title">Widget Home</h3>
            </div>
            <button type="button" class="cc-header-btn is-save" data-action="save-widget-config">Simpan</button>
          </div>
        </div>

        <div class="cc-sticky-stage wg-sticky-stage">
          <div class="wg-studio-preview" aria-label="Pratinjau Ringkasan Keuangan">
            <div class="wg-studio-preview-head">
              <span class="wg-studio-pv-kicker">${escapeHtml(pvTitle)}</span>
              <span class="wg-studio-pv-meta">${escapeHtml(HOME_WIDGET_PERIODS.find((p) => p.id === period)?.label || 'Bulan Ini')}</span>
            </div>
            <div class="wg-studio-preview-top">
              <strong class="wg-studio-pv-val tabular-nums">${pvAmount}</strong>
              <span class="wg-studio-pv-pill tabular-nums">${pvBadge}</span>
            </div>
            ${cashflowMode === 'savings' ? `
              <div class="wg-studio-pv-prog"><span style="width:53%;"></span></div>
            ` : ''}
            <span class="wg-studio-pv-sub">${escapeHtml(activeModeMeta.desc)}</span>
            <div class="wg-studio-pv-div"></div>
            <div class="wg-studio-pv-tm-head">
              <span>Treemap · ${escapeHtml(activeTmPeriodMeta.label)}</span>
              <span class="wg-lock-badge">Paten · ${escapeHtml(activePalMeta.label)}</span>
            </div>
            <div class="wg-studio-pv-tm-grid">
              <span class="wg-pv-box is-lg" style="background:${activePalMeta.swatch};"></span>
              <span class="wg-pv-box is-md" style="background:${activePalMeta.accent};"></span>
              <span class="wg-pv-box is-sm" style="background:${activePalMeta.accent};opacity:0.78;"></span>
              <span class="wg-pv-box is-xs" style="background:${activePalMeta.accent};opacity:0.56;"></span>
            </div>
          </div>

          <div class="cc-studio-tabs cc-studio-tabs--2" role="tablist" aria-label="Kategori pengaturan widget" style="--seg-count:2;--seg-idx:${activeWgTab === 'data' ? 1 : 0};">
            <span class="cc-seg-thumb" aria-hidden="true"></span>
            <button type="button" class="cc-studio-tab ${activeWgTab === 'appearance' ? 'is-active' : ''}" data-wg-tab="appearance" role="tab" aria-selected="${activeWgTab === 'appearance'}">Tampilan</button>
            <button type="button" class="cc-studio-tab ${activeWgTab === 'data' ? 'is-active' : ''}" data-wg-tab="data" role="tab" aria-selected="${activeWgTab === 'data'}">Data &amp; Periode</button>
          </div>
        </div>

        <div class="day-sheet-body custom-card-body">
          <div class="cc-studio-pane ${activeWgTab === 'appearance' ? 'is-active' : ''}" data-wg-pane="appearance">
            <div class="cc-sec-head">
              <span class="cc-sec-lbl">Widget Atas</span>
              <button type="button" class="cc-reset-link" data-action="reset-home-widgets">Reset</button>
            </div>
            <div class="wg-mode-grid" role="radiogroup" aria-label="Pilih mode widget atas">
              ${HOME_CASHFLOW_MODES.map((m) => {
                const on = cashflowMode === m.id;
                return `
                  <button type="button" class="wg-mode-tile ${on ? 'is-active' : ''}" data-set-cashflow-mode="${m.id}" aria-pressed="${on}">
                    <span class="wg-mode-title">${escapeHtml(m.label)}</span>
                    <span class="wg-mode-sub">${escapeHtml(m.desc)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <div class="cc-sec-head">
              <span class="cc-sec-lbl">Periode Treemap</span>
            </div>
            <div class="wg-mode-grid" role="radiogroup" aria-label="Pilih periode treemap">
              ${HOME_TREEMAP_PERIODS.map((tp) => {
                const on = treemapPeriod === tp.id;
                return `
                  <button type="button" class="wg-mode-tile ${on ? 'is-active' : ''}" data-set-treemap-period="${tp.id}" aria-pressed="${on}">
                    <span class="wg-mode-title">${escapeHtml(tp.label)}</span>
                    <span class="wg-mode-sub">${escapeHtml(tp.desc)}</span>
                  </button>
                `;
              }).join('')}
            </div>

            <div class="cc-sec-head">
              <span class="cc-sec-lbl">Warna Treemap (Dark Mode)</span>
            </div>
            <div class="wg-pal-grid" role="radiogroup" aria-label="Pilih warna treemap dark mode">
              ${TREEMAP_DARK_PALETTES.map((p) => {
                const on = treemapPalette === p.id;
                return `
                  <button type="button" class="wg-pal-tile ${on ? 'is-active' : ''}" data-set-treemap-palette="${p.id}" aria-pressed="${on}">
                    <span class="wg-pal-dot" style="background:${p.swatch};"></span>
                    <span class="wg-pal-meta">
                      <span class="wg-pal-title">${escapeHtml(p.label)}</span>
                      <span class="wg-pal-sub">${escapeHtml(p.desc)}</span>
                    </span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="cc-studio-pane ${activeWgTab === 'data' ? 'is-active' : ''}" data-wg-pane="data">
            <div class="cc-sec-head"><span class="cc-sec-lbl">Periode &amp; Sumber Dompet</span></div>
            <div class="inset-group cc-inset">
              <div class="settings-row settings-row--static cc-row-stack">
                <span class="cc-row-sub">Periode Widget Atas</span>
                <div class="wc-chip-row">
                  ${HOME_WIDGET_PERIODS.map((p) => `
                    <button type="button" class="wc-filter-chip ${period === p.id ? 'is-active' : ''}" data-set-widget-period="${p.id}" aria-pressed="${period === p.id}">${p.label}</button>
                  `).join('')}
                </div>
              </div>
              <div class="settings-row settings-row--static cc-row-stack">
                <span class="cc-row-sub">Dompet Dihitung</span>
                <div class="wc-chip-row">
                  <button type="button" class="wc-filter-chip ${scope === 'selected' ? 'is-active' : ''}" data-set-widget-scope="selected" aria-pressed="${scope === 'selected'}">Terpilih (${selectedCount})</button>
                  <button type="button" class="wc-filter-chip ${scope === 'all' ? 'is-active' : ''}" data-set-widget-scope="all" aria-pressed="${scope === 'all'}">Semua Dompet (${totalCount})</button>
                </div>
              </div>
            </div>

            <div class="cc-sec-head"><span class="cc-sec-lbl">Halaman 2 (Swipe Kanan)</span></div>
            <div class="inset-group cc-inset">
              <label class="settings-row">
                <span class="wg-recent-meta">
                  <span>5 Transaksi Terbaru</span>
                  <span class="field-hint">Treemap tetap paten di Home utama</span>
                </span>
                <input type="checkbox" class="ios-switch" data-toggle-home-widget="recent" ${recentEnabled ? 'checked' : ''} aria-label="5 Transaksi Terbaru">
              </label>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;
}

export const STATS_SUMMARY_WIDGET_IDS = Object.freeze([
  'balance',
  'income-expense',
  'breakdown',
  'cashflow',
  'income-only',
  'expense-only'
]);

export const DEFAULT_STATS_WIDGETS = Object.freeze([
  { id: 'kpi', label: 'Ringkasan KPI Periode', subtitle: 'Pemasukan, pengeluaran & selisih', enabled: true, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'range', label: 'Rentang Tanggal & Komparasi', subtitle: 'Periode A vs Periode B', enabled: true, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'chart', label: 'Grafik Analitik Utama', subtitle: 'Timeline, kategori & arus kas dompet', enabled: true, shape: 'wide', size: 'lg', groupId: null, groupLayout: 'stack' },
  { id: 'txlist', label: 'Daftar Transaksi Analitik', subtitle: 'Filter tipe, akun, kategori & komparasi', enabled: true, shape: 'wide', size: 'lg', groupId: null, groupLayout: 'stack' },
  { id: 'highlights', label: 'Sorotan Periode (Wawasan)', subtitle: 'Rata-rata harian, kategori & hari puncak', enabled: true, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'balance', label: 'Balance Summary', subtitle: 'Total saldo & arus bersih dompet', enabled: false, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'income-expense', label: 'Income vs Expense', subtitle: 'Perbandingan pemasukan & pengeluaran', enabled: false, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'breakdown', label: 'Expense Breakdown', subtitle: 'Komposisi kategori pengeluaran', enabled: false, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'cashflow', label: 'Cashflow Trend', subtitle: 'Grafik tren arus kas bersih', enabled: false, shape: 'wide', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'income-only', label: 'Income Summary', subtitle: 'Ringkasan total pemasukan', enabled: false, shape: 'square', size: 'md', groupId: null, groupLayout: 'stack' },
  { id: 'expense-only', label: 'Expense Summary', subtitle: 'Ringkasan total pengeluaran', enabled: false, shape: 'square', size: 'md', groupId: null, groupLayout: 'stack' }
]);

export function resolveStatsWidgetPeriod(domain) {
  const val = domain?.settings?.statsWidgetPeriod;
  return HOME_WIDGET_PERIODS.some((p) => p.id === val) ? val : 'month';
}

export function resolveStatsWidgetScope(domain) {
  return domain?.settings?.statsWidgetScope === 'selected' ? 'selected' : 'all';
}

export function resolveStatsWidgets(source) {
  const raw = Array.isArray(source) ? source : source?.settings?.statsWidgets;
  const saved = Array.isArray(raw) ? raw : [];
  if (saved.length === 0) return DEFAULT_STATS_WIDGETS.map((w) => ({ ...w }));
  const byId = new Map(DEFAULT_STATS_WIDGETS.map((w) => [w.id, w]));
  const result = [];
  for (const item of saved) {
    if (item && byId.has(item.id) && !result.some((r) => r.id === item.id)) {
      const def = byId.get(item.id);
      result.push({
        id: item.id,
        label: def.label,
        subtitle: def.subtitle,
        enabled: item.enabled !== false,
        shape: resolveWidgetShape(item.shape, def.shape || 'wide'),
        size: resolveWidgetSize(item.size, def.size || 'md'),
        groupId: item.groupId ? String(item.groupId) : null,
        groupLayout: item.groupLayout === 'row' ? 'row' : 'stack'
      });
    }
  }
  for (const def of DEFAULT_STATS_WIDGETS) {
    if (!result.some((r) => r.id === def.id)) {
      result.push({ ...def });
    }
  }
  return result;
}

export function createStatsWidgetDraft(domain, selectedWidgetId = null) {
  return {
    selectedWidgetId: selectedWidgetId || null,
    period: resolveStatsWidgetPeriod(domain),
    scope: resolveStatsWidgetScope(domain),
    combineSelection: [],
    widgets: resolveStatsWidgets(domain).map((w) => ({ ...w }))
  };
}

export function resetStatsWidgetDraft() {
  return {
    selectedWidgetId: null,
    period: 'month',
    scope: 'all',
    combineSelection: [],
    widgets: DEFAULT_STATS_WIDGETS.map((w) => ({ ...w }))
  };
}

export function reorderStatsWidgetsInDraft(draft, fromId, toId) {
  if (!draft || !fromId || !toId || fromId === toId) return draft;
  const list = resolveStatsWidgets(draft.widgets).map((w) => ({ ...w }));
  const fromIdx = list.findIndex((w) => w.id === fromId);
  const toIdx = list.findIndex((w) => w.id === toId);
  if (fromIdx < 0 || toIdx < 0) return draft;
  const [moved] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, moved);
  return {
    ...draft,
    selectedWidgetId: fromId,
    widgets: list
  };
}

export function combineStatsWidgetsInDraft(draft, widgetIds = []) {
  const uniqueIds = [...new Set(widgetIds)].filter(Boolean).slice(0, 2);
  if (uniqueIds.length < 2) return draft;
  const list = resolveStatsWidgets(draft.widgets).map((w) => ({ ...w }));
  const groupId = `sgrp_${uniqueIds.join('_')}`;
  const firstIdx = list.findIndex((w) => uniqueIds.includes(w.id));
  if (firstIdx < 0) return draft;
  const members = uniqueIds.map((id) => list.find((w) => w.id === id)).filter(Boolean);
  if (members.length < 2) return draft;
  const rest = list.filter((w) => !uniqueIds.includes(w.id));
  const mergedMembers = members.map((m) => ({
    ...m,
    enabled: true,
    shape: 'wide',
    groupId,
    groupLayout: 'stack'
  }));
  const insertAt = Math.min(firstIdx, rest.length);
  rest.splice(insertAt, 0, ...mergedMembers);
  return {
    ...draft,
    combineSelection: [],
    widgets: rest
  };
}

export function splitStatsWidgetGroupInDraft(draft, groupId) {
  if (!draft || !groupId) return draft;
  const widgets = resolveStatsWidgets(draft.widgets).map((w) => (
    w.groupId === groupId ? { ...w, groupId: null, groupLayout: 'stack' } : { ...w }
  ));
  return { ...draft, widgets };
}

export function setStatsGroupLayoutInDraft(draft, groupId, layout = 'stack') {
  if (!draft || !groupId) return draft;
  const normalized = layout === 'row' ? 'row' : 'stack';
  const widgets = resolveStatsWidgets(draft.widgets).map((w) => (
    w.groupId === groupId ? { ...w, groupLayout: normalized } : { ...w }
  ));
  return { ...draft, widgets };
}

export function renderStatsWidgetSheet(domain, ui = {}) {
  if (!ui.statsWidgetConfigOpen) return '';
  const draft = ui.statsWidgetDraft || createStatsWidgetDraft(domain);
  const widgets = resolveStatsWidgets(draft.widgets);
  const activeEntries = buildHomeWidgetRenderEntries(widgets);
  const period = draft.period || resolveStatsWidgetPeriod(domain);
  const scope = draft.scope || resolveStatsWidgetScope(domain);
  const pickIds = Array.isArray(draft.combineSelection) ? draft.combineSelection : [];
  const selectedCount = getSelectedHomeWallets(domain, ui).length;
  const totalCount = Array.isArray(domain.accounts) ? domain.accounts.length : 0;

  // Build editor blocks so combined groups show a single unified block with Pisahkan + Atas-Bawah/Sejajar
  const seenGroups = new Set();
  const editorBlocks = [];
  for (const w of widgets) {
    if (w.enabled && w.groupId) {
      if (seenGroups.has(w.groupId)) continue;
      const members = widgets.filter((m) => m.enabled && m.groupId === w.groupId);
      if (members.length >= 2) {
        seenGroups.add(w.groupId);
        editorBlocks.push({
          kind: 'group',
          key: `group:${w.groupId}`,
          groupId: w.groupId,
          shape: members[0].shape || 'wide',
          size: members[0].size || 'md',
          groupLayout: members[0].groupLayout === 'row' ? 'row' : 'stack',
          members
        });
        continue;
      }
    }
    editorBlocks.push({
      kind: 'single',
      key: w.id,
      shape: w.shape || 'wide',
      size: w.size || 'md',
      widget: w
    });
  }

  return `
    <div class="sheet-backdrop sheet-backdrop--animated" data-action="close-stats-widget-config">
      <section class="day-sheet custom-card-sheet" id="urp-stats-widget-config-sheet" role="dialog" aria-modal="true" aria-label="Kustomisasi Widget Statistik">
        <div class="sheet-drag-zone" data-sheet-drag>
          <div class="sheet-grabber"></div>
          <div class="day-sheet-header custom-card-header">
            <button type="button" class="cc-header-btn is-cancel" data-action="cancel-stats-widget-config">Batal</button>
            <div class="cc-header-titles">
              <h3 class="subpage-title">Atur Widget Statistik</h3>
              <span class="cc-header-sub">Urutan, Ukuran, Gabungan &amp; Data</span>
            </div>
            <button type="button" class="cc-header-btn is-save" data-action="save-stats-widget-config">Simpan</button>
          </div>
        </div>
        <div class="day-sheet-body custom-card-body">
          <div class="wg-top-toolbar">
            <div class="settings-group-title" style="padding:0 0 6px;">PRATINJAU LANGSUNG</div>
            <button type="button" class="btn-link-blue wg-reset-btn" data-action="reset-stats-widgets">Reset Layout</button>
          </div>
          <div class="wg-preview-grid" aria-label="Pratinjau susunan widget Statistik">
            ${activeEntries.length === 0 ? '<div class="wg-preview-empty">Tidak ada widget aktif</div>' : activeEntries.map((entry) => {
              const shapeLabel = WIDGET_SHAPES.find((s) => s.id === entry.shape)?.label || 'Lebar';
              if (entry.kind === 'group') {
                return `
                  <div class="wg-preview-tile is-shape-${entry.shape} is-size-${entry.size} is-combined" data-stats-preview-group="${escapeHtml(entry.groupId)}">
                    <div class="wg-preview-tile-head">
                      <strong>Gabungan (${entry.members.length})</strong>
                      <span>${escapeHtml(shapeLabel)} · ${entry.size.toUpperCase()}</span>
                    </div>
                    <div class="wg-preview-combined-bars ${entry.shape === 'wide' && entry.groupLayout === 'row' && entry.members.length === 2 ? 'is-row' : ''}">
                      ${entry.members.map((m) => `<span class="wg-preview-subchip">${escapeHtml(m.label)}</span>`).join('')}
                    </div>
                  </div>
                `;
              }
              const w = entry.widget;
              return `
                <div class="wg-preview-tile is-shape-${entry.shape} is-size-${entry.size} ${draft.selectedWidgetId === w.id ? 'is-selected-preview' : ''}" data-stats-preview-tile="${escapeHtml(w.id)}">
                  <strong>${escapeHtml(w.label)}</strong>
                  <span>${escapeHtml(shapeLabel)} · ${entry.size.toUpperCase()}</span>
                </div>
              `;
            }).join('')}
          </div>

          <div class="settings-group-title">PERIODE &amp; SUMBER DATA STATISTIK</div>
          <div class="wc-chip-row">
            ${HOME_WIDGET_PERIODS.map((p) => `
              <button type="button" class="wc-filter-chip ${period === p.id ? 'is-active' : ''}" data-set-stats-period="${p.id}" aria-pressed="${period === p.id}">${p.label}</button>
            `).join('')}
          </div>
          <div class="wc-chip-row" style="margin-top:8px;">
            <button type="button" class="wc-filter-chip ${scope === 'all' ? 'is-active' : ''}" data-set-stats-scope="all" aria-pressed="${scope === 'all'}">Semua Dompet (${totalCount})</button>
            <button type="button" class="wc-filter-chip ${scope === 'selected' ? 'is-active' : ''}" data-set-stats-scope="selected" aria-pressed="${scope === 'selected'}">Dompet Terpilih (${selectedCount})</button>
          </div>

          <div class="wg-combine-bar">
            <span>Tarik <strong>≡</strong> untuk urutkan, atau pilih 2 widget (<strong>+</strong>) untuk digabung.</span>
            ${pickIds.length >= 2 ? `
              <button type="button" class="wg-combine-action-btn" data-action="combine-selected-stats-widgets">Gabungkan (${pickIds.length})</button>
            ` : ''}
          </div>

          <div class="settings-group-title">TATA LETAK WIDGET STATISTIK</div>
          <div class="wg-editor-list" id="urp-stats-wg-editor-list">
            ${editorBlocks.map((block, idx) => {
              if (block.kind === 'group') {
                return `
                  <div class="wg-editor-card is-combined-block" data-stats-wg-key="${escapeHtml(block.members[0].id)}">
                    <div class="wg-editor-head">
                      <button type="button" class="wg-drag-handle" data-stats-wg-drag-handle="${escapeHtml(block.members[0].id)}" aria-label="Seret grup gabungan">≡</button>
                      <div class="wg-editor-title-wrap">
                        <strong>Grup Gabungan (${block.members.length})</strong>
                        <span class="field-hint">${escapeHtml(block.members.map((m) => m.label).join(' + '))}</span>
                      </div>
                      <div class="cc-order-actions">
                        <button type="button" class="wg-split-btn" data-split-stats-group="${escapeHtml(block.groupId)}">Pisahkan</button>
                      </div>
                    </div>
                    <div class="wg-editor-controls">
                      <div class="wg-control-pills" role="group" aria-label="Susunan isi widget gabungan">
                        <button type="button" class="wg-mini-pill ${block.groupLayout !== 'row' ? 'is-active' : ''}" data-set-stats-group-layout="stack" data-stats-layout-target="${escapeHtml(block.groupId)}">Atas–Bawah</button>
                        <button type="button" class="wg-mini-pill ${block.groupLayout === 'row' ? 'is-active' : ''}" data-set-stats-group-layout="row" data-stats-layout-target="${escapeHtml(block.groupId)}">Sejajar</button>
                      </div>
                      <div class="wg-control-pills" role="group" aria-label="Ukuran grup gabungan">
                        ${WIDGET_SIZES.map((sz) => `
                          <button type="button" class="wg-mini-pill ${block.size === sz.id ? 'is-active' : ''}" data-set-stats-widget-size="${sz.id}" data-stats-size-target="${escapeHtml(block.groupId)}" data-stats-is-group="true">${sz.label}</button>
                        `).join('')}
                      </div>
                    </div>
                  </div>
                `;
              }
              const w = block.widget;
              const isSelected = draft.selectedWidgetId === w.id;
              const isPicked = pickIds.includes(w.id);
              const canShapeOrCombine = STATS_SUMMARY_WIDGET_IDS.includes(w.id) || w.id === 'kpi' || w.id === 'highlights';
              return `
                <div class="wg-editor-card ${!w.enabled ? 'is-disabled' : ''} ${isSelected ? 'is-picked-card' : ''}" data-stats-wg-key="${escapeHtml(w.id)}">
                  <div class="wg-editor-head">
                    <button type="button" class="wg-drag-handle" data-stats-wg-drag-handle="${escapeHtml(w.id)}" aria-label="Seret ${escapeHtml(w.label)}">≡</button>
                    ${canShapeOrCombine ? `
                      <button type="button" class="wg-merge-pick ${isPicked ? 'is-picked' : ''}" data-toggle-stats-combine-pick="${escapeHtml(w.id)}" aria-pressed="${isPicked}" title="Pilih untuk digabung">${isPicked ? '✓' : '+'}</button>
                    ` : ''}
                    <div class="wg-editor-title-wrap">
                      <strong>${escapeHtml(w.label)}${isSelected ? ' <span class="badge-system">Terpilih</span>' : ''}</strong>
                      <span class="field-hint">${escapeHtml(w.subtitle || '')}</span>
                    </div>
                    <div class="cc-order-actions">
                      ${idx > 0 ? `<button type="button" class="cc-move-btn" data-move-stats-widget="${escapeHtml(w.id)}" data-dir="-1" aria-label="Naikkan urutan">↑</button>` : ''}
                      ${idx < editorBlocks.length - 1 ? `<button type="button" class="cc-move-btn" data-move-stats-widget="${escapeHtml(w.id)}" data-dir="1" aria-label="Turunkan urutan">↓</button>` : ''}
                      <input type="checkbox" class="ios-switch" data-toggle-stats-widget="${escapeHtml(w.id)}" ${w.enabled ? 'checked' : ''} aria-label="${escapeHtml(w.label)}">
                    </div>
                  </div>
                  ${w.enabled ? `
                    <div class="wg-editor-controls">
                      ${canShapeOrCombine ? `
                        <div class="wg-control-pills" role="group" aria-label="Bentuk ${escapeHtml(w.label)}">
                          ${WIDGET_SHAPES.filter((s) => s.id !== 'tall').map((s) => `
                            <button type="button" class="wg-mini-pill ${w.shape === s.id ? 'is-active' : ''}" data-set-stats-widget-shape="${s.id}" data-stats-shape-target="${escapeHtml(w.id)}">${s.label}</button>
                          `).join('')}
                        </div>
                      ` : ''}
                      <div class="wg-control-pills" role="group" aria-label="Ukuran ${escapeHtml(w.label)}">
                        ${WIDGET_SIZES.map((sz) => `
                          <button type="button" class="wg-mini-pill ${w.size === sz.id ? 'is-active' : ''}" data-set-stats-widget-size="${sz.id}" data-stats-size-target="${escapeHtml(w.id)}">${sz.label}</button>
                        `).join('')}
                      </div>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
          <p class="subpage-caption" style="margin-top:8px;">Preferensi Statistik tersimpan terpisah dari Home. Tahan lama widget mana pun di halaman Statistik untuk mengedit langsung.</p>
        </div>
      </section>
    </div>
  `;
}
