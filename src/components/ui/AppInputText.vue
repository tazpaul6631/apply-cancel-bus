<script setup lang="ts">
import InputText from 'primevue/inputtext'

defineOptions({ inheritAttrs: false })
</script>

<template>
  <InputText v-bind="$attrs" v-mask="$attrs.mask" />
</template>
