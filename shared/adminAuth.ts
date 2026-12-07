import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface StoredAdminAuth {
  username: string;
  salt: string;
  hash: string;
  updatedAt: string;
  source?: 'setup' | 'password_change';
}

export interface SessionPayload {
  username: string;
  iat: number;
  exp: number;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

const FALLBACK_RANDOM_SECRET = crypto.randomBytes(32).toString('hex');

export function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.NETLIFY === 'true' ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT
  );
}

function getSessionSecret(): string {
  const explicit = process.env.ADMIN_SESSION_SECRET;
  if (explicit && explicit.length >= 16) {
    return explicit;
  }
  const envPass = process.env.ADMIN_PASSWORD || '';
  if (isServerlessRuntime() && envPass.length > 0) {
    const scope = process.env.SITE_ID || process.env.URL || 'rifa-facil-prod';
    return crypto
      .createHmac('sha256', envPass)
      .update(`rifa-session-v1:${scope}`)
      .digest('hex');
  }
  return FALLBACK_RANDOM_SECRET;
}

function getAuthStorePath(): string {
  return path.resolve(process.cwd(), '.rifa-admin-auth.json');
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
  if (isServerlessRuntime()) {
    return null;
  }
  try {
    const storePath = getAuthStorePath();
    if (!fs.existsSync(storePath)) {
      return null;
    }
    const raw = fs.readFileSync(storePath, 'utf8');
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
        source: parsed.source === 'password_change' ? 'password_change' : 'setup',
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

function writeStoredAuth(
  username: string,
  password: string,
  source: 'setup' | 'password_change',
  exclusive = false
): StoredAdminAuth {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(password, salt);
  const record: StoredAdminAuth = {
    username,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
    source,
  };
  fs.writeFileSync(getAuthStorePath(), JSON.stringify(record, null, 2), {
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

function verifyCredentials(
  usernameInput: string,
  passwordInput: string
): { valid: boolean; username: string } {
  const envUsername = (process.env.ADMIN_USERNAME || 'ADMRIFA').trim();
  const envPassword = process.env.ADMIN_PASSWORD || '';
  const stored = readStoredAuth();

  // If password was explicitly changed in UI on persistent disk, prefer stored hash;
  // otherwise configured env var overrides setup fallback hash.
  if (stored && (stored.source === 'password_change' || envPassword.length === 0)) {
    const userMatch = timingSafeStringEqual(
      usernameInput.trim().toUpperCase(),
      stored.username.toUpperCase()
    );
    const computedHash = hashPassword(passwordInput, stored.salt);
    const passMatch = timingSafeStringEqual(computedHash, stored.hash);
    return { valid: userMatch && passMatch, username: stored.username };
  }

  if (envPassword.length > 0) {
    const userMatch = timingSafeStringEqual(
      usernameInput.trim().toUpperCase(),
      envUsername.toUpperCase()
    );
    const passMatch = timingSafeStringEqual(passwordInput, envPassword);
    return { valid: userMatch && passMatch, username: envUsername };
  }

  return { valid: false, username: envUsername };
}

export function isAuthInitialized(): boolean {
  const envPassword = process.env.ADMIN_PASSWORD || '';
  return Boolean(readStoredAuth()) || envPassword.length > 0;
}

export function createSessionToken(username: string): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload: SessionPayload = { username, iat: now, exp: expiresAt };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeStringEqual(signature, expectedSig)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;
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

function getBearerUser(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  const session = verifySessionToken(token);
  return session ? session.username : null;
}

export function handleAuthStatus(): ApiResult {
  const initialized = isAuthInitialized();
  const serverless = isServerlessRuntime();
  return {
    status: 200,
    body: {
      initialized,
      managedByEnv: serverless,
      serverlessMissingEnv: serverless && !initialized,
    },
  };
}

export function handleAuthSetup(body: Record<string, unknown>): ApiResult {
  if (isServerlessRuntime()) {
    return {
      status: 400,
      body: {
        error:
          'No Netlify, configure as variáveis ADMIN_USERNAME e ADMIN_PASSWORD no painel do Netlify (Environment variables) e faça um novo deploy.',
      },
    };
  }
  if (isAuthInitialized()) {
    return { status: 409, body: { error: 'O acesso administrativo já foi configurado.' } };
  }

  const username = typeof body.username === 'string' ? body.username.trim().toUpperCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (!/^[A-Z0-9_]{3,40}$/.test(username)) {
    return {
      status: 400,
      body: { error: 'Usuário inválido. Use 3 a 40 letras, números ou _.' },
    };
  }
  if (password.length < 4 || password.length > 128) {
    return {
      status: 400,
      body: { error: 'A senha deve ter entre 4 e 128 caracteres.' },
    };
  }
  if (password !== confirmPassword) {
    return { status: 400, body: { error: 'A confirmação da senha não confere.' } };
  }

  try {
    const record = writeStoredAuth(username, password, 'setup', true);
    const session = createSessionToken(record.username);
    return {
      status: 201,
      body: {
        token: session.token,
        expiresAt: session.expiresAt,
        username: record.username,
      },
    };
  } catch {
    return { status: 409, body: { error: 'O acesso administrativo já foi configurado.' } };
  }
}

export function handleAuthLogin(body: Record<string, unknown>, clientIp: string): ApiResult {
  if (!isAuthInitialized()) {
    return {
      status: 400,
      body: {
        error: isServerlessRuntime()
          ? 'Variável ADMIN_PASSWORD não configurada no painel do Netlify.'
          : 'Configure a senha inicial do administrador primeiro.',
      },
    };
  }

  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    return {
      status: 429,
      body: {
        error: `Muitas tentativas de login. Aguarde ${rate.retryAfterSec} segundos.`,
      },
    };
  }

  const username = typeof body.username === 'string' ? body.username : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username.trim() || !password) {
    return { status: 400, body: { error: 'Informe o usuário e a senha.' } };
  }

  const result = verifyCredentials(username, password);
  if (!result.valid) {
    recordFailedAttempt(clientIp);
    return { status: 401, body: { error: 'Usuário ou senha incorretos.' } };
  }

  clearAttempts(clientIp);
  const session = createSessionToken(result.username);
  return {
    status: 200,
    body: {
      token: session.token,
      expiresAt: session.expiresAt,
      username: result.username,
    },
  };
}

export function handleAuthMe(authorizationHeader: string | undefined): ApiResult {
  const username = getBearerUser(authorizationHeader);
  if (!username) {
    return {
      status: 401,
      body: { error: 'Sessão expirada ou inválida. Faça login novamente.' },
    };
  }
  return { status: 200, body: { authenticated: true, username } };
}

export function handleChangePassword(
  authorizationHeader: string | undefined,
  body: Record<string, unknown>
): ApiResult {
  const adminUser = getBearerUser(authorizationHeader);
  if (!adminUser) {
    return {
      status: 401,
      body: { error: 'Sessão expirada ou inválida. Faça login novamente.' },
    };
  }

  if (isServerlessRuntime()) {
    return {
      status: 400,
      body: {
        error:
          'No Netlify, altere a variável ADMIN_PASSWORD diretamente em Site configuration → Environment variables e faça um novo deploy para atualizar a senha em produção.',
      },
    };
  }

  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (!currentPassword || !newPassword || !confirmPassword) {
    return { status: 400, body: { error: 'Preencha todos os campos de senha.' } };
  }
  if (newPassword.length < 4 || newPassword.length > 128) {
    return {
      status: 400,
      body: { error: 'A nova senha deve ter entre 4 e 128 caracteres.' },
    };
  }
  if (newPassword !== confirmPassword) {
    return { status: 400, body: { error: 'A confirmação da nova senha não confere.' } };
  }

  const check = verifyCredentials(adminUser, currentPassword);
  if (!check.valid) {
    return { status: 401, body: { error: 'Senha atual incorreta.' } };
  }

  const updated = writeStoredAuth(adminUser, newPassword, 'password_change', false);
  const session = createSessionToken(updated.username);
  return {
    status: 200,
    body: {
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
      username: updated.username,
    },
  };
}
