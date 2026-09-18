import { defineStore } from 'pinia'
import { ref } from 'vue'
import { countOutbox } from '@/services/repositories/outbox'
import { query } from '@/storage/database'

export const useSyncStore = defineStore('sync', () => {
  const pending = ref(0)
  const lastSyncAt = ref<number | null>(null)
  const lastBackupAt = ref<number | null>(null)
  const syncing = ref(false)
  const backingUp = ref(false)
  const message = ref('')

  async function refresh() {
    pending.value = await countOutbox()
    const syncRow = await query<{ value: string }>(`SELECT value FROM settings WHERE key = 'lastSyncAt'`)
    const backupRow = await query<{ value: string }>(`SELECT value FROM settings WHERE key = 'lastBackupAt'`)
    lastSyncAt.value = syncRow[0] ? Number(syncRow[0].value) : null
    lastBackupAt.value = backupRow[0] ? Number(backupRow[0].value) : null
  }

  return {
    pending,
    lastSyncAt,
    lastBackupAt,
    syncing,
    backingUp,
    message,
    refresh,
  }
})
