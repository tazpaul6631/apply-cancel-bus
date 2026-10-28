<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterView } from 'vue-router'
import { useI18n } from 'vue-i18n'
import LocaleSelect from '@/components/layout/LocaleSelect.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import { detectDeviceShell, type DeviceShell } from '@/adapters/platform'
import { useShuttleStore } from '@/stores/shuttle'

const { t } = useI18n({ useScope: 'global' })
const shuttle = useShuttleStore()
const shell = ref<DeviceShell>(detectDeviceShell())
const title = computed(() => {
  if (shuttle.flowStep === 'choice') return t('nav.manualSignature')
  return shuttle.agreementMode === 'cancel' ? t('nav.cancelSignature') : t('nav.signature')
})

function refreshShell() {
  shell.value = detectDeviceShell()
}

onMounted(() => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
})
</script>

<template>
  <div class="shell-wrap">
    <div class="shell shell--shuttle-only">
      <div class="shell-body shell-body--full">
        <div class="main">
          <header class="topbar">
            <div class="topbar-title text-cyan-700">
              <strong>{{ title }}</strong>
            </div>
            <div class="topbar-tools">
              <LocaleSelect :compact="shell === 'mobile'" />
            </div>
          </header>
          <section class="content">
            <RouterView />
          </section>
          <AppFooter />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shell--shuttle-only .shell-body--full {
  display: flex;
  grid-template-columns: none;
  padding: 0;
  gap: 0;
}

.shell--shuttle-only .main {
  width: 100%;
  max-width: 100%;
  flex: 1;
  min-width: 0;
}

.topbar-title {
  flex: 1;
  min-width: 0;
}

.topbar-title strong {
  display: block;
  font-size: 1.25rem;
  line-height: 1.3;
  white-space: normal;
  overflow-wrap: break-word;
}

.topbar-tools {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.5rem;
}
</style>
