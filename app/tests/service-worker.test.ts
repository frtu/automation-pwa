import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

type Handler = (event: object) => void;

/** Evaluates the real worker file with a minimal service worker scope. */
function loadWorker() {
  const handlers: Record<string, Handler> = {};
  const scope = {
    addEventListener: (name: string, handler: Handler) => (handlers[name] = handler),
  };
  const code = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8');
  new Function('self', 'location', 'caches', 'fetch', code)(
    scope,
    { origin: 'https://pa.example' },
    { match: async () => undefined },
    async () => new Response('net'),
  );
  return (path: string, method = 'GET') => {
    const respondWith = vi.fn();
    const request = { url: `https://pa.example${path}`, method, mode: 'cors' };
    handlers['fetch']!({ request, respondWith, waitUntil: vi.fn() });
    return respondWith.mock.calls.length > 0;
  };
}

describe('service worker', () => {
  it('handles the shell but never the API', () => {
    const isHandled = loadWorker();
    expect(isHandled('/assets/index.js')).toBe(true);
    expect(isHandled('/api/v1/sessions')).toBe(false);
    expect(isHandled('/api/v1/files/x/download')).toBe(false);
    expect(isHandled('/', 'POST')).toBe(false);
  });
});
