<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useOrderStore } from '../stores/order'
import { useTechnicianStore } from '../stores/technician'
import Modal from '../components/Modal.vue'
import Toast from '../components/Toast.vue'
import type { ServiceOrder } from '../types'
import dayjs from 'dayjs'

const orderStore = useOrderStore()
const techStore = useTechnicianStore()
const toast = ref<InstanceType<typeof Toast> | null>(null)

const activeTab = ref<'in_service' | 'completed' | 'paid'>('in_service')
const showCreateModal = ref(false)
const showDetailModal = ref(false)
const showPayModal = ref(false)
const showExtendModal = ref(false)
const showCancelModal = ref(false)

const filters = ref({
  technician_id: null as number | null,
  start_date: '',
  end_date: ''
})

const createForm = ref({
  customer_name: '',
  customer_phone: '',
  technician_id: null as number | null,
  service_item_id: null as number | null
})

const selectedOrder = ref<ServiceOrder | null>(null)
const payForm = ref({
  amount: 0,
  payment_method: 'cash'
})

const extendServiceId = ref<number | null>(null)
const cancelReason = ref('')

const paymentMethods = [
  { value: 'cash', label: '现金' },
  { value: 'wechat', label: '微信支付' },
  { value: 'alipay', label: '支付宝' },
  { value: 'card', label: '刷卡' },
  { value: 'other', label: '其他' }
]

const filteredOrders = computed(() => {
  let orders = activeTab.value === 'in_service'
    ? orderStore.inServiceOrders
    : activeTab.value === 'completed'
    ? orderStore.completedOrders
    : orderStore.paidOrders

  if (filters.value.technician_id) {
    orders = orders.filter(o => o.technician_id === filters.value.technician_id)
  }
  if (filters.value.start_date) {
    orders = orders.filter(o => dayjs(o.start_time).isAfter(dayjs(filters.value.start_date).subtract(1, 'day')))
  }
  if (filters.value.end_date) {
    orders = orders.filter(o => dayjs(o.start_time).isBefore(dayjs(filters.value.end_date).add(1, 'day')))
  }

  return orders
})

function getStatusText(status: string): string {
  const map: Record<string, string> = {
    in_service: '服务中',
    completed: '已完成',
    cancelled: '已取消',
    paid: '已结算'
  }
  return map[status] || status
}

function openCreateOrder() {
  createForm.value = {
    customer_name: '',
    customer_phone: '',
    technician_id: null,
    service_item_id: null
  }
  showCreateModal.value = true
}

async function handleCreateOrder() {
  if (!createForm.value.technician_id || !createForm.value.service_item_id) {
    toast.value?.warning('请选择技师和服务项目')
    return
  }

  const result = await orderStore.createOrder(createForm.value)
  if (result.success) {
    showCreateModal.value = false
    toast.value?.success('钟单创建成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openDetail(order: ServiceOrder) {
  selectedOrder.value = order
  showDetailModal.value = true
}

function openPay(order: ServiceOrder) {
  selectedOrder.value = order
  payForm.value = {
    amount: order.price,
    payment_method: 'cash'
  }
  showPayModal.value = true
}

async function handlePay() {
  if (!selectedOrder.value) return

  const result = await orderStore.payOrder({
    order_id: selectedOrder.value.id,
    payment_method: payForm.value.payment_method,
    amount: payForm.value.amount
  })

  if (result.success) {
    showPayModal.value = false
    toast.value?.success('结算成功')
    if (result.data) {
      toast.value?.info(`技师提成：¥${result.data.commission.toFixed(2)}，店铺收入：¥${result.data.shopRevenue.toFixed(2)}`)
    }
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openExtend(order: ServiceOrder) {
  selectedOrder.value = order
  extendServiceId.value = null
  showExtendModal.value = true
}

async function handleExtend() {
  if (!selectedOrder.value || !extendServiceId.value) {
    toast.value?.warning('请选择续钟项目')
    return
  }

  const result = await orderStore.extendOrder(selectedOrder.value.id, extendServiceId.value)
  if (result.success) {
    showExtendModal.value = false
    toast.value?.success(result.data?.message || '续钟成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openComplete(order: ServiceOrder) {
  selectedOrder.value = order
}

async function handleComplete() {
  if (!selectedOrder.value) return

  const confirmed = await window.api.app.confirm('完成服务', '确定要结束该服务吗？')
  if (!confirmed) return

  const result = await orderStore.completeOrder(selectedOrder.value.id)
  if (result.success) {
    toast.value?.success('服务已完成')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openCancel(order: ServiceOrder) {
  selectedOrder.value = order
  cancelReason.value = ''
  showCancelModal.value = true
}

async function handleCancel() {
  if (!selectedOrder.value) return

  if (!cancelReason.value.trim()) {
    toast.value?.warning('请输入取消原因')
    return
  }

  const result = await orderStore.cancelOrder(selectedOrder.value.id, cancelReason.value)
  if (result.success) {
    showCancelModal.value = false
    toast.value?.success(result.data?.message || '已取消服务')
    if (result.data?.splitOrder) {
      toast.value?.info('剩余时段已拆分为新订单')
    }
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function applyFilters() {
  await orderStore.fetchOrders()
}

async function resetFilters() {
  filters.value = {
    technician_id: null,
    start_date: '',
    end_date: ''
  }
  await orderStore.fetchOrders()
}

onMounted(() => {
  techStore.loadAll()
  orderStore.fetchOrders()
})
</script>

<template>
  <div class="orders-view">
    <Toast ref="toast" />

    <div class="view-header">
      <div class="tabs">
        <div
          class="tab-item"
          :class="{ active: activeTab === 'in_service' }"
          @click="activeTab = 'in_service'"
        >
          ⏰ 服务中
          <span class="tab-count">{{ orderStore.inServiceOrders.length }}</span>
        </div>
        <div
          class="tab-item"
          :class="{ active: activeTab === 'completed' }"
          @click="activeTab = 'completed'"
        >
          ✅ 待结算
          <span class="tab-count">{{ orderStore.completedOrders.length }}</span>
        </div>
        <div
          class="tab-item"
          :class="{ active: activeTab === 'paid' }"
          @click="activeTab = 'paid'"
        >
          💰 已结算
          <span class="tab-count">{{ orderStore.paidOrders.length }}</span>
        </div>
      </div>
      <div class="header-actions">
        <button class="btn btn-primary" @click="openCreateOrder">
          ➕ 开单
        </button>
        <button class="btn btn-default" @click="orderStore.fetchOrders()">
          🔄 刷新
        </button>
      </div>
    </div>

    <div class="filters-bar card">
      <div class="filter-item">
        <label class="filter-label">技师：</label>
        <select v-model="filters.technician_id" class="form-select">
          <option :value="null">全部</option>
          <option v-for="tech in techStore.technicians" :key="tech.id" :value="tech.id">
            {{ tech.name }} ({{ tech.code }})
          </option>
        </select>
      </div>
      <div class="filter-item">
        <label class="filter-label">开始日期：</label>
        <input v-model="filters.start_date" type="date" class="form-input" />
      </div>
      <div class="filter-item">
        <label class="filter-label">结束日期：</label>
        <input v-model="filters.end_date" type="date" class="form-input" />
      </div>
      <div class="filter-actions">
        <button class="btn btn-primary btn-sm" @click="applyFilters">查询</button>
        <button class="btn btn-default btn-sm" @click="resetFilters">重置</button>
      </div>
    </div>

    <div class="orders-list card">
      <div v-if="filteredOrders.length > 0" class="orders-grid">
        <div
          v-for="order in filteredOrders"
          :key="order.id"
          class="order-card"
          :class="`status-${order.status}`"
        >
          <div class="order-header">
            <span class="order-no">{{ order.order_no }}</span>
            <div class="order-tags">
              <span v-if="order.is_merged" class="tag merged">已合并</span>
              <span class="status-badge" :class="`status-${order.status}`">
                {{ getStatusText(order.status) }}
              </span>
            </div>
          </div>
          <div class="order-body">
            <div class="order-info">
              <div class="info-row">
                <span class="label">客人：</span>
                <span class="value">{{ order.customer_name || '贵宾' }}</span>
              </div>
              <div class="info-row">
                <span class="label">技师：</span>
                <span class="value highlight">{{ order.technician_name }}</span>
              </div>
              <div class="info-row">
                <span class="label">项目：</span>
                <span class="value">{{ order.service_name }}</span>
              </div>
              <div class="info-row">
                <span class="label">时间：</span>
                <span class="value">
                  {{ dayjs(order.start_time).format('HH:mm') }} - {{ dayjs(order.end_time).format('HH:mm') }}
                </span>
              </div>
              <div v-if="order.actual_duration" class="info-row">
                <span class="label">实际时长：</span>
                <span class="value">{{ order.actual_duration }}分钟</span>
              </div>
              <div v-if="order.cancel_reason" class="info-row">
                <span class="label">取消原因：</span>
                <span class="value cancel">{{ order.cancel_reason }}</span>
              </div>
            </div>
            <div class="order-price">
              <div class="price-label">消费金额</div>
              <div class="price-value">¥{{ order.price.toFixed(2) }}</div>
              <div v-if="order.commission_amount" class="commission-info">
                提成：¥{{ order.commission_amount.toFixed(2) }}
              </div>
            </div>
          </div>
          <div class="order-actions">
            <button class="btn btn-default btn-sm" @click="openDetail(order)">
              详情
            </button>
            <template v-if="order.status === 'in_service'">
              <button class="btn btn-success btn-sm" @click="openExtend(order)">
                续钟
              </button>
              <button class="btn btn-warning btn-sm" @click="openComplete(order)">
                完成
              </button>
              <button class="btn btn-danger btn-sm" @click="openCancel(order)">
                取消
              </button>
            </template>
            <template v-else-if="order.status === 'completed' || order.status === 'cancelled'">
              <button class="btn btn-primary btn-sm" @click="openPay(order)">
                结算
              </button>
            </template>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-text">暂无钟单数据</div>
      </div>
    </div>

    <Modal
      v-model:visible="showCreateModal"
      title="开单"
      width="450px"
      @confirm="handleCreateOrder"
    >
      <div class="form-container">
        <div class="form-group">
          <label class="form-label">客人姓名</label>
          <input v-model="createForm.customer_name" type="text" class="form-input" placeholder="请输入客人姓名（选填）" />
        </div>
        <div class="form-group">
          <label class="form-label">联系电话</label>
          <input v-model="createForm.customer_phone" type="tel" class="form-input" placeholder="请输入联系电话（选填）" />
        </div>
        <div class="form-group">
          <label class="form-label">技师 <span class="required">*</span></label>
          <select v-model="createForm.technician_id" class="form-select">
            <option :value="null">请选择技师</option>
            <option
              v-for="tech in techStore.availableTechnicians"
              :key="tech.id"
              :value="tech.id"
            >
              {{ tech.name }} ({{ tech.code }}) · {{ tech.level_name }}
            </option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">服务项目 <span class="required">*</span></label>
          <select v-model="createForm.service_item_id" class="form-select">
            <option :value="null">请选择服务项目</option>
            <option
              v-for="service in techStore.services"
              :key="service.id"
              :value="service.id"
            >
              {{ service.name }} · {{ service.duration }}分钟 · ¥{{ service.price }}
            </option>
          </select>
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showDetailModal"
      title="钟单详情"
      width="500px"
      :footer="false"
    >
      <div v-if="selectedOrder" class="detail-content">
        <div class="detail-header">
          <span class="detail-order-no">{{ selectedOrder.order_no }}</span>
          <span class="status-badge" :class="`status-${selectedOrder.status}`">
            {{ getStatusText(selectedOrder.status) }}
          </span>
        </div>
        <div class="detail-body">
          <div class="detail-row">
            <span class="label">客人：</span>
            <span class="value">{{ selectedOrder.customer_name || '贵宾' }}</span>
          </div>
          <div class="detail-row">
            <span class="label">技师：</span>
            <span class="value">{{ selectedOrder.technician_name }} ({{ selectedOrder.technician_code }})</span>
          </div>
          <div class="detail-row">
            <span class="label">等级：</span>
            <span class="value">{{ selectedOrder.level_name }}</span>
          </div>
          <div class="detail-row">
            <span class="label">服务项目：</span>
            <span class="value">{{ selectedOrder.service_name }}</span>
          </div>
          <div class="detail-row">
            <span class="label">开始时间：</span>
            <span class="value">{{ dayjs(selectedOrder.start_time).format('YYYY-MM-DD HH:mm:ss') }}</span>
          </div>
          <div class="detail-row">
            <span class="label">结束时间：</span>
            <span class="value">{{ dayjs(selectedOrder.end_time).format('YYYY-MM-DD HH:mm:ss') }}</span>
          </div>
          <div v-if="selectedOrder.actual_duration" class="detail-row">
            <span class="label">实际时长：</span>
            <span class="value">{{ selectedOrder.actual_duration }}分钟</span>
          </div>
          <div class="detail-row highlight">
            <span class="label">消费金额：</span>
            <span class="value price">¥{{ selectedOrder.price.toFixed(2) }}</span>
          </div>
          <div v-if="selectedOrder.commission_rate" class="detail-row">
            <span class="label">提成比例：</span>
            <span class="value">{{ (selectedOrder.commission_rate * 100).toFixed(0) }}%</span>
          </div>
          <div v-if="selectedOrder.commission_amount" class="detail-row">
            <span class="label">技师提成：</span>
            <span class="value commission">¥{{ selectedOrder.commission_amount.toFixed(2) }}</span>
          </div>
          <div v-if="selectedOrder.shop_revenue" class="detail-row">
            <span class="label">店铺收入：</span>
            <span class="value shop">¥{{ selectedOrder.shop_revenue.toFixed(2) }}</span>
          </div>
          <div v-if="selectedOrder.is_merged" class="detail-row">
            <span class="label">合并订单：</span>
            <span class="value merged-tag">已合并多个时段</span>
          </div>
          <div v-if="selectedOrder.cancel_reason" class="detail-row">
            <span class="label">取消原因：</span>
            <span class="value cancel">{{ selectedOrder.cancel_reason }}</span>
          </div>
          <div class="detail-row">
            <span class="label">创建时间：</span>
            <span class="value">{{ dayjs(selectedOrder.created_at).format('YYYY-MM-DD HH:mm:ss') }}</span>
          </div>
        </div>
        <div class="detail-footer">
          <button class="btn btn-default" @click="showDetailModal = false">关闭</button>
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showPayModal"
      title="结算"
      width="400px"
      @confirm="handlePay"
    >
      <div v-if="selectedOrder" class="pay-content">
        <div class="pay-info">
          <div class="pay-row">
            <span class="label">钟单号：</span>
            <span class="value">{{ selectedOrder.order_no }}</span>
          </div>
          <div class="pay-row">
            <span class="label">客人：</span>
            <span class="value">{{ selectedOrder.customer_name || '贵宾' }}</span>
          </div>
          <div class="pay-row">
            <span class="label">技师：</span>
            <span class="value">{{ selectedOrder.technician_name }}</span>
          </div>
          <div class="pay-row highlight">
            <span class="label">应付金额：</span>
            <span class="value price">¥{{ selectedOrder.price.toFixed(2) }}</span>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">实付金额</label>
          <input v-model.number="payForm.amount" type="number" class="form-input" min="0" step="0.01" />
        </div>
        <div class="form-group">
          <label class="form-label">支付方式</label>
          <select v-model="payForm.payment_method" class="form-select">
            <option v-for="method in paymentMethods" :key="method.value" :value="method.value">
              {{ method.label }}
            </option>
          </select>
        </div>
        <div v-if="selectedOrder.commission_rate" class="commission-preview">
          <div class="preview-item">
            <span>技师提成（{{ (selectedOrder.commission_rate * 100).toFixed(0) }}%）：</span>
            <span class="commission">¥{{ (payForm.amount * selectedOrder.commission_rate).toFixed(2) }}</span>
          </div>
          <div class="preview-item">
            <span>店铺收入：</span>
            <span class="shop">¥{{ (payForm.amount * (1 - selectedOrder.commission_rate)).toFixed(2) }}</span>
          </div>
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showExtendModal"
      title="续钟"
      width="400px"
      @confirm="handleExtend"
    >
      <div v-if="selectedOrder" class="extend-content">
        <div class="extend-info">
          <div class="extend-row">
            <span class="label">当前技师：</span>
            <span class="value">{{ selectedOrder.technician_name }}</span>
          </div>
          <div class="extend-row">
            <span class="label">当前结束时间：</span>
            <span class="value">{{ dayjs(selectedOrder.end_time).format('HH:mm') }}</span>
          </div>
          <div class="extend-row">
            <span class="label">当前金额：</span>
            <span class="value price">¥{{ selectedOrder.price.toFixed(2) }}</span>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">选择续钟项目 <span class="required">*</span></label>
          <select v-model="extendServiceId" class="form-select">
            <option :value="null">请选择服务项目</option>
            <option
              v-for="service in techStore.services"
              :key="service.id"
              :value="service.id"
            >
              {{ service.name }} · {{ service.duration }}分钟 · ¥{{ service.price }}
            </option>
          </select>
        </div>
        <div class="extend-notice">
          ⚠️ 续钟后将合并为连续时段，结束时间将顺延
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showCancelModal"
      title="取消服务"
      width="400px"
      @confirm="handleCancel"
    >
      <div v-if="selectedOrder" class="cancel-content">
        <div class="cancel-warning">
          ⚠️ 取消后已服务部分将按实际时长计费
        </div>
        <div v-if="selectedOrder.is_merged" class="split-notice">
          📋 该订单为合并订单，取消后剩余时段将拆分为新订单
        </div>
        <div class="form-group">
          <label class="form-label">取消原因 <span class="required">*</span></label>
          <textarea
            v-model="cancelReason"
            class="form-input"
            rows="3"
            placeholder="请输入取消原因"
          ></textarea>
        </div>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.orders-view {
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
  display: flex;
  align-items: center;
  gap: 8px;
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

.tab-count {
  background: rgba(255, 255, 255, 0.3);
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 12px;
}

.header-actions {
  display: flex;
  gap: 10px;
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
  width: 150px;
}

.filter-actions {
  margin-left: auto;
  display: flex;
  gap: 8px;
}

.orders-list {
  flex: 1;
  overflow: auto;
}

.orders-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}

.order-card {
  background: #fff;
  border-radius: 12px;
  border: 2px solid #f0f0f0;
  overflow: hidden;
  transition: all 0.2s ease;
}

.order-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.order-card.status-in_service {
  border-color: #91d5ff;
}

.order-card.status-completed {
  border-color: #b7eb8f;
}

.order-card.status-cancelled {
  border-color: #ffa39e;
}

.order-card.status-paid {
  border-color: #d3adf7;
}

.order-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  background: #fafafa;
  border-bottom: 1px solid #f0f0f0;
}

.order-no {
  font-family: 'Courier New', monospace;
  font-weight: 600;
  color: #667eea;
}

.order-tags {
  display: flex;
  gap: 6px;
  align-items: center;
}

.tag {
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 500;
}

.tag.merged {
  background: #f9f0ff;
  color: #722ed1;
}

.order-body {
  display: flex;
  gap: 16px;
  padding: 16px;
}

.order-info {
  flex: 1;
  min-width: 0;
}

.info-row {
  margin-bottom: 6px;
  font-size: 13px;
  display: flex;
  gap: 4px;
}

.info-row .label {
  color: #999;
  flex-shrink: 0;
}

.info-row .value {
  color: #333;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.info-row .value.highlight {
  color: #667eea;
  font-weight: 500;
}

.info-row .value.cancel {
  color: #ff4d4f;
}

.order-price {
  text-align: right;
  flex-shrink: 0;
}

.price-label {
  font-size: 12px;
  color: #999;
  margin-bottom: 4px;
}

.price-value {
  font-size: 24px;
  font-weight: 700;
  color: #fa8c16;
}

.commission-info {
  font-size: 11px;
  color: #52c41a;
  margin-top: 4px;
}

.order-actions {
  display: flex;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid #f0f0f0;
  background: #fafafa;
}

.order-actions .btn {
  flex: 1;
}

.detail-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 12px;
  border-bottom: 1px solid #f0f0f0;
}

.detail-order-no {
  font-size: 18px;
  font-weight: 600;
  color: #667eea;
  font-family: 'Courier New', monospace;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
}

.detail-row .label {
  color: #999;
}

.detail-row .value {
  color: #333;
  font-weight: 500;
}

.detail-row.highlight {
  padding: 12px 0;
  border-top: 1px solid #f0f0f0;
  border-bottom: 1px solid #f0f0f0;
  margin: 4px 0;
}

.detail-row .value.price {
  color: #fa8c16;
  font-size: 20px;
  font-weight: 700;
}

.detail-row .value.commission {
  color: #52c41a;
  font-weight: 600;
}

.detail-row .value.shop {
  color: #1890ff;
  font-weight: 600;
}

.detail-row .value.merged-tag {
  background: #f9f0ff;
  color: #722ed1;
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 12px;
}

.detail-row .value.cancel {
  color: #ff4d4f;
}

.detail-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 12px;
  border-top: 1px solid #f0f0f0;
}

.pay-content,
.extend-content,
.cancel-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pay-info,
.extend-info {
  background: #f6ffed;
  padding: 12px;
  border-radius: 6px;
}

.pay-row,
.extend-row {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
}

.pay-row .label,
.extend-row .label {
  color: #666;
}

.pay-row .value,
.extend-row .value {
  font-weight: 500;
  color: #333;
}

.pay-row.highlight {
  padding-top: 8px;
  margin-top: 4px;
  border-top: 1px dashed #b7eb8f;
}

.pay-row .value.price,
.extend-row .value.price {
  color: #fa8c16;
  font-size: 18px;
  font-weight: 700;
}

.commission-preview {
  background: #e6f7ff;
  padding: 12px;
  border-radius: 6px;
}

.preview-item {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
}

.preview-item .commission {
  color: #52c41a;
  font-weight: 600;
}

.preview-item .shop {
  color: #1890ff;
  font-weight: 600;
}

.extend-notice,
.cancel-warning,
.split-notice {
  background: #fff7e6;
  color: #d46b08;
  padding: 12px;
  border-radius: 6px;
  font-size: 13px;
}

.split-notice {
  background: #e6f7ff;
  color: #1890ff;
}

.required {
  color: #ff4d4f;
}
</style>
