import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { QueueItem, ApiResponse } from '../types'

export const useQueueStore = defineStore('queue', () => {
  const queueList = ref<QueueItem[]>([])
  const loading = ref(false)
  const currentCalled = ref<QueueItem | null>(null)

  const waitingCount = computed(() => 
    queueList.value.filter(q => q.status === 'waiting').length
  )

  const calledCount = computed(() => 
    queueList.value.filter(q => q.status === 'called').length
  )

  async function fetchQueueList() {
    loading.value = true
    try {
      const result: ApiResponse<QueueItem[]> = await window.api.queue.list()
      if (result.success) {
        queueList.value = result.data || []
      }
    } catch (error) {
      console.error('获取排队列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  async function joinQueue(data: {
    customer_name?: string
    customer_phone?: string
    service_item_id: number
    technician_level_id?: number
    prefer_technician_id?: number
  }) {
    const result: ApiResponse<QueueItem> = await window.api.queue.join(data)
    if (result.success) {
      await fetchQueueList()
    }
    return result
  }

  async function callNext(queueId?: number) {
    const result = await window.api.queue.call(queueId)
    if (result.success && result.data) {
      currentCalled.value = result.data.queue
      await fetchQueueList()
    }
    return result
  }

  async function skipCustomer(queueId: number) {
    const result = await window.api.queue.skip(queueId)
    if (result.success) {
      await fetchQueueList()
    }
    return result
  }

  async function confirmService(queueId: number, technicianId: number) {
    const result = await window.api.queue.confirm(queueId, technicianId)
    if (result.success) {
      currentCalled.value = null
      await fetchQueueList()
    }
    return result
  }

  async function cancelQueueItem(queueId: number) {
    const result = await window.api.queue.cancel(queueId)
    if (result.success) {
      await fetchQueueList()
    }
    return result
  }

  function clearCurrentCalled() {
    currentCalled.value = null
  }

  return {
    queueList,
    loading,
    currentCalled,
    waitingCount,
    calledCount,
    fetchQueueList,
    joinQueue,
    callNext,
    skipCustomer,
    confirmService,
    cancelQueueItem,
    clearCurrentCalled
  }
})
