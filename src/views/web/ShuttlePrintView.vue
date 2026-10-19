<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Button from '@/components/ui/AppButton.vue'
import InputText from '@/components/ui/AppInputText.vue'
import Select from '@/components/ui/AppSelect.vue'
import Message from '@/components/ui/AppMessage.vue'
import Tag from '@/components/ui/AppTag.vue'
import DataTable from '@/components/ui/AppDataTable.vue'
import Column from '@/components/ui/AppColumn.vue'
import FloatLabel from '@/components/ui/AppFloatLabel.vue'
import ShuttleAgreementSheet from '@/components/shuttle/ShuttleAgreementSheet.vue'
import { detectDeviceShell, isNative, type DeviceShell } from '@/adapters/platform'
import {
  SHUTTLE_ROUTES,
  useShuttleStore,
  type ShuttleAgreement,
  type ShuttleAgreementMode,
} from '@/stores/shuttle'
import { formatDateTime } from '@/utils/format'

const { t } = useI18n()
const toast = useToast()
const shuttle = useShuttleStore()

const shell = ref<DeviceShell>(detectDeviceShell())
const selected = ref<ShuttleAgreement | null>(null)
const printedAt = ref<string | null>(null)
const q = ref('')
const modeFilter = ref<'all' | ShuttleAgreementMode>('all')
const routeFilter = ref<string>('')

const hrWebOnly = computed(() => !isNative() && shell.value === 'web')

const modeOptions = computed(() => [
  { label: t('shuttle.filterAll'), value: 'all' },
  { label: t('shuttle.listRegister'), value: 'register' },
  { label: t('shuttle.listCancel'), value: 'cancel' },
])

const routeOptions = computed(() => [
  { label: t('shuttle.filterAll'), value: t('shuttle.filterAll') },
  ...SHUTTLE_ROUTES.map((r) => ({ label: r, value: r })),
])

const filteredRows = computed(() => {
  const key = q.value.trim().toLowerCase()
  return shuttle.agreements.filter((a) => {
    if (modeFilter.value !== 'all' && a.mode !== modeFilter.value) return false
    if (routeFilter.value && a.route !== routeFilter.value) return false
    if (!key) return true
    return (
      a.name.toLowerCase().includes(key) ||
      a.cardId.toLowerCase().includes(key) ||
      a.dept.toLowerCase().includes(key) ||
      a.route.toLowerCase().includes(key)
    )
  })
})

function refreshShell() {
  shell.value = detectDeviceShell()
}

function onRowSelect(e: { data: ShuttleAgreement }) {
  selected.value = e.data
}

async function doPrint() {
  if (!selected.value) {
    toast.add({ severity: 'warn', summary: t('shuttle.printEmpty'), life: 2500 })
    return
  }
  if (!hrWebOnly.value) {
    toast.add({ severity: 'warn', summary: t('shuttle.printWebOnly'), life: 3000 })
    return
  }
  printedAt.value = new Date().toISOString()
  await nextTick()
  window.print()
}

watch(filteredRows, (rows) => {
  if (!selected.value) {
    if (rows[0]) selected.value = rows[0]
    return
  }
  if (!rows.some((r) => r.id === selected.value?.id)) {
    selected.value = rows[0] ?? null
  }
})

onMounted(() => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
  if (!selected.value && filteredRows.value[0]) selected.value = filteredRows.value[0]
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
})
</script>

<template>
  <div class="page-fill shuttle-history print:hidden">
    <Message v-if="!hrWebOnly" severity="warn" class="shrink-0">
      {{ t('shuttle.printWebOnly') }}
    </Message>

    <template v-else>
      <div class="shuttle-print-layout">
        <section class="shuttle-print-layout__table rounded-2xl border border-line bg-white p-3 shadow-panel">
          <div class="shuttle-print-filters mb-3 grid shrink-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            <FloatLabel>
              <InputText v-model="q" class="w-full sm:col-span-2 xl:col-span-1"
                :placeholder="t('shuttle.historySearch')" />
              <label for="q">{{ t('shuttle.historySearch') }}</label>
            </FloatLabel>
            <FloatLabel>
              <Select v-model="modeFilter" :options="modeOptions" option-label="label" option-value="value"
                class="w-full" :placeholder="t('shuttle.filterMode')" />
              <label for="modeFilter">{{ t('shuttle.filterMode') }}</label>
            </FloatLabel>
            <FloatLabel>
              <Select v-model="routeFilter" :options="routeOptions" option-label="label" option-value="value"
                class="w-full" :placeholder="t('shuttle.route')" />
              <label for="routeFilter">{{ t('shuttle.route') }}</label>
            </FloatLabel>
          </div>

          <div class="table-wrap-fill shuttle-print-table w-full max-w-full min-h-0">
            <DataTable v-model:selection="selected" :value="filteredRows" data-key="id" paginator :rows="20"
              :rows-per-page-options="[20, 50, 100]" striped-rows row-hover scrollable scroll-height="flex"
              selection-mode="single" :meta-key-selection="false" @row-select="onRowSelect">
              <Column field="mode" :header="t('shuttle.filterMode')" class="shuttle-col-mode">
                <template #body="{ data }">
                  <Tag :value="data.mode === 'register'
                    ? t('shuttle.printModeRegister')
                    : t('shuttle.printModeCancel')
                    " :severity="data.mode === 'register' ? 'success' : 'danger'" />
                </template>
              </Column>
              <Column field="name" :header="t('shuttle.fullName')" sortable class="shuttle-col-grow">
                <template #body="{ data }">
                  <span class="shuttle-cell-wrap">{{ data.name }}</span>
                </template>
              </Column>
              <Column field="cardId" :header="t('shuttle.cardId')" sortable class="shuttle-col-card">
                <template #body="{ data }">
                  <span class="shuttle-cell-nowrap">{{ data.cardId }}</span>
                </template>
              </Column>
              <Column field="dept" :header="t('shuttle.dept')" sortable class="shuttle-col-grow">
                <template #body="{ data }">
                  <span class="shuttle-cell-wrap">{{ data.dept }}</span>
                </template>
              </Column>
              <Column field="route" :header="t('shuttle.route')" sortable class="shuttle-col-route">
                <template #body="{ data }">
                  <span class="shuttle-cell-wrap">{{ data.route }}</span>
                </template>
              </Column>
              <Column field="signedAt" :header="t('shuttle.signedAt')" sortable class="shuttle-col-date">
                <template #body="{ data }">
                  <span class="shuttle-cell-nowrap">{{ formatDateTime(data.signedAt) }}</span>
                </template>
              </Column>
              <template #empty>
                <p class="m-0 py-6 text-center text-sm text-slate-400">
                  {{ t('shuttle.printEmpty') }}
                </p>
              </template>
            </DataTable>
          </div>
        </section>

        <aside class="shuttle-print-layout__preview rounded-2xl border border-line bg-white p-3 shadow-panel sm:p-4">
          <div class="shuttle-preview-toolbar mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <p class="m-0 text-sm font-semibold">{{ t('shuttle.printPreview') }}</p>
            <Button :label="t('shuttle.printBtn')" icon="pi pi-print" :ripple="false" :disabled="!selected"
              @click="doPrint" />
          </div>

          <div v-if="selected" class="shuttle-preview-pane">
            <ShuttleAgreementSheet :agreement="selected" preview />
          </div>
          <p v-else class="m-0 text-sm text-slate-400">{{ t('shuttle.printPickHint') }}</p>
        </aside>
      </div>
    </template>
  </div>

  <ShuttleAgreementSheet v-if="selected" :agreement="selected" :printed-at="printedAt" class="shuttle-print-root" />
</template>

<style scoped>
.shuttle-print-layout {
  display: grid;
  flex: 1;
  min-height: 0;
  gap: 0.75rem;
  grid-template-columns: 1fr;
  grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
}

@media (min-width: 1100px) {
  .shuttle-print-layout {
    grid-template-columns: minmax(0, 1fr) minmax(380px, 460px);
    grid-template-rows: minmax(0, 1fr);
  }
}

.shuttle-print-layout__table,
.shuttle-print-layout__preview {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.shuttle-preview-pane {
  flex: 1 1 0;
  min-height: 0;
  width: 100%;
  overflow: auto;
  border-radius: 0.75rem;
  background: #f1f5f9;
  padding: 0.75rem;
}

.shuttle-preview-pane :deep(.shuttle-sheet--preview) {
  display: block;
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  height: auto;
  aspect-ratio: unset;
  overflow: visible;
}

.shuttle-print-table :deep(.p-datatable-thead > tr > th),
.shuttle-print-table :deep(.p-datatable-tbody > tr > td) {
  vertical-align: top;
}

.shuttle-print-table :deep(.shuttle-col-mode) {
  width: 9rem;
  min-width: 9rem;
}

.shuttle-print-table :deep(.shuttle-col-card) {
  width: 6.5rem;
  min-width: 6rem;
}

.shuttle-print-table :deep(.shuttle-col-date) {
  width: 9rem;
  min-width: 8.5rem;
}

.shuttle-print-table :deep(.shuttle-col-grow) {
  min-width: 7rem;
}

.shuttle-print-table :deep(.shuttle-col-route) {
  min-width: 9rem;
}

.shuttle-cell-wrap {
  display: block;
  overflow-wrap: anywhere;
  word-break: break-word;
  line-height: 1.35;
  white-space: normal;
}

.shuttle-cell-nowrap {
  white-space: nowrap;
}
</style>

<style>
@media print {
  @page {
    size: A4 portrait;
    margin: 12mm;
  }

  body * {
    visibility: hidden !important;
  }

  .shuttle-print-root,
  .shuttle-print-root * {
    visibility: visible !important;
  }

  .shuttle-print-root {
    position: absolute !important;
    inset: 0 auto auto 0;
    width: 100%;
  }
}
</style>
