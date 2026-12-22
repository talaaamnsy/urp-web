// WebCrypto E2EE primitives wire-compatible with macOS URPCore SyncCryptoEngine (`urp-e2ee-v1`)

export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
const KEY_LENGTH_BYTES = 32;
const SALT_LENGTH_BYTES = 16;
const GCM_NONCE_BYTES = 12;
const GCM_TAG_BYTES = 16;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const VAULT_DEK_AAD = encoder.encode('urp-vault-dek|v1');
const KEY_CHECK_MSG = encoder.encode('urp-key-check-v1');

function getSubtle() {
  const g = globalThis.crypto;
  if (!g || !g.subtle) {
    throw new Error('CRYPTO_ERROR: WebCrypto SubtleCrypto is unavailable');
  }
  return g;
}

export function bytesToBase64(bytes) {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function encodePayloadBase64(obj) {
  const json = JSON.stringify(obj);
  return bytesToBase64(encoder.encode(json));
}

export function decodePayloadBase64(b64) {
  if (!b64) return null;
  const bytes = base64ToBytes(b64);
  return JSON.parse(decoder.decode(bytes));
}

export function randomBytes(count) {
  const c = getSubtle();
  const out = new Uint8Array(count);
  c.getRandomValues(out);
  return out;
}

export async function sha256Hex(input) {
  const c = getSubtle();
  const bytes = typeof input === 'string' ? encoder.encode(input) : input;
  const digest = new Uint8Array(await c.subtle.digest('SHA-256', bytes));
  return Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveKEKBytes(passphrase, salt, iterations = DEFAULT_PBKDF2_ITERATIONS) {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('CRYPTO_ERROR: Passphrase must not be empty');
  }
  if (!Number.isFinite(iterations) || iterations < DEFAULT_PBKDF2_ITERATIONS || !salt || salt.length < 16) {
    throw new Error('CRYPTO_ERROR: Invalid KDF parameters');
  }

  const c = getSubtle();
  const passBytes = encoder.encode(passphrase);
  const baseKey = await c.subtle.importKey('raw', passBytes, 'PBKDF2', false, ['deriveBits']);
  const bits = await c.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    baseKey,
    KEY_LENGTH_BYTES * 8
  );
  return new Uint8Array(bits);
}

async function computeKeyCheckTag(kekBytes) {
  const c = getSubtle();
  const hmacKey = await c.subtle.importKey('raw', kekBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await c.subtle.sign('HMAC', hmacKey, KEY_CHECK_MSG);
  return new Uint8Array(sig);
}

async function verifyKeyCheckTag(kekBytes, expectedTagBytes) {
  const c = getSubtle();
  const hmacKey = await c.subtle.importKey('raw', kekBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return c.subtle.verify('HMAC', hmacKey, expectedTagBytes, KEY_CHECK_MSG);
}

export function isNonExtractableCryptoKey(key) {
  return Boolean(
    key &&
    typeof key === 'object' &&
    key.type === 'secret' &&
    key.extractable === false &&
    key.algorithm?.name === 'AES-GCM' &&
    Array.isArray(key.usages) &&
    key.usages.includes('encrypt') &&
    key.usages.includes('decrypt')
  );
}

export async function importNonExtractableAESKey(rawKeyBytes) {
  const c = getSubtle();
  if (!(rawKeyBytes instanceof Uint8Array) || rawKeyBytes.length !== KEY_LENGTH_BYTES) {
    throw new Error('CRYPTO_ERROR: Invalid raw AES-256 key bytes');
  }
  return c.subtle.importKey('raw', rawKeyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

function isCryptoKeyLike(key) {
  return Boolean(key && typeof key === 'object' && key.type === 'secret' && key.algorithm && Array.isArray(key.usages));
}

export async function encryptBytes(plaintextBytes, keyOrBytes, aad = new Uint8Array(0)) {
  const c = getSubtle();
  const nonce = randomBytes(GCM_NONCE_BYTES);
  const aesKey = isCryptoKeyLike(keyOrBytes)
    ? keyOrBytes
    : await c.subtle.importKey('raw', keyOrBytes, 'AES-GCM', false, ['encrypt']);
  const params = { name: 'AES-GCM', iv: nonce, tagLength: GCM_TAG_BYTES * 8 };
  if (aad && aad.length > 0) params.additionalData = aad;

  const combined = new Uint8Array(await c.subtle.encrypt(params, aesKey, plaintextBytes));
  const splitIdx = combined.length - GCM_TAG_BYTES;
  const ciphertext = combined.subarray(0, splitIdx);
  const tag = combined.subarray(splitIdx);

  return {
    nonceBase64: bytesToBase64(nonce),
    ciphertextBase64: bytesToBase64(ciphertext),
    tagBase64: bytesToBase64(tag)
  };
}

export async function decryptBytes(envelope, keyOrBytes, aad = new Uint8Array(0)) {
  if (!envelope || !envelope.nonceBase64 || !envelope.ciphertextBase64 || !envelope.tagBase64) {
    throw new Error('CRYPTO_ERROR: Invalid encrypted envelope format');
  }
  const c = getSubtle();
  const nonce = base64ToBytes(envelope.nonceBase64);
  const cipher = base64ToBytes(envelope.ciphertextBase64);
  const tag = base64ToBytes(envelope.tagBase64);
  if (nonce.length !== GCM_NONCE_BYTES || tag.length !== GCM_TAG_BYTES) {
    throw new Error('CRYPTO_ERROR: Invalid encrypted envelope format');
  }

  const combined = new Uint8Array(cipher.length + tag.length);
  combined.set(cipher, 0);
  combined.set(tag, cipher.length);

  const aesKey = isCryptoKeyLike(keyOrBytes)
    ? keyOrBytes
    : await c.subtle.importKey('raw', keyOrBytes, 'AES-GCM', false, ['decrypt']);
  const params = { name: 'AES-GCM', iv: nonce, tagLength: GCM_TAG_BYTES * 8 };
  if (aad && aad.length > 0) params.additionalData = aad;

  try {
    const plain = await c.subtle.decrypt(params, aesKey, combined);
    return new Uint8Array(plain);
  } catch {
    throw new Error('CRYPTO_ERROR: AES-256-GCM authentication failed (tampered or wrong key)');
  }
}

export async function encryptJSON(value, rawKeyBytes, aadPath = '') {
  const raw = encoder.encode(JSON.stringify(value));
  const aad = aadPath ? encoder.encode(aadPath) : new Uint8Array(0);
  return encryptBytes(raw, rawKeyBytes, aad);
}

export async function decryptJSON(envelope, rawKeyBytes, aadPath = '') {
  const aad = aadPath ? encoder.encode(aadPath) : new Uint8Array(0);
  const plain = await decryptBytes(envelope, rawKeyBytes, aad);
  return JSON.parse(decoder.decode(plain));
}

export async function wrapDEK(dekBytes, passphrase, keyVersion = 1) {
  const salt = randomBytes(SALT_LENGTH_BYTES);
  const kekBytes = await deriveKEKBytes(passphrase, salt, DEFAULT_PBKDF2_ITERATIONS);
  const wrappedDEK = await encryptBytes(dekBytes, kekBytes, VAULT_DEK_AAD);
  const checkTag = await computeKeyCheckTag(kekBytes);

  return {
    format: 'urp-e2ee-v1',
    keyVersion: Math.max(1, Number(keyVersion) || 1),
    kdf: {
      algo: 'PBKDF2-HMAC-SHA256',
      iterations: DEFAULT_PBKDF2_ITERATIONS,
      saltBase64: bytesToBase64(salt),
      keyLengthBytes: KEY_LENGTH_BYTES
    },
    wrappedDEK,
    keyCheckTagBase64: bytesToBase64(checkTag)
  };
}

export async function createVault(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('CRYPTO_ERROR: Passphrase must not be empty');
  }
  const dek = randomBytes(KEY_LENGTH_BYTES);
  const meta = await wrapDEK(dek, passphrase);
  return { meta, dek };
}

export async function unlockVault(passphrase, meta) {
  if (
    !meta ||
    meta.format !== 'urp-e2ee-v1' ||
    !meta.kdf ||
    meta.kdf.algo !== 'PBKDF2-HMAC-SHA256' ||
    meta.kdf.keyLengthBytes !== KEY_LENGTH_BYTES
  ) {
    throw new Error('CRYPTO_ERROR: Invalid KDF parameters');
  }

  const salt = base64ToBytes(meta.kdf.saltBase64);
  const expectedTag = base64ToBytes(meta.keyCheckTagBase64);
  const kekBytes = await deriveKEKBytes(passphrase, salt, meta.kdf.iterations);

  const valid = await verifyKeyCheckTag(kekBytes, expectedTag);
  if (!valid) {
    throw new Error('CRYPTO_ERROR: Wrong sync passphrase or corrupted vault metadata');
  }

  try {
    const dekBytes = await decryptBytes(meta.wrappedDEK, kekBytes, VAULT_DEK_AAD);
    if (dekBytes.length !== KEY_LENGTH_BYTES) {
      throw new Error('INVALID_LEN');
    }
    return dekBytes;
  } catch {
    throw new Error('CRYPTO_ERROR: Wrong sync passphrase or corrupted vault metadata');
  }
}

export async function rotatePassphrase(oldPassphrase, newPassphrase, meta) {
  const dek = await unlockVault(oldPassphrase, meta);
  const nextVersion = Math.max(1, Number(meta?.keyVersion) || 1) + 1;
  const rotated = await wrapDEK(dek, newPassphrase, nextVersion);
  if (meta?.recoverySlot) {
    rotated.recoverySlot = meta.recoverySlot;
  }
  return rotated;
}

// 32-char Crockford-style unambiguous Base32 alphabet (excludes 0, 1, I, O)
const BASE32_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BASE32_LOOKUP = Object.fromEntries(BASE32_ALPHABET.split('').map((c, idx) => [c, idx]));
const RECOVERY_KEY_BASE32_LEN = 52; // ceil(256 bits / 5 bits per char) = 52 chars (4 trailing pad bits = 0)
const RECOVERY_DEK_AAD = encoder.encode('urp-vault-recovery-dek|v1');

export function encodeBase32Bytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    throw new Error('CRYPTO_ERROR: Invalid byte array for Base32 encoding');
  }
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32Bytes(rawStr, expectedByteLength = KEY_LENGTH_BYTES) {
  const clean = String(rawStr || '').trim().toUpperCase().replace(/^URP-/, '').replace(/[-\s]+/g, '');
  const expectedChars = Math.ceil((expectedByteLength * 8) / 5);
  if (clean.length !== expectedChars) {
    throw new Error('CRYPTO_ERROR: Invalid recovery key length');
  }
  let bits = 0;
  let value = 0;
  const out = new Uint8Array(expectedByteLength);
  let outIdx = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const idx = BASE32_LOOKUP[ch];
    if (idx === undefined) {
      throw new Error(`CRYPTO_ERROR: Invalid Base32 character "${ch}" in recovery key`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      if (outIdx >= expectedByteLength) {
        throw new Error('CRYPTO_ERROR: Recovery key overflow');
      }
      out[outIdx++] = (value >>> (bits - 8)) & 0xff;
      bits -= 8;
    }
  }
  // Verify remaining padding bits (4 bits for 256-bit key) are strictly zero
  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
    throw new Error('CRYPTO_ERROR: Tampered recovery key padding bits');
  }
  if (outIdx !== expectedByteLength) {
    throw new Error('CRYPTO_ERROR: Incomplete recovery key bytes');
  }
  return out;
}

export function generateRecoveryKey() {
  const bytes = randomBytes(KEY_LENGTH_BYTES); // full 256 bits
  const chars = encodeBase32Bytes(bytes); // exactly 52 Base32 chars
  const groups = chars.match(/.{1,4}/g) || [];
  return `URP-${groups.join('-')}`;
}

export function normalizeRecoveryKey(rawKey) {
  const trimmed = String(rawKey || '').trim().toUpperCase();
  if (!trimmed.startsWith('URP-')) {
    throw new Error('CRYPTO_ERROR: Invalid recovery key prefix');
  }
  const bytes = decodeBase32Bytes(trimmed, KEY_LENGTH_BYTES);
  const canonical = encodeBase32Bytes(bytes);
  if (canonical.length !== RECOVERY_KEY_BASE32_LEN) {
    throw new Error('CRYPTO_ERROR: Invalid recovery key length');
  }
  return `URP-${canonical.match(/.{1,4}/g).join('-')}`;
}

export async function createVaultWithRecovery(passphrase, existingRecoveryKey = null) {
  if (typeof passphrase !== 'string' || passphrase.length === 0) {
    throw new Error('CRYPTO_ERROR: Passphrase must not be empty');
  }
  const dek = randomBytes(KEY_LENGTH_BYTES);
  const recoveryKey = existingRecoveryKey ? normalizeRecoveryKey(existingRecoveryKey) : generateRecoveryKey();
  const baseMeta = await wrapDEK(dek, passphrase, 1);

  const recSalt = randomBytes(SALT_LENGTH_BYTES);
  const recKek = await deriveKEKBytes(recoveryKey, recSalt, DEFAULT_PBKDF2_ITERATIONS);
  const recWrapped = await encryptBytes(dek, recKek, RECOVERY_DEK_AAD);
  const recCheckTag = await computeKeyCheckTag(recKek);

  const meta = {
    ...baseMeta,
    recoverySlot: {
      kdf: {
        algo: 'PBKDF2-HMAC-SHA256',
        iterations: DEFAULT_PBKDF2_ITERATIONS,
        saltBase64: bytesToBase64(recSalt),
        keyLengthBytes: KEY_LENGTH_BYTES
      },
      wrappedDEK: recWrapped,
      keyCheckTagBase64: bytesToBase64(recCheckTag)
    }
  };
  return { meta, dek, recoveryKey };
}

export async function unlockVaultWithRecoveryKey(recoveryKey, meta) {
  const normalized = normalizeRecoveryKey(recoveryKey);
  const slot = meta?.recoverySlot;
  if (
    !meta ||
    meta.format !== 'urp-e2ee-v1' ||
    !slot ||
    !slot.kdf ||
    slot.kdf.algo !== 'PBKDF2-HMAC-SHA256' ||
    slot.kdf.keyLengthBytes !== KEY_LENGTH_BYTES
  ) {
    throw new Error('CRYPTO_ERROR: Recovery slot is unavailable or corrupted');
  }
  const salt = base64ToBytes(slot.kdf.saltBase64);
  const expectedTag = base64ToBytes(slot.keyCheckTagBase64);
  const kekBytes = await deriveKEKBytes(normalized, salt, slot.kdf.iterations);
  const valid = await verifyKeyCheckTag(kekBytes, expectedTag);
  if (!valid) {
    throw new Error('CRYPTO_ERROR: Wrong recovery key or corrupted vault metadata');
  }
  try {
    const dekBytes = await decryptBytes(slot.wrappedDEK, kekBytes, RECOVERY_DEK_AAD);
    if (dekBytes.length !== KEY_LENGTH_BYTES) throw new Error('INVALID_LEN');
    return dekBytes;
  } catch {
    throw new Error('CRYPTO_ERROR: Wrong recovery key or corrupted vault metadata');
  }
}

export async function recoverAndResetPassphrase(recoveryKey, newPassphrase, meta) {
  if (typeof newPassphrase !== 'string' || newPassphrase.length === 0) {
    throw new Error('CRYPTO_ERROR: New passphrase must not be empty');
  }
  const dek = await unlockVaultWithRecoveryKey(recoveryKey, meta);
  const nextVersion = Math.max(1, Number(meta?.keyVersion) || 1) + 1;
  const nextMeta = await wrapDEK(dek, newPassphrase, nextVersion);
  nextMeta.recoverySlot = meta.recoverySlot;
  return { meta: nextMeta, dek };
}

// MARK: - Zero-Friction Provisioning & Ephemeral ECDH P-256 + 6-Digit Pairing

const LOCAL_WRAP_AAD = encoder.encode('urp-local-wrap-dek|v1');

export async function createAutoProvisionedVault() {
  const dek = randomBytes(KEY_LENGTH_BYTES);
  // Random 256-bit internal secret used solely in RAM to produce wire-compatible urp-e2ee-v1 metadata
  const internalSecret = bytesToBase64(randomBytes(KEY_LENGTH_BYTES));
  const baseMeta = await wrapDEK(dek, internalSecret, 1);
  const meta = {
    ...baseMeta,
    provisioningMode: 'auto-device-pairing'
  };
  return { meta, dek };
}

export async function generateNonExtractableWrapKey() {
  const c = getSubtle();
  return c.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function wrapDEKForLocalDevice(dekBytes, wrapKey) {
  if (!isNonExtractableCryptoKey(wrapKey)) {
    throw new Error('CRYPTO_ERROR: Local wrap key must be a non-extractable AES-GCM CryptoKey');
  }
  return encryptBytes(dekBytes, wrapKey, LOCAL_WRAP_AAD);
}

export async function unwrapDEKForLocalDevice(wrappedEnvelope, wrapKey) {
  if (!isNonExtractableCryptoKey(wrapKey)) {
    throw new Error('CRYPTO_ERROR: Local wrap key must be a non-extractable AES-GCM CryptoKey');
  }
  const dekBytes = await decryptBytes(wrappedEnvelope, wrapKey, LOCAL_WRAP_AAD);
  if (dekBytes.length !== KEY_LENGTH_BYTES) {
    throw new Error('CRYPTO_ERROR: Invalid unwrapped local key length');
  }
  return dekBytes;
}

export function generatePairingCode6() {
  const buf = randomBytes(4);
  const num = ((buf[0] << 24) | (buf[1] << 16) | (buf[2] << 8) | buf[3]) >>> 0;
  return String(num % 1_000_000).padStart(6, '0');
}

export function normalizePairingCode6(raw) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (digits.length !== 6) {
    throw new Error('PAIRING_INVALID_CODE: Kode verifikasi harus 6 digit angka');
  }
  return digits;
}

export async function generateEphemeralPairingKeyPair() {
  const c = getSubtle();
  const keyPair = await c.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const publicJwk = await c.subtle.exportKey('jwk', keyPair.publicKey);
  return {
    privateKey: keyPair.privateKey,
    publicJwk: {
      kty: publicJwk.kty,
      crv: publicJwk.crv,
      x: publicJwk.x,
      y: publicJwk.y
    }
  };
}

export async function derivePairingAESKey(ownPrivateKey, peerPublicJwk, saltBase64, requestId, code6) {
  const c = getSubtle();
  const cleanCode = normalizePairingCode6(code6);
  const salt = base64ToBytes(saltBase64);
  if (salt.length < 16) {
    throw new Error('PAIRING_ERROR: Invalid pairing salt');
  }
  const peerPub = await c.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: peerPublicJwk.x, y: peerPublicJwk.y, ext: true },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const sharedBits = await c.subtle.deriveBits(
    { name: 'ECDH', public: peerPub },
    ownPrivateKey,
    256
  );
  const hkdfKey = await c.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  const info = encoder.encode(`urp-pair-v1|${String(requestId || '')}|${cleanCode}`);
  return c.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptDEKForPairing(dekBytes, pairingAesKey, requestId) {
  const aad = encoder.encode(`urp-pair-dek|${String(requestId || '')}`);
  return encryptBytes(dekBytes, pairingAesKey, aad);
}

export async function decryptDEKFromPairing(envelope, pairingAesKey, requestId) {
  const aad = encoder.encode(`urp-pair-dek|${String(requestId || '')}`);
  const dekBytes = await decryptBytes(envelope, pairingAesKey, aad);
  if (dekBytes.length !== KEY_LENGTH_BYTES) {
    throw new Error('PAIRING_ERROR: Invalid decrypted key length');
  }
  return dekBytes;
}
