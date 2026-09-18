import { query, run } from '@/storage/database'
import type { AppSettings } from '@/types'
import { detectDeviceLocale } from '@/i18n'

const DEFAULTS: AppSettings = {
  apiUrl: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  companyName: 'SRC VIP',
  scaleBaudRate: 9600,
  bleServiceUuid: '',
  bleCharacteristicUuid: '',
  autoBackupMinutes: 15,
  locale: 'en',
}

export async function loadSettings(): Promise<AppSettings> {
  const rows = await query<{ key: string; value: string }>('SELECT key, value FROM settings')
  const map = Object.fromEntries(rows.map((row) => [row.key, row.value]))
  return {
    apiUrl: map.apiUrl || DEFAULTS.apiUrl,
    companyName: map.companyName || DEFAULTS.companyName,
    scaleBaudRate: Number(map.scaleBaudRate || DEFAULTS.scaleBaudRate),
    bleServiceUuid: map.bleServiceUuid || DEFAULTS.bleServiceUuid,
    bleCharacteristicUuid: map.bleCharacteristicUuid || DEFAULTS.bleCharacteristicUuid,
    autoBackupMinutes: Number(map.autoBackupMinutes || DEFAULTS.autoBackupMinutes),
    locale: map.locale || detectDeviceLocale(),
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const entries = Object.entries(settings)
  for (const [key, value] of entries) {
    await run(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`, [key, String(value)])
  }
}

export { DEFAULTS as defaultSettings }
