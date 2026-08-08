'use client';

/**
 * Client-side encryption for key sync.
 *
 * Everything here runs in the browser and the passphrase never leaves it. Two
 * independent values are derived from that passphrase:
 *
 *   - an AES-GCM key, used locally to encrypt and decrypt the payload
 *   - a `verifier`, sent to the server purely to prove ownership on write
 *
 * They are derived with different `info` strings, so holding the verifier
 * gives no path back to the encryption key: the server can authorise a write
 * without ever being able to read what it stores. That is the whole point —
 * a dump of this table is unreadable to whoever runs the database.
 *
 * PBKDF2 with a high iteration count is used because it is the strongest
 * option `crypto.subtle` offers everywhere without pulling in a dependency.
 */

const ITERATIONS = 310_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(passphrase: string, salt: Uint8Array, info: string, bits: number) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
    'deriveBits',
  ]);
  // The `info` string is folded into the salt, so the two derivations below
  // are independent even though they share a passphrase.
  const scoped = new Uint8Array([...salt, ...enc.encode(info)]);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: scoped as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    bits,
  );
}

async function aesKey(passphrase: string, salt: Uint8Array) {
  const bits = await derive(passphrase, salt, 'promptarena-aes', 256);
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Proves the passphrase on write. Never used to decrypt anything. */
export async function deriveVerifier(passphrase: string, salt: Uint8Array): Promise<string> {
  return toB64(await derive(passphrase, salt, 'promptarena-verifier', 256));
}

/** Deterministic per-account, so a device that only knows the passphrase can still unlock. */
export function saltFor(email: string): Uint8Array {
  const bytes = enc.encode(`promptarena|${email.trim().toLowerCase()}`);
  const salt = new Uint8Array(16);
  bytes.forEach((b, i) => {
    salt[i % 16] ^= b + i;
  });
  return salt;
}

export interface SealedVault {
  ciphertext: string;
  iv: string;
  salt: string;
  verifier: string;
}

export async function seal(
  payload: Record<string, unknown>,
  email: string,
  passphrase: string,
): Promise<SealedVault> {
  const salt = saltFor(email);
  const key = await aesKey(passphrase, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(JSON.stringify(payload)),
  );

  return {
    ciphertext: toB64(ciphertext),
    iv: toB64(iv.buffer as ArrayBuffer),
    salt: toB64(salt.buffer as ArrayBuffer),
    verifier: await deriveVerifier(passphrase, salt),
  };
}

/**
 * Returns null on a wrong passphrase rather than throwing.
 *
 * AES-GCM authenticates its ciphertext, so a bad key fails the integrity check
 * instead of yielding garbage — which makes "wrong passphrase" precisely
 * detectable, with no way to partially decrypt.
 */
export async function open(
  sealed: { ciphertext: string; iv: string },
  email: string,
  passphrase: string,
): Promise<Record<string, string> | null> {
  try {
    const key = await aesKey(passphrase, saltFor(email));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(sealed.iv) as BufferSource },
      key,
      fromB64(sealed.ciphertext) as BufferSource,
    );
    return JSON.parse(dec.decode(plain)) as Record<string, string>;
  } catch {
    return null;
  }
}
