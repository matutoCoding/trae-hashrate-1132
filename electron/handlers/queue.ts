import { runQuery, runExecute, runTransaction } from '../database'
import dayjs from 'dayjs'
import type { QueueItem } from './types'

function formatQueueNumber(prefix: string, number: number): string {
  return `${prefix}${number.toString().padStart(3, '0')}`
}

function getNextQueueNumber(prefix: string): number {
  const today = dayjs().format('YYYY-MM-DD')
  const result = runQuery(
    `SELECT COALESCE(MAX(queue_number), 0) as max_num 
     FROM customer_queue 
     WHERE DATE(created_at) = ? 
     AND queue_number IN (
       SELECT queue_number FROM customer_queue 
       WHERE SUBSTR(
         (SELECT value FROM system_config WHERE key = 'queue_prefix') || 
         CAST(queue_number AS TEXT), 1, 1) = ?
     )`,
    [today, prefix]
  )
  return (result[0]?.max_num || 0) + 1
}

function enrichQueueItem(item: any, prefix: string): QueueItem {
  return {
    ...item,
    queue_number_display: formatQueueNumber(prefix, item.queue_number)
  }
}

export async function joinQueue(_event: Electron.IpcMainInvokeEvent, data: {
  customer_name?: string
  customer_phone?: string
  service_item_id: number
  technician_level_id?: number
  prefer_technician_id?: number
}) {
  try {
    const configResult = runQuery("SELECT value FROM system_config WHERE key = 'queue_prefix'")
    const prefix = configResult[0]?.value || 'A'

    const nextNumber = getNextQueueNumber(prefix)

    const result = runExecute(
      `INSERT INTO customer_queue (
        queue_number, customer_name, customer_phone, 
        service_item_id, technician_level_id, prefer_technician_id,
        status, skip_count
      ) VALUES (?, ?, ?, ?, ?, ?, 'waiting', 0)`,
      [
        nextNumber,
        data.customer_name || null,
        data.customer_phone || null,
        data.service_item_id,
        data.technician_level_id || null,
        data.prefer_technician_id || null
      ]
    )

    const queueItem = runQuery(
      `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
              l.name as level_name,
              pt.name as prefer_technician_name
       FROM customer_queue q
       LEFT JOIN service_items s ON q.service_item_id = s.id
       LEFT JOIN technician_levels l ON q.technician_level_id = l.id
       LEFT JOIN technicians pt ON q.prefer_technician_id = pt.id
       WHERE q.id = ?`,
      [result.lastInsertRowid]
    )[0]

    return { success: true, data: enrichQueueItem(queueItem, prefix) }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

function findAvailableTechnician(
  _serviceId: number,
  levelId?: number,
  preferTechnicianId?: number
): any {
  if (preferTechnicianId) {
    const tech = runQuery(
      `SELECT t.*, l.name as level_name, l.code as level_code, l.base_price, l.commission_rate
       FROM technicians t
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE t.id = ? AND t.status = 'available'`,
      [preferTechnicianId]
    )[0]
    if (tech) return tech
  }

  const whereClauses: string[] = ["t.status = 'available'"]
  const params: any[] = []

  if (levelId) {
    whereClauses.push('t.level_id = ?')
    params.push(levelId)
  }

  const sql = `
    SELECT t.*, l.name as level_name, l.code as level_code, l.base_price, l.commission_rate
    FROM technicians t
    LEFT JOIN technician_levels l ON t.level_id = l.id
    ${whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : ''}
    ORDER BY 
      CASE WHEN t.id IN (
        SELECT DISTINCT technician_id FROM service_orders 
        WHERE DATE(created_at) = DATE('now')
      ) THEN 1 ELSE 0 END,
      l.sort_order,
      t.id
    LIMIT 1
  `

  return runQuery(sql, params)[0]
}

function isTechnicianBusy(technicianId: number, startTime: string, duration: number): boolean {
  const endTime = dayjs(startTime).add(duration, 'minute').format('YYYY-MM-DD HH:mm:ss')

  const conflicts = runQuery(
    `SELECT COUNT(*) as count FROM service_orders
     WHERE technician_id = ?
       AND status IN ('in_service')
       AND start_time < ?
       AND end_time > ?`,
    [technicianId, endTime, startTime]
  )

  return conflicts[0]?.count > 0
}

export async function callNext(_event: Electron.IpcMainInvokeEvent, queueId?: number) {
  try {
    let queueItem: any
    if (queueId) {
      queueItem = runQuery(
        `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
                l.name as level_name,
                pt.name as prefer_technician_name
         FROM customer_queue q
         LEFT JOIN service_items s ON q.service_item_id = s.id
         LEFT JOIN technician_levels l ON q.technician_level_id = l.id
         LEFT JOIN technicians pt ON q.prefer_technician_id = pt.id
         WHERE q.id = ? AND q.status IN ('waiting', 'called')`,
        [queueId]
      )[0]
    } else {
      queueItem = runQuery(
        `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
                l.name as level_name,
                pt.name as prefer_technician_name
         FROM customer_queue q
         LEFT JOIN service_items s ON q.service_item_id = s.id
         LEFT JOIN technician_levels l ON q.technician_level_id = l.id
         LEFT JOIN technicians pt ON q.prefer_technician_id = pt.id
         WHERE q.status = 'waiting'
         ORDER BY q.created_at, q.id
         LIMIT 1`
      )[0]
    }

    if (!queueItem) {
      return { success: false, error: '当前没有等待的客人' }
    }

    const technician = findAvailableTechnician(
      queueItem.service_item_id,
      queueItem.technician_level_id,
      queueItem.prefer_technician_id
    )

    const now = dayjs().format('YYYY-MM-DD HH:mm:ss')

    if (!technician) {
      runExecute(
        `UPDATE customer_queue 
         SET status = 'called', called_at = ?, current_technician_id = NULL
         WHERE id = ?`,
        [now, queueItem.id]
      )

      const updated = runQuery(
        `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
                l.name as level_name
         FROM customer_queue q
         LEFT JOIN service_items s ON q.service_item_id = s.id
         LEFT JOIN technician_levels l ON q.technician_level_id = l.id
         WHERE q.id = ?`,
        [queueItem.id]
      )[0]

      const configResult = runQuery("SELECT value FROM system_config WHERE key = 'queue_prefix'")
      const prefix = configResult[0]?.value || 'A'

      return {
        success: true,
        data: {
          queue: enrichQueueItem(updated, prefix),
          technician: null,
          message: '暂无空闲技师，请客人稍候或选择过号'
        }
      }
    }

    const busy = isTechnicianBusy(technician.id, now, queueItem.service_duration)
    if (busy) {
      return {
        success: false,
        error: `技师${technician.name}当前正忙，请选择过号`
      }
    }

    runExecute(
      `UPDATE customer_queue 
       SET status = 'called', called_at = ?, current_technician_id = ?
       WHERE id = ?`,
      [now, technician.id, queueItem.id]
    )

    const updated = runQuery(
      `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
              l.name as level_name,
              ct.name as current_technician_name
       FROM customer_queue q
       LEFT JOIN service_items s ON q.service_item_id = s.id
       LEFT JOIN technician_levels l ON q.technician_level_id = l.id
       LEFT JOIN technicians ct ON q.current_technician_id = ct.id
       WHERE q.id = ?`,
      [queueItem.id]
    )[0]

    const configResult = runQuery("SELECT value FROM system_config WHERE key = 'queue_prefix'")
    const prefix = configResult[0]?.value || 'A'

    return {
      success: true,
      data: {
        queue: enrichQueueItem(updated, prefix),
        technician,
        message: `请${updated.queue_number_display}号客人到前台，由${technician.name}技师为您服务`
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function skipCustomer(_event: Electron.IpcMainInvokeEvent, queueId: number) {
  try {
    const queueItem = runQuery(
      'SELECT * FROM customer_queue WHERE id = ?',
      [queueId]
    )[0]

    if (!queueItem) {
      return { success: false, error: '排队记录不存在' }
    }

    const configResult = runQuery("SELECT value FROM system_config WHERE key = 'max_skip_count'")
    const maxSkipCount = parseInt(configResult[0]?.value || '3')

    const newSkipCount = queueItem.skip_count + 1

    if (newSkipCount >= maxSkipCount) {
      runExecute(
        "UPDATE customer_queue SET status = 'expired', skip_count = ? WHERE id = ?",
        [newSkipCount, queueId]
      )
      return {
        success: true,
        data: {
          queueId,
          action: 'expired',
          skipCount: newSkipCount,
          message: `连续过号${newSkipCount}次，已自动作废`
        }
      }
    }

    const configResult2 = runQuery("SELECT value FROM system_config WHERE key = 'queue_prefix'")
    const prefix = configResult2[0]?.value || 'A'
    const today = dayjs().format('YYYY-MM-DD')
    const lastQueue = runQuery(
      `SELECT COALESCE(MAX(queue_number), 0) as max_num 
       FROM customer_queue 
       WHERE DATE(created_at) = ? 
       AND status IN ('waiting', 'called')`,
      [today]
    )[0]

    const newQueueNumber = lastQueue.max_num + 1

    runTransaction(() => {
      runExecute(
        "UPDATE customer_queue SET status = 'skipped' WHERE id = ?",
        [queueId]
      )

      runExecute(
        `INSERT INTO customer_queue (
          queue_number, customer_name, customer_phone, 
          service_item_id, technician_level_id, prefer_technician_id,
          status, skip_count
        ) SELECT ?, customer_name, customer_phone, service_item_id, 
                 technician_level_id, prefer_technician_id, 'waiting', ?
        FROM customer_queue WHERE id = ?`,
        [newQueueNumber, newSkipCount, queueId]
      )
    })

    const newQueueItem = runQuery(
      `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
              l.name as level_name,
              pt.name as prefer_technician_name
       FROM customer_queue q
       LEFT JOIN service_items s ON q.service_item_id = s.id
       LEFT JOIN technician_levels l ON q.technician_level_id = l.id
       LEFT JOIN technicians pt ON q.prefer_technician_id = pt.id
       WHERE q.queue_number = ? AND DATE(q.created_at) = ? AND q.status = 'waiting'
       ORDER BY q.id DESC LIMIT 1`,
      [newQueueNumber, today]
    )[0]

    return {
      success: true,
      data: {
        queueId,
        newQueueId: newQueueItem.id,
        action: 'requeue',
        skipCount: newSkipCount,
        maxSkipCount,
        newQueue: enrichQueueItem(newQueueItem, prefix),
        message: `过号成功，已重新排到队尾，当前过号次数：${newSkipCount}/${maxSkipCount}`
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function confirmService(
  _event: Electron.IpcMainInvokeEvent,
  queueId: number,
  technicianId: number
) {
  try {
    const queueItem = runQuery(
      `SELECT q.*, s.duration as service_duration, s.price as service_price,
              l.commission_rate
       FROM customer_queue q
       LEFT JOIN service_items s ON q.service_item_id = s.id
       LEFT JOIN technicians t ON q.current_technician_id = t.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE q.id = ? AND q.status = 'called'`,
      [queueId]
    )[0]

    if (!queueItem) {
      return { success: false, error: '排队记录不存在或状态不正确' }
    }

    const now = dayjs()
    const startTime = now.format('YYYY-MM-DD HH:mm:ss')
    const endTime = now.add(queueItem.service_duration, 'minute').format('YYYY-MM-DD HH:mm:ss')

    const orderNo = 'ZD' + now.format('YYYYMMDDHHmmss')

    let finalPrice = queueItem.service_price
    const levelConfig = runQuery(
      'SELECT base_price, commission_rate FROM technician_levels WHERE id = (SELECT level_id FROM technicians WHERE id = ?)',
      [technicianId]
    )[0]

    if (levelConfig && levelConfig.base_price > finalPrice) {
      finalPrice = levelConfig.base_price
    }

    const existingOrder = runQuery(
      `SELECT o.* FROM service_orders o
       WHERE o.technician_id = ? 
         AND o.status = 'in_service'
         AND o.customer_name IS NOT NULL
         AND o.customer_name = ?
         AND ABS(strftime('%s', o.end_time) - strftime('%s', ?)) < 60
       ORDER BY o.id DESC LIMIT 1`,
      [technicianId, queueItem.customer_name, startTime]
    )[0]

    let orderId: number
    let isMerged = false

    const mergeConfig = runQuery("SELECT value FROM system_config WHERE key = 'merge_same_customer'")
    const shouldMerge = mergeConfig[0]?.value === '1'

    if (shouldMerge && existingOrder) {
      runTransaction(() => {
        const mergedEndTime = dayjs(existingOrder.end_time)
          .add(queueItem.service_duration, 'minute')
          .format('YYYY-MM-DD HH:mm:ss')

        const mergedPrice = existingOrder.price + finalPrice
        const mergedIds = existingOrder.merged_order_ids
          ? existingOrder.merged_order_ids + ',' + queueId
          : String(queueId)

        runExecute(
          `UPDATE service_orders 
           SET end_time = ?, price = ?, is_merged = 1, merged_order_ids = ?
           WHERE id = ?`,
          [mergedEndTime, mergedPrice, mergedIds, existingOrder.id]
        )

        runExecute(
          "UPDATE customer_queue SET status = 'completed' WHERE id = ?",
          [queueId]
        )

        runExecute(
          "UPDATE technicians SET status = 'in_service' WHERE id = ?",
          [technicianId]
        )
      })

      orderId = existingOrder.id
      isMerged = true
    } else {
      runTransaction(() => {
        runExecute(
          `INSERT INTO service_orders (
            order_no, customer_queue_id, customer_name, customer_phone,
            technician_id, service_item_id, start_time, end_time,
            price, status, is_merged
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_service', 0)`,
          [
            orderNo,
            queueId,
            queueItem.customer_name,
            queueItem.customer_phone,
            technicianId,
            queueItem.service_item_id,
            startTime,
            endTime,
            finalPrice
          ]
        )

        runExecute(
          "UPDATE customer_queue SET status = 'confirmed' WHERE id = ?",
          [queueId]
        )

        runExecute(
          "UPDATE technicians SET status = 'in_service' WHERE id = ?",
          [technicianId]
        )
      })

      orderId = runQuery('SELECT last_insert_rowid() as id')[0].id
    }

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

    return {
      success: true,
      data: {
        order,
        isMerged,
        message: isMerged ? '已合并到同一客人的连续时段' : '服务已确认开始'
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function cancelQueueItem(_event: Electron.IpcMainInvokeEvent, queueId: number) {
  try {
    runExecute(
      "UPDATE customer_queue SET status = 'cancelled' WHERE id = ? AND status IN ('waiting', 'called')",
      [queueId]
    )
    return { success: true, data: { queueId } }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getQueueList() {
  try {
    const configResult = runQuery("SELECT value FROM system_config WHERE key = 'queue_prefix'")
    const prefix = configResult[0]?.value || 'A'

    const list = runQuery(
      `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
              l.name as level_name,
              pt.name as prefer_technician_name,
              ct.name as current_technician_name
       FROM customer_queue q
       LEFT JOIN service_items s ON q.service_item_id = s.id
       LEFT JOIN technician_levels l ON q.technician_level_id = l.id
       LEFT JOIN technicians pt ON q.prefer_technician_id = pt.id
       LEFT JOIN technicians ct ON q.current_technician_id = ct.id
       WHERE q.status IN ('waiting', 'called')
         AND DATE(q.created_at) = DATE('now')
       ORDER BY 
         CASE q.status WHEN 'called' THEN 0 ELSE 1 END,
         q.created_at, q.id`
    )

    return {
      success: true,
      data: list.map(item => enrichQueueItem(item, prefix))
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getQueueHistory(_event: Electron.IpcMainInvokeEvent, date?: string) {
  try {
    const configResult = runQuery("SELECT value FROM system_config WHERE key = 'queue_prefix'")
    const prefix = configResult[0]?.value || 'A'

    const queryDate = date || dayjs().format('YYYY-MM-DD')

    const list = runQuery(
      `SELECT q.*, s.name as service_name, s.duration as service_duration, s.price as service_price,
              l.name as level_name,
              pt.name as prefer_technician_name,
              ct.name as current_technician_name
       FROM customer_queue q
       LEFT JOIN service_items s ON q.service_item_id = s.id
       LEFT JOIN technician_levels l ON q.technician_level_id = l.id
       LEFT JOIN technicians pt ON q.prefer_technician_id = pt.id
       LEFT JOIN technicians ct ON q.current_technician_id = ct.id
       WHERE DATE(q.created_at) = ?
       ORDER BY q.created_at DESC, q.id DESC`,
      [queryDate]
    )

    return {
      success: true,
      data: list.map(item => enrichQueueItem(item, prefix))
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
