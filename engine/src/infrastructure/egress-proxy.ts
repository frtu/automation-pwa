/**
 * Entry point of the egress proxy containers: the only route from internal networks to the outside.
 * A destination must be allowlisted, and must resolve to public addresses only. The connection goes
 * to the very address that was checked, so DNS rebinding cannot redirect it.
 */
import { lookup } from 'node:dns/promises';
import {
  createServer,
  request as httpRequest,
  type OutgoingHttpHeaders,
  type Server,
} from 'node:http';
import { connect, type Socket } from 'node:net';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { GRANTS_FILE, NetworkGrants } from '../permissions/network-grants.ts';
import { readJson } from './json-file.ts';
import { isPublicAddress } from './network-address.ts';

const CONNECT_TIMEOUT_MS = 10_000;
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;

export interface EgressPolicy {
  /** `host`, `host:port` or `*.host`. The port defaults to 443. */
  allowedHosts: string[];
  /** Exact `host:port` entries that may resolve to private addresses, for a local model server. */
  allowedPrivateHosts: string[];
  /** Folder with owner-approved temporary grants. */
  grantsDir?: string | undefined;
}

type Resolver = (host: string) => Promise<string[]>;

export const parseList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

const resolveAll: Resolver = async (host) =>
  (await lookup(host, { all: true, order: 'ipv4first' })).map(({ address }) => address);

/** Returns the address to dial, or throws with the reason for refusing. */
export async function authorize(
  policy: EgressPolicy,
  rawHost: string,
  port: number,
  resolve: Resolver = resolveAll,
): Promise<string> {
  const host = rawHost.toLowerCase().replace(/\.$/, '');
  const isPrivateAllowed = policy.allowedPrivateHosts.includes(`${host}:${port}`);
  const isListed = policy.allowedHosts.some((entry) => {
    const [pattern = '', entryPort = '443'] = entry.split(':');
    if (Number(entryPort) !== port) return false;
    return pattern.startsWith('*.') ? host.endsWith(pattern.slice(1)) : host === pattern;
  });
  if (!isPrivateAllowed && !isListed && !(port === 443 && (await isGranted(policy, host)))) {
    throw new Error('host not allowed');
  }
  const addresses = await resolve(host);
  const [first] = addresses;
  if (!first) throw new Error('host not found');
  if (!isPrivateAllowed && !addresses.every(isPublicAddress)) {
    throw new Error('address not public');
  }
  return first;
}

async function isGranted(policy: EgressPolicy, host: string): Promise<boolean> {
  if (!policy.grantsDir) return false;
  // An unreadable or invalid file grants nothing.
  const grants = await readJson(join(policy.grantsDir, GRANTS_FILE), NetworkGrants).catch(() => []);
  const now = new Date().toISOString();
  return (grants ?? []).some((grant) => grant.host === host && grant.expiresAt > now);
}

export function createEgressProxy(
  policy: EgressPolicy,
  log: (line: string) => void = console.log,
  resolve: Resolver = resolveAll,
): Server {
  const check = async (host: string, port: number): Promise<string> => {
    try {
      const address = await authorize(policy, host, port, resolve);
      log(`allow ${JSON.stringify(host)}:${port}`);
      return address;
    } catch (error) {
      log(`deny ${JSON.stringify(host)}:${port} ${error instanceof Error ? error.message : ''}`);
      throw error;
    }
  };

  // Plain HTTP with an absolute URL.
  const server = createServer(async (request, response) => {
    if (request.url === '/health') {
      response.end('ok');
      return;
    }
    const url = URL.parse(request.url ?? '');
    const refuse = (status: number, text: string) => {
      if (response.headersSent) response.destroy();
      else response.writeHead(status, { 'content-type': 'text/plain' }).end(`${text}\n`);
    };
    if (url?.protocol !== 'http:') return refuse(400, 'Proxy requests only');
    const port = Number(url.port || 80);
    let address: string;
    try {
      address = await check(url.hostname, port);
    } catch {
      return refuse(403, 'Blocked by egress policy');
    }
    const headers: OutgoingHttpHeaders = { ...request.headers, host: url.host };
    delete headers['proxy-connection'];
    delete headers['proxy-authorization'];
    const upstream = httpRequest(
      { host: address, port, method: request.method, path: url.pathname + url.search, headers },
      (reply) => {
        response.writeHead(reply.statusCode ?? 502, reply.headers);
        reply.pipe(response);
        reply.on('error', () => response.destroy());
      },
    );
    upstream.setTimeout(IDLE_TIMEOUT_MS, () => upstream.destroy());
    upstream.on('error', () => refuse(502, 'Upstream unreachable'));
    response.on('close', () => upstream.destroy());
    request.pipe(upstream);
  });

  server.on('connect', async (request, client: Duplex, head: Buffer) => {
    client.on('error', () => client.destroy());
    const refuse = (status: string) =>
      client.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    const target = /^(\[[0-9a-f:.]+\]|[^:[\]/@\s]+):(\d{1,5})$/i.exec(request.url ?? '');
    if (!target?.[1] || !target[2]) return refuse('400 Bad Request');
    const port = Number(target[2]);
    let address: string;
    try {
      address = await check(target[1].replace(/^\[|\]$/g, ''), port);
    } catch {
      return refuse('403 Forbidden');
    }
    const upstream: Socket = connect({ host: address, port });
    let isConnected = false;
    upstream.setTimeout(CONNECT_TIMEOUT_MS, () => upstream.destroy());
    upstream.on('connect', () => {
      isConnected = true;
      upstream.setTimeout(IDLE_TIMEOUT_MS);
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      upstream.write(head);
      upstream.pipe(client);
      client.pipe(upstream);
    });
    upstream.on('error', () => undefined);
    upstream.on('close', () => (isConnected ? client.destroy() : refuse('502 Bad Gateway')));
    client.on('close', () => upstream.destroy());
  });
  return server;
}

if (import.meta.main) {
  const server = createEgressProxy({
    allowedHosts: parseList(process.env['ALLOWED_HOSTS']),
    allowedPrivateHosts: parseList(process.env['ALLOWED_PRIVATE_HOSTS']),
    grantsDir: process.env['GRANTS_DIR'],
  });
  server.listen(3128, '0.0.0.0', () => console.log('Egress proxy ready'));
  process.on('SIGTERM', () => process.exit(0));
}
