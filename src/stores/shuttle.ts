import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { createId } from '@/utils/id'

const STORAGE_KEY = 'shuttle-mock-v1'

export type ShuttleAgreementMode = 'register' | 'cancel'

export interface ShuttleDemand {
  id: string
  dept: string
  name: string
  cardId: string
  route: string
  startDate: string
  createdAt: string
}

export interface ShuttleEmployee {
  cardId: string
  name: string
  dept: string
  route: string
}

export interface ShuttleAgreement {
  id: string
  demandId?: string
  mode: ShuttleAgreementMode
  name: string
  cardId: string
  dept: string
  route: string
  agreed: true
  signedAt: string
  signaturePng: string
}

export const SHUTTLE_ROUTES = [
  'Tuyến 1 - KCN → Nhà máy',
  'Tuyến 2 - Trung tâm → Nhà máy',
  'Tuyến 3 - Ký túc xá → Nhà máy',
  'Tuyến 4 - Bến xe → Nhà máy',
] as const

/** Mock employees resolvable from NFC/QR value (= cardId). */
export const MOCK_EMPLOYEES: ShuttleEmployee[] = [
  { cardId: 'A0001', name: 'Nguyễn Văn A', dept: 'Sản xuất 1', route: SHUTTLE_ROUTES[0] },
  { cardId: 'A0002', name: 'Trần Thị B', dept: 'ADM Hành chánh', route: SHUTTLE_ROUTES[1] },
  { cardId: 'Q38785', name: 'Huỳnh Tiến Lên', dept: 'GMO Nhà ăn', route: SHUTTLE_ROUTES[2] },
  { cardId: 'R39557', name: 'Trương Tấn Thuận', dept: 'IT', route: SHUTTLE_ROUTES[0] },
  { cardId: 'GS4825', name: 'Bé vợ iuuuu', dept: 'QC', route: SHUTTLE_ROUTES[3] },
]

interface ShuttleState {
  demands: ShuttleDemand[]
  agreements: ShuttleAgreement[]
}

function loadState(): ShuttleState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { demands: [], agreements: [] }
    const parsed = JSON.parse(raw) as ShuttleState
    return {
      demands: Array.isArray(parsed.demands) ? parsed.demands : [],
      agreements: Array.isArray(parsed.agreements) ? parsed.agreements : [],
    }
  } catch {
    return { demands: [], agreements: [] }
  }
}

function saveState(state: ShuttleState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

export const useShuttleStore = defineStore('shuttle', () => {
  const initial = loadState()
  const demands = ref<ShuttleDemand[]>(initial.demands)
  const agreements = ref<ShuttleAgreement[]>(initial.agreements)

  const agreementCount = computed(() => agreements.value.length)

  function persist() {
    saveState({ demands: demands.value, agreements: agreements.value })
  }

  function submitDemand(input: Omit<ShuttleDemand, 'id' | 'createdAt'>): ShuttleDemand {
    const row: ShuttleDemand = {
      ...input,
      id: createId(),
      createdAt: new Date().toISOString(),
    }
    demands.value = [row, ...demands.value]
    persist()
    return row
  }

  function findByCardId(raw: string): ShuttleEmployee | null {
    const code = raw.trim().split(/[|\s]/)[0]?.trim() || ''
    if (!code) return null
    const hit =
      MOCK_EMPLOYEES.find((e) => e.cardId.toLowerCase() === code.toLowerCase()) ||
      MOCK_EMPLOYEES.find((e) => code.toLowerCase().includes(e.cardId.toLowerCase()))
    return hit ?? null
  }

  function latestDemandForCard(cardId: string): ShuttleDemand | undefined {
    return demands.value.find((d) => d.cardId.toLowerCase() === cardId.toLowerCase())
  }

  function submitAgreement(
    input: Omit<ShuttleAgreement, 'id' | 'agreed' | 'signedAt'> & { signedAt?: string },
  ): ShuttleAgreement {
    const row: ShuttleAgreement = {
      ...input,
      id: createId(),
      agreed: true,
      signedAt: input.signedAt || new Date().toISOString(),
    }
    agreements.value = [row, ...agreements.value]
    persist()
    return row
  }

  function clearAll() {
    demands.value = []
    agreements.value = []
    persist()
  }

  return {
    demands,
    agreements,
    agreementCount,
    submitDemand,
    findByCardId,
    latestDemandForCard,
    submitAgreement,
    clearAll,
  }
})
