<script setup lang="ts">
import DataTable from 'primevue/datatable'

defineOptions({ inheritAttrs: false })
</script>

<template>
  <DataTable v-bind="$attrs">
    <slot />
    <template v-if="$slots.empty" #empty>
      <slot name="empty" />
    </template>
  </DataTable>
</template>
