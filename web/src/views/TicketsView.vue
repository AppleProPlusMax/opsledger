<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">IT 支持与故障工单</h2>
        <p class="ops-page-subtitle">汇聚扫码报修与内部业务支持请求，按业务连续性与会议保障优先级分级响应</p>
      </div>
      <el-button type="primary" @click="createVisible = true">
        <el-icon style="margin-right: 4px"><Plus /></el-icon>登记报修工单
      </el-button>
    </div>

    <div class="ops-card">
      <div class="filter-bar">
        <el-radio-group v-model="statusFilter" size="small" @change="loadTickets">
          <el-radio-button value="">全部</el-radio-button>
          <el-radio-button value="open">待接单</el-radio-button>
          <el-radio-button value="in_progress">处理中</el-radio-button>
          <el-radio-button value="resolved">已解决</el-radio-button>
          <el-radio-button value="closed">已归档</el-radio-button>
        </el-radio-group>

        <el-input
          v-model="keyword"
          placeholder="搜索工单号 / 资产编号 / 故障描述 / 报修人"
          clearable
          size="small"
          style="width: 260px"
          @keyup.enter="loadTickets"
          @clear="loadTickets"
        />
      </div>

      <el-table :data="tickets" v-loading="loading" stripe size="small">
        <el-table-column prop="ticket_no" label="工单编号" width="150">
          <template #default="{ row }">
            <span class="mono" style="font-weight: 600">{{ row.ticket_no }}</span>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="85">
          <template #default="{ row }">
            <el-tag size="small" :type="priorityTag(row.priority).type">
              {{ priorityTag(row.priority).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="category" label="故障分类" width="130" />
        <el-table-column prop="title" label="故障摘要" min-width="220" show-overflow-tooltip />
        <el-table-column prop="asset_code" label="关联资产" width="125" />
        <el-table-column label="报修部门 / 联系人" width="155">
          <template #default="{ row }">
            {{ row.department || '-' }} / {{ row.reporter }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="95">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" :type="statusTag(row.status).type">
              {{ statusTag(row.status).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="resolution" label="处置说明" min-width="180" show-overflow-tooltip />
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status === 'open'"
              link
              type="warning"
              size="small"
              @click="quickProgress(row, 'in_progress')"
            >
              接单处理
            </el-button>
            <el-button
              v-if="row.status === 'open' || row.status === 'in_progress'"
              link
              type="success"
              size="small"
              @click="openResolveDialog(row)"
            >
              填写方案并解决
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
          </template>
        </el-table-column>
      </el-table>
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
}

const loading = ref(false);
const tickets = ref<TicketRow[]>([]);
const statusFilter = ref('');
const keyword = ref('');

function priorityTag(p: string) {
  const m: Record<string, { label: string; type: 'danger' | 'warning' | 'info' | '' }> = {
    urgent: { label: '紧急', type: 'danger' },
    high: { label: '高优', type: 'warning' },
    normal: { label: '常规', type: '' },
    low: { label: '低', type: 'info' }
  };
  return m[p] || { label: p, type: '' };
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
    const res = await apiRequest<{ tickets: TicketRow[] }>(`/api/tickets?${params.toString()}`);
    tickets.value = res.tickets;
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    loading.value = false;
  }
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
  } catch {
    // cancelled
  }
}

onMounted(loadTickets);
</script>

<style scoped>
.filter-bar {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}
</style>
