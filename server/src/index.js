import fs from 'node:fs';
import path from 'node:path';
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
  app.use(express.static(WEB_DIST_DIR));
  app.get('*', (req, res) => {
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
