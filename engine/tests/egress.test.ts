import { rm, writeFile } from 'node:fs/promises';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  authorize,
  createEgressProxy,
  type EgressPolicy,
} from '../src/infrastructure/egress-proxy.ts';
import { isPublicAddress } from '../src/infrastructure/network-address.ts';
import { tempDir } from './support/harness.ts';

const policy: EgressPolicy = {
  allowedHosts: ['registry.npmjs.org', '*.example.com', 'plain.org:80'],
  allowedPrivateHosts: ['ollama.lan:11434'],
};
const resolvesTo =
  (...addresses: string[]) =>
  async () =>
    addresses;
const cleanup: Array<() => unknown> = [];
afterEach(async () => {
  for (const step of cleanup.splice(0)) await step();
});

describe('address classification', () => {
  it.each(['1.1.1.1', '140.82.112.3', '2606:4700::1111'])('%s is public', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });
  it.each([
    '0.0.0.0',
    '10.1.2.3',
    '100.100.1.1',
    '127.0.0.1',
    '169.254.169.254',
    '172.17.0.1',
    '192.168.1.1',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    '::ffff:192.168.1.1',
    '::ffff:8.8.8.8',
    '64:ff9b::a00:1',
    'fe80::1',
    'fd00::1',
    'ff02::1',
    '2002:a00:1::',
    'not-an-ip',
  ])('%s is not public', (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
});

describe('egress policy', () => {
  it('returns the checked address for listed hosts', async () => {
    const ok = resolvesTo('1.1.1.1');
    await expect(authorize(policy, 'Registry.npmjs.org.', 443, ok)).resolves.toBe('1.1.1.1');
    await expect(authorize(policy, 'api.example.com', 443, ok)).resolves.toBe('1.1.1.1');
    await expect(authorize(policy, 'plain.org', 80, ok)).resolves.toBe('1.1.1.1');
  });
  it.each([
    ['evil.com', 443],
    ['registry.npmjs.org', 22],
    ['registry.npmjs.org', 80],
    ['example.com', 443],
    ['notexample.com', 443],
    ['registry.npmjs.org.evil.com', 443],
    ['1.1.1.1', 443],
    ['ollama.lan', 22],
  ])('refuses %s:%i', async (host, port) => {
    await expect(authorize(policy, host, port, resolvesTo('1.1.1.1'))).rejects.toThrow(
      'not allowed',
    );
  });
  it('refuses listed hosts that resolve to any private address', async () => {
    for (const addresses of [['192.168.1.1'], ['1.1.1.1', '127.0.0.1'], ['169.254.169.254']]) {
      await expect(
        authorize(policy, 'api.example.com', 443, resolvesTo(...addresses)),
      ).rejects.toThrow('not public');
    }
  });
  it('permits a private address only for an exact private entry', async () => {
    await expect(authorize(policy, 'ollama.lan', 11434, resolvesTo('192.168.1.5'))).resolves.toBe(
      '192.168.1.5',
    );
  });
  it('honours grants until they expire, on port 443, and ignores broken files', async () => {
    const grantsDir = await tempDir();
    cleanup.push(() => rm(grantsDir, { recursive: true }));
    const check = (port = 443) =>
      authorize({ ...policy, grantsDir }, 'new.org', port, resolvesTo('1.1.1.1'));
    const write = (content: string) => writeFile(join(grantsDir, 'network-grants.json'), content);
    const grant = (ms: number) =>
      JSON.stringify([{ host: 'new.org', expiresAt: new Date(Date.now() + ms).toISOString() }]);
    await expect(check()).rejects.toThrow();
    await write(grant(60_000));
    await expect(check()).resolves.toBe('1.1.1.1');
    await expect(check(22)).rejects.toThrow();
    await write(grant(-1));
    await expect(check()).rejects.toThrow();
    await write('{broken');
    await expect(check()).rejects.toThrow();
  });
});

describe('proxy server', () => {
  const listen = async (server: Server) => {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    cleanup.push(() => {
      server.closeAllConnections();
      server.close();
    });
    return (server.address() as AddressInfo).port;
  };
  const start = async () => {
    const target = await listen(createServer((_q, r) => r.end('reached')));
    const proxy = createEgressProxy(
      { allowedHosts: [], allowedPrivateHosts: [`target.test:${target}`] },
      () => undefined,
      resolvesTo('127.0.0.1'),
    );
    return { target, proxy: await listen(proxy) };
  };
  const connectStatus = (port: number, path: string) =>
    new Promise<number>((resolve, reject) => {
      const call = request({ port, method: 'CONNECT', path });
      call.on('connect', (reply, socket) => {
        socket.destroy();
        resolve(reply.statusCode!);
      });
      call.on('error', reject);
      call.end();
    });

  it('tunnels allowed and refuses other destinations', async () => {
    const { target, proxy } = await start();
    await expect(connectStatus(proxy, `target.test:${target}`)).resolves.toBe(200);
    await expect(connectStatus(proxy, `127.0.0.1:${target}`)).resolves.toBe(403);
    await expect(connectStatus(proxy, 'other.test:443')).resolves.toBe(403);
    await expect(connectStatus(proxy, 'user@target.test:443')).resolves.toBe(400);
  });

  it('forwards allowed plain HTTP and refuses the rest', async () => {
    const { target, proxy } = await start();
    const get = (path: string) =>
      new Promise<[number, string]>((resolve, reject) => {
        request({ port: proxy, path }, async (reply) => {
          let body = '';
          for await (const chunk of reply) body += chunk;
          resolve([reply.statusCode!, body]);
        })
          .on('error', reject)
          .end();
      });
    await expect(get(`http://target.test:${target}/`)).resolves.toEqual([200, 'reached']);
    expect((await get(`http://127.0.0.1:${target}/`))[0]).toBe(403);
    expect((await get('/etc/passwd'))[0]).toBe(400);
  });
});
