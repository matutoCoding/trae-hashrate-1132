import { createRouter, createWebHashHistory, RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Main',
    component: () => import('../layouts/MainLayout.vue'),
    redirect: '/dispatch',
    children: [
      {
        path: 'dispatch',
        name: 'Dispatch',
        component: () => import('../views/DispatchView.vue'),
        meta: { title: '排队派钟', icon: '📢' }
      },
      {
        path: 'technicians',
        name: 'Technicians',
        component: () => import('../views/TechniciansView.vue'),
        meta: { title: '技师管理', icon: '👩' }
      },
      {
        path: 'orders',
        name: 'Orders',
        component: () => import('../views/OrdersView.vue'),
        meta: { title: '钟单管理', icon: '📋' }
      },
      {
        path: 'schedule',
        name: 'Schedule',
        component: () => import('../views/ScheduleView.vue'),
        meta: { title: '排班管理', icon: '📅' }
      },
      {
        path: 'reports',
        name: 'Reports',
        component: () => import('../views/ReportsView.vue'),
        meta: { title: '报表统计', icon: '📊' }
      },
      {
        path: 'settings',
        name: 'Settings',
        component: () => import('../views/SettingsView.vue'),
        meta: { title: '系统设置', icon: '⚙️' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.beforeEach((to, _from, next) => {
  document.title = to.meta.title ? `${to.meta.title} - 足浴派钟系统` : '足浴派钟系统'
  next()
})

export default router
