<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">{{ greeting }}，{{ displayName }}</h2>
        <p class="ops-page-subtitle">实时汇聚服务器健康度、安全基线合规分、固定资产质保预警与工单处理进度 · 每 15 秒自动刷新</p>
      </div>
      <div style="display: flex; gap: 10px">
        <el-button :loading="loading" icon="Refresh" @click="loadData">刷新</el-button>
        <el-button type="primary" icon="Monitor" @click="$router.push('/hosts')">主机监控</el-button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card is-clickable" @click="$router.push('/hosts')">
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #6366f1; --bg: #eef2ff"><el-icon><Monitor /></el-icon></span>
          <el-tag size="small" type="success">{{ kpis.onlineHosts }}/{{ kpis.totalHosts }} 在线</el-tag>
        </div>
        <div class="kpi-label">在线监控主机</div>
        <div class="kpi-value">{{ kpis.onlineHosts }}<span class="unit">台</span></div>
        <div class="kpi-foot">CPU {{ kpis.avgCpu }}% · 内存 {{ kpis.avgMem }}%</div>
      </div>

      <div class="kpi-card is-clickable" @click="$router.push('/security')">
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #10b981; --bg: #ecfdf5"><el-icon><Lock /></el-icon></span>
          <el-tag size="small" :type="kpis.complianceScore >= 80 ? 'success' : 'warning'">
            {{ kpis.baselinePass }}/{{ kpis.baselineTotal }} 达标
          </el-tag>
        </div>
        <div class="kpi-label">安全基线合规分</div>
        <div class="kpi-value" :style="{ color: kpis.complianceScore >= 80 ? '#059669' : '#d97706' }">
          {{ kpis.complianceScore }}<span class="unit">%</span>
        </div>
        <div class="mini-bar">
          <span
            :style="{
              width: kpis.complianceScore + '%',
              background: kpis.complianceScore >= 80 ? '#10b981' : '#f59e0b'
            }"
          ></span>
        </div>
      </div>

      <div class="kpi-card is-clickable" @click="$router.push('/assets')">
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #0891b2; --bg: #ecfeff"><el-icon><Box /></el-icon></span>
          <el-tag v-if="kpis.warrantyExpiring + kpis.warrantyExpired > 0" size="small" type="warning">
            {{ kpis.warrantyExpiring + kpis.warrantyExpired }} 项预警
          </el-tag>
        </div>
        <div class="kpi-label">电子固定资产</div>
        <div class="kpi-value">{{ kpis.totalAssets }}<span class="unit">台</span></div>
        <div class="kpi-foot">
          过保 {{ kpis.warrantyExpired }} · 将到期 {{ kpis.warrantyExpiring }} · 维修 {{ kpis.repairingAssets }}
        </div>
      </div>

      <div class="kpi-card is-clickable" @click="$router.push('/tickets')">
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #f43f5e; --bg: #fff1f2"><el-icon><Tickets /></el-icon></span>
          <el-tag v-if="kpis.urgentTickets > 0" size="small" type="danger">{{ kpis.urgentTickets }} 项高优</el-tag>
        </div>
        <div class="kpi-label">待处理 IT 工单</div>
        <div class="kpi-value">{{ kpis.openTickets }}<span class="unit">单</span></div>
        <div class="kpi-foot">含扫码报修与内部业务支持</div>
      </div>

      <div class="kpi-card is-clickable" @click="$router.push('/security')">
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #f59e0b; --bg: #fffbeb"><el-icon><Odometer /></el-icon></span>
          <el-tag size="small" :type="latestInspection?.result === '正常' ? 'success' : 'warning'">
            {{ latestInspection?.result || '待记录' }}
          </el-tag>
        </div>
        <div class="kpi-label">最近机房巡检</div>
        <div class="kpi-value insp-value">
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
          <el-select v-model="selectedHostId" style="width: 280px" @change="loadHostChart">
            <el-option v-for="h in hosts" :key="h.id" :label="h.name" :value="h.id" />
          </el-select>
        </div>
        <div ref="chartEl" class="chart-box"></div>
      </div>

      <div class="ops-card">
        <div class="card-head">
          <div>
            <div class="card-title">实时告警动态</div>
            <div class="card-desc">超出阈值自动触发记录</div>
          </div>
          <el-button link type="primary" @click="$router.push('/hosts')">配置阈值</el-button>
        </div>

        <div v-if="recentAlerts.length === 0" class="empty-ok">
          <span class="ok-icon"><el-icon :size="22"><CircleCheck /></el-icon></span>
          <div class="ok-title">一切运行平稳</div>
          <div class="ok-desc">当前没有未处理的告警</div>
        </div>
        <div v-else class="alert-list">
          <div v-for="a in recentAlerts" :key="a.id" class="alert-row" :class="{ open: a.status === 'open' }">
            <span class="alert-dot"></span>
            <div class="alert-main">
              <div class="alert-head">
                <span class="alert-host">{{ a.host_name }}</span>
                <span class="alert-state">{{ a.status === 'open' ? '告警中' : '已恢复' }}</span>
              </div>
              <div class="alert-msg">{{ a.message }}</div>
            </div>
            <el-button v-if="a.status === 'open'" size="small" round @click="resolveAlert(a.id)">确认</el-button>
          </div>
        </div>
      </div>
    </div>

    <div class="ops-card" style="margin-top: 18px">
      <div class="card-head">
        <div>
          <div class="card-title">高优先级 IT 支持与报修工单</div>
          <div class="card-desc">按影响业务连续性自动置顶展示</div>
        </div>
        <el-button link type="primary" @click="$router.push('/tickets')">查看全部工单</el-button>
      </div>

      <el-table :data="recentTickets">
        <el-table-column label="工单编号" width="150">
          <template #default="{ row }">
            <span class="mono ticket-no">{{ row.ticket_no }}</span>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="78">
          <template #default="{ row }">
            <el-tag size="small" :type="priorityType(row.priority)">
              {{ priorityLabel(row.priority) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="title" label="故障描述" min-width="180" show-overflow-tooltip />
        <el-table-column prop="department" label="报修部门" width="110" />
        <el-table-column prop="reporter" label="报修人" width="78" />
        <el-table-column label="状态" width="95">
          <template #default="{ row }">
            <span class="status-chip" :class="row.status === 'in_progress' ? 'doing' : 'todo'">
              <i></i>{{ row.status === 'in_progress' ? '处理中' : '待接单' }}
            </span>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="当前暂无待处理的高优工单" :image-size="64" />
        </template>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import * as echarts from 'echarts';
import { ElMessage } from 'element-plus';
import { apiRequest, getSavedUser } from '@/utils/api';
import { formatLocalTime } from '@/utils/date';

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

const displayName = computed(() => {
  const user = getSavedUser();
  return user?.displayName || user?.username || '管理员';
});

const greeting = computed(() => {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 12) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
});

function areaSeries(name: string, color: string, data: number[]) {
  return {
    name,
    type: 'line',
    smooth: true,
    showSymbol: false,
    data,
    lineStyle: { width: 2.5, color },
    itemStyle: { color },
    areaStyle: {
      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: color + '38' },
        { offset: 1, color: color + '00' }
      ])
    }
  };
}

function priorityLabel(p: string) {
  return ({ urgent: '紧急', high: '高优', normal: '常规', low: '低' } as Record<string, string>)[p] || p;
}
function priorityType(p: string) {
  return (
    ({ urgent: 'danger', high: 'warning', normal: 'primary', low: 'info' } as Record<
      string,
      'danger' | 'warning' | 'info' | 'primary'
    >)[p] || 'primary'
  );
}

async function loadHostChart() {
  if (!selectedHostId.value || !chartEl.value) return;
  try {
    const res = await apiRequest<{
      metrics: Array<{ recorded_at: string; cpu_usage: number; mem_usage: number; disk_usage: number }>;
    }>(`/api/hosts/${selectedHostId.value}/metrics`);

    if (!chartEl.value) return;
    if (!chartInstance) {
      chartInstance = echarts.init(chartEl.value);
    }
    const labels = res.metrics.map((m) => formatLocalTime(m.recorded_at));
    chartInstance.setOption({
      textStyle: { fontFamily: 'inherit' },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(15,23,42,0.92)',
        borderWidth: 0,
        padding: [8, 12],
        textStyle: { color: '#fff', fontSize: 12 },
        axisPointer: { type: 'line', lineStyle: { color: '#c7d2fe' } }
      },
      legend: {
        data: ['CPU %', '内存 %', '磁盘 %'],
        top: 0,
        right: 0,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: '#64748b' }
      },
      grid: { top: 36, left: 40, right: 12, bottom: 24 },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { color: '#94a3b8' }
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: '#94a3b8' },
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }
      },
      series: [
        areaSeries('CPU %', '#6366f1', res.metrics.map((m) => m.cpu_usage)),
        areaSeries('内存 %', '#06b6d4', res.metrics.map((m) => m.mem_usage)),
        areaSeries('磁盘 %', '#f59e0b', res.metrics.map((m) => m.disk_usage))
      ]
    });
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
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
  gap: 18px;
}

.insp-value {
  font-size: 21px;
  min-height: 32px;
  display: flex;
  align-items: center;
}
.unit {
  font-size: 14px;
  font-weight: 500;
  color: var(--ops-muted);
  margin-left: 4px;
  letter-spacing: 0;
}
.mini-bar {
  height: 6px;
  border-radius: 99px;
  background: #f1f5f9;
  overflow: hidden;
  margin-top: 4px;
}
.mini-bar span {
  display: block;
  height: 100%;
  border-radius: 99px;
  transition: width 0.6s ease;
}

.ticket-no {
  font-weight: 600;
  color: var(--ops-primary);
}
.status-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 500;
  padding: 3px 10px;
  border-radius: 999px;
}
.status-chip i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.status-chip.doing {
  color: #b45309;
  background: #fffbeb;
}
.status-chip.todo {
  color: #dc2626;
  background: #fef2f2;
}

.empty-ok {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 0;
  text-align: center;
}
.ok-icon {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: #ecfdf5;
  color: #10b981;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 0 8px #f5fefa;
}
.ok-title {
  margin-top: 16px;
  font-weight: 600;
  color: var(--ops-text);
}
.ok-desc {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--ops-muted);
}

@media (max-width: 1024px) {
  .dash-grid {
    grid-template-columns: 1fr;
  }
}

.chart-box {
  height: 300px;
  width: 100%;
}

.alert-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.alert-list {
  max-height: 300px;
  overflow-y: auto;
  gap: 8px;
}

.alert-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  background: #fafbfc;
  border: 1px solid var(--ops-border);
  border-radius: 12px;
  --tone: #94a3b8;
  transition: background 0.15s ease;
}
.alert-row:hover {
  background: #f5f6fa;
}
.alert-row.open {
  --tone: #ef4444;
  background: #fffafa;
  border-color: #fde5e5;
}
.alert-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--tone);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--tone) 16%, transparent);
}
.alert-main {
  flex: 1;
  min-width: 0;
}
.alert-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.alert-host {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ops-text);
}
.alert-state {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--tone);
}
.alert-msg {
  font-size: 12.5px;
  color: var(--ops-muted);
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
