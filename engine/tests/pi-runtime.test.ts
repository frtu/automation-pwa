import { describe, expect, it } from 'vitest';
import { compactionReserve } from '../src/agents/pi-runtime.ts';
import { classifyFailure } from '../src/agents/provider-failure.ts';

describe('provider failures', () => {
  it.each([
    ['authentication', '401 {"error":{"type":"authentication_error"}}'],
    ['authentication', '403 {"error":{"type":"permission_error"}}'],
    ['billing', '400 {"error":{"message":"Your credit balance is too low to access the API"}}'],
    ['billing', '402 {"error":{"type":"billing_error"}}'],
    ['model_not_found', '404 {"error":{"type":"not_found_error"}}'],
    ['rate_limit', '429 {"error":{"type":"rate_limit_error"}}'],
    ['overloaded', '529 {"error":{"type":"overloaded_error"}}'],
    ['overloaded', '{"type":"error","error":{"type":"overloaded_error"}}'],
    ['unreachable', 'Connection error.'],
    ['unknown', '400 {"error":{"type":"invalid_request_error"}}'],
    ['unknown', 'Something else'],
  ])('reports %s for %s', (reason, detail) => {
    expect(classifyFailure(detail)).toBe(reason);
  });

  it('recognizes a refusal by its stop reason', () => {
    expect(classifyFailure('Any explanation', 'refusal')).toBe('refusal');
  });
});

describe('compaction', () => {
  it('starts at the configured size when the window is larger', () => {
    expect(1_000_000 - compactionReserve(1_000_000, 180_000)).toBe(180_000);
  });

  it('keeps room for an answer in a smaller window', () => {
    expect(compactionReserve(128_000, 180_000)).toBe(16_384);
  });
});
