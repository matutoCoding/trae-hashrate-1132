import { runQuery, runExecute } from '../database'
import dayjs from 'dayjs'

export async function getScheduleList(_event: Electron.IpcMainInvokeEvent, date?: string) {
  try {
    const queryDate = date || dayjs().format('YYYY-MM-DD')

    const list = runQuery(
      `SELECT ws.*, t.name as technician_name, t.code as technician_code,
              l.name as level_name
       FROM work_schedules ws
       LEFT JOIN technicians t ON ws.technician_id = t.id
       LEFT JOIN technician_levels l ON t.level_id = l.id
       WHERE ws.date = ?
       ORDER BY l.sort_order, t.code`,
      [queryDate]
    )

    return { success: true, data: list }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function saveScheduleItem(_event: Electron.IpcMainInvokeEvent, data: {
  id?: number
  technician_id: number
  date: string
  shift_type: string
  start_time?: string
  end_time?: string
}) {
  try {
    if (data.id) {
      runExecute(
        `UPDATE work_schedules 
         SET shift_type = ?, start_time = ?, end_time = ?
         WHERE id = ?`,
        [data.shift_type, data.start_time || null, data.end_time || null, data.id]
      )
    } else {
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
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
