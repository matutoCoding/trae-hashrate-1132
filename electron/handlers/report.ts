import { runQuery } from '../database'
import dayjs from 'dayjs'

export async function getDailyReport(_event: Electron.IpcMainInvokeEvent, date?: string) {
  try {
    const queryDate = date || dayjs().format('YYYY-MM-DD')

    const stats = runQuery(
      `SELECT 
        (SELECT COUNT(*) FROM customer_queue WHERE DATE(created_at) = ? AND status != 'cancelled') as total_customers,
        (SELECT COUNT(*) FROM customer_queue WHERE DATE(created_at) = ? AND status = 'expired') as expired_customers,
        (SELECT COUNT(*) FROM customer_queue WHERE DATE(created_at) = ? AND status = 'skipped') as skipped_customers,
        (SELECT COUNT(*) FROM service_orders WHERE DATE(start_time) = ? AND status IN ('completed', 'paid', 'cancelled')) as total_orders,
        (SELECT COUNT(*) FROM service_orders WHERE DATE(start_time) = ? AND status = 'cancelled') as cancelled_orders,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE DATE(paid_at) = ?) as total_revenue,
        (SELECT COALESCE(SUM(technician_commission), 0) FROM payments WHERE DATE(paid_at) = ?) as total_commission,
        (SELECT COALESCE(SUM(shop_revenue), 0) FROM payments WHERE DATE(paid_at) = ?) as total_shop_revenue,
        (SELECT COUNT(*) FROM service_orders WHERE DATE(start_time) = ? AND is_merged = 1) as merged_orders`,
      [queryDate, queryDate, queryDate, queryDate, queryDate, queryDate, queryDate, queryDate, queryDate]
    )[0]

    const technicianStats = runQuery(
      `SELECT t.id, t.name, t.code, l.name as level_name,
              COUNT(DISTINCT o.id) as order_count,
              COALESCE(SUM(p.amount), 0) as total_revenue,
              COALESCE(SUM(p.technician_commission), 0) as total_commission
       FROM technicians t
       LEFT JOIN technician_levels l ON t.level_id = l.id
       LEFT JOIN service_orders o ON t.id = o.technician_id AND DATE(o.start_time) = ?
       LEFT JOIN payments p ON o.id = p.order_id
       GROUP BY t.id, t.name, t.code, l.name
       ORDER BY total_revenue DESC`,
      [queryDate]
    )

    const serviceStats = runQuery(
      `SELECT s.id, s.name, s.duration, s.price,
              COUNT(o.id) as order_count,
              COALESCE(SUM(p.amount), 0) as total_revenue
       FROM service_items s
       LEFT JOIN service_orders o ON s.id = o.service_item_id AND DATE(o.start_time) = ?
       LEFT JOIN payments p ON o.id = p.order_id
       GROUP BY s.id, s.name, s.duration, s.price
       ORDER BY order_count DESC`,
      [queryDate]
    )

    return {
      success: true,
      data: {
        date: queryDate,
        stats,
        technicianStats,
        serviceStats
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getTechnicianReport(
  _event: Electron.IpcMainInvokeEvent,
  startDate?: string,
  endDate?: string
) {
  try {
    const start = startDate || dayjs().subtract(30, 'day').format('YYYY-MM-DD')
    const end = endDate || dayjs().format('YYYY-MM-DD')

    const list = runQuery(
      `SELECT t.id, t.name, t.code, l.name as level_name, l.commission_rate,
              COUNT(DISTINCT o.id) as total_orders,
              COUNT(DISTINCT CASE WHEN o.status IN ('completed', 'paid') THEN o.id END) as completed_orders,
              COUNT(DISTINCT CASE WHEN o.status = 'cancelled' THEN o.id END) as cancelled_orders,
              COALESCE(SUM(o.price), 0) as total_amount,
              COALESCE(SUM(p.amount), 0) as paid_amount,
              COALESCE(SUM(p.technician_commission), 0) as total_commission,
              COALESCE(SUM(o.actual_duration), 0) as total_service_minutes
       FROM technicians t
       LEFT JOIN technician_levels l ON t.level_id = l.id
       LEFT JOIN service_orders o ON t.id = o.technician_id 
         AND DATE(o.start_time) >= ? AND DATE(o.start_time) <= ?
       LEFT JOIN payments p ON o.id = p.order_id
       GROUP BY t.id, t.name, t.code, l.name, l.commission_rate
       ORDER BY total_commission DESC, total_orders DESC`,
      [start, end]
    )

    const summary = runQuery(
      `SELECT 
        COUNT(DISTINCT o.id) as total_orders,
        COALESCE(SUM(o.price), 0) as total_amount,
        COALESCE(SUM(p.amount), 0) as paid_amount,
        COALESCE(SUM(p.technician_commission), 0) as total_commission,
        COALESCE(SUM(p.shop_revenue), 0) as total_shop_revenue
       FROM service_orders o
       LEFT JOIN payments p ON o.id = p.order_id
       WHERE DATE(o.start_time) >= ? AND DATE(o.start_time) <= ?`,
      [start, end]
    )[0]

    return {
      success: true,
      data: {
        startDate: start,
        endDate: end,
        list,
        summary
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

export async function getRevenueTrend(_event: Electron.IpcMainInvokeEvent, days?: number) {
  try {
    const dayCount = days || 7
    const data: any[] = []

    for (let i = dayCount - 1; i >= 0; i--) {
      const date = dayjs().subtract(i, 'day').format('YYYY-MM-DD')
      const dayStats = runQuery(
        `SELECT 
          (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE DATE(paid_at) = ?) as revenue,
          (SELECT COALESCE(SUM(technician_commission), 0) FROM payments WHERE DATE(paid_at) = ?) as commission,
          (SELECT COALESCE(SUM(shop_revenue), 0) FROM payments WHERE DATE(paid_at) = ?) as shop_revenue,
          (SELECT COUNT(*) FROM payments WHERE DATE(paid_at) = ?) as order_count`,
        [date, date, date, date]
      )[0]

      data.push({
        date,
        ...dayStats
      })
    }

    return {
      success: true,
      data: {
        days: dayCount,
        list: data
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}
