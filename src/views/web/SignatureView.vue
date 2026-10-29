<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import type { PluginListenerHandle } from '@capacitor/core'
import { useI18n } from 'vue-i18n'
import Button from '@/components/ui/AppButton.vue'
import InputText from '@/components/ui/AppInputText.vue'
import DatePicker from 'primevue/datepicker'
import Textarea from 'primevue/textarea'
import { Vue3Lottie } from 'vue3-lottie'
import nfcTapAnimation from '@/assets/lottie/nfc-tap.json'
import Dialog from '@/components/ui/AppDialog.vue'
import FloatLabel from '@/components/ui/AppFloatLabel.vue'
import AppSignaturePad from '@/components/ui/AppSignaturePad.vue'
import { scanOnce } from '@/adapters/barcode'
import { nfcStatus, openNfcSettings } from '@/adapters/nfc'
import { isNative } from '@/adapters/platform'
import { useScan } from '@/composables/useScan'
import {
  cancelRegistration,
  createSignature,
  getAgreementHtml,
  getEmployee,
  getEmployeeForCancel,
  sanitizeAgreementHtml,
  updateHrConfirmDate,
} from '@/services/employee-registration'
import { lockLandscape, unlockOrientation } from '@/services/signature'
import {
  useShuttleStore,
  type ShuttleAgreementMode,
  type ShuttleEmployee,
} from '@/stores/shuttle'
import { formatDateTime, vietnamNowIso } from '@/utils/format'

type FlowStep = 'choice' | 'identify' | 'agree'
type IdentifyPanel = 'none' | 'barcode' | 'nfc' | 'input'
type NfcPurpose = 'identify' | 'hrConfirm'

const { t } = useI18n({ useScope: 'global' })
const shuttle = useShuttleStore()
type AlertSeverity = 'warn' | 'success'
const ALERT_SECONDS = 15
const alertVisible = ref(false)
const alertMessage = ref('')
const alertSeverity = ref<AlertSeverity>('warn')
const alertSeconds = ref(ALERT_SECONDS)
let alertTimer = 0

function closeAlert() {
  if (alertTimer) {
    window.clearInterval(alertTimer)
    alertTimer = 0
  }
  alertVisible.value = false
}

function showAlert(message: string, severity: AlertSeverity = 'warn') {
  const text = message.trim()
  if (!text) return
  if (alertTimer) {
    window.clearInterval(alertTimer)
    alertTimer = 0
  }
  alertMessage.value = text
  alertSeverity.value = severity
  alertSeconds.value = ALERT_SECONDS
  alertVisible.value = true
  alertTimer = window.setInterval(() => {
    if (alertSeconds.value <= 1) {
      closeAlert()
      return
    }
    alertSeconds.value -= 1
  }, 1000)
}
const { last, nfcOn, startNfc, stopNfc } = useScan()

const step = ref<FlowStep>('choice')

const manualCode = ref('')
const scanned = ref<ShuttleEmployee | null>(null)
const identifyPanel = ref<IdentifyPanel>('none')
const barcodeBusy = ref(false)
const resolving = ref(false)
const nfcDialog = ref(false)
const nfcPurpose = ref<NfcPurpose>('identify')
const inputDialog = ref(false)
let hrConfirmSeq = 0
type NfcLink = 'checking' | 'connected' | 'off' | 'none'
const nfcLink = ref<NfcLink>('checking')

const agreeMode = ref<ShuttleAgreementMode>('register')
const cancelErrors = reactive({ endDate: '', cancelReason: '' })
const agreementDateValue = ref<Date | null>(null)
const agreementHtml = ref('')
const MANUAL_CODE_MAX = 9

function parseShuttleDate(value: string): Date | null {
  const trimmed = value.trim()
  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/)
  const day = Number(dmy?.[1] ?? ymd?.[3])
  const month = Number(dmy?.[2] ?? ymd?.[2])
  const year = Number(dmy?.[3] ?? ymd?.[1])
  if (!dmy && !ymd) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

function normalizeShuttleDate(value: string): string {
  const parsed = parseShuttleDate(value)
  return parsed ? formatShuttleDate(parsed) : value.trim()
}

function formatShuttleDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${day}/${month}/${date.getFullYear()}`
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function todayDate(): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

function startUseDate(): Date | null {
  return parseShuttleDate(scanned.value?.startDate ?? '')
}

function isCancelDateAllowed(date: Date): boolean {
  const min = cancelMinDate.value
  if (!min) return true
  return startOfDay(date) >= startOfDay(min)
}

function cancelDateInvalidMessage(): string | null {
  const min = cancelMinDate.value
  const start = startUseDate()
  if (!min) return null
  if (start && startOfDay(min) > startOfDay(start)) {
    return t('shuttle.cancelDateFromToday', { date: formatShuttleDate(min) })
  }
  return t('shuttle.cancelDateAfterStart', { date: formatShuttleDate(min) })
}

const cancelMinDate = computed(() => {
  if (agreeMode.value !== 'cancel') return undefined
  const start = startUseDate()
  const today = todayDate()
  if (!start) return today
  return startOfDay(start) > startOfDay(today) ? start : today
})
const submitting = ref(false)
const signature = ref('')
const signedAt = ref(new Date())
const signDialog = ref(false)
const signSession = ref(0)
const signPadReady = ref(false)
const dialogPadRef = ref<InstanceType<typeof AppSignaturePad> | null>(null)
const agreeScrollRef = ref<HTMLElement | null>(null)
let signPrepareFrame = 0
let signPrepareSession = 0

function cancelSignPrepare() {
  if (signPrepareFrame) {
    cancelAnimationFrame(signPrepareFrame)
    signPrepareFrame = 0
  }
}

function bumpSignSession() {
  cancelSignPrepare()
  signSession.value += 1
  signPrepareSession = signSession.value
  signPadReady.value = false
}

function onSignPadReady(value: boolean) {
  if (signPrepareSession !== signSession.value) return
  signPadReady.value = value
}

const stepIndex = computed(() => {
  const order: FlowStep[] = ['choice', 'identify', 'agree']
  return order.indexOf(step.value)
})

const stepLabels = computed(() => [
  t('shuttle.stepChoice'),
  t('shuttle.stepScan'),
  t('shuttle.stepAgree'),
])

const stepCount = computed(() => stepLabels.value.length)
const stepProgressPct = computed(() => ((stepIndex.value + 1) / stepCount.value) * 100)
const currentStepLabel = computed(() => stepLabels.value[stepIndex.value] ?? '')

const agreeTitle = computed(() => {
  const raw = agreeMode.value === 'register' ? t('shuttle.agreeTitleRegister') : t('shuttle.agreeTitleCancel')
  const match = raw.match(/^(.*?)(\s*[(（].*[)）])\s*$/)
  if (!match) return { main: raw, note: '' }
  return { main: match[1].trimEnd(), note: match[2].trim() }
})

function resetAgreementFields() {
  signature.value = ''
  signedAt.value = new Date()
  dialogPadRef.value?.clear()
}

async function stopIdentifyHardware() {
  await stopNfc()
}

function chooseMode(mode: ShuttleAgreementMode) {
  agreeMode.value = mode
  shuttle.agreementMode = mode
  resetAgreementFields()
  scanned.value = null
  agreementHtml.value = ''
  cancelErrors.endDate = ''
  cancelErrors.cancelReason = ''
  agreementDateValue.value = null
  manualCode.value = ''
  identifyPanel.value = 'none'
  nfcPurpose.value = 'identify'
  nfcDialog.value = false
  inputDialog.value = false
  void stopIdentifyHardware()
  step.value = 'identify'
}

async function openAgreement(emp: ShuttleEmployee) {
  scanned.value = {
    ...emp,
    endDate: '',
    cancelReason: agreeMode.value === 'cancel' ? '' : emp.cancelReason,
  }
  agreementDateValue.value =
    agreeMode.value === 'cancel' ? null : parseShuttleDate(emp.startDate)
  await stopIdentifyHardware()
  nfcPurpose.value = 'identify'
  nfcDialog.value = false
  inputDialog.value = false
  identifyPanel.value = 'none'
  resetAgreementFields()
  step.value = 'agree'
}

let lookupSeq = 0

const RETURN_TO_CHOICE_ERRORS = new Set([
  'REGISTRATION_NOT_FOUND',
  'VEHICLE_NOT_FOUND',
  'PENDING_APPROVAL',
  'ALREADY_REGISTERED',
  'PENDING_CANCEL',
  'ALREADY_CANCELLED',
  'PENDING_GA_CONFIRM',
])

function returnToChoice() {
  identifyPanel.value = 'none'
  nfcPurpose.value = 'identify'
  nfcDialog.value = false
  inputDialog.value = false
  void stopIdentifyHardware()
  step.value = 'choice'
}

function closeIdentifyDialog(): boolean {
  if (nfcDialog.value) {
    nfcDialog.value = false
    return true
  }
  if (inputDialog.value) {
    inputDialog.value = false
    return true
  }
  return false
}

function onIdentifyBackButton() {
  if (closeIdentifyDialog()) return
  if (step.value !== 'identify') return
  returnToChoice()
}

let backButtonListener: PluginListenerHandle | undefined

async function bindIdentifyBackButton() {
  if (!isNative() || backButtonListener) return
  const { App } = await import('@capacitor/app')
  backButtonListener = await App.addListener('backButton', onIdentifyBackButton)
}

async function unbindIdentifyBackButton() {
  await backButtonListener?.remove()
  backButtonListener = undefined
}

function apiErrorText(code: string, employeeCode: string) {
  if (code === 'EMPLOYEE_NOT_FOUND') return t('shuttle.employeeNotFound', { code: employeeCode })
  if (code === 'REGISTRATION_NOT_FOUND') return t('shuttle.registrationNotFound', { code: employeeCode })
  if (code === 'VEHICLE_NOT_FOUND') return t('shuttle.vehicleNotFound', { code: employeeCode })
  if (code === 'PENDING_APPROVAL') return t('shuttle.pendingApproval', { code: employeeCode })
  if (code === 'ALREADY_REGISTERED') return t('shuttle.alreadyRegistered', { code: employeeCode })
  if (code === 'PENDING_CANCEL') return t('shuttle.pendingCancel', { code: employeeCode })
  if (code === 'ALREADY_CANCELLED') return t('shuttle.alreadyCancelled', { code: employeeCode })
  if (code === 'HR_NOT_FOUND') return t('shuttle.hrNotFound', { code: employeeCode })
  if (code === 'PENDING_GA_CONFIRM') return t('shuttle.pendingGaConfirm', { code: employeeCode })
  if (code === 'INVALID_CANCEL_DATE') return t('shuttle.invalidCancelDate')
  return code
}

async function resolveEmployee(code: string) {
  const trimmed = code.trim()
  if (!trimmed || resolving.value) return
  const seq = ++lookupSeq
  resolving.value = true
  try {
    const info = await (agreeMode.value === 'cancel' ? getEmployeeForCancel(trimmed) : getEmployee(trimmed))
    if (seq !== lookupSeq) return
    const html = await getAgreementHtml(agreeMode.value === 'cancel' ? 'HUY' : 'TT')
    if (seq !== lookupSeq) return
    agreementHtml.value = sanitizeAgreementHtml(html)
    const startDate = normalizeShuttleDate(info.startUseDate ?? '')
    await openAgreement({
      cardId: info.employeeId?.trim() || trimmed,
      citizenId: info.citizenId?.trim() || '',
      name: info.employeeName ?? '',
      dept: info.departmentName ?? '',
      routeNumber: info.routeNumber ?? '',
      routeName: info.routeName ?? '',
      startDate,
      endDate: '',
      cancelReason: '',
      employeeRegistrationRouteId: info.employeeRegistrationRouteId?.trim() || null,
    })
  } catch (err) {
    if (seq !== lookupSeq) return
    agreementHtml.value = ''
    const message = err instanceof Error ? err.message : String(err)
    showAlert(apiErrorText(message, trimmed))
    if (RETURN_TO_CHOICE_ERRORS.has(message)) returnToChoice()
  } finally {
    if (seq === lookupSeq) resolving.value = false
  }
}

function normalizeManualCode(raw: string): string {
  let result = ''

  for (const ch of raw.toUpperCase()) {
    if (result.length >= MANUAL_CODE_MAX) break

    if (result.length < 3) {
      // 3 ký tự đầu: A-Z hoặc 0-9
      if (/[A-Z0-9]/.test(ch)) result += ch
    } else {
      // Từ ký tự thứ 4: chỉ nhận số
      if (/[0-9]/.test(ch)) result += ch
    }
  }

  return result.slice(0, MANUAL_CODE_MAX)
}

function onManualCodeInput(value: string | undefined) {
  const raw = value ?? ''
  const next = normalizeManualCode(raw)
  manualCode.value = next
  if (raw === next) return
  // Cùng giá trị với model hiện tại thì Vue không đẩy lại DOM, ký tự dư vẫn nằm trên ô nhập.
  void nextTick(() => {
    const el = document.getElementById('manualCode') as HTMLInputElement | null
    if (!el || el.value === next) return
    const caret = Math.min(el.selectionStart ?? next.length, next.length)
    el.value = next
    el.setSelectionRange(caret, caret)
  })
}

function applyManualScan() {
  const code = normalizeManualCode(manualCode.value)
  if (!code) return
  manualCode.value = code
  void resolveEmployee(code)
}

function isScanCanceled(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  return /cancel/i.test(message)
}

async function toggleBarcodePanel() {
  if (barcodeBusy.value) return
  nfcDialog.value = false
  inputDialog.value = false
  await stopIdentifyHardware()
  if (!isNative()) {
    identifyPanel.value = 'none'
    showAlert(t('shuttle.barcodeNativeOnly'))
    return
  }
  identifyPanel.value = 'barcode'
  barcodeBusy.value = true
  try {
    const result = await scanOnce({ barcodeOnly: true })
    await resolveEmployee(result.value)
  } catch (err) {
    if (!isScanCanceled(err)) {
      showAlert(err instanceof Error ? err.message : String(err))
    }
  } finally {
    barcodeBusy.value = false
    if (step.value === 'identify' && identifyPanel.value === 'barcode') {
      identifyPanel.value = 'none'
    }
  }
}

async function refreshNfcLink() {
  nfcLink.value = 'checking'
  try {
    const status = await nfcStatus()
    if (status === 'NO_NFC') {
      nfcLink.value = 'none'
      return
    }
    if (status !== 'NFC_OK') {
      nfcLink.value = 'off'
      return
    }
    if (!nfcOn.value) await startNfc()
    nfcLink.value = nfcOn.value ? 'connected' : 'off'
  } catch (err) {
    nfcLink.value = 'off'
    showAlert(err instanceof Error ? err.message : String(err))
  }
}

async function toggleNfcPanel() {
  if (nfcDialog.value) {
    nfcDialog.value = false
    identifyPanel.value = 'none'
    await stopNfc()
    return
  }
  inputDialog.value = false
  try {
    const status = await nfcStatus()
    if (status !== 'NFC_OK' && status !== 'NO_NFC') {
      identifyPanel.value = 'none'
      await openNfcSettings()
      return
    }
  } catch (err) {
    showAlert(err instanceof Error ? err.message : String(err))
    return
  }
  nfcPurpose.value = 'identify'
  identifyPanel.value = 'nfc'
  nfcDialog.value = true
  await refreshNfcLink()
}

function toggleInputPanel() {
  if (inputDialog.value) {
    inputDialog.value = false
    if (identifyPanel.value === 'input') identifyPanel.value = 'none'
    return
  }
  nfcDialog.value = false
  void stopIdentifyHardware()
  identifyPanel.value = 'input'
  inputDialog.value = true
}

async function onNfcDialogHide() {
  hrConfirmSeq += 1
  if (identifyPanel.value === 'nfc') identifyPanel.value = 'none'
  if (nfcPurpose.value === 'hrConfirm') nfcPurpose.value = 'identify'
  await stopNfc()
}

function onInputDialogHide() {
  if (identifyPanel.value === 'input') identifyPanel.value = 'none'
  manualCode.value = ''
}

async function toggleNfcListening() {
  if (nfcOn.value) {
    await stopNfc()
    nfcLink.value = nfcLink.value === 'none' ? 'none' : 'off'
    return
  }
  await refreshNfcLink()
}

const nfcLinkTitle = computed(() => {
  if (nfcLink.value === 'connected') return t('shuttle.nfcConnected')
  if (nfcLink.value === 'none') return t('shuttle.nfcNone')
  if (nfcLink.value === 'checking') return t('shuttle.nfcChecking')
  return t('shuttle.nfcOff')
})

const nfcLinkIcon = computed(() => {
  if (nfcLink.value === 'connected') return 'pi pi-check-circle'
  if (nfcLink.value === 'checking') return 'pi pi-spinner pi-spin'
  if (nfcLink.value === 'none') return 'pi pi-ban'
  return 'pi pi-times-circle'
})

watch(last, (v) => {
  if (!v?.value) return
  if (step.value === 'identify' && nfcPurpose.value === 'identify') {
    void resolveEmployee(v.value)
    return
  }
  if (step.value === 'agree' && nfcPurpose.value === 'hrConfirm' && nfcDialog.value) {
    void confirmHrAndSubmit(v.value)
  }
})

watch(nfcOn, (on) => {
  if (!nfcDialog.value || nfcLink.value === 'none' || nfcLink.value === 'checking') return
  nfcLink.value = on ? 'connected' : 'off'
})

watch(
  () =>
    agreeMode.value === 'cancel'
      ? (scanned.value?.endDate ?? '')
      : (scanned.value?.startDate ?? ''),
  (value) => {
    const next = parseShuttleDate(value)
    const current = agreementDateValue.value
    if (!next && !current) return
    if (next && current && formatShuttleDate(next) === formatShuttleDate(current)) return
    agreementDateValue.value = next
  },
)

watch(agreementDateValue, (date) => {
  if (!scanned.value || agreeMode.value !== 'cancel') return
  if (date && !isCancelDateAllowed(date)) {
    const message = cancelDateInvalidMessage()
    agreementDateValue.value = null
    scanned.value.endDate = ''
    if (message) cancelErrors.endDate = message
    showAlert(message ?? '')
    return
  }
  scanned.value.endDate = date ? formatShuttleDate(date) : ''
  if (date) cancelErrors.endDate = ''
})

function openSignDialog() {
  bumpSignSession()
  signDialog.value = true
}

async function onSignDialogShow() {
  const session = signSession.value
  signPrepareSession = session
  await lockLandscape()
  if (signPrepareSession !== session) return
  await nextTick()
  if (signPrepareSession !== session) return

  cancelSignPrepare()
  signPrepareFrame = requestAnimationFrame(() => {
    signPrepareFrame = requestAnimationFrame(() => {
      signPrepareFrame = 0
      if (signPrepareSession !== session) return
      void dialogPadRef.value?.refresh()
    })
  })
}

async function onSignDialogHide() {
  bumpSignSession()
  await unlockOrientation()
}

function closeSignDialog() {
  signDialog.value = false
}

async function confirmDialogSign() {
  const dataUrl = dialogPadRef.value?.save() || ''
  if (!dataUrl) {
    showAlert(t('shuttle.needSign'))
    return
  }
  signature.value = dataUrl
  signedAt.value = new Date()
  closeSignDialog()
  await nextTick()
  agreeScrollRef.value?.scrollTo({ top: agreeScrollRef.value.scrollHeight, behavior: 'smooth' })
}

function validateAgreement(): boolean {
  if (!scanned.value) return false
  if (agreeMode.value === 'cancel') {
    const endDate = scanned.value.endDate.trim()
    const cancelReason = scanned.value.cancelReason.trim()
    const parsedEnd = parseShuttleDate(endDate)
    const tooEarly = !!parsedEnd && !isCancelDateAllowed(parsedEnd)
    const invalidDateMessage = tooEarly ? cancelDateInvalidMessage() : null
    cancelErrors.endDate = !endDate
      ? t('shuttle.cancelDateRequired')
      : (invalidDateMessage ?? '')
    cancelErrors.cancelReason = cancelReason ? '' : t('shuttle.cancelReasonRequired')
    if (!endDate || !cancelReason || tooEarly) {
      showAlert(invalidDateMessage ?? t('shuttle.demandRequired'))
      agreeScrollRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
      return false
    }
    scanned.value.endDate = endDate
    scanned.value.cancelReason = cancelReason
  }
  if (!signature.value) {
    showAlert(t('shuttle.needSign'))
    return false
  }
  return true
}

async function openHrConfirmNfc() {
  if (nfcDialog.value) return
  try {
    const status = await nfcStatus()
    if (status !== 'NFC_OK' && status !== 'NO_NFC') {
      await openNfcSettings()
      return
    }
  } catch (err) {
    showAlert(err instanceof Error ? err.message : String(err))
    return
  }
  nfcPurpose.value = 'hrConfirm'
  nfcDialog.value = true
  await refreshNfcLink()
}

async function confirmHrAndSubmit(code: string) {
  const trimmed = code.trim()
  if (!trimmed || submitting.value || resolving.value) return
  if (nfcPurpose.value !== 'hrConfirm' || !nfcDialog.value) return
  const routeId = scanned.value?.employeeRegistrationRouteId?.trim() ?? ''
  if (!routeId) return
  const seq = ++hrConfirmSeq
  resolving.value = true
  try {
    await updateHrConfirmDate({
      cardNumber: trimmed,
      employeeRegistrationRouteId: routeId,
      hrConfirmDate: vietnamNowIso(),
    })
    if (seq !== hrConfirmSeq) return
  } catch (err) {
    if (seq !== hrConfirmSeq) return
    const message = err instanceof Error ? err.message : String(err)
    showAlert(apiErrorText(message, trimmed))
    return
  } finally {
    if (seq === hrConfirmSeq) resolving.value = false
  }
  if (nfcPurpose.value !== 'hrConfirm' || submitting.value) return
  nfcDialog.value = false
  await stopNfc()
  await sendAgreement()
}

async function submitAgreement() {
  if (!scanned.value || submitting.value || nfcDialog.value) return
  if (!validateAgreement()) return
  await openHrConfirmNfc()
}

async function sendAgreement() {
  if (!scanned.value || submitting.value) return
  submitting.value = true
  try {
    if (agreeMode.value === 'cancel') {
      await cancelRegistration({
        employeeId: scanned.value.cardId,
        citizenId: scanned.value.citizenId,
        cancelDate: scanned.value.endDate,
        cancelReason: scanned.value.cancelReason,
        signatureDataUrl: signature.value,
      })
    } else {
      await createSignature(
        scanned.value.cardId,
        signature.value,
        scanned.value.startDate,
        scanned.value.citizenId,
      )
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    showAlert(apiErrorText(message, scanned.value?.cardId ?? ''))
    return
  } finally {
    submitting.value = false
  }
  showAlert(t('shuttle.agreeSaved'), 'success')
  scanned.value = null
  agreementHtml.value = ''
  resetAgreementFields()
  identifyPanel.value = 'none'
  nfcPurpose.value = 'identify'
  nfcDialog.value = false
  agreeMode.value = 'register'
  shuttle.agreementMode = 'register'
  step.value = 'choice'
}

async function syncBackButton() {
  const needBind = step.value === 'identify' || (step.value === 'agree' && nfcDialog.value)
  if (needBind) await bindIdentifyBackButton()
  else await unbindIdentifyBackButton()
}

onMounted(() => {
  void syncBackButton()
})

watch(
  step,
  (next) => {
    shuttle.flowStep = next
  },
  { immediate: true },
)

watch([step, nfcDialog], () => {
  void syncBackButton()
})

onUnmounted(() => {
  closeAlert()
  cancelSignPrepare()
  void unlockOrientation()
  void stopNfc()
  void unbindIdentifyBackButton()
})
</script>

<template>
  <div class="shuttle-page" :class="step === 'agree' ? 'page-fill' : 'mb-2.5'">
    <div class="shuttle-steps-mobile mb-3 shrink-0">
      <div class="shuttle-steps-mobile__row">
        <span class="shuttle-steps-mobile__progress-text">
          {{ t('shuttle.stepProgress', { current: stepIndex + 1, total: stepCount }) }}
        </span>
        <span class="shuttle-steps-mobile__label">{{ currentStepLabel }}</span>
      </div>
      <div class="shuttle-steps-mobile__track" aria-hidden="true">
        <div class="shuttle-steps-mobile__fill" :style="{ width: `${stepProgressPct}%` }" />
      </div>
    </div>

    <div v-if="resolving" class="shuttle-resolving" role="status" aria-live="polite">
      <i class="pi pi-spinner pi-spin" />
      <span>{{ t('shuttle.resolving') }}</span>
    </div>

    <!-- 1 Choice -->
    <div v-if="step === 'choice'" class="choice-hero rounded-2xl border border-line bg-white p-3 shadow-panel sm:p-5">
      <div class="choice-hero__actions">
        <button type="button" class="choice-card choice-card--register" @click="chooseMode('register')">
          <span class="choice-card__icon"><i class="pi pi-file-edit" style="font-size: 2.25rem;" /></span>
          <span class="choice-card__label">{{ t('shuttle.btnRegister') }}</span>
          <span class="choice-card__sub">{{ t('shuttle.choiceRegisterSub') }}</span>
        </button>
        <button type="button" class="choice-card choice-card--cancel" @click="chooseMode('cancel')">
          <span class="choice-card__icon"><i class="pi pi-file-edit" style="font-size: 2.25rem;" /></span>
          <span class="choice-card__label">{{ t('shuttle.btnCancelReg') }}</span>
          <span class="choice-card__sub">{{ t('shuttle.choiceCancelSub') }}</span>
        </button>
      </div>
    </div>

    <!-- 2 Identify -->
    <div v-else-if="step === 'identify'" class="rounded-2xl border border-line bg-white p-3 shadow-panel sm:p-6">
      <h3 class="m-0 mb-1 text-lg font-semibold">{{ t('shuttle.scanTitle') }}</h3>
      <p class="mt-0 mb-1 text-sm text-slate-500">{{ t('shuttle.identifyHint') }}</p>

      <div class="identify-grid">
        <button type="button" class="identify-card"
          :class="{ 'identify-card--active': barcodeBusy, 'identify-card--disabled': resolving }"
          :disabled="barcodeBusy || resolving" @click="toggleBarcodePanel">
          <i class="pi pi-barcode identify-card__icon" />
          <span class="identify-card__title">{{ t('shuttle.identifyBarcode') }}</span>
          <span class="identify-card__sub">{{ t('shuttle.identifyBarcodeSub') }}</span>
        </button>

        <button type="button" class="identify-card"
          :class="{ 'identify-card--active': nfcDialog, 'identify-card--disabled': resolving }" :disabled="resolving"
          @click="toggleNfcPanel">
          <i class="pi pi-wifi identify-card__icon" />
          <span class="identify-card__title">{{ t('shuttle.identifyNfc') }}</span>
          <span class="identify-card__sub">{{ nfcDialog ? t('shuttle.stopNfc') : t('shuttle.identifyNfcSub') }}</span>
        </button>

        <button type="button" class="identify-card"
          :class="{ 'identify-card--active': inputDialog, 'identify-card--disabled': resolving }" :disabled="resolving"
          @click="toggleInputPanel">
          <i class="pi pi-id-card identify-card__icon" />
          <span class="identify-card__title">{{ t('shuttle.identifyInput') }}</span>
          <span class="identify-card__sub">{{ t('shuttle.identifyInputSub') }}</span>
        </button>
      </div>

      <Dialog v-model:visible="inputDialog" :header="t('shuttle.inputDialogTitle')" dismissable-mask
        class="identify-dialog"
        :pt="{ root: { class: 'identify-dialog-root' }, mask: { class: 'identify-dialog-mask' } }"
        @hide="onInputDialogHide">
        <div class="mt-2 mb-4">
          <FloatLabel class="w-full">
            <InputText id="manualCode" :model-value="manualCode" class="w-full" :maxlength="MANUAL_CODE_MAX"
              :placeholder="t('shuttle.scanManualPh')" @update:model-value="onManualCodeInput"
              @keydown.enter="applyManualScan" />
            <label for="manualCode">{{ t('shuttle.scanManual') }}</label>
          </FloatLabel>
        </div>
        <Button class="w-full" :label="t('shuttle.scanApply')" icon="pi pi-check" :ripple="false" :loading="resolving"
          :disabled="resolving" @click="applyManualScan" size="large" />
      </Dialog>
    </div>

    <!-- 3 Agree -->
    <div v-else-if="step === 'agree' && scanned"
      class="agree-sheet rounded-2xl border border-line bg-white shadow-panel">
      <div ref="agreeScrollRef" class="agree-sheet__scroll">
        <h3 class="m-0 mb-3">
          <span class="text-lg">{{ agreeTitle.main }}</span>
          <span v-if="agreeTitle.note" class="text-lg italic font-normal">&nbsp;{{ agreeTitle.note }}</span>
        </h3>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr] mb-4">
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.name" class="w-full" readonly />
              <label for="fullName">{{ t('shuttle.fullName') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.cardId" class="w-full" readonly />
              <label for="cardId">{{ t('shuttle.cardId') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.citizenId" class="w-full" readonly />
              <label for="citizenId">{{ t('shuttle.citizenId') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.dept" class="w-full" readonly />
              <label for="dept">{{ t('shuttle.dept') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.routeNumber" class="w-full" readonly />
              <label for="routeNumber">{{ t('shuttle.routeNumber') }}</label>
            </FloatLabel>
          </div>
          <div class="route-field">
            <FloatLabel class="route-field__line">
              <Textarea id="route" :model-value="scanned.routeName" class="w-full" readonly auto-resize rows="1" />
              <label for="route">{{ t('shuttle.route') }}</label>
            </FloatLabel>
            <FloatLabel class="route-field__wrap">
              <Textarea id="route-mobile" :model-value="scanned.routeName" class="route-wrap w-full" readonly
                auto-resize rows="1" />
              <label for="route-mobile">{{ t('shuttle.route') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <DatePicker v-model="agreementDateValue" inputId="agreementDate" dateFormat="dd/mm/yy"
                :showIcon="agreeMode === 'cancel'" iconDisplay="input" fluid :readonly="agreeMode !== 'cancel'"
                :minDate="cancelMinDate" :invalid="agreeMode === 'cancel' && !!cancelErrors.endDate" appendTo="self"
                class="datepicker-top" />
              <label for="agreementDate">{{
                agreeMode === 'cancel' ? t('shuttle.cancelDate') : t('shuttle.startDate')
              }}</label>
            </FloatLabel>
            <small v-if="agreeMode === 'cancel' && cancelErrors.endDate" class="p-error mt-1 block">{{
              cancelErrors.endDate
            }}</small>
          </div>
        </div>

        <div v-if="agreeMode === 'cancel'" class="mt-4 mb-4 grid w-full grid-cols-1">
          <FloatLabel>
            <Textarea id="cancelReason" v-model="scanned.cancelReason" class="route-wrap w-full"
              :invalid="!!cancelErrors.cancelReason" auto-resize rows="1"
              @update:model-value="cancelErrors.cancelReason = ''" />
            <label for="cancelReason">{{ t('shuttle.cancelReason') }}</label>
          </FloatLabel>
          <small v-if="cancelErrors.cancelReason" class="p-error mt-1 block">{{ cancelErrors.cancelReason }}</small>
        </div>

        <div class="mb-4 space-y-2 text-sm text-slate-700">
          <div class="rounded-xl border border-line bg-slate-50 p-3">
            <div class="terms-html" v-html="agreementHtml" />
          </div>
        </div>

        <p class="mb-2 text-sm font-semibold text-center text-slate-900">{{ t('shuttle.signLabel') }}</p>
        <button type="button" class="sign-tap-area"
          :class="{ 'sign-tap-area-success': signature, 'sign-tap-area-default': !signature }"
          :aria-label="signature ? t('shuttle.signTapResign') : t('shuttle.signTapHint')" @click="openSignDialog">
          <img v-if="signature" :src="signature" alt="" class="sign-tap-area__img" />
          <span v-else class="sign-tap-area__ph">
            <i class="pi pi-pencil" />
            {{ t('shuttle.signTapHint') }}
          </span>
        </button>

        <div v-if="signature" class="mt-4">
          <p class="m-0 mb-3 text-center text-sm font-semibold text-slate-900">
            {{ scanned.name }} <span class="text-green-700 font-semibold">{{ t('shuttle.signedBy') }}</span>
          </p>
          <FloatLabel>
            <InputText :model-value="formatDateTime(signedAt.toISOString())" class="w-full" readonly />
            <label for="signedAt">{{ t('shuttle.signedAt') }}</label>
          </FloatLabel>
        </div>
      </div>

      <div v-if="signature" class="agree-sheet__bar">
        <Button class="w-full" :label="t('shuttle.submitAgree')" icon="pi pi-check" :ripple="false"
          :loading="submitting" :disabled="submitting" @click="submitAgreement" size="large" />
      </div>
    </div>
  </div>

  <Dialog v-model:visible="alertVisible" modal :dismissable-mask="false" :show-header="false" class="alert-dialog"
    :pt="{ root: { class: 'alert-dialog-root' }, mask: { class: 'alert-dialog-mask' } }" @hide="closeAlert">
    <p class="alert-dialog__message" :class="`alert-dialog__message--${alertSeverity}`">{{ alertMessage }}</p>
    <Button class="w-full" :label="`${t('common.cancel')} (${alertSeconds})`" icon="pi pi-times" :ripple="false"
      @click="closeAlert" size="large" />
  </Dialog>

  <Dialog v-model:visible="nfcDialog"
    :header="nfcPurpose === 'hrConfirm' ? t('shuttle.hrConfirmTitle') : t('shuttle.identifyNfc')" dismissable-mask
    class="identify-dialog" :pt="{ root: { class: 'identify-dialog-root' }, mask: { class: 'identify-dialog-mask' } }"
    @hide="onNfcDialogHide" closable="false">
    <div class="nfc-lottie" aria-hidden="true">
      <Vue3Lottie v-if="nfcDialog" :animation-data="nfcTapAnimation" :height="180" :width="180" :loop="true"
        :auto-play="true" />
    </div>
    <div class="nfc-link" :class="`nfc-link--${nfcLink}`" role="status">
      <i :class="nfcLinkIcon" />
      <strong>{{ nfcLinkTitle }}</strong>
    </div>
    <p class="nfc-link__hint">{{ t('shuttle.scanNfcHint') }}</p>
    <div class="nfc-link__actions">
      <Button :label="nfcOn ? t('shuttle.stopNfc') : t('shuttle.startNfc')" :icon="nfcOn ? 'pi pi-stop' : 'pi pi-wifi'"
        :disabled="nfcLink === 'none' || nfcLink === 'checking' || submitting || resolving" :ripple="false"
        @click="toggleNfcListening" size="large" />
    </div>
  </Dialog>

  <Dialog v-model:visible="signDialog" modal :closable="false" :dismissable-mask="false" :show-header="false"
    class="shuttle-sign-dialog" :pt="{
      root: { class: 'shuttle-sign-dialog-root' },
      content: { class: 'shuttle-sign-dialog-content' },
    }" @hide="onSignDialogHide" @show="onSignDialogShow">
    <div class="sign-landscape" :class="{ 'sign-landscape--ready': signPadReady }">
      <header class="sign-landscape__bar">
        <div class="sign-landscape__titles">
          <strong>{{ t('shuttle.dialogTitle') }}</strong>
        </div>
        <Button :label="t('common.cancel')" text severity="secondary" size="large" :ripple="false"
          :disabled="!signPadReady" @click="closeSignDialog" />
      </header>
      <div class="sign-landscape__pad">
        <AppSignaturePad :key="signSession" ref="dialogPadRef" landscape fullscreen :show-actions="false"
          :compact-preview="false" @ready="onSignPadReady" />
      </div>
      <div class="sign-landscape__footer">
        <div class="sign-landscape__actions">
          <Button :label="t('shuttle.clearSign')" icon="pi pi-trash" severity="secondary" size="large" :ripple="false"
            :disabled="!signPadReady" @click="dialogPadRef?.clear()" />
          <Button :label="t('shuttle.confirmSign')" icon="pi pi-check" size="large" :ripple="false"
            :disabled="!signPadReady" @click="confirmDialogSign" />
        </div>
      </div>
    </div>
  </Dialog>
</template>

<style scoped>
.shuttle-page {
  position: relative;
  --type-title: 1.35rem;
  --type-heading: 1.125rem;
  --type-body: 0.9375rem;
  --type-small: 0.875rem;
  --type-caption: 0.8rem;
  --type-input: 1rem;
  --type-step: 0.875rem;
  --type-step-meta: 0.75rem;
}

/* Phone: body at 16px so terms and fields stay readable. */
@media (max-width: 767px) {
  .shuttle-page {
    --type-title: 1.25rem;
    --type-heading: 1.125rem;
    --type-body: 1rem;
    --type-small: 0.9375rem;
    --type-caption: 0.8125rem;
    --type-input: 1rem;
    --type-step: 0.9375rem;
    --type-step-meta: 0.8125rem;
  }
}

/* Tablet: one step larger, still short of a desktop headline. */
@media (min-width: 768px) and (max-width: 1023px) {
  .shuttle-page {
    --type-title: 1.625rem;
    --type-heading: 1.375rem;
    --type-body: 1.125rem;
    --type-small: 1.0625rem;
    --type-caption: 0.9375rem;
    --type-input: 1.125rem;
    --type-step: 1.0625rem;
    --type-step-meta: 0.9375rem;
  }
}

.shuttle-page :deep(.text-lg) {
  font-size: var(--type-heading);
  line-height: 1.35;
}

.shuttle-page :deep(.text-sm) {
  font-size: var(--type-body);
  line-height: 1.45;
}

.shuttle-page :deep(.p-inputtext),
.shuttle-page :deep(textarea) {
  font-size: var(--type-input);
}

.shuttle-page :deep(.p-floatlabel label) {
  font-size: var(--type-caption);
}

.shuttle-page :deep(.p-button) {
  font-size: var(--type-small);
}

.shuttle-steps-mobile__row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.4rem;
}

.shuttle-steps-mobile__progress-text {
  flex-shrink: 0;
  font-size: var(--type-step-meta);
  color: #64748b;
}

.shuttle-steps-mobile__label {
  font-size: var(--type-step);
  font-weight: 600;
  color: #0f172a;
  text-align: right;
}

.shuttle-steps-mobile__track {
  height: 0.35rem;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
}

.shuttle-steps-mobile__fill {
  height: 100%;
  border-radius: inherit;
  background: #45cca5;
  transition: width 0.25s ease;
}

.choice-hero__title {
  margin: 0 0 0.5rem;
  font-size: var(--type-title);
  font-weight: 700;
  color: #0f172a;
  text-align: center;
}

.choice-hero__hint {
  margin: 0 0 1.5rem;
  text-align: center;
  color: #64748b;
  font-size: var(--type-body);
}

.choice-hero__actions {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 640px) {
  .choice-hero__actions {
    grid-template-columns: 1fr 1fr;
  }
}

.choice-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 10rem;
  padding: 1.25rem 1rem;
  border-radius: 1.25rem;
  border: 2px solid #e2e8f0;
  background: #f8fafc;
  cursor: pointer;
  text-align: center;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.15s ease;
}

.choice-card:active {
  transform: scale(0.98);
}

.choice-card--register {
  border-color: #99f6e4;
  background: linear-gradient(165deg, #f0fdfa 0%, #ccfbf1 100%);
  color: #0f766e;
}

.choice-card--cancel {
  border-color: #fecaca;
  background: linear-gradient(165deg, #fff1f2 0%, #ffe4e6 100%);
  color: #be123c;
}

.choice-card__icon {
  font-size: 2.25rem;
  line-height: 1;
}

.choice-card__label {
  font-size: var(--type-heading);
  font-weight: 700;
}

.choice-card__sub {
  font-size: var(--type-caption);
  opacity: 0.8;
  max-width: 16rem;
}

.identify-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.75rem;
}

@media (min-width: 640px) {
  .identify-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .identify-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.identify-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  min-height: 7rem;
  padding: 1rem;
  border-radius: 1rem;
  border: 2px solid #e2e8f0;
  background: #fff;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.identify-card--active {
  border-color: #0f766e;
  box-shadow: 0 0 0 3px rgb(15 118 110 / 12%);
}

.identify-card--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.shuttle-resolving {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  background: rgb(15 23 42 / 45%);
  color: #fff;
  font-size: var(--type-body);
  font-weight: 600;
}

.shuttle-resolving i {
  font-size: 2rem;
}

.identify-card__icon {
  font-size: 1.5rem;
  color: #0f766e;
}

.identify-card__title {
  font-size: var(--type-heading);
  font-weight: 700;
  color: #0f172a;
}

.identify-card__sub {
  font-size: var(--type-caption);
  color: #64748b;
}

.nfc-lottie {
  display: flex;
  justify-content: center;
  margin: 0.25rem 0 0.75rem;
}

.nfc-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
  padding: 1rem;
  border-radius: 0.9rem;
  font-size: var(--type-heading, 1.125rem);
}

.nfc-link i {
  font-size: 1.75rem;
}

.nfc-link strong {
  line-height: 1.35;
}

.nfc-link--connected {
  background: #ecfdf5;
  color: #047857;
}

.nfc-link--off,
.nfc-link--none {
  background: #fef2f2;
  color: #b91c1c;
}

.nfc-link--checking {
  background: #f8fafc;
  color: #475569;
}

.nfc-link__hint {
  margin: 0 0 1rem;
  color: #475569;
  font-size: var(--type-body, 1rem);
}

.nfc-link__actions {
  display: flex;
  justify-content: flex-end;
}

.route-wrap {
  resize: none;
  overflow: hidden;
  white-space: pre-wrap;
  overflow-wrap: break-word;
}

.route-field__wrap {
  display: none;
}

@media (max-width: 767px) {
  .route-field__line {
    display: none;
  }

  .route-field__wrap {
    display: block;
  }
}

.agree-sheet {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.agree-sheet__scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1rem;
}

.agree-sheet__bar {
  flex-shrink: 0;
  z-index: 2;
  background: #fff;
  border-top: 1px solid #e2e8f0;
  padding: 0.75rem 1rem;
}

@media (min-width: 640px) {
  .agree-sheet__scroll {
    padding: 1.25rem;
  }

  .agree-sheet__bar {
    padding-left: 1.25rem;
    padding-right: 1.25rem;
  }
}

.terms-html :deep(p) {
  margin: 0 0 0.5rem;
  line-height: 1.375;
}

.terms-html :deep(p:last-child) {
  margin-bottom: 0;
}

.terms-html :deep(strong),
.terms-html :deep(b) {
  font-weight: 700;
}

.terms-html :deep(ul),
.terms-html :deep(ol) {
  margin: 0 0 0.5rem;
  padding-left: 1.25rem;
}

.sign-tap-area {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 7.5rem;
  padding: 0.75rem;
  border: 1px dashed #94a3b8;
  border-radius: 12px;
  text-align: center;
  cursor: pointer;
}

.sign-tap-area-default {
  border-color: #94a3b8;
  background: #f0f5f3;
}

.sign-tap-area-success {
  border-color: #29df8a;
  background: #e3f4ec;
}

.sign-tap-area:active {
  background: #f1f5f9;
}

.sign-tap-area__ph {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: var(--type-body);
}

.sign-tap-area__img {
  max-height: 6rem;
  max-width: 100%;
  object-fit: contain;
}

.sign-landscape {
  --type-heading: 1rem;
  --type-body: 0.9375rem;
  display: flex;
  flex: 1;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  padding: 0;
  gap: 0.75rem;
}

.sign-landscape:not(.sign-landscape--ready) .sign-landscape__pad :deep(.signature-canvas) {
  pointer-events: none;
}

.sign-landscape__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  flex-shrink: 0;
}

.sign-landscape__titles {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.sign-landscape__titles strong {
  font-size: var(--type-heading);
}

.sign-landscape :deep(.p-button) {
  font-size: var(--type-body);
}

@media (max-width: 767px) {
  .sign-landscape {
    --type-heading: 1rem;
    --type-body: 0.9375rem;
  }
}

@media (min-width: 768px) and (max-width: 1023px) {
  .sign-landscape {
    --type-heading: 1.125rem;
    --type-body: 1rem;
  }
}

.sign-landscape__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.sign-landscape__pad {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.sign-landscape__pad :deep(.signature-pad-root) {
  flex: none;
  width: 100%;
  height: auto;
}

.sign-landscape__pad :deep(.signature-wrap--fullscreen) {
  flex: none;
  width: 100%;
  height: min(16rem, 42dvh);
  min-height: 0;
  max-height: 42dvh;
}

@media (min-width: 768px) and (max-width: 1023px) {
  .sign-landscape {
    gap: 1rem;
  }

  .sign-landscape__pad :deep(.signature-wrap--fullscreen) {
    height: min(26rem, 50dvh);
    max-height: 50dvh;
  }
}

.sign-landscape__footer {
  flex-shrink: 0;
  padding: 0;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
}

/* Dialog is teleported, so these rules must be global to reach the root. */
:global(.p-dialog-mask:has(.shuttle-sign-dialog-root)),
:global(.identify-dialog-mask),
:global(.alert-dialog-mask) {
  padding: calc(1rem + var(--safe-top, 0px)) calc(1rem + var(--safe-right, 0px)) calc(1rem + var(--safe-bottom, 0px)) calc(1rem + var(--safe-left, 0px)) !important;
  align-items: center !important;
  justify-content: center !important;
}

:global(.shuttle-sign-dialog-root) {
  display: flex !important;
  flex-direction: column !important;
  width: calc(100vw - 2rem - var(--safe-left, 0px) - var(--safe-right, 0px)) !important;
  max-width: 28rem !important;
  height: auto !important;
  max-height: min(78dvh, calc(100dvh - 2rem - var(--safe-top, 0px) - var(--safe-bottom, 0px))) !important;
  margin: 0 !important;
  border-radius: 1rem !important;
}

:global(.identify-dialog-root),
:global(.alert-dialog-root) {
  width: min(26rem, calc(100vw - 2rem - var(--safe-left, 0px) - var(--safe-right, 0px))) !important;
  max-height: min(78dvh, calc(100dvh - 2rem - var(--safe-top, 0px) - var(--safe-bottom, 0px))) !important;
  margin: 0 !important;
}

.alert-dialog__message {
  margin: 1rem 0;
  padding: 1rem;
  border-radius: 0.5rem;
  border: 1px solid;
  box-shadow: 0 0 10px 0 rgba(0, 0, 0, 0.1);
  font-size: var(--type-body);
  line-height: 1.45;
  text-align: center;
}

.alert-dialog__message--warn {
  background: #fff7ed;
  border-color: #fdba74;
  color: #9a3412;
}

.alert-dialog__message--success {
  background: #e3f4ec;
  border-color: #29df8a;
  color: #166534;
}

:global(.shuttle-sign-dialog-content) {
  display: flex !important;
  flex: 1 1 auto !important;
  flex-direction: column !important;
  min-height: 0 !important;
  height: auto !important;
  overflow: auto !important;
  padding: 0.75rem !important;
}

@media (min-width: 768px) and (max-width: 1023px) {
  :global(.shuttle-sign-dialog-root) {
    max-width: 46rem !important;
    max-height: min(82dvh, calc(100dvh - 2rem - var(--safe-top, 0px) - var(--safe-bottom, 0px))) !important;
  }

  :global(.shuttle-sign-dialog-content) {
    padding: 1.25rem 1.5rem !important;
  }
}

.datepicker-top {
  position: relative;
}

.datepicker-top :deep(.p-datepicker-panel) {
  top: auto !important;
  bottom: 100% !important;
  margin-bottom: 10px;
}
</style>
