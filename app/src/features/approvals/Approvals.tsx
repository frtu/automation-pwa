import { useState } from 'react';
import { ErrorNote } from '../../components/ErrorNote.tsx';
import { formatTime } from '../../components/format.ts';
import { api, messageOf } from '../../services/api.ts';
import type { Approval } from '../../types/api.ts';

const OUTCOME = { approved: 'Approved', rejected: 'Rejected', expired: 'Expired', pending: '' };

interface Props {
  approvals: Approval[];
  onChanged: () => Promise<unknown>;
}

export function Approvals({ approvals, onChanged }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    setBusyId(id);
    setError(null);
    try {
      await api.decide(id, decision);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      await onChanged();
      setBusyId(null);
    }
  };

  const pending = approvals.filter((a) => a.status === 'pending');
  const decided = approvals.filter((a) => a.status !== 'pending');
  return (
    <section className="page" aria-label="Approvals">
      <header>
        <h1>Approvals</h1>
      </header>
      <ErrorNote text={error} onDismiss={() => setError(null)} />
      {pending.length === 0 && <p className="empty">Nothing is waiting for you.</p>}
      {pending.map((approval) => (
        <article className="approval" key={approval.id}>
          <h2>{approval.action}</h2>
          <p>
            <strong>Risk: {approval.risk}.</strong> Anything the assistant can read could be sent to
            this destination.
          </p>
          {/* The model wrote this text, so it is presented as a claim. */}
          <p>The assistant says: “{approval.reason || 'No reason given'}”</p>
          <div className="actions">
            <button disabled={busyId !== null} onClick={() => void decide(approval.id, 'reject')}>
              Reject
            </button>
            <button
              className="primary"
              disabled={busyId !== null}
              onClick={() => void decide(approval.id, 'approve')}
            >
              Approve
            </button>
          </div>
        </article>
      ))}
      {decided.length > 0 && (
        <section>
          <h2>History</h2>
          <ul className="rows">
            {decided.map((approval) => (
              <li key={approval.id}>
                <div>
                  <span className="title">{approval.action}</span>
                  <span className="meta">
                    {OUTCOME[approval.status]},{' '}
                    {formatTime(approval.decidedAt ?? approval.createdAt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
