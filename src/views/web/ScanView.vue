<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Button from '@/components/ui/AppButton.vue'
import InputText from '@/components/ui/AppInputText.vue'
import FloatLabel from '@/components/ui/AppFloatLabel.vue'
import DataTable from '@/components/ui/AppDataTable.vue'
import Column from '@/components/ui/AppColumn.vue'
import Message from '@/components/ui/AppMessage.vue'
import Tag from '@/components/ui/AppTag.vue'
import { useScan } from '@/composables/useScan'
import { listScanLogs } from '@/services/repositories/scans'
import { findProductByBarcode } from '@/services/repositories/products'
import { formatDateTime } from '@/utils/format'
import { nfcStatus, openNfcSettings } from '@/adapters/nfc'
import { detectDeviceShell, isNative, type DeviceShell } from '@/adapters/platform'
import type { Product, ScanLog } from '@/types'

const { t } = useI18n()
const toast = useToast()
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
const shell = ref<DeviceShell>(detectDeviceShell())
const compact = computed(() => shell.value === 'mobile')
const nfcLabel = computed(() => (nfcOn.value ? t('scan.nfcStop') : t('scan.nfcStart')))
const liveLabel = computed(() => (live.value ? t('scan.liveStop') : t('scan.liveStart')))
const paginatorTemplate = computed(() => {
  if (shell.value === 'mobile') return 'PrevPageLink CurrentPageReport NextPageLink'
  if (shell.value === 'tablet') return 'PrevPageLink PageLinks NextPageLink RowsPerPageDropdown'
  return 'FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport'
})
const pageReport = computed(() =>
  shell.value === 'mobile'
    ? '{first}-{last} / {totalRecords}'
    : 'Showing {first} to {last} of {totalRecords} entries',
)

function refreshShell() {
  shell.value = detectDeviceShell()
}

async function reload() {
  logs.value = await listScanLogs()
}

onMounted(async () => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
  nfc.value = await nfcStatus()
  await reload()
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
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

function nfcToast(summary: string) {
  toast.add({ severity: 'warn', summary, life: 3000, closable: false })
}

async function toggleNfc() {
  if (nfcOn.value) {
    await stopNfc()
    nfc.value = await nfcStatus()
    await reload()
    return
  }

  let status: string
  try {
    status = await nfcStatus()
  } catch {
    nfcToast(t('errors.noNfc'))
    return
  }
  nfc.value = status

  if (status === 'NO_NFC') {
    nfcToast(t('errors.noNfc'))
    return
  }

  if (status === 'NFC_DISABLED') {
    nfcToast(t('scan.nfcDisabled'))
    try {
      await openNfcSettings()
    } catch {
      // toast already shown
    }
    return
  }

  try {
    await startNfc()
    nfc.value = await nfcStatus()
    await reload()
  } catch (err) {
    nfcToast(err instanceof Error ? err.message : t('errors.noNfc'))
  }
}
</script>

<template>
  <div class="page-fill">
    <div class="page-head">
      <div>
        <h2>{{ t('scan.subtitle') }}</h2>
      </div>
    </div>

    <div class="stat-grid" style="margin-bottom:16px">
      <div class="panel">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          <Button v-if="isNative()" :label="compact ? undefined : t('scan.native')" icon="pi pi-camera"
            :aria-label="t('scan.native')" @click="doNative" />
          <Button :label="compact ? undefined : nfcLabel" icon="pi pi-wifi" :aria-label="nfcLabel" @click="toggleNfc" />
          <Button :label="compact ? undefined : liveLabel" icon="pi pi-video" :aria-label="liveLabel"
            @click="toggleLive" />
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
          <FloatLabel style="flex:1;min-width:8rem">
            <InputText id="manual-input" name="manual-input" v-model="manual" style="width:100%" />
            <label for="manual-input">{{ t('scan.manualPlaceholder') }}</label>
          </FloatLabel>
          <Button :label="t('common.save')" @click="saveManual" />
        </div>
      </div>
    </div>

    <div class="panel stat-span page-fill-panel">
      <h3>{{ t('scan.history') }}</h3>
      <div class="table-wrap table-wrap-fill">
        <DataTable :value="logs" paginator :rows="8" :rows-per-page-options="[5, 10, 20]" scrollable
          scroll-height="flex" :paginator-template="paginatorTemplate" :current-page-report-template="pageReport">
          <Column field="kind" :header="t('scan.kind')" />
          <Column field="value" :header="t('scan.value')" />
          <Column field="format" :header="t('scan.format')" />
          <Column :header="t('scan.time')">
            <template #body="{ data }">{{ formatDateTime(data.createdAt) }}</template>
          </Column>
          <template #empty>
            <div class="table-empty">
              <i class="pi pi-inbox" />
              <p class="table-empty-title">{{ t('scan.emptyTitle') }}</p>
              <p>{{ t('scan.emptyHint') }}</p>
            </div>
          </template>
        </DataTable>
      </div>
    </div>
  </div>
</template>
