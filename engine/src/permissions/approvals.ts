import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { z } from 'zod';
import { Approval } from '../api/contract.ts';
import { AppError, notFound } from '../infrastructure/errors.ts';
import { readJson, writeJson } from '../infrastructure/json-file.ts';
import type { AuditLog } from './audit.ts';

const MAX_HISTORY = 500;

export type ApprovalRequest = Pick<Approval, 'sessionId' | 'tool' | 'action' | 'reason' | 'risk'>;
type FinalStatus = Exclude<Approval['status'], 'pending'>;

/** Stores approval requests and lets a tool call wait for the owner's decision. */
export class ApprovalService {
  private readonly path: string;
  private readonly audit: AuditLog;
  private readonly timeoutMs: number;
  private approvals: Approval[] = [];
  private readonly waiting = new Map<string, (status: FinalStatus) => void>();
  private writes: Promise<void> = Promise.resolve();

  constructor(dataDir: string, audit: AuditLog, timeoutMs: number) {
    this.path = join(dataDir, 'approvals.json');
    this.audit = audit;
    this.timeoutMs = timeoutMs;
  }

  /** Loads history. Requests left pending by a previous process can never resume, so they expire. */
  async load(): Promise<void> {
    this.approvals = (await readJson(this.path, z.array(Approval))) ?? [];
    for (const approval of this.approvals) {
      if (approval.status === 'pending') await this.finish(approval, 'expired');
    }
  }

  list(): Approval[] {
    return [...this.approvals].reverse();
  }

  /** Resolves with the outcome. The request is on disk before the owner is notified. */
  async request(
    request: ApprovalRequest,
    onPending: (approval: Approval) => void,
    signal?: AbortSignal,
  ): Promise<FinalStatus> {
    const approval: Approval = {
      ...request,
      id: randomUUID(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      decidedAt: null,
    };
    this.approvals.push(approval);
    const pending = this.approvals.filter((a) => a.status === 'pending');
    const settled = this.approvals.filter((a) => a.status !== 'pending').slice(-MAX_HISTORY);
    this.approvals = [...settled, ...pending];
    await this.save();
    await this.audit.record('approval.requested', { ...approval });

    const outcome = new Promise<FinalStatus>((resolve) => this.waiting.set(approval.id, resolve));
    const expire = () => void this.finish(approval, 'expired').catch(() => undefined);
    const timer = setTimeout(expire, this.timeoutMs);
    signal?.addEventListener('abort', expire, { once: true });
    if (signal?.aborted) expire();
    else onPending({ ...approval });
    try {
      return await outcome;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', expire);
    }
  }

  async decide(id: string, decision: 'approve' | 'reject'): Promise<Approval> {
    const approval = this.approvals.find((candidate) => candidate.id === id);
    if (!approval) throw notFound('Approval');
    if (approval.status !== 'pending') {
      throw new AppError(409, 'already_decided', 'This request is no longer pending.');
    }
    await this.finish(approval, decision === 'approve' ? 'approved' : 'rejected');
    return { ...approval };
  }

  private async finish(approval: Approval, status: FinalStatus): Promise<void> {
    if (approval.status !== 'pending') return;
    // Synchronous transition: of two racing decisions, only the first gets here.
    approval.status = status;
    approval.decidedAt = new Date().toISOString();
    let recorded = false;
    try {
      await this.save();
      await this.audit.record('approval.decided', { id: approval.id, status });
      recorded = true;
    } finally {
      // An approval that could not be recorded must not take effect.
      this.waiting.get(approval.id)?.(recorded ? status : 'expired');
      this.waiting.delete(approval.id);
    }
  }

  private save(): Promise<void> {
    const snapshot = structuredClone(this.approvals);
    this.writes = this.writes.catch(() => undefined).then(() => writeJson(this.path, snapshot));
    return this.writes;
  }
}
