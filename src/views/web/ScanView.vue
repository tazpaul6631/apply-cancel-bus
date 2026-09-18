<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Message from 'primevue/message'
import Tag from 'primevue/tag'
import { useScan } from '@/composables/useScan'
import { listScanLogs } from '@/services/repositories/scans'
import { findProductByBarcode } from '@/services/repositories/products'
import { formatDateTime } from '@/utils/format'
import { canNativeScan } from '@/adapters/barcode'
import { nfcStatus } from '@/adapters/nfc'
import type { Product, ScanLog } from '@/types'

const { t } = useI18n()
const {
  last,
  nfcOn,
  error,
  nativeScan,
  liveScan,
  stopLive,
  startNfc,
  stopNfc,
  remember,
} = useScan()
const logs = ref<ScanLog[]>([])
const product = ref<Product | null>(null)
const manual = ref('')
const nfc = ref('...')
const live = ref(false)

async function reload() {
  logs.value = await listScanLogs()
}

onMounted(async () => {
  nfc.value = await nfcStatus()
  await reload()
})

async function afterScan() {
  if (last.value) {
    product.value = await findProductByBarcode(last.value.value)
  }
  await reload()
}

async function toggleLive() {
  if (live.value) {
    await stopLive()
    live.value = false
    return
  }
  live.value = true
  await liveScan('live-scanner', async () => {
    await afterScan()
  })
}

async function doNative() {
  await nativeScan()
  await afterScan()
}

async function saveManual() {
  if (!manual.value.trim()) return
  await remember({ value: manual.value.trim(), format: 'MANUAL', kind: 'manual' })
  manual.value = ''
  await afterScan()
}

async function toggleNfc() {
  if (nfcOn.value) await stopNfc()
  else await startNfc()
  await reload()
}
</script>

<template>
  <div class="page-head">
    <div>
      <h2>{{ t('scan.title') }}</h2>
      <p>{{ t('scan.subtitle') }}</p>
    </div>
  </div>

  <div class="stat-grid" style="margin-bottom:16px">
    <div class="panel">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <Button v-if="canNativeScan()" :label="t('scan.native')" icon="pi pi-camera" @click="doNative" />
        <Button :label="live ? t('scan.liveStop') : t('scan.liveStart')" icon="pi pi-video" @click="toggleLive" />
        <Button :label="nfcOn ? t('scan.nfcStop') : t('scan.nfcStart')" icon="pi pi-wifi" @click="toggleNfc" />
      </div>
      <Message v-if="error" severity="warn">{{ error }}</Message>
      <p>{{ t('scan.nfcStatus') }}:
        <Tag :value="nfc" />
      </p>
      <div v-show="live" id="live-scanner" class="scanner-box" />
      <div v-if="last" class="panel" style="margin-top:12px;background:#f4faf7">
        <strong>{{ t('scan.result') }}:</strong> {{ last.value }}
        <div>{{ last.kind }} · {{ last.format }}</div>
        <div v-if="product">{{ t('scan.matched', { sku: product.sku, name: product.name }) }}</div>
        <div v-else>{{ t('scan.unmatched') }}</div>
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        <InputText id="manual-input" name="manual-input" v-model="manual" :placeholder="t('scan.manualPlaceholder')"
          style="flex:1;min-width:8rem" />
        <Button :label="t('common.save')" @click="saveManual" />
      </div>
    </div>
    <div class="panel stat-span">
      <h3>{{ t('scan.history') }}</h3>
      <div class="table-wrap">
        <DataTable :value="logs" paginator :rows="8" scrollable>
          <Column field="kind" :header="t('scan.kind')" />
          <Column field="value" :header="t('scan.value')" />
          <Column field="format" :header="t('scan.format')" />
          <Column :header="t('scan.time')">
            <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
          </Column>
        </DataTable>
      </div>
    </div>
  </div>
</template>
