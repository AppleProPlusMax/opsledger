import express from 'express';
import { requireAuth } from '../auth.js';
import { computeEffectiveHosts } from '../collector.js';
import { db } from '../db.js';
import { localDaysFromToday } from '../utils.js';

const router = express.Router();

router.get('/api/dashboard/summary', requireAuth, (req, res) => {
  const hosts = computeEffectiveHosts();
  const onlineList = hosts.filter((h) => h.status === 'online');
  const onlineHosts = onlineList.length;
  const avgCpu = onlineHosts
    ? Number((onlineList.reduce((sum, h) => sum + Number(h.cpu_usage || 0), 0) / onlineHosts).toFixed(1))
    : 0;
  const avgMem = onlineHosts
    ? Number((onlineList.reduce((sum, h) => sum + Number(h.mem_usage || 0), 0) / onlineHosts).toFixed(1))
    : 0;

  const assets = db.prepare('SELECT status, warranty_date FROM assets').all();
  const today = localDaysFromToday(0);
  const in90Days = localDaysFromToday(90);

  let warrantyExpiring = 0;
  let warrantyExpired = 0;
  let repairingAssets = 0;
  for (const a of assets) {
    if (a.status === 'repairing') repairingAssets++;
    if (a.warranty_date) {
      if (a.warranty_date < today) warrantyExpired++;
      else if (a.warranty_date <= in90Days) warrantyExpiring++;
    }
  }

  const openTickets = db
    .prepare("SELECT COUNT(*) AS cnt FROM tickets WHERE status IN ('open', 'in_progress')")
    .get().cnt;
  const urgentTickets = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM tickets WHERE status IN ('open', 'in_progress') AND priority IN ('urgent', 'high')"
    )
    .get().cnt;

  const baselines = db.prepare('SELECT status FROM security_baselines').all();
  const passCount = baselines.filter((b) => b.status === 'pass').length;
  const complianceScore = baselines.length
    ? Math.round((passCount / baselines.length) * 100)
    : 100;

  const recentAlerts = db
    .prepare("SELECT * FROM alerts ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END, id DESC LIMIT 6")
    .all();

  const recentTickets = db
    .prepare(
      "SELECT * FROM tickets WHERE status IN ('open', 'in_progress') ORDER BY CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, id DESC LIMIT 5"
    )
    .all();

  const latestInspection = db
    .prepare('SELECT * FROM inspections ORDER BY inspect_date DESC, id DESC LIMIT 1')
    .get();

  res.json({
    kpis: {
      totalHosts: hosts.length,
      onlineHosts,
      avgCpu,
      avgMem,
      totalAssets: assets.length,
      repairingAssets,
      warrantyExpiring,
      warrantyExpired,
      openTickets,
      urgentTickets,
      complianceScore,
      baselineTotal: baselines.length,
      baselinePass: passCount
    },
    hosts,
    recentAlerts,
    recentTickets,
    latestInspection: latestInspection || null
  });
});

export default router;
