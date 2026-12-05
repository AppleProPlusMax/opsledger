# OpsLedger

Lightweight enterprise IT ops monitoring, security baseline & fixed asset management platform.

面向金融及传统企业分支机构的信息科技日常场景设计，集 **主机可视化监控与告警、安全基线核查与机房巡检、电子固定资产一物一码台账、扫码故障报修工单、应急排查 SOP 知识库** 于一体。

## 核心功能模块

1. **运维总览大屏（Dashboard）**
   - 汇聚在线主机数、平均 CPU/内存负载、安全基线合规率、固定资产过保/维修预警、高优待办工单与最近一次机房温湿度巡检结论。
2. **主机与节点监控（Hosts & Alerts）**
   - 内置本机实时资源采样（CPU、内存、磁盘、负载），并支持多台 Linux 主机通过轻量级只读脚本 `agent/opsledger-agent.sh` 主动上报指标。
   - 支持自定义 CPU / 内存 / 磁盘阈值告警，并集成企业微信 / 钉钉 / 飞书 / 通用 JSON Webhook 推送。
3. **电子固定资产台账（Fixed Assets & QR）**
   - 覆盖资产编码、型号、序列号、部门、责任人、存放位置、质保到期倒计时与部门领用调拨流转履历。
   - 支持 **UTF-8 BOM CSV 盘点导出与批量导入**，支持生成并下载可打印的 **固定资产二维码标签**。
4. **扫码移动端详情与一键报修（Mobile QR + Tickets）**
   - 扫描资产标签二维码直接打开免登录移动端页面 `/m/asset/:code`，展示设备台账摘要并支持一键提交故障报修单（按影响核心业务/重要会议优先级自动置顶）。
5. **安全基线核查、机房巡检与审计日志（Security & Audit）**
   - 内置 10 项主机与网络安全基线检查清单（SSH 密钥、最小权限防火墙、Fail2ban、HTTPS/TLS、ClamAV、定时备份、日志留存等）、机房每日温湿度/UPS 巡检台账与平台全量操作审计日志。
6. **应急处置与故障排查 SOP（Knowledge Base）**
   - 沉淀勒索病毒物理断网与上报流程、办公终端断网定位、机房 UPS 停电切换等标准化排查指引。

---

## 技术架构

- **前端**：Vue 3 + TypeScript + Vite + Element Plus + ECharts + QRCode
- **后端**：Node.js 24 ESM + Express + 原生内置 `node:sqlite`（无需本地编译 C++ 插件，WAL 模式）
- **部署与运维脚本**：Docker / Docker Compose、Nginx HTTPS 反代配置、Ubuntu 安全基线脚本、SQLite 在线热备份脚本、Linux 只读采集 Agent

---

## 本地快速启动

> 环境要求：Node.js 22.5+（推荐 Node.js 24 LTS）

```bash
# 1. 安装根目录、服务端与前端依赖
npm run install:all

# 2. 复制环境变量模板（生产环境请修改默认口令与密钥）
cp .env.example .env

# 3. 启动前后端开发服务（前端 http://localhost:5173 ，后端 http://127.0.0.1:3100）
npm run dev
```

默认演示管理员账号：`admin` / `OpsLedger@2026`（可在 `.env` 中通过 `ADMIN_USER` / `ADMIN_PASS` 覆盖）。

---

## 生产构建与部署（腾讯云 / Linux）

### 方式一：Docker Compose 一键部署

```bash
cp .env.example .env
# 编辑 .env 修改 ADMIN_PASS / JWT_SECRET / AGENT_TOKEN
docker compose up -d --build
```

### 方式二：Node.js 直接托管 + Nginx HTTPS

```bash
npm run install:all
npm run build
npm start
```

配合 `deploy/nginx-opsledger.conf` 配置域名反代与 SSL 证书，并通过 `deploy/backup-db.sh` 配置每日定时在线备份。

### 接入外部 Linux 主机监控

在需要纳入监控的 Linux 服务器执行：

```bash
export OPSLEDGER_URL="https://ops.example.com"
export AGENT_TOKEN="你在后台监控配置中查看的 Agent Token"
export HOST_KEY="tencent-shanghai-01"
export HOST_NAME="腾讯云上海主机"
chmod +x agent/opsledger-agent.sh
./agent/opsledger-agent.sh --once
```

---

## 安全合规说明

- 密码采用 `scrypt` 加随机盐哈希存储，使用恒定时间比对；API 鉴权采用 `HMAC-SHA256` 签名令牌。
- Linux 采集 Agent 仅执行只读指标采集，不包含任何远程命令执行通道，严格遵循最小权限原则。
- 提供 `deploy/security-baseline.sh` 用于定期核查 SSH、UFW、Fail2ban、ClamAV 与开放端口状态。
