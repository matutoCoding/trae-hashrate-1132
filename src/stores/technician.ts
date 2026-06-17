import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Technician, TechnicianLevel, ServiceItem, ApiResponse } from '../types'

export const useTechnicianStore = defineStore('technician', () => {
  const technicians = ref<Technician[]>([])
  const levels = ref<TechnicianLevel[]>([])
  const services = ref<ServiceItem[]>([])
  const loading = ref(false)

  const availableTechnicians = computed(() =>
    technicians.value.filter(t => t.status === 'available')
  )

  const inServiceTechnicians = computed(() =>
    technicians.value.filter(t => t.status === 'in_service')
  )

  async function fetchTechnicians(status?: string) {
    loading.value = true
    try {
      const result: ApiResponse<Technician[]> = await window.api.technician.list(status)
      if (result.success) {
        technicians.value = result.data || []
      }
    } catch (error) {
      console.error('获取技师列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  async function fetchLevels() {
    try {
      const result: ApiResponse<TechnicianLevel[]> = await window.api.technician.levels()
      if (result.success) {
        levels.value = result.data || []
      }
    } catch (error) {
      console.error('获取技师等级失败:', error)
    }
  }

  async function fetchServices() {
    try {
      const result: ApiResponse<ServiceItem[]> = await window.api.service.list()
      if (result.success) {
        services.value = result.data || []
      }
    } catch (error) {
      console.error('获取服务项目失败:', error)
    }
  }

  async function saveTechnician(data: any) {
    const result = await window.api.technician.save(data)
    if (result.success) {
      await fetchTechnicians()
    }
    return result
  }

  async function deleteTechnician(id: number) {
    const result = await window.api.technician.delete(id)
    if (result.success) {
      await fetchTechnicians()
    }
    return result
  }

  async function updateStatus(id: number, status: string) {
    const result = await window.api.technician.updateStatus(id, status)
    if (result.success) {
      await fetchTechnicians()
    }
    return result
  }

  async function saveLevel(data: any) {
    const result = await window.api.technician.saveLevel(data)
    if (result.success) {
      await fetchLevels()
    }
    return result
  }

  async function deleteLevel(id: number) {
    const result = await window.api.technician.deleteLevel(id)
    if (result.success) {
      await fetchLevels()
    }
    return result
  }

  async function saveService(data: any) {
    const result = await window.api.service.save(data)
    if (result.success) {
      await fetchServices()
    }
    return result
  }

  async function deleteService(id: number) {
    const result = await window.api.service.delete(id)
    if (result.success) {
      await fetchServices()
    }
    return result
  }

  async function fetchAvailableTechnicians(serviceId?: number, levelId?: number) {
    const result: ApiResponse<Technician[]> = await window.api.technician.available(serviceId, levelId)
    return result
  }

  async function loadAll() {
    await Promise.all([
      fetchTechnicians(),
      fetchLevels(),
      fetchServices()
    ])
  }

  return {
    technicians,
    levels,
    services,
    loading,
    availableTechnicians,
    inServiceTechnicians,
    fetchTechnicians,
    fetchLevels,
    fetchServices,
    saveTechnician,
    deleteTechnician,
    updateStatus,
    saveLevel,
    deleteLevel,
    saveService,
    deleteService,
    fetchAvailableTechnicians,
    loadAll
  }
})
