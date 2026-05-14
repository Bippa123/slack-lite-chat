import { FormEvent, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';

export type MessageRow = {
  id: string;
  authorId: string;
  authorDisplayName: string;
  body: string;
  createdAt: string;
  channelId?: string;
  conversationId?: string;
};

export default function ChannelView() {
  const { channelId } = useParams();
  const { token } = useAuth();
  const [title, setTitle] = useState('');
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  async function load() {
    if (!token || !channelId) return;
    setError('');
    try {
      const meta = (await apiFetch(`/api/channels/${channelId}`, { token })) as {
        name: string;
      };
      setTitle(meta.name);
      const list = (await apiFetch(`/api/channels/${channelId}/messages?limit=80`, {
        token,
      })) as MessageRow[];
      setMessages(list);
      await apiFetch(`/api/read/channels/${channelId}`, { method: 'PUT', token });
      window.dispatchEvent(new Event('slack-lite:refresh'));
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込みに失敗しました');
    }
  }

  useEffect(() => {
    void load();
  }, [token, channelId]);

  useEffect(() => {
    function onRt(ev: Event) {
      const d = (ev as CustomEvent<{ message?: MessageRow }>).detail;
      const m = d?.message;
      if (!m?.channelId || m.channelId !== channelId) return;
      setMessages((prev) => {
        if (prev.some((x) => x.id === m.id)) return prev;
        return [...prev, m];
      });
      if (document.visibilityState === 'visible' && token && channelId) {
        void apiFetch(`/api/read/channels/${channelId}`, { method: 'PUT', token });
        window.dispatchEvent(new Event('slack-lite:refresh'));
      }
    }
    window.addEventListener('slack-lite:realtime', onRt as EventListener);
    return () => window.removeEventListener('slack-lite:realtime', onRt as EventListener);
  }, [channelId, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token || !channelId || !body.trim()) return;
    setError('');
    try {
      const m = (await apiFetch(`/api/channels/${channelId}/messages`, {
        method: 'POST',
        token,
        body: JSON.stringify({ body: body.trim() }),
      })) as MessageRow;
      setBody('');
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      await apiFetch(`/api/read/channels/${channelId}`, { method: 'PUT', token });
      window.dispatchEvent(new Event('slack-lite:refresh'));
    } catch (err) {
      setError(err instanceof Error ? err.message : '送信に失敗しました');
    }
  }

  return (
    <>
      <header
        style={{
          padding: '14px 20px',
          borderBottom: '1px solid var(--border)',
          fontWeight: 700,
        }}
      >
        <span style={{ color: 'var(--text-muted)' }}>#</span>
        {title || '…'}
      </header>
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
        {error ? (
          <p style={{ color: '#ff8b7a', marginTop: 0 }}>{error}</p>
        ) : null}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {messages.map((m) => (
            <li key={m.id} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, marginBottom: 2 }}>
                <strong>{m.authorDisplayName}</strong>
                <span style={{ color: 'var(--text-muted)', marginLeft: 8, fontSize: 12 }}>
                  {new Date(m.createdAt).toLocaleString('ja-JP')}
                </span>
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{m.body}</div>
            </li>
          ))}
        </ul>
        <div ref={bottomRef} />
      </div>
      <footer
        style={{
          padding: '12px 16px 16px',
          borderTop: '1px solid var(--border)',
          background: 'var(--bg)',
        }}
      >
        <form onSubmit={onSubmit} style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="メッセージを入力…（Enter で改行、送信ボタンで送信）"
            rows={2}
            style={{ flex: 1, resize: 'vertical', minHeight: 44, maxHeight: 160 }}
          />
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
            送信
          </button>
        </form>
      </footer>
    </>
  );
}
