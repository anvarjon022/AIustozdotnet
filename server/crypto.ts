import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface EncryptedEnvelope {
  v: 1;
  alg: 'aes-256-gcm';
  iv: string;
  tag: string;
  ciphertext: string;
}

const DATA_DIR = path.resolve(process.env.AXON_DATA_DIR || path.join(process.cwd(), 'data'));
const MASTER_KEY_FILE = path.join(DATA_DIR, '.master-key');
const KEY_BYTES = 32;
const IV_BYTES = 12;

let cachedKey: Buffer | null = null;
let keySource: 'env' | 'keyfile' | 'memory' = 'memory';

function loadOrCreateKey(): Buffer {
  if (cachedKey) return cachedKey;

  const envSecret = (process.env.AXON_ENCRYPTION_KEY || '').trim();
  if (envSecret.length >= 16) {
    // Derive a uniform 256-bit key via scrypt with a fixed domain-separation salt
    cachedKey = crypto.scryptSync(envSecret, 'axon-mentor-ai:aes256gcm:v1', KEY_BYTES);
    keySource = 'env';
    return cachedKey;
  }

  // Persistent random master key file (0600) so server restarts preserve encrypted state
  try {
    if (fs.existsSync(MASTER_KEY_FILE)) {
      const hex = fs.readFileSync(MASTER_KEY_FILE, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        cachedKey = Buffer.from(hex, 'hex');
        keySource = 'keyfile';
        return cachedKey;
      }
    }
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const fresh = crypto.randomBytes(KEY_BYTES);
    fs.writeFileSync(MASTER_KEY_FILE, fresh.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    cachedKey = fresh;
    keySource = 'keyfile';
    return cachedKey;
  } catch {
    // Fallback to ephemeral in-memory key if filesystem is read-only
    cachedKey = crypto.randomBytes(KEY_BYTES);
    keySource = 'memory';
    return cachedKey;
  }
}

export function getEncryptionKeySource(): 'env' | 'keyfile' | 'memory' {
  loadOrCreateKey();
  return keySource;
}

export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    v.v === 1 &&
    v.alg === 'aes-256-gcm' &&
    typeof v.iv === 'string' &&
    typeof v.tag === 'string' &&
    typeof v.ciphertext === 'string'
  );
}

/**
 * Encrypts plaintext UTF-8 data with authenticated AES-256-GCM.
 * Uses a fresh 96-bit random IV on every call.
 */
export function encryptString(plaintext: string): EncryptedEnvelope {
  const key = loadOrCreateKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

/**
 * Decrypts an AES-256-GCM envelope. Throws if tampered, malformed, or wrong key.
 */
export function decryptString(envelope: EncryptedEnvelope): string {
  if (!isEncryptedEnvelope(envelope)) {
    throw new Error('Invalid encrypted envelope format.');
  }
  const key = loadOrCreateKey();
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const data = Buffer.from(envelope.ciphertext, 'base64');
  if (iv.length !== IV_BYTES || tag.length !== 16) {
    throw new Error('Invalid AES-256-GCM nonce or authentication tag.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}
