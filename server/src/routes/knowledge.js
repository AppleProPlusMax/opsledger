import express from 'express';
import { requireAuth } from '../auth.js';
import { db, logAudit } from '../db.js';

const router = express.Router();

router.get('/api/knowledge', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  let rows = db.prepare('SELECT * FROM knowledge_articles ORDER BY id DESC').all();
  if (category) rows = rows.filter((a) => a.category === category);
  if (q) {
    rows = rows.filter((a) =>
      [a.title, a.tags, a.summary, a.content].join(' ').toLowerCase().includes(q)
    );
  }
  res.json({ articles: rows });
});

router.post('/api/knowledge', requireAuth, (req, res) => {
  const body = req.body || {};
  const title = String(body.title || '').trim();
  const category = String(body.category || '桌面与行政支持').trim();
  const tags = String(body.tags || '').trim();
  const summary = String(body.summary || '').trim();
  const content = String(body.content || '').trim();

  if (!title || !content) {
    return res.status(400).json({ error: '文档标题与正文内容不能为空' });
  }
  const now = new Date().toISOString();
  const info = db
    .prepare(
      'INSERT INTO knowledge_articles (title, category, tags, summary, content, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(title, category, tags, summary, content, now);
  const id = Number(info.lastInsertRowid);
  logAudit(req.user.username, '新增知识库 SOP', title, req.ip, category);
  return res
    .status(201)
    .json({ article: db.prepare('SELECT * FROM knowledge_articles WHERE id = ?').get(id) });
});

router.put('/api/knowledge/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM knowledge_articles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '知识库文档不存在' });

  const body = req.body || {};
  const title = String(body.title ?? existing.title).trim();
  const category = String(body.category ?? existing.category).trim();
  const tags = String(body.tags ?? existing.tags).trim();
  const summary = String(body.summary ?? existing.summary).trim();
  const content = String(body.content ?? existing.content).trim();
  if (!title || !content) {
    return res.status(400).json({ error: '文档标题与正文内容不能为空' });
  }
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE knowledge_articles SET title = ?, category = ?, tags = ?, summary = ?, content = ?, updated_at = ? WHERE id = ?'
  ).run(title, category, tags, summary, content, now, id);

  logAudit(req.user.username, '更新知识库 SOP', title, req.ip, category);
  return res.json({ article: db.prepare('SELECT * FROM knowledge_articles WHERE id = ?').get(id) });
});

router.delete('/api/knowledge/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM knowledge_articles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '知识库文档不存在' });
  db.prepare('DELETE FROM knowledge_articles WHERE id = ?').run(id);
  logAudit(req.user.username, '删除知识库 SOP', existing.title, req.ip, '');
  return res.json({ ok: true });
});

export default router;
