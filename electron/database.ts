import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'
import fs from 'fs'

let db: Database.Database | null = null

export function getDatabase(): Database.Database {
  if (db) return db

  const userDataPath = app.getPath('userData')
  const dbPath = path.join(userDataPath, 'foot-massage.db')

  const isNewDb = !fs.existsSync(dbPath)
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  if (isNewDb) {
    initDatabase(db)
  }

  return db
}

function initDatabase(db: Database.Database) {
  const transaction = db.transaction(() => {
    db.exec(`
      CREATE TABLE technicians (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code TEXT UNIQUE NOT NULL,
        phone TEXT,
        level_id INTEGER NOT NULL,
        status TEXT DEFAULT 'available',
        avatar TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (level_id) REFERENCES technician_levels(id)
      );

      CREATE TABLE technician_levels (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code TEXT UNIQUE NOT NULL,
        base_price REAL NOT NULL,
        commission_rate REAL NOT NULL,
        sort_order INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE service_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code TEXT UNIQUE NOT NULL,
        duration INTEGER NOT NULL,
        price REAL NOT NULL,
        description TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE customer_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        queue_number INTEGER NOT NULL,
        customer_name TEXT,
        customer_phone TEXT,
        service_item_id INTEGER NOT NULL,
        technician_level_id INTEGER,
        prefer_technician_id INTEGER,
        status TEXT DEFAULT 'waiting',
        skip_count INTEGER DEFAULT 0,
        called_at TEXT,
        current_technician_id INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (service_item_id) REFERENCES service_items(id),
        FOREIGN KEY (technician_level_id) REFERENCES technician_levels(id),
        FOREIGN KEY (prefer_technician_id) REFERENCES technicians(id),
        FOREIGN KEY (current_technician_id) REFERENCES technicians(id)
      );

      CREATE TABLE service_orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_no TEXT UNIQUE NOT NULL,
        customer_queue_id INTEGER,
        customer_name TEXT,
        customer_phone TEXT,
        technician_id INTEGER NOT NULL,
        service_item_id INTEGER NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        original_end_time TEXT,
        actual_duration INTEGER,
        price REAL NOT NULL,
        status TEXT DEFAULT 'in_service',
        is_merged INTEGER DEFAULT 0,
        merged_order_ids TEXT,
        parent_order_id INTEGER,
        cancel_reason TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (customer_queue_id) REFERENCES customer_queue(id),
        FOREIGN KEY (technician_id) REFERENCES technicians(id),
        FOREIGN KEY (service_item_id) REFERENCES service_items(id)
      );

      CREATE TABLE payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        payment_method TEXT NOT NULL,
        technician_commission REAL NOT NULL,
        shop_revenue REAL NOT NULL,
        paid_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES service_orders(id)
      );

      CREATE TABLE system_config (
        key TEXT PRIMARY KEY,
        value TEXT,
        description TEXT,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE work_schedules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        technician_id INTEGER NOT NULL,
        date TEXT NOT NULL,
        shift_type TEXT NOT NULL,
        start_time TEXT,
        end_time TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (technician_id) REFERENCES technicians(id),
        UNIQUE(technician_id, date)
      );

      CREATE INDEX idx_queue_status ON customer_queue(status);
      CREATE INDEX idx_queue_called ON customer_queue(called_at);
      CREATE INDEX idx_order_technician ON service_orders(technician_id);
      CREATE INDEX idx_order_time ON service_orders(start_time, end_time);
      CREATE INDEX idx_order_status ON service_orders(status);
      CREATE INDEX idx_payment_date ON payments(paid_at);
    `)

    const insertConfig = db.prepare(
      'INSERT INTO system_config (key, value, description) VALUES (?, ?, ?)'
    )
    insertConfig.run('max_skip_count', '3', '最大过号次数，超过自动作废')
    insertConfig.run('queue_prefix', 'A', '排队号前缀')
    insertConfig.run('auto_call_next', '1', '是否自动叫下一位')
    insertConfig.run('merge_same_customer', '1', '是否合并同一客人的连续时段')

    const insertLevel = db.prepare(
      'INSERT INTO technician_levels (name, code, base_price, commission_rate, sort_order) VALUES (?, ?, ?, ?, ?)'
    )
    insertLevel.run('初级技师', 'junior', 198, 0.3, 1)
    insertLevel.run('中级技师', 'intermediate', 298, 0.35, 2)
    insertLevel.run('高级技师', 'senior', 398, 0.4, 3)
    insertLevel.run('金牌技师', 'gold', 498, 0.45, 4)

    const insertService = db.prepare(
      'INSERT INTO service_items (name, code, duration, price, description) VALUES (?, ?, ?, ?, ?)'
    )
    insertService.run('经典足浴', 'classic', 60, 198, '60分钟经典足浴服务')
    insertService.run('养生足浴', 'health', 90, 298, '90分钟养生足浴服务')
    insertService.run('至尊足浴', 'supreme', 120, 398, '120分钟至尊足浴服务')
    insertService.run('泰式按摩', 'thai', 90, 398, '90分钟泰式全身按摩')

    const insertTech = db.prepare(
      'INSERT INTO technicians (name, code, phone, level_id, status) VALUES (?, ?, ?, ?, ?)'
    )
    insertTech.run('张小红', 'T001', '13800138001', 1, 'available')
    insertTech.run('李美丽', 'T002', '13800138002', 2, 'available')
    insertTech.run('王芳芳', 'T003', '13800138003', 2, 'available')
    insertTech.run('刘晓燕', 'T004', '13800138004', 3, 'available')
    insertTech.run('陈思思', 'T005', '13800138005', 3, 'available')
    insertTech.run('赵雅琴', 'T006', '13800138006', 4, 'available')
    insertTech.run('孙梦婷', 'T007', '13800138007', 4, 'available')
    insertTech.run('周婷婷', 'T008', '13800138008', 1, 'break')
  })

  transaction()
}

export function runQuery<T = any>(sql: string, params: any[] = []): T[] {
  const db = getDatabase()
  return db.prepare(sql).all(...params) as T[]
}

export function runExecute(sql: string, params: any[] = []): Database.RunResult {
  const db = getDatabase()
  return db.prepare(sql).run(...params)
}

export function runTransaction(callback: () => void) {
  const db = getDatabase()
  const transaction = db.transaction(callback)
  transaction()
}
