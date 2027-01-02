import { z } from 'zod';

/** Empty values in an env file mean "not set". */
const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);
const count = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const Env = z
  .object({
    APP_ENV: z.enum(['development', 'production', 'test']).default('production'),
    HOST: z.string().default('0.0.0.0'),
    PORT: count(8787),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
    ACCESS_TOKEN: z.string().min(32, 'must have at least 32 characters'),
    LLM_PROVIDER: z.string().min(1).default('anthropic'),
    LLM_MODEL: z.string().min(1),
    LLM_API_KEY: optional,
    LLM_BASE_URL: optional.pipe(z.url().optional()),
    LLM_CONTEXT_WINDOW: count(128_000),
    LLM_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('medium'),
    LLM_COMPACT_AT_TOKENS: count(180_000),
    DATA_DIR: z.string().default('/engine-data'),
    EXCHANGE_DIR: z.string().default('/exchange'),
    POLICY_DIR: z.string().default('/policy'),
    SANDBOX_SOCKET: z.string().default('/run/sandbox/worker.sock'),
    MAX_UPLOAD_MB: count(25),
    APPROVAL_TIMEOUT_MINUTES: count(15),
    NETWORK_GRANT_MINUTES: count(60),
  })
  .superRefine((env, ctx) => {
    const custom = env.LLM_PROVIDER === 'custom';
    if (custom && !env.LLM_BASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['LLM_BASE_URL'],
        message: 'is required for LLM_PROVIDER=custom',
      });
    }
    if (!custom && !env.LLM_API_KEY) {
      ctx.addIssue({ code: 'custom', path: ['LLM_API_KEY'], message: 'is required' });
    }
  });

export type Config = z.infer<typeof Env>;

export class ConfigError extends Error {}

/** Validates the environment. Messages name variables but never contain their values. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = Env.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new ConfigError(`Invalid configuration:\n${problems.join('\n')}`);
}
