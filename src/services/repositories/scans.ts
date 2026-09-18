import { query, run } from '@/storage/database'
import type { ScanKind, ScanLog } from '@/types'
import { createId, now } from '@/utils/id'

interface ScanRow {
  id: string
  kind: ScanKind
  value: string
  format: string | null
  created_at: number
}

function mapScan(row: ScanRow): ScanLog {
  return {
    id: row.id,
    kind: row.kind,
    value: row.value,
    format: row.format,
    createdAt: row.created_at,
  }
}

export async function addScanLog(input: {
  kind: ScanKind
  value: string
  format?: string | null
}): Promise<ScanLog> {
  const item: ScanLog = {
    id: createId(),
    kind: input.kind,
    value: input.value,
    format: input.format ?? null,
    createdAt: now(),
  }
  await run(
    `INSERT INTO scan_logs (id, kind, value, format, created_at) VALUES (?, ?, ?, ?, ?)`,
    [item.id, item.kind, item.value, item.format, item.createdAt],
  )
  return item
}

export async function listScanLogs(limit = 100): Promise<ScanLog[]> {
  const rows = await query<ScanRow>(
    `SELECT * FROM scan_logs ORDER BY created_at DESC LIMIT ?`,
    [limit],
  )
  return rows.map(mapScan)
}

export async function countScans(): Promise<number> {
  const rows = await query<{ c: number }>('SELECT COUNT(*) as c FROM scan_logs')
  return Number(rows[0]?.c ?? 0)
}
