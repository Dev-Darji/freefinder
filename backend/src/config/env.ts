import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173,http://localhost,capacitor://localhost'),
  MONGODB_URI: z.string().default('mongodb://localhost:27017/lead-finder'),
  JWT_SECRET: z
    .string()
    .min(16, 'JWT_SECRET must be at least 16 characters')
    .default('dev-only-jwt-secret-change-in-prod'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, 'JWT_REFRESH_SECRET must be at least 16 characters')
    .default('dev-only-refresh-secret-change-in-prod'),
  WORKSPACE_ADMIN_EMAIL: z.email().default('owner@example.com'),
  WORKSPACE_ADMIN_PASSWORD: z.string().min(6).default('change-me-local-pass'),
  WORKSPACE_ADMIN_NAME: z.string().min(1).default('Dev Darji'),
  TOKEN_ENCRYPTION_KEY: z
    .string()
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_DAILY_QUOTA_LIMIT: z.coerce.number().int().positive().default(500),
  GOOGLE_PLACES_API_KEY: z.string().default(''),
  PLACES_DAILY_QUOTA_LIMIT: z.coerce.number().int().positive().default(250),
  PLACES_CACHE_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(30),
  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().default(''),
  WHATSAPP_APP_SECRET: z.string().default(''),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().default(''),
  REDIS_URL: z.string().default(''),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type AppEnv = z.infer<typeof EnvSchema> & {
  /** False on a live server whose password is still a published example: nobody may sign in. */
  LOGIN_ENABLED: boolean;
};

/** Defaults and examples from this repository. Anyone can read them, so they protect nothing. */
const PUBLISHED_VALUES: ReadonlySet<string> = new Set([
  'dev-only-jwt-secret-change-in-prod',
  'dev-only-refresh-secret-change-in-prod',
  'change-me-local-pass',
  'your-strong-password',
]);

function isPublished(value: string): boolean {
  return PUBLISHED_VALUES.has(value) || value.startsWith('replace-with-');
}

/** On a live server, never sign sessions or accept logins with a published value. */
function secureForDeployment(parsed: z.infer<typeof EnvSchema>, deployed: boolean): AppEnv {
  if (!deployed) return { ...parsed, LOGIN_ENABLED: true };
  // A random secret is safe; its only cost is that a restart signs everyone out.
  const accessSecret = isPublished(parsed.JWT_SECRET)
    ? crypto.randomBytes(48).toString('hex')
    : parsed.JWT_SECRET;
  const refreshSecret = isPublished(parsed.JWT_REFRESH_SECRET)
    ? crypto.createHmac('sha256', accessSecret).update('refresh-token').digest('hex')
    : parsed.JWT_REFRESH_SECRET;
  return {
    ...parsed,
    JWT_SECRET: accessSecret,
    JWT_REFRESH_SECRET: refreshSecret,
    LOGIN_ENABLED: !isPublished(parsed.WORKSPACE_ADMIN_PASSWORD),
  };
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  // Render sets RENDER itself, which covers a missing NODE_ENV there.
  const deployed = parsed.data.NODE_ENV === 'production' || Boolean(source.RENDER);
  return secureForDeployment(parsed.data, deployed);
}

export const env: AppEnv = loadEnv();
