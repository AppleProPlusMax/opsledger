<template>
  <div class="login-page">
    <!-- Brand panel -->
    <section class="hero">
      <div class="hero-glow g1"></div>
      <div class="hero-glow g2"></div>
      <div class="hero-grid"></div>

      <div class="hero-inner">
        <div class="hero-brand">
          <div class="logo">
            <svg viewBox="0 0 24 24" fill="none" width="22" height="22">
              <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="#fff" stroke-width="2" stroke-linejoin="round" />
              <path d="M12 12 4.5 7.8M12 12l7.5-4.2M12 12v8.5" stroke="#fff" stroke-width="2" stroke-linejoin="round" opacity=".7" />
            </svg>
          </div>
          <span>OpsLedger</span>
        </div>

        <div class="hero-copy">
          <h1>一个控制台，<br />看清所有 IT 运维细节。</h1>
          <p>主机监控告警、安全基线核查、一物一码资产台账、扫码报修工单与应急 SOP，统一在一个轻量平台中完成。</p>
        </div>

        <div class="feature-list">
          <div v-for="f in features" :key="f.title" class="feature">
            <span class="f-icon"><el-icon :size="16"><component :is="f.icon" /></el-icon></span>
            <div>
              <div class="f-title">{{ f.title }}</div>
              <div class="f-desc">{{ f.desc }}</div>
            </div>
          </div>
        </div>

        <div class="hero-foot">© 2026 OpsLedger · Built for enterprise IT teams</div>
      </div>
    </section>

    <!-- Form panel -->
    <section class="form-side">
      <div class="login-card">
        <div class="mobile-brand">
          <div class="logo sm">
            <svg viewBox="0 0 24 24" fill="none" width="18" height="18">
              <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="#fff" stroke-width="2" stroke-linejoin="round" />
            </svg>
          </div>
          <span>OpsLedger</span>
        </div>

        <h2 class="login-title">欢迎回来 👋</h2>
        <p class="login-sub">登录运维控制台以继续</p>

        <el-form :model="form" label-position="top" class="login-form" @submit.prevent="handleLogin">
          <el-form-item label="账号">
            <el-input v-model="form.username" placeholder="请输入用户名" size="large" prefix-icon="User" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              placeholder="请输入密码"
              size="large"
              prefix-icon="Lock"
            />
          </el-form-item>
          <el-button type="primary" size="large" :loading="loading" native-type="submit" class="submit-btn">
            登录
            <el-icon class="el-icon--right"><Right /></el-icon>
          </el-button>
        </el-form>

        <div class="demo-tip">
          <el-icon :size="15" color="#6366f1"><InfoFilled /></el-icon>
          <div>
            <div>演示账号 <code>admin</code> / <code>OpsLedger@2026</code></div>
            <div class="tip-note">生产环境请通过 <code>.env</code> 修改默认口令与密钥</div>
          </div>
        </div>
      </div>
    </section>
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

const features = [
  { icon: 'Monitor', title: '实时主机监控', desc: 'CPU / 内存 / 磁盘阈值告警与 Webhook 推送' },
  { icon: 'Box', title: '一物一码资产', desc: '二维码标签、质保预警与扫码一键报修' },
  { icon: 'Lock', title: '安全合规', desc: '基线核查、机房巡检与全量审计日志' }
];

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
    const rawRedirect = typeof route.query.redirect === 'string' ? route.query.redirect : '';
    const redirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/dashboard';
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
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  background: #fff;
}

/* ---------- Hero ---------- */
.hero {
  position: relative;
  overflow: hidden;
  background: #0b0b1f;
  color: #fff;
  display: flex;
}

.hero-glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.75;
}
.g1 {
  width: 520px;
  height: 520px;
  background: #6366f1;
  top: -160px;
  right: -120px;
}
.g2 {
  width: 440px;
  height: 440px;
  background: #06b6d4;
  bottom: -180px;
  left: -120px;
  opacity: 0.45;
}

.hero-grid {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px);
  background-size: 44px 44px;
  mask-image: radial-gradient(ellipse at center, #000 30%, transparent 75%);
}

.hero-inner {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  padding: 44px 56px;
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
}

.hero-brand,
.mobile-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.logo {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 10px 30px -8px rgba(99, 102, 241, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.3);
}
.logo.sm {
  width: 34px;
  height: 34px;
  border-radius: 10px;
}

.hero-copy {
  margin-top: auto;
}
.hero-copy h1 {
  margin: 0;
  font-size: 40px;
  line-height: 1.2;
  font-weight: 750;
  letter-spacing: -0.03em;
  background: linear-gradient(180deg, #fff 30%, #c7d2fe 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hero-copy p {
  margin: 18px 0 0;
  font-size: 15px;
  line-height: 1.75;
  color: rgba(226, 232, 240, 0.72);
  max-width: 480px;
}

.feature-list {
  margin-top: 36px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.feature {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(8px);
}
.f-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  flex-shrink: 0;
  background: rgba(129, 140, 248, 0.18);
  color: #a5b4fc;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.f-title {
  font-size: 14px;
  font-weight: 600;
}
.f-desc {
  font-size: 12.5px;
  color: rgba(203, 213, 225, 0.65);
  margin-top: 2px;
}

.hero-foot {
  margin-top: auto;
  padding-top: 40px;
  font-size: 12px;
  color: rgba(148, 163, 184, 0.6);
}

/* ---------- Form ---------- */
.form-side {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  background:
    radial-gradient(600px 300px at 80% 0%, rgba(99, 102, 241, 0.06), transparent 70%),
    #fff;
}

.login-card {
  width: 100%;
  max-width: 380px;
}

.mobile-brand {
  display: none;
  color: var(--ops-text);
  margin-bottom: 28px;
}

.login-title {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: var(--ops-text);
}
.login-sub {
  margin: 8px 0 30px;
  font-size: 14px;
  color: var(--ops-muted);
}

.login-form :deep(.el-form-item__label) {
  font-weight: 600;
  color: var(--ops-text-2);
  font-size: 13px;
  padding-bottom: 6px;
}
.login-form :deep(.el-input--large .el-input__wrapper) {
  border-radius: 11px !important;
  padding: 2px 14px;
}

.submit-btn {
  width: 100%;
  height: 46px;
  margin-top: 8px;
  border-radius: 11px !important;
  font-size: 15px;
  font-weight: 600;
}

.demo-tip {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin-top: 26px;
  padding: 14px 16px;
  border-radius: 12px;
  background: #f8f8ff;
  border: 1px solid #ebeafe;
  font-size: 13px;
  color: var(--ops-text-2);
  line-height: 1.65;
}
.demo-tip :deep(.el-icon) {
  margin-top: 3px;
}
.demo-tip code {
  font-family: var(--ops-mono);
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 5px;
  background: #fff;
  border: 1px solid #e5e7f0;
}
.tip-note {
  color: var(--ops-muted);
  font-size: 12.5px;
}

@media (max-width: 960px) {
  .login-page {
    grid-template-columns: 1fr;
    background:
      radial-gradient(600px 320px at 80% -10%, rgba(99, 102, 241, 0.25), transparent 70%),
      radial-gradient(500px 260px at 0% 100%, rgba(6, 182, 212, 0.16), transparent 70%),
      #0b0b1f;
  }
  .hero {
    display: none;
  }
  .form-side {
    background: transparent;
    padding: 24px 16px;
  }
  .login-card {
    background: #fff;
    padding: 28px 22px;
    border-radius: 20px;
    box-shadow: 0 24px 54px rgba(0, 0, 0, 0.35);
    max-width: 400px;
  }
  .mobile-brand {
    display: flex;
    margin-bottom: 22px;
  }
  .login-title {
    font-size: 24px;
  }
  .login-sub {
    margin-bottom: 22px;
  }
}
</style>
