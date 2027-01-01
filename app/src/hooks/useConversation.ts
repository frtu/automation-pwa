import { useEffect, useReducer } from 'react';
import { api } from '../services/api.ts';
import {
  conversationReducer,
  initialConversation,
  type ConversationAction,
  type ConversationState,
} from '../stores/conversation.ts';
import type { StreamEvent } from '../types/api.ts';

const EVENT_TYPES: StreamEvent['type'][] = [
  'session.snapshot',
  'message.started',
  'message.delta',
  'message.completed',
  'agent.status',
  'tool.started',
  'tool.completed',
  'approval.required',
  'error',
];

/**
 * Follows one session. Mount with the session as `key`, so state never mixes between sessions.
 * Each connection begins with a snapshot, which makes reconnecting safe at any point.
 */
export function useConversation(
  sessionId: string,
  onEvent: (event: StreamEvent) => void,
): [ConversationState, (action: ConversationAction) => void] {
  const [state, dispatch] = useReducer(conversationReducer, initialConversation);

  useEffect(() => {
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      clearTimeout(retry);
      source = new EventSource(api.eventsUrl(sessionId));
      for (const type of EVENT_TYPES) {
        source.addEventListener(type, (message) => {
          // The browser's own connection errors share the name `error` but carry no data.
          if (!(message instanceof MessageEvent)) return;
          const event = JSON.parse(message.data as string) as StreamEvent;
          dispatch(event);
          onEvent(event);
        });
      }
      source.onerror = (event) => {
        if (event instanceof MessageEvent) return;
        dispatch({ type: 'connection', connection: 'lost' });
        // The browser retries dropped streams, but gives up after an HTTP error such as 502.
        if (source.readyState === EventSource.CLOSED) {
          void api.checkLogin().catch(() => undefined);
          retry = setTimeout(connect, 3000);
        }
      };
    };
    const reconnect = () => {
      // iOS suspends streams in the background without reporting an error.
      if (document.visibilityState !== 'visible') return;
      source.close();
      connect();
    };

    connect();
    document.addEventListener('visibilitychange', reconnect);
    window.addEventListener('online', reconnect);
    return () => {
      clearTimeout(retry);
      source.close();
      document.removeEventListener('visibilitychange', reconnect);
      window.removeEventListener('online', reconnect);
    };
  }, [sessionId, onEvent]);

  return [state, dispatch];
}
