// Hybrid Realtime Sync: Cloud Firestore (Spark) E2EE Transport Layer
// Firestore is strictly an encrypted transport & realtime relay — NEVER the primary database.
// Primary local DBs remain IndexedDB (Web/iPhone PWA) and SQLite (native macOS).

export const MAX_FIRESTORE_ENVELOPE_BYTES = 262_144; // 256 KiB cap (keeps heavy receipt blobs out of Spark 1 GiB)
export const SYNC_STATUS = Object.freeze({
  LOCAL_ONLY: 'Local Only',
  SYNCING: 'Syncing',
  SYNCED: 'Synced',
  CONFLICT: 'Conflict',
  ERROR: 'Error'
});

const FORBIDDEN_PLAINTEXT_KEYS = [
  'transactions',
  'accounts',
  'passphrase',
  'dek',
  'rawKey',
  'kek',
  'recoveryKey'
];

function makeSyncError(code, message, retryable = false) {
  const err = new Error(message);
  err.code = code;
  err.retryable = retryable;
  return err;
}

export function assertNoPlaintextSecrets(obj, context = 'payload') {
  if (!obj || typeof obj !== 'object') return;
  for (const key of FORBIDDEN_PLAINTEXT_KEYS) {
    if (key in obj) {
      throw makeSyncError(
        'E2EE_REQUIRED',
        `SYNC_SECURITY_BLOCK: Field plaintext "${key}" dilarang dikirim ke Firestore (${context})`
      );
    }
  }
}

export function assertSafeEncryptedEnvelope(envelope, context = 'op') {
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    typeof envelope.ciphertextBase64 !== 'string' ||
    envelope.ciphertextBase64.length === 0 ||
    typeof envelope.nonceBase64 !== 'string' ||
    envelope.nonceBase64.length === 0 ||
    typeof envelope.tagBase64 !== 'string' ||
    envelope.tagBase64.length === 0
  ) {
    throw makeSyncError('E2EE_REQUIRED', `SYNC_SECURITY_BLOCK: Envelope ${context} wajib AES-256-GCM`);
  }
  assertNoPlaintextSecrets(envelope, context);
  if (envelope.ciphertextBase64.length > MAX_FIRESTORE_ENVELOPE_BYTES) {
    throw makeSyncError(
      'PAYLOAD_TOO_LARGE',
      `SYNC_QUOTA_GUARD: Envelope ${context} melebihi batas 256 KiB Firestore. Simpan foto struk besar secara lokal atau di Google Drive.`
    );
  }
}

export function assertSafeVaultMeta(meta) {
  if (
    !meta ||
    typeof meta !== 'object' ||
    meta.format !== 'urp-e2ee-v1' ||
    !meta.kdf ||
    !meta.wrappedDEK ||
    typeof meta.keyCheckTagBase64 !== 'string'
  ) {
    throw makeSyncError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: Metadata vault E2EE tidak valid');
  }
  assertNoPlaintextSecrets(meta, 'vault/meta');
  assertSafeEncryptedEnvelope(meta.wrappedDEK, 'vault/meta.wrappedDEK');
  if (meta.recoverySlot) {
    assertNoPlaintextSecrets(meta.recoverySlot, 'vault/meta.recoverySlot');
    assertSafeEncryptedEnvelope(meta.recoverySlot.wrappedDEK, 'vault/meta.recoverySlot.wrappedDEK');
  }
}

export function deriveSyncStatus({
  hasAuth = false,
  isOnline = true,
  isSyncing = false,
  unresolvedConflictCount = 0,
  lastError = null,
  cloudPausedReason = null,
  pendingOutboxCount = 0
} = {}) {
  if (!hasAuth) return SYNC_STATUS.LOCAL_ONLY;
  if (unresolvedConflictCount > 0) return SYNC_STATUS.CONFLICT;
  if (cloudPausedReason || lastError) return SYNC_STATUS.ERROR;
  if (isSyncing) return SYNC_STATUS.SYNCING;
  if (!isOnline) return SYNC_STATUS.LOCAL_ONLY;
  return pendingOutboxCount > 0 ? SYNC_STATUS.SYNCING : SYNC_STATUS.SYNCED;
}

export class FirestoreRealtimeTransport {
  constructor({
    client,
    getAuthenticatedUid,
    deviceId,
    platform = 'web',
    maxRetries = 3,
    baseBackoffMs = 250
  } = {}) {
    if (!client) {
      throw new Error('FIRESTORE_TRANSPORT: client adapter wajib disediakan');
    }
    if (typeof getAuthenticatedUid !== 'function') {
      throw new Error('FIRESTORE_TRANSPORT: getAuthenticatedUid wajib disediakan');
    }
    this.providerId = 'firebase-firestore-spark';
    this.client = client;
    this.getAuthenticatedUid = getAuthenticatedUid;
    this.deviceId = String(deviceId || 'unknown-device');
    this.platform = platform;
    this.maxRetries = maxRetries;
    this.baseBackoffMs = baseBackoffMs;

    this._unsubscribeOps = null;
    this._cloudPausedReason = null;
    this._consecutiveErrors = 0;
    this.usage = {
      reads: 0,
      writes: 0,
      deletes: 0,
      bytesUploaded: 0,
      bytesDownloaded: 0,
      activeListeners: 0
    };
  }

  get cloudPausedReason() {
    return this._cloudPausedReason;
  }

  clearCloudPause() {
    this._cloudPausedReason = null;
    this._consecutiveErrors = 0;
  }

  _requireUid() {
    const uid = this.getAuthenticatedUid();
    if (!uid || typeof uid !== 'string') {
      throw makeSyncError('UNAUTHENTICATED', 'REAUTH_REQUIRED: Sesi autentikasi kedaluwarsa atau belum masuk.');
    }
    return uid;
  }

  _classifyAndTrackError(err) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '');
    if (code.includes('resource-exhausted') || msg.includes('QUOTA')) {
      this._cloudPausedReason = 'QUOTA_EXHAUSTED';
      return makeSyncError(
        'QUOTA_EXHAUSTED',
        'SYNC_QUOTA_PAUSED: Kuota harian Firebase Spark tercapai. Data lokal tetap aman dan akan sinkron kembali otomatis.',
        false
      );
    }
    if (code.includes('unauthenticated') || code.includes('auth') || msg.includes('401')) {
      this._cloudPausedReason = 'REAUTH_REQUIRED';
      return makeSyncError(
        'REAUTH_REQUIRED',
        'REAUTH_REQUIRED: Token autentikasi kedaluwarsa. Silakan masuk ulang untuk melanjutkan sinkronisasi.',
        false
      );
    }
    if (code.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
      this._cloudPausedReason = 'PERMISSION_DENIED';
      return makeSyncError(
        'PERMISSION_DENIED',
        'PERMISSION_DENIED: Akses ditolak oleh Firestore Security Rules (akun berbeda atau perangkat dicabut).',
        false
      );
    }
    if (code.includes('unavailable') || (globalThis.navigator && globalThis.navigator.onLine === false)) {
      return makeSyncError('NETWORK_OFFLINE', 'SYNC_OFFLINE: Koneksi tidak tersedia; perubahan tetap aman di antrean lokal.', true);
    }
    return err;
  }

  async _runWithGuard(fn) {
    if (this._cloudPausedReason) {
      throw makeSyncError(
        this._cloudPausedReason,
        `SYNC_PAUSED: Sinkronisasi cloud dijeda (${this._cloudPausedReason}). Operasi lokal tetap berjalan normal.`
      );
    }
    let attempt = 0;
    while (true) {
      try {
        const res = await fn();
        this._consecutiveErrors = 0;
        return res;
      } catch (rawErr) {
        const err = this._classifyAndTrackError(rawErr);
        this._consecutiveErrors += 1;
        if (!err.retryable || attempt >= this.maxRetries) {
          throw err;
        }
        attempt += 1;
        const delay = this.baseBackoffMs * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  async fetchVaultMeta() {
    const uid = this._requireUid();
    return this._runWithGuard(async () => {
      const doc = await this.client.getDoc(`users/${uid}/vault/meta`, uid);
      this.usage.reads += 1;
      if (!doc) return null;
      this.usage.bytesDownloaded += JSON.stringify(doc).length;
      return doc;
    });
  }

  async putVaultMeta(meta) {
    const uid = this._requireUid();
    assertSafeVaultMeta(meta);
    return this._runWithGuard(async () => {
      await this.client.setDoc(`users/${uid}/vault/meta`, meta, uid, { merge: false });
      this.usage.writes += 1;
      this.usage.bytesUploaded += JSON.stringify(meta).length;
      return meta;
    });
  }

  async enrollDevice({ label = 'uRP Device' } = {}) {
    const uid = this._requireUid();
    const record = {
      deviceId: this.deviceId,
      platform: this.platform,
      label: String(label || 'uRP Device'),
      revoked: false,
      lastSeenAt: new Date().toISOString()
    };
    return this._runWithGuard(async () => {
      await this.client.setDoc(`users/${uid}/devices/${this.deviceId}`, record, uid, { merge: true });
      this.usage.writes += 1;
      return record;
    });
  }

  async revokeDevice(targetDeviceId) {
    const uid = this._requireUid();
    const cleanId = String(targetDeviceId || '').trim();
    if (!cleanId) throw makeSyncError('VALIDATION', 'deviceId wajib diisi untuk pencabutan perangkat');
    if (cleanId === this.deviceId) {
      throw makeSyncError('SELF_REVOKE_FORBIDDEN', 'Perangkat tidak dapat mencabut dirinya sendiri; gunakan perangkat lain yang terotorisasi.');
    }
    return this._runWithGuard(async () => {
      await this.client.setDoc(
        `users/${uid}/devices/${cleanId}`,
        {
          deviceId: cleanId,
          revoked: true,
          revokedByDeviceId: this.deviceId,
          revokedAt: new Date().toISOString()
        },
        uid,
        { merge: true }
      );
      this.usage.writes += 1;
      return { deviceId: cleanId, revoked: true, revokedByDeviceId: this.deviceId };
    });
  }

  async listDevices() {
    const uid = this._requireUid();
    return this._runWithGuard(async () => {
      const docs = await this.client.listCollection(`users/${uid}/devices`, uid);
      this.usage.reads += Math.max(1, docs.length);
      return docs;
    });
  }

  async pushEncryptedOp({ opId, batchSeq = 1, envelope }) {
    const uid = this._requireUid();
    if (!opId) throw makeSyncError('VALIDATION', 'opId wajib ada untuk idempotensi');
    assertSafeEncryptedEnvelope(envelope, `ops/${opId}`);
    const payload = {
      opId,
      deviceId: this.deviceId,
      batchSeq,
      createdAt: new Date().toISOString(),
      envelope
    };
    assertNoPlaintextSecrets(payload, `ops/${opId}`);
    return this._runWithGuard(async () => {
      const created = await this.client.createDocIfAbsent(`users/${uid}/ops/${opId}`, payload, uid);
      if (created) {
        this.usage.writes += 1;
        this.usage.bytesUploaded += JSON.stringify(payload).length;
      }
      return { opId, created };
    });
  }

  async pushEncryptedOpsBatch(items = []) {
    const uid = this._requireUid();
    if (!Array.isArray(items) || items.length === 0) return { pushed: 0, skipped: 0 };
    const validated = items.map((item) => {
      if (!item?.opId) throw makeSyncError('VALIDATION', 'opId wajib ada pada batch');
      assertSafeEncryptedEnvelope(item.envelope, `ops/${item.opId}`);
      const doc = {
        opId: item.opId,
        deviceId: this.deviceId,
        batchSeq: item.batchSeq || 1,
        createdAt: new Date().toISOString(),
        envelope: item.envelope
      };
      assertNoPlaintextSecrets(doc, `ops/${item.opId}`);
      return { path: `users/${uid}/ops/${item.opId}`, data: doc };
    });

    return this._runWithGuard(async () => {
      if (typeof this.client.createBatchIfAbsent === 'function') {
        const res = await this.client.createBatchIfAbsent(validated, uid);
        this.usage.writes += res.createdCount;
        this.usage.bytesUploaded += validated.reduce((s, v) => s + JSON.stringify(v.data).length, 0);
        return { pushed: res.createdCount, skipped: validated.length - res.createdCount };
      }
      let pushed = 0;
      let skipped = 0;
      for (const item of validated) {
        const created = await this.client.createDocIfAbsent(item.path, item.data, uid);
        if (created) {
          pushed += 1;
          this.usage.writes += 1;
          this.usage.bytesUploaded += JSON.stringify(item.data).length;
        } else {
          skipped += 1;
        }
      }
      return { pushed, skipped };
    });
  }

  async pullEncryptedOps({ sinceBatchSeq = 0 } = {}) {
    const uid = this._requireUid();
    return this._runWithGuard(async () => {
      const docs = await this.client.listCollection(`users/${uid}/ops`, uid, { sinceBatchSeq });
      this.usage.reads += Math.max(1, docs.length);
      this.usage.bytesDownloaded += JSON.stringify(docs).length;
      return docs.filter((d) => d.deviceId !== this.deviceId);
    });
  }

  // Ensures at most ONE active realtime listener per transport instance (Spark quota protection)
  subscribeRemoteOps(onRemoteOp, onError = null) {
    const uid = this._requireUid();
    this.unsubscribeRemoteOps();
    const unsub = this.client.subscribeCollection(
      `users/${uid}/ops`,
      uid,
      (doc) => {
        if (!doc || doc.deviceId === this.deviceId) return;
        this.usage.reads += 1;
        this.usage.bytesDownloaded += JSON.stringify(doc).length;
        if (typeof onRemoteOp === 'function') onRemoteOp(doc);
      },
      (rawErr) => {
        const err = this._classifyAndTrackError(rawErr);
        if (typeof onError === 'function') onError(err);
      }
    );
    this._unsubscribeOps = unsub;
    this.usage.activeListeners = 1;
    return () => this.unsubscribeRemoteOps();
  }

  unsubscribeRemoteOps() {
    if (typeof this._unsubscribeOps === 'function') {
      this._unsubscribeOps();
      this._unsubscribeOps = null;
      this.usage.activeListeners = 0;
    }
  }
}
