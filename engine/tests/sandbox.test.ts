import { rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileMemoryStore } from '../src/memory/memory-store.ts';
import { SandboxClient } from '../src/infrastructure/sandbox-client.ts';
import { startSandboxWorker } from '../src/infrastructure/sandbox-worker.ts';
import { tempDir } from './support/harness.ts';

let root: string;
let server: Server | undefined;
beforeEach(async () => {
  root = await tempDir();
});
afterEach(async () => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
  await rm(root, { recursive: true, force: true });
});
const socket = () => join(root, 'w.sock');

describe('sandbox link', () => {
  it('runs file and shell tools in the workspace', async () => {
    server = await startSandboxWorker(socket(), root);
    const client = new SandboxClient(socket());
    await client.run('write', { path: 'a.txt', content: 'one' });
    await client.run('edit', { path: 'a.txt', edits: [{ oldText: 'one', newText: 'two' }] });
    expect(await client.run('read', { path: 'a.txt' })).toMatchObject([{ text: 'two' }]);
    await expect(client.run('unknown', {})).rejects.toThrow('Unknown sandbox tool');
  });

  it('stops the command when the call is aborted', async () => {
    server = await startSandboxWorker(socket(), root);
    const client = new SandboxClient(socket());
    const call = client.run('bash', { command: 'sleep 1; touch late' }, AbortSignal.timeout(200));
    await expect(call).rejects.toThrow('stopped');
    await new Promise((done) => setTimeout(done, 1200));
    const [listing] = await client.run('bash', { command: 'ls' });
    expect(listing).not.toMatchObject({ text: expect.stringContaining('late') });
  });

  it('reports a missing worker', async () => {
    await expect(new SandboxClient(socket()).run('bash', {})).rejects.toThrow('unavailable');
  });

  it.each(['not json', '{"ok":true}', '{"ok":true,"content":[{"type":"script"}]}'])(
    'rejects the hostile response %s',
    async (body) => {
      server = createServer((_q, r) => r.end(body));
      await new Promise<void>((done) => server!.listen(socket(), done));
      await expect(new SandboxClient(socket()).run('bash', {})).rejects.toThrow('invalid response');
    },
  );

  it('stops reading an endless response', async () => {
    server = createServer((_q, r) => {
      const chunk = Buffer.alloc(1024 * 1024);
      const pump = () => {
        while (!r.destroyed && r.write(chunk));
      };
      r.on('drain', pump);
      pump();
    });
    await new Promise<void>((done) => server!.listen(socket(), done));
    await expect(new SandboxClient(socket()).run('bash', {})).rejects.toThrow('too large');
  });
});

describe('memory store', () => {
  it('adds, finds and removes entries', async () => {
    const store = new FileMemoryStore(root);
    const { id } = await store.add('Likes green tea');
    expect(await store.search('GREEN')).toHaveLength(1);
    await store.remove(id);
    expect(await store.search('green')).toEqual([]);
  });
});
