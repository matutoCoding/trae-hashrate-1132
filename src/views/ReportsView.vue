<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import Modal from '../components/Modal.vue'
import Toast from '../components/Toast.vue'
import type { DailyReport, TechnicianReport, RevenueTrend } from '../types'
import dayjs from 'dayjs'

const toast = ref<InstanceType<typeof Toast> | null>(null)

const activeTab = ref<'daily' | 'technician' | 'trend'>('daily')
const loading = ref(false)

const dailyReport = ref<DailyReport | null>(null)
const technicianReport = ref<TechnicianReport | null>(null)
const revenueTrend = ref<RevenueTrend | null>(null)

const dailyDate = ref(dayjs().format('YYYY-MM-DD'))
const techStartDate = ref(dayjs().subtract(30, 'day').format('YYYY-MM-DD'))
const techEndDate = ref(dayjs().format('YYYY-MM-DD'))
const trendDays = ref(7)

const maxRevenue = computed(() => {
  if (!revenueTrend.value?.list.length) return 0
  return Math.max(...revenueTrend.value.list.map(d => d.revenue), 100)
})

const getBarHeight = (value: number): string => {
  if (maxRevenue.value === 0) return '0%'
  return `${(value / maxRevenue.value) * 100}%`
}

async function fetchDailyReport() {
  loading.value = true
  try {
    const result = await window.api.report.daily(dailyDate.value)
    if (result.success) {
      dailyReport.value = result.data || null
    }
  } catch (error) {
    console.error('获取日报表失败:', error)
  } finally {
    loading.value = false
  }
}

async function fetchTechnicianReport() {
  loading.value = true
  try {
    const result = await window.api.report.technician(techStartDate.value, techEndDate.value)
    if (result.success) {
      technicianReport.value = result.data || null
    }
  } catch (error) {
    console.error('获取技师报表失败:', error)
  } finally {
    loading.value = false
  }
}

async function fetchRevenueTrend() {
  loading.value = true
  try {
    const result = await window.api.report.revenue(trendDays.value)
    if (result.success) {
      revenueTrend.value = result.data || null
    }
  } catch (error) {
    console.error('获取收入趋势失败:', error)
  } finally {
    loading.value = false
  }
}

function refresh() {
  if (activeTab.value === 'daily') {
    fetchDailyReport()
  } else if (activeTab.value === 'technician') {
    fetchTechnicianReport()
  } else {
    fetchRevenueTrend()
  }
}

function onTabChange(tab: 'daily' | 'technician' | 'trend') {
  activeTab.value = tab
  refresh()
}

function formatMoney(value: number): string {
  return value.toFixed(2)
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${hours}小时${mins}分钟`
}

function formatDateDisplay(date: string): string {
  const d = dayjs(date)
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.format('MM月DD日')} ${weekdays[d.day()]}`
}

function formatShortDate(date: string): string {
  return dayjs(date).format('MM/DD')
}

onMounted(() => {
  fetchDailyReport()
})
</script>

<template>
  <div class="reports-view">
    <Toast ref="toast" />

    <div class="view-header">
      <div class="tabs">
        <div
          class="tab-item"
          :class="{ active: activeTab === 'daily' }"
          @click="onTabChange('daily')"
        >
          📅 每日营业
        </div>
        <div
          class="tab-item"
          :class="{ active: activeTab === 'technician' }"
          @click="onTabChange('technician')"
        >
          👩 技师提成
        </div>
        <div
          class="tab-item"
          :class="{ active: activeTab === 'trend' }"
          @click="onTabChange('trend')"
        >
          📈 收入趋势
        </div>
      </div>
      <button class="btn btn-default" @click="refresh">🔄 刷新</button>
    </div>

    <div v-show="activeTab === 'daily'" class="tab-content">
      <div class="filters-bar card">
        <div class="filter-item">
          <label class="filter-label">查询日期：</label>
          <input v-model="dailyDate" type="date" class="form-input" @change="fetchDailyReport" />
        </div>
        <div class="filter-summary">
          <span v-if="dailyReport" class="summary-date">
            {{ formatDateDisplay(dailyDate) }} 营业数据
          </span>
        </div>
      </div>

      <div v-if="dailyReport" class="report-content">
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-icon">👥</div>
            <div class="stat-info">
              <div class="stat-value">{{ dailyReport.stats.total_customers }}</div>
              <div class="stat-label">服务客人数</div>
            </div>
          </div>
          <div class="stat-card warning">
            <div class="stat-icon">⏭️</div>
            <div class="stat-info">
              <div class="stat-value">{{ dailyReport.stats.skipped_customers }}</div>
              <div class="stat-label">过号数</div>
            </div>
          </div>
          <div class="stat-card danger">
            <div class="stat-icon">❌</div>
            <div class="stat-info">
              <div class="stat-value">{{ dailyReport.stats.expired_customers }}</div>
              <div class="stat-label">作废旧号</div>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon">📋</div>
            <div class="stat-info">
              <div class="stat-value">{{ dailyReport.stats.total_orders }}</div>
              <div class="stat-label">钟单总数</div>
            </div>
          </div>
          <div class="stat-card success">
            <div class="stat-icon">🔗</div>
            <div class="stat-info">
              <div class="stat-value">{{ dailyReport.stats.merged_orders }}</div>
              <div class="stat-label">合并订单</div>
            </div>
          </div>
          <div class="stat-card danger">
            <div class="stat-icon">🗑️</div>
            <div class="stat-info">
              <div class="stat-value">{{ dailyReport.stats.cancelled_orders }}</div>
              <div class="stat-label">取消订单</div>
            </div>
          </div>
          <div class="stat-card primary large">
            <div class="stat-icon">💰</div>
            <div class="stat-info">
              <div class="stat-value">¥{{ formatMoney(dailyReport.stats.total_revenue) }}</div>
              <div class="stat-label">总营业收入</div>
            </div>
          </div>
          <div class="stat-card success large">
            <div class="stat-icon">💵</div>
            <div class="stat-info">
              <div class="stat-value">¥{{ formatMoney(dailyReport.stats.total_commission) }}</div>
              <div class="stat-label">技师提成总额</div>
            </div>
          </div>
          <div class="stat-card info large">
            <div class="stat-icon">🏪</div>
            <div class="stat-info">
              <div class="stat-value">¥{{ formatMoney(dailyReport.stats.total_shop_revenue) }}</div>
              <div class="stat-label">店铺净收入</div>
            </div>
          </div>
        </div>

        <div class="report-section">
          <h3 class="section-title">📊 技师业绩排行</h3>
          <div class="card">
            <table class="table">
              <thead>
                <tr>
                  <th>排名</th>
                  <th>工号</th>
                  <th>姓名</th>
                  <th>等级</th>
                  <th>服务钟数</th>
                  <th>营业收入</th>
                  <th>技师提成</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(tech, index) in dailyReport.technicianStats"
                  :key="tech.id"
                  :class="{ highlight: tech.total_revenue > 0 }"
                >
                  <td>
                    <span class="rank-badge" :class="`rank-${index + 1}`">
                      {{ index + 1 }}
                    </span>
                  </td>
                  <td>{{ tech.code }}</td>
                  <td>{{ tech.name }}</td>
                  <td>{{ tech.level_name }}</td>
                  <td>{{ tech.order_count }}</td>
                  <td class="highlight">¥{{ formatMoney(tech.total_revenue) }}</td>
                  <td class="success">¥{{ formatMoney(tech.total_commission) }}</td>
                </tr>
              </tbody>
            </table>
            <div v-if="dailyReport.technicianStats.length === 0" class="empty-state">
              <div class="empty-state-icon">👩</div>
              <div class="empty-state-text">暂无技师业绩数据</div>
            </div>
          </div>
        </div>

        <div class="report-section">
          <h3 class="section-title">📋 服务项目统计</h3>
          <div class="card">
            <table class="table">
              <thead>
                <tr>
                  <th>服务项目</th>
                  <th>时长</th>
                  <th>单价</th>
                  <th>销售数量</th>
                  <th>营业收入</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="service in dailyReport.serviceStats"
                  :key="service.id"
                  :class="{ highlight: service.order_count > 0 }"
                >
                  <td>{{ service.name }}</td>
                  <td>{{ service.duration }}分钟</td>
                  <td>¥{{ formatMoney(service.price) }}</td>
                  <td>{{ service.order_count }}</td>
                  <td class="highlight">¥{{ formatMoney(service.total_revenue) }}</td>
                </tr>
              </tbody>
            </table>
            <div v-if="dailyReport.serviceStats.length === 0" class="empty-state">
              <div class="empty-state-icon">📋</div>
              <div class="empty-state-text">暂无服务项目数据</div>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="loading" class="loading-state">
        <div class="loading-spinner"></div>
        <div class="loading-text">加载中...</div>
      </div>
    </div>

    <div v-show="activeTab === 'technician'" class="tab-content">
      <div class="filters-bar card">
        <div class="filter-item">
          <label class="filter-label">开始日期：</label>
          <input v-model="techStartDate" type="date" class="form-input" />
        </div>
        <div class="filter-item">
          <label class="filter-label">结束日期：</label>
          <input v-model="techEndDate" type="date" class="form-input" />
        </div>
        <div class="filter-actions">
          <button class="btn btn-primary btn-sm" @click="fetchTechnicianReport">查询</button>
        </div>
      </div>

      <div v-if="technicianReport" class="report-content">
        <div class="summary-card card">
          <h3 class="summary-title">📊 统计汇总（{{ technicianReport.startDate }} 至 {{ technicianReport.endDate }}）</h3>
          <div class="summary-grid">
            <div class="summary-item">
              <div class="summary-value">{{ technicianReport.summary.total_orders }}</div>
              <div class="summary-label">总钟单数</div>
            </div>
            <div class="summary-item">
              <div class="summary-value">¥{{ formatMoney(technicianReport.summary.total_amount) }}</div>
              <div class="summary-label">总金额</div>
            </div>
            <div class="summary-item">
              <div class="summary-value">¥{{ formatMoney(technicianReport.summary.paid_amount) }}</div>
              <div class="summary-label">已结算金额</div>
            </div>
            <div class="summary-item success">
              <div class="summary-value">¥{{ formatMoney(technicianReport.summary.total_commission) }}</div>
              <div class="summary-label">技师提成总额</div>
            </div>
            <div class="summary-item primary">
              <div class="summary-value">¥{{ formatMoney(technicianReport.summary.total_shop_revenue) }}</div>
              <div class="summary-label">店铺净收入</div>
            </div>
          </div>
        </div>

        <div class="card">
          <table class="table">
            <thead>
              <tr>
                <th>排名</th>
                <th>工号</th>
                <th>姓名</th>
                <th>等级</th>
                <th>提成比例</th>
                <th>总钟数</th>
                <th>完成</th>
                <th>取消</th>
                <th>服务时长</th>
                <th>总金额</th>
                <th>已结算</th>
                <th class="highlight-col">提成金额</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(tech, index) in technicianReport.list"
                :key="tech.id"
                :class="{ highlight: tech.total_commission > 0 }"
              >
                <td>
                  <span class="rank-badge" :class="`rank-${index + 1}`">
                    {{ index + 1 }}
                  </span>
                </td>
                <td>{{ tech.code }}</td>
                <td>{{ tech.name }}</td>
                <td>{{ tech.level_name }}</td>
                <td>{{ (tech.commission_rate * 100).toFixed(0) }}%</td>
                <td>{{ tech.total_orders }}</td>
                <td class="success">{{ tech.completed_orders }}</td>
                <td class="danger">{{ tech.cancelled_orders }}</td>
                <td>{{ formatDuration(tech.total_service_minutes) }}</td>
                <td>¥{{ formatMoney(tech.total_amount) }}</td>
                <td>¥{{ formatMoney(tech.paid_amount) }}</td>
                <td class="highlight-col success">
                  <strong>¥{{ formatMoney(tech.total_commission) }}</strong>
                </td>
              </tr>
            </tbody>
          </table>
          <div v-if="technicianReport.list.length === 0" class="empty-state">
            <div class="empty-state-icon">📊</div>
            <div class="empty-state-text">暂无技师提成数据</div>
          </div>
        </div>
      </div>

      <div v-else-if="loading" class="loading-state">
        <div class="loading-spinner"></div>
        <div class="loading-text">加载中...</div>
      </div>
    </div>

    <div v-show="activeTab === 'trend'" class="tab-content">
      <div class="filters-bar card">
        <div class="filter-item">
          <label class="filter-label">统计天数：</label>
          <select v-model="trendDays" class="form-select" @change="fetchRevenueTrend">
            <option :value="7">最近7天</option>
            <option :value="14">最近14天</option>
            <option :value="30">最近30天</option>
          </select>
        </div>
        <div class="filter-summary">
          <span v-if="revenueTrend" class="summary-date">
            最近 {{ revenueTrend.days }} 天收入趋势
          </span>
        </div>
      </div>

      <div v-if="revenueTrend" class="report-content">
        <div class="card trend-chart-container">
          <div class="chart-header">
            <h3 class="section-title">📈 营业收入趋势图</h3>
          </div>
          <div class="chart-wrapper">
            <div class="chart-y-axis">
              <div
                v-for="i in 5"
                :key="i"
                class="y-label"
              >
                ¥{{ formatMoney((maxRevenue * (5 - i + 1)) / 5) }}
              </div>
            </div>
            <div class="chart-bars">
              <div
                v-for="day in revenueTrend.list"
                :key="day.date"
                class="bar-column"
              >
                <div class="bar-tooltip">
                  <div>日期：{{ day.date }}</div>
                  <div>收入：¥{{ formatMoney(day.revenue) }}</div>
                  <div>提成：¥{{ formatMoney(day.commission) }}</div>
                  <div>店铺：¥{{ formatMoney(day.shop_revenue) }}</div>
                  <div>订单：{{ day.order_count }}单</div>
                </div>
                <div class="bar-group">
                  <div class="bar shop-bar" :style="{ height: getBarHeight(day.shop_revenue) }">
                    <span v-if="day.shop_revenue > 0" class="bar-value">¥{{ formatMoney(day.shop_revenue) }}</span>
                  </div>
                  <div class="bar commission-bar" :style="{ height: getBarHeight(day.commission) }">
                    <span v-if="day.commission > 0" class="bar-value">¥{{ formatMoney(day.commission) }}</span>
                  </div>
                </div>
                <div class="bar-label">{{ formatShortDate(day.date) }}</div>
                <div class="bar-order-count">{{ day.order_count }}单</div>
              </div>
            </div>
          </div>
          <div class="chart-legend">
            <div class="legend-item">
              <span class="legend-color" style="background: #667eea"></span>
              <span>店铺收入</span>
            </div>
            <div class="legend-item">
              <span class="legend-color" style="background: #52c41a"></span>
              <span>技师提成</span>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">📋 每日明细</h3>
          <table class="table">
            <thead>
              <tr>
                <th>日期</th>
                <th>订单数</th>
                <th>总营业收入</th>
                <th>技师提成</th>
                <th>店铺收入</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="day in [...revenueTrend.list].reverse()"
                :key="day.date"
                :class="{ highlight: day.revenue > 0 }"
              >
                <td>{{ formatDateDisplay(day.date) }}</td>
                <td>{{ day.order_count }}</td>
                <td class="highlight">¥{{ formatMoney(day.revenue) }}</td>
                <td class="success">¥{{ formatMoney(day.commission) }}</td>
                <td class="primary">¥{{ formatMoney(day.shop_revenue) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-else-if="loading" class="loading-state">
        <div class="loading-spinner"></div>
        <div class="loading-text">加载中...</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.reports-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
}

.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.tabs {
  display: flex;
  gap: 4px;
  background: #fff;
  padding: 8px;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.tab-item {
  padding: 10px 20px;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
  color: #666;
  transition: all 0.2s ease;
}

.tab-item:hover {
  background: #f0f0ff;
  color: #667eea;
}

.tab-item.active {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
}

.tab-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 0;
  overflow: auto;
}

.filters-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
}

.filter-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-label {
  color: #666;
  font-size: 13px;
  white-space: nowrap;
}

.filter-item .form-input,
.filter-item .form-select {
  width: 180px;
}

.filter-actions {
  margin-left: auto;
}

.filter-summary {
  margin-left: auto;
}

.summary-date {
  color: #667eea;
  font-weight: 500;
  font-size: 14px;
}

.report-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 12px;
}

.stat-card {
  background: #fff;
  border-radius: 8px;
  padding: 16px;
  display: flex;
  align-items: center;
  gap: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  border-left: 4px solid #667eea;
}

.stat-card.primary {
  border-left-color: #667eea;
}

.stat-card.success {
  border-left-color: #52c41a;
}

.stat-card.warning {
  border-left-color: #faad14;
}

.stat-card.danger {
  border-left-color: #ff4d4f;
}

.stat-card.info {
  border-left-color: #1890ff;
}

.stat-card.large {
  grid-column: span 2;
}

.stat-icon {
  font-size: 32px;
  flex-shrink: 0;
}

.stat-info {
  flex: 1;
  min-width: 0;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  color: #333;
}

.stat-label {
  font-size: 13px;
  color: #999;
  margin-top: 4px;
}

.report-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  margin: 0;
}

.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: #d9d9d9;
}

.rank-badge.rank-1 {
  background: linear-gradient(135deg, #ffd700 0%, #ffb800 100%);
}

.rank-badge.rank-2 {
  background: linear-gradient(135deg, #c0c0c0 0%, #a8a8a8 100%);
}

.rank-badge.rank-3 {
  background: linear-gradient(135deg, #cd7f32 0%, #b87333 100%);
}

.highlight {
  background: #fafafa;
}

.highlight-col {
  background: #f0f0ff;
}

td.highlight {
  color: #fa8c16;
  font-weight: 500;
}

td.success {
  color: #52c41a;
}

td.danger {
  color: #ff4d4f;
}

td.primary {
  color: #667eea;
}

.summary-card {
  padding: 20px;
}

.summary-title {
  font-size: 16px;
  font-weight: 600;
  color: #333;
  margin: 0 0 16px 0;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 16px;
}

.summary-item {
  text-align: center;
  padding: 16px;
  background: #fafafa;
  border-radius: 8px;
}

.summary-item.success .summary-value {
  color: #52c41a;
}

.summary-item.primary .summary-value {
  color: #667eea;
}

.summary-value {
  font-size: 28px;
  font-weight: 700;
  color: #333;
}

.summary-label {
  font-size: 13px;
  color: #999;
  margin-top: 8px;
}

.trend-chart-container {
  padding: 20px;
}

.chart-header {
  margin-bottom: 20px;
}

.chart-wrapper {
  display: flex;
  gap: 12px;
  height: 300px;
  margin-bottom: 16px;
}

.chart-y-axis {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 10px 0;
  width: 80px;
  flex-shrink: 0;
}

.y-label {
  font-size: 11px;
  color: #999;
  text-align: right;
}

.chart-bars {
  flex: 1;
  display: flex;
  align-items: flex-end;
  gap: 8px;
  border-left: 1px solid #f0f0f0;
  border-bottom: 1px solid #f0f0f0;
  padding: 0 8px 10px 8px;
  position: relative;
}

.bar-column {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 0;
  position: relative;
}

.bar-column:hover .bar-tooltip {
  opacity: 1;
  visibility: visible;
}

.bar-tooltip {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  background: #333;
  color: #fff;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 12px;
  white-space: nowrap;
  z-index: 10;
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  margin-bottom: 8px;
}

.bar-tooltip::after {
  content: '';
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  border: 6px solid transparent;
  border-top-color: #333;
}

.bar-group {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 100%;
  width: 100%;
  justify-content: center;
}

.bar {
  width: 20px;
  border-radius: 4px 4px 0 0;
  position: relative;
  transition: all 0.2s ease;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-height: 4px;
}

.bar:hover {
  opacity: 0.8;
}

.bar.shop-bar {
  background: linear-gradient(180deg, #667eea 0%, #764ba2 100%);
}

.bar.commission-bar {
  background: linear-gradient(180deg, #52c41a 0%, #389e0d 100%);
}

.bar-value {
  position: absolute;
  top: -18px;
  font-size: 10px;
  color: #666;
  white-space: nowrap;
}

.bar-label {
  font-size: 12px;
  color: #666;
}

.bar-order-count {
  font-size: 11px;
  color: #999;
}

.chart-legend {
  display: flex;
  justify-content: center;
  gap: 24px;
  padding-top: 16px;
  border-top: 1px solid #f0f0f0;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #666;
}

.legend-color {
  width: 16px;
  height: 16px;
  border-radius: 3px;
}

.loading-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.loading-spinner {
  width: 40px;
  height: 40px;
  border: 3px solid #f0f0f0;
  border-top-color: #667eea;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-text {
  color: #999;
  font-size: 14px;
}
</style>
