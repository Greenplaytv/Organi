import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const AUTH_STORE_PATH = path.resolve(__dirname, '.rifa-admin-auth.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.length >= 16
    ? process.env.ADMIN_SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredAdminAuth {
  username: string;
  salt: string;
  hash: string;
  updatedAt: string;
}

interface SessionPayload {
  username: string;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  adminUser?: string;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 0, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function readStoredAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(AUTH_STORE_PATH)) {
      return null;
    }
    const raw = fs.readFileSync(AUTH_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string'
    ) {
      return {
        username: parsed.username,
        salt: parsed.salt,
        hash: parsed.hash,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function writeStoredAuth(username: string, password: string, exclusive = false): StoredAdminAuth {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const record: StoredAdminAuth = {
    username,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(AUTH_STORE_PATH, JSON.stringify(record, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
    flag: exclusive ? 'wx' : 'w',
  });
  return record;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyEnvOrStoredCredentials(usernameInput: string, passwordInput: string): { valid: boolean; username: string } {
  const envUsername = (process.env.ADMIN_USERNAME || 'ADMRIFA').trim();
  const envPassword = process.env.ADMIN_PASSWORD || '';
  const stored = readStoredAuth();

  if (stored) {
    const userMatch = timingSafeStringEqual(usernameInput.trim().toUpperCase(), stored.username.toUpperCase());
    const computedHash = hashPassword(passwordInput, stored.salt);
    const passMatch = timingSafeStringEqual(computedHash, stored.hash);
    if (userMatch && passMatch) {
      return { valid: true, username: stored.username };
    }
    if (envPassword.length > 0) {
      const envUserMatch = timingSafeStringEqual(usernameInput.trim().toUpperCase(), envUsername.toUpperCase());
      const envPassMatch = timingSafeStringEqual(passwordInput, envPassword);
      if (envUserMatch && envPassMatch && !stored) {
        return { valid: true, username: envUsername };
      }
    }
    return { valid: false, username: stored.username };
  }

  if (envPassword.length > 0) {
    const userMatch = timingSafeStringEqual(usernameInput.trim().toUpperCase(), envUsername.toUpperCase());
    const passMatch = timingSafeStringEqual(passwordInput, envPassword);
    return { valid: userMatch && passMatch, username: envUsername };
  }

  return { valid: false, username: envUsername };
}

function isAuthInitialized(): boolean {
  const envPassword = process.env.ADMIN_PASSWORD || '';
  return Boolean(readStoredAuth()) || envPassword.length > 0;
}

function createSessionToken(username: string): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload: SessionPayload = { username, iat: now, exp: expiresAt };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeStringEqual(signature, expectedSig)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (
      typeof decoded.username !== 'string' ||
      typeof decoded.exp !== 'number' ||
      Date.now() > decoded.exp
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão administrativa não autenticada.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Faça login novamente.' });
    return;
  }
  req.adminUser = session.username;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const stored = readStoredAuth();
    const envUsername = (process.env.ADMIN_USERNAME || 'ADMRIFA').trim();
    res.json({
      initialized: isAuthInitialized(),
      usernameHint: stored?.username || envUsername,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (isAuthInitialized()) {
      res.status(409).json({ error: 'O acesso administrativo já foi configurado.' });
      return;
    }
    const body = req.body as { username?: unknown; password?: unknown; confirmPassword?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim().toUpperCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!/^[A-Z0-9_]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Usuário inválido. Use 3 a 40 letras, números ou _.' });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'A senha deve ter entre 4 e 128 caracteres.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'A confirmação da senha não confere.' });
      return;
    }

    try {
      const record = writeStoredAuth(username, password, true);
      const session = createSessionToken(record.username);
      res.status(201).json({
        token: session.token,
        expiresAt: session.expiresAt,
        username: record.username,
      });
    } catch {
      res.status(409).json({ error: 'O acesso administrativo já foi configurado.' });
    }
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    if (!isAuthInitialized()) {
      res.status(400).json({ error: 'Configure a senha inicial do administrador primeiro.' });
      return;
    }
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Muitas tentativas de login. Aguarde ${rate.retryAfterSec} segundos.`,
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!username.trim() || !password) {
      res.status(400).json({ error: 'Informe o usuário e a senha.' });
      return;
    }

    const result = verifyEnvOrStoredCredentials(username, password);
    if (!result.valid) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Usuário ou senha incorretos.' });
      return;
    }

    clearAttempts(ip);
    const session = createSessionToken(result.username);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      username: result.username,
    });
  });

  app.get('/api/auth/me', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    res.json({ authenticated: true, username: req.adminUser });
  });

  app.post('/api/auth/change-password', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      currentPassword?: unknown;
      newPassword?: unknown;
      confirmPassword?: unknown;
    };
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!currentPassword || !newPassword || !confirmPassword) {
      res.status(400).json({ error: 'Preencha todos os campos de senha.' });
      return;
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ error: 'A nova senha deve ter entre 4 e 128 caracteres.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'A confirmação da nova senha não confere.' });
      return;
    }

    const currentUser = req.adminUser || 'ADMRIFA';
    const check = verifyEnvOrStoredCredentials(currentUser, currentPassword);
    if (!check.valid) {
      res.status(401).json({ error: 'Senha atual incorreta.' });
      return;
    }

    const updated = writeStoredAuth(currentUser, newPassword, false);
    const session = createSessionToken(updated.username);
    res.json({
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
      username: updated.username,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RIFA FÁCIL server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
