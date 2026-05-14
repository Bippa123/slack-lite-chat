import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';

export default function RegisterPage() {
  const { setAuth } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = (await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, displayName }),
      })) as { token: string; user: { id: string; email: string; displayName: string } };
      setAuth(res.token, res.user);
      nav('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登録に失敗しました');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          background: 'var(--bg-sidebar)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '2rem',
        }}
      >
        <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.35rem' }}>新規登録</h1>
        <p style={{ margin: '0 0 1.5rem', color: 'var(--text-muted)', fontSize: 14 }}>
          ワークスペース「メインワークスペース」に参加します
        </p>
        <form onSubmit={onSubmit}>
          <label style={{ display: 'block', marginBottom: 12, fontSize: 14 }}>
            表示名
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={1}
              maxLength={64}
              style={{ width: '100%', marginTop: 6 }}
            />
          </label>
          <label style={{ display: 'block', marginBottom: 12, fontSize: 14 }}>
            メールアドレス
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              style={{ width: '100%', marginTop: 6 }}
            />
          </label>
          <label style={{ display: 'block', marginBottom: 16, fontSize: 14 }}>
            パスワード（6文字以上）
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              style={{ width: '100%', marginTop: 6 }}
            />
          </label>
          {error ? (
            <p style={{ color: '#ff8b7a', margin: '0 0 12px', fontSize: 14 }}>{error}</p>
          ) : null}
          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '0.65rem',
              border: 'none',
              borderRadius: 6,
              background: 'var(--accent)',
              color: '#fff',
              fontWeight: 600,
            }}
          >
            {loading ? '送信中…' : '登録してはじめる'}
          </button>
        </form>
        <p style={{ marginTop: '1.25rem', fontSize: 14, color: 'var(--text-muted)' }}>
          既にアカウントがある方は <Link to="/login">ログイン</Link>
        </p>
      </div>
    </div>
  );
}
