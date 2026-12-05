<template>
  <div>
    <div class="ops-page-header">
      <div>
        <h2 class="ops-page-title">安全基线核查与机房日常巡检</h2>
        <p class="ops-page-subtitle">落实最小权限策略、主机安全基线加固、机房温湿度/UPS 巡检记录与合规审计留存</p>
      </div>
      <div class="score-pill">
        <span>基线合规率：</span>
        <strong :style="{ color: score >= 80 ? '#10b981' : '#f59e0b' }">{{ score }}%</strong>
      </div>
    </div>

    <div class="ops-card">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="安全基线核查" name="baselines">
          <el-progress
            :percentage="score"
            :stroke-width="12"
            :color="score >= 80 ? '#10b981' : '#f59e0b'"
            style="margin-bottom: 16px"
          />

          <el-table :data="baselines" size="small" stripe>
            <el-table-column prop="code" label="编号" width="90" />
            <el-table-column prop="category" label="安全域" width="130" />
            <el-table-column label="核查项目与加固命令" min-width="280">
              <template #default="{ row }">
                <div style="font-weight: 600; color: var(--ops-text)">{{ row.title }}</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px">{{ row.description }}</div>
                <code v-if="row.command_hint" class="cmd-hint">{{ row.command_hint }}</code>
              </template>
            </el-table-column>
            <el-table-column label="合规状态" width="120">
              <template #default="{ row }">
                <el-select
                  v-model="row.status"
                  size="small"
                  @change="updateBaseline(row)"
                >
                  <el-option label="已达标" value="pass" />
                  <el-option label="待改进" value="warn" />
                  <el-option label="未通过" value="fail" />
                </el-select>
              </template>
            </el-table-column>
            <el-table-column label="核查说明" min-width="190">
              <template #default="{ row }">
                <el-input
                  v-model="row.note"
                  size="small"
                  @blur="updateBaseline(row)"
                />
              </template>
            </el-table-column>
            <el-table-column prop="checked_by" label="核查人" width="85" />
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="机房日常巡检" name="inspections">
          <div style="display: flex; justify-content: flex-end; margin-bottom: 12px">
            <el-button type="primary" size="small" @click="inspVisible = true">
              <el-icon style="margin-right: 4px"><Plus /></el-icon>新增今日巡检记录
            </el-button>
          </div>

          <el-table :data="inspections" size="small" stripe>
            <el-table-column prop="inspect_date" label="巡检日期" width="110" />
            <el-table-column prop="inspector" label="巡检人" width="85" />
            <el-table-column label="温湿度" width="120">
              <template #default="{ row }">{{ row.temperature }}℃ / {{ row.humidity }}%</template>
            </el-table-column>
            <el-table-column prop="ups_status" label="UPS电源" width="85" />
            <el-table-column prop="ac_status" label="精密空调" width="85" />
            <el-table-column prop="network_status" label="网络设备" width="85" />
            <el-table-column prop="backup_status" label="备份校验" width="85" />
            <el-table-column prop="security_status" label="门禁安全" width="85" />
            <el-table-column label="综合结论" width="85">
              <template #default="{ row }">
                <el-tag size="small" :type="row.result === '正常' ? 'success' : 'warning'">
                  {{ row.result }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="remark" label="巡检备注" min-width="200" show-overflow-tooltip />
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="操作审计日志" name="audit">
          <el-table :data="auditLogs" size="small" stripe>
            <el-table-column label="操作时间" width="165">
              <template #default="{ row }">
                <span class="mono">{{ row.created_at.slice(0, 19).replace('T', ' ') }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="actor" label="操作主体" width="105" />
            <el-table-column prop="action" label="动作类型" width="125" />
            <el-table-column prop="target" label="操作对象" width="145" />
            <el-table-column prop="ip" label="来源 IP" width="130" />
            <el-table-column prop="detail" label="变更详情" min-width="240" show-overflow-tooltip />
          </el-table>
        </el-tab-pane>
      </el-tabs>
    </div>

    <el-dialog v-model="inspVisible" title="登记机房日常巡检" width="520px">
      <el-form label-width="95px">
        <el-row :gutter="10">
          <el-col :span="12">
            <el-form-item label="巡检日期">
              <el-date-picker v-model="inspForm.inspect_date" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="巡检人">
              <el-input v-model="inspForm.inspector" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="机房温度(℃)">
              <el-input-number v-model="inspForm.temperature" :step="0.5" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="机房湿度(%)">
              <el-input-number v-model="inspForm.humidity" :step="1" style="width: 100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="UPS 电源">
              <el-select v-model="inspForm.ups_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="精密空调">
              <el-select v-model="inspForm.ac_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="网络设备">
              <el-select v-model="inspForm.network_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="备份校验">
              <el-select v-model="inspForm.backup_status" style="width: 100%">
                <el-option label="正常" value="正常" />
                <el-option label="关注" value="关注" />
                <el-option label="异常" value="异常" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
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
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { apiRequest } from '@/utils/api';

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

const activeTab = ref('baselines');
const score = ref(100);
const baselines = ref<BaselineRow[]>([]);
const inspections = ref<Array<Record<string, unknown>>>([]);
const auditLogs = ref<Array<Record<string, string>>>([]);

async function loadAll() {
  const [bRes, iRes, aRes] = await Promise.all([
    apiRequest<{ baselines: BaselineRow[]; score: number }>('/api/security/baselines'),
    apiRequest<{ inspections: Array<Record<string, unknown>> }>('/api/security/inspections'),
    apiRequest<{ logs: Array<Record<string, string>> }>('/api/security/audit-logs')
  ]);
  baselines.value = bRes.baselines;
  score.value = bRes.score;
  inspections.value = iRes.inspections;
  auditLogs.value = aRes.logs;
}

async function updateBaseline(row: BaselineRow) {
  try {
    await apiRequest(`/api/security/baselines/${row.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: row.status, note: row.note })
    });
    const bRes = await apiRequest<{ baselines: BaselineRow[]; score: number }>('/api/security/baselines');
    score.value = bRes.score;
    ElMessage.success(`已更新 ${row.code}`);
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

const inspVisible = ref(false);
const inspForm = reactive({
  inspect_date: new Date().toISOString().slice(0, 10),
  inspector: '戴浩',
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

async function submitInspection() {
  try {
    await apiRequest('/api/security/inspections', {
      method: 'POST',
      body: JSON.stringify(inspForm)
    });
    ElMessage.success('巡检记录已归档');
    inspVisible.value = false;
    await loadAll();
  } catch (err) {
    ElMessage.error((err as Error).message);
  }
}

onMounted(loadAll);
</script>

<style scoped>
.score-pill {
  background: #fff;
  border: 1px solid var(--ops-border);
  border-radius: 999px;
  padding: 8px 18px;
  font-size: 14px;
  box-shadow: var(--ops-shadow-xs);
}
.score-pill strong {
  font-size: 18px;
  margin-left: 4px;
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
</style>
