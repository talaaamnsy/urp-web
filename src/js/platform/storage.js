// Local-first persistence providers: IndexedDB primary (v2 with atomic M6-M10 sync stores) + MemoryStorageProvider for tests
import { StorageProvider } from '../core/providers.js';
import { createEmptyState } from '../core/ledger.js';
import {
  applyRemoteNonTransactionOp,
  applyRemoteTransactionOp,
  defaultRetainedUntil
} from '../core/conflictMerge.js';
import { sha256Hex } from '../core/syncCrypto.js';

const DB_NAME = 'urp_db';
export const DB_VERSION = 2;

const CORE_STORES = [
  { name: 'meta', keyPath: 'id' },
  { name: 'transactions', keyPath: 'id' },
  { name: 'accounts', keyPath: 'id' },
  { name: 'accountGroups', keyPath: 'id' },
  { name: 'categories', keyPath: 'id' },
  { name: 'budgets', keyPath: 'id' },
  { name: 'receipts', keyPath: 'id' },
  { name: 'settings', keyPath: 'id' }
];

const SYNC_STORES = [
  { name: 'sync_outbox', keyPath: 'opId' },
  { name: 'sync_tombstones', keyPath: 'tombstoneKey' },
  { name: 'applied_ops', keyPath: 'opId' },
  { name: 'sync_conflicts', keyPath: 'id' },
  { name: 'sync_cursor', keyPath: 'key' },
  { name: 'sync_receipt_state', keyPath: 'receiptId' }
];

const ALL_STORES = [...CORE_STORES, ...SYNC_STORES];
const STATE_STORE_NAMES = ['meta', 'transactions', 'accounts', 'accountGroups', 'categories', 'budgets', 'settings'];

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export class MemoryStorageProvider extends StorageProvider {
  constructor(initialState = null) {
    super();
    this.state = initialState ? clone(initialState) : createEmptyState();
    this.blobs = new Map();
    this.outbox = new Map();
    this.tombstones = new Map();
    this.appliedOps = new Map();
    this.conflicts = new Map();
    this.cursors = new Map();
    this.receiptStates = new Map();
    this._batchSeq = 0;
    this.debugBeforeOutboxHook = null;
  }

  get id() {
    return 'memory-storage';
  }

  allocateBatchSeqSync() {
    this._batchSeq += 1;
    this.cursors.set('outbox_batch_seq', String(this._batchSeq));
    return this._batchSeq;
  }

  async loadState() {
    return clone(this.state);
  }

  async saveState(state) {
    this.state = clone(state);
    return clone(this.state);
  }

  async commitStateWithOutbox(nextState, outboxOps = [], tombstones = []) {
    const prevState = clone(this.state);
    const prevOutbox = new Map(this.outbox);
    const prevTombstones = new Map(this.tombstones);
    try {
      this.state = clone(nextState);
      if (typeof this.debugBeforeOutboxHook === 'function') {
        await this.debugBeforeOutboxHook();
      }
      for (const t of tombstones) {
        this.tombstones.set(t.tombstoneKey, clone(t));
      }
      for (const op of outboxOps) {
        if (!this.outbox.has(op.opId)) {
          this.outbox.set(op.opId, clone(op));
          this._batchSeq = Math.max(this._batchSeq, op.batchSeq || 0);
        }
      }
      return clone(this.state);
    } catch (err) {
      this.state = prevState;
      this.outbox = prevOutbox;
      this.tombstones = prevTombstones;
      throw err;
    }
  }

  async saveBlob(id, blob) {
    this.blobs.set(id, clone(blob));
    return id;
  }

  async getBlob(id) {
    return this.blobs.has(id) ? clone(this.blobs.get(id)) : null;
  }

  async deleteBlob(id) {
    this.blobs.delete(id);
  }

  async listBlobs() {
    return Array.from(this.blobs.entries()).map(([id, blob]) => ({
      id,
      ...clone(blob)
    }));
  }

  async listBlobSummaries() {
    return Array.from(this.blobs.entries()).map(([id, blob]) => ({
      id,
      type: blob.type || 'image/png',
      name: blob.name || id,
      sizeBytes: Number(blob.sizeBytes) || 0,
      createdAt: blob.createdAt || null
    }));
  }

  async enqueueOutboxOp(op) {
    if (!this.outbox.has(op.opId)) {
      this.outbox.set(op.opId, clone(op));
      this._batchSeq = Math.max(this._batchSeq, op.batchSeq || 0);
    }
  }

  async allOutboxOps() {
    return Array.from(this.outbox.values()).map(clone).sort((a, b) => a.batchSeq - b.batchSeq);
  }

  async recoverableOutboxOps() {
    return (await this.allOutboxOps()).filter((o) => o.status !== 'synced');
  }

  async markOutboxOpsInFlight(opIds, attemptAt) {
    for (const id of opIds) {
      const row = this.outbox.get(id);
      if (row && row.status !== 'synced') {
        this.outbox.set(id, { ...row, status: 'in_flight', lastAttemptAt: attemptAt });
      }
    }
  }

  async markOutboxOpsSynced(opIds) {
    for (const id of opIds) {
      const row = this.outbox.get(id);
      if (row) this.outbox.set(id, { ...row, status: 'synced', lastError: null });
    }
  }

  async resetSyncStateForRestore() {
    const syncCursorKeys = ['applied_batch_ids', 'initial_snapshot_path', 'pending_push_batch_id', 'outbox_batch_seq'];
    const snapshot = {
      outbox: Array.from(this.outbox.entries()).map(([k, v]) => [k, clone(v)]),
      conflicts: Array.from(this.conflicts.entries()).map(([k, v]) => [k, clone(v)]),
      appliedOps: Array.from(this.appliedOps.entries()).map(([k, v]) => [k, clone(v)]),
      cursors: syncCursorKeys.map((k) => [k, this.cursors.has(k) ? this.cursors.get(k) : null]),
      batchSeq: this._batchSeq
    };
    this.outbox.clear();
    this.conflicts.clear();
    this.appliedOps.clear();
    for (const k of syncCursorKeys) this.cursors.delete(k);
    this._batchSeq = 0;
    return snapshot;
  }

  async restoreSyncStateSnapshot(snapshot) {
    if (!snapshot) return;
    this.outbox = new Map((snapshot.outbox || []).map(([k, v]) => [k, clone(v)]));
    this.conflicts = new Map((snapshot.conflicts || []).map(([k, v]) => [k, clone(v)]));
    this.appliedOps = new Map((snapshot.appliedOps || []).map(([k, v]) => [k, clone(v)]));
    for (const [k, v] of snapshot.cursors || []) {
      if (v === null || v === undefined) this.cursors.delete(k);
      else this.cursors.set(k, v);
    }
    this._batchSeq = Number(snapshot.batchSeq) || 0;
  }

  async markOutboxOpsFailed(opIds, errorMessage, failedAt) {
    for (const id of opIds) {
      const row = this.outbox.get(id);
      if (row && row.status !== 'synced') {
        this.outbox.set(id, {
          ...row,
          status: 'failed',
          retryCount: (row.retryCount || 0) + 1,
          lastError: errorMessage,
          lastAttemptAt: failedAt
        });
      }
    }
  }

  async getTombstone(entityType, entityId) {
    return clone(this.tombstones.get(`${entityType}:${entityId}`) || null);
  }

  async listTombstones() {
    return Array.from(this.tombstones.values()).map(clone);
  }

  async appliedOpIds() {
    return new Set(this.appliedOps.keys());
  }

  async listConflicts(unresolvedOnly = true) {
    const all = Array.from(this.conflicts.values()).map(clone);
    return unresolvedOnly ? all.filter((c) => !c.resolved) : all;
  }

  async resolveConflict(conflictId) {
    const c = this.conflicts.get(conflictId);
    if (c) this.conflicts.set(conflictId, { ...c, resolved: true });
  }

  async getSyncCursor(key) {
    return this.cursors.has(key) ? this.cursors.get(key) : null;
  }

  async setSyncCursor(key, value) {
    this.cursors.set(key, String(value));
  }

  async loadVaultMeta() {
    const raw = this.cursors.get('vault_meta');
    return raw ? JSON.parse(raw) : null;
  }

  async saveVaultMeta(meta) {
    this.cursors.set('vault_meta', JSON.stringify(meta));
  }

  async saveDeviceVaultKey(record) {
    if (!record?.cryptoKey || record.cryptoKey.extractable !== false) {
      throw new Error('VAULT_SECURITY: Device vault key must be a non-extractable CryptoKey');
    }
    this._deviceVaultKey = {
      cryptoKey: record.cryptoKey,
      keyVersion: Number(record.keyVersion) || 1,
      saltBase64: String(record.saltBase64 || ''),
      savedAt: record.savedAt || new Date().toISOString()
    };
  }

  async loadDeviceVaultKey() {
    if (!this._deviceVaultKey?.cryptoKey || this._deviceVaultKey.cryptoKey.extractable !== false) return null;
    return { ...this._deviceVaultKey };
  }

  async clearDeviceVaultKey() {
    this._deviceVaultKey = null;
  }

  async saveDeviceEnrollmentWrap(record) {
    if (!record?.wrapKey || record.wrapKey.extractable !== false || !record?.wrappedEnvelope) {
      throw new Error('VAULT_SECURITY: Enrollment wrap key must be a non-extractable CryptoKey');
    }
    this._deviceEnrollmentWrap = {
      wrapKey: record.wrapKey,
      wrappedEnvelope: clone(record.wrappedEnvelope),
      keyVersion: Number(record.keyVersion) || 1,
      saltBase64: String(record.saltBase64 || ''),
      savedAt: record.savedAt || new Date().toISOString()
    };
  }

  async loadDeviceEnrollmentWrap() {
    if (!this._deviceEnrollmentWrap?.wrapKey || this._deviceEnrollmentWrap.wrapKey.extractable !== false) return null;
    return { ...this._deviceEnrollmentWrap, wrappedEnvelope: clone(this._deviceEnrollmentWrap.wrappedEnvelope) };
  }

  async clearDeviceEnrollmentWrap() {
    this._deviceEnrollmentWrap = null;
  }

  async listReceiptSyncStates() {
    return Array.from(this.receiptStates.values()).map(clone);
  }

  async upsertReceiptSyncState(record) {
    this.receiptStates.set(record.receiptId, clone(record));
  }

  async deleteReceiptSyncState(receiptId) {
    this.receiptStates.delete(receiptId);
  }

  async markReceiptUploadSynced(receiptId, remotePath) {
    const row = this.receiptStates.get(receiptId);
    if (row) {
      this.receiptStates.set(receiptId, {
        ...row,
        remotePath,
        uploadStatus: 'synced',
        lastError: null,
        updatedAt: new Date().toISOString()
      });
    }
  }

  async markReceiptUploadFailed(receiptId, errorMessage) {
    const row = this.receiptStates.get(receiptId);
    if (row) {
      this.receiptStates.set(receiptId, {
        ...row,
        uploadStatus: 'failed',
        retryCount: (row.retryCount || 0) + 1,
        lastError: errorMessage,
        updatedAt: new Date().toISOString()
      });
    }
  }

  async optInHistoricalReceiptUploads() {
    let count = 0;
    const nowISO = new Date().toISOString();
    for (const [id, rec] of this.receiptStates.entries()) {
      if (rec.origin === 'local_legacy' && !rec.optInUpload) {
        this.receiptStates.set(id, { ...rec, optInUpload: true, uploadStatus: 'pending', updatedAt: nowISO });
        count += 1;
      }
    }
    return count;
  }

  async applyRemoteSyncOp(op) {
    if (this.appliedOps.has(op.opId)) return false;
    if (op.entityType === 'transaction') {
      const outcome = applyRemoteTransactionOp(op, this.state, {
        localDeviceId: this.state.deviceId,
        appliedOpIds: new Set(this.appliedOps.keys()),
        existingTombstone: this.tombstones.get(`transaction:${op.entityId}`) || null
      });
      if (outcome.kind === 'alreadyApplied') return false;
      this.state = clone(outcome.state);
      if (outcome.tombstone && (outcome.kind === 'deletedWithTombstone' || outcome.kind === 'mergedTombstone' || outcome.kind === 'keptTombstoneStaleUpsert')) {
        this.tombstones.set(outcome.tombstone.tombstoneKey, clone(outcome.tombstone));
      }
      if (outcome.kind === 'restoredRemoteEditOverDelete') {
        this.tombstones.delete(`transaction:${op.entityId}`);
      }
      if (outcome.conflict) {
        this.conflicts.set(outcome.conflict.id, clone(outcome.conflict));
      }
      this.appliedOps.set(op.opId, { opId: op.opId, entityId: op.entityId, appliedAt: new Date().toISOString() });
      return true;
    }

    this.state = clone(applyRemoteNonTransactionOp(op, this.state));
    if (op.op === 'delete') {
      const tomb = {
        tombstoneKey: `${op.entityType}:${op.entityId}`,
        entityType: op.entityType,
        entityId: op.entityId,
        baseRevision: op.baseRevision,
        deletedAt: op.hlcTimestamp,
        deletedByDeviceId: op.deviceId,
        retainedUntil: defaultRetainedUntil(op.hlcTimestamp)
      };
      this.tombstones.set(tomb.tombstoneKey, tomb);
    }
    this.appliedOps.set(op.opId, { opId: op.opId, entityId: op.entityId, appliedAt: new Date().toISOString() });
    return true;
  }

  async replaceStateFromSnapshot(snapshotState, tombstones = []) {
    const adopted = clone(snapshotState);
    if (this.state?.deviceId) adopted.deviceId = this.state.deviceId;
    this.state = adopted;
    for (const t of tombstones) {
      this.tombstones.set(t.tombstoneKey, clone(t));
    }
    return clone(adopted);
  }
}

export class IndexedDBStorageProvider extends StorageProvider {
  constructor(dbName = DB_NAME) {
    super();
    this.dbName = dbName;
    this._dbPromise = null;
    this._batchSeq = 0;
    this._seedPromise = null;
    this.debugBeforeOutboxHook = null;
  }

  get id() {
    return 'indexeddb-storage';
  }

  allocateBatchSeqSync() {
    this._batchSeq += 1;
    return this._batchSeq;
  }

  _open() {
    if (this._dbPromise) return this._dbPromise;
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('INDEXEDDB_UNAVAILABLE: indexedDB is not defined'));
    }

    this._dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of ALL_STORES) {
          if (!db.objectStoreNames.contains(s.name)) {
            db.createObjectStore(s.name, { keyPath: s.keyPath });
          }
        }
      };
      req.onsuccess = async () => {
        const db = req.result;
        if (db && typeof db === 'object') {
          db.onversionchange = () => {
            try { db.close?.(); } catch {}
            this._dbPromise = null;
          };
        }
        try {
          await this._ensureCursorAndReceiptMigrationSeed(db);
          resolve(db);
        } catch (err) {
          this._dbPromise = null;
          reject(err);
        }
      };
      req.onerror = () => {
        this._dbPromise = null;
        reject(req.error || new Error('INDEXEDDB_OPEN_FAILED'));
      };
    });

    return this._dbPromise;
  }

  async _ensureCursorAndReceiptMigrationSeed(db) {
    if (this._seedPromise) return this._seedPromise;
    this._seedPromise = (async () => {
      const existingOutbox = await this._getAllWithDb(db, 'sync_outbox');
      let maxSeq = 0;
      for (const o of existingOutbox) maxSeq = Math.max(maxSeq, Number(o.batchSeq) || 0);
      const cursors = await this._getAllWithDb(db, 'sync_cursor');
      const seqCursor = cursors.find((c) => c.key === 'outbox_batch_seq');
      this._batchSeq = Math.max(maxSeq, Number(seqCursor?.value) || 0);

      const seededFlag = cursors.find((c) => c.key === 'receipts_v2_seeded');
      if (!seededFlag) {
        const existingReceipts = await this._getAllWithDb(db, 'receipts');
        const existingStates = await this._getAllWithDb(db, 'sync_receipt_state');
        const knownIds = new Set(existingStates.map((s) => s.receiptId));
        const nowISO = new Date().toISOString();

        const toSeed = [];
        for (const r of existingReceipts) {
          if (knownIds.has(r.id)) continue;
          const sha = await sha256Hex(r.dataUrl || '');
          toSeed.push({
            receiptId: r.id,
            sha256: sha,
            remotePath: null,
            sizeBytes: Number(r.sizeBytes) || 0,
            origin: 'local_legacy',
            optInUpload: false,
            uploadStatus: 'local_only',
            retryCount: 0,
            lastError: null,
            updatedAt: nowISO
          });
        }

        await new Promise((resolve, reject) => {
          const tx = db.transaction(['sync_receipt_state', 'sync_cursor'], 'readwrite');
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_SEED_FAILED'));
          const stStore = tx.objectStore('sync_receipt_state');
          for (const rec of toSeed) stStore.put(rec);
          tx.objectStore('sync_cursor').put({ key: 'receipts_v2_seeded', value: '1' });
        });
      }
    })();
    return this._seedPromise;
  }

  _getAllWithDb(db, storeName) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async _getAll(storeName) {
    const db = await this._open();
    return this._getAllWithDb(db, storeName);
  }

  async loadState() {
    const db = await this._open();
    const [metaRows, transactions, accounts, accountGroups, categories, budgets, settingRows] =
      await Promise.all([
        this._getAllWithDb(db, 'meta'),
        this._getAllWithDb(db, 'transactions'),
        this._getAllWithDb(db, 'accounts'),
        this._getAllWithDb(db, 'accountGroups'),
        this._getAllWithDb(db, 'categories'),
        this._getAllWithDb(db, 'budgets'),
        this._getAllWithDb(db, 'settings')
      ]);

    const meta = metaRows.find((r) => r.id === 'root');
    const settingsRow = settingRows.find((r) => r.id === 'app_settings');
    const personalRow = settingRows.find((r) => r.id === 'personal_info');

    if (!meta) {
      const fresh = createEmptyState();
      await this.saveState(fresh);
      return fresh;
    }

    const base = createEmptyState();
    return {
      ...base,
      schemaVersion: meta.schemaVersion || 1,
      deviceId: meta.deviceId || base.deviceId,
      updatedAt: meta.updatedAt || base.updatedAt,
      transactions,
      accounts,
      accountGroups: accountGroups.sort((a, b) => (a.order || 0) - (b.order || 0)),
      categories: categories.length ? categories : base.categories,
      budgets,
      receipts: [],
      personalInfo: personalRow ? { ...base.personalInfo, ...personalRow.value } : base.personalInfo,
      settings: settingsRow ? { ...base.settings, ...settingsRow.value } : base.settings
    };
  }

  _writeStateToStores(tx, state) {
    const replaceCollection = (storeName, items) => {
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(clone(item));
      }
    };

    tx.objectStore('meta').put({
      id: 'root',
      schemaVersion: state.schemaVersion || 1,
      deviceId: state.deviceId,
      updatedAt: state.updatedAt || new Date().toISOString()
    });
    replaceCollection('transactions', state.transactions || []);
    replaceCollection('accounts', state.accounts || []);
    replaceCollection('accountGroups', state.accountGroups || []);
    replaceCollection('categories', state.categories || []);
    replaceCollection('budgets', state.budgets || []);

    const settingsStore = tx.objectStore('settings');
    settingsStore.put({ id: 'app_settings', value: clone(state.settings || {}) });
    settingsStore.put({ id: 'personal_info', value: clone(state.personalInfo || {}) });
  }

  async saveState(state) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STATE_STORE_NAMES, 'readwrite');
      tx.oncomplete = () => resolve(clone(state));
      tx.onerror = () => reject(tx.error || new Error('INDEXEDDB_SAVE_FAILED'));
      this._writeStateToStores(tx, state);
    });
  }

  async commitStateWithOutbox(nextState, outboxOps = [], tombstones = []) {
    const db = await this._open();
    const prevState = await this.loadState();
    const prevOutbox = new Map((await this._getAllWithDb(db, 'sync_outbox')).map((o) => [o.opId, o]));
    const storeNames = [...STATE_STORE_NAMES, 'sync_outbox', 'sync_tombstones', 'sync_cursor'];

    try {
      const committed = await new Promise((resolve, reject) => {
        const tx = db.transaction(storeNames, 'readwrite');
        let settled = false;
        tx.oncomplete = () => {
          if (!settled) { settled = true; resolve(clone(nextState)); }
        };
        tx.onerror = () => {
          if (!settled) { settled = true; reject(tx.error || new Error('INDEXEDDB_ATOMIC_COMMIT_FAILED')); }
        };
        tx.onabort = () => {
          if (!settled) { settled = true; reject(tx.error || new Error('INDEXEDDB_ATOMIC_COMMIT_ABORTED')); }
        };

        try {
          this._writeStateToStores(tx, nextState);
          if (typeof this.debugBeforeOutboxHook === 'function') {
            this.debugBeforeOutboxHook();
          }
          const tombStore = tx.objectStore('sync_tombstones');
          for (const t of tombstones) {
            tombStore.put(clone(t));
          }
          const outboxStore = tx.objectStore('sync_outbox');
          for (const op of outboxOps) {
            if (!prevOutbox.has(op.opId)) {
              outboxStore.put(clone(op));
              this._batchSeq = Math.max(this._batchSeq, Number(op.batchSeq) || 0);
            }
          }
          tx.objectStore('sync_cursor').put({ key: 'outbox_batch_seq', value: String(this._batchSeq) });
        } catch (syncErr) {
          settled = true;
          if (typeof tx.abort === 'function') {
            try { tx.abort(); } catch { /* noop */ }
          }
          reject(syncErr);
        }
      });
      return committed;
    } catch (err) {
      // Defensive compensation if running against an IDB mock without native tx.abort rollback
      await this.saveState(prevState);
      throw err;
    }
  }

  async saveBlob(id, blob) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('receipts', 'readwrite');
      tx.objectStore('receipts').put({ id, ...clone(blob) });
      tx.oncomplete = () => resolve(id);
      tx.onerror = () => reject(tx.error);
    });
  }

  async getBlob(id) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('receipts', 'readonly');
      const req = tx.objectStore('receipts').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async deleteBlob(id) {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('receipts', 'readwrite');
      tx.objectStore('receipts').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async listBlobs() {
    return this._getAll('receipts');
  }

  async listBlobSummaries() {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('receipts', 'readonly');
      const store = tx.objectStore('receipts');
      if (typeof store.openCursor === 'function') {
        const out = [];
        const req = store.openCursor();
        req.onsuccess = (ev) => {
          const cursor = ev?.target?.result ?? req.result;
          if (!cursor) {
            resolve(out);
            return;
          }
          const r = cursor.value;
          if (r) {
            out.push({
              id: r.id,
              type: r.type || 'image/png',
              name: r.name || r.id,
              sizeBytes: Number(r.sizeBytes) || 0,
              createdAt: r.createdAt || null
            });
          }
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      } else {
        const req = store.getAll();
        req.onsuccess = () =>
          resolve(
            (req.result || []).map((r) => ({
              id: r.id,
              type: r.type || 'image/png',
              name: r.name || r.id,
              sizeBytes: Number(r.sizeBytes) || 0,
              createdAt: r.createdAt || null
            }))
          );
        req.onerror = () => reject(req.error);
      }
    });
  }

  async enqueueOutboxOp(op) {
    const existing = await this.allOutboxOps();
    if (existing.some((o) => o.opId === op.opId)) return;
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_outbox', 'readwrite');
      tx.objectStore('sync_outbox').put(clone(op));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async allOutboxOps() {
    const rows = await this._getAll('sync_outbox');
    return rows.sort((a, b) => (a.batchSeq || 0) - (b.batchSeq || 0));
  }

  async recoverableOutboxOps() {
    const rows = await this.allOutboxOps();
    return rows.filter((r) => r.status !== 'synced');
  }

  async _updateOutboxRows(opIds, mutator) {
    if (!opIds || opIds.length === 0) return;
    const db = await this._open();
    const all = await this._getAllWithDb(db, 'sync_outbox');
    const idSet = new Set(opIds);
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_outbox', 'readwrite');
      const store = tx.objectStore('sync_outbox');
      for (const row of all) {
        if (idSet.has(row.opId)) {
          store.put(mutator(row));
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async markOutboxOpsInFlight(opIds, attemptAt) {
    await this._updateOutboxRows(opIds, (row) => (
      row.status === 'synced' ? row : { ...row, status: 'in_flight', lastAttemptAt: attemptAt }
    ));
  }

  async markOutboxOpsSynced(opIds) {
    await this._updateOutboxRows(opIds, (row) => ({ ...row, status: 'synced', lastError: null }));
  }

  async markOutboxOpsFailed(opIds, errorMessage, failedAt) {
    await this._updateOutboxRows(opIds, (row) => (
      row.status === 'synced'
        ? row
        : { ...row, status: 'failed', retryCount: (row.retryCount || 0) + 1, lastError: errorMessage, lastAttemptAt: failedAt }
    ));
  }

  async getTombstone(entityType, entityId) {
    const all = await this.listTombstones();
    const key = `${entityType}:${entityId}`;
    return all.find((t) => t.tombstoneKey === key) || null;
  }

  async listTombstones() {
    return this._getAll('sync_tombstones');
  }

  async appliedOpIds() {
    const rows = await this._getAll('applied_ops');
    return new Set(rows.map((r) => r.opId));
  }

  async listConflicts(unresolvedOnly = true) {
    const rows = await this._getAll('sync_conflicts');
    return unresolvedOnly ? rows.filter((c) => !c.resolved) : rows;
  }

  async resolveConflict(conflictId) {
    const db = await this._open();
    const all = await this._getAllWithDb(db, 'sync_conflicts');
    const hit = all.find((c) => c.id === conflictId);
    if (!hit) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_conflicts', 'readwrite');
      tx.objectStore('sync_conflicts').put({ ...hit, resolved: true });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getSyncCursor(key) {
    const rows = await this._getAll('sync_cursor');
    const hit = rows.find((r) => r.key === key);
    return hit ? hit.value : null;
  }

  async setSyncCursor(key, value) {
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readwrite');
      tx.objectStore('sync_cursor').put({ key, value: String(value) });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadVaultMeta() {
    const raw = await this.getSyncCursor('vault_meta');
    return raw ? JSON.parse(raw) : null;
  }

  async saveVaultMeta(meta) {
    await this.setSyncCursor('vault_meta', JSON.stringify(meta));
  }

  async saveDeviceVaultKey(record) {
    if (!record?.cryptoKey || record.cryptoKey.extractable !== false) {
      throw new Error('VAULT_SECURITY: Device vault key must be a non-extractable CryptoKey');
    }
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readwrite');
      tx.objectStore('sync_cursor').put({
        key: 'vault_device_key',
        cryptoKey: record.cryptoKey,
        keyVersion: Number(record.keyVersion) || 1,
        saltBase64: String(record.saltBase64 || ''),
        savedAt: record.savedAt || new Date().toISOString()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadDeviceVaultKey() {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readonly');
      const req = tx.objectStore('sync_cursor').get('vault_device_key');
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec?.cryptoKey || rec.cryptoKey.extractable !== false) {
          resolve(null);
          return;
        }
        resolve({
          cryptoKey: rec.cryptoKey,
          keyVersion: Number(rec.keyVersion) || 1,
          saltBase64: String(rec.saltBase64 || ''),
          savedAt: rec.savedAt || null
        });
      };
      req.onerror = () => reject(req.error);
    });
  }

  async clearDeviceVaultKey() {
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readwrite');
      tx.objectStore('sync_cursor').delete('vault_device_key');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async saveDeviceEnrollmentWrap(record) {
    if (!record?.wrapKey || record.wrapKey.extractable !== false || !record?.wrappedEnvelope) {
      throw new Error('VAULT_SECURITY: Enrollment wrap key must be a non-extractable CryptoKey');
    }
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readwrite');
      tx.objectStore('sync_cursor').put({
        key: 'vault_enrollment_wrap',
        wrapKey: record.wrapKey,
        wrappedEnvelope: clone(record.wrappedEnvelope),
        keyVersion: Number(record.keyVersion) || 1,
        saltBase64: String(record.saltBase64 || ''),
        savedAt: record.savedAt || new Date().toISOString()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async loadDeviceEnrollmentWrap() {
    const db = await this._open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readonly');
      const req = tx.objectStore('sync_cursor').get('vault_enrollment_wrap');
      req.onsuccess = () => {
        const rec = req.result;
        if (!rec?.wrapKey || rec.wrapKey.extractable !== false || !rec?.wrappedEnvelope) {
          resolve(null);
          return;
        }
        resolve({
          wrapKey: rec.wrapKey,
          wrappedEnvelope: clone(rec.wrappedEnvelope),
          keyVersion: Number(rec.keyVersion) || 1,
          saltBase64: String(rec.saltBase64 || ''),
          savedAt: rec.savedAt || null
        });
      };
      req.onerror = () => reject(req.error);
    });
  }

  async clearDeviceEnrollmentWrap() {
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_cursor', 'readwrite');
      tx.objectStore('sync_cursor').delete('vault_enrollment_wrap');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async listReceiptSyncStates() {
    return this._getAll('sync_receipt_state');
  }

  async upsertReceiptSyncState(record) {
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_receipt_state', 'readwrite');
      tx.objectStore('sync_receipt_state').put(clone(record));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async deleteReceiptSyncState(receiptId) {
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_receipt_state', 'readwrite');
      tx.objectStore('sync_receipt_state').delete(receiptId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async markReceiptUploadSynced(receiptId, remotePath) {
    const all = await this.listReceiptSyncStates();
    const hit = all.find((r) => r.receiptId === receiptId);
    if (!hit) return;
    await this.upsertReceiptSyncState({ ...hit, remotePath, uploadStatus: 'synced', lastError: null, updatedAt: new Date().toISOString() });
  }

  async markReceiptUploadFailed(receiptId, errorMessage) {
    const all = await this.listReceiptSyncStates();
    const hit = all.find((r) => r.receiptId === receiptId);
    if (!hit) return;
    await this.upsertReceiptSyncState({ ...hit, uploadStatus: 'failed', retryCount: (hit.retryCount || 0) + 1, lastError: errorMessage, updatedAt: new Date().toISOString() });
  }

  async optInHistoricalReceiptUploads() {
    const db = await this._open();
    const all = await this._getAllWithDb(db, 'sync_receipt_state');
    const nowISO = new Date().toISOString();
    let count = 0;
    await new Promise((resolve, reject) => {
      const tx = db.transaction('sync_receipt_state', 'readwrite');
      const store = tx.objectStore('sync_receipt_state');
      for (const rec of all) {
        if (rec.origin === 'local_legacy' && !rec.optInUpload) {
          store.put({ ...rec, optInUpload: true, uploadStatus: 'pending', updatedAt: nowISO });
          count += 1;
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return count;
  }

  async applyRemoteSyncOp(op) {
    const applied = await this.appliedOpIds();
    if (applied.has(op.opId)) return false;

    const state = await this.loadState();
    const db = await this._open();

    if (op.entityType === 'transaction') {
      const existingTombstone = await this.getTombstone('transaction', op.entityId);
      const outcome = applyRemoteTransactionOp(op, state, {
        localDeviceId: state.deviceId,
        appliedOpIds: applied,
        existingTombstone
      });
      if (outcome.kind === 'alreadyApplied') return false;

      const storeNames = [...STATE_STORE_NAMES, 'sync_tombstones', 'sync_conflicts', 'applied_ops'];
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeNames, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        this._writeStateToStores(tx, outcome.state);
        if (outcome.tombstone && (outcome.kind === 'deletedWithTombstone' || outcome.kind === 'mergedTombstone' || outcome.kind === 'keptTombstoneStaleUpsert')) {
          tx.objectStore('sync_tombstones').put(clone(outcome.tombstone));
        }
        if (outcome.kind === 'restoredRemoteEditOverDelete') {
          tx.objectStore('sync_tombstones').delete(`transaction:${op.entityId}`);
        }
        if (outcome.conflict) {
          tx.objectStore('sync_conflicts').put(clone(outcome.conflict));
        }
        tx.objectStore('applied_ops').put({
          opId: op.opId,
          sourceDeviceId: op.deviceId,
          entityType: op.entityType,
          entityId: op.entityId,
          appliedAt: new Date().toISOString()
        });
      });
      return true;
    }

    const nextState = applyRemoteNonTransactionOp(op, state);
    const storeNames = [...STATE_STORE_NAMES, 'sync_tombstones', 'applied_ops'];
    await new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      this._writeStateToStores(tx, nextState);
      if (op.op === 'delete') {
        tx.objectStore('sync_tombstones').put({
          tombstoneKey: `${op.entityType}:${op.entityId}`,
          entityType: op.entityType,
          entityId: op.entityId,
          baseRevision: op.baseRevision,
          deletedAt: op.hlcTimestamp,
          deletedByDeviceId: op.deviceId,
          retainedUntil: defaultRetainedUntil(op.hlcTimestamp)
        });
      }
      tx.objectStore('applied_ops').put({
        opId: op.opId,
        sourceDeviceId: op.deviceId,
        entityType: op.entityType,
        entityId: op.entityId,
        appliedAt: new Date().toISOString()
      });
    });
    return true;
  }

  async replaceStateFromSnapshot(snapshotState, tombstones = []) {
    const db = await this._open();
    const local = await this.loadState();
    const adopted = clone(snapshotState);
    if (local?.deviceId) adopted.deviceId = local.deviceId;
    const storeNames = [...STATE_STORE_NAMES, 'sync_tombstones'];
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.oncomplete = () => resolve(clone(adopted));
      tx.onerror = () => reject(tx.error);
      this._writeStateToStores(tx, adopted);
      const tombStore = tx.objectStore('sync_tombstones');
      for (const t of tombstones) tombStore.put(clone(t));
    });
  }

  async resetSyncStateForRestore() {
    const db = await this._open();
    const syncCursorKeys = ['applied_batch_ids', 'initial_snapshot_path', 'pending_push_batch_id', 'outbox_batch_seq'];
    const [outbox, conflicts, appliedOps, allCursors] = await Promise.all([
      this._getAllWithDb(db, 'sync_outbox'),
      this._getAllWithDb(db, 'sync_conflicts'),
      this._getAllWithDb(db, 'applied_ops'),
      this._getAllWithDb(db, 'sync_cursor')
    ]);
    const cursorMap = new Map(allCursors.map((c) => [c.key, c.value]));
    const snapshot = {
      outbox: outbox.map((o) => [o.opId, clone(o)]),
      conflicts: conflicts.map((c) => [c.id, clone(c)]),
      appliedOps: appliedOps.map((a) => [a.opId, clone(a)]),
      cursors: syncCursorKeys.map((k) => [k, cursorMap.has(k) ? cursorMap.get(k) : null])
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['sync_outbox', 'sync_conflicts', 'applied_ops', 'sync_cursor'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.objectStore('sync_outbox').clear();
      tx.objectStore('sync_conflicts').clear();
      tx.objectStore('applied_ops').clear();
      const curStore = tx.objectStore('sync_cursor');
      for (const k of syncCursorKeys) curStore.delete(k);
    });
    return snapshot;
  }

  async restoreSyncStateSnapshot(snapshot) {
    if (!snapshot) return;
    const db = await this._open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['sync_outbox', 'sync_conflicts', 'applied_ops', 'sync_cursor'], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      const outStore = tx.objectStore('sync_outbox');
      const cflStore = tx.objectStore('sync_conflicts');
      const appStore = tx.objectStore('applied_ops');
      const curStore = tx.objectStore('sync_cursor');
      outStore.clear();
      cflStore.clear();
      appStore.clear();
      for (const [, v] of snapshot.outbox || []) outStore.put(clone(v));
      for (const [, v] of snapshot.conflicts || []) cflStore.put(clone(v));
      for (const [, v] of snapshot.appliedOps || []) appStore.put(clone(v));
      for (const [k, v] of snapshot.cursors || []) {
        if (v === null || v === undefined) curStore.delete(k);
        else curStore.put({ key: k, value: String(v) });
      }
    });
  }
}

/**
 * Non-destructive migration helper from legacy localStorage key `spendlimit_pwa_state_v1`.
 * Only runs if requested or when new IndexedDB state is empty and legacy data has real user records.
 */
export async function migrateLegacyLocalStorage(storage, ls = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!ls) return { migrated: false, reason: 'NO_LOCALSTORAGE' };
  const raw = ls.getItem('spendlimit_pwa_state_v1');
  if (!raw) return { migrated: false, reason: 'NO_LEGACY_DATA' };

  const current = await storage.loadState();
  if (current.transactions.length > 0 || current.accounts.length > 0 || current.budgets.length > 0) {
    return { migrated: false, reason: 'CURRENT_STATE_NON_EMPTY' };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { migrated: false, reason: 'LEGACY_PARSE_ERROR' };
  }

  const prevSnapshot = clone(current);
  try {
    const next = createEmptyState();
    const legacyTxs = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    const legacyAccs = Array.isArray(parsed.accounts) ? parsed.accounts : [];

    if (legacyAccs.length > 0) {
      next.accountGroups.push({ id: 'grp_legacy', name: 'Akun Migrasi', order: 0 });
      for (const acc of legacyAccs) {
        next.accounts.push({
          id: acc.id || `acc_${Math.random().toString(36).slice(2, 8)}`,
          groupId: 'grp_legacy',
          name: String(acc.name || 'Akun'),
          excluded: false,
          createdAt: new Date().toISOString()
        });
      }
    }

    for (const tx of legacyTxs) {
      if (!tx || !tx.amount || !tx.date) continue;
      next.transactions.push({
        id: tx.id || `tx_${Math.random().toString(36).slice(2, 8)}`,
        type: tx.type === 'income' ? 'income' : tx.type === 'transfer' ? 'transfer' : 'spending',
        amount: Number(tx.amount),
        date: String(tx.date).slice(0, 10),
        time: String(tx.time || '12:00'),
        note: String(tx.note || tx.name || ''),
        categoryId: tx.type === 'income' ? 'cat_sys_lainnya' : 'cat_sys_others',
        accountId: tx.accountId || '',
        toAccountId: tx.toAccountId || null,
        receiptIds: [],
        recurring: false,
        createdAt: tx.createdAt || new Date().toISOString()
      });
    }

    await storage.saveState(next);
    return { migrated: true, count: next.transactions.length };
  } catch (err) {
    await storage.saveState(prevSnapshot);
    return { migrated: false, reason: 'MIGRATION_ROLLED_BACK', error: err.message };
  }
}
