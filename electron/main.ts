import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import path from 'path'
import { getDatabase, runQuery, runExecute, runTransaction } from './database'
import {
  queueHandlers,
  technicianHandlers,
  orderHandlers,
  configHandlers,
  scheduleHandlers,
  reportHandlers
} from './handlers'

let mainWindow: BrowserWindow | null = null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    },
    title: '足浴派钟系统'
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  getDatabase()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

function registerIpcHandlers() {
  ipcMain.handle('db:query', (_event, sql: string, params?: any[]) => {
    try {
      return { success: true, data: runQuery(sql, params) }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('db:execute', (_event, sql: string, params?: any[]) => {
    try {
      const result = runExecute(sql, params)
      return { success: true, data: { lastInsertRowid: result.lastInsertRowid, changes: result.changes } }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('db:transaction', async (_event, operations: Array<{ sql: string; params?: any[] }>) => {
    try {
      runTransaction(() => {
        for (const op of operations) {
          runExecute(op.sql, op.params)
        }
      })
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('queue:join', queueHandlers.joinQueue)
  ipcMain.handle('queue:call', queueHandlers.callNext)
  ipcMain.handle('queue:skip', queueHandlers.skipCustomer)
  ipcMain.handle('queue:confirm', queueHandlers.confirmService)
  ipcMain.handle('queue:cancel', queueHandlers.cancelQueueItem)
  ipcMain.handle('queue:list', queueHandlers.getQueueList)
  ipcMain.handle('queue:history', queueHandlers.getQueueHistory)

  ipcMain.handle('technician:list', technicianHandlers.getTechnicianList)
  ipcMain.handle('technician:save', technicianHandlers.saveTechnician)
  ipcMain.handle('technician:delete', technicianHandlers.deleteTechnician)
  ipcMain.handle('technician:updateStatus', technicianHandlers.updateStatus)
  ipcMain.handle('technician:levels', technicianHandlers.getLevels)
  ipcMain.handle('technician:saveLevel', technicianHandlers.saveLevel)
  ipcMain.handle('technician:deleteLevel', technicianHandlers.deleteLevel)
  ipcMain.handle('technician:available', technicianHandlers.getAvailableTechnicians)
  ipcMain.handle('technician:schedule', technicianHandlers.getSchedule)
  ipcMain.handle('technician:saveSchedule', technicianHandlers.saveSchedule)

  ipcMain.handle('order:list', orderHandlers.getOrderList)
  ipcMain.handle('order:detail', orderHandlers.getOrderDetail)
  ipcMain.handle('order:create', orderHandlers.createOrder)
  ipcMain.handle('order:extend', orderHandlers.extendOrder)
  ipcMain.handle('order:cancel', orderHandlers.cancelOrder)
  ipcMain.handle('order:complete', orderHandlers.completeOrder)
  ipcMain.handle('order:pay', orderHandlers.payOrder)

  ipcMain.handle('service:list', orderHandlers.getServiceList)
  ipcMain.handle('service:save', orderHandlers.saveService)
  ipcMain.handle('service:delete', orderHandlers.deleteService)

  ipcMain.handle('config:get', configHandlers.getConfig)
  ipcMain.handle('config:save', configHandlers.saveConfig)
  ipcMain.handle('config:all', configHandlers.getAllConfig)

  ipcMain.handle('schedule:get', scheduleHandlers.getScheduleList)
  ipcMain.handle('schedule:save', scheduleHandlers.saveScheduleItem)

  ipcMain.handle('report:daily', reportHandlers.getDailyReport)
  ipcMain.handle('report:technician', reportHandlers.getTechnicianReport)
  ipcMain.handle('report:revenue', reportHandlers.getRevenueTrend)

  ipcMain.handle('app:showError', (_event, title: string, message: string) => {
    dialog.showErrorBox(title, message)
  })

  ipcMain.handle('app:confirm', (_event, title: string, message: string) => {
    return dialog.showMessageBox(mainWindow!, {
      type: 'question',
      buttons: ['取消', '确定'],
      defaultId: 1,
      title,
      message
    }).then(result => result.response === 1)
  })
}
