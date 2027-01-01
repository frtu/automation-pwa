import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { StreamEvent } from '../../src/api/contract.ts';
import { loadConfig } from '../../src/config/config.ts';
import { createEngine } from '../../src/engine.ts';
import { startSandboxWorker } from '../../src/infrastructure/sandbox-worker.ts';
import { createMockLlm } from './mock-llm.ts';

export const TOKEN = 'test-token-test-token-test-token-0000';
export const AUTH = { authorization: `Bearer ${TOKEN}` };

export async function tempDir(): Promise<string> {
  // A short base keeps Unix socket paths below the platform limit.
  return mkdtemp(join(process.platform === 'darwin' ? '/tmp' : tmpdir(), 'pa-'));
}

export async function makeExchange(root: string): Promise<void> {
  for (const folder of ['incoming/uploads', 'incoming/documents', 'outgoing/reports', 'shared']) {
    await mkdir(join(root, folder), { recursive: true });
  }
}

/** A real Engine, Pi session, sandbox worker and HTTP stack; only the model is scripted. */
export class Harness {
  readonly root: string;
  app!: FastifyInstance;
  url!: string;
  private readonly servers: Server[] = [];
  private env: Record<string, string> = {};

  private constructor(root: string) {
    this.root = root;
  }

  static async start(env: Record<string, string> = {}): Promise<Harness> {
    const harness = new Harness(await tempDir());
    const { root } = harness;
    await makeExchange(join(root, 'exchange'));
    for (const folder of ['policy', 'workspace']) await mkdir(join(root, folder));
    const llm = createMockLlm();
    await new Promise<void>((done) => llm.listen(0, '127.0.0.1', done));
    const socket = join(root, 'w.sock');
    harness.servers.push(llm, await startSandboxWorker(socket, join(root, 'workspace')));
    harness.env = {
      APP_ENV: 'test',
      LOG_LEVEL: 'silent',
      ACCESS_TOKEN: TOKEN,
      LLM_PROVIDER: 'custom',
      LLM_MODEL: 'mock',
      LLM_BASE_URL: `http://127.0.0.1:${(llm.address() as AddressInfo).port}/v1`,
      DATA_DIR: join(root, 'data'),
      EXCHANGE_DIR: join(root, 'exchange'),
      POLICY_DIR: join(root, 'policy'),
      SANDBOX_SOCKET: socket,
      MAX_UPLOAD_MB: '1',
      ...env,
    };
    await harness.boot();
    return harness;
  }

  async restart(): Promise<void> {
    await this.app.close();
    await this.boot();
  }

  async stop(): Promise<void> {
    await this.app.close();
    for (const server of this.servers) {
      server.closeAllConnections();
      server.close();
    }
    await rm(this.root, { recursive: true, force: true });
  }

  async request(method: string, path: string, body?: unknown): Promise<Response> {
    return fetch(this.url + path, {
      method,
      headers: body === undefined ? AUTH : { ...AUTH, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  async createSession(): Promise<string> {
    const response = await this.request('POST', '/api/v1/sessions');
    return ((await response.json()) as { id: string }).id;
  }

  async send(id: string, text: string, fileIds: string[] = []): Promise<Response> {
    return this.request('POST', `/api/v1/sessions/${id}/messages`, { text, fileIds });
  }

  /** Sends a message and returns all events of the run. */
  async converse(id: string, text: string, fileIds: string[] = []): Promise<StreamEvent[]> {
    const stream = await this.events(id);
    const response = await this.send(id, text, fileIds);
    if (response.status !== 202) throw new Error(`Send failed: ${response.status}`);
    const events = await stream.until((e) => e.type === 'agent.status' && e.status === 'idle');
    stream.close();
    return events;
  }

  /** Opens the event stream; resolves once the snapshot has arrived. */
  async events(id: string): Promise<EventReader> {
    const abort = new AbortController();
    const response = await fetch(`${this.url}/api/v1/sessions/${id}/events`, {
      headers: AUTH,
      signal: abort.signal,
    });
    const reader = new EventReader(response, abort);
    await reader.until((event) => event.type === 'session.snapshot');
    return reader;
  }

  private async boot(): Promise<void> {
    this.app = await createEngine(loadConfig(this.env));
    this.url = await this.app.listen({ host: '127.0.0.1', port: 0 });
  }
}

export class EventReader {
  readonly seen: StreamEvent[] = [];
  private readonly frames: AsyncGenerator<StreamEvent>;
  private readonly abort: AbortController;

  constructor(response: Response, abort: AbortController) {
    this.abort = abort;
    this.frames = parseFrames(response);
  }

  async until(isDone: (event: StreamEvent) => boolean): Promise<StreamEvent[]> {
    for (;;) {
      const { value, done } = await this.frames.next();
      if (done) throw new Error('Stream ended early');
      this.seen.push(value);
      if (isDone(value)) return this.seen;
    }
  }

  close(): void {
    this.abort.abort();
  }
}

async function* parseFrames(response: Response): AsyncGenerator<StreamEvent> {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body!) {
    buffer += decoder.decode(chunk, { stream: true });
    let end: number;
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const data = /^data: (.*)$/m.exec(buffer.slice(0, end))?.[1];
      buffer = buffer.slice(end + 2);
      if (data) yield StreamEvent.parse(JSON.parse(data));
    }
  }
}

export const finalText = (events: StreamEvent[]): string => {
  const last = events.findLast(
    (e) => e.type === 'message.completed' && e.message.role === 'assistant',
  );
  return last?.type === 'message.completed' ? last.message.text : '';
};
