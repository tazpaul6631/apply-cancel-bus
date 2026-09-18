<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<template>
  <footer class="app-footer">
    <img class="app-footer-logo" src="/logo-company.png" :alt="t('app.name')" />
    <p>{{ t('footer.copyright') }}</p>
  </footer>
</template>
