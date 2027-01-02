import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import {
  dispatchApiNodeRequest,
  isStaticMissingFileRequest,
} from './src/server/apiRouter.ts';
import { isKnownRoutePath } from './src/utils/routing.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const distDir = path.resolve(process.cwd(), 'dist');

app.disable('x-powered-by');

// Conservative security headers compatible with AI Studio preview iframe embedding,
// Google Maps JS API, and Google Fonts. Strict CSP and X-Frame-Options: DENY are
// intentionally omitted until verified against the full production domain/Maps embed.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');

  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use('/api', (req, res) => {
  void dispatchApiNodeRequest(req, res, process.env);
});

app.use(
  express.static(distDir, {
    setHeaders: (res, filePath) => {
      const normalized = filePath.replace(/\\/g, '/');
      if (normalized.includes('/assets/')) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (
        normalized.endsWith('.html') ||
        normalized.endsWith('/robots.txt') ||
        normalized.endsWith('/sitemap.xml')
      ) {
        res.setHeader('Cache-Control', 'no-cache');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=3600');
      }
    },
  })
);

// Return real 404 for missing static files (including /robots.txt and /sitemap.xml),
// HTTP 200 app HTML for known canonical page routes, and HTTP 404 app HTML for unknown
// page-like GET paths so crawlers get a real 404 while users see the Not found view.
app.use((req, res) => {
  if (isStaticMissingFileRequest(req.path)) {
    res.status(404).type('text/plain').send('Not found');
    return;
  }
  res.setHeader('Cache-Control', 'no-cache');
  if (req.method === 'GET' || req.method === 'HEAD') {
    const status = isKnownRoutePath(req.path) ? 200 : 404;
    res.status(status).sendFile(path.join(distDir, 'index.html'));
    return;
  }
  res.status(405).type('text/plain').send('Method not allowed');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`RoamLedger server listening on http://localhost:${PORT}`);
});
