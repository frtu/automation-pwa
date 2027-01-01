import { useState } from 'react';
import { ErrorNote } from '../components/ErrorNote.tsx';
import { api, messageOf } from '../services/api.ts';

export function Login({ onSuccess }: { onSuccess: () => void }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  return (
    <main className="login">
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setIsBusy(true);
          setError(null);
          try {
            await api.login(token.trim());
            onSuccess();
          } catch (e) {
            setError(messageOf(e));
            setIsBusy(false);
          }
        }}
      >
        <h1>Assistant</h1>
        <label htmlFor="token">Access token</label>
        <input
          id="token"
          type="password"
          autoComplete="current-password"
          required
          value={token}
          onChange={({ target }) => setToken(target.value)}
        />
        <p className="meta">ACCESS_TOKEN in runtime/.env on your server.</p>
        <ErrorNote text={error} />
        <button className="primary" disabled={isBusy}>
          Sign in
        </button>
      </form>
    </main>
  );
}
