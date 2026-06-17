import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { ServiceOrder, Payment, ApiResponse } from '../types'

export const useOrderStore = defineStore('order', () => {
  const orders = ref<ServiceOrder[]>([])
  const currentOrder = ref<{ order: ServiceOrder; payment?: Payment } | null>(null)
  const loading = ref(false)

  const inServiceOrders = computed(() =>
    orders.value.filter(o => o.status === 'in_service')
  )

  const completedOrders = computed(() =>
    orders.value.filter(o => o.status === 'completed' || o.status === 'cancelled')
  )

  const paidOrders = computed(() =>
    orders.value.filter(o => o.status === 'paid')
  )

  async function fetchOrders(filters?: any) {
    loading.value = true
    try {
      const result: ApiResponse<ServiceOrder[]> = await window.api.order.list(filters)
      if (result.success) {
        orders.value = result.data || []
      }
    } catch (error) {
      console.error('获取订单列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  async function fetchOrderDetail(id: number) {
    try {
      const result: ApiResponse<{ order: ServiceOrder; payment?: Payment }> = await window.api.order.detail(id)
      if (result.success) {
        currentOrder.value = result.data || null
      }
      return result
    } catch (error) {
      console.error('获取订单详情失败:', error)
      throw error
    }
  }

  async function createOrder(data: any) {
    const result = await window.api.order.create(data)
    if (result.success) {
      await fetchOrders()
    }
    return result
  }

  async function extendOrder(orderId: number, serviceId: number) {
    const result = await window.api.order.extend(orderId, serviceId)
    if (result.success) {
      await fetchOrders()
    }
    return result
  }

  async function cancelOrder(orderId: number, reason: string) {
    const result = await window.api.order.cancel(orderId, reason)
    if (result.success) {
      await fetchOrders()
    }
    return result
  }

  async function completeOrder(orderId: number) {
    const result = await window.api.order.complete(orderId)
    if (result.success) {
      await fetchOrders()
    }
    return result
  }

  async function payOrder(data: { order_id: number; payment_method: string; amount?: number }) {
    const result = await window.api.order.pay(data)
    if (result.success) {
      await fetchOrders()
    }
    return result
  }

  return {
    orders,
    currentOrder,
    loading,
    inServiceOrders,
    completedOrders,
    paidOrders,
    fetchOrders,
    fetchOrderDetail,
    createOrder,
    extendOrder,
    cancelOrder,
    completeOrder,
    payOrder
  }
})
