<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Button from '@/components/ui/AppButton.vue'
import Select from '@/components/ui/AppSelect.vue'
import Message from '@/components/ui/AppMessage.vue'
import {
  buildRenameMap,
  downloadRenameLog,
  isDirectoryPickerSupported,
  listImageFiles,
  loadExcelFromFile,
  pickDirectory,
  processRename,
  type RenameLogEntry,
  type RenameMode,
  type RenameSummary,
} from '@/services/rename-png'

const { t } = useI18n()
const toast = useToast()

const fsSupported = isDirectoryPickerSupported()

type ColumnRole = 'index' | 'code'
interface ColumnBinding {
  id: string
  role: ColumnRole
  header: string | null
}

let bindingSeq = 0
function nextBindingId() {
  bindingSeq += 1
  return `col-${bindingSeq}`
}

const excelFile = ref<File | null>(null)
const excelFileName = ref('')
const sheetName = ref('')
const sheetNames = ref<string[]>([])
const headers = ref<string[]>([])
const rows = ref<Record<string, string>[]>([])
const columnBindings = ref<ColumnBinding[]>([])

const sourceDir = ref<FileSystemDirectoryHandle | null>(null)
const sourceDirName = ref('')
const imageCount = ref(0)

const mode = ref<RenameMode>('inplace')
const dryRun = ref(true)
const running = ref(false)
const progressDone = ref(0)
const progressTotal = ref(0)
const logs = ref<RenameLogEntry[]>([])
const summary = ref<RenameSummary | null>(null)

const columnOptions = computed(() => headers.value.map((h) => ({ label: h, value: h })))
const sheetOptions = computed(() => sheetNames.value.map((s) => ({ label: s, value: s })))
const indexCol = computed(() => columnBindings.value.find((b) => b.role === 'index')?.header ?? null)
const codeCol = computed(() => columnBindings.value.find((b) => b.role === 'code')?.header ?? null)
const hasCompareCol = computed(() => columnBindings.value.some((b) => b.role === 'code'))
const hasRenameToCol = computed(() => columnBindings.value.some((b) => b.role === 'index'))
const canPreview = computed(
  () => headers.value.length > 0 && indexCol.value && codeCol.value && sourceDir.value && !running.value,
)
const canRun = computed(() => canPreview.value)
const progressPct = computed(() =>
  progressTotal.value ? Math.round((progressDone.value / progressTotal.value) * 100) : 0,
)

function pushLog(entry: RenameLogEntry) {
  logs.value.push(entry)
}

function bindingLabel(binding: ColumnBinding) {
  if (binding.role === 'code') return t('renamePng.compareCol')
  return t('renamePng.renameToCol')
}

function applyExcelData(data: Awaited<ReturnType<typeof loadExcelFromFile>>, resetBindings: boolean) {
  headers.value = data.headers
  rows.value = data.rows
  sheetName.value = data.sheetName
  sheetNames.value = data.sheetNames
  if (resetBindings) columnBindings.value = []
  summary.value = null
  logs.value = []
}

function addCompareCol() {
  if (hasCompareCol.value) return
  columnBindings.value.push({ id: nextBindingId(), role: 'code', header: null })
}

function addRenameToCol() {
  if (hasRenameToCol.value) return
  columnBindings.value.push({ id: nextBindingId(), role: 'index', header: null })
}

function removeColumnBinding(id: string) {
  columnBindings.value = columnBindings.value.filter((b) => b.id !== id)
}

async function onExcelChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    const data = await loadExcelFromFile(file)
    excelFile.value = file
    excelFileName.value = file.name
    applyExcelData(data, true)
    toast.add({
      severity: 'success',
      summary: t('renamePng.excelLoaded', {
        rows: data.rows.length,
        cols: data.headers.length,
        sheet: data.sheetName,
      }),
      life: 3000,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    toast.add({ severity: 'error', summary: t('renamePng.excelError', { error: msg }), life: 4000 })
  } finally {
    input.value = ''
  }
}

async function onSheetChange(name: string | null) {
  if (!excelFile.value || !name || name === sheetName.value) return
  try {
    const data = await loadExcelFromFile(excelFile.value, name)
    applyExcelData(data, true)
    toast.add({
      severity: 'success',
      summary: t('renamePng.excelLoaded', {
        rows: data.rows.length,
        cols: data.headers.length,
        sheet: data.sheetName,
      }),
      life: 2500,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    toast.add({ severity: 'error', summary: t('renamePng.excelError', { error: msg }), life: 4000 })
  }
}

async function chooseSourceFolder() {
  if (!fsSupported) return
  try {
    const dir = await pickDirectory('readwrite')
    sourceDir.value = dir
    sourceDirName.value = dir.name
    const images = await listImageFiles(dir)
    imageCount.value = images.length
    toast.add({
      severity: 'success',
      summary: t('renamePng.folderLoaded', { name: dir.name, count: images.length }),
      life: 3000,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return
    const msg = err instanceof Error ? err.message : String(err)
    toast.add({ severity: 'error', summary: t('renamePng.folderError', { error: msg }), life: 4000 })
  }
}

async function runRename(forceDryRun?: boolean) {
  if (!sourceDir.value || !indexCol.value || !codeCol.value) return

  const isDry = forceDryRun ?? dryRun.value
  let destDir: FileSystemDirectoryHandle | undefined

  if (!isDry && mode.value === 'export') {
    try {
      destDir = await pickDirectory('readwrite')
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      toast.add({ severity: 'error', summary: t('renamePng.folderError', { error: String(err) }), life: 4000 })
      return
    }
  }

  running.value = true
  logs.value = []
  summary.value = null
  progressDone.value = 0
  progressTotal.value = imageCount.value

  const { map, warnings } = buildRenameMap(rows.value, indexCol.value, codeCol.value)
  for (const w of warnings) pushLog(w)
  pushLog({
    level: 'info',
    message: t('renamePng.mapBuilt', { mapped: map.size, rows: rows.value.length }),
  })

  try {
    const result = await processRename({
      sourceDir: sourceDir.value,
      destDir,
      map,
      mode: mode.value,
      dryRun: isDry,
      onLog: pushLog,
      onProgress: (done, total) => {
        progressDone.value = done
        progressTotal.value = total
      },
    })
    summary.value = result
    toast.add({
      severity: result.fail ? 'warn' : 'success',
      summary: t('renamePng.done', {
        ok: result.ok,
        skip: result.skip,
        fail: result.fail,
      }),
      life: 4000,
    })
    if (!isDry && mode.value === 'inplace') {
      const images = await listImageFiles(sourceDir.value)
      imageCount.value = images.length
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    pushLog({ level: 'error', message: msg })
    toast.add({ severity: 'error', summary: msg, life: 4000 })
  } finally {
    running.value = false
  }
}

function exportLog() {
  if (!logs.value.length) return
  downloadRenameLog(logs.value)
  toast.add({ severity: 'success', summary: t('renamePng.logExported'), life: 2500 })
}

function logClass(level: RenameLogEntry['level']) {
  if (level === 'success') return 'text-emerald-700'
  if (level === 'warn') return 'text-amber-700'
  if (level === 'error') return 'text-red-700'
  return 'text-slate-600'
}
</script>

<template>
  <div class="mb-2.5 flex items-end justify-between gap-3 max-md:flex-col max-md:items-stretch">
    <div class="min-w-0">
      <h2 class="m-0 mb-1 text-[26px] max-lg:text-[22px] max-md:text-xl">{{ t('renamePng.subtitle') }}</h2>
      <p class="m-0 text-sm text-slate-500">{{ t('renamePng.hint') }}</p>
    </div>
  </div>

  <Message v-if="!fsSupported" severity="warn" class="mb-4">
    {{ t('renamePng.needChrome') }}
  </Message>

  <div class="mb-4 rounded-2xl border border-line bg-white p-4 shadow-panel">
    <h3 class="m-0 mb-3 text-base font-semibold">{{ t('renamePng.excelTitle') }}</h3>
    <div class="flex flex-wrap items-center gap-2">
      <label class="inline-flex cursor-pointer">
        <input type="file" accept=".xlsx,.xls" class="hidden" @change="onExcelChange" />
        <span
          class="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-sm hover:bg-slate-50"
        >
          <i class="pi pi-file-excel" />
          {{ t('renamePng.chooseExcel') }}
        </span>
      </label>
      <span v-if="excelFileName" class="text-sm text-slate-600">
        {{ excelFileName }} · {{ t('renamePng.rowCount', { n: rows.length }) }}
      </span>
    </div>

    <div v-if="headers.length" class="mt-4 space-y-3">
      <div v-if="sheetNames.length > 1" class="max-w-sm">
        <label class="mb-1 block text-sm text-slate-600">{{ t('renamePng.sheetLabel') }}</label>
        <Select
          :model-value="sheetName"
          :options="sheetOptions"
          option-label="label"
          option-value="value"
          class="w-full"
          @update:model-value="onSheetChange"
        />
      </div>
      <p v-else-if="sheetName" class="m-0 text-sm text-slate-500">
        {{ t('renamePng.sheetLabel') }}: {{ sheetName }}
      </p>

      <div
        v-for="binding in columnBindings"
        :key="binding.id"
        class="flex flex-wrap items-end gap-2"
      >
        <div class="min-w-[12rem] flex-1">
          <label class="mb-1 block text-sm text-slate-600">{{ bindingLabel(binding) }}</label>
          <Select
            v-model="binding.header"
            :options="columnOptions"
            option-label="label"
            option-value="value"
            :placeholder="t('renamePng.selectCol')"
            class="w-full"
            editable
          />
        </div>
        <Button
          icon="pi pi-trash"
          severity="danger"
          text
          rounded
          :aria-label="t('renamePng.removeCol')"
          @click="removeColumnBinding(binding.id)"
        />
      </div>

      <div class="flex flex-wrap gap-2">
        <Button
          :label="t('renamePng.addCompareCol')"
          icon="pi pi-plus"
          severity="secondary"
          text
          :disabled="hasCompareCol"
          @click="addCompareCol"
        />
        <Button
          :label="t('renamePng.addRenameToCol')"
          icon="pi pi-plus"
          severity="secondary"
          text
          :disabled="hasRenameToCol"
          @click="addRenameToCol"
        />
      </div>
    </div>
  </div>

  <div class="mb-4 rounded-2xl border border-line bg-white p-4 shadow-panel">
    <h3 class="m-0 mb-3 text-base font-semibold">{{ t('renamePng.folderTitle') }}</h3>
    <div class="flex flex-wrap items-center gap-2">
      <Button
        :label="t('renamePng.chooseFolder')"
        icon="pi pi-folder-open"
        :disabled="!fsSupported || running"
        @click="chooseSourceFolder"
      />
      <span v-if="sourceDirName" class="text-sm text-slate-600">
        {{ sourceDirName }} · {{ t('renamePng.imageCount', { n: imageCount }) }}
      </span>
    </div>
  </div>

  <div class="mb-4 rounded-2xl border border-line bg-white p-4 shadow-panel">
    <h3 class="m-0 mb-3 text-base font-semibold">{{ t('renamePng.runTitle') }}</h3>

    <div class="mb-3 flex flex-wrap gap-4">
      <label class="inline-flex items-center gap-2 text-sm">
        <input v-model="mode" type="radio" value="inplace" :disabled="running" />
        {{ t('renamePng.modeInplace') }}
      </label>
      <label class="inline-flex items-center gap-2 text-sm">
        <input v-model="mode" type="radio" value="export" :disabled="running" />
        {{ t('renamePng.modeExport') }}
      </label>
    </div>

    <label class="mb-4 inline-flex items-center gap-2 text-sm">
      <input v-model="dryRun" type="checkbox" :disabled="running" />
      {{ t('renamePng.dryRun') }}
    </label>

    <div class="flex flex-wrap gap-2">
      <Button
        :label="t('renamePng.preview')"
        icon="pi pi-eye"
        severity="secondary"
        :disabled="!canPreview"
        :loading="running && dryRun"
        @click="runRename(true)"
      />
      <Button
        :label="dryRun ? t('renamePng.runDry') : t('renamePng.run')"
        icon="pi pi-play"
        :disabled="!canRun"
        :loading="running"
        @click="runRename()"
      />
      <Button
        :label="t('renamePng.exportLog')"
        icon="pi pi-download"
        severity="success"
        :disabled="!logs.length"
        @click="exportLog"
      />
    </div>

    <div v-if="running || progressTotal" class="mt-4">
      <div class="mb-1 flex justify-between text-xs text-slate-500">
        <span>{{ t('renamePng.progress') }}</span>
        <span>{{ progressDone }} / {{ progressTotal }} ({{ progressPct }}%)</span>
      </div>
      <div class="h-2 overflow-hidden rounded-full bg-slate-100">
        <div class="h-full rounded-full bg-emerald-600 transition-all" :style="{ width: `${progressPct}%` }" />
      </div>
    </div>

    <p v-if="summary" class="mt-3 mb-0 text-sm">
      {{ t('renamePng.summary', { ok: summary.ok, skip: summary.skip, fail: summary.fail, total: summary.total }) }}
    </p>
  </div>

  <div class="rounded-2xl border border-line bg-white p-4 shadow-panel">
    <h3 class="m-0 mb-3 text-base font-semibold">{{ t('renamePng.logTitle') }} ({{ logs.length }})</h3>
    <div class="max-h-[420px] overflow-auto rounded-xl border border-line bg-slate-50 p-3 font-mono text-xs leading-5">
      <p v-if="!logs.length" class="m-0 text-slate-400">{{ t('renamePng.logEmpty') }}</p>
      <p v-for="(entry, idx) in logs" :key="idx" class="m-0" :class="logClass(entry.level)">
        [{{ entry.level.toUpperCase() }}] {{ entry.message }}
      </p>
    </div>
  </div>
</template>
