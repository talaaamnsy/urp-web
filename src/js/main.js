// Main entrypoint for uRP (local-first cross-platform PWA)
import { icon } from './ui/icons.js';
import {
  createShellState,
  setActiveTab,
  setTxViewMode,
  shiftMonth,
  setMonthYear
} from './ui/shellState.js';
import { renderTransaksiTab, renderDeleteConfirmModal } from './ui/transactionsView.js';
import { resolveBillsList, getBillMonthKey } from './ui/billsSection.js';
import { renderHomeView } from './ui/homeView.js';
import { bindStatisticsEditorialInteractions, resolveSorotanOrder } from './ui/statisticsEditorial.js';
import {
  WALLET_HOLD_DURATION_MS,
  WALLET_HOLD_FLASH_MS,
  WIDGET_COMBINE_PRESETS,
  combineStatsWidgetsInDraft,
  combineWidgetsInDraft,
  createCustomCardDraft,
  createHomeWidgetDraft,
  createStatsWidgetDraft,
  renderHomeWidgetSheet,
  renderStatsWidgetSheet,
  renderWalletCardsStack,
  renderWalletManageSheet,
  renderSlateSkinCardsHtml,
  renderSlateMiniSkinStrip,
  reorderStatsWidgetsInDraft,
  reorderWidgetsInDraft,
  resetHomeWidgetDraft,
  resetStatsWidgetDraft,
  resolveHomeCashflowMode,
  resolveHomeTreemapPeriod,
  resolveHomeWidgets,
  resolveStatsWidgets,
  resolveTreemapPalette,
  resolveWalletCardAnim,
  resolveWalletCardStyle,
  resolveCardPattern,
  resolveCardArtId,
  resolveCardAppearance,
  renderCardStyleArtwork,
  normalizeHexColor,
  CARD_ART_ASSETS,
  METAL_CARD_PALETTES,
  setStatsGroupLayoutInDraft,
  splitStatsWidgetGroupInDraft,
  splitWidgetGroupInDraft,
  WALLET_TYPES
} from './ui/walletCards.js';
import {
  createManualDraft,
  isManualDraftDirty,
  renderAmountDisplaySection,
  renderManualBudgetBannerSection,
  renderManualFieldsSection,
  renderManualModal,
  submitManualDraft,
  switchManualDraftType
} from './ui/manualModal.js';
import { renderMencariTab, renderSearchResultsSection, createSearchUiState, getActiveSearchFilterCount, renderSearchDrawerFilterLabels } from './ui/searchView.js';
import { renderPengaturanTab, renderCurrencyListItems, APP_VERSION } from './ui/settingsView.js';
import { shouldShowWelcomeScreen, renderWelcomeScreen, startWelcomeMascotController } from './ui/welcomeView.js';
import { scanReceiptViaApi } from './platform/receiptScanner.js';
import { parseReceiptTextFallback } from './core/receiptParser.js';
import { computeLoggingStreak, detectStreakCelebration } from './core/recapAndStreak.js';
import {
  renderStreakSheetModal,
  renderStreakCelebrationModal,
  renderMonthlyReceiptModal,
  exportMonthlyReceiptPng
} from './ui/recapModal.js';
import {
  animateNumberCount,
  pulseElement,
  bindSwipeToDelete,
  bindSheetDragGesture,
  prefersReducedMotion,
  triggerHaptic,
  MOTION_TIMINGS,
  runGlobalViewTransition,
  runSharedElementExpand,
  runSharedElementCollapse,
  captureCardSnapshot,
  morphCardBetweenRects,
  bindUnifiedWidgetReorder,
  exitWidgetReorderSmoothly
} from './ui/motion.js';
import { formatMoney } from './core/currencies.js';
import { toISODate } from './core/dateCycle.js';
import { pressCalculatorKey } from './core/calculator.js';
import {
  createEmptyState,
  seedStarterCatalogIfEmpty,
  createId,
  addAccountGroup,
  deleteAccountGroup,
  addAccount,
  updateAccount,
  deleteAccount,
  addBudget,
  updateBudget,
  deleteBudget,
  addCategory,
  updateCategory,
  deleteCategory,
  addTransaction,
  deleteTransaction
} from './core/ledger.js';
import {
  exportBackupPayload,
  importBackupWithRollback,
  exportEncryptedBackup,
  inspectEncryptedBackup,
  restoreEncryptedBackupWithRollback
} from './core/backup.js';
import { diffStatesToOutbox } from './core/conflictMerge.js';
import {
  WebSyncCoordinator,
  WebSyncVaultManager,
  startDevicePairingSession,
  pollDevicePairingCompletion,
  listPendingDevicePairingRequests,
  submitDevicePairingApproval
} from './core/syncCoordinator.js';
import { AutoSyncEngine } from './core/autoSync.js';
import { sha256Hex } from './core/syncCrypto.js';
import { WebGoogleAuthManager, DEFAULT_GOOGLE_WEB_CLIENT_ID } from './platform/googleAuth.js';
import { GoogleDriveBrowserTransport } from './platform/googleDriveTransport.js';
import { FirestoreRealtimeTransport, deriveSyncStatus } from './platform/firestoreTransport.js';
import {
  computeAppViewportHeight,
  computeVisualViewportOffset,
  detectOnlineStatus,
  detectStandaloneMode,
  humanizeSyncError,
  optimizeReceiptImageFile,
  preserveScrollAcrossRender,
  requestPersistentStorage
} from './platform/pwaRuntime.js';
import {
  IndexedDBStorageProvider,
  MemoryStorageProvider,
  migrateLegacyLocalStorage
} from './platform/storage.js';

let ui = {
  ...createShellState(),
  analyticsTab: 'timeline',
  analyticsListMode: 'current',
  analyticsTxType: 'all',
  statsActiveSection: 'sorotan',
  statsCfMetric: 'spending',
  statsCfScale: 'day',
  statsCfCompare: true,
  statsCfCompareKey: 'prev',
  statsSorotanReorder: false,
  statsWalletReorder: false,
  statsCatSortOpen: false,
  homeWidgetReorder: false,
  statsCatTab: 'spending',
  statsCatSort: 'amount',
  statsLocalCatId: '',
  statsLocalWalletId: '',
  statsDetailSheet: null,
  navHistory: [],
  analyticsFilter: {
    sortBy: 'date-desc',
    categoryId: '',
    accountId: '',
    startISO_A: '',
    endISO_A: '',
    startISO_B: '',
    endISO_B: ''
  },
  currencyQuery: '',
  backupStatus: null,
  settingsModal: null,
  personalSaved: false,
  hideCatTip: false,
  receiptSelectMode: false,
  selectedReceiptIds: [],
  detailReceiptId: null,
  notifTestStatus: null,
  confirmResetData: false,
  pendingCaptureDate: null,
  cloudSync: null,
  vaultLockState: 'uninitialized',
  syncStats: { pendingOutboxCount: 0, unresolvedConflictCount: 0 },
  syncConflicts: [],
  hideBalances: false,
  recentTxId: null,
  undoToast: null,
  googleSigningIn: false,
  lastSyncOutcome: 'idle',
  prevSummary: null,
  deleteConfirmTx: null,
  pendingRecoveryKey: null,
  encRestorePreview: null,
  encRestoreDraft: null,
  accountSwitchBlocked: false,
  welcomeSkipped: false,
  welcomeError: null,
  devicePairingSession: null,
  incomingPairingRequests: [],
  legacyAccountUnlockAvailable: false,
  syncStatusBadge: 'Local Only',
  syncDevices: [],
  currentDeviceId: '',
  walletManageOpen: false,
  walletDetailId: null,
  customCardDraft: null,
  widgetConfigOpen: false,
  widgetDraft: null,
  streakSheetOpen: false,
  mascotWinking: false,
  streakCelebration: null,
  monthlyReceiptModal: null,
  walletCycleOffset: 0,
  walletCycleAnim: '',
  statusToast: null,
  prevHomeSummary: null,
  homeFoldPage: 0,
  homeHistoryExpanded: false,
  viewEnterClass: '',
  activeNav: 'home',
  glowVariant: Math.floor(Math.random() * 4),
  billsSummaryOpen: false,
  billsSort: 'due',
  pwa: {
    isStandalone: detectStandaloneMode(),
    isOnline: detectOnlineStatus(),
    storagePersisted: false,
    usageBytes: 0,
    quotaBytes: 0
  },
  search: createSearchUiState()
};
let domain = createEmptyState();
let lastPersistedDomain = domain;
let receipts = [];
let storage = null;
let vaultManager = null;
let googleAuth = null;
let syncCoordinator = null;
let autoSync = null;
let saveGestureDriveRecoveryTried = false;
let pairingPollTimer = null;
let legacyKeyUpgradeInFlight = null;
let pairingStartInFlight = null;

function stopPairingPoll() {
  if (pairingPollTimer) {
    clearInterval(pairingPollTimer);
    pairingPollTimer = null;
  }
}

function waitForForeground(timeoutMs = 2500) {
  if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      document.removeEventListener('visibilitychange', onVis);
      clearTimeout(timer);
      resolve();
    };
    const onVis = () => {
      if (document.visibilityState !== 'hidden') finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    document.addEventListener('visibilitychange', onVis);
  });
}

async function ensureLegacyKeyAutoUpgrade() {
  if (
    !detectOnlineStatus() ||
    !googleAuth?.isDriveTokenValid() ||
    !syncCoordinator ||
    !vaultManager ||
    vaultManager.lockState !== 'unlocked'
  ) {
    return false;
  }
  const canApprove = await vaultManager.canApproveDevicePairing();
  if (canApprove && vaultManager.vaultMeta?.provisioningMode === 'auto-device-pairing') {
    return false;
  }
  if (legacyKeyUpgradeInFlight) {
    return legacyKeyUpgradeInFlight;
  }
  legacyKeyUpgradeInFlight = (async () => {
    try {
      const res = await syncCoordinator.upgradeVaultToAutoPairing({
        attachmentSyncEnabled: Boolean(googleAuth.getState().attachmentSyncEnabled)
      });
      if (res?.upgraded) {
        domain = await storage.loadState();
        lastPersistedDomain = JSON.parse(JSON.stringify(domain));
        await refreshReceipts();
        await refreshSyncUiState();
      }
      return Boolean(res?.upgraded);
    } catch {
      return false;
    } finally {
      legacyKeyUpgradeInFlight = null;
    }
  })();
  return legacyKeyUpgradeInFlight;
}

async function checkIncomingPairingRequests() {
  if (
    !detectOnlineStatus() ||
    !googleAuth?.isDriveTokenValid() ||
    !syncCoordinator?.transport ||
    !vaultManager ||
    vaultManager.lockState !== 'unlocked'
  ) {
    if (ui.incomingPairingRequests.length > 0) {
      ui = { ...ui, incomingPairingRequests: [] };
    }
    return;
  }
  await ensureLegacyKeyAutoUpgrade();
  const canApprove = await vaultManager.canApproveDevicePairing();
  if (!canApprove) return;
  try {
    const reqs = await listPendingDevicePairingRequests({ transport: syncCoordinator.transport });
    const prevKey = ui.incomingPairingRequests.map((r) => r.requestId).join(',');
    const nextKey = reqs.map((r) => r.requestId).join(',');
    ui = { ...ui, incomingPairingRequests: reqs };
    if (prevKey !== nextKey && (ui.activeNav === 'home' || (ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'sync-security'))) {
      render();
    }
  } catch {
    // Non-blocking background check
  }
}

function startPairingPoll() {
  stopPairingPoll();
  pairingPollTimer = setInterval(async () => {
    const session = ui.devicePairingSession;
    if (!session || !syncCoordinator?.transport || !vaultManager || !googleAuth?.isDriveTokenValid()) {
      return;
    }
    if (Date.now() > session.expiresAtMs) {
      stopPairingPoll();
      await syncCoordinator.transport.deletePairingFile?.(session.reqPath).catch(() => {});
      ui = {
        ...ui,
        devicePairingSession: null,
        welcomeError: 'Kode verifikasi kedaluwarsa. Mulai ulang untuk mendapatkan kode baru.',
        backupStatus: { ok: false, message: 'Kode verifikasi kedaluwarsa. Mulai ulang untuk mendapatkan kode baru.' }
      };
      render();
      return;
    }
    try {
      const res = await pollDevicePairingCompletion({
        transport: syncCoordinator.transport,
        session,
        vaultManager
      });
      if (res?.completed) {
        stopPairingPoll();
        if (storage?.setSyncCursor) {
          await storage.setSyncCursor('welcome_skipped', '1');
        }
        ui = {
          ...ui,
          welcomeSkipped: true,
          welcomeError: null,
          devicePairingSession: null,
          legacyAccountUnlockAvailable: false,
          backupStatus: { ok: true, message: 'Semua data sudah tersinkron.' }
        };
        await refreshSyncUiState();
        triggerHaptic('success');
        showStatusToast('Semua data sudah tersinkron.', 'success');
        render();
        await autoSync?.runSync({ reason: 'pairing-complete', force: true });
      }
    } catch {
      // Keep polling until ack decrypts or expires
    }
  }, 3000);
}

async function ensureVaultAndSyncAfterGoogleAuth({ fromWelcome = false } = {}) {
  if (!syncCoordinator?.transport || !vaultManager) return { ready: false };
  const remoteMeta = await syncCoordinator.transport.fetchVaultMeta().catch(() => null);
  if (!remoteMeta?.meta && vaultManager.lockState === 'uninitialized') {
    await vaultManager.autoProvision();
    if (storage?.setSyncCursor) {
      await storage.setSyncCursor('welcome_skipped', '1');
    }
    const seeded = seedStarterCatalogIfEmpty(domain);
    if (seeded !== domain) {
      domain = seeded;
      await persistDomain();
    }
    ui = {
      ...ui,
      welcomeSkipped: true,
      welcomeError: null,
      devicePairingSession: null,
      legacyAccountUnlockAvailable: false,
      backupStatus: { ok: true, message: 'Semua data sudah tersinkron.' }
    };
    await refreshSyncUiState();
    triggerHaptic('success');
    showStatusToast('Semua data sudah tersinkron.', 'success');
    render();
    await autoSync?.runSync({ reason: fromWelcome ? 'initial-login' : 'login', force: true });
    return { ready: true };
  }

  if (vaultManager.lockState === 'unlocked') {
    if (storage?.setSyncCursor) {
      await storage.setSyncCursor('welcome_skipped', '1');
    }
    ui = {
      ...ui,
      welcomeSkipped: true,
      welcomeError: null,
      devicePairingSession: null,
      legacyAccountUnlockAvailable: false,
      backupStatus: { ok: true, message: 'Semua data sudah tersinkron.' }
    };
    await refreshSyncUiState();
    triggerHaptic('success');
    showStatusToast('Semua data sudah tersinkron.', 'success');
    render();
    await autoSync?.runSync({ reason: fromWelcome ? 'initial-login' : 'login', force: true });
    checkIncomingPairingRequests().catch(() => {});
    return { ready: true };
  }

  if (ui.devicePairingSession) {
    return { ready: false, pairing: true };
  }
  if (pairingStartInFlight) {
    return pairingStartInFlight;
  }
  pairingStartInFlight = (async () => {
    try {
      if (vaultManager.lockState === 'uninitialized' && remoteMeta?.meta) {
        await vaultManager.importVaultMeta(remoteMeta.meta);
      }
      const session = await startDevicePairingSession({
        transport: syncCoordinator.transport,
        deviceLabel: detectStandaloneMode() ? 'iPhone' : 'Mac'
      });
      ui = {
        ...ui,
        devicePairingSession: session,
        legacyAccountUnlockAvailable: false,
        welcomeError: null,
        backupStatus: null
      };
      await refreshSyncUiState();
      startPairingPoll();
      render();
      return { ready: false, pairing: true };
    } finally {
      pairingStartInFlight = null;
    }
  })();
  return pairingStartInFlight;
}

async function runZeroFrictionGoogleLogin({ fromWelcome = false } = {}) {
  if (!googleAuth || ui.googleSigningIn) return;
  // Start signInWithGoogleAndSync synchronously BEFORE render() to preserve Safari/iOS user-gesture activation
  const signInPromise = googleAuth.signInWithGoogleAndSync({ forceConsent: false });
  ui = { ...ui, googleSigningIn: true, welcomeError: null };
  render();
  try {
    await signInPromise;
    await waitForForeground();
    ui = { ...ui, googleSigningIn: false, accountSwitchBlocked: false };
    await ensureVaultAndSyncAfterGoogleAuth({ fromWelcome });
  } catch (err) {
    const friendly = humanizeSyncError(err);
    await refreshSyncUiState();
    triggerHaptic('warning');
    ui = {
      ...ui,
      googleSigningIn: false,
      accountSwitchBlocked: err?.code === 'ACCOUNT_SWITCH_BLOCKED',
      welcomeError: fromWelcome ? friendly : ui.welcomeError,
      backupStatus: fromWelcome ? ui.backupStatus : { ok: false, message: friendly }
    };
    render();
  }
}

let firestoreTransport = null;

function detachFirestoreTransport() {
  if (firestoreTransport) {
    firestoreTransport.unsubscribeRemoteOps();
    firestoreTransport = null;
  }
}

async function flushFirestoreOutbox() {
  if (!firestoreTransport || !storage || vaultManager?.lockState !== 'unlocked') return;
  if (typeof storage.recoverableOutboxOps !== 'function') return;
  const pending = await storage.recoverableOutboxOps();
  if (pending.length === 0) return;
  try {
    const items = [];
    for (const op of pending) {
      const envelope = await vaultManager.encryptJSON(op, `ops/${op.opId}`);
      items.push({ opId: op.opId, batchSeq: op.batchSeq || 1, envelope });
    }
    await firestoreTransport.pushEncryptedOpsBatch(items);
    await storage.markOutboxOpsSynced(pending.map((o) => o.opId));
  } catch {
    // Non-blocking: pending ops stay safely queued in IndexedDB for next reconnect
  }
}

async function syncFirestoreLifecycle() {
  const cloud = googleAuth ? googleAuth.getState() : null;
  const uid = cloud?.identity?.sub || '';
  const boundSub = googleAuth ? googleAuth.getBoundAccountSub() : '';
  const isOnline = detectOnlineStatus();
  const fsClient = typeof globalThis !== 'undefined' ? globalThis.__urpFirestoreClient : null;

  if (!uid || !boundSub || uid !== boundSub || !isOnline || vaultManager?.lockState !== 'unlocked' || !fsClient) {
    detachFirestoreTransport();
    return;
  }
  if (!firestoreTransport) {
    firestoreTransport = new FirestoreRealtimeTransport({
      client: fsClient,
      getAuthenticatedUid: () => {
        const cur = googleAuth?.getState()?.identity?.sub || '';
        const bound = googleAuth?.getBoundAccountSub() || '';
        return cur && bound && cur === bound ? cur : null;
      },
      deviceId: domain?.deviceId || 'web-device',
      platform: detectStandaloneMode() ? 'ios-pwa' : 'web'
    });
    try {
      await firestoreTransport.enrollDevice({ label: detectStandaloneMode() ? 'iPhone PWA' : 'uRP Web' });
      firestoreTransport.subscribeRemoteOps(
        async (doc) => {
          try {
            if (doc?.envelope && vaultManager?.lockState === 'unlocked' && typeof storage.applyRemoteSyncOp === 'function') {
              const decodedOp = await vaultManager.decryptJSON(doc.envelope, `ops/${doc.opId}`);
              await storage.applyRemoteSyncOp(decodedOp);
              domain = await storage.loadState();
              lastPersistedDomain = JSON.parse(JSON.stringify(domain));
            }
          } catch {
            // Keep local state intact if an inbound op fails decryption/apply
          }
          await refreshSyncUiState();
          render();
        },
        async (err) => {
          ui = { ...ui, backupStatus: { ok: false, message: err.message } };
          await refreshSyncUiState();
          render();
        }
      );
      await flushFirestoreOutbox();
    } catch {
      // Keep local-first operation unblocked if cloud enrollment/subscription fails
    }
  }
}

async function refreshSyncUiState() {
  if (!storage) return;
  const outbox = typeof storage.recoverableOutboxOps === 'function'
    ? await storage.recoverableOutboxOps()
    : [];
  const conflicts = typeof storage.listConflicts === 'function'
    ? await storage.listConflicts(true)
    : [];
  await syncFirestoreLifecycle();
  const cloud = googleAuth ? googleAuth.getState() : ui.cloudSync;
  const isOnline = detectOnlineStatus();
  let devices = ui.syncDevices || [];
  if (firestoreTransport) {
    try {
      devices = await firestoreTransport.listDevices();
    } catch {
      // Keep last known device list when offline/paused
    }
  } else if (domain?.deviceId) {
    devices = [{ deviceId: domain.deviceId, platform: detectStandaloneMode() ? 'ios-pwa' : 'web', label: 'Perangkat Lokal', revoked: false }];
  }
  const syncStatusBadge = deriveSyncStatus({
    hasAuth: Boolean(cloud?.identity),
    isOnline,
    isSyncing: cloud?.status === 'syncing',
    unresolvedConflictCount: conflicts.length,
    lastError: cloud?.lastError || (ui.lastSyncOutcome === 'failed' ? 'sync_failed' : null),
    cloudPausedReason: firestoreTransport?.cloudPausedReason || null,
    pendingOutboxCount: outbox.length
  });
  const lastSyncAtISO = typeof storage.getSyncCursor === 'function'
    ? (await storage.getSyncCursor('last_sync_at')) || null
    : null;
  ui = {
    ...ui,
    cloudSync: cloud,
    lastSyncAtISO,
    vaultLockState: vaultManager ? vaultManager.lockState : ui.vaultLockState,
    syncStats: {
      pendingOutboxCount: outbox.length,
      unresolvedConflictCount: conflicts.length
    },
    syncConflicts: conflicts,
    syncStatusBadge,
    syncDevices: devices,
    currentDeviceId: domain?.deviceId || '',
    pwa: {
      ...ui.pwa,
      isStandalone: detectStandaloneMode(),
      isOnline
    }
  };
}

async function refreshReceipts({ includeDataUrls = null } = {}) {
  if (!storage) return;
  const wantFull = includeDataUrls !== null
    ? Boolean(includeDataUrls)
    : Boolean(ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'manage-receipts');
  if (!wantFull && typeof storage.listBlobSummaries === 'function') {
    receipts = await storage.listBlobSummaries();
  } else if (typeof storage.listBlobs === 'function') {
    receipts = await storage.listBlobs();
  }
}

async function persistDomain() {
  let enqueuedOpsCount = 0;
  if (storage && typeof storage.commitStateWithOutbox === 'function') {
    const diff = diffStatesToOutbox(lastPersistedDomain, domain, {
      allocBatchSeq: () => (typeof storage.allocateBatchSeqSync === 'function' ? storage.allocateBatchSeqSync() : 1)
    });
    enqueuedOpsCount = diff.outboxOps.length;
    domain = await storage.commitStateWithOutbox(diff.state, diff.outboxOps, diff.tombstones);
    lastPersistedDomain = JSON.parse(JSON.stringify(domain));
  } else if (storage) {
    domain = await storage.saveState(domain);
    lastPersistedDomain = JSON.parse(JSON.stringify(domain));
  }
  await refreshReceipts();
  await refreshSyncUiState();
  if (enqueuedOpsCount > 0 && autoSync) {
    autoSync.schedulePush({ reason: 'local-change' });
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('FILE_READ_FAILED'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('FILE_READ_FAILED'));
    reader.readAsText(file);
  });
}

async function triggerUndoDelete(txId) {
  const target = domain.transactions.find((t) => t.id === txId);
  if (!target) return;
  if (ui.undoToast?.timerId) clearTimeout(ui.undoToast.timerId);
  const snapshot = JSON.parse(JSON.stringify(target));
  domain = deleteTransaction(domain, txId);
  const timerId = setTimeout(() => {
    if (ui.undoToast?.tx?.id === snapshot.id) {
      ui = { ...ui, undoToast: null };
      render();
    }
  }, 5500);
  ui = {
    ...ui,
    manualModal: null,
    undoToast: { tx: snapshot, timerId }
  };
  await persistDomain();
  render();
}

async function runReceiptAiScan(previewObj, { overwriteAll = true } = {}) {
  if (!previewObj?.dataUrl || !ui.manualModal) return;
  const targetId = previewObj.id;
  ui = {
    ...ui,
    manualModal: {
      ...ui.manualModal,
      scanState: { status: 'scanning', receiptId: targetId }
    }
  };
  render();

  const res = await scanReceiptViaApi(domain, previewObj.dataUrl);
  // Guard against user closing modal or removing this receipt while scan was in flight
  if (!ui.manualModal || !Array.isArray(ui.manualModal.receiptIds) || !ui.manualModal.receiptIds.includes(targetId)) {
    return;
  }

  if (!res.ok) {
    ui = {
      ...ui,
      manualModal: {
        ...ui.manualModal,
        scanState: {
          status: 'fallback',
          receiptId: targetId,
          reason: res.reason,
          message: res.message
        }
      }
    };
    render();
    return;
  }

  const ext = res.extracted;
  let nextDraft = { ...ui.manualModal };
  if (ext.type && ext.type !== nextDraft.type) {
    nextDraft = switchManualDraftType(domain, nextDraft, ext.type);
  }
  const hasUserAmount = String(nextDraft.expr || '0') !== '0' && String(nextDraft.expr || '').trim() !== '';
  if ((overwriteAll || !hasUserAmount) && ext.amount > 0) {
    nextDraft.expr = String(ext.amount);
  }
  if (ext.categoryId && nextDraft.type !== 'transfer') {
    nextDraft.categoryId = ext.categoryId;
    if (nextDraft.type === 'income') nextDraft.lastIncomeCategoryId = ext.categoryId;
    else nextDraft.lastSpendingCategoryId = ext.categoryId;
  }
  if (ext.accountId) nextDraft.accountId = ext.accountId;
  if (ext.toAccountId && nextDraft.type === 'transfer') nextDraft.toAccountId = ext.toAccountId;
  if ((overwriteAll || !String(nextDraft.note || '').trim()) && ext.note) {
    nextDraft.note = ext.note;
  }
  if (ext.date) nextDraft.date = ext.date;
  if (ext.time) nextDraft.time = ext.time;

  nextDraft.ocrNotice = false;
  nextDraft.dirtyByUser = true;
  nextDraft.error = '';
  nextDraft.scanState = {
    status: 'done',
    receiptId: targetId,
    model: res.model,
    note: ext.note,
    categoryName: ext.categoryName,
    accountName: ext.accountName
  };

  ui = { ...ui, manualModal: nextDraft };
  triggerHaptic('light');
  render();
}

async function attachFilesToManual(files, { fromQuickCapture = false } = {}) {
  const fileList = Array.from(files || []);
  if (fileList.length === 0) return;

  if (ui.manualModal) {
    ui = {
      ...ui,
      manualModal: {
        ...ui.manualModal,
        receiptLoadingCount: (ui.manualModal.receiptLoadingCount || 0) + fileList.length
      }
    };
    render();
  }

  const newIds = [];
  const newPreviews = [];
  const attachmentSyncEnabled = googleAuth
    ? googleAuth.getState().attachmentSyncEnabled
    : (storage && typeof storage.getSyncCursor === 'function'
        ? (await storage.getSyncCursor('google_attachment_sync_enabled')) === '1'
        : false);
  for (const file of fileList) {
    const id = createId('rcpt');
    const optimized = await optimizeReceiptImageFile(file);
    const nowISO = new Date().toISOString();
    const blobMeta = {
      type: optimized.type || file.type || 'image/png',
      name: file.name || `${id}.png`,
      sizeBytes: optimized.sizeBytes || file.size || 0,
      dataUrl: optimized.dataUrl,
      createdAt: nowISO
    };
    if (storage) {
      await storage.saveBlob(id, blobMeta);
      if (typeof storage.upsertReceiptSyncState === 'function') {
        const sha = await sha256Hex(optimized.dataUrl);
        await storage.upsertReceiptSyncState({
          receiptId: id,
          sha256: sha,
          remotePath: null,
          sizeBytes: blobMeta.sizeBytes,
          origin: 'local_new',
          optInUpload: attachmentSyncEnabled,
          uploadStatus: attachmentSyncEnabled ? 'pending' : 'local_only',
          retryCount: 0,
          lastError: null,
          updatedAt: nowISO
        });
      }
    }
    newIds.push(id);
    newPreviews.push({ id, ...blobMeta });
  }
  await refreshReceipts();

  const primaryPreview = newPreviews[0] || null;
  const shouldAutoScan = Boolean(
    primaryPreview && (
      fromQuickCapture ||
      !ui.manualModal ||
      String(ui.manualModal.expr || '0') === '0'
    )
  );

  if (ui.manualModal) {
    ui = {
      ...ui,
      manualModal: {
        ...ui.manualModal,
        receiptIds: [...ui.manualModal.receiptIds, ...newIds],
        receiptPreviews: [...ui.manualModal.receiptPreviews, ...newPreviews],
        receiptLoadingCount: Math.max(0, (ui.manualModal.receiptLoadingCount || 0) - fileList.length),
        ocrNotice: false,
        scanState: shouldAutoScan
          ? { status: 'scanning', receiptId: primaryPreview.id }
          : ui.manualModal.scanState
      }
    };
  } else {
    const captureDate = ui.pendingCaptureDate || undefined;
    ui = {
      ...ui,
      pendingCaptureDate: null,
      daySheetISO: null,
      manualModal: createManualDraft(domain, {
        date: captureDate,
        receiptIds: newIds,
        receiptPreviews: newPreviews,
        ocrNotice: false,
        scanState: shouldAutoScan
          ? { status: 'scanning', receiptId: primaryPreview.id }
          : null
      })
    };
  }
  render();

  if (shouldAutoScan && primaryPreview) {
    runReceiptAiScan(primaryPreview, { overwriteAll: fromQuickCapture });
  }
}

async function openEditTransaction(txId) {
  const tx = domain.transactions.find((t) => t.id === txId);
  if (!tx) return;
  const previews = [];
  if (storage && Array.isArray(tx.receiptIds)) {
    for (const rid of tx.receiptIds) {
      const blob = await storage.getBlob(rid);
      if (blob) previews.push({ id: rid, ...blob });
    }
  }
  ui = {
    ...ui,
    daySheetISO: null,
    manualModal: createManualDraft(domain, { tx, receiptPreviews: previews })
  };
  render();
}

function renderNavItems(tabs, btnClass) {
  return tabs.map((tab) => `
    <button class="${btnClass} ${ui.activeTab === tab.id ? 'is-active' : ''}" type="button" data-tab-btn="${tab.id}" aria-current="${ui.activeTab === tab.id ? 'page' : 'false'}">
      ${icon(tab.icon, { size: 21 })}
      <span>${tab.label}</span>
    </button>
  `).join('');
}

function bindTransactionsEvents(root) {
  root.querySelectorAll('[data-tx-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...setTxViewMode(ui, btn.dataset.txMode), monthPickerOpen: false, daySheetISO: null };
      render();
    });
  });

  root.querySelector('[data-action="prev-month"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    ui = { ...shiftMonth(ui, -1), monthPickerOpen: false, daySheetISO: null, selectedCalDate: null };
    render();
    pulseElement(root.querySelector('.calendar-grid'), 'is-month-switching', 160);
  });

  root.querySelector('[data-action="next-month"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    ui = { ...shiftMonth(ui, 1), monthPickerOpen: false, daySheetISO: null, selectedCalDate: null };
    render();
    pulseElement(root.querySelector('.calendar-grid'), 'is-month-switching', 160);
  });

  root.querySelector('[data-action="open-month-picker"]')?.addEventListener('click', () => {
    ui = { ...ui, monthPickerOpen: !ui.monthPickerOpen, daySheetISO: null };
    render();
  });

  root.querySelectorAll('[data-action="close-month-picker"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target !== el) return;
      ui = { ...ui, monthPickerOpen: false };
      render();
    });
  });

  root.querySelector('[data-action="mp-prev-year"]')?.addEventListener('click', () => {
    ui = { ...ui, year: ui.year - 1 };
    render();
  });

  root.querySelector('[data-action="mp-next-year"]')?.addEventListener('click', () => {
    ui = { ...ui, year: ui.year + 1 };
    render();
  });

  root.querySelectorAll('[data-mp-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...setMonthYear(ui, ui.year, Number(btn.dataset.mpMonth)), selectedCalDate: null };
      render();
    });
  });

  root.querySelectorAll('[data-cal-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('selection');
      runSharedElementExpand(
        btn,
        () => {
          ui = { ...ui, daySheetISO: btn.dataset.calDay, selectedCalDate: btn.dataset.calDay, monthPickerOpen: false };
          render();
        },
        '.day-sheet',
        { originKey: 'cal-day', durationMs: 480 }
      );
    });
  });

  root.querySelectorAll('[data-action="close-day-sheet"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('sheet-backdrop') && e.target !== el) return;
      const sheetEl = root.querySelector('.day-sheet');
      const finalize = () => {
        ui = { ...ui, daySheetISO: null };
        render();
      };
      if (!sheetEl || prefersReducedMotion()) {
        finalize();
        return;
      }
      runSharedElementCollapse(sheetEl, finalize, { originKey: 'cal-day', durationMs: 400 });
    });
  });

  root.querySelector('[data-action="add-on-day"]')?.addEventListener('click', (e) => {
    const date = e.currentTarget.dataset.date;
    ui = { ...ui, daySheetISO: null, manualModal: createManualDraft(domain, { date }) };
    render();
  });

  root.querySelector('[data-action="gallery-on-day"]')?.addEventListener('click', (e) => {
    ui = { ...ui, pendingCaptureDate: e.currentTarget.dataset.date || null };
    root.querySelector('#urp-gallery-input')?.click();
  });

  root.querySelector('[data-action="camera-on-day"]')?.addEventListener('click', (e) => {
    ui = { ...ui, pendingCaptureDate: e.currentTarget.dataset.date || null };
    root.querySelector('#urp-camera-input')?.click();
  });
}

function closeManualModalAnimated(root) {
  const modalEl = root?.querySelector?.('.manual-modal');
  const backdropEl = root?.querySelector?.('.modal-backdrop');
  if (!modalEl || prefersReducedMotion()) {
    ui = { ...ui, manualModal: null };
    render();
    return;
  }
  if (modalEl.dataset.closing === '1') return;
  modalEl.dataset.closing = '1';
  modalEl.classList.remove('is-entering');
  backdropEl?.classList.remove('is-entering');
  void modalEl.offsetWidth;
  modalEl.classList.add('is-closing');
  backdropEl?.classList.add('is-closing');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    ui = { ...ui, manualModal: null };
    render();
  };
  modalEl.addEventListener('animationend', finish, { once: true });
  setTimeout(finish, 310);
}

function requestCloseManualModal(root, { force = false } = {}) {
  if (!ui.manualModal) return false;
  if (!force && isManualDraftDirty(ui.manualModal) && !ui.manualModal.confirmDiscard) {
    triggerHaptic('warning');
    ui = {
      ...ui,
      manualModal: { ...ui.manualModal, confirmDiscard: true }
    };
    render();
    return true;
  }
  closeManualModalAnimated(root);
  return true;
}

function bindManualFieldsSectionEvents(root, scope = root) {
  scope.querySelectorAll('[data-manual-field]').forEach((input) => {
    const eventName = input.tagName === 'SELECT' ? 'change' : 'input';
    input.addEventListener(eventName, () => {
      const field = input.dataset.manualField;
      const val = input.value;
      const nextModal = {
        ...ui.manualModal,
        [field]: val,
        dirtyByUser: true,
        confirmDiscard: false,
        error: ''
      };
      if (field === 'categoryId') {
        if (nextModal.type === 'spending') nextModal.lastSpendingCategoryId = val;
        if (nextModal.type === 'income') nextModal.lastIncomeCategoryId = val;
      }
      ui = { ...ui, manualModal: nextModal };
      if (field === 'categoryId' || field === 'date') {
        const budgetHost = root.querySelector('[data-manual-budget-host]');
        if (budgetHost) {
          budgetHost.innerHTML = renderManualBudgetBannerSection(domain, nextModal);
        } else {
          render();
        }
      }
    });
  });

  scope.querySelector('[data-action="toggle-manual-recurring"]')?.addEventListener('click', () => {
    if (!ui.manualModal) return;
    ui = { ...ui, manualModal: { ...ui.manualModal, recurring: !ui.manualModal.recurring } };
    render();
  });

  scope.querySelector('[data-action="toggle-note-templates"]')?.addEventListener('click', () => {
    if (!ui.manualModal) return;
    ui = { ...ui, manualModal: { ...ui.manualModal, showTemplates: !ui.manualModal.showTemplates } };
    render();
  });

  scope.querySelectorAll('[data-pick-template]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!ui.manualModal) return;
      ui = {
        ...ui,
        manualModal: { ...ui.manualModal, note: btn.dataset.pickTemplate, showTemplates: false }
      };
      render();
    });
  });

  scope.querySelector('[data-action="save-note-template"]')?.addEventListener('click', async () => {
    const label = String(ui.manualModal?.note || '').trim();
    if (!label) return;
    const prev = Array.isArray(domain.settings?.noteTemplates) ? domain.settings.noteTemplates : [];
    if (!prev.includes(label)) {
      domain = {
        ...domain,
        settings: { ...domain.settings, noteTemplates: [...prev, label] }
      };
      await persistDomain();
    }
    ui = { ...ui, manualModal: { ...ui.manualModal, showTemplates: false } };
    render();
  });

  scope.querySelector('[data-action="attach-receipt-file"]')?.addEventListener('click', () => {
    root.querySelector('#urp-modal-receipt-input')?.click();
  });

  scope.querySelectorAll('[data-remove-receipt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = btn.dataset.removeReceipt;
      ui = {
        ...ui,
        manualModal: {
          ...ui.manualModal,
          receiptIds: ui.manualModal.receiptIds.filter((id) => id !== rid),
          receiptPreviews: ui.manualModal.receiptPreviews.filter((p) => p.id !== rid)
        }
      };
      render();
    });
  });
}

function bindManualModalEvents(root) {
  root.querySelectorAll('[data-action="close-manual"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('modal-backdrop') && e.target !== el) return;
      requestCloseManualModal(root);
    });
  });

  root.querySelector('[data-action="keep-editing-manual"]')?.addEventListener('click', () => {
    if (!ui.manualModal) return;
    triggerHaptic('light');
    ui = { ...ui, manualModal: { ...ui.manualModal, confirmDiscard: false } };
    render();
  });

  root.querySelector('[data-action="force-close-manual"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    requestCloseManualModal(root, { force: true });
  });

  const modeTypeIndex = { spending: 0, income: 1, transfer: 2 };
  root.querySelectorAll('[data-manual-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('selection');
      const nextType = btn.dataset.manualType;
      if (!ui.manualModal || ui.manualModal.type === nextType) return;
      const prevIdx = modeTypeIndex[ui.manualModal.type] ?? 0;
      const nextIdx = modeTypeIndex[nextType] ?? 0;
      const switchDir = nextIdx >= prevIdx ? 'next' : 'prev';

      ui = {
        ...ui,
        manualModal: switchManualDraftType(domain, ui.manualModal, nextType)
      };

      const modePills = root.querySelector('.mode-pills');
      const amountHost = root.querySelector('[data-manual-amount-host]');
      const fieldsHost = root.querySelector('[data-manual-fields-host]');
      const budgetHost = root.querySelector('[data-manual-budget-host]');

      if (modePills && amountHost && fieldsHost && budgetHost) {
        modePills.style.setProperty('--mode-index', String(nextIdx));
        modePills.querySelectorAll('[data-manual-type]').forEach((pill) => {
          const isActive = pill.dataset.manualType === nextType;
          pill.classList.toggle('is-active', isActive);
          pill.setAttribute('aria-selected', String(isActive));
        });

        amountHost.innerHTML = renderAmountDisplaySection(domain, ui.manualModal);
        fieldsHost.innerHTML = renderManualFieldsSection(domain, ui.manualModal);
        budgetHost.innerHTML = renderManualBudgetBannerSection(domain, ui.manualModal);

        if (!prefersReducedMotion()) {
          const nextFieldsEl = fieldsHost.querySelector('.manual-fields');
          if (nextFieldsEl) nextFieldsEl.dataset.switchDir = switchDir;
          const nextAmountPreview = amountHost.querySelector('.amount-preview-lg');
          if (nextAmountPreview) pulseElement(nextAmountPreview, 'is-type-fade', 210);
        }

        bindManualFieldsSectionEvents(root, fieldsHost);
      } else {
        render();
      }

      setTimeout(() => {
        if (ui.manualModal?.typeSwitchAnim) {
          ui = { ...ui, manualModal: { ...ui.manualModal, typeSwitchAnim: false } };
        }
        root.querySelector('.manual-fields')?.classList.remove('is-type-switching');
      }, 240);
    });
  });

  bindManualFieldsSectionEvents(root, root.querySelector('[data-manual-fields-host]') || root);

  const amountHostEl = root.querySelector('[data-manual-amount-host]');
  amountHostEl?.addEventListener('click', (e) => {
    const clearBtn = e.target.closest?.('[data-calc-key="CLEAR"]');
    if (!clearBtn || !ui.manualModal) return;
    triggerHaptic('light');
    const hadError = Boolean(ui.manualModal.error || ui.manualModal.confirmDiscard);
    ui = {
      ...ui,
      manualModal: {
        ...ui.manualModal,
        expr: pressCalculatorKey(ui.manualModal.expr, 'CLEAR'),
        dirtyByUser: false,
        confirmDiscard: false,
        error: ''
      }
    };
    if (hadError) {
      render();
    } else {
      amountHostEl.innerHTML = renderAmountDisplaySection(domain, ui.manualModal);
      pulseElement(amountHostEl.querySelector('.amount-num'), 'is-digit-fade', 150);
    }
  });

  root.querySelector('#urp-modal-receipt-input')?.addEventListener('change', (e) => {
    attachFilesToManual(e.target.files, { fromQuickCapture: false });
    e.target.value = '';
  });

  root.querySelector('[data-action="rescan-receipt"]')?.addEventListener('click', () => {
    const targetPreview = ui.manualModal?.receiptPreviews?.[0];
    if (targetPreview) {
      runReceiptAiScan(targetPreview, { overwriteAll: true });
    }
  });

  root.querySelectorAll('[data-preview-receipt-url]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = el.dataset.previewReceiptUrl;
      if (!url || !ui.manualModal) return;
      ui = { ...ui, manualModal: { ...ui.manualModal, previewReceiptUrl: url } };
      render();
    });
  });

  root.querySelectorAll('[data-action="close-receipt-preview"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target === el || el.tagName === 'BUTTON') {
        e.stopPropagation();
        if (!ui.manualModal) return;
        ui = { ...ui, manualModal: { ...ui.manualModal, previewReceiptUrl: '' } };
        render();
      }
    });
  });

  root.querySelector('[data-action="delete-editing-tx"]')?.addEventListener('click', async () => {
    if (!ui.manualModal?.editingId) return;
    triggerHaptic('warning');
    await triggerUndoDelete(ui.manualModal.editingId);
  });

  root.querySelectorAll('.calc-keypad-dock [data-calc-key]').forEach((btn) => {
    btn.addEventListener('pointerdown', () => btn.classList.add('is-key-pressed'));
    btn.addEventListener('pointerup', () => btn.classList.remove('is-key-pressed'));
    btn.addEventListener('pointerleave', () => btn.classList.remove('is-key-pressed'));
    btn.addEventListener('pointercancel', () => btn.classList.remove('is-key-pressed'));
    btn.addEventListener('click', async () => {
      const key = btn.dataset.calcKey;
      if ((key === '×' || key === '*') && domain.settings?.calcEnableMultiply === false) return;
      if ((key === '÷' || key === '/') && domain.settings?.calcEnableDivide === false) return;
      if (key === 'SUBMIT') {
        try {
          const result = submitManualDraft(domain, ui.manualModal);
          // If Vault already auto-unlocked via device CryptoKey but Drive RAM token cleared on cold reopen,
          // recover Drive session seamlessly once inside this Save tap gesture (zero extra Settings visit).
          if (
            !saveGestureDriveRecoveryTried &&
            googleAuth &&
            vaultManager?.lockState === 'unlocked' &&
            detectOnlineStatus() &&
            googleAuth.getState().syncEnabled &&
            googleAuth.getState().drivePreviouslyGranted &&
            !googleAuth.isDriveTokenValid()
          ) {
            saveGestureDriveRecoveryTried = true;
            googleAuth.authorizeDriveAppData({ forceConsent: false })
              .then(async () => {
                await refreshSyncUiState();
                autoSync?.schedulePush({ reason: 'save-recovered', immediate: true });
              })
              .catch(() => {});
          }
          domain = result.state;
          ui = {
            ...ui,
            manualModal: null,
            recentTxId: result.transaction?.id || null
          };
          triggerHaptic('success');
          await persistDomain();
          render();
          setTimeout(() => {
            if (ui.recentTxId === result.transaction?.id) {
              ui = { ...ui, recentTxId: null };
            }
          }, 800);
        } catch (err) {
          triggerHaptic('warning');
          ui = {
            ...ui,
            manualModal: { ...ui.manualModal, error: err.message.replace(/^VALIDATION:\s*/, '') }
          };
          render();
        }
        return;
      }

      triggerHaptic('light');
      pulseElement(btn, 'is-key-pressed', 150);
      let expr = ui.manualModal.expr;
      const hadError = Boolean(ui.manualModal.error || ui.manualModal.confirmDiscard);
      expr = pressCalculatorKey(expr, key);
      ui = {
        ...ui,
        manualModal: {
          ...ui.manualModal,
          expr,
          dirtyByUser: expr !== '0',
          confirmDiscard: false,
          error: ''
        }
      };
      const displayEl = !hadError ? root.querySelector('.amount-display-flat') : null;
      if (displayEl) {
        displayEl.outerHTML = renderAmountDisplaySection(domain, ui.manualModal);
        pulseElement(root.querySelector('.amount-num'), 'is-digit-fade', 150);
      } else {
        render();
      }
    });
  });
}

function bindHomePagerEvents(root) {
  const viewport = root.querySelector('[data-home-pager]');
  const track = root.querySelector('[data-home-pager-track]');
  const pane0 = root.querySelector('[data-home-fold-pane="0"]');
  const pane1 = root.querySelector('[data-home-fold-pane="1"]');
  const gateDown = root.querySelector('[data-home-gate="down"]');
  const gateUp = root.querySelector('[data-home-gate="up"]');
  if (!viewport || !track || !pane0 || !pane1) return;

  const isMobilePager = () => typeof window !== 'undefined' && window.innerWidth < 768;
  const PULL_DISTANCE_PX = 148;
  const PULL_MIN_MS = 260;
  const WHEEL_UNLOCK_DELTA = 540;
  const WHEEL_MIN_MS = 240;
  const COOLDOWN_MS = 560;

  let activePage = ui.homeFoldPage === 1 ? 1 : 0;
  let lockCooldownUntil = 0;

  const updateGateUi = (gateEl, progress, defaultLabel, readyLabel) => {
    if (!gateEl) return;
    const p = Math.max(0, Math.min(1, progress));
    gateEl.style.setProperty('--gate-progress', p.toFixed(3));
    gateEl.classList.toggle('is-pulling', p > 0.04);
    gateEl.classList.toggle('is-ready', p >= 1);
    const lbl = gateEl.querySelector('[data-home-gate-label]');
    if (lbl) lbl.textContent = p >= 1 ? readyLabel : defaultLabel;
  };

  const resetGates = () => {
    track.classList.remove('is-dragging');
    track.style.setProperty('--home-pull-offset', '0px');
    updateGateUi(gateDown, 0, 'Tarik tahan untuk Home 2', 'Lepaskan untuk buka Home 2');
    updateGateUi(gateUp, 0, 'Tarik tahan ke Home 1', 'Lepaskan untuk kembali ke Home 1');
  };

  const commitPage = (nextPage) => {
    const target = nextPage === 1 ? 1 : 0;
    const changed = target !== activePage;
    activePage = target;
    ui = { ...ui, homeFoldPage: target };
    viewport.dataset.homeFoldPage = String(target);
    if (typeof document !== 'undefined') document.documentElement.dataset.homeFold = String(target);
    track.classList.remove('is-dragging');
    track.style.setProperty('--home-pull-offset', '0px');
    track.classList.toggle('is-page-1', target === 1);
    if (changed) {
      lockCooldownUntil = performance.now() + COOLDOWN_MS;
      triggerHaptic('medium');
      if (target === 1) pane1.scrollTop = 0;
      else pane0.scrollTop = 0;
    }
    updateGateUi(gateDown, 0, 'Tarik tahan untuk Home 2', 'Lepaskan untuk buka Home 2');
    updateGateUi(gateUp, 0, 'Tarik tahan ke Home 1', 'Lepaskan untuk kembali ke Home 1');
  };

  // Accessible tap fallback on the gate pills
  viewport.querySelectorAll('[data-home-fold-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isMobilePager()) return;
      commitPage(Number(btn.dataset.homeFoldTarget));
    });
  });

  // Touch drag with deliberate long-pull + hold resistance
  let touchActive = false;
  let gating = false;
  let startY = 0;
  let startTime = 0;
  let lastProgress = 0;
  let wasReady = false;

  viewport.addEventListener('touchstart', (e) => {
    if (!isMobilePager() || e.touches.length !== 1) return;
    if (performance.now() < lockCooldownUntil) return;
    if (e.target.closest('.urp-wallet-stage, .urp-reorder-grid.is-reordering, input, select, textarea')) return;
    touchActive = true;
    gating = false;
    wasReady = false;
    lastProgress = 0;
    startY = e.touches[0].clientY;
    startTime = performance.now();
  }, { passive: true });

  viewport.addEventListener('touchmove', (e) => {
    if (!touchActive || !isMobilePager() || e.touches.length !== 1) return;
    const currY = e.touches[0].clientY;
    const rawUp = startY - currY;   // > 0 when dragging finger up (scroll down)
    const rawDown = currY - startY; // > 0 when dragging finger down (scroll up)

    if (activePage === 0) {
      const atBottom = pane0.scrollTop + pane0.clientHeight >= pane0.scrollHeight - 2;
      if (!gating && atBottom && rawUp > 10) {
        gating = true;
        startY = currY;
        startTime = performance.now();
        track.classList.add('is-dragging');
        return;
      }
      if (gating) {
        const pulled = Math.max(0, startY - currY);
        if (pulled <= 0) {
          resetGates();
          return;
        }
        if (e.cancelable) e.preventDefault();
        const elapsed = Math.max(0, performance.now() - startTime);
        const progress = Math.min(1, Math.min(pulled / PULL_DISTANCE_PX, elapsed / PULL_MIN_MS));
        lastProgress = progress;
        const dampedPx = Math.min(84, Math.pow(pulled, 0.78) * 1.4);
        track.style.setProperty('--home-pull-offset', `${-Math.round(dampedPx)}px`);
        updateGateUi(gateDown, progress, 'Tarik tahan untuk Home 2', 'Lepaskan untuk buka Home 2');
        if (progress >= 1 && !wasReady) {
          wasReady = true;
          triggerHaptic('light');
        } else if (progress < 1) {
          wasReady = false;
        }
      }
    } else if (activePage === 1) {
      const atTop = pane1.scrollTop <= 2;
      if (!gating && atTop && rawDown > 10) {
        gating = true;
        startY = currY;
        startTime = performance.now();
        track.classList.add('is-dragging');
        return;
      }
      if (gating) {
        const pulled = Math.max(0, currY - startY);
        if (pulled <= 0) {
          resetGates();
          return;
        }
        if (e.cancelable) e.preventDefault();
        const elapsed = Math.max(0, performance.now() - startTime);
        const progress = Math.min(1, Math.min(pulled / PULL_DISTANCE_PX, elapsed / PULL_MIN_MS));
        lastProgress = progress;
        const dampedPx = Math.min(84, Math.pow(pulled, 0.78) * 1.4);
        track.style.setProperty('--home-pull-offset', `${Math.round(dampedPx)}px`);
        updateGateUi(gateUp, progress, 'Tarik tahan ke Home 1', 'Lepaskan untuk kembali ke Home 1');
        if (progress >= 1 && !wasReady) {
          wasReady = true;
          triggerHaptic('light');
        } else if (progress < 1) {
          wasReady = false;
        }
      }
    }
  }, { passive: false });

  const endTouch = () => {
    if (!touchActive) return;
    touchActive = false;
    if (gating && lastProgress >= 1) {
      gating = false;
      commitPage(activePage === 0 ? 1 : 0);
      return;
    }
    gating = false;
    lastProgress = 0;
    wasReady = false;
    resetGates();
  };

  viewport.addEventListener('touchend', endTouch, { passive: true });
  viewport.addEventListener('touchcancel', endTouch, { passive: true });

  // Trackpad / wheel deliberate pull gate with decay & inertia guard
  let wheelAccum = 0;
  let wheelStartTs = 0;
  let wheelDecayTimer = null;
  const clearWheel = () => {
    wheelAccum = 0;
    wheelStartTs = 0;
    if (wheelDecayTimer) {
      clearTimeout(wheelDecayTimer);
      wheelDecayTimer = null;
    }
    if (!touchActive) resetGates();
  };

  viewport.addEventListener('wheel', (e) => {
    if (!isMobilePager()) return;
    const dy = Number(e.deltaY) || 0;
    if (Math.abs(dy) < 1) return;
    const now = performance.now();
    if (now < lockCooldownUntil) {
      if (e.cancelable) e.preventDefault();
      return;
    }

    if (activePage === 0 && dy > 0) {
      const atBottom = pane0.scrollTop + pane0.clientHeight >= pane0.scrollHeight - 2;
      if (!atBottom) return;
      if (e.cancelable) e.preventDefault();
      if (!wheelStartTs) wheelStartTs = now;
      wheelAccum = Math.min(WHEEL_UNLOCK_DELTA + 120, wheelAccum + dy);
      const elapsed = now - wheelStartTs;
      const progress = Math.min(1, Math.min(wheelAccum / WHEEL_UNLOCK_DELTA, elapsed / WHEEL_MIN_MS));
      const dampedPx = Math.min(68, (wheelAccum / WHEEL_UNLOCK_DELTA) * 62);
      track.classList.add('is-dragging');
      track.style.setProperty('--home-pull-offset', `${-Math.round(dampedPx)}px`);
      updateGateUi(gateDown, progress, 'Tarik tahan untuk Home 2', 'Lepaskan untuk buka Home 2');
      if (wheelDecayTimer) clearTimeout(wheelDecayTimer);
      if (progress >= 1) {
        clearWheel();
        commitPage(1);
      } else {
        wheelDecayTimer = setTimeout(clearWheel, 240);
      }
    } else if (activePage === 1 && dy < 0) {
      const atTop = pane1.scrollTop <= 2;
      if (!atTop) return;
      if (e.cancelable) e.preventDefault();
      if (!wheelStartTs) wheelStartTs = now;
      wheelAccum = Math.min(WHEEL_UNLOCK_DELTA + 120, wheelAccum + Math.abs(dy));
      const elapsed = now - wheelStartTs;
      const progress = Math.min(1, Math.min(wheelAccum / WHEEL_UNLOCK_DELTA, elapsed / WHEEL_MIN_MS));
      const dampedPx = Math.min(68, (wheelAccum / WHEEL_UNLOCK_DELTA) * 62);
      track.classList.add('is-dragging');
      track.style.setProperty('--home-pull-offset', `${Math.round(dampedPx)}px`);
      updateGateUi(gateUp, progress, 'Tarik tahan ke Home 1', 'Lepaskan untuk kembali ke Home 1');
      if (wheelDecayTimer) clearTimeout(wheelDecayTimer);
      if (progress >= 1) {
        clearWheel();
        commitPage(0);
      } else {
        wheelDecayTimer = setTimeout(clearWheel, 240);
      }
    } else if (wheelAccum > 0) {
      clearWheel();
    }
  }, { passive: false });
}

function bindSearchResultListeners(container, onReset) {
  if (!container) return;
  container.querySelectorAll('[data-edit-tx]').forEach((btn) => {
    btn.addEventListener('click', () => openEditTransaction(btn.dataset.editTx));
  });
  container.querySelector('[data-action="search-reset"]')?.addEventListener('click', () => {
    onReset?.();
  });
}

function syncSearchUiInPlace(root, { animateResults = false } = {}) {
  const sUi = ui.search;
  const activeCount = getActiveSearchFilterCount(sUi);
  const hasQuery = String(sUi.query || '').trim().length > 0;
  const isOpen = Boolean(sUi.showFilters);

  const searchInput = root.querySelector('#urp-search-input');
  if (searchInput && searchInput.value !== sUi.query) {
    searchInput.value = sUi.query;
  }

  const clearBtn = root.querySelector('[data-action="search-clear"]');
  if (clearBtn) {
    clearBtn.classList.toggle('is-visible', hasQuery);
    if (hasQuery) {
      clearBtn.removeAttribute('tabindex');
      clearBtn.removeAttribute('aria-hidden');
    } else {
      clearBtn.setAttribute('tabindex', '-1');
      clearBtn.setAttribute('aria-hidden', 'true');
    }
  }

  const filterBtn = root.querySelector('[data-action="toggle-search-filters"]');
  if (filterBtn) {
    filterBtn.classList.toggle('is-active', isOpen || activeCount > 0);
    filterBtn.setAttribute('aria-expanded', String(isOpen));
    const badgeEl = filterBtn.querySelector('.search-filter-count');
    if (badgeEl) {
      badgeEl.textContent = activeCount > 0 ? String(activeCount) : '';
      badgeEl.classList.toggle('is-visible', activeCount > 0);
    }
  }

  const drawer = root.querySelector('#urp-search-drawer');
  if (drawer) {
    drawer.classList.toggle('is-open', isOpen);
    if (isOpen) drawer.removeAttribute('aria-hidden');
    else drawer.setAttribute('aria-hidden', 'true');
    const labels = renderSearchDrawerFilterLabels(domain, sUi);
    const labelMap = {
      accountId: labels.accName,
      categoryId: labels.catName,
      startDate: labels.startLabel,
      endDate: labels.endLabel
    };
    drawer.querySelectorAll('[data-search-filter]').forEach((ctrl) => {
      if (isOpen) ctrl.removeAttribute('tabindex');
      else ctrl.setAttribute('tabindex', '-1');
      const key = ctrl.dataset.searchFilter;
      const val = sUi[key] || '';
      if (ctrl.value !== val) ctrl.value = val;
      const rowEl = ctrl.closest('.search-uimenu-row, .sf-pill');
      rowEl?.classList.toggle('is-filled', Boolean(val));
      const textEl = rowEl?.querySelector(`[data-sf-text="${key}"]`);
      if (textEl && labelMap[key]) textEl.textContent = val ? labelMap[key] : '';
    });
  }

  root.querySelectorAll('[data-search-type]').forEach((btn) => {
    const active = sUi.type === btn.dataset.searchType;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const resultsEl = root.querySelector('#urp-search-results');
  if (resultsEl) {
    resultsEl.innerHTML = renderSearchResultsSection(domain, sUi, { hideBalances: ui.hideBalances });
    if (animateResults && typeof resultsEl.animate === 'function') {
      resultsEl.animate(
        [{ opacity: 0.55, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      );
    }
    bindSearchResultListeners(resultsEl, () => {
      ui = { ...ui, search: { ...createSearchUiState(), query: ui.search.query, showFilters: ui.search.showFilters } };
      syncSearchUiInPlace(root, { animateResults: true });
    });
  }
}

function bindSearchEvents(root) {
  const handleReset = () => {
    ui = { ...ui, search: { ...createSearchUiState(), query: ui.search.query, showFilters: ui.search.showFilters } };
    syncSearchUiInPlace(root, { animateResults: true });
  };

  bindSearchResultListeners(root.querySelector('#urp-search-results'), handleReset);

  const searchInput = root.querySelector('#urp-search-input');
  searchInput?.addEventListener('input', () => {
    ui = { ...ui, search: { ...ui.search, query: searchInput.value } };
    syncSearchUiInPlace(root, { animateResults: false });
  });

  root.querySelector('[data-action="search-clear"]')?.addEventListener('click', () => {
    ui = { ...ui, search: { ...ui.search, query: '' } };
    syncSearchUiInPlace(root, { animateResults: true });
    root.querySelector('#urp-search-input')?.focus();
  });

  root.querySelectorAll('[data-search-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, search: { ...ui.search, type: btn.dataset.searchType } };
      syncSearchUiInPlace(root, { animateResults: true });
    });
  });

  root.querySelector('[data-action="toggle-search-filters"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    ui = { ...ui, search: { ...ui.search, showFilters: !ui.search.showFilters } };
    syncSearchUiInPlace(root, { animateResults: false });
  });

  root.addEventListener('click', (e) => {
    if (!ui.search?.showFilters) return;
    if (e.target.closest('#urp-search-drawer') || e.target.closest('[data-action="toggle-search-filters"]')) return;
    ui = { ...ui, search: { ...ui.search, showFilters: false } };
    syncSearchUiInPlace(root, { animateResults: false });
  });

  root.querySelectorAll('[data-search-filter]').forEach((el) => {
    el.addEventListener('change', () => {
      ui = { ...ui, search: { ...ui.search, [el.dataset.searchFilter]: el.value } };
      syncSearchUiInPlace(root, { animateResults: true });
    });
    if (el.type === 'date') {
      el.addEventListener('click', () => {
        try {
          if (typeof el.showPicker === 'function') el.showPicker();
        } catch {
          /* ignore if gesture-gated */
        }
      });
    }
  });

  root.querySelector('[data-action="search-reset"]')?.addEventListener('click', handleReset);
}

export function getRouteScrollKey(state) {
  if (!state) return 'home:transaksi::root';
  return `${state.activeNav || 'home'}:${state.activeTab || 'transaksi'}:${state.txViewMode || ''}:${state.activeSettingPage || 'root'}`;
}

function readCurrentMainScroll() {
  if (typeof document === 'undefined') return 0;
  const mainEl = document.querySelector('#app .urp-main');
  const mainTop = mainEl ? Number(mainEl.scrollTop) || 0 : 0;
  const winTop = typeof window !== 'undefined' ? Number(window.scrollY) || 0 : 0;
  return Math.max(mainTop, winTop);
}

function snapshotRouteState(state, scrollTopOverride = null) {
  return {
    activeNav: state.activeNav,
    activeTab: state.activeTab,
    txViewMode: state.txViewMode,
    activeSettingPage: state.activeSettingPage,
    selectedCalDate: state.selectedCalDate || null,
    calAgendaFilter: state.calAgendaFilter || 'all',
    analyticsTab: state.analyticsTab || 'timeline',
    analyticsListMode: state.analyticsListMode || 'current',
    analyticsTxType: state.analyticsTxType || 'all',
    scrollTop: Number.isFinite(scrollTopOverride) ? scrollTopOverride : (Number(state.scrollTop) || 0)
  };
}

function isSameRoute(a, b) {
  return Boolean(
    a && b &&
    a.activeNav === b.activeNav &&
    a.activeTab === b.activeTab &&
    a.txViewMode === b.txViewMode &&
    a.activeSettingPage === b.activeSettingPage
  );
}

function navigateTo(patch, { pushHistory = true, scrollTop = null } = {}) {
  if (walletReorderTimer) {
    clearTimeout(walletReorderTimer);
    walletReorderTimer = null;
  }
  walletReorderLock = false;
  walletReorderInterrupt = null;
  ccCloseGeneration += 1;
  const currentScroll = readCurrentMainScroll();
  const prev = snapshotRouteState(ui, currentScroll);
  const prevKey = getRouteScrollKey(prev);
  const nextScrollMemory = {
    ...(ui.scrollMemory || {}),
    [prevKey]: currentScroll
  };
  const nextUi = {
    ...ui,
    ...patch,
    scrollMemory: nextScrollMemory,
    monthPickerOpen: false,
    daySheetISO: null,
    settingsModal: null,
    detailReceiptId: null
  };
  const next = snapshotRouteState(nextUi);
  const nextKey = getRouteScrollKey(next);
  if (Number.isFinite(scrollTop)) {
    nextUi.pendingScrollTop = scrollTop;
  } else if (next.activeSettingPage && next.activeSettingPage !== prev.activeSettingPage) {
    nextUi.pendingScrollTop = 0;
  } else if (!isSameRoute(prev, next)) {
    nextUi.pendingScrollTop = Number(nextScrollMemory[nextKey]) || 0;
  }
  if (pushHistory && !isSameRoute(prev, next)) {
    const historyList = Array.isArray(ui.navHistory) ? [...ui.navHistory, prev].slice(-25) : [prev];
    nextUi.navHistory = historyList;
    if (typeof window !== 'undefined' && window.history?.pushState) {
      try {
        window.history.pushState({ urpRoute: next }, '');
      } catch {}
    }
  }
  ui = nextUi;
}

function navigateWithTransition(patch, opts = {}) {
  const cleanPatch = {
    statsSorotanReorder: false,
    statsWalletReorder: false,
    statsCatSortOpen: false,
    homeWidgetReorder: false,
    viewEnterClass: '',
    ...patch
  };
  const nextCandidate = snapshotRouteState({ ...ui, ...cleanPatch });
  const current = snapshotRouteState(ui);
  if (isSameRoute(current, nextCandidate)) {
    navigateTo(cleanPatch, opts);
    render();
    return;
  }
  const nextGlow = ((ui.glowVariant ?? 0) + 1 + Math.floor(Math.random() * 2)) % 4;
  cleanPatch.glowVariant = nextGlow;
  if (opts.immediate) {
    navigateTo(cleanPatch, opts);
    render();
    const nextMain = typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
    if (nextMain?.classList) {
      nextMain.classList.remove('urp-view-leaving', 'urp-view-entering', 'urp-view-entering-reduced');
      const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const cls = reduced ? 'urp-view-entering-reduced' : 'urp-view-entering';
      const triggerEnter = () => {
        nextMain.classList?.add(cls);
        if (nextMain._urpEnterTimer) clearTimeout(nextMain._urpEnterTimer);
        nextMain._urpEnterTimer = setTimeout(() => {
          nextMain.classList?.remove('urp-view-entering', 'urp-view-entering-reduced');
        }, reduced ? 120 : 320);
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(triggerEnter);
      } else {
        triggerEnter();
      }
    }
    return;
  }
  const mainEl = typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
  runGlobalViewTransition(mainEl, () => {
    navigateTo(cleanPatch, opts);
    render();
    return typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
  });
}

function dismissTopOverlay() {
  if (ui.deleteConfirmTx) {
    ui = { ...ui, deleteConfirmTx: null };
    return true;
  }
  if (ui.manualModal) {
    if (isManualDraftDirty(ui.manualModal) && !ui.manualModal.confirmDiscard) {
      triggerHaptic('warning');
      ui = { ...ui, manualModal: { ...ui.manualModal, confirmDiscard: true } };
      return true;
    }
    ui = { ...ui, manualModal: null };
    return true;
  }
  if (ui.settingsModal) {
    ui = { ...ui, settingsModal: null };
    return true;
  }
  if (ui.detailReceiptId) {
    ui = { ...ui, detailReceiptId: null };
    return true;
  }
  if (ui.statsWidgetConfigOpen) {
    ui = { ...ui, statsWidgetConfigOpen: false, statsWidgetDraft: null, statsHoldWidgetId: null };
    return true;
  }
  if (ui.widgetConfigOpen) {
    ui = { ...ui, widgetConfigOpen: false, widgetDraft: null };
    return true;
  }
  if (ui.walletManageOpen) {
    ui = { ...ui, walletManageOpen: false, customCardDraft: null };
    return true;
  }
  if (ui.daySheetISO) {
    ui = { ...ui, daySheetISO: null };
    return true;
  }
  if (ui.monthPickerOpen) {
    ui = { ...ui, monthPickerOpen: false };
    return true;
  }
  return false;
}

function navigateBack({ fromPopstate = false } = {}) {
  if (dismissTopOverlay()) {
    render();
    return true;
  }
  const currentScroll = readCurrentMainScroll();
  const current = snapshotRouteState(ui, currentScroll);
  const nextScrollMemory = {
    ...(ui.scrollMemory || {}),
    [getRouteScrollKey(current)]: currentScroll
  };
  const historyList = Array.isArray(ui.navHistory) ? [...ui.navHistory] : [];
  let target = historyList.pop() || null;
  while (target && isSameRoute(target, current)) {
    target = historyList.pop() || null;
  }
  if (target) {
    const targetKey = getRouteScrollKey(target);
    const restoredScroll = Number.isFinite(target.scrollTop)
      ? target.scrollTop
      : (Number(nextScrollMemory[targetKey]) || 0);
    const commitBack = () => {
      ui = {
        ...ui,
        ...target,
        scrollMemory: nextScrollMemory,
        pendingScrollTop: restoredScroll,
        navHistory: historyList,
        settingsModal: null,
        detailReceiptId: null,
        monthPickerOpen: false,
        daySheetISO: null,
        statsSorotanReorder: false,
        statsWalletReorder: false,
        statsCatSortOpen: false,
        homeWidgetReorder: false,
        viewEnterClass: ''
      };
      render();
      return typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
    };
    const detailEl = typeof document !== 'undefined' && ui.activeSettingPage && ui.activeNav !== 'statistics'
      ? document.querySelector('#app .settings-detail-pane')
      : null;
    if (detailEl && !target.activeSettingPage) {
      runSharedElementCollapse(detailEl, commitBack, { originKey: 'settings-subpage', durationMs: 440 });
      return true;
    }
    const mainEl = typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
    runGlobalViewTransition(mainEl, commitBack);
    return true;
  }
  if (ui.activeSettingPage) {
    const fallbackRoute = ui.activeNav === 'statistics'
      ? { activeNav: 'home', activeTab: 'transaksi', activeSettingPage: null }
      : { activeNav: 'settings', activeTab: 'pengaturan', activeSettingPage: null };
    const fallbackKey = getRouteScrollKey(fallbackRoute);
    const restoredScroll = Number(nextScrollMemory[fallbackKey]) || 0;
    const mainEl = typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
    runGlobalViewTransition(mainEl, () => {
      ui = {
        ...ui,
        ...fallbackRoute,
        scrollMemory: nextScrollMemory,
        pendingScrollTop: restoredScroll,
        navHistory: [],
        settingsModal: null,
        detailReceiptId: null,
        statsSorotanReorder: false,
        statsWalletReorder: false,
        statsCatSortOpen: false,
        homeWidgetReorder: false,
        viewEnterClass: ''
      };
      render();
      return typeof document !== 'undefined' ? document.querySelector('#app .urp-main') : null;
    });
    return true;
  }
  if (fromPopstate && ui.activeNav !== 'home') {
    const homeRoute = { activeNav: 'home', activeTab: 'transaksi', activeSettingPage: null };
    ui = {
      ...ui,
      ...homeRoute,
      scrollMemory: nextScrollMemory,
      pendingScrollTop: Number(nextScrollMemory[getRouteScrollKey(homeRoute)]) || 0
    };
    render();
    return true;
  }
  return false;
}

const lgSegPrevRects = new Map();
let cachedConvexLensMapUrl = null;

function getConvexLensMapDataUrl() {
  if (cachedConvexLensMapUrl !== null) return cachedConvexLensMapUrl;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return '';
  try {
    const w = 128;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(w, h);
    const data = img.data;
    const smoothstep = (edge0, edge1, x) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };
    const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));

    for (let y = 0; y < h; y++) {
      const v = (y / (h - 1)) * 2 - 1;
      for (let x = 0; x < w; x++) {
        const u = (x / (w - 1)) * 2 - 1;
        const qx = Math.max(0, Math.abs(u) - 0.45);
        const d = Math.hypot(qx, v);
        let dx = -u * 0.24;
        let dy = -v * 0.30;

        if (d > 0.52) {
          const bezel = smoothstep(0.52, 1.0, d);
          const nx = (qx > 0 ? Math.sign(u) * qx : 0) / Math.max(d, 0.0001);
          const ny = v / Math.max(d, 0.0001);
          dx = dx * (1 - bezel * 0.35) - nx * bezel * 0.78;
          dy = dy * (1 - bezel * 0.35) - ny * bezel * 0.78;
        }

        const idx = (y * w + x) * 4;
        data[idx] = clampByte(128 + dx * 127);
        data[idx + 1] = clampByte(128 + dy * 127);
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    cachedConvexLensMapUrl = canvas.toDataURL('image/png');
    return cachedConvexLensMapUrl;
  } catch {
    return '';
  }
}

async function applySettingsThemeMode(mode) {
  domain = { ...domain, settings: { ...domain.settings, themeMode: mode || 'dark' } };
  triggerHaptic('selection');
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.add('is-theme-transitioning');
    setTimeout(() => document.documentElement?.classList.remove('is-theme-transitioning'), 220);
  }
  await persistDomain();
  render();
}

async function applySettingsBalanceMask(style) {
  const nextStyle = style === 'dots' ? 'dots' : 'blur';
  domain = { ...domain, settings: { ...domain.settings, balanceMaskStyle: nextStyle } };
  triggerHaptic('selection');
  await persistDomain();
  render();
}

function initLiquidGlassSegments(root) {
  const prefersReduced = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const lensMapUrl = getConvexLensMapDataUrl();
  if (lensMapUrl) {
    root.querySelector('#urp-lg-map')?.setAttribute('href', lensMapUrl);
  }

  root.querySelectorAll('.settings-theme-seg').forEach((seg, segIdx) => {
    const thumb = seg.querySelector('.lg-seg-thumb');
    const buttons = Array.from(seg.querySelectorAll('.theme-seg-btn'));
    if (!thumb || buttons.length === 0) return;

    const segKey = seg.dataset.lgSegKey || `seg-${segIdx}`;
    const activeBtn = buttons.find((b) => b.classList.contains('is-active')) || buttons[0];
    const targetX = activeBtn.offsetLeft;
    const targetW = activeBtn.offsetWidth;

    const setThumbVars = (x, w, sx = 1, sy = 1) => {
      thumb.style.setProperty('--lg-x', `${x.toFixed(2)}px`);
      thumb.style.setProperty('--lg-w', `${w.toFixed(2)}px`);
      thumb.style.setProperty('--lg-sx', String(Number(sx.toFixed(3))));
      thumb.style.setProperty('--lg-sy', String(Number(sy.toFixed(3))));
    };

    const prev = lgSegPrevRects.get(segKey);
    const changed = prev && (Math.abs(prev.left - targetX) > 0.5 || Math.abs(prev.width - targetW) > 0.5);

    if (changed && !prefersReduced) {
      thumb.style.transition = 'none';
      setThumbVars(prev.left, prev.width, prev.sx || 1, prev.sy || 1);
      void thumb.offsetWidth;
      thumb.style.transition = '';
      setThumbVars(targetX, targetW, 1, 1);
    } else {
      thumb.style.transition = 'none';
      setThumbVars(targetX, targetW, 1, 1);
      void thumb.offsetWidth;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => { thumb.style.transition = ''; });
      } else {
        thumb.style.transition = '';
      }
    }

    lgSegPrevRects.set(segKey, { left: targetX, width: targetW, sx: 1, sy: 1 });

    let dragState = null;

    const pickButtonAt = (relX) => {
      for (const b of buttons) {
        if (relX >= b.offsetLeft && relX <= b.offsetLeft + b.offsetWidth) return b;
      }
      return relX < buttons[0].offsetLeft ? buttons[0] : buttons[buttons.length - 1];
    };

    const clearHover = () => {
      buttons.forEach((b) => b.classList.remove('is-drag-hover'));
    };

    seg.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const segRect = seg.getBoundingClientRect();
      const currentActive = buttons.find((b) => b.classList.contains('is-active')) || buttons[0];
      const baseX = currentActive.offsetLeft;
      const baseW = currentActive.offsetWidth;
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        lastX: e.clientX,
        moved: false,
        captured: false,
        segRect,
        initialBtn: currentActive,
        hoveredBtn: currentActive,
        visualX: baseX,
        visualW: baseW,
        sx: prefersReduced ? 1 : 1.10,
        sy: prefersReduced ? 1 : 1.32
      };
    });

    seg.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const totalDelta = Math.abs(e.clientX - dragState.startX);
      if (totalDelta > 3) {
        dragState.moved = true;
        if (!dragState.captured) {
          dragState.captured = true;
          seg.setPointerCapture?.(e.pointerId);
          seg.classList.add('is-dragging');
          clearHover();
          dragState.initialBtn.classList.add('is-drag-hover');
          thumb.style.setProperty('--lg-shine-x', '50%');
        }
      }
      if (!dragState.moved) return;

      const relX = e.clientX - dragState.segRect.left;
      const nextBtn = pickButtonAt(relX);
      if (nextBtn !== dragState.hoveredBtn) {
        dragState.hoveredBtn = nextBtn;
        clearHover();
        nextBtn.classList.add('is-drag-hover');
        triggerHaptic('light');
      }

      const rawDeltaX = e.clientX - dragState.lastX;
      const vx = Math.abs(rawDeltaX);
      dragState.lastX = e.clientX;
      const targetW = nextBtn.offsetWidth;
      dragState.visualW += (targetW - dragState.visualW) * 0.35;

      const minX = buttons[0].offsetLeft;
      const lastBtn = buttons[buttons.length - 1];
      const maxX = lastBtn.offsetLeft + lastBtn.offsetWidth - dragState.visualW;
      let rawX = relX - dragState.visualW / 2;
      if (rawX < minX) rawX = minX - (minX - rawX) * 0.22;
      else if (rawX > maxX) rawX = maxX + (rawX - maxX) * 0.22;
      dragState.visualX = rawX;

      const sx = prefersReduced ? 1 : 1.10 + Math.min(vx, 16) * 0.00625;
      const sy = prefersReduced ? 1 : Math.max(1.24, 1.34 - Math.min(vx, 16) * 0.00625);
      dragState.sx = sx;
      dragState.sy = sy;
      const tiltShift = Math.max(-32, Math.min(32, rawDeltaX * 2.4));
      const shinePct = Math.max(14, Math.min(86, 50 + tiltShift));
      thumb.style.setProperty('--lg-shine-x', `${shinePct.toFixed(1)}%`);
      setThumbVars(rawX, dragState.visualW, sx, sy);
    });

    const finishDrag = (e, cancelled = false) => {
      if (!dragState || (e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
      const state = dragState;
      dragState = null;

      try { seg.releasePointerCapture?.(state.pointerId); } catch {}
      seg.classList.remove('is-dragging');
      clearHover();
      thumb.style.setProperty('--lg-shine-x', '50%');

      if (cancelled) {
        setThumbVars(state.initialBtn.offsetLeft, state.initialBtn.offsetWidth, 1, 1);
        lgSegPrevRects.set(segKey, { left: state.initialBtn.offsetLeft, width: state.initialBtn.offsetWidth, sx: 1, sy: 1 });
        return;
      }

      const commitBtn = state.hoveredBtn;
      const changedSelection = state.moved && commitBtn !== state.initialBtn;

      if (changedSelection) {
        seg._lgSuppressClickUntil = Date.now() + 300;
        lgSegPrevRects.set(segKey, { left: state.visualX, width: state.visualW, sx: state.sx, sy: state.sy });
        if (commitBtn.dataset.setThemeMode !== undefined) {
          applySettingsThemeMode(commitBtn.dataset.setThemeMode);
          return;
        }
        if (commitBtn.dataset.setBalanceMask !== undefined) {
          applySettingsBalanceMask(commitBtn.dataset.setBalanceMask);
          return;
        }
      }

      if (commitBtn !== state.initialBtn) {
        lgSegPrevRects.set(segKey, { left: state.initialBtn.offsetLeft, width: state.initialBtn.offsetWidth, sx: 1, sy: 1 });
        setThumbVars(state.initialBtn.offsetLeft, state.initialBtn.offsetWidth, 1, 1);
      } else {
        setThumbVars(commitBtn.offsetLeft, commitBtn.offsetWidth, 1, 1);
        lgSegPrevRects.set(segKey, { left: commitBtn.offsetLeft, width: commitBtn.offsetWidth, sx: 1, sy: 1 });
      }
    };

    seg.addEventListener('pointerup', (e) => finishDrag(e, false));
    seg.addEventListener('pointercancel', (e) => finishDrag(e, true));
  });
}

let activeSwRegistration = null;
let lgNavPrevX = null;
let lgNavPrevSx = 1;
let lgNavPrevSy = 1;

const MAIN_NAV_SWIPE_ORDER = ['home', 'calendar', 'statistics', 'settings'];

function navigateToMainNavSlot(slot) {
  if (slot === 'home') {
    ui = { ...ui, homeFoldPage: 0, homeHistoryExpanded: false };
    navigateWithTransition({ activeNav: 'home', activeTab: 'transaksi', activeSettingPage: null }, { immediate: true });
  } else if (slot === 'calendar') {
    navigateWithTransition({ activeNav: 'calendar', activeTab: 'transaksi', txViewMode: 'calendar', activeSettingPage: null }, { immediate: true });
  } else if (slot === 'statistics') {
    navigateWithTransition({ activeNav: 'statistics', activeTab: 'pengaturan', activeSettingPage: 'analytics' }, { immediate: true });
  } else if (slot === 'settings') {
    navigateWithTransition({ activeNav: 'settings', activeTab: 'pengaturan', activeSettingPage: null }, { immediate: true });
  }
}

function initScreenSwipeNav(root) {
  const mainEl = root.querySelector('.urp-main');
  if (!mainEl) return;
  let swipe = null;

  const canSwipeNow = (target) => {
    if (typeof window === 'undefined' || window.innerWidth > 767) return false;
    if (root.querySelector('.urp-shell[data-has-overlay="true"]')) return false;
    if (!MAIN_NAV_SWIPE_ORDER.includes(ui.activeNav)) return false;
    if (ui.activeNav === 'settings' && ui.activeSettingPage) return false;
    if (target?.closest?.('.urp-wallet-stage, .urp-ios26-bar, .urp-reorder-grid.is-reordering, .ed-sticky-nav, .ed-mw-chart-block, input, select, textarea')) return false;
    return true;
  };

  mainEl.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!canSwipeNow(e.target)) { swipe = null; return; }
    swipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: Date.now(), lockedOut: false };
  });

  mainEl.addEventListener('pointermove', (e) => {
    if (!swipe || e.pointerId !== swipe.id || swipe.lockedOut) return;
    const dx = e.clientX - swipe.x0;
    const dy = e.clientY - swipe.y0;
    if (Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx)) {
      swipe.lockedOut = true;
    }
  });

  const finishSwipe = (e) => {
    if (!swipe || e.pointerId !== swipe.id) return;
    const s = swipe;
    swipe = null;
    if (s.lockedOut) return;
    const dt = Date.now() - s.t0;
    const dx = e.clientX - s.x0;
    const dy = e.clientY - s.y0;
    if (dt > 550 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (typeof window !== 'undefined' && window.getSelection?.()?.toString()) return;
    const idx = MAIN_NAV_SWIPE_ORDER.indexOf(ui.activeNav);
    if (idx === -1) return;
    const nextIdx = dx < 0 ? idx + 1 : idx - 1;
    if (nextIdx < 0 || nextIdx >= MAIN_NAV_SWIPE_ORDER.length) return;
    triggerHaptic('light');
    navigateToMainNavSlot(MAIN_NAV_SWIPE_ORDER[nextIdx]);
  };

  mainEl.addEventListener('pointerup', finishSwipe);
  mainEl.addEventListener('pointercancel', () => { swipe = null; });
}

function initLiquidGlassNavBar(root) {
  const pill = root.querySelector('.urp-ios26-pill');
  const thumb = pill?.querySelector('.urp-ios26-thumb');
  const buttons = pill ? Array.from(pill.querySelectorAll('.tab-item[data-nav-slot]')) : [];
  if (!pill || !thumb || buttons.length === 0) return;

  const prefersReduced = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const activeBtn = buttons.find((b) => b.classList.contains('is-active')) || buttons[0];
  const targetX = activeBtn.offsetLeft;

  const setThumbVars = (x, sx = 1, sy = 1) => {
    thumb.style.setProperty('--lg-x', `${x.toFixed(2)}px`);
    thumb.style.setProperty('--lg-sx', String(Number(sx.toFixed(3))));
    thumb.style.setProperty('--lg-sy', String(Number(sy.toFixed(3))));
  };

  const prevX = lgNavPrevX;
  const changed = prevX !== null && Math.abs(prevX - targetX) > 0.5;

  if (changed && !prefersReduced) {
    thumb.style.transition = 'none';
    setThumbVars(prevX, lgNavPrevSx, lgNavPrevSy);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        thumb.style.transition = '';
        setThumbVars(targetX, 1, 1);
      });
    } else {
      void thumb.offsetWidth;
      thumb.style.transition = '';
      setThumbVars(targetX, 1, 1);
    }
  } else {
    thumb.style.transition = 'none';
    setThumbVars(targetX, 1, 1);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => { thumb.style.transition = ''; });
    } else {
      thumb.style.transition = '';
    }
  }

  lgNavPrevX = targetX;
  lgNavPrevSx = 1;
  lgNavPrevSy = 1;

  let dragState = null;

  const pickButtonAt = (relX) => {
    for (const b of buttons) {
      if (relX >= b.offsetLeft && relX <= b.offsetLeft + b.offsetWidth) return b;
    }
    return relX < buttons[0].offsetLeft ? buttons[0] : buttons[buttons.length - 1];
  };

  const clearHover = () => {
    buttons.forEach((b) => b.classList.remove('is-drag-hover'));
  };

  const navigateToNavSlot = (slot) => {
    navigateToMainNavSlot(slot);
  };

  pill.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const pillRect = pill.getBoundingClientRect();
    const currentActive = buttons.find((b) => b.classList.contains('is-active')) || buttons[0];
    const baseX = currentActive.offsetLeft;
    const baseW = currentActive.offsetWidth;
    dragState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      moved: false,
      captured: false,
      pillRect,
      initialBtn: currentActive,
      hoveredBtn: currentActive,
      visualX: baseX,
      baseW,
      minX: buttons[0].offsetLeft,
      maxX: buttons[buttons.length - 1].offsetLeft,
      sx: prefersReduced ? 1 : 1.08,
      sy: prefersReduced ? 1 : 1.22
    };
  });

  pill.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const totalDelta = Math.abs(e.clientX - dragState.startX);
    if (totalDelta > 4) {
      dragState.moved = true;
      if (!dragState.captured) {
        dragState.captured = true;
        pill.setPointerCapture?.(e.pointerId);
        pill.classList.add('is-dragging');
        clearHover();
        dragState.initialBtn.classList.add('is-drag-hover');
        thumb.style.setProperty('--lg-shine-x', '50%');
      }
    }
    if (!dragState.moved) return;

    const relX = e.clientX - dragState.pillRect.left;
    const nextBtn = pickButtonAt(relX);
    if (nextBtn !== dragState.hoveredBtn) {
      dragState.hoveredBtn = nextBtn;
      clearHover();
      nextBtn.classList.add('is-drag-hover');
      triggerHaptic('light');
    }

    const rawDeltaX = e.clientX - dragState.lastX;
    const vx = Math.abs(rawDeltaX);
    dragState.lastX = e.clientX;

    let rawX = relX - dragState.baseW / 2;
    if (rawX < dragState.minX) rawX = dragState.minX - (dragState.minX - rawX) * 0.22;
    else if (rawX > dragState.maxX) rawX = dragState.maxX + (rawX - dragState.maxX) * 0.22;
    dragState.visualX = rawX;

    const sx = prefersReduced ? 1 : 1.08 + Math.min(vx, 16) * 0.00625;
    const sy = prefersReduced ? 1 : Math.max(1.16, 1.24 - Math.min(vx, 16) * 0.005);
    dragState.sx = sx;
    dragState.sy = sy;
    const tiltShift = Math.max(-32, Math.min(32, rawDeltaX * 2.4));
    const shinePct = Math.max(14, Math.min(86, 50 + tiltShift));
    thumb.style.setProperty('--lg-shine-x', `${shinePct.toFixed(1)}%`);
    setThumbVars(rawX, sx, sy);
  });

  const finishDrag = (e, cancelled = false) => {
    if (!dragState || (e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
    const state = dragState;
    dragState = null;

    if (state.captured) {
      try { pill.releasePointerCapture?.(state.pointerId); } catch {}
    }
    pill.classList.remove('is-dragging');
    clearHover();
    thumb.style.setProperty('--lg-shine-x', '50%');

    if (cancelled) {
      setThumbVars(state.initialBtn.offsetLeft, 1, 1);
      lgNavPrevX = state.initialBtn.offsetLeft;
      lgNavPrevSx = 1;
      lgNavPrevSy = 1;
      return;
    }

    const commitBtn = state.hoveredBtn;
    const changedSelection = state.moved && commitBtn !== state.initialBtn;

    if (changedSelection) {
      pill._lgSuppressClickUntil = Date.now() + 300;
      lgNavPrevX = state.visualX;
      lgNavPrevSx = state.sx;
      lgNavPrevSy = state.sy;
      triggerHaptic('light');
      navigateToNavSlot(commitBtn.dataset.navSlot);
      return;
    }

    lgNavPrevX = state.initialBtn.offsetLeft;
    lgNavPrevSx = 1;
    lgNavPrevSy = 1;
    setThumbVars(state.initialBtn.offsetLeft, 1, 1);
  };

  pill.addEventListener('pointerup', (e) => finishDrag(e, false));
  pill.addEventListener('pointercancel', (e) => finishDrag(e, true));
}

function bindSettingsEvents(root) {
  root.querySelectorAll('[data-setting]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const targetPage = btn.dataset.setting;
      triggerHaptic('light');
      if (targetPage === 'manage-receipts' || targetPage === 'backup' || targetPage === 'sync-security') {
        await refreshReceipts({ includeDataUrls: targetPage === 'manage-receipts' });
        await refreshSyncUiState();
      }
      runSharedElementExpand(
        btn,
        () => {
          navigateWithTransition({
            activeSettingPage: targetPage,
            backupStatus: null,
            personalSaved: false,
            notifTestStatus: null,
            confirmResetData: false,
            receiptSelectMode: false,
            selectedReceiptIds: []
          }, { immediate: true, scrollTop: 0 });
        },
        '.settings-detail-pane',
        { originKey: 'settings-subpage', durationMs: 520 }
      );
    });
  });

  root.querySelector('[data-action="close-setting"]')?.addEventListener('click', () => {
    const wasGallery = ui.activeSettingPage === 'manage-receipts';
    navigateBack();
    if (wasGallery) {
      refreshReceipts({ includeDataUrls: false }).then(() => render());
    }
  });

  root.querySelectorAll('[data-set-theme-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const seg = btn.closest('.settings-theme-seg');
      if (Date.now() < (seg?._lgSuppressClickUntil || 0)) return;
      await applySettingsThemeMode(btn.dataset.setThemeMode || 'dark');
    });
  });

  root.querySelectorAll('[data-set-balance-mask]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const seg = btn.closest('.settings-theme-seg');
      if (Date.now() < (seg?._lgSuppressClickUntil || 0)) return;
      await applySettingsBalanceMask(btn.dataset.setBalanceMask);
    });
  });

  initLiquidGlassSegments(root);

  root.querySelectorAll('[data-action="close-settings-modal"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('sheet-backdrop') && e.target !== el) return;
      ui = { ...ui, settingsModal: null };
      render();
    });
  });

  root.querySelector('#urp-personal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    domain = {
      ...domain,
      personalInfo: {
        ...domain.personalInfo,
        name: String(fd.get('name') || '').trim(),
        birthDate: String(fd.get('birthDate') || ''),
        gender: String(fd.get('gender') || 'Tidak ditentukan'),
        job: String(fd.get('job') || ''),
        employmentStatus: String(fd.get('employmentStatus') || 'Tidak ditentukan'),
        education: String(fd.get('education') || 'Tidak ditentukan'),
        location: String(fd.get('location') || ''),
        familyStatus: String(fd.get('familyStatus') || 'Tidak ditentukan'),
        dependents: String(fd.get('dependents') || '0'),
        monthlyIncome: String(fd.get('monthlyIncome') || ''),
        debtAmount: String(fd.get('debtAmount') || ''),
        debtType: String(fd.get('debtType') || ''),
        goal: String(fd.get('goal') || ''),
        investmentExperience: String(fd.get('investmentExperience') || 'Tidak ditentukan')
      }
    };
    await persistDomain();
    triggerHaptic('success');
    showStatusToast('Profil & sapaan Home disimpan');
    ui = { ...ui, personalSaved: true };
    render();
  });

  root.querySelector('[data-action="clear-birth-date"]')?.addEventListener('click', async () => {
    domain = {
      ...domain,
      personalInfo: { ...domain.personalInfo, birthDate: '' }
    };
    await persistDomain();
    render();
  });

  root.querySelectorAll('[data-tx-setting]').forEach((el) => {
    el.addEventListener('change', async () => {
      const key = el.dataset.txSetting;
      const val = key === 'monthlyStartDay' ? Number(el.value) : el.value;
      domain = { ...domain, settings: { ...domain.settings, [key]: val } };
      await persistDomain();
      render();
    });
  });

  root.querySelectorAll('[data-tx-toggle]').forEach((el) => {
    el.addEventListener('change', async () => {
      const key = el.dataset.txToggle;
      domain = { ...domain, settings: { ...domain.settings, [key]: el.checked } };
      await persistDomain();
      render();
    });
  });

  // Accounts modals & mutations
  root.querySelector('[data-action="open-add-group-modal"]')?.addEventListener('click', () => {
    ui = { ...ui, settingsModal: { kind: 'add-group' } };
    render();
  });

  root.querySelector('[data-action="open-add-account-modal"]')?.addEventListener('click', () => {
    ui = { ...ui, settingsModal: { kind: 'add-account' } };
    render();
  });

  root.querySelectorAll('[data-open-account-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, settingsModal: { kind: 'edit-account', accountId: btn.dataset.openAccountModal } };
      render();
    });
  });

  root.querySelector('#urp-add-group-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    domain = addAccountGroup(domain, { name: fd.get('groupName') }).state;
    ui = { ...ui, settingsModal: null };
    await persistDomain();
    render();
  });

  root.querySelector('#urp-add-account-modal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    let groupId = fd.get('groupId');
    if (!groupId && fd.get('groupName')) {
      const grpRes = addAccountGroup(domain, { name: fd.get('groupName') });
      domain = grpRes.state;
      groupId = grpRes.group.id;
    }
    const pickedType = String(fd.get('walletType') || '').trim();
    const pickedIcon = String(fd.get('walletIcon') || '').trim();
    domain = addAccount(domain, {
      groupId,
      name: fd.get('accountName'),
      ...(pickedType ? { walletType: pickedType } : {}),
      ...(pickedIcon ? { walletIcon: pickedIcon } : {})
    }).state;
    ui = { ...ui, settingsModal: null };
    await persistDomain();
    render();
  });

  root.querySelector('#urp-edit-account-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const cleanName = String(fd.get('accountName') || '').trim();
    if (!cleanName) return;
    const walletType = String(fd.get('walletType') || '').trim();
    const walletIcon = String(fd.get('walletIcon') || '').trim();
    domain = updateAccount(domain, form.dataset.editAccountId, {
      name: cleanName,
      ...(walletType ? { walletType } : {}),
      ...(walletIcon ? { walletIcon } : {}),
      excluded: form.querySelector('[name="excluded"]')?.checked || false
    });
    ui = { ...ui, settingsModal: null };
    await persistDomain();
    render();
  });

  root.querySelectorAll('[data-delete-group]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      domain = deleteAccountGroup(domain, btn.dataset.deleteGroup);
      await persistDomain();
      render();
    });
  });

  root.querySelectorAll('[data-delete-account]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      domain = deleteAccount(domain, btn.dataset.deleteAccount);
      ui = { ...ui, settingsModal: null };
      await persistDomain();
      render();
    });
  });

  // Budgets modals & mutations
  root.querySelector('[data-action="open-add-budget-modal"]')?.addEventListener('click', () => {
    ui = { ...ui, settingsModal: { kind: 'add-budget' } };
    render();
  });

  root.querySelectorAll('[data-open-budget-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, settingsModal: { kind: 'edit-budget', budgetId: btn.dataset.openBudgetModal } };
      render();
    });
  });

  root.querySelector('#urp-add-budget-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    domain = addBudget(domain, {
      name: fd.get('name'),
      amount: Number(fd.get('amount')),
      color: fd.get('color') || '#ff9f0a',
      recurring: form.querySelector('[name="recurring"]')?.checked ?? true,
      isDefault: (form.querySelector('[name="isDefault"]')?.checked) || domain.budgets.length === 0
    }).state;
    ui = { ...ui, settingsModal: null };
    await persistDomain();
    render();
  });

  root.querySelector('#urp-edit-budget-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    domain = updateBudget(domain, form.dataset.editBudgetId, {
      name: fd.get('name'),
      amount: Number(fd.get('amount')),
      color: fd.get('color') || '#ff9f0a',
      recurring: form.querySelector('[name="recurring"]')?.checked ?? true,
      isDefault: form.querySelector('[name="isDefault"]')?.checked || false
    });
    ui = { ...ui, settingsModal: null };
    await persistDomain();
    render();
  });

  root.querySelectorAll('[data-delete-budget]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      domain = deleteBudget(domain, btn.dataset.deleteBudget);
      ui = { ...ui, settingsModal: null };
      await persistDomain();
      render();
    });
  });

  // Categories modals & presets
  root.querySelector('[data-action="dismiss-cat-tip"]')?.addEventListener('click', () => {
    ui = { ...ui, hideCatTip: true };
    render();
  });

  root.querySelector('[data-action="open-add-cat-modal"]')?.addEventListener('click', (e) => {
    ui = { ...ui, settingsModal: { kind: 'add-cat', catType: e.currentTarget.dataset.catType || 'spending' } };
    render();
  });

  root.querySelectorAll('[data-open-edit-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, settingsModal: { kind: 'edit-cat', categoryId: btn.dataset.openEditCat } };
      render();
    });
  });

  root.querySelectorAll('[data-open-link-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, settingsModal: { kind: 'link-cat', categoryId: btn.dataset.openLinkCat } };
      render();
    });
  });

  root.querySelector('[data-action="open-preset-cats"]')?.addEventListener('click', (e) => {
    ui = { ...ui, settingsModal: { kind: 'preset-cats', catType: e.currentTarget.dataset.catType || 'spending' } };
    render();
  });

  root.querySelector('#urp-add-category-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    domain = addCategory(domain, {
      name: fd.get('name'),
      type: form.dataset.catType,
      budgetId: fd.get('budgetId') || null
    }).state;
    ui = { ...ui, settingsModal: null };
    await persistDomain();
    render();
  });

  root.querySelector('#urp-edit-cat-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    try {
      domain = updateCategory(domain, form.dataset.editCatId, { name: fd.get('name') });
      ui = { ...ui, settingsModal: null };
      await persistDomain();
      render();
    } catch {
      // System protected
    }
  });

  root.querySelectorAll('[data-set-cat-budget]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      domain = updateCategory(domain, btn.dataset.setCatBudget, { budgetId: btn.dataset.budgetId || null });
      ui = { ...ui, settingsModal: null };
      await persistDomain();
      render();
    });
  });

  root.querySelectorAll('[data-add-preset-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.addPresetCat;
      const type = btn.dataset.presetType || 'spending';
      const exists = domain.categories.some((c) => c.type === type && c.name.toLowerCase() === name.toLowerCase());
      if (!exists) {
        domain = addCategory(domain, { name, type }).state;
        await persistDomain();
        render();
      }
    });
  });

  root.querySelectorAll('[data-delete-category]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        domain = deleteCategory(domain, btn.dataset.deleteCategory);
        await persistDomain();
        render();
      } catch {
        // Protected system categories stay intact
      }
    });
  });

  // Analytics controls
  root.querySelectorAll('[data-analytics-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, analyticsTab: btn.dataset.analyticsTab };
      render();
    });
  });

  root.querySelectorAll('[data-analytics-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, analyticsListMode: btn.dataset.analyticsList };
      render();
    });
  });

  root.querySelectorAll('[data-analytics-tx-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, analyticsTxType: btn.dataset.analyticsTxType || 'all' };
      render();
    });
  });

  root.querySelector('[data-action="reset-analytics-all-filters"]')?.addEventListener('click', () => {
    ui = {
      ...ui,
      settingsModal: null,
      analyticsTxType: 'all',
      analyticsFilter: {
        sortBy: 'date-desc',
        categoryId: '',
        accountId: '',
        startISO_A: '',
        endISO_A: '',
        startISO_B: '',
        endISO_B: ''
      }
    };
    render();
  });

  root.querySelector('[data-action="open-analytics-range"]')?.addEventListener('click', () => {
    ui = { ...ui, settingsModal: { kind: 'analytics-range' } };
    render();
  });

  root.querySelector('#urp-analytics-range-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    ui = {
      ...ui,
      settingsModal: null,
      analyticsFilter: {
        ...ui.analyticsFilter,
        startISO_A: String(fd.get('startISO_A') || ''),
        endISO_A: String(fd.get('endISO_A') || ''),
        startISO_B: String(fd.get('startISO_B') || ''),
        endISO_B: String(fd.get('endISO_B') || '')
      }
    };
    render();
  });

  root.querySelector('[data-action="reset-analytics-range"]')?.addEventListener('click', () => {
    ui = {
      ...ui,
      settingsModal: null,
      analyticsFilter: { ...ui.analyticsFilter, startISO_A: '', endISO_A: '', startISO_B: '', endISO_B: '' }
    };
    render();
  });

  root.querySelector('[data-action="open-analytics-filter-cat"]')?.addEventListener('click', () => {
    ui = { ...ui, settingsModal: { kind: 'analytics-filter-cat' } };
    render();
  });

  root.querySelector('[data-action="open-analytics-filter-acc"]')?.addEventListener('click', () => {
    ui = { ...ui, settingsModal: { kind: 'analytics-filter-acc' } };
    render();
  });

  root.querySelectorAll('[data-set-analytics-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = {
        ...ui,
        settingsModal: null,
        analyticsFilter: { ...ui.analyticsFilter, categoryId: btn.dataset.setAnalyticsCat || '' }
      };
      render();
    });
  });

  root.querySelectorAll('[data-set-analytics-acc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = {
        ...ui,
        settingsModal: null,
        analyticsFilter: { ...ui.analyticsFilter, accountId: btn.dataset.setAnalyticsAcc || '' }
      };
      render();
    });
  });

  root.querySelector('[data-action="cycle-analytics-sort"]')?.addEventListener('click', () => {
    const order = ['date-desc', 'date-asc', 'amount-desc', 'amount-asc'];
    const cur = order.indexOf(ui.analyticsFilter.sortBy || 'date-desc');
    const nextSort = order[(cur + 1) % order.length];
    ui = { ...ui, analyticsFilter: { ...ui.analyticsFilter, sortBy: nextSort } };
    render();
  });

  // Cardless Editorial Statistics — True Full-Screen 3-Tab Switcher + Fast Rebuild Transition (zero scrollIntoView)
  const switchStatisticsView = (nextSecId) => {
    const validSecs = ['sorotan', 'category', 'wallet'];
    const secId = validSecs.includes(nextSecId) ? nextSecId : 'sorotan';
    const pageEl = root.querySelector('.ed-stats-page');
    if (!pageEl) return;
    const prevSecId = pageEl.dataset.activeTab || ui.statsActiveSection || 'sorotan';
    ui = {
      ...ui,
      statsActiveSection: secId,
      statsCatSortOpen: false,
      ...(secId !== 'sorotan' ? { statsSorotanReorder: false } : {}),
      ...(secId !== 'wallet' ? { statsWalletReorder: false } : {})
    };
    if (secId !== 'sorotan') pageEl.querySelector('[data-sorotan-grid]')?.classList.remove('is-reordering', 'is-reorder-entering', 'is-reorder-exiting');
    if (secId !== 'wallet') pageEl.querySelector('[data-wallet-grid]')?.classList.remove('is-reordering', 'is-reorder-entering', 'is-reorder-exiting');

    const navEl = root.querySelector('#ed-stats-nav');
    if (navEl) navEl.style.setProperty('--seg-idx', String(validSecs.indexOf(secId)));
    root.querySelectorAll('[data-ed-nav-sec]').forEach((b) => {
      const active = b.dataset.edNavSec === secId;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });

    const incoming = pageEl.querySelector(`.ed-view-panel[data-ed-view="${secId}"]`);
    if (!incoming) return;
    if (prevSecId === secId && incoming.classList.contains('is-active') && !incoming.classList.contains('is-leaving')) return;

    if (root.__edTabTimers) {
      clearTimeout(root.__edTabTimers.out);
      clearTimeout(root.__edTabTimers.in);
    }
    const reduced = prefersReducedMotion();
    const outgoing = pageEl.querySelector('.ed-view-panel.is-active');
    const mainEl = root.querySelector('.urp-main');
    if (mainEl && mainEl.dataset.statsFullscreen === 'true') mainEl.scrollTop = 0;

    const activateIncoming = () => {
      pageEl.querySelectorAll('.ed-view-panel').forEach((p) => {
        p.classList.remove('is-active', 'is-leaving', 'is-entering', 'is-entering-reduced');
        if (p !== incoming) p.setAttribute('hidden', '');
      });
      incoming.removeAttribute('hidden');
      incoming.classList.add('is-active');
      // Force single lightweight reflow so stagger keyframes replay cleanly on rapid switches
      void incoming.offsetWidth;
      incoming.classList.add(reduced ? 'is-entering-reduced' : 'is-entering');
      pageEl.dataset.activeTab = secId;

      const settleMs = reduced ? MOTION_TIMINGS.reducedSettleMs : MOTION_TIMINGS.settleMs;
      root.__edTabTimers = {
        out: null,
        in: setTimeout(() => {
          incoming.classList.remove('is-entering', 'is-entering-reduced');
        }, settleMs)
      };
    };

    if (!outgoing || outgoing === incoming || reduced) {
      activateIncoming();
      return;
    }

    outgoing.classList.remove('is-entering', 'is-entering-reduced');
    outgoing.classList.add('is-leaving');
    root.__edTabTimers = {
      out: setTimeout(activateIncoming, MOTION_TIMINGS.leaveMs),
      in: null
    };
  };

  root.querySelectorAll('[data-ed-nav-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('selection');
      switchStatisticsView(btn.dataset.edNavSec || 'summary');
    });
  });

  root.querySelectorAll('[data-ed-jump-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('selection');
      switchStatisticsView(btn.dataset.edJumpSec || 'summary');
    });
  });

  root.querySelectorAll('[data-ed-open-txlist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const txTypeOpt = btn.dataset.edOpenTxlist;
      ui = {
        ...ui,
        ...(txTypeOpt === 'transfer' ? { analyticsTxType: 'transfer' } : {}),
        statsDetailSheet: { kind: 'txlist' }
      };
      render();
    });
  });

  root.querySelectorAll('[data-ed-open-all-cats]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsDetailSheet: { kind: 'all-categories' } };
      render();
    });
  });

  root.querySelectorAll('[data-ed-open-all-wallets]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsDetailSheet: { kind: 'all-wallets' } };
      render();
    });
  });

  root.querySelectorAll('[data-ed-open-wallet-balance]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsDetailSheet: { kind: 'wallet-balance' } };
      render();
    });
  });

  root.querySelectorAll('[data-ed-mw-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('selection');
      const id = btn.dataset.edMwToggle;
      if (!id) return;
      const cur = new Set(Array.isArray(ui.statsMwHiddenWallets) ? ui.statsMwHiddenWallets : []);
      const totalButtons = root.querySelectorAll('[data-ed-mw-toggle]').length;
      if (cur.has(id)) cur.delete(id);
      else if (totalButtons - cur.size > 1) cur.add(id);
      ui = { ...ui, statsMwHiddenWallets: [...cur] };
      render();
    });
  });

  // Subtle Apple tactile press micro-interaction for select dropdowns & editorial triggers (zero blue focus box)
  root.querySelectorAll('.ed-stats-page select, .ed-stats-page button, .ed-stats-page [role="button"]').forEach((el) => {
    el.addEventListener('pointerdown', () => {
      el.classList.add('is-pressing');
      clearTimeout(el.__pressTimer);
      el.__pressTimer = setTimeout(() => el.classList.remove('is-pressing'), 150);
    }, { passive: true });
    el.addEventListener('pointerup', () => el.classList.remove('is-pressing'), { passive: true });
    el.addEventListener('pointercancel', () => el.classList.remove('is-pressing'), { passive: true });
  });

  root.querySelectorAll('[data-ed-cf-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = Number(btn.dataset.edCfMonth || 0);
      if (!delta) return;
      const shifted = shiftMonth(ui, delta);
      ui = {
        ...shifted,
        analyticsFilter: { ...ui.analyticsFilter, startISO_A: '', endISO_A: '', startISO_B: '', endISO_B: '' }
      };
      render();
    });
  });

  root.querySelectorAll('[data-ed-cf-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsCfMetric: btn.dataset.edCfMetric || 'spending' };
      render();
    });
  });

  root.querySelectorAll('[data-ed-cf-scale]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsCfScale: btn.dataset.edCfScale || 'day' };
      render();
    });
  });

  root.querySelector('[data-ed-cf-compare-toggle]')?.addEventListener('click', () => {
    ui = { ...ui, statsCfCompare: ui.statsCfCompare === false };
    render();
  });

  root.querySelector('[data-ed-cf-compare-select]')?.addEventListener('change', (e) => {
    ui = { ...ui, statsCfCompareKey: e.currentTarget.value || 'prev' };
    render();
  });

  // Unified Smooth Widget Reorder (Dark/Light Highlight Pulse + FLIP + Smooth Exit) for Sorotan Periode
  const sorotanGrid = root.querySelector('[data-sorotan-grid]');
  if (sorotanGrid) {
    bindUnifiedWidgetReorder({
      gridEl: sorotanGrid,
      scopeEl: root.querySelector('#stats-sec-sorotan'),
      itemSelector: '[data-sorotan-drag-item]',
      idAttr: 'data-sorotan-drag-item',
      doneBtnSelector: '[data-action="toggle-sorotan-reorder"]',
      isReordering: Boolean(ui.statsSorotanReorder),
      onSuppressClick: (ms) => { root.__edSuppressInsightClickUntil = Date.now() + ms; },
      onEnterReorder: () => {
        ui = { ...ui, statsSorotanReorder: true };
        render();
      },
      onExitReorder: () => {
        ui = { ...ui, statsSorotanReorder: false };
        render();
      },
      onOrderCommit: async (nextOrder) => {
        domain = { ...domain, settings: { ...domain.settings, statsSorotanOrder: nextOrder } };
        await persistDomain();
      }
    });
  }

  // Long-press on Statistics Ringkasan KPI block opens Widget Customizer (no visible Atur Widget button)
  root.querySelectorAll('[data-stats-widget-hold]').forEach((blockEl) => {
    let holdTimer = null;
    let sx = 0;
    let sy = 0;
    let holding = false;
    const cancelHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      holding = false;
      blockEl.classList.remove('is-holding-pulse');
    };
    blockEl.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('button, input, select, a')) return;
      sx = e.clientX;
      sy = e.clientY;
      holding = true;
      blockEl.classList.add('is-holding-pulse');
      holdTimer = setTimeout(() => {
        if (!holding) return;
        cancelHold();
        triggerHaptic('medium');
        ui = { ...ui, statsWidgetConfigOpen: true, statsWidgetDraft: createStatsWidgetDraft(domain) };
        render();
      }, 520);
    });
    blockEl.addEventListener('pointermove', (e) => {
      if (holding && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) cancelHold();
    });
    blockEl.addEventListener('pointerup', cancelHold);
    blockEl.addEventListener('pointercancel', cancelHold);
  });

  root.querySelectorAll('[data-ed-insight]').forEach((card) => {
    const open = () => {
      if (ui.statsSorotanReorder) return;
      if (Date.now() < (root.__edSuppressInsightClickUntil || 0)) return;
      ui = { ...ui, statsDetailSheet: { kind: 'insight', id: card.dataset.edInsight } };
      render();
    };
    card.addEventListener('click', open);
    card.addEventListener('keydown', async (e) => {
      if (ui.statsSorotanReorder && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const id = card.dataset.edInsight;
        const order = resolveSorotanOrder(domain);
        const i = order.indexOf(id);
        const j = i + (e.key === 'ArrowUp' ? -1 : 1);
        if (i < 0 || j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        domain = { ...domain, settings: { ...domain.settings, statsSorotanOrder: order } };
        await persistDomain();
        render();
        return;
      }
      if (e.key === 'Escape' && ui.statsSorotanReorder) {
        ui = { ...ui, statsSorotanReorder: false };
        render();
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });

  root.querySelectorAll('[data-ed-cat-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.edCatTab || 'spending';
      if (ui.statsCatTab === nextTab) return;
      triggerHaptic('selection');
      const stageEl = root.querySelector('#stats-sec-category .ed-cat-stage');
      runGlobalViewTransition(stageEl, () => {
        ui = { ...ui, statsCatTab: nextTab, statsLocalCatId: '', statsCatSortOpen: false };
        render();
        return document.querySelector('#stats-sec-category .ed-cat-stage');
      });
    });
  });

  root.querySelector('[data-action="toggle-cat-sort-menu"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerHaptic('light');
    ui = { ...ui, statsCatSortOpen: !ui.statsCatSortOpen };
    render();
  });

  root.querySelectorAll('[data-ed-cat-sort-opt]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerHaptic('selection');
      ui = { ...ui, statsCatSort: btn.dataset.edCatSortOpt || 'amount', statsCatSortOpen: false };
      render();
    });
  });

  if (ui.statsCatSortOpen) {
    root.querySelector('#stats-sec-category')?.addEventListener('click', (e) => {
      if (e.target.closest('.urp-sort-wrap')) return;
      ui = { ...ui, statsCatSortOpen: false };
      render();
    });
  }

  root.querySelector('[data-ed-cat-sort]')?.addEventListener('change', (e) => {
    ui = { ...ui, statsCatSort: e.currentTarget.value || 'amount' };
    render();
  });

  root.querySelector('[data-ed-cat-filter-select]')?.addEventListener('change', (e) => {
    ui = { ...ui, statsLocalCatId: e.currentTarget.value || '' };
    render();
  });

  root.querySelector('[data-ed-cat-filter-reset]')?.addEventListener('click', () => {
    ui = { ...ui, statsLocalCatId: '' };
    render();
  });

  root.querySelectorAll('[data-ed-cat-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsLocalCatId: btn.dataset.edCatChip || '' };
      render();
    });
  });

  root.querySelectorAll('[data-ed-open-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsDetailSheet: { kind: 'category', catId: btn.dataset.edOpenCat, catTab: ui.statsCatTab || 'spending' } };
      render();
    });
  });

  root.querySelector('[data-ed-wallet-filter-select]')?.addEventListener('change', (e) => {
    ui = { ...ui, statsLocalWalletId: e.currentTarget.value || '' };
    render();
  });

  root.querySelector('[data-ed-wallet-filter-reset]')?.addEventListener('click', () => {
    ui = { ...ui, statsLocalWalletId: '' };
    render();
  });

  root.querySelectorAll('[data-ed-wallet-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui = { ...ui, statsLocalWalletId: btn.dataset.edWalletChip || '' };
      render();
    });
  });

  root.querySelectorAll('[data-ed-open-wallet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ui.statsWalletReorder) return;
      if (Date.now() < (root.__edSuppressWalletClickUntil || 0)) return;
      ui = { ...ui, statsDetailSheet: { kind: 'wallet', walletId: btn.dataset.edOpenWallet } };
      render();
    });
  });

  // Unified Smooth Widget Reorder for ALL Dompet widgets (Perubahan Saldo, wallet rows, Perpindahan Antar-Wallet)
  const walletGrid = root.querySelector('[data-wallet-grid]');
  if (walletGrid) {
    bindUnifiedWidgetReorder({
      gridEl: walletGrid,
      scopeEl: root.querySelector('#stats-sec-wallet'),
      itemSelector: '[data-wallet-drag-item]',
      idAttr: 'data-wallet-drag-item',
      doneBtnSelector: '[data-action="toggle-wallet-reorder"]',
      isReordering: Boolean(ui.statsWalletReorder),
      onSuppressClick: (ms) => { root.__edSuppressWalletClickUntil = Date.now() + ms; },
      onEnterReorder: () => {
        ui = { ...ui, statsWalletReorder: true };
        render();
      },
      onExitReorder: () => {
        ui = { ...ui, statsWalletReorder: false };
        render();
      },
      onOrderCommit: async (visibleKeys) => {
        const prevOrder = (domain.settings?.statsWalletOrder || [])
          .map((k) => (k === 'block:chart' || k === 'block:transfers' || String(k).startsWith('wallet:') ? String(k) : `wallet:${k}`))
          .filter((k) => !visibleKeys.includes(k));
        const restWalletKeys = (domain.accounts || [])
          .map((a) => `wallet:${a.id}`)
          .filter((k) => !visibleKeys.includes(k) && !prevOrder.includes(k));
        const nextOrder = [...visibleKeys, ...prevOrder, ...restWalletKeys];
        domain = { ...domain, settings: { ...domain.settings, statsWalletOrder: nextOrder } };
        await persistDomain();
      }
    });
  }

  root.querySelectorAll('[data-action="close-stats-detail-sheet"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.currentTarget.classList.contains('sheet-backdrop') && e.target !== e.currentTarget) return;
      ui = { ...ui, statsDetailSheet: null };
      render();
    });
  });

  root.querySelectorAll('[data-stats-range-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.statsRangePreset;
      const now = ui.today instanceof Date ? ui.today : new Date();
      const fmtIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (preset === 'this-month') {
        ui = {
          ...setMonthYear(ui, now.getFullYear(), now.getMonth()),
          settingsModal: null,
          analyticsFilter: { ...ui.analyticsFilter, startISO_A: '', endISO_A: '', startISO_B: '', endISO_B: '' }
        };
      } else if (preset === 'prev-month') {
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        ui = {
          ...setMonthYear(ui, prev.getFullYear(), prev.getMonth()),
          settingsModal: null,
          analyticsFilter: { ...ui.analyticsFilter, startISO_A: '', endISO_A: '', startISO_B: '', endISO_B: '' }
        };
      } else {
        const days = preset === '7d' ? 7 : 30;
        const endA = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startA = new Date(endA);
        startA.setDate(endA.getDate() - (days - 1));
        const endB = new Date(startA);
        endB.setDate(startA.getDate() - 1);
        const startB = new Date(endB);
        startB.setDate(endB.getDate() - (days - 1));
        ui = {
          ...ui,
          settingsModal: null,
          analyticsFilter: {
            ...ui.analyticsFilter,
            startISO_A: fmtIso(startA),
            endISO_A: fmtIso(endA),
            startISO_B: fmtIso(startB),
            endISO_B: fmtIso(endB)
          }
        };
      }
      render();
    });
  });

  bindStatisticsEditorialInteractions(root, {
    onOpenDaySheet: (pt) => {
      ui = { ...ui, statsDetailSheet: { kind: 'day', ...pt } };
      render();
    }
  });

  const curSearch = root.querySelector('#urp-currency-search');
  curSearch?.addEventListener('input', () => {
    ui = { ...ui, currencyQuery: curSearch.value };
    const listEl = root.querySelector('#urp-currency-list');
    if (listEl) {
      listEl.innerHTML = renderCurrencyListItems(domain, ui.currencyQuery);
      listEl.querySelectorAll('[data-select-currency]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          domain = { ...domain, settings: { ...domain.settings, currency: btn.dataset.selectCurrency } };
          await persistDomain();
          render();
        });
      });
    } else {
      render();
    }
  });

  root.querySelectorAll('[data-select-currency]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      domain = { ...domain, settings: { ...domain.settings, currency: btn.dataset.selectCurrency } };
      await persistDomain();
      render();
    });
  });

  root.querySelectorAll('[data-action="export-backup"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const payload = await exportBackupPayload(storage);
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `urp-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      ui = { ...ui, backupStatus: { ok: true, message: `Backup JSON berhasil diekspor (${payload.state.transactions.length} transaksi, ${payload.receipts.length} struk).` } };
      render();
    });
  });

  root.querySelector('[data-action="import-backup"]')?.addEventListener('click', () => {
    root.querySelector('#urp-backup-import-input')?.click();
  });

  root.querySelector('#urp-backup-import-input')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rawText = await readFileAsText(file);
      domain = await importBackupWithRollback(storage, rawText);
      lastPersistedDomain = JSON.parse(JSON.stringify(domain));
      await refreshReceipts();
      ui = { ...ui, backupStatus: { ok: true, message: `Restore berhasil (${domain.transactions.length} transaksi, ${receipts.length} struk).` } };
    } catch (err) {
      ui = { ...ui, backupStatus: { ok: false, message: `Restore gagal & di-rollback: ${err.message}` } };
    }
    render();
  });

  root.querySelector('#urp-enc-export-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const passphrase = String(fd.get('passphrase') || '');
    try {
      const encText = await exportEncryptedBackup(storage, passphrase);
      const blob = new Blob([encText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `urp-backup-${new Date().toISOString().slice(0, 10)}.urp.enc`;
      a.click();
      URL.revokeObjectURL(url);
      ui = { ...ui, backupStatus: { ok: true, message: 'Cadangan terkunci berhasil diekspor.' } };
    } catch (err) {
      ui = { ...ui, backupStatus: { ok: false, message: humanizeSyncError(err) } };
    }
    render();
  });

  root.querySelector('#urp-enc-restore-preview-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get('encFile');
    const passphrase = String(fd.get('passphrase') || '');
    if (!(file instanceof File)) return;
    try {
      const rawText = await readFileAsText(file);
      const preview = await inspectEncryptedBackup(rawText, passphrase);
      ui = {
        ...ui,
        encRestorePreview: preview,
        encRestoreDraft: { rawText, passphrase },
        backupStatus: { ok: true, message: 'File cadangan terverifikasi. Periksa pratinjau lalu konfirmasi pemulihan.' }
      };
    } catch (err) {
      ui = { ...ui, encRestorePreview: null, encRestoreDraft: null, backupStatus: { ok: false, message: humanizeSyncError(err) } };
    }
    render();
  });

  root.querySelector('[data-action="cancel-enc-restore"]')?.addEventListener('click', () => {
    ui = { ...ui, encRestorePreview: null, encRestoreDraft: null };
    render();
  });

  root.querySelector('[data-action="confirm-enc-restore"]')?.addEventListener('click', async () => {
    const draft = ui.encRestoreDraft;
    if (!draft) return;
    try {
      domain = await restoreEncryptedBackupWithRollback(storage, draft.rawText, draft.passphrase, { confirmed: true });
      lastPersistedDomain = JSON.parse(JSON.stringify(domain));
      await refreshReceipts();
      await refreshSyncUiState();
      ui = {
        ...ui,
        encRestorePreview: null,
        encRestoreDraft: null,
        backupStatus: { ok: true, message: `Pemulihan cadangan berhasil (${domain.transactions.length} transaksi, ${receipts.length} struk).` }
      };
    } catch (err) {
      ui = { ...ui, encRestorePreview: null, encRestoreDraft: null, backupStatus: { ok: false, message: humanizeSyncError(err) } };
    }
    render();
  });

  root.querySelector('[data-action="migrate-legacy"]')?.addEventListener('click', async () => {
    const res = await migrateLegacyLocalStorage(storage);
    domain = await storage.loadState();
    lastPersistedDomain = JSON.parse(JSON.stringify(domain));
    await refreshReceipts();
    ui = {
      ...ui,
      backupStatus: res.migrated
        ? { ok: true, message: `Migrasi legacy berhasil (${res.count} transaksi diimpor ke IndexedDB).` }
        : { ok: false, message: `Tidak ada migrasi dilakukan (${res.reason}).` }
    };
    render();
  });

  root.querySelector('[data-action="ask-reset-all-data"]')?.addEventListener('click', () => {
    ui = { ...ui, confirmResetData: true };
    render();
  });

  root.querySelector('[data-action="cancel-reset-all-data"]')?.addEventListener('click', () => {
    ui = { ...ui, confirmResetData: false };
    render();
  });

  root.querySelector('[data-action="confirm-reset-all-data"]')?.addEventListener('click', async () => {
    for (const r of receipts) {
      await storage.deleteBlob(r.id);
    }
    domain = createEmptyState();
    await persistDomain();
    ui = { ...ui, confirmResetData: false, backupStatus: { ok: true, message: 'Semua data lokal & struk telah dihapus bersih.' } };
    render();
  });

  // Zero-Friction Google Account, Pairing & Unified Sync handlers
  root.querySelector('[data-action="google-signin"]')?.addEventListener('click', () => {
    void runZeroFrictionGoogleLogin({ fromWelcome: false });
  });

  root.querySelector('[data-action="cancel-account-switch-wipe"]')?.addEventListener('click', () => {
    ui = { ...ui, accountSwitchBlocked: false };
    render();
  });

  root.querySelector('[data-action="confirm-account-switch-wipe"]')?.addEventListener('click', async () => {
    if (!googleAuth) return;
    stopPairingPoll();
    detachFirestoreTransport();
    vaultManager?.lock();
    await googleAuth.resetAccountBindingForSwitch({
      confirmWipe: true,
      onWipeLocal: async () => {
        for (const r of receipts) await storage.deleteBlob(r.id);
        if (typeof storage.resetSyncStateForRestore === 'function') {
          await storage.resetSyncStateForRestore();
        }
        domain = createEmptyState();
        await storage.saveState(domain);
        lastPersistedDomain = JSON.parse(JSON.stringify(domain));
        await refreshReceipts();
      }
    });
    await refreshSyncUiState();
    ui = {
      ...ui,
      accountSwitchBlocked: false,
      devicePairingSession: null,
      incomingPairingRequests: [],
      pendingRecoveryKey: null,
      backupStatus: { ok: true, message: 'Data lokal dibersihkan. Silakan login dengan akun Google baru.' }
    };
    render();
  });

  root.querySelector('[data-action="google-signout"]')?.addEventListener('click', async () => {
    if (!googleAuth) return;
    stopPairingPoll();
    detachFirestoreTransport();
    vaultManager?.lock();
    await googleAuth.signOut({ revoke: true });
    await refreshSyncUiState();
    ui = {
      ...ui,
      devicePairingSession: null,
      incomingPairingRequests: [],
      pendingRecoveryKey: null,
      encRestoreDraft: null,
      encRestorePreview: null,
      backupStatus: { ok: true, message: 'Berhasil keluar dari akun Google. Data di perangkat tetap tersimpan.' }
    };
    render();
  });

  root.querySelectorAll('[data-action="cancel-device-pairing"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const session = ui.devicePairingSession;
      stopPairingPoll();
      if (session?.reqPath && syncCoordinator?.transport?.deletePairingFile) {
        await syncCoordinator.transport.deletePairingFile(session.reqPath).catch(() => {});
      }
      ui = {
        ...ui,
        devicePairingSession: null,
        legacyAccountUnlockAvailable: false,
        welcomeError: null
      };
      render();
    });
  });

  root.querySelectorAll('[data-dismiss-pairing-req]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const requestId = btn.dataset.dismissPairingReq;
      const req = ui.incomingPairingRequests.find((r) => r.requestId === requestId);
      if (req?.path && syncCoordinator?.transport?.deletePairingFile) {
        await syncCoordinator.transport.deletePairingFile(req.path).catch(() => {});
      }
      ui = {
        ...ui,
        incomingPairingRequests: ui.incomingPairingRequests.filter((r) => r.requestId !== requestId)
      };
      render();
    });
  });

  root.querySelectorAll('[data-approve-pairing-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!vaultManager || !syncCoordinator?.transport) return;
      const requestId = form.dataset.approvePairingForm;
      const req = ui.incomingPairingRequests.find((r) => r.requestId === requestId);
      if (!req) return;
      const fd = new FormData(form);
      const code6 = String(fd.get('code6') || '').trim();
      try {
        await ensureLegacyKeyAutoUpgrade();
        await submitDevicePairingApproval({
          transport: syncCoordinator.transport,
          vaultManager,
          requestPayload: req,
          code6
        });
        ui = {
          ...ui,
          incomingPairingRequests: ui.incomingPairingRequests.filter((r) => r.requestId !== requestId),
          backupStatus: { ok: true, message: 'Perangkat baru berhasil dihubungkan.' }
        };
        triggerHaptic('success');
        showStatusToast('Perangkat baru berhasil dihubungkan.', 'success');
      } catch (err) {
        triggerHaptic('warning');
        ui = { ...ui, backupStatus: { ok: false, message: humanizeSyncError(err) } };
        showStatusToast(humanizeSyncError(err), 'error');
      }
      render();
    });
  });

  const runUnifiedSyncFlow = async () => {
    if (!googleAuth || !syncCoordinator || !autoSync) return;
    const preCloud = googleAuth.getState();
    // Preserve Safari/iOS user-gesture activation synchronously before any await
    let pendingAuthPromise = null;
    if (!preCloud.identity || !preCloud.syncEnabled || !googleAuth.isDriveTokenValid()) {
      pendingAuthPromise = googleAuth.signInWithGoogleAndSync({ forceConsent: false });
    }
    try {
      if (pendingAuthPromise) {
        await pendingAuthPromise;
        await waitForForeground();
      }
      if (!googleAuth.getState().syncEnabled) {
        await googleAuth.setSyncEnabled(true);
      }
      if (!googleAuth.isDriveTokenValid()) {
        await googleAuth.authorizeDriveAppData({ forceConsent: false });
        await waitForForeground();
      }
      if (vaultManager?.lockState !== 'unlocked') {
        await ensureVaultAndSyncAfterGoogleAuth({ fromWelcome: false });
        return;
      }
      await checkIncomingPairingRequests();
      await autoSync.runSync({ reason: 'manual', force: true });
    } catch (err) {
      const friendly = humanizeSyncError(err);
      await refreshSyncUiState();
      triggerHaptic('warning');
      ui = {
        ...ui,
        accountSwitchBlocked: err?.code === 'ACCOUNT_SWITCH_BLOCKED',
        backupStatus: { ok: false, message: friendly }
      };
      showStatusToast(friendly, 'error');
      render();
    }
  };

  root.querySelectorAll('[data-action="unified-sync"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void runUnifiedSyncFlow();
    });
  });

  root.querySelectorAll('[data-resolve-conflict]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!syncCoordinator) return;
      const cid = btn.dataset.resolveConflict;
      const choice = btn.dataset.conflictChoice;
      try {
        domain = await syncCoordinator.resolveConflict(cid, choice);
        lastPersistedDomain = JSON.parse(JSON.stringify(domain));
        await refreshReceipts();
        await refreshSyncUiState();
        ui = { ...ui, backupStatus: { ok: true, message: 'Perubahan data telah disimpan.' } };
        if (autoSync) {
          autoSync.schedulePush({ reason: 'conflict-resolved', immediate: true });
        }
      } catch (err) {
        ui = { ...ui, backupStatus: { ok: false, message: humanizeSyncError(err) } };
      }
      render();
    });
  });

  // Receipts multi-select & detail modal
  root.querySelector('[data-action="toggle-receipt-select"]')?.addEventListener('click', () => {
    ui = {
      ...ui,
      receiptSelectMode: !ui.receiptSelectMode,
      selectedReceiptIds: [],
      detailReceiptId: null
    };
    render();
  });

  root.querySelectorAll('[data-receipt-tap]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = btn.dataset.receiptTap;
      if (ui.receiptSelectMode) {
        const set = new Set(ui.selectedReceiptIds);
        if (set.has(rid)) set.delete(rid);
        else set.add(rid);
        ui = { ...ui, selectedReceiptIds: Array.from(set) };
      } else {
        ui = { ...ui, detailReceiptId: rid };
      }
      render();
    });
  });

  root.querySelector('[data-action="close-receipt-detail"]')?.addEventListener('click', (e) => {
    if (e.currentTarget.classList.contains('sheet-backdrop') && e.target !== e.currentTarget) return;
    ui = { ...ui, detailReceiptId: null };
    render();
  });

  root.querySelector('[data-action="delete-selected-receipts"]')?.addEventListener('click', async () => {
    const toDel = new Set(ui.selectedReceiptIds);
    for (const rid of toDel) {
      await storage.deleteBlob(rid);
      if (typeof storage.deleteReceiptSyncState === 'function') await storage.deleteReceiptSyncState(rid);
    }
    domain = {
      ...domain,
      transactions: domain.transactions.map((tx) => ({
        ...tx,
        receiptIds: (tx.receiptIds || []).filter((id) => !toDel.has(id))
      }))
    };
    ui = { ...ui, receiptSelectMode: false, selectedReceiptIds: [] };
    await persistDomain();
    render();
  });

  root.querySelectorAll('[data-delete-receipt-blob]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const rid = btn.dataset.deleteReceiptBlob;
      await storage.deleteBlob(rid);
      if (typeof storage.deleteReceiptSyncState === 'function') await storage.deleteReceiptSyncState(rid);
      domain = {
        ...domain,
        transactions: domain.transactions.map((tx) => ({
          ...tx,
          receiptIds: (tx.receiptIds || []).filter((id) => id !== rid)
        }))
      };
      ui = { ...ui, detailReceiptId: null };
      await persistDomain();
      render();
    });
  });
}

function bindEvents(root) {
  root.querySelectorAll('[data-tab-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.tabBtn;
      const mappedNav = nextTab === 'pengaturan' ? 'settings' : nextTab === 'mencari' ? 'search' : 'calendar';
      triggerHaptic('light');
      ui = { ...setActiveTab(ui, nextTab), activeNav: mappedNav, monthPickerOpen: false, daySheetISO: null };
      render();
      root.querySelector('.urp-main')?.scrollTo?.(0, 0);
    });
  });

  root.querySelectorAll('[data-action="toggle-hide-balances"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('light');
      ui = { ...ui, hideBalances: !ui.hideBalances };
      render();
    });
  });

  root.querySelector('[data-action="undo-delete-tx"]')?.addEventListener('click', async () => {
    const snap = ui.undoToast?.tx;
    if (!snap) return;
    if (ui.undoToast?.timerId) clearTimeout(ui.undoToast.timerId);
    domain = addTransaction(domain, snap).state;
    ui = { ...ui, undoToast: null, recentTxId: snap.id };
    triggerHaptic('success');
    await persistDomain();
    render();
  });

  root.querySelector('[data-action="dismiss-undo-toast"]')?.addEventListener('click', () => {
    if (ui.undoToast?.timerId) clearTimeout(ui.undoToast.timerId);
    ui = { ...ui, undoToast: null };
    render();
  });

  root.querySelectorAll('[data-edit-tx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.justSwiped === '1') {
        delete btn.dataset.justSwiped;
        return;
      }
      openEditTransaction(btn.dataset.editTx);
    });
    if (btn.classList.contains('tx-row-flat')) {
      bindSwipeToDelete(btn, () => {
        const target = domain.transactions.find((t) => t.id === btn.dataset.editTx);
        if (target) {
          btn.style.transition = '';
          btn.style.transform = '';
          btn.classList.remove('is-swiping-delete');
          ui = { ...ui, deleteConfirmTx: JSON.parse(JSON.stringify(target)) };
          render();
        }
      });
    }
  });

  root.querySelectorAll('[data-action="cancel-delete-tx"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('confirm-backdrop') && e.target !== el) return;
      ui = { ...ui, deleteConfirmTx: null };
      render();
    });
  });

  root.querySelector('[data-action="confirm-delete-tx"]')?.addEventListener('click', async (e) => {
    const txId = e.currentTarget.dataset.txId;
    ui = { ...ui, deleteConfirmTx: null };
    if (txId) {
      await triggerUndoDelete(txId);
    } else {
      render();
    }
  });

  const manualHandle = root.querySelector('[data-sheet-handle="manual"]');
  const manualSheet = root.querySelector('.manual-modal--spendlimit');
  if (manualHandle && manualSheet) {
    bindSheetDragGesture(manualHandle, manualSheet, {
      expandable: true,
      onClose: () => {
        requestCloseManualModal(root);
      },
      onExpandChange: (exp) => {
        if (ui.manualModal) {
          ui = { ...ui, manualModal: { ...ui.manualModal, expanded: exp } };
          render();
        }
      }
    });
  }

  const dayHandle = root.querySelector('[data-sheet-handle="day"]');
  const daySheet = root.querySelector('.day-sheet');
  if (dayHandle && daySheet) {
    bindSheetDragGesture(dayHandle, daySheet, {
      onClose: () => {
        ui = { ...ui, daySheetISO: null };
        render();
      }
    });
  }

  bindTransactionsEvents(root);
  bindWalletCardEvents(root);
  bindManualModalEvents(root);
  bindSearchEvents(root);
  bindSettingsEvents(root);
}

function buildCardPerimeterPath(w, h, r, inset = 2) {
  const maxR = Math.max(4, Math.min(r - inset, (w - inset * 2) / 2, (h - inset * 2) / 2));
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  return `M ${(x0 + maxR).toFixed(1)} ${y0.toFixed(1)} ` +
    `H ${(x1 - maxR).toFixed(1)} A ${maxR} ${maxR} 0 0 1 ${x1.toFixed(1)} ${(y0 + maxR).toFixed(1)} ` +
    `V ${(y1 - maxR).toFixed(1)} A ${maxR} ${maxR} 0 0 1 ${(x1 - maxR).toFixed(1)} ${y1.toFixed(1)} ` +
    `H ${(x0 + maxR).toFixed(1)} A ${maxR} ${maxR} 0 0 1 ${x0.toFixed(1)} ${(y1 - maxR).toFixed(1)} ` +
    `V ${(y0 + maxR).toFixed(1)} A ${maxR} ${maxR} 0 0 1 ${(x0 + maxR).toFixed(1)} ${y0.toFixed(1)} Z`;
}

let activeWalletResizeObserver = null;
let walletReorderLock = false;
let walletReorderTimer = null;
let walletReorderInterrupt = null;
let ccCloseGeneration = 0;

function buildLightningBranchPath(x, y, w, h, tick) {
  const cx = w / 2;
  const cy = h / 2;
  const vx = cx - x;
  const vy = cy - y;
  const dist = Math.hypot(vx, vy) || 1;
  const nx = vx / dist;
  const ny = vy / dist;
  const px = -ny;
  const py = nx;
  const s1 = tick % 2 === 0 ? 1 : -1;
  const midX = x + nx * 6 + px * 3.5 * s1;
  const midY = y + ny * 6 + py * 3.5 * s1;
  const endX = x + nx * 12 - px * 2.5 * s1;
  const endY = y + ny * 12 - py * 2.5 * s1;
  const forkX = midX + nx * 4 + px * 5 * s1;
  const forkY = midY + ny * 4 + py * 5 * s1;
  return `M ${x.toFixed(1)} ${y.toFixed(1)} L ${midX.toFixed(1)} ${midY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)} M ${midX.toFixed(1)} ${midY.toFixed(1)} L ${forkX.toFixed(1)} ${forkY.toFixed(1)}`;
}

function bindWalletCardEvents(root) {
  if (activeWalletResizeObserver) {
    activeWalletResizeObserver.disconnect();
    activeWalletResizeObserver = null;
  }
  const frontCard = root.querySelector('.urp-wallet-card[data-depth="0"]');
  if (frontCard) {
    const HOLD_DURATION_MS = 380;
    const HOLD_FLASH_MS = 0;
    const HOLD_VISUAL_DELAY_MS = 130;
    const TAP_MAX_MS = 360;
    const stackEl = root.querySelector('.urp-wallet-stack');
    const totalStackCards = root.querySelectorAll('.urp-wallet-card').length;
    const svgEl = frontCard.querySelector('.wc-energy-svg');
    const glowPath = frontCard.querySelector('.wc-energy-glow');
    const corePath = frontCard.querySelector('.wc-energy-core');
    const sparkPath = frontCard.querySelector('.wc-energy-spark');
    const branchPath = frontCard.querySelector('.wc-energy-branch');
    const headDot = frontCard.querySelector('.wc-energy-head');

    let startX = 0;
    let startY = 0;
    let dx = 0;
    let downTs = 0;
    let active = false;
    let moved = false;
    let longFired = false;
    let pointerCaptured = false;
    let timer = null;
    let holdVisualTimer = null;
    let flashTimer = null;
    let rafId = null;
    let cardW = 344;
    let cardH = 199;
    let totalLen = 1018;
    let edgeInset = 1.5;
    let cornerRadius = 21;
    let currentProgress = 0;
    let branchTick = 0;
    let lastBranchTs = 0;

    const syncPerimeterGeometry = () => {
      const rect = typeof frontCard.getBoundingClientRect === 'function'
        ? frontCard.getBoundingClientRect()
        : { width: 346, height: 201 };
      const w = frontCard.clientWidth || Math.max(1, Math.round(rect.width) - 2) || 344;
      const h = frontCard.clientHeight || Math.max(1, Math.round(rect.height) - 2) || 199;
      let outerR = 22;
      if (typeof getComputedStyle === 'function') {
        const cs = getComputedStyle(frontCard);
        outerR = parseFloat(cs.borderTopLeftRadius || cs.borderRadius) || 22;
      }
      const r = Math.max(4, Math.min(outerR - 1, Math.floor(Math.min(w, h) / 2) - 2));
      cardW = w;
      cardH = h;
      cornerRadius = r;
      const d = buildCardPerimeterPath(w, h, r, edgeInset);
      if (svgEl) {
        svgEl.setAttribute('width', String(w));
        svgEl.setAttribute('height', String(h));
        svgEl.style.width = `${w}px`;
        svgEl.style.height = `${h}px`;
        svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
        svgEl.setAttribute('preserveAspectRatio', 'none');
      }
      for (const pEl of [glowPath, corePath, sparkPath]) {
        if (pEl) pEl.setAttribute('d', d);
      }
      totalLen = typeof corePath?.getTotalLength === 'function' ? corePath.getTotalLength() : 2 * (w + h);
      const lenStr = totalLen.toFixed(2);
      const offStr = (totalLen * (1 - currentProgress)).toFixed(2);
      for (const pEl of [glowPath, corePath, sparkPath]) {
        if (pEl) {
          pEl.style.strokeDasharray = lenStr;
          pEl.style.strokeDashoffset = offStr;
        }
      }
      frontCard.dataset.perimeterW = String(Math.round(w));
      frontCard.dataset.perimeterH = String(Math.round(h));
      frontCard.dataset.perimeterR = String(Math.round(r));
      frontCard.dataset.perimeterLen = String(Math.round(totalLen));
    };

    syncPerimeterGeometry();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => syncPerimeterGeometry());
    }
    if (typeof ResizeObserver === 'function') {
      activeWalletResizeObserver = new ResizeObserver(() => {
        syncPerimeterGeometry();
      });
      activeWalletResizeObserver.observe(frontCard);
    }

    const resetHoldVisual = () => {
      currentProgress = 0;
      const lenStr = totalLen.toFixed(2);
      for (const pEl of [glowPath, corePath, sparkPath]) {
        if (pEl) {
          pEl.style.strokeDasharray = lenStr;
          pEl.style.strokeDashoffset = lenStr;
        }
      }
      if (sparkPath) sparkPath.style.opacity = '0';
      if (branchPath) {
        branchPath.setAttribute('d', '');
        branchPath.style.opacity = '0';
      }
      if (headDot) {
        headDot.style.opacity = '0';
        headDot.setAttribute('cx', String(Math.round(cornerRadius)));
        headDot.setAttribute('cy', String(edgeInset));
      }
      delete frontCard.dataset.holdProgress;
      frontCard.classList.remove('is-holding', 'is-charged');
    };

    const clearHold = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (holdVisualTimer) {
        clearTimeout(holdVisualTimer);
        holdVisualTimer = null;
      }
      if (flashTimer) {
        clearTimeout(flashTimer);
        flashTimer = null;
      }
      if (rafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      resetHoldVisual();
    };

    const openCustomCardForFront = (preSnap = null) => {
      ccCloseGeneration += 1;
      longFired = true;
      active = false;
      clearHold();
      triggerHaptic('medium');
      const wid = frontCard.dataset.walletCardId || null;
      const snap = preSnap?.rect ? preSnap : captureCardSnapshot(frontCard);
      let activeProxy = preSnap?.activeProxy || null;
      let handedScrim = preSnap?.scrimEl || null;
      const scrimStartOp = Number.isFinite(preSnap?.scrimOpacity) ? preSnap.scrimOpacity : 0;
      if (!activeProxy && snap.rect && snap.rect.width > 0 && snap.rect.height > 0 && !prefersReducedMotion()) {
        activeProxy = createPullMorphProxy();
        handedScrim = pullScrim;
        pullProxy = null;
        pullScrim = null;
        pullScrimOp = 0;
        pullHorizLayer = null;
        pullVertLayer = null;
        pullBaseRect = null;
      }
      const landingMs = Number.isFinite(preSnap?.landingMs) ? preSnap.landingMs : (preSnap?.activeProxy ? 430 : 520);
      const fromPulled = Boolean(activeProxy || preSnap?.rect);
      const targetAcc = (domain.accounts || []).find((a) => a.id === wid);
      const artId = targetAcc?.cardArtId || '';
      const matchedArt = artId ? CARD_ART_ASSETS.find((a) => a.id === artId) : null;
      const initialCat = matchedArt ? matchedArt.category : 'metal';
      ui = {
        ...ui,
        walletManageOpen: true,
        walletDetailId: null,
        editingWalletId: wid,
        customCardViewMode: 'slate',
        slateSkinTrayOpen: false,
        slateSkinCat: initialCat,
        customCardDraft: createCustomCardDraft(domain, wid)
      };
      render();
      if (prefersReducedMotion() || !snap.rect || snap.rect.width <= 0 || snap.rect.height <= 0) {
        if (activeProxy?.remove) activeProxy.remove();
        if (handedScrim?.remove) handedScrim.remove();
        return;
      }
      const sheetEl = root.querySelector('#urp-custom-card-sheet');
      const activeVcard = root.querySelector('.cc-slate-vcard.is-active')
        || (wid ? root.querySelector(`[data-slate-pick="${wid}"]`) : null);
      const backdropEl = sheetEl?.closest('.sheet-backdrop');
      const track = root.querySelector('[data-slate-track]');
      if (track && activeVcard) {
        track.scrollLeft = Math.max(0, activeVcard.offsetLeft - (track.clientWidth - activeVcard.offsetWidth) / 2);
      }
      const toRect = activeVcard && typeof activeVcard.getBoundingClientRect === 'function'
        ? activeVcard.getBoundingClientRect()
        : null;

      if (backdropEl && typeof backdropEl.animate === 'function') {
        backdropEl.animate(
          [{ opacity: fromPulled ? Math.max(0.08, scrimStartOp) : 0 }, { opacity: 1 }],
          { duration: Math.round(landingMs * 0.90), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' }
        );
      }
      if (handedScrim?.remove) handedScrim.remove();

      if (sheetEl && typeof sheetEl.animate === 'function') {
        sheetEl.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 34px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: Math.round(landingMs * 0.94), easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }
        );
      }
      [
        ['.cc-sticky-chrome', Math.round(landingMs * 0.08), Math.round(landingMs * 0.72), -6],
        ['.cc-slate-hero-name', Math.round(landingMs * 0.14), Math.round(landingMs * 0.74), 10],
        ['.cc-slate-hero-sub', Math.round(landingMs * 0.20), Math.round(landingMs * 0.74), 10],
        ['.cc-slate-bottom-dock', Math.round(landingMs * 0.20), Math.round(landingMs * 0.76), 14]
      ].forEach(([sel, delay, dur, offsetY]) => {
        const el = sheetEl?.querySelector(sel);
        if (!el || typeof el.animate !== 'function') return;
        el.animate(
          [
            { opacity: 0, transform: `translate3d(0, ${offsetY}px, 0)` },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: dur, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }
        );
      });

      if (track && activeVcard) {
        const vcards = Array.from(track.querySelectorAll('.cc-slate-vcard'));
        const actIdx = vcards.indexOf(activeVcard);
        vcards.forEach((el, idx) => {
          if (el === activeVcard || typeof el.animate !== 'function') return;
          if (actIdx >= 0 && Math.abs(idx - actIdx) > 2) return;
          const dir = idx < actIdx ? 1 : -1;
          el.animate(
            [
              { opacity: 0, transform: `translate3d(${dir * 28}px, 0, 0) scale(0.93)` },
              { opacity: 0.62, transform: 'translate3d(0, 0, 0) scale(1)' }
            ],
            { duration: Math.round(landingMs * 0.78), delay: Math.round(landingMs * 0.20), easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'backwards' }
          );
        });
      }

      if (activeVcard && toRect && toRect.width > 0 && toRect.height > 0) {
        activeVcard.style.transition = 'none';
        activeVcard.style.opacity = '0';
        morphCardBetweenRects({
          fromEl: frontCard,
          fromRect: snap.rect,
          toEl: activeVcard,
          toRect,
          activeProxy,
          durationMs: landingMs
        });
      } else {
        if (activeProxy?.remove) activeProxy.remove();
      }
    };

    let pullDownActive = false;
    let pullLastY = 0;
    let pullLastTs = 0;
    let pullVy = 0;
    let pullCurrentY = 0;
    let pullBaseRect = null;
    let pullProxy = null;
    let pullScrim = null;
    let pullScrimOp = 0;
    let pullHorizLayer = null;
    let pullVertLayer = null;
    let pullRafId = null;

    const cleanupPullProxy = () => {
      if (pullRafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(pullRafId);
        pullRafId = null;
      }
      if (pullProxy) {
        pullProxy.remove();
        pullProxy = null;
      }
      if (pullScrim) {
        pullScrim.remove();
        pullScrim = null;
      }
      pullScrimOp = 0;
      pullHorizLayer = null;
      pullVertLayer = null;
      pullBaseRect = null;
    };

    const createPullMorphProxy = () => {
      if (!frontCard || typeof document === 'undefined' || !document.body) return null;
      document.body.querySelectorAll('.urp-pull-morph-proxy, .urp-pull-scrim').forEach((n) => n.remove());
      const r = frontCard.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      pullBaseRect = r;

      const scrim = document.createElement('div');
      scrim.className = 'urp-pull-scrim';
      document.body.appendChild(scrim);
      pullScrim = scrim;
      pullScrimOp = 0;

      const proxy = document.createElement('div');
      const cardStyleAttr = frontCard.getAttribute('style') || '';
      proxy.className = `${frontCard.className} urp-pull-morph-proxy`;
      proxy.setAttribute('style', cardStyleAttr);
      Object.assign(proxy.style, {
        position: 'fixed',
        zIndex: '9999',
        left: `${r.left.toFixed(1)}px`,
        top: `${r.top.toFixed(1)}px`,
        width: `${r.width.toFixed(1)}px`,
        height: `${r.height.toFixed(1)}px`,
        margin: '0',
        padding: '0',
        borderRadius: '22px',
        pointerEvents: 'none',
        overflow: 'hidden',
        transition: 'none',
        transform: 'translate3d(0, 0, 0)',
        opacity: '1',
        boxSizing: 'border-box'
      });

      const artNode = frontCard.querySelector('.wc-art');
      if (artNode && typeof artNode.cloneNode === 'function') {
        const artClone = artNode.cloneNode(true);
        if (artClone.style) {
          artClone.style.objectFit = artClone.classList?.contains('wc-art-photo') ? 'cover' : 'fill';
          artClone.style.width = '100%';
          artClone.style.height = '100%';
        }
        proxy.appendChild(artClone);
      }

      const hLayer = document.createElement('div');
      hLayer.setAttribute('data-proxy-horiz', '1');
      Object.assign(hLayer.style, {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: `${r.width.toFixed(1)}px`,
        height: `${r.height.toFixed(1)}px`,
        transform: 'translate3d(-50%, -50%, 0)',
        padding: '18px 20px 16px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '1'
      });
      ['.wc-top-row', '.wc-mid-row', '.wc-bot-row'].forEach((sel) => {
        const row = frontCard.querySelector(sel);
        if (row && typeof row.cloneNode === 'function') {
          hLayer.appendChild(row.cloneNode(true));
        }
      });

      const vLayer = document.createElement('div');
      vLayer.setAttribute('data-proxy-vert', '1');
      Object.assign(vLayer.style, {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: '224px',
        height: '344px',
        transform: 'translate3d(-50%, -50%, 0)',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '1',
        opacity: '0'
      });
      const iconClone = frontCard.querySelector('.wc-icon-badge')?.cloneNode(true);
      const chipClone = frontCard.querySelector('.wc-chip')?.cloneNode(true);
      const vTop = document.createElement('div');
      vTop.className = 'cc-slate-vtop';
      if (iconClone) vTop.appendChild(iconClone);
      if (chipClone) vTop.appendChild(chipClone);

      const vMid = document.createElement('div');
      vMid.className = 'cc-slate-vmid';
      const vType = document.createElement('div');
      vType.className = 'cc-slate-vtype';
      vType.textContent = frontCard.querySelector('.wc-sub')?.textContent || '';
      const vName = document.createElement('div');
      vName.className = 'cc-slate-vname';
      vName.textContent = frontCard.querySelector('.wc-name')?.textContent || '';
      vMid.append(vType, vName);

      const vBot = document.createElement('div');
      vBot.className = 'cc-slate-vbot';
      const vBalLbl = document.createElement('div');
      vBalLbl.className = 'wc-bal-label';
      vBalLbl.textContent = 'Saldo Dompet';
      const vBalVal = document.createElement('div');
      vBalVal.className = 'cc-slate-vbal tabular-nums';
      vBalVal.textContent = frontCard.querySelector('.wc-bal-val')?.textContent || '';
      vBot.append(vBalLbl, vBalVal);

      vLayer.append(vTop, vMid, vBot);
      proxy.append(hLayer, vLayer);
      document.body.appendChild(proxy);

      frontCard.style.transition = 'none';
      frontCard.style.opacity = '0';
      pullProxy = proxy;
      pullHorizLayer = hLayer;
      pullVertLayer = vLayer;
      return proxy;
    };

    const applyPullFrame = () => {
      pullRafId = null;
      if (!pullDownActive || !pullProxy || !pullBaseRect) return;
      const rawP = Math.max(0, pullCurrentY / 135);
      const p = rawP <= 1 ? rawP : Math.min(1.06, 1 + (rawP - 1) * 0.16);
      const shapeP = Math.min(1, p);
      const curW = pullBaseRect.width + (224 - pullBaseRect.width) * shapeP;
      const curH = pullBaseRect.height + (344 - pullBaseRect.height) * p;
      const curLeft = pullBaseRect.left + (pullBaseRect.width - curW) / 2;
      const curTop = pullBaseRect.top + p * 54;
      const curRadius = 22 + 2 * shapeP;

      pullProxy.style.left = `${curLeft.toFixed(1)}px`;
      pullProxy.style.top = `${curTop.toFixed(1)}px`;
      pullProxy.style.width = `${curW.toFixed(1)}px`;
      pullProxy.style.height = `${curH.toFixed(1)}px`;
      pullProxy.style.borderRadius = `${curRadius.toFixed(1)}px`;

      if (pullHorizLayer) {
        pullHorizLayer.style.opacity = String(Math.max(0, 1 - shapeP * 2.2).toFixed(3));
      }
      if (pullVertLayer) {
        pullVertLayer.style.opacity = String(Math.max(0, Math.min(1, (shapeP - 0.45) / 0.52)).toFixed(3));
      }
      if (pullScrim) {
        pullScrimOp = Math.min(0.62, shapeP * 0.58);
        pullScrim.style.opacity = pullScrimOp.toFixed(3);
      }
      const backOp = String(Math.max(0.18, 1 - shapeP * 0.72).toFixed(3));
      if (depth1Card) depth1Card.style.opacity = backOp;
      if (depth2Card) depth2Card.style.opacity = backOp;
    };

    frontCard.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('button')) return;
      if (walletReorderLock) {
        if (typeof walletReorderInterrupt === 'function') {
          const sx = e.clientX;
          const sy = e.clientY;
          walletReorderInterrupt();
          if (typeof window !== 'undefined') {
            const onInterruptedUp = (upEv) => {
              window.removeEventListener('pointerup', onInterruptedUp, true);
              window.removeEventListener('pointercancel', onInterruptedCancel, true);
              const movedDist = Math.hypot((upEv?.clientX ?? sx) - sx, (upEv?.clientY ?? sy) - sy);
              if (movedDist < 12 && !(upEv?.target && upEv.target.closest && upEv.target.closest('button'))) {
                const freshFront = root.querySelector('.urp-wallet-card[data-depth="0"]');
                if (freshFront) freshFront.dispatchEvent(new CustomEvent('urp:cycle-next'));
              }
            };
            const onInterruptedCancel = () => {
              window.removeEventListener('pointerup', onInterruptedUp, true);
              window.removeEventListener('pointercancel', onInterruptedCancel, true);
            };
            window.addEventListener('pointerup', onInterruptedUp, { capture: true, once: true });
            window.addEventListener('pointercancel', onInterruptedCancel, { capture: true, once: true });
          }
        }
        return;
      }
      startX = e.clientX;
      startY = e.clientY;
      pullLastY = e.clientY;
      pullLastTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      pullVy = 0;
      pullCurrentY = 0;
      pullDownActive = false;
      dx = 0;
      downTs = pullLastTs;
      active = true;
      moved = false;
      longFired = false;
      pointerCaptured = false;
      currentProgress = 0;

      frontCard.classList.remove('is-holding', 'is-charged');
      frontCard.dataset.holdProgress = '0';
      frontCard.dataset.holdTargetMs = String(HOLD_DURATION_MS);

      timer = setTimeout(() => {
        if (!active || moved || longFired) return;
        currentProgress = 1;
        frontCard.dataset.holdProgress = '100';
        openCustomCardForFront();
      }, HOLD_DURATION_MS);
    });

    const depth1Card = root.querySelector('.urp-wallet-card[data-depth="1"]');
    const depth2Card = root.querySelector('.urp-wallet-card[data-depth="2"]');
    const resetBackCardsParallax = (animateBack = false) => {
      if (pullProxy && pullBaseRect && animateBack && typeof pullProxy.animate === 'function') {
        const proxyRef = pullProxy;
        const scrimRef = pullScrim;
        const hRef = pullHorizLayer;
        const vRef = pullVertLayer;
        const target = pullBaseRect;
        pullProxy = null;
        pullScrim = null;
        pullScrimOp = 0;
        pullHorizLayer = null;
        pullVertLayer = null;
        pullBaseRect = null;
        if (scrimRef && typeof scrimRef.animate === 'function') {
          scrimRef.animate([{ opacity: scrimRef.style.opacity || '0' }, { opacity: 0 }], {
            duration: 380,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards'
          });
        }
        if (hRef && typeof hRef.animate === 'function') {
          hRef.animate([{ opacity: hRef.style.opacity || '0' }, { opacity: 1 }], {
            duration: 300,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards'
          });
        }
        if (vRef && typeof vRef.animate === 'function') {
          vRef.animate([{ opacity: vRef.style.opacity || '0' }, { opacity: 0 }], {
            duration: 210,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards'
          });
        }
        const backAnim = proxyRef.animate(
          [
            {
              left: proxyRef.style.left,
              top: proxyRef.style.top,
              width: proxyRef.style.width,
              height: proxyRef.style.height,
              borderRadius: proxyRef.style.borderRadius || '23px'
            },
            {
              left: `${target.left.toFixed(1)}px`,
              top: `${target.top.toFixed(1)}px`,
              width: `${target.width.toFixed(1)}px`,
              height: `${target.height.toFixed(1)}px`,
              borderRadius: '22px'
            }
          ],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
        let done = false;
        const restore = () => {
          if (done) return;
          done = true;
          frontCard.style.transition = 'none';
          frontCard.style.opacity = '1';
          const finishRemove = () => {
            if (frontCard.isConnected) {
              frontCard.style.transition = '';
              frontCard.style.opacity = '';
            }
            proxyRef.remove();
            if (scrimRef) scrimRef.remove();
          };
          if (typeof proxyRef.animate === 'function') {
            let faded = false;
            const onFade = () => {
              if (faded) return;
              faded = true;
              finishRemove();
            };
            const fAnim = proxyRef.animate([{ opacity: 1 }, { opacity: 0 }], {
              duration: 55,
              easing: 'ease-out',
              fill: 'forwards'
            });
            fAnim.finished.then(onFade, onFade);
            setTimeout(onFade, 75);
          } else {
            finishRemove();
          }
        };
        backAnim.finished.then(restore, restore);
        setTimeout(restore, 420);
      } else {
        cleanupPullProxy();
        frontCard.style.opacity = '';
      }
      for (const el of [frontCard, depth1Card, depth2Card]) {
        if (!el) continue;
        if (el !== frontCard) {
          el.style.transition = animateBack ? 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 380ms cubic-bezier(0.22, 1, 0.36, 1)' : '';
          el.style.opacity = '';
        }
        el.style.transform = '';
        el.style.transformOrigin = '';
        el.style.zIndex = '';
      }
    };

    frontCard.addEventListener('touchmove', (e) => {
      if (active && !longFired) {
        e.preventDefault();
      }
    }, { passive: false });

    frontCard.addEventListener('pointermove', (e) => {
      if (!active || longFired) return;
      const mx = e.clientX - startX;
      const my = e.clientY - startY;
      if (!pullDownActive && my > 10 && Math.abs(my) > Math.abs(mx) * 1.15) {
        pullDownActive = true;
        moved = true;
        clearHold();
        createPullMorphProxy();
        if (!pointerCaptured) {
          pointerCaptured = true;
          try { frontCard.setPointerCapture?.(e.pointerId); } catch {}
        }
      }
      if (pullDownActive) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const dt = Math.max(1, now - pullLastTs);
        pullVy = (e.clientY - pullLastY) / dt;
        pullLastY = e.clientY;
        pullLastTs = now;
        pullCurrentY = my;
        if (!pullRafId) {
          pullRafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(applyPullFrame) : (applyPullFrame(), null);
        }
        return;
      }
      if (!moved && Math.hypot(mx, my) > 8) {
        moved = true;
        active = false;
        clearHold();
        resetBackCardsParallax(true);
      }
    });

    const commitWalletStageAfterCycle = (delta) => {
      walletReorderTimer = null;
      walletReorderLock = false;
      walletReorderInterrupt = null;
      ui = {
        ...ui,
        walletCycleOffset: (ui.walletCycleOffset || 0) + delta,
        walletCycleAnim: ''
      };
      const curStage = root.querySelector('.urp-wallet-stage');
      if (!curStage || ui.activeNav !== 'home') {
        render();
        return;
      }
      const tmp = document.createElement('div');
      tmp.innerHTML = renderWalletCardsStack(domain, ui).trim();
      const nextStage = tmp.firstElementChild;
      if (!nextStage) {
        render();
        return;
      }
      curStage.replaceWith(nextStage);
      nextStage.querySelectorAll('[data-action="toggle-hide-balances"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          triggerHaptic('light');
          ui = { ...ui, hideBalances: !ui.hideBalances };
          render();
        });
      });
      bindWalletCardEvents(root);
    };

    const triggerCycle = (dir) => {
      if (walletReorderLock || totalStackCards <= 1) return;
      triggerHaptic('medium');
      const delta = dir === 'prev' ? -1 : 1;
      if (prefersReducedMotion() || !stackEl) {
        ui = {
          ...ui,
          walletCycleOffset: (ui.walletCycleOffset || 0) + delta,
          walletCycleAnim: ''
        };
        render();
        return;
      }
      walletReorderLock = true;
      const canWaapi = typeof frontCard.animate === 'function';

      for (const el of [frontCard, depth1Card, depth2Card]) {
        if (!el) continue;
        el.style.transition = '';
        el.style.transform = '';
        el.style.opacity = '';
        el.style.filter = '';
        el.style.transformOrigin = 'top center';
      }

      if (canWaapi) {
        const animMode = resolveWalletCardAnim(
          (typeof window !== 'undefined' && window.__urpCardAnimOverride) || domain.settings?.walletCardAnim
        );
        const speedMult = (typeof window !== 'undefined' && Number(window.__urpCardMotionScale) > 0)
          ? Number(window.__urpCardMotionScale)
          : 1.2;
        const duration = Math.round(680 * speedMult);
        const E_LIFT = 'cubic-bezier(0.32, 0.04, 0.56, 1)';
        const E_SETTLE = 'cubic-bezier(0.18, 0.94, 0.32, 1)';
        const E_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
        const is2 = totalStackCards < 3;
        const bY = is2 ? -12 : -23;
        const bS = is2 ? 0.956 : 0.912;
        const bO = is2 ? 0.88 : 0.74;
        const anims = [];

        const d0Frames = animMode === 'vault-flip'
          ? [
              { transform: 'perspective(820px) translate3d(0,0,0) rotateX(0deg) scale(1)', opacity: 1, zIndex: 5, offset: 0, easing: E_LIFT },
              { transform: 'perspective(820px) translate3d(0,-134px,40px) rotateX(-58deg) scale(0.92)', opacity: 0.96, zIndex: 5, offset: 0.44, easing: 'linear' },
              { transform: 'perspective(820px) translate3d(0,-138px,-48px) rotateX(-52deg) scale(0.90)', opacity: 0.88, zIndex: 1, offset: 0.5, easing: E_SETTLE },
              { transform: `perspective(820px) translate3d(0,${bY + 4}px,-10px) rotateX(4deg) scale(${(bS - 0.004).toFixed(3)})`, opacity: bO, zIndex: 1, offset: 0.88, easing: E_OUT },
              { transform: `perspective(820px) translate3d(0,${bY}px,0) rotateX(0deg) scale(${bS})`, opacity: bO, zIndex: 1, offset: 1 }
            ]
          : [
              { transform: 'translate3d(0,0,0) scale(1)', opacity: 1, zIndex: 5, offset: 0, easing: E_LIFT },
              { transform: 'translate3d(-310px,-16px,0) scale(0.90)', opacity: 0.92, zIndex: 5, offset: 0.44, easing: 'linear' },
              { transform: 'translate3d(-300px,-22px,0) scale(0.89)', opacity: 0.82, zIndex: 1, offset: 0.5, easing: E_SETTLE },
              { transform: `translate3d(10px,${bY}px,0) scale(${bS})`, opacity: bO, zIndex: 1, offset: 0.88, easing: E_OUT },
              { transform: `translate3d(0,${bY}px,0) scale(${bS})`, opacity: bO, zIndex: 1, offset: 1 }
            ];

        const d1Frames = animMode === 'vault-flip'
          ? [
              { transform: 'perspective(820px) translate3d(0,-12px,0) rotateX(0deg) scale(0.956)', opacity: 0.88, zIndex: 4, offset: 0, easing: E_LIFT },
              { transform: 'perspective(820px) translate3d(0,22px,14px) rotateX(10deg) scale(0.978)', opacity: 0.98, zIndex: 4, offset: 0.44, easing: E_SETTLE },
              { transform: 'perspective(820px) translate3d(0,-2px,0) rotateX(-1.5deg) scale(1.005)', opacity: 1, zIndex: 4, offset: 0.86, easing: E_OUT },
              { transform: 'perspective(820px) translate3d(0,0,0) rotateX(0deg) scale(1)', opacity: 1, zIndex: 4, offset: 1 }
            ]
          : [
              { transform: 'translate3d(0,-12px,0) scale(0.956)', opacity: 0.88, zIndex: 4, offset: 0, easing: E_LIFT },
              { transform: 'translate3d(56px,-6px,0) scale(0.976)', opacity: 0.98, zIndex: 4, offset: 0.44, easing: E_SETTLE },
              { transform: 'translate3d(-4px,0,0) scale(1.005)', opacity: 1, zIndex: 4, offset: 0.86, easing: E_OUT },
              { transform: 'translate3d(0,0,0) scale(1)', opacity: 1, zIndex: 4, offset: 1 }
            ];

        const d2Frames = [
          { transform: 'translate3d(0,-23px,0) scale(0.912)', opacity: 0.74, zIndex: 2, offset: 0, easing: E_OUT },
          { transform: 'translate3d(0,-21px,0) scale(0.92)', opacity: 0.78, zIndex: 2, offset: 0.38, easing: E_SETTLE },
          { transform: 'translate3d(0,-12px,0) scale(0.956)', opacity: 0.88, zIndex: 2, offset: 1 }
        ];

        const opts = { duration, easing: 'linear', fill: 'forwards' };
        anims.push(frontCard.animate(d0Frames, opts));
        if (depth1Card) anims.push(depth1Card.animate(d1Frames, opts));
        if (depth2Card) anims.push(depth2Card.animate(d2Frames, opts));

        let finalized = false;
        const done = () => {
          if (finalized) return;
          finalized = true;
          if (walletReorderTimer) clearTimeout(walletReorderTimer);
          commitWalletStageAfterCycle(delta);
        };
        walletReorderInterrupt = () => {
          for (const a of anims) {
            try {
              a.cancel();
            } catch {}
          }
          done();
        };
        if (walletReorderTimer) clearTimeout(walletReorderTimer);
        walletReorderTimer = setTimeout(done, duration + 650);
        Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(done);
        return;
      }

      const durationMs = 680;
      stackEl.classList.remove('is-reordering-next');
      stackEl.dataset.reordering = 'next';
      stackEl.classList.add('is-reordering-next');

      walletReorderInterrupt = () => {
        if (walletReorderTimer) clearTimeout(walletReorderTimer);
        commitWalletStageAfterCycle(delta);
      };
      if (walletReorderTimer) clearTimeout(walletReorderTimer);
      walletReorderTimer = setTimeout(() => commitWalletStageAfterCycle(delta), durationMs);
    };

    frontCard.addEventListener('urp:cycle-next', () => triggerCycle('next', null));

    const finish = () => {
      if (longFired) return;
      if (!active) {
        clearHold();
        return;
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const holdElapsed = now - downTs;
      const wasMoved = moved;
      const wasPullDown = pullDownActive;
      const finalPullY = pullCurrentY;
      const finalVy = pullVy;
      active = false;
      pullDownActive = false;
      clearHold();
      if (wasPullDown) {
        if (pullRafId && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(pullRafId);
          pullRafId = null;
        }
        if (pullProxy) applyPullFrame();
        if (finalPullY > 64 || (finalVy > 0.45 && finalPullY > 28)) {
          const handedProxy = pullProxy;
          const handedScrim = pullScrim;
          const handedScrimOp = pullScrimOp;
          const handRect = handedProxy ? handedProxy.getBoundingClientRect() : frontCard.getBoundingClientRect();
          const distFactor = Math.max(0.18, 1 - Math.min(1, finalPullY / 135));
          const speedTrim = Math.min(60, Math.max(0, finalVy * 32));
          const landingMs = Math.max(380, Math.min(480, Math.round(395 + distFactor * 85 - speedTrim)));
          pullProxy = null;
          pullScrim = null;
          pullScrimOp = 0;
          pullHorizLayer = null;
          pullVertLayer = null;
          pullBaseRect = null;
          openCustomCardForFront({
            rect: handRect,
            activeProxy: handedProxy,
            scrimEl: handedScrim,
            scrimOpacity: handedScrimOp,
            landingMs
          });
        } else {
          resetBackCardsParallax(true);
        }
        return;
      }
      resetBackCardsParallax(true);
      if (!wasMoved && holdElapsed < TAP_MAX_MS && totalStackCards > 1) {
        triggerCycle('next', null);
      }
    };

    frontCard.addEventListener('pointerup', finish);
    frontCard.addEventListener('pointercancel', () => {
      if (longFired) return;
      active = false;
      pullDownActive = false;
      clearHold();
      resetBackCardsParallax(true);
    });
    frontCard.addEventListener('click', (e) => {
      if (longFired && !e.target.closest('button')) {
        e.preventDefault();
        e.stopPropagation();
        longFired = false;
      }
    });
  }

  root.querySelectorAll('[data-nav-slot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pill = btn.closest('.urp-ios26-pill');
      if (Date.now() < (pill?._lgSuppressClickUntil || 0)) return;
      const slot = btn.dataset.navSlot;
      triggerHaptic('light');
      if (slot === 'add') {
        runSharedElementExpand(
          btn,
          () => {
            ui = { ...ui, manualModal: createManualDraft(domain, { type: 'spending' }) };
            render();
          },
          '.manual-modal'
        );
        return;
      }
      if (slot === 'home') {
        ui = { ...ui, homeFoldPage: 0, homeHistoryExpanded: false };
        navigateWithTransition({ activeNav: 'home', activeTab: 'transaksi', activeSettingPage: null }, { immediate: true });
      } else if (slot === 'calendar') {
        navigateWithTransition({ activeNav: 'calendar', activeTab: 'transaksi', txViewMode: 'calendar', activeSettingPage: null }, { immediate: true });
      } else if (slot === 'statistics') {
        navigateWithTransition({ activeNav: 'statistics', activeTab: 'pengaturan', activeSettingPage: 'analytics' }, { immediate: true });
      } else if (slot === 'search') {
        navigateWithTransition({ activeNav: 'search', activeTab: 'mencari', activeSettingPage: null });
      } else if (slot === 'settings') {
        navigateWithTransition({ activeNav: 'settings', activeTab: 'pengaturan', activeSettingPage: null }, { immediate: true });
      }
    });
  });

  initLiquidGlassNavBar(root);
  initScreenSwipeNav(root);

  root.querySelector('[data-action="open-home-search"]')?.addEventListener('click', () => {
    navigateWithTransition({ activeNav: 'search', activeTab: 'mencari', activeSettingPage: null });
  });

  root.querySelector('[data-action="open-streak-sheet"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    ui = { ...ui, streakSheetOpen: true, mascotWinking: false };
    render();
  });

  root.querySelectorAll('[data-action="close-streak-sheet"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('sheet-backdrop') && e.target !== el) return;
      ui = { ...ui, streakSheetOpen: false, mascotWinking: false };
      render();
    });
  });

  root.querySelector('[data-action="poke-mascot"]')?.addEventListener('click', () => {
    triggerHaptic('selection');
    ui = { ...ui, mascotWinking: !ui.mascotWinking };
    render();
    setTimeout(() => {
      if (ui.mascotWinking) {
        ui = { ...ui, mascotWinking: false };
        render();
      }
    }, 850);
  });

  root.querySelectorAll('[data-mascot-cfg-key]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.mascotCfgKey;
      const val = btn.dataset.mascotCfgVal;
      if (!key || !val) return;
      triggerHaptic('selection');
      const prevCfg = domain?.settings?.mascotConfig || {};
      const nextCfg = {
        eventTheme: prevCfg.eventTheme || domain?.settings?.mascotEventTheme || 'default',
        hat: prevCfg.hat || 'none',
        fx: prevCfg.fx || 'sparkle',
        mood: prevCfg.mood || 'auto',
        [key]: val
      };
      domain = {
        ...domain,
        settings: {
          ...domain.settings,
          mascotEventTheme: nextCfg.eventTheme,
          mascotConfig: nextCfg
        }
      };
      render();
      await persistDomain();
    });
  });

  root.querySelectorAll('[data-bill-summary-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextOpen = !ui.billsSummaryOpen;
      ui = { ...ui, billsSummaryOpen: nextOpen };
      triggerHaptic('light');
      const wrap = btn.closest('.urp-bills-summary-wrap');
      if (wrap) {
        wrap.classList.toggle('is-open', nextOpen);
        btn.setAttribute('aria-expanded', String(nextOpen));
        const labelEl = btn.querySelector('[data-bill-summary-label]');
        if (labelEl) labelEl.textContent = nextOpen ? 'Sembunyikan ringkasan' : 'Lihat ringkasan';
        const pillEl = btn.querySelector('[data-bill-overdue-pill]');
        if (pillEl) pillEl.classList.toggle('is-hidden', nextOpen);
        const drawer = wrap.querySelector('.urp-bills-summary-drawer');
        if (drawer) drawer.setAttribute('aria-hidden', String(!nextOpen));
      } else {
        render();
      }
    });
  });

  root.querySelectorAll('[data-bill-sort]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const order = ['due', 'amount', 'unpaid'];
      const curIdx = order.indexOf(ui.billsSort || 'due');
      const nextSort = order[(curIdx + 1) % order.length];
      ui = { ...ui, billsSort: nextSort };
      triggerHaptic('light');
      render();
    });
  });

  root.querySelectorAll('.urp-bills-list--stack .urp-bill-card[data-bill-card]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-bill-pay]')) return;
      const billId = card.getAttribute('data-bill-card');
      const willExpand = !card.classList.contains('is-expanded');
      root.querySelectorAll('.urp-bills-list--stack .urp-bill-card.is-expanded').forEach((other) => {
        if (other !== card) other.classList.remove('is-expanded');
      });
      card.classList.toggle('is-expanded', willExpand);
      ui = { ...ui, expandedBillId: willExpand ? billId : null };
      triggerHaptic('light');
    });
  });

  root.querySelectorAll('[data-bill-pay]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const billId = btn.getAttribute('data-bill-pay');
      if (!billId) return;
      const monthKey = getBillMonthKey(ui.year, ui.month);
      const currentList = resolveBillsList(domain);
      const target = currentList.find((b) => b.id === billId);
      if (!target) return;

      const existingTxId = target.paidMonths?.[monthKey];
      const nextList = currentList.map((b) => ({
        ...b,
        paidMonths: { ...(b.paidMonths || {}) }
      }));
      const draftBill = nextList.find((b) => b.id === billId);

      if (existingTxId) {
        if (typeof existingTxId === 'string' && domain.transactions.some((t) => t.id === existingTxId)) {
          domain = deleteTransaction(domain, existingTxId);
        }
        delete draftBill.paidMonths[monthKey];
        domain = {
          ...domain,
          updatedAt: new Date().toISOString(),
          settings: { ...(domain.settings || {}), bills: nextList }
        };
        triggerHaptic('light');
        await persistDomain();
        render();
        showStatusToast(`${target.name} dibatalkan`, 'info');
        return;
      }

      const maxDay = new Date(ui.year, ui.month + 1, 0).getDate();
      const clampedDay = Math.min(Math.max(1, Number(target.day) || 1), maxDay);
      const dueDate = `${ui.year}-${String(ui.month + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
      const defaultAcc = domain.accounts?.find((a) => !a.archived && a.type !== 'credit') || domain.accounts?.[0];
      const matchedCat = domain.categories?.find((c) => c.type === 'spending' && String(c.name || '').toLowerCase().includes(String(target.category || '').toLowerCase()));

      const res = addTransaction(domain, {
        type: 'spending',
        amount: Number(target.amount) || 0,
        date: dueDate,
        note: `${target.name} (Tagihan)`,
        categoryId: matchedCat?.id || 'cat_sys_others',
        accountId: defaultAcc?.id || '',
        recurring: true
      });
      draftBill.paidMonths[monthKey] = res.transaction.id;
      domain = {
        ...res.state,
        updatedAt: new Date().toISOString(),
        settings: { ...(res.state.settings || {}), bills: nextList }
      };
      triggerHaptic('success');
      await persistDomain();
      render();
      showStatusToast(`${target.name} tercatat lunas ✓`);
    });
  });

  root.querySelector('[data-action="preview-streak-celebration"]')?.addEventListener('click', () => {
    triggerHaptic('success');
    const current = computeLoggingStreak(domain, toISODate(new Date()));
    const previewCount = Math.max(1, current.currentStreak);
    ui = {
      ...ui,
      streakSheetOpen: false,
      streakCelebration: {
        triggered: true,
        streakCount: previewCount,
        isNewRecord: previewCount >= Math.max(1, current.longestStreak),
        isFirstToday: true,
        milestoneLabel: current.milestoneLabel,
        after: current
      }
    };
    render();
  });

  root.querySelectorAll('[data-action="close-streak-celebration"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('urp-celeb-backdrop') && e.target !== el) return;
      triggerHaptic('light');
      ui = { ...ui, streakCelebration: null };
      render();
    });
  });

  root.querySelector('[data-action="open-monthly-receipt-from-celeb"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    ui = {
      ...ui,
      streakCelebration: null,
      monthlyReceiptModal: { year: ui.year, month: ui.month }
    };
    render();
  });

  root.querySelectorAll('[data-action="open-monthly-receipt"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('light');
      ui = {
        ...ui,
        streakSheetOpen: false,
        monthlyReceiptModal: { year: ui.year, month: ui.month }
      };
      render();
    });
  });

  root.querySelectorAll('[data-action="close-monthly-receipt"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('sheet-backdrop') && e.target !== el) return;
      ui = { ...ui, monthlyReceiptModal: null };
      render();
    });
  });

  root.querySelectorAll('[data-receipt-recap-shift]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!ui.monthlyReceiptModal) return;
      triggerHaptic('selection');
      const delta = Number(btn.dataset.receiptRecapShift || 0);
      const next = new Date(ui.monthlyReceiptModal.year, ui.monthlyReceiptModal.month + delta, 1);
      ui = {
        ...ui,
        monthlyReceiptModal: { year: next.getFullYear(), month: next.getMonth() }
      };
      render();
    });
  });

  root.querySelector('[data-action="download-monthly-receipt"]')?.addEventListener('click', () => {
    if (!ui.monthlyReceiptModal) return;
    triggerHaptic('success');
    const saved = exportMonthlyReceiptPng(domain, {
      year: ui.monthlyReceiptModal.year,
      monthIndex: ui.monthlyReceiptModal.month,
      hideBalances: Boolean(ui.hideBalances)
    });
    if (saved) showStatusToast('Struk bulanan disimpan sebagai PNG.', 'info', 2400);
  });

  root.querySelector('[data-action="quick-scan-receipt"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    ui = { ...ui, pendingCaptureDate: null };
    root.querySelector('#urp-gallery-input')?.click();
  });

  root.querySelector('#urp-gallery-input')?.addEventListener('change', (e) => {
    attachFilesToManual(e.target.files, { fromQuickCapture: true });
    e.target.value = '';
  });

  root.querySelector('#urp-camera-input')?.addEventListener('change', (e) => {
    attachFilesToManual(e.target.files, { fromQuickCapture: true });
    e.target.value = '';
  });

  root.querySelector('[data-action="open-home-settings"]')?.addEventListener('click', () => {
    navigateWithTransition({ activeNav: 'settings', activeTab: 'pengaturan', activeSettingPage: null });
  });

  root.querySelector('[data-action="go-accounts-setup"]')?.addEventListener('click', () => {
    navigateWithTransition({ activeNav: 'settings', activeTab: 'pengaturan', activeSettingPage: 'accounts' });
  });

  root.querySelectorAll('[data-action="open-all-transactions"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (ui.homeWidgetReorder) return;
      triggerHaptic('light');
      navigateWithTransition({ activeNav: 'transactions', activeTab: 'transaksi', txViewMode: 'list', activeSettingPage: null });
    });
  });

  bindHomePagerEvents(root);

  // Advanced Home Widget Customizer Sheet + Unified Smooth Widget Reorder on Home
  const ensureWidgetDraft = () => ui.widgetDraft || createHomeWidgetDraft(domain);

  const settingsShellEl = root.querySelector('.settings-shell');
  const settingsSearchInput = root.querySelector('#urp-settings-search');
  const settingsSearchClearBtn = root.querySelector('[data-action="clear-settings-search"]');
  if (settingsShellEl && settingsSearchInput) {
    const applySettingsFilter = (rawQuery) => {
      const q = String(rawQuery || '').trim().toLowerCase();
      ui = { ...ui, settingsSearchQuery: String(rawQuery || '') };
      if (settingsSearchClearBtn) settingsSearchClearBtn.classList.toggle('is-visible', q.length > 0);
      let visibleCount = 0;
      const profileWrap = settingsShellEl.querySelector('.settings-profile-card-wrap');
      if (profileWrap) {
        const pHay = `${profileWrap.dataset.searchTerms || ''} ${profileWrap.textContent || ''}`.toLowerCase();
        const pMatch = !q || pHay.includes(q);
        profileWrap.hidden = !pMatch;
        if (pMatch) visibleCount += 1;
      }
      settingsShellEl.querySelectorAll('[data-settings-group-block]').forEach((block) => {
        let blockHasMatch = false;
        block.querySelectorAll('.settings-row').forEach((row) => {
          const hay = `${row.dataset.searchTerms || ''} ${row.textContent || ''}`.toLowerCase();
          const matched = !q || hay.includes(q);
          row.hidden = !matched;
          if (matched) {
            blockHasMatch = true;
            visibleCount += 1;
          }
        });
        block.hidden = !blockHasMatch;
      });
      const emptyEl = settingsShellEl.querySelector('.settings-search-empty');
      if (emptyEl) emptyEl.hidden = visibleCount > 0;
    };
    settingsSearchInput.addEventListener('input', (e) => applySettingsFilter(e.target.value));
    settingsSearchClearBtn?.addEventListener('click', () => {
      settingsSearchInput.value = '';
      applySettingsFilter('');
      settingsSearchInput.focus();
    });
    if (settingsSearchInput.value) applySettingsFilter(settingsSearchInput.value);
  }

  root.querySelectorAll('[data-action="open-widget-config"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('light');
      ui = { ...ui, homeWidgetReorder: false, widgetConfigOpen: true, widgetDraft: createHomeWidgetDraft(domain) };
      render();
    });
  });

  root.querySelectorAll('[data-action="check-app-update"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      triggerHaptic('light');
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        ui = { ...ui, appUpdateStatus: 'offline' };
        showStatusToast('Offline — hubungkan internet untuk cek pembaruan', 'error');
        render();
        return;
      }
      ui = { ...ui, appUpdateStatus: 'checking' };
      render();
      try {
        let reg = activeSwRegistration || (
          typeof navigator !== 'undefined' && 'serviceWorker' in navigator
            ? await navigator.serviceWorker.getRegistration()
            : null
        );
        let remoteRev = null;
        if (typeof fetch === 'function') {
          const probe = await fetch(`./urp-sw.js?t=${Date.now()}`, { cache: 'no-store' });
          if (!probe.ok) throw new Error('UPDATE_PROBE_FAILED');
          const swText = await probe.text().catch(() => '');
          const match = swText.match(/OTA revision:\s*(v[0-9.]+)/i);
          if (match) remoteRev = match[1];
        }
        if (reg) {
          try {
            await reg.update();
          } catch {
            reg = typeof navigator !== 'undefined' && 'serviceWorker' in navigator
              ? await navigator.serviceWorker.getRegistration()
              : null;
          }
        }
        const hasNewRev = Boolean(remoteRev && remoteRev !== APP_VERSION);
        if ((reg && (reg.waiting || reg.installing)) || hasNewRev) {
          ui = { ...ui, appUpdateStatus: 'ready' };
          showStatusToast(`Pembaruan ${remoteRev || 'baru'} ditemukan, memuat ulang…`, 'success');
          render();
          if (typeof caches !== 'undefined' && caches?.keys) {
            const keys = await caches.keys().catch(() => []);
            await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
          }
          if (typeof fetch === 'function') {
            await Promise.all([
              './urp.html',
              './src/css/tokens.css',
              './src/css/app.css',
              './src/js/main.js',
              './src/js/ui/settingsView.js',
              './src/js/ui/homeView.js',
              './src/js/ui/transactionsView.js',
              './src/js/ui/walletCards.js',
              './src/js/ui/statisticsEditorial.js',
              './src/js/ui/motion.js'
            ].map((asset) => fetch(asset, { cache: 'reload' }).catch(() => {})));
          }
          setTimeout(() => {
            if (typeof window !== 'undefined') {
              const nextUrl = new URL(window.location.href);
              nextUrl.searchParams.set('ota', remoteRev || String(Date.now()));
              window.location.replace(nextUrl.toString());
            }
          }, 380);
          return;
        }
        ui = { ...ui, appUpdateStatus: 'latest' };
        showStatusToast(`Aplikasi sudah versi terbaru (${APP_VERSION})`, 'success');
        render();
      } catch {
        ui = { ...ui, appUpdateStatus: 'latest' };
        showStatusToast('Gagal memeriksa pembaruan', 'error');
        render();
      }
    });
  });

  const homeReorderGrid = root.querySelector('[data-home-reorder-grid]');
  if (homeReorderGrid) {
    homeReorderGrid.querySelectorAll('[data-home-widget-hold="true"]').forEach((card) => {
      let holdTimer = null;
      let startX = 0;
      let startY = 0;
      let suppressClickUntil = 0;

      const clearHold = () => {
        if (holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
      };

      card.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        if (e.target.closest('input, select, a, [data-no-reorder-hold]')) return;
        startX = e.clientX;
        startY = e.clientY;
        clearHold();
        holdTimer = setTimeout(() => {
          holdTimer = null;
          suppressClickUntil = Date.now() + 450;
          triggerHaptic('medium');
          runSharedElementExpand(
            card,
            () => {
              ui = { ...ui, homeWidgetReorder: false, widgetConfigOpen: true, widgetDraft: createHomeWidgetDraft(domain) };
              render();
            },
            '#urp-widget-config-sheet',
            { originKey: 'home-widget', durationMs: 520 }
          );
        }, 520);
      });

      card.addEventListener('pointermove', (e) => {
        if (!holdTimer) return;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) {
          clearHold();
        }
      });

      card.addEventListener('pointerup', clearHold);
      card.addEventListener('pointercancel', clearHold);
      card.addEventListener('click', (e) => {
        if (Date.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
    });
  }

  const animateStudioTabPane = (tabsEl, segIdx, activePane) => {
    if (tabsEl) tabsEl.style.setProperty('--seg-idx', String(segIdx));
    if (!activePane || prefersReducedMotion()) return;
    activePane.classList.remove('is-staggering');
    void activePane.offsetWidth;
    activePane.classList.add('is-staggering');
    if (activePane._staggerTimer) clearTimeout(activePane._staggerTimer);
    activePane._staggerTimer = setTimeout(() => {
      activePane.classList.remove('is-staggering');
    }, 340);
  };

  let wgClosing = false;
  const closeWidgetConfigSmooth = () => {
    if (wgClosing) return;
    const sheetEl = root.querySelector('#urp-widget-config-sheet');
    const finalize = () => {
      wgClosing = false;
      ui = { ...ui, widgetConfigOpen: false, widgetDraft: null };
      render();
    };
    if (!sheetEl || prefersReducedMotion()) {
      finalize();
      return;
    }
    wgClosing = true;
    runSharedElementCollapse(sheetEl, finalize, { originKey: 'home-widget', durationMs: 440 });
  };

  const refreshWidgetConfigInPlace = ({ animatePreview = false } = {}) => {
    const liveSheet = root.querySelector('#urp-widget-config-sheet');
    if (!liveSheet || !ui.widgetConfigOpen) {
      render();
      return;
    }
    const prevBodyScroll = liveSheet.querySelector('.custom-card-body')?.scrollTop || 0;
    const tmp = document.createElement('div');
    tmp.innerHTML = renderHomeWidgetSheet(domain, ui).trim();
    const nextSheet = tmp.querySelector('#urp-widget-config-sheet');
    if (!nextSheet) {
      render();
      return;
    }
    liveSheet.innerHTML = nextSheet.innerHTML;
    const nextBody = liveSheet.querySelector('.custom-card-body');
    if (nextBody && prevBodyScroll > 0) nextBody.scrollTop = prevBodyScroll;
    bindWidgetConfigSheetEvents(liveSheet);
    if (animatePreview && !prefersReducedMotion()) {
      const pvTargets = liveSheet.querySelectorAll(
        '.wg-studio-pv-kicker, .wg-studio-pv-val, .wg-studio-pv-pill, .wg-studio-pv-sub, .wg-studio-pv-prog, .wg-studio-pv-tm-head, .wg-studio-pv-tm-grid'
      );
      pvTargets.forEach((el) => {
        if (typeof el.animate === 'function') {
          el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 165, easing: 'ease-out' });
        }
      });
    }
  };

  const bindWidgetConfigSheetEvents = (wgSheet) => {
    if (!wgSheet) return;
    wgSheet.querySelectorAll('[data-action="cancel-widget-config"]').forEach((el) => {
      el.addEventListener('click', () => {
        closeWidgetConfigSmooth();
      });
    });

    wgSheet.querySelector('[data-action="save-widget-config"]')?.addEventListener('click', async () => {
      const draft = ensureWidgetDraft();
      domain = {
        ...domain,
        settings: {
          ...domain.settings,
          homeWidgetPeriod: draft.period,
          homeWidgetScope: draft.scope,
          homeCashflowMode: resolveHomeCashflowMode(draft.cashflowMode),
          homeTreemapPalette: resolveTreemapPalette(draft.treemapPalette),
          homeTreemapPeriod: resolveHomeTreemapPeriod(draft.treemapPeriod),
          homeWidgets: resolveHomeWidgets(draft.widgets)
        }
      };
      ui = { ...ui, widgetConfigOpen: false, widgetDraft: null };
      await persistDomain();
      triggerHaptic('success');
      showStatusToast('Widget Home disimpan');
      render();
    });

    wgSheet.querySelectorAll('[data-set-cashflow-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = ensureWidgetDraft();
        triggerHaptic('selection');
        ui = { ...ui, widgetDraft: { ...draft, cashflowMode: resolveHomeCashflowMode(btn.dataset.setCashflowMode) } };
        refreshWidgetConfigInPlace({ animatePreview: true });
      });
    });

    wgSheet.querySelectorAll('[data-wg-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const prevTab = ui.widgetConfigTab === 'data' ? 'data' : 'appearance';
        const nextTab = tabBtn.dataset.wgTab === 'data' ? 'data' : 'appearance';
        if (nextTab === prevTab) return;
        triggerHaptic('selection');
        ui = { ...ui, widgetConfigTab: nextTab };
        wgSheet.querySelectorAll('[data-wg-tab]').forEach((b) => {
          const on = b.dataset.wgTab === nextTab;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        let activePane = null;
        wgSheet.querySelectorAll('[data-wg-pane]').forEach((p) => {
          const on = p.dataset.wgPane === nextTab;
          p.classList.toggle('is-active', on);
          if (on) activePane = p;
        });
        const bodyEl = wgSheet.querySelector('.custom-card-body');
        if (bodyEl) bodyEl.scrollTop = 0;
        animateStudioTabPane(wgSheet.querySelector('.cc-studio-tabs'), nextTab === 'data' ? 1 : 0, activePane);
      });
    });

    wgSheet.querySelectorAll('[data-set-treemap-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = ensureWidgetDraft();
        triggerHaptic('selection');
        ui = { ...ui, widgetDraft: { ...draft, treemapPeriod: resolveHomeTreemapPeriod(btn.dataset.setTreemapPeriod) } };
        refreshWidgetConfigInPlace({ animatePreview: true });
      });
    });

    wgSheet.querySelectorAll('[data-set-treemap-palette]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = ensureWidgetDraft();
        triggerHaptic('selection');
        ui = { ...ui, widgetDraft: { ...draft, treemapPalette: resolveTreemapPalette(btn.dataset.setTreemapPalette) } };
        refreshWidgetConfigInPlace({ animatePreview: true });
      });
    });

    wgSheet.querySelectorAll('[data-set-widget-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = ensureWidgetDraft();
        triggerHaptic('light');
        ui = { ...ui, widgetDraft: { ...draft, period: btn.dataset.setWidgetPeriod || 'month' } };
        refreshWidgetConfigInPlace();
      });
    });

    wgSheet.querySelectorAll('[data-set-widget-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const draft = ensureWidgetDraft();
        triggerHaptic('light');
        ui = { ...ui, widgetDraft: { ...draft, scope: btn.dataset.setWidgetScope || 'selected' } };
        refreshWidgetConfigInPlace();
      });
    });

    wgSheet.querySelector('[data-action="reset-home-widgets"]')?.addEventListener('click', () => {
      triggerHaptic('light');
      ui = { ...ui, widgetDraft: resetHomeWidgetDraft() };
      refreshWidgetConfigInPlace();
    });

    wgSheet.querySelectorAll('[data-toggle-home-widget]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const targetId = chk.dataset.toggleHomeWidget;
        const draft = ensureWidgetDraft();
        const list = resolveHomeWidgets(draft.widgets).map((w) => (w.id === targetId ? { ...w, enabled: chk.checked } : w));
        triggerHaptic('light');
        ui = { ...ui, widgetDraft: { ...draft, widgets: list } };
        refreshWidgetConfigInPlace();
      });
    });

    const wgHandle = wgSheet.querySelector('[data-sheet-drag]');
    if (wgHandle) {
      bindSheetDragGesture(wgHandle, wgSheet, {
        onClose: () => {
          ui = { ...ui, widgetConfigOpen: false, widgetDraft: null };
          render();
        }
      });
    }
  };

  const wgBackdrop = root.querySelector('.sheet-backdrop[data-action="close-widget-config"]');
  if (wgBackdrop && !wgBackdrop.dataset.wgBackdropBound) {
    wgBackdrop.dataset.wgBackdropBound = '1';
    wgBackdrop.addEventListener('click', (e) => {
      if (e.target !== wgBackdrop) return;
      closeWidgetConfigSmooth();
    });
  }
  bindWidgetConfigSheetEvents(root.querySelector('#urp-widget-config-sheet'));

  root.querySelectorAll('[data-move-home-widget]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetKey = btn.dataset.moveHomeWidget;
      const draft = ensureWidgetDraft();
      const cards = [...root.querySelectorAll('#urp-wg-editor-list [data-wg-block-key]')];
      const idx = cards.findIndex((c) => c.dataset.wgBlockKey === targetKey);
      if (idx > 0) {
        const prevKey = cards[idx - 1].dataset.wgBlockKey;
        triggerHaptic('light');
        ui = { ...ui, widgetDraft: reorderWidgetsInDraft(draft, targetKey, prevKey) };
        render();
      }
    });
  });

  root.querySelectorAll('[data-set-widget-shape]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const shape = btn.dataset.setWidgetShape || 'wide';
      const targetKey = btn.dataset.shapeTarget;
      const draft = ensureWidgetDraft();
      const widgets = resolveHomeWidgets(draft.widgets).map((w) => {
        if (w.groupId === targetKey && w.enabled) return { ...w, groupShape: shape };
        if (w.id === targetKey) return { ...w, shape };
        return w;
      });
      triggerHaptic('light');
      ui = { ...ui, widgetDraft: { ...draft, widgets } };
      render();
    });
  });

  root.querySelectorAll('[data-set-widget-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = btn.dataset.setWidgetSize || 'md';
      const targetKey = btn.dataset.sizeTarget;
      const draft = ensureWidgetDraft();
      const widgets = resolveHomeWidgets(draft.widgets).map((w) => {
        if (w.groupId === targetKey && w.enabled) return { ...w, groupSize: size };
        if (w.id === targetKey) return { ...w, size };
        return w;
      });
      triggerHaptic('light');
      ui = { ...ui, widgetDraft: { ...draft, widgets } };
      render();
    });
  });

  root.querySelectorAll('[data-set-group-layout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupLayout = btn.dataset.setGroupLayout === 'row' ? 'row' : 'stack';
      const targetGroup = btn.dataset.layoutTarget;
      const draft = ensureWidgetDraft();
      const widgets = resolveHomeWidgets(draft.widgets).map((w) => (
        w.groupId === targetGroup && w.enabled ? { ...w, groupLayout } : w
      ));
      triggerHaptic('light');
      ui = { ...ui, widgetDraft: { ...draft, widgets } };
      render();
    });
  });

  root.querySelectorAll('[data-cal-agenda-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextFilter = btn.dataset.calAgendaFilter || 'all';
      triggerHaptic('light');
      ui = { ...ui, calAgendaFilter: nextFilter };
      render();
    });
  });

  root.querySelector('[data-action="scroll-to-cal-agenda"]')?.addEventListener('click', () => {
    const agenda = root.querySelector('.cal-agenda-section');
    if (agenda && typeof agenda.scrollIntoView === 'function') {
      agenda.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  root.querySelectorAll('[data-toggle-combine-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleCombinePick;
      const draft = ensureWidgetDraft();
      const picked = new Set(draft.combinePickIds || []);
      if (picked.has(id)) picked.delete(id);
      else picked.add(id);
      triggerHaptic('light');
      ui = { ...ui, widgetDraft: { ...draft, combinePickIds: [...picked] } };
      render();
    });
  });

  root.querySelector('[data-action="combine-selected-widgets"]')?.addEventListener('click', () => {
    const draft = ensureWidgetDraft();
    if ((draft.combinePickIds || []).length < 2) return;
    triggerHaptic('medium');
    ui = { ...ui, widgetDraft: combineWidgetsInDraft(draft, draft.combinePickIds, { shape: 'wide', size: 'md' }) };
    render();
  });

  root.querySelectorAll('[data-combine-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = WIDGET_COMBINE_PRESETS.find((p) => p.id === btn.dataset.combinePreset);
      if (!preset) return;
      const draft = ensureWidgetDraft();
      triggerHaptic('medium');
      ui = { ...ui, widgetDraft: combineWidgetsInDraft(draft, preset.memberIds, { shape: preset.shape || 'wide', size: 'md' }) };
      render();
    });
  });

  root.querySelectorAll('[data-split-widget-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.splitWidgetGroup;
      const draft = ensureWidgetDraft();
      triggerHaptic('light');
      ui = { ...ui, widgetDraft: splitWidgetGroupInDraft(draft, groupId) };
      render();
    });
  });

  // Dedicated Drag-Handle Pointer Reorder (never blocks vertical scrolling on body)
  const editorList = root.querySelector('#urp-wg-editor-list');
  if (editorList) {
    let draggingKey = null;
    let targetKey = null;
    let dragEl = null;

    const cleanupDrag = () => {
      editorList.querySelectorAll('.wg-editor-card').forEach((c) => {
        c.classList.remove('is-dragging', 'is-drop-target');
      });
      draggingKey = null;
      targetKey = null;
      dragEl = null;
    };

    editorList.querySelectorAll('[data-wg-drag-handle]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        const card = handle.closest('[data-wg-block-key]');
        if (!card) return;
        draggingKey = card.dataset.wgBlockKey;
        targetKey = draggingKey;
        dragEl = card;
        card.classList.add('is-dragging');
        try { handle.setPointerCapture?.(e.pointerId); } catch {}
      });

      handle.addEventListener('pointermove', (e) => {
        if (!draggingKey) return;
        const cards = [...editorList.querySelectorAll('[data-wg-block-key]')];
        let hovered = null;
        for (const c of cards) {
          const rect = c.getBoundingClientRect();
          if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
            hovered = c;
            break;
          }
        }
        if (hovered && hovered !== dragEl) {
          editorList.querySelectorAll('.wg-editor-card').forEach((c) => c.classList.remove('is-drop-target'));
          hovered.classList.add('is-drop-target');
          targetKey = hovered.dataset.wgBlockKey;
        }
      });

      const endDrag = () => {
        if (!draggingKey) return;
        const fromKey = draggingKey;
        const toKey = targetKey;
        cleanupDrag();
        if (fromKey && toKey && fromKey !== toKey) {
          const draft = ensureWidgetDraft();
          triggerHaptic('light');
          ui = { ...ui, widgetDraft: reorderWidgetsInDraft(draft, fromKey, toKey) };
          render();
        }
      };

      handle.addEventListener('pointerup', endDrag);
      handle.addEventListener('pointercancel', cleanupDrag);
    });
  }

  // Statistics Long-Press Widget Customizer (Independent from Home Widgets)
  const ensureStatsWidgetDraft = (selectedId = null) => ui.statsWidgetDraft || createStatsWidgetDraft(domain, selectedId);

  root.querySelectorAll('[data-action="open-stats-widget-config"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      triggerHaptic('light');
      ui = {
        ...ui,
        statsWidgetConfigOpen: true,
        statsWidgetDraft: createStatsWidgetDraft(domain)
      };
      render();
    });
  });

  root.querySelectorAll('[data-stats-widget]').forEach((blockEl) => {
    const wid = blockEl.dataset.statsWidget;
    if (wid === 'highlights' || wid === 'chart') return;
    let holdTimer = null;
    let sx = 0;
    let sy = 0;
    let holding = false;

    const cancelStatsHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      holding = false;
      blockEl.classList.remove('is-holding-widget');
    };

    blockEl.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('button, input, select, a')) return;
      sx = e.clientX;
      sy = e.clientY;
      holding = true;
      blockEl.classList.add('is-holding-widget');
      holdTimer = setTimeout(() => {
        if (!holding) return;
        cancelStatsHold();
        triggerHaptic('medium');
        ui = {
          ...ui,
          statsHoldWidgetId: wid,
          statsWidgetConfigOpen: true,
          statsWidgetDraft: createStatsWidgetDraft(domain, wid)
        };
        render();
      }, 520);
    });

    blockEl.addEventListener('pointermove', (e) => {
      if (!holding) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) {
        cancelStatsHold();
      }
    });
    blockEl.addEventListener('pointerup', cancelStatsHold);
    blockEl.addEventListener('pointercancel', cancelStatsHold);
  });

  root.querySelectorAll('[data-action="close-stats-widget-config"], [data-action="cancel-stats-widget-config"]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (el.classList.contains('sheet-backdrop') && e.target !== el) return;
      triggerHaptic('light');
      ui = { ...ui, statsWidgetConfigOpen: false, statsWidgetDraft: null, statsHoldWidgetId: null };
      render();
    });
  });

  root.querySelector('[data-action="reset-stats-widgets"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    ui = { ...ui, statsWidgetDraft: resetStatsWidgetDraft() };
    render();
  });

  root.querySelector('[data-action="scroll-to-stats-below"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    root.querySelector('.stats-below-fold')?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
  });

  root.querySelector('[data-action="save-stats-widget-config"]')?.addEventListener('click', async () => {
    const draft = ensureStatsWidgetDraft();
    domain = {
      ...domain,
      settings: {
        ...domain.settings,
        statsWidgetPeriod: draft.period || 'month',
        statsWidgetScope: draft.scope || 'all',
        statsWidgets: resolveStatsWidgets(draft.widgets)
      }
    };
    ui = { ...ui, statsWidgetConfigOpen: false, statsWidgetDraft: null, statsHoldWidgetId: null };
    triggerHaptic('success');
    await persistDomain();
    showStatusToast('Susunan widget Statistik disimpan.');
    render();
  });

  root.querySelectorAll('[data-set-stats-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const period = btn.dataset.setStatsPeriod || 'month';
      const draft = ensureStatsWidgetDraft();
      triggerHaptic('selection');
      ui = { ...ui, statsWidgetDraft: { ...draft, period } };
      render();
    });
  });

  root.querySelectorAll('[data-set-stats-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scope = btn.dataset.setStatsScope === 'selected' ? 'selected' : 'all';
      const draft = ensureStatsWidgetDraft();
      triggerHaptic('selection');
      ui = { ...ui, statsWidgetDraft: { ...draft, scope } };
      render();
    });
  });

  root.querySelectorAll('[data-set-stats-widget-shape]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const shape = btn.dataset.setStatsWidgetShape || 'wide';
      const targetId = btn.dataset.statsShapeTarget;
      const draft = ensureStatsWidgetDraft(targetId);
      const widgets = resolveStatsWidgets(draft.widgets).map((w) => (
        w.id === targetId ? { ...w, shape } : w
      ));
      triggerHaptic('selection');
      ui = { ...ui, statsWidgetDraft: { ...draft, selectedWidgetId: targetId, widgets } };
      render();
    });
  });

  root.querySelectorAll('[data-toggle-stats-combine-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleStatsCombinePick;
      const draft = ensureStatsWidgetDraft(id);
      const prev = Array.isArray(draft.combineSelection) ? draft.combineSelection : [];
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-2);
      triggerHaptic('selection');
      ui = { ...ui, statsWidgetDraft: { ...draft, combineSelection: next } };
      render();
    });
  });

  root.querySelector('[data-action="combine-selected-stats-widgets"]')?.addEventListener('click', () => {
    const draft = ensureStatsWidgetDraft();
    triggerHaptic('medium');
    ui = { ...ui, statsWidgetDraft: combineStatsWidgetsInDraft(draft, draft.combineSelection || []) };
    render();
  });

  root.querySelectorAll('[data-split-stats-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupId = btn.dataset.splitStatsGroup;
      const draft = ensureStatsWidgetDraft();
      triggerHaptic('light');
      ui = { ...ui, statsWidgetDraft: splitStatsWidgetGroupInDraft(draft, groupId) };
      render();
    });
  });

  root.querySelectorAll('[data-set-stats-group-layout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const layout = btn.dataset.setStatsGroupLayout || 'stack';
      const groupId = btn.dataset.statsLayoutTarget;
      const draft = ensureStatsWidgetDraft();
      triggerHaptic('selection');
      ui = { ...ui, statsWidgetDraft: setStatsGroupLayoutInDraft(draft, groupId, layout) };
      render();
    });
  });

  root.querySelectorAll('[data-toggle-stats-widget]').forEach((chk) => {
    chk.addEventListener('change', () => {
      const id = chk.dataset.toggleStatsWidget;
      const draft = ensureStatsWidgetDraft(id);
      const widgets = resolveStatsWidgets(draft.widgets).map((w) => (
        w.id === id ? { ...w, enabled: chk.checked } : w
      ));
      triggerHaptic('light');
      ui = { ...ui, statsWidgetDraft: { ...draft, selectedWidgetId: id, widgets } };
      render();
    });
  });

  root.querySelectorAll('[data-set-stats-widget-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = btn.dataset.setStatsWidgetSize || 'md';
      const targetId = btn.dataset.statsSizeTarget;
      const isGroup = btn.dataset.statsIsGroup === 'true';
      const draft = ensureStatsWidgetDraft(isGroup ? null : targetId);
      const widgets = resolveStatsWidgets(draft.widgets).map((w) => (
        (isGroup ? w.groupId === targetId : w.id === targetId) ? { ...w, size } : w
      ));
      triggerHaptic('selection');
      ui = { ...ui, statsWidgetDraft: { ...draft, selectedWidgetId: isGroup ? null : targetId, widgets } };
      render();
    });
  });

  root.querySelectorAll('[data-move-stats-widget]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.moveStatsWidget;
      const dir = Number(btn.dataset.dir) || -1;
      const draft = ensureStatsWidgetDraft(id);
      const list = resolveStatsWidgets(draft.widgets);
      const idx = list.findIndex((w) => w.id === id);
      const targetIdx = idx + dir;
      if (idx >= 0 && targetIdx >= 0 && targetIdx < list.length) {
        triggerHaptic('light');
        ui = { ...ui, statsWidgetDraft: reorderStatsWidgetsInDraft(draft, id, list[targetIdx].id) };
        render();
      }
    });
  });

  const statsEditorList = root.querySelector('#urp-stats-wg-editor-list');
  if (statsEditorList) {
    let draggingId = null;
    let targetId = null;
    let dragCardEl = null;

    const cleanupStatsDrag = () => {
      statsEditorList.querySelectorAll('.wg-editor-card').forEach((c) => {
        c.classList.remove('is-dragging', 'is-drop-target');
      });
      draggingId = null;
      targetId = null;
      dragCardEl = null;
    };

    statsEditorList.querySelectorAll('[data-stats-wg-drag-handle]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        const card = handle.closest('[data-stats-wg-key]');
        if (!card) return;
        draggingId = card.dataset.statsWgKey;
        targetId = draggingId;
        dragCardEl = card;
        card.classList.add('is-dragging');
        try { handle.setPointerCapture?.(e.pointerId); } catch {}
      });

      handle.addEventListener('pointermove', (e) => {
        if (!draggingId) return;
        const cards = [...statsEditorList.querySelectorAll('[data-stats-wg-key]')];
        let hovered = null;
        for (const c of cards) {
          const rect = c.getBoundingClientRect();
          if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
            hovered = c;
            break;
          }
        }
        if (hovered && hovered !== dragCardEl) {
          statsEditorList.querySelectorAll('.wg-editor-card').forEach((c) => c.classList.remove('is-drop-target'));
          hovered.classList.add('is-drop-target');
          targetId = hovered.dataset.statsWgKey;
        }
      });

      const endStatsDrag = () => {
        if (!draggingId) return;
        const fromId = draggingId;
        const toId = targetId;
        cleanupStatsDrag();
        if (fromId && toId && fromId !== toId) {
          const draft = ensureStatsWidgetDraft(fromId);
          triggerHaptic('light');
          ui = { ...ui, statsWidgetDraft: reorderStatsWidgetsInDraft(draft, fromId, toId) };
          render();
        }
      };

      handle.addEventListener('pointerup', endStatsDrag);
      handle.addEventListener('pointercancel', cleanupStatsDrag);
    });
  }

  // Unified Custom Card Sheet (Draft + Live Preview + Save / Cancel)
  root.querySelectorAll('[data-action="open-wallet-manage"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wid = btn.dataset.walletTarget || ui.editingWalletId || null;
      const sourceCard = btn.closest('.urp-wallet-stage')?.querySelector('.urp-wallet-card[data-depth="0"]') || btn;
      runSharedElementExpand(
        sourceCard,
        () => {
          ui = {
            ...ui,
            walletManageOpen: true,
            walletDetailId: null,
            editingWalletId: wid,
            customCardViewMode: btn.closest('.urp-wallet-stage') ? 'slate' : 'studio',
            customCardDraft: createCustomCardDraft(domain, wid)
          };
          render();
        },
        '#urp-custom-card-sheet',
        { originKey: 'wallet-card', durationMs: 300 }
      );
    });
  });

  const animateSlateBuildUp = (sheetEl, { includeBackdrop = true } = {}) => {
    if (!sheetEl || prefersReducedMotion()) return;
    if (includeBackdrop) {
      const backdropEl = sheetEl.closest('.sheet-backdrop');
      if (backdropEl && typeof backdropEl.animate === 'function') {
        backdropEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out', fill: 'none' });
      }
      if (typeof sheetEl.animate === 'function') {
        sheetEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out', fill: 'none' });
      }
    }
    sheetEl.querySelectorAll('.cc-sticky-chrome').forEach((el) => {
      if (typeof el.animate !== 'function') return;
      el.animate(
        [
          { opacity: 0, transform: 'translate3d(0, -10px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        { duration: 320, delay: 110, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
    });
    [
      ['.cc-slate-hero-name', 170],
      ['.cc-slate-hero-sub', 215]
    ].forEach(([sel, delay]) => {
      const el = sheetEl.querySelector(sel);
      if (!el || typeof el.animate !== 'function') return;
      el.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 12px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        { duration: 340, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
    });
    sheetEl.querySelectorAll('.cc-slate-vcard:not(.is-active)').forEach((el) => {
      if (typeof el.animate !== 'function') return;
      el.animate([{ opacity: 0 }, { opacity: 0.62 }], { duration: 360, delay: 220, easing: 'ease-out', fill: 'backwards' });
    });
    const dockEl = sheetEl.querySelector('.cc-slate-bottom-dock');
    if (dockEl && typeof dockEl.animate === 'function') {
      dockEl.animate(
        [
          { opacity: 0, transform: 'translate3d(0, 14px, 0)' },
          { opacity: 1, transform: 'translate3d(0, 0, 0)' }
        ],
        { duration: 360, delay: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
    }
  };

  const animateStudioBuildUp = (sheetEl) => {
    if (!sheetEl || prefersReducedMotion()) return;
    [
      ['.cc-inline-stats', 110],
      ['.cc-wallet-pills', 160],
      ['.cc-studio-tabs', 210]
    ].forEach(([sel, delay]) => {
      const el = sheetEl.querySelector(sel);
      if (!el || typeof el.animate !== 'function') return;
      el.animate(
        [
          { transform: 'translate3d(0, 16px, 0)', opacity: 0 },
          { transform: 'translate3d(0, 0, 0)', opacity: 1 }
        ],
        { duration: 360, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
      );
    });
    const bodyEl = sheetEl.querySelector('.custom-card-body');
    if (bodyEl?.children) {
      Array.from(bodyEl.children).forEach((child, idx) => {
        if (typeof child.animate !== 'function') return;
        const delay = Math.min(460, 250 + idx * 42);
        child.animate(
          [
            { transform: 'translate3d(0, 16px, 0)', opacity: 0 },
            { transform: 'translate3d(0, 0, 0)', opacity: 1 }
          ],
          { duration: 360, delay, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' }
        );
      });
    }
  };

  const performSlateMorphToStudio = (targetId) => {
    const activeVcard = root.querySelector('.cc-slate-vcard.is-active')
      || root.querySelector(`[data-slate-pick="${targetId}"]`);
    const snap = captureCardSnapshot(activeVcard);
    ui = {
      ...ui,
      customCardViewMode: 'studio',
      editingWalletId: targetId,
      customCardDraft: createCustomCardDraft(domain, targetId)
    };
    render();
    if (!snap.rect || snap.rect.width <= 0 || snap.rect.height <= 0 || prefersReducedMotion()) return;
    const sheetEl = root.querySelector('#urp-custom-card-sheet');
    const previewEl = root.querySelector('#urp-cc-live-preview');
    if (previewEl && typeof previewEl.getBoundingClientRect === 'function') {
      const toRect = previewEl.getBoundingClientRect();
      morphCardBetweenRects({
        fromEl: activeVcard,
        fromRect: snap.rect,
        fromStyle: snap.style,
        fromSnapshotNode: snap.snapshotNode,
        fromPartRects: snap.partRects,
        toEl: previewEl,
        toRect,
        durationMs: 540
      });
    }
    animateStudioBuildUp(sheetEl);
  };

  const performStudioMorphToSlate = () => {
    const previewEl = root.querySelector('#urp-cc-live-preview');
    const snap = captureCardSnapshot(previewEl);
    const wid = ui.editingWalletId || null;
    ui = { ...ui, customCardViewMode: 'slate' };
    render();
    if (!snap.rect || snap.rect.width <= 0 || snap.rect.height <= 0 || prefersReducedMotion()) return;
    const sheetEl = root.querySelector('#urp-custom-card-sheet');
    const activeVcard = root.querySelector('.cc-slate-vcard.is-active')
      || (wid ? root.querySelector(`[data-slate-pick="${wid}"]`) : null);
    if (activeVcard) activeVcard.style.visibility = 'hidden';
    animateSlateBuildUp(sheetEl, { includeBackdrop: false });
    if (activeVcard && typeof activeVcard.getBoundingClientRect === 'function') {
      const runMorph = () => {
        const track = root.querySelector('[data-slate-track]');
        if (track) {
          track.scrollLeft = Math.max(0, activeVcard.offsetLeft - (track.clientWidth - activeVcard.offsetWidth) / 2);
        }
        activeVcard.style.transform = 'none';
        const toRect = activeVcard.getBoundingClientRect();
        morphCardBetweenRects({
          fromEl: previewEl,
          fromRect: snap.rect,
          fromStyle: snap.style,
          fromSnapshotNode: snap.snapshotNode,
          fromPartRects: snap.partRects,
          toEl: activeVcard,
          toRect,
          durationMs: 540
        });
      };
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(runMorph);
      } else {
        runMorph();
      }
    }
  };

  root.querySelector('[data-action="toggle-slate-carousel"]')?.addEventListener('click', () => {
    triggerHaptic('light');
    if (ui.customCardViewMode === 'slate') {
      performSlateMorphToStudio(ui.editingWalletId);
    } else {
      performStudioMorphToSlate();
    }
  });

  const slateTrack = root.querySelector('[data-slate-track]');

  const commitSlateSkinDraft = (kind, skinId) => {
    const activeId = ui.editingWalletId || (domain.accounts || [])[0]?.id;
    const acc = (domain.accounts || []).find((a) => a.id === activeId);
    if (!acc) return;
    const draft = ui.customCardDraft || createCustomCardDraft(domain, activeId);
    const prevW = draft.walletsDraft?.[activeId] || { name: acc.name, styleId: resolveWalletCardStyle(domain.settings?.walletCardStyle) };
    let patch = null;
    if (kind === 'art') {
      patch = { cardArtId: skinId };
    } else if (kind === 'metal') {
      const p = METAL_CARD_PALETTES.find((item) => item.id === skinId);
      if (p) {
        patch = {
          cardArtId: '',
          styleId: p.styleId,
          cardPattern: p.pattern,
          cardCustomBg: p.bg,
          cardGlowColor: p.glow,
          cardGlowPos: p.glowPos || 'top-right'
        };
      }
    }
    if (!patch) return;
    ui = {
      ...ui,
      customCardDraft: {
        ...draft,
        walletsDraft: {
          ...draft.walletsDraft,
          [activeId]: { ...prevW, ...patch }
        }
      }
    };
  };

  let slateActiveKey = '';
  let slateIgnoreScrollUntil = 0;
  let slateRafId = null;

  const syncSlateMiniStripActive = (key, { scrollIntoView = false } = {}) => {
    const stripEl = root.querySelector('[data-slate-skin-strip]');
    if (!stripEl) return;
    let matched = null;
    stripEl.querySelectorAll('.cc-mini-vcard').forEach((el) => {
      const act = el.dataset.slateMiniKey === key;
      el.classList.toggle('is-active', act);
      el.setAttribute('aria-pressed', String(act));
      if (act) matched = el;
    });
    if (scrollIntoView && matched && typeof matched.scrollIntoView === 'function') {
      matched.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  const applySlatePerspective = () => {
    slateRafId = null;
    if (!slateTrack) return;
    const vcards = Array.from(slateTrack.querySelectorAll('.cc-slate-vcard'));
    if (!vcards.length) return;
    const centerTrack = slateTrack.scrollLeft + slateTrack.clientWidth / 2;
    let bestCard = null;
    let bestAbs = Infinity;

    for (const card of vcards) {
      const absPx = Math.abs((card.offsetLeft + card.offsetWidth / 2) - centerTrack);
      if (absPx < bestAbs) {
        bestAbs = absPx;
        bestCard = card;
      }
    }

    if (bestCard && Date.now() >= slateIgnoreScrollUntil) {
      const nextKey = bestCard.dataset.slateSkinKey || '';
      if (nextKey && nextKey !== slateActiveKey) {
        slateActiveKey = nextKey;
        vcards.forEach((c) => {
          const act = c === bestCard;
          c.classList.toggle('is-active', act);
          c.setAttribute('aria-pressed', String(act));
        });
        const titleEl = root.querySelector('[data-slate-skin-title]');
        if (titleEl) titleEl.textContent = bestCard.dataset.slateSkinName || '';
        commitSlateSkinDraft(bestCard.dataset.slateSkinKind, bestCard.dataset.slateSkinId);
        syncSlateMiniStripActive(nextKey, { scrollIntoView: true });
      }
    }
  };

  let slateScrollTimer = null;
  const scheduleSlate = () => {
    if (slateScrollTimer) clearTimeout(slateScrollTimer);
    slateScrollTimer = setTimeout(applySlatePerspective, 70);
  };

  const centerActiveSlateCard = (behavior = 'auto') => {
    if (!slateTrack) return;
    const targetCard = slateTrack.querySelector('.cc-slate-vcard.is-active') || slateTrack.querySelector('.cc-slate-vcard');
    if (!targetCard) return;
    slateActiveKey = targetCard.dataset.slateSkinKey || '';
    const targetLeft = Math.max(0, targetCard.offsetLeft - (slateTrack.clientWidth - targetCard.offsetWidth) / 2);
    if (behavior === 'smooth') {
      slateIgnoreScrollUntil = Date.now() + 420;
      slateTrack.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      slateTrack.scrollLeft = targetLeft;
    }
  };

  if (slateTrack) {
    slateTrack.addEventListener('scroll', scheduleSlate, { passive: true });
    centerActiveSlateCard('auto');
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        centerActiveSlateCard('auto');
        applySlatePerspective();
      });
    } else {
      applySlatePerspective();
    }
  }

  const bindSlateSkinStripItems = () => {
    const stripEl = root.querySelector('[data-slate-skin-strip]');
    if (!stripEl || !slateTrack) return;
    stripEl.querySelectorAll('.cc-mini-vcard').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.slateMiniKey || '';
        const targetCard = key ? slateTrack.querySelector(`.cc-slate-vcard[data-slate-skin-key="${key}"]`) : null;
        if (!targetCard) return;
        slateActiveKey = key;
        slateTrack.querySelectorAll('.cc-slate-vcard').forEach((c) => {
          const act = c === targetCard;
          c.classList.toggle('is-active', act);
          c.setAttribute('aria-pressed', String(act));
        });
        syncSlateMiniStripActive(key, { scrollIntoView: false });
        const titleEl = root.querySelector('[data-slate-skin-title]');
        if (titleEl) titleEl.textContent = targetCard.dataset.slateSkinName || btn.dataset.skinName || '';
        commitSlateSkinDraft(targetCard.dataset.slateSkinKind, targetCard.dataset.slateSkinId);
        const targetLeft = Math.max(0, targetCard.offsetLeft - (slateTrack.clientWidth - targetCard.offsetWidth) / 2);
        slateIgnoreScrollUntil = Date.now() + 420;
        slateTrack.scrollTo({ left: targetLeft, behavior: 'smooth' });
        triggerHaptic('selection');
      });
    });
  };
  bindSlateSkinStripItems();

  const bindSlateCardTaps = () => {
    if (!slateTrack) return;
    slateTrack.querySelectorAll('.cc-slate-vcard').forEach((cardBtn) => {
      cardBtn.addEventListener('click', () => {
        const key = cardBtn.dataset.slateSkinKey || '';
        if (!key || key === slateActiveKey) return;
        slateActiveKey = key;
        slateTrack.querySelectorAll('.cc-slate-vcard').forEach((c) => {
          const act = c === cardBtn;
          c.classList.toggle('is-active', act);
          c.setAttribute('aria-pressed', String(act));
        });
        syncSlateMiniStripActive(key, { scrollIntoView: true });
        const titleEl = root.querySelector('[data-slate-skin-title]');
        if (titleEl) titleEl.textContent = cardBtn.dataset.slateSkinName || '';
        commitSlateSkinDraft(cardBtn.dataset.slateSkinKind, cardBtn.dataset.slateSkinId);
        const targetLeft = Math.max(0, cardBtn.offsetLeft - (slateTrack.clientWidth - cardBtn.offsetWidth) / 2);
        slateIgnoreScrollUntil = Date.now() + 420;
        slateTrack.scrollTo({ left: targetLeft, behavior: 'smooth' });
        triggerHaptic('selection');
      });
    });
  };
  bindSlateCardTaps();

  root.querySelectorAll('[data-slate-skin-cat]').forEach((catBtn) => {
    catBtn.addEventListener('click', () => {
      const nextCat = catBtn.dataset.slateSkinCat || 'all';
      ui = { ...ui, slateSkinCat: nextCat };
      root.querySelectorAll('[data-slate-skin-cat]').forEach((b) => b.classList.toggle('is-active', b === catBtn));
      const activeId = ui.editingWalletId || (domain.accounts || [])[0]?.id;
      const acc = (domain.accounts || []).find((a) => a.id === activeId);
      if (!acc) return;
      const wDraft = ui.customCardDraft?.walletsDraft?.[activeId] || { name: acc.name, styleId: resolveWalletCardStyle(domain.settings?.walletCardStyle) };
      const currency = domain.settings?.currency || 'IDR';
      const app = resolveCardAppearance(domain, acc, wDraft);
      if (slateTrack) {
        slateTrack.innerHTML = renderSlateSkinCardsHtml(domain, acc, wDraft, currency, nextCat);
        bindSlateCardTaps();
        centerActiveSlateCard('auto');
        applySlatePerspective();
        const activeCard = slateTrack.querySelector('.cc-slate-vcard.is-active');
        const titleEl = root.querySelector('[data-slate-skin-title]');
        if (titleEl && activeCard) titleEl.textContent = activeCard.dataset.slateSkinName || '';
      }
      const stripEl = root.querySelector('[data-slate-skin-strip]');
      if (stripEl) {
        stripEl.innerHTML = renderSlateMiniSkinStrip(nextCat, app);
        bindSlateSkinStripItems();
        syncSlateMiniStripActive(slateActiveKey, { scrollIntoView: true });
      }
      triggerHaptic('selection');
    });
  });

  let ccClosing = false;
  const closeCustomCardSheetSmooth = (handoff = null) => {
    if (ccClosing) return;
    const handoffProxy = handoff?.activeProxy || null;
    const handoffRect = handoff?.rect || null;
    const wasSaved = Boolean(handoff?.saved);
    const startSheetOp = Number.isFinite(handoff?.startSheetOpacity) ? handoff.startSheetOpacity : 1;
    const startBackdropOp = Number.isFinite(handoff?.startBackdropOpacity) ? handoff.startBackdropOpacity : 1;
    const landingMs = Number.isFinite(handoff?.landingMs) ? handoff.landingMs : 480;
    if (typeof document !== 'undefined' && document.body && !handoffProxy) {
      document.body.querySelectorAll('.urp-pull-morph-proxy, .urp-pull-scrim').forEach((n) => n.remove());
    }
    const sheetEl = root.querySelector('#urp-custom-card-sheet');
    const backdropElRef = sheetEl?.closest('.sheet-backdrop') || null;
    const homeCard = root.querySelector('.urp-wallet-card[data-depth="0"]');
    const closeGen = ++ccCloseGeneration;
    const finalize = () => {
      ccClosing = false;
      if (closeGen !== ccCloseGeneration) return;
      ui = { ...ui, walletManageOpen: false, walletDetailId: null, customCardDraft: null, customCardViewMode: 'studio', slateSkinTrayOpen: false, slateSkinCat: 'all' };
      if (backdropElRef && backdropElRef.isConnected) {
        backdropElRef.remove();
      }
      if (wasSaved) {
        const curStage = root.querySelector('.urp-wallet-stage');
        if (curStage && ui.activeNav === 'home') {
          const tmp = document.createElement('div');
          tmp.innerHTML = renderWalletCardsStack(domain, ui).trim();
          const nextStage = tmp.firstElementChild;
          if (nextStage) {
            curStage.replaceWith(nextStage);
            nextStage.querySelectorAll('[data-action="toggle-hide-balances"]').forEach((btn) => {
              btn.addEventListener('click', () => {
                triggerHaptic('light');
                ui = { ...ui, hideBalances: !ui.hideBalances };
                render();
              });
            });
            bindWalletCardEvents(root);
            return;
          }
        }
        render();
        return;
      }
      if (homeCard && homeCard.isConnected) {
        homeCard.style.transition = 'none';
        homeCard.style.opacity = '';
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => {
            if (homeCard.isConnected) homeCard.style.transition = '';
          });
        } else {
          homeCard.style.transition = '';
        }
      }
    };
    if (!sheetEl || prefersReducedMotion()) {
      if (handoffProxy?.remove) handoffProxy.remove();
      finalize();
      return;
    }
    ccClosing = true;
    sheetEl.style.pointerEvents = 'none';
    if (backdropElRef) backdropElRef.style.pointerEvents = 'none';
    const sourceCard = sheetEl.classList.contains('is-slate-mode')
      ? sheetEl.querySelector('.cc-slate-vcard.is-active')
      : sheetEl.querySelector('#urp-cc-live-preview');
    if (
      sourceCard &&
      homeCard &&
      typeof sourceCard.getBoundingClientRect === 'function' &&
      typeof homeCard.getBoundingClientRect === 'function'
    ) {
      const snap = captureCardSnapshot(sourceCard);
      const fromRect = handoffRect && handoffRect.width > 0 && handoffRect.height > 0 ? handoffRect : snap.rect;
      const toRect = homeCard.getBoundingClientRect();
      if (fromRect && fromRect.width > 0 && fromRect.height > 0 && toRect.width > 0 && toRect.height > 0) {
        sheetEl.querySelectorAll(
          '.cc-slate-hero, .cc-slate-bottom-dock, .cc-sticky-chrome, .cc-inline-stats, .cc-wallet-pills, .cc-studio-tabs, .custom-card-body'
        ).forEach((el) => {
          if (typeof el.animate === 'function') {
            el.animate(
              [
                { transform: 'translate3d(0, 0, 0)', opacity: 1 },
                { transform: 'translate3d(0, -6px, 0)', opacity: 0 }
              ],
              { duration: Math.round(landingMs * 0.56), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
            );
          }
        });
        [sourceCard.previousElementSibling, sourceCard.nextElementSibling].forEach((el) => {
          if (el && typeof el.animate === 'function') {
            el.animate([{ opacity: el.style.opacity || '0.62' }, { opacity: 0 }], {
              duration: Math.round(landingMs * 0.50),
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'forwards'
            });
          }
        });
        if (typeof sheetEl.animate === 'function') {
          sheetEl.animate(
            [
              { opacity: startSheetOp, transform: 'translate3d(0, 0, 0)' },
              { opacity: 0, transform: 'translate3d(0, -8px, 0)' }
            ],
            { duration: Math.round(landingMs * 0.60), easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
          );
        }
        if (backdropElRef && typeof backdropElRef.animate === 'function') {
          backdropElRef.animate([{ opacity: startBackdropOp }, { opacity: 0 }], {
            duration: Math.round(landingMs * 0.96),
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards'
          });
        }
        sourceCard.style.opacity = '0';
        homeCard.style.transition = 'none';
        homeCard.style.opacity = '0';
        morphCardBetweenRects({
          fromEl: sourceCard,
          fromRect,
          toEl: homeCard,
          toRect,
          activeProxy: handoffProxy,
          reverse: true,
          durationMs: landingMs,
          onDone: finalize
        });
        return;
      }
    }
    if (handoffProxy?.remove) handoffProxy.remove();
    runSharedElementCollapse(sheetEl, finalize, {
      originKey: 'wallet-card',
      fallbackSelector: '.urp-wallet-card[data-depth="0"]',
      durationMs: 420
    });
  };

  if (slateTrack && !slateTrack.dataset.slatePushBackBound) {
    slateTrack.dataset.slatePushBackBound = '1';
    let pbActive = false;
    let pbEngaged = false;
    let pbStartX = 0;
    let pbStartY = 0;
    let pbLastY = 0;
    let pbLastTs = 0;
    let pbVy = 0;
    let pbCurrentY = 0;
    let pbCard = null;
    let pbHomeCard = null;
    let pbSheetEl = null;
    let pbBackdropEl = null;
    let pbFromRect = null;
    let pbToRect = null;
    let pbProxy = null;
    let pbHLayer = null;
    let pbVLayer = null;
    let pbRafId = null;
    let pbSheetOp = 1;
    let pbBackdropOp = 1;

    const cleanupPushBack = () => {
      if (pbRafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(pbRafId);
        pbRafId = null;
      }
      slateTrack.style.overflowX = '';
      if (pbProxy) {
        pbProxy.remove();
        pbProxy = null;
      }
      pbHLayer = null;
      pbVLayer = null;
      if (pbCard?.style) pbCard.style.opacity = '';
      if (pbHomeCard?.style) {
        pbHomeCard.style.transition = '';
        pbHomeCard.style.opacity = '';
      }
      if (pbSheetEl?.style) pbSheetEl.style.opacity = '';
      if (pbBackdropEl?.style) pbBackdropEl.style.opacity = '';
      [pbCard?.previousElementSibling, pbCard?.nextElementSibling].forEach((sib) => {
        if (sib?.style) sib.style.opacity = '';
      });
    };

    const createPushBackProxy = (activeCard, homeCard) => {
      if (typeof document === 'undefined' || !document.body) return false;
      const fromR = activeCard.getBoundingClientRect();
      const toR = homeCard.getBoundingClientRect();
      if (fromR.width <= 0 || fromR.height <= 0 || toR.width <= 0 || toR.height <= 0) return false;
      pbFromRect = fromR;
      pbToRect = toR;

      const styleTokens = Array.from(activeCard.classList || []).filter(
        (c) => c.startsWith('wc-style-') || c === 'has-custom-surface' || c === 'is-light-surface'
      );
      const proxy = document.createElement('div');
      proxy.className = ['urp-wallet-card', ...styleTokens, 'urp-pull-morph-proxy'].join(' ');
      const surf = activeCard.getAttribute('style') || homeCard.getAttribute('style') || '';
      if (surf) proxy.setAttribute('style', surf);
      Object.assign(proxy.style, {
        position: 'fixed',
        zIndex: '9999',
        left: `${fromR.left.toFixed(1)}px`,
        top: `${fromR.top.toFixed(1)}px`,
        width: `${fromR.width.toFixed(1)}px`,
        height: `${fromR.height.toFixed(1)}px`,
        margin: '0',
        padding: '0',
        borderRadius: '24px',
        pointerEvents: 'none',
        overflow: 'hidden',
        transition: 'none',
        transform: 'translate3d(0, 0, 0)',
        opacity: '1',
        boxSizing: 'border-box'
      });

      const artNode = activeCard.querySelector('.wc-art') || homeCard.querySelector('.wc-art');
      if (artNode && typeof artNode.cloneNode === 'function') {
        const artClone = artNode.cloneNode(true);
        if (artClone.style) {
          artClone.style.objectFit = artClone.classList?.contains('wc-art-photo') ? 'cover' : 'fill';
          artClone.style.width = '100%';
          artClone.style.height = '100%';
        }
        proxy.appendChild(artClone);
      }

      const hLayer = document.createElement('div');
      hLayer.setAttribute('data-proxy-horiz', '1');
      Object.assign(hLayer.style, {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: `${toR.width.toFixed(1)}px`,
        height: `${toR.height.toFixed(1)}px`,
        transform: 'translate3d(-50%, -50%, 0)',
        padding: '18px 20px 16px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '1',
        opacity: '0'
      });
      ['.wc-top-row', '.wc-mid-row', '.wc-bot-row'].forEach((sel) => {
        const row = homeCard.querySelector(sel);
        if (row && typeof row.cloneNode === 'function') hLayer.appendChild(row.cloneNode(true));
      });
      const vNameTxt = activeCard.querySelector('.cc-slate-vname')?.textContent;
      const hNameEl = hLayer.querySelector('.wc-name');
      if (vNameTxt && hNameEl) hNameEl.textContent = vNameTxt;

      const vLayer = document.createElement('div');
      vLayer.setAttribute('data-proxy-vert', '1');
      Object.assign(vLayer.style, {
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: `${fromR.width.toFixed(1)}px`,
        height: `${fromR.height.toFixed(1)}px`,
        transform: 'translate3d(-50%, -50%, 0)',
        padding: '20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxSizing: 'border-box',
        pointerEvents: 'none',
        zIndex: '1',
        opacity: '1'
      });
      ['.cc-slate-vtop', '.cc-slate-vmid', '.cc-slate-vbot'].forEach((sel) => {
        const row = activeCard.querySelector(sel);
        if (row && typeof row.cloneNode === 'function') vLayer.appendChild(row.cloneNode(true));
      });

      proxy.append(hLayer, vLayer);
      document.body.appendChild(proxy);
      activeCard.style.opacity = '0';
      homeCard.style.transition = 'none';
      homeCard.style.opacity = '0';
      pbProxy = proxy;
      pbHLayer = hLayer;
      pbVLayer = vLayer;
      return true;
    };

    const applyPushBackFrame = () => {
      pbRafId = null;
      if (!pbEngaged || !pbProxy || !pbFromRect || !pbToRect) return;
      const upDist = Math.max(0, -pbCurrentY);
      const rawP = upDist / 145;
      const p = rawP <= 1 ? rawP : Math.min(1.04, 1 + (rawP - 1) * 0.12);
      const shapeP = Math.min(1, p);
      const curL = pbFromRect.left + (pbToRect.left - pbFromRect.left) * shapeP;
      const curT = pbFromRect.top + (pbToRect.top - pbFromRect.top) * p;
      const curW = pbFromRect.width + (pbToRect.width - pbFromRect.width) * shapeP;
      const curH = pbFromRect.height + (pbToRect.height - pbFromRect.height) * shapeP;
      const curR = 24 - 2 * shapeP;

      pbProxy.style.left = `${curL.toFixed(1)}px`;
      pbProxy.style.top = `${curT.toFixed(1)}px`;
      pbProxy.style.width = `${curW.toFixed(1)}px`;
      pbProxy.style.height = `${curH.toFixed(1)}px`;
      pbProxy.style.borderRadius = `${curR.toFixed(1)}px`;

      if (pbVLayer) pbVLayer.style.opacity = String(Math.max(0, 1 - shapeP * 2.1).toFixed(3));
      if (pbHLayer) pbHLayer.style.opacity = String(Math.max(0, Math.min(1, (shapeP - 0.30) / 0.58)).toFixed(3));

      pbSheetOp = Math.max(0, 1 - shapeP * 1.3);
      pbBackdropOp = Math.max(0.08, 1 - shapeP * 0.90);
      if (pbSheetEl?.style) pbSheetEl.style.opacity = pbSheetOp.toFixed(3);
      if (pbBackdropEl?.style) pbBackdropEl.style.opacity = pbBackdropOp.toFixed(3);
      const sibOp = (0.62 * Math.max(0, 1 - shapeP * 1.6)).toFixed(3);
      [pbCard?.previousElementSibling, pbCard?.nextElementSibling].forEach((sib) => {
        if (sib?.style) sib.style.opacity = sibOp;
      });
    };

    slateTrack.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      if (ccClosing || prefersReducedMotion()) return;
      const activeBtn = e.target.closest('.cc-slate-vcard.is-active');
      if (!activeBtn) return;
      pbActive = true;
      pbEngaged = false;
      pbStartX = e.clientX;
      pbStartY = e.clientY;
      pbLastY = e.clientY;
      pbLastTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      pbVy = 0;
      pbCurrentY = 0;
      pbCard = activeBtn;
      pbHomeCard = root.querySelector('.urp-wallet-card[data-depth="0"]');
      pbSheetEl = root.querySelector('#urp-custom-card-sheet');
      pbBackdropEl = pbSheetEl?.closest('.sheet-backdrop') || null;
      pbSheetOp = 1;
      pbBackdropOp = 1;
    });

    slateTrack.addEventListener(
      'touchmove',
      (e) => {
        if (pbActive && pbEngaged) e.preventDefault();
      },
      { passive: false }
    );

    slateTrack.addEventListener('pointermove', (e) => {
      if (!pbActive) return;
      const mx = e.clientX - pbStartX;
      const my = e.clientY - pbStartY;
      if (!pbEngaged && my < -12 && Math.abs(my) > Math.abs(mx) * 1.25) {
        if (!pbCard?.isConnected || !pbHomeCard?.isConnected || !createPushBackProxy(pbCard, pbHomeCard)) {
          pbActive = false;
          return;
        }
        pbEngaged = true;
        slateTrack.style.overflowX = 'hidden';
        try {
          slateTrack.setPointerCapture(e.pointerId);
        } catch {}
      }
      if (!pbEngaged) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const dt = Math.max(8, now - pbLastTs);
      pbVy = pbVy * 0.55 + ((e.clientY - pbLastY) / dt) * 0.45;
      pbLastY = e.clientY;
      pbLastTs = now;
      pbCurrentY = my;
      if (!pbRafId && typeof requestAnimationFrame === 'function') {
        pbRafId = requestAnimationFrame(applyPushBackFrame);
      } else if (typeof requestAnimationFrame !== 'function') {
        applyPushBackFrame();
      }
    });

    const endPushBack = () => {
      if (!pbActive) return;
      const wasEngaged = pbEngaged;
      const finalY = pbCurrentY;
      const finalVy = pbVy;
      pbActive = false;
      pbEngaged = false;
      slateTrack.style.overflowX = '';
      if (!wasEngaged) return;
      if (pbRafId && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(pbRafId);
        pbRafId = null;
      }
      if (pbProxy) applyPushBackFrame();
      const upDist = -finalY;
      if (upDist > 62 || (finalVy < -0.4 && upDist > 24)) {
        const handedProxy = pbProxy;
        const handedRect = handedProxy ? handedProxy.getBoundingClientRect() : pbFromRect;
        const distFactor = Math.max(0.18, 1 - Math.min(1, upDist / 145));
        const speedTrim = Math.min(90, Math.max(0, -finalVy * 45));
        const landingMs = Math.max(360, Math.min(520, Math.round(410 + distFactor * 100 - speedTrim)));
        pbProxy = null;
        pbHLayer = null;
        pbVLayer = null;
        if (pbSheetEl?.style) pbSheetEl.style.opacity = '';
        if (pbBackdropEl?.style) pbBackdropEl.style.opacity = '';
        [pbCard?.previousElementSibling, pbCard?.nextElementSibling].forEach((sib) => {
          if (sib?.style) sib.style.opacity = '';
        });
        closeCustomCardSheetSmooth({
          activeProxy: handedProxy,
          rect: handedRect,
          landingMs,
          startSheetOpacity: pbSheetOp,
          startBackdropOpacity: pbBackdropOp
        });
        return;
      }
      if (pbProxy && pbFromRect && typeof pbProxy.animate === 'function') {
        const proxyRef = pbProxy;
        const hRef = pbHLayer;
        const vRef = pbVLayer;
        const cardRef = pbCard;
        const homeRef = pbHomeCard;
        const sheetRef = pbSheetEl;
        const backRef = pbBackdropEl;
        const target = pbFromRect;
        pbProxy = null;
        pbHLayer = null;
        pbVLayer = null;
        if (sheetRef?.style && typeof sheetRef.animate === 'function') {
          sheetRef.animate([{ opacity: pbSheetOp }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
          sheetRef.style.opacity = '';
        }
        if (backRef?.style && typeof backRef.animate === 'function') {
          backRef.animate([{ opacity: pbBackdropOp }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
          backRef.style.opacity = '';
        }
        [cardRef?.previousElementSibling, cardRef?.nextElementSibling].forEach((sib) => {
          if (sib?.style) sib.style.opacity = '';
        });
        if (vRef && typeof vRef.animate === 'function') {
          vRef.animate([{ opacity: vRef.style.opacity || '0' }, { opacity: 1 }], { duration: 280, easing: 'ease-out', fill: 'forwards' });
        }
        if (hRef && typeof hRef.animate === 'function') {
          hRef.animate([{ opacity: hRef.style.opacity || '0' }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
        }
        const springBack = proxyRef.animate(
          [
            {
              left: proxyRef.style.left,
              top: proxyRef.style.top,
              width: proxyRef.style.width,
              height: proxyRef.style.height,
              borderRadius: proxyRef.style.borderRadius || '23px'
            },
            {
              left: `${target.left.toFixed(1)}px`,
              top: `${target.top.toFixed(1)}px`,
              width: `${target.width.toFixed(1)}px`,
              height: `${target.height.toFixed(1)}px`,
              borderRadius: '24px'
            }
          ],
          { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
        let done = false;
        const restore = () => {
          if (done) return;
          done = true;
          if (cardRef?.style) cardRef.style.opacity = '';
          if (homeRef?.style) {
            homeRef.style.transition = '';
            homeRef.style.opacity = '';
          }
          proxyRef.remove();
        };
        springBack.finished.then(restore, restore);
        setTimeout(restore, 400);
      } else {
        cleanupPushBack();
      }
    };

    slateTrack.addEventListener('pointerup', endPushBack);
    slateTrack.addEventListener('pointercancel', endPushBack);
  }

  const ccBackdrop = root.querySelector('.sheet-backdrop[data-action="cancel-custom-card"]');
  if (ccBackdrop && !ccBackdrop.dataset.ccBackdropBound) {
    ccBackdrop.dataset.ccBackdropBound = '1';
    ccBackdrop.addEventListener('click', (e) => {
      if (e.target !== ccBackdrop) return;
      closeCustomCardSheetSmooth();
    });
  }

  const refreshCustomCardSheetInPlace = ({ animatePreview = false } = {}) => {
    const liveSheet = root.querySelector('#urp-custom-card-sheet');
    if (!liveSheet || !ui.walletManageOpen) {
      render();
      return;
    }
    const prevBodyScroll = liveSheet.querySelector('.custom-card-body')?.scrollTop || 0;
    const prevPillsScroll = liveSheet.querySelector('.cc-wallet-pills')?.scrollLeft || 0;
    const tmp = document.createElement('div');
    tmp.innerHTML = renderWalletManageSheet(domain, ui).trim();
    const nextSheet = tmp.querySelector('#urp-custom-card-sheet');
    if (!nextSheet) {
      render();
      return;
    }
    liveSheet.innerHTML = nextSheet.innerHTML;
    const nextBody = liveSheet.querySelector('.custom-card-body');
    if (nextBody && prevBodyScroll > 0) nextBody.scrollTop = prevBodyScroll;
    const nextPills = liveSheet.querySelector('.cc-wallet-pills');
    if (nextPills && prevPillsScroll > 0) nextPills.scrollLeft = prevPillsScroll;
    bindCustomCardSheetEvents(liveSheet);
    if (animatePreview && !prefersReducedMotion()) {
      const previewEl = liveSheet.querySelector('#urp-cc-live-preview');
      if (previewEl && typeof previewEl.animate === 'function') {
        previewEl.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 165, easing: 'ease-out' });
      }
    }
  };

  const bindCustomCardSheetEvents = (ccSheet) => {
    if (!ccSheet) return;

    ccSheet.querySelectorAll('[data-select-editing-wallet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextId = btn.dataset.selectEditingWallet || null;
        if (nextId && nextId === (ui.customCardDraft?.editingWalletId || ui.editingWalletId)) return;
        const draft = ui.customCardDraft || createCustomCardDraft(domain, nextId);
        triggerHaptic('light');
        ui = {
          ...ui,
          editingWalletId: nextId,
          customCardDraft: { ...draft, editingWalletId: nextId }
        };
        refreshCustomCardSheetInPlace({ animatePreview: true });
      });
    });

    ccSheet.querySelectorAll('[data-cc-wallet-name]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const wid = inp.dataset.ccWalletName;
        const draft = ui.customCardDraft || createCustomCardDraft(domain, wid);
        const prevW = draft.walletsDraft?.[wid] || { name: '', styleId: DEFAULT_STYLE_FALLBACK };
        ui = {
          ...ui,
          customCardDraft: {
            ...draft,
            walletsDraft: {
              ...draft.walletsDraft,
              [wid]: { ...prevW, name: inp.value }
            }
          }
        };
        const liveNameEl = ccSheet.querySelector('#urp-cc-preview-name');
        if (liveNameEl) liveNameEl.textContent = inp.value.trim() || 'Dompet';
      });
    });

    ccSheet.querySelectorAll('[data-action="cancel-custom-card"], [data-action="close-wallet-sheet"]').forEach((el) => {
      el.addEventListener('click', () => {
        closeCustomCardSheetSmooth();
      });
    });

    ccSheet.querySelector('[data-action="save-custom-card"]')?.addEventListener('click', async () => {
      const draft = ui.customCardDraft || createCustomCardDraft(domain, ui.editingWalletId);
      let nextDomain = domain;
      const nextStyleMap = {
        ...(nextDomain.settings?.walletCardStylesById && typeof nextDomain.settings.walletCardStylesById === 'object'
          ? nextDomain.settings.walletCardStylesById
          : {})
      };
      for (const [wid, wDraft] of Object.entries(draft.walletsDraft || {})) {
        const trimmedName = String(wDraft.name || '').trim();
        const existingAcc = (nextDomain.accounts || []).find((a) => a.id === wid);
        if (existingAcc) {
          const patch = {};
          if (trimmedName && trimmedName !== existingAcc.name) patch.name = trimmedName;
          if (wDraft.walletType && wDraft.walletType !== existingAcc.walletType) patch.walletType = wDraft.walletType;
          if (wDraft.walletIcon && wDraft.walletIcon !== existingAcc.walletIcon) patch.walletIcon = wDraft.walletIcon;
          if (wDraft.styleId && wDraft.styleId !== existingAcc.cardStyle) patch.cardStyle = resolveWalletCardStyle(wDraft.styleId);
          const nextPat = resolveCardPattern(wDraft.cardPattern || 'auto', 'auto');
          if (nextPat !== (existingAcc.cardPattern || 'auto')) patch.cardPattern = nextPat;
          const nextBg = normalizeHexColor(wDraft.cardCustomBg, '');
          if (nextBg !== (existingAcc.cardCustomBg || '')) patch.cardCustomBg = nextBg;
          const nextGlow = normalizeHexColor(wDraft.cardGlowColor, '');
          if (nextGlow !== (existingAcc.cardGlowColor || '')) patch.cardGlowColor = nextGlow;
          const nextPos = wDraft.cardGlowPos || 'top-right';
          if (nextPos !== (existingAcc.cardGlowPos || 'top-right')) patch.cardGlowPos = nextPos;
          const nextHideChip = Boolean(wDraft.cardHideChip);
          if (nextHideChip !== Boolean(existingAcc.cardHideChip)) patch.cardHideChip = nextHideChip;
          const nextArtId = resolveCardArtId(wDraft.cardArtId);
          if (nextArtId !== (existingAcc.cardArtId || '')) patch.cardArtId = nextArtId;
          if (Object.keys(patch).length > 0) {
            nextDomain = updateAccount(nextDomain, wid, patch);
          }
        }
        if (wDraft.styleId) {
          nextStyleMap[wid] = resolveWalletCardStyle(wDraft.styleId);
        }
      }
      nextDomain = {
        ...nextDomain,
        settings: {
          ...nextDomain.settings,
          walletCardStyle: resolveWalletCardStyle(draft.fallbackStyleId || nextDomain.settings?.walletCardStyle),
          walletCardStylesById: nextStyleMap,
          walletCardAnim: resolveWalletCardAnim(draft.walletCardAnim || nextDomain.settings?.walletCardAnim),
          homeWalletIds: Array.isArray(draft.homeWalletIds) ? draft.homeWalletIds.slice(0, 3) : []
        }
      };
      if (typeof window !== 'undefined') window.__urpCardAnimOverride = '';
      domain = nextDomain;
      await persistDomain();
      triggerHaptic('success');
      showStatusToast('Custom Card disimpan');
      closeCustomCardSheetSmooth({ saved: true });
    });

    ccSheet.querySelectorAll('[data-pick-wallet-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTypeId = btn.dataset.pickWalletType;
        const targetWalletId = btn.dataset.walletTarget;
        const typeObj = WALLET_TYPES.find((t) => t.id === nextTypeId);
        if (!typeObj || !targetWalletId || targetWalletId === 'preview') return;
        const draft = ui.customCardDraft || createCustomCardDraft(domain, targetWalletId);
        const prevW = draft.walletsDraft?.[targetWalletId] || { name: '', styleId: DEFAULT_STYLE_FALLBACK };
        triggerHaptic('selection');
        ui = {
          ...ui,
          customCardDraft: {
            ...draft,
            walletsDraft: {
              ...draft.walletsDraft,
              [targetWalletId]: {
                ...prevW,
                walletType: typeObj.id,
                walletIcon: typeObj.defaultIcon
              }
            }
          }
        };
        refreshCustomCardSheetInPlace({ animatePreview: true });
      });
    });

    ccSheet.querySelectorAll('[data-pick-wallet-icon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIcon = btn.dataset.pickWalletIcon;
        const targetWalletId = btn.dataset.walletTarget;
        if (!nextIcon || !targetWalletId || targetWalletId === 'preview') return;
        const draft = ui.customCardDraft || createCustomCardDraft(domain, targetWalletId);
        const prevW = draft.walletsDraft?.[targetWalletId] || { name: '', styleId: DEFAULT_STYLE_FALLBACK };
        triggerHaptic('selection');
        ui = {
          ...ui,
          customCardDraft: {
            ...draft,
            walletsDraft: {
              ...draft.walletsDraft,
              [targetWalletId]: {
                ...prevW,
                walletIcon: nextIcon
              }
            }
          }
        };
        refreshCustomCardSheetInPlace({ animatePreview: true });
      });
    });

    const updateCustomCardDraft = (targetWalletId, patchFn, { rerender = true, animatePreview = true } = {}) => {
      const draft = ui.customCardDraft || createCustomCardDraft(domain, targetWalletId);
      const wid = targetWalletId && targetWalletId !== 'preview' ? targetWalletId : null;
      if (wid) {
        const prevW = draft.walletsDraft?.[wid] || { name: '', styleId: DEFAULT_STYLE_FALLBACK };
        const nextW = patchFn(prevW);
        ui = {
          ...ui,
          customCardDraft: {
            ...draft,
            walletsDraft: { ...draft.walletsDraft, [wid]: nextW }
          }
        };
      } else {
        const nextFallback = patchFn({ styleId: draft.fallbackStyleId });
        ui = {
          ...ui,
          customCardDraft: { ...draft, fallbackStyleId: nextFallback.styleId || draft.fallbackStyleId }
        };
      }
      if (rerender) refreshCustomCardSheetInPlace({ animatePreview });
    };

    const refreshLiveCustomPreview = (targetWalletId) => {
      const previewEl = ccSheet.querySelector('#urp-cc-live-preview');
      if (!previewEl) return;
      const draft = ui.customCardDraft;
      const wDraft = draft?.walletsDraft?.[targetWalletId] || {};
      const acc = (domain.accounts || []).find((a) => a.id === targetWalletId) || {};
      const app = resolveCardAppearance(domain, acc, wDraft);
      previewEl.setAttribute('style', app.inlineStyle || '');
      previewEl.dataset.cardStyle = app.styleId;
      previewEl.dataset.cardPattern = app.patternId;
      previewEl.classList.toggle('has-custom-surface', app.hasCustomSurface);
      previewEl.classList.toggle('is-light-surface', app.isLightSurface);
      const oldArt = previewEl.querySelector('.wc-art');
      if (oldArt) oldArt.remove();
      const artHtml = app.cardArtId ? '' : renderCardStyleArtwork(app.styleId, {
        uid: `prev_${targetWalletId || 'preview'}`,
        patternId: app.patternId,
        glowColor: app.glowColor,
        glowPosId: app.glowPosId
      });
      if (artHtml) previewEl.insertAdjacentHTML('afterbegin', artHtml);
    };

    ccSheet.querySelectorAll('[data-pick-card-pattern]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPattern = resolveCardPattern(btn.dataset.pickCardPattern, 'clean');
        const targetWalletId = btn.dataset.walletTarget;
        triggerHaptic('selection');
        updateCustomCardDraft(targetWalletId, (prevW) => ({ ...prevW, cardPattern: nextPattern }));
      });
    });

    ccSheet.querySelectorAll('[data-cc-art-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCat = btn.dataset.ccArtCat || 'all';
        ui = { ...ui, customCardArtCat: nextCat };
        triggerHaptic('selection');
        ccSheet.querySelectorAll('[data-cc-art-cat]').forEach((b) => {
          const on = b.dataset.ccArtCat === nextCat;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        ccSheet.querySelectorAll('.cc-art-tile').forEach((tile) => {
          const show = nextCat === 'all' || tile.dataset.artCat === nextCat;
          tile.hidden = !show;
        });
      });
    });

    ccSheet.querySelectorAll('[data-pick-card-art]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextArtId = resolveCardArtId(btn.dataset.pickCardArt);
        const targetWalletId = btn.dataset.walletTarget;
        if (!nextArtId) return;
        triggerHaptic('selection');
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardArtId: nextArtId,
          cardCustomBg: '',
          cardGlowColor: ''
        }));
      });
    });

    ccSheet.querySelectorAll('[data-pick-metal-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mp = METAL_CARD_PALETTES.find((m) => m.id === btn.dataset.pickMetalPreset);
        const targetWalletId = btn.dataset.walletTarget;
        if (!mp) return;
        triggerHaptic('selection');
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardArtId: '',
          styleId: mp.styleId,
          cardPattern: prevW.cardPattern && prevW.cardPattern !== 'auto' ? prevW.cardPattern : mp.pattern,
          cardCustomBg: mp.bg,
          cardGlowColor: mp.glow,
          cardGlowPos: prevW.cardGlowPos && prevW.cardGlowPos !== 'none' ? prevW.cardGlowPos : mp.glowPos
        }));
      });
    });

    ccSheet.querySelectorAll('[data-cc-custom-bg]').forEach((inp) => {
      const applyBg = (rerender) => {
        const targetWalletId = inp.dataset.ccCustomBg;
        const hex = normalizeHexColor(inp.value, '');
        if (!hex) return;
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardCustomBg: hex,
          cardPattern: prevW.cardPattern && prevW.cardPattern !== 'auto' ? prevW.cardPattern : 'metal-mesh'
        }), { rerender, animatePreview: false });
        if (!rerender) refreshLiveCustomPreview(targetWalletId);
      };
      inp.addEventListener('input', () => applyBg(false));
      inp.addEventListener('change', () => applyBg(true));
    });

    ccSheet.querySelectorAll('[data-cc-custom-glow]').forEach((inp) => {
      const applyGlow = (rerender) => {
        const targetWalletId = inp.dataset.ccCustomGlow;
        const hex = normalizeHexColor(inp.value, '');
        if (!hex) return;
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardGlowColor: hex,
          cardGlowPos: prevW.cardGlowPos === 'none' ? 'top-right' : (prevW.cardGlowPos || 'top-right')
        }), { rerender, animatePreview: false });
        if (!rerender) refreshLiveCustomPreview(targetWalletId);
      };
      inp.addEventListener('input', () => applyGlow(false));
      inp.addEventListener('change', () => applyGlow(true));
    });

    ccSheet.querySelectorAll('[data-pick-glow-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = normalizeHexColor(btn.dataset.pickGlowPreset, '');
        const targetWalletId = btn.dataset.walletTarget;
        if (!hex) return;
        triggerHaptic('light');
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardGlowColor: hex,
          cardGlowPos: prevW.cardGlowPos === 'none' ? 'top-right' : (prevW.cardGlowPos || 'top-right')
        }));
      });
    });

    ccSheet.querySelectorAll('[data-pick-glow-pos]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pos = btn.dataset.pickGlowPos || 'top-right';
        const targetWalletId = btn.dataset.walletTarget;
        triggerHaptic('selection');
        updateCustomCardDraft(targetWalletId, (prevW) => ({ ...prevW, cardGlowPos: pos }));
      });
    });

    ccSheet.querySelectorAll('[data-toggle-card-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetWalletId = btn.dataset.toggleCardChip;
        triggerHaptic('selection');
        updateCustomCardDraft(targetWalletId, (prevW) => ({ ...prevW, cardHideChip: !prevW.cardHideChip }));
      });
    });

    ccSheet.querySelectorAll('[data-action="reset-custom-card-colors"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetWalletId = btn.dataset.walletTarget;
        triggerHaptic('light');
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardArtId: '',
          cardCustomBg: '',
          cardGlowColor: '',
          cardGlowPos: 'top-right'
        }));
      });
    });

    ccSheet.querySelectorAll('[data-pick-wallet-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStyle = resolveWalletCardStyle(btn.dataset.pickWalletStyle);
        const targetWalletId = btn.dataset.walletTarget;
        triggerHaptic('light');
        updateCustomCardDraft(targetWalletId, (prevW) => ({
          ...prevW,
          cardArtId: '',
          styleId: nextStyle,
          cardCustomBg: '',
          cardGlowColor: '',
          cardPattern: prevW.cardPattern && prevW.cardPattern !== 'auto' ? prevW.cardPattern : 'auto'
        }));
      });
    });

    ccSheet.querySelectorAll('[data-toggle-home-wallet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.toggleHomeWallet;
        const draft = ui.customCardDraft || createCustomCardDraft(domain, ui.editingWalletId);
        const current = Array.isArray(draft.homeWalletIds) && draft.homeWalletIds.length > 0
          ? [...draft.homeWalletIds]
          : (domain.accounts || []).slice(0, 3).map((a) => a.id);
        let next;
        if (current.includes(targetId)) {
          next = current.length > 1 ? current.filter((id) => id !== targetId) : current;
        } else if (current.length < 3) {
          next = [...current, targetId];
        } else {
          next = current;
        }
        triggerHaptic('light');
        ui = { ...ui, customCardDraft: { ...draft, homeWalletIds: next } };
        refreshCustomCardSheetInPlace({ animatePreview: false });
      });
    });

    ccSheet.querySelectorAll('[data-pick-card-anim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextAnim = resolveWalletCardAnim(btn.dataset.pickCardAnim);
        const draft = ui.customCardDraft || createCustomCardDraft(domain, ui.editingWalletId);
        triggerHaptic('selection');
        ui = { ...ui, customCardDraft: { ...draft, walletCardAnim: nextAnim } };
        ccSheet.querySelectorAll('[data-pick-card-anim]').forEach((b) => {
          const on = b.dataset.pickCardAnim === nextAnim;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
      });
    });

    ccSheet.querySelectorAll('[data-move-home-wallet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.moveHomeWallet;
        const draft = ui.customCardDraft || createCustomCardDraft(domain, ui.editingWalletId);
        const current = [...(draft.homeWalletIds || [])];
        const idx = current.indexOf(targetId);
        if (idx > 0) {
          [current[idx - 1], current[idx]] = [current[idx], current[idx - 1]];
          triggerHaptic('light');
          ui = { ...ui, customCardDraft: { ...draft, homeWalletIds: current } };
          refreshCustomCardSheetInPlace({ animatePreview: false });
        }
      });
    });

    ccSheet.querySelectorAll('[data-cc-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const orderMap = { appearance: 0, identity: 1, order: 2 };
        const prevTab = ui.customCardTab || 'appearance';
        const nextTab = tabBtn.dataset.ccTab || 'appearance';
        if (nextTab === prevTab) return;
        triggerHaptic('selection');
        ui = { ...ui, customCardTab: nextTab };
        ccSheet.querySelectorAll('[data-cc-tab]').forEach((b) => {
          const on = b.dataset.ccTab === nextTab;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', String(on));
        });
        let activePane = null;
        ccSheet.querySelectorAll('[data-cc-pane]').forEach((p) => {
          const on = p.dataset.ccPane === nextTab;
          p.classList.toggle('is-active', on);
          if (on) activePane = p;
        });
        const bodyEl = ccSheet.querySelector('.custom-card-body');
        if (bodyEl) bodyEl.scrollTop = 0;
        animateStudioTabPane(ccSheet.querySelector('.cc-studio-tabs'), orderMap[nextTab] ?? 0, activePane);
      });
    });

    const ccHandle = ccSheet.querySelector('[data-sheet-drag]');
    if (ccHandle) {
      bindSheetDragGesture(ccHandle, ccSheet, {
        onClose: () => {
          ui = { ...ui, walletManageOpen: false, customCardDraft: null };
          render();
        }
      });
    }
  };

  bindCustomCardSheetEvents(root.querySelector('#urp-custom-card-sheet'));
  const wgSheet = root.querySelector('#urp-widget-config-sheet');
  const wgHandle = wgSheet?.querySelector('[data-sheet-drag]');
  if (wgSheet && wgHandle) {
    bindSheetDragGesture(wgHandle, wgSheet, {
      onClose: () => {
        ui = { ...ui, widgetConfigOpen: false, widgetDraft: null };
        render();
      }
    });
  }
}

const DEFAULT_STYLE_FALLBACK = 'pink-confetti';
let statusToastTimer = null;

function showStatusToast(message, kind = 'success', durationMs = 2300) {
  if (statusToastTimer) clearTimeout(statusToastTimer);
  ui = { ...ui, statusToast: { message, kind } };
  statusToastTimer = setTimeout(() => {
    ui = { ...ui, statusToast: null };
    render();
  }, Math.max(800, Number(durationMs) || 2300));
}

function applyThemeAttribute(themeMode = 'dark') {
  if (typeof document === 'undefined') return;
  const resolved = themeMode === 'light' || themeMode === 'cream' || themeMode === 'system' ? themeMode : 'dark';
  document.documentElement.dataset.theme = resolved;
  let effective = resolved;
  if (effective === 'system' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    effective = window.matchMedia('(prefers-color-scheme: light)').matches ? 'system-light' : 'dark';
  }
  const themeColor =
    effective === 'light'
      ? '#fafafa'
      : effective === 'cream'
        ? '#f7f4ee'
        : effective === 'system-light'
          ? '#f2f2f7'
          : '#000000';
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', themeColor);
}

function renderStatusToast() {
  if (!ui.statusToast?.message || ui.undoToast?.tx) return '';
  return `
    <div class="undo-toast status-toast is-${ui.statusToast.kind || 'success'}" role="status" aria-live="polite">
      <span class="status-toast-dot"></span>
      <span class="undo-toast-text">${ui.statusToast.message}</span>
    </div>
  `;
}

function renderUndoToast() {
  if (!ui.undoToast?.tx) return '';
  return `
    <div class="undo-toast" id="urp-undo-toast" role="status" aria-live="polite">
      <span class="undo-toast-icon">${icon('trash', { size: 15 })}</span>
      <span class="undo-toast-text">Transaksi dihapus</span>
      <div class="undo-toast-actions">
        <button type="button" class="undo-toast-btn" data-action="undo-delete-tx">Urungkan</button>
        <button type="button" class="undo-toast-close" data-action="dismiss-undo-toast" aria-label="Tutup">×</button>
      </div>
    </div>
  `;
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.glowVariant = String(ui.glowVariant ?? 0);
    document.documentElement.dataset.treemapPalette = resolveTreemapPalette(domain.settings?.homeTreemapPalette);
    document.documentElement.dataset.activeNav = String(ui.activeNav || 'home');
    document.documentElement.dataset.homeFold = String(ui.homeFoldPage === 1 ? 1 : 0);
  }

  const prevSheetScrollTop = root.querySelector('.custom-card-body')?.scrollTop || 0;
  const prevPillsScrollLeft = root.querySelector('.cc-wallet-pills')?.scrollLeft || 0;
  const prevDaySheetEl = root.querySelector('.day-sheet');
  const prevOpenSheetKey = prevDaySheetEl ? (prevDaySheetEl.id || 'day-sheet') : null;
  applyThemeAttribute(domain.settings?.themeMode || 'dark');

  const showWelcome = shouldShowWelcomeScreen(domain, ui) || Boolean(ui.devicePairingSession && !ui.welcomeSkipped);
  if (showWelcome) {
    root.innerHTML = `
      <div class="urp-shell urp-shell--welcome" data-standalone="${Boolean(ui.pwa?.isStandalone)}" data-online="${ui.pwa?.isOnline !== false}">
        ${renderWelcomeScreen(ui)}
        ${renderStatusToast()}
      </div>
    `;
    startWelcomeMascotController(root);
    root.querySelector('[data-action="welcome-google-signin"]')?.addEventListener('click', () => {
      void runZeroFrictionGoogleLogin({ fromWelcome: true });
    });
    root.querySelector('[data-action="skip-welcome"]')?.addEventListener('click', async () => {
      if (storage?.setSyncCursor) {
        await storage.setSyncCursor('welcome_skipped', '1');
      }
      const seeded = seedStarterCatalogIfEmpty(domain);
      if (seeded !== domain && storage) {
        domain = await storage.saveState(seeded);
        lastPersistedDomain = JSON.parse(JSON.stringify(domain));
      }
      ui = { ...ui, welcomeSkipped: true, welcomeError: null };
      render();
    });
    root.querySelector('[data-action="cancel-device-pairing"]')?.addEventListener('click', async () => {
      const session = ui.devicePairingSession;
      stopPairingPoll();
      if (session?.reqPath && syncCoordinator?.transport?.deletePairingFile) {
        await syncCoordinator.transport.deletePairingFile(session.reqPath).catch(() => {});
      }
      ui = { ...ui, devicePairingSession: null, legacyAccountUnlockAvailable: false, welcomeError: null };
      render();
    });
    if (googleAuth?.getState()?.clientId) {
      googleAuth.preloadGis().catch(() => {});
    }
    return;
  }

  const desktopSlots = [
    { slot: 'home', label: 'Home', icon: 'home', active: ui.activeNav === 'home' },
    { slot: 'calendar', label: 'Calendar', icon: 'calendar', active: ui.activeNav === 'calendar' || ui.activeNav === 'transactions' },
    { slot: 'statistics', label: 'Statistik', icon: 'chartBar', active: ui.activeNav === 'statistics' },
    { slot: 'search', label: 'Mencari', icon: 'search', active: ui.activeNav === 'search' || (ui.activeTab === 'mencari' && ui.activeNav !== 'home') },
    { slot: 'settings', label: 'Pengaturan', icon: 'gear', active: ui.activeNav === 'settings' || (ui.activeTab === 'pengaturan' && ui.activeNav !== 'home' && ui.activeNav !== 'statistics') }
  ];

  let mainContent = '';
  if (ui.activeNav === 'home') {
    mainContent = renderHomeView(domain, ui);
  } else {
    if (ui.activeTab === 'transaksi') mainContent = renderTransaksiTab(domain, ui);
    if (ui.activeTab === 'pengaturan') mainContent = renderPengaturanTab(domain, ui, receipts);
    if (ui.activeTab === 'mencari') mainContent = renderMencariTab(domain, ui.search, { hideBalances: ui.hideBalances });
  }

  const hasOverlay = Boolean(
    ui.monthPickerOpen ||
    ui.daySheetISO ||
    ui.manualModal ||
    ui.settingsModal ||
    ui.detailReceiptId ||
    ui.deleteConfirmTx ||
    ui.walletManageOpen ||
    ui.widgetConfigOpen ||
    ui.statsWidgetConfigOpen ||
    ui.streakSheetOpen ||
    ui.streakCelebration ||
    ui.monthlyReceiptModal
  );

  const inSubpage = Boolean(ui.activeTab === 'pengaturan' && ui.activeSettingPage && ui.activeNav !== 'statistics');
  const hadManualModalEl = Boolean(root.querySelector('.manual-modal'));

  preserveScrollAcrossRender(root, () => {
    root.innerHTML = `
    <div class="urp-shell" data-has-overlay="${hasOverlay}" data-in-subpage="${inSubpage}" data-standalone="${Boolean(ui.pwa?.isStandalone)}" data-online="${ui.pwa?.isOnline !== false}">
      <div class="desktop-top-tabs">
        <nav class="desktop-tab-pill" aria-label="Navigasi Utama">
          ${desktopSlots.map((item) => `
            <button class="desktop-tab-btn ${item.active ? 'is-active' : ''}" type="button" data-nav-slot="${item.slot}" aria-current="${item.active ? 'page' : 'false'}">
              ${icon(item.icon, { size: 18 })}
              <span>${item.label}</span>
            </button>
          `).join('')}
        </nav>
        <button class="desktop-add-btn" type="button" data-nav-slot="add" aria-label="Tambah Transaksi">
          ${icon('plus', { size: 16, strokeWidth: 2.5 })}
          <span>Tambah</span>
        </button>
      </div>

      <main class="urp-main ${ui.viewEnterClass || ''}" data-tab="${ui.activeTab}" data-home-pager="${ui.activeNav === 'home' ? 'true' : 'false'}" data-stats-fullscreen="${ui.activeNav === 'statistics' ? 'true' : 'false'}">
        ${mainContent}
      </main>

      ${ui.activeTab === 'mencari' ? '' : `
      <nav class="tab-bar tab-bar--five urp-ios26-bar" aria-label="Navigasi Utama">
        <div class="urp-ios26-pill" role="tablist" aria-label="Tab Utama">
          <span class="urp-ios26-thumb" aria-hidden="true"></span>
          <button class="tab-item ${ui.activeNav === 'home' ? 'is-active' : ''}" type="button" data-nav-slot="home" aria-label="Home" role="tab" aria-selected="${ui.activeNav === 'home'}">
            ${icon('home', { size: 19 })}<span>Home</span>
          </button>
          <button class="tab-item ${ui.activeNav === 'calendar' ? 'is-active' : ''}" type="button" data-nav-slot="calendar" aria-label="Calendar" role="tab" aria-selected="${ui.activeNav === 'calendar'}">
            ${icon('calendar', { size: 19 })}<span>Calendar</span>
          </button>
          <button class="tab-item ${ui.activeNav === 'statistics' ? 'is-active' : ''}" type="button" data-nav-slot="statistics" aria-label="Statistics" role="tab" aria-selected="${ui.activeNav === 'statistics'}">
            ${icon('chartBar', { size: 19 })}<span>Statistics</span>
          </button>
          <button class="tab-item ${ui.activeNav === 'settings' ? 'is-active' : ''}" type="button" data-nav-slot="settings" aria-label="Settings" role="tab" aria-selected="${ui.activeNav === 'settings'}">
            ${icon('gear', { size: 19 })}<span>Settings</span>
          </button>
        </div>
        <button class="urp-ios26-add tab-add-btn" type="button" data-nav-slot="add" aria-label="Add Transaction">
          ${icon('plus', { size: 24, strokeWidth: 1.9 })}
        </button>
      </nav>
      `}

      ${renderManualModal(domain, ui.manualModal)}
      ${renderWalletManageSheet(domain, ui)}
      ${renderHomeWidgetSheet(domain, ui)}
      ${renderStatsWidgetSheet(domain, ui)}
      ${renderMonthlyReceiptModal(domain, ui)}
      ${renderDeleteConfirmModal(domain, ui.deleteConfirmTx)}
      ${renderUndoToast()}
      ${renderStatusToast()}

      <input id="urp-gallery-input" type="file" accept="image/*" hidden>
      <input id="urp-camera-input" type="file" accept="image/*" capture="environment" hidden>
      <input id="urp-modal-receipt-input" type="file" accept="image/*" multiple hidden>
      <input id="urp-backup-import-input" type="file" accept=".json,application/json" hidden>
    </div>
  `;

    bindEvents(root);
    const nextSheetBody = root.querySelector('.custom-card-body');
    if (nextSheetBody && prevSheetScrollTop > 0) nextSheetBody.scrollTop = prevSheetScrollTop;
    const nextPills = root.querySelector('.cc-wallet-pills');
    if (nextPills && prevPillsScrollLeft > 0) nextPills.scrollLeft = prevPillsScrollLeft;
    const nextDaySheetEl = root.querySelector('.day-sheet');
    const nextOpenSheetKey = nextDaySheetEl ? (nextDaySheetEl.id || 'day-sheet') : null;
    if (nextDaySheetEl && nextDaySheetEl.id !== 'urp-custom-card-sheet' && nextOpenSheetKey !== prevOpenSheetKey && !prefersReducedMotion()) {
      const nextSheetBackdrop = nextDaySheetEl.closest('.sheet-backdrop');
      nextDaySheetEl.classList.add('is-sheet-entering');
      nextSheetBackdrop?.classList.add('is-sheet-entering');
      setTimeout(() => {
        nextDaySheetEl.classList.remove('is-sheet-entering');
        nextSheetBackdrop?.classList.remove('is-sheet-entering');
      }, 300);
    }
    const nextModalEl = root.querySelector('.manual-modal');
    const nextBackdropEl = root.querySelector('.modal-backdrop');
    if (nextModalEl && !hadManualModalEl && !prefersReducedMotion()) {
      nextModalEl.classList.add('is-entering');
      nextBackdropEl?.classList.add('is-entering');
      setTimeout(() => {
        nextModalEl.classList.remove('is-entering');
        nextBackdropEl?.classList.remove('is-entering');
      }, 360);
    }
  });

  if (Number.isFinite(ui.pendingScrollTop)) {
    const targetTop = Math.max(0, Number(ui.pendingScrollTop) || 0);
    const mainEl = root.querySelector('.urp-main');
    if (mainEl) {
      mainEl.scrollTop = targetTop;
    } else if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try { window.scrollTo(0, targetTop); } catch {}
    }
    ui.pendingScrollTop = null;
  }

  // Smooth balance count-up on Home when wallet selection or transactions change
  if (ui.activeNav === 'home' && !ui.hideBalances) {
    const balEl = root.querySelector('[data-home-total-bal]');
    const incEl = root.querySelector('[data-home-income]');
    const spdEl = root.querySelector('[data-home-spending]');
    const curCurrency = domain.settings?.currency || 'IDR';
    const nextHome = {
      bal: balEl ? Number(balEl.dataset.homeTotalBal) || 0 : null,
      inc: incEl ? Number(incEl.dataset.homeIncome) || 0 : null,
      spd: spdEl ? Number(spdEl.dataset.homeSpending) || 0 : null
    };
    if (ui.prevHomeSummary) {
      if (balEl && ui.prevHomeSummary.bal !== null && ui.prevHomeSummary.bal !== nextHome.bal) {
        animateNumberCount(balEl, ui.prevHomeSummary.bal, nextHome.bal, (v) => formatMoney(v, curCurrency));
      }
      if (incEl && ui.prevHomeSummary.inc !== null && ui.prevHomeSummary.inc !== nextHome.inc) {
        animateNumberCount(incEl, ui.prevHomeSummary.inc, nextHome.inc, (v) => `+${formatMoney(v, curCurrency)}`);
      }
      if (spdEl && ui.prevHomeSummary.spd !== null && ui.prevHomeSummary.spd !== nextHome.spd) {
        animateNumberCount(spdEl, ui.prevHomeSummary.spd, nextHome.spd, (v) => `−${formatMoney(v, curCurrency)}`);
      }
    }
    ui.prevHomeSummary = nextHome;
  }

  // Smooth number counting on summary strip when period/data changes and balances are visible
  if (ui.activeTab === 'transaksi' && !ui.hideBalances) {
    const incEl = root.querySelector('[data-summary-income]');
    const spdEl = root.querySelector('[data-summary-spending]');
    const totEl = root.querySelector('[data-summary-total]');
    if (incEl && spdEl && totEl) {
      const nextSummary = {
        income: Number(incEl.dataset.summaryIncome) || 0,
        spending: Number(spdEl.dataset.summarySpending) || 0,
        total: Number(totEl.dataset.summaryTotal) || 0
      };
      const curCurrency = domain.settings?.currency || 'IDR';
      if (ui.prevSummary && (
        ui.prevSummary.income !== nextSummary.income ||
        ui.prevSummary.spending !== nextSummary.spending ||
        ui.prevSummary.total !== nextSummary.total
      )) {
        animateNumberCount(incEl, ui.prevSummary.income, nextSummary.income, (v) => formatMoney(v, curCurrency));
        animateNumberCount(spdEl, ui.prevSummary.spending, nextSummary.spending, (v) => formatMoney(v, curCurrency));
        animateNumberCount(totEl, ui.prevSummary.total, nextSummary.total, (v) =>
          v === 0 ? `+${formatMoney(0, curCurrency)}` : formatMoney(v, curCurrency, { signed: true })
        );
      }
      ui.prevSummary = nextSummary;
    }
  }

  if (ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'sync-security' && googleAuth) {
    const gState = googleAuth.getState();
    if (gState.clientId) {
      googleAuth.preloadGis().catch(() => {});
    }
    if (gState.hasValidDriveToken && vaultManager?.lockState === 'unlocked') {
      checkIncomingPairingRequests().catch(() => {});
    }
  }
}

async function bootstrap() {
  storage = typeof indexedDB !== 'undefined'
    ? new IndexedDBStorageProvider()
    : new MemoryStorageProvider();
  try {
    domain = await storage.loadState();
    lastPersistedDomain = JSON.parse(JSON.stringify(domain));
    await refreshReceipts();
  } catch {
    storage = new MemoryStorageProvider();
    domain = await storage.loadState();
    lastPersistedDomain = JSON.parse(JSON.stringify(domain));
  }
  const welcomeCursor = typeof storage.getSyncCursor === 'function'
    ? await storage.getSyncCursor('welcome_skipped').catch(() => null)
    : null;
  if (welcomeCursor === '1') {
    ui = { ...ui, welcomeSkipped: true };
  }
  vaultManager = new WebSyncVaultManager(storage);
  await vaultManager.init();
  const sessionApiBase =
    typeof location !== 'undefined' && location.protocol.startsWith('http')
      ? '/api/auth'
      : '';
  googleAuth = new WebGoogleAuthManager({
    clientId: DEFAULT_GOOGLE_WEB_CLIENT_ID,
    storage,
    sessionApiBase
  });
  await googleAuth.init();
  if (welcomeCursor === '1' && !googleAuth?.getState()?.identity) {
    const seeded = seedStarterCatalogIfEmpty(domain);
    if (seeded !== domain && storage) {
      domain = await storage.saveState(seeded);
      lastPersistedDomain = JSON.parse(JSON.stringify(domain));
    }
  }
  syncCoordinator = new WebSyncCoordinator({
    storage,
    vault: vaultManager,
    transport: new GoogleDriveBrowserTransport({ authManager: googleAuth }),
    platform: 'web',
    label: 'uRP PWA'
  });
  autoSync = new AutoSyncEngine({
    syncCoordinator,
    googleAuth,
    vaultManager,
    isOnlineFn: () => detectOnlineStatus(),
    isVisibleFn: () => (typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'),
    onSyncStart: async ({ reason }) => {
      googleAuth.setSyncingState(true);
      ui = { ...ui, lastSyncOutcome: 'syncing' };
      await refreshSyncUiState();
      if (reason === 'manual' || (ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'sync-security')) {
        render();
      }
    },
    onSyncComplete: async (report) => {
      const hasRemoteChanges = Boolean(
        report.appliedOpsCount > 0 ||
        report.pulledSnapshotPath ||
        report.conflictsCreated > 0 ||
        (report.receiptReport && (report.receiptReport.downloadedCount > 0 || report.receiptReport.uploadedNewCount > 0))
      );
      if (hasRemoteChanges || report.reason === 'manual') {
        domain = await storage.loadState();
        lastPersistedDomain = JSON.parse(JSON.stringify(domain));
        await refreshReceipts();
      }
      googleAuth.setSyncingState(false);
      await refreshSyncUiState();
      const shouldShowBanner = report.reason === 'manual' || report.conflictsCreated > 0;
      if (report.reason === 'manual') triggerHaptic('success');
      ui = {
        ...ui,
        lastSyncOutcome: 'synced',
        ...(shouldShowBanner
          ? {
              backupStatus: {
                ok: true,
                message: report.conflictsCreated > 0
                  ? 'Ada perubahan data yang perlu diperiksa.'
                  : 'Semua data sudah tersinkron.'
              }
            }
          : {})
      };
      checkIncomingPairingRequests().catch(() => {});
      const isEditingModal = Boolean(ui.manualModal || ui.settingsModal);
      if (hasRemoteChanges && !isEditingModal) {
        render();
      } else if (report.reason === 'manual' || (ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'sync-security')) {
        render();
      }
    },
    onSyncError: async (err, { reason }) => {
      const friendly = humanizeSyncError(err);
      googleAuth.setSyncingState(false, friendly);
      await refreshSyncUiState();
      if (reason === 'manual') triggerHaptic('warning');
      ui = {
        ...ui,
        lastSyncOutcome: 'failed',
        ...(reason === 'manual'
          ? { backupStatus: { ok: false, message: friendly } }
          : {})
      };
      if (reason === 'manual' || (ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'sync-security')) {
        render();
      }
    }
  });
  autoSync.startPolling();
  await refreshSyncUiState();
  const persistInfo = await requestPersistentStorage();
  ui = {
    ...ui,
    pwa: {
      ...ui.pwa,
      storagePersisted: persistInfo.persisted,
      usageBytes: persistInfo.usageBytes,
      quotaBytes: persistInfo.quotaBytes
    }
  };
  render();
  if (googleAuth?.getState()?.clientId) {
    googleAuth.preloadGis().catch(() => {});
    (async () => {
      const gState = googleAuth.getState();
      if (detectOnlineStatus() && gState.syncEnabled && gState.drivePreviouslyGranted && !gState.hasValidDriveToken) {
        await googleAuth.trySilentDriveRecovery({ reason: 'bootstrap' });
        await refreshSyncUiState();
        if (ui.activeNav === 'home' || (ui.activeTab === 'pengaturan' && ui.activeSettingPage === 'sync-security')) render();
      }
      if (detectOnlineStatus() && googleAuth.isDriveTokenValid()) {
        if (vaultManager?.lockState === 'locked' && !ui.devicePairingSession) {
          await ensureVaultAndSyncAfterGoogleAuth({ fromWelcome: false }).catch(() => {});
        } else if (vaultManager?.lockState === 'unlocked') {
          await ensureLegacyKeyAutoUpgrade();
          await checkIncomingPairingRequests();
        }
      }
      autoSync?.triggerPull({ reason: 'bootstrap', minGapMs: 0 }).catch(() => {});
    })().catch(() => {});
  } else {
    autoSync.triggerPull({ reason: 'bootstrap', minGapMs: 0 }).catch(() => {});
  }
  if (typeof setInterval === 'function') {
    setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (vaultManager?.lockState === 'unlocked' && googleAuth?.isDriveTokenValid()) {
        checkIncomingPairingRequests().catch(() => {});
      }
    }, 15_000);
  }
  syncViewportMetrics?.();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => syncViewportMetrics?.());
  }
}

let lastViewportHeightPx = 0;
let lastKeyboardOffsetPx = -1;

function syncViewportMetrics() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const docEl = document.documentElement;
  const standalone = detectStandaloneMode(window, typeof navigator !== 'undefined' ? navigator : undefined);
  if (standalone) {
    docEl.dataset.standalone = 'true';
    if (!ui.pwa?.isStandalone) ui = { ...ui, pwa: { ...ui.pwa, isStandalone: true } };
  }
  const kbOffset = computeVisualViewportOffset(window);
  if (kbOffset !== lastKeyboardOffsetPx) {
    lastKeyboardOffsetPx = kbOffset;
    docEl.style.setProperty('--vv-keyboard-offset', `${kbOffset}px`);
  }
  if (standalone) {
    lastViewportHeightPx = 0;
    docEl.style.removeProperty('--app-height');
    return;
  }
  const appHeight = computeAppViewportHeight(window, docEl, standalone);
  if (appHeight > 0 && appHeight !== lastViewportHeightPx) {
    lastViewportHeightPx = appHeight;
    docEl.style.setProperty('--app-height', `${appHeight}px`);
  }
}

if (typeof document !== 'undefined') {
  syncViewportMetrics();
  if (typeof window !== 'undefined') {
    const blockPinchZoom = (e) => {
      if (typeof e.preventDefault === 'function') e.preventDefault();
    };
    document.addEventListener('gesturestart', blockPinchZoom, { passive: false });
    document.addEventListener('gesturechange', blockPinchZoom, { passive: false });
    window.addEventListener('popstate', () => {
      navigateBack({ fromPopstate: true });
    });
    window.visualViewport?.addEventListener('resize', syncViewportMetrics);
    window.visualViewport?.addEventListener('scroll', syncViewportMetrics);
    window.addEventListener('resize', syncViewportMetrics);
    window.addEventListener('pagehide', () => {
      autoSync?.flushOnHide();
      autoSync?.stopPolling();
    });
    window.addEventListener('pageshow', () => {
      syncViewportMetrics();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => syncViewportMetrics());
      }
      autoSync?.startPolling();
      autoSync?.triggerPull({ reason: 'pageshow' }).catch(() => {});
    });
    window.addEventListener('focus', () => {
      autoSync?.startPolling();
      autoSync?.triggerPull({ reason: 'focus' }).catch(() => {});
    });
    window.addEventListener('orientationchange', () => {
      setTimeout(syncViewportMetrics, 60);
      setTimeout(syncViewportMetrics, 240);
    });
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => syncViewportMetrics());
    }
    setTimeout(syncViewportMetrics, 120);
    setTimeout(syncViewportMetrics, 360);
    let lastKnownOnline = detectOnlineStatus();
    if (!lastKnownOnline) {
      showStatusToast('Mode Offline — data tersimpan aman di perangkat', 'warning', 3200);
      render();
    }
    const onNetChange = () => {
      const nowOnline = detectOnlineStatus();
      if (!nowOnline && lastKnownOnline) {
        showStatusToast('Mode Offline — data tersimpan aman di perangkat', 'warning', 3200);
        render();
      } else if (nowOnline && !lastKnownOnline) {
        showStatusToast('Kembali Online', 'success', 2200);
        render();
      }
      lastKnownOnline = nowOnline;
      refreshSyncUiState().then(() => {
        if (ui.activeTab === 'pengaturan') render();
      });
      if (nowOnline) {
        autoSync?.startPolling();
        autoSync?.triggerPull({ reason: 'online', minGapMs: 0, force: true }).catch(() => {});
      }
    };
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      syncViewportMetrics();
      autoSync?.startPolling();
      autoSync?.triggerPull({ reason: 'visibility' }).catch(() => {});
      if (googleAuth?.isDriveTokenValid() && vaultManager?.lockState === 'locked' && !ui.devicePairingSession) {
        ensureVaultAndSyncAfterGoogleAuth({ fromWelcome: false }).catch(() => {});
      } else if (googleAuth?.isDriveTokenValid() && vaultManager?.lockState === 'unlocked') {
        checkIncomingPairingRequests().catch(() => {});
      }
      if (googleAuth) {
        refreshSyncUiState().then(() => {
          if (ui.activeTab === 'pengaturan' && (ui.activeSettingPage === 'backup' || ui.activeSettingPage === 'sync-security')) render();
        });
      }
    } else {
      autoSync?.stopPolling();
    }
  });
  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items ? [...e.clipboardData.items] : [];
    const imageFiles = items
      .filter((it) => it.kind === 'file' && String(it.type || '').startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      attachFilesToManual(imageFiles, { fromQuickCapture: !ui.manualModal });
      return;
    }
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
    const text = e.clipboardData?.getData('text/plain') || '';
    if (text && /\d{4,}|\brp\b/i.test(text)) {
      const parsed = parseReceiptTextFallback(text, domain, { fallbackDate: toISODate(new Date()) });
      if (parsed && parsed.amount > 0) {
        e.preventDefault();
        ui = {
          ...ui,
          daySheetISO: null,
          manualModal: createManualDraft(domain, {
            type: parsed.type,
            expr: parsed.expr,
            categoryId: parsed.categoryId,
            accountId: parsed.accountId || undefined,
            note: parsed.note,
            date: parsed.date || undefined,
            time: parsed.time || undefined,
            scanState: {
              status: 'done',
              receiptId: 'paste-text',
              note: parsed.note,
              categoryName: parsed.categoryName,
              accountName: parsed.accountName
            }
          })
        };
        triggerHaptic('light');
        render();
      }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.manualModal?.previewReceiptUrl) {
      ui = { ...ui, manualModal: { ...ui.manualModal, previewReceiptUrl: '' } };
      render();
      return;
    }
    if (e.key === 'Escape' && (ui.monthPickerOpen || ui.daySheetISO || ui.manualModal || ui.settingsModal || ui.detailReceiptId || ui.deleteConfirmTx || ui.walletManageOpen || ui.widgetConfigOpen || ui.statsWidgetConfigOpen || ui.statsDetailSheet || ui.streakSheetOpen || ui.streakCelebration || ui.monthlyReceiptModal)) {
      ui = {
        ...ui,
        monthPickerOpen: false,
        daySheetISO: null,
        manualModal: null,
        settingsModal: null,
        detailReceiptId: null,
        deleteConfirmTx: null,
        walletManageOpen: false,
        customCardDraft: null,
        widgetConfigOpen: false,
        widgetDraft: null,
        statsWidgetConfigOpen: false,
        statsWidgetDraft: null,
        statsHoldWidgetId: null,
        statsDetailSheet: null,
        streakSheetOpen: false,
        streakCelebration: null,
        monthlyReceiptModal: null
      };
      render();
    }
  });
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && location.protocol.startsWith('http')) {
    let swReg = null;
    let swReloading = false;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.register('./urp-sw.js', { updateViaCache: 'none' }).then((reg) => {
      swReg = reg;
      activeSwRegistration = reg;
      reg.update().catch(() => {});
    }).catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swReloading) return;
      swReloading = true;
      if (typeof window !== 'undefined') window.location.reload();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && swReg) {
        swReg.update().catch(() => {});
      }
    });
  }
  bootstrap();
}
