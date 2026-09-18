<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import NetworkBadge from '@/components/layout/NetworkBadge.vue'
import { platformName } from '@/adapters/platform'
import { useSettingsStore } from '@/stores/settings'

const { t } = useI18n()
const settings = useSettingsStore()
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ t('nav.tablet') }}</h2>
      <p>{{ settings.current.companyName }} · {{ platformName() }}</p>
    </div>
    <NetworkBadge />
  </div>
  <div class="panel">
    <p>{{ t('shell.shared') }}</p>
  </div>
</template>
