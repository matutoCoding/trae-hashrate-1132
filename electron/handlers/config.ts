import { runQuery, runExecute } from '../database'

export async function getConfig(_event: Electron.IpcMainInvokeEvent, key: string) {
  try {
    const result = runQuery(
      'SELECT value FROM system_config WHERE key = ?',
      [key]
    )
    return { success: true, data: result[0]?.value }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function saveConfig(
  _event: Electron.IpcMainInvokeEvent,
  key: string,
  value: string,
  description?: string
) {
  try {
    const exists = runQuery('SELECT key FROM system_config WHERE key = ?', [key])
    if (exists.length > 0) {
      runExecute(
        'UPDATE system_config SET value = ?, description = COALESCE(?, description), updated_at = CURRENT_TIMESTAMP WHERE key = ?',
        [value, description, key]
      )
    } else {
      runExecute(
        'INSERT INTO system_config (key, value, description) VALUES (?, ?, ?)',
        [key, value, description]
      )
    }
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getAllConfig() {
  try {
    const result = runQuery('SELECT key, value, description FROM system_config ORDER BY key')
    const config: Record<string, string> = {}
    result.forEach((row: any) => {
      config[row.key] = row.value
    })
    return { success: true, data: config }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
