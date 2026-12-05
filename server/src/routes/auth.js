import express from 'express';
import { hashPassword, requireAuth, signToken, verifyPassword } from '../auth.js';
import { db, logAudit } from '../db.js';

const router = express.Router();

router.post('/api/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    return res.status(400).json({ error: '请输入用户名和密码' });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    logAudit(username || 'unknown', '登录失败', 'Auth', req.ip, '用户名或密码错误');
    return res.status(401).json({ error: '用户名或密码错误' });
  }

  const token = signToken({
    uid: user.id,
    username: user.username,
    displayName: user.display_name,
    role: user.role
  });

  logAudit(user.username, '登录系统', 'Auth', req.ip, '管理员登录成功');
  return res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role
    }
  });
});

router.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

router.post('/api/auth/password', requireAuth, (req, res) => {
  const oldPassword = String(req.body?.oldPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    return res.status(400).json({ error: '新密码长度不能少于 6 位' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.uid);
  if (!user || !verifyPassword(oldPassword, user.password_hash)) {
    return res.status(400).json({ error: '原密码校验失败' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    user.id
  );
  logAudit(req.user.username, '修改密码', 'Auth', req.ip, '管理员修改登录密码');
  return res.json({ ok: true });
});

export default router;
