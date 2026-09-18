import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { AppSettings } from '@/types'
import { defaultSettings, loadSettings, saveSettings } from '@/services/repositories/settings'

export const useSettingsStore = defineStore('settings', () => {
  const current = ref<AppSettings>({ ...defaultSettings })
  const loaded = ref(false)

  async function load() {
    current.value = await loadSettings()
    loaded.value = true
  }

  async function update(patch: Partial<AppSettings>) {
    current.value = { ...current.value, ...patch }
    await saveSettings(current.value)
  }

  return { current, loaded, load, update }
})
