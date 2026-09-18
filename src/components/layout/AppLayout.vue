<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import Badge from 'primevue/badge'
import { useConfirm } from 'primevue/useconfirm'
import NetworkBadge from '@/components/layout/NetworkBadge.vue'
import LocaleSelect from '@/components/layout/LocaleSelect.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import { useSyncStore } from '@/stores/sync'
import { useSettingsStore } from '@/stores/settings'
import { useAuthStore } from '@/stores/auth'
import { isNative } from '@/adapters/platform'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const sync = useSyncStore()
const settings = useSettingsStore()
const auth = useAuthStore()
const open = ref(false)
const platformIsNative = computed(isNative)

const links = computed(() => [
  { to: '/', icon: 'pi pi-home', label: t('nav.dashboard') },
  { to: '/products', icon: 'pi pi-box', label: t('nav.products') },
  { to: '/scan', icon: 'pi pi-qrcode', label: t('nav.scan') },
  { to: '/scale', icon: 'pi pi-sliders-h', label: t('nav.scale') },
  { to: '/hardware', icon: 'pi pi-wifi', label: t('nav.hardware') },
  { to: '/media', icon: 'pi pi-camera', label: t('nav.media') },
  { to: '/sync', icon: 'pi pi-sync', label: t('nav.sync') },
  { to: '/settings', icon: 'pi pi-cog', label: t('nav.settings') },
  { to: '/app/tablet', icon: 'pi pi-tablet', label: t('nav.tablet') },
  { to: '/app/mobile', icon: 'pi pi-mobile', label: t('nav.mobile') },
])

const title = computed(() => links.value.find((l) => l.to === route.path)?.label || t('app.name'))

function logout() {
  confirm.require({
    header: t('auth.logout'),
    message: t('auth.confirmLogout'),
    acceptLabel: t('auth.logout'),
    rejectLabel: t('common.cancel'),
    accept: async () => {
      await auth.logout()
      await router.replace({ name: 'login' })
    },
  })
}
</script>

<template>
  <div class="shell">
    <aside class="sidebar" :class="{ open }">
      <div class="brand">
        <img class="brand-mark" src="/logo-icon.jpg" :alt="t('app.name')" />
        <div>
          <h1>{{ t('app.name') }}</h1>
          <p>{{ settings.current.companyName }}</p>
        </div>
      </div>
      <RouterLink v-for="link in links" :key="link.to" :to="link.to" class="nav-link" @click="open = false">
        <i :class="link.icon" />
        <span>{{ link.label }}</span>
        <Badge v-if="link.to === '/sync' && sync.pending" :value="sync.pending" severity="warning" />
      </RouterLink>
    </aside>
    <div class="main">
      <header class="topbar">
        <div style="display:flex;align-items:center;gap:8px">
          <Button class="menu-btn" icon="pi pi-bars" text rounded @click="open = !open" />
          <strong>{{ title }}</strong>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <LocaleSelect />
          <NetworkBadge v-if="platformIsNative" />
          <Button icon="pi pi-sign-out" text rounded :aria-label="t('auth.logout')" @click="logout" />
        </div>
      </header>
      <section class="content">
        <RouterView />
      </section>
      <AppFooter />
    </div>
  </div>
</template>
