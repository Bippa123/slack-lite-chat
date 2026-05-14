import express from 'express';
import cors from 'cors';
import path from 'path';
import http from 'http';
import fs from 'fs';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { createDb, uuid } from './db.js';
import { signToken, authMiddleware, verifyToken } from './auth.js';
import { createRealtimeServer } from './realtime.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ID = 'ws_default';
const PORT = Number(process.env.PORT) || 3001;

const db = createDb();

const app = express();
app.use(cors());
app.use(express.json({ limit: '256kb' }));

function rowUser(row) {
  return { id: row.id, email: row.email, displayName: row.display_name };
}

function getUser(userId) {
  return db.prepare('SELECT id, email, display_name FROM users WHERE id = ?').get(userId);
}

function ensureMember(userId) {
  const m = db
    .prepare('SELECT 1 FROM memberships WHERE workspace_id = ? AND user_id = ?')
    .get(WORKSPACE_ID, userId);
  if (!m) {
    db.prepare('INSERT INTO memberships (workspace_id, user_id) VALUES (?, ?)').run(WORKSPACE_ID, userId);
  }
}

function getChannel(channelId) {
  return db.prepare('SELECT * FROM channels WHERE id = ? AND workspace_id = ?').get(channelId, WORKSPACE_ID);
}

function isChannelMember(channelId, userId) {
  return !!db
    .prepare('SELECT 1 FROM channel_members WHERE channel_id = ? AND user_id = ?')
    .get(channelId, userId);
}

function joinChannel(channelId, userId) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO channel_members (channel_id, user_id, joined_at) VALUES (?, ?, ?)`
  ).run(channelId, userId, now);
}

function ensurePublicChannelAccess(channel, userId) {
  if (channel.is_private) {
    if (!isChannelMember(channel.id, userId)) {
      const err = new Error('forbidden');
      err.code = 403;
      throw err;
    }
    return;
  }
  joinChannel(channel.id, userId);
}

function unreadChannelCount(userId, channelId) {
  const r = db
    .prepare(
      `SELECT last_read_at FROM read_channels WHERE user_id = ? AND channel_id = ?`
    )
    .get(userId, channelId);
  const since = r?.last_read_at || '1970-01-01T00:00:00.000Z';
  const row = db
    .prepare(
      `SELECT COUNT(*) AS c FROM messages WHERE channel_id = ? AND created_at > ?`
    )
    .get(channelId, since);
  return row.c;
}

function unreadConversationCount(userId, conversationId) {
  const r = db
    .prepare(
      `SELECT last_read_at FROM read_conversations WHERE user_id = ? AND conversation_id = ?`
    )
    .get(userId, conversationId);
  const since = r?.last_read_at || '1970-01-01T00:00:00.000Z';
  const row = db
    .prepare(
      `SELECT COUNT(*) AS c FROM messages WHERE conversation_id = ? AND created_at > ?`
    )
    .get(conversationId, since);
  return row.c;
}

function hydrateMessage(m) {
  const author = getUser(m.author_id);
  return {
    id: m.id,
    authorId: m.author_id,
    authorDisplayName: author?.display_name || '不明',
    body: m.body,
    createdAt: m.created_at,
    channelId: m.channel_id || undefined,
    conversationId: m.conversation_id || undefined,
  };
}

function getUserIdsForWorkspace(workspaceId) {
  return db
    .prepare('SELECT user_id FROM memberships WHERE workspace_id = ?')
    .all(workspaceId)
    .map((r) => r.user_id);
}

function getUserIdsForConversation(conversationId) {
  return db
    .prepare('SELECT user_id FROM conversation_participants WHERE conversation_id = ?')
    .all(conversationId)
    .map((r) => r.user_id);
}

function getUserIdsForMessage(message) {
  if (message.channel_id) {
    const ch = getChannel(message.channel_id);
    if (!ch) return [];
    return getUserIdsForWorkspace(ch.workspace_id);
  }
  if (message.conversation_id) {
    return getUserIdsForConversation(message.conversation_id);
  }
  return [];
}

const httpServer = http.createServer(app);
const realtime = createRealtimeServer(httpServer, { getUserIdsForMessage });

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/auth/register', (req, res) => {
  const { email, password, displayName } = req.body || {};
  if (!email || !password || !displayName) {
    return res.status(400).json({ error: 'メール・パスワード・表示名は必須です' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'パスワードは6文字以上にしてください' });
  }
  const exists = db.prepare('SELECT id FROM users WHERE email = ? COLLATE NOCASE').get(email.trim());
  if (exists) {
    return res.status(409).json({ error: 'このメールアドレスは既に登録されています' });
  }
  const id = uuid();
  const now = new Date().toISOString();
  const hash = bcrypt.hashSync(password, 10);
  try {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, email.trim().toLowerCase(), hash, String(displayName).trim(), now);
    db.prepare('INSERT INTO memberships (workspace_id, user_id) VALUES (?, ?)').run(WORKSPACE_ID, id);
    const general = db
      .prepare('SELECT id FROM channels WHERE workspace_id = ? AND name = ?')
      .get(WORKSPACE_ID, 'general');
    if (general) joinChannel(general.id, id);
  } catch (e) {
    return res.status(500).json({ error: '登録に失敗しました' });
  }
  const user = getUser(id);
  const token = signToken(user);
  res.json({ token, user: rowUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'メールとパスワードを入力してください' });
  }
  const row = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(email.trim().toLowerCase());
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'メールまたはパスワードが正しくありません' });
  }
  const user = getUser(row.id);
  const token = signToken(user);
  res.json({ token, user: rowUser(user) });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getUser(req.userId);
  if (!user) return res.status(404).json({ error: 'ユーザーが見つかりません' });
  res.json(rowUser(user));
});

app.get('/api/workspace', authMiddleware, (req, res) => {
  ensureMember(req.userId);
  const ws = db.prepare('SELECT id, name FROM workspaces WHERE id = ?').get(WORKSPACE_ID);
  res.json(ws);
});

app.get('/api/workspace/members', authMiddleware, (req, res) => {
  ensureMember(req.userId);
  const rows = db
    .prepare(
      `SELECT u.id, u.email, u.display_name
       FROM users u
       INNER JOIN memberships m ON m.user_id = u.id
       WHERE m.workspace_id = ?
       ORDER BY u.display_name COLLATE NOCASE`
    )
    .all(WORKSPACE_ID);
  res.json(rows.map(rowUser));
});

app.get('/api/channels', authMiddleware, (req, res) => {
  ensureMember(req.userId);
  const channels = db
    .prepare(
      `SELECT id, name, is_private FROM channels WHERE workspace_id = ? ORDER BY name COLLATE NOCASE`
    )
    .all(WORKSPACE_ID);
  const out = channels.map((ch) => ({
    id: ch.id,
    name: ch.name,
    isPrivate: !!ch.is_private,
    unreadCount: unreadChannelCount(req.userId, ch.id),
  }));
  res.json(out);
});

app.post('/api/channels', authMiddleware, (req, res) => {
  ensureMember(req.userId);
  const name = String(req.body?.name || '')
    .trim()
    .toLowerCase()
    .replace(/^#+/, '');
  if (!name || name.length > 80) {
    return res.status(400).json({ error: 'チャンネル名は1〜80文字で入力してください' });
  }
  const id = uuid();
  try {
    db.prepare(
      'INSERT INTO channels (id, workspace_id, name, is_private) VALUES (?, ?, ?, 0)'
    ).run(id, WORKSPACE_ID, name);
    joinChannel(id, req.userId);
  } catch {
    return res.status(409).json({ error: '同じ名前のチャンネルが既に存在します' });
  }
  const ch = getChannel(id);
  res.status(201).json({ id: ch.id, name: ch.name, isPrivate: !!ch.is_private, unreadCount: 0 });
});

app.get('/api/channels/:channelId', authMiddleware, (req, res) => {
  const ch = getChannel(req.params.channelId);
  if (!ch) return res.status(404).json({ error: 'チャンネルが見つかりません' });
  try {
    ensurePublicChannelAccess(ch, req.userId);
  } catch (e) {
    if (e.code === 403) return res.status(403).json({ error: '参加していないプライベートチャンネルです' });
    throw e;
  }
  res.json({ id: ch.id, name: ch.name, isPrivate: !!ch.is_private });
});

app.post('/api/channels/:channelId/join', authMiddleware, (req, res) => {
  const ch = getChannel(req.params.channelId);
  if (!ch) return res.status(404).json({ error: 'チャンネルが見つかりません' });
  if (ch.is_private) {
    return res.status(403).json({ error: '招待が必要です（MVPでは未対応）' });
  }
  joinChannel(ch.id, req.userId);
  res.json({ ok: true });
});

app.get('/api/channels/:channelId/messages', authMiddleware, (req, res) => {
  const ch = getChannel(req.params.channelId);
  if (!ch) return res.status(404).json({ error: 'チャンネルが見つかりません' });
  try {
    ensurePublicChannelAccess(ch, req.userId);
  } catch (e) {
    if (e.code === 403) return res.status(403).json({ error: '閲覧権限がありません' });
    throw e;
  }
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  let rows;
  if (cursor) {
    const c = db.prepare('SELECT created_at FROM messages WHERE id = ?').get(cursor);
    if (!c) return res.status(400).json({ error: 'cursor が無効です' });
    rows = db
      .prepare(
        `SELECT * FROM messages WHERE channel_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(ch.id, c.created_at, limit);
  } else {
    rows = db
      .prepare(
        `SELECT * FROM messages WHERE channel_id = ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(ch.id, limit);
  }
  rows.reverse();
  res.json(rows.map(hydrateMessage));
});

app.post('/api/channels/:channelId/messages', authMiddleware, (req, res) => {
  const ch = getChannel(req.params.channelId);
  if (!ch) return res.status(404).json({ error: 'チャンネルが見つかりません' });
  try {
    ensurePublicChannelAccess(ch, req.userId);
  } catch (e) {
    if (e.code === 403) return res.status(403).json({ error: '投稿権限がありません' });
    throw e;
  }
  const body = String(req.body?.body ?? '').trim();
  if (!body) return res.status(400).json({ error: 'メッセージを入力してください' });
  if (body.length > 8000) return res.status(400).json({ error: 'メッセージが長すぎます' });
  const id = uuid();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO messages (id, author_id, body, created_at, channel_id, conversation_id) VALUES (?, ?, ?, ?, ?, NULL)'
  ).run(id, req.userId, body, now, ch.id);
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  const payload = hydrateMessage(m);
  realtime.notifyMessageCreated(m, payload);
  res.status(201).json(payload);
});

app.put('/api/read/channels/:channelId', authMiddleware, (req, res) => {
  const ch = getChannel(req.params.channelId);
  if (!ch) return res.status(404).json({ error: 'チャンネルが見つかりません' });
  try {
    ensurePublicChannelAccess(ch, req.userId);
  } catch (e) {
    if (e.code === 403) return res.status(403).json({ error: '権限がありません' });
    throw e;
  }
  const latest = db
    .prepare(
      'SELECT id, created_at FROM messages WHERE channel_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(ch.id);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO read_channels (user_id, channel_id, last_read_message_id, last_read_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, channel_id) DO UPDATE SET
       last_read_message_id = excluded.last_read_message_id,
       last_read_at = excluded.last_read_at`
  ).run(req.userId, ch.id, latest?.id || null, latest?.created_at || now);
  res.json({ ok: true });
});

function findDmConversation(userId, peerId) {
  const sql = `
    SELECT c.id
    FROM conversations c
    INNER JOIN conversation_participants p1 ON p1.conversation_id = c.id AND p1.user_id = ?
    INNER JOIN conversation_participants p2 ON p2.conversation_id = c.id AND p2.user_id = ?
    WHERE c.type = 'dm'
    LIMIT 1
  `;
  return db.prepare(sql).get(userId, peerId);
}

app.get('/api/conversations', authMiddleware, (req, res) => {
  ensureMember(req.userId);
  const convs = db
    .prepare(
      `SELECT DISTINCT c.id
       FROM conversations c
       INNER JOIN conversation_participants p ON p.conversation_id = c.id AND p.user_id = ?
       WHERE c.type = 'dm'`
    )
    .all(req.userId)
    .map((r) => r.id);

  const out = [];
  for (const cid of convs) {
    const participants = db
      .prepare(
        `SELECT u.id, u.email, u.display_name
         FROM conversation_participants p
         INNER JOIN users u ON u.id = p.user_id
         WHERE p.conversation_id = ?`
      )
      .all(cid);
    const peer = participants.find((p) => p.id !== req.userId);
    const last = db
      .prepare(
        `SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(cid);
    out.push({
      id: cid,
      peer: peer ? rowUser(peer) : null,
      lastMessage: last ? hydrateMessage(last) : null,
      unreadCount: unreadConversationCount(req.userId, cid),
    });
  }
  out.sort((a, b) => {
    const ta = a.lastMessage?.createdAt || '1970';
    const tb = b.lastMessage?.createdAt || '1970';
    return tb.localeCompare(ta);
  });
  res.json(out);
});

app.post('/api/conversations', authMiddleware, (req, res) => {
  ensureMember(req.userId);
  const peerUserId = req.body?.peerUserId;
  if (!peerUserId || peerUserId === req.userId) {
    return res.status(400).json({ error: '相手ユーザーが無効です' });
  }
  const peer = getUser(peerUserId);
  if (!peer) return res.status(404).json({ error: 'ユーザーが見つかりません' });
  ensureMember(peerUserId);
  const existing = findDmConversation(req.userId, peerUserId);
  if (existing) {
    return res.json({
      id: existing.id,
      peer: rowUser(peer),
      lastMessage: null,
      unreadCount: unreadConversationCount(req.userId, existing.id),
    });
  }
  const cid = uuid();
  db.prepare('INSERT INTO conversations (id, type) VALUES (?, ?)').run(cid, 'dm');
  db.prepare('INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)').run(
    cid,
    req.userId
  );
  db.prepare('INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)').run(
    cid,
    peerUserId
  );
  res.status(201).json({
    id: cid,
    peer: rowUser(peer),
    lastMessage: null,
    unreadCount: 0,
  });
});

app.get('/api/conversations/:conversationId/messages', authMiddleware, (req, res) => {
  const cid = req.params.conversationId;
  const ok = db
    .prepare(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?'
    )
    .get(cid, req.userId);
  if (!ok) return res.status(403).json({ error: 'この会話にアクセスできません' });
  const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
  const cursor = req.query.cursor ? String(req.query.cursor) : null;
  let rows;
  if (cursor) {
    const c = db.prepare('SELECT created_at FROM messages WHERE id = ?').get(cursor);
    if (!c) return res.status(400).json({ error: 'cursor が無効です' });
    rows = db
      .prepare(
        `SELECT * FROM messages WHERE conversation_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(cid, c.created_at, limit);
  } else {
    rows = db
      .prepare(
        `SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(cid, limit);
  }
  rows.reverse();
  res.json(rows.map(hydrateMessage));
});

app.post('/api/conversations/:conversationId/messages', authMiddleware, (req, res) => {
  const cid = req.params.conversationId;
  const ok = db
    .prepare(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?'
    )
    .get(cid, req.userId);
  if (!ok) return res.status(403).json({ error: 'この会話に投稿できません' });
  const body = String(req.body?.body ?? '').trim();
  if (!body) return res.status(400).json({ error: 'メッセージを入力してください' });
  if (body.length > 8000) return res.status(400).json({ error: 'メッセージが長すぎます' });
  const id = uuid();
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO messages (id, author_id, body, created_at, channel_id, conversation_id) VALUES (?, ?, ?, ?, NULL, ?)'
  ).run(id, req.userId, body, now, cid);
  const m = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  const payload = hydrateMessage(m);
  realtime.notifyMessageCreated(m, payload);
  res.status(201).json(payload);
});

app.put('/api/read/conversations/:conversationId', authMiddleware, (req, res) => {
  const cid = req.params.conversationId;
  const ok = db
    .prepare(
      'SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?'
    )
    .get(cid, req.userId);
  if (!ok) return res.status(403).json({ error: '権限がありません' });
  const latest = db
    .prepare(
      'SELECT id, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(cid);
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO read_conversations (user_id, conversation_id, last_read_message_id, last_read_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, conversation_id) DO UPDATE SET
       last_read_message_id = excluded.last_read_message_id,
       last_read_at = excluded.last_read_at`
  ).run(req.userId, cid, latest?.id || null, latest?.created_at || now);
  res.json({ ok: true });
});

const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res, next) => {
    if (_req.path.startsWith('/api') || _req.path.startsWith('/ws')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

httpServer.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${PORT}`);
});
