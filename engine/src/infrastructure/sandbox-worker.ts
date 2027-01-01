/**
 * Entry point of the sandbox container. Runs Pi's own tools for the Engine.
 *
 * This process shares its container and UID with whatever the agent executes and is considered
 * compromised by design: it holds no credentials, no Engine state and no route to the Engine.
 */
import { rm } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import {
  createBashTool,
  createEditTool,
  createReadTool,
  createWriteTool,
} from '@earendil-works/pi-coding-agent';
import { z } from 'zod';

const MAX_REQUEST_BYTES = 10 * 1024 * 1024;
const Call = z.object({ tool: z.string(), params: z.unknown() });

export async function startSandboxWorker(socketPath: string, workspace: string): Promise<Server> {
  const tools = new Map(
    [
      createReadTool(workspace),
      createBashTool(workspace, { exposeSessionEnvironment: false }),
      createEditTool(workspace),
      createWriteTool(workspace),
    ].map((tool) => [tool.name, tool as unknown as { execute: Execute }]),
  );

  const server = createServer(async (request, response) => {
    if (request.method === 'GET' && request.url === '/health') {
      response.end('ok');
      return;
    }
    // The Engine closing the connection is the signal to stop the running command.
    const abort = new AbortController();
    response.on('close', () => abort.abort());
    let result: unknown;
    try {
      const call = Call.parse(JSON.parse(await readBody(request)));
      const tool = tools.get(call.tool);
      if (!tool) throw new Error('Unknown sandbox tool.');
      const { content, isError } = await tool.execute('call', call.params, abort.signal);
      // Pi reports a failed command as a result, not as an exception.
      result = isError ? { ok: false, message: textOf(content) } : { ok: true, content };
    } catch (error) {
      result = { ok: false, message: error instanceof Error ? error.message : 'Tool failed.' };
    }
    if (!response.destroyed) response.end(JSON.stringify(result));
  });

  await rm(socketPath, { force: true });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, resolve);
  });
  return server;
}

type Content = Array<{ type: string; text?: string }>;
type Execute = (
  id: string,
  params: unknown,
  signal: AbortSignal,
) => Promise<{ content: Content; isError?: boolean }>;

const textOf = (content: Content) => content.map((part) => part.text ?? '').join('\n');

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_REQUEST_BYTES) throw new Error('Request too large.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

if (import.meta.main) {
  const socketPath = process.env['SANDBOX_SOCKET'] ?? '/run/sandbox/worker.sock';
  const server = await startSandboxWorker(socketPath, '/workspace');
  console.log('Sandbox worker ready');
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
