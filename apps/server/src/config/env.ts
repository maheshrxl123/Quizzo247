import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load unified root .env first, then allow local override if present
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_URL: z.string().optional().default('http://localhost:5173'),
  CORS_ORIGIN: z.string().optional().default(''),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  // System signing & encryption secrets (optional in dev; secure ephemeral fallback used)
  SESSION_SECRET: z.string().optional().default(''),
  AI_CONFIG_ENCRYPTION_KEY: z.string().optional().default(''),

  // Optional Admin Bootstrap credentials
  ADMIN_BOOTSTRAP_EMAIL: z.string().optional().default(''),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().optional().default(''),

  // Firebase configuration
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional().default(''),
  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_API_KEY: z.string().optional().default(''),
  FIREBASE_AUTH_DOMAIN: z.string().optional().default(''),
  FIREBASE_APP_ID: z.string().optional().default(''),
  FIREBASE_STORAGE_BUCKET: z.string().optional().default(''),
  FIREBASE_MESSAGING_SENDER_ID: z.string().optional().default(''),
  FIRESTORE_DATABASE_ID: z.string().optional().default('(default)'),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),

  // Cloudinary configuration for media uploads
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_UPLOAD_PRESET: z.string().optional().default(''),

  // Optional Gemini API key (NOT mandatory; AI providers are configured via Admin Settings)
  GEMINI_API_KEY: z.string().optional().default(''),
});

export type AppEnv = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env: AppEnv = parsed.data;

export function getAllowedOrigins(): string[] {
  const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';
  const sources = [env.CORS_ORIGIN, env.APP_URL, vercelUrl, 'http://localhost:5173']
    .join(',')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => Boolean(o) && o !== 'MY_APP_URL');
  return Array.from(new Set(sources));
}

export function isFirebaseEnvConfigured(): boolean {
  const hasServiceAccountVars =
    Boolean(env.FIREBASE_PROJECT_ID) &&
    Boolean(env.FIREBASE_CLIENT_EMAIL) &&
    Boolean(env.FIREBASE_PRIVATE_KEY);
  return Boolean(env.GOOGLE_APPLICATION_CREDENTIALS) || hasServiceAccountVars;
}
