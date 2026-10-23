import dayjs from 'dayjs'

export function formatDateTime(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const parsed = typeof value === 'number' ? value : Date.parse(value)
  if (!parsed) return '—'
  return dayjs(parsed).format('DD/MM/YYYY HH:mm:ss')
}
