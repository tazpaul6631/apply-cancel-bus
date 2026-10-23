<script setup lang="ts">
import Toast from 'primevue/toast'
import { applyLocale, normalizeLocale } from '@/i18n'

const savedLocale = normalizeLocale(localStorage.getItem('src-vip-locale'))
applyLocale(savedLocale)
</script>

<template>
  <Toast :pt="{ closeButton: { style: { display: 'none' } } }" position="top-center" />
  <router-view />
</template>
