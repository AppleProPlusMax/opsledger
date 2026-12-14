<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">安全基线核查与机房日常巡检</h2>
        <p class="ops-page-subtitle">落实最小权限策略、主机安全基线加固、机房温湿度/UPS 巡检记录与合规审计留存</p>
      </div>
      <div class="score-pill">
        <span class="score-label">基线合规率</span>
        <strong :style="{ color: score >= 80 ? '#10b981' : '#f59e0b' }">{{ score }}%</strong>
        <el-tag size="small" :type="score >= 80 ? 'success' : 'warning'">
          {{ passCount }}/{{ baselines.length }} 达标
        </el-tag>
      </div>
    </div>

    <div class="ops-card">
      <el-tabs v-model="activeTab" @tab-change="onTabChange">
        <el-tab-pane label="安全基线核查" name="baselines">
          <el-progress
            :percentage="score"
            :stroke-width="12"
            :color="score >= 80 ? '#10b981' : '#f59e0b'"
            style="margin-bottom: 16px"
          />

          <el-table :data="baselines" size="small" stripe class="desktop-table">
            <el-table-column label="编号 / 安全域" width="135">
              <template #default="{ row }">
                <div class="mono" style="font-weight: 600">{{ row.code }}</div>
                <div class="cell-sub">{{ row.category }}</div>
              </template>
            </el-table-column>
            <el-table-column label="核查项目与加固命令" min-width="245">
              <template #default="{ row }">
                <div style="font-weight: 600; color: var(--ops-text)">{{ row.title }}</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px">{{ row.description }}</div>
                <code v-if="row.command_hint" class="cmd-hint">{{ row.command_hint }}</code>
              </template>
            </el-table-column>
            <el-table-column label="合规状态" width="115">
              <template #default="{ row }">
                <el-select
                  v-model="row.status"
                  size="small"
                  @change="updateBaseline(row)"
                >
                  <template #prefix>
                    <span class="status-dot" :class="row.status"></span>
                  </template>
                  <el-option label="已达标" value="pass">
                    <span class="opt-dot"><i class="status-dot pass"></i>已达标</span>
                  </el-option>
                  <el-option label="待改进" value="warn">
                    <span class="opt-dot"><i class="status-dot warn"></i>待改进</span>
                  </el-option>
                  <el-option label="未通过" value="fail">
                    <span class="opt-dot"><i class="status-dot fail"></i>未通过</span>
                  </el-option>
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="核查说明" min-width="170">
              <template #default="{ row }">
                <el-input
                  v-model="row.note"
                  size="small"
                  @blur="updateBaseline(row)"
                />
              </template>
            </el-table-column>
            <el-table-column prop="checked_by" label="核查人" width="80" />
          </el-table>

          <div class="mobile-cards">
            <div v-for="row in baselines" :key="row.id" class="m-item-card">
              <div class="m-item-head">
                <div style="display: flex; align-items: center; gap: 8px">
                  <span class="mono" style="font-weight: 700; color: var(--ops-primary)">{{ row.code }}</span>
                  <el-tag size="small" type="info">{{ row.category }}</el-tag>
                </div>
                <span class="cell-sub">核查：{{ row.checked_by }}</span>
              </div>
              <div class="m-item-title">{{ row.title }}</div>
              <div class="m-item-meta">{{ row.description }}</div>
              <code v-if="row.command_hint" class="cmd-hint">{{ row.command_hint }}</code>
              <div class="m-base-controls">
                <el-select v-model="row.status" size="small" class="m-base-select" @change="updateBaseline(row)">
                  <template #prefix>
                    <span class="status-dot" :class="row.status"></span>
                  </template>
                  <el-option label="已达标" value="pass" />
                  <el-option label="待改进" value="warn" />
                  <el-option label="未通过" value="fail" />
                </el-select>
                <el-input v-model="row.note" size="small" placeholder="核查说明" @blur="updateBaseline(row)" />
              </div>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="机房日常巡检" name="inspections">
          <div style="display: flex; justify-content: flex-end; margin-bottom: 12px">
            <el-button type="primary" size="small" icon="Plus" @click="openInspDialog">新增今日巡检记录</el-button>
          </div>

          <el-table :data="inspections" size="small" stripe class="desktop-table">
            <el-table-column label="日期 / 巡检人" width="108">
              <template #default="{ row }">
                <div class="mono" style="font-weight: 600">{{ row.inspect_date }}</div>
                <div class="cell-sub">{{ row.inspector }}</div>
              </template>
            </el-table-column>
            <el-table-column label="温湿度" width="98">
              <template #default="{ row }">{{ row.temperature }}℃ / {{ row.humidity }}%</template>
            </el-table-column>
            <el-table-column label="基础设施核查" min-width="230">
              <template #default="{ row }">
                <div class="insp-tags">
                  <el-tag size="small" :type="inspTagType(row.ups_status)">UPS {{ row.ups_status }}</el-tag>
                  <el-tag size="small" :type="inspTagType(row.ac_status)">空调 {{ row.ac_status }}</el-tag>
                  <el-tag size="small" :type="inspTagType(row.network_status)">网络 {{ row.network_status }}</el-tag>
                  <el-tag size="small" :type="inspTagType(row.backup_status)">备份 {{ row.backup_status }}</el-tag>
                  <el-tag size="small" :type="inspTagType(row.security_status)">门禁 {{ row.security_status }}</el-tag>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="结论" width="66">
              <template #default="{ row }">
                <el-tag size="small" :type="row.result === '正常' ? 'success' : 'warning'">
                  {{ row.result }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="remark" label="巡检备注" min-width="110" show-overflow-tooltip />
            <el-table-column label="操作" width="60">
              <template #default="{ row }">
                <el-button link type="danger" size="small" @click="deleteInspection(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>

          <div class="mobile-cards">
            <el-empty v-if="inspections.length === 0" description="暂无巡检记录" :image-size="64" />
            <div v-for="row in inspections" :key="row.id" class="m-item-card">
              <div class="m-item-head">
                <div>
                  <span class="mono" style="font-weight: 600">{{ row.inspect_date }}</span>
                  <span class="cell-sub" style="margin-left: 8px">{{ row.inspector }}</span>
                </div>
                <el-tag size="small" :type="row.result === '正常' ? 'success' : 'warning'">{{ row.result }}</el-tag>
              </div>
              <div class="m-item-meta">
                <span>温湿度：{{ row.temperature }}℃ / {{ row.humidity }}%</span>
              </div>
              <div class="insp-tags">
                <el-tag size="small" :type="inspTagType(row.ups_status)">UPS {{ row.ups_status }}</el-tag>
                <el-tag size="small" :type="inspTagType(row.ac_status)">空调 {{ row.ac_status }}</el-tag>
                <el-tag size="small" :type="inspTagType(row.network_status)">网络 {{ row.network_status }}</el-tag>
                <el-tag size="small" :type="inspTagType(row.backup_status)">备份 {{ row.backup_status }}</el-tag>
                <el-tag size="small" :type="inspTagType(row.security_status)">门禁 {{ row.security_status }}</el-tag>
              </div>
              <div v-if="row.remark" class="m-item-meta">{{ row.remark }}</div>
              <div class="m-item-actions">
                <el-button link type="danger" size="small" @click="deleteInspection(row)">删除记录</el-button>
              </div>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane label="操作审计日志" name="audit">
          <el-table :data="auditLogs" size="small" stripe class="desktop-table">
            <el-table-column label="操作时间" width="162">
              <template #default="{ row }">
                <span class="mono time-nowrap">{{ formatLocalDateTime(row.created_at) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="actor" label="操作主体" width="82" />
            <el-table-column prop="action" label="动作类型" width="100" />
            <el-table-column prop="target" label="操作对象" width="105" show-overflow-tooltip />
            <el-table-column label="来源 IP" width="102" show-overflow-tooltip>
              <template #default="{ row }">
                <span class="mono">{{ cleanIp(row.ip) }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="detail" label="变更详情" min-width="135" show-overflow-tooltip />
          </el-table>

          <div class="mobile-cards">
            <el-empty v-if="auditLogs.length === 0" description="暂无审计日志" :image-size="64" />
            <div v-for="(row, idx) in auditLogs" :key="row.id || idx" class="m-item-card">
              <div class="m-item-head">
                <el-tag size="small" type="primary">{{ row.action }}</el-tag>
                <span class="mono cell-sub">{{ formatLocalDateTime(row.created_at) }}</span>
              </div>
              <div class="m-item-meta">
                <span>操作人：{{ row.actor }}</span>
                <span>对象：{{ row.target || '-' }}</span>
                <span class="mono">IP：{{ cleanIp(row.ip) }}</span>
              </div>
              <div v-if="row.detail" style="font-size: 12.5px; color: var(--ops-text-2)">{{ row.detail }}</div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>

    <el-dialog v-model="inspVisible" title="登记机房日常巡检" width="520px">
      <el-form label-width="95px">
        <el-row :gutter="10">
          <el-col :xs="24" :sm="12">
            <el-form-item label="巡检日期">
              <el-date-picker v-model="inspForm.inspect_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="巡检人">
              <el-input v-model="inspForm.inspector" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="机房温度(℃)">
              <el-input-number v-model="inspForm.temperature" :step="0.5" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="机房湿度(%)">
              <el-input-number v-model="inspForm.humidity" :step="1" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="UPS 电源">
              <el-select v-model="inspForm.ups_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="精密空调">
              <el-select v-model="inspForm.ac_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="网络设备">
              <el-select v-model="inspForm.network_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="备份校验">
              <el-select v-model="inspForm.backup_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="门禁安全">
              <el-select v-model="inspForm.security_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12">
            <el-form-item label="综合结论">
              <el-select v-model="inspForm.result" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="巡检备注">
              <el-input v-model="inspForm.remark" type="textarea" :rows="2" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="inspVisible = false">取消</el-button>
        <el-button type="primary" @click="submitInspection">提交记录</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { apiRequest, getSavedUser } from '@/utils/api';
import { formatLocalDate, formatLocalDateTime } from '@/utils/date';

interface BaselineRow {
  id: number;
  code: string;
  category: string;
  title: string;
  description: string;
  command_hint: string;
  status: string;
  checked_by: string;
  note: string;
}

interface InspectionRow {
  id: number;
  inspect_date: string;
  inspector: string;
  temperature: number;
  humidity: number;
  ups_status: string;
  ac_status: string;
  network_status: string;
  backup_status: string;
  security_status: string;
  result: string;
  remark: string;
}

const activeTab = ref('baselines');
const score = ref(100);
const baselines = ref<BaselineRow[]>([]);
const inspections = ref<InspectionRow[]>([]);
const auditLogs = ref<Array<Record<string, string>>>([]);
const savedMap = new Map<number, { status: string; note: string }>();

const passCount = computed(() => baselines.value.filter((b) => b.status === 'pass').length);

function cleanIp(ip?: string) {
  return String(ip || '').replace(/^::ffff:/, '') || '-';
}

async function onTabChange(tab: string | number) {
  if (tab === 'audit') {
    try {
      const aRes = await apiRequest<{ logs: Array<Record<string, string>> }>('/api/security/audit-logs');
      auditLogs.value = aRes.logs;
    } catch (err) {
      ElMessage.error((err as Error).message);
    }
  }
}

function inspTagType(val: string): 'success' | 'warning' | 'danger' {
  if (val === '正常') return 'success';
  if (val === '关注') return 'warning';
  return 'danger';
}

async function loadAll() {
  try {
    const [bRes, iRes, aRes] = await Promise.all([
      apiRequest<{ baselines: BaselineRow[]; score: number }>('/api/security/baselines'),
      apiRequest<{ inspections: InspectionRow[] }>('/api/security/inspections'),
      apiRequest<{ logs: Array<Record<string, string>> }>('/api/security/audit-logs')
    ]);
    baselines.value = bRes.baselines;
    savedMap.clear();
    for (const b of bRes.baselines) {
      savedMap.set(b.id, { status: b.status, note: (b.note || '').trim() });
    }
    score.value = bRes.score;
    inspections.value = iRes.inspections;
    auditLogs.value = aRes.logs;
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function updateBaseline(row: BaselineRow) {
  const cleanNote = (row.note || '').trim();
  const prev = savedMap.get(row.id);
  if (prev && prev.status === row.status && prev.note === cleanNote) {
    return;
  }
  try {
    const res = await apiRequest<{ baseline: BaselineRow; score: number }>(
      `/api/security/baselines/${row.id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ status: row.status, note: cleanNote })
      }
    );
    row.checked_by = res.baseline.checked_by;
    row.note = res.baseline.note;
    score.value = res.score;
    savedMap.set(row.id, { status: res.baseline.status, note: (res.baseline.note || '').trim() });
    ElMessage.success(`已更新 ${row.code}`);
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const currentUser = getSavedUser();
const inspVisible = ref(false);
const inspForm = reactive({
  inspect_date: formatLocalDate(),
  inspector: currentUser?.displayName || currentUser?.username || '管理员',
  temperature: 22.0,
  humidity: 46.0,
  ups_status: '正常',
  ac_status: '正常',
  network_status: '正常',
  backup_status: '正常',
  security_status: '正常',
  result: '正常',
  remark: ''
});

function openInspDialog() {
  inspForm.inspect_date = formatLocalDate();
  inspVisible.value = true;
}

async function submitInspection() {
  try {
    await apiRequest('/api/security/inspections', {
      method: 'POST',
      body: JSON.stringify(inspForm)
    });
    ElMessage.success('巡检记录已归档');
    inspVisible.value = false;
    inspForm.remark = '';
    await loadAll();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

async function deleteInspection(row: InspectionRow) {
  try {
    await ElMessageBox.confirm(
      `确认删除 ${row.inspect_date} 的巡检记录吗？`,
      '删除确认',
      { type: 'warning' }
    );
    await apiRequest(`/api/security/inspections/${row.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    await loadAll();
  } catch (err) {
    if (err !== 'cancel' && err !== 'close') {
      ElMessage.error((err as Error).message);
    }
  }
}

onMounted(loadAll);
</script>

<style scoped>
.score-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #fff;
  border: 1px solid var(--ops-border);
  border-radius: 999px;
  padding: 7px 14px 7px 16px;
  font-size: 13.5px;
  box-shadow: var(--ops-shadow-xs);
}
.score-label {
  color: var(--ops-muted);
}
.score-pill strong {
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}

.status-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.status-dot.pass {
  background: #10b981;
}
.status-dot.warn {
  background: #f59e0b;
}
.status-dot.fail {
  background: #ef4444;
}
.opt-dot {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.time-nowrap {
  white-space: nowrap;
}

.cmd-hint {
  display: inline-block;
  margin-top: 6px;
  background: #0b1020;
  color: #c7d2fe;
  padding: 3px 9px;
  border-radius: 6px;
  font-family: var(--ops-mono);
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-all;
  max-width: 100%;
}

.cell-sub {
  font-size: 12px;
  color: var(--ops-muted);
  margin-top: 1px;
}

.insp-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.m-base-controls {
  display: grid;
  grid-template-columns: 112px 1fr;
  gap: 8px;
  padding-top: 6px;
}

@media (max-width: 640px) {
  .score-pill {
    max-width: 100%;
    flex-wrap: wrap;
    padding: 6px 12px;
  }
  .m-base-controls {
    grid-template-columns: 1fr;
  }
}
</style>
