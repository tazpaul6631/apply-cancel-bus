<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Button from 'primevue/button'
import { useToast } from 'primevue/usetoast'
import { createSettingsSchema } from '@/schemas/settings'
import { useSettingsStore } from '@/stores/settings'
import { isNative, platformName } from '@/adapters/platform'
import { applyLocale, type AppLocale } from '@/i18n'
import LocaleSelect from '@/components/layout/LocaleSelect.vue'

const { t, locale } = useI18n()
const toast = useToast()
const settings = useSettingsStore()

const { defineField, handleSubmit, errors } = useForm({
  validationSchema: computed(() => {
    void locale.value
    return toTypedSchema(createSettingsSchema())
  }),
  initialValues: { ...settings.current, locale: settings.current.locale as AppLocale },
})

const [apiUrl, apiUrlAttrs] = defineField('apiUrl')
const [companyName, companyNameAttrs] = defineField('companyName')
const [scaleBaudRate, baudAttrs] = defineField('scaleBaudRate')
const [bleServiceUuid, svcAttrs] = defineField('bleServiceUuid')
const [bleCharacteristicUuid, charAttrs] = defineField('bleCharacteristicUuid')
const [autoBackupMinutes, backupAttrs] = defineField('autoBackupMinutes')

const submit = handleSubmit(async (values) => {
  applyLocale(values.locale)
  await settings.update(values)
  toast.add({ severity: 'success', summary: t('settings.saved'), life: 2000 })
})
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ t('settings.title') }}</h2>
      <p>{{ t('settings.subtitle', { platform: platformName(), store: isNative() ? t('settings.nativeStore') : t('settings.webStore') }) }}</p>
    </div>
  </div>

  <form class="panel" style="max-width:640px;display:grid;gap:12px" @submit.prevent="submit">
    <div>
      <label>{{ t('settings.locale') }}</label>
      <div><LocaleSelect /></div>
    </div>
    <div>
      <label>{{ t('settings.company') }}</label>
      <InputText v-model="companyName" v-bind="companyNameAttrs" style="width:100%" />
      <small class="p-error">{{ errors.companyName }}</small>
    </div>
    <div>
      <label>{{ t('settings.apiUrl') }}</label>
      <InputText v-model="apiUrl" v-bind="apiUrlAttrs" style="width:100%" />
      <small class="p-error">{{ errors.apiUrl }}</small>
    </div>
    <div>
      <label>{{ t('settings.baud') }}</label>
      <InputNumber v-model="scaleBaudRate" v-bind="baudAttrs" :min="1200" :max="115200" style="width:100%" />
    </div>
    <div>
      <label>{{ t('settings.bleService') }}</label>
      <InputText v-model="bleServiceUuid" v-bind="svcAttrs" style="width:100%" />
    </div>
    <div>
      <label>{{ t('settings.bleChar') }}</label>
      <InputText v-model="bleCharacteristicUuid" v-bind="charAttrs" style="width:100%" />
    </div>
    <div>
      <label>{{ t('settings.autoBackup') }}</label>
      <InputNumber v-model="autoBackupMinutes" v-bind="backupAttrs" :min="0" :max="180" style="width:100%" />
    </div>
    <Button type="submit" :label="t('common.save')" icon="pi pi-save" />
  </form>
</template>
