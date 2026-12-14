<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">电子固定资产台账</h2>
        <p class="ops-page-subtitle">一物一码全生命周期管理，支持过保预警、部门领用调拨、CSV 盘点导入导出与扫码报修标签</p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap">
        <el-button icon="Download" @click="exportCsv">导出盘点 CSV</el-button>
        <el-button icon="Upload" @click="importDialogVisible = true">批量导入 CSV</el-button>
        <el-button type="primary" icon="Plus" @click="openCreateDialog">新增资产</el-button>
      </div>
    </div>

    <div class="kpi-grid span-first" style="margin-bottom: 16px">
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': !filters.status && !filters.warranty }"
        @click="quickFilter('', '')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #4f46e5; --bg: #eef2ff"><el-icon><Box /></el-icon></span>
        </div>
        <div class="kpi-label">资产总数</div>
        <div class="kpi-value">{{ summary.total }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': filters.status === 'in_use' && !filters.warranty }"
        @click="quickFilter('in_use', '')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #10b981; --bg: #ecfdf5"><el-icon><CircleCheck /></el-icon></span>
        </div>
        <div class="kpi-label">正常在用</div>
        <div class="kpi-value" style="color: #059669">{{ summary.inUse }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': filters.status === 'repairing' && !filters.warranty }"
        @click="quickFilter('repairing', '')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #f59e0b; --bg: #fffbeb"><el-icon><Tools /></el-icon></span>
        </div>
        <div class="kpi-label">维修中</div>
        <div class="kpi-value" style="color: #d97706">{{ summary.repairing }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': filters.warranty === 'expiring' }"
        @click="quickFilter('', 'expiring')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #f59e0b; --bg: #fffbeb"><el-icon><Clock /></el-icon></span>
        </div>
        <div class="kpi-label">90天内将过保</div>
        <div class="kpi-value" style="color: #d97706">{{ summary.expiring }}</div>
      </div>
      <div
        class="kpi-card is-clickable"
        :class="{ 'is-active': filters.warranty === 'expired' }"
        @click="quickFilter('', 'expired')"
      >
        <div class="kpi-top">
          <span class="kpi-icon" style="--c: #ef4444; --bg: #fef2f2"><el-icon><Warning /></el-icon></span>
        </div>
        <div class="kpi-label">已过保</div>
        <div class="kpi-value" style="color: #dc2626">{{ summary.expired }}</div>
      </div>
    </div>

    <div class="ops-card">
      <div class="filter-bar">
        <el-input
          v-model="filters.q"
          placeholder="搜索资产编号 / 设备名 / 型号 / 责任人"
          prefix-icon="Search"
          clearable
          class="filter-search"
          @keyup.enter="loadAssets"
          @clear="loadAssets"
        />
        <el-select v-model="filters.category" placeholder="全部类别" clearable class="filter-select cat" @change="loadAssets">
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <el-select v-model="filters.status" placeholder="全部状态" clearable class="filter-select status" @change="loadAssets">
          <el-option label="在用" value="in_use" />
          <el-option label="闲置" value="idle" />
          <el-option label="维修中" value="repairing" />
          <el-option label="已报废" value="scrapped" />
        </el-select>
        <el-select v-model="filters.warranty" placeholder="质保筛选" clearable class="filter-select warranty" @change="loadAssets">
          <el-option label="90天内将过保" value="expiring" />
          <el-option label="已过保" value="expired" />
        </el-select>
        <el-button type="primary" plain class="filter-btn" @click="loadAssets">查询</el-button>
      </div>

      <el-table :data="assets" v-loading="loading" stripe size="small" class="desktop-table">
        <el-table-column type="expand" width="38">
          <template #default="{ row }">
            <div class="expand-detail">
              <div><span>序列号：</span><span class="mono">{{ row.serial_no || '-' }}</span></div>
              <div><span>购入日期：</span>{{ row.purchase_date || '-' }}</div>
              <div><span>存放位置：</span>{{ row.location || '-' }}</div>
              <div><span>备注：</span>{{ row.remark || '-' }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="资产 / 型号" min-width="175">
          <template #default="{ row }">
            <div class="cell-top">
              <span class="mono" style="font-weight: 600">{{ row.asset_code }}</span>
              <el-tag size="small" type="info">{{ row.category }}</el-tag>
            </div>
            <div class="cell-title">{{ row.name }}</div>
            <div class="cell-sub">{{ row.model }}</div>
          </template>
        </el-table-column>
        <el-table-column label="使用部门 / 位置" min-width="130">
          <template #default="{ row }">
            <div>{{ row.department }} · {{ row.owner || '-' }}</div>
            <div class="cell-sub cell-ellipsis" :title="row.location">{{ row.location || '-' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="质保期" width="128">
          <template #default="{ row }">
            <div class="mono">{{ row.warranty_date || '-' }}</div>
            <el-tag
              v-if="warrantyBadge(row.warranty_date)"
              size="small"
              :type="warrantyBadge(row.warranty_date)!.type"
              style="margin-top: 3px"
            >
              {{ warrantyBadge(row.warranty_date)!.label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="72">
          <template #default="{ row }">
            <el-tag size="small" :type="statusTag(row.status).type">
              {{ statusTag(row.status).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="142">
          <template #default="{ row }">
            <div class="op-actions">
              <el-button link type="primary" size="small" @click="openQrDialog(row)">二维码</el-button>
              <el-button link type="primary" size="small" @click="openTransferDialog(row)">调拨</el-button>
              <el-button link type="primary" size="small" @click="openLogsDialog(row)">履历</el-button>
              <el-button link type="primary" size="small" @click="openEditDialog(row)">编辑</el-button>
              <el-button link type="danger" size="small" @click="deleteAsset(row)">删除</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div v-loading="loading" class="mobile-cards">
        <el-empty v-if="assets.length === 0" description="暂无匹配的资产记录" :image-size="68" />
        <div v-for="row in assets" :key="row.id" class="m-item-card">
          <div class="m-item-head">
            <div class="cell-top">
              <span class="mono" style="font-weight: 600; color: var(--ops-primary)">{{ row.asset_code }}</span>
              <el-tag size="small" type="info">{{ row.category }}</el-tag>
            </div>
            <el-tag size="small" :type="statusTag(row.status).type">
              {{ statusTag(row.status).label }}
            </el-tag>
          </div>
          <div class="m-item-title">{{ row.name }}</div>
          <div class="m-item-meta">
            <span>{{ row.model }}</span>
            <span>{{ row.department }} · {{ row.owner || '-' }}</span>
            <span v-if="row.location">位置：{{ row.location }}</span>
            <span>
              质保：{{ row.warranty_date || '-' }}
              <el-tag
                v-if="warrantyBadge(row.warranty_date)"
                size="small"
                :type="warrantyBadge(row.warranty_date)!.type"
                style="margin-left: 4px"
              >
                {{ warrantyBadge(row.warranty_date)!.label }}
              </el-tag>
            </span>
          </div>
          <div class="m-item-actions">
            <el-button link type="primary" size="small" @click="openQrDialog(row)">二维码</el-button>
            <el-button link type="primary" size="small" @click="openTransferDialog(row)">调拨</el-button>
            <el-button link type="primary" size="small" @click="openLogsDialog(row)">履历</el-button>
            <el-button link type="primary" size="small" @click="openEditDialog(row)">编辑</el-button>
            <el-button link type="danger" size="small" @click="deleteAsset(row)">删除</el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- Create / Edit Asset Dialog -->
    <el-dialog v-model="formVisible" :title="editingId ? '编辑固定资产' : '新增固定资产'" width="600px">
      <el-form label-width="92px">
        <el-row :gutter="12">
          <el-col :xs="24" :sm="12">
            <el-form-item label="资产编号" required>
              <el-input v-model="assetForm.asset_code" :disabled="Boolean(editingId)" placeholder="如 IT-2026-0009" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="设备类别" required>
              <el-select v-model="assetForm.category" style="width: 100%">
                <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="设备名称" required>
              <el-input v-model="assetForm.name" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="品牌型号" required>
              <el-input v-model="assetForm.model" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="序列号">
              <el-input v-model="assetForm.serial_no" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="使用部门">
              <el-input v-model="assetForm.department" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="责任人">
              <el-input v-model="assetForm.owner" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="存放位置">
              <el-input v-model="assetForm.location" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="购入日期">
              <el-date-picker v-model="assetForm.purchase_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="过保日期">
              <el-date-picker v-model="assetForm.warranty_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="资产状态">
              <el-select v-model="assetForm.status" style="width: 100%">
                <el-option label="在用" value="in_use" />
                <el-option label="闲置" value="idle" />
                <el-option label="维修中" value="repairing" />
                <el-option label="已报废" value="scrapped" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="assetForm.remark" type="textarea" :rows="2" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" @click="saveAsset">保存</el-button>
      </template>
    </el-dialog>

    <!-- QR Label Dialog -->
    <el-dialog v-model="qrVisible" title="电子固定资产二维码标签" width="430px">
      <div v-if="qrAsset" class="qr-label-card">
        <div class="qr-card-head">
          <strong>固定资产标识卡</strong>
          <span class="mono">{{ qrAsset.asset_code }}</span>
        </div>
        <div class="qr-body">
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="资产二维码" class="qr-img" />
          <div class="qr-meta">
            <div><strong>设备：</strong>{{ qrAsset.name }}</div>
            <div><strong>型号：</strong>{{ qrAsset.model }}</div>
            <div><strong>部门：</strong>{{ qrAsset.department }}（{{ qrAsset.owner || '未指定' }}）</div>
            <div><strong>位置：</strong>{{ qrAsset.location || '-' }}</div>
          </div>
        </div>
        <div class="qr-tip">手机扫码可直达设备信息与「一键报修」移动端页面</div>
      </div>
      <template #footer>
        <el-button @click="previewMobilePage">预览移动端页</el-button>
        <el-button type="primary" @click="downloadQrImage">下载二维码图片</el-button>
      </template>
    </el-dialog>

    <!-- Transfer Dialog -->
    <el-dialog v-model="transferVisible" title="资产领用 / 调拨" width="440px">
      <el-form label-width="90px">
        <el-form-item label="调入部门">
          <el-input v-model="transferForm.department" />
        </el-form-item>
        <el-form-item label="新责任人">
          <el-input v-model="transferForm.owner" />
        </el-form-item>
        <el-form-item label="存放位置">
          <el-input v-model="transferForm.location" />
        </el-form-item>
        <el-form-item label="设备状态">
          <el-select v-model="transferForm.status" style="width: 100%">
            <el-option label="在用" value="in_use" />
            <el-option label="闲置" value="idle" />
            <el-option label="维修中" value="repairing" />
            <el-option label="已报废" value="scrapped" />
          </el-select>
        </el-form-item>
        <el-form-item label="变更说明">
          <el-input v-model="transferForm.note" placeholder="如：新员工入职配发 / 送修登记" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="transferVisible = false">取消</el-button>
        <el-button type="primary" @click="submitTransfer">确认调拨</el-button>
      </template>
    </el-dialog>

    <!-- Asset Logs Dialog -->
    <el-dialog v-model="logsVisible" title="资产流转与维修履历" width="560px">
      <el-timeline v-if="assetLogs.length > 0">
        <el-timeline-item
          v-for="l in assetLogs"
          :key="l.id"
          :timestamp="formatLocalDateTime(l.created_at)"
          placement="top"
        >
          <div><strong>{{ l.action }}</strong> · 操作人：{{ l.operator }}</div>
          <div style="color: #64748b; font-size: 13px; margin-top: 3px">{{ l.detail }}</div>
        </el-timeline-item>
      </el-timeline>
      <el-empty v-else description="暂无流转履历" />
    </el-dialog>

    <!-- CSV Import Dialog -->
    <el-dialog v-model="importDialogVisible" title="批量导入资产盘点 CSV" width="520px">
      <p style="font-size: 13px; color: #475569; margin-top: 0">
        支持导入由本系统「导出盘点 CSV」修改后的文件（UTF-8 编码），按“资产编号”自动新增或更新。
      </p>
      <input type="file" accept=".csv,text/csv" @change="handleCsvFile" />
      <el-input
        v-model="importCsvText"
        type="textarea"
        :rows="7"
        placeholder="也可以直接粘贴 CSV 文本（表头需包含 资产编号,设备名称）"
        style="margin-top: 12px"
      />
      <template #footer>
        <el-button @click="importDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitImportCsv">开始导入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import QRCode from 'qrcode';
import { ElMessage, ElMessageBox } from 'element-plus';
import { apiRequest, downloadWithAuth } from '@/utils/api';
import { formatLocalDate, formatLocalDateTime } from '@/utils/date';

interface AssetRow {
  id: number;
  asset_code: string;
  name: string;
  category: string;
  model: string;
  serial_no: string;
  department: string;
  owner: string;
  location: string;
  purchase_date: string;
  warranty_date: string;
  status: string;
  remark: string;
}

const categories = ['台式机', '笔记本', '服务器', '网络设备', 'UPS', '打印机', '会议设备', '扫描仪'];
const loading = ref(false);
const assets = ref<AssetRow[]>([]);
const filters = reactive({ q: '', category: '', status: '', warranty: '' });
const summary = ref({ total: 0, inUse: 0, repairing: 0, expiring: 0, expired: 0 });
const nextCode = ref(`IT-${new Date().getFullYear()}-0001`);

function statusTag(s: string) {
  const map: Record<string, { label: string; type: 'info' | 'success' | 'warning' | 'danger' }> = {
    in_use: { label: '在用', type: 'success' },
    idle: { label: '闲置', type: 'info' },
    repairing: { label: '维修中', type: 'warning' },
    scrapped: { label: '已报废', type: 'danger' }
  };
  return map[s] || { label: s, type: 'info' };
}

function warrantyBadge(dateStr: string) {
  if (!dateStr) return null;
  const today = formatLocalDate();
  const in90 = formatLocalDate(undefined, 90);
  if (dateStr < today) return { label: '已过保', type: 'danger' as const };
  if (dateStr <= in90) return { label: '临期', type: 'warning' as const };
  return null;
}

async function loadAssets() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (filters.q) params.set('q', filters.q);
    if (filters.category) params.set('category', filters.category);
    if (filters.status) params.set('status', filters.status);
    if (filters.warranty) params.set('warranty', filters.warranty);
    const res = await apiRequest<{
      assets: AssetRow[];
      summary?: typeof summary.value;
      nextCode?: string;
    }>(`/api/assets?${params.toString()}`);
    assets.value = res.assets;
    if (res.summary) summary.value = res.summary;
    if (res.nextCode) nextCode.value = res.nextCode;
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    loading.value = false;
  }
}

function quickFilter(status: string, warranty: string) {
  filters.status = status;
  filters.warranty = warranty;
  loadAssets();
}

const formVisible = ref(false);
const editingId = ref<number | null>(null);
const assetForm = reactive({
  asset_code: '',
  name: '',
  category: '台式机',
  model: '',
  serial_no: '',
  department: '信息科技部',
  owner: '',
  location: '',
  purchase_date: '',
  warranty_date: '',
  status: 'in_use',
  remark: ''
});

function openCreateDialog() {
  editingId.value = null;
  Object.assign(assetForm, {
    asset_code: nextCode.value,
    name: '',
    category: '台式机',
    model: '',
    serial_no: '',
    department: '信息科技部',
    owner: '',
    location: '',
    purchase_date: formatLocalDate(),
    warranty_date: '',
    status: 'in_use',
    remark: ''
  });
  formVisible.value = true;
}

function openEditDialog(row: AssetRow) {
  editingId.value = row.id;
  Object.assign(assetForm, {
    asset_code: row.asset_code,
    name: row.name,
    category: row.category,
    model: row.model,
    serial_no: row.serial_no,
    department: row.department,
    owner: row.owner,
    location: row.location,
    purchase_date: row.purchase_date,
    warranty_date: row.warranty_date,
    status: row.status,
    remark: row.remark
  });
  formVisible.value = true;
}

async function saveAsset() {
  if (!assetForm.asset_code.trim() || !assetForm.name.trim() || !assetForm.model.trim()) {
    ElMessage.warning('请填写资产编号、设备名称和品牌型号');
    return;
  }
  try {
    if (editingId.value) {
      await apiRequest(`/api/assets/${editingId.value}`, {
        method: 'PUT',
        body: JSON.stringify(assetForm)
      });
      ElMessage.success('资产更新成功');
    } else {
      await apiRequest('/api/assets', {
        method: 'POST',
        body: JSON.stringify(assetForm)
      });
      ElMessage.success('资产新增成功');
    }
    formVisible.value = false;
    await loadAssets();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const qrVisible = ref(false);
const qrAsset = ref<AssetRow | null>(null);
const qrDataUrl = ref('');

async function openQrDialog(row: AssetRow) {
  qrAsset.value = row;
  const targetUrl = `${window.location.origin}/m/asset/${encodeURIComponent(row.asset_code)}`;
  qrDataUrl.value = await QRCode.toDataURL(targetUrl, { width: 180, margin: 1 });
  qrVisible.value = true;
}

function previewMobilePage() {
  if (!qrAsset.value) return;
  window.open(`/m/asset/${encodeURIComponent(qrAsset.value.asset_code)}`, '_blank');
}

function downloadQrImage() {
  if (!qrDataUrl.value || !qrAsset.value) return;
  const link = document.createElement('a');
  link.href = qrDataUrl.value;
  link.download = `${qrAsset.value.asset_code}-qrcode.png`;
  link.click();
}

const transferVisible = ref(false);
const transferId = ref<number>(0);
const transferForm = reactive({ department: '', owner: '', location: '', status: 'in_use', note: '' });

function openTransferDialog(row: AssetRow) {
  transferId.value = row.id;
  Object.assign(transferForm, {
    department: row.department,
    owner: row.owner,
    location: row.location,
    status: row.status,
    note: ''
  });
  transferVisible.value = true;
}

async function submitTransfer() {
  try {
    await apiRequest(`/api/assets/${transferId.value}/transfer`, {
      method: 'POST',
      body: JSON.stringify(transferForm)
    });
    ElMessage.success('调拨记录已保存');
    transferVisible.value = false;
    await loadAssets();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const logsVisible = ref(false);
const assetLogs = ref<Array<{ id: number; action: string; operator: string; detail: string; created_at: string }>>([]);

async function openLogsDialog(row: AssetRow) {
  try {
    const res = await apiRequest<{ logs: typeof assetLogs.value }>(`/api/assets/${row.id}/logs`);
    assetLogs.value = res.logs;
    logsVisible.value = true;
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function deleteAsset(row: AssetRow) {
  try {
    await ElMessageBox.confirm(`确认删除资产「${row.asset_code} ${row.name}」吗？`, '删除确认', {
      type: 'warning'
    });
    await apiRequest(`/api/assets/${row.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    await loadAssets();
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error((err as Error).message);
    }
  }
}

async function exportCsv() {
  try {
    await downloadWithAuth(
      '/api/assets/export',
      `opsledger-assets-${formatLocalDate()}.csv`
    );
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const importDialogVisible = ref(false);
const importCsvText = ref('');

function handleCsvFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    importCsvText.value = String(reader.result || '');
    input.value = '';
  };
  reader.readAsText(file, 'utf-8');
}

async function submitImportCsv() {
  if (!importCsvText.value.trim()) {
    ElMessage.warning('请先选择文件或粘贴 CSV 内容');
    return;
  }
  try {
    const res = await apiRequest<{ imported: number; updated: number }>('/api/assets/import', {
      method: 'POST',
      body: JSON.stringify({ csv: importCsvText.value })
    });
    ElMessage.success(`导入完成：新增 ${res.imported} 条，更新 ${res.updated} 条`);
    importDialogVisible.value = false;
    importCsvText.value = '';
    await loadAssets();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

onMounted(loadAssets);
</script>

<style scoped>
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
}

.filter-search {
  flex: 1 1 200px;
  min-width: 200px;
  max-width: 280px;
}
.filter-select.cat {
  width: 118px;
}
.filter-select.status {
  width: 110px;
}
.filter-select.warranty {
  width: 130px;
}

@media (max-width: 640px) {
  .filter-search {
    flex: 1 1 100%;
    max-width: 100%;
  }
  .filter-select.cat,
  .filter-select.status,
  .filter-select.warranty {
    flex: 1 1 calc(50% - 5px);
    width: auto;
  }
  .filter-btn {
    width: 100%;
  }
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
  margin-top: 2px;
}
.cell-sub {
  font-size: 12px;
  color: var(--ops-muted);
  margin-top: 1px;
}
.cell-ellipsis {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.op-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
}
.op-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.qr-label-card {
  border: 1px solid var(--ops-border);
  border-radius: 16px;
  overflow: hidden;
  background: #fff;
  box-shadow: var(--ops-shadow-md);
}

.qr-card-head {
  background: var(--ops-gradient);
  color: #fff;
  padding: 12px 16px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13.5px;
  font-weight: 600;
}

.qr-body {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px;
}
@media (max-width: 480px) {
  .qr-body {
    flex-direction: column;
    text-align: center;
  }
}

.qr-img {
  width: 132px;
  height: 132px;
  border: 1px solid var(--ops-border);
  border-radius: 12px;
  padding: 4px;
}

.qr-meta {
  font-size: 12.5px;
  line-height: 1.85;
  color: var(--ops-text-2);
}

.qr-tip {
  background: #f8f8ff;
  border-top: 1px dashed #e0e7ff;
  padding: 10px 16px;
  font-size: 12px;
  color: var(--ops-muted);
  text-align: center;
}
</style>
