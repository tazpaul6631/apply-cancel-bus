import { ref } from 'vue'
import { defineStore } from 'pinia'

export type ShuttleAgreementMode = 'register' | 'cancel'

export interface ShuttleEmployee {
  cardId: string
  name: string
  dept: string
  route: string
  startDate: string
  endDate: string
  plate: string
  cancelReason: string
}

export const useShuttleStore = defineStore('shuttle', () => {
  const agreementMode = ref<ShuttleAgreementMode>('register')

  return {
    agreementMode,
  }
})