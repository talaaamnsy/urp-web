// Versioned backup export & transactional import with rollback for uRP (plaintext JSON + encrypted .urp.enc)
import {
  DEFAULT_PBKDF2_ITERATIONS,
  base64ToBytes,
  bytesToBase64,
  decryptJSON,
  deriveKEKBytes,
  encryptJSON,
  randomBytes,
  sha256Hex
} from './syncCrypto.js';

export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APP_ID = 'uRP';
export const ENCRYPTED_BACKUP_FORMAT = 'urp-backup-enc-v1';
const ENCRYPTED_BACKUP_AAD = 'urp-backup-enc|v1';

export async function exportBackupPayload(storage) {
  const state = await storage.loadState();
  const receipts = typeof storage.listBlobs === 'function' ? await storage.listBlobs() : [];
  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    deviceId: state.deviceId || 'unknown-device',
    state,
    receipts
  };
}

function validateBackupObject(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('INVALID_BACKUP: Payload is not an object');
  }
  if (parsed.app !== BACKUP_APP_ID) {
    throw new Error(`INVALID_BACKUP: Expected app "${BACKUP_APP_ID}"`);
  }
  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(`INVALID_BACKUP: Unsupported schemaVersion ${parsed.schemaVersion}`);
  }
  const s = parsed.state;
  if (
    !s ||
    !Array.isArray(s.transactions) ||
    !Array.isArray(s.accounts) ||
    !Array.isArray(s.categories) ||
    !Array.isArray(s.budgets)
  ) {
    throw new Error('INVALID_BACKUP: Missing core state collections');
  }
}

export async function importBackupWithRollback(storage, rawText) {
  let parsed;
  try {
    parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  } catch {
    throw new Error('INVALID_BACKUP: Malformed JSON');
  }

  validateBackupObject(parsed);

  const previousState = await storage.loadState();
  const previousBlobs = typeof storage.listBlobs === 'function' ? await storage.listBlobs() : [];

  try {
    // Clear previous blobs if any before restoring
    for (const prev of previousBlobs) {
      await storage.deleteBlob(prev.id);
    }

    const incomingReceipts = Array.isArray(parsed.receipts) ? parsed.receipts : [];
    for (const rcpt of incomingReceipts) {
      if (!rcpt || !rcpt.id) {
        throw new Error('INVALID_BACKUP: Receipt entry missing id');
      }
      await storage.saveBlob(rcpt.id, {
        type: rcpt.type || 'image/png',
        dataUrl: rcpt.dataUrl || '',
        sizeBytes: Number(rcpt.sizeBytes) || 0,
        name: rcpt.name || `${rcpt.id}.png`,
        createdAt: rcpt.createdAt || new Date().toISOString()
      });
    }

    const saved = await storage.saveState(parsed.state);
    return saved;
  } catch (err) {
    // Roll back blobs and state cleanly
    const currentBlobs = typeof storage.listBlobs === 'function' ? await storage.listBlobs() : [];
    for (const b of currentBlobs) {
      await storage.deleteBlob(b.id);
    }
    for (const prev of previousBlobs) {
      const { id, ...rest } = prev;
      await storage.saveBlob(id, rest);
    }
    await storage.saveState(previousState);
    if (String(err.message || '').startsWith('INVALID_BACKUP')) throw err;
    throw new Error(`INVALID_BACKUP: Restore failed and was rolled back (${err.message})`);
  }
}

export async function exportEncryptedBackup(
  storage,
  passphrase,
  { includeReceipts = true, maxTotalReceiptBytes = 5 * 1024 * 1024 } = {}
) {
  if (typeof passphrase !== 'string' || passphrase.length < 6) {
    throw new Error('INVALID_BACKUP: Passphrase cadangan terenkripsi minimal 6 karakter');
  }
  const basePayload = await exportBackupPayload(storage);
  let receipts = [];
  let omittedReceiptCount = 0;
  if (includeReceipts && Array.isArray(basePayload.receipts)) {
    let accBytes = 0;
    for (const r of basePayload.receipts) {
      const sz = Number(r.sizeBytes) || (typeof r.dataUrl === 'string' ? r.dataUrl.length : 0);
      if (accBytes + sz <= maxTotalReceiptBytes) {
        receipts.push(r);
        accBytes += sz;
      } else {
        omittedReceiptCount += 1;
      }
    }
  }
  const plainPayload = { ...basePayload, receipts, omittedReceiptCount };
  const payloadSha256 = await sha256Hex(JSON.stringify(plainPayload));

  const salt = randomBytes(16);
  const keyBytes = await deriveKEKBytes(passphrase, salt, DEFAULT_PBKDF2_ITERATIONS);
  const envelope = await encryptJSON(plainPayload, keyBytes, ENCRYPTED_BACKUP_AAD);

  return JSON.stringify(
    {
      app: BACKUP_APP_ID,
      format: ENCRYPTED_BACKUP_FORMAT,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: plainPayload.exportedAt,
      kdf: {
        algo: 'PBKDF2-HMAC-SHA256',
        iterations: DEFAULT_PBKDF2_ITERATIONS,
        saltBase64: bytesToBase64(salt),
        keyLengthBytes: 32
      },
      payloadSha256,
      envelope
    },
    null,
    2
  );
}

async function decryptAndVerifyBackup(rawText, passphrase) {
  let wrapper;
  try {
    wrapper = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  } catch {
    throw new Error('INVALID_BACKUP: File .urp.enc rusak atau bukan JSON valid');
  }
  if (!wrapper || wrapper.app !== BACKUP_APP_ID || wrapper.format !== ENCRYPTED_BACKUP_FORMAT) {
    throw new Error('INVALID_BACKUP: Format cadangan terenkripsi tidak dikenali');
  }
  if (wrapper.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new Error(`INVALID_BACKUP: Versi skema ${wrapper.schemaVersion} tidak kompatibel`);
  }
  if (!wrapper.kdf?.saltBase64 || !wrapper.envelope) {
    throw new Error('INVALID_BACKUP: Metadata enkripsi .urp.enc tidak lengkap');
  }
  let plainPayload;
  try {
    const salt = base64ToBytes(wrapper.kdf.saltBase64);
    const keyBytes = await deriveKEKBytes(passphrase, salt, wrapper.kdf.iterations);
    plainPayload = await decryptJSON(wrapper.envelope, keyBytes, ENCRYPTED_BACKUP_AAD);
  } catch {
    throw new Error('INVALID_BACKUP: Passphrase salah atau file .urp.enc telah dimodifikasi');
  }
  const actualHash = await sha256Hex(JSON.stringify(plainPayload));
  if (wrapper.payloadSha256 && actualHash !== wrapper.payloadSha256) {
    throw new Error('INVALID_BACKUP: Integritas SHA-256 cadangan gagal diverifikasi');
  }
  validateBackupObject(plainPayload);
  return plainPayload;
}

export async function inspectEncryptedBackup(rawText, passphrase) {
  const plain = await decryptAndVerifyBackup(rawText, passphrase);
  return {
    compatible: true,
    app: plain.app,
    schemaVersion: plain.schemaVersion,
    exportedAt: plain.exportedAt,
    deviceId: plain.deviceId,
    transactionCount: plain.state.transactions.length,
    accountCount: plain.state.accounts.length,
    categoryCount: plain.state.categories.length,
    budgetCount: plain.state.budgets.length,
    receiptCount: Array.isArray(plain.receipts) ? plain.receipts.length : 0,
    omittedReceiptCount: Number(plain.omittedReceiptCount) || 0
  };
}

export async function restoreEncryptedBackupWithRollback(storage, rawText, passphrase, { confirmed = false } = {}) {
  if (!confirmed) {
    throw new Error('CONFIRM_RESTORE_REQUIRED: Pratinjau dan konfirmasi pengguna wajib sebelum menimpa data lokal');
  }
  const plain = await decryptAndVerifyBackup(rawText, passphrase);
  let prevSyncSnapshot = null;
  if (typeof storage.resetSyncStateForRestore === 'function') {
    prevSyncSnapshot = await storage.resetSyncStateForRestore();
  }
  try {
    return await importBackupWithRollback(storage, plain);
  } catch (err) {
    if (prevSyncSnapshot && typeof storage.restoreSyncStateSnapshot === 'function') {
      await storage.restoreSyncStateSnapshot(prevSyncSnapshot);
    }
    throw err;
  }
}
