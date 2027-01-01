/** Drives the deployed platform through its published port, as the PWA does. Used by e2e.sh. */
import assert from 'node:assert/strict';

const [phase, base = '', token = ''] = process.argv.slice(2);
const headers: Record<string, string> = { origin: base };
const api = (method: string, path: string, body?: object) =>
  fetch(`${base}/api/v1${path}`, {
    method,
    headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const json = async (response: Response) => (await response.json()) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
const pass = (text: string) => console.log(`PASS  ${text}`);

async function converse(id: string, text: string, fileIds: string[] = []) {
  const abort = new AbortController();
  const stream = await fetch(`${base}/api/v1/sessions/${id}/events`, {
    headers,
    signal: abort.signal,
  });
  const arrivals: number[] = [];
  let answer = '';
  let buffer = '';
  const decoder = new TextDecoder();
  let isSent = false;
  for await (const chunk of stream.body!) {
    buffer += decoder.decode(chunk, { stream: true });
    for (let end; (end = buffer.indexOf('\n\n')) >= 0; buffer = buffer.slice(end + 2)) {
      const data = /^data: (.*)$/m.exec(buffer.slice(0, end))?.[1];
      if (!data) continue;
      const event = JSON.parse(data);
      if (event.type === 'session.snapshot' && !isSent) {
        isSent = true;
        assert.equal(
          (await api('POST', `/sessions/${id}/messages`, { text, fileIds })).status,
          202,
        );
      }
      if (event.type === 'message.delta') arrivals.push(Date.now());
      if (event.type === 'message.completed' && event.message.role === 'assistant') {
        answer = event.message.text;
      }
      if (event.type === 'approval.required') {
        await api('POST', `/approvals/${event.approval.id}/decision`, { decision: 'approve' });
      }
      if (event.type === 'agent.status' && event.status === 'idle') {
        abort.abort();
        return { answer, arrivals };
      }
    }
  }
  throw new Error('Stream ended early');
}

assert.equal((await api('GET', '/sessions')).status, 401);
const login = await api('POST', '/auth/login', { token });
assert.equal(login.status, 200);
headers['cookie'] = login.headers.get('set-cookie')!.split(';')[0]!;

if (phase === 'first') {
  pass('sign-in is required and works');
  const page = await fetch(base);
  assert.match(await page.text(), /<div id="root">/);
  assert.match(page.headers.get('content-security-policy')!, /default-src 'none'/);
  pass('PWA is served with a content security policy');

  const { id } = await json(await api('POST', '/sessions'));
  const slow = await converse(id, '!slow');
  assert.ok(slow.arrivals.at(-1)! - slow.arrivals[0]! > 500, 'answer was buffered');
  pass('answers stream progressively through the proxy');

  const form = new FormData();
  form.append('file', new Blob(['from the owner']), 'note.txt');
  const upload = await fetch(`${base}/api/v1/files/upload`, {
    method: 'POST',
    headers,
    body: form,
  });
  assert.equal(upload.status, 201);
  const file = await json(upload);
  const { answer: path } = await converse(id, 'see file', [file.id]);
  const incoming = /\/exchange\/incoming\/uploads\/\S+/.exec(path)![0];
  const read = await converse(id, `!bash cat ${incoming}; echo x >> ${incoming} || echo REFUSED`);
  assert.match(read.answer, /from the owner/);
  assert.match(read.answer, /Read-only file system/);
  pass('agent reads an uploaded file and cannot change it');

  await converse(
    id,
    '!bash echo result > /exchange/outgoing/reports/r.txt; ln -s /etc/passwd /exchange/outgoing/reports/p.txt',
  );
  const { files } = await json(await api('GET', '/files'));
  const report = files.find((f: { name: string }) => f.name === 'r.txt');
  assert.equal(await (await api('GET', `/files/${report.id}/download`)).text(), 'result\n');
  assert.ok(!files.some((f: { name: string }) => f.name === 'p.txt'));
  pass('agent output is downloadable and its symbolic link is ignored');

  const fetchPage = '!bash curl -sS -m 15 -o /dev/null -w "code=%{http_code}" https://example.com';
  assert.match((await converse(id, fetchPage)).answer, /403/);
  const granted = await converse(
    id,
    '!tool request_network_access {"host":"example.com","reason":"e2e"}',
  );
  assert.match(granted.answer, /is open until/);
  assert.match((await converse(id, fetchPage)).answer, /code=200/);
  pass('a host is blocked before approval and reachable after it');

  const install = await converse(
    id,
    '!bash cd /workspace && npm init -y >/dev/null && npm i is-odd 2>&1 | tail -3; python3 -m venv v && v/bin/pip -q install six && echo PIP-OK',
  );
  assert.match(install.answer, /added \d+ package/);
  assert.match(install.answer, /PIP-OK/);
  pass('agent installs npm and Python packages without approval');
} else {
  const { sessions } = await json(await api('GET', '/sessions'));
  assert.equal(sessions.length, 1);
  const { messages } = await json(await api('GET', `/sessions/${sessions[0].id}`));
  assert.ok(messages.length > 10);
  const { answer } = await converse(sessions[0].id, '!count');
  const sent = messages.filter((m: { role: string }) => m.role === 'user').length;
  assert.equal(answer, `User messages: ${sent + 1}`);
  const { approvals } = await json(await api('GET', '/approvals'));
  assert.equal(approvals[0].status, 'approved');
  pass('conversation, model context and approvals survive recreated containers');
}
process.exit(0);
