import {
  handleAuthLogin,
  handleAuthMe,
  handleAuthSetup,
  handleAuthStatus,
  handleChangePassword,
} from '../../shared/adminAuth.ts';

interface NetlifyEvent {
  httpMethod: string;
  path: string;
  headers: Record<string, string | undefined>;
  body: string | null;
  isBase64Encoded?: boolean;
}

interface NetlifyResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

function jsonResponse(statusCode: number, payload: Record<string, unknown>): NetlifyResponse {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

function getHeader(
  headers: Record<string, string | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers || {})) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

function parseBody(event: NetlifyEvent): Record<string, unknown> {
  if (!event.body) return {};
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  const method = (event.httpMethod || 'GET').toUpperCase();
  const normalizedPath = (event.path || '')
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '')
    .replace(/\/+$/, '');

  const clientIp =
    getHeader(event.headers, 'x-nf-client-connection-ip') ||
    getHeader(event.headers, 'x-forwarded-for')?.split(',')[0].trim() ||
    'unknown';

  const authHeader = getHeader(event.headers, 'authorization');

  if (method === 'GET' && normalizedPath === '/auth/status') {
    const result = handleAuthStatus();
    return jsonResponse(result.status, result.body);
  }

  if (method === 'POST' && normalizedPath === '/auth/setup') {
    const result = handleAuthSetup(parseBody(event));
    return jsonResponse(result.status, result.body);
  }

  if (method === 'POST' && normalizedPath === '/auth/login') {
    const result = handleAuthLogin(parseBody(event), clientIp);
    return jsonResponse(result.status, result.body);
  }

  if (method === 'GET' && normalizedPath === '/auth/me') {
    const result = handleAuthMe(authHeader);
    return jsonResponse(result.status, result.body);
  }

  if (method === 'POST' && normalizedPath === '/auth/change-password') {
    const result = handleChangePassword(authHeader, parseBody(event));
    return jsonResponse(result.status, result.body);
  }

  return jsonResponse(404, { error: 'Rota de autenticação não encontrada.' });
}
