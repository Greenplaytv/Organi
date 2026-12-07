import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleAuthLogin,
  handleAuthMe,
  handleAuthSetup,
  handleAuthStatus,
  handleChangePassword,
} from './shared/adminAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.use('/api/auth', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const result = handleAuthStatus();
    res.status(result.status).json(result.body);
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const result = handleAuthSetup(body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const result = handleAuthLogin(body, getClientIp(req));
    res.status(result.status).json(result.body);
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const result = handleAuthMe(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  app.post('/api/auth/change-password', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const result = handleChangePassword(req.headers.authorization, body);
    res.status(result.status).json(result.body);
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
