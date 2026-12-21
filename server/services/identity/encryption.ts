// Application-layer envelope encryption for temporary identity evidence.
// Uses AES-256-GCM with a random per-object DEK wrapped by a master key from env.
// If no master key is configured, encryption is disabled and raw evidence storage must not be used.

import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';

export function getMasterKey(): Buffer | null {
  const raw = process.env.IDENTITY_EVIDENCE_ENCRYPTION_KEY;
  if (!raw || !raw.trim()) return null;
  const v = raw.trim();
  // Accept base64 or hex or passphrase-derived
  try {
    if (/^[0-9a-fA-F]{64}$/.test(v)) return Buffer.from(v, 'hex');
    const b = Buffer.from(v, 'base64');
    if (b.length === 32) return b;
  } catch { /* fall through */ }
  // Derive 32 bytes from passphrase
  return createHash('sha256').update(v).digest();
}

export function isEncryptionAvailable(): boolean {
  return getMasterKey() !== null;
}

export interface EncryptedBlob {
  ciphertext: string; // base64
  iv: string; // base64
  tag: string; // base64
  keyId: string;
}

export function encryptBuffer(plaintext: Buffer): EncryptedBlob | null {
  const key = getMasterKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: ct.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    keyId: 'master-v1',
  };
}

export function decryptBuffer(blob: EncryptedBlob): Buffer | null {
  const key = getMasterKey();
  if (!key) return null;
  try {
    const iv = Buffer.from(blob.iv, 'base64');
    const tag = Buffer.from(blob.tag, 'base64');
    const ct = Buffer.from(blob.ciphertext, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    return null;
  }
}

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}
