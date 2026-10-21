<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import SignaturePad from 'signature_pad'
import Button from '@/components/ui/AppButton.vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(
  defineProps<{
    modelValue?: string
    /** Landscape aspect for tablet/mobile signing */
    landscape?: boolean
    /** Fill nearly full viewport (web wide pad / app landscape modal) */
    fullscreen?: boolean
    height?: number
    showActions?: boolean
    /** After save: shrink pad and show PNG preview (inline web/tablet). Off for dialog. */
    compactPreview?: boolean
  }>(),
  {
    modelValue: '',
    landscape: false,
    fullscreen: false,
    height: 220,
    showActions: true,
    compactPreview: true,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  saved: [value: string]
  clear: []
  ready: [value: boolean]
}>()

const { t } = useI18n({ useScope: 'global' })
const canvasRef = ref<HTMLCanvasElement | null>(null)
const wrapRef = ref<HTMLElement | null>(null)
const confirmed = ref(Boolean(props.compactPreview && props.modelValue))
const ready = ref(false)
let pad: SignaturePad | null = null
let drawing = false
let needsResize = false
let resizeFrame = 0
let lastWidth = 0
let lastHeight = 0
let resizeObserver: ResizeObserver | null = null

const previewUrl = computed(() => props.modelValue || '')
const showPreview = computed(
  () => props.compactPreview && confirmed.value && Boolean(previewUrl.value),
)

function setReady(value: boolean) {
  if (ready.value === value) return
  ready.value = value
  emit('ready', value)
}

function cancelScheduledResize() {
  if (resizeFrame) {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = 0
  }
}

function resizeCanvas() {
  const canvas = canvasRef.value
  const wrap = wrapRef.value
  if (!canvas || !wrap || !pad || showPreview.value) return false

  const ratio = Math.max(window.devicePixelRatio || 1, 1)
  const width = wrap.clientWidth || canvas.offsetWidth
  const height = wrap.clientHeight || canvas.offsetHeight
  if (width < 2 || height < 2) {
    setReady(false)
    return false
  }

  if (width === lastWidth && height === lastHeight && canvas.width > 0 && canvas.height > 0) {
    setReady(true)
    return true
  }

  const data = pad.isEmpty() ? null : pad.toData()
  canvas.width = Math.floor(width * ratio)
  canvas.height = Math.floor(height * ratio)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')
  ctx?.setTransform(ratio, 0, 0, ratio, 0, 0)

  pad.clear()
  if (data?.length) pad.fromData(data)

  lastWidth = width
  lastHeight = height
  setReady(true)
  return true
}

function scheduleResize() {
  if (drawing) {
    needsResize = true
    return
  }
  cancelScheduledResize()
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0
    resizeCanvas()
  })
}

function toPngDataUrl(): string {
  if (!pad || pad.isEmpty()) return ''
  const canvas = canvasRef.value
  if (!canvas) return pad.toDataURL('image/png')
  const exportCanvas = document.createElement('canvas')
  exportCanvas.width = canvas.width
  exportCanvas.height = canvas.height
  const ctx = exportCanvas.getContext('2d')
  if (!ctx) return pad.toDataURL('image/png')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height)
  ctx.drawImage(canvas, 0, 0)
  return exportCanvas.toDataURL('image/png')
}

async function clear() {
  pad?.clear()
  confirmed.value = false
  emit('update:modelValue', '')
  emit('clear')
  await nextTick()
  lastWidth = 0
  lastHeight = 0
  scheduleResize()
}

function save() {
  if (!pad || pad.isEmpty()) return ''
  const dataUrl = toPngDataUrl()
  emit('update:modelValue', dataUrl)
  emit('saved', dataUrl)
  if (props.compactPreview) confirmed.value = true
  return dataUrl
}

function isEmpty() {
  return showPreview.value ? !props.modelValue : !pad || pad.isEmpty()
}

/** Call after dialog open when canvas was 0-sized. */
async function refresh() {
  await nextTick()
  cancelScheduledResize()
  lastWidth = 0
  lastHeight = 0
  if (!showPreview.value) resizeCanvas()
}

defineExpose({ clear, save, isEmpty, refresh, toPngDataUrl, ready })

onMounted(() => {
  const canvas = canvasRef.value
  const wrap = wrapRef.value
  if (!canvas) return
  pad = new SignaturePad(canvas, {
    penColor: '#111827',
    backgroundColor: 'rgb(255,255,255)',
    minWidth: 0.6,
    maxWidth: 2.8,
  })
  pad.addEventListener('beginStroke', () => {
    drawing = true
  })
  pad.addEventListener('endStroke', () => {
    drawing = false
    if (needsResize) {
      needsResize = false
      scheduleResize()
    }
  })
  if (props.compactPreview && props.modelValue) confirmed.value = true
  else resizeCanvas()

  if (wrap && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (showPreview.value) return
      scheduleResize()
    })
    resizeObserver.observe(wrap)
  }
})

onBeforeUnmount(() => {
  cancelScheduledResize()
  resizeObserver?.disconnect()
  resizeObserver = null
  pad?.off()
  pad = null
  setReady(false)
})

watch(
  () => props.landscape,
  async () => {
    await nextTick()
    lastWidth = 0
    lastHeight = 0
    if (!showPreview.value) scheduleResize()
  },
)

watch(
  () => props.modelValue,
  async (v) => {
    if (!props.compactPreview) return
    if (!v) {
      confirmed.value = false
      pad?.clear()
      await nextTick()
      lastWidth = 0
      lastHeight = 0
      scheduleResize()
      return
    }
    confirmed.value = true
  },
)
</script>

<template>
  <div class="signature-pad-root" :class="{ 'signature-pad-root--confirmed': showPreview }">
    <div v-show="!showPreview" ref="wrapRef" class="signature-wrap" :class="{
      'signature-wrap--landscape': landscape && !fullscreen,
      'signature-wrap--fullscreen': fullscreen,
      'signature-wrap--not-ready': !ready,
    }" :style="landscape || fullscreen ? undefined : { height: `${height}px` }">
      <canvas ref="canvasRef" class="signature-canvas" />
    </div>

    <div v-if="showPreview" class="signature-preview">
      <img :src="previewUrl" alt="signature" class="signature-preview__img" />
    </div>

    <div v-if="showActions" class="signature-actions">
      <Button :label="t('shuttle.clearSign')" icon="pi pi-trash" severity="secondary" :ripple="false" @click="clear" />
      <Button v-if="!showPreview" :label="t('shuttle.confirmSign')" icon="pi pi-check" :ripple="false" @click="save" />
    </div>
  </div>
</template>

<style scoped>
.signature-pad-root {
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 0.5rem;
}

.signature-pad-root--confirmed {
  flex: 0 0 auto;
}

.signature-wrap {
  width: 100%;
  border: 1px dashed var(--line, #cbd5e1);
  border-radius: 12px;
  background: #fff;
  overflow: hidden;
}

.signature-wrap--landscape {
  aspect-ratio: 16 / 6;
  min-height: 200px;
  max-height: min(48vh, 420px);
}

.signature-wrap--fullscreen {
  width: 100%;
  flex: 1 1 auto;
  height: 100%;
  min-height: 12rem;
  aspect-ratio: auto;
  max-height: none;
  border-radius: 8px;
}

.signature-wrap--not-ready .signature-canvas {
  pointer-events: none;
}

.signature-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: crosshair;
}

.signature-preview {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 6rem;
  max-height: 8rem;
  padding: 0.5rem;
  border: 1px solid var(--line, #cbd5e1);
  border-radius: 12px;
  background: #fff;
}

.signature-preview__img {
  max-width: 100%;
  max-height: 7rem;
  object-fit: contain;
}

.signature-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
  padding-top: 0.25rem;
}
</style>
