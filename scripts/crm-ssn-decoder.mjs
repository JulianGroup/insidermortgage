#!/usr/bin/env node
/**
 * Insider Mortgage — Local Offline AES-256-GCM SSN Vault CLI
 *
 * Compatible with the exact same `insider-ssn-vault-*.key.json` format used by
 * `/admin/contacts/` in the browser. Keep your key file strictly on Rakesh &
 * David's local machines (backed up in your password manager).
 *
 * Commands:
 *   node scripts/crm-ssn-decoder.mjs generate <output.key.json>
 *   node scripts/crm-ssn-decoder.mjs decode <vault.key.json> <ivBase64> <ctBase64>
 *   node scripts/crm-ssn-decoder.mjs encode <vault.key.json> <ssn>
 */

import fs from 'node:fs';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { webcrypto } from 'node:crypto';

const subtle = webcrypto.subtle;
const PBKDF2_ITERATIONS = 600_000;

function toB64(bytes) {
  return Buffer.from(bytes).toString('base64');
}
function fromB64(b64) {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

async function promptPassphrase(promptText) {
  const rl = readline.createInterface({ input, output });
  try {
    return (await rl.question(promptText)).trim();
  } finally {
    rl.close();
  }
}

async function deriveKek(passphrase, salt, iterations) {
  const mat = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    mat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function generateKeyFile(outPath) {
  const pass1 = await promptPassphrase('Enter master passphrase (min 10 chars): ');
  if (pass1.length < 10) throw new Error('Passphrase must be at least 10 characters.');
  const pass2 = await promptPassphrase('Confirm master passphrase: ');
  if (pass1 !== pass2) throw new Error('Passphrases do not match.');

  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const encKeyBytes = webcrypto.getRandomValues(new Uint8Array(32));
  const hmacKeyBytes = webcrypto.getRandomValues(new Uint8Array(32));
  const keyId = `imc-v1-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;

  const kek = await deriveKek(pass1, salt, PBKDF2_ITERATIONS);
  const payload = JSON.stringify({
    encKeyB64: toB64(encKeyBytes),
    hmacKeyB64: toB64(hmacKeyBytes),
  });
  const ctBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv },
    kek,
    new TextEncoder().encode(payload)
  );

  const keyFile = {
    app: 'insider-mortgage-ssn-vault',
    version: 1,
    keyId,
    createdAt: new Date().toISOString(),
    kdf: {
      alg: 'PBKDF2',
      hash: 'SHA-256',
      iterations: PBKDF2_ITERATIONS,
      salt: toB64(salt),
    },
    cipher: {
      alg: 'AES-256-GCM',
      iv: toB64(iv),
      ct: toB64(new Uint8Array(ctBuf)),
    },
  };

  fs.writeFileSync(outPath, JSON.stringify(keyFile, null, 2), 'utf8');
  console.log(`\nSaved AES-256-GCM vault key file (${keyId}) to:\n  ${outPath}`);
  console.log('Keep this file strictly local (share securely with David & back up in your password manager).');
}

async function unlockKeyFile(keyPath) {
  const keyFile = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
  if (keyFile.app !== 'insider-mortgage-ssn-vault') {
    throw new Error('Not a valid Insider Mortgage SSN Vault key file.');
  }
  const pass = await promptPassphrase(`Passphrase for key "${keyFile.keyId}": `);
  const kek = await deriveKek(
    pass,
    fromB64(keyFile.kdf.salt),
    keyFile.kdf.iterations || PBKDF2_ITERATIONS
  );
  const plain = await subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(keyFile.cipher.iv) },
    kek,
    fromB64(keyFile.cipher.ct)
  );
  const parsed = JSON.parse(new TextDecoder().decode(plain));
  const encKey = await subtle.importKey(
    'raw',
    fromB64(parsed.encKeyB64),
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  const hmacKey = await subtle.importKey(
    'raw',
    fromB64(parsed.hmacKeyB64),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return { keyId: keyFile.keyId, encKey, hmacKey };
}

async function main() {
  const [cmd, arg1, arg2, arg3] = process.argv.slice(2);
  if (cmd === 'generate' && arg1) {
    await generateKeyFile(arg1);
    return;
  }
  if (cmd === 'decode' && arg1 && arg2 && arg3) {
    const vault = await unlockKeyFile(arg1);
    const plain = await subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(arg2) },
      vault.encKey,
      fromB64(arg3)
    );
    const digits = new TextDecoder().decode(plain);
    console.log(`Decoded SSN: ${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`);
    return;
  }
  if (cmd === 'encode' && arg1 && arg2) {
    const digits = arg2.replace(/\D/g, '');
    if (digits.length !== 9) throw new Error('SSN must have 9 digits.');
    const vault = await unlockKeyFile(arg1);
    const iv = webcrypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle.encrypt(
      { name: 'AES-GCM', iv },
      vault.encKey,
      new TextEncoder().encode(digits)
    );
    const sig = await subtle.sign('HMAC', vault.hmacKey, new TextEncoder().encode(digits));
    console.log(
      JSON.stringify(
        {
          keyId: vault.keyId,
          alg: 'AES-256-GCM',
          iv: toB64(iv),
          ct: toB64(new Uint8Array(ct)),
          hmac: Buffer.from(sig).toString('hex'),
        },
        null,
        2
      )
    );
    return;
  }
  console.log('Usage:');
  console.log('  node scripts/crm-ssn-decoder.mjs generate <output.key.json>');
  console.log('  node scripts/crm-ssn-decoder.mjs decode <vault.key.json> <ivBase64> <ctBase64>');
  console.log('  node scripts/crm-ssn-decoder.mjs encode <vault.key.json> <ssn>');
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
