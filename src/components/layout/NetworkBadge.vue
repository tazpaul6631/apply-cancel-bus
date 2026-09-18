<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import Tag from 'primevue/tag'
import { useNetworkStore } from '@/stores/network'

const { t } = useI18n()
const network = useNetworkStore()
const { online, connectionType } = storeToRefs(network)
</script>

<template>
  <Tag
    class="network-badge"
    :severity="online ? 'success' : 'danger'"
    :value="`${online ? t('common.online') : t('common.offline')} · ${connectionType}`"
  />
</template>
