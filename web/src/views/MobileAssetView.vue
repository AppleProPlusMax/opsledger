<template>
  <div class="mobile-shell">
    <header class="m-header">
      <div class="m-logo">OL</div>
      <div>
        <div class="m-title">OpsLedger · 固定资产扫码服务</div>
        <div class="m-sub">设备身份核验与一键故障报修</div>
      </div>
    </header>

    <main class="m-main">
      <el-skeleton v-if="loading" :rows="6" animated />

      <el-result v-else-if="loadError" icon="warning" title="未查询到资产档案" :sub-title="loadError" />

      <template v-else-if="asset">
        <section class="m-card">
          <div class="m-card-head">
            <span class="mono m-code">{{ asset.asset_code }}</span>
            <el-tag size="small" :type="statusTagType(asset.status)">
              {{ statusText(asset.status) }}
            </el-tag>
          </div>
          <h2 class="m-asset-name">{{ asset.name }}</h2>
          <div class="m-meta-grid">
            <div><span>设备类别：</span>{{ asset.category }}</div>
            <div><span>品牌型号：</span>{{ asset.model }}</div>
            <div><span>使用部门：</span>{{ asset.department }}</div>
            <div><span>责任人：</span>{{ asset.owner || '-' }}</div>
            <div><span>存放位置：</span>{{ asset.location || '-' }}</div>
            <div><span>质保到期：</span>{{ asset.warranty_date || '-' }}</div>
          </div>
        </section>

        <section v-if="submittedTicketNo" class="m-card" style="text-align: center">
          <el-result
            icon="success"
            title="报修工单已提交"
            :sub-title="`工单编号：${submittedTicketNo}，信息科技岗已收到提醒，请保持电话畅通。`"
          >
            <template #extra>
              <el-button type="primary" @click="submittedTicketNo = ''">继续提交新问题</el-button>
            </template>
          </el-result>
        </section>

        <section v-else class="m-card">
          <h3 class="m-form-title">一键提交故障报修</h3>
          <el-form label-position="top">
            <el-form-item label="故障简述" required>
              <el-input v-model="form.title" placeholder="例如：电脑无法登录业务系统 / 无法打印" />
            </el-form-item>
            <el-form-item label="故障类型">
              <el-select v-model="form.category" style="width: 100%">
                <el-option label="业务系统与网络" value="业务系统与网络" />
                <el-option label="会议设备支持" value="会议设备支持" />
                <el-option label="办公外设故障" value="办公外设故障" />
                <el-option label="信息安全与终端合规" value="信息安全与终端合规" />
                <el-option label="办公软件与驱动" value="办公软件与驱动" />
              </el-select>
            </el-form-item>
            <el-form-item label="紧急程度">
              <el-select v-model="form.priority" style="width: 100%">
                <el-option label="紧急（影响客户出单 / 重要会议）" value="urgent" />
                <el-option label="高优（严重影响办公）" value="high" />
                <el-option label="常规" value="normal" />
              </el-select>
            </el-form-item>
            <el-form-item label="报修人姓名" required>
              <el-input v-model="form.reporter" placeholder="请输入您的姓名" />
            </el-form-item>
            <el-form-item label="联系电话">
              <el-input v-model="form.phone" placeholder="选填，便于技术人员联系" />
            </el-form-item>
            <el-form-item label="补充说明">
              <el-input v-model="form.description" type="textarea" :rows="3" placeholder="可描述报错提示或现象" />
            </el-form-item>
            <el-button
              type="primary"
              size="large"
              :loading="submitting"
              style="width: 100%; height: 44px; border-radius: 12px"
              @click="submitTicket"
            >
              提交报修工单
            </el-button>
          </el-form>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { apiRequest } from '@/utils/api';

interface PublicAsset {
  asset_code: string;
  name: string;
  category: string;
  model: string;
  department: string;
  owner: string;
  location: string;
  warranty_date: string;
  status: string;
}

const route = useRoute();
const loading = ref(true);
const loadError = ref('');
const asset = ref<PublicAsset | null>(null);
const submitting = ref(false);
const submittedTicketNo = ref('');

const form = reactive({
  title: '',
  category: '业务系统与网络',
  priority: 'normal',
  reporter: '',
  phone: '',
  description: ''
});

function statusText(s: string) {
  return ({ in_use: '正常在用', idle: '闲置备机', repairing: '维修中', scrapped: '已报废' } as Record<string, string>)[s] || s;
}

function statusTagType(s: string) {
  return (
    ({ in_use: 'success', idle: 'info', repairing: 'warning', scrapped: 'danger' } as Record<
      string,
      'success' | 'info' | 'warning' | 'danger'
    >)[s] || 'info'
  );
}

async function loadAsset() {
  loading.value = true;
  loadError.value = '';
  try {
    const code = String(route.params.code || '');
    const res = await apiRequest<{ asset: PublicAsset }>(`/api/public/assets/${encodeURIComponent(code)}`, {
      skipAuthRedirect: true
    });
    asset.value = res.asset;
  } catch (err) {
    loadError.value = (err as Error).message;
  } finally {
    loading.value = false;
  }
}

async function submitTicket() {
  if (!form.title.trim() || !form.reporter.trim()) {
    ElMessage.warning('请填写故障简述与报修人姓名');
    return;
  }
  submitting.value = true;
  try {
    const res = await apiRequest<{ ticket: { ticket_no: string } }>('/api/public/tickets', {
      method: 'POST',
      skipAuthRedirect: true,
      body: JSON.stringify({
        asset_code: asset.value?.asset_code || '',
        department: asset.value?.department || '',
        ...form
      })
    });
    submittedTicketNo.value = res.ticket.ticket_no;
    form.title = '';
    form.description = '';
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    submitting.value = false;
  }
}

onMounted(loadAsset);
watch(() => route.params.code, loadAsset);
</script>

<style scoped>
.mobile-shell {
  min-height: 100vh;
  background: var(--ops-bg);
}

.m-header {
  position: relative;
  overflow: hidden;
  background: #0b0b1f;
  color: #fff;
  padding: 18px 18px 40px;
  display: flex;
  align-items: center;
  gap: 12px;
}
.m-header::before {
  content: '';
  position: absolute;
  width: 320px;
  height: 320px;
  right: -120px;
  top: -180px;
  border-radius: 50%;
  background: #6366f1;
  filter: blur(70px);
  opacity: 0.7;
}
.m-header > * {
  position: relative;
}

.m-logo {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  background: var(--ops-gradient);
  box-shadow: 0 8px 20px -6px rgba(99, 102, 241, 0.8);
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}

.m-title {
  font-size: 15px;
  font-weight: 600;
}

.m-sub {
  font-size: 11.5px;
  color: #94a3b8;
  margin-top: 2px;
}

.m-main {
  position: relative;
  max-width: 560px;
  margin: -26px auto 0;
  padding: 0 14px calc(28px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.m-card {
  background: #fff;
  border: 1px solid var(--ops-border);
  border-radius: 18px;
  padding: 18px;
  box-shadow: var(--ops-shadow-md);
}

.m-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.m-code {
  font-size: 13px;
  font-weight: 600;
  color: var(--ops-primary);
}

.m-asset-name {
  margin: 8px 0 12px;
  font-size: 20px;
  letter-spacing: -0.02em;
  color: var(--ops-text);
}

.m-meta-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  font-size: 13px;
  color: #334155;
}

@media (max-width: 400px) {
  .m-meta-grid {
    grid-template-columns: 1fr;
  }
}

.m-meta-grid span {
  color: #64748b;
}

.m-form-title {
  margin: 0 0 12px;
  font-size: 16px;
  color: var(--ops-text);
}
</style>
