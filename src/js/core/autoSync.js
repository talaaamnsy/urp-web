// Automatic Cross-Device Sync Engine (Zero Manual Sync)
// Wraps existing WebSyncCoordinator, WebGoogleAuthManager, and WebSyncVaultManager.
// Provides debounced automatic PUSH, lifecycle/periodic automatic PULL, single-flight coalescing,
// offline queueing with online auto-flush, and bounded exponential backoff.

export const DEFAULT_PUSH_DEBOUNCE_MS = 1200;
export const DEFAULT_PULL_INTERVAL_MS = 4_000;
export const DEFAULT_MIN_PULL_GAP_MS = 3000;
const BACKOFF_STEPS_MS = [5000, 15_000, 30_000, 60_000];

export class AutoSyncEngine {
  constructor({
    syncCoordinator,
    googleAuth,
    vaultManager,
    isOnlineFn = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false),
    isVisibleFn = () => (typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'),
    onSyncStart = null,
    onSyncComplete = null,
    onSyncError = null,
    pushDebounceMs = DEFAULT_PUSH_DEBOUNCE_MS,
    pullIntervalMs = DEFAULT_PULL_INTERVAL_MS,
    minPullGapMs = DEFAULT_MIN_PULL_GAP_MS,
    setTimeoutFn = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutFn = (id) => clearTimeout(id),
    setIntervalFn = (fn, ms) => setInterval(fn, ms),
    clearIntervalFn = (id) => clearInterval(id),
    nowFn = () => Date.now()
  } = {}) {
    this.syncCoordinator = syncCoordinator;
    this.googleAuth = googleAuth;
    this.vaultManager = vaultManager;
    this.isOnlineFn = isOnlineFn;
    this.isVisibleFn = isVisibleFn;
    this.onSyncStart = onSyncStart;
    this.onSyncComplete = onSyncComplete;
    this.onSyncError = onSyncError;
    this.pushDebounceMs = pushDebounceMs;
    this.pullIntervalMs = pullIntervalMs;
    this.minPullGapMs = minPullGapMs;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.nowFn = nowFn;

    this._inFlight = false;
    this._inFlightPromise = null;
    this._rerunRequested = false;
    this._rerunReason = '';
    this._pushTimer = null;
    this._backoffTimer = null;
    this._pollTimer = null;
    this._consecutiveErrors = 0;
    this._lastSyncFinishedAtMs = 0;
    this._lastSyncDurationMs = 0;
    this._lastSyncReason = '';
    this._stopped = false;
  }

  canSyncNow({ allowSilentRecovery = false } = {}) {
    if (this._stopped) return false;
    if (!this.syncCoordinator || !this.googleAuth || !this.vaultManager) return false;
    if (!this.isOnlineFn()) return false;
    if (!this.isVisibleFn()) return false;
    const cloud = this.googleAuth.getState();
    if (!cloud?.identity || !cloud?.syncEnabled) return false;
    if (this.vaultManager.lockState !== 'unlocked') return false;
    if (cloud.hasValidDriveToken) return true;
    return Boolean(
      allowSilentRecovery &&
      cloud.drivePreviouslyGranted &&
      typeof this.googleAuth.trySilentDriveRecovery === 'function'
    );
  }

  getStatus() {
    return {
      inFlight: this._inFlight,
      pollingActive: Boolean(this._pollTimer),
      consecutiveErrors: this._consecutiveErrors,
      lastSyncFinishedAtMs: this._lastSyncFinishedAtMs,
      lastSyncDurationMs: this._lastSyncDurationMs,
      lastSyncReason: this._lastSyncReason,
      pullIntervalMs: this.pullIntervalMs,
      pushDebounceMs: this.pushDebounceMs
    };
  }

  startPolling() {
    if (this._stopped || this._pollTimer) return;
    this._pollTimer = this.setIntervalFn(() => {
      if (this.canSyncNow({ allowSilentRecovery: true })) {
        this.triggerPull({ reason: 'periodic', minGapMs: this.pullIntervalMs - 1000 }).catch(() => {});
      }
    }, this.pullIntervalMs);
  }

  stopPolling() {
    if (this._pollTimer) {
      this.clearIntervalFn(this._pollTimer);
      this._pollTimer = null;
    }
  }

  dispose() {
    this._stopped = true;
    this.stopPolling();
    if (this._pushTimer) {
      this.clearTimeoutFn(this._pushTimer);
      this._pushTimer = null;
    }
    if (this._backoffTimer) {
      this.clearTimeoutFn(this._backoffTimer);
      this._backoffTimer = null;
    }
  }

  // Best-effort flush right before pagehide/tab hide if a debounced push is pending and Drive token is active
  flushOnHide() {
    if (this._stopped || !this._pushTimer) return;
    if (!this.canSyncNow({ allowSilentRecovery: false })) return;
    this.clearTimeoutFn(this._pushTimer);
    this._pushTimer = null;
    this.runSync({ reason: 'pagehide-flush', force: true }).catch(() => {});
  }

  // Automatic PUSH: debounced so rapid consecutive edits coalesce into one Drive upload
  schedulePush({ reason = 'local-change', immediate = false } = {}) {
    if (this._stopped) return;
    if (this._pushTimer) {
      this.clearTimeoutFn(this._pushTimer);
      this._pushTimer = null;
    }
    if (this._inFlight) {
      this._rerunRequested = true;
      this._rerunReason = reason;
      return;
    }
    if (!this.canSyncNow({ allowSilentRecovery: true })) return;

    const delay = immediate ? 0 : this.pushDebounceMs;
    this._pushTimer = this.setTimeoutFn(() => {
      this._pushTimer = null;
      this.runSync({ reason, force: true }).catch(() => {});
    }, delay);
  }

  // Automatic PULL: called on open, focus, visibilitychange, pageshow, online, unlock, periodic
  async triggerPull({ reason = 'pull', minGapMs = this.minPullGapMs, force = false } = {}) {
    if (this._stopped) return null;
    if (reason === 'online' || reason === 'unlock' || reason === 'drive-auth') {
      this._consecutiveErrors = 0;
      if (this._backoffTimer) {
        this.clearTimeoutFn(this._backoffTimer);
        this._backoffTimer = null;
      }
    }
    if (!this.canSyncNow({ allowSilentRecovery: true })) return null;
    if (!force && minGapMs > 0 && this._lastSyncFinishedAtMs > 0) {
      const elapsed = this.nowFn() - this._lastSyncFinishedAtMs;
      if (elapsed < minGapMs) return null;
    }
    return this.runSync({ reason, force });
  }

  async runSync({ reason = 'auto', force = false } = {}) {
    if (this._stopped) return null;
    if (this._inFlight) {
      if (force || reason === 'local-change' || reason === 'online' || reason === 'manual') {
        this._rerunRequested = true;
        this._rerunReason = reason;
      }
      return this._inFlightPromise;
    }
    if (!this.canSyncNow({ allowSilentRecovery: true })) return null;

    if (this._pushTimer) {
      this.clearTimeoutFn(this._pushTimer);
      this._pushTimer = null;
    }

    this._inFlight = true;
    const startedAt = this.nowFn();
    const runPromise = (async () => {
      try {
        // Proactive silent token recovery before sync when Drive was previously granted
        const preCloud = this.googleAuth.getState();
        const needsPreRecovery = !preCloud.hasValidDriveToken || Boolean(this.googleAuth.isDriveTokenExpiringSoon?.());
        if (needsPreRecovery && preCloud.drivePreviouslyGranted && typeof this.googleAuth.trySilentDriveRecovery === 'function') {
          const recForce = reason === 'online' || reason === 'unlock' || reason === 'manual' || Boolean(this.googleAuth.isDriveTokenExpiringSoon?.());
          await this.googleAuth.trySilentDriveRecovery({ force: recForce, reason: `pre-${reason}` });
        }
        if (!this.canSyncNow({ allowSilentRecovery: false })) {
          return null;
        }

        if (typeof this.onSyncStart === 'function') {
          await this.onSyncStart({ reason });
        }
        const executeSync = async () => {
          const report = await this.syncCoordinator.synchronizeWithRetry({ maxRetries: 2 });
          let receiptReport = null;
          const cloudState = this.googleAuth.getState();
          if (cloudState?.attachmentSyncEnabled && typeof this.syncCoordinator.synchronizeReceipts === 'function') {
            receiptReport = await this.syncCoordinator.synchronizeReceipts({ attachmentSyncEnabled: true });
          }
          return { report, receiptReport };
        };
        let execResult;
        try {
          execResult = await executeSync();
        } catch (firstErr) {
          const code = String(firstErr?.code || '');
          const isExpired = code === 'REAUTH_REQUIRED' || code === 'UNAUTHORIZED' || firstErr?.status === 401 || firstErr?.statusCode === 401;
          if (isExpired && this.googleAuth.getState()?.drivePreviouslyGranted && typeof this.googleAuth.trySilentDriveRecovery === 'function') {
            const recovered = await this.googleAuth.trySilentDriveRecovery({ force: true, reason: 'expired-401' });
            if (recovered?.ok) {
              execResult = await executeSync();
            } else {
              throw firstErr;
            }
          } else {
            throw firstErr;
          }
        }
        const { report, receiptReport } = execResult;
        this._consecutiveErrors = 0;
        this._lastSyncFinishedAtMs = this.nowFn();
        this._lastSyncDurationMs = Math.max(0, this._lastSyncFinishedAtMs - startedAt);
        this._lastSyncReason = reason;

        const fullReport = {
          ...report,
          receiptReport,
          reason,
          durationMs: this._lastSyncDurationMs
        };
        if (typeof this.onSyncComplete === 'function') {
          await this.onSyncComplete(fullReport);
        }
        return fullReport;
      } catch (err) {
        this._lastSyncFinishedAtMs = this.nowFn();
        this._lastSyncDurationMs = Math.max(0, this._lastSyncFinishedAtMs - startedAt);
        this._lastSyncReason = reason;
        const code = String(err?.code || '');
        const isAuthBlock =
          code === 'REAUTH_REQUIRED' ||
          code === 'AUTH_REQUIRED' ||
          code === 'UNAUTHORIZED' ||
          code === 'INSUFFICIENT_SCOPE' ||
          code === 'SYNC_DISABLED' ||
          err?.status === 401 ||
          err?.statusCode === 401 ||
          err?.status === 403 ||
          err?.statusCode === 403;
        if (!isAuthBlock) {
          this._consecutiveErrors += 1;
          const idx = Math.min(this._consecutiveErrors - 1, BACKOFF_STEPS_MS.length - 1);
          const backoffMs = BACKOFF_STEPS_MS[idx];
          if (this._backoffTimer) this.clearTimeoutFn(this._backoffTimer);
          this._backoffTimer = this.setTimeoutFn(() => {
            this._backoffTimer = null;
            if (this.canSyncNow()) {
              this.runSync({ reason: 'retry-backoff', force: false }).catch(() => {});
            }
          }, backoffMs);
        }
        if (typeof this.onSyncError === 'function') {
          await this.onSyncError(err, { reason, isAuthBlock });
        }
        throw err;
      } finally {
        this._inFlight = false;
        this._inFlightPromise = null;
        if (this._rerunRequested && !this._stopped) {
          const nextReason = this._rerunReason || 'coalesced';
          this._rerunRequested = false;
          this._rerunReason = '';
          if (this.canSyncNow({ allowSilentRecovery: false })) {
            this.schedulePush({ reason: nextReason, immediate: true });
          }
        }
      }
    })();

    this._inFlightPromise = runPromise;
    return runPromise;
  }
}
