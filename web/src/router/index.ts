import { createRouter, createWebHistory } from 'vue-router';
import { getToken } from '@/utils/api';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true, title: '登录' }
    },
    {
      path: '/m/asset/:code',
      name: 'MobileAsset',
      component: () => import('@/views/MobileAssetView.vue'),
      meta: { public: true, title: '扫码资产详情与报修' }
    },
    {
      path: '/',
      component: () => import('@/layouts/MainLayout.vue'),
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'Dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: '运维总览大屏' }
        },
        {
          path: 'hosts',
          name: 'Hosts',
          component: () => import('@/views/HostsView.vue'),
          meta: { title: '主机与节点监控' }
        },
        {
          path: 'assets',
          name: 'Assets',
          component: () => import('@/views/AssetsView.vue'),
          meta: { title: '电子固定资产台账' }
        },
        {
          path: 'tickets',
          name: 'Tickets',
          component: () => import('@/views/TicketsView.vue'),
          meta: { title: 'IT 支持与故障工单' }
        },
        {
          path: 'security',
          name: 'Security',
          component: () => import('@/views/SecurityView.vue'),
          meta: { title: '安全基线与机房巡检' }
        },
        {
          path: 'knowledge',
          name: 'Knowledge',
          component: () => import('@/views/KnowledgeView.vue'),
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
