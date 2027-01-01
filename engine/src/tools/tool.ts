import type { Approval } from '../api/contract.ts';
import type { PermissionDecision } from '../permissions/policy.ts';

export type ToolContent =
  { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

export interface ToolContext {
  sessionId: string;
  signal: AbortSignal | undefined;
  onApprovalPending(approval: Approval): void;
  onApprovalSettled(): void;
}

/** Everything the platform must know about a tool before the agent may call it. */
export interface ToolSpec {
  name: string;
  label: string;
  description: string;
  /** JSON Schema shown to the model and used to validate its arguments. */
  inputSchema: Record<string, unknown>;
  /** Optional normalization of raw model arguments before schema validation. */
  prepare?: (raw: unknown) => unknown;
  /** Permission rule, evaluated by Engine code for every call. */
  permission(params: unknown): PermissionDecision;
  /** Runs only once permitted. Throwing reports a failed call to the agent. */
  execute(params: unknown, context: ToolContext): Promise<ToolContent[]>;
}
