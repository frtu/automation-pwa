import { useCallback, useEffect, useState } from 'react';
import { ErrorNote } from '../components/ErrorNote.tsx';
import { Approvals } from '../features/approvals/Approvals.tsx';
import { Chat } from '../features/chat/Chat.tsx';
import { Files } from '../features/files/Files.tsx';
import { SessionList } from '../features/sessions/SessionList.tsx';
import { api, messageOf } from '../services/api.ts';
import type { Approval, SessionSummary, StreamEvent } from '../types/api.ts';

type View = 'sessions' | 'chat' | 'files' | 'approvals';
const POLL_MS = 15_000;

export function Home({ onSignedOut }: { onSignedOut: () => void }) {
  const [view, setView] = useState<View>('chat');
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refreshSessions = useCallback(
    () => api.listSessions().then(setSessions, () => undefined),
    [],
  );
  const refreshApprovals = useCallback(
    () => api.listApprovals().then(setApprovals, () => undefined),
    [],
  );

  const open = (id: string) => {
    setCurrentId(id);
    setView('chat');
  };
  const createSession = useCallback(async () => {
    try {
      const session = await api.createSession();
      setSessions((all) => [session, ...all]);
      setCurrentId(session.id);
      setView('chat');
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  // Start in the latest conversation, or in a new one for a first visit.
  useEffect(() => {
    let isCurrent = true;
    api.listSessions().then(
      (all) => {
        if (!isCurrent) return;
        setSessions(all);
        if (all[0]) setCurrentId(all[0].id);
        else void createSession();
      },
      (e: unknown) => isCurrent && setError(messageOf(e)),
    );
    return () => {
      isCurrent = false;
    };
  }, [createSession]);

  // Requests can come from any session, so they are polled as well as pushed.
  useEffect(() => {
    void refreshApprovals();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refreshApprovals();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refreshApprovals]);

  const onEvent = useCallback(
    (event: StreamEvent) => {
      if (event.type === 'agent.status' || event.type === 'session.snapshot') {
        void refreshSessions();
        void refreshApprovals();
      }
    },
    [refreshSessions, refreshApprovals],
  );

  const pendingCount = approvals.filter((a) => a.status === 'pending').length;
  const tab = (target: View, label: string) => (
    <button
      className={`tab-${target}`}
      aria-current={view === target ? 'page' : undefined}
      onClick={() => setView(target)}
    >
      {label}
    </button>
  );

  return (
    <div className="shell" data-view={view}>
      <nav aria-label="Main">
        {tab('sessions', 'History')}
        {tab('chat', 'Chat')}
        {tab('files', 'Files')}
        {tab('approvals', pendingCount ? `Approvals (${pendingCount})` : 'Approvals')}
      </nav>
      <aside aria-label="Conversations">
        <header>
          <h1>Conversations</h1>
          <button className="primary" onClick={() => void createSession()}>
            New
          </button>
        </header>
        <SessionList sessions={sessions} currentId={currentId} onSelect={open} />
        <button
          className="quiet"
          onClick={() =>
            void api.logout().then(onSignedOut, (e: unknown) => setError(messageOf(e)))
          }
        >
          Sign out
        </button>
      </aside>
      <main>
        <ErrorNote text={error} onDismiss={() => setError(null)} />
        {/* The chat stays mounted on other views, which keeps the stream and the draft. */}
        {currentId && (
          <div className="view" hidden={view === 'files' || view === 'approvals'}>
            <Chat
              key={currentId}
              sessionId={currentId}
              onEvent={onEvent}
              onShowApprovals={() => setView('approvals')}
            />
          </div>
        )}
        {view === 'files' && <Files />}
        {view === 'approvals' && <Approvals approvals={approvals} onChanged={refreshApprovals} />}
      </main>
    </div>
  );
}
