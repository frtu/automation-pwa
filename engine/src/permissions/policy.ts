import type { Approval } from '../api/contract.ts';

/** Outcome of evaluating a tool's permission rule for one concrete call. */
export type PermissionDecision =
  | { level: 'automatic' }
  | { level: 'approval'; action: string; reason: string; risk: Approval['risk'] }
  | { level: 'denied'; reason: string };

export const automatic = (): PermissionDecision => ({ level: 'automatic' });
