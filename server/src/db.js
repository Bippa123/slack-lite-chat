import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const defaultDbPath = path.join(__dirname, '..', 'data', 'app.db');

export function createDb() {
  const dbPath = process.env.DATABASE_PATH || defaultDbPath;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS memberships (
      workspace_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      PRIMARY KEY (workspace_id, user_id),
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS channels (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      name TEXT NOT NULL,
      is_private INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_channels_ws_name ON channels(workspace_id, name);
    CREATE TABLE IF NOT EXISTS channel_members (
      channel_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (channel_id, user_id),
      FOREIGN KEY (channel_id) REFERENCES channels(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL DEFAULT 'dm'
    );
    CREATE TABLE IF NOT EXISTS conversation_participants (
      conversation_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      PRIMARY KEY (conversation_id, user_id),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      channel_id TEXT,
      conversation_id TEXT,
      FOREIGN KEY (author_id) REFERENCES users(id),
      FOREIGN KEY (channel_id) REFERENCES channels(id),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id),
      CHECK (
        (channel_id IS NOT NULL AND conversation_id IS NULL)
        OR (channel_id IS NULL AND conversation_id IS NOT NULL)
      )
    );
    CREATE INDEX IF NOT EXISTS idx_messages_channel_time ON messages(channel_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_conv_time ON messages(conversation_id, created_at);
    CREATE TABLE IF NOT EXISTS read_channels (
      user_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      last_read_message_id TEXT,
      last_read_at TEXT NOT NULL,
      PRIMARY KEY (user_id, channel_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (channel_id) REFERENCES channels(id)
    );
    CREATE TABLE IF NOT EXISTS read_conversations (
      user_id TEXT NOT NULL,
      conversation_id TEXT NOT NULL,
      last_read_message_id TEXT,
      last_read_at TEXT NOT NULL,
      PRIMARY KEY (user_id, conversation_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    );
  `);

  const wsRow = db.prepare('SELECT id FROM workspaces LIMIT 1').get();
  if (!wsRow) {
    const wid = 'ws_default';
    db.prepare('INSERT INTO workspaces (id, name) VALUES (?, ?)').run(wid, 'メインワークスペース');
    const cid = crypto.randomUUID();
    db.prepare(
      'INSERT INTO channels (id, workspace_id, name, is_private) VALUES (?, ?, ?, 0)'
    ).run(cid, wid, 'general');
  }

  return db;
}

export function uuid() {
  return crypto.randomUUID();
}
