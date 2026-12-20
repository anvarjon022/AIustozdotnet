/**
 * Safe external link sanitizer preventing javascript:/data:/vbscript: URI injection.
 */
export function safeExternalUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Browser Web Crypto API (AES-256-GCM + PBKDF2) helper for encrypting
 * sensitive text client-side when a user-supplied passphrase is provided.
 */
export async function encryptWithPassphrase(
  plaintext: string,
  passphrase: string,
): Promise<{ v: 1; alg: 'aes-256-gcm'; salt: string; iv: string; data: string }> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 210_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    enc.encode(plaintext),
  );
  const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
  return {
    v: 1,
    alg: 'aes-256-gcm',
    salt: toB64(salt),
    iv: toB64(iv),
    data: toB64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptWithPassphrase(
  envelope: { v: 1; alg: 'aes-256-gcm'; salt: string; iv: string; data: string },
  passphrase: string,
): Promise<string> {
  const fromB64 = (b64: string) =>
    Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const salt = fromB64(envelope.salt);
  const iv = fromB64(envelope.iv);
  const data = fromB64(envelope.data);
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 210_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, data);
  return dec.decode(plainBuf);
}
