<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useToast } from 'primevue/usetoast'
import Button from '@/components/ui/AppButton.vue'
import InputText from '@/components/ui/AppInputText.vue'
import Select from '@/components/ui/AppSelect.vue'
import Message from '@/components/ui/AppMessage.vue'
import Dialog from '@/components/ui/AppDialog.vue'
import Checkbox from 'primevue/checkbox'
import DatePicker from 'primevue/datepicker'
import FloatLabel from '@/components/ui/AppFloatLabel.vue'
import AppSignaturePad from '@/components/ui/AppSignaturePad.vue'
import { detectDeviceShell, hasWebNfc, type DeviceShell } from '@/adapters/platform'
import { useScan } from '@/composables/useScan'
import { lockLandscape, unlockOrientation } from '@/services/signature'
import {
  SHUTTLE_ROUTES,
  useShuttleStore,
  type ShuttleAgreementMode,
  type ShuttleEmployee,
} from '@/stores/shuttle'
import { formatDateTime } from '@/utils/format'

type FlowStep = 'demand' | 'success' | 'scan' | 'choice' | 'agree'

const { t } = useI18n()
const toast = useToast()
const shuttle = useShuttleStore()
const { last, nfcOn, liveScan, stopLive, startNfc, stopNfc } = useScan()

const shell = ref<DeviceShell>(detectDeviceShell())
const step = ref<FlowStep>('demand')

const preferAppUx = computed(() => shell.value === 'mobile')
const formGridClass = computed(() =>
  shell.value === 'mobile'
    ? 'grid grid-cols-1 gap-3'
    : 'grid grid-cols-2 gap-5',
)

// Demand form
const dept = ref('')
const fullName = ref('')
const cardId = ref('')
const route = ref<string | null>(null)
const startDate = ref<Date | null>(null)
const routeOptions = SHUTTLE_ROUTES.map((r) => ({ label: r, value: r }))

// Scan / employee
const manualCode = ref('')
const scanned = ref<ShuttleEmployee | null>(null)
const qrLive = ref(false)
const lastDemandId = ref<string | undefined>()

// Agreement
const agreeMode = ref<ShuttleAgreementMode>('register')
const agreed = ref(false)
const signature = ref('')
const signedAt = ref(new Date())
const signDialog = ref(false)
const dialogPadRef = ref<InstanceType<typeof AppSignaturePad> | null>(null)
const inlinePadRef = ref<InstanceType<typeof AppSignaturePad> | null>(null)

const stepIndex = computed(() => {
  const order: FlowStep[] = ['demand', 'success', 'scan', 'choice', 'agree']
  return order.indexOf(step.value)
})

const stepLabels = computed(() => [
  t('shuttle.stepDemand'),
  t('shuttle.stepSuccess'),
  t('shuttle.stepScan'),
  t('shuttle.stepChoice'),
  t('shuttle.stepAgree'),
])

const stepCount = computed(() => stepLabels.value.length)
const stepProgressPct = computed(() => ((stepIndex.value + 1) / stepCount.value) * 100)
const currentStepLabel = computed(() => stepLabels.value[stepIndex.value] ?? '')

function refreshShell() {
  shell.value = detectDeviceShell()
}

function resetAgreementFields() {
  agreed.value = false
  signature.value = ''
  signedAt.value = new Date()
  inlinePadRef.value?.clear()
  dialogPadRef.value?.clear()
}

function submitDemand() {
  if (!dept.value.trim() || !fullName.value.trim() || !cardId.value.trim() || !route.value || !startDate.value) {
    toast.add({ severity: 'warn', summary: t('shuttle.demandRequired'), life: 3000 })
    return
  }
  const row = shuttle.submitDemand({
    dept: dept.value.trim(),
    name: fullName.value.trim(),
    cardId: cardId.value.trim(),
    route: route.value,
    startDate: startDate.value.toISOString().slice(0, 10),
  })
  lastDemandId.value = row.id
  step.value = 'success'
}

function goScan() {
  step.value = 'scan'
}

function resolveEmployee(code: string) {
  const emp = shuttle.findByCardId(code)
  if (!emp) {
    toast.add({
      severity: 'warn',
      summary: t('shuttle.scanNotFound', { code }),
      life: 3500,
    })
    return
  }
  scanned.value = emp
  void stopNfc()
  void stopLive()
  qrLive.value = false
  step.value = 'choice'
}

function applyManualScan() {
  if (!manualCode.value.trim()) return
  resolveEmployee(manualCode.value.trim())
}

async function toggleNfc() {
  if (nfcOn.value) {
    await stopNfc()
    return
  }
  try {
    await startNfc()
  } catch (err) {
    toast.add({
      severity: 'warn',
      summary: err instanceof Error ? err.message : String(err),
      life: 3500,
    })
  }
}

async function toggleQr() {
  if (qrLive.value) {
    await stopLive()
    qrLive.value = false
    return
  }
  qrLive.value = true
  await liveScan('shuttle-qr', () => {
    if (last.value?.value) resolveEmployee(last.value.value)
  })
}

watch(last, (v) => {
  if (step.value === 'scan' && v?.value) resolveEmployee(v.value)
})

function chooseMode(mode: ShuttleAgreementMode) {
  agreeMode.value = mode
  resetAgreementFields()
  if (scanned.value) {
    // Prefill from scan; prefer demand route/dept if same card
    const demand = shuttle.latestDemandForCard(scanned.value.cardId)
    if (demand) {
      scanned.value = {
        ...scanned.value,
        dept: demand.dept || scanned.value.dept,
        route: demand.route || scanned.value.route,
        name: demand.name || scanned.value.name,
      }
      lastDemandId.value = demand.id
    }
  }
  step.value = 'agree'
}

function openSignDialog() {
  signDialog.value = true
}

async function onSignDialogShow() {
  await lockLandscape()
  await nextTick()
  setTimeout(() => void dialogPadRef.value?.refresh(), 180)
  setTimeout(() => void dialogPadRef.value?.refresh(), 450)
}

async function onSignDialogHide() {
  await unlockOrientation()
}

function closeSignDialog() {
  signDialog.value = false
}

async function confirmDialogSign() {
  const dataUrl = dialogPadRef.value?.save() || ''
  if (!dataUrl) {
    toast.add({ severity: 'warn', summary: t('shuttle.needSign'), life: 2500 })
    return
  }
  signature.value = dataUrl
  closeSignDialog()
}

function submitAgreement() {
  if (!scanned.value) return
  if (!agreed.value) {
    toast.add({ severity: 'warn', summary: t('shuttle.needAgree'), life: 2500 })
    return
  }
  if (!signature.value) {
    toast.add({ severity: 'warn', summary: t('shuttle.needSign'), life: 2500 })
    return
  }
  shuttle.submitAgreement({
    demandId: lastDemandId.value,
    mode: agreeMode.value,
    name: scanned.value.name,
    cardId: scanned.value.cardId,
    dept: scanned.value.dept,
    route: scanned.value.route,
    signaturePng: signature.value,
    signedAt: signedAt.value.toISOString(),
  })
  toast.add({ severity: 'success', summary: t('shuttle.agreeSaved'), life: 2500 })
  step.value = 'demand'
  scanned.value = null
  resetAgreementFields()
}

onMounted(() => {
  refreshShell()
  window.addEventListener('resize', refreshShell)
})

onUnmounted(() => {
  window.removeEventListener('resize', refreshShell)
  void unlockOrientation()
  void stopNfc()
  void stopLive()
})
</script>

<template>
  <div class="shuttle-page mb-2.5">
    <!-- Web / tablet: full stepper -->
    <ol v-if="!preferAppUx" class="shuttle-steps" aria-label="steps">
      <li v-for="(label, i) in stepLabels" :key="label" class="shuttle-steps__item" :class="{
        'shuttle-steps__item--done': i < stepIndex,
        'shuttle-steps__item--current': i === stepIndex,
        'shuttle-steps__item--upcoming': i > stepIndex,
      }">
        <div class="shuttle-steps__node">
          <span class="shuttle-steps__dot">
            <i v-if="i < stepIndex" class="pi pi-check" />
            <template v-else>{{ i + 1 }}</template>
          </span>
          <span class="shuttle-steps__label">{{ label }}</span>
        </div>
      </li>
    </ol>

    <!-- Mobile: compact progress -->
    <div v-else class="shuttle-steps-mobile mb-3">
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

    <!-- 1 Demand -->
    <div v-if="step === 'demand'" class="rounded-2xl border border-line bg-white p-4 shadow-panel">
      <div class="mb-4 rounded-xl border border-line bg-slate-50 p-3 text-sm">
        <p class="m-0 mb-2 text-sm leading-relaxed text-slate-600">
          <span class="font-semibold text-slate-900">{{ t('shuttle.noteTitle') }}:</span>
          {{ ' ' }}{{ t('shuttle.noteBody') }}
        </p>
        <ul class="m-0 pl-4 text-slate-600">
          <li>
            <i18n-t keypath="shuttle.noteBullet1" tag="span">
              <template #willRide>
                <strong>{{ t('shuttle.willRideYes') }}</strong>
              </template>
            </i18n-t>
          </li>
        </ul>
      </div>

      <div :class="formGridClass">
        <div>
          <FloatLabel>
            <InputText v-model="dept" class="w-full" :placeholder="t('shuttle.deptPh')" />
            <label for="dept">{{ t('shuttle.dept') }}</label>
          </FloatLabel>
        </div>
        <div>
          <FloatLabel>
            <InputText v-model="fullName" class="w-full" :placeholder="t('shuttle.fullNamePh')" />
            <label for="fullName">{{ t('shuttle.fullName') }}</label>
          </FloatLabel>
        </div>
        <div>
          <FloatLabel>
            <InputText v-model="cardId" class="w-full" :placeholder="t('shuttle.cardIdPh')" />
            <label for="cardId">{{ t('shuttle.cardId') }}</label>
          </FloatLabel>
        </div>
        <div>
          <FloatLabel>
            <Select v-model="route" :options="routeOptions" option-label="label" option-value="value" editable
              class="w-full" :placeholder="t('shuttle.routePh')" />
            <label for="route">{{ t('shuttle.route') }}</label>
          </FloatLabel>
        </div>
        <div>
          <FloatLabel>
            <InputText :model-value="t('shuttle.willRideYes')" readonly class="w-full"
              :placeholder="t('shuttle.willRide')" disabled />
            <label for="willRide">{{ t('shuttle.willRide') }}</label>
          </FloatLabel>
        </div>
        <div>
          <FloatLabel>
            <DatePicker v-model="startDate" date-format="dd/mm/yy" show-icon class="w-full" />
            <label for="startDate">{{ t('shuttle.startDate') }}</label>
          </FloatLabel>
        </div>
      </div>

      <Button class="mt-4 w-full sm:w-auto" :label="t('shuttle.submitDemand')" icon="pi pi-send" :ripple="false"
        @click="submitDemand" />
    </div>

    <!-- 2 Success -->
    <div v-else-if="step === 'success'"
      class="flex flex-col items-center rounded-2xl border border-line bg-white p-6 text-center shadow-panel">
      <div class="mb-3 grid size-16 place-items-center rounded-full bg-sky-600 text-3xl text-white">
        <i class="pi pi-check" />
      </div>
      <h3 class="m-0 mb-3 text-xl font-semibold">{{ t('shuttle.successTitle') }}</h3>
      <div class="mb-4 max-w-lg rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        {{ t('shuttle.successBody') }}
      </div>
      <Button :label="preferAppUx ? t('shuttle.continueQr') : t('shuttle.continueNfc')" icon="pi pi-arrow-right"
        :ripple="false" @click="goScan" />
    </div>

    <!-- 3 Scan -->
    <div v-else-if="step === 'scan'" class="rounded-2xl border border-line bg-white p-4 shadow-panel">
      <h3 class="m-0 mb-2 text-lg font-semibold">{{ t('shuttle.scanTitle') }}</h3>
      <p class="mt-0 mb-3 text-sm text-slate-500">
        {{ preferAppUx ? t('shuttle.scanQrHint') : t('shuttle.scanNfcHint') }}
      </p>
      <Message severity="info" class="mb-3">{{ t('shuttle.mockHint') }}</Message>

      <div v-if="!preferAppUx" class="mb-3 flex flex-wrap gap-2">
        <Button :label="nfcOn ? t('shuttle.stopNfc') : t('shuttle.startNfc')"
          :icon="nfcOn ? 'pi pi-stop' : 'pi pi-wifi'" :disabled="!hasWebNfc()" :ripple="false" @click="toggleNfc" />
      </div>
      <div v-else class="mb-3">
        <div id="shuttle-qr" class="mb-2 min-h-48 overflow-hidden rounded-xl border border-line bg-black" />
        <Button :label="qrLive ? t('shuttle.stopQr') : t('shuttle.startQr')"
          :icon="qrLive ? 'pi pi-stop' : 'pi pi-camera'" :ripple="false" @click="toggleQr" />
      </div>

      <div class="mt-4 flex flex-wrap items-end gap-2">
        <div class="min-w-[12rem] flex-1">
          <FloatLabel>
            <InputText v-model="manualCode" class="w-full" :placeholder="t('shuttle.scanManualPh')"
              @keydown.enter="applyManualScan" />
            <label for="manualCode">{{ t('shuttle.scanManual') }}</label>
          </FloatLabel>
        </div>
        <Button :label="t('shuttle.scanApply')" icon="pi pi-check" :ripple="false" @click="applyManualScan" />
      </div>
    </div>

    <!-- 4 Choice -->
    <div v-else-if="step === 'choice'" class="rounded-2xl border border-line bg-white p-6 shadow-panel">
      <h3 class="m-0 mb-2 text-lg font-semibold">{{ t('shuttle.choiceTitle') }}</h3>
      <p v-if="scanned" class="mt-0 mb-4 text-slate-600">
        {{ t('shuttle.choiceHint', { name: scanned.name, cardId: scanned.cardId }) }}
      </p>
      <div class="flex flex-col gap-3 sm:flex-row">
        <Button class="flex-1" :label="t('shuttle.btnRegister')" icon="pi pi-check" :ripple="false"
          @click="chooseMode('register')" />
        <Button class="flex-1" :label="t('shuttle.btnCancelReg')" icon="pi pi-times" severity="secondary"
          :ripple="false" @click="chooseMode('cancel')" />
      </div>
    </div>

    <!-- 5 Agreement -->
    <div v-else-if="step === 'agree' && scanned" class="rounded-2xl border border-line bg-white p-4 shadow-panel"
      :class="!preferAppUx ? 'agree-split' : undefined">
      <!-- Web / tablet: 2 columns -->
      <template v-if="!preferAppUx">
        <div class="agree-split__grid">
          <div class="agree-split__info min-w-0 space-y-3">
            <h3 class="m-0 text-lg font-semibold leading-snug">
              {{ agreeMode === 'register' ? t('shuttle.agreeTitleRegister') : t('shuttle.agreeTitleCancel') }}
            </h3>
            <p class="m-0 mb-4 text-sm font-semibold">{{ t('shuttle.infoSection') }}</p>
            <div class="grid grid-cols-1 gap-5">
              <div>
                <FloatLabel>
                  <InputText :model-value="scanned.name" class="w-full" readonly disabled />
                  <label for="fullName">{{ t('shuttle.fullName') }}</label>
                </FloatLabel>
              </div>
              <div>
                <FloatLabel>
                  <InputText :model-value="scanned.cardId" class="w-full" readonly disabled />
                  <label for="cardId">{{ t('shuttle.cardId') }}</label>
                </FloatLabel>
              </div>
              <div>
                <FloatLabel>
                  <InputText :model-value="scanned.dept" class="w-full" readonly disabled />
                  <label for="dept">{{ t('shuttle.dept') }}</label>
                </FloatLabel>
              </div>
              <div>
                <FloatLabel>
                  <InputText :model-value="scanned.route" class="w-full" readonly disabled />
                  <label for="route">{{ t('shuttle.route') }}</label>
                </FloatLabel>
              </div>
            </div>
            <div class="space-y-2 text-sm text-slate-700">
              <template v-if="agreeMode === 'register'">
                <p class="m-0 mb-2 text-sm font-semibold text-slate-900">{{ t('shuttle.termsRegisterHeading') }}</p>
                <div class="rounded-xl border border-line bg-slate-50 p-2.5">
                  <p class="mt-0 mb-2 font-semibold">{{ t('shuttle.termsRegisterTitle') }}</p>
                  <i18n-t keypath="shuttle.termsRegister" tag="p" class="m-0 leading-snug">
                    <template #amount>
                      <strong>{{ t('shuttle.termsRegisterAmount') }}</strong>
                    </template>
                    <template #trips>
                      <strong>{{ t('shuttle.termsRegisterTrips') }}</strong>
                    </template>
                  </i18n-t>
                  <p class="mb-0 mt-2">{{ t('shuttle.termsApproved') }}</p>
                </div>
              </template>
              <div v-else class="rounded-xl border border-line bg-slate-50 p-2.5">
                {{ t('shuttle.termsCancel') }}
              </div>
            </div>
            <label class="flex items-center gap-2 text-sm mb-4">
              <Checkbox v-model="agreed" :binary="true" />
              {{ t('shuttle.agreeCheck') }}
            </label>
            <div>
              <FloatLabel>
                <InputText :model-value="formatDateTime(signedAt.toISOString())" class="w-full" readonly disabled />
                <label for="signedAt">{{ t('shuttle.signedAt') }}</label>
              </FloatLabel>
            </div>
          </div>

          <div class="agree-split__sign flex min-h-0 min-w-0 flex-col gap-2">
            <p class="m-0 text-sm font-medium">{{ t('shuttle.signLabel') }}</p>
            <div class="agree-split__pad min-h-0 flex-1">
              <AppSignaturePad ref="inlinePadRef" v-model="signature" landscape fullscreen :show-actions="false"
                :compact-preview="true" />
            </div>
            <div class="flex flex-wrap justify-end gap-2 pt-1">
              <Button :label="t('shuttle.clearSign')" icon="pi pi-trash" severity="secondary" :ripple="false"
                @click="inlinePadRef?.clear()" />
              <Button v-if="!signature" :label="t('shuttle.confirmSign')" icon="pi pi-check" :ripple="false"
                @click="inlinePadRef?.save()" />
              <Button v-if="signature" :label="t('shuttle.submitAgree')" icon="pi pi-check" :ripple="false"
                @click="submitAgreement" />
            </div>
          </div>
        </div>
      </template>

      <!-- App / mobile: stacked + tap-to-sign -->
      <template v-else>
        <h3 class="m-0 mb-3 text-lg font-semibold">
          {{ agreeMode === 'register' ? t('shuttle.agreeTitleRegister') : t('shuttle.agreeTitleCancel') }}
        </h3>

        <p class="mb-2 text-sm font-semibold">{{ t('shuttle.infoSection') }}</p>
        <div class="mb-4 grid grid-cols-1 gap-3">
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.name" class="w-full" readonly disabled />
              <label for="fullName">{{ t('shuttle.fullName') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.cardId" class="w-full" readonly disabled />
              <label for="cardId">{{ t('shuttle.cardId') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.dept" class="w-full" readonly disabled />
              <label for="dept">{{ t('shuttle.dept') }}</label>
            </FloatLabel>
          </div>
          <div>
            <FloatLabel>
              <InputText :model-value="scanned.route" class="w-full" readonly disabled />
              <label for="route">{{ t('shuttle.route') }}</label>
            </FloatLabel>
          </div>
        </div>

        <div class="mb-4 space-y-2 text-sm text-slate-700">
          <template v-if="agreeMode === 'register'">
            <p class="m-0 mb-2 text-sm font-semibold text-slate-900">{{ t('shuttle.termsRegisterHeading') }}</p>
            <div class="rounded-xl border border-line bg-slate-50 p-3">
              <p class="m-0 font-semibold">{{ t('shuttle.termsRegisterTitle') }}</p>
              <i18n-t keypath="shuttle.termsRegister" tag="p" class="m-0 leading-snug">
                <template #amount>
                  <strong>{{ t('shuttle.termsRegisterAmount') }}</strong>
                </template>
                <template #trips>
                  <strong>{{ t('shuttle.termsRegisterTrips') }}</strong>
                </template>
              </i18n-t>
              <p class="mb-0 mt-2">{{ t('shuttle.termsApproved') }}</p>
            </div>
          </template>
          <div v-else class="rounded-xl border border-line bg-slate-50 p-3">
            {{ t('shuttle.termsCancel') }}
          </div>
        </div>

        <label class="mb-4 flex items-center gap-2 text-sm">
          <Checkbox v-model="agreed" :binary="true" />
          {{ t('shuttle.agreeCheck') }}
        </label>

        <div class="mb-3">
          <FloatLabel>
            <InputText :model-value="formatDateTime(signedAt.toISOString())" class="w-full" readonly disabled />
            <label for="signedAt">{{ t('shuttle.signedAt') }}</label>
          </FloatLabel>
        </div>

        <p class="mb-2 text-sm font-medium">{{ t('shuttle.signLabel') }}</p>
        <button type="button" class="sign-tap-area"
          :aria-label="signature ? t('shuttle.signTapResign') : t('shuttle.signTapHint')" @click="openSignDialog">
          <img v-if="signature" :src="signature" alt="" class="sign-tap-area__img" />
          <span v-else class="sign-tap-area__ph">
            <i class="pi pi-pencil" />
            {{ t('shuttle.signTapHint') }}
          </span>
        </button>

        <div class="mt-4 flex flex-wrap justify-end gap-2">
          <Button v-if="signature" :label="t('shuttle.submitAgree')" icon="pi pi-check" :ripple="false"
            @click="submitAgreement" />
        </div>
      </template>
    </div>
  </div>

  <!-- App landscape fullscreen sign dialog -->
  <Dialog v-model:visible="signDialog" modal :closable="false" :dismissable-mask="false" :show-header="false"
    class="shuttle-sign-dialog" :pt="{
      root: { class: 'shuttle-sign-dialog-root' },
      content: { class: 'shuttle-sign-dialog-content' },
    }" @hide="onSignDialogHide" @show="onSignDialogShow">
    <div class="sign-landscape">
      <header class="sign-landscape__bar">
        <div class="sign-landscape__titles">
          <strong>{{ t('shuttle.dialogTitle') }}</strong>
        </div>
        <Button :label="t('common.cancel')" text severity="secondary" size="small" :ripple="false"
          @click="closeSignDialog" />
      </header>
      <div class="sign-landscape__pad">
        <AppSignaturePad ref="dialogPadRef" v-model="signature" landscape fullscreen :show-actions="false"
          :compact-preview="false" />
      </div>
      <div class="sign-landscape__footer">
        <div class="sign-landscape__actions">
          <Button :label="t('shuttle.clearSign')" icon="pi pi-trash" severity="secondary" size="small" :ripple="false"
            @click="dialogPadRef?.clear()" />
          <Button :label="t('shuttle.confirmSign')" icon="pi pi-check" size="small" :ripple="false"
            @click="confirmDialogSign" />
        </div>
      </div>
    </div>
  </Dialog>
</template>

<style scoped>
.shuttle-steps {
  display: flex;
  list-style: none;
  margin: 0 0 15px 0;
  padding: 0;
  width: 100%;
  gap: 0;
}

.shuttle-steps__item {
  position: relative;
  flex: 1;
  min-width: 0;
}

.shuttle-steps__item:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 0.9rem;
  left: calc(50% + 1.1rem);
  right: calc(-50% + 1.1rem);
  height: 2px;
  background: #e2e8f0;
  z-index: 0;
}

.shuttle-steps__item--done:not(:last-child)::after {
  background: #34d399;
}

.shuttle-steps__item--current:not(:last-child)::after {
  background: linear-gradient(90deg, #0f766e 50%, #e2e8f0 50%);
}

.shuttle-steps__node {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
  text-align: center;
  padding: 0 0.25rem;
}

.shuttle-steps__dot {
  display: grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: #f1f5f9;
  color: #64748b;
  border: 2px solid #e2e8f0;
}

.shuttle-steps__item--done .shuttle-steps__dot {
  background: #d1fae5;
  border-color: #34d399;
  color: #047857;
  font-size: 0.7rem;
}

.shuttle-steps__item--current .shuttle-steps__dot {
  background: var(--sidebar, #0f766e);
  border-color: var(--sidebar, #0f766e);
  color: #fff;
}

.shuttle-steps__label {
  font-size: 0.75rem;
  line-height: 1.25;
  color: #64748b;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.shuttle-steps__item--current .shuttle-steps__label {
  color: #0f172a;
  font-weight: 600;
}

.shuttle-steps__item--done .shuttle-steps__label {
  color: #047857;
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
  font-size: 0.75rem;
  color: #64748b;
}

.shuttle-steps-mobile__label {
  font-size: 0.875rem;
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
  background: var(--sidebar, #0f766e);
  transition: width 0.25s ease;
}

.agree-split {
  max-height: calc(100dvh - 11rem);
  overflow: hidden;
}

.agree-split__grid {
  display: grid;
  grid-template-columns: minmax(260px, 2fr) minmax(0, 3fr);
  gap: 1rem;
  min-height: 0;
  height: 100%;
  max-height: calc(100dvh);
}

.agree-split__info {
  overflow: auto;
  padding-right: 0.25rem;
}

.agree-split__sign {
  min-height: 0;
}

.agree-split__pad :deep(.signature-pad-root) {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.agree-split__pad :deep(.signature-pad-root--confirmed) {
  height: auto;
  flex: 0 0 auto;
}

.agree-split__pad :deep(.signature-wrap--fullscreen) {
  flex: 1;
  min-height: 180px;
  height: auto;
  max-height: none;
}

.agree-split__sign .flex.flex-wrap {
  justify-content: flex-end;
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
  background: #f8fafc;
  color: #64748b;
  text-align: center;
  cursor: pointer;
}

.sign-tap-area:active {
  background: #f1f5f9;
}

.sign-tap-area__ph {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.95rem;
}

.sign-tap-area__img {
  max-height: 6rem;
  max-width: 100%;
  object-fit: contain;
}

.sign-landscape {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  padding: 12px 0 0 0;
  gap: 1rem;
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
  font-size: 0.95rem;
}

.sign-landscape__titles span {
  font-size: 0.75rem;
  color: #64748b;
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
}

.sign-landscape__pad :deep(.signature-pad-root),
.sign-landscape__pad :deep(.signature-wrap--fullscreen) {
  height: 100%;
  min-height: 0;
  max-height: none;
}

.sign-landscape__footer {
  flex-shrink: 0;
  padding: 0;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
}

.shuttle-sign-dialog-root {
  width: 100vw !important;
  max-width: 100vw !important;
  height: 100dvh !important;
  margin: 0 !important;
  border-radius: 0 !important;
}

.shuttle-sign-dialog-content {
  display: flex;
  flex-direction: column;
  height: 100dvh !important;
  padding: 0 !important;
  overflow: hidden;
}

@media (max-width: 767px) {
  .agree-split {
    max-height: none;
    overflow: visible;
  }

  .agree-split__grid {
    grid-template-columns: 1fr;
    max-height: none;
  }
}
</style>
