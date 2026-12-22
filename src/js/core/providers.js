// Future Extension Point Contracts & Storage Abstraction for uRP
// IMPORTANT: BackupProvider, SyncProvider, and CalendarProvider are interfaces/contracts ONLY.
// Google Drive, OAuth, and Calendar integrations are intentionally DEFERRED and must NOT
// perform network calls, OAuth flows, or permission prompts in this phase.

export class StorageProvider {
  get id() {
    return 'abstract-storage';
  }
  async loadState() {
    throw new Error('NOT_IMPLEMENTED: loadState()');
  }
  async saveState(_state) {
    throw new Error('NOT_IMPLEMENTED: saveState()');
  }
  async saveBlob(_id, _blob) {
    throw new Error('NOT_IMPLEMENTED: saveBlob()');
  }
  async getBlob(_id) {
    throw new Error('NOT_IMPLEMENTED: getBlob()');
  }
  async deleteBlob(_id) {
    throw new Error('NOT_IMPLEMENTED: deleteBlob()');
  }
}

export class BackupProvider {
  get id() {
    return 'abstract-backup';
  }
  async exportBackup(_state) {
    throw new Error('NOT_IMPLEMENTED: exportBackup()');
  }
  async importBackup(_payload) {
    throw new Error('NOT_IMPLEMENTED: importBackup()');
  }
}

export class SyncProvider {
  get id() {
    return 'abstract-sync';
  }
  async getStatus() {
    throw new Error('NOT_IMPLEMENTED: getStatus()');
  }
  async sync(_localState) {
    throw new Error('NOT_IMPLEMENTED: sync()');
  }
  async resolveConflict(_localState, _remoteState) {
    throw new Error('NOT_IMPLEMENTED: resolveConflict()');
  }
}

export class CalendarProvider {
  get id() {
    return 'abstract-calendar';
  }
  async getPermissionStatus() {
    throw new Error('NOT_IMPLEMENTED: getPermissionStatus()');
  }
  async listEvents(_range) {
    throw new Error('NOT_IMPLEMENTED: listEvents()');
  }
}

export class NoopBackupProvider extends BackupProvider {
  get id() {
    return 'deferred-backup';
  }
  async exportBackup() {
    throw new Error('DEFERRED: External backup provider is not enabled yet.');
  }
  async importBackup() {
    throw new Error('DEFERRED: External backup provider is not enabled yet.');
  }
}

export class NoopSyncProvider extends SyncProvider {
  get id() {
    return 'deferred-sync';
  }
  async getStatus() {
    return { enabled: false, status: 'deferred' };
  }
  async sync() {
    throw new Error('DEFERRED: Cross-device sync provider is not enabled yet.');
  }
  async resolveConflict() {
    throw new Error('DEFERRED: Conflict resolution is not enabled yet.');
  }
}

export class NoopCalendarProvider extends CalendarProvider {
  get id() {
    return 'deferred-calendar';
  }
  async getPermissionStatus() {
    return { granted: false, status: 'deferred' };
  }
  async listEvents() {
    throw new Error('DEFERRED: External calendar integration is not enabled yet.');
  }
}

// Future Hybrid Backup & Sync Extension Contracts (DO NOT implement network/OAuth now)
export class DeviceIdentity {
  constructor({ deviceId, platform = 'web', label = '' }) {
    this.deviceId = deviceId;
    this.platform = platform;
    this.label = label;
  }
}

export class ConflictResolver {
  resolve(_localRecord, _remoteRecord) {
    throw new Error('DEFERRED: Conflict resolution strategy requires active SyncProvider.');
  }
}

export function createIncrementalSyncDelta({ deviceId, sinceCursor = null, changes = [] }) {
  return {
    schemaVersion: 1,
    deviceId,
    sinceCursor,
    generatedAt: new Date().toISOString(),
    changes // Array<{ store, op: 'upsert'|'delete', id, updatedAt, payload? }>
  };
}

export function createCalendarEventContract({ id, title, startISO, endISO, source = 'deferred' }) {
  return { id, title, startISO, endISO, source };
}

