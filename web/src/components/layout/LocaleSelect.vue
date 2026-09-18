<script setup lang="ts">
import Select from 'primevue/select'
import { useI18n } from 'vue-i18n'
import { applyLocale, SUPPORTED_LOCALES, type AppLocale } from '@/i18n'
import { useSettingsStore } from '@/stores/settings'

const { locale } = useI18n()
const settings = useSettingsStore()

async function change(code: AppLocale) {
  applyLocale(code)
  await settings.update({ locale: code })
}
</script>

<template>
  <Select
    :model-value="locale"
    :options="[...SUPPORTED_LOCALES]"
    option-label="label"
    option-value="code"
    :aria-label="$t('common.language')"
    style="min-width: 9.5rem"
    @update:model-value="change"
  />
</template>
