import { ref } from 'vue'
import { defineStore } from 'pinia'

export type ShuttleAgreementMode = 'register' | 'cancel'
export type ShuttleFlowStep = 'choice' | 'identify' | 'agree'

export interface ShuttleEmployee {
  cardId: string
  citizenId: string
  name: string
  dept: string
  routeNumber: string
  routeName: string
  startDate: string
  endDate: string
  cancelReason: string
  employeeRegistrationRouteId: string | null
}

export const useShuttleStore = defineStore('shuttle', () => {
  const agreementMode = ref<ShuttleAgreementMode>('register')
  const flowStep = ref<ShuttleFlowStep>('choice')

  return {
    agreementMode,
    flowStep,
  }
})