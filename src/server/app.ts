import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import session from 'express-session';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { SQLiteSessionStore } from './session-store.js';
import { csrfGuard } from './auth.js';
import { errorHandler, notFound } from './middleware.js';
import { router } from './routes.js';
import { router as storeRouter } from '../storeApp/server/routes.js';
import { csrfGuard as storeCsrfGuard } from '../storeApp/server/auth.js';
import { SQLiteSessionStore as StoreSQLiteSessionStore } from '../storeApp/server/session-store.js';

const app = express();
const configuredTtlHours = Number(process.env.SESSION_TTL_HOURS ?? 12);
const sessionTtlMs = Math.max(1, Number.isFinite(configuredTtlHours) ? configuredTtlHours : 12) * 60 * 60 * 1000;
const sessionSecret = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : undefined);
if ((!sessionSecret || sessionSecret.length < 32) && process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET must contain at least 32 characters in production.');
// Generate the development secret ONCE per process. Generating it inside the
// request middleware invalidates every session cookie on the next HTTP request.
const effectiveSessionSecret = sessionSecret || randomBytes(48).toString('hex');
if (!sessionSecret) console.warn('[security] SESSION_SECRET is ephemeral in development; set it in .env for persistent sessions.');

app.disable('x-powered-by');
app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      frameSrc: ["'self'", 'https://www.google.com', 'https://maps.google.com'],
      formAction: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'data:'],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
// The repair-session cookie must NOT claim /api/store-api requests — the commerce
// API owns its own cookie (afshar.store.sid) and session file. Without this guard,
// the store login regenerates the repair session instead of its own and the
// admin panel cannot survive a full page reload.
app.use((req, res, next) => {
  if (req.path.startsWith('/api/store-api')) { next(); return; }
  session({
    name: 'afshar.sid',
    secret: effectiveSessionSecret,
    store: new SQLiteSessionStore(sessionTtlMs),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: sessionTtlMs, path: '/' },
  })(req, res, next);
});

// Independent commerce API, database and session namespace mounted in this platform.
// The store keeps its own cookie and SQLite file to prevent schema/session collisions.
const storeSessionSecret = process.env.STORE_SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : randomBytes(48).toString('hex'));
if (process.env.NODE_ENV === 'production' && storeSessionSecret.length < 32) throw new Error('STORE_SESSION_SECRET must contain at least 32 characters in production.');
const storeAuthLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const storeOrderLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 12, standardHeaders: true, legacyHeaders: false });
app.use('/api/store-api', (req, res, next) => {
  const origin = req.get('origin');
  const expected = process.env.APP_ORIGIN;
  if (origin && expected && origin !== expected) {
    res.status(403).json({ error: { code: 'ORIGIN_REJECTED', message: 'مبدأ درخواست معتبر نیست.' } });
    return;
  }
  next();
});
app.use('/api/store-api/auth/login', storeAuthLimiter);
app.use('/api/store-api/customer-auth/login', storeAuthLimiter);
app.use('/api/store-api/customer-auth/register', storeAuthLimiter);
app.use('/api/store-api/store/orders', storeOrderLimiter);
app.use('/api/store-api', session({
  name: 'afshar.store.sid',
  secret: storeSessionSecret,
  store: new StoreSQLiteSessionStore(sessionTtlMs),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: sessionTtlMs, path: '/' },
}));
app.use('/api/store-api', storeCsrfGuard, storeRouter);


app.use('/api', (req, res, next) => {
  const origin = req.get('origin');
  const expected = process.env.APP_ORIGIN;
  if (origin && expected && origin !== expected) {
    res.status(403).json({ error: { code: 'ORIGIN_REJECTED', message: 'مبدأ درخواست معتبر نیست.' } });
    return;
  }
  next();
});
app.use('/api', csrfGuard, router);

if (process.env.NODE_ENV === 'production') {
  const dist = path.resolve('./dist');
  app.use('/uploads', express.static(path.resolve('./public/uploads'), { maxAge: '1d' }));
  app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, filePath) => {
    if (filePath.endsWith('service-worker.js')) res.setHeader('Cache-Control', 'no-cache');
    if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
  } }));
  app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use(notFound);
app.use(errorHandler);

export { app };
