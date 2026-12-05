<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">主机与节点监控</h2>
        <p class="ops-page-subtitle">支持本机自动采样与多台 Linux 主机轻量级 Agent 主动上报，具备阈值告警与 Webhook 推送</p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <el-button @click="loadAll">
          <el-icon style="margin-right: 4px"><Refresh /></el-icon>刷新
        </el-button>
        <el-button @click="openSettingsDialog">
          <el-icon style="margin-right: 4px"><Setting /></el-icon>告警阈值与 Webhook
        </el-button>
        <el-button type="primary" @click="agentDialogVisible = true">
          <el-icon style="margin-right: 4px"><Plus /></el-icon>接入 Linux 主机 (Agent)
        </el-button>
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
          <div>
            <div class="host-name">
              <span>{{ h.name }}</span>
              <el-tag v-if="h.is_local === 1" size="small" effect="plain">本机</el-tag>
            </div>
            <div class="host-meta mono">{{ h.ip }} · {{ h.os }}</div>
          </div>
          <el-tag size="small" :type="h.status === 'online' ? 'success' : 'danger'">
            {{ h.status === 'online' ? '在线' : '离线' }}
          </el-tag>
        </div>

        <div class="host-specs">
          <span>{{ h.cpu_cores }} 核</span>
          <span>{{ (h.mem_total_mb / 1024).toFixed(1) }} GB 内存</span>
          <span>{{ h.disk_total_gb }} GB 磁盘</span>
          <span>负载 {{ h.load_1m }}</span>
        </div>

        <div class="bars">
          <div class="bar-row">
            <span>CPU {{ h.cpu_usage }}%</span>
            <el-progress :percentage="Math.min(100, h.cpu_usage)" :show-text="false" :stroke-width="7" />
          </div>
          <div class="bar-row">
            <span>内存 {{ h.mem_usage }}%</span>
            <el-progress
              :percentage="Math.min(100, h.mem_usage)"
              :show-text="false"
              :stroke-width="7"
              color="#15803d"
            />
          </div>
          <div class="bar-row">
            <span>磁盘 {{ h.disk_usage }}%</span>
            <el-progress
              :percentage="Math.min(100, h.disk_usage)"
              :show-text="false"
              :stroke-width="7"
              color="#b45309"
            />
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
        <div class="chart-title">{{ selectedHost.name }} — 资源使用率趋势 (%)</div>
        <div ref="usageChartEl" class="chart-box"></div>
      </div>
      <div class="ops-card">
        <div class="chart-title">{{ selectedHost.name }} — 网络吞吐趋势 (KB/s)</div>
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
      <p style="font-size: 13px; margin: 0 0 8px">在目标 Linux 服务器（如腾讯云主机）上执行仓库中的采集脚本：</p>
      <pre class="code-block">export OPSLEDGER_URL="{{ currentOrigin }}"
export AGENT_TOKEN="{{ settingsForm.agent_token }}"
export HOST_KEY="tencent-shanghai-01"
export HOST_NAME="腾讯云上海主控"
chmod +x agent/opsledger-agent.sh
nohup ./agent/opsledger-agent.sh &gt; /var/log/opsledger-agent.log 2&gt;&amp;1 &amp;</pre>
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
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import * as echarts from 'echarts';
import { ElMessage, ElMessageBox } from 'element-plus';
import { apiRequest } from '@/utils/api';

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
let usageChart: echarts.ECharts | null = null;
let netChart: echarts.ECharts | null = null;
let timer: number | null = null;

function formatUptime(sec: number) {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  return days > 0 ? `${days}天${hours}小时` : `${hours}小时`;
}

async function selectHost(h: HostNode) {
  selectedHost.value = h;
  await nextTick();
  await renderCharts(h.id);
}

async function renderCharts(hostId: number) {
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

  const times = res.metrics.map((m) => m.recorded_at.slice(11, 19));
  if (usageChartEl.value) {
    if (!usageChart) usageChart = echarts.init(usageChartEl.value);
    usageChart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['CPU %', '内存 %', '磁盘 %'], bottom: 0 },
      grid: { top: 20, left: 42, right: 14, bottom: 36 },
      xAxis: { type: 'category', data: times, boundaryGap: false },
      yAxis: { type: 'value', max: 100 },
      series: [
        { name: 'CPU %', type: 'line', smooth: true, data: res.metrics.map((m) => m.cpu_usage) },
        { name: '内存 %', type: 'line', smooth: true, data: res.metrics.map((m) => m.mem_usage) },
        { name: '磁盘 %', type: 'line', smooth: true, data: res.metrics.map((m) => m.disk_usage) }
      ]
    });
  }
  if (netChartEl.value) {
    if (!netChart) netChart = echarts.init(netChartEl.value);
    netChart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['入站 KB/s', '出站 KB/s'], bottom: 0 },
      grid: { top: 20, left: 50, right: 14, bottom: 36 },
      xAxis: { type: 'category', data: times, boundaryGap: false },
      yAxis: { type: 'value' },
      series: [
        { name: '入站 KB/s', type: 'line', smooth: true, data: res.metrics.map((m) => m.net_rx_kbps) },
        { name: '出站 KB/s', type: 'line', smooth: true, data: res.metrics.map((m) => m.net_tx_kbps) }
      ]
    });
  }
}

async function loadSettings() {
  const s = await apiRequest<typeof settingsForm>('/api/settings/monitor');
  Object.assign(settingsForm, s);
}

async function loadAll() {
  const res = await apiRequest<{ hosts: HostNode[] }>('/api/hosts');
  hosts.value = res.hosts;
  if (!selectedHost.value && res.hosts.length > 0) {
    await selectHost(res.hosts[0]);
  } else if (selectedHost.value) {
    const found = res.hosts.find((x) => x.id === selectedHost.value?.id);
    if (found) await selectHost(found);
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
  } catch {
    // cancelled
  }
}

function handleResize() {
  usageChart?.resize();
  netChart?.resize();
}

onMounted(async () => {
  await Promise.all([loadSettings(), loadAll()]);
  window.addEventListener('resize', handleResize);
  timer = window.setInterval(loadAll, 15000);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  if (timer) window.clearInterval(timer);
  usageChart?.dispose();
  netChart?.dispose();
});
</script>

<style scoped>
.hosts-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

@media (max-width: 1100px) {
  .hosts-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 700px) {
  .hosts-grid {
    grid-template-columns: 1fr;
  }
}

.host-card {
  background: #fff;
  border: 1px solid var(--ops-border);
  border-radius: 10px;
  padding: 16px;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.host-card.is-selected {
  border-color: var(--ops-blue);
  box-shadow: 0 0 0 2px rgba(29, 78, 216, 0.12);
}

.host-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.host-name {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ops-navy);
  display: flex;
  align-items: center;
  gap: 6px;
}

.host-meta {
  font-size: 12px;
  color: var(--ops-muted);
  margin-top: 3px;
}

.host-specs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: #475569;
  margin: 12px 0;
}

.bars {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bar-row {
  display: grid;
  grid-template-columns: 88px 1fr;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #334155;
}

.host-foot {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: var(--ops-muted);
}

.charts-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

@media (max-width: 960px) {
  .charts-row {
    grid-template-columns: 1fr;
  }
}

.chart-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ops-navy);
  margin-bottom: 10px;
}

.chart-box {
  height: 260px;
  width: 100%;
}

.code-block {
  background: #0f172a;
  color: #e2e8f0;
  padding: 12px 14px;
  border-radius: 8px;
  font-size: 12px;
  overflow-x: auto;
  line-height: 1.55;
}
</style>
