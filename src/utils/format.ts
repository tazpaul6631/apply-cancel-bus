import dayjs from 'dayjs'

export function formatDateTime(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const parsed = typeof value === 'number' ? value : Date.parse(value)
  if (!parsed) return '—'
  return dayjs(parsed).format('DD/MM/YYYY HH:mm:ss')
}

/** Current Vietnam time as ISO, e.g. 2026-10-27T12:51:27.622+07:00 */
export function vietnamNowIso(date = new Date()): string {
  return new Date(date.getTime() + 7 * 3600000).toISOString().replace('Z', '+07:00')
}
