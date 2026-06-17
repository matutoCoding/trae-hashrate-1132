import { runQuery, runExecute, runTransaction } from '../database'
import dayjs from 'dayjs'
import type { ServiceOrder, ServiceItem } from './types'

function calculateCommission(price: number, commissionRate: number): {
  commission: number
  shopRevenue: number
} {
  const commission = Math.round(price * commissionRate * 100) / 100
  const shopRevenue = Math.round((price - commission) * 100) / 100
  return { commission, shopRevenue }
}

function enrichOrder(order: any): ServiceOrder {
  const result = { ...order }
  if (result.price && result.commission_rate) {
    const { commission, shopRevenue } = calculateCommission(result.price, result.commission_rate)
    result.commission_amount = commission
    result.shop_revenue = shopRevenue
  }
  return result
}

export async function getServiceList() {
  try {
    const list = runQuery(
      'SELECT * FROM service_items ORDER BY duration, price'
    ) as ServiceItem[]
    return { success: true, data: list }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function saveService(_event: Electron.IpcMainInvokeEvent, data: {
  id?: number
  name: string
  code: string
  duration: number
  price: number
  description?: string
}) {
  try {
    if (data.id) {
      runExecute(
        `UPDATE service_items 
         SET name = ?, code = ?, duration = ?, price = ?, description = ?
         WHERE id = ?`,
        [data.name, data.code, data.duration, data.price, data.description || null, data.id]
      )
      return { success: true, data: { id: data.id } }
    } else {
      const result = runExecute(
        `INSERT INTO service_items (name, code, duration, price, description)
         VALUES (?, ?, ?, ?, ?)`,
        [data.name, data.code, data.duration, data.price, data.description || null]
      )
      return { success: true, data: { id: result.lastInsertRowid } }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function deleteService(_event: Electron.IpcMainInvokeEvent, id: number) {
  try {
    const hasOrders = runQuery(
      'SELECT COUNT(*) as count FROM service_orders WHERE service_item_id = ?',
      [id]
    )[0]

    if (hasOrders.count > 0) {
      return { success: false, error: '该服务项目已有使用记录，无法删除' }
    }

    runExecute('DELETE FROM service_items WHERE id = ?', [id])
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getOrderList(_event: Electron.IpcMainInvokeEvent, filters?: {
  status?: string
  technician_id?: number
  start_date?: string
  end_date?: string
}) {
  try {
    const whereClauses: string[] = []
    const params: any[] = []

    if (filters?.status) {
      whereClauses.push('o.status = ?')
      params.push(filters.status)
    }

    if (filters?.technician_id) {
      whereClauses.push('o.technician_id = ?')
      params.push(filters.technician_id)
    }

    if (filters?.start_date) {
      whereClauses.push('DATE(o.start_time) >= ?')
      params.push(filters.start_date)
    }

    if (filters?.end_date) {
      whereClauses.push('DATE(o.start_time) <= ?')
      params.push(filters.end_date)
    }

    const sql = `
      SELECT o.*, t.name as technician_name, t.code as technician_code,
             s.name as service_name, s.duration as service_duration,
             l.name as level_name, l.commission_rate
      FROM service_orders o
      LEFT JOIN technicians t ON o.technician_id = t.id
      LEFT JOIN service_items s ON o.service_item_id = s.id
      LEFT JOIN technician_levels l ON t.level_id = l.id
      ${whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : ''}
      ORDER BY o.start_time DESC, o.id DESC
    `

    const list = runQuery(sql, params).map(enrichOrder)
    return { success: true, data: list }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getOrderDetail(_event: Electron.IpcMainInvokeEvent, id: number) {
  try {
    const order = runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [id]
    )[0]

    if (!order) {
      return { success: false, error: '订单不存在' }
    }

    const payment = runQuery(
      'SELECT * FROM payments WHERE order_id = ?',
      [id]
    )[0]

    return { success: true, data: { order: enrichOrder(order), payment } }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function createOrder(_event: Electron.IpcMainInvokeEvent, data: {
  customer_name?: string
  customer_phone?: string
  technician_id: number
  service_item_id: number
  start_time?: string
  duration?: number
}) {
  try {
    const service = runQuery(
      'SELECT * FROM service_items WHERE id = ?',
      [data.service_item_id]
    )[0]

    if (!service) {
      return { success: false, error: '服务项目不存在' }
    }

    const level = runQuery(
      'SELECT base_price, commission_rate FROM technician_levels WHERE id = (SELECT level_id FROM technicians WHERE id = ?)',
      [data.technician_id]
    )[0]

    const duration = data.duration || service.duration
    let price = service.price
    if (level && level.base_price > price) {
      price = level.base_price
    }

    const now = dayjs()
    const startTime = data.start_time || now.format('YYYY-MM-DD HH:mm:ss')
    const endTime = dayjs(startTime).add(duration, 'minute').format('YYYY-MM-DD HH:mm:ss')
    const orderNo = 'ZD' + now.format('YYYYMMDDHHmmss')

    runTransaction(() => {
      runExecute(
        `INSERT INTO service_orders (
          order_no, customer_name, customer_phone,
          technician_id, service_item_id, start_time, end_time,
          price, status, is_merged
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_service', 0)`,
        [
          orderNo,
          data.customer_name || null,
          data.customer_phone || null,
          data.technician_id,
          data.service_item_id,
          startTime,
          endTime,
          price
        ]
      )

      runExecute(
        "UPDATE technicians SET status = 'in_service' WHERE id = ?",
        [data.technician_id]
      )
    })

    const orderId = runQuery('SELECT last_insert_rowid() as id')[0].id
    const order = runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [orderId]
    )[0]

    return { success: true, data: enrichOrder(order) }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function extendOrder(
  _event: Electron.IpcMainInvokeEvent,
  orderId: number,
  serviceId: number
) {
  try {
    const order = runQuery(
      `SELECT o.*, s.duration as current_duration, s.price as current_price,
              l.commission_rate
       FROM service_orders o
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ? AND o.status = 'in_service'`,
      [orderId]
    )[0]

    if (!order) {
      return { success: false, error: '订单不存在或状态不正确' }
    }

    const extendService = runQuery(
      'SELECT * FROM service_items WHERE id = ?',
      [serviceId]
    )[0]

    if (!extendService) {
      return { success: false, error: '续钟服务项目不存在' }
    }

    const newEndTime = dayjs(order.end_time)
      .add(extendService.duration, 'minute')
      .format('YYYY-MM-DD HH:mm:ss')

    const newPrice = order.price + extendService.price
    const mergedIds = order.merged_order_ids
      ? order.merged_order_ids + ',' + serviceId
      : String(serviceId)

    runExecute(
      `UPDATE service_orders 
       SET end_time = ?, price = ?, is_merged = 1, merged_order_ids = ?,
           service_item_id = ?
       WHERE id = ?`,
      [newEndTime, newPrice, mergedIds, serviceId, orderId]
    )

    const updatedOrder = runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [orderId]
    )[0]

    return {
      success: true,
      data: enrichOrder(updatedOrder),
      message: `续钟成功，已合并为连续服务时段`
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function cancelOrder(
  _event: Electron.IpcMainInvokeEvent,
  orderId: number,
  reason: string
) {
  try {
    const order = runQuery(
      `SELECT o.*, s.duration as service_duration, s.price as service_price,
              l.commission_rate
       FROM service_orders o
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ? AND o.status = 'in_service'`,
      [orderId]
    )[0]

    if (!order) {
      return { success: false, error: '订单不存在或状态不正确' }
    }

    const now = dayjs()
    const startTime = dayjs(order.start_time)
    const minutesElapsed = now.diff(startTime, 'minute')

    let actualPrice = 0
    let actualDuration = 0
    let splitOrderId: number | null = null

    if (minutesElapsed > 0 && order.is_merged) {
      actualDuration = Math.min(minutesElapsed, order.service_duration)
      const pricePerMinute = order.service_price / order.service_duration
      actualPrice = Math.round(pricePerMinute * actualDuration * 100) / 100

      const remainingDuration = order.service_duration - actualDuration
      const remainingPrice = Math.round(pricePerMinute * remainingDuration * 100) / 100

      if (remainingDuration > 0 && remainingPrice > 0) {
        const newStartTime = now.format('YYYY-MM-DD HH:mm:ss')
        const newEndTime = dayjs(order.end_time).format('YYYY-MM-DD HH:mm:ss')
        const newOrderNo = 'ZD' + now.format('YYYYMMDDHHmmss')

        runTransaction(() => {
          runExecute(
            `UPDATE service_orders 
             SET end_time = ?, actual_duration = ?, price = ?, 
                 status = 'cancelled', cancel_reason = ?, is_merged = 0,
                 original_end_time = ?
             WHERE id = ?`,
            [
              newStartTime,
              actualDuration,
              actualPrice,
              reason,
              order.end_time,
              orderId
            ]
          )

          const result = runExecute(
            `INSERT INTO service_orders (
              order_no, customer_name, customer_phone,
              technician_id, service_item_id, start_time, end_time,
              price, status, is_merged, parent_order_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_service', 0, ?)`,
            [
              newOrderNo,
              order.customer_name,
              order.customer_phone,
              order.technician_id,
              order.service_item_id,
              newStartTime,
              newEndTime,
              remainingPrice,
              orderId
            ]
          )

          splitOrderId = result.lastInsertRowid as number
        })
      } else {
        runExecute(
          `UPDATE service_orders 
           SET actual_duration = ?, status = 'cancelled', cancel_reason = ?
           WHERE id = ?`,
          [actualDuration, reason, orderId]
        )
      }
    } else if (minutesElapsed > 0) {
      actualDuration = Math.min(minutesElapsed, order.service_duration)
      const pricePerMinute = order.service_price / order.service_duration
      actualPrice = Math.round(pricePerMinute * actualDuration * 100) / 100

      runExecute(
        `UPDATE service_orders 
         SET actual_duration = ?, price = ?, status = 'cancelled', cancel_reason = ?
         WHERE id = ?`,
        [actualDuration, actualPrice, reason, orderId]
      )
    } else {
      runExecute(
        `UPDATE service_orders 
         SET status = 'cancelled', cancel_reason = ?, actual_duration = 0, price = 0
         WHERE id = ?`,
        [reason, orderId]
      )
    }

    const hasOtherActive = runQuery(
      `SELECT COUNT(*) as count FROM service_orders 
       WHERE technician_id = ? AND status = 'in_service' AND id != ?`,
      [order.technician_id, orderId]
    )[0]

    if (hasOtherActive.count === 0) {
      runExecute(
        "UPDATE technicians SET status = 'available' WHERE id = ?",
        [order.technician_id]
      )
    }

    const updatedOrder = runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [orderId]
    )[0]

    const splitOrder = splitOrderId ? runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [splitOrderId]
    )[0] : null

    return {
      success: true,
      data: {
        order: enrichOrder(updatedOrder),
        splitOrder: splitOrder ? enrichOrder(splitOrder) : null,
        actualPrice,
        actualDuration,
        message: splitOrder
          ? '已取消服务，已服务部分按实际时长计费，剩余时段已拆分为新订单'
          : '服务已取消，已服务部分按实际时长计费'
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function completeOrder(_event: Electron.IpcMainInvokeEvent, orderId: number) {
  try {
    const order = runQuery(
      `SELECT o.*, s.duration as service_duration
       FROM service_orders o
       LEFT JOIN service_items s ON o.service_item_id = s.id
       WHERE o.id = ? AND o.status = 'in_service'`,
      [orderId]
    )[0]

    if (!order) {
      return { success: false, error: '订单不存在或状态不正确' }
    }

    const now = dayjs()
    const startTime = dayjs(order.start_time)
    const actualDuration = now.diff(startTime, 'minute')

    runExecute(
      `UPDATE service_orders 
       SET status = 'completed', actual_duration = ?, end_time = ?
       WHERE id = ?`,
      [actualDuration, now.format('YYYY-MM-DD HH:mm:ss'), orderId]
    )

    const hasOtherActive = runQuery(
      `SELECT COUNT(*) as count FROM service_orders 
       WHERE technician_id = ? AND status = 'in_service' AND id != ?`,
      [order.technician_id, orderId]
    )[0]

    if (hasOtherActive.count === 0) {
      runExecute(
        "UPDATE technicians SET status = 'available' WHERE id = ?",
        [order.technician_id]
      )
    }

    const updatedOrder = runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [orderId]
    )[0]

    return { success: true, data: enrichOrder(updatedOrder) }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function payOrder(_event: Electron.IpcMainInvokeEvent, data: {
  order_id: number
  payment_method: string
  amount?: number
}) {
  try {
    const order = runQuery(
      `SELECT o.*, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ? AND o.status IN ('completed', 'cancelled')`,
      [data.order_id]
    )[0]

    if (!order) {
      return { success: false, error: '订单不存在或状态不正确' }
    }

    const existingPayment = runQuery(
      'SELECT * FROM payments WHERE order_id = ?',
      [data.order_id]
    )[0]

    if (existingPayment) {
      return { success: false, error: '该订单已支付' }
    }

    const amount = data.amount || order.price
    const { commission, shopRevenue } = calculateCommission(amount, order.commission_rate || 0)

    runTransaction(() => {
      runExecute(
        `INSERT INTO payments (
          order_id, amount, payment_method, technician_commission, shop_revenue
        ) VALUES (?, ?, ?, ?, ?)`,
        [data.order_id, amount, data.payment_method, commission, shopRevenue]
      )

      runExecute(
        "UPDATE service_orders SET status = 'paid' WHERE id = ?",
        [data.order_id]
      )
    })

    const payment = runQuery(
      'SELECT * FROM payments WHERE order_id = ?',
      [data.order_id]
    )[0]

    const updatedOrder = runQuery(
      `SELECT o.*, t.name as technician_name, t.code as technician_code,
              s.name as service_name, s.duration as service_duration,
              l.name as level_name, l.commission_rate
       FROM service_orders o
       LEFT JOIN technicians t ON o.technician_id = t.id
       LEFT JOIN service_items s ON o.service_item_id = s.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE o.id = ?`,
      [data.order_id]
    )[0]

    return {
      success: true,
      data: {
        order: enrichOrder(updatedOrder),
        payment,
        commission,
        shopRevenue
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
