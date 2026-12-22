// M14: iPhone Safari & Standalone PWA runtime utilities (zero network/background sync dependency)

export function detectStandaloneMode(win = globalThis, nav = globalThis.navigator) {
  try {
    if (nav && nav.standalone === true) return true;
    if (win && typeof win.matchMedia === 'function') {
      return Boolean(win.matchMedia('(display-mode: standalone)').matches);
    }
  } catch {
    // Ignore environments without DOM matchMedia
  }
  return false;
}

export function detectOnlineStatus(nav = globalThis.navigator) {
  return typeof nav?.onLine === 'boolean' ? nav.onLine : true;
}

export async function requestPersistentStorage(nav = globalThis.navigator) {
  const storageApi = nav?.storage;
  if (!storageApi) {
    return { supported: false, persisted: false, usageBytes: 0, quotaBytes: 0 };
  }
  let persisted = false;
  try {
    if (typeof storageApi.persisted === 'function') {
      persisted = await storageApi.persisted();
    }
    if (!persisted && typeof storageApi.persist === 'function') {
      persisted = await storageApi.persist();
    }
  } catch {
    persisted = false;
  }

  let usageBytes = 0;
  let quotaBytes = 0;
  try {
    if (typeof storageApi.estimate === 'function') {
      const est = await storageApi.estimate();
      usageBytes = Number(est?.usage) || 0;
      quotaBytes = Number(est?.quota) || 0;
    }
  } catch {
    // Best-effort estimate
  }

  return {
    supported: true,
    persisted: Boolean(persisted),
    usageBytes,
    quotaBytes
  };
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('FILE_READ_FAILED'));
    reader.readAsDataURL(file);
  });
}

// Downscale large mobile camera photos to protect iPhone WebKit RAM & IndexedDB quota while keeping clear fallback
export async function optimizeReceiptImageFile(
  file,
  { maxDimension = 1440, jpegQuality = 0.82, minResizeBytes = 400_000 } = {}
) {
  if (!file) throw new Error('VALIDATION: File struk tidak ditemukan');
  const mime = String(file.type || 'image/jpeg').toLowerCase();
  const canCanvasResize =
    typeof document !== 'undefined' &&
    typeof Image !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function' &&
    /^image\/(jpeg|jpg|png|webp)$/i.test(mime) &&
    (Number(file.size) || 0) > minResizeBytes;

  if (!canCanvasResize) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      dataUrl,
      type: file.type || 'image/png',
      sizeBytes: Number(file.size) || dataUrl.length,
      optimized: false
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      el.src = objectUrl;
    });

    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (!w || !h) throw new Error('IMAGE_EMPTY_DIMENSIONS');

    const scale = Math.min(1, maxDimension / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_2D_UNAVAILABLE');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    // Release backing bitmap memory immediately (important on iOS WebKit)
    canvas.width = 0;
    canvas.height = 0;

    const estimatedBytes = Math.round(((outDataUrl.split(',')[1] || '').length * 3) / 4);
    if (estimatedBytes >= (Number(file.size) || Infinity)) {
      const rawUrl = await readFileAsDataUrl(file);
      return { dataUrl: rawUrl, type: file.type || 'image/jpeg', sizeBytes: file.size || rawUrl.length, optimized: false };
    }
    return {
      dataUrl: outDataUrl,
      type: 'image/jpeg',
      sizeBytes: estimatedBytes,
      optimized: true
    };
  } catch {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      dataUrl,
      type: file.type || 'image/png',
      sizeBytes: Number(file.size) || dataUrl.length,
      optimized: false
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function computeVisualViewportOffset(win = globalThis) {
  const vv = win?.visualViewport;
  if (!vv || !Number.isFinite(win?.innerHeight)) return 0;
  const raw = win.innerHeight - vv.height - (vv.offsetTop || 0);
  return raw > 40 ? Math.round(raw) : 0;
}

export function computeAppViewportHeight(
  win = globalThis,
  docEl = globalThis.document?.documentElement,
  isStandalone = false
) {
  const innerH = Number(win?.innerHeight) || 0;
  const clientH = Number(docEl?.clientHeight) || 0;
  const vv = win?.visualViewport;
  const keyboardOffset = computeVisualViewportOffset(win);
  const vvFullH = (!keyboardOffset && vv && Number.isFinite(vv.height))
    ? Math.round(vv.height + (vv.offsetTop || 0))
    : 0;

  if (isStandalone) {
    // Standalone iOS PWA has no dynamic Safari URL bar; take the full layout viewport
    // so iOS 17/18 cold-launch 100dvh underestimates cannot leave empty space at the bottom.
    return Math.round(Math.max(innerH, clientH, vvFullH)) || 0;
  }
  return Math.round(vvFullH || innerH || clientH) || 0;
}

export function preserveScrollAcrossRender(root, renderFn) {
  if (!root || typeof root.querySelectorAll !== 'function') {
    renderFn();
    return;
  }
  const selectors = ['.urp-main', '.manual-body', '.day-sheet-body', '.settings-detail-pane'];
  const saved = [];
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    if (el && (el.scrollTop > 0 || el.scrollLeft > 0)) {
      saved.push({ sel, top: el.scrollTop, left: el.scrollLeft });
    }
  }
  renderFn();
  for (const { sel, top, left } of saved) {
    const el = root.querySelector(sel);
    if (el) {
      el.scrollTop = top;
      el.scrollLeft = left;
    }
  }
}

export function deriveSyncHealthSummary({
  cloudSync = null,
  vaultLockState = 'uninitialized',
  syncStats = { pendingOutboxCount: 0, unresolvedConflictCount: 0 },
  pwa = { isOnline: true, isStandalone: false, storagePersisted: false },
  lastSyncOutcome = 'idle'
} = {}) {
  const isOnline = pwa?.isOnline !== false;
  const pending = Number(syncStats?.pendingOutboxCount) || 0;
  const conflicts = Number(syncStats?.unresolvedConflictCount) || 0;
  const status = cloudSync?.status || 'signedOut';
  const syncEnabled = Boolean(cloudSync?.syncEnabled);
  const hasIdentity = Boolean(cloudSync?.identity);

  if (conflicts > 0) {
    return {
      tone: 'warning',
      shortBadge: 'Perlu diperiksa',
      headline: 'Ada perubahan data yang perlu diperiksa.',
      recoveryAction: null
    };
  }
  if (!isOnline) {
    return {
      tone: 'offline',
      shortBadge: 'Offline',
      headline: 'Tidak ada koneksi internet. Data akan disinkronkan saat online.',
      recoveryAction: null
    };
  }
  if (syncEnabled && status === 'syncing') {
    return {
      tone: 'neutral',
      shortBadge: 'Menyinkronkan…',
      headline: 'Menyinkronkan data…',
      recoveryAction: null
    };
  }
  if (syncEnabled && cloudSync?.driveSessionState === 'recovering') {
    return {
      tone: 'neutral',
      shortBadge: 'Menyinkronkan…',
      headline: 'Menyinkronkan data…',
      recoveryAction: null
    };
  }
  if (!hasIdentity) {
    return {
      tone: 'neutral',
      shortBadge: 'Belum masuk',
      headline: 'Masuk dengan Google untuk menyinkronkan data antar perangkat.',
      recoveryAction: 'google-signin'
    };
  }
  if (syncEnabled && vaultLockState === 'locked') {
    return {
      tone: 'warning',
      shortBadge: 'Menunggu perangkat',
      headline: 'Persiapan keamanan akun belum selesai.',
      recoveryAction: 'unified-sync'
    };
  }
  if (syncEnabled && status === 'reauthenticationRequired') {
    return {
      tone: 'warning',
      shortBadge: 'Perlu login ulang',
      headline: 'Login kembali dengan Google untuk melanjutkan sinkronisasi.',
      recoveryAction: 'unified-sync'
    };
  }
  if (lastSyncOutcome === 'failed') {
    return {
      tone: 'warning',
      shortBadge: 'Sinkronisasi bermasalah',
      headline: 'Sinkronisasi tertunda. Kami akan mencoba lagi otomatis.',
      recoveryAction: 'unified-sync'
    };
  }
  if (syncEnabled && cloudSync?.hasValidDriveToken && vaultLockState === 'unlocked') {
    return {
      tone: 'ok',
      shortBadge: 'Sinkronisasi aktif',
      headline: pending > 0
        ? 'Menyinkronkan data…'
        : 'Semua data sudah tersinkron.',
      recoveryAction: null
    };
  }
  return {
    tone: 'neutral',
    shortBadge: 'Sinkronisasi aktif',
    headline: 'Data tersimpan di perangkat dan siap disinkronkan.',
    recoveryAction: null
  };
}

export function humanizeSyncError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || err || '');
  const upper = `${code} ${msg}`.toUpperCase();

  if (
    upper.includes('OAUTH_CANCELLED') ||
    upper.includes('POPUP_CLOSED') ||
    upper.includes('ACCESS_DENIED') ||
    upper.includes('DIBATALKAN')
  ) {
    return 'Login Google dibatalkan. Coba lagi.';
  }
  if (upper.includes('ACCOUNT_SWITCH_BLOCKED')) {
    return 'Akun Google berbeda dari akun sebelumnya di perangkat ini. Konfirmasi penggantian akun untuk melanjutkan.';
  }
  if (
    upper.includes('REAUTH_REQUIRED') ||
    upper.includes('UNAUTHORIZED') ||
    upper.includes('INSUFFICIENT_SCOPE') ||
    upper.includes('AUTH_NOT_SIGNED_IN') ||
    upper.includes('DRIVE_TOKEN') ||
    upper.includes('401') ||
    upper.includes('403')
  ) {
    return 'Sesi Google berakhir. Silakan login kembali dengan Google.';
  }
  if (
    upper.includes('NETWORK_OFFLINE') ||
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORKERROR') ||
    upper.includes('OFFLINE') ||
    upper.includes('LOAD FAILED')
  ) {
    return 'Tidak ada koneksi internet. Data akan disinkronkan saat online.';
  }
  if (upper.includes('PAIRING_EXPIRED')) {
    return 'Kode verifikasi kedaluwarsa. Mulai ulang untuk mendapatkan kode baru.';
  }
  if (upper.includes('PAIRING_INVALID') || upper.includes('PAIRING_CODE')) {
    return 'Kode verifikasi tidak cocok. Periksa 6 digit kode lalu coba lagi.';
  }
  if (
    upper.includes('DECRYPT') ||
    upper.includes('PASSPHRASE') ||
    upper.includes('VAULT_WRONG') ||
    upper.includes('OPERATIONERROR')
  ) {
    return 'Sandi keamanan tidak cocok. Periksa kembali lalu coba lagi.';
  }
  if (upper.includes('PAIRING')) {
    return 'Gagal menghubungkan perangkat. Coba beberapa saat lagi.';
  }
  return 'Sinkronisasi tertunda. Kami akan mencoba lagi otomatis.';
}
