import { FormEvent, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';

export default function LoginPage() {
  const { setAuth } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = (await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })) as { token: string; user: { id: string; email: string; displayName: string } };
      setAuth(res.token, res.user);
      nav(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ログインに失敗しました');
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
        <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.35rem' }}>ログイン</h1>
        <p style={{ margin: '0 0 1.5rem', color: 'var(--text-muted)', fontSize: 14 }}>
          Slack簡易版 — チーム内チャット
        </p>
        <form onSubmit={onSubmit}>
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
            パスワード
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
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
            {loading ? '送信中…' : 'ログイン'}
          </button>
        </form>
        <p style={{ marginTop: '1.25rem', fontSize: 14, color: 'var(--text-muted)' }}>
          アカウントをお持ちでない方は <Link to="/register">新規登録</Link>
        </p>
      </div>
    </div>
  );
}
