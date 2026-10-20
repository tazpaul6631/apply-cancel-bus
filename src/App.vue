<script setup lang="ts">
import Toast from 'primevue/toast'
import { applyLocale, normalizeLocale } from '@/i18n'

const savedLocale = normalizeLocale(localStorage.getItem('src-vip-locale'))
applyLocale(savedLocale)
</script>

<template>
  <Toast :breakpoints="{ '767px': { width: '100%', right: '0', left: '0' } }"
    :pt="{ closeButton: { style: { display: 'none' } } }" />
  <router-view />
</template>
