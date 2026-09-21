<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import { useRouter, useRoute } from 'vue-router'
import ProgressSpinner from 'primevue/progressspinner'
import Message from 'primevue/message'
import Toast from 'primevue/toast'
import ConfirmDialog from 'primevue/confirmdialog'
import { initDatabase } from '@/storage/database'
import { useNetworkStore } from '@/stores/network'
import { useSettingsStore } from '@/stores/settings'
import { useSyncStore } from '@/stores/sync'
import { useAuthStore } from '@/stores/auth'
import { createBackup, watchAppPause } from '@/services/backup'
import { applyLocale, normalizeLocale } from '@/i18n'
import { homePathForShell, isNative } from '@/adapters/platform'

const { t } = useI18n()
const toast = useToast()
const router = useRouter()
const route = useRoute()
const ready = ref(false)
const error = ref('')
let backupTimer: ReturnType<typeof setInterval> | null = null

onMounted(async () => {
  try {
    await initDatabase()
    await useNetworkStore().init()
    const settings = useSettingsStore()
    await settings.load()
    applyLocale(normalizeLocale(settings.current.locale))
    await useSyncStore().refresh()
    const auth = useAuthStore()
    await auth.load()
    if (!auth.isLoggedIn && route.path !== '/login') {
      await router.replace({ name: 'login', query: { redirect: route.fullPath } })
    } else if (auth.isLoggedIn && route.path === '/login') {
      await router.replace(homePathForShell())
    }
    if (isNative()) {
      watchAppPause(() => {
        void createBackup().catch(() => undefined)
      })
      const minutes = settings.current.autoBackupMinutes
      if (minutes > 0) {
        backupTimer = setInterval(() => {
          void createBackup().catch(() => undefined)
        }, minutes * 60 * 1000)
      }
    }
    ready.value = true
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
    toast.add({ severity: 'error', summary: t('app.initError'), detail: error.value, life: 4000 })
  }
})

onUnmounted(() => {
  if (backupTimer) clearInterval(backupTimer)
})
</script>

<template>
  <Toast />
  <ConfirmDialog :closable="false" />
  <div v-if="!ready" class="app-boot">
    <ProgressSpinner />
    <div>{{ t('app.booting') }}</div>
    <Message v-if="error" severity="error">{{ error }}</Message>
  </div>
  <router-view v-else />
</template>
