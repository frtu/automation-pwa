import type { ChatMessage, RunStatus, StreamEvent } from '../types/api.ts';

export type Connection = 'connecting' | 'online' | 'lost';

export interface ConversationState {
  connection: Connection;
  status: RunStatus;
  messages: ChatMessage[];
  partial: { messageId: string; text: string } | null;
  /** Tool running now, for the status line. */
  activeTools: { id: string; tool: string }[];
  error: string | null;
}

export type ConversationAction =
  StreamEvent | { type: 'connection'; connection: Connection } | { type: 'dismiss-error' };

export const initialConversation: ConversationState = {
  connection: 'connecting',
  status: 'idle',
  messages: [],
  partial: null,
  activeTools: [],
  error: null,
};

/** Folds stream events into what the chat shows. A snapshot always replaces everything. */
export function conversationReducer(
  state: ConversationState,
  action: ConversationAction,
): ConversationState {
  switch (action.type) {
    case 'connection':
      return { ...state, connection: action.connection };
    case 'dismiss-error':
      return { ...state, error: null };
    case 'session.snapshot':
      return {
        ...state,
        connection: 'online',
        status: action.status,
        messages: action.messages,
        partial: action.partial,
        activeTools: [],
      };
    case 'message.started':
      return { ...state, partial: { messageId: action.messageId, text: '' } };
    case 'message.delta':
      if (state.partial?.messageId !== action.messageId) return state;
      return {
        ...state,
        partial: { ...state.partial, text: state.partial.text + action.delta },
      };
    case 'message.completed':
      return {
        ...state,
        messages: [...state.messages, action.message],
        partial: state.partial?.messageId === action.message.id ? null : state.partial,
      };
    case 'agent.status':
      return {
        ...state,
        status: action.status,
        // A new run clears the previous error; an ended run leaves nothing half-shown.
        error: action.status === 'running' && state.status === 'idle' ? null : state.error,
        ...(action.status === 'idle' ? { partial: null, activeTools: [] } : {}),
      };
    case 'tool.started':
      return {
        ...state,
        activeTools: [...state.activeTools, { id: action.toolCallId, tool: action.tool }],
      };
    case 'tool.completed':
      return { ...state, activeTools: state.activeTools.filter((t) => t.id !== action.toolCallId) };
    case 'approval.required':
      return state;
    case 'error':
      return { ...state, error: action.message, partial: null };
  }
}
