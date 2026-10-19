<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ShuttleAgreement } from '@/stores/shuttle'
import { formatDateTime } from '@/utils/format'

defineProps<{
  agreement: ShuttleAgreement
  /** When true, used as on-screen preview (scaled paper). When false, print target. */
  preview?: boolean
  /** Timestamp set when user clicks Print (HR confirm section). */
  printedAt?: string | null
}>()

const { t } = useI18n()
</script>

<template>
  <article class="shuttle-sheet" :class="preview ? 'shuttle-sheet--preview' : 'shuttle-sheet--print'">
    <header class="shuttle-sheet__header">
      <h1 class="shuttle-sheet__title">
        {{
          agreement.mode === 'register'
            ? t('shuttle.agreeTitleRegister')
            : t('shuttle.agreeTitleCancel')
        }}
      </h1>
    </header>

    <div class="shuttle-sheet__info-container">
      <h2 class="shuttle-sheet__section_info">{{ t('shuttle.infoSection') }}</h2>
      <p class="shuttle-sheet__badge">
        {{
          agreement.mode === 'register'
            ? t('shuttle.printModeRegister')
            : t('shuttle.printModeCancel')
        }}
      </p>
    </div>
    <div class="shuttle-sheet__grid-container">
      <div class="shuttle-sheet__grid">
        <div class="shuttle-sheet__field">
          <span class="shuttle-sheet__label">{{ t('shuttle.fullName') }}</span>
          <span class="shuttle-sheet__value">{{ agreement.name }}</span>
        </div>
        <div class="shuttle-sheet__field">
          <span class="shuttle-sheet__label">{{ t('shuttle.cardId') }}</span>
          <span class="shuttle-sheet__value">{{ agreement.cardId }}</span>
        </div>
        <div class="shuttle-sheet__field">
          <span class="shuttle-sheet__label">{{ t('shuttle.dept') }}</span>
          <span class="shuttle-sheet__value">{{ agreement.dept }}</span>
        </div>
      </div>
      <div class="shuttle-sheet__field shuttle-sheet__field--route">
        <span class="shuttle-sheet__label">{{ t('shuttle.route') }}</span>
        <span class="shuttle-sheet__value">{{ agreement.route }}</span>
      </div>
    </div>

    <template v-if="agreement.mode === 'register'">
      <h2 class="shuttle-sheet__section">{{ t('shuttle.termsRegisterHeading') }}</h2>
      <div class="shuttle-sheet__terms">
        <p class="shuttle-sheet__terms-lead">{{ t('shuttle.termsRegisterTitle') }}</p>
        <i18n-t keypath="shuttle.termsRegister">
          <template #amount>
            <strong>{{ t('shuttle.termsRegisterAmount') }}</strong>
          </template>
          <template #trips>
            <strong>{{ t('shuttle.termsRegisterTrips') }}</strong>
          </template>
        </i18n-t>
        <p class="shuttle-sheet__terms-confirm">{{ t('shuttle.termsApproved') }}</p>
      </div>
    </template>
    <template v-else>
      <h2 class="shuttle-sheet__section">{{ t('shuttle.agreeTitleCancel') }}</h2>
      <p class="shuttle-sheet__terms">{{ t('shuttle.termsCancel') }}</p>
    </template>
    <p class="shuttle-sheet__agreed">☑ {{ t('shuttle.agreeCheck') }}</p>

    <h2 class="shuttle-sheet__section">{{ t('shuttle.signLabel') }} <span class="shuttle-sheet__value">{{
      formatDateTime(agreement.signedAt) }}</span></h2>
    <div class="shuttle-sheet__sign-box">
      <img :src="agreement.signaturePng" alt="signature" class="shuttle-sheet__sign-img" />
    </div>

    <h2 class="shuttle-sheet__section">
      {{ t('shuttle.printConfirmBox') }}
      <span v-if="printedAt" class="shuttle-sheet__value">{{ formatDateTime(printedAt) }}</span>
    </h2>
    <div class="shuttle-sheet__hr-box" />
    <p class="shuttle-sheet__hr-name">
      {{ t('shuttle.printConfirmName') }}: <strong>{{ agreement.name }}</strong>
    </p>
  </article>
</template>

<style scoped>
.shuttle-sheet {
  background: #fff;
  color: #111;
  box-sizing: border-box;
}

.shuttle-sheet--preview {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: 1.25rem 1.5rem;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgb(15 23 42 / 8%);
  height: auto;
  overflow: visible;
  font-size: clamp(11px, 1.2vw, 13px);
}

.shuttle-sheet--print {
  display: none;
}

.shuttle-sheet__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 1em;
  border-bottom: 2px solid #1e3a5f;
  padding-bottom: 0.6em;
}

.shuttle-sheet__title {
  margin: 0;
  font-size: 1.35em;
  line-height: 1.25;
  color: #1e3a5f;
}

.shuttle-sheet__badge {
  margin: 0;
  flex-shrink: 0;
  padding: 0.2em 0.55em;
  border-radius: 999px;
  background: #e2e8f0;
  font-size: 0.85em;
  font-weight: 600;
}

.shuttle-sheet__section {
  margin: 1em 0 0.45em;
  font-size: 1.05em;
  color: #1e3a5f;
}

.shuttle-sheet__section_info {
  margin: 0;
  font-size: 1.05em;
  color: #1e3a5f;
}

.shuttle-sheet__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55em;
  align-items: stretch;
}

.shuttle-sheet__info-container {
  display: flex;
  align-items: center;
  gap: 0.55em;
  margin-bottom: 0.5em;
}

.shuttle-sheet__grid-container {
  display: flex;
  flex-direction: column;
  gap: 0.55em;
}

.shuttle-sheet__field {
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 0.45em 0.55em;
  background: #f8fafc;
  width: max-content;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.shuttle-sheet__grid .shuttle-sheet__field {
  flex: 1 1 auto;
}

.shuttle-sheet__field--route {
  width: 100%;
  max-width: 100%;
}

.shuttle-sheet__field--route .shuttle-sheet__value {
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.shuttle-sheet__label {
  display: block;
  font-size: 0.78em;
  color: #64748b;
  margin-bottom: 0.15em;
}

.shuttle-sheet__value {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.shuttle-sheet__terms-lead {
  margin: 0 0 0.4em;
  font-weight: 600;
}

.shuttle-sheet__terms {
  margin: 0;
  line-height: 1.45;
  padding: 0.6em 0.7em;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
}

.shuttle-sheet__terms-confirm {
  margin: 0.55em 0 0;
  line-height: 1.45;
}

.shuttle-sheet__agreed {
  margin: 0.55em 0 0;
  font-weight: 600;
}

.shuttle-sheet__sign-box {
  border: 1px solid #94a3b8;
  border-radius: 6px;
  min-height: 4.5em;
  padding: 0.4em;
  background: #fff;
}

.shuttle-sheet__sign-img {
  display: block;
  max-width: 100%;
  max-height: 5.5em;
  object-fit: contain;
  margin: 0 auto;
}

.shuttle-sheet__hr-box {
  border: 1px dashed #64748b;
  border-radius: 6px;
  height: 6em;
  margin-bottom: 0.4em;
}

.shuttle-sheet__hr-name {
  margin: 0;
}

@media print {
  .shuttle-sheet--preview {
    display: none !important;
  }

  .shuttle-sheet--print {
    display: block !important;
    width: 100%;
    padding: 0;
    border: none;
    box-shadow: none;
    aspect-ratio: auto;
    max-width: none;
    font-size: 11pt;
  }

  .shuttle-sheet__sign-box {
    min-height: 28mm;
  }

  .shuttle-sheet__sign-img {
    max-height: 26mm;
  }

  .shuttle-sheet__hr-box {
    height: 28mm;
  }
}
</style>
