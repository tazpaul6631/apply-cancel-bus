<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from '@/components/ui/AppButton.vue'
import DataTable from '@/components/ui/AppDataTable.vue'
import Column from '@/components/ui/AppColumn.vue'
import Tag from '@/components/ui/AppTag.vue'
import Message from '@/components/ui/AppMessage.vue'
import { storeToRefs } from 'pinia'
import { useScale } from '@/composables/useScale'
import { useHardwareStore } from '@/stores/hardware'
import { listScaleReadings } from '@/services/repositories/scale'
import { formatDateTime } from '@/utils/format'
import { canUseUsbSerial } from '@/adapters/usb'
import type { ScaleReading } from '@/types'

const { t } = useI18n()
const scale = useScale()
const hardware = useHardwareStore()
const { liveWeight, usbConnected, bleConnected } = storeToRefs(hardware)
const rows = ref<ScaleReading[]>([])
const error = ref('')

async function reload() {
  rows.value = await listScaleReadings()
}

onMounted(reload)

async function wrap(fn: () => Promise<unknown>) {
  error.value = ''
  try {
    await fn()
    await reload()
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  }
}
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ t('scale.subtitle') }}</h2>
    </div>
  </div>

  <div class="stat-grid">
    <div class="weight-box">
      <div>{{ t('scale.current') }}</div>
      <div class="kg">{{ liveWeight ? liveWeight.weight.toFixed(3) : '0.000' }}</div>
      <div>{{ liveWeight?.unit || 'kg' }} · {{ liveWeight?.source || t('scale.notConnected') }}</div>
      <Tag style="margin-top:8px" :value="liveWeight?.stable ? t('scale.stable') : t('scale.unstable')"
        :severity="liveWeight?.stable ? 'success' : 'warn'" />
    </div>
    <div class="panel">
      <p>USB Serial: {{ canUseUsbSerial() ? t('scale.usbReady') : t('scale.usbUnavailable') }}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <Button :label="t('scale.connectUsb')" icon="pi pi-link" :disabled="usbConnected"
          @click="wrap(scale.connectUsb)" />
        <Button :label="t('scale.connectBle')" icon="pi pi-bluetooth" :disabled="bleConnected"
          @click="wrap(scale.connectBle)" />
        <Button :label="t('scale.disconnect')" severity="secondary" @click="wrap(scale.disconnect)" />
        <Button :label="t('scale.capture')" icon="pi pi-save" @click="wrap(scale.capture)" />
      </div>
      <Message v-if="error" severity="warn" style="margin-top:12px">{{ error }}</Message>
      <p style="margin-top:12px">
        USB: {{ usbConnected ? t('scale.usbOn') : t('scale.usbOff') }} · BLE: {{ bleConnected ? t('scale.usbOn') :
          t('scale.usbOff') }}
      </p>
      <small>{{ t('scale.sppNote') }}</small>
    </div>
  </div>

  <div class="panel" style="margin-top:16px">
    <h3>{{ t('scale.history') }}</h3>
    <div class="table-wrap">
      <DataTable :value="rows" paginator :rows="10" scrollable>
        <Column field="weight" :header="t('scale.weight')" />
        <Column field="unit" :header="t('scale.unit')" />
        <Column :header="t('scale.stable')">
          <template #body="{ data }">{{ data.stable ? t('common.yes') : t('common.no') }}</template>
        </Column>
        <Column field="source" :header="t('scale.source')" />
        <Column field="raw" :header="t('scale.raw')" />
        <Column :header="t('scale.time')">
          <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
        </Column>
      </DataTable>
    </div>
  </div>
</template>
