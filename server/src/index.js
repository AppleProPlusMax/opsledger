import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import cors from 'cors';
import express from 'express';
import { startCollector, stopCollector } from './collector.js';
import { PORT, WEB_DIST_DIR } from './config.js';
import './db.js';
import assetsRouter from './routes/assets.js';
import authRouter from './routes/auth.js';
import dashboardRouter from './routes/dashboard.js';
import hostsRouter from './routes/hosts.js';
import knowledgeRouter from './routes/knowledge.js';
import securityRouter from './routes/security.js';
import ticketsRouter from './routes/tickets.js';

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Lightweight gzip compression for JSON payloads >= 1KB
app.use((req, res, next) => {
  const accept = String(req.headers['accept-encoding'] || '');
  if (!accept.includes('gzip')) return next();

  const origJson = res.json.bind(res);
  res.json = (body) => {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return origJson(body);
    }
    const raw = JSON.stringify(body);
    if (!raw || raw.length < 1024) {
      return origJson(body);
    }
    const gz = zlib.gzipSync(Buffer.from(raw, 'utf8'));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    return res.send(gz);
  };
  next();
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'opsledger-api',
    timestamp: new Date().toISOString()
  });
});

app.use(authRouter);
app.use(dashboardRouter);
app.use(hostsRouter);
app.use(assetsRouter);
app.use(ticketsRouter);
app.use(securityRouter);
app.use(knowledgeRouter);

app.use('/api', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

if (fs.existsSync(WEB_DIST_DIR)) {
  const assetsDir = path.join(WEB_DIST_DIR, 'assets');
  if (fs.existsSync(assetsDir)) {
    app.use('/assets', express.static(assetsDir, { maxAge: '1y', immutable: true }));
  }
  app.use(
    express.static(WEB_DIST_DIR, {
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    })
  );
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(WEB_DIST_DIR, 'index.html'));
  });
}

startCollector();

const server = app.listen(PORT, () => {
  console.log(`[OpsLedger] Server listening on http://127.0.0.1:${PORT}`);
});

function shutdown() {
  stopCollector();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
