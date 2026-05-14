import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';

export default function NewChannelPage() {
  const { token } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) nav('/login', { replace: true });
  }, [token, nav]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    try {
      const ch = (await apiFetch('/api/channels', {
        method: 'POST',
        token,
        body: JSON.stringify({ name }),
      })) as { id: string };
      window.dispatchEvent(new Event('slack-lite:refresh'));
      nav(`/channels/${ch.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '作成に失敗しました');
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 480 }}>
      <h1 style={{ marginTop: 0, fontSize: '1.25rem' }}>チャンネルを作成</h1>
      <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
        名前は小文字で保存されます（先頭の # は省略可）。
      </p>
      <form onSubmit={onSubmit}>
        <label style={{ display: 'block', marginBottom: 12, fontSize: 14 }}>
          チャンネル名
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            style={{ width: '100%', marginTop: 6 }}
          />
        </label>
        {error ? (
          <p style={{ color: '#ff8b7a', margin: '0 0 12px', fontSize: 14 }}>{error}</p>
        ) : null}
        <button
          type="submit"
          style={{
            padding: '0.55rem 1rem',
            border: 'none',
            borderRadius: 6,
            background: 'var(--accent)',
            color: '#fff',
            fontWeight: 600,
          }}
        >
          作成
        </button>
      </form>
    </div>
  );
}
