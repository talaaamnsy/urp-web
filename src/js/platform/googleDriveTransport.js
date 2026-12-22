// M13: Google Drive REST v3 browser transport strictly scoped to `spaces=appDataFolder`.
// Wire-compatible with macOS `GoogleDriveAppDataTransport.swift`: uploads ONLY `VaultMetaPayload` and `EncryptedEnvelope`.

export const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
export const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';
export const VAULT_META_PATH = 'urp-vault-meta.json';

function makeTransportError(code, message, statusCode = null) {
  const err = new Error(message);
  err.code = code;
  if (statusCode !== null) err.statusCode = statusCode;
  return err;
}

function escapeDriveQueryValue(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function effectiveETag(resource) {
  if (resource?.version !== undefined && resource?.version !== null && String(resource.version).length > 0) {
    return `v${resource.version}`;
  }
  if (resource?.md5Checksum) {
    return String(resource.md5Checksum);
  }
  return String(resource?.modifiedTime || resource?.id || '');
}

function assertEncryptedEnvelopePayload(envelope, path) {
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    typeof envelope.ciphertextBase64 !== 'string' ||
    typeof envelope.nonceBase64 !== 'string' ||
    typeof envelope.tagBase64 !== 'string'
  ) {
    throw makeTransportError('E2EE_REQUIRED', `SYNC_SECURITY_BLOCK: Payload ke ${path} wajib berbentuk EncryptedEnvelope AES-256-GCM`);
  }
  if ('transactions' in envelope || 'accounts' in envelope || 'passphrase' in envelope || 'dek' in envelope) {
    throw makeTransportError('E2EE_REQUIRED', `SYNC_SECURITY_BLOCK: Data plaintext dilarang dikirim ke Google Drive (${path})`);
  }
}

function assertSafeVaultMetaPayload(meta) {
  const wrapped = meta?.wrappedDEK;
  if (
    !meta ||
    typeof meta !== 'object' ||
    meta.format !== 'urp-e2ee-v1' ||
    !meta.kdf ||
    !wrapped ||
    typeof wrapped !== 'object' ||
    typeof wrapped.ciphertextBase64 !== 'string' ||
    typeof wrapped.nonceBase64 !== 'string' ||
    typeof wrapped.tagBase64 !== 'string' ||
    typeof meta.keyCheckTagBase64 !== 'string'
  ) {
    throw makeTransportError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: urp-vault-meta.json tidak valid');
  }
  if ('passphrase' in meta || 'dek' in meta || 'rawKey' in meta || 'kek' in meta) {
    throw makeTransportError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: Raw key atau passphrase dilarang ada di urp-vault-meta.json');
  }
}

export class GoogleDriveBrowserTransport {
  constructor({ authManager, fetchImpl = null } = {}) {
    if (!authManager) {
      throw new Error('SYNC_TRANSPORT: authManager wajib disediakan untuk GoogleDriveBrowserTransport');
    }
    this.authManager = authManager;
    this.fetchImpl = fetchImpl || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
    this.providerId = 'google-drive-appdata';
    this.isNetworkEnabled = true;
  }

  async _authorizedFetch(url, options = {}) {
    if (globalThis.navigator && globalThis.navigator.onLine === false) {
      throw makeTransportError(
        'NETWORK_OFFLINE',
        'SYNC_OFFLINE: Perangkat sedang offline. Mutasi lokal tersimpan aman di antrean IndexedDB.'
      );
    }
    if (!this.fetchImpl) {
      throw makeTransportError('FETCH_UNAVAILABLE', 'SYNC_TRANSPORT: Fetch API tidak tersedia');
    }
    const token = await this.authManager.getValidAccessToken();
    const headers = {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    };
    try {
      return await this.fetchImpl(url, { ...options, headers });
    } catch (err) {
      if (globalThis.navigator?.onLine === false || err?.name === 'TypeError') {
        throw makeTransportError(
          'NETWORK_OFFLINE',
          'SYNC_OFFLINE: Koneksi internet terputus. Perubahan tetap tersimpan lokal dan siap disinkronkan ulang saat online.'
        );
      }
      throw err;
    }
  }

  async _validateResponse(res, path, { ifMatchETag = null } = {}) {
    if (res.status >= 200 && res.status < 300) return;
    if (res.status === 401) {
      const msg = await res.text().catch(() => 'Unauthorized');
      this.authManager.markUnauthorized(`Sesi Google Drive ditolak/dicabut (401). Silakan konfirmasi izin Drive.`);
      throw makeTransportError('UNAUTHORIZED', `DRIVE_UNAUTHORIZED: ${msg}`, 401);
    }
    if (res.status === 403) {
      const bodyText = await res.text().catch(() => 'Forbidden');
      if (/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient_scope|authError/i.test(bodyText)) {
        this.authManager.markUnauthorized(`Izin Google Drive AppData dicabut atau tidak mencukupi (403).`);
        throw makeTransportError('INSUFFICIENT_SCOPE', `DRIVE_FORBIDDEN_SCOPE: ${bodyText}`, 403);
      }
      throw makeTransportError('DRIVE_HTTP_ERROR', `DRIVE_HTTP_403: ${path}: ${bodyText}`, 403);
    }
    if (res.status === 412 || res.status === 409) {
      const actualETag = typeof res.headers?.get === 'function' ? res.headers.get('ETag') : null;
      throw makeTransportError(
        'ETAG_MISMATCH',
        `SYNC_CAS_CONFLICT: ETag mismatch at ${path} (expected ${ifMatchETag}, actual ${actualETag})`,
        res.status
      );
    }
    const bodyText = await res.text().catch(() => `HTTP ${res.status}`);
    throw makeTransportError('DRIVE_HTTP_ERROR', `DRIVE_HTTP_${res.status}: ${path}: ${bodyText}`, res.status);
  }

  async _findFile(path) {
    const q = `name = '${escapeDriveQueryValue(path)}' and 'appDataFolder' in parents and trashed = false`;
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      fields: 'files(id,name,modifiedTime,size,version,md5Checksum)',
      q,
      pageSize: '1'
    });
    const res = await this._authorizedFetch(`${DRIVE_FILES_ENDPOINT}?${params.toString()}`, { method: 'GET' });
    await this._validateResponse(res, path);
    const data = await res.json();
    return Array.isArray(data?.files) && data.files.length > 0 ? data.files[0] : null;
  }

  async _downloadJSON(path) {
    const file = await this._findFile(path);
    if (!file) return null;
    const params = new URLSearchParams({ alt: 'media' });
    const res = await this._authorizedFetch(`${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}?${params.toString()}`, {
      method: 'GET'
    });
    await this._validateResponse(res, path);
    let decoded;
    try {
      decoded = await res.json();
    } catch (err) {
      throw makeTransportError('CORRUPT_REMOTE_PAYLOAD', `SYNC_CORRUPT_PAYLOAD: Gagal decode ${path}: ${err.message}`);
    }
    return { value: decoded, etag: effectiveETag(file) };
  }

  async _upsertJSON(path, dataObj, ifMatchETag = null) {
    const existing = await this._findFile(path);
    if (ifMatchETag !== null && ifMatchETag !== undefined) {
      if (!existing) {
        throw makeTransportError(
          'ETAG_MISMATCH',
          `SYNC_CAS_CONFLICT: ETag mismatch at ${path} (expected ${ifMatchETag}, actual null)`,
          412
        );
      }
      const currentETag = effectiveETag(existing);
      if (currentETag && currentETag !== ifMatchETag) {
        throw makeTransportError(
          'ETAG_MISMATCH',
          `SYNC_CAS_CONFLICT: ETag mismatch at ${path} (expected ${ifMatchETag}, actual ${currentETag})`,
          412
        );
      }
    }

    const isUpdate = Boolean(existing);
    const baseUrl = isUpdate
      ? `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(existing.id)}`
      : DRIVE_UPLOAD_ENDPOINT;
    const params = new URLSearchParams({
      uploadType: 'multipart',
      fields: 'id,name,modifiedTime,size,version,md5Checksum'
    });

    const boundary = `urp-drive-${(globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`)}`;
    const metadataJson = JSON.stringify(
      isUpdate ? { name: path } : { name: path, parents: ['appDataFolder'] }
    );
    const payloadJson = JSON.stringify(dataObj);

    const body = [
      `--${boundary}\r\n`,
      'Content-Type: application/json; charset=UTF-8\r\n\r\n',
      metadataJson,
      `\r\n--${boundary}\r\n`,
      'Content-Type: application/json\r\n\r\n',
      payloadJson,
      `\r\n--${boundary}--\r\n`
    ].join('');

    const headers = {
      'Content-Type': `multipart/related; boundary=${boundary}`
    };
    // Google Drive REST v3 uses metadata version CAS (verified above) and rejects unquoted synthetic tokens in If-Match
    if (ifMatchETag !== null && ifMatchETag !== undefined && /^W\/"|^"/.test(String(ifMatchETag))) {
      headers['If-Match'] = String(ifMatchETag);
    }

    const res = await this._authorizedFetch(`${baseUrl}?${params.toString()}`, {
      method: isUpdate ? 'PATCH' : 'POST',
      headers,
      body
    });
    await this._validateResponse(res, path, { ifMatchETag });

    const saved = await res.json();
    return {
      path: saved.name || path,
      etag: effectiveETag(saved),
      updatedAt: saved.modifiedTime || new Date().toISOString(),
      sizeBytes: Number(saved.size || payloadJson.length) || payloadJson.length
    };
  }

  async fetchVaultMeta() {
    const result = await this._downloadJSON(VAULT_META_PATH);
    if (!result) return null;
    assertSafeVaultMetaPayload(result.value);
    return { meta: result.value, etag: result.etag };
  }

  async putVaultMeta(meta, ifMatchETag = null) {
    assertSafeVaultMetaPayload(meta);
    return this._upsertJSON(VAULT_META_PATH, meta, ifMatchETag);
  }

  async putArchiveVaultMeta(path, meta) {
    if (!String(path || '').startsWith('archive/vault-meta-')) {
      throw makeTransportError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: Archive vault meta path must start with archive/vault-meta-');
    }
    assertSafeVaultMetaPayload(meta);
    return this._upsertJSON(path, meta, null);
  }

  async fetchEncryptedBlob(path) {
    const result = await this._downloadJSON(path);
    if (!result) return null;
    assertEncryptedEnvelopePayload(result.value, path);
    return { envelope: result.value, etag: result.etag };
  }

  async putEncryptedBlob(envelope, path, ifMatchETag = null) {
    assertEncryptedEnvelopePayload(envelope, path);
    return this._upsertJSON(path, envelope, ifMatchETag);
  }

  async listEncryptedPaths(prefix = '') {
    let q = "'appDataFolder' in parents and trashed = false";
    if (prefix) {
      q += ` and name contains '${escapeDriveQueryValue(prefix)}'`;
    }
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      fields: 'files(id,name,modifiedTime,size,version,md5Checksum)',
      q,
      pageSize: '1000'
    });
    const res = await this._authorizedFetch(`${DRIVE_FILES_ENDPOINT}?${params.toString()}`, { method: 'GET' });
    await this._validateResponse(res, prefix || 'appDataFolder');
    const data = await res.json();
    const files = Array.isArray(data?.files) ? data.files : [];
    return files
      .filter((f) => !prefix || String(f.name || '').startsWith(prefix))
      .map((file) => ({
        path: file.name,
        etag: effectiveETag(file),
        updatedAt: file.modifiedTime || new Date().toISOString(),
        sizeBytes: Number(file.size || '0') || 0
      }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  async putPairingFile(path, payload) {
    if (!String(path || '').startsWith('pairing/')) {
      throw makeTransportError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: Pairing files must be scoped under pairing/');
    }
    if (
      !payload ||
      typeof payload !== 'object' ||
      'transactions' in payload ||
      'dek' in payload ||
      'passphrase' in payload ||
      'd' in (payload.publicJwk || {})
    ) {
      throw makeTransportError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: Unsafe pairing payload rejected');
    }
    return this._upsertJSON(path, payload, null);
  }

  async fetchPairingFile(path) {
    if (!String(path || '').startsWith('pairing/')) {
      throw makeTransportError('E2EE_REQUIRED', 'SYNC_SECURITY_BLOCK: Invalid pairing path');
    }
    const res = await this._downloadJSON(path);
    return res ? res.value : null;
  }

  async deletePairingFile(path) {
    if (!String(path || '').startsWith('pairing/')) return;
    const file = await this._findFile(path);
    if (!file?.id) return;
    const res = await this._authorizedFetch(`${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(file.id)}`, { method: 'DELETE' });
    if (res.status !== 404) {
      await this._validateResponse(res, path);
    }
  }
}
