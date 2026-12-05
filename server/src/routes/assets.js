import express from 'express';
import { requireAuth } from '../auth.js';
import { db, logAudit } from '../db.js';
import { formatLocalDate, localDaysFromToday } from '../utils.js';

const router = express.Router();

const ALLOWED_STATUS = new Set(['in_use', 'idle', 'repairing', 'scrapped']);

function csvCell(val) {
  const raw = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

function parseCsvText(csvText) {
  const clean = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== '')) rows.push(row);
  }
  return rows;
}

router.get('/api/assets/export', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM assets ORDER BY asset_code ASC').all();
  const headers = [
    '资产编号',
    '设备名称',
    '设备类别',
    '品牌型号',
    '序列号',
    '使用部门',
    '责任人',
    '存放位置',
    '购入日期',
    '过保日期',
    '资产状态',
    '备注'
  ];
  const statusMap = {
    in_use: '在用',
    idle: '闲置',
    repairing: '维修中',
    scrapped: '已报废'
  };

  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((a) =>
      [
        a.asset_code,
        a.name,
        a.category,
        a.model,
        a.serial_no,
        a.department,
        a.owner,
        a.location,
        a.purchase_date,
        a.warranty_date,
        statusMap[a.status] || a.status,
        a.remark
      ]
        .map(csvCell)
        .join(',')
    )
  ];

  logAudit(req.user.username, '导出资产盘点表', 'AssetsCSV', req.ip, `共导出 ${rows.length} 条记录`);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="opsledger-assets-${formatLocalDate()}.csv"`
  );
  res.send('\uFEFF' + lines.join('\r\n'));
});

router.post('/api/assets/import', requireAuth, (req, res) => {
  let items = Array.isArray(req.body?.items) ? req.body.items : null;
  if (!items && typeof req.body?.csv === 'string') {
    const table = parseCsvText(req.body.csv);
    if (table.length < 2) {
      return res.status(400).json({ error: 'CSV 内容为空或缺少数据行' });
    }
    const header = table[0];
    const findIdx = (...names) =>
      header.findIndex((h) => names.some((n) => h.toLowerCase() === n.toLowerCase()));

    const idxCode = findIdx('资产编号', 'asset_code');
    const idxName = findIdx('设备名称', 'name');
    const idxCat = findIdx('设备类别', 'category');
    const idxModel = findIdx('品牌型号', 'model');
    const idxSn = findIdx('序列号', 'serial_no');
    const idxDept = findIdx('使用部门', 'department');
    const idxOwner = findIdx('责任人', 'owner');
    const idxLoc = findIdx('存放位置', 'location');
    const idxPurchase = findIdx('购入日期', 'purchase_date');
    const idxWarranty = findIdx('过保日期', 'warranty_date');
    const idxStatus = findIdx('资产状态', 'status');
    const idxRemark = findIdx('备注', 'remark');

    if (idxCode === -1 || idxName === -1) {
      return res.status(400).json({ error: 'CSV 表头必须包含“资产编号”和“设备名称”列' });
    }

    const revStatus = { 在用: 'in_use', 闲置: 'idle', 维修中: 'repairing', 已报废: 'scrapped' };
    const stripCsvEscape = (v) => String(v ?? '').replace(/^'(?=[=+\-@\t\r])/, '');
    items = table.slice(1).map((cols) => ({
      asset_code: (cols[idxCode] || '').replace(/^'/, ''),
      name: stripCsvEscape(cols[idxName] || ''),
      category: idxCat >= 0 ? stripCsvEscape(cols[idxCat] || '') || '台式机' : '台式机',
      model: idxModel >= 0 ? stripCsvEscape(cols[idxModel] || '') : '',
      serial_no: idxSn >= 0 ? stripCsvEscape(cols[idxSn] || '') : '',
      department: idxDept >= 0 ? stripCsvEscape(cols[idxDept] || '') || '综合管理部' : '综合管理部',
      owner: idxOwner >= 0 ? stripCsvEscape(cols[idxOwner] || '') : '',
      location: idxLoc >= 0 ? stripCsvEscape(cols[idxLoc] || '') : '',
      purchase_date: idxPurchase >= 0 ? stripCsvEscape(cols[idxPurchase] || '') : '',
      warranty_date: idxWarranty >= 0 ? stripCsvEscape(cols[idxWarranty] || '') : '',
      status: idxStatus >= 0 ? revStatus[cols[idxStatus]] || cols[idxStatus] || 'in_use' : 'in_use',
      remark: idxRemark >= 0 ? stripCsvEscape(cols[idxRemark] || '') : ''
    }));
  }

  if (!items || items.length === 0) {
    return res.status(400).json({ error: '未提供可导入的资产数据' });
  }

  const now = new Date().toISOString();
  let imported = 0;
  let updated = 0;

  for (const raw of items) {
    const code = String(raw.asset_code || '').trim();
    const name = String(raw.name || '').trim();
    if (!code || !name) continue;
    const status = ALLOWED_STATUS.has(raw.status) ? raw.status : 'in_use';
    const existing = db.prepare('SELECT id FROM assets WHERE asset_code = ?').get(code);

    if (existing) {
      db.prepare(
        `UPDATE assets SET
          name = ?, category = ?, model = ?, serial_no = ?, department = ?, owner = ?,
          location = ?, purchase_date = ?, warranty_date = ?, status = ?, remark = ?, updated_at = ?
        WHERE id = ?`
      ).run(
        name,
        String(raw.category || '台式机'),
        String(raw.model || ''),
        String(raw.serial_no || ''),
        String(raw.department || '综合管理部'),
        String(raw.owner || ''),
        String(raw.location || ''),
        String(raw.purchase_date || ''),
        String(raw.warranty_date || ''),
        status,
        String(raw.remark || ''),
        now,
        existing.id
      );
      updated++;
    } else {
      const info = db
        .prepare(
          `INSERT INTO assets (
            asset_code, name, category, model, serial_no, department, owner, location,
            purchase_date, warranty_date, status, remark, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          code,
          name,
          String(raw.category || '台式机'),
          String(raw.model || ''),
          String(raw.serial_no || ''),
          String(raw.department || '综合管理部'),
          String(raw.owner || ''),
          String(raw.location || ''),
          String(raw.purchase_date || ''),
          String(raw.warranty_date || ''),
          status,
          String(raw.remark || ''),
          now,
          now
        );
      db.prepare(
        'INSERT INTO asset_logs (asset_id, action, operator, detail, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(
        Number(info.lastInsertRowid),
        '批量导入',
        req.user.username,
        `CSV 批量盘点入库（${raw.department || '综合管理部'}）`,
        now
      );
      imported++;
    }
  }

  logAudit(
    req.user.username,
    '批量导入资产',
    'AssetsCSV',
    req.ip,
    `新增 ${imported} 条，更新 ${updated} 条`
  );
  return res.json({ imported, updated, total: imported + updated });
});

router.get('/api/assets', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const status = String(req.query.status || '').trim();
  const department = String(req.query.department || '').trim();
  const warranty = String(req.query.warranty || '').trim();

  const allRows = db.prepare('SELECT * FROM assets ORDER BY id DESC').all();
  const today = localDaysFromToday(0);
  const in90Days = localDaysFromToday(90);

  let inUse = 0;
  let repairing = 0;
  let expiring = 0;
  let expired = 0;
  const currentYear = String(new Date().getFullYear());
  const codePattern = new RegExp(`^IT-${currentYear}-(\\d+)$`);
  let maxSeq = 0;

  for (const a of allRows) {
    if (a.status === 'in_use') inUse++;
    if (a.status === 'repairing') repairing++;
    if (a.warranty_date) {
      if (a.warranty_date < today) expired++;
      else if (a.warranty_date <= in90Days) expiring++;
    }
    const m = String(a.asset_code || '').match(codePattern);
    if (m) {
      const seq = Number(m[1]);
      if (seq > maxSeq) maxSeq = seq;
    }
  }
  const summary = {
    total: allRows.length,
    inUse,
    repairing,
    expiring,
    expired
  };
  const nextCode = `IT-${currentYear}-${String(maxSeq + 1).padStart(4, '0')}`;

  let rows = allRows;
  if (q) {
    rows = rows.filter((a) =>
      [a.asset_code, a.name, a.model, a.serial_no, a.owner, a.department, a.location]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }
  if (category) rows = rows.filter((a) => a.category === category);
  if (status) rows = rows.filter((a) => a.status === status);
  if (department) rows = rows.filter((a) => a.department === department);
  if (warranty === 'expired') {
    rows = rows.filter((a) => a.warranty_date && a.warranty_date < today);
  } else if (warranty === 'expiring') {
    rows = rows.filter((a) => a.warranty_date && a.warranty_date >= today && a.warranty_date <= in90Days);
  }

  res.json({ assets: rows, summary, nextCode });
});

router.post('/api/assets', requireAuth, (req, res) => {
  const body = req.body || {};
  const assetCode = String(body.asset_code || '').trim();
  const name = String(body.name || '').trim();
  const category = String(body.category || '台式机').trim();
  const model = String(body.model || '').trim();
  const serialNo = String(body.serial_no || '').trim();
  const department = String(body.department || '信息科技部').trim();
  const owner = String(body.owner || '').trim();
  const location = String(body.location || '').trim();
  const purchaseDate = String(body.purchase_date || '').trim();
  const warrantyDate = String(body.warranty_date || '').trim();
  const status = ALLOWED_STATUS.has(body.status) ? body.status : 'in_use';
  const remark = String(body.remark || '').trim();

  if (!assetCode || !name || !model) {
    return res.status(400).json({ error: '资产编号、设备名称、品牌型号不能为空' });
  }

  const dup = db.prepare('SELECT id FROM assets WHERE asset_code = ?').get(assetCode);
  if (dup) {
    return res.status(409).json({ error: `资产编号 ${assetCode} 已存在` });
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO assets (
        asset_code, name, category, model, serial_no, department, owner, location,
        purchase_date, warranty_date, status, remark, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      assetCode,
      name,
      category,
      model,
      serialNo,
      department,
      owner,
      location,
      purchaseDate,
      warrantyDate,
      status,
      remark,
      now,
      now
    );
  const id = Number(info.lastInsertRowid);

  db.prepare(
    'INSERT INTO asset_logs (asset_id, action, operator, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, '新增入库', req.user.username, `分配至 ${department}（责任人：${owner || '未指定'}）`, now);

  logAudit(req.user.username, '新增固定资产', assetCode, req.ip, `${name} (${model})`);
  return res.status(201).json({ asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(id) });
});

router.put('/api/assets/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '资产不存在' });

  const body = req.body || {};
  const name = String(body.name ?? existing.name).trim();
  const category = String(body.category ?? existing.category).trim();
  const model = String(body.model ?? existing.model).trim();
  const serialNo = String(body.serial_no ?? existing.serial_no).trim();
  const department = String(body.department ?? existing.department).trim();
  const owner = String(body.owner ?? existing.owner).trim();
  const location = String(body.location ?? existing.location).trim();
  const purchaseDate = String(body.purchase_date ?? existing.purchase_date).trim();
  const warrantyDate = String(body.warranty_date ?? existing.warranty_date).trim();
  const status = ALLOWED_STATUS.has(body.status) ? body.status : existing.status;
  const remark = String(body.remark ?? existing.remark).trim();
  if (!name || !model) {
    return res.status(400).json({ error: '设备名称和品牌型号不能为空' });
  }
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE assets SET
      name = ?, category = ?, model = ?, serial_no = ?, department = ?, owner = ?,
      location = ?, purchase_date = ?, warranty_date = ?, status = ?, remark = ?, updated_at = ?
    WHERE id = ?`
  ).run(
    name,
    category,
    model,
    serialNo,
    department,
    owner,
    location,
    purchaseDate,
    warrantyDate,
    status,
    remark,
    now,
    id
  );

  db.prepare(
    'INSERT INTO asset_logs (asset_id, action, operator, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, '信息变更', req.user.username, `更新设备信息，当前部门：${department}，状态：${status}`, now);

  logAudit(req.user.username, '编辑固定资产', existing.asset_code, req.ip, `更新 ${name}`);
  return res.json({ asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(id) });
});

router.post('/api/assets/:id/transfer', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '资产不存在' });

  const department = String(req.body?.department || existing.department).trim();
  const owner = String(req.body?.owner ?? existing.owner).trim();
  const location = String(req.body?.location ?? existing.location).trim();
  const status = ALLOWED_STATUS.has(req.body?.status) ? req.body.status : existing.status;
  const note = String(req.body?.note || '').trim();
  const now = new Date().toISOString();

  db.prepare(
    'UPDATE assets SET department = ?, owner = ?, location = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(department, owner, location, status, now, id);

  const detail = `从 [${existing.department}/${existing.owner || '-'}] 调拨至 [${department}/${owner || '-'}]，位置：${location || '-'}${note ? `；说明：${note}` : ''}`;
  db.prepare(
    'INSERT INTO asset_logs (asset_id, action, operator, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, '领用调拨', req.user.username, detail, now);

  logAudit(req.user.username, '资产调拨', existing.asset_code, req.ip, detail);
  return res.json({ asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(id) });
});

router.get('/api/assets/:id/logs', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const logs = db
    .prepare('SELECT * FROM asset_logs WHERE asset_id = ? ORDER BY id DESC')
    .all(id);
  res.json({ logs });
});

router.delete('/api/assets/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM assets WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: '资产不存在' });
  db.prepare('DELETE FROM assets WHERE id = ?').run(id);
  logAudit(req.user.username, '删除固定资产', existing.asset_code, req.ip, existing.name);
  return res.json({ ok: true });
});

router.get('/api/public/assets/:code', (req, res) => {
  const code = String(req.params.code || '').trim();
  if (!code || code.length > 64) {
    return res.status(400).json({ error: '无效的资产编号' });
  }
  const asset = db
    .prepare(
      'SELECT asset_code, name, category, model, department, owner, location, warranty_date, status FROM assets WHERE asset_code = ?'
    )
    .get(code);
  if (!asset) {
    return res.status(404).json({ error: '未找到该资产台账信息' });
  }
  return res.json({ asset });
});

export default router;
