import { runQuery, runExecute } from '../database'
import type { Technician, TechnicianLevel } from './types'

export async function getTechnicianList(_event: Electron.IpcMainInvokeEvent, status?: string) {
  try {
    let sql = `
      SELECT t.*, l.name as level_name, l.code as level_code, 
             l.base_price, l.commission_rate
      FROM technicians t
      LEFT JOIN technician_levels l ON t.level_id = l.id
    `
    const params: any[] = []

    if (status) {
      sql += ' WHERE t.status = ?'
      params.push(status)
    }

    sql += ' ORDER BY l.sort_order, t.code'

    const list = runQuery(sql, params) as Technician[]
    return { success: true, data: list }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function saveTechnician(_event: Electron.IpcMainInvokeEvent, data: {
  id?: number
  name: string
  code: string
  phone?: string
  level_id: number
  status?: string
}) {
  try {
    if (data.id) {
      runExecute(
        `UPDATE technicians 
         SET name = ?, code = ?, phone = ?, level_id = ?, 
             status = COALESCE(?, status), updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [data.name, data.code, data.phone || null, data.level_id, data.status || null, data.id]
      )
      return { success: true, data: { id: data.id } }
    } else {
      const result = runExecute(
        `INSERT INTO technicians (name, code, phone, level_id, status)
         VALUES (?, ?, ?, ?, ?)`,
        [data.name, data.code, data.phone || null, data.level_id, data.status || 'available']
      )
      return { success: true, data: { id: result.lastInsertRowid } }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function deleteTechnician(_event: Electron.IpcMainInvokeEvent, id: number) {
  try {
    const hasOrders = runQuery(
      'SELECT COUNT(*) as count FROM service_orders WHERE technician_id = ?',
      [id]
    )[0]

    if (hasOrders.count > 0) {
      return { success: false, error: '该技师已有服务记录，无法删除' }
    }

    runExecute('DELETE FROM technicians WHERE id = ?', [id])
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function updateStatus(
  _event: Electron.IpcMainInvokeEvent,
  id: number,
  status: string
) {
  try {
    runExecute(
      'UPDATE technicians SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [status, id]
    )
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getLevels() {
  try {
    const list = runQuery(
      'SELECT * FROM technician_levels ORDER BY sort_order, id'
    ) as TechnicianLevel[]
    return { success: true, data: list }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function saveLevel(_event: Electron.IpcMainInvokeEvent, data: {
  id?: number
  name: string
  code: string
  base_price: number
  commission_rate: number
  sort_order?: number
}) {
  try {
    if (data.id) {
      runExecute(
        `UPDATE technician_levels 
         SET name = ?, code = ?, base_price = ?, commission_rate = ?, sort_order = ?
         WHERE id = ?`,
        [data.name, data.code, data.base_price, data.commission_rate, data.sort_order || 0, data.id]
      )
      return { success: true, data: { id: data.id } }
    } else {
      const result = runExecute(
        `INSERT INTO technician_levels (name, code, base_price, commission_rate, sort_order)
         VALUES (?, ?, ?, ?, ?)`,
        [data.name, data.code, data.base_price, data.commission_rate, data.sort_order || 0]
      )
      return { success: true, data: { id: result.lastInsertRowid } }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function deleteLevel(_event: Electron.IpcMainInvokeEvent, id: number) {
  try {
    const hasTechs = runQuery(
      'SELECT COUNT(*) as count FROM technicians WHERE level_id = ?',
      [id]
    )[0]

    if (hasTechs.count > 0) {
      return { success: false, error: '该等级下还有技师，无法删除' }
    }

    runExecute('DELETE FROM technician_levels WHERE id = ?', [id])
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getAvailableTechnicians(
  _event: Electron.IpcMainInvokeEvent,
  _serviceId?: number,
  levelId?: number
) {
  try {
    const whereClauses: string[] = ["t.status = 'available'"]
    const params: any[] = []

    if (levelId) {
      whereClauses.push('t.level_id = ?')
      params.push(levelId)
    }

    const sql = `
      SELECT t.*, l.name as level_name, l.code as level_code,
             l.base_price, l.commission_rate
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
    `

    const list = runQuery(sql, params) as Technician[]
    return { success: true, data: list }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getSchedule(
  _event: Electron.IpcMainInvokeEvent,
  technicianId: number,
  date: string
) {
  try {
    const schedule = runQuery(
      'SELECT * FROM work_schedules WHERE technician_id = ? AND date = ?',
      [technicianId, date]
    )[0]
    return { success: true, data: schedule }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function saveSchedule(_event: Electron.IpcMainInvokeEvent, data: {
  technician_id: number
  date: string
  shift_type: string
  start_time?: string
  end_time?: string
}) {
  try {
    const existing = runQuery(
      'SELECT id FROM work_schedules WHERE technician_id = ? AND date = ?',
      [data.technician_id, data.date]
    )[0]

    if (existing) {
      runExecute(
        `UPDATE work_schedules 
         SET shift_type = ?, start_time = ?, end_time = ?
         WHERE id = ?`,
        [data.shift_type, data.start_time || null, data.end_time || null, existing.id]
      )
    } else {
      runExecute(
        `INSERT INTO work_schedules (technician_id, date, shift_type, start_time, end_time)
         VALUES (?, ?, ?, ?, ?)`,
        [data.technician_id, data.date, data.shift_type, data.start_time || null, data.end_time || null]
      )
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
