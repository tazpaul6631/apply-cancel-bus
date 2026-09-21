<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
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
import { detectDeviceShell, isNative, type DeviceShell } from '@/adapters/platform'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const sync = useSyncStore()
const settings = useSettingsStore()
const auth = useAuthStore()
const open = ref(false)
const shell = ref<DeviceShell>(detectDeviceShell())
const platformIsNative = computed(isNative)
const isDrawer = computed(() => shell.value !== 'web' || platformIsNative.value)

function refreshShell() {
  shell.value = detectDeviceShell()
}

function closeSidebar() {
  open.value = false
}

function toggleSidebar() {
  open.value = !open.value
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeSidebar()
}

onMounted(() => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
  window.removeEventListener('keydown', onKeydown)
})

watch(isDrawer, (drawer) => {
  if (drawer) closeSidebar()
})

watch(() => route.fullPath, () => {
  if (isDrawer.value) closeSidebar()
})

const links = computed(() => [
  { to: '/', icon: 'pi pi-home', label: t('nav.dashboard') },
  { to: '/users', icon: 'pi pi-users', label: t('nav.users') },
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
    acceptIcon: 'pi pi-sign-out',
    acceptClass: 'p-button-danger',
    rejectClass: 'p-button-secondary',
    acceptProps: {
      raised: true,
      ripple: false,
      icon: 'pi pi-sign-out',
    },
    rejectProps: {
      text: true,
      raised: false,
      ripple: false,
    },
    accept: async () => {
      await auth.logout()
      await router.replace({ name: 'login' })
    },
    reject: async () => {
      confirm.close()
    },
  })
}
</script>

<template>
  <div class="shell" :class="{ drawer: isDrawer }">
    <div v-if="isDrawer && open" class="sidebar-backdrop" @click="closeSidebar" />
    <aside class="sidebar" :class="{ open }" @click.stop>
      <button v-if="isDrawer" type="button" class="brand brand-btn" @click="closeSidebar">
        <img class="brand-mark" src="/logo-icon.jpg" :alt="t('app.name')" />
        <div>
          <h1>{{ t('app.name') }}</h1>
          <p>{{ settings.current.companyName }}</p>
        </div>
      </button>
      <div v-else class="brand">
        <img class="brand-mark" src="/logo-icon.jpg" :alt="t('app.name')" />
        <div>
          <h1>{{ t('app.name') }}</h1>
          <p>{{ settings.current.companyName }}</p>
        </div>
      </div>
      <RouterLink v-for="link in links" :key="link.to" :to="link.to" class="nav-link" @click="closeSidebar">
        <i :class="link.icon" />
        <span>{{ link.label }}</span>
        <Badge v-if="link.to === '/sync' && sync.pending" :value="sync.pending" severity="warning" />
      </RouterLink>
    </aside>
    <div class="main">
      <header class="topbar">
        <div class="topbar-start">
          <Button class="menu-btn" raised icon="pi pi-bars" :ripple="false" :aria-label="t('nav.menu')"
            @click="toggleSidebar" />
          <strong class="topbar-title">{{ title }}</strong>
        </div>
        <div class="topbar-end">
          <LocaleSelect :compact="shell === 'mobile'" />
          <NetworkBadge v-if="platformIsNative" />
          <Button icon="pi pi-sign-out" raised :ripple="false" :aria-label="t('auth.logout')" @click="logout" />
        </div>
      </header>
      <section class="content">
        <RouterView />
      </section>
      <AppFooter />
    </div>
  </div>
</template>
