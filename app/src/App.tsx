import { useCallback, useEffect, useState } from 'react';
import { Home } from './pages/Home.tsx';
import { Login } from './pages/Login.tsx';
import { api, ApiError, setUnauthorizedHandler } from './services/api.ts';

type Auth = 'checking' | 'signed-in' | 'signed-out' | 'unreachable';

export function App() {
  const [auth, setAuth] = useState<Auth>('checking');

  const check = useCallback(
    () =>
      api.checkLogin().then(
        () => setAuth('signed-in'),
        (e: unknown) =>
          setAuth(e instanceof ApiError && e.status === 401 ? 'signed-out' : 'unreachable'),
      ),
    [],
  );
  useEffect(() => {
    setUnauthorizedHandler(() => setAuth('signed-out'));
    void check();
    const onOnline = () => void check();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [check]);

  if (auth === 'signed-in') return <Home onSignedOut={() => setAuth('signed-out')} />;
  if (auth === 'signed-out') return <Login onSuccess={() => setAuth('signed-in')} />;
  return (
    <main className="login">
      {auth === 'checking' ? (
        <p role="status">Connecting…</p>
      ) : (
        <div>
          <h1>You are offline</h1>
          <p>Your assistant cannot be reached. Conversations are not stored on this device.</p>
          <button className="primary" onClick={() => void check()}>
            Try again
          </button>
        </div>
      )}
    </main>
  );
}
