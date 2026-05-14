import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';

type Member = { id: string; email: string; displayName: string };

export default function MembersPage() {
  const { token, user } = useAuth();
  const nav = useNavigate();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const list = (await apiFetch('/api/workspace/members', { token })) as Member[];
      setMembers(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込みに失敗しました');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function startDm(peerId: string) {
    if (!token || peerId === user?.id) return;
    setBusy(peerId);
    try {
      const conv = (await apiFetch('/api/conversations', {
        method: 'POST',
        token,
        body: JSON.stringify({ peerUserId: peerId }),
      })) as { id: string };
      window.dispatchEvent(new Event('slack-lite:refresh'));
      nav(`/dm/${conv.id}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'DM を開始できませんでした');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 720 }}>
      <h1 style={{ marginTop: 0, fontSize: '1.25rem' }}>メンバー</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
        相手を選んでダイレクトメッセージを開始します。
      </p>
      {error ? <p style={{ color: '#ff8b7a' }}>{error}</p> : null}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {members.map((m) => (
          <li
            key={m.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '10px 0',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>{m.displayName}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{m.email}</div>
            </div>
            {m.id === user?.id ? (
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>あなた</span>
            ) : (
              <button
                type="button"
                disabled={busy === m.id}
                onClick={() => void startDm(m.id)}
                style={{
                  padding: '0.4rem 0.75rem',
                  borderRadius: 6,
                  border: 'none',
                  background: 'var(--accent)',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                {busy === m.id ? '…' : 'DM を送る'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
