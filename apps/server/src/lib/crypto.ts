import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { logger } from './logger.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
let ephemeralKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (env.AI_CONFIG_ENCRYPTION_KEY && env.AI_CONFIG_ENCRYPTION_KEY.length >= 16) {
    return crypto.createHash('sha256').update(env.AI_CONFIG_ENCRYPTION_KEY).digest();
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('AI_CONFIG_ENCRYPTION_KEY must be set in production to encrypt AI credentials.');
  }
  if (!ephemeralKey) {
    ephemeralKey = crypto.randomBytes(32);
    logger.warn(
      'AI_CONFIG_ENCRYPTION_KEY not set; using ephemeral in-memory dev key for encrypted AI credentials.',
    );
  }
  return ephemeralKey;
}

export interface EncryptedPayload {
  iv: string;
  tag: string;
  ciphertext: string;
}

export function encryptSecret(plaintext: string): EncryptedPayload {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

export function decryptSecret(payload: EncryptedPayload): string {
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(payload.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
