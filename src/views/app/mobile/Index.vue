<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { platformName } from '@/adapters/platform'
import { useSettingsStore } from '@/stores/settings'

const { t } = useI18n()
const settings = useSettingsStore()
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ settings.current.companyName }} · {{ platformName() }}</h2>
    </div>
  </div>
  <div class="panel">
    <p>{{ t('shell.shared') }}</p>
  </div>
</template>
