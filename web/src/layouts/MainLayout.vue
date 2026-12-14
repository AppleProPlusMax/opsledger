<template>
  <div class="layout-shell" :class="{ 'is-collapsed': collapsed }">
    <!-- Desktop Sidebar -->
    <aside class="sidebar desktop-only">
      <div class="brand">
        <div class="brand-logo">
          <svg viewBox="0 0 24 24" fill="none" width="18" height="18">
            <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="#fff" stroke-width="2" stroke-linejoin="round" />
            <path d="M12 12 4.5 7.8M12 12l7.5-4.2M12 12v8.5" stroke="#fff" stroke-width="2" stroke-linejoin="round" opacity=".7" />
          </svg>
        </div>
        <div v-show="!collapsed" class="brand-text">
          <div class="brand-name">OpsLedger</div>
          <div class="brand-sub">IT Ops Console</div>
        </div>
      </div>

      <nav class="nav-list">
        <template v-for="group in navGroups" :key="group.title">
          <div v-show="!collapsed" class="nav-group-title">{{ group.title }}</div>
          <div v-show="collapsed" class="nav-group-divider"></div>
          <el-tooltip
            v-for="item in group.items"
            :key="item.path"
            :content="item.label"
            placement="right"
            :disabled="!collapsed"
          >
            <router-link :to="item.path" class="nav-item" active-class="is-active">
              <span class="nav-icon"><el-icon :size="17"><component :is="item.icon" /></el-icon></span>
              <span v-show="!collapsed" class="nav-label">{{ item.label }}</span>
            </router-link>
          </el-tooltip>
        </template>
      </nav>

      <div class="sidebar-foot">
        <div v-show="!collapsed" class="status-card">
          <div class="status-row">
            <span class="pulse-dot"></span>
            <span>系统运行正常</span>
          </div>
          <div class="status-sub">审计日志 · 合规模式已启用</div>
        </div>
        <button class="collapse-btn" :title="collapsed ? '展开侧栏' : '收起侧栏'" @click="toggleCollapse">
          <el-icon :size="16"><component :is="collapsed ? 'Expand' : 'Fold'" /></el-icon>
        </button>
      </div>
    </aside>

    <!-- Mobile Drawer -->
    <el-drawer v-model="mobileMenuOpen" direction="ltr" size="264px" :with-header="false" class="mobile-drawer">
      <div class="sidebar drawer-sidebar">
        <div class="brand">
          <div class="brand-logo">
            <svg viewBox="0 0 24 24" fill="none" width="18" height="18">
              <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" stroke="#fff" stroke-width="2" stroke-linejoin="round" />
            </svg>
          </div>
          <div class="brand-text">
            <div class="brand-name">OpsLedger</div>
            <div class="brand-sub">IT Ops Console</div>
          </div>
        </div>
        <nav class="nav-list">
          <template v-for="group in navGroups" :key="group.title">
            <div class="nav-group-title">{{ group.title }}</div>
            <router-link
              v-for="item in group.items"
              :key="item.path"
              :to="item.path"
              class="nav-item"
              active-class="is-active"
              @click="mobileMenuOpen = false"
            >
              <span class="nav-icon"><el-icon :size="17"><component :is="item.icon" /></el-icon></span>
              <span class="nav-label">{{ item.label }}</span>
            </router-link>
          </template>
        </nav>
      </div>
    </el-drawer>

    <!-- Main Workspace -->
    <div class="main-area">
      <header class="topbar">
        <div class="topbar-left">
          <button class="icon-btn mobile-only" @click="mobileMenuOpen = true">
            <el-icon :size="18"><Menu /></el-icon>
          </button>
          <div class="crumbs">
            <span class="crumb-root desktop-only">OpsLedger</span>
            <el-icon class="crumb-sep desktop-only" :size="12"><ArrowRight /></el-icon>
            <span class="crumb-current">{{ routeTitle }}</span>
          </div>
        </div>

        <div class="topbar-right">
          <div class="clock desktop-only">
            <el-icon :size="14"><Clock /></el-icon>
            <span class="mono">{{ nowText }}</span>
          </div>
          <el-dropdown trigger="click" @command="handleCommand">
            <span class="user-trigger">
              <span class="avatar">{{ avatarText }}</span>
              <span class="user-meta desktop-only">
                <span class="user-name">{{ user?.displayName || user?.username || '管理员' }}</span>
                <span class="user-role">系统管理员</span>
              </span>
              <el-icon class="desktop-only" :size="12" color="#94a3b8"><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="password" icon="Key">修改登录密码</el-dropdown-item>
                <el-dropdown-item command="logout" icon="SwitchButton" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <main class="content-wrap">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>

    <!-- Mobile Bottom Tabbar -->
    <nav class="mobile-tabbar" aria-label="移动端主导航">
      <router-link
        v-for="tab in mobileTabs"
        :key="tab.path"
        :to="tab.path"
        class="tab-link"
        active-class="is-active"
      >
        <el-icon :size="19"><component :is="tab.icon" /></el-icon>
        <span>{{ tab.label }}</span>
      </router-link>
    </nav>

    <el-dialog v-model="pwdDialogVisible" title="修改管理员密码" width="420px">
      <el-form label-position="top">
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
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { apiRequest, clearAuth, getSavedUser } from '@/utils/api';

const route = useRoute();
const router = useRouter();
const mobileMenuOpen = ref(false);
const user = ref(getSavedUser());
const collapsed = ref(localStorage.getItem('ops_sidebar_collapsed') === '1');

const navGroups = [
  {
    title: '监控',
    items: [
      { path: '/dashboard', label: '运维总览', icon: 'DataAnalysis' },
      { path: '/hosts', label: '主机监控', icon: 'Monitor' }
    ]
  },
  {
    title: '资产与服务',
    items: [
      { path: '/assets', label: '固定资产', icon: 'Box' },
      { path: '/tickets', label: '支持工单', icon: 'Tickets' }
    ]
  },
  {
    title: '安全与知识',
    items: [
      { path: '/security', label: '安全基线与巡检', icon: 'Lock' },
      { path: '/knowledge', label: '应急 SOP', icon: 'Reading' }
    ]
  }
];

const mobileTabs = [
  { path: '/dashboard', label: '总览', icon: 'DataAnalysis' },
  { path: '/hosts', label: '主机', icon: 'Monitor' },
  { path: '/assets', label: '资产', icon: 'Box' },
  { path: '/tickets', label: '工单', icon: 'Tickets' },
  { path: '/security', label: '安全', icon: 'Lock' }
];

watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false;
  }
);

const routeTitle = computed(() => String(route.meta.title || 'OpsLedger'));
const avatarText = computed(() => {
  const n = user.value?.displayName || user.value?.username || 'A';
  return n.slice(0, 1).toUpperCase();
});

function toggleCollapse() {
  collapsed.value = !collapsed.value;
  localStorage.setItem('ops_sidebar_collapsed', collapsed.value ? '1' : '0');
  setTimeout(() => window.dispatchEvent(new Event('resize')), 260);
}

const nowText = ref('');
let clockTimer: number | null = null;
function tick() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  nowText.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function onClockVisibility() {
  if (!document.hidden) tick();
}
onMounted(() => {
  tick();
  clockTimer = window.setInterval(() => {
    if (!document.hidden) tick();
  }, 1000);
  document.addEventListener('visibilitychange', onClockVisibility);
});
onBeforeUnmount(() => {
  if (clockTimer) window.clearInterval(clockTimer);
  document.removeEventListener('visibilitychange', onClockVisibility);
});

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
  background:
    radial-gradient(1200px 600px at 100% -10%, rgba(99, 102, 241, 0.07), transparent 60%),
    radial-gradient(900px 500px at -10% 110%, rgba(6, 182, 212, 0.05), transparent 60%),
    var(--ops-bg);
}

/* ---------- Sidebar ---------- */
.sidebar {
  width: 248px;
  position: sticky;
  top: 0;
  height: 100vh;
  background: rgba(255, 255, 255, 0.82);
  backdrop-filter: blur(16px);
  border-right: 1px solid var(--ops-border);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}
.is-collapsed .sidebar {
  width: 72px;
}

.drawer-sidebar {
  position: static;
  height: 100%;
  width: 100%;
  border-right: none;
}

.brand {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 20px 18px 18px;
  height: 72px;
}
.is-collapsed .brand {
  justify-content: center;
  padding: 20px 0 18px;
}

.brand-logo {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 11px;
  background: var(--ops-gradient);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 16px -4px rgba(99, 102, 241, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.25);
}

.brand-text {
  min-width: 0;
  white-space: nowrap;
}
.brand-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ops-text);
}
.brand-sub {
  font-size: 11.5px;
  color: var(--ops-subtle);
  margin-top: 1px;
  letter-spacing: 0.02em;
}

.nav-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-group-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ops-subtle);
  letter-spacing: 0.06em;
  padding: 16px 10px 6px;
}
.nav-group-divider {
  height: 1px;
  background: var(--ops-border);
  margin: 10px 8px;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 10px;
  border-radius: 10px;
  color: var(--ops-text-2);
  text-decoration: none;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}
.is-collapsed .nav-item {
  justify-content: center;
  padding: 0;
}

.nav-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--ops-muted);
  flex-shrink: 0;
  transition: all 0.15s ease;
}

.nav-item:hover {
  background: #f3f4f8;
  color: var(--ops-text);
}
.nav-item:hover .nav-icon {
  color: var(--ops-text);
}

.nav-item.is-active {
  background: var(--ops-primary-50);
  color: var(--ops-primary);
  font-weight: 600;
  box-shadow: inset 0 0 0 1px rgba(79, 70, 229, 0.14);
}
.nav-item.is-active .nav-icon {
  background: var(--ops-gradient);
  color: #fff;
  box-shadow: 0 4px 10px -3px rgba(99, 102, 241, 0.6);
}
.nav-item.is-active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 10px;
  bottom: 10px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--ops-primary);
}
.is-collapsed .nav-item.is-active::before {
  display: none;
}

.sidebar-foot {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px solid var(--ops-border);
}

.status-card {
  padding: 12px 14px;
  border-radius: 12px;
  background: linear-gradient(135deg, #f5f3ff 0%, #ecfeff 100%);
  border: 1px solid #ebe8ff;
}
.status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ops-text);
}
.status-sub {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--ops-muted);
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ops-green);
  box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.6);
  animation: pulse 2s infinite;
}
@keyframes pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.55);
  }
  70% {
    box-shadow: 0 0 0 7px rgba(16, 185, 129, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
  }
}

.collapse-btn {
  height: 34px;
  border: 1px solid var(--ops-border);
  background: #fff;
  border-radius: 9px;
  color: var(--ops-muted);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.collapse-btn:hover {
  color: var(--ops-primary);
  border-color: var(--ops-primary-100);
  background: var(--ops-primary-50);
}

/* ---------- Main ---------- */
.main-area {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  height: 64px;
  background: rgba(246, 247, 251, 0.75);
  backdrop-filter: saturate(180%) blur(14px);
  border-bottom: 1px solid rgba(226, 229, 236, 0.7);
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.crumbs {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}
.crumb-root {
  color: var(--ops-subtle);
}
.crumb-sep {
  color: #cbd5e1;
}
.crumb-current {
  font-weight: 600;
  color: var(--ops-text);
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.clock {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid var(--ops-border);
  color: var(--ops-muted);
  font-size: 12.5px;
}

.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--ops-border);
  background: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--ops-text-2);
}

.user-trigger {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  padding: 4px 10px 4px 4px;
  border-radius: 999px;
  border: 1px solid transparent;
  transition: all 0.15s ease;
  outline: none;
}
.user-trigger:hover {
  background: #fff;
  border-color: var(--ops-border);
}

.avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--ops-gradient);
  color: #fff;
  font-weight: 700;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 0 2px #fff, 0 0 0 3px var(--ops-primary-100);
}

.user-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}
.user-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ops-text);
}
.user-role {
  font-size: 11.5px;
  color: var(--ops-subtle);
}

.content-wrap {
  padding: 28px 32px 40px;
  flex: 1;
  max-width: 1560px;
  width: 100%;
  margin: 0 auto;
}

.mobile-only {
  display: none;
}

.mobile-tabbar {
  display: none;
}

@media (max-width: 900px) {
  .desktop-only {
    display: none !important;
  }
  .mobile-only {
    display: inline-flex;
  }
  .drawer-sidebar .nav-item {
    min-height: 44px;
  }
  .content-wrap {
    padding: 18px 16px 32px;
  }
  .topbar {
    padding: 0 14px;
    height: 58px;
  }
}

@media (max-width: 768px) {
  .content-wrap {
    padding: 14px 12px calc(76px + env(safe-area-inset-bottom));
  }
  .mobile-tabbar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 30;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: saturate(180%) blur(14px);
    border-top: 1px solid var(--ops-border);
    padding: 6px 6px calc(6px + env(safe-area-inset-bottom));
    box-shadow: 0 -4px 18px rgba(15, 23, 42, 0.06);
  }
  .tab-link {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 46px;
    border-radius: 10px;
    text-decoration: none;
    color: var(--ops-muted);
    font-size: 11px;
    font-weight: 500;
    transition: color 0.15s ease, background 0.15s ease;
  }
  .tab-link.is-active {
    color: var(--ops-primary);
    background: var(--ops-primary-50);
    font-weight: 600;
  }
}
</style>

<style>
.mobile-drawer .el-drawer__body {
  padding: 0;
}
</style>
