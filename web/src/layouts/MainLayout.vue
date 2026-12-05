<template>
  <div class="layout-shell">
    <!-- Desktop Sidebar -->
    <aside class="sidebar desktop-only">
      <div class="brand">
        <div class="brand-logo">OL</div>
        <div>
          <div class="brand-name">OpsLedger</div>
          <div class="brand-sub">IT 运维与资产台账平台</div>
        </div>
      </div>

      <nav class="nav-list">
        <router-link
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="nav-item"
          active-class="is-active"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="sidebar-foot">
        <div class="sec-pill">金融国企信息科技运维演示版</div>
      </div>
    </aside>

    <!-- Mobile Drawer -->
    <el-drawer v-model="mobileMenuOpen" direction="ltr" size="240px" :with-header="false" class="mobile-drawer">
      <div class="sidebar drawer-sidebar">
        <div class="brand">
          <div class="brand-logo">OL</div>
          <div>
            <div class="brand-name">OpsLedger</div>
            <div class="brand-sub">IT 运维与资产台账</div>
          </div>
        </div>
        <nav class="nav-list">
          <router-link
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="nav-item"
            active-class="is-active"
            @click="mobileMenuOpen = false"
          >
            <el-icon><component :is="item.icon" /></el-icon>
            <span>{{ item.label }}</span>
          </router-link>
        </nav>
      </div>
    </el-drawer>

    <!-- Main Workspace -->
    <div class="main-area">
      <header class="topbar">
        <div class="topbar-left">
          <el-button class="mobile-only" text @click="mobileMenuOpen = true">
            <el-icon size="20"><Menu /></el-icon>
          </el-button>
          <span class="route-title">{{ routeTitle }}</span>
        </div>

        <div class="topbar-right">
          <el-tag type="info" effect="plain" size="small" class="desktop-only">
            合规模式 · 已启用审计日志
          </el-tag>
          <el-dropdown trigger="click" @command="handleCommand">
            <span class="user-trigger">
              <el-icon><User /></el-icon>
              <span>{{ user?.displayName || user?.username || '管理员' }}</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="password">修改登录密码</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main class="content-wrap">
        <router-view />
      </main>
    </div>

    <el-dialog v-model="pwdDialogVisible" title="修改管理员密码" width="400px">
      <el-form label-width="90px">
        <el-form-item label="当前密码">
          <el-input v-model="pwdForm.oldPassword" type="password" show-password />
        </el-form-item>
        <el-form-item label="新密码">
          <el-input v-model="pwdForm.newPassword" type="password" show-password placeholder="至少 6 位" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="pwdDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="pwdLoading" @click="submitPassword">保存修改</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { apiRequest, clearAuth, getSavedUser } from '@/utils/api';

const route = useRoute();
const router = useRouter();
const mobileMenuOpen = ref(false);
const user = ref(getSavedUser());

const navItems = [
  { path: '/dashboard', label: '运维总览大屏', icon: 'DataAnalysis' },
  { path: '/hosts', label: '主机与节点监控', icon: 'Monitor' },
  { path: '/assets', label: '电子固定资产', icon: 'Box' },
  { path: '/tickets', label: 'IT 支持工单', icon: 'Tickets' },
  { path: '/security', label: '安全基线与巡检', icon: 'Lock' },
  { path: '/knowledge', label: '应急排查 SOP', icon: 'Reading' }
];

const routeTitle = computed(() => String(route.meta.title || 'OpsLedger'));

const pwdDialogVisible = ref(false);
const pwdLoading = ref(false);
const pwdForm = reactive({
  oldPassword: '',
  newPassword: ''
});

function handleCommand(cmd: string) {
  if (cmd === 'password') {
    pwdForm.oldPassword = '';
    pwdForm.newPassword = '';
    pwdDialogVisible.value = true;
  } else if (cmd === 'logout') {
    clearAuth();
    router.push('/login');
  }
}

async function submitPassword() {
  if (!pwdForm.oldPassword || pwdForm.newPassword.length < 6) {
    ElMessage.warning('请填写原密码，且新密码不少于 6 位');
    return;
  }
  pwdLoading.value = true;
  try {
    await apiRequest('/api/auth/password', {
      method: 'POST',
      body: JSON.stringify(pwdForm)
    });
    ElMessage.success('密码修改成功');
    pwdDialogVisible.value = false;
  } catch (err) {
    ElMessage.error((err as Error).message);
  } finally {
    pwdLoading.value = false;
  }
}
</script>

<style scoped>
.layout-shell {
  display: flex;
  min-height: 100vh;
}

.sidebar {
  width: 236px;
  background: var(--ops-navy);
  color: #e2e8f0;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.drawer-sidebar {
  height: 100%;
  width: 100%;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 18px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.brand-logo {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--ops-crimson);
  color: #fff;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: 0.5px;
}

.brand-name {
  font-size: 16px;
  font-weight: 700;
  color: #fff;
}

.brand-sub {
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
}

.nav-list {
  flex: 1;
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 8px;
  color: #cbd5e1;
  text-decoration: none;
  font-size: 14px;
  transition: all 0.16s ease;
}

.nav-item:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}

.nav-item.is-active {
  background: var(--ops-blue);
  color: #fff;
  font-weight: 600;
}

.sidebar-foot {
  padding: 14px 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.sec-pill {
  font-size: 11px;
  color: #94a3b8;
  background: rgba(255, 255, 255, 0.06);
  padding: 6px 10px;
  border-radius: 6px;
  text-align: center;
}

.main-area {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  height: 56px;
  background: #fff;
  border-bottom: 1px solid var(--ops-border);
  padding: 0 22px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.route-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ops-navy);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.user-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 13.5px;
  color: var(--ops-text);
  padding: 6px 10px;
  border-radius: 6px;
}

.user-trigger:hover {
  background: var(--ops-bg);
}

.content-wrap {
  padding: 20px 22px;
  flex: 1;
  max-width: 1480px;
  width: 100%;
  margin: 0 auto;
}

.mobile-only {
  display: none;
}

@media (max-width: 900px) {
  .desktop-only {
    display: none;
  }
  .mobile-only {
    display: inline-flex;
  }
  .content-wrap {
    padding: 14px;
  }
  .topbar {
    padding: 0 12px;
  }
}
</style>

<style>
.mobile-drawer .el-drawer__body {
  padding: 0;
}
</style>
