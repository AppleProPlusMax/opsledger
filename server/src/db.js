import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  ADMIN_PASS,
  ADMIN_USER,
  AGENT_TOKEN_ENV,
  DB_PATH,
  JWT_SECRET_ENV,
  WEBHOOK_URL_ENV
} from './config.js';
import { localDaysFromToday } from './utils.js';

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec(
  'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL; PRAGMA temp_store = MEMORY; PRAGMA cache_size = -16000;'
);

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hosts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  hostname TEXT NOT NULL,
  ip TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '本地节点',
  os TEXT NOT NULL DEFAULT 'Linux',
  cpu_cores INTEGER NOT NULL DEFAULT 1,
  mem_total_mb INTEGER NOT NULL DEFAULT 1024,
  disk_total_gb REAL NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'online',
  is_local INTEGER NOT NULL DEFAULT 0,
  cpu_usage REAL NOT NULL DEFAULT 0,
  mem_usage REAL NOT NULL DEFAULT 0,
  disk_usage REAL NOT NULL DEFAULT 0,
  load_1m REAL NOT NULL DEFAULT 0,
  net_rx_kbps REAL NOT NULL DEFAULT 0,
  net_tx_kbps REAL NOT NULL DEFAULT 0,
  uptime_sec INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS host_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_id INTEGER NOT NULL,
  cpu_usage REAL NOT NULL,
  mem_usage REAL NOT NULL,
  disk_usage REAL NOT NULL,
  load_1m REAL NOT NULL DEFAULT 0,
  net_rx_kbps REAL NOT NULL DEFAULT 0,
  net_tx_kbps REAL NOT NULL DEFAULT 0,
  recorded_at TEXT NOT NULL,
  FOREIGN KEY (host_id) REFERENCES hosts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_host_metrics_host_time
  ON host_metrics(host_id, recorded_at);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  host_id INTEGER,
  host_name TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'warning',
  metric_type TEXT NOT NULL,
  message TEXT NOT NULL,
  value REAL NOT NULL DEFAULT 0,
  threshold REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  model TEXT NOT NULL,
  serial_no TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL,
  owner TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  purchase_date TEXT NOT NULL DEFAULT '',
  warranty_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'in_use',
  remark TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  operator TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_no TEXT NOT NULL UNIQUE,
  asset_code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal',
  reporter TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  resolution TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_baselines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  command_hint TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'warn',
  checked_by TEXT NOT NULL DEFAULT '系统初始化',
  checked_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS inspections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inspect_date TEXT NOT NULL,
  inspector TEXT NOT NULL,
  temperature REAL NOT NULL DEFAULT 22.0,
  humidity REAL NOT NULL DEFAULT 48.0,
  ups_status TEXT NOT NULL DEFAULT '正常',
  ac_status TEXT NOT NULL DEFAULT '正常',
  network_status TEXT NOT NULL DEFAULT '正常',
  backup_status TEXT NOT NULL DEFAULT '正常',
  security_status TEXT NOT NULL DEFAULT '正常',
  result TEXT NOT NULL DEFAULT '正常',
  remark TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS knowledge_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_status
  ON alerts(status, id DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status_priority
  ON tickets(status, priority, id DESC);
CREATE INDEX IF NOT EXISTS idx_assets_status
  ON assets(status);
CREATE INDEX IF NOT EXISTS idx_assets_warranty
  ON assets(warranty_date);
CREATE INDEX IF NOT EXISTS idx_inspections_date
  ON inspections(inspect_date DESC, id DESC);
`);

export function hashPasswordLocal(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

export function logAudit(actor, action, target = '', ip = '', detail = '') {
  const now = new Date().toISOString();
  const cleanIp = String(ip || '').replace(/^::ffff:/, '');
  db.prepare(
    'INSERT INTO audit_logs (actor, action, target, ip, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actor || 'system', action, target, cleanIp, detail, now);
}

function daysFromToday(offsetDays) {
  return localDaysFromToday(offsetDays);
}

function seedInitialData() {
  const now = new Date().toISOString();

  // Settings
  const defaultJwtSecret =
    JWT_SECRET_ENV && JWT_SECRET_ENV !== 'change-me-in-production'
      ? JWT_SECRET_ENV
      : crypto.randomBytes(32).toString('hex');

  const defaultAgentToken =
    AGENT_TOKEN_ENV && AGENT_TOKEN_ENV !== 'change-me-agent-token'
      ? AGENT_TOKEN_ENV
      : crypto.randomBytes(16).toString('hex');

  const defaultSettings = [
    ['jwt_secret', defaultJwtSecret],
    ['agent_token', defaultAgentToken],
    ['alert_cpu_threshold', '85'],
    ['alert_mem_threshold', '85'],
    ['alert_disk_threshold', '85'],
    ['webhook_url', WEBHOOK_URL_ENV || ''],
    ['webhook_type', 'wecom']
  ];
  const insertSettingIfMissing = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of defaultSettings) {
    insertSettingIfMissing.run(k, v);
  }

  // Admin user
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount === 0) {
    db.prepare(
      'INSERT INTO users (username, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(ADMIN_USER, hashPasswordLocal(ADMIN_PASS), '信息科技管理员', 'admin', now);
  }

  // Demo hosts (real local node is added dynamically by collector.js)
  const hostCount = db.prepare('SELECT COUNT(*) AS cnt FROM hosts').get().cnt;
  if (hostCount === 0) {
    const insertHost = db.prepare(`
      INSERT INTO hosts (
        host_key, name, hostname, ip, region, os, cpu_cores, mem_total_mb, disk_total_gb,
        status, is_local, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps,
        uptime_sec, last_seen_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMetric = db.prepare(`
      INSERT INTO host_metrics (
        host_id, cpu_usage, mem_usage, disk_usage, load_1m, net_rx_kbps, net_tx_kbps, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const demoHosts = [
      {
        host_key: 'shanghai-app-01',
        name: '腾讯云上海-应用主控节点(演示)',
        hostname: 'sh-app-ops-01',
        ip: '10.18.12.21',
        region: '上海地域 · 演示节点',
        os: 'Ubuntu 24.04 LTS',
        cpu_cores: 4,
        mem_total_mb: 4096,
        disk_total_gb: 80,
        cpu_usage: 24.6,
        mem_usage: 51.2,
        disk_usage: 42.5,
        load_1m: 0.68,
        net_rx_kbps: 312.4,
        net_tx_kbps: 185.2,
        uptime_sec: 38 * 86400 + 14200
      },
      {
        host_key: 'branch-db-01',
        name: '分公司机房-核心业务节点(演示)',
        hostname: 'bocins-branch-db01',
        ip: '192.168.10.18',
        region: '分公司核心机房 · 演示节点',
        os: 'Rocky Linux 9.4',
        cpu_cores: 8,
        mem_total_mb: 16384,
        disk_total_gb: 500,
        cpu_usage: 38.4,
        mem_usage: 64.8,
        disk_usage: 58.1,
        load_1m: 1.42,
        net_rx_kbps: 845.0,
        net_tx_kbps: 620.5,
        uptime_sec: 112 * 86400 + 8400
      }
    ];

    for (const h of demoHosts) {
      const info = insertHost.run(
        h.host_key,
        h.name,
        h.hostname,
        h.ip,
        h.region,
        h.os,
        h.cpu_cores,
        h.mem_total_mb,
        h.disk_total_gb,
        'online',
        0,
        h.cpu_usage,
        h.mem_usage,
        h.disk_usage,
        h.load_1m,
        h.net_rx_kbps,
        h.net_tx_kbps,
        h.uptime_sec,
        now,
        now
      );
      const hostId = Number(info.lastInsertRowid);
      for (let i = 23; i >= 0; i--) {
        const ts = new Date(Date.now() - i * 5 * 60 * 1000).toISOString();
        const wave = Math.sin(i * 0.45) * 6;
        const cpu = Number(Math.max(5, Math.min(92, h.cpu_usage + wave)).toFixed(1));
        const mem = Number(Math.max(15, Math.min(92, h.mem_usage + wave * 0.4)).toFixed(1));
        const disk = Number(h.disk_usage.toFixed(1));
        const load = Number(Math.max(0.1, h.load_1m + wave * 0.04).toFixed(2));
        const rx = Number(Math.max(20, h.net_rx_kbps + wave * 28).toFixed(1));
        const tx = Number(Math.max(15, h.net_tx_kbps + wave * 20).toFixed(1));
        insertMetric.run(hostId, cpu, mem, disk, load, rx, tx, ts);
      }
    }
  }

  // Fixed assets
  const assetCount = db.prepare('SELECT COUNT(*) AS cnt FROM assets').get().cnt;
  if (assetCount === 0) {
    const insertAsset = db.prepare(`
      INSERT INTO assets (
        asset_code, name, category, model, serial_no, department, owner, location,
        purchase_date, warranty_date, status, remark, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAssetLog = db.prepare(
      'INSERT INTO asset_logs (asset_id, action, operator, detail, created_at) VALUES (?, ?, ?, ?, ?)'
    );

    const demoAssets = [
      {
        asset_code: 'IT-2026-0001',
        name: '核心业务交换机',
        category: '网络设备',
        model: 'H3C S5560X-30C-EI',
        serial_no: 'SN219801A8831',
        department: '信息科技部',
        owner: '戴浩',
        location: '12F 核心机房 A01 机柜',
        purchase_date: '2024-03-15',
        warranty_date: daysFromToday(420),
        status: 'in_use',
        remark: '办公网与核心业务网 VLAN 汇聚主交换机'
      },
      {
        asset_code: 'IT-2026-0002',
        name: '机房在线式 UPS 电源',
        category: 'UPS',
        model: '山特 Castle C10KS',
        serial_no: 'SNSANTAK90822',
        department: '信息科技部',
        owner: '戴浩',
        location: '12F 核心机房配电区',
        purchase_date: '2023-06-10',
        warranty_date: daysFromToday(22),
        status: 'in_use',
        remark: '即将过保，需提前申请维保续签或电池巡检'
      },
      {
        asset_code: 'IT-2026-0003',
        name: '出单工作站主机 #01',
        category: '台式机',
        model: '联想 ThinkCentre M830t',
        serial_no: 'SNMJ09K218',
        department: '车险出单中心',
        owner: '张敏',
        location: '10F 营业大厅 03 工位',
        purchase_date: '2024-08-20',
        warranty_date: daysFromToday(590),
        status: 'in_use',
        remark: '已安装统一终端防病毒与内网准入客户端'
      },
      {
        asset_code: 'IT-2026-0004',
        name: '移动查勘办公笔记本',
        category: '笔记本',
        model: 'ThinkPad T14 Gen4',
        serial_no: 'SNPF4A8192',
        department: '理赔客服部',
        owner: '李强',
        location: '11F 理赔中心',
        purchase_date: '2025-01-12',
        warranty_date: daysFromToday(760),
        status: 'in_use',
        remark: '开启全盘加密与远程合规策略'
      },
      {
        asset_code: 'IT-2026-0005',
        name: '分公司应用备份服务器',
        category: '服务器',
        model: '浪潮 NF5280M6',
        serial_no: 'SNINSPUR55210',
        department: '信息科技部',
        owner: '戴浩',
        location: '12F 核心机房 A02 机柜',
        purchase_date: '2023-01-08',
        warranty_date: daysFromToday(-45),
        status: 'in_use',
        remark: '原厂保修已过保，已纳入年度预算延保采购计划'
      },
      {
        asset_code: 'IT-2026-0006',
        name: '营业大厅双面激光一体机',
        category: '打印机',
        model: '惠普 LaserJet Pro M429fdn',
        serial_no: 'SNVNB4N39102',
        department: '综合管理部',
        owner: '陈静',
        location: '10F 公共文印区',
        purchase_date: '2024-05-09',
        warranty_date: daysFromToday(180),
        status: 'repairing',
        remark: '进纸轮老化导致偶发卡纸，已报修更换搓纸轮'
      },
      {
        asset_code: 'IT-2026-0007',
        name: '第一会议室智能会议平板',
        category: '会议设备',
        model: 'MAXHUB V6 86寸',
        serial_no: 'SNMH86V60092',
        department: '综合管理部',
        owner: '王磊',
        location: '12F 第一大会议室',
        purchase_date: '2024-11-01',
        warranty_date: daysFromToday(690),
        status: 'in_use',
        remark: '配备双路 HDMI 备用线与无线投屏器'
      },
      {
        asset_code: 'IT-2026-0008',
        name: '保单影像高速扫描仪',
        category: '扫描仪',
        model: '富士通 fi-8170',
        serial_no: 'SNFJ81700391',
        department: '财务会计部',
        owner: '周琳',
        location: '11F 财务室',
        purchase_date: '2024-02-18',
        warranty_date: daysFromToday(85),
        status: 'in_use',
        remark: '90 天内质保到期，重点关注影像扫描驱动版本'
      }
    ];

    for (const a of demoAssets) {
      const info = insertAsset.run(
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
        a.status,
        a.remark,
        now,
        now
      );
      insertAssetLog.run(
        Number(info.lastInsertRowid),
        '入库建档',
        '系统管理员',
        `资产初始入库：分配至 ${a.department}（${a.owner}），存放位置 ${a.location}`,
        now
      );
    }
  }

  // Tickets
  const ticketCount = db.prepare('SELECT COUNT(*) AS cnt FROM tickets').get().cnt;
  if (ticketCount === 0) {
    const insertTicket = db.prepare(`
      INSERT INTO tickets (
        ticket_no, asset_code, title, category, priority, reporter, department, phone,
        description, status, resolution, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const demoTickets = [
      {
        ticket_no: 'TK-20261205-001',
        asset_code: 'IT-2026-0003',
        title: '出单工作站无法登录核心出单系统（影响客户签单）',
        category: '业务系统与网络',
        priority: 'urgent',
        reporter: '张敏',
        department: '车险出单中心',
        phone: '13800001122',
        description: '浏览器打开核心出单系统提示证书校验异常，急需处理恢复出单。',
        status: 'in_progress',
        resolution: '已协调先使用邻近备用工位继续出单，正在排查本机根证书与 DNS 配置。'
      },
      {
        ticket_no: 'TK-20261205-002',
        asset_code: 'IT-2026-0007',
        title: '第一会议室投屏偶发无信号，下周一早会需保障',
        category: '会议设备支持',
        priority: 'high',
        reporter: '王磊',
        department: '综合管理部',
        phone: '13900003344',
        description: '笔记本接无线投屏器偶发黑屏，需提前备好有线 HDMI 方案并实测。',
        status: 'open',
        resolution: ''
      },
      {
        ticket_no: 'TK-20261204-003',
        asset_code: 'IT-2026-0006',
        title: '10F 公共文印区打印机连续进纸卡纸',
        category: '办公外设故障',
        priority: 'normal',
        reporter: '陈静',
        department: '综合管理部',
        phone: '13700005566',
        description: '连续打印超过 10 页就会在 2 号纸盒处卡纸，已张贴暂用 1 号纸盒提示。',
        status: 'in_progress',
        resolution: '初步检查搓纸轮磨损，已联系维保商明日上门更换配件。'
      },
      {
        ticket_no: 'TK-20261203-004',
        asset_code: 'IT-2026-0004',
        title: '理赔笔记本终端防病毒策略更新与合规核查',
        category: '信息安全与终端合规',
        priority: 'normal',
        reporter: '李强',
        department: '理赔客服部',
        phone: '13600007788',
        description: '外勤查勘回来后需要确认终端病毒库已同步至最新版本。',
        status: 'resolved',
        resolution: '已远程下发最新特征库并完成全盘快速扫描，无异常检出。'
      },
      {
        ticket_no: 'TK-20261202-005',
        asset_code: 'IT-2026-0008',
        title: '财务室高速扫描仪无法识别双面扫描驱动',
        category: '办公软件与驱动',
        priority: 'low',
        reporter: '周琳',
        department: '财务会计部',
        phone: '13500009900',
        description: '系统更新后扫描软件报错找不到 TWAIN 驱动。',
        status: 'closed',
        resolution: '重新安装官方签名版驱动并测试 20 份凭证双面扫描正常。'
      }
    ];

    for (const t of demoTickets) {
      insertTicket.run(
        t.ticket_no,
        t.asset_code,
        t.title,
        t.category,
        t.priority,
        t.reporter,
        t.department,
        t.phone,
        t.description,
        t.status,
        t.resolution,
        now,
        now
      );
    }
  }

  // Security baselines (10 items)
  const baselineCount = db.prepare('SELECT COUNT(*) AS cnt FROM security_baselines').get().cnt;
  if (baselineCount === 0) {
    const insertBase = db.prepare(`
      INSERT INTO security_baselines (
        code, category, title, description, command_hint, status, checked_by, checked_at, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const baselines = [
      [
        'SEC-01',
        '身份与访问控制',
        '禁用 SSH 密码与 Root 直接登录，强制密钥认证',
        '禁止远程 Root 直接密码登录，防止弱口令暴力破解，管理账号须经普通用户提权或密钥验证。',
        'grep -E "^(PermitRootLogin|PasswordAuthentication)" /etc/ssh/sshd_config',
        'pass',
        '戴浩',
        now,
        '生产节点已完成 sshd_config 收敛并重启校验'
      ],
      [
        'SEC-02',
        '边界与端口收敛',
        '最小权限防火墙与安全组策略',
        '仅对外开放 80/443 等必要业务端口，管理面板与数据库端口仅允许内网白名单或跳板访问。',
        'ufw status verbose',
        'pass',
        '戴浩',
        now,
        '云安全组与 UFW 双重收敛，3306/6379 仅监听本地回环'
      ],
      [
        'SEC-03',
        '防暴力破解',
        '部署 Fail2ban 自动封禁异常登录 IP',
        '针对 SSH 及认证接口启用连续失败自动封禁策略，记录封禁审计日志。',
        'fail2ban-client status sshd',
        'pass',
        '戴浩',
        now,
        '已启用 5 次失败封禁 1 小时策略'
      ],
      [
        'SEC-04',
        '传输安全',
        '全站强制 HTTPS 与 TLS 1.2/1.3 加密传输',
        '业务与运维控制台通过 Nginx 反代配置合规 SSL 证书，禁用 TLS 1.0/1.1 弱加密套件并开启 HSTS。',
        'nginx -t && certbot certificates',
        'pass',
        '戴浩',
        now,
        '已配置证书自动续期计划任务'
      ],
      [
        'SEC-05',
        '恶意代码防护',
        '部署 ClamAV 定期病毒扫描与特征库更新',
        '服务器及办公终端安装防病毒组件，每周定时全盘/关键目录扫描并保留检测报告。',
        'freshclam && clamscan -r -i /srv /var/www',
        'pass',
        '戴浩',
        now,
        '已纳入每周日凌晨定时巡检任务'
      ],
      [
        'SEC-06',
        '数据备份与恢复',
        '数据库与配置文件定时备份及恢复演练',
        '关键 SQLite/MySQL 数据每日热备份并压缩保留 14 天，每月至少抽检一次可用性恢复演练。',
        'bash deploy/backup-db.sh && ls -lh /var/backups/opsledger/',
        'pass',
        '戴浩',
        now,
        '已配置 crontab 每日 02:30 自动备份'
      ],
      [
        'SEC-07',
        '补丁与漏洞管理',
        '开启系统安全补丁自动更新与高危漏洞核查',
        '及时修复操作系统、Nginx、OpenSSL 等基础组件已披露高危漏洞。',
        'apt list --upgradable && unattended-upgrades --dry-run',
        'warn',
        '戴浩',
        now,
        '待确认下周例行维护窗口统一重启内核'
      ],
      [
        'SEC-08',
        '日志审计留存',
        '满足等保 2.0 要求的 6 个月以上操作与安全日志留存',
        '集中留存系统登录日志、Web 访问日志及平台关键资产/工单操作审计日志，防止恶意篡改删除。',
        'journalctl --disk-usage && ls -lh /var/log/auth.log*',
        'pass',
        '戴浩',
        now,
        '已配置 logrotate 180 天归档保留'
      ],
      [
        'SEC-09',
        '网络隔离合规',
        '办公内网、核心业务网与访客无线网络 VLAN 隔离',
        '严格禁止员工私接小型无线路由器或通过双网卡跨接内外网，访客 Wi-Fi 与业务网完全隔离。',
        'ip addr && ip route',
        'pass',
        '戴浩',
        now,
        '分公司交换机已完成 VLAN 划分核验'
      ],
      [
        'SEC-10',
        '终端外设管控',
        '办公终端 U 盘读写与未授权软件安装合规检查',
        '核心出单及财务终端禁用未备案外部存储接入，重要资料禁止明文存放公共目录。',
        '检查终端准入平台与防病毒外设管控策略状态',
        'warn',
        '戴浩',
        now,
        '下周一早会后抽检理赔外勤笔记本外设策略'
      ]
    ];

    for (const b of baselines) {
      insertBase.run(...b);
    }
  }

  // Inspections (5 items)
  const inspCount = db.prepare('SELECT COUNT(*) AS cnt FROM inspections').get().cnt;
  if (inspCount === 0) {
    const insertInsp = db.prepare(`
      INSERT INTO inspections (
        inspect_date, inspector, temperature, humidity, ups_status, ac_status,
        network_status, backup_status, security_status, result, remark, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insps = [
      [daysFromToday(0), '戴浩', 21.8, 46.5, '正常', '正常', '正常', '正常', '正常', '正常', '核心交换机、UPS 负载 34%，备份日志校验正常。'],
      [daysFromToday(-1), '戴浩', 22.1, 47.0, '正常', '正常', '正常', '正常', '正常', '正常', '精密空调排水管无渗漏，机柜门禁锁闭完好。'],
      [daysFromToday(-2), '值班员', 22.4, 49.2, '正常', '正常', '正常', '正常', '关注', '关注', '发现 1 台过保备份服务器即将到期提醒，已记录台账跟踪。'],
      [daysFromToday(-3), '戴浩', 21.5, 45.8, '正常', '正常', '正常', '正常', '正常', '正常', '已完成本周离线备份恢复抽测，数据完整。'],
      [daysFromToday(-4), '戴浩', 21.9, 46.2, '正常', '正常', '正常', '正常', '正常', '正常', '三网线路丢包 0%，防病毒特征库全量同步完成。']
    ];
    for (const row of insps) {
      insertInsp.run(...row, now);
    }
  }

  // Knowledge articles (5 items)
  const kbCount = db.prepare('SELECT COUNT(*) AS cnt FROM knowledge_articles').get().cnt;
  if (kbCount === 0) {
    const insertKb = db.prepare(
      'INSERT INTO knowledge_articles (title, category, tags, summary, content, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const articles = [
      [
        '勒索病毒与可疑钓鱼邮件应急处置 SOP',
        '信息安全应急',
        '勒索病毒,钓鱼邮件,物理断网,等保',
        '发现终端疑似中勒索病毒或误点钓鱼附件时的黄金四步隔离与上报流程。',
        `1. 第一时间物理隔离（最关键）：立即拔掉疑似感染主机网线、关闭无线网络，严禁在未隔离前插拔 U 盘或访问公司共享文件夹，防止病毒在内网横向传播。\n2. 保护现场并立即上报：不要随意关机或格式化硬盘（保留内存和系统日志供溯源），立即向分公司主管领导与总公司信息科技部报告。\n3. 排查波及范围：核查同网段终端、文件服务器及防病毒管控台告警日志，通知相关同事警惕同名可疑邮件。\n4. 清除恢复与复盘：确认威胁隔离后，对感染终端重装系统并打全补丁，通过离线/异地备份恢复业务数据，形成事件复盘记录。`,
        now
      ],
      [
        '办公终端断网及内网业务系统无法访问排查 SOP',
        '网络故障排查',
        '断网,DNS,ipconfig,路由排查',
        '按物理层 -> 本地配置 -> 网关 -> DNS -> 业务端口的顺序在 3 分钟内精准定位故障。',
        `1. 先定影响范围：确认是单台电脑异常，还是同一片工位/楼层整体断网（判断接入交换机或上联故障）。\n2. 查物理链路：检查网线水晶头是否松动、网卡指示灯状态、是否误连访客 Wi-Fi。\n3. 查本地网络参数：打开终端执行 ipconfig /all，核对 IPv4 地址、子网掩码、默认网关和内网 DNS（若出现 169.254.x.x 说明 DHCP 获取失败）。\n4. 分段连通性测试：\n   - ping 网关地址：不通则排查网线、工位面板或交换机端口；\n   - ping 内网系统 IP vs nslookup 域名：IP 通而域名不通，属于 DNS 解析异常；\n   - tracert 与端口检测：确认路径断点及防火墙/安全软件策略是否拦截目标端口。`,
        now
      ],
      [
        '分公司机房停电与 UPS 切换应急预案',
        '机房基础设施',
        '机房,UPS,断电,巡检',
        '市电异常中断、UPS 转入电池供电期间的负载保护与有序关机指引。',
        `1. 立即确认市电与物业供电信息：联系大楼物业确认停电原因与预计恢复时间，查看机房 UPS 面板剩余续航分钟数与当前负载率。\n2. 优先保障核心设备：若预计停电超过 UPS 续航时间 60%，应立即关闭非核心测试终端或辅助照明设备。\n3. 有序降载与安全关机：在电量降至 25% 前，通知业务部门保存数据，按“应用服务 -> 数据库 -> 存储/主机 -> 核心网络设备”顺序执行安全关机，严禁直接硬断电导致数据库损坏。\n4. 恢复上电验证：来电后待电压稳定，按“网络 -> 存储/主机 -> 数据库 -> 业务应用”逆序加电，确认监控大屏全绿后恢复服务。`,
        now
      ],
      [
        'Linux 主机安全巡检与数据备份恢复操作手册',
        '系统与数据库运维',
        'Linux,安全基线,备份恢复,ClamAV',
        '日常主机健康检查、防病毒查杀、登录审计与备份可用性验证命令清单。',
        `1. 资源与磁盘检查：df -h（确保根分区使用率 < 85%，防止日志写满导致数据库挂起）、free -h、uptime。\n2. 登录安全审计：lastb | head -n 20（查看近期异常暴力破解记录）、fail2ban-client status sshd。\n3. 服务与端口核验：ss -tulnp（确认无未知监听端口）、systemctl status nginx。\n4. 备份与恢复演练：执行 deploy/backup-db.sh 生成热备份后，至少每月在测试目录解压校验一次数据完整性（不能只备不测）。`,
        now
      ],
      [
        '会议室投屏与高频办公外设故障速查指南',
        '桌面与行政支持',
        '投影,打印机,扫码报修,优先级',
        '重要会议投屏无信号、打印机卡纸及多并发报修时的标准响应口径。',
        `1. 多任务优先级原则：正在进行的领导重要会议投屏 > 直接影响对外出单/理赔的核心工位故障 > 常规外设/打印机耗材问题；第一时间向等待方透明告知预计到达时间。\n2. 会议室投屏无信号三步救场：切换 HDMI 有线直连备用线 -> Win+P 确认选择“复制”或“扩展” -> 更换会议室备用演示电脑。\n3. 打印机卡纸排查：先关闭电源再顺着出纸方向轻拉卡纸（防止撕裂残留在定影器内），清理搓纸轮灰尘并切换备用纸盒恢复打印。`,
        now
      ]
    ];
    for (const a of articles) {
      insertKb.run(...a);
    }
  }

  const auditCount = db.prepare('SELECT COUNT(*) AS cnt FROM audit_logs').get().cnt;
  if (auditCount === 0) {
    logAudit('system', '系统初始化', 'OpsLedger', '127.0.0.1', '初始化企业运维监控、安全基线与固定资产台账基础数据');
  }
}

seedInitialData();
