import express from 'express';
import { requireAgentToken, requireAuth } from '../auth.js';
import { evaluateAlerts, sendWebhook } from '../collector.js';
import { db, getSetting, logAudit, setSetting } from '../db.js';

const router = express.Router();
const DEMO_KEYS = new Set(['shanghai-app-01', 'branch-db-01']);

function computeEffectiveHosts() {
  const rows = db.prepare('SELECT * FROM hosts ORDER BY is_local DESC, id ASC').all();
  const nowMs = Date.now();
  return rows.map((row) => {
    if (row.is_local === 1 || DEMO_KEYS.has(row.host_key)) {
      return row;
    }
    const lastMs = Date.parse(row.last_seen_at || '');
    const stale = Number.isNaN(lastMs) || nowMs - lastMs > 120 * 1000;
    return {
      ...row,
      status: stale ? 'offline' : 'online'
    };
  });
}

router.get('/api/hosts', requireAuth, (req, res) => {
  res.json({ hosts: computeEffectiveHosts() });
});

router.get('/api/hosts/:id/metrics', requireAuth, (req, res) => {
  const hostId = Number(req.params.id);
  const rows = db
    .prepare(
      'SELECT * FROM (SELECT * FROM host_metrics WHERE host_id = ? ORDER BY id DESC LIMIT 60) ORDER BY id ASC'
    )
    .all(hostId);
  res.json({ metrics: rows });
});

router.post('/api/hosts', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const hostKey = String(req.body?.host_key || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  const hostname = String(req.body?.hostname || hostKey || name).trim();
  const ip = String(req.body?.ip || '127.0.0.1').trim();
  const region = String(req.body?.region || '外部上报节点').trim();
  const osName = String(req.body?.os || 'Ubuntu 24.04 LTS').trim();
  const cpuCores = Math.max(1, Number(req.body?.cpu_cores || 1));
  const memTotalMb = Math.max(128, Number(req.body?.mem_total_mb || 1024));
  const diskTotalGb = Math.max(1, Number(req.body?.disk_total_gb || 20));

  if (!name || !hostKey) {
    return res.status(400).json({ error: '节点名称和 Host Key 不能为空' });
  }

  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id FROM hosts WHERE host_key = ?').get(hostKey);
  if (existing) {
    db.prepare(
      'UPDATE hosts SET name = ?, hostname = ?, ip = ?, region = ?, os = ?, cpu_cores = ?, mem_total_mb = ?, disk_total_gb = ? WHERE id = ?'
    ).run(name, hostname, ip, region, osName, cpuCores, memTotalMb, diskTotalGb, existing.id);
    logAudit(req.user.username, '更新主机配置', name, req.ip, `更新节点 ${hostKey}`);
    return res.json({ host: db.prepare('SELECT * FROM hosts WHERE id = ?').get(existing.id) });
  }

  const info = db
    .prepare(
      `INSERT INTO hosts (
        host_key, name, hostname, ip, region, os, cpu_cores, mem_total_mb, disk_total_gb,
        status, is_local, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps,
        uptime_sec, last_seen_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'offline', 0, 0, 0, 0, 0, 0, 0, 0, ?, ?)`
    )
    .run(hostKey, name, hostname, ip, region, osName, cpuCores, memTotalMb, diskTotalGb, now, now);

  const id = Number(info.lastInsertRowid);
  logAudit(req.user.username, '新增监控主机', name, req.ip, `注册节点 ${hostKey} (${ip})`);
  return res.status(201).json({ host: db.prepare('SELECT * FROM hosts WHERE id = ?').get(id) });
});

router.delete('/api/hosts/:id', requireAuth, (req, res) => {
  const hostId = Number(req.params.id);
  const host = db.prepare('SELECT * FROM hosts WHERE id = ?').get(hostId);
  if (!host) return res.status(404).json({ error: '主机不存在' });
  if (host.is_local === 1) {
    return res.status(400).json({ error: '本机实时采集节点不可删除' });
  }
  db.prepare('DELETE FROM hosts WHERE id = ?').run(hostId);
  logAudit(req.user.username, '删除监控主机', host.name, req.ip, `移除节点 ${host.host_key}`);
  return res.json({ ok: true });
});

router.post('/api/metrics/report', requireAgentToken, (req, res) => {
  const payload = req.body || {};
  const hostKey = String(payload.host_key || payload.hostname || '').trim();
  if (!hostKey) {
    return res.status(400).json({ error: 'host_key is required' });
  }

  const now = new Date().toISOString();
  const hostname = String(payload.hostname || hostKey).trim();
  const name = String(payload.name || hostname).trim();
  const ip = String(payload.ip || req.ip || '0.0.0.0').replace('::ffff:', '');
  const region = String(payload.region || 'Linux Agent').trim();
  const osName = String(payload.os || 'Linux').trim();
  const cpuCores = Math.max(1, Number(payload.cpu_cores || 1));
  const memTotalMb = Math.max(64, Number(payload.mem_total_mb || 1024));
  const diskTotalGb = Math.max(1, Number(payload.disk_total_gb || 20));

  const cpuUsage = Number(Math.max(0, Math.min(100, Number(payload.cpu_usage || 0))).toFixed(1));
  const memUsage = Number(Math.max(0, Math.min(100, Number(payload.mem_usage || 0))).toFixed(1));
  const diskUsage = Number(Math.max(0, Math.min(100, Number(payload.disk_usage || 0))).toFixed(1));
  const load1m = Number(Number(payload.load_1m || 0).toFixed(2));
  const netRxKbps = Number(Math.max(0, Number(payload.net_rx_kbps || 0)).toFixed(1));
  const netTxKbps = Number(Math.max(0, Number(payload.net_tx_kbps || 0)).toFixed(1));
  const uptimeSec = Math.max(0, Math.floor(Number(payload.uptime_sec || 0)));

  let host = db.prepare('SELECT * FROM hosts WHERE host_key = ?').get(hostKey);
  let hostId;
  if (!host) {
    const info = db
      .prepare(
        `INSERT INTO hosts (
          host_key, name, hostname, ip, region, os, cpu_cores, mem_total_mb, disk_total_gb,
          status, is_local, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps,
          uptime_sec, last_seen_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        hostKey,
        name,
        hostname,
        ip,
        region,
        osName,
        cpuCores,
        memTotalMb,
        diskTotalGb,
        cpuUsage,
        memUsage,
        diskUsage,
        load1m,
        netRxKbps,
        netTxKbps,
        uptimeSec,
        now,
        now
      );
    hostId = Number(info.lastInsertRowid);
  } else {
    hostId = host.id;
    db.prepare(
      `UPDATE hosts SET
        hostname = ?, ip = ?, os = ?, cpu_cores = ?, mem_total_mb = ?, disk_total_gb = ?,
        status = 'online', cpu_usage = ?, mem_usage = ?, disk_usage = ?, load_1m = ?,
        net_rx_kbps = ?, net_tx_kbps = ?, uptime_sec = ?, last_seen_at = ?
      WHERE id = ?`
    ).run(
      hostname,
      ip,
      osName,
      cpuCores,
      memTotalMb,
      diskTotalGb,
      cpuUsage,
      memUsage,
      diskUsage,
      load1m,
      netRxKbps,
      netTxKbps,
      uptimeSec,
      now,
      hostId
    );
  }

  db.prepare(
    'INSERT INTO host_metrics (host_id, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(hostId, cpuUsage, memUsage, diskUsage, load1m, netRxKbps, netTxKbps, now);

  db.prepare(
    `DELETE FROM host_metrics WHERE host_id = ? AND id NOT IN (
      SELECT id FROM host_metrics WHERE host_id = ? ORDER BY id DESC LIMIT 120
    )`
  ).run(hostId, hostId);

  host = db.prepare('SELECT * FROM hosts WHERE id = ?').get(hostId);
  evaluateAlerts(host, { cpu_usage: cpuUsage, mem_usage: memUsage, disk_usage: diskUsage });

  return res.json({ ok: true, host_id: hostId, recorded_at: now });
});

router.get('/api/alerts', requireAuth, (req, res) => {
  const alerts = db.prepare('SELECT * FROM alerts ORDER BY id DESC LIMIT 100').all();
  res.json({ alerts });
});

router.put('/api/alerts/:id/resolve', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const now = new Date().toISOString();
  const alert = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  if (!alert) return res.status(404).json({ error: '告警记录不存在' });
  db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ?").run(now, id);
  logAudit(req.user.username, '处理告警', alert.host_name, req.ip, `手动确认解决：${alert.message}`);
  return res.json({ ok: true });
});

router.get('/api/settings/monitor', requireAuth, (req, res) => {
  res.json({
    alert_cpu_threshold: Number(getSetting('alert_cpu_threshold', '85')),
    alert_mem_threshold: Number(getSetting('alert_mem_threshold', '85')),
    alert_disk_threshold: Number(getSetting('alert_disk_threshold', '85')),
    webhook_url: getSetting('webhook_url', ''),
    webhook_type: getSetting('webhook_type', 'wecom'),
    agent_token: getSetting('agent_token', '')
  });
});

router.put('/api/settings/monitor', requireAuth, (req, res) => {
  const cpu = Math.max(10, Math.min(100, Number(req.body?.alert_cpu_threshold || 85)));
  const mem = Math.max(10, Math.min(100, Number(req.body?.alert_mem_threshold || 85)));
  const disk = Math.max(10, Math.min(100, Number(req.body?.alert_disk_threshold || 85)));
  const webhookUrl = String(req.body?.webhook_url || '').trim();
  const webhookType = String(req.body?.webhook_type || 'wecom').trim();
  const agentToken = String(req.body?.agent_token || '').trim();

  setSetting('alert_cpu_threshold', cpu);
  setSetting('alert_mem_threshold', mem);
  setSetting('alert_disk_threshold', disk);
  setSetting('webhook_url', webhookUrl);
  setSetting('webhook_type', webhookType);
  if (agentToken.length >= 8) {
    setSetting('agent_token', agentToken);
  }

  logAudit(
    req.user.username,
    '更新监控配置',
    'MonitorSettings',
    req.ip,
    `阈值 CPU:${cpu}% MEM:${mem}% DISK:${disk}%`
  );
  res.json({ ok: true });
});

router.post('/api/settings/webhook-test', requireAuth, async (req, res) => {
  const tempUrl = String(req.body?.webhook_url || '').trim();
  const tempType = String(req.body?.webhook_type || '').trim();
  if (tempUrl) setSetting('webhook_url', tempUrl);
  if (tempType) setSetting('webhook_type', tempType);

  const result = await sendWebhook(
    'OpsLedger 告警通道测试',
    `操作人：${req.user.displayName || req.user.username}\n状态：企业告警通道连通性测试成功（${new Date().toLocaleString('zh-CN')}）`
  );
  if (!result.sent) {
    return res.status(400).json({ error: result.reason || '发送失败' });
  }
  return res.json({ ok: true });
});

export default router;
