import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from '@/utils/api';
import MainLayout from '@/layouts/MainLayout.vue';
import AssetsView from '@/views/AssetsView.vue';
import DashboardView from '@/views/DashboardView.vue';
import HostsView from '@/views/HostsView.vue';
import KnowledgeView from '@/views/KnowledgeView.vue';
import LoginView from '@/views/LoginView.vue';
import MobileAssetView from '@/views/MobileAssetView.vue';
import SecurityView from '@/views/SecurityView.vue';
import TicketsView from '@/views/TicketsView.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: LoginView,
      meta: { public: true, title: '登录' }
    },
    {
      path: '/m/asset/:code',
      name: 'MobileAsset',
      component: MobileAssetView,
      meta: { public: true, title: '扫码资产详情与报修' }
    },
    {
      path: '/',
      component: MainLayout,
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'Dashboard',
          component: DashboardView,
          meta: { title: '运维总览大屏' }
        },
        {
          path: 'hosts',
          name: 'Hosts',
          component: HostsView,
          meta: { title: '主机与节点监控' }
        },
        {
          path: 'assets',
          name: 'Assets',
          component: AssetsView,
          meta: { title: '电子固定资产台账' }
        },
        {
          path: 'tickets',
          name: 'Tickets',
          component: TicketsView,
          meta: { title: 'IT 支持与故障工单' }
        },
        {
          path: 'security',
          name: 'Security',
          component: SecurityView,
          meta: { title: '安全基线与机房巡检' }
        },
        {
          path: 'knowledge',
          name: 'Knowledge',
          component: KnowledgeView,
          meta: { title: '应急处置与排查 SOP' }
        }
      ]
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/dashboard'
    }
  ]
});

router.beforeEach((to) => {
  if (to.meta.public) return true;
  if (!getToken()) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  return true;
});

export default router;
