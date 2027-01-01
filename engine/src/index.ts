import { ConfigError, loadConfig } from './config/config.ts';
import { createEngine } from './engine.ts';

try {
  const config = loadConfig(process.env);
  const app = await createEngine(config);
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => void app.close().then(() => process.exit(0)));
  }
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  // Configuration errors name variables only; other errors keep their stack for diagnosis.
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
}
