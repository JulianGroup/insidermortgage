/**
 * Zero-Knowledge Client-Side SSN Vault Cryptography (AES-256-GCM + HMAC-SHA256).
 *
 * Uses the standard Web Crypto API (`globalThis.crypto.subtle`), which runs
 * identically in modern browsers and Node.js 20+ with zero third-party crypto
 * dependencies.
 *
 * Security model:
 * - A local key file (`insider-ssn-vault.key.json`) holds two random 256-bit
 *   keys (`encKey` for AES-256-GCM encryption, `hmacKey` for deterministic
 *   one-way matching), wrapped by a Key Encryption Key (KEK) derived from the
 *   owner's passphrase via PBKDF2-HMAC-SHA256 (600,000 iterations).
 * - The key file and passphrase NEVER leave Rakesh & David's local machines.
 * - Firestore only ever receives `{ keyId, alg, iv, ct, hmac }` ciphertext.
 */

export const VAULT_FILE_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;
export const VAULT_AUTO_LOCK_MS = 15 * 60 * 1000; // 15 minutes idle auto-lock

export interface VaultKeyFile {
  app: 'insider-mortgage-ssn-vault';
  version: number;
  keyId: string;
  createdAt: string;
  kdf: {
    alg: 'PBKDF2';
    hash: 'SHA-256';
    iterations: number;
    salt: string; // base64 (16 bytes)
  };
  cipher: {
    alg: 'AES-256-GCM';
    iv: string; // base64 (12 bytes)
    ct: string; // base64 ciphertext + 16-byte GCM tag
  };
}

export interface EncryptedSsnBlob {
  keyId: string;
  alg: 'AES-256-GCM';
  iv: string; // base64 (12 bytes)
  ct: string; // base64 ciphertext + tag
  hmac: string; // hex HMAC-SHA256 of 9-digit SSN
}

export interface UnlockedVault {
  keyId: string;
  encKey: CryptoKey;
  hmacKey: CryptoKey;
  unlockedAt: number;
}

function getCrypto(): Crypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto API is not available in this environment (HTTPS required).');
  }
  return c;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/**
 * Strip non-digits and validate that an SSN has exactly 9 digits and is not an
 * obvious placeholder (000..., 999..., all identical digits, 123456789).
 */
export function normalizeSsnDigits(raw: string | number | null | undefined): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length !== 9) return '';
  return digits;
}

export function isPlaceholderSsn(digits: string): boolean {
  if (digits.length !== 9) return true;
  if (/^(\d)\1{8}$/.test(digits)) return true;
  if (digits === '123456789' || digits === '987654321') return true;
  if (digits.startsWith('000') || digits.startsWith('999')) return true;
  return false;
}

export function formatSsn(digits: string): string {
  const d = normalizeSsnDigits(digits);
  if (!d) return '';
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

export function maskSsn(digits: string): string {
  const d = normalizeSsnDigits(digits);
  if (!d) return '•••-••-••••';
  return `XXX-XX-${d.slice(5)}`;
}

async function deriveKek(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getCrypto().subtle;
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function importMasterKeys(
  encKeyBytes: Uint8Array,
  hmacKeyBytes: Uint8Array,
  keyId: string
): Promise<UnlockedVault> {
  const subtle = getCrypto().subtle;
  const encKey = await subtle.importKey(
    'raw',
    toArrayBuffer(encKeyBytes),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  const hmacKey = await subtle.importKey(
    'raw',
    toArrayBuffer(hmacKeyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return {
    keyId,
    encKey,
    hmacKey,
    unlockedAt: Date.now(),
  };
}

/**
 * Create a brand-new passphrase-protected local vault key file.
 */
export async function createVaultKeyFile(
  passphrase: string,
  keyId?: string
): Promise<{ keyFile: VaultKeyFile; unlocked: UnlockedVault }> {
  if (!passphrase || passphrase.length < 10) {
    throw new Error('Passphrase must be at least 10 characters long.');
  }
  const cryptoApi = getCrypto();
  const subtle = cryptoApi.subtle;

  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const encKeyBytes = cryptoApi.getRandomValues(new Uint8Array(32));
  const hmacKeyBytes = cryptoApi.getRandomValues(new Uint8Array(32));

  const resolvedKeyId =
    keyId || `imc-v1-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  const kek = await deriveKek(passphrase, salt, PBKDF2_ITERATIONS);
  const payload = JSON.stringify({
    encKeyB64: bytesToBase64(encKeyBytes),
    hmacKeyB64: bytesToBase64(hmacKeyBytes),
  });

  const encryptedBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    kek,
    new TextEncoder().encode(payload)
  );

  const keyFile: VaultKeyFile = {
    app: 'insider-mortgage-ssn-vault',
    version: VAULT_FILE_VERSION,
    keyId: resolvedKeyId,
    createdAt: new Date().toISOString(),
    kdf: {
      alg: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: bytesToBase64(salt),
    },
    cipher: {
      alg: 'AES-256-GCM',
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(encryptedBuf)),
    },
  };

  const unlocked = await importMasterKeys(encKeyBytes, hmacKeyBytes, resolvedKeyId);
  // Zero sensitive byte arrays in memory
  encKeyBytes.fill(0);
  hmacKeyBytes.fill(0);

  return { keyFile, unlocked };
}

/**
 * Validate and unlock a local vault key file using the owner's passphrase.
 */
export async function unlockVaultKeyFile(
  keyFile: VaultKeyFile,
  passphrase: string
): Promise<UnlockedVault> {
  if (
    !keyFile ||
    keyFile.app !== 'insider-mortgage-ssn-vault' ||
    !keyFile.kdf?.salt ||
    !keyFile.cipher?.iv ||
    !keyFile.cipher?.ct
  ) {
    throw new Error('Invalid SSN Vault key file format.');
  }
  const subtle = getCrypto().subtle;
  const salt = base64ToBytes(keyFile.kdf.salt);
  const iv = base64ToBytes(keyFile.cipher.iv);
  const ct = base64ToBytes(keyFile.cipher.ct);
  const iterations = Number(keyFile.kdf.iterations) || PBKDF2_ITERATIONS;

  const kek = await deriveKek(passphrase, salt, iterations);

  let plainBytes: ArrayBuffer;
  try {
    plainBytes = await subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      kek,
      toArrayBuffer(ct)
    );
  } catch {
    throw new Error('Incorrect passphrase or corrupted key file.');
  }

  const parsed = JSON.parse(new TextDecoder().decode(plainBytes));
  const encKeyBytes = base64ToBytes(parsed.encKeyB64);
  const hmacKeyBytes = base64ToBytes(parsed.hmacKeyB64);
  if (encKeyBytes.length !== 32 || hmacKeyBytes.length !== 32) {
    throw new Error('Corrupted key material inside vault file.');
  }

  const unlocked = await importMasterKeys(encKeyBytes, hmacKeyBytes, keyFile.keyId);
  encKeyBytes.fill(0);
  hmacKeyBytes.fill(0);
  return unlocked;
}

/**
 * Compute deterministic one-way HMAC-SHA256 of a 9-digit SSN for dedup/matching.
 */
export async function computeSsnHmac(rawSsn: string, vault: UnlockedVault): Promise<string> {
  const digits = normalizeSsnDigits(rawSsn);
  if (!digits) {
    throw new Error('SSN must contain 9 digits.');
  }
  const sig = await getCrypto().subtle.sign(
    'HMAC',
    vault.hmacKey,
    new TextEncoder().encode(digits)
  );
  return bytesToHex(new Uint8Array(sig));
}

/**
 * Encrypt a 9-digit SSN with AES-256-GCM (fresh random 12-byte IV) + HMAC-SHA256.
 */
export async function encryptSsn(rawSsn: string, vault: UnlockedVault): Promise<EncryptedSsnBlob> {
  const digits = normalizeSsnDigits(rawSsn);
  if (!digits) {
    throw new Error('SSN must contain 9 digits.');
  }
  const cryptoApi = getCrypto();
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const ctBuf = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    vault.encKey,
    new TextEncoder().encode(digits)
  );
  const hmac = await computeSsnHmac(digits, vault);
  return {
    keyId: vault.keyId,
    alg: 'AES-256-GCM',
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ctBuf)),
    hmac,
  };
}

/**
 * Decrypt an EncryptedSsnBlob back into its 9 digits using the unlocked local vault.
 */
export async function decryptSsn(blob: EncryptedSsnBlob, vault: UnlockedVault): Promise<string> {
  if (!blob?.iv || !blob?.ct) {
    throw new Error('No encrypted SSN stored for this person.');
  }
  if (blob.keyId && vault.keyId && blob.keyId !== vault.keyId) {
    throw new Error(
      `This SSN was encrypted with key "${blob.keyId}", but you unlocked "${vault.keyId}".`
    );
  }
  const iv = base64ToBytes(blob.iv);
  const ct = base64ToBytes(blob.ct);
  try {
    const plainBuf = await getCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      vault.encKey,
      toArrayBuffer(ct)
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error('Unable to decrypt SSN — wrong vault key or corrupted ciphertext.');
  }
}
