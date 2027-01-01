import { formatTime } from '../../components/format.ts';
import type { SessionSummary } from '../../types/api.ts';

interface Props {
  sessions: SessionSummary[];
  currentId: string | null;
  onSelect: (id: string) => void;
}

export function SessionList({ sessions, currentId, onSelect }: Props) {
  if (sessions.length === 0) return <p className="empty">No conversations yet.</p>;
  return (
    <ul className="sessions">
      {sessions.map((session) => (
        <li key={session.id}>
          <button
            aria-current={session.id === currentId ? 'true' : undefined}
            onClick={() => onSelect(session.id)}
          >
            <span className="title">{session.title}</span>
            <span className="meta">
              {session.status === 'idle' ? formatTime(session.updatedAt) : 'Working…'}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
