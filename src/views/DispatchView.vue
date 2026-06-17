<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useQueueStore } from '../stores/queue'
import { useTechnicianStore } from '../stores/technician'
import { useOrderStore } from '../stores/order'
import Modal from '../components/Modal.vue'
import Toast from '../components/Toast.vue'
import type { QueueItem, Technician } from '../types'
import dayjs from 'dayjs'

const queueStore = useQueueStore()
const techStore = useTechnicianStore()
const orderStore = useOrderStore()

const toast = ref<InstanceType<typeof Toast> | null>(null)
const showJoinModal = ref(false)
const showConfirmModal = ref(false)
const showCallResultModal = ref(false)

const joinForm = ref({
  customer_name: '',
  customer_phone: '',
  service_item_id: null as number | null,
  technician_level_id: null as number | null,
  prefer_technician_id: null as number | null
})

const callResult = ref<{
  queue: QueueItem
  technician: Technician | null
  message: string
} | null>(null)

const selectedQueue = ref<QueueItem | null>(null)

const waitingQueue = computed(() =>
  queueStore.queueList.filter(q => q.status === 'waiting')
)

const calledQueue = computed(() =>
  queueStore.queueList.filter(q => q.status === 'called')
)

const inServiceOrders = computed(() =>
  orderStore.inServiceOrders
)

function getRemainingMinutes(endTime: string): number {
  return Math.max(0, dayjs(endTime).diff(dayjs(), 'minute'))
}

function getProgress(startTime: string, endTime: string): number {
  const total = dayjs(endTime).diff(dayjs(startTime), 'minute')
  const elapsed = dayjs().diff(dayjs(startTime), 'minute')
  return Math.min(100, Math.max(0, (elapsed / total) * 100))
}

async function handleCallNext() {
  const result = await queueStore.callNext()
  if (result.success && result.data) {
    callResult.value = result.data
    showCallResultModal.value = true
    toast.value?.success(result.data.message)
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleCallSpecific(queueId: number) {
  const result = await queueStore.callNext(queueId)
  if (result.success && result.data) {
    callResult.value = result.data
    showCallResultModal.value = true
    toast.value?.success(result.data.message)
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleSkip(queueId: number) {
  const confirmed = await window.api.app.confirm('确认过号', '确定要将此客人过号吗？过号后将重新排到队尾。')
  if (!confirmed) return

  const result = await queueStore.skipCustomer(queueId)
  if (result.success && result.data) {
    toast.value?.success(result.data.message)
    if (result.data.action === 'expired') {
      toast.value?.warning(result.data.message)
    }
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openConfirmModal(queue: QueueItem) {
  selectedQueue.value = queue
  showConfirmModal.value = true
}

async function handleConfirmService() {
  if (!selectedQueue.value || !selectedQueue.value.current_technician_id) return

  const result = await queueStore.confirmService(
    selectedQueue.value.id,
    selectedQueue.value.current_technician_id
  )
  if (result.success) {
    showConfirmModal.value = false
    showCallResultModal.value = false
    selectedQueue.value = null
    callResult.value = null
    toast.value?.success(result.data?.message || '服务已开始')
    await refreshData()
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function confirmFromCallResult() {
  if (!callResult.value) return
  selectedQueue.value = callResult.value.queue
  handleConfirmService()
}

async function skipFromCallResult() {
  if (!callResult.value) return
  await handleSkip(callResult.value.queue.id)
  showCallResultModal.value = false
}

async function handleJoinQueue() {
  if (!joinForm.value.service_item_id) {
    toast.value?.warning('请选择服务项目')
    return
  }

  const result = await queueStore.joinQueue({
    customer_name: joinForm.value.customer_name || undefined,
    customer_phone: joinForm.value.customer_phone || undefined,
    service_item_id: joinForm.value.service_item_id,
    technician_level_id: joinForm.value.technician_level_id || undefined,
    prefer_technician_id: joinForm.value.prefer_technician_id || undefined
  })

  if (result.success) {
    showJoinModal.value = false
    joinForm.value = {
      customer_name: '',
      customer_phone: '',
      service_item_id: null,
      technician_level_id: null,
      prefer_technician_id: null
    }
    toast.value?.success('取号成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleCancelQueue(queueId: number) {
  const confirmed = await window.api.app.confirm('取消排队', '确定要取消此客人的排队吗？')
  if (!confirmed) return

  const result = await queueStore.cancelQueueItem(queueId)
  if (result.success) {
    toast.value?.success('已取消排队')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function refreshData() {
  await Promise.all([
    queueStore.fetchQueueList(),
    techStore.fetchTechnicians(),
    orderStore.fetchOrders({ status: 'in_service' })
  ])
}

onMounted(() => {
  refreshData()
  setInterval(refreshData, 15000)
})
</script>

<template>
  <div class="dispatch-view">
    <Toast ref="toast" />

    <div class="dispatch-header">
      <div class="header-actions">
        <button class="btn btn-primary btn-lg" @click="showJoinModal = true">
          ➕ 取号排队
        </button>
        <button
          class="btn btn-success btn-lg"
          :disabled="waitingQueue.length === 0"
          @click="handleCallNext"
        >
          📢 叫下一位
        </button>
        <button class="btn btn-default" @click="refreshData">
          🔄 刷新
        </button>
      </div>
    </div>

    <div class="dispatch-content">
      <div class="main-panel">
        <div class="called-section">
          <h2 class="section-title">📣 当前叫号</h2>
          <div v-if="calledQueue.length > 0" class="called-list">
            <div
              v-for="item in calledQueue"
              :key="item.id"
              class="called-card"
            >
              <div class="queue-number">{{ item.queue_number_display }}</div>
              <div class="customer-info">
                <div class="customer-name">{{ item.customer_name || '贵宾' }}</div>
                <div class="service-info">
                  {{ item.service_name }} · {{ item.service_duration }}分钟 · ¥{{ item.service_price }}
                </div>
                <div v-if="item.current_technician_name" class="tech-info">
                  安排技师：<strong>{{ item.current_technician_name }}</strong>
                </div>
                <div v-if="item.level_name" class="level-info">
                  等级要求：{{ item.level_name }}
                </div>
              </div>
              <div class="called-actions">
                <button
                  v-if="item.current_technician_id"
                  class="btn btn-success btn-sm"
                  @click="openConfirmModal(item)"
                >
                  ✓ 确认上钟
                </button>
                <button
                  class="btn btn-warning btn-sm"
                  @click="handleSkip(item.id)"
                >
                  ⏭ 过号
                </button>
                <button
                  class="btn btn-danger btn-sm"
                  @click="handleCancelQueue(item.id)"
                >
                  ✕ 取消
                </button>
              </div>
              <div v-if="item.skip_count > 0" class="skip-badge">
                已过号 {{ item.skip_count }} 次
              </div>
            </div>
          </div>
          <div v-else class="empty-called">
            <div class="empty-icon">📭</div>
            <div class="empty-text">暂无叫号</div>
          </div>
        </div>

        <div class="queue-section">
          <h2 class="section-title">
            📋 等待队列
            <span class="count-badge">{{ waitingQueue.length }}</span>
          </h2>
          <div v-if="waitingQueue.length > 0" class="queue-list">
            <div
              v-for="(item, index) in waitingQueue"
              :key="item.id"
              class="queue-item"
            >
              <div class="queue-position">{{ index + 1 }}</div>
              <div class="queue-number-small">{{ item.queue_number_display }}</div>
              <div class="queue-info">
                <div class="queue-customer">{{ item.customer_name || '贵宾' }}</div>
                <div class="queue-service">
                  {{ item.service_name }} · {{ item.service_duration }}分钟
                </div>
                <div v-if="item.level_name || item.prefer_technician_name" class="queue-requirement">
                  <span v-if="item.level_name">{{ item.level_name }}</span>
                  <span v-if="item.prefer_technician_name"> · 点{{ item.prefer_technician_name }}</span>
                </div>
              </div>
              <div class="queue-actions">
                <button
                  class="btn btn-primary btn-sm"
                  @click="handleCallSpecific(item.id)"
                >
                  📢 叫号
                </button>
                <button
                  class="btn btn-danger btn-sm"
                  @click="handleCancelQueue(item.id)"
                >
                  ✕
                </button>
              </div>
              <div v-if="item.skip_count > 0" class="skip-indicator">
                ⚠️ {{ item.skip_count }}
              </div>
            </div>
          </div>
          <div v-else class="empty-queue">
            <div class="empty-icon">🎉</div>
            <div class="empty-text">暂无等待客人</div>
          </div>
        </div>
      </div>

      <div class="side-panel">
        <div class="tech-status-section">
          <h2 class="section-title">👩 技师状态</h2>
          <div class="tech-grid">
            <div
              v-for="tech in techStore.technicians"
              :key="tech.id"
              class="tech-card"
              :class="`status-${tech.status}`"
            >
              <div class="tech-avatar">
                {{ tech.name.charAt(0) }}
              </div>
              <div class="tech-info">
                <div class="tech-name">{{ tech.name }}</div>
                <div class="tech-code">{{ tech.code }} · {{ tech.level_name }}</div>
                <div class="tech-status-badge">
                  <span class="status-badge" :class="`status-${tech.status}`">
                    {{ tech.status === 'available' ? '空闲' : tech.status === 'in_service' ? '服务中' : tech.status === 'break' ? '休息' : '下班' }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="in-service-section">
          <h2 class="section-title">⏰ 进行中的服务</h2>
          <div v-if="inServiceOrders.length > 0" class="in-service-list">
            <div
              v-for="order in inServiceOrders"
              :key="order.id"
              class="in-service-item"
            >
              <div class="in-service-header">
                <span class="order-no">{{ order.order_no }}</span>
                <span v-if="order.is_merged" class="merge-badge">已合并</span>
              </div>
              <div class="in-service-info">
                <div class="customer">{{ order.customer_name || '贵宾' }}</div>
                <div class="tech-service">
                  {{ order.technician_name }} · {{ order.service_name }}
                </div>
                <div class="time-range">
                  {{ dayjs(order.start_time).format('HH:mm') }} - {{ dayjs(order.end_time).format('HH:mm') }}
                </div>
              </div>
              <div class="progress-section">
                <div class="progress-bar">
                  <div
                    class="progress-fill"
                    :style="{ width: getProgress(order.start_time, order.end_time) + '%' }"
                  ></div>
                </div>
                <div class="progress-text">
                  剩余 {{ getRemainingMinutes(order.end_time) }} 分钟
                </div>
              </div>
              <div class="price-section">
                <span class="price">¥{{ order.price }}</span>
              </div>
            </div>
          </div>
          <div v-else class="empty-in-service">
            <div class="empty-icon">💆</div>
            <div class="empty-text">暂无进行中的服务</div>
          </div>
        </div>
      </div>
    </div>

    <Modal
      v-model:visible="showJoinModal"
      title="取号排队"
      width="500px"
      @confirm="handleJoinQueue"
    >
      <div class="form-container">
        <div class="form-group">
          <label class="form-label">客人姓名</label>
          <input
            v-model="joinForm.customer_name"
            type="text"
            class="form-input"
            placeholder="请输入客人姓名（选填）"
          />
        </div>
        <div class="form-group">
          <label class="form-label">联系电话</label>
          <input
            v-model="joinForm.customer_phone"
            type="tel"
            class="form-input"
            placeholder="请输入联系电话（选填）"
          />
        </div>
        <div class="form-group">
          <label class="form-label">服务项目 <span class="required">*</span></label>
          <select v-model="joinForm.service_item_id" class="form-select">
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
        <div class="form-group">
          <label class="form-label">技师等级要求</label>
          <select v-model="joinForm.technician_level_id" class="form-select">
            <option :value="null">不限制</option>
            <option
              v-for="level in techStore.levels"
              :key="level.id"
              :value="level.id"
            >
              {{ level.name }} · 提成{{ (level.commission_rate * 100).toFixed(0) }}%
            </option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">指定技师</label>
          <select v-model="joinForm.prefer_technician_id" class="form-select">
            <option :value="null">不指定</option>
            <option
              v-for="tech in techStore.availableTechnicians"
              :key="tech.id"
              :value="tech.id"
            >
              {{ tech.name }} ({{ tech.code }}) · {{ tech.level_name }}
            </option>
          </select>
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showConfirmModal"
      title="确认上钟"
      width="450px"
      @confirm="handleConfirmService"
    >
      <div v-if="selectedQueue" class="confirm-content">
        <div class="confirm-item">
          <span class="label">排队号：</span>
          <span class="value highlight">{{ selectedQueue.queue_number_display }}</span>
        </div>
        <div class="confirm-item">
          <span class="label">客人：</span>
          <span class="value">{{ selectedQueue.customer_name || '贵宾' }}</span>
        </div>
        <div class="confirm-item">
          <span class="label">服务项目：</span>
          <span class="value">{{ selectedQueue.service_name }}</span>
        </div>
        <div class="confirm-item">
          <span class="label">服务时长：</span>
          <span class="value">{{ selectedQueue.service_duration }}分钟</span>
        </div>
        <div class="confirm-item">
          <span class="label">服务价格：</span>
          <span class="value price">¥{{ selectedQueue.service_price }}</span>
        </div>
        <div class="confirm-item">
          <span class="label">安排技师：</span>
          <span class="value highlight">{{ selectedQueue.current_technician_name }}</span>
        </div>
        <div class="confirm-warning">
          ⚠️ 确认后将开始计时并创建钟单
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showCallResultModal"
      title="叫号结果"
      width="500px"
      :footer="false"
    >
      <div v-if="callResult" class="call-result">
        <div class="call-queue-number">{{ callResult.queue.queue_number_display }}</div>
        <div class="call-message">{{ callResult.message }}</div>
        <div v-if="callResult.technician" class="call-technician">
          <div class="tech-card-large">
            <div class="tech-avatar-large">
              {{ callResult.technician.name.charAt(0) }}
            </div>
            <div class="tech-details">
              <div class="tech-name-large">{{ callResult.technician.name }}</div>
              <div class="tech-level">{{ callResult.technician.level_name }}</div>
              <div class="tech-price">
                基础价格：¥{{ callResult.technician.base_price }} · 提成{{ ((callResult.technician.commission_rate || 0) * 100).toFixed(0) }}%
              </div>
            </div>
          </div>
        </div>
        <div v-if="callResult.queue.skip_count > 0" class="call-skip-info">
          该客人已过号 {{ callResult.queue.skip_count }} 次
        </div>
        <div class="call-actions">
          <button
            v-if="callResult.technician"
            class="btn btn-success btn-lg"
            @click="confirmFromCallResult"
          >
            ✓ 确认上钟
          </button>
          <button
            class="btn btn-warning btn-lg"
            @click="skipFromCallResult"
          >
            ⏭ 过号重排
          </button>
          <button class="btn btn-default btn-lg" @click="showCallResultModal = false">
            关闭
          </button>
        </div>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.dispatch-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
  height: 100%;
}

.dispatch-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-actions {
  display: flex;
  gap: 12px;
}

.dispatch-content {
  display: flex;
  gap: 20px;
  flex: 1;
  min-height: 0;
}

.main-panel {
  flex: 2;
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-height: 0;
}

.side-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 20px;
  min-width: 350px;
  min-height: 0;
}

.section-title {
  font-size: 18px;
  font-weight: 600;
  color: #333;
  margin: 0 0 16px 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.count-badge {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  padding: 2px 10px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 500;
}

.called-section,
.queue-section,
.tech-status-section,
.in-service-section {
  background: #fff;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.called-section {
  flex-shrink: 0;
}

.queue-section {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.called-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.called-card {
  background: linear-gradient(135deg, #fff7e6 0%, #ffe7ba 100%);
  border: 2px solid #faad14;
  border-radius: 12px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 20px;
  position: relative;
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(250, 173, 20, 0.4); }
  50% { box-shadow: 0 0 0 10px rgba(250, 173, 20, 0); }
}

.queue-number {
  font-size: 48px;
  font-weight: 700;
  color: #d46b08;
  font-family: 'Courier New', monospace;
  flex-shrink: 0;
}

.customer-info {
  flex: 1;
  min-width: 0;
}

.customer-name {
  font-size: 20px;
  font-weight: 600;
  color: #333;
  margin-bottom: 4px;
}

.service-info {
  font-size: 14px;
  color: #666;
  margin-bottom: 4px;
}

.tech-info,
.level-info {
  font-size: 13px;
  color: #888;
}

.called-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.skip-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  background: #ff4d4f;
  color: #fff;
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 500;
}

.queue-list {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.queue-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: #fafafa;
  border-radius: 8px;
  border-left: 4px solid #667eea;
  transition: all 0.2s ease;
  position: relative;
}

.queue-item:hover {
  background: #f0f0ff;
  transform: translateX(4px);
}

.queue-position {
  width: 28px;
  height: 28px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 14px;
  flex-shrink: 0;
}

.queue-number-small {
  font-weight: 600;
  color: #667eea;
  font-family: 'Courier New', monospace;
  flex-shrink: 0;
  min-width: 50px;
}

.queue-info {
  flex: 1;
  min-width: 0;
}

.queue-customer {
  font-weight: 500;
  color: #333;
  margin-bottom: 2px;
}

.queue-service {
  font-size: 12px;
  color: #888;
  margin-bottom: 2px;
}

.queue-requirement {
  font-size: 11px;
  color: #fa8c16;
}

.queue-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.skip-indicator {
  position: absolute;
  top: 4px;
  right: 8px;
  font-size: 11px;
  color: #ff4d4f;
}

.tech-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
}

.tech-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  border: 2px solid transparent;
  transition: all 0.2s ease;
}

.tech-card.status-available {
  background: #f6ffed;
  border-color: #b7eb8f;
}

.tech-card.status-in_service {
  background: #e6f7ff;
  border-color: #91d5ff;
}

.tech-card.status-break {
  background: #fff7e6;
  border-color: #ffd591;
}

.tech-card.status-off {
  background: #f5f5f5;
  border-color: #d9d9d9;
}

.tech-avatar {
  width: 40px;
  height: 40px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 16px;
  flex-shrink: 0;
}

.tech-info {
  flex: 1;
  min-width: 0;
}

.tech-name {
  font-weight: 500;
  color: #333;
  font-size: 14px;
  margin-bottom: 2px;
}

.tech-code {
  font-size: 11px;
  color: #888;
  margin-bottom: 4px;
}

.in-service-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 400px;
  overflow-y: auto;
}

.in-service-item {
  background: linear-gradient(135deg, #e6f7ff 0%, #bae7ff 100%);
  border-radius: 10px;
  padding: 16px;
  border-left: 4px solid #1890ff;
}

.in-service-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.order-no {
  font-family: 'Courier New', monospace;
  font-weight: 600;
  color: #1890ff;
}

.merge-badge {
  background: #722ed1;
  color: #fff;
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
}

.customer {
  font-weight: 600;
  color: #333;
  margin-bottom: 4px;
}

.tech-service {
  font-size: 13px;
  color: #666;
  margin-bottom: 4px;
}

.time-range {
  font-size: 12px;
  color: #888;
  font-family: 'Courier New', monospace;
}

.progress-section {
  margin: 12px 0;
}

.progress-bar {
  height: 6px;
  background: #fff;
  border-radius: 3px;
  overflow: hidden;
  margin-bottom: 4px;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #1890ff 0%, #52c41a 100%);
  border-radius: 3px;
  transition: width 0.5s ease;
}

.progress-text {
  font-size: 11px;
  color: #666;
  text-align: right;
}

.price-section {
  text-align: right;
}

.price {
  font-size: 20px;
  font-weight: 700;
  color: #fa8c16;
}

.empty-called,
.empty-queue,
.empty-in-service {
  text-align: center;
  padding: 40px 20px;
  color: #999;
}

.empty-icon {
  font-size: 48px;
  margin-bottom: 12px;
}

.empty-text {
  font-size: 14px;
}

.form-container {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.required {
  color: #ff4d4f;
}

.confirm-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.confirm-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
}

.label {
  color: #666;
}

.value {
  font-weight: 500;
  color: #333;
}

.value.highlight {
  color: #667eea;
  font-weight: 600;
}

.value.price {
  color: #fa8c16;
  font-size: 18px;
  font-weight: 700;
}

.confirm-warning {
  background: #fff7e6;
  color: #d46b08;
  padding: 12px;
  border-radius: 6px;
  text-align: center;
  margin-top: 12px;
}

.call-result {
  text-align: center;
}

.call-queue-number {
  font-size: 72px;
  font-weight: 700;
  color: #667eea;
  font-family: 'Courier New', monospace;
  margin-bottom: 16px;
  text-shadow: 2px 2px 4px rgba(102, 126, 234, 0.3);
}

.call-message {
  font-size: 18px;
  color: #333;
  margin-bottom: 24px;
}

.tech-card-large {
  display: flex;
  align-items: center;
  gap: 20px;
  background: linear-gradient(135deg, #f6ffed 0%, #d9f7be 100%);
  border-radius: 12px;
  padding: 20px;
  margin-bottom: 20px;
}

.tech-avatar-large {
  width: 80px;
  height: 80px;
  background: linear-gradient(135deg, #52c41a 0%, #73d13d 100%);
  color: #fff;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 32px;
  flex-shrink: 0;
}

.tech-details {
  text-align: left;
  flex: 1;
}

.tech-name-large {
  font-size: 24px;
  font-weight: 600;
  color: #333;
  margin-bottom: 4px;
}

.tech-level {
  font-size: 14px;
  color: #52c41a;
  margin-bottom: 4px;
}

.tech-price {
  font-size: 13px;
  color: #888;
}

.call-skip-info {
  background: #fff1f0;
  color: #ff4d4f;
  padding: 12px;
  border-radius: 6px;
  margin-bottom: 20px;
}

.call-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
  flex-wrap: wrap;
}
</style>
