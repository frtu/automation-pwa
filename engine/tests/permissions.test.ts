import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Approval } from '../src/api/contract.ts';
import { ApprovalService } from '../src/permissions/approvals.ts';
import { AuditLog } from '../src/permissions/audit.ts';
import { NetworkGrantStore } from '../src/permissions/network-grants.ts';
import { networkAccessTool } from '../src/tools/network-access.ts';
import { ToolRegistry } from '../src/tools/registry.ts';
import type { ToolContext } from '../src/tools/tool.ts';
import { tempDir } from './support/harness.ts';

const sessionId = '7f1f4bd8-1111-4222-8333-444455556666';
let root: string;
let audit: AuditLog;

beforeEach(async () => {
  root = await tempDir();
  await mkdir(join(root, 'policy'));
  audit = new AuditLog(join(root, 'audit.jsonl'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const setup = (timeoutMs = 5000) => {
  const approvals = new ApprovalService(root, audit, timeoutMs);
  const registry = new ToolRegistry(approvals, audit);
  registry.register(networkAccessTool(new NetworkGrantStore(join(root, 'policy'), 60_000), 1));
  return { approvals, registry };
};
const context = (onPending: (a: Approval) => void, signal?: AbortSignal): ToolContext => ({
  sessionId,
  signal,
  onApprovalPending: onPending,
  onApprovalSettled: () => undefined,
});
const request = { host: 'api.example.com', reason: 'weather' };
const grants = () => readFile(join(root, 'policy/network-grants.json'), 'utf8').catch(() => 'none');

describe('tool registry', () => {
  it('denies and audits unknown tools', async () => {
    const { registry } = setup();
    await expect(registry.run('docker', {}, context(vi.fn()))).rejects.toThrow('Denied');
    expect(await readFile(join(root, 'audit.jsonl'), 'utf8')).toContain('tool.denied');
  });

  it('rejects duplicate registration', () => {
    const { registry } = setup();
    expect(() => registry.register(registry.list()[0]!)).toThrow('already registered');
  });

  it('runs an approval-required tool only after approval', async () => {
    const { approvals, registry } = setup();
    const run = registry.run(
      'request_network_access',
      request,
      context(async (approval) => {
        expect(await grants()).toBe('none');
        await approvals.decide(approval.id, 'approve');
      }),
    );
    await expect(run).resolves.toBeDefined();
    expect(await grants()).toContain('api.example.com');
  });

  it('does nothing after rejection', async () => {
    const { approvals, registry } = setup();
    const run = registry.run(
      'request_network_access',
      request,
      context((approval) => void approvals.decide(approval.id, 'reject')),
    );
    await expect(run).rejects.toThrow('rejected');
    expect(await grants()).toBe('none');
  });

  it('does nothing after a timeout or a stopped run', async () => {
    const timed = setup(20);
    await expect(
      timed.registry.run('request_network_access', request, context(vi.fn())),
    ).rejects.toThrow('did not answer');
    const abort = new AbortController();
    await expect(
      timed.registry.run(
        'request_network_access',
        request,
        context(() => abort.abort(), abort.signal),
      ),
    ).rejects.toThrow();
    expect(timed.approvals.list().map((a) => a.status)).toEqual(['expired', 'expired']);
    expect(await grants()).toBe('none');
  });

  it.each([
    'localhost',
    '192.168.1.1',
    '169.254.169.254',
    'nas.local',
    '*.com',
    'a.com:22',
    'nas',
    '0x7f.1',
  ])('denies %s without asking the owner', async (host) => {
    const { approvals, registry } = setup();
    const ask = vi.fn();
    await expect(
      registry.run('request_network_access', { host, reason: 'x' }, context(ask)),
    ).rejects.toThrow('Denied');
    expect(ask).not.toHaveBeenCalled();
    expect(approvals.list()).toEqual([]);
  });
});

describe('approvals', () => {
  it('accepts only the first of two racing decisions', async () => {
    const { approvals } = setup();
    let results: PromiseSettledResult<unknown>[] = [];
    const ask = { sessionId, tool: 't', action: 'a', reason: 'r', risk: 'low' as const };
    const outcome = await approvals.request(ask, async ({ id }) => {
      results = await Promise.allSettled([
        approvals.decide(id, 'reject'),
        approvals.decide(id, 'approve'),
      ]);
    });
    expect(outcome).toBe('rejected');
    await vi.waitFor(() => expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']));
  });

  it('expires pending requests on restart and keeps history', async () => {
    const { approvals } = setup();
    const ask = { sessionId, tool: 't', action: 'a', reason: 'r', risk: 'low' as const };
    await new Promise((pending) => void approvals.request(ask, pending));
    const next = new ApprovalService(root, audit, 5000);
    await next.load();
    expect(next.list()).toMatchObject([{ status: 'expired', action: 'a' }]);
    await expect(next.decide(next.list()[0]!.id, 'approve')).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});
