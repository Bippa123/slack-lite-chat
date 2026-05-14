import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import type { MessageRow } from './ChannelView';

export default function DmView() {
  const { conversationId } = useParams();
  const { token } = useAuth();
  const [peerName, setPeerName] = useState('');
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const cid = useMemo(() => conversationId ?? '', [conversationId]);

  async function load() {
    if (!token || !cid) return;
    setError('');
    try {
      const list = (await apiFetch(`/api/conversations/${cid}/messages?limit=80`, {
        token,
      })) as MessageRow[];
      setMessages(list);
      const convs = (await apiFetch('/api/conversations', { token })) as {
        id: string;
        peer: { displayName: string } | null;
      }[];
      const me = convs.find((c) => c.id === cid);
      setPeerName(me?.peer?.displayName ?? 'ダイレクトメッセージ');
      await apiFetch(`/api/read/conversations/${cid}`, { method: 'PUT', token });
      window.dispatchEvent(new Event('slack-lite:refresh'));
    } catch (e) {
      setError(e instanceof Error ? e.message : '読み込みに失敗しました');
    }
  }

  useEffect(() => {
    void load();
  }, [token, cid]);

  useEffect(() => {
    function onRt(ev: Event) {
      const d = (ev as CustomEvent<{ message?: MessageRow }>).detail;
      const m = d?.message;
      if (!m?.conversationId || m.conversationId !== cid) return;
      setMessages((prev) => {
        if (prev.some((x) => x.id === m.id)) return prev;
        return [...prev, m];
      });
      if (document.visibilityState === 'visible' && token) {
        void apiFetch(`/api/read/conversations/${cid}`, { method: 'PUT', token });
        window.dispatchEvent(new Event('slack-lite:refresh'));
      }
    }
    window.addEventListener('slack-lite:realtime', onRt as EventListener);
    return () => window.removeEventListener('slack-lite:realtime', onRt as EventListener);
  }, [cid, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token || !cid || !body.trim()) return;
    setError('');
    try {
      const m = (await apiFetch(`/api/conversations/${cid}/messages`, {
        method: 'POST',
        token,
        body: JSON.stringify({ body: body.trim() }),
      })) as MessageRow;
      setBody('');
      setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
      await apiFetch(`/api/read/conversations/${cid}`, { method: 'PUT', token });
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
        {peerName}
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
            placeholder="メッセージを入力…"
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
