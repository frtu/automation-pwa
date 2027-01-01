import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COOKIE } from '../src/api/auth.ts';
import type { Approval, ExchangeFile } from '../src/api/contract.ts';
import { AUTH, finalText, Harness, TOKEN } from './support/harness.ts';

let engine: Harness;
beforeAll(async () => {
  engine = await Harness.start();
});
afterAll(() => engine.stop());

const json = async <T>(response: Response) => (await response.json()) as T;
const upload = (name: string, content: string, headers: Record<string, string> = AUTH) => {
  const form = new FormData();
  form.append('file', new Blob([content]), name);
  return fetch(`${engine.url}/api/v1/files/upload`, { method: 'POST', headers, body: form });
};

describe('authentication', () => {
  it('leaves only health and login open', async () => {
    expect((await fetch(`${engine.url}/health`)).status).toBe(200);
    for (const [method, path] of [
      ['GET', '/sessions'],
      ['POST', '/sessions'],
      ['GET', '/sessions/x/events'],
      ['POST', '/sessions/x/messages'],
      ['GET', '/files'],
      ['POST', '/files/upload'],
      ['GET', '/files/x/download'],
      ['GET', '/approvals'],
      ['POST', '/approvals/x/decision'],
    ]) {
      const response = await fetch(`${engine.url}/api/v1${path}`, { method: method! });
      expect([path, response.status]).toEqual([path, 401]);
    }
  });

  const login = (token: string) =>
    engine.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { token } });

  it('exchanges the token for a protected cookie', async () => {
    expect((await login('wrong')).statusCode).toBe(401);
    const response = await login(TOKEN);
    const cookie = response.cookies.find((c) => c.name === COOKIE)!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api' });
    expect(cookie.value).not.toContain(TOKEN);

    const create = (headers: Record<string, string>, value = cookie.value) =>
      engine.app.inject({
        method: 'POST',
        url: '/api/v1/sessions',
        headers: { host: 'pa.example', ...headers },
        cookies: { [COOKIE]: value },
      });
    expect((await create({ origin: 'https://pa.example' })).statusCode).toBe(201);
    expect((await create({ origin: 'https://evil.example' })).statusCode).toBe(403);
    expect((await create({})).statusCode).toBe(403);
    const [expires, signature] = cookie.value.split('.');
    const forged = `${Number(expires) + 1}.${signature}`;
    expect((await create({ origin: 'https://pa.example' }, forged)).statusCode).toBe(401);
  });

  it('limits login attempts', async () => {
    const statuses = [];
    for (let i = 0; i < 12; i += 1) statuses.push((await login('guess')).statusCode);
    expect(statuses).toContain(429);
  });
});

describe('sessions', () => {
  it('creates, lists and returns sessions', async () => {
    const created = await json<{ id: string }>(
      await engine.request('POST', '/api/v1/sessions', { title: 'Trip' }),
    );
    const list = await json<{ sessions: object[] }>(
      await engine.request('GET', '/api/v1/sessions'),
    );
    expect(list.sessions).toContainEqual(expect.objectContaining({ ...created, title: 'Trip' }));
    const detail = await engine.request('GET', `/api/v1/sessions/${created.id}`);
    expect(await json(detail)).toMatchObject({ messages: [], status: 'idle' });
  });

  it('hides sessions of another owner', async () => {
    const id = await engine.createSession();
    const path = join(engine.root, 'data/sessions', id, 'meta.json');
    const meta = JSON.parse(await readFile(path, 'utf8')) as object;
    await writeFile(path, JSON.stringify({ ...meta, ownerId: 'someone-else' }));
    for (const [method, suffix, body] of [
      ['GET', ''],
      ['GET', '/events'],
      ['POST', '/messages', { text: 'hi' }],
      ['POST', '/abort'],
    ] as const) {
      const response = await engine.request(method, `/api/v1/sessions/${id}${suffix}`, body);
      expect(response.status).toBe(404);
    }
  });

  it.each(['..%2f..', 'nope', '00000000-0000-4000-8000-000000000000'])(
    'returns 404 for session %s',
    async (id) => {
      expect((await engine.request('GET', `/api/v1/sessions/${id}`)).status).toBe(404);
    },
  );

  it('rejects invalid bodies with a consistent error', async () => {
    const id = await engine.createSession();
    const path = `/api/v1/sessions/${id}/messages`;
    for (const body of [{}, { text: '' }, { text: 1 }, { text: 'a', path: '/etc' }]) {
      const response = await engine.request('POST', path, body);
      expect(response.status).toBe(400);
      expect(await json(response)).toMatchObject({ error: { code: 'invalid_request' } });
    }
    const malformed = await fetch(engine.url + path, {
      method: 'POST',
      headers: { ...AUTH, 'content-type': 'application/json' },
      body: '{',
    });
    expect(malformed.status).toBe(400);
    const large = await engine.request('POST', path, { text: 'x'.repeat(300_000) });
    expect(large.status).toBe(413);
  });
});

describe('files', () => {
  it('uploads, lists and downloads', async () => {
    const response = await upload("Ünïcode (1) 'q'.txt", 'content');
    expect(response.status).toBe(201);
    const file = await json<ExchangeFile>(response);
    expect(file.name).toBe("Ünïcode (1) 'q'.txt");
    const list = await json<{ files: ExchangeFile[] }>(
      await engine.request('GET', '/api/v1/files'),
    );
    expect(list.files.map((f) => f.id)).toContain(file.id);
    const download = await engine.request('GET', `/api/v1/files/${file.id}/download`);
    expect(await download.text()).toBe('content');
    expect(download.headers.get('content-disposition')).toMatch(
      /^attachment; .*filename\*=UTF-8''/,
    );
    expect(download.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects bad uploads', async () => {
    expect((await upload('a.sh', 'x')).status).toBe(415);
    expect((await upload('a.txt', 'x'.repeat(1024 * 1024 + 1))).status).toBe(413);
    expect((await engine.request('POST', '/api/v1/files/upload', {})).status).toBe(400);
  });

  it('cannot be tricked into writing outside uploads', async () => {
    await upload('../../outgoing/x.txt', 'x');
    expect(await readdir(join(engine.root, 'exchange/outgoing'))).toEqual(['reports']);
  });

  it.each(['..%2f..%2fdata%2fapprovals.json', '%2fetc%2fpasswd', 'a'.repeat(32)])(
    'does not accept %s as a file',
    async (id) => {
      expect((await engine.request('GET', `/api/v1/files/${id}/download`)).status).toBe(404);
    },
  );

  it('offers files created by the agent, and serves empty files', async () => {
    await mkdir(join(engine.root, 'exchange/outgoing/exports'), { recursive: true });
    const session = await engine.createSession();
    await engine.converse(session, `!bash : > ${engine.root}/exchange/outgoing/exports/e.csv`);
    const list = await json<{ files: ExchangeFile[] }>(
      await engine.request('GET', '/api/v1/files'),
    );
    const file = list.files.find((f) => f.name === 'e.csv')!;
    const download = await engine.request('GET', `/api/v1/files/${file.id}/download`);
    expect([download.status, await download.text()]).toEqual([200, '']);
  });
});

describe('approvals', () => {
  const ask = '!tool request_network_access {"host":"api.example.com","reason":"Weather"}';
  const run = async (decision: 'approve' | 'reject') => {
    const id = await engine.createSession();
    const stream = await engine.events(id);
    await engine.send(id, ask);
    await stream.until((e) => e.type === 'agent.status' && e.status === 'waiting_approval');
    const { approvals } = await json<{ approvals: Approval[] }>(
      await engine.request('GET', '/api/v1/approvals'),
    );
    const pending = approvals.find((a) => a.status === 'pending')!;
    expect(pending).toMatchObject({ reason: 'Weather', risk: 'medium', sessionId: id });
    const path = `/api/v1/approvals/${pending.id}/decision`;
    expect((await engine.request('POST', path, { decision: 'maybe' })).status).toBe(400);
    expect((await engine.request('POST', path, { decision })).status).toBe(200);
    expect((await engine.request('POST', path, { decision: 'approve' })).status).toBe(409);
    const events = await stream.until((e) => e.type === 'agent.status' && e.status === 'idle');
    stream.close();
    return finalText(events);
  };

  it('completes the workflow for both decisions', async () => {
    expect(await run('reject')).toContain('rejected');
    const grants = join(engine.root, 'policy/network-grants.json');
    await expect(readFile(grants, 'utf8')).rejects.toThrow('ENOENT');
    expect(await run('approve')).toContain('is open until');
    expect(await readFile(grants, 'utf8')).toContain('api.example.com');
  });

  it('returns 404 for an unknown request', async () => {
    const response = await engine.request('POST', '/api/v1/approvals/x/decision', {
      decision: 'approve',
    });
    expect(response.status).toBe(404);
  });
});
