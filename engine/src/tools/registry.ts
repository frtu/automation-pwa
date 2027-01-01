import type { ApprovalService } from '../permissions/approvals.ts';
import type { AuditLog } from '../permissions/audit.ts';
import type { ToolContent, ToolContext, ToolSpec } from './tool.ts';

/**
 * The single gate between the agent and every tool. The agent runtime can only reach tools through
 * `run`, so permissions hold whatever the model or the runtime does.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, ToolSpec>();
  private readonly approvals: ApprovalService;
  private readonly audit: AuditLog;

  constructor(approvals: ApprovalService, audit: AuditLog) {
    this.approvals = approvals;
    this.audit = audit;
  }

  register(tool: ToolSpec): void {
    if (this.tools.has(tool.name)) throw new Error(`Tool ${tool.name} is already registered`);
    this.tools.set(tool.name, tool);
  }

  list(): ToolSpec[] {
    return [...this.tools.values()];
  }

  async run(name: string, params: unknown, context: ToolContext): Promise<ToolContent[]> {
    const { sessionId, signal } = context;
    const tool = this.tools.get(name);
    if (!tool) {
      await this.audit.record('tool.denied', { sessionId, tool: name, reason: 'unknown tool' });
      throw new Error('Denied: unknown tool.');
    }

    const decision = tool.permission(params);
    if (decision.level === 'denied') {
      await this.audit.record('tool.denied', { sessionId, tool: name, reason: decision.reason });
      throw new Error(`Denied by policy: ${decision.reason}`);
    }
    if (decision.level === 'approval') {
      const { action, reason, risk } = decision;
      const outcome = await this.approvals
        .request({ sessionId, tool: name, action, reason, risk }, context.onApprovalPending, signal)
        .finally(() => context.onApprovalSettled());
      if (outcome !== 'approved') {
        throw new Error(
          outcome === 'rejected'
            ? 'The owner rejected this request. Do not repeat it; continue without it.'
            : 'The owner did not answer in time. Continue without it.',
        );
      }
    }
    signal?.throwIfAborted();
    await this.audit.record('tool.allowed', { sessionId, tool: name, level: decision.level });
    return tool.execute(params, context);
  }
}
