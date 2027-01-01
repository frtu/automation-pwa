import { useLayoutEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import { ErrorNote } from '../../components/ErrorNote.tsx';
import { useConversation } from '../../hooks/useConversation.ts';
import { api } from '../../services/api.ts';
import type { ConversationState } from '../../stores/conversation.ts';
import type { ChatMessage, StreamEvent } from '../../types/api.ts';
import { Composer } from './Composer.tsx';

interface Props {
  sessionId: string;
  onEvent: (event: StreamEvent) => void;
  onShowApprovals: () => void;
}

export function Chat({ sessionId, onEvent, onShowApprovals }: Props) {
  const [state, dispatch] = useConversation(sessionId, onEvent);
  const scroller = useRef<HTMLDivElement>(null);
  const isPinned = useRef(true);

  // Follow new text unless the reader scrolled up.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && isPinned.current) element.scrollTop = element.scrollHeight;
  }, [state.messages, state.partial, state.status]);

  const isEmpty = state.messages.length === 0 && !state.partial;
  return (
    <section className="chat" aria-label="Conversation">
      <div
        className="messages"
        ref={scroller}
        onScroll={({ currentTarget: e }) => {
          isPinned.current = e.scrollHeight - e.scrollTop - e.clientHeight < 80;
        }}
      >
        {isEmpty && state.connection === 'online' && (
          <p className="empty">
            Ask a question, or attach a file and say what you need. Results that are files appear
            under Files.
          </p>
        )}
        {state.messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
        {state.partial && (
          <article className="message assistant">
            <AssistantText text={state.partial.text} />
          </article>
        )}
      </div>
      <ErrorNote text={state.error} onDismiss={() => dispatch({ type: 'dismiss-error' })} />
      <StatusLine state={state} onShowApprovals={onShowApprovals} />
      <Composer
        isBusy={state.status !== 'idle'}
        isOnline={state.connection === 'online'}
        onSend={async (text, fileIds) => {
          isPinned.current = true;
          await api.sendMessage(sessionId, text, fileIds);
        }}
        onStop={() => api.abort(sessionId)}
      />
    </section>
  );
}

function Message({ message }: { message: ChatMessage }) {
  return (
    <article className={`message ${message.role}`}>
      {message.role === 'assistant' ? (
        <AssistantText text={message.text} />
      ) : (
        <p className="plain">{message.text}</p>
      )}
      {message.attachments.length > 0 && (
        <ul className="attachments" aria-label="Attached files">
          {message.attachments.map((name, index) => (
            <li key={index}>{name}</li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** Raw HTML is not rendered, and images are dropped: their URLs could carry data out. */
function AssistantText({ text }: { text: string }) {
  return (
    <Markdown
      disallowedElements={['img']}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {text}
    </Markdown>
  );
}

const TOOL_TEXT: Record<string, string> = {
  bash: 'Running a command',
  read: 'Reading a file',
  write: 'Writing a file',
  edit: 'Editing a file',
  request_network_access: 'Asking for network access',
};

function StatusLine({
  state,
  onShowApprovals,
}: {
  state: ConversationState;
  onShowApprovals: () => void;
}) {
  if (state.connection !== 'online') {
    return (
      <p className="status" role="status">
        {state.connection === 'lost' ? 'Connection lost. Reconnecting…' : 'Connecting…'}
      </p>
    );
  }
  if (state.status === 'waiting_approval') {
    return (
      <p className="status" role="status">
        Waiting for your approval. <button onClick={onShowApprovals}>Review</button>
      </p>
    );
  }
  const tool = state.activeTools.at(-1)?.tool;
  return (
    <p className="status" role="status">
      {state.status === 'running' && `${tool ? (TOOL_TEXT[tool] ?? 'Using a tool') : 'Working'}…`}
    </p>
  );
}
