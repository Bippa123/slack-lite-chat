import { WebSocketServer } from 'ws';
import { verifyToken } from './auth.js';

/** @typedef {{ ws: import('ws').WebSocket, userId: string }} ClientConn */

export function createRealtimeServer(httpServer, { getUserIdsForMessage }) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  /** @type {Set<ClientConn>} */
  const clients = new Set();

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '', 'http://localhost');
    const token = url.searchParams.get('token');
    const payload = token ? verifyToken(token) : null;
    if (!payload) {
      ws.close(4001, 'unauthorized');
      return;
    }
    const conn = { ws, userId: payload.sub };
    clients.add(conn);
    ws.on('close', () => clients.delete(conn));
    ws.on('error', () => clients.delete(conn));
  });

  function broadcastToUsers(userIds, payload) {
    const set = new Set(userIds);
    const data = JSON.stringify(payload);
    for (const c of clients) {
      if (set.has(c.userId) && c.ws.readyState === 1) {
        c.ws.send(data);
      }
    }
  }

  function notifyMessageCreated(rawMessage, clientPayload) {
    const targets = getUserIdsForMessage(rawMessage);
    broadcastToUsers(targets, { type: 'message.created', message: clientPayload });
  }

  return { notifyMessageCreated };
}
