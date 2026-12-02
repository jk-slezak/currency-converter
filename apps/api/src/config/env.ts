import { z } from 'zod';

export const DEFAULT_PORT = 3100;
export const DEFAULT_RATES_BACKFILL_DAYS = 365;

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_PORT),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  RATES_SYNC_ENABLED: z.stringbool().default(true),
  RATES_BACKFILL_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_RATES_BACKFILL_DAYS),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
