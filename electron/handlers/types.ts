export interface Technician {
  id: number
  name: string
  code: string
  phone?: string
  level_id: number
  status: 'available' | 'in_service' | 'break' | 'off'
  avatar?: string
  created_at: string
  updated_at: string
  level_name?: string
  level_code?: string
  base_price?: number
  commission_rate?: number
}

export interface TechnicianLevel {
  id: number
  name: string
  code: string
  base_price: number
  commission_rate: number
  sort_order: number
  created_at: string
}

export interface ServiceItem {
  id: number
  name: string
  code: string
  duration: number
  price: number
  description?: string
  created_at: string
}

export interface QueueItem {
  id: number
  queue_number: number
  customer_name?: string
  customer_phone?: string
  service_item_id: number
  technician_level_id?: number
  prefer_technician_id?: number
  status: 'waiting' | 'called' | 'confirmed' | 'skipped' | 'cancelled' | 'completed' | 'expired'
  skip_count: number
  called_at?: string
  current_technician_id?: number
  created_at: string
  service_name?: string
  service_duration?: number
  service_price?: number
  level_name?: string
  prefer_technician_name?: string
  current_technician_name?: string
  queue_number_display?: string
}

export interface ServiceOrder {
  id: number
  order_no: string
  customer_queue_id?: number
  customer_name?: string
  customer_phone?: string
  technician_id: number
  service_item_id: number
  start_time: string
  end_time: string
  original_end_time?: string
  actual_duration?: number
  price: number
  status: 'in_service' | 'completed' | 'cancelled' | 'paid'
  is_merged: number
  merged_order_ids?: string
  parent_order_id?: number
  cancel_reason?: string
  created_at: string
  technician_name?: string
  technician_code?: string
  service_name?: string
  service_duration?: number
  level_name?: string
  commission_rate?: number
  commission_amount?: number
  shop_revenue?: number
}

export interface Payment {
  id: number
  order_id: number
  amount: number
  payment_method: string
  technician_commission: number
  shop_revenue: number
  paid_at: string
}

export interface TimeSlot {
  start: string
  end: string
  orderId?: number
  orderNo?: string
  customerName?: string
  isMerged?: boolean
}
