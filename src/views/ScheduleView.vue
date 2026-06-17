<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useTechnicianStore } from '../stores/technician'
import Modal from '../components/Modal.vue'
import Toast from '../components/Toast.vue'
import type { WorkSchedule } from '../types'
import dayjs from 'dayjs'

const techStore = useTechnicianStore()
const toast = ref<InstanceType<typeof Toast> | null>(null)

const showEditModal = ref(false)
const currentDate = ref(dayjs().format('YYYY-MM-DD'))
const schedules = ref<WorkSchedule[]>([])
const loading = ref(false)

const editSchedule = ref<Partial<WorkSchedule>>({})

const shiftOptions = [
  { value: 'morning', label: '早班', startTime: '08:00', endTime: '16:00' },
  { value: 'afternoon', label: '中班', startTime: '12:00', endTime: '20:00' },
  { value: 'evening', label: '晚班', startTime: '16:00', endTime: '24:00' },
  { value: 'full', label: '全天', startTime: '09:00', endTime: '21:00' },
  { value: 'off', label: '休息', startTime: '', endTime: '' },
  { value: 'custom', label: '自定义', startTime: '', endTime: '' }
]

const getShiftLabel = (type: string): string => {
  return shiftOptions.find(s => s.value === type)?.label || type
}

const getShiftColor = (type: string): string => {
  const colors: Record<string, string> = {
    morning: '#52c41a',
    afternoon: '#fa8c16',
    evening: '#722ed1',
    full: '#1890ff',
    off: '#8c8c8c',
    custom: '#13c2c2'
  }
  return colors[type] || '#8c8c8c'
}

const groupedSchedules = computed(() => {
  const groups: Record<string, WorkSchedule[]> = {
    morning: [],
    afternoon: [],
    evening: [],
    full: [],
    off: [],
    custom: []
  }
  
  schedules.value.forEach(s => {
    const type = s.shift_type || 'off'
    if (!groups[type]) groups[type] = []
    groups[type].push(s)
  })
  
  return groups
})

const unscheduledTechnicians = computed(() => {
  const scheduledIds = new Set(schedules.value.map(s => s.technician_id))
  return techStore.technicians.filter(t => !scheduledIds.has(t.id))
})

async function fetchSchedules() {
  loading.value = true
  try {
    const result = await window.api.schedule.list(currentDate.value)
    if (result.success) {
      schedules.value = result.data || []
    }
  } catch (error) {
    console.error('获取排班列表失败:', error)
  } finally {
    loading.value = false
  }
}

function openEditSchedule(tech: { id: number; name: string; code: string }, existing?: WorkSchedule) {
  if (existing) {
    editSchedule.value = { ...existing }
  } else {
    const defaultShift = shiftOptions[0]
    editSchedule.value = {
      technician_id: tech.id,
      technician_name: tech.name,
      technician_code: tech.code,
      date: currentDate.value,
      shift_type: defaultShift.value,
      start_time: defaultShift.startTime,
      end_time: defaultShift.endTime
    }
  }
  showEditModal.value = true
}

function onShiftTypeChange() {
  const shift = shiftOptions.find(s => s.value === editSchedule.value.shift_type)
  if (shift && shift.value !== 'custom') {
    editSchedule.value.start_time = shift.startTime
    editSchedule.value.end_time = shift.endTime
  }
}

async function handleSaveSchedule() {
  if (!editSchedule.value.technician_id || !editSchedule.value.shift_type) {
    toast.value?.warning('请填写完整信息')
    return
  }

  const result = await window.api.schedule.save({
    id: editSchedule.value.id,
    technician_id: editSchedule.value.technician_id,
    date: currentDate.value,
    shift_type: editSchedule.value.shift_type,
    start_time: editSchedule.value.start_time,
    end_time: editSchedule.value.end_time
  })

  if (result.success) {
    showEditModal.value = false
    toast.value?.success('保存成功')
    await fetchSchedules()
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function clearSchedule(techId: number) {
  const confirmed = await window.api.app.confirm('清空排班', '确定要清空该技师的排班吗？')
  if (!confirmed) return

  const schedule = schedules.value.find(s => s.technician_id === techId)
  if (!schedule) return

  const result = await window.api.schedule.save({
    id: schedule.id,
    technician_id: techId,
    date: currentDate.value,
    shift_type: 'off',
    start_time: '',
    end_time: ''
  })

  if (result.success) {
    toast.value?.success('已设置为休息')
    await fetchSchedules()
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function prevDay() {
  currentDate.value = dayjs(currentDate.value).subtract(1, 'day').format('YYYY-MM-DD')
  fetchSchedules()
}

function nextDay() {
  currentDate.value = dayjs(currentDate.value).add(1, 'day').format('YYYY-MM-DD')
  fetchSchedules()
}

function goToday() {
  currentDate.value = dayjs().format('YYYY-MM-DD')
  fetchSchedules()
}

async function quickSetShift(techId: number, shiftType: string) {
  const shift = shiftOptions.find(s => s.value === shiftType)
  if (!shift) return

  const result = await window.api.schedule.save({
    technician_id: techId,
    date: currentDate.value,
    shift_type: shiftType,
    start_time: shift.startTime,
    end_time: shift.endTime
  })

  if (result.success) {
    toast.value?.success(`已设置为${shift.label}`)
    await fetchSchedules()
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function batchSetShift(shiftType: string) {
  const confirmed = await window.api.app.confirm(
    '批量排班',
    `确定要将所有未排班技师设置为${getShiftLabel(shiftType)}吗？`
  )
  if (!confirmed) return

  const shift = shiftOptions.find(s => s.value === shiftType)
  if (!shift) return

  try {
    for (const tech of unscheduledTechnicians.value) {
      await window.api.schedule.save({
        technician_id: tech.id,
        date: currentDate.value,
        shift_type: shiftType,
        start_time: shift.startTime,
        end_time: shift.endTime
      })
    }
    toast.value?.success('批量排班成功')
    await fetchSchedules()
  } catch (error: any) {
    toast.value?.error('批量排班失败: ' + error.message)
  }
}

const formatDateDisplay = (date: string): string => {
  const d = dayjs(date)
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.format('YYYY年MM月DD日')} ${weekdays[d.day()]}`
}

onMounted(() => {
  techStore.loadAll()
  fetchSchedules()
})
</script>

<template>
  <div class="schedule-view">
    <Toast ref="toast" />

    <div class="view-header">
      <div class="date-navigator">
        <button class="btn btn-default btn-sm" @click="prevDay">← 前一天</button>
        <span class="current-date">{{ formatDateDisplay(currentDate) }}</span>
        <button class="btn btn-default btn-sm" @click="nextDay">后一天 →</button>
        <button class="btn btn-primary btn-sm" @click="goToday">今天</button>
      </div>
      <div class="header-actions">
        <button class="btn btn-default" @click="fetchSchedules">🔄 刷新</button>
        <div class="batch-actions">
          <span class="batch-label">批量设置：</span>
          <button
            v-for="shift in shiftOptions.slice(0, 4)"
            :key="shift.value"
            class="btn btn-default btn-sm"
            @click="batchSetShift(shift.value)"
          >
            {{ shift.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="schedule-content">
      <div v-for="(shift, key) in shiftOptions" :key="key" class="shift-group">
        <div class="shift-header">
          <span class="shift-color" :style="{ background: getShiftColor(shift.value) }"></span>
          <span class="shift-name">{{ shift.label }}</span>
          <span v-if="shift.value !== 'custom' && shift.value !== 'off'" class="shift-time">
            {{ shift.startTime }} - {{ shift.endTime }}
          </span>
          <span class="shift-count">{{ groupedSchedules[shift.value]?.length || 0 }}人</span>
        </div>
        <div class="shift-tech-list">
          <div
            v-for="schedule in groupedSchedules[shift.value]"
            :key="schedule.technician_id"
            class="tech-card"
          >
            <div class="tech-info">
              <span class="tech-code">{{ schedule.technician_code }}</span>
              <span class="tech-name">{{ schedule.technician_name }}</span>
              <span class="tech-level">{{ schedule.level_name }}</span>
            </div>
            <div class="tech-time" v-if="schedule.start_time && schedule.end_time">
              {{ schedule.start_time }} - {{ schedule.end_time }}
            </div>
            <div class="tech-actions">
              <button class="btn btn-default btn-sm" @click="openEditSchedule({ id: schedule.technician_id, name: schedule.technician_name || '', code: schedule.technician_code || '' }, schedule)">
                编辑
              </button>
              <button
                v-if="schedule.shift_type !== 'off'"
                class="btn btn-warning btn-sm"
                @click="clearSchedule(schedule.technician_id)"
              >
                休息
              </button>
            </div>
          </div>
          <div v-if="!groupedSchedules[shift.value]?.length" class="empty-shift">
            暂无排班
          </div>
        </div>
      </div>

      <div v-if="unscheduledTechnicians.length > 0" class="shift-group unscheduled">
        <div class="shift-header">
          <span class="shift-color" style="background: #d9d9d9"></span>
          <span class="shift-name">未排班</span>
          <span class="shift-count">{{ unscheduledTechnicians.length }}人</span>
        </div>
        <div class="shift-tech-list">
          <div
            v-for="tech in unscheduledTechnicians"
            :key="tech.id"
            class="tech-card unscheduled"
          >
            <div class="tech-info">
              <span class="tech-code">{{ tech.code }}</span>
              <span class="tech-name">{{ tech.name }}</span>
              <span class="tech-level">{{ tech.level_name }}</span>
            </div>
            <div class="quick-actions">
              <button
                v-for="shift in shiftOptions.slice(0, 4)"
                :key="shift.value"
                class="btn btn-default btn-xs"
                :style="{ borderColor: getShiftColor(shift.value), color: getShiftColor(shift.value) }"
                @click="quickSetShift(tech.id, shift.value)"
              >
                {{ shift.label }}
              </button>
              <button class="btn btn-primary btn-sm" @click="openEditSchedule(tech)">
                设置
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <Modal
      v-model:visible="showEditModal"
      :title="editSchedule.id ? '编辑排班' : '设置排班'"
      width="450px"
      @confirm="handleSaveSchedule"
    >
      <div class="form-container">
        <div class="form-group">
          <label class="form-label">技师</label>
          <div class="form-input readonly">
            {{ editSchedule.technician_name }} ({{ editSchedule.technician_code }})
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">日期</label>
          <div class="form-input readonly">
            {{ formatDateDisplay(currentDate) }}
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">班次类型 <span class="required">*</span></label>
          <select
            v-model="editSchedule.shift_type"
            class="form-select"
            @change="onShiftTypeChange"
          >
            <option v-for="shift in shiftOptions" :key="shift.value" :value="shift.value">
              {{ shift.label }}
              <span v-if="shift.startTime && shift.endTime">
                ({{ shift.startTime }}-{{ shift.endTime }})
              </span>
            </option>
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">开始时间</label>
            <input
              v-model="editSchedule.start_time"
              type="time"
              class="form-input"
              :disabled="editSchedule.shift_type !== 'custom'"
            />
          </div>
          <div class="form-group">
            <label class="form-label">结束时间</label>
            <input
              v-model="editSchedule.end_time"
              type="time"
              class="form-input"
              :disabled="editSchedule.shift_type !== 'custom'"
            />
          </div>
        </div>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.schedule-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
  height: 100%;
}

.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.date-navigator {
  display: flex;
  align-items: center;
  gap: 12px;
}

.current-date {
  font-size: 18px;
  font-weight: 600;
  color: #333;
  min-width: 200px;
  text-align: center;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 16px;
}

.batch-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.batch-label {
  color: #666;
  font-size: 13px;
}

.schedule-content {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.shift-group {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
  overflow: hidden;
}

.shift-group.unscheduled {
  border: 1px dashed #d9d9d9;
  background: #fafafa;
  box-shadow: none;
}

.shift-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: #fafafa;
  border-bottom: 1px solid #f0f0f0;
}

.shift-color {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex-shrink: 0;
}

.shift-name {
  font-weight: 600;
  color: #333;
}

.shift-time {
  color: #999;
  font-size: 13px;
}

.shift-count {
  margin-left: auto;
  background: #f0f0ff;
  color: #667eea;
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 500;
}

.shift-tech-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
  padding: 16px;
}

.tech-card {
  background: #fafafa;
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: all 0.2s ease;
  border: 1px solid transparent;
}

.tech-card:hover {
  background: #f0f0ff;
  border-color: #d6e4ff;
}

.tech-card.unscheduled {
  background: #fff;
  border: 1px dashed #d9d9d9;
}

.tech-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tech-code {
  background: #667eea;
  color: #fff;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  font-family: 'Courier New', monospace;
}

.tech-name {
  font-weight: 500;
  color: #333;
}

.tech-level {
  color: #999;
  font-size: 12px;
}

.tech-time {
  color: #667eea;
  font-size: 13px;
  font-weight: 500;
}

.tech-actions {
  display: flex;
  gap: 8px;
}

.tech-actions .btn {
  flex: 1;
}

.quick-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.btn-xs {
  padding: 2px 8px;
  font-size: 11px;
  border: 1px solid;
  background: #fff;
}

.empty-shift {
  grid-column: 1 / -1;
  text-align: center;
  padding: 20px;
  color: #999;
  font-size: 13px;
}

.form-container {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-row {
  display: flex;
  gap: 12px;
}

.form-row .form-group {
  flex: 1;
}

.form-input.readonly {
  background: #f5f5f5;
  color: #666;
  cursor: not-allowed;
  display: flex;
  align-items: center;
}

.required {
  color: #ff4d4f;
}
</style>
