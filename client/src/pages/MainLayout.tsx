import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';

type ChannelRow = { id: string; name: string; unreadCount: number };
type ConvRow = {
  id: string;
  peer: { id: string; displayName: string } | null;
  unreadCount: number;
};

export default function MainLayout() {
  const { token, user, logout } = useAuth();
  const nav = useNavigate();
  const [channels, setChannels] = useState<ChannelRow[]>([]);
  const [conversations, setConversations] = useState<ConvRow[]>([]);

  const refreshLists = useCallback(async () => {
    if (!token) return;
    try {
      const [ch, co] = await Promise.all([
        apiFetch('/api/channels', { token }) as Promise<ChannelRow[]>,
        apiFetch('/api/conversations', { token }) as Promise<ConvRow[]>,
      ]);
      setChannels(ch);
      setConversations(co);
    } catch {
      /* ignore */
    }
  }, [token]);

  useEffect(() => {
    void refreshLists();
  }, [refreshLists]);

  useEffect(() => {
    function onRt() {
      void refreshLists();
    }
    window.addEventListener('slack-lite:refresh', onRt);
    return () => window.removeEventListener('slack-lite:refresh', onRt);
  }, [refreshLists]);

  useEffect(() => {
    if (!token) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(url);
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data as string) as { type?: string };
        if (data.type === 'message.created') {
          window.dispatchEvent(new CustomEvent('slack-lite:realtime', { detail: data }));
          window.dispatchEvent(new Event('slack-lite:refresh'));
        }
      } catch {
        /* ignore */
      }
    };
    return () => {
      ws.close();
    };
  }, [token]);

  function onLogout() {
    logout();
    nav('/login', { replace: true });
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <aside
        style={{
          width: 260,
          flexShrink: 0,
          background: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>メインワークスペース</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            {user?.displayName}
          </div>
        </div>
        <div style={{ padding: '12px 12px 6px', fontSize: 12, color: 'var(--text-muted)' }}>
          チャンネル
        </div>
        <nav style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px' }}>
          {channels.map((c) => (
            <NavLink
              key={c.id}
              to={`/channels/${c.id}`}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 6,
                color: 'var(--text)',
                textDecoration: 'none',
                background: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                fontSize: 14,
              })}
            >
              <span>
                <span style={{ color: 'var(--text-muted)' }}>#</span>
                {c.name}
              </span>
              {c.unreadCount > 0 ? (
                <span
                  style={{
                    background: 'var(--badge)',
                    color: '#fff',
                    fontSize: 11,
                    minWidth: 20,
                    height: 18,
                    lineHeight: '18px',
                    textAlign: 'center',
                    borderRadius: 9,
                    padding: '0 6px',
                  }}
                >
                  {c.unreadCount > 99 ? '99+' : c.unreadCount}
                </span>
              ) : null}
            </NavLink>
          ))}
          <NavLink
            to="/channels/new"
            style={({ isActive }) => ({
              display: 'block',
              padding: '6px 10px',
              marginTop: 4,
              borderRadius: 6,
              color: 'var(--link)',
              textDecoration: 'none',
              fontSize: 13,
              background: isActive ? 'rgba(255,255,255,0.06)' : 'transparent',
            })}
          >
            + チャンネルを作成
          </NavLink>

          <div
            style={{
              marginTop: 16,
              padding: '8px 4px 6px',
              fontSize: 12,
              color: 'var(--text-muted)',
            }}
          >
            ダイレクトメッセージ
          </div>
          {conversations.map((cv) => (
            <NavLink
              key={cv.id}
              to={`/dm/${cv.id}`}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 6,
                color: 'var(--text)',
                textDecoration: 'none',
                background: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                fontSize: 14,
              })}
            >
              <span>{cv.peer?.displayName ?? '不明'}</span>
              {cv.unreadCount > 0 ? (
                <span
                  style={{
                    background: 'var(--badge)',
                    color: '#fff',
                    fontSize: 11,
                    minWidth: 20,
                    height: 18,
                    lineHeight: '18px',
                    textAlign: 'center',
                    borderRadius: 9,
                    padding: '0 6px',
                  }}
                >
                  {cv.unreadCount > 99 ? '99+' : cv.unreadCount}
                </span>
              ) : null}
            </NavLink>
          ))}
          <NavLink
            to="/members"
            style={({ isActive }) => ({
              display: 'block',
              padding: '6px 10px',
              marginTop: 8,
              borderRadius: 6,
              color: 'var(--link)',
              textDecoration: 'none',
              fontSize: 13,
              background: isActive ? 'rgba(255,255,255,0.06)' : 'transparent',
            })}
          >
            メンバー一覧（DM）
          </NavLink>
        </nav>
        <div style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
          <button
            type="button"
            onClick={onLogout}
            style={{
              width: '100%',
              padding: '0.5rem',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--text-muted)',
            }}
          >
            ログアウト
          </button>
        </div>
      </aside>
      <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Outlet />
      </main>
    </div>
  );
}
