<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">IT 支持与故障工单</h2>
        <p class="ops-page-subtitle">汇聚扫码报修与内部业务支持请求，按业务连续性与会议保障优先级分级响应</p>
      </div>
      <el-button type="primary" icon="Plus" @click="createVisible = true">登记报修工单</el-button>
    </div>

    <div class="ticket-kpi-grid">
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': statusFilter === '' }"
        @click="filterByStatus('')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #4f46e5; --bg: #eef2ff"><el-icon><Tickets /></el-icon></span>
          <el-tag v-if="summary.urgent > 0" size="small" type="danger">{{ summary.urgent }} 项高优</el-tag>
        </div>
        <div class="kpi-label">全部工单</div>
        <div class="kpi-value">{{ summary.total }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': statusFilter === 'open' }"
        @click="filterByStatus('open')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #ef4444; --bg: #fef2f2"><el-icon><Bell /></el-icon></span>
        </div>
        <div class="kpi-label">待接单</div>
        <div class="kpi-value" style="color: #dc2626">{{ summary.open }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': statusFilter === 'in_progress' }"
        @click="filterByStatus('in_progress')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #f59e0b; --bg: #fffbeb"><el-icon><Loading /></el-icon></span>
        </div>
        <div class="kpi-label">处理中</div>
        <div class="kpi-value" style="color: #d97706">{{ summary.inProgress }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': statusFilter === 'resolved' || statusFilter === 'closed' }"
        @click="filterByStatus('resolved')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #10b981; --bg: #ecfdf5"><el-icon><CircleCheck /></el-icon></span>
        </div>
        <div class="kpi-label">已解决 / 归档</div>
        <div class="kpi-value" style="color: #059669">{{ summary.resolved + summary.closed }}</div>
      </div>
    </div>

    <div class="ops-card">
      <div class="filter-bar">
        <el-radio-group v-model="statusFilter" @change="loadTickets">
          <el-radio-button value="">全部</el-radio-button>
          <el-radio-button value="open">待接单</el-radio-button>
          <el-radio-button value="in_progress">处理中</el-radio-button>
          <el-radio-button value="resolved">已解决</el-radio-button>
          <el-radio-button value="closed">已归档</el-radio-button>
        </el-radio-group>

        <el-input
          v-model="keyword"
          placeholder="搜索工单号 / 资产 / 故障 / 报修人"
          prefix-icon="Search"
          clearable
          class="ticket-search"
          @keyup.enter="loadTickets"
          @clear="loadTickets"
        />
      </div>

      <el-table :data="tickets" v-loading="loading" stripe size="small" class="desktop-table">
        <el-table-column type="expand" width="38">
          <template #default="{ row }">
            <div class="expand-detail">
              <div><span>联系电话：</span><span class="mono">{{ row.phone || '-' }}</span></div>
              <div><span>创建时间：</span><span class="mono">{{ formatLocalDateTime(row.created_at) }}</span></div>
              <div class="span-2"><span>详细描述：</span>{{ row.description || '-' }}</div>
              <div class="span-2"><span>处置说明：</span>{{ row.resolution || '暂未填写' }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="工单 / 分类" width="175">
          <template #default="{ row }">
            <div class="mono ticket-no">{{ row.ticket_no }}</div>
            <div class="cell-cat">
              <el-tag size="small" :type="priorityTag(row.priority).type">
                {{ priorityTag(row.priority).label }}
              </el-tag>
              <span class="cell-sub cell-ellipsis">{{ row.category }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="故障摘要" min-width="175">
          <template #default="{ row }">
            <div class="cell-title">{{ row.title }}</div>
            <div v-if="row.asset_code || row.resolution" class="cell-meta">
              <span v-if="row.asset_code" class="mono asset-chip">{{ row.asset_code }}</span>
              <span v-if="row.resolution" class="cell-sub cell-ellipsis" :title="row.resolution">{{ row.resolution }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="报修人 / 部门" width="108">
          <template #default="{ row }">
            <div>{{ row.reporter }}</div>
            <div class="cell-sub">{{ row.department || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="76">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" :type="statusTag(row.status).type">
              {{ statusTag(row.status).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="125">
          <template #default="{ row }">
            <div class="op-actions">
              <el-button
                v-if="row.status === 'open'"
                link
                type="warning"
                size="small"
                @click="quickProgress(row, 'in_progress')"
              >
                接单
              </el-button>
              <el-button
                v-if="row.status === 'open' || row.status === 'in_progress'"
                link
                type="success"
                size="small"
                @click="openResolveDialog(row)"
              >
                解决
              </el-button>
              <el-button
                v-if="row.status === 'resolved'"
                link
                type="info"
                size="small"
                @click="quickProgress(row, 'closed')"
              >
                归档
              </el-button>
              <el-button link type="danger" size="small" @click="deleteTicket(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无符合条件的工单记录" :image-size="68" />
        </template>
      </el-table>

      <div v-loading="loading" class="mobile-cards">
        <el-empty v-if="tickets.length === 0" description="暂无符合条件的工单记录" :image-size="68" />
        <div v-for="row in tickets" :key="row.id" class="m-item-card">
          <div class="m-item-head">
            <div class="cell-top">
              <span class="mono ticket-no">{{ row.ticket_no }}</span>
              <el-tag size="small" :type="priorityTag(row.priority).type">
                {{ priorityTag(row.priority).label }}
              </el-tag>
            </div>
            <el-tag size="small" effect="plain" :type="statusTag(row.status).type">
              {{ statusTag(row.status).label }}
            </el-tag>
          </div>
          <div class="m-item-title">{{ row.title }}</div>
          <div class="m-item-meta">
            <span>分类：{{ row.category }}</span>
            <span v-if="row.asset_code" class="mono asset-chip">{{ row.asset_code }}</span>
            <span>{{ row.reporter }} · {{ row.department || '-' }}</span>
            <span v-if="row.phone" class="mono">电话：{{ row.phone }}</span>
            <span class="mono">{{ formatLocalDateTime(row.created_at) }}</span>
          </div>
          <div v-if="row.resolution" class="m-resolution">处置：{{ row.resolution }}</div>
          <div class="m-item-actions">
            <el-button
              v-if="row.status === 'open'"
              link
              type="warning"
              size="small"
              @click="quickProgress(row, 'in_progress')"
            >
              接单
            </el-button>
            <el-button
              v-if="row.status === 'open' || row.status === 'in_progress'"
              link
              type="success"
              size="small"
              @click="openResolveDialog(row)"
            >
              解决
            </el-button>
            <el-button
              v-if="row.status === 'resolved'"
              link
              type="info"
              size="small"
              @click="quickProgress(row, 'closed')"
            >
              归档
            </el-button>
            <el-button link type="danger" size="small" @click="deleteTicket(row)">删除</el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Ticket Dialog -->
    <el-dialog v-model="createVisible" title="登记 IT 支持工单" width="520px">
      <el-form label-width="88px">
        <el-form-item label="故障简述" required>
          <el-input v-model="newForm.title" placeholder="如：二楼会议室投影无信号" />
        </el-form-item>
        <el-form-item label="故障分类">
          <el-select v-model="newForm.category" style="width: 100%">
            <el-option label="业务系统与网络" value="业务系统与网络" />
            <el-option label="会议设备支持" value="会议设备支持" />
            <el-option label="办公外设故障" value="办公外设故障" />
            <el-option label="信息安全与终端合规" value="信息安全与终端合规" />
            <el-option label="办公软件与驱动" value="办公软件与驱动" />
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-select v-model="newForm.priority" style="width: 100%">
            <el-option label="紧急（影响出单或重要会议）" value="urgent" />
            <el-option label="高优（影响日常办公）" value="high" />
            <el-option label="常规" value="normal" />
            <el-option label="低" value="low" />
          </el-select>
        </el-form-item>
        <el-form-item label="关联资产">
          <el-input v-model="newForm.asset_code" placeholder="选填，如 IT-2026-0003" />
        </el-form-item>
        <el-form-item label="报修部门">
          <el-input v-model="newForm.department" />
        </el-form-item>
        <el-form-item label="报修人" required>
          <el-input v-model="newForm.reporter" />
        </el-form-item>
        <el-form-item label="联系电话">
          <el-input v-model="newForm.phone" />
        </el-form-item>
        <el-form-item label="详细描述">
          <el-input v-model="newForm.description" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" @click="submitCreate">提交工单</el-button>
      </template>
    </el-dialog>

    <!-- Resolve Ticket Dialog -->
    <el-dialog v-model="resolveVisible" title="填写处置方案并完结工单" width="480px">
      <el-form label-width="85px">
        <el-form-item label="处置方案" required>
          <el-input
            v-model="resolveForm.resolution"
            type="textarea"
            :rows="4"
            placeholder="请填写故障原因排查过程及最终解决办法，便于后续知识库沉淀"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="resolveVisible = false">取消</el-button>
        <el-button type="primary" @click="submitResolve">确认已解决</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { apiRequest } from '@/utils/api';
import { formatLocalDateTime } from '@/utils/date';

interface TicketRow {
  id: number;
  ticket_no: string;
  asset_code: string;
  title: string;
  category: string;
  priority: string;
  reporter: string;
  department: string;
  phone: string;
  description: string;
  status: string;
  resolution: string;
  created_at: string;
}

const loading = ref(false);
const tickets = ref<TicketRow[]>([]);
const statusFilter = ref('');
const keyword = ref('');
const summary = ref({
  total: 0,
  open: 0,
  inProgress: 0,
  resolved: 0,
  closed: 0,
  urgent: 0
});

function priorityTag(p: string) {
  const m: Record<string, { label: string; type: 'danger' | 'warning' | 'info' | 'primary' }> = {
    urgent: { label: '紧急', type: 'danger' },
    high: { label: '高优', type: 'warning' },
    normal: { label: '常规', type: 'primary' },
    low: { label: '低', type: 'info' }
  };
  return m[p] || { label: p, type: 'primary' };
}

function statusTag(s: string) {
  const m: Record<string, { label: string; type: 'danger' | 'warning' | 'success' | 'info' }> = {
    open: { label: '待接单', type: 'danger' },
    in_progress: { label: '处理中', type: 'warning' },
    resolved: { label: '已解决', type: 'success' },
    closed: { label: '已归档', type: 'info' }
  };
  return m[s] || { label: s, type: 'info' };
}

async function loadTickets() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (statusFilter.value) params.set('status', statusFilter.value);
    if (keyword.value) params.set('q', keyword.value);
    const res = await apiRequest<{ tickets: TicketRow[]; summary?: typeof summary.value }>(
      `/api/tickets?${params.toString()}`
    );
    tickets.value = res.tickets;
    if (res.summary) summary.value = res.summary;
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    loading.value = false;
  }
}

function filterByStatus(status: string) {
  statusFilter.value = status;
  loadTickets();
}

const createVisible = ref(false);
const newForm = reactive({
  title: '',
  category: '业务系统与网络',
  priority: 'normal',
  asset_code: '',
  department: '',
  reporter: '',
  phone: '',
  description: ''
});

async function submitCreate() {
  if (!newForm.title.trim() || !newForm.reporter.trim()) {
    ElMessage.warning('请填写故障简述和报修人');
    return;
  }
  try {
    await apiRequest('/api/tickets', { method: 'POST', body: JSON.stringify(newForm) });
    ElMessage.success('工单登记成功');
    createVisible.value = false;
    Object.assign(newForm, {
      title: '',
      category: '业务系统与网络',
      priority: 'normal',
      asset_code: '',
      department: '',
      reporter: '',
      phone: '',
      description: ''
    });
    await loadTickets();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function quickProgress(row: TicketRow, nextStatus: string) {
  try {
    await apiRequest(`/api/tickets/${row.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: nextStatus })
    });
    ElMessage.success('状态已更新');
    await loadTickets();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const resolveVisible = ref(false);
const resolveId = ref(0);
const resolveForm = reactive({ resolution: '' });

function openResolveDialog(row: TicketRow) {
  resolveId.value = row.id;
  resolveForm.resolution = row.resolution || '';
  resolveVisible.value = true;
}

async function submitResolve() {
  if (!resolveForm.resolution.trim()) {
    ElMessage.warning('请填写处置方案');
    return;
  }
  try {
    await apiRequest(`/api/tickets/${resolveId.value}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'resolved', resolution: resolveForm.resolution })
    });
    ElMessage.success('工单已解决');
    resolveVisible.value = false;
    await loadTickets();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function deleteTicket(row: TicketRow) {
  try {
    await ElMessageBox.confirm(`确认删除工单「${row.ticket_no}」吗？`, '删除确认', { type: 'warning' });
    await apiRequest(`/api/tickets/${row.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    await loadTickets();
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error((err as Error).message);
    }
  }
}

onMounted(loadTickets);
</script>

<style scoped>
.ticket-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}
@media (max-width: 960px) {
  .ticket-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .ticket-kpi-grid {
    gap: 10px;
  }
  .filter-bar :deep(.el-radio-group) {
    max-width: 100%;
    overflow-x: auto;
    flex-wrap: nowrap;
  }
  .ticket-search {
    width: 100%;
  }
}

.ticket-search {
  width: 280px;
}

.m-resolution {
  font-size: 12.5px;
  color: var(--ops-text-2);
  background: #fff;
  border: 1px solid var(--ops-border);
  border-radius: 8px;
  padding: 8px 10px;
  line-height: 1.5;
}

.filter-bar {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

.ticket-no {
  font-weight: 600;
  color: var(--ops-primary);
  white-space: nowrap;
}
.cell-cat {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  min-width: 0;
}
.cell-cat :deep(.el-tag) {
  flex-shrink: 0;
}

.expand-detail {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 24px;
  padding: 10px 24px;
  font-size: 12.5px;
  color: var(--ops-text-2);
  background: #fafbfc;
}
.expand-detail .span-2 {
  grid-column: 1 / -1;
}
.expand-detail span:first-child {
  color: var(--ops-muted);
}

.cell-top {
  display: flex;
  align-items: center;
  gap: 6px;
}
.cell-title {
  font-weight: 500;
  color: var(--ops-text);
}
.cell-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 3px;
}
.asset-chip {
  font-size: 11.5px;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--ops-primary-50);
  color: var(--ops-primary);
  flex-shrink: 0;
}
.cell-sub {
  font-size: 12px;
  color: var(--ops-muted);
}
.cell-ellipsis {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.op-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
}
.op-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}
</style>
