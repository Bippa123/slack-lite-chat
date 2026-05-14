import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me';

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  let token = null;
  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7);
  }
  if (!token) {
    return res.status(401).json({ error: '認証が必要です' });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'トークンが無効です' });
  }
  req.userId = payload.sub;
  req.userEmail = payload.email;
  next();
}
