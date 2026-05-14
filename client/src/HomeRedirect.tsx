import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from './api';
import { useAuth } from './auth';

export function HomeRedirect() {
  const { token } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const list = (await apiFetch('/api/channels', { token })) as {
          id: string;
        }[];
        if (cancelled) return;
        const first = list[0]?.id;
        if (first) nav(`/channels/${first}`, { replace: true });
        else nav('/channels/new', { replace: true });
      } catch {
        if (!cancelled) nav('/login', { replace: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, nav]);

  return (
    <div style={{ padding: 24, color: 'var(--text-muted)' }}>読み込み中…</div>
  );
}
