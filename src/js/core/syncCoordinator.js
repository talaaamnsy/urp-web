// Web & iPhone PWA E2EE Vault Lifecycle + Sync Coordinator (offline-capable, compatible with macOS M6-M10 protocol)
import {
  bytesToBase64,
  createAutoProvisionedVault,
  createVault,
  createVaultWithRecovery,
  decryptBytes,
  decryptDEKFromPairing,
  decryptJSON,
  derivePairingAESKey,
  encryptBytes,
  encryptDEKForPairing,
  encryptJSON,
  generateEphemeralPairingKeyPair,
  generateNonExtractableWrapKey,
  generatePairingCode6,
  importNonExtractableAESKey,
  isNonExtractableCryptoKey,
  randomBytes,
  recoverAndResetPassphrase,
  rotatePassphrase,
  sha256Hex,
  unlockVault,
  unlockVaultWithRecoveryKey,
  unwrapDEKForLocalDevice,
  wrapDEK,
  wrapDEKForLocalDevice
} from './syncCrypto.js';
import { decodePayloadBase64, encodePayloadBase64 } from './syncCrypto.js';
import { createId, updateTransaction } from './ledger.js';
import { diffStatesToOutbox } from './conflictMerge.js';

const MANIFEST_PATH = 'urp-sync-manifest.json.enc';

function newUuid() {
  return (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`).toLowerCase();
}

export class WebSyncVaultManager {
  constructor(storage) {
    this.storage = storage;
    this.vaultMeta = null;
    this._activeDEK = null;
    this._unlockedVia = null;
  }

  get lockState() {
    if (!this.vaultMeta) return 'uninitialized';
    return this._activeDEK ? 'unlocked' : 'locked';
  }

  get unlockedVia() {
    return this._unlockedVia;
  }

  async _persistDeviceKeyHandle(dekBytes, meta) {
    if (!this.storage || typeof this.storage.saveDeviceVaultKey !== 'function') return;
    try {
      const cryptoKey = await importNonExtractableAESKey(dekBytes);
      await this.storage.saveDeviceVaultKey({
        cryptoKey,
        keyVersion: Number(meta?.keyVersion) || 1,
        saltBase64: String(meta?.kdf?.saltBase64 || '')
      });
      if (typeof this.storage.saveDeviceEnrollmentWrap === 'function') {
        const wrapKey = await generateNonExtractableWrapKey();
        const wrappedEnvelope = await wrapDEKForLocalDevice(dekBytes, wrapKey);
        await this.storage.saveDeviceEnrollmentWrap({
          wrapKey,
          wrappedEnvelope,
          keyVersion: Number(meta?.keyVersion) || 1,
          saltBase64: String(meta?.kdf?.saltBase64 || '')
        });
      }
    } catch {
      // Non-fatal fallback: if platform blocks CryptoKey structured clone, passphrase unlock still works
    }
  }

  async _clearDeviceKeyHandle() {
    if (this.storage && typeof this.storage.clearDeviceVaultKey === 'function') {
      try {
        await this.storage.clearDeviceVaultKey();
      } catch {
        // Ignore storage cleanup errors on lock
      }
    }
    if (this.storage && typeof this.storage.clearDeviceEnrollmentWrap === 'function') {
      try {
        await this.storage.clearDeviceEnrollmentWrap();
      } catch {
        // Ignore storage cleanup errors on lock
      }
    }
  }

  async autoProvision({ forceReplace = false } = {}) {
    if (this.vaultMeta && !forceReplace) {
      return this.vaultMeta;
    }
    const { meta, dek } = await createAutoProvisionedVault();
    await this.storage.saveVaultMeta(meta);
    this.vaultMeta = meta;
    await this._persistDeviceKeyHandle(dek, meta);
    // Keep strictly non-extractable CryptoKey in RAM after persisting
    const nonExtractableKey = await importNonExtractableAESKey(dek);
    dek.fill(0);
    this._activeDEK = nonExtractableKey;
    this._unlockedVia = 'auto-provision';
    return meta;
  }

  async upgradeToAutoProvisioned() {
    this.requireUnlockedDEK();
    const prevVersion = Number(this.vaultMeta?.keyVersion) || 1;
    const { meta, dek } = await createAutoProvisionedVault();
    const nextMeta = {
      ...meta,
      keyVersion: prevVersion + 1,
      upgradedFromKeyVersion: prevVersion,
      upgradedAt: new Date().toISOString()
    };
    await this.storage.saveVaultMeta(nextMeta);
    this.vaultMeta = nextMeta;
    await this._persistDeviceKeyHandle(dek, nextMeta);
    const nonExtractableKey = await importNonExtractableAESKey(dek);
    dek.fill(0);
    this._activeDEK = nonExtractableKey;
    this._unlockedVia = 'auto-provision';
    return nextMeta;
  }

  async importProvisionedDEK(dekBytes, meta) {
    if (!(dekBytes instanceof Uint8Array) || dekBytes.length !== 32) {
      throw new Error('PAIRING_ERROR: Invalid provisioned key');
    }
    await this.storage.saveVaultMeta(meta);
    this.vaultMeta = meta;
    await this._persistDeviceKeyHandle(dekBytes, meta);
    const nonExtractableKey = await importNonExtractableAESKey(dekBytes);
    dekBytes.fill(0);
    this._activeDEK = nonExtractableKey;
    this._unlockedVia = 'device-pairing';
    return meta;
  }

  async canApproveDevicePairing() {
    if (this.lockState !== 'unlocked') return false;
    if (this._activeDEK instanceof Uint8Array) return true;
    if (typeof this.storage?.loadDeviceEnrollmentWrap === 'function') {
      const rec = await this.storage.loadDeviceEnrollmentWrap().catch(() => null);
      return Boolean(rec?.wrapKey && rec?.wrappedEnvelope);
    }
    return false;
  }

  async _temporarilyUnwrapDEKForPairing() {
    if (this._activeDEK instanceof Uint8Array) {
      return new Uint8Array(this._activeDEK);
    }
    if (typeof this.storage?.loadDeviceEnrollmentWrap === 'function') {
      const rec = await this.storage.loadDeviceEnrollmentWrap();
      if (rec?.wrapKey && rec?.wrappedEnvelope) {
        return unwrapDEKForLocalDevice(rec.wrappedEnvelope, rec.wrapKey);
      }
    }
    throw new Error('PAIRING_UNAVAILABLE: Perangkat ini belum memiliki kunci persetujuan perangkat baru.');
  }

  async approvePairingRequest(requestPayload, code6) {
    const dekCopy = await this._temporarilyUnwrapDEKForPairing();
    try {
      const { privateKey, publicJwk } = await generateEphemeralPairingKeyPair();
      const pairingAesKey = await derivePairingAESKey(
        privateKey,
        requestPayload.publicJwk,
        requestPayload.saltBase64,
        requestPayload.requestId,
        code6
      );
      const wrappedDEK = await encryptDEKForPairing(dekCopy, pairingAesKey, requestPayload.requestId);
      return {
        format: 'urp-pair-ack-v1',
        requestId: requestPayload.requestId,
        publicJwk,
        wrappedDEK,
        vaultMeta: this.vaultMeta,
        createdAt: new Date().toISOString()
      };
    } finally {
      dekCopy.fill(0);
    }
  }

  async init() {
    this.vaultMeta = await this.storage.loadVaultMeta();
    if (this.vaultMeta && !this._activeDEK && typeof this.storage.loadDeviceVaultKey === 'function') {
      try {
        const rec = await this.storage.loadDeviceVaultKey();
        const metaVersion = Number(this.vaultMeta.keyVersion) || 1;
        const metaSalt = String(this.vaultMeta.kdf?.saltBase64 || '');
        if (
          rec &&
          isNonExtractableCryptoKey(rec.cryptoKey) &&
          rec.keyVersion === metaVersion &&
          rec.saltBase64 === metaSalt
        ) {
          this._activeDEK = rec.cryptoKey;
          this._unlockedVia = 'device-key';
        }
      } catch {
        this._activeDEK = null;
        this._unlockedVia = null;
      }
    }
    return this.lockState;
  }

  async createVault(passphrase, { forceReplace = false } = {}) {
    if (this.vaultMeta && !forceReplace) {
      throw new Error('VAULT_ERROR: Encrypted vault already exists');
    }
    const { meta, dek } = await createVault(passphrase);
    await this.storage.saveVaultMeta(meta);
    this.vaultMeta = meta;
    this._activeDEK = dek;
    this._unlockedVia = 'passphrase';
    await this._persistDeviceKeyHandle(dek, meta);
    return meta;
  }

  async createVaultWithRecovery(passphrase, { forceReplace = false } = {}) {
    if (this.vaultMeta && !forceReplace) {
      throw new Error('VAULT_ERROR: Encrypted vault already exists');
    }
    const { meta, dek, recoveryKey } = await createVaultWithRecovery(passphrase);
    await this.storage.saveVaultMeta(meta);
    this.vaultMeta = meta;
    this._activeDEK = dek;
    this._unlockedVia = 'passphrase';
    await this._persistDeviceKeyHandle(dek, meta);
    return { meta, recoveryKey };
  }

  async unlockWithRecoveryKey(recoveryKey) {
    const meta = this.vaultMeta || (await this.storage.loadVaultMeta());
    if (!meta) throw new Error('VAULT_ERROR: Encrypted vault has not been created yet');
    try {
      const dek = await unlockVaultWithRecoveryKey(recoveryKey, meta);
      this.vaultMeta = meta;
      this._activeDEK = dek;
      this._unlockedVia = 'recovery-key';
      await this._persistDeviceKeyHandle(dek, meta);
    } catch (err) {
      this._activeDEK = null;
      this._unlockedVia = null;
      throw err;
    }
  }

  async recoverPassphrase(recoveryKey, newPassphrase) {
    const meta = this.vaultMeta || (await this.storage.loadVaultMeta());
    if (!meta) throw new Error('VAULT_ERROR: Encrypted vault has not been created yet');
    const { meta: updated, dek } = await recoverAndResetPassphrase(recoveryKey, newPassphrase, meta);
    await this.storage.saveVaultMeta(updated);
    this.vaultMeta = updated;
    this._activeDEK = dek;
    this._unlockedVia = 'recovery-key';
    await this._persistDeviceKeyHandle(dek, updated);
    return updated;
  }

  async importVaultMeta(meta) {
    await this.storage.saveVaultMeta(meta);
    this.vaultMeta = meta;
    this._activeDEK = null;
    this._unlockedVia = null;
    await this._clearDeviceKeyHandle();
  }

  async unlock(passphrase) {
    const meta = this.vaultMeta || (await this.storage.loadVaultMeta());
    if (!meta) throw new Error('VAULT_ERROR: Encrypted vault has not been created yet');
    try {
      const dek = await unlockVault(passphrase, meta);
      this.vaultMeta = meta;
      this._activeDEK = dek;
      this._unlockedVia = 'passphrase';
      await this._persistDeviceKeyHandle(dek, meta);
    } catch (err) {
      this._activeDEK = null;
      this._unlockedVia = null;
      throw err;
    }
  }

  lock() {
    this._activeDEK = null;
    this._unlockedVia = null;
    void this._clearDeviceKeyHandle();
  }

  async changePassphrase(oldPassphrase, newPassphrase) {
    const meta = this.vaultMeta || (await this.storage.loadVaultMeta());
    if (!meta) throw new Error('VAULT_ERROR: Encrypted vault has not been created yet');
    const updated = await rotatePassphrase(oldPassphrase, newPassphrase, meta);
    const dek = await unlockVault(newPassphrase, updated);
    await this.storage.saveVaultMeta(updated);
    this.vaultMeta = updated;
    this._activeDEK = dek;
    this._unlockedVia = 'passphrase';
    await this._persistDeviceKeyHandle(dek, updated);
    return updated;
  }

  async replacePassphraseWhileUnlocked(newPassphrase) {
    const dek = this.requireUnlockedDEK();
    if (!(dek instanceof Uint8Array)) {
      throw new Error('VAULT_ERROR: Masukkan passphrase lama (changePassphrase) untuk mengganti passphrase saat terbuka otomatis');
    }
    const updated = await wrapDEK(dek, newPassphrase);
    await this.storage.saveVaultMeta(updated);
    this.vaultMeta = updated;
    await this._persistDeviceKeyHandle(dek, updated);
    return updated;
  }

  requireUnlockedDEK() {
    if (!this.vaultMeta) throw new Error('VAULT_ERROR: Encrypted vault has not been created yet');
    if (!this._activeDEK) throw new Error('VAULT_ERROR: Encrypted vault is locked');
    return this._activeDEK;
  }

  async encryptJSON(value, aadPath = '') {
    return encryptJSON(value, this.requireUnlockedDEK(), aadPath);
  }

  async decryptJSON(envelope, aadPath = '') {
    return decryptJSON(envelope, this.requireUnlockedDEK(), aadPath);
  }

  async encryptBytes(bytes, aadPath = '') {
    const aad = new TextEncoder().encode(aadPath || '');
    return encryptBytes(bytes, this.requireUnlockedDEK(), aad);
  }

  async decryptBytes(envelope, aadPath = '') {
    const aad = new TextEncoder().encode(aadPath || '');
    return decryptBytes(envelope, this.requireUnlockedDEK(), aad);
  }
}

/// Offline in-memory transport implementing the same contract as Google Drive appDataFolder (ETag CAS)
export class InMemoryEncryptedSyncTransport {
  constructor() {
    this.providerId = 'in-memory-encrypted-transport';
    this.isNetworkEnabled = false;
    this._vaultMeta = null;
    this._blobs = new Map();
    this._etagSeq = 0;
    this._simulatedError = null;
  }

  setSimulatedPushError(msg) {
    this._simulatedError = msg;
  }

  _nextETag() {
    this._etagSeq += 1;
    return `etag-${this._etagSeq}`;
  }

  async fetchVaultMeta() {
    return this._vaultMeta ? { meta: this._vaultMeta.meta, etag: this._vaultMeta.etag } : null;
  }

  async putVaultMeta(meta, ifMatchETag = null) {
    const current = this._vaultMeta?.etag ?? null;
    if (ifMatchETag !== null && ifMatchETag !== current) {
      const err = new Error(`SYNC_CAS_CONFLICT: ETag mismatch at urp-vault-meta.json (expected ${ifMatchETag}, actual ${current})`);
      err.code = 'ETAG_MISMATCH';
      throw err;
    }
    const etag = this._nextETag();
    this._vaultMeta = { meta: JSON.parse(JSON.stringify(meta)), etag };
    return { path: 'urp-vault-meta.json', etag, updatedAt: new Date().toISOString(), sizeBytes: JSON.stringify(meta).length };
  }

  async putArchiveVaultMeta(path, meta) {
    const etag = this._nextETag();
    const now = new Date().toISOString();
    const serialized = JSON.stringify(meta);
    this._blobs.set(path, { envelope: JSON.parse(serialized), etag, updatedAt: now, sizeBytes: serialized.length });
    return { path, etag, updatedAt: now, sizeBytes: serialized.length };
  }

  async fetchEncryptedBlob(path) {
    const hit = this._blobs.get(path);
    return hit ? { envelope: JSON.parse(JSON.stringify(hit.envelope)), etag: hit.etag } : null;
  }

  async putEncryptedBlob(envelope, path, ifMatchETag = null) {
    if (this._simulatedError) {
      const err = new Error(`SYNC_SIMULATED_FAILURE: ${this._simulatedError}`);
      err.code = 'SIMULATED_FAILURE';
      throw err;
    }
    const current = this._blobs.get(path)?.etag ?? null;
    if (ifMatchETag !== null && ifMatchETag !== current) {
      const err = new Error(`SYNC_CAS_CONFLICT: ETag mismatch at ${path} (expected ${ifMatchETag}, actual ${current})`);
      err.code = 'ETAG_MISMATCH';
      throw err;
    }
    const etag = this._nextETag();
    const now = new Date().toISOString();
    const serialized = JSON.stringify(envelope);
    this._blobs.set(path, { envelope: JSON.parse(serialized), etag, updatedAt: now, sizeBytes: serialized.length });
    return { path, etag, updatedAt: now, sizeBytes: serialized.length };
  }

  async listEncryptedPaths(prefix = '') {
    return Array.from(this._blobs.entries())
      .filter(([p]) => p.startsWith(prefix))
      .map(([path, entry]) => ({ path, etag: entry.etag, updatedAt: entry.updatedAt, sizeBytes: entry.sizeBytes }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  async putPairingFile(path, payload) {
    const etag = this._nextETag();
    const now = new Date().toISOString();
    const serialized = JSON.stringify(payload);
    this._blobs.set(path, { envelope: JSON.parse(serialized), etag, updatedAt: now, sizeBytes: serialized.length });
    return { path, etag, updatedAt: now, sizeBytes: serialized.length };
  }

  async fetchPairingFile(path) {
    const hit = this._blobs.get(path);
    return hit ? JSON.parse(JSON.stringify(hit.envelope)) : null;
  }

  async deletePairingFile(path) {
    this._blobs.delete(path);
  }
}

// High-level ephemeral ECDH P-256 + 6-digit code device pairing helpers
export async function startDevicePairingSession({ transport, deviceLabel = 'Perangkat Baru' }) {
  if (!transport || typeof transport.putPairingFile !== 'function') {
    throw new Error('PAIRING_UNAVAILABLE: Transport sinkronisasi tidak mendukung pemasangan perangkat.');
  }
  const requestId = newUuid().slice(0, 12);
  const code6 = generatePairingCode6();
  const saltBase64 = bytesToBase64(randomBytes(16));
  const { privateKey, publicJwk } = await generateEphemeralPairingKeyPair();
  const nowMs = Date.now();
  const requestPayload = {
    format: 'urp-pair-req-v1',
    requestId,
    deviceLabel,
    publicJwk,
    saltBase64,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + 10 * 60_000).toISOString()
  };
  const reqPath = `pairing/req-${requestId}.json`;
  const ackPath = `pairing/ack-${requestId}.json`;
  await transport.putPairingFile(reqPath, requestPayload);
  return {
    requestId,
    code6,
    formattedCode: `${code6.slice(0, 3)} ${code6.slice(3)}`,
    saltBase64,
    privateKey,
    reqPath,
    ackPath,
    expiresAtMs: nowMs + 10 * 60_000
  };
}

export async function pollDevicePairingCompletion({ transport, session, vaultManager }) {
  if (!transport || !session || !vaultManager) return { completed: false };
  const ack = await transport.fetchPairingFile(session.ackPath);
  if (!ack || ack.format !== 'urp-pair-ack-v1' || !ack.publicJwk || !ack.wrappedDEK) {
    return { completed: false };
  }
  const pairingAesKey = await derivePairingAESKey(
    session.privateKey,
    ack.publicJwk,
    session.saltBase64,
    session.requestId,
    session.code6
  );
  const dekBytes = await decryptDEKFromPairing(ack.wrappedDEK, pairingAesKey, session.requestId);
  const remoteMeta = ack.vaultMeta || (await transport.fetchVaultMeta())?.meta;
  await vaultManager.importProvisionedDEK(dekBytes, remoteMeta);
  await transport.deletePairingFile(session.reqPath).catch(() => {});
  await transport.deletePairingFile(session.ackPath).catch(() => {});
  return { completed: true };
}

export async function listPendingDevicePairingRequests({ transport, nowMs = Date.now() }) {
  if (!transport || typeof transport.listEncryptedPaths !== 'function' || typeof transport.fetchPairingFile !== 'function') {
    return [];
  }
  const items = await transport.listEncryptedPaths('pairing/req-');
  const results = [];
  for (const item of items) {
    const req = await transport.fetchPairingFile(item.path).catch(() => null);
    if (!req || req.format !== 'urp-pair-req-v1' || !req.requestId || !req.publicJwk) continue;
    const expMs = Date.parse(req.expiresAt || '');
    if (Number.isFinite(expMs) && expMs < nowMs) {
      await transport.deletePairingFile?.(item.path).catch(() => {});
      continue;
    }
    results.push({ ...req, path: item.path });
  }
  return results;
}

export async function submitDevicePairingApproval({ transport, vaultManager, requestPayload, code6 }) {
  const ack = await vaultManager.approvePairingRequest(requestPayload, code6);
  const ackPath = `pairing/ack-${requestPayload.requestId}.json`;
  await transport.putPairingFile(ackPath, ack);
  if (requestPayload.path) {
    await transport.deletePairingFile?.(requestPayload.path).catch(() => {});
  }
  return { ok: true, ackPath };
}

export class WebSyncCoordinator {
  constructor({ storage, vault, transport = null, platform = 'web', label = 'uRP Web' }) {
    this.storage = storage;
    this.vault = vault;
    this.transport = transport;
    this.platform = platform;
    this.label = label;
  }

  static isTransientRetryable(err) {
    const msg = String(err?.message || '');
    return err?.code === 'ETAG_MISMATCH' || err?.code === 'SIMULATED_FAILURE' || msg.includes('SYNC_CAS_CONFLICT') || msg.includes('SYNC_SIMULATED_FAILURE');
  }

  async exportEncryptedSnapshot(epoch = 1) {
    const state = await this.storage.loadState();
    const tombstones = await this.storage.listTombstones();
    const payload = {
      schemaVersion: 1,
      sourceDeviceId: state.deviceId,
      exportedAt: new Date().toISOString(),
      state,
      tombstones
    };
    const path = `snapshots/urp-snapshot-${epoch}.json.enc`;
    const envelope = await this.vault.encryptJSON(payload, path);
    return { path, envelope };
  }

  async importEncryptedSnapshot(envelope, aadPath) {
    const payload = await this.vault.decryptJSON(envelope, aadPath);
    return this.storage.replaceStateFromSnapshot(payload.state, payload.tombstones || []);
  }

  async mergeEncryptedSnapshot(envelope, aadPath) {
    const payload = await this.vault.decryptJSON(envelope, aadPath);
    const remoteState = payload.state || {};
    const remoteTombstones = Array.isArray(payload.tombstones) ? payload.tombstones : [];
    const localState = await this.storage.loadState();
    const localTombstones = typeof this.storage.listTombstones === 'function'
      ? await this.storage.listTombstones()
      : [];

    const tombByKey = new Map();
    for (const t of [...localTombstones, ...remoteTombstones]) {
      if (!t?.tombstoneKey) continue;
      const existing = tombByKey.get(t.tombstoneKey);
      if (!existing || String(t.deletedAt || '') > String(existing.deletedAt || '')) {
        tombByKey.set(t.tombstoneKey, JSON.parse(JSON.stringify(t)));
      }
    }

    const isDeletedByTombstone = (entityType, item) => {
      const t = tombByKey.get(`${entityType}:${item.id}`);
      if (!t) return false;
      const itemRev = Number(item.revision) || 1;
      const tombRev = Number(t.deletedRevision) || 0;
      if (tombRev > itemRev) return true;
      if (tombRev === itemRev && String(t.deletedAt || '') > String(item.updatedAt || '')) return true;
      return false;
    };

    const mergeListByUuid = (localArr = [], remoteArr = [], entityType) => {
      const localMap = new Map(localArr.map((x) => [x.id, x]));
      const remoteMap = new Map(remoteArr.map((x) => [x.id, x]));
      const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);
      const merged = [];
      for (const id of allIds) {
        const l = localMap.get(id);
        const r = remoteMap.get(id);
        let winner = null;
        if (l && r) {
          const lRev = Number(l.revision) || 1;
          const rRev = Number(r.revision) || 1;
          if (rRev > lRev) winner = r;
          else if (lRev > rRev) winner = l;
          else winner = String(r.updatedAt || '') > String(l.updatedAt || '') ? r : l;
        } else {
          winner = l || r;
        }
        if (winner && !isDeletedByTombstone(entityType, winner)) {
          merged.push(JSON.parse(JSON.stringify(winner)));
        }
      }
      return merged;
    };

    const mergedState = {
      ...remoteState,
      ...localState,
      deviceId: localState.deviceId,
      settings: { ...(remoteState.settings || {}), ...(localState.settings || {}) },
      personalInfo: { ...(remoteState.personalInfo || {}), ...(localState.personalInfo || {}) },
      accountGroups: mergeListByUuid(localState.accountGroups, remoteState.accountGroups, 'accountGroup'),
      accounts: mergeListByUuid(localState.accounts, remoteState.accounts, 'account'),
      categories: mergeListByUuid(localState.categories, remoteState.categories, 'category'),
      budgets: mergeListByUuid(localState.budgets, remoteState.budgets, 'budget'),
      transactions: mergeListByUuid(localState.transactions, remoteState.transactions, 'transaction')
    };

    // Enqueue ONLY local-only/newer-local differences not already queued in outbox
    const existingPending = typeof this.storage.recoverableOutboxOps === 'function'
      ? await this.storage.recoverableOutboxOps()
      : [];
    const pendingEntityKeys = new Set(existingPending.map((o) => `${o.entityType}:${o.entityId}`));
    const diff = diffStatesToOutbox(remoteState, mergedState, {
      allocBatchSeq: () => (typeof this.storage.allocateBatchSeqSync === 'function' ? this.storage.allocateBatchSeqSync() : 1)
    });
    const newOutboxOps = diff.outboxOps.filter((o) => !pendingEntityKeys.has(`${o.entityType}:${o.entityId}`));
    const mergedTombstones = Array.from(tombByKey.values());
    if (typeof this.storage.commitStateWithOutbox === 'function') {
      await this.storage.commitStateWithOutbox(diff.state, newOutboxOps, mergedTombstones);
      return diff.state;
    }
    return this.storage.replaceStateFromSnapshot(mergedState, mergedTombstones);
  }

  async upgradeVaultToAutoPairing({ attachmentSyncEnabled = false } = {}) {
    if (!this.transport) throw new Error('SYNC_TRANSPORT: Remote transport not configured');
    this.vault.requireUnlockedDEK();
    const alreadyCapable = await this.vault.canApproveDevicePairing();
    if (alreadyCapable && this.vault.vaultMeta?.provisioningMode === 'auto-device-pairing') {
      return { upgraded: false, reason: 'already_upgraded' };
    }

    // 1. Pull latest state under OLD key first so 100% of Drive changes are merged locally before rotating
    await this.synchronizeOnce();

    const oldMetaPair = await this.transport.fetchVaultMeta();
    const oldManifestPair = await this.transport.fetchEncryptedBlob(MANIFEST_PATH);
    const oldManifest = oldManifestPair
      ? await this.vault.decryptJSON(oldManifestPair.envelope, MANIFEST_PATH)
      : { schemaVersion: 1, syncEpoch: 1, latestSnapshotPath: null, deltas: [], devices: [], receipts: [], updatedAt: new Date().toISOString() };

    const tsTag = new Date().toISOString().replace(/[:.]/g, '-');
    const oldVer = Number(oldMetaPair?.meta?.keyVersion || this.vault.vaultMeta?.keyVersion) || 1;
    let archivedMetaPath = null;
    let archivedManifestPath = null;

    // 2. Non-destructively archive old vault meta & encrypted manifest (old snapshots/deltas remain untouched!)
    if (oldMetaPair?.meta && typeof this.transport.putArchiveVaultMeta === 'function') {
      archivedMetaPath = `archive/vault-meta-v${oldVer}-${tsTag}.json`;
      await this.transport.putArchiveVaultMeta(archivedMetaPath, oldMetaPair.meta);
    }
    if (oldManifestPair?.envelope) {
      archivedManifestPath = `archive/manifest-v${oldVer}-${tsTag}.json.enc`;
      await this.transport.putEncryptedBlob(oldManifestPair.envelope, archivedManifestPath, null);
    }

    // 3. Generate brand-new CSPRNG 256-bit DEK + non-extractable local key & enrollment wrap
    const newMeta = await this.vault.upgradeToAutoProvisioned();
    const nextEpoch = (Number(oldManifest.syncEpoch) || 1) + 1;

    // 4. Upload full merged snapshot under the NEW key
    const snap = await this.exportEncryptedSnapshot(nextEpoch);
    await this.transport.putEncryptedBlob(snap.envelope, snap.path, null);

    // 5. Re-encrypt locally available previously-synced receipts under NEW key (old receipt blobs untouched)
    const nextReceipts = [];
    if (attachmentSyncEnabled || (oldManifest.receipts && oldManifest.receipts.length > 0)) {
      for (const desc of oldManifest.receipts || []) {
        const blob = typeof this.storage.getBlob === 'function' ? await this.storage.getBlob(desc.receiptId) : null;
        if (!blob) continue;
        const nextRemotePath = `receipts/rcpt-v${newMeta.keyVersion}-${blob.id}-${String(desc.sha256 || '').slice(0, 8)}.bin.enc`;
        const env = await this.vault.encryptJSON(blob, nextRemotePath);
        await this.transport.putEncryptedBlob(env, nextRemotePath, null);
        nextReceipts.push({
          ...desc,
          remotePath: nextRemotePath,
          uploadedAt: new Date().toISOString()
        });
        if (typeof this.storage.markReceiptUploadSynced === 'function') {
          await this.storage.markReceiptUploadSynced(blob.id, nextRemotePath);
        }
      }
    }

    // 6. Publish new manifest & new vault meta with ETag CAS
    const nextManifest = {
      schemaVersion: 1,
      syncEpoch: nextEpoch,
      latestSnapshotPath: snap.path,
      deltas: [],
      devices: Array.isArray(oldManifest.devices) ? oldManifest.devices : [],
      receipts: nextReceipts,
      updatedAt: new Date().toISOString()
    };
    const manifestEnv = await this.vault.encryptJSON(nextManifest, MANIFEST_PATH);
    await this.transport.putEncryptedBlob(manifestEnv, MANIFEST_PATH, oldManifestPair?.etag ?? null);
    await this.transport.putVaultMeta(newMeta, oldMetaPair?.etag ?? null);

    await this.storage.setSyncCursor('initial_snapshot_path', snap.path);
    await this.storage.setSyncCursor('applied_batch_ids', '');

    return {
      upgraded: true,
      keyVersion: newMeta.keyVersion,
      snapshotPath: snap.path,
      archivedMetaPath,
      archivedManifestPath
    };
  }

  async applyEncryptedDeltaEnvelope(envelope, aadPath) {
    const batch = await this.vault.decryptJSON(envelope, aadPath);
    const before = new Set((await this.storage.listConflicts(false)).map((c) => c.id));
    let appliedCount = 0;
    let skippedIdempotentCount = 0;
    for (const op of batch.ops || []) {
      const applied = await this.storage.applyRemoteSyncOp(op);
      if (applied) appliedCount += 1;
      else skippedIdempotentCount += 1;
    }
    const after = (await this.storage.listConflicts(false)).map((c) => c.id);
    return {
      appliedCount,
      skippedIdempotentCount,
      newConflictIds: after.filter((id) => !before.has(id))
    };
  }

  async synchronizeOnce() {
    if (!this.transport) throw new Error('SYNC_TRANSPORT: Remote transport not configured');
    if (this.vault.lockState === 'uninitialized') {
      const remoteMeta = await this.transport.fetchVaultMeta();
      if (remoteMeta) await this.vault.importVaultMeta(remoteMeta.meta);
    }
    this.vault.requireUnlockedDEK();
    if (!(await this.transport.fetchVaultMeta()) && this.vault.vaultMeta) {
      await this.transport.putVaultMeta(this.vault.vaultMeta, null);
    }

    const remoteManifestPair = await this.transport.fetchEncryptedBlob(MANIFEST_PATH);
    const manifest = remoteManifestPair
      ? await this.vault.decryptJSON(remoteManifestPair.envelope, MANIFEST_PATH)
      : { schemaVersion: 1, syncEpoch: 1, latestSnapshotPath: null, deltas: [], devices: [], receipts: [], updatedAt: new Date().toISOString() };
    const manifestETag = remoteManifestPair?.etag ?? null;

    let pulledSnapshotPath = null;
    let pulledDeltaCount = 0;
    let appliedOpsCount = 0;
    let skippedIdempotentCount = 0;
    let conflictsCreated = 0;
    const missingRemotePaths = [];

    const localState = await this.storage.loadState();
    const consumedSnapshotPath = await this.storage.getSyncCursor('initial_snapshot_path');
    const hasConsumedInitialSnapshot = Boolean(consumedSnapshotPath);
    const initialRecoverable = await this.storage.recoverableOutboxOps();
    const hasFinancialOutbox = initialRecoverable.some((o) =>
      o.entityType === 'transaction' || o.entityType === 'account' || o.entityType === 'accountGroup' || o.entityType === 'budget'
    );
    const isFreshEmptyLocal =
      localState.transactions.length === 0 &&
      localState.accounts.length === 0 &&
      localState.budgets.length === 0 &&
      !hasFinancialOutbox;

    if (manifest.latestSnapshotPath && consumedSnapshotPath !== manifest.latestSnapshotPath) {
      const snapPair = await this.transport.fetchEncryptedBlob(manifest.latestSnapshotPath);
      if (snapPair) {
        if (!hasConsumedInitialSnapshot && isFreshEmptyLocal) {
          await this.importEncryptedSnapshot(snapPair.envelope, manifest.latestSnapshotPath);
        } else {
          await this.mergeEncryptedSnapshot(snapPair.envelope, manifest.latestSnapshotPath);
        }
        await this.storage.setSyncCursor('initial_snapshot_path', manifest.latestSnapshotPath);
        pulledSnapshotPath = manifest.latestSnapshotPath;
      } else {
        missingRemotePaths.push(manifest.latestSnapshotPath);
      }
    }

    const rawCursor = await this.storage.getSyncCursor('applied_batch_ids');
    const appliedSet = new Set(rawCursor ? rawCursor.split(',').filter(Boolean) : []);
    const nextApplied = new Set(appliedSet);

    for (const deltaDesc of manifest.deltas || []) {
      if (nextApplied.has(deltaDesc.batchId)) continue;
      if (deltaDesc.deviceId === localState.deviceId) {
        nextApplied.add(deltaDesc.batchId);
        continue;
      }
      const deltaPair = await this.transport.fetchEncryptedBlob(deltaDesc.path);
      if (!deltaPair) {
        missingRemotePaths.push(deltaDesc.path);
        continue;
      }
      const res = await this.applyEncryptedDeltaEnvelope(deltaPair.envelope, deltaDesc.path);
      pulledDeltaCount += 1;
      appliedOpsCount += res.appliedCount;
      skippedIdempotentCount += res.skippedIdempotentCount;
      conflictsCreated += res.newConflictIds.length;
      nextApplied.add(deltaDesc.batchId);
    }

    if (nextApplied.size !== appliedSet.size) {
      await this.storage.setSyncCursor('applied_batch_ids', Array.from(nextApplied).sort().join(','));
    }

    const updatedManifest = {
      ...manifest,
      deltas: [...(manifest.deltas || [])],
      devices: [...(manifest.devices || [])],
      receipts: [...(manifest.receipts || [])]
    };
    let manifestDirty = false;
    const nowTS = new Date().toISOString();
    const devIdx = updatedManifest.devices.findIndex((d) => d.deviceId === localState.deviceId);
    if (devIdx >= 0) {
      updatedManifest.devices[devIdx] = { ...updatedManifest.devices[devIdx], lastSyncAt: nowTS };
    } else {
      updatedManifest.devices.push({
        deviceId: localState.deviceId,
        platform: this.platform,
        label: this.label,
        registeredAt: nowTS,
        lastSyncAt: nowTS
      });
      manifestDirty = true;
    }

    let pushedOpsCount = 0;
    let pushedDeltaPath = null;
    const recoverableOps = await this.storage.recoverableOutboxOps();

    if (recoverableOps.length > 0) {
      const storedBatch = await this.storage.getSyncCursor('pending_push_batch_id');
      const pendingBatchId = storedBatch && storedBatch.length > 0 ? storedBatch : newUuid();
      await this.storage.setSyncCursor('pending_push_batch_id', pendingBatchId);
      const opIds = recoverableOps.map((o) => o.opId);
      await this.storage.markOutboxOpsInFlight(opIds, nowTS);

      try {
        if (!updatedManifest.latestSnapshotPath) {
          const snap = await this.exportEncryptedSnapshot(updatedManifest.syncEpoch || 1);
          await this.transport.putEncryptedBlob(snap.envelope, snap.path, null);
          await this.storage.setSyncCursor('initial_snapshot_path', snap.path);
          updatedManifest.latestSnapshotPath = snap.path;
        }

        const seq = Math.max(...recoverableOps.map((o) => o.batchSeq), 1);
        const batch = {
          schemaVersion: 1,
          batchId: pendingBatchId,
          sourceDeviceId: localState.deviceId,
          seq,
          createdAt: new Date().toISOString(),
          ops: recoverableOps
        };
        const deltaPath = `deltas/delta-${localState.deviceId}-${seq}-${pendingBatchId}.json.enc`;
        const deltaEnv = await this.vault.encryptJSON(batch, deltaPath);
        await this.transport.putEncryptedBlob(deltaEnv, deltaPath, null);

        if (!updatedManifest.deltas.some((d) => d.batchId === pendingBatchId)) {
          updatedManifest.deltas.push({
            batchId: pendingBatchId,
            path: deltaPath,
            deviceId: localState.deviceId,
            seq,
            opCount: recoverableOps.length,
            createdAt: batch.createdAt
          });
        }
        updatedManifest.updatedAt = new Date().toISOString();
        const manifestEnv = await this.vault.encryptJSON(updatedManifest, MANIFEST_PATH);
        await this.transport.putEncryptedBlob(manifestEnv, MANIFEST_PATH, manifestETag);

        nextApplied.add(pendingBatchId);
        await this.storage.setSyncCursor('applied_batch_ids', Array.from(nextApplied).sort().join(','));
        await this.storage.setSyncCursor('pending_push_batch_id', '');
        await this.storage.markOutboxOpsSynced(opIds);
        pushedOpsCount = opIds.length;
        pushedDeltaPath = deltaPath;
        manifestDirty = false;
      } catch (err) {
        await this.storage.markOutboxOpsFailed(opIds, err.message || 'SYNC_FAILED', new Date().toISOString());
        throw err;
      }
    } else if (!updatedManifest.latestSnapshotPath) {
      const snap = await this.exportEncryptedSnapshot(updatedManifest.syncEpoch || 1);
      await this.transport.putEncryptedBlob(snap.envelope, snap.path, null);
      await this.storage.setSyncCursor('initial_snapshot_path', snap.path);
      updatedManifest.latestSnapshotPath = snap.path;
      manifestDirty = true;
    }

    if (manifestDirty) {
      updatedManifest.updatedAt = new Date().toISOString();
      const manifestEnv = await this.vault.encryptJSON(updatedManifest, MANIFEST_PATH);
      await this.transport.putEncryptedBlob(manifestEnv, MANIFEST_PATH, manifestETag);
    }

    const syncedAtISO = new Date().toISOString();
    if (typeof this.storage.setSyncCursor === 'function') {
      await this.storage.setSyncCursor('last_sync_at', syncedAtISO);
    }

    return {
      pulledSnapshotPath,
      pulledDeltaCount,
      appliedOpsCount,
      skippedIdempotentCount,
      pushedOpsCount,
      pushedDeltaPath,
      conflictsCreated,
      missingRemotePaths,
      syncedAtISO
    };
  }

  async synchronizeWithRetry({ maxRetries = 2 } = {}) {
    let attempt = 0;
    while (true) {
      try {
        return await this.synchronizeOnce();
      } catch (err) {
        if (attempt >= maxRetries || !WebSyncCoordinator.isTransientRetryable(err)) {
          throw err;
        }
        attempt += 1;
      }
    }
  }

  async resolveConflict(conflictId, choice) {
    const conflicts = await this.storage.listConflicts(false);
    const conflict = conflicts.find((c) => c.id === conflictId);
    if (!conflict) throw new Error('VALIDATION: Konflik sinkronisasi tidak ditemukan');

    const activeTx = decodePayloadBase64(conflict.activePayloadJSON);
    const preservedTx = decodePayloadBase64(conflict.preservedPayloadJSON);
    const state = await this.storage.loadState();
    const nowISO = new Date().toISOString();
    const devId = state.deviceId;
    let nextState = state;
    const ops = [];

    const makeOp = (entityId, opKind, baseRev, rev, baseObj, payloadObj) => ({
      opId: newUuid(),
      batchSeq: this.storage.allocateBatchSeqSync(),
      entityType: 'transaction',
      entityId,
      op: opKind,
      baseRevision: baseRev,
      revision: rev,
      hlcTimestamp: nowISO,
      deviceId: devId,
      basePayloadJSON: baseObj ? encodePayloadBase64(baseObj) : null,
      payloadJSON: payloadObj ? encodePayloadBase64(payloadObj) : null,
      status: 'pending',
      createdAt: nowISO,
      retryCount: 0,
      lastError: null,
      lastAttemptAt: null
    });

    if (choice === 'keepActive') {
      const baseRev = activeTx.revision ?? 1;
      const resolvedTx = { ...activeTx, revision: baseRev + 1, updatedAt: nowISO, updatedByDeviceId: devId, conflictState: null };
      nextState = updateTransaction(state, resolvedTx.id, resolvedTx);
      ops.push(makeOp(resolvedTx.id, 'upsert', baseRev, baseRev + 1, activeTx, resolvedTx));
    } else if (choice === 'keepPreserved') {
      const baseRev = Math.max(activeTx.revision ?? 1, preservedTx.revision ?? 1);
      const resolvedTx = { ...preservedTx, id: activeTx.id, revision: baseRev + 1, updatedAt: nowISO, updatedByDeviceId: devId, conflictState: null };
      nextState = updateTransaction(state, resolvedTx.id, resolvedTx);
      ops.push(makeOp(resolvedTx.id, 'upsert', baseRev, baseRev + 1, activeTx, resolvedTx));
    } else if (choice === 'keepBoth') {
      const baseRev = activeTx.revision ?? 1;
      const first = { ...activeTx, revision: baseRev + 1, updatedAt: nowISO, updatedByDeviceId: devId, conflictState: null };
      nextState = updateTransaction(state, first.id, first);
      ops.push(makeOp(first.id, 'upsert', baseRev, baseRev + 1, activeTx, first));

      const copy = { ...preservedTx, id: createId('tx'), revision: 1, updatedAt: nowISO, updatedByDeviceId: devId, conflictState: null };
      nextState = { ...nextState, transactions: [copy, ...nextState.transactions] };
      ops.push(makeOp(copy.id, 'upsert', 0, 1, null, copy));
    }

    await this.storage.commitStateWithOutbox(nextState, ops, []);
    await this.storage.resolveConflict(conflictId);
    return nextState;
  }

  async synchronizeReceipts({ attachmentSyncEnabled = false } = {}) {
    const states = await this.storage.listReceiptSyncStates();
    const skippedHistoricalCount = states.filter((s) => s.origin === 'local_legacy' && !s.optInUpload).length;
    if (!attachmentSyncEnabled) {
      return { uploadedNewCount: 0, deduplicatedUploadCount: 0, downloadedCount: 0, skippedHistoricalCount, failedCount: 0 };
    }
    if (!this.transport) throw new Error('SYNC_TRANSPORT: Remote transport not configured');
    this.vault.requireUnlockedDEK();

    let manifestPair = await this.transport.fetchEncryptedBlob(MANIFEST_PATH);
    if (!manifestPair) {
      await this.synchronizeOnce();
      manifestPair = await this.transport.fetchEncryptedBlob(MANIFEST_PATH);
    }
    const manifest = manifestPair
      ? await this.vault.decryptJSON(manifestPair.envelope, MANIFEST_PATH)
      : { schemaVersion: 1, syncEpoch: 1, latestSnapshotPath: null, deltas: [], devices: [], receipts: [], updatedAt: new Date().toISOString() };
    manifest.receipts = manifest.receipts || [];

    let uploadedNewCount = 0;
    let deduplicatedUploadCount = 0;
    let downloadedCount = 0;
    let failedCount = 0;
    let dirty = false;

    for (const st of states) {
      if (!st.optInUpload || (st.uploadStatus !== 'pending' && st.uploadStatus !== 'failed')) continue;
      const blob = await this.storage.getBlob(st.receiptId);
      if (!blob) continue;

      const existing = manifest.receipts.find((r) => r.sha256 === st.sha256);
      if (existing) {
        if (!manifest.receipts.some((r) => r.receiptId === blob.id)) {
          manifest.receipts.push({
            receiptId: blob.id,
            sha256: st.sha256,
            remotePath: existing.remotePath,
            mimeType: blob.type,
            name: blob.name,
            sizeBytes: blob.sizeBytes,
            uploadedAt: new Date().toISOString()
          });
          dirty = true;
        }
        await this.storage.markReceiptUploadSynced(blob.id, existing.remotePath);
        deduplicatedUploadCount += 1;
        continue;
      }

      const remotePath = `receipts/rcpt-${blob.id}-${st.sha256.slice(0, 8)}.bin.enc`;
      try {
        const env = await this.vault.encryptJSON(blob, remotePath);
        await this.transport.putEncryptedBlob(env, remotePath, null);
        manifest.receipts.push({
          receiptId: blob.id,
          sha256: st.sha256,
          remotePath,
          mimeType: blob.type,
          name: blob.name,
          sizeBytes: blob.sizeBytes,
          uploadedAt: new Date().toISOString()
        });
        dirty = true;
        await this.storage.markReceiptUploadSynced(blob.id, remotePath);
        uploadedNewCount += 1;
      } catch (err) {
        await this.storage.markReceiptUploadFailed(blob.id, err.message || 'RECEIPT_UPLOAD_FAILED');
        failedCount += 1;
      }
    }

    for (const desc of manifest.receipts) {
      if (await this.storage.getBlob(desc.receiptId)) continue;
      const pair = await this.transport.fetchEncryptedBlob(desc.remotePath);
      if (!pair) continue;
      const decoded = await this.vault.decryptJSON(pair.envelope, desc.remotePath);
      const verifiedSHA = await sha256Hex(decoded.dataUrl || '');
      if (verifiedSHA !== desc.sha256) {
        throw new Error(`SYNC_CORRUPT_PAYLOAD: SHA-256 mismatch for receipt ${desc.receiptId}`);
      }
      const restored = {
        type: decoded.type,
        dataUrl: decoded.dataUrl,
        sizeBytes: decoded.sizeBytes,
        name: desc.name || decoded.name,
        createdAt: decoded.createdAt
      };
      await this.storage.saveBlob(desc.receiptId, restored);
      await this.storage.upsertReceiptSyncState({
        receiptId: desc.receiptId,
        sha256: desc.sha256,
        remotePath: desc.remotePath,
        sizeBytes: restored.sizeBytes,
        origin: 'remote_downloaded',
        optInUpload: false,
        uploadStatus: 'synced',
        retryCount: 0,
        lastError: null,
        updatedAt: new Date().toISOString()
      });
      downloadedCount += 1;
    }

    if (dirty) {
      manifest.updatedAt = new Date().toISOString();
      const env = await this.vault.encryptJSON(manifest, MANIFEST_PATH);
      await this.transport.putEncryptedBlob(env, MANIFEST_PATH, manifestPair?.etag ?? null);
    }

    return { uploadedNewCount, deduplicatedUploadCount, downloadedCount, skippedHistoricalCount, failedCount };
  }
}
