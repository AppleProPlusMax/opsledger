import express from 'express';
import { requireAuth } from '../auth.js';
import { sendWebhook } from '../collector.js';
import { db, logAudit } from '../db.js';
import { formatLocalDate } from '../utils.js';

const router = express.Router();

const ALLOWED_PRIORITIES = new Set(['urgent', 'high', 'normal', 'low']);
const ALLOWED_STATUSES = new Set(['open', 'in_progress', 'resolved', 'closed']);

function generateTicketNo() {
  const datePart = formatLocalDate().replaceAll('-', '');
  const prefix = `TK-${datePart}-`;
  const count = db
    .prepare('SELECT COUNT(*) AS cnt FROM tickets WHERE ticket_no LIKE ?')
    .get(`${prefix}%`).cnt;
  let seq = count + 1;
  let candidate = `${prefix}${String(seq).padStart(3, '0')}`;
  const checkStmt = db.prepare('SELECT id FROM tickets WHERE ticket_no = ?');
  while (checkStmt.get(candidate)) {
    seq += 1;
    candidate = `${prefix}${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}

router.get('/api/tickets', requireAuth, (req, res) => {
  const status = String(req.query.status || '').trim();
  const priority = String(req.query.priority || '').trim();
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  const allRows = db
    .prepare(
      `SELECT * FROM tickets ORDER BY
        CASE status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'resolved' THEN 2 ELSE 3 END,
        CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
        id DESC`
    )
    .all();

  let open = 0;
  let inProgress = 0;
  let resolved = 0;
  let closed = 0;
  let urgent = 0;
  for (const t of allRows) {
    if (t.status === 'open') open++;
    else if (t.status === 'in_progress') inProgress++;
    else if (t.status === 'resolved') resolved++;
    else if (t.status === 'closed') closed++;
    if ((t.status === 'open' || t.status === 'in_progress') && (t.priority === 'urgent' || t.priority === 'high')) {
      urgent++;
    }
  }
  const summary = {
    total: allRows.length,
    open,
    inProgress,
    resolved,
    closed,
    urgent
  };

  let rows = allRows;
  if (status) rows = rows.filter((t) => t.status === status);
  if (priority) rows = rows.filter((t) => t.priority === priority);
  if (category) rows = rows.filter((t) => t.category === category);
  if (q) {
    rows = rows.filter((t) =>
      [t.ticket_no, t.asset_code, t.title, t.reporter, t.department, t.description]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }
  res.json({ tickets: rows, summary });
});

router.post('/api/tickets', requireAuth, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const reporter = String(body.reporter || '').trim();
  if (!title || !reporter) {
    return res.status(400).json({ error: '故障标题和报修人不能为空' });
  }

  const ticketNo = generateTicketNo();
  const now = new Date().toISOString();
  const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : 'normal';
  const category = String(body.category || '桌面与系统支持').trim();
  const assetCode = String(body.asset_code || '').trim();
  const department = String(body.department || '').trim();
  const phone = String(body.phone || '').trim();
  const description = String(body.description || '').trim();

  const info = db
    .prepare(
      `INSERT INTO tickets (
        ticket_no, asset_code, title, category, priority, reporter, department, phone,
        description, status, resolution, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', '', ?, ?)`
    )
    .run(
      ticketNo,
      assetCode,
      title,
      category,
      priority,
      reporter,
      department,
      phone,
      description,
      now,
      now
    );

  const id = Number(info.lastInsertRowid);
  logAudit(req.user.username, '登记报修工单', ticketNo, req.ip, `${title}（${priority}）`);
  return res.status(201).json({ ticket: db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) });
});

router.put('/api/tickets/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '工单不存在' });

  const body = req.body || {};
  const status = ALLOWED_STATUSES.has(body.status) ? body.status : existing.status;
  const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : existing.priority;
  const resolution = String(body.resolution ?? existing.resolution).trim();
  const title = String(body.title ?? existing.title).trim();
  if (!title) {
    return res.status(400).json({ error: '故障标题不能为空' });
  }
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE tickets SET title = ?, status = ?, priority = ?, resolution = ?, updated_at = ? WHERE id = ?'
  ).run(title, status, priority, resolution, now, id);

  logAudit(
    req.user.username,
    '更新工单状态',
    existing.ticket_no,
    req.ip,
    `状态变更：${existing.status} -> ${status}`
  );
  return res.json({ ticket: db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) });
});

router.delete('/api/tickets/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '工单不存在' });
  db.prepare('DELETE FROM tickets WHERE id = ?').run(id);
  logAudit(req.user.username, '删除工单', existing.ticket_no, req.ip, existing.title);
  return res.json({ ok: true });
});

router.post('/api/public/tickets', (req, res) => {
  const body = req.body || {};
  const assetCode = String(body.asset_code || '').trim().slice(0, 64);
  const title = String(body.title || '').trim().slice(0, 120);
  const category = String(body.category || '桌面与外设故障').trim().slice(0, 40);
  const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : 'normal';
  const reporter = String(body.reporter || '').trim().slice(0, 40);
  const department = String(body.department || '').trim().slice(0, 40);
  const phone = String(body.phone || '').trim().slice(0, 30);
  const description = String(body.description || '').trim().slice(0, 1000);

  if (!title || !reporter) {
    return res.status(400).json({ error: '请填写故障简述与报修人姓名' });
  }

  const ticketNo = generateTicketNo();
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO tickets (
        ticket_no, asset_code, title, category, priority, reporter, department, phone,
        description, status, resolution, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', '', ?, ?)`
    )
    .run(
      ticketNo,
      assetCode,
      title,
      category,
      priority,
      reporter,
      department,
      phone,
      description,
      now,
      now
    );

  const id = Number(info.lastInsertRowid);
  logAudit('mobile-qr', '扫码提交报修', ticketNo, req.ip, `资产 ${assetCode || '-'}：${title}`);

  if (priority === 'urgent' || priority === 'high') {
    sendWebhook(
      'OpsLedger 紧急故障报修通知',
      `单号：${ticketNo}\n部门/报修人：${department || '-'} / ${reporter}\n资产：${assetCode || '-'}\n问题：${title}`
    ).catch(() => {});
  }

  return res.status(201).json({
    ticket: {
      id,
      ticket_no: ticketNo,
      status: 'open',
      priority,
      created_at: now
    }
  });
});

export default router;
