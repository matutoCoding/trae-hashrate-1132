<script setup lang="ts">
import { ref, watch } from 'vue'

interface ToastMessage {
  id: number
  type: 'success' | 'error' | 'warning' | 'info'
  message: string
}

const messages = ref<ToastMessage[]>([])
let idCounter = 0

function show(type: ToastMessage['type'], message: string, duration: number = 3000) {
  const id = ++idCounter
  messages.value.push({ id, type, message })

  if (duration > 0) {
    setTimeout(() => {
      remove(id)
    }, duration)
  }

  return id
}

function remove(id: number) {
  const index = messages.value.findIndex(m => m.id === id)
  if (index > -1) {
    messages.value.splice(index, 1)
  }
}

function success(message: string, duration?: number) {
  return show('success', message, duration)
}

function error(message: string, duration?: number) {
  return show('error', message, duration)
}

function warning(message: string, duration?: number) {
  return show('warning', message, duration)
}

function info(message: string, duration?: number) {
  return show('info', message, duration)
}

defineExpose({ success, error, warning, info, show, remove })
</script>

<template>
  <Teleport to="body">
    <div class="toast-container">
      <TransitionGroup name="toast">
        <div
          v-for="msg in messages"
          :key="msg.id"
          class="toast"
          :class="`toast-${msg.type}`"
        >
          <span class="toast-icon">
            {{ msg.type === 'success' ? '✓' : msg.type === 'error' ? '✕' : msg.type === 'warning' ? '!' : 'ℹ' }}
          </span>
          <span class="toast-message">{{ msg.message }}</span>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.toast {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px;
  border-radius: 6px;
  color: #fff;
  font-size: 14px;
  min-width: 200px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.toast-icon {
  font-weight: bold;
  font-size: 16px;
}

.toast-success {
  background: linear-gradient(135deg, #52c41a 0%, #73d13d 100%);
}

.toast-error {
  background: linear-gradient(135deg, #ff4d4f 0%, #ff7875 100%);
}

.toast-warning {
  background: linear-gradient(135deg, #faad14 0%, #ffc53d 100%);
}

.toast-info {
  background: linear-gradient(135deg, #1890ff 0%, #40a9ff 100%);
}

.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(100%);
}

.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

.toast-move {
  transition: transform 0.3s ease;
}
</style>
