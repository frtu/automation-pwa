import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/config.ts';

const valid = { ACCESS_TOKEN: 'x'.repeat(32), LLM_MODEL: 'm', LLM_API_KEY: 'key' };

describe('configuration', () => {
  it('applies defaults', () => {
    expect(loadConfig(valid)).toMatchObject({
      PORT: 8787,
      LLM_PROVIDER: 'anthropic',
      LLM_EFFORT: 'medium',
      LLM_COMPACT_AT_TOKENS: 180_000,
    });
  });

  it.each([
    ['ACCESS_TOKEN', { ...valid, ACCESS_TOKEN: 'short' }],
    ['LLM_MODEL', { ...valid, LLM_MODEL: '' }],
    ['LLM_API_KEY', { ...valid, LLM_API_KEY: ' ' }],
    ['LLM_BASE_URL', { ...valid, LLM_PROVIDER: 'custom', LLM_BASE_URL: '' }],
    ['LLM_EFFORT', { ...valid, LLM_EFFORT: 'extreme' }],
    ['PORT', { ...valid, PORT: 'abc' }],
  ])('rejects an invalid %s', (name, env) => {
    expect(() => loadConfig(env)).toThrow(name);
  });

  it('never puts values in the error', () => {
    expect(() => loadConfig({ ...valid, ACCESS_TOKEN: 'hunter2' })).toThrow(
      expect.not.objectContaining({ message: expect.stringContaining('hunter2') }),
    );
  });
});
