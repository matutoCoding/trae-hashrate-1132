<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useTechnicianStore } from '../stores/technician'
import Modal from '../components/Modal.vue'
import Toast from '../components/Toast.vue'
import type { Technician, TechnicianLevel, ServiceItem } from '../types'

const techStore = useTechnicianStore()
const toast = ref<InstanceType<typeof Toast> | null>(null)

const showTechModal = ref(false)
const showLevelModal = ref(false)
const showServiceModal = ref(false)
const activeTab = ref<'technicians' | 'levels' | 'services'>('technicians')

const editTech = ref<Partial<Technician>>({})
const editLevel = ref<Partial<TechnicianLevel>>({})
const editService = ref<Partial<ServiceItem>>({})

const statusOptions = [
  { value: 'available', label: '空闲' },
  { value: 'in_service', label: '服务中' },
  { value: 'break', label: '休息' },
  { value: 'off', label: '下班' }
]

function openAddTech() {
  editTech.value = {
    name: '',
    code: '',
    phone: '',
    level_id: techStore.levels[0]?.id,
    status: 'available'
  }
  showTechModal.value = true
}

function openEditTech(tech: Technician) {
  editTech.value = { ...tech }
  showTechModal.value = true
}

async function handleSaveTech() {
  if (!editTech.value.name || !editTech.value.code || !editTech.value.level_id) {
    toast.value?.warning('请填写完整信息')
    return
  }

  const result = await techStore.saveTechnician(editTech.value)
  if (result.success) {
    showTechModal.value = false
    toast.value?.success('保存成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleDeleteTech(id: number) {
  const confirmed = await window.api.app.confirm('删除技师', '确定要删除该技师吗？')
  if (!confirmed) return

  const result = await techStore.deleteTechnician(id)
  if (result.success) {
    toast.value?.success('删除成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleUpdateStatus(id: number, status: string) {
  const result = await techStore.updateStatus(id, status)
  if (result.success) {
    toast.value?.success('状态更新成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openAddLevel() {
  editLevel.value = {
    name: '',
    code: '',
    base_price: 0,
    commission_rate: 0.3,
    sort_order: 0
  }
  showLevelModal.value = true
}

function openEditLevel(level: TechnicianLevel) {
  editLevel.value = { ...level }
  showLevelModal.value = true
}

async function handleSaveLevel() {
  if (!editLevel.value.name || !editLevel.value.code) {
    toast.value?.warning('请填写完整信息')
    return
  }

  const result = await techStore.saveLevel(editLevel.value)
  if (result.success) {
    showLevelModal.value = false
    toast.value?.success('保存成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleDeleteLevel(id: number) {
  const confirmed = await window.api.app.confirm('删除等级', '确定要删除该等级吗？')
  if (!confirmed) return

  const result = await techStore.deleteLevel(id)
  if (result.success) {
    toast.value?.success('删除成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

function openAddService() {
  editService.value = {
    name: '',
    code: '',
    duration: 60,
    price: 0,
    description: ''
  }
  showServiceModal.value = true
}

function openEditService(service: ServiceItem) {
  editService.value = { ...service }
  showServiceModal.value = true
}

async function handleSaveService() {
  if (!editService.value.name || !editService.value.code || !editService.value.duration || !editService.value.price) {
    toast.value?.warning('请填写完整信息')
    return
  }

  const result = await techStore.saveService(editService.value)
  if (result.success) {
    showServiceModal.value = false
    toast.value?.success('保存成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

async function handleDeleteService(id: number) {
  const confirmed = await window.api.app.confirm('删除服务', '确定要删除该服务项目吗？')
  if (!confirmed) return

  const result = await techStore.deleteService(id)
  if (result.success) {
    toast.value?.success('删除成功')
  } else if (result.error) {
    toast.value?.error(result.error)
  }
}

onMounted(() => {
  techStore.loadAll()
})
</script>

<template>
  <div class="technicians-view">
    <Toast ref="toast" />

    <div class="tabs">
      <div
        class="tab-item"
        :class="{ active: activeTab === 'technicians' }"
        @click="activeTab = 'technicians'"
      >
        👩 技师管理
      </div>
      <div
        class="tab-item"
        :class="{ active: activeTab === 'levels' }"
        @click="activeTab = 'levels'"
      >
        ⭐ 技师等级
      </div>
      <div
        class="tab-item"
        :class="{ active: activeTab === 'services' }"
        @click="activeTab = 'services'"
      >
        📋 服务项目
      </div>
    </div>

    <div v-show="activeTab === 'technicians'" class="tab-content">
      <div class="content-header">
        <h2 class="content-title">技师列表</h2>
        <button class="btn btn-primary" @click="openAddTech">
          ➕ 添加技师
        </button>
      </div>

      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th>工号</th>
              <th>姓名</th>
              <th>等级</th>
              <th>联系电话</th>
              <th>状态</th>
              <th>基础价格</th>
              <th>提成比例</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tech in techStore.technicians" :key="tech.id">
              <td>{{ tech.code }}</td>
              <td>{{ tech.name }}</td>
              <td>{{ tech.level_name }}</td>
              <td>{{ tech.phone || '-' }}</td>
              <td>
                <span class="status-badge" :class="`status-${tech.status}`">
                  {{ tech.status === 'available' ? '空闲' : tech.status === 'in_service' ? '服务中' : tech.status === 'break' ? '休息' : '下班' }}
                </span>
              </td>
              <td>¥{{ tech.base_price }}</td>
              <td>{{ (tech.commission_rate! * 100).toFixed(0) }}%</td>
              <td>
                <div class="action-buttons">
                  <select
                    class="form-select status-select"
                    :value="tech.status"
                    @change="handleUpdateStatus(tech.id, ($event.target as HTMLSelectElement).value)"
                  >
                    <option v-for="opt in statusOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </option>
                  </select>
                  <button class="btn btn-default btn-sm" @click="openEditTech(tech)">
                    编辑
                  </button>
                  <button class="btn btn-danger btn-sm" @click="handleDeleteTech(tech.id)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="techStore.technicians.length === 0" class="empty-state">
          <div class="empty-state-icon">👩</div>
          <div class="empty-state-text">暂无技师数据</div>
        </div>
      </div>
    </div>

    <div v-show="activeTab === 'levels'" class="tab-content">
      <div class="content-header">
        <h2 class="content-title">技师等级</h2>
        <button class="btn btn-primary" @click="openAddLevel">
          ➕ 添加等级
        </button>
      </div>

      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th>排序</th>
              <th>等级名称</th>
              <th>等级代码</th>
              <th>基础价格</th>
              <th>提成比例</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="level in techStore.levels" :key="level.id">
              <td>{{ level.sort_order }}</td>
              <td>{{ level.name }}</td>
              <td>{{ level.code }}</td>
              <td>¥{{ level.base_price }}</td>
              <td>{{ (level.commission_rate * 100).toFixed(0) }}%</td>
              <td>
                <div class="action-buttons">
                  <button class="btn btn-default btn-sm" @click="openEditLevel(level)">
                    编辑
                  </button>
                  <button class="btn btn-danger btn-sm" @click="handleDeleteLevel(level.id)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="techStore.levels.length === 0" class="empty-state">
          <div class="empty-state-icon">⭐</div>
          <div class="empty-state-text">暂无等级数据</div>
        </div>
      </div>
    </div>

    <div v-show="activeTab === 'services'" class="tab-content">
      <div class="content-header">
        <h2 class="content-title">服务项目</h2>
        <button class="btn btn-primary" @click="openAddService">
          ➕ 添加服务
        </button>
      </div>

      <div class="card">
        <table class="table">
          <thead>
            <tr>
              <th>服务名称</th>
              <th>服务代码</th>
              <th>时长</th>
              <th>价格</th>
              <th>说明</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="service in techStore.services" :key="service.id">
              <td>{{ service.name }}</td>
              <td>{{ service.code }}</td>
              <td>{{ service.duration }}分钟</td>
              <td>¥{{ service.price }}</td>
              <td>{{ service.description || '-' }}</td>
              <td>
                <div class="action-buttons">
                  <button class="btn btn-default btn-sm" @click="openEditService(service)">
                    编辑
                  </button>
                  <button class="btn btn-danger btn-sm" @click="handleDeleteService(service.id)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="techStore.services.length === 0" class="empty-state">
          <div class="empty-state-icon">📋</div>
          <div class="empty-state-text">暂无服务项目</div>
        </div>
      </div>
    </div>

    <Modal
      v-model:visible="showTechModal"
      :title="editTech.id ? '编辑技师' : '添加技师'"
      width="450px"
      @confirm="handleSaveTech"
    >
      <div class="form-container">
        <div class="form-group">
          <label class="form-label">姓名 <span class="required">*</span></label>
          <input v-model="editTech.name" type="text" class="form-input" placeholder="请输入技师姓名" />
        </div>
        <div class="form-group">
          <label class="form-label">工号 <span class="required">*</span></label>
          <input v-model="editTech.code" type="text" class="form-input" placeholder="请输入工号，如T001" />
        </div>
        <div class="form-group">
          <label class="form-label">等级 <span class="required">*</span></label>
          <select v-model="editTech.level_id" class="form-select">
            <option v-for="level in techStore.levels" :key="level.id" :value="level.id">
              {{ level.name }}
            </option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">联系电话</label>
          <input v-model="editTech.phone" type="tel" class="form-input" placeholder="请输入联系电话" />
        </div>
        <div class="form-group">
          <label class="form-label">状态</label>
          <select v-model="editTech.status" class="form-select">
            <option v-for="opt in statusOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showLevelModal"
      :title="editLevel.id ? '编辑等级' : '添加等级'"
      width="450px"
      @confirm="handleSaveLevel"
    >
      <div class="form-container">
        <div class="form-group">
          <label class="form-label">等级名称 <span class="required">*</span></label>
          <input v-model="editLevel.name" type="text" class="form-input" placeholder="如：初级技师" />
        </div>
        <div class="form-group">
          <label class="form-label">等级代码 <span class="required">*</span></label>
          <input v-model="editLevel.code" type="text" class="form-input" placeholder="如：junior" />
        </div>
        <div class="form-group">
          <label class="form-label">基础价格 <span class="required">*</span></label>
          <input v-model.number="editLevel.base_price" type="number" class="form-input" placeholder="请输入基础价格" min="0" step="1" />
        </div>
        <div class="form-group">
          <label class="form-label">提成比例 <span class="required">*</span></label>
          <div class="input-group">
            <input v-model.number="editLevel.commission_rate" type="number" class="form-input" placeholder="0.3" min="0" max="1" step="0.01" />
            <span class="input-suffix">{{ ((editLevel.commission_rate || 0) * 100).toFixed(0) }}%</span>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">排序</label>
          <input v-model.number="editLevel.sort_order" type="number" class="form-input" placeholder="数字越小越靠前" min="0" />
        </div>
      </div>
    </Modal>

    <Modal
      v-model:visible="showServiceModal"
      :title="editService.id ? '编辑服务' : '添加服务'"
      width="450px"
      @confirm="handleSaveService"
    >
      <div class="form-container">
        <div class="form-group">
          <label class="form-label">服务名称 <span class="required">*</span></label>
          <input v-model="editService.name" type="text" class="form-input" placeholder="如：经典足浴" />
        </div>
        <div class="form-group">
          <label class="form-label">服务代码 <span class="required">*</span></label>
          <input v-model="editService.code" type="text" class="form-input" placeholder="如：classic" />
        </div>
        <div class="form-group">
          <label class="form-label">服务时长（分钟） <span class="required">*</span></label>
          <input v-model.number="editService.duration" type="number" class="form-input" placeholder="60" min="1" />
        </div>
        <div class="form-group">
          <label class="form-label">价格 <span class="required">*</span></label>
          <input v-model.number="editService.price" type="number" class="form-input" placeholder="请输入价格" min="0" step="1" />
        </div>
        <div class="form-group">
          <label class="form-label">服务说明</label>
          <textarea v-model="editService.description" class="form-input" rows="3" placeholder="请输入服务说明"></textarea>
        </div>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.technicians-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
  height: 100%;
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
  padding: 12px 24px;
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
}

.content-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.content-title {
  font-size: 18px;
  font-weight: 600;
  color: #333;
  margin: 0;
}

.card {
  flex: 1;
  overflow: auto;
}

.action-buttons {
  display: flex;
  gap: 8px;
  align-items: center;
}

.status-select {
  width: 100px;
  padding: 4px 8px;
  font-size: 12px;
}

.input-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.input-group .form-input {
  flex: 1;
}

.input-suffix {
  color: #667eea;
  font-weight: 500;
  min-width: 50px;
}

.required {
  color: #ff4d4f;
}

textarea.form-input {
  resize: vertical;
  min-height: 80px;
}
</style>
