import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { finalText, Harness } from './support/harness.ts';

let engine: Harness;
beforeAll(async () => {
  engine = await Harness.start();
});
afterAll(() => engine.stop());

describe('agent execution', () => {
  it('streams an answer in order', async () => {
    const id = await engine.createSession();
    const events = await engine.converse(id, 'hello there');
    const types = events.map((e) => e.type).filter((type, i, all) => type !== all[i - 1]);
    expect(types).toEqual([
      'session.snapshot',
      'message.completed',
      'agent.status',
      'message.started',
      'message.delta',
      'message.completed',
      'agent.status',
    ]);
    const streamed = events.flatMap((e) => (e.type === 'message.delta' ? [e.delta] : [])).join('');
    expect(streamed).toBe('Echo: hello there');
    expect(finalText(events)).toBe(streamed);
  });

  it('runs shell commands through the sandbox worker without approval', async () => {
    const id = await engine.createSession();
    const events = await engine.converse(id, '!bash pwd; echo made > made.txt');
    expect(events).toContainEqual(expect.objectContaining({ type: 'tool.completed', ok: true }));
    expect(finalText(events)).toContain('/workspace');
    expect(await readFile(join(engine.root, 'workspace/made.txt'), 'utf8')).toBe('made\n');
    expect(events.some((e) => e.type === 'approval.required')).toBe(false);
  });

  it('reports a failing command to the agent and continues', async () => {
    const id = await engine.createSession();
    const events = await engine.converse(id, '!bash echo oops; exit 3');
    expect(events).toContainEqual(expect.objectContaining({ type: 'tool.completed', ok: false }));
    expect(finalText(events)).toContain('oops');
  });

  it('does not offer tools that are not registered', async () => {
    const id = await engine.createSession();
    const events = await engine.converse(id, '!tool grep {"pattern":"x"}');
    expect(events).toContainEqual(expect.objectContaining({ type: 'tool.completed', ok: false }));
  });

  it('never sends tool arguments or output as tool events', async () => {
    const id = await engine.createSession();
    const events = await engine.converse(id, '!bash echo private-output');
    const tools = events.filter((e) => e.type.startsWith('tool.'));
    expect(tools).toHaveLength(2);
    expect(JSON.stringify(tools)).not.toContain('private-output');
  });

  it('reports provider errors without details and recovers', async () => {
    const id = await engine.createSession();
    const events = await engine.converse(id, '!fail');
    expect(events.filter((e) => e.type === 'error')).toHaveLength(1);
    expect(JSON.stringify(events)).not.toContain('secret provider detail');
    expect(finalText(await engine.converse(id, 'again'))).toBe('Echo: again');
  });

  it('rejects a second message during a run, and can be stopped', async () => {
    const id = await engine.createSession();
    const stream = await engine.events(id);
    await engine.send(id, '!slow');
    await stream.until((e) => e.type === 'message.delta');
    expect((await engine.send(id, 'second')).status).toBe(409);
    expect((await engine.request('POST', `/api/v1/sessions/${id}/abort`)).status).toBe(202);
    const events = await stream.until((e) => e.type === 'agent.status' && e.status === 'idle');
    expect(events.some((e) => e.type === 'error')).toBe(false);
    stream.close();
    expect(finalText(await engine.converse(id, 'next'))).toBe('Echo: next');
  });

  it('resynchronizes a client that reconnects during a run', async () => {
    const id = await engine.createSession();
    const first = await engine.events(id);
    await engine.send(id, '!slow');
    await first.until((e) => e.type === 'message.delta');
    first.close();
    const second = await engine.events(id);
    const events = await second.until((e) => e.type === 'message.completed');
    second.close();
    const snapshot = events[0];
    if (snapshot?.type !== 'session.snapshot') throw new Error('no snapshot');
    expect(snapshot.status).toBe('running');
    const rest = events.flatMap((e) => (e.type === 'message.delta' ? [e.delta] : [])).join('');
    expect(snapshot.partial!.text + rest).toBe(finalText(events));
  });
});

describe('persistence', () => {
  it('restores history and model context after a restart', async () => {
    const id = await engine.createSession();
    await engine.converse(id, 'remember me');
    await engine.converse(id, '!bash echo tool');
    const view = async () => {
      const response = await engine.request('GET', `/api/v1/sessions/${id}`);
      const detail = (await response.json()) as { title: string; messages: { text: string }[] };
      return { title: detail.title, texts: detail.messages.map((m) => m.text) };
    };
    const before = await view();
    expect(before.title).toBe('remember me');
    await engine.restart();
    expect(await view()).toEqual(before);
    expect(finalText(await engine.converse(id, '!count'))).toBe('User messages: 3');
  });
});

describe('attachments', () => {
  it('gives the agent the path and the client only the name', async () => {
    await writeFile(join(engine.root, 'exchange/incoming/documents/plan.txt'), 'the plan');
    const response = await engine.request('GET', '/api/v1/files');
    const { files } = (await response.json()) as { files: { id: string; name: string }[] };
    const id = await engine.createSession();
    const events = await engine.converse(id, 'read it', [
      files.find((f) => f.name === 'plan.txt')!.id,
    ]);
    expect(finalText(events)).toContain('/exchange/incoming/documents/plan.txt');
    const sent = events.find((e) => e.type === 'message.completed');
    expect(sent).toMatchObject({ message: { text: 'read it', attachments: ['plan.txt'] } });
  });
});
