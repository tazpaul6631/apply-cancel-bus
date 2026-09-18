<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import FloatLabel from 'primevue/floatlabel'
import Button from 'primevue/button'
import Message from 'primevue/message'
import { createLoginSchema } from '@/schemas/login'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'
import LocaleSelect from '@/components/layout/LocaleSelect.vue'
import { detectDeviceShell, homePathForShell, type DeviceShell } from '@/adapters/platform'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const settings = useSettingsStore()
const submitting = ref(false)
const credentialError = ref('')
const shell = ref<DeviceShell>(detectDeviceShell())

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

const { defineField, handleSubmit, errors, validateField } = useForm({
  validationSchema: computed(() => {
    void locale.value
    return toTypedSchema(createLoginSchema())
  }),
  initialValues: { username: '', password: '' },
  validateOnMount: false,
})

const [username, usernameAttrs] = defineField('username', { validateOnModelUpdate: true })
const [password, passwordAttrs] = defineField('password', { validateOnModelUpdate: true })

function clearCredentialError() {
  if (credentialError.value) credentialError.value = ''
}

const submit = handleSubmit(async (values) => {
  credentialError.value = ''
  submitting.value = true
  try {
    const ok = await auth.login(values.username, values.password)
    if (!ok) {
      credentialError.value = t('auth.invalid')
      return
    }
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const target = redirect.startsWith('/') && !redirect.startsWith('/login')
      ? redirect
      : homePathForShell()
    await router.replace(target)
  } finally {
    submitting.value = false
  }
})
</script>

<template>
  <div class="login-page" :data-shell="shell">
    <section class="login-brand">
      <img class="brand-mark brand-mark-lg" src="/logo-icon.jpg" :alt="t('app.name')" />
      <h1>{{ t('app.name') }}</h1>
      <p>{{ settings.current.companyName }}</p>
      <p class="login-shell-label">{{ t(`nav.${shell}`) }}</p>
    </section>

    <form class="login-card panel" @submit.prevent="submit">
      <div class="login-card-head">
        <div class="login-card-title">
          <h2>{{ t('auth.login') }}</h2>
        </div>

        <div class="login-toolbar">
          <img class="app-footer-logo" src="/logo-company.png" :alt="t('app.name')" />
          <LocaleSelect :compact="shell === 'mobile'" />
        </div>
      </div>

      <div class="login-card-field">
        <FloatLabel variant="on">
          <InputText id="username" v-model="username" v-bind="usernameAttrs" :invalid="Boolean(errors.username)"
            autocomplete="username" style="width:100%" @update:model-value="clearCredentialError" />
          <label for="username">{{ t('auth.username') }}</label>
        </FloatLabel>
        <small class="p-error">{{ errors.username }}</small>
      </div>
      <div class="login-card-field">
        <FloatLabel variant="on">
          <Password input-id="password" v-model="password" v-bind="passwordAttrs" :invalid="Boolean(errors.password)"
            :feedback="false" toggle-mask autocomplete="current-password" :input-style="{ width: '100%' }"
            style="width:100%" @blur="void validateField('password')" @update:model-value="clearCredentialError" />
          <label for="password">{{ t('auth.password') }}</label>
        </FloatLabel>
        <small class="p-error">{{ errors.password }}</small>
      </div>

      <Message v-if="credentialError" severity="error" class="login-card-error">{{ credentialError }}</Message>
      <Button type="submit" :label="t('auth.login')" icon="pi pi-sign-in" :loading="submitting" />
      <p class="login-copyright">{{ t('footer.copyright') }}</p>
    </form>
  </div>
</template>
