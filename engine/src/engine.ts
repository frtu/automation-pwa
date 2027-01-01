import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { PiRuntime } from './agents/pi-runtime.ts';
import { createServer, registerApi } from './api/server.ts';
import type { Config } from './config/config.ts';
import { FileExchange } from './files/exchange.ts';
import { SandboxClient, type ToolExecutor } from './infrastructure/sandbox-client.ts';
import { Conversations } from './orchestration/conversations.ts';
import { ApprovalService } from './permissions/approvals.ts';
import { AuditLog } from './permissions/audit.ts';
import { NetworkGrantStore } from './permissions/network-grants.ts';
import { SessionStore } from './sessions/session-store.ts';
import { networkAccessTool } from './tools/network-access.ts';
import { ToolRegistry } from './tools/registry.ts';
import { sandboxTools } from './tools/sandbox-tools.ts';

/** Composition root: wires all modules for a configuration. The server is not listening yet. */
export async function createEngine(
  config: Config,
  executor: ToolExecutor = new SandboxClient(config.SANDBOX_SOCKET),
): Promise<FastifyInstance> {
  const options = {
    accessToken: config.ACCESS_TOKEN,
    logLevel: config.LOG_LEVEL,
    maxUploadBytes: config.MAX_UPLOAD_MB * 1024 * 1024,
  };
  await mkdir(config.DATA_DIR, { recursive: true });
  const runtime = await PiRuntime.create(config);
  const app = createServer(options);

  const audit = new AuditLog(join(config.DATA_DIR, 'audit.jsonl'));
  const approvals = new ApprovalService(
    config.DATA_DIR,
    audit,
    config.APPROVAL_TIMEOUT_MINUTES * 60_000,
  );
  await approvals.load();

  const tools = new ToolRegistry(approvals, audit);
  for (const tool of sandboxTools(executor)) tools.register(tool);
  const grants = new NetworkGrantStore(config.POLICY_DIR, config.NETWORK_GRANT_MINUTES * 60_000);
  tools.register(networkAccessTool(grants, config.NETWORK_GRANT_MINUTES));

  const files = new FileExchange(config.EXCHANGE_DIR, options.maxUploadBytes);
  const store = new SessionStore(config.DATA_DIR);
  const conversations = new Conversations({ runtime, store, tools, files, log: app.log });
  app.addHook('onClose', () => conversations.close());
  await registerApi(app, options, { conversations, approvals, files });
  return app;
}
