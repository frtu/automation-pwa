import type { FailureReason } from './runtime.ts';

/** Classifies a provider failure. Provider SDKs start the message with the HTTP status, if any. */
export function classifyFailure(detail: string, stopReason?: string): FailureReason {
  if (stopReason === 'refusal') return 'refusal';
  const status = Number(/^(\d{3})\b/.exec(detail)?.[1]);
  // Anthropic reports an empty balance as a plain 400.
  if (status === 402 || (status === 400 && /credit balance is too low/i.test(detail))) {
    return 'billing';
  }
  if (status === 401 || status === 403) return 'authentication';
  if (status === 404) return 'model_not_found';
  if (status === 429) return 'rate_limit';
  if (status >= 500 || /overloaded_error/.test(detail)) return 'overloaded';
  if (!status && /connection error|fetch failed|timed out|ECONN|ENOTFOUND/i.test(detail)) {
    return 'unreachable';
  }
  return 'unknown';
}
