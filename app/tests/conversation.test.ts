import { describe, expect, it } from 'vitest';
import {
  conversationReducer,
  initialConversation,
  type ConversationAction,
} from '../src/stores/conversation.ts';
import type { ChatMessage } from '../src/types/api.ts';

const message = (id: string, text: string): ChatMessage => ({
  id,
  role: 'assistant',
  text,
  attachments: [],
  createdAt: '2027-01-01T00:00:00.000Z',
});
const play = (...actions: ConversationAction[]) =>
  actions.reduce(conversationReducer, initialConversation);

describe('conversation reducer', () => {
  it('assembles a streamed message and replaces it with the final one', () => {
    const streaming = play(
      { type: 'message.started', messageId: 'a' },
      { type: 'message.delta', messageId: 'a', delta: 'Hel' },
      { type: 'message.delta', messageId: 'a', delta: 'lo' },
    );
    expect(streaming.partial?.text).toBe('Hello');
    const done = conversationReducer(streaming, {
      type: 'message.completed',
      message: message('a', 'Hello'),
    });
    expect(done.partial).toBeNull();
    expect(done.messages.map((m) => m.text)).toEqual(['Hello']);
  });

  it('does not duplicate anything when a snapshot follows a reconnect', () => {
    const state = play(
      { type: 'message.completed', message: message('live', 'One') },
      { type: 'message.started', messageId: 'b' },
      { type: 'message.delta', messageId: 'b', delta: 'Tw' },
      { type: 'connection', connection: 'lost' },
      {
        type: 'session.snapshot',
        status: 'running',
        messages: [message('stored', 'One')],
        partial: { messageId: 'b', text: 'Two thr' },
      },
      { type: 'message.delta', messageId: 'b', delta: 'ee' },
    );
    expect(state.connection).toBe('online');
    expect(state.messages).toHaveLength(1);
    expect(state.partial?.text).toBe('Two three');
  });

  it('shows an error until the next run and leaves no leftovers when idle', () => {
    const failed = play(
      { type: 'agent.status', status: 'running' },
      { type: 'message.started', messageId: 'a' },
      { type: 'tool.started', toolCallId: 't', tool: 'bash' },
      { type: 'error', code: 'agent_failed', message: 'Failed' },
      { type: 'agent.status', status: 'idle' },
    );
    expect(failed).toMatchObject({ error: 'Failed', partial: null, activeTools: [] });
    expect(
      conversationReducer(failed, { type: 'agent.status', status: 'running' }).error,
    ).toBeNull();
  });
});
