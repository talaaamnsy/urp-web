// M13: Google Identity Services (GIS) authentication & incremental Drive AppData authorization
// Strictly separates Identity Login (google.accounts.id) from Drive Access (initTokenClient drive.appdata),
// stores short-lived access tokens strictly in RAM (never localStorage/IndexedDB), and runs foreground-only.

export const GOOGLE_GSI_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
export const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const GOOGLE_IDENTITY_SCOPES = 'openid email profile';
export const DEFAULT_GOOGLE_WEB_CLIENT_ID = '388568601639-srsnhtrfqguubcgh1v2esj4a6lthppg4.apps.googleusercontent.com';

const CURSOR_CLIENT_ID = 'google_oauth_client_id';
const CURSOR_SYNC_ENABLED = 'google_sync_enabled';
const CURSOR_ATTACHMENT_SYNC = 'google_attachment_sync_enabled';
const CURSOR_IDENTITY_PROFILE = 'google_identity_profile';
const CURSOR_BOUND_ACCOUNT_SUB = 'bound_google_sub';
const CURSOR_DRIVE_GRANTED = 'google_drive_granted';
const TOKEN_EXPIRY_SKEW_MS = 30_000;
export const PROACTIVE_RENEW_WINDOW_MS = 5 * 60_000;
export const SILENT_RECOVERY_COOLDOWN_MS = 5 * 60_000;

function decodeBase64UrlUtf8(b64Url) {
  const normalized = String(b64Url || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4 || 4)) % 4);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function decodeJwtPayload(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3 || !parts[1]) {
    throw new Error('AUTH_INVALID_TOKEN: Format ID token Google tidak valid');
  }
  let claims;
  try {
    claims = JSON.parse(decodeBase64UrlUtf8(parts[1]));
  } catch {
    throw new Error('AUTH_INVALID_TOKEN: Payload ID token Google tidak dapat dibaca');
  }
  if (!claims || typeof claims !== 'object' || !claims.sub) {
    throw new Error('AUTH_INVALID_TOKEN: Klaim sub tidak ditemukan pada ID token Google');
  }
  return {
    sub: String(claims.sub),
    email: claims.email ? String(claims.email) : '',
    name: claims.name ? String(claims.name) : '',
    emailVerified: Boolean(claims.email_verified)
  };
}

export async function defaultGisScriptLoader(url = GOOGLE_GSI_SCRIPT_URL) {
  if (globalThis.google?.accounts?.id && globalThis.google?.accounts?.oauth2) {
    return globalThis.google.accounts;
  }
  if (typeof document === 'undefined') {
    throw new Error('AUTH_UNAVAILABLE: Google Identity Services membutuhkan lingkungan browser');
  }
  const existing = document.querySelector(`script[src="${url}"]`);
  if (existing && globalThis.google?.accounts?.id && globalThis.google?.accounts?.oauth2) {
    return globalThis.google.accounts;
  }
  await new Promise((resolve, reject) => {
    const script = existing || document.createElement('script');
    const onLoad = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('AUTH_LOAD_FAILED: Gagal memuat skrip Google Identity Services'));
    };
    const cleanup = () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    if (!existing) {
      script.src = url;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });
  if (!globalThis.google?.accounts?.id || !globalThis.google?.accounts?.oauth2) {
    throw new Error('AUTH_LOAD_FAILED: API Google Identity Services tidak tersedia setelah dimuat');
  }
  return globalThis.google.accounts;
}

function makeAuthError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export class WebGoogleAuthManager {
  #accessToken = null;
  #tokenExpiresAtMs = 0;

  constructor({
    clientId = '',
    storage = null,
    gisProvider = null,
    scriptLoader = defaultGisScriptLoader,
    fetchImpl = null,
    nowFn = () => Date.now(),
    sessionApiBase = ''
  } = {}) {
    this.storage = storage;
    this.gisProvider = gisProvider;
    this.scriptLoader = scriptLoader;
    this.fetchImpl = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
    this.nowFn = nowFn;
    this.sessionApiBase = String(sessionApiBase || '').replace(/\/+$/, '');

    this._clientId = String(clientId || '').trim();
    this._identity = null;
    this._boundAccountSub = '';
    this._legacyIdentitySub = '';
    this._syncEnabled = false;
    this._attachmentSyncEnabled = false;
    this._driveGranted = false;
    this._recoveringDrive = false;
    this._silentRecoveryPromise = null;
    this._lastSilentRecoveryAttemptAtMs = 0;
    this._lastRecoveryError = null;
    this._grantedScopes = new Set();
    this._status = 'signedOut';
    this._lastError = null;
    this._pendingIdResolver = null;
  }

  async init() {
    if (this.storage && typeof this.storage.getSyncCursor === 'function') {
      const savedClientId = await this.storage.getSyncCursor(CURSOR_CLIENT_ID);
      if (savedClientId && !this._clientId) this._clientId = savedClientId.trim();

      const savedSync = await this.storage.getSyncCursor(CURSOR_SYNC_ENABLED);
      this._syncEnabled = savedSync === '1';

      const savedAtt = await this.storage.getSyncCursor(CURSOR_ATTACHMENT_SYNC);
      this._attachmentSyncEnabled = savedAtt === '1';

      const savedDriveGranted = await this.storage.getSyncCursor(CURSOR_DRIVE_GRANTED);
      const savedLastSyncAt = await this.storage.getSyncCursor('last_sync_at');
      this._driveGranted = savedDriveGranted === '1' || (savedDriveGranted !== '0' && Boolean(savedLastSyncAt) && this._syncEnabled);

      const savedBoundSub = await this.storage.getSyncCursor(CURSOR_BOUND_ACCOUNT_SUB);
      this._boundAccountSub = savedBoundSub ? String(savedBoundSub).trim() : '';

      const savedProfile = await this.storage.getSyncCursor(CURSOR_IDENTITY_PROFILE);
      if (savedProfile) {
        try {
          const parsed = JSON.parse(savedProfile);
          if (parsed && parsed.sub) {
            this._identity = {
              sub: String(parsed.sub),
              email: parsed.email ? String(parsed.email) : '',
              name: parsed.name ? String(parsed.name) : '',
              emailVerified: Boolean(parsed.emailVerified)
            };
            // Track legacy local profile without blindly promoting it until verified by a trusted Google ID token
            if (!this._boundAccountSub) {
              this._legacyIdentitySub = this._identity.sub;
            }
          }
        } catch {
          this._identity = null;
        }
      }
    }
    this._refreshDerivedStatus();
    return this.getState();
  }

  _refreshDerivedStatus() {
    if (!this._identity) {
      this._status = 'signedOut';
      return;
    }
    if (this.isDriveTokenValid()) {
      this._status = 'driveAuthorized';
      return;
    }
    this._status = this._syncEnabled ? 'reauthenticationRequired' : 'identityOnly';
  }

  _assertForeground() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      throw makeAuthError(
        'FOREGROUND_REQUIRED',
        'SYNC_FOREGROUND_ONLY: Otorisasi dan sinkronisasi Google Drive hanya berjalan saat aplikasi di foreground.'
      );
    }
  }

  isDriveTokenValid() {
    return Boolean(
      this.#accessToken &&
      this._grantedScopes.has(GOOGLE_DRIVE_APPDATA_SCOPE) &&
      this.nowFn() < this.#tokenExpiresAtMs - TOKEN_EXPIRY_SKEW_MS
    );
  }

  isDriveTokenExpiringSoon(windowMs = PROACTIVE_RENEW_WINDOW_MS) {
    if (!this.isDriveTokenValid()) return false;
    return this.#tokenExpiresAtMs - this.nowFn() <= Math.max(Number(windowMs) || 0, TOKEN_EXPIRY_SKEW_MS);
  }

  deriveDriveSessionState() {
    if (!this._identity || !this._syncEnabled) return 'disabled';
    if (this.isDriveTokenValid()) return 'active';
    if (this._recoveringDrive) return 'recovering';
    return 'needs_interaction';
  }

  getState() {
    const valid = this.isDriveTokenValid();
    let status = this._status;
    if (status === 'driveAuthorized' && !valid) {
      status = this._identity
        ? (this._syncEnabled ? 'reauthenticationRequired' : 'identityOnly')
        : 'signedOut';
    }
    return {
      status,
      googleAuthorized: Boolean(this._identity),
      drivePreviouslyGranted: Boolean(this._driveGranted),
      driveSessionState: this.deriveDriveSessionState(),
      clientId: this._clientId,
      identity: this._identity ? { ...this._identity } : null,
      syncEnabled: this._syncEnabled,
      attachmentSyncEnabled: this._attachmentSyncEnabled,
      hasValidDriveToken: valid,
      tokenExpiresAtISO: valid ? new Date(this.#tokenExpiresAtMs).toISOString() : null,
      grantedScopes: Array.from(this._grantedScopes),
      lastError: this._lastError,
      lastRecoveryError: this._lastRecoveryError,
      foregroundOnly: true,
      usesRefreshToken: false
    };
  }

  async setClientId(clientId) {
    this._clientId = String(clientId || '').trim();
    if (this.storage && typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor(CURSOR_CLIENT_ID, this._clientId);
    }
    return this.getState();
  }

  async setSyncEnabled(enabled) {
    this._syncEnabled = Boolean(enabled);
    if (this.storage && typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor(CURSOR_SYNC_ENABLED, this._syncEnabled ? '1' : '0');
    }
    if (!this._syncEnabled) {
      // Disabling sync drops the in-RAM Drive token without disturbing local identity or financial data
      this.#accessToken = null;
      this.#tokenExpiresAtMs = 0;
      this._driveGranted = false;
      this._lastRecoveryError = null;
      this._grantedScopes.delete(GOOGLE_DRIVE_APPDATA_SCOPE);
      if (this.storage && typeof this.storage.setSyncCursor === 'function') {
        await this.storage.setSyncCursor(CURSOR_DRIVE_GRANTED, '0');
      }
    }
    this._refreshDerivedStatus();
    return this.getState();
  }

  async setAttachmentSyncEnabled(enabled) {
    this._attachmentSyncEnabled = Boolean(enabled);
    if (this.storage && typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor(CURSOR_ATTACHMENT_SYNC, this._attachmentSyncEnabled ? '1' : '0');
    }
    return this.getState();
  }

  async _getGis() {
    if (typeof this.gisProvider === 'function') {
      return this.gisProvider();
    }
    if (this.gisProvider) {
      return this.gisProvider;
    }
    return this.scriptLoader(GOOGLE_GSI_SCRIPT_URL);
  }

  _getLoadedGisSync() {
    if (this.gisProvider && typeof this.gisProvider !== 'function') {
      return this.gisProvider;
    }
    if (!this.gisProvider && globalThis.google?.accounts?.id && globalThis.google?.accounts?.oauth2) {
      return globalThis.google.accounts;
    }
    return null;
  }

  async preloadGis() {
    if (!this._clientId) return false;
    try {
      await this._getGis();
      return true;
    } catch {
      return false;
    }
  }

  async _saveIdentityProfile(profile) {
    const incomingSub = String(profile?.sub || '').trim();
    if (!incomingSub) {
      throw makeAuthError('AUTH_INVALID_TOKEN', 'AUTH_INVALID_TOKEN: Klaim sub Google kosong atau ambigu.');
    }
    if (this._boundAccountSub && incomingSub !== this._boundAccountSub) {
      throw makeAuthError(
        'ACCOUNT_SWITCH_BLOCKED',
        'ACCOUNT_SWITCH_BLOCKED: Akun Google berbeda dari akun yang terikat di perangkat ini. Ekspor cadangan terenkripsi dan bersihkan data lokal sebelum berpindah akun.'
      );
    }
    if (!this._boundAccountSub && this._legacyIdentitySub && incomingSub !== this._legacyIdentitySub) {
      throw makeAuthError(
        'ACCOUNT_SWITCH_BLOCKED',
        'ACCOUNT_SWITCH_BLOCKED: Data lokal sebelumnya terhubung ke akun Google berbeda. Ekspor cadangan dan konfirmasi pembersihan data lokal sebelum berpindah akun.'
      );
    }
    if (!this._boundAccountSub) {
      this._boundAccountSub = incomingSub;
      this._legacyIdentitySub = '';
      if (this.storage && typeof this.storage.setSyncCursor === 'function') {
        await this.storage.setSyncCursor(CURSOR_BOUND_ACCOUNT_SUB, incomingSub);
      }
    }
    this._identity = { ...profile };
    this._lastError = null;
    if (this.storage && typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor(CURSOR_IDENTITY_PROFILE, JSON.stringify(this._identity));
    }
    this._refreshDerivedStatus();
  }

  async handleIdCredentialResponse(response) {
    const credential = typeof response === 'string' ? response : response?.credential;
    const profile = decodeJwtPayload(credential);
    await this._saveIdentityProfile(profile);
    if (this._pendingIdResolver) {
      const resolve = this._pendingIdResolver.resolve;
      this._pendingIdResolver = null;
      resolve(this.getState());
    }
    return this.getState();
  }

  // Render GIS Sign-In button inside the provided container element (strictly Identity only: openid email profile)
  async renderSignInButton(containerEl, { onSignedIn = null, onError = null } = {}) {
    if (!containerEl || !this._clientId) return false;
    const gis = await this._getGis();
    gis.id.initialize({
      client_id: this._clientId,
      auto_select: false,
      callback: async (resp) => {
        try {
          const nextState = await this.handleIdCredentialResponse(resp);
          if (typeof onSignedIn === 'function') onSignedIn(nextState);
        } catch (err) {
          this._lastError = err.message;
          if (typeof onError === 'function') onError(err);
        }
      }
    });
    if (typeof gis.id.renderButton === 'function') {
      gis.id.renderButton(containerEl, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        text: 'signin_with',
        shape: 'pill'
      });
      return true;
    }
    return false;
  }

  _isIosOrStandaloneBrowser() {
    const nav = globalThis.navigator;
    const ua = String(nav?.userAgent || '');
    const isIosUa = /iP(hone|ad|od)/i.test(ua) || (nav?.platform === 'MacIntel' && Number(nav?.maxTouchPoints) > 1);
    const isStandalone = Boolean(nav?.standalone) || Boolean(globalThis.matchMedia?.('(display-mode: standalone)')?.matches);
    return isIosUa || isStandalone;
  }

  _signInIdentityViaOAuthPopup(gis) {
    if (!gis?.oauth2 || typeof gis.oauth2.initTokenClient !== 'function' || typeof this.fetchImpl !== 'function') {
      return Promise.reject(
        makeAuthError(
          'GIS_PROMPT_UNAVAILABLE',
          'OAUTH_PROMPT_UNAVAILABLE: One Tap diblokir/dilewati browser; gunakan tombol Masuk dengan Google resmi.'
        )
      );
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err) => {
        if (settled) return;
        settled = true;
        this._lastError = err.message;
        reject(err);
      };
      const tokenClient = gis.oauth2.initTokenClient({
        client_id: this._clientId,
        scope: GOOGLE_IDENTITY_SCOPES,
        include_granted_scopes: false,
        callback: async (resp) => {
          if (settled) return;
          if (!resp || resp.error) {
            const errCode = resp?.error === 'access_denied' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
            doneReject(makeAuthError(errCode, `${errCode}: ${resp?.error_description || resp?.error || 'Login identitas Google gagal'}`));
            return;
          }
          const idToken = resp.access_token;
          if (!idToken || typeof idToken !== 'string') {
            doneReject(makeAuthError('OAUTH_ERROR', 'OAUTH_ERROR: Token identitas Google kosong'));
            return;
          }
          try {
            const res = await this.fetchImpl(GOOGLE_USERINFO_URL, {
              method: 'GET',
              headers: { Authorization: `Bearer ${idToken}` }
            });
            if (!res?.ok) {
              throw makeAuthError('AUTH_INVALID_TOKEN', `AUTH_INVALID_TOKEN: Gagal memuat profil Google (HTTP ${res?.status || 0})`);
            }
            const info = await res.json();
            const profile = {
              sub: String(info?.sub || '').trim(),
              email: info?.email ? String(info.email) : '',
              name: info?.name ? String(info.name) : '',
              emailVerified: Boolean(info?.email_verified)
            };
            await this._saveIdentityProfile(profile);
            settled = true;
            resolve(this.getState());
          } catch (err) {
            doneReject(err?.code ? err : makeAuthError('OAUTH_ERROR', `OAUTH_ERROR: ${err?.message || 'Gagal membaca profil Google'}`));
          }
        },
        error_callback: (err) => {
          const type = err?.type || 'oauth_error';
          const code = type === 'popup_closed' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
          doneReject(makeAuthError(code, `${code}: Login identitas Google dibatalkan atau gagal (${type})`));
        }
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    });
  }

  // Process 1: Google Identity Sign-In ONLY (openid email profile, never requests Drive scopes)
  async signInIdentity() {
    this._assertForeground();
    if (!this._clientId) {
      throw makeAuthError('CLIENT_ID_REQUIRED', 'VALIDATION: Masukkan Google Web OAuth Client ID terlebih dahulu');
    }
    // Preserve Safari/iOS user-gesture activation by avoiding async await when GIS is already preloaded
    const preloadedGis = this._getLoadedGisSync();
    const gis = preloadedGis || (await this._getGis());

    // On iOS Safari & Standalone PWA, One Tap is blocked by ITP; use direct GIS OAuth2 identity popup synchronously
    if (this._isIosOrStandaloneBrowser() && gis?.oauth2 && typeof gis.oauth2.initTokenClient === 'function' && typeof this.fetchImpl === 'function') {
      return this._signInIdentityViaOAuthPopup(gis);
    }

    if (!gis?.id || typeof gis.id.initialize !== 'function' || typeof gis.id.prompt !== 'function') {
      if (gis?.oauth2 && typeof gis.oauth2.initTokenClient === 'function' && typeof this.fetchImpl === 'function') {
        return this._signInIdentityViaOAuthPopup(gis);
      }
      throw makeAuthError('AUTH_UNAVAILABLE', 'AUTH_UNAVAILABLE: google.accounts.id tidak tersedia');
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const finishResolve = (val) => {
        if (settled) return;
        settled = true;
        this._pendingIdResolver = null;
        resolve(val);
      };
      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        this._pendingIdResolver = null;
        this._lastError = err.message;
        reject(err);
      };

      this._pendingIdResolver = { resolve: finishResolve, reject: finishReject };

      gis.id.initialize({
        client_id: this._clientId,
        auto_select: false,
        use_fedcm_for_prompt: true,
        callback: async (resp) => {
          try {
            const state = await this.handleIdCredentialResponse(resp);
            finishResolve(state);
          } catch (err) {
            finishReject(err);
          }
        }
      });

      gis.id.prompt((notification) => {
        if (settled || !notification) return;
        const isDismissed = typeof notification.isDismissedMoment === 'function' && notification.isDismissedMoment();
        const dismissedReason = typeof notification.getDismissedReason === 'function'
          ? notification.getDismissedReason()
          : '';
        if (isDismissed && dismissedReason !== 'credential_returned') {
          finishReject(makeAuthError('OAUTH_CANCELLED', 'OAUTH_CANCELLED: Login identitas Google dibatalkan pengguna'));
          return;
        }
        const isNotDisplayed = typeof notification.isNotDisplayed === 'function' && notification.isNotDisplayed();
        const isSkipped = typeof notification.isSkippedMoment === 'function' && notification.isSkippedMoment();
        if (isNotDisplayed || isSkipped) {
          if (gis?.oauth2 && typeof gis.oauth2.initTokenClient === 'function' && typeof this.fetchImpl === 'function') {
            this._signInIdentityViaOAuthPopup(gis).then(finishResolve, finishReject);
            return;
          }
          finishReject(
            makeAuthError(
              'GIS_PROMPT_UNAVAILABLE',
              'OAUTH_PROMPT_UNAVAILABLE: One Tap diblokir/dilewati browser; gunakan tombol Masuk dengan Google resmi.'
            )
          );
        }
      });
    });
  }

  // Process 2: Incremental Google Drive appDataFolder authorization (strictly gated by identity + syncEnabled)
  async authorizeDriveAppData({ forceConsent = false } = {}) {
    this._assertForeground();
    if (!this._clientId) {
      throw makeAuthError('CLIENT_ID_REQUIRED', 'VALIDATION: Google Web OAuth Client ID belum diisi');
    }
    if (!this._identity) {
      throw makeAuthError('AUTH_REQUIRED', 'AUTH_REQUIRED: Login identitas Google terlebih dahulu sebelum menghubungkan Drive');
    }
    if (!this._syncEnabled) {
      throw makeAuthError(
        'SYNC_DISABLED',
        'SYNC_DISABLED: Aktifkan toggle Sinkronisasi Google Drive terlebih dahulu sebelum meminta izin appDataFolder'
      );
    }

    // Preserve Safari/iOS user-gesture activation by avoiding async await when GIS is already preloaded
    const preloadedGis = this._getLoadedGisSync();
    const gis = preloadedGis || (await this._getGis());
    if (!gis?.oauth2 || typeof gis.oauth2.initTokenClient !== 'function') {
      throw makeAuthError('AUTH_UNAVAILABLE', 'AUTH_UNAVAILABLE: google.accounts.oauth2.initTokenClient tidak tersedia');
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err) => {
        if (settled) return;
        settled = true;
        this._lastError = err.message;
        this._refreshDerivedStatus();
        reject(err);
      };

      const tokenClient = gis.oauth2.initTokenClient({
        client_id: this._clientId,
        scope: GOOGLE_DRIVE_APPDATA_SCOPE,
        include_granted_scopes: true,
        hint: this._identity.email || undefined,
        callback: (resp) => {
          if (settled) return;
          if (!resp || resp.error) {
            const errCode = resp?.error === 'access_denied' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
            doneReject(makeAuthError(errCode, `${errCode}: ${resp?.error_description || resp?.error || 'Otorisasi Drive gagal'}`));
            return;
          }
          const hasAllScopes = typeof gis.oauth2.hasGrantedAllScopes === 'function'
            ? gis.oauth2.hasGrantedAllScopes(resp, GOOGLE_DRIVE_APPDATA_SCOPE)
            : String(resp.scope || '').split(/\s+/).includes(GOOGLE_DRIVE_APPDATA_SCOPE);
          if (!hasAllScopes) {
            doneReject(makeAuthError('INSUFFICIENT_SCOPE', 'INSUFFICIENT_SCOPE: Izin Google Drive AppData tidak diberikan oleh pengguna'));
            return;
          }
          if (!resp.access_token || typeof resp.access_token !== 'string') {
            doneReject(makeAuthError('OAUTH_ERROR', 'OAUTH_ERROR: Access token Google Drive kosong'));
            return;
          }

          const expiresInSec = Math.max(Number(resp.expires_in) || 3600, 60);
          // Stored strictly in RAM private fields
          this.#accessToken = resp.access_token;
          this.#tokenExpiresAtMs = this.nowFn() + (expiresInSec * 1000);
          for (const sc of String(resp.scope || GOOGLE_DRIVE_APPDATA_SCOPE).split(/\s+/).filter(Boolean)) {
            this._grantedScopes.add(sc);
          }
          this._grantedScopes.add(GOOGLE_DRIVE_APPDATA_SCOPE);
          this._driveGranted = true;
          this._recoveringDrive = false;
          this._lastError = null;
          this._lastRecoveryError = null;
          this._status = 'driveAuthorized';
          if (this.storage && typeof this.storage.setSyncCursor === 'function') {
            Promise.resolve(this.storage.setSyncCursor(CURSOR_DRIVE_GRANTED, '1')).catch(() => {});
          }
          settled = true;
          resolve(this.getState());
        },
        error_callback: (err) => {
          const type = err?.type || 'oauth_error';
          const code = type === 'popup_closed' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
          doneReject(makeAuthError(code, `${code}: Otorisasi Drive dibatalkan atau gagal (${type})`));
        }
      });

      tokenClient.requestAccessToken({
        prompt: forceConsent ? 'consent' : '',
        hint: this._identity.email || undefined
      });
    });
  }

  // Zero-friction unified one-tap login:
  // When sessionApiBase is configured (Option A2), uses GIS initCodeClient (ux_mode: popup) -> POST /api/auth/exchange
  // so refresh_token is stored AES-256-GCM encrypted server-side in D1 and browser only holds opaque HttpOnly cookie.
  async signInWithGoogleAndSync({ forceConsent = false, selectAccount = false } = {}) {
    this._assertForeground();
    if (!this._clientId) {
      throw makeAuthError('CLIENT_ID_REQUIRED', 'Konfigurasi akun Google belum tersedia.');
    }
    const preloadedGis = this._getLoadedGisSync();
    const gis = preloadedGis || (await this._getGis());
    if (!gis?.oauth2 || typeof this.fetchImpl !== 'function') {
      throw makeAuthError('AUTH_UNAVAILABLE', 'Layanan login Google sedang tidak tersedia.');
    }

    const combinedScope = `${GOOGLE_IDENTITY_SCOPES} ${GOOGLE_DRIVE_APPDATA_SCOPE}`;

    if (this.sessionApiBase && typeof gis.oauth2.initCodeClient === 'function') {
      return new Promise((resolve, reject) => {
        let settled = false;
        const doneReject = (err) => {
          if (settled) return;
          settled = true;
          this._lastError = err.message;
          this._refreshDerivedStatus();
          reject(err);
        };

        const codeClient = gis.oauth2.initCodeClient({
          client_id: this._clientId,
          scope: combinedScope,
          ux_mode: 'popup',
          select_account: Boolean(selectAccount || !this._identity),
          hint: this._identity?.email || undefined,
          callback: async (resp) => {
            if (settled) return;
            if (!resp || resp.error) {
              const errCode = resp?.error === 'access_denied' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
              doneReject(makeAuthError(errCode, errCode === 'OAUTH_CANCELLED' ? 'Login Google dibatalkan.' : 'Gagal masuk dengan Google.'));
              return;
            }
            const authCode = String(resp.code || '').trim();
            if (!authCode) {
              doneReject(makeAuthError('OAUTH_ERROR', 'Gagal masuk dengan Google.'));
              return;
            }
            try {
              const exRes = await this.fetchImpl(`${this.sessionApiBase}/exchange`, {
                method: 'POST',
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XmlHttpRequest'
                },
                body: JSON.stringify({ code: authCode })
              });
              const data = await exRes.json().catch(() => ({}));
              if (!exRes?.ok || !data?.ok || !data?.access_token || !data?.identity?.sub) {
                const errCode = String(data?.code || (exRes?.status === 403 ? 'INSUFFICIENT_SCOPE' : 'OAUTH_ERROR'));
                throw makeAuthError(errCode, 'Gagal menyelesaikan login Google.');
              }
              const profile = {
                sub: String(data.identity.sub).trim(),
                email: data.identity.email ? String(data.identity.email) : '',
                name: data.identity.name ? String(data.identity.name) : '',
                emailVerified: true
              };
              await this._saveIdentityProfile(profile);

              const expiresInSec = Math.max(Number(data.expires_in) || 3600, 60);
              this.#accessToken = data.access_token;
              this.#tokenExpiresAtMs = this.nowFn() + (expiresInSec * 1000);
              for (const sc of String(data.scope || combinedScope).split(/\s+/).filter(Boolean)) {
                this._grantedScopes.add(sc);
              }
              this._grantedScopes.add(GOOGLE_DRIVE_APPDATA_SCOPE);
              this._syncEnabled = true;
              this._driveGranted = true;
              this._recoveringDrive = false;
              this._lastError = null;
              this._lastRecoveryError = null;
              this._status = 'driveAuthorized';
              if (this.storage && typeof this.storage.setSyncCursor === 'function') {
                await this.storage.setSyncCursor(CURSOR_SYNC_ENABLED, '1');
                await this.storage.setSyncCursor(CURSOR_DRIVE_GRANTED, '1');
              }
              settled = true;
              resolve(this.getState());
            } catch (err) {
              doneReject(err?.code ? err : makeAuthError('OAUTH_ERROR', 'Gagal menyelesaikan login Google.'));
            }
          },
          error_callback: (err) => {
            const type = err?.type || 'oauth_error';
            const code = type === 'popup_closed' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
            doneReject(makeAuthError(code, code === 'OAUTH_CANCELLED' ? 'Login Google dibatalkan.' : 'Gagal membuka jendela login Google.'));
          }
        });

        codeClient.requestCode();
      });
    }

    if (typeof gis.oauth2.initTokenClient !== 'function') {
      throw makeAuthError('AUTH_UNAVAILABLE', 'Layanan login Google sedang tidak tersedia.');
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err) => {
        if (settled) return;
        settled = true;
        this._lastError = err.message;
        this._refreshDerivedStatus();
        reject(err);
      };

      const tokenClient = gis.oauth2.initTokenClient({
        client_id: this._clientId,
        scope: combinedScope,
        include_granted_scopes: true,
        hint: this._identity?.email || undefined,
        callback: async (resp) => {
          if (settled) return;
          if (!resp || resp.error) {
            const errCode = resp?.error === 'access_denied' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
            doneReject(makeAuthError(errCode, errCode === 'OAUTH_CANCELLED' ? 'Login Google dibatalkan.' : 'Gagal masuk dengan Google.'));
            return;
          }
          const hasDrive = typeof gis.oauth2.hasGrantedAllScopes === 'function'
            ? gis.oauth2.hasGrantedAllScopes(resp, GOOGLE_DRIVE_APPDATA_SCOPE)
            : String(resp.scope || '').split(/\s+/).includes(GOOGLE_DRIVE_APPDATA_SCOPE);
          if (!hasDrive || !resp.access_token || typeof resp.access_token !== 'string') {
            doneReject(makeAuthError('INSUFFICIENT_SCOPE', 'Izin sinkronisasi Google belum diberikan.'));
            return;
          }

          try {
            const res = await this.fetchImpl(GOOGLE_USERINFO_URL, {
              method: 'GET',
              headers: { Authorization: `Bearer ${resp.access_token}` }
            });
            if (!res?.ok) {
              throw makeAuthError('AUTH_INVALID_TOKEN', 'Gagal memuat profil Google.');
            }
            const info = await res.json();
            const profile = {
              sub: String(info?.sub || '').trim(),
              email: info?.email ? String(info.email) : '',
              name: info?.name ? String(info.name) : '',
              emailVerified: Boolean(info?.email_verified)
            };
            await this._saveIdentityProfile(profile);

            const expiresInSec = Math.max(Number(resp.expires_in) || 3600, 60);
            this.#accessToken = resp.access_token;
            this.#tokenExpiresAtMs = this.nowFn() + (expiresInSec * 1000);
            for (const sc of String(resp.scope || combinedScope).split(/\s+/).filter(Boolean)) {
              this._grantedScopes.add(sc);
            }
            this._grantedScopes.add(GOOGLE_DRIVE_APPDATA_SCOPE);
            this._syncEnabled = true;
            this._driveGranted = true;
            this._recoveringDrive = false;
            this._lastError = null;
            this._lastRecoveryError = null;
            this._status = 'driveAuthorized';
            if (this.storage && typeof this.storage.setSyncCursor === 'function') {
              await this.storage.setSyncCursor(CURSOR_SYNC_ENABLED, '1');
              await this.storage.setSyncCursor(CURSOR_DRIVE_GRANTED, '1');
            }
            settled = true;
            resolve(this.getState());
          } catch (err) {
            doneReject(err?.code ? err : makeAuthError('OAUTH_ERROR', 'Gagal menyelesaikan login Google.'));
          }
        },
        error_callback: (err) => {
          const type = err?.type || 'oauth_error';
          const code = type === 'popup_closed' ? 'OAUTH_CANCELLED' : 'OAUTH_ERROR';
          doneReject(makeAuthError(code, code === 'OAUTH_CANCELLED' ? 'Login Google dibatalkan.' : 'Gagal membuka jendela login Google.'));
        }
      });

      const promptValue = forceConsent
        ? 'consent'
        : (selectAccount || !this._identity ? 'select_account' : '');
      tokenClient.requestAccessToken({
        prompt: promptValue,
        hint: this._identity?.email || undefined
      });
    });
  }

  // Silent Drive token recovery:
  // When sessionApiBase is configured (Option A2), uses same-origin POST /api/auth/token (HttpOnly cookie -> D1 AES-256-GCM refresh_token)
  // with ZERO popup and ZERO user gesture required (survives browser reload, cold launch, force-close & iOS jetsam).
  async trySilentDriveRecovery({ force = false, reason = 'auto', timeoutMs = 8000 } = {}) {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return { ok: false, skipped: true, reason: 'foreground_required', state: this.getState() };
    }
    if (!this.sessionApiBase && (!this._clientId || !this._identity || !this._syncEnabled || !this._driveGranted)) {
      return { ok: false, skipped: true, reason: 'not_eligible', state: this.getState() };
    }
    if (this.sessionApiBase && (!this._identity || !this._syncEnabled || !this._driveGranted)) {
      return { ok: false, skipped: true, reason: 'not_eligible', state: this.getState() };
    }
    if (this.isDriveTokenValid() && !force && !this.isDriveTokenExpiringSoon()) {
      return { ok: true, skipped: true, reason: 'already_valid', state: this.getState() };
    }
    if (this._silentRecoveryPromise) {
      return this._silentRecoveryPromise;
    }
    const now = this.nowFn();
    if (!force && this._lastSilentRecoveryAttemptAtMs > 0 && (now - this._lastSilentRecoveryAttemptAtMs) < SILENT_RECOVERY_COOLDOWN_MS) {
      return { ok: false, skipped: true, reason: 'cooldown', state: this.getState() };
    }

    this._lastSilentRecoveryAttemptAtMs = now;
    this._recoveringDrive = true;

    if (this.sessionApiBase && typeof this.fetchImpl === 'function') {
      const serverRun = (async () => {
        try {
          const res = await this.fetchImpl(`${this.sessionApiBase}/token`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'X-Requested-With': 'XmlHttpRequest' }
          });
          const data = await res.json().catch(() => ({}));
          if (res?.ok && data?.ok && typeof data.access_token === 'string' && data.access_token.length > 0) {
            if (data.identity?.sub) {
              const incomingSub = String(data.identity.sub).trim();
              if (this._boundAccountSub && incomingSub !== this._boundAccountSub) {
                this._lastRecoveryError = 'account_mismatch';
                this._refreshDerivedStatus();
                return { ok: false, reason: 'account_mismatch', via: 'server-session', state: this.getState() };
              }
              if (!this._identity) {
                await this._saveIdentityProfile({
                  sub: incomingSub,
                  email: String(data.identity.email || ''),
                  name: String(data.identity.name || ''),
                  emailVerified: true
                });
              }
            }
            const expiresInSec = Math.max(Number(data.expires_in) || 3600, 60);
            this.#accessToken = data.access_token;
            this.#tokenExpiresAtMs = this.nowFn() + (expiresInSec * 1000);
            for (const sc of String(data.scope || GOOGLE_DRIVE_APPDATA_SCOPE).split(/\s+/).filter(Boolean)) {
              this._grantedScopes.add(sc);
            }
            this._grantedScopes.add(GOOGLE_DRIVE_APPDATA_SCOPE);
            this._driveGranted = true;
            this._lastError = null;
            this._lastRecoveryError = null;
            this._status = 'driveAuthorized';
            return { ok: true, reason, via: 'server-session', state: this.getState() };
          }
          if (res?.status === 401 || data?.code === 'REAUTH_REQUIRED') {
            this.#accessToken = null;
            this.#tokenExpiresAtMs = 0;
            this._grantedScopes.delete(GOOGLE_DRIVE_APPDATA_SCOPE);
            this._lastRecoveryError = String(data?.reason || 'reauth_required');
            this._status = this._identity ? 'reauthenticationRequired' : 'signedOut';
            return { ok: false, reason: this._lastRecoveryError, via: 'server-session', state: this.getState() };
          }
          this._lastRecoveryError = String(data?.code || 'transient_error');
          this._refreshDerivedStatus();
          return { ok: false, reason: this._lastRecoveryError, via: 'server-session', state: this.getState() };
        } catch {
          this._lastRecoveryError = 'network_error';
          this._refreshDerivedStatus();
          return { ok: false, reason: 'network_error', via: 'server-session', state: this.getState() };
        } finally {
          this._recoveringDrive = false;
          this._silentRecoveryPromise = null;
        }
      })();
      this._silentRecoveryPromise = serverRun;
      return serverRun;
    }

    const run = (async () => {
      try {
        const preloadedGis = this._getLoadedGisSync();
        const gis = preloadedGis || (await this._getGis());
        if (!gis?.oauth2 || typeof gis.oauth2.initTokenClient !== 'function') {
          this._recoveringDrive = false;
          this._lastRecoveryError = 'AUTH_UNAVAILABLE';
          return { ok: false, reason: 'auth_unavailable', state: this.getState() };
        }

        return await new Promise((resolve) => {
          let settled = false;
          let timer = null;
          const finish = (result) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            this._recoveringDrive = false;
            resolve(result);
          };

          if (timeoutMs > 0) {
            timer = setTimeout(() => {
              this._lastRecoveryError = 'silent_timeout';
              this._refreshDerivedStatus();
              finish({ ok: false, reason: 'silent_timeout', state: this.getState() });
            }, timeoutMs);
          }

          try {
            const tokenClient = gis.oauth2.initTokenClient({
              client_id: this._clientId,
              scope: GOOGLE_DRIVE_APPDATA_SCOPE,
              include_granted_scopes: true,
              hint: this._identity.email || undefined,
              callback: (resp) => {
                if (settled) return;
                if (!resp || resp.error) {
                  const errTag = String(resp?.error || 'interaction_required');
                  this._lastRecoveryError = errTag;
                  this._refreshDerivedStatus();
                  finish({ ok: false, reason: errTag, state: this.getState() });
                  return;
                }
                const hasAllScopes = typeof gis.oauth2.hasGrantedAllScopes === 'function'
                  ? gis.oauth2.hasGrantedAllScopes(resp, GOOGLE_DRIVE_APPDATA_SCOPE)
                  : String(resp.scope || '').split(/\s+/).includes(GOOGLE_DRIVE_APPDATA_SCOPE);
                if (!hasAllScopes || !resp.access_token || typeof resp.access_token !== 'string') {
                  this._lastRecoveryError = 'insufficient_scope';
                  this._refreshDerivedStatus();
                  finish({ ok: false, reason: 'insufficient_scope', state: this.getState() });
                  return;
                }
                const expiresInSec = Math.max(Number(resp.expires_in) || 3600, 60);
                // Stored strictly in RAM private fields
                this.#accessToken = resp.access_token;
                this.#tokenExpiresAtMs = this.nowFn() + (expiresInSec * 1000);
                for (const sc of String(resp.scope || GOOGLE_DRIVE_APPDATA_SCOPE).split(/\s+/).filter(Boolean)) {
                  this._grantedScopes.add(sc);
                }
                this._grantedScopes.add(GOOGLE_DRIVE_APPDATA_SCOPE);
                this._driveGranted = true;
                this._lastError = null;
                this._lastRecoveryError = null;
                this._status = 'driveAuthorized';
                finish({ ok: true, reason, state: this.getState() });
              },
              error_callback: (err) => {
                const type = String(err?.type || 'popup_blocked');
                this._lastRecoveryError = type;
                this._refreshDerivedStatus();
                finish({ ok: false, reason: type, state: this.getState() });
              }
            });

            tokenClient.requestAccessToken({
              prompt: 'none',
              hint: this._identity.email || undefined
            });
          } catch (err) {
            this._lastRecoveryError = err?.message || 'silent_error';
            this._refreshDerivedStatus();
            finish({ ok: false, reason: this._lastRecoveryError, state: this.getState() });
          }
        });
      } catch (err) {
        this._recoveringDrive = false;
        this._lastRecoveryError = err?.message || 'gis_load_failed';
        this._refreshDerivedStatus();
        return { ok: false, reason: this._lastRecoveryError, state: this.getState() };
      } finally {
        this._silentRecoveryPromise = null;
      }
    })();

    this._silentRecoveryPromise = run;
    return run;
  }

  async getValidAccessToken() {
    this._assertForeground();
    if (!this._identity) {
      throw makeAuthError('AUTH_REQUIRED', 'AUTH_REQUIRED: Belum masuk akun Google');
    }
    if (!this._syncEnabled) {
      throw makeAuthError('SYNC_DISABLED', 'SYNC_DISABLED: Sinkronisasi Google Drive belum diaktifkan');
    }
    if (!this.isDriveTokenValid()) {
      this.#accessToken = null;
      this.#tokenExpiresAtMs = 0;
      this._grantedScopes.delete(GOOGLE_DRIVE_APPDATA_SCOPE);
      this._status = 'reauthenticationRequired';
      this._lastError = 'Sesi token Google kedaluwarsa (~1 jam). Ketuk Hubungkan Ulang di foreground.';
      throw makeAuthError('REAUTH_REQUIRED', `REAUTH_REQUIRED: ${this._lastError}`);
    }
    return this.#accessToken;
  }

  markUnauthorized(reason = 'Token akses Google dicabut atau tidak valid (401)') {
    this.#accessToken = null;
    this.#tokenExpiresAtMs = 0;
    this._grantedScopes.delete(GOOGLE_DRIVE_APPDATA_SCOPE);
    this._lastError = reason;
    this._status = this._identity ? 'reauthenticationRequired' : 'signedOut';
    return this.getState();
  }

  setSyncingState(isSyncing, errorMessage = null) {
    if (isSyncing) {
      this._status = 'syncing';
      this._lastError = null;
    } else if (errorMessage) {
      this._lastError = errorMessage;
      this._refreshDerivedStatus();
    } else {
      this._lastError = null;
      this._refreshDerivedStatus();
    }
    return this.getState();
  }

  async signOut({ revoke = true } = {}) {
    const tokenToRevoke = this.#accessToken;
    this.#accessToken = null;
    this.#tokenExpiresAtMs = 0;
    this._grantedScopes.clear();
    this._identity = null;
    this._driveGranted = false;
    this._recoveringDrive = false;
    this._lastSilentRecoveryAttemptAtMs = 0;
    this._lastRecoveryError = null;
    this._lastError = null;
    this._status = 'signedOut';

    if (this.storage && typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor(CURSOR_IDENTITY_PROFILE, '');
      await this.storage.setSyncCursor(CURSOR_DRIVE_GRANTED, '0');
    }

    if (this.sessionApiBase && typeof this.fetchImpl === 'function') {
      try {
        await this.fetchImpl(`${this.sessionApiBase}/logout`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XmlHttpRequest'
          },
          body: JSON.stringify({ revoke: Boolean(revoke) })
        });
      } catch {
        // Best-effort server logout; local sign-out remains clean even when offline
      }
    }

    if (revoke) {
      try {
        const gis = await this._getGis().catch(() => null);
        if (gis?.id && typeof gis.id.disableAutoSelect === 'function') {
          gis.id.disableAutoSelect();
        }
        if (tokenToRevoke) {
          if (gis?.oauth2 && typeof gis.oauth2.revoke === 'function') {
            await new Promise((res) => gis.oauth2.revoke(tokenToRevoke, () => res()));
          } else if (this.fetchImpl) {
            await this.fetchImpl(`${GOOGLE_REVOKE_URL}?token=${encodeURIComponent(tokenToRevoke)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });
          }
        }
      } catch {
        // Best-effort remote revoke; local sign-out remains clean even when offline
      }
    }
    return this.getState();
  }

  getBoundAccountSub() {
    return this._boundAccountSub || '';
  }

  async resetAccountBindingForSwitch({ confirmWipe = false, onWipeLocal = null } = {}) {
    if (!confirmWipe) {
      throw makeAuthError(
        'CONFIRM_WIPE_REQUIRED',
        'CONFIRM_WIPE_REQUIRED: Konfirmasi penghapusan data lokal wajib diberikan sebelum mengganti akun Google.'
      );
    }
    await this.signOut({ revoke: true });
    this._boundAccountSub = '';
    this._legacyIdentitySub = '';
    this._syncEnabled = false;
    if (this.storage && typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor(CURSOR_BOUND_ACCOUNT_SUB, '');
      await this.storage.setSyncCursor(CURSOR_SYNC_ENABLED, '0');
      await this.storage.setSyncCursor('applied_batch_ids', '');
      await this.storage.setSyncCursor('initial_snapshot_path', '');
      await this.storage.setSyncCursor('pending_push_batch_id', '');
    }
    if (typeof onWipeLocal === 'function') {
      await onWipeLocal();
    }
    return this.getState();
  }
}
