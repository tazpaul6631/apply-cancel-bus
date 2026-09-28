<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import Button from '@/components/ui/AppButton.vue'
import Badge from 'primevue/badge'
import Tag from '@/components/ui/AppTag.vue'
import LocaleSelect from '@/components/layout/LocaleSelect.vue'
import UserMenu from '@/components/layout/UserMenu.vue'
import AppFooter from '@/components/layout/AppFooter.vue'
import { useSyncStore } from '@/stores/sync'
import { useSettingsStore } from '@/stores/settings'
import { detectDeviceShell, isNative, type DeviceShell } from '@/adapters/platform'

const { t } = useI18n()
const route = useRoute()
const sync = useSyncStore()
const { fromApiRunning, fromApiBatch, fromApiTotal } = storeToRefs(sync)
const settings = useSettingsStore()
const open = ref(false)
const collapsed = ref(true)
const hoverOpen = ref(false)
const shell = ref<DeviceShell>(detectDeviceShell())
const platformIsNative = computed(isNative)
const isDrawer = computed(() => shell.value !== 'web' || platformIsNative.value)
const webIconRail = computed(() => !isDrawer.value && collapsed.value)
const showBackdrop = computed(() => (isDrawer.value && open.value) || (webIconRail.value && hoverOpen.value))
const localeSelect = ref<{ hide?: () => void }>()
const userMenu = ref<{ hide?: () => void }>()
let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null

function dismissChromePopups() {
  localeSelect.value?.hide?.()
  userMenu.value?.hide?.()
}

function refreshShell() {
  shell.value = detectDeviceShell()
}

function clearHoverTimer() {
  if (!hoverCloseTimer) return
  clearTimeout(hoverCloseTimer)
  hoverCloseTimer = null
}

function canHoverExpand() {
  return webIconRail.value && window.matchMedia('(hover: hover) and (pointer: fine)').matches
}

function closeSidebar() {
  open.value = false
  hoverOpen.value = false
  clearHoverTimer()
}

function toggleSidebar() {
  if (isDrawer.value) {
    open.value = !open.value
    return
  }
  hoverOpen.value = false
  collapsed.value = !collapsed.value
}

function onSidebarEnter() {
  if (!canHoverExpand()) return
  clearHoverTimer()
  dismissChromePopups()
  hoverOpen.value = true
}

function onSidebarLeave() {
  if (!canHoverExpand()) return
  clearHoverTimer()
  hoverCloseTimer = setTimeout(() => {
    hoverOpen.value = false
  }, 160)
}

function onBackdrop() {
  closeSidebar()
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
  clearHoverTimer()
})

watch(isDrawer, (drawer) => {
  if (drawer) closeSidebar()
})

watch(() => route.fullPath, () => {
  closeSidebar()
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
</script>

<template>
  <div class="shell-wrap">
    <div class="sidebar-backdrop" :class="{ show: showBackdrop }" :aria-hidden="!showBackdrop" @click="onBackdrop" />
    <div class="shell" :class="{ drawer: isDrawer, collapsed: webIconRail, 'sidebar-hover': webIconRail && hoverOpen }">
      <div class="shell-body">
        <div v-if="webIconRail" class="sidebar-rail-spacer" aria-hidden="true" />
        <aside class="sidebar" :class="{ open, hover: webIconRail && hoverOpen }" @mouseenter="onSidebarEnter"
          @mouseleave="onSidebarLeave" @click.stop>
          <RouterLink :to="{ name: 'dashboard' }" class="brand brand-btn"
            :title="hoverOpen ? undefined : t('nav.dashboard')" @click="closeSidebar">
            <img class="brand-mark" src="/logo-icon.jpg" :alt="t('app.name')" />
            <div>
              <h1>{{ t('app.name') }}</h1>
              <p>{{ settings.current.companyName }}</p>
            </div>
          </RouterLink>
          <nav class="sidebar-nav">
            <RouterLink v-for="link in links" :key="link.to" :to="link.to" class="nav-link"
              :title="hoverOpen ? undefined : link.label"
              @click="closeSidebar">
              <i :class="link.icon" />
              <span>{{ link.label }}</span>
              <Badge v-if="link.to === '/sync' && sync.pending" :value="sync.pending" severity="warning" />
            </RouterLink>
          </nav>
        </aside>
        <div class="main">
          <header class="topbar">
            <div class="topbar-start">
              <Button class="menu-btn" icon="pi pi-bars" :aria-label="t('nav.menu')" @click="toggleSidebar" />
              <strong class="topbar-title">{{ title }}</strong>
            </div>
            <div class="topbar-end">
              <Tag v-if="fromApiRunning" class="sync-from-api-badge" severity="info"
                :value="t('dashboard.syncFromApiRunning', { batch: fromApiBatch, n: fromApiTotal })" />
              <LocaleSelect ref="localeSelect" :compact="shell === 'mobile'" />
              <UserMenu ref="userMenu" :compact="shell === 'mobile'" />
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
