import express from 'express';
import { requireAuth } from '../auth.js';
import { db, logAudit } from '../db.js';
import { formatLocalDate } from '../utils.js';

const router = express.Router();
const ALLOWED_BASE_STATUS = new Set(['pass', 'warn', 'fail']);

router.get('/api/security/baselines', requireAuth, (req, res) => {
  const baselines = db.prepare('SELECT * FROM security_baselines ORDER BY code ASC').all();
  const passCount = baselines.filter((b) => b.status === 'pass').length;
  const score = baselines.length ? Math.round((passCount / baselines.length) * 100) : 100;
  res.json({ baselines, score });
});

router.put('/api/security/baselines/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM security_baselines WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '基线项目不存在' });

  const status = ALLOWED_BASE_STATUS.has(req.body?.status) ? req.body.status : existing.status;
  const note = String(req.body?.note ?? existing.note).trim();
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE security_baselines SET status = ?, note = ?, checked_by = ?, checked_at = ? WHERE id = ?'
  ).run(status, note, req.user.displayName || req.user.username, now, id);

  logAudit(
    req.user.username,
    '更新安全基线',
    existing.code,
    req.ip,
    `${existing.title} -> ${status}`
  );
  const baselines = db.prepare('SELECT status FROM security_baselines').all();
  const passCount = baselines.filter((b) => b.status === 'pass').length;
  const score = baselines.length ? Math.round((passCount / baselines.length) * 100) : 100;
  return res.json({
    baseline: db.prepare('SELECT * FROM security_baselines WHERE id = ?').get(id),
    score
  });
});

router.get('/api/security/inspections', requireAuth, (req, res) => {
  const inspections = db
    .prepare('SELECT * FROM inspections ORDER BY inspect_date DESC, id DESC LIMIT 60')
    .all();
  res.json({ inspections });
});

router.post('/api/security/inspections', requireAuth, (req, res) => {
  const body = req.body || {};
  const inspectDate = String(body.inspect_date || formatLocalDate()).trim();
  const inspector = String(body.inspector || req.user.displayName || req.user.username).trim();
  const temperature = Number(body.temperature ?? 22.0);
  const humidity = Number(body.humidity ?? 46.0);
  if (!Number.isFinite(temperature) || !Number.isFinite(humidity)) {
    return res.status(400).json({ error: '温湿度必须为有效数值' });
  }
  const upsStatus = String(body.ups_status || '正常').trim();
  const acStatus = String(body.ac_status || '正常').trim();
  const networkStatus = String(body.network_status || '正常').trim();
  const backupStatus = String(body.backup_status || '正常').trim();
  const securityStatus = String(body.security_status || '正常').trim();
  const result = String(body.result || '正常').trim();
  const remark = String(body.remark || '').trim();
  const now = new Date().toISOString();

  const info = db
    .prepare(
      `INSERT INTO inspections (
        inspect_date, inspector, temperature, humidity, ups_status, ac_status,
        network_status, backup_status, security_status, result, remark, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      inspectDate,
      inspector,
      temperature,
      humidity,
      upsStatus,
      acStatus,
      networkStatus,
      backupStatus,
      securityStatus,
      result,
      remark,
      now
    );

  const id = Number(info.lastInsertRowid);
  logAudit(
    req.user.username,
    '新增机房巡检',
    inspectDate,
    req.ip,
    `温度:${temperature}℃ 湿度:${humidity}% 结论:${result}`
  );
  return res
    .status(201)
    .json({ inspection: db.prepare('SELECT * FROM inspections WHERE id = ?').get(id) });
});

router.delete('/api/security/inspections/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM inspections WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '巡检记录不存在' });
  db.prepare('DELETE FROM inspections WHERE id = ?').run(id);
  logAudit(req.user.username, '删除机房巡检', existing.inspect_date, req.ip, existing.remark);
  return res.json({ ok: true });
});

router.get('/api/security/audit-logs', requireAuth, (req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 120').all();
  res.json({ logs });
});

export default router;
