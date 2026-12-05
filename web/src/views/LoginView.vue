<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-head">
        <div class="login-logo">OL</div>
        <div>
          <h1 class="login-title">OpsLedger</h1>
          <p class="login-sub">企业 IT 运维监控与固定资产可视化平台</p>
        </div>
      </div>

      <el-form :model="form" label-position="top" @submit.prevent="handleLogin">
        <el-form-item label="管理员账号">
          <el-input v-model="form.username" placeholder="请输入用户名" size="large" />
        </el-form-item>
        <el-form-item label="登录密码">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            placeholder="请输入密码"
            size="large"
          />
        </el-form-item>
        <el-button
          type="primary"
          size="large"
          :loading="loading"
          native-type="submit"
          style="width: 100%; margin-top: 6px; background: #0f1f38; border-color: #0f1f38"
        >
          登录运维控制台
        </el-button>
      </el-form>

      <div class="demo-tip">
        <div><strong>演示账号：</strong><code>admin</code> / <code>OpsLedger@2026</code></div>
        <div class="tip-note">生产环境部署请务必通过 <code>.env</code> 修改默认口令与密钥。</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { apiRequest, setAuth, type AuthUser } from '@/utils/api';

const router = useRouter();
const route = useRoute();
const loading = ref(false);
const form = reactive({
  username: 'admin',
  password: ''
});

async function handleLogin() {
  if (!form.username || !form.password) {
    ElMessage.warning('请输入账号和密码');
    return;
  }
  loading.value = true;
  try {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      skipAuthRedirect: true,
      body: JSON.stringify(form)
    });
    setAuth(res.token, res.user);
    ElMessage.success('登录成功');
    const redirect = String(route.query.redirect || '/dashboard');
    await router.push(redirect);
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: linear-gradient(145deg, #0f1f38 0%, #1b3258 55%, #f4f6f9 55.2%);
}

.login-card {
  width: 100%;
  max-width: 420px;
  background: #fff;
  border-radius: 14px;
  padding: 32px 30px;
  box-shadow: 0 20px 50px rgba(15, 31, 56, 0.22);
  border: 1px solid var(--ops-border);
}

.login-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 24px;
}

.login-logo {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: var(--ops-crimson);
  color: #fff;
  font-weight: 700;
  font-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.login-title {
  margin: 0;
  font-size: 20px;
  color: var(--ops-navy);
}

.login-sub {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--ops-muted);
}

.demo-tip {
  margin-top: 20px;
  padding: 12px 14px;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  font-size: 12.5px;
  color: #334155;
  line-height: 1.6;
}

.tip-note {
  color: #64748b;
  margin-top: 2px;
}
</style>
