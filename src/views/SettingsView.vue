<script setup lang="ts">
import { ref, onMounted } from 'vue'
import Toast from '../components/Toast.vue'
import type { SystemConfig } from '../types'

const toast = ref<InstanceType<typeof Toast> | null>(null)

const loading = ref(false)
const config = ref<SystemConfig>({
  max_skip_count: '3',
  queue_prefix: 'A',
  auto_call_next: '1',
  merge_same_customer: '1'
})

const originalConfig = ref<SystemConfig>({ ...config.value })
const hasChanges = ref(false)

const settingGroups = [
  {
    title: '排队派钟设置',
    icon: '📢',
    items: [
      {
        key: 'max_skip_count',
        label: '最大过号次数',
        description: '客人连续过号超过此次数后自动作废，需重新取号',
        type: 'number',
        min: 1,
        max: 10,
        unit: '次'
      },
      {
        key: 'queue_prefix',
        label: '排队号前缀',
        description: '排队号码的前缀字母，如A001、B001',
        type: 'text',
        placeholder: '请输入前缀字母',
        maxLength: 2
      },
      {
        key: 'auto_call_next',
        label: '自动叫号',
        description: '确认上钟后自动叫下一位客人',
        type: 'switch',
        options: [
          { value: '1', label: '开启' },
          { value: '0', label: '关闭' }
        ]
      }
    ]
  },
  {
    title: '订单设置',
    icon: '📋',
    items: [
      {
        key: 'merge_same_customer',
        label: '合并同一客人订单',
        description: '同一客人、同一技师的连续时段自动合并为整段',
        type: 'switch',
        options: [
          { value: '1', label: '开启' },
          { value: '0', label: '关闭' }
        ]
      }
    ]
  }
]

async function fetchConfig() {
  loading.value = true
  try {
    const result = await window.api.config.all()
    if (result.success && result.data) {
      config.value = {
        max_skip_count: result.data.max_skip_count || '3',
        queue_prefix: result.data.queue_prefix || 'A',
        auto_call_next: result.data.auto_call_next || '1',
        merge_same_customer: result.data.merge_same_customer || '1',
        ...result.data
      }
      originalConfig.value = { ...config.value }
      checkChanges()
    }
  } catch (error) {
    console.error('获取配置失败:', error)
  } finally {
    loading.value = false
  }
}

function checkChanges() {
  hasChanges.value = JSON.stringify(config.value) !== JSON.stringify(originalConfig.value)
}

async function saveConfig() {
  try {
    for (const group of settingGroups) {
      for (const item of group.items) {
        const key = item.key as keyof SystemConfig
        const value = config.value[key]
        const description = item.description
        
        const result = await window.api.config.save(String(key), value, description)
        if (!result.success) {
          throw new Error(result.error || `保存 ${item.label} 失败`)
        }
      }
    }
    
    originalConfig.value = { ...config.value }
    hasChanges.value = false
    toast.value?.success('设置保存成功')
  } catch (error: any) {
    toast.value?.error(error.message || '保存失败')
  }
}

function resetChanges() {
  config.value = { ...originalConfig.value }
  hasChanges.value = false
  toast.value?.info('已恢复为原始设置')
}

async function resetToDefault() {
  const confirmed = await window.api.app.confirm(
    '恢复默认设置',
    '确定要将所有设置恢复为默认值吗？'
  )
  if (!confirmed) return

  const defaultConfig: SystemConfig = {
    max_skip_count: '3',
    queue_prefix: 'A',
    auto_call_next: '1',
    merge_same_customer: '1'
  }

  try {
    for (const [key, value] of Object.entries(defaultConfig)) {
      await window.api.config.save(key, value)
    }
    
    config.value = { ...defaultConfig }
    originalConfig.value = { ...defaultConfig }
    hasChanges.value = false
    toast.value?.success('已恢复默认设置')
  } catch (error: any) {
    toast.value?.error(error.message || '恢复默认设置失败')
  }
}

onMounted(() => {
  fetchConfig()
})
</script>

<template>
  <div class="settings-view">
    <Toast ref="toast" />

    <div class="view-header">
      <h2 class="page-title">⚙️ 系统设置</h2>
      <div class="header-actions">
        <button
          v-if="hasChanges"
          class="btn btn-default"
          @click="resetChanges"
        >
          ↩️ 撤销更改
        </button>
        <button
          class="btn btn-warning"
          @click="resetToDefault"
        >
          🔄 恢复默认
        </button>
        <button
          class="btn btn-primary"
          :disabled="!hasChanges"
          @click="saveConfig"
        >
          💾 保存设置
        </button>
      </div>
    </div>

    <div v-if="hasChanges" class="changes-notice">
      ⚠️ 您有未保存的更改，请点击"保存设置"按钮保存
    </div>

    <div class="settings-content">
      <div
        v-for="group in settingGroups"
        :key="group.title"
        class="setting-group card"
      >
        <div class="group-header">
          <span class="group-icon">{{ group.icon }}</span>
          <h3 class="group-title">{{ group.title }}</h3>
        </div>
        <div class="group-items">
          <div
            v-for="item in group.items"
            :key="item.key"
            class="setting-item"
          >
            <div class="setting-info">
              <div class="setting-label">{{ item.label }}</div>
              <div class="setting-desc">{{ item.description }}</div>
            </div>
            <div class="setting-control">
              <template v-if="item.type === 'number'">
                <div class="input-with-unit">
                  <input
                    v-model.number="config[item.key as keyof SystemConfig]"
                    type="number"
                    class="form-input"
                    :min="item.min"
                    :max="item.max"
                    @input="checkChanges"
                  />
                  <span class="input-unit">{{ item.unit }}</span>
                </div>
              </template>
              <template v-else-if="item.type === 'text'">
                <input
                  v-model="config[item.key as keyof SystemConfig]"
                  type="text"
                  class="form-input"
                  :placeholder="item.placeholder"
                  :maxlength="item.maxLength"
                  @input="checkChanges"
                />
              </template>
              <template v-else-if="item.type === 'switch'">
                <div class="switch-group">
                  <button
                    v-for="option in item.options"
                    :key="option.value"
                    class="switch-btn"
                    :class="{ active: config[item.key as keyof SystemConfig] === option.value }"
                    @click="config[item.key as keyof SystemConfig] = option.value; checkChanges()"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>

      <div class="setting-group card info-group">
        <div class="group-header">
          <span class="group-icon">ℹ️</span>
          <h3 class="group-title">系统信息</h3>
        </div>
        <div class="system-info">
          <div class="info-item">
            <span class="info-label">应用名称</span>
            <span class="info-value">足浴派钟系统</span>
          </div>
          <div class="info-item">
            <span class="info-label">版本号</span>
            <span class="info-value">1.0.0</span>
          </div>
          <div class="info-item">
            <span class="info-label">技术框架</span>
            <span class="info-value">Electron + Vue 3 + TypeScript + SQLite</span>
          </div>
          <div class="info-item">
            <span class="info-label">数据存储</span>
            <span class="info-value">本地 SQLite 数据库</span>
          </div>
        </div>
      </div>

      <div class="setting-group card help-group">
        <div class="group-header">
          <span class="group-icon">❓</span>
          <h3 class="group-title">使用帮助</h3>
        </div>
        <div class="help-content">
          <div class="help-item">
            <div class="help-title">📢 排队派钟</div>
            <div class="help-text">
              客人取号后进入排队队列，点击"叫号"按钮按顺序分配技师。如果叫到的技师正忙，客人会过号并重排队尾。连续过号超过设置的次数后自动作废。
            </div>
          </div>
          <div class="help-item">
            <div class="help-title">⏭️ 过号处理</div>
            <div class="help-text">
              过号的客人会被排到队尾，过号次数会累计。可以在系统设置中调整最大过号次数，超过后客人需要重新取号。
            </div>
          </div>
          <div class="help-item">
            <div class="help-title">🔗 合并与拆分</div>
            <div class="help-text">
              同一客人、同一技师的连续时段会自动合并为整段订单。如果中途取消，已服务部分按实际时长计费，剩余时段会拆分为新订单。
            </div>
          </div>
          <div class="help-item">
            <div class="help-title">💰 提成分账</div>
            <div class="help-text">
              技师提成根据技师等级配置的比例计算，结算时自动分配技师提成和店铺收入。可以在报表统计中查看详细的提成数据。
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.settings-view {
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

.page-title {
  font-size: 20px;
  font-weight: 600;
  color: #333;
  margin: 0;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.changes-notice {
  background: #fff7e6;
  color: #d46b08;
  padding: 12px 20px;
  border-radius: 6px;
  font-size: 14px;
  border: 1px solid #ffd591;
}

.settings-content {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-group {
  padding: 0;
  overflow: hidden;
}

.group-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
}

.group-icon {
  font-size: 20px;
}

.group-title {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
}

.group-items {
  padding: 8px 0;
}

.setting-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #f0f0f0;
  gap: 20px;
}

.setting-item:last-child {
  border-bottom: none;
}

.setting-info {
  flex: 1;
  min-width: 0;
}

.setting-label {
  font-size: 14px;
  font-weight: 500;
  color: #333;
  margin-bottom: 4px;
}

.setting-desc {
  font-size: 13px;
  color: #999;
  line-height: 1.5;
}

.setting-control {
  flex-shrink: 0;
  width: 280px;
}

.input-with-unit {
  display: flex;
  align-items: center;
  gap: 8px;
}

.input-with-unit .form-input {
  flex: 1;
}

.input-unit {
  color: #667eea;
  font-weight: 500;
  min-width: 30px;
}

.switch-group {
  display: flex;
  gap: 8px;
}

.switch-btn {
  flex: 1;
  padding: 8px 16px;
  border: 1px solid #d9d9d9;
  background: #fff;
  color: #666;
  border-radius: 4px;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s ease;
}

.switch-btn:hover:not(.active) {
  border-color: #667eea;
  color: #667eea;
}

.switch-btn.active {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  border-color: transparent;
}

.info-group .group-header {
  background: linear-gradient(135deg, #1890ff 0%, #40a9ff 100%);
}

.system-info {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0;
}

.info-item {
  display: flex;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #f0f0f0;
}

.info-item:nth-child(odd) {
  border-right: 1px solid #f0f0f0;
}

.info-item:nth-last-child(-n+2) {
  border-bottom: none;
}

.info-label {
  color: #999;
  font-size: 14px;
}

.info-value {
  color: #333;
  font-weight: 500;
  font-size: 14px;
}

.help-group .group-header {
  background: linear-gradient(135deg, #52c41a 0%, #73d13d 100%);
}

.help-content {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 20px;
  padding: 20px;
}

.help-item {
  background: #f6ffed;
  padding: 16px;
  border-radius: 8px;
  border: 1px solid #b7eb8f;
}

.help-title {
  font-size: 14px;
  font-weight: 600;
  color: #389e0d;
  margin-bottom: 8px;
}

.help-text {
  font-size: 13px;
  color: #666;
  line-height: 1.6;
}

@media (max-width: 900px) {
  .system-info {
    grid-template-columns: 1fr;
  }
  
  .info-item:nth-child(odd) {
    border-right: none;
  }
  
  .info-item {
    border-right: none;
  }
  
  .help-content {
    grid-template-columns: 1fr;
  }
}
</style>
