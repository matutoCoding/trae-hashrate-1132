<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTechnicianStore } from '../stores/technician'
import { useQueueStore } from '../stores/queue'
import { useOrderStore } from '../stores/order'

const route = useRoute()
const router = useRouter()
const techStore = useTechnicianStore()
const queueStore = useQueueStore()
const orderStore = useOrderStore()

const currentTime = ref(new Date())
const collapsed = ref(false)

const menuItems = [
  { path: '/dispatch', title: '排队派钟', icon: '📢' },
  { path: '/technicians', title: '技师管理', icon: '👩' },
  { path: '/orders', title: '钟单管理', icon: '📋' },
  { path: '/schedule', title: '排班管理', icon: '📅' },
  { path: '/reports', title: '报表统计', icon: '📊' },
  { path: '/settings', title: '系统设置', icon: '⚙️' }
]

function formatTime(date: Date): string {
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })
}

function navigate(path: string) {
  router.push(path)
}

async function refreshData() {
  await Promise.all([
    techStore.fetchTechnicians(),
    queueStore.fetchQueueList(),
    orderStore.fetchOrders({ status: 'in_service' })
  ])
}

onMounted(() => {
  techStore.loadAll()
  queueStore.fetchQueueList()
  orderStore.fetchOrders()

  setInterval(() => {
    currentTime.value = new Date()
  }, 1000)

  setInterval(() => {
    refreshData()
  }, 30000)
})
</script>

<template>
  <div class="layout-container">
    <aside class="sidebar" :class="{ collapsed }">
      <div class="logo">
        <span class="logo-icon">💆</span>
        <span v-if="!collapsed" class="logo-text">足浴派钟系统</span>
      </div>
      <nav class="menu">
        <div
          v-for="item in menuItems"
          :key="item.path"
          class="menu-item"
          :class="{ active: route.path === item.path }"
          @click="navigate(item.path)"
        >
          <span class="menu-icon">{{ item.icon }}</span>
          <span v-if="!collapsed" class="menu-text">{{ item.title }}</span>
          <span
            v-if="item.path === '/dispatch' && queueStore.waitingCount > 0 && !collapsed"
            class="badge"
          >
            {{ queueStore.waitingCount }}
          </span>
        </div>
      </nav>
      <div class="sidebar-footer">
        <button class="collapse-btn" @click="collapsed = !collapsed">
          {{ collapsed ? '→' : '←' }}
        </button>
      </div>
    </aside>

    <div class="main-content">
      <header class="topbar">
        <div class="topbar-left">
          <h1 class="page-title">{{ route.meta.title }}</h1>
        </div>
        <div class="topbar-right">
          <div class="stats">
            <div class="stat-item">
              <span class="stat-label">等待</span>
              <span class="stat-value waiting">{{ queueStore.waitingCount }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">服务中</span>
              <span class="stat-value in-service">{{ techStore.inServiceTechnicians.length }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">空闲</span>
              <span class="stat-value available">{{ techStore.availableTechnicians.length }}</span>
            </div>
          </div>
          <div class="datetime">
            <div class="time">{{ formatTime(currentTime) }}</div>
            <div class="date">{{ formatDate(currentTime) }}</div>
          </div>
        </div>
      </header>

      <main class="content">
        <RouterView />
      </main>
    </div>
  </div>
</template>

<style scoped>
.layout-container {
  display: flex;
  width: 100%;
  height: 100%;
  background: #f5f7fa;
}

.sidebar {
  width: 220px;
  background: linear-gradient(180deg, #1a1a2e 0%, #16213e 100%);
  color: #fff;
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease;
  flex-shrink: 0;
}

.sidebar.collapsed {
  width: 60px;
}

.logo {
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.logo-icon {
  font-size: 28px;
}

.logo-text {
  font-size: 18px;
  font-weight: 600;
  white-space: nowrap;
}

.menu {
  flex: 1;
  padding: 10px 0;
  overflow-y: auto;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
}

.menu-item:hover {
  background: rgba(255, 255, 255, 0.1);
}

.menu-item.active {
  background: linear-gradient(90deg, rgba(102, 126, 234, 0.3) 0%, transparent 100%);
  border-left: 3px solid #667eea;
  padding-left: 17px;
}

.menu-icon {
  font-size: 18px;
  width: 24px;
  text-align: center;
  flex-shrink: 0;
}

.menu-text {
  flex: 1;
  white-space: nowrap;
}

.badge {
  background: #ff4d4f;
  color: #fff;
  padding: 2px 6px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
  min-width: 20px;
  text-align: center;
}

.sidebar-footer {
  padding: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.collapse-btn {
  width: 100%;
  padding: 8px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  color: #fff;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.2);
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.topbar {
  background: #fff;
  padding: 16px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
  flex-shrink: 0;
}

.page-title {
  font-size: 20px;
  font-weight: 600;
  color: #333;
  margin: 0;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 30px;
}

.stats {
  display: flex;
  gap: 24px;
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.stat-label {
  font-size: 12px;
  color: #999;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
}

.stat-value.waiting {
  color: #fa8c16;
}

.stat-value.in-service {
  color: #1890ff;
}

.stat-value.available {
  color: #52c41a;
}

.datetime {
  text-align: right;
}

.time {
  font-size: 24px;
  font-weight: 600;
  color: #333;
  font-family: 'Courier New', monospace;
}

.date {
  font-size: 13px;
  color: #999;
}

.content {
  flex: 1;
  overflow: auto;
  padding: 20px;
}
</style>
