import { contextBridge, ipcRenderer } from 'electron'

const api = {
  db: {
    query: (sql: string, params?: any[]) => ipcRenderer.invoke('db:query', sql, params),
    execute: (sql: string, params?: any[]) => ipcRenderer.invoke('db:execute', sql, params),
    transaction: (operations: Array<{ sql: string; params?: any[] }>) =>
      ipcRenderer.invoke('db:transaction', operations)
  },

  queue: {
    join: (data: any) => ipcRenderer.invoke('queue:join', data),
    call: (queueId?: number) => ipcRenderer.invoke('queue:call', queueId),
    skip: (queueId: number) => ipcRenderer.invoke('queue:skip', queueId),
    confirm: (queueId: number, technicianId: number) =>
      ipcRenderer.invoke('queue:confirm', queueId, technicianId),
    cancel: (queueId: number) => ipcRenderer.invoke('queue:cancel', queueId),
    list: () => ipcRenderer.invoke('queue:list'),
    history: (date?: string) => ipcRenderer.invoke('queue:history', date)
  },

  technician: {
    list: (status?: string) => ipcRenderer.invoke('technician:list', status),
    save: (data: any) => ipcRenderer.invoke('technician:save', data),
    delete: (id: number) => ipcRenderer.invoke('technician:delete', id),
    updateStatus: (id: number, status: string) =>
      ipcRenderer.invoke('technician:updateStatus', id, status),
    levels: () => ipcRenderer.invoke('technician:levels'),
    saveLevel: (data: any) => ipcRenderer.invoke('technician:saveLevel', data),
    deleteLevel: (id: number) => ipcRenderer.invoke('technician:deleteLevel', id),
    available: (serviceId?: number, levelId?: number) =>
      ipcRenderer.invoke('technician:available', serviceId, levelId),
    schedule: (technicianId: number, date: string) =>
      ipcRenderer.invoke('technician:schedule', technicianId, date),
    saveSchedule: (data: any) => ipcRenderer.invoke('technician:saveSchedule', data)
  },

  order: {
    list: (filters?: any) => ipcRenderer.invoke('order:list', filters),
    detail: (id: number) => ipcRenderer.invoke('order:detail', id),
    create: (data: any) => ipcRenderer.invoke('order:create', data),
    extend: (orderId: number, serviceId: number) =>
      ipcRenderer.invoke('order:extend', orderId, serviceId),
    cancel: (orderId: number, reason: string) =>
      ipcRenderer.invoke('order:cancel', orderId, reason),
    complete: (orderId: number) => ipcRenderer.invoke('order:complete', orderId),
    pay: (data: any) => ipcRenderer.invoke('order:pay', data)
  },

  service: {
    list: () => ipcRenderer.invoke('service:list'),
    save: (data: any) => ipcRenderer.invoke('service:save', data),
    delete: (id: number) => ipcRenderer.invoke('service:delete', id)
  },

  config: {
    get: (key: string) => ipcRenderer.invoke('config:get', key),
    save: (key: string, value: string, description?: string) =>
      ipcRenderer.invoke('config:save', key, value, description),
    all: () => ipcRenderer.invoke('config:all')
  },

  schedule: {
    list: (date?: string) => ipcRenderer.invoke('schedule:get', date),
    save: (data: any) => ipcRenderer.invoke('schedule:save', data)
  },

  report: {
    daily: (date?: string) => ipcRenderer.invoke('report:daily', date),
    technician: (startDate?: string, endDate?: string) =>
      ipcRenderer.invoke('report:technician', startDate, endDate),
    revenue: (days?: number) => ipcRenderer.invoke('report:revenue', days)
  },

  app: {
    showError: (title: string, message: string) =>
      ipcRenderer.invoke('app:showError', title, message),
    confirm: (title: string, message: string) =>
      ipcRenderer.invoke('app:confirm', title, message)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type ApiType = typeof api
