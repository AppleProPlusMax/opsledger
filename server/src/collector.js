import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { db, getSetting } from './db.js';

let collectorTimer = null;
let prevCpuTimes = null;

function sampleCpuSnapshot() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total, cores: cpus.length || 1 };
}

function getCpuUsagePercent() {
  const current = sampleCpuSnapshot();
  if (!prevCpuTimes) {
    prevCpuTimes = current;
    const busy = current.total - current.idle;
    return current.total > 0 ? Number(((busy / current.total) * 100).toFixed(1)) : 0;
  }
  const totalDelta = current.total - prevCpuTimes.total;
  const idleDelta = current.idle - prevCpuTimes.idle;
  prevCpuTimes = current;
  if (totalDelta <= 0) return 0;
  const usage = ((totalDelta - idleDelta) / totalDelta) * 100;
  return Number(Math.max(0, Math.min(100, usage)).toFixed(1));
}

function getDiskStats() {
  try {
    const rootTarget = process.platform === 'win32' ? path.parse(process.cwd()).root : '/';
    const stat = fs.statfsSync(rootTarget);
    const totalBytes = Number(stat.blocks) * Number(stat.bsize);
    const freeBytes = Number(stat.bavail ?? stat.bfree) * Number(stat.bsize);
    const totalGb = Number((totalBytes / 1024 ** 3).toFixed(1));
    const diskUsage =
      totalBytes > 0 ? Number((((totalBytes - freeBytes) / totalBytes) * 100).toFixed(1)) : 0;
    return { totalGb: totalGb || 40, diskUsage };
  } catch {
    return { totalGb: 40, diskUsage: 0 };
  }
}

function getPrimaryIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

const DEMO_KEYS = new Set(['shanghai-app-01', 'branch-db-01']);

/** Compute live online/offline status across all hosts (stale > 120s => offline). */
export function computeEffectiveHosts() {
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

export async function sendWebhook(title, content, override = {}) {
  const url = String(override.url ?? getSetting('webhook_url', '')).trim();
  if (!url) {
    return { sent: false, reason: 'Webhook URL 未配置' };
  }
  const type = String(override.type ?? getSetting('webhook_type', 'wecom')).trim();
  let body;
  if (type === 'dingtalk') {
    body = {
      msgtype: 'markdown',
      markdown: { title, text: `### ${title}\n\n${content}` }
    };
  } else if (type === 'feishu') {
    body = {
      msg_type: 'text',
      content: { text: `[OpsLedger] ${title}\n${content}` }
    };
  } else if (type === 'wecom') {
    body = {
      msgtype: 'markdown',
      markdown: { content: `**${title}**\n${content}` }
    };
  } else {
    body = {
      source: 'OpsLedger',
      title,
      message: content,
      timestamp: new Date().toISOString()
    };
  }

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000)
    });
    if (!resp.ok) {
      return { sent: false, reason: `HTTP ${resp.status}` };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, reason: err?.message || '请求超时或网络不可达' };
  }
}

export function evaluateAlerts(host, metrics) {
  const now = new Date().toISOString();
  const checks = [
    {
      metricType: 'cpu',
      label: 'CPU 使用率',
      value: Number(metrics.cpu_usage || 0),
      threshold: Number(getSetting('alert_cpu_threshold', '85'))
    },
    {
      metricType: 'mem',
      label: '内存使用率',
      value: Number(metrics.mem_usage || 0),
      threshold: Number(getSetting('alert_mem_threshold', '85'))
    },
    {
      metricType: 'disk',
      label: '磁盘使用率',
      value: Number(metrics.disk_usage || 0),
      threshold: Number(getSetting('alert_disk_threshold', '85'))
    }
  ];

  for (const item of checks) {
    const existingOpen = db
      .prepare(
        "SELECT id FROM alerts WHERE host_id = ? AND metric_type = ? AND status = 'open' LIMIT 1"
      )
      .get(host.id, item.metricType);

    if (item.value >= item.threshold) {
      if (!existingOpen) {
        const level = item.value >= Math.min(98, item.threshold + 10) ? 'critical' : 'warning';
        const message = `${host.name} (${host.ip}) ${item.label}达到 ${item.value}%（阈值 ${item.threshold}%）`;
        db.prepare(
          'INSERT INTO alerts (host_id, host_name, level, metric_type, message, value, threshold, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          host.id,
          host.name,
          level,
          item.metricType,
          message,
          item.value,
          item.threshold,
          'open',
          now
        );
        sendWebhook('OpsLedger 主机资源告警', message).catch(() => {});
      }
    } else if (existingOpen) {
      db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ?").run(
        now,
        existingOpen.id
      );
    }
  }
}

export function collectLocalMetrics() {
  const now = new Date().toISOString();
  const cpus = os.cpus();
  const cpuCores = cpus.length || 1;
  const memTotalMb = Math.round(os.totalmem() / 1024 / 1024);
  const memFreeMb = Math.round(os.freemem() / 1024 / 1024);
  const memUsage =
    memTotalMb > 0 ? Number((((memTotalMb - memFreeMb) / memTotalMb) * 100).toFixed(1)) : 0;
  const cpuUsage = getCpuUsagePercent();
  const { totalGb, diskUsage } = getDiskStats();
  const load1m = Number((os.loadavg()[0] || 0).toFixed(2));
  const uptimeSec = Math.floor(os.uptime());
  const hostname = os.hostname();
  const ip = getPrimaryIp();
  const osLabel = `${os.type()} ${os.release()}`;

  const existing = db.prepare("SELECT * FROM hosts WHERE host_key = 'local-host'").get();
  let hostId;
  if (!existing) {
    const info = db
      .prepare(
        `INSERT INTO hosts (
          host_key, name, hostname, ip, region, os, cpu_cores, mem_total_mb, disk_total_gb,
          status, is_local, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps,
          uptime_sec, last_seen_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'online', 1, ?, ?, ?, ?, 0, 0, ?, ?, ?)`
      )
      .run(
        'local-host',
        `本机实时节点 (${hostname})`,
        hostname,
        ip,
        '主控运行环境',
        osLabel,
        cpuCores,
        memTotalMb,
        totalGb,
        cpuUsage,
        memUsage,
        diskUsage,
        load1m,
        uptimeSec,
        now,
        now
      );
    hostId = Number(info.lastInsertRowid);
  } else {
    hostId = existing.id;
    db.prepare(
      `UPDATE hosts SET
        hostname = ?, ip = ?, os = ?, cpu_cores = ?, mem_total_mb = ?, disk_total_gb = ?,
        status = 'online', cpu_usage = ?, mem_usage = ?, disk_usage = ?, load_1m = ?,
        uptime_sec = ?, last_seen_at = ?
      WHERE id = ?`
    ).run(
      hostname,
      ip,
      osLabel,
      cpuCores,
      memTotalMb,
      totalGb,
      cpuUsage,
      memUsage,
      diskUsage,
      load1m,
      uptimeSec,
      now,
      hostId
    );
  }

  db.prepare(
    'INSERT INTO host_metrics (host_id, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps, recorded_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?)'
  ).run(hostId, cpuUsage, memUsage, diskUsage, load1m, now);

  // Prune old metric samples beyond 120 per host
  db.prepare(
    `DELETE FROM host_metrics WHERE host_id = ? AND id NOT IN (
      SELECT id FROM host_metrics WHERE host_id = ? ORDER BY id DESC LIMIT 120
    )`
  ).run(hostId, hostId);

  const hostRow = db.prepare('SELECT * FROM hosts WHERE id = ?').get(hostId);
  if (hostRow) {
    evaluateAlerts(hostRow, { cpu_usage: cpuUsage, mem_usage: memUsage, disk_usage: diskUsage });
  }
}

export function startCollector() {
  if (collectorTimer) return;
  prevCpuTimes = sampleCpuSnapshot();
  setTimeout(() => {
    try {
      collectLocalMetrics();
    } catch {
      // ignore startup sample error
    }
  }, 300);

  collectorTimer = setInterval(() => {
    try {
      collectLocalMetrics();
    } catch {
      // keep interval alive
    }
  }, 15000);
}

export function stopCollector() {
  if (collectorTimer) {
    clearInterval(collectorTimer);
    collectorTimer = null;
  }
}
