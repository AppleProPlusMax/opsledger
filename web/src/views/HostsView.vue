<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">主机与节点监控</h2>
        <p class="ops-page-subtitle">支持本机自动采样与多台 Linux 主机轻量级 Agent 主动上报，具备阈值告警与 Webhook 推送</p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <el-button icon="Refresh" @click="loadAll">刷新</el-button>
        <el-button icon="Setting" @click="openSettingsDialog">告警阈值与 Webhook</el-button>
        <el-button type="primary" icon="Plus" @click="agentDialogVisible = true">接入 Linux 主机</el-button>
      </div>
    </div>

    <div class="hosts-grid">
      <div
        v-for="h in hosts"
        :key="h.id"
        class="host-card"
        :class="{ 'is-selected': selectedHost?.id === h.id }"
        @click="selectHost(h)"
      >
        <div class="host-top">
          <span class="host-avatar"><el-icon :size="18"><Monitor /></el-icon></span>
          <div class="host-id">
            <div class="host-name">
              <span class="host-name-text" :title="h.name">{{ h.name }}</span>
              <el-tag v-if="h.is_local === 1" size="small" type="info">本机</el-tag>
            </div>
            <div class="host-meta mono" :title="`${h.ip} · ${h.os}`">{{ h.ip }} · {{ h.os }}</div>
          </div>
          <span class="live" :class="h.status === 'online' ? 'on' : 'off'">
            <i></i>{{ h.status === 'online' ? '在线' : '离线' }}
          </span>
        </div>

        <div class="host-specs">
          <span><el-icon><Cpu /></el-icon>{{ h.cpu_cores }} 核</span>
          <span><el-icon><Coin /></el-icon>{{ (h.mem_total_mb / 1024).toFixed(1) }} GB</span>
          <span><el-icon><Files /></el-icon>{{ h.disk_total_gb }} GB</span>
          <span><el-icon><TrendCharts /></el-icon>{{ h.load_1m }}</span>
        </div>

        <div class="bars">
          <div class="bar-row">
            <span class="bar-label">CPU</span>
            <el-progress :percentage="Math.min(100, h.cpu_usage)" :show-text="false" :stroke-width="6" :color="barColor(h.cpu_usage, '#6366f1', settingsForm.alert_cpu_threshold)" />
            <span class="bar-val">{{ h.cpu_usage }}%</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">内存</span>
            <el-progress :percentage="Math.min(100, h.mem_usage)" :show-text="false" :stroke-width="6" :color="barColor(h.mem_usage, '#06b6d4', settingsForm.alert_mem_threshold)" />
            <span class="bar-val">{{ h.mem_usage }}%</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">磁盘</span>
            <el-progress :percentage="Math.min(100, h.disk_usage)" :show-text="false" :stroke-width="6" :color="barColor(h.disk_usage, '#8b5cf6', settingsForm.alert_disk_threshold)" />
            <span class="bar-val">{{ h.disk_usage }}%</span>
          </div>
        </div>

        <div class="host-foot">
          <span>{{ h.region }} · 运行 {{ formatUptime(h.uptime_sec) }}</span>
          <el-button
            v-if="h.is_local !== 1"
            link
            type="danger"
            size="small"
            @click.stop="deleteHost(h)"
          >
            移除
          </el-button>
        </div>
      </div>
    </div>

    <div v-if="selectedHost" class="charts-row">
      <div class="ops-card">
        <div class="chart-title">资源使用率趋势 <span>{{ selectedHost.name }} · %</span></div>
        <div ref="usageChartEl" class="chart-box"></div>
      </div>
      <div class="ops-card">
        <div class="chart-title">网络吞吐趋势 <span>{{ selectedHost.name }} · KB/s</span></div>
        <div ref="netChartEl" class="chart-box"></div>
      </div>
    </div>

    <!-- Agent Onboarding Dialog -->
    <el-dialog v-model="agentDialogVisible" title="接入 Linux 主机 (OpsLedger Agent)" width="640px">
      <el-alert
        type="info"
        :closable="false"
        style="margin-bottom: 14px"
        title="仅采集主机 CPU / 内存 / 磁盘 / 负载 / 网卡吞吐等只读指标，不包含任何远程命令通道，符合最小权限安全要求。"
      />
      <div class="code-head">
        <span style="font-size: 13px; color: var(--ops-text-2)">在目标 Linux 服务器（如腾讯云主机）上执行仓库中的采集脚本：</span>
        <el-button size="small" plain icon="CopyDocument" @click="copyAgentCommand">复制部署命令</el-button>
      </div>
      <pre class="code-block">{{ agentCommand }}</pre>
      <p style="font-size: 12.5px; color: #64748b; margin: 8px 0 0">
        也可以单次运行验证上报效果：<code>./agent/opsledger-agent.sh --once</code>
      </p>
      <template #footer>
        <el-button type="primary" @click="agentDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- Monitor & Webhook Settings Dialog -->
    <el-dialog v-model="settingsDialogVisible" title="告警阈值与通知配置" width="520px">
      <el-form label-width="115px">
        <el-form-item label="CPU 告警阈值">
          <el-input-number v-model="settingsForm.alert_cpu_threshold" :min="10" :max="100" />
          <span style="margin-left: 8px">%</span>
        </el-form-item>
        <el-form-item label="内存告警阈值">
          <el-input-number v-model="settingsForm.alert_mem_threshold" :min="10" :max="100" />
          <span style="margin-left: 8px">%</span>
        </el-form-item>
        <el-form-item label="磁盘告警阈值">
          <el-input-number v-model="settingsForm.alert_disk_threshold" :min="10" :max="100" />
          <span style="margin-left: 8px">%</span>
        </el-form-item>
        <el-form-item label="Webhook 类型">
          <el-select v-model="settingsForm.webhook_type" style="width: 100%">
            <el-option label="企业微信机器人 (WeCom)" value="wecom" />
            <el-option label="钉钉机器人 (DingTalk)" value="dingtalk" />
            <el-option label="飞书机器人 (Feishu)" value="feishu" />
            <el-option label="通用 JSON Webhook" value="custom" />
          </el-select>
        </el-form-item>
        <el-form-item label="Webhook URL">
          <el-input v-model="settingsForm.webhook_url" placeholder="选填，如企业微信群机器人地址" />
        </el-form-item>
        <el-form-item label="Agent 上报密钥">
          <el-input v-model="settingsForm.agent_token" class="mono" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="testWebhook" :loading="testingWebhook">测试通知</el-button>
        <el-button @click="settingsDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveSettings">保存配置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { apiRequest } from '@/utils/api';
import { areaSeries, baseChartOption, bindChartResize, echarts, type ChartInstance } from '@/utils/chart';
import { formatLocalTime } from '@/utils/date';
import { usePolling } from '@/utils/usePolling';

interface HostNode {
  id: number;
  host_key: string;
  name: string;
  hostname: string;
  ip: string;
  region: string;
  os: string;
  cpu_cores: number;
  mem_total_mb: number;
  disk_total_gb: number;
  status: string;
  is_local: number;
  cpu_usage: number;
  mem_usage: number;
  disk_usage: number;
  load_1m: number;
  uptime_sec: number;
}

const hosts = ref<HostNode[]>([]);
const selectedHost = ref<HostNode | null>(null);
const agentDialogVisible = ref(false);
const settingsDialogVisible = ref(false);
const testingWebhook = ref(false);
const currentOrigin = window.location.origin;

const settingsForm = reactive({
  alert_cpu_threshold: 85,
  alert_mem_threshold: 85,
  alert_disk_threshold: 85,
  webhook_type: 'wecom',
  webhook_url: '',
  agent_token: ''
});

const usageChartEl = ref<HTMLElement | null>(null);
const netChartEl = ref<HTMLElement | null>(null);
let usageChart: ChartInstance | null = null;
let netChart: ChartInstance | null = null;
let stopUsageResize: (() => void) | null = null;
let stopNetResize: (() => void) | null = null;

const agentCommand = computed(
  () => `export OPSLEDGER_URL="${currentOrigin}"
export AGENT_TOKEN="${settingsForm.agent_token}"
export HOST_KEY="tencent-shanghai-01"
export HOST_NAME="腾讯云上海主控"
chmod +x agent/opsledger-agent.sh
nohup ./agent/opsledger-agent.sh > /var/log/opsledger-agent.log 2>&1 &`
);

async function copyAgentCommand() {
  try {
    await navigator.clipboard.writeText(agentCommand.value);
    ElMessage.success('部署命令已复制到剪贴板');
  } catch {
    ElMessage.warning('当前浏览器不支持自动复制，请手动复制上方命令');
  }
}

function formatUptime(sec: number) {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  return days > 0 ? `${days}天${hours}小时` : `${hours}小时`;
}

function barColor(v: number, base: string, threshold: number) {
  if (v >= threshold) return '#ef4444';
  if (v >= 70) return '#f59e0b';
  return base;
}

async function selectHost(h: HostNode) {
  selectedHost.value = h;
  await nextTick();
  await renderCharts(h.id);
}

async function renderCharts(hostId: number) {
  try {
    const res = await apiRequest<{
      metrics: Array<{
        recorded_at: string;
        cpu_usage: number;
        mem_usage: number;
        disk_usage: number;
        net_rx_kbps: number;
        net_tx_kbps: number;
      }>;
    }>(`/api/hosts/${hostId}/metrics`);

    const times = res.metrics.map((m) => formatLocalTime(m.recorded_at));
    if (usageChartEl.value) {
      if (!usageChart) {
        usageChart = echarts.init(usageChartEl.value);
        stopUsageResize = bindChartResize(usageChartEl.value, () => usageChart);
      }
      const base = baseChartOption(times, ['CPU %', '内存 %', '磁盘 %'], '{value}%');
      usageChart.setOption({
        ...base,
        yAxis: { ...base.yAxis, max: 100 },
        series: [
          areaSeries('CPU %', '#6366f1', res.metrics.map((m) => m.cpu_usage)),
          areaSeries('内存 %', '#06b6d4', res.metrics.map((m) => m.mem_usage)),
          areaSeries('磁盘 %', '#8b5cf6', res.metrics.map((m) => m.disk_usage))
        ]
      });
    }
    if (netChartEl.value) {
      if (!netChart) {
        netChart = echarts.init(netChartEl.value);
        stopNetResize = bindChartResize(netChartEl.value, () => netChart);
      }
      const rx = res.metrics.map((m) => m.net_rx_kbps);
      const tx = res.metrics.map((m) => m.net_tx_kbps);
      const maxNet = Math.max(0, ...rx, ...tx);
      const netBase = baseChartOption(times, ['入站 KB/s', '出站 KB/s']);
      netChart.setOption({
        ...netBase,
        yAxis: {
          ...netBase.yAxis,
          min: 0,
          minInterval: 1,
          ...(maxNet === 0 ? { max: 10 } : {})
        },
        series: [
          areaSeries('入站 KB/s', '#10b981', rx),
          areaSeries('出站 KB/s', '#f59e0b', tx)
        ]
      });
    }
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function loadSettings() {
  try {
    const s = await apiRequest<typeof settingsForm>('/api/settings/monitor');
    Object.assign(settingsForm, s);
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function loadAll() {
  try {
    const res = await apiRequest<{ hosts: HostNode[] }>('/api/hosts');
    hosts.value = res.hosts;
    if (!selectedHost.value && res.hosts.length > 0) {
      await selectHost(res.hosts[0]);
    } else if (selectedHost.value) {
      const found = res.hosts.find((x) => x.id === selectedHost.value?.id);
      if (found) await selectHost(found);
    }
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

function openSettingsDialog() {
  loadSettings();
  settingsDialogVisible.value = true;
}

async function saveSettings() {
  try {
    await apiRequest('/api/settings/monitor', {
      method: 'PUT',
      body: JSON.stringify(settingsForm)
    });
    ElMessage.success('监控配置已保存');
    settingsDialogVisible.value = false;
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function testWebhook() {
  if (!settingsForm.webhook_url) {
    ElMessage.warning('请先填写 Webhook URL');
    return;
  }
  testingWebhook.value = true;
  try {
    await apiRequest('/api/settings/webhook-test', {
      method: 'POST',
      body: JSON.stringify(settingsForm)
    });
    ElMessage.success('测试通知发送成功');
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    testingWebhook.value = false;
  }
}

async function deleteHost(h: HostNode) {
  try {
    await ElMessageBox.confirm(`确认移除监控节点「${h.name}」吗？`, '移除确认', { type: 'warning' });
    await apiRequest(`/api/hosts/${h.id}`, { method: 'DELETE' });
    ElMessage.success('节点已移除');
    if (selectedHost.value?.id === h.id) selectedHost.value = null;
    await loadAll();
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error((err as Error).message);
    }
  }
}

onMounted(async () => {
  await Promise.all([loadSettings(), loadAll()]);
});

usePolling(loadAll, 15000);

onBeforeUnmount(() => {
  stopUsageResize?.();
  stopNetResize?.();
  usageChart?.dispose();
  netChart?.dispose();
});
</script>

<style scoped>
.hosts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
  margin-bottom: 18px;
}

@media (max-width: 700px) {
  .hosts-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .host-card {
    padding: 15px;
  }
}

.host-card {
  position: relative;
  overflow: hidden;
  background: #fff;
  border: 1px solid var(--ops-border);
  border-radius: var(--ops-radius-lg);
  padding: 18px;
  cursor: pointer;
  box-shadow: var(--ops-shadow-xs);
  transition: border-color 0.18s ease, box-shadow 0.18s ease, transform 0.18s ease;
}
.host-card:hover {
  transform: translateY(-2px);
  box-shadow: var(--ops-shadow-md);
}

.host-card.is-selected {
  border-color: #c7d2fe;
  box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.1), var(--ops-shadow-md);
}
.host-card.is-selected::before {
  content: '';
  position: absolute;
  inset: 0 0 auto 0;
  height: 3px;
  background: var(--ops-gradient);
}

.code-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 8px;
}

@media (max-width: 640px) {
  .chart-box {
    height: 220px;
  }
  .chart-title span {
    display: block;
    margin-left: 0;
    margin-top: 2px;
  }
}

.host-top {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.host-avatar {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ops-primary);
  background: var(--ops-primary-50);
}
.is-selected .host-avatar {
  color: #fff;
  background: var(--ops-gradient);
}
.host-id {
  flex: 1;
  min-width: 0;
}

.host-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--ops-text);
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.host-name-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  white-space: normal;
  line-height: 1.35;
  min-width: 0;
}
.host-name .el-tag {
  flex-shrink: 0;
}

.host-meta {
  font-size: 12px;
  color: var(--ops-muted);
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.live {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
}
.live i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.live.on {
  color: #059669;
  background: #ecfdf5;
}
.live.on i {
  animation: blink 1.6s infinite;
}
.live.off {
  color: #dc2626;
  background: #fef2f2;
}
@keyframes blink {
  50% {
    opacity: 0.3;
  }
}

.host-specs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 16px 0;
}
.host-specs span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--ops-text-2);
  background: #f7f8fb;
  border-radius: 8px;
  padding: 5px 9px;
  white-space: nowrap;
}
.host-specs .el-icon {
  color: var(--ops-subtle);
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bar-row {
  display: grid;
  grid-template-columns: 36px 1fr 48px;
  align-items: center;
  gap: 10px;
  font-size: 12px;
}
.bar-label {
  color: var(--ops-muted);
}
.bar-val {
  text-align: right;
  font-weight: 600;
  color: var(--ops-text);
  font-variant-numeric: tabular-nums;
}

.host-foot {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px dashed var(--ops-border);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ops-muted);
}
.host-foot :deep(.el-button) {
  flex-shrink: 0;
  white-space: nowrap;
}

.charts-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
}

@media (max-width: 960px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}

.chart-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ops-text);
  margin-bottom: 8px;
}
.chart-title span {
  font-size: 12.5px;
  font-weight: 400;
  color: var(--ops-muted);
  margin-left: 8px;
}

.chart-box {
  height: 270px;
  width: 100%;
}

.code-block {
  background: #0b1020;
  color: #e2e8f0;
  padding: 16px 18px;
  border-radius: 12px;
  font-family: var(--ops-mono);
  font-size: 12.5px;
  overflow-x: auto;
  line-height: 1.7;
  border: 1px solid #1e293b;
}
</style>
