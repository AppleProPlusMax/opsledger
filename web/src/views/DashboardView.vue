<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">运维总览大屏</h2>
        <p class="ops-page-subtitle">实时汇聚服务器健康度、安全基线合规分、固定资产质保预警与工单处理进度</p>
      </div>
      <div style="display: flex; gap: 10px">
        <el-button @click="loadData" :loading="loading">
          <el-icon style="margin-right: 4px"><Refresh /></el-icon>刷新数据
        </el-button>
        <el-button type="primary" @click="$router.push('/hosts')">主机监控详情</el-button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">
          <span>在线监控主机</span>
          <el-tag size="small" type="success">{{ kpis.onlineHosts }}/{{ kpis.totalHosts }}</el-tag>
        </div>
        <div class="kpi-value">{{ kpis.onlineHosts }} 台</div>
        <div class="kpi-foot">平均 CPU {{ kpis.avgCpu }}% · 内存 {{ kpis.avgMem }}%</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>安全基线合规分</span>
          <el-tag size="small" :type="kpis.complianceScore >= 80 ? 'success' : 'warning'">
            {{ kpis.baselinePass }}/{{ kpis.baselineTotal }} 达标
          </el-tag>
        </div>
        <div class="kpi-value" :style="{ color: kpis.complianceScore >= 80 ? '#15803d' : '#b45309' }">
          {{ kpis.complianceScore }}%
        </div>
        <div class="kpi-foot">遵循最小权限与等保 2.0 基线</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>电子固定资产</span>
          <el-tag v-if="kpis.warrantyExpiring + kpis.warrantyExpired > 0" size="small" type="warning">
            {{ kpis.warrantyExpiring + kpis.warrantyExpired }} 项预警
          </el-tag>
        </div>
        <div class="kpi-value">{{ kpis.totalAssets }} 台</div>
        <div class="kpi-foot">
          过保 {{ kpis.warrantyExpired }} · 90天到期 {{ kpis.warrantyExpiring }} · 维修 {{ kpis.repairingAssets }}
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>待处理 IT 工单</span>
          <el-tag v-if="kpis.urgentTickets > 0" size="small" type="danger">
            {{ kpis.urgentTickets }} 项高优
          </el-tag>
        </div>
        <div class="kpi-value">{{ kpis.openTickets }} 单</div>
        <div class="kpi-foot">含扫码报修与内部业务支持</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">
          <span>最近机房巡检</span>
          <el-tag size="small" :type="latestInspection?.result === '正常' ? 'success' : 'warning'">
            {{ latestInspection?.result || '待记录' }}
          </el-tag>
        </div>
        <div class="kpi-value" style="font-size: 20px">
          {{ latestInspection ? `${latestInspection.temperature}℃ / ${latestInspection.humidity}%` : '--' }}
        </div>
        <div class="kpi-foot">
          {{ latestInspection ? `${latestInspection.inspect_date} · ${latestInspection.inspector}` : '尚未填写' }}
        </div>
      </div>
    </div>

    <div class="dash-grid">
      <div class="ops-card">
        <div class="card-head">
          <div>
            <div class="card-title">主机 CPU / 内存实时趋势</div>
            <div class="card-desc">支持切换查看本机实时采样与各监控节点历史负载</div>
          </div>
          <el-select v-model="selectedHostId" size="small" style="width: 240px" @change="loadHostChart">
            <el-option v-for="h in hosts" :key="h.id" :label="h.name" :value="h.id" />
          </el-select>
        </div>
        <div ref="chartEl" class="chart-box"></div>
      </div>

      <div class="ops-card">
        <div class="card-head">
          <div>
            <div class="card-title">实时告警动态</div>
            <div class="card-desc">超出 CPU / 内存 / 磁盘阈值自动触发记录</div>
          </div>
          <el-button link type="primary" @click="$router.push('/hosts')">配置阈值</el-button>
        </div>

        <el-empty v-if="recentAlerts.length === 0" description="当前系统运行平稳，暂无告警" :image-size="68" />
        <div v-else class="alert-list">
          <div v-for="a in recentAlerts" :key="a.id" class="alert-row">
            <div class="alert-main">
              <div style="display: flex; align-items: center; gap: 6px">
                <el-tag size="small" :type="a.status === 'open' ? 'danger' : 'info'">
                  {{ a.status === 'open' ? '告警中' : '已恢复' }}
                </el-tag>
                <span class="alert-host">{{ a.host_name }}</span>
              </div>
              <div class="alert-msg">{{ a.message }}</div>
            </div>
            <el-button v-if="a.status === 'open'" size="small" plain @click="resolveAlert(a.id)">
              确认
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <div class="ops-card" style="margin-top: 16px">
      <div class="card-head">
        <div>
          <div class="card-title">高优先级 IT 支持与报修工单</div>
          <div class="card-desc">按影响业务连续性自动置顶展示</div>
        </div>
        <el-button link type="primary" @click="$router.push('/tickets')">查看全部工单</el-button>
      </div>

      <el-table :data="recentTickets" size="small" stripe>
        <el-table-column prop="ticket_no" label="工单编号" width="150" />
        <el-table-column label="优先级" width="95">
          <template #default="{ row }">
            <el-tag size="small" :type="priorityType(row.priority)">
              {{ priorityLabel(row.priority) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="title" label="故障描述" min-width="240" show-overflow-tooltip />
        <el-table-column prop="department" label="报修部门" width="120" />
        <el-table-column prop="reporter" label="报修人" width="90" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" :type="row.status === 'in_progress' ? 'warning' : 'danger'">
              {{ row.status === 'in_progress' ? '处理中' : '待接单' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import * as echarts from 'echarts';
import { ElMessage } from 'element-plus';
import { apiRequest } from '@/utils/api';

interface HostItem {
  id: number;
  name: string;
  cpu_usage: number;
  mem_usage: number;
}

interface AlertItem {
  id: number;
  host_name: string;
  message: string;
  status: string;
}

interface TicketItem {
  id: number;
  ticket_no: string;
  title: string;
  priority: string;
  department: string;
  reporter: string;
  status: string;
}

interface InspectionItem {
  inspect_date: string;
  inspector: string;
  temperature: number;
  humidity: number;
  result: string;
}

const loading = ref(false);
const kpis = ref({
  totalHosts: 0,
  onlineHosts: 0,
  avgCpu: 0,
  avgMem: 0,
  totalAssets: 0,
  repairingAssets: 0,
  warrantyExpiring: 0,
  warrantyExpired: 0,
  openTickets: 0,
  urgentTickets: 0,
  complianceScore: 100,
  baselineTotal: 0,
  baselinePass: 0
});

const hosts = ref<HostItem[]>([]);
const selectedHostId = ref<number | undefined>();
const recentAlerts = ref<AlertItem[]>([]);
const recentTickets = ref<TicketItem[]>([]);
const latestInspection = ref<InspectionItem | null>(null);

const chartEl = ref<HTMLElement | null>(null);
let chartInstance: echarts.ECharts | null = null;
let refreshTimer: number | null = null;

function priorityLabel(p: string) {
  return ({ urgent: '紧急', high: '高优', normal: '常规', low: '低' } as Record<string, string>)[p] || p;
}
function priorityType(p: string) {
  return ({ urgent: 'danger', high: 'warning', normal: '', low: 'info' } as Record<string, 'danger' | 'warning' | 'info' | ''>)[p] || '';
}

async function loadHostChart() {
  if (!selectedHostId.value || !chartEl.value) return;
  const res = await apiRequest<{
    metrics: Array<{ recorded_at: string; cpu_usage: number; mem_usage: number; disk_usage: number }>;
  }>(`/api/hosts/${selectedHostId.value}/metrics`);

  if (!chartInstance) {
    chartInstance = echarts.init(chartEl.value);
  }
  const labels = res.metrics.map((m) => m.recorded_at.slice(11, 19));
  chartInstance.setOption({
    tooltip: { trigger: 'axis' },
    legend: { data: ['CPU %', '内存 %', '磁盘 %'], bottom: 0 },
    grid: { top: 20, left: 42, right: 16, bottom: 38 },
    xAxis: { type: 'category', data: labels, boundaryGap: false },
    yAxis: { type: 'value', max: 100, axisLabel: { formatter: '{value}%' } },
    series: [
      {
        name: 'CPU %',
        type: 'line',
        smooth: true,
        data: res.metrics.map((m) => m.cpu_usage),
        itemStyle: { color: '#1d4ed8' }
      },
      {
        name: '内存 %',
        type: 'line',
        smooth: true,
        data: res.metrics.map((m) => m.mem_usage),
        itemStyle: { color: '#15803d' }
      },
      {
        name: '磁盘 %',
        type: 'line',
        smooth: true,
        data: res.metrics.map((m) => m.disk_usage),
        itemStyle: { color: '#b45309' }
      }
    ]
  });
}

async function loadData() {
  loading.value = true;
  try {
    const res = await apiRequest<{
      kpis: typeof kpis.value;
      hosts: HostItem[];
      recentAlerts: AlertItem[];
      recentTickets: TicketItem[];
      latestInspection: InspectionItem | null;
    }>('/api/dashboard/summary');

    kpis.value = res.kpis;
    hosts.value = res.hosts;
    recentAlerts.value = res.recentAlerts;
    recentTickets.value = res.recentTickets;
    latestInspection.value = res.latestInspection;

    if (!selectedHostId.value && res.hosts.length > 0) {
      selectedHostId.value = res.hosts[0].id;
    }
    await loadHostChart();
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    loading.value = false;
  }
}

async function resolveAlert(id: number) {
  try {
    await apiRequest(`/api/alerts/${id}/resolve`, { method: 'PUT' });
    ElMessage.success('已确认告警');
    await loadData();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

function handleResize() {
  chartInstance?.resize();
}

onMounted(() => {
  loadData();
  window.addEventListener('resize', handleResize);
  refreshTimer = window.setInterval(loadData, 15000);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  if (refreshTimer) window.clearInterval(refreshTimer);
  chartInstance?.dispose();
});
</script>

<style scoped>
.dash-grid {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 16px;
}

@media (max-width: 1024px) {
  .dash-grid {
    grid-template-columns: 1fr;
  }
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ops-navy);
}

.card-desc {
  font-size: 12px;
  color: var(--ops-muted);
  margin-top: 2px;
}

.chart-box {
  height: 290px;
  width: 100%;
}

.alert-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.alert-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  background: #f8fafc;
  border: 1px solid var(--ops-border);
  border-radius: 8px;
}

.alert-host {
  font-size: 13px;
  font-weight: 600;
}

.alert-msg {
  font-size: 12.5px;
  color: var(--ops-muted);
  margin-top: 4px;
}
</style>
