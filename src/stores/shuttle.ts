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
  /** Mock until the employee API returns this field. */
  startDate: string
  /** Mock until the employee API returns this field. Filled by user when cancelling. */
  endDate: string
  /** Mock until the employee API returns this field. */
  plate: string
  /** Mock until the employee API returns this field. Shown only when cancelling. */
  cancelReason: string
}

export interface ShuttleAgreement {
  id: string
  demandId?: string
  mode: ShuttleAgreementMode
  name: string
  cardId: string
  dept: string
  route: string
  startDate: string
  endDate: string
  plate: string
  cancelReason: string
  agreed: true
  signedAt: string
  signaturePng: string
}

export const SHUTTLE_ROUTES = [
  'From PD to JHV',
  'From Đồng Tháp to JHV factorty (Tiền Giang - Long An cũ)',
  'From Dist.6 to JHV factory (Quận 6- JHV)',
  'From Dist.7 to JHV factory (Quận 7 - JHV)',
  'From Đồng Tháp to PD factorty (Tiền Giang - Long An cũ)',
] as const

/** Mock employees resolvable from NFC/QR value (= cardId). */
export const MOCK_EMPLOYEES: ShuttleEmployee[] = [
  { cardId: 'A0001', name: 'Nguyễn Văn A', dept: 'Sản xuất 1', route: SHUTTLE_ROUTES[0], startDate: '01/10/2026', endDate: '', plate: '51A-123.45', cancelReason: '' },
  { cardId: 'A0002', name: 'Trần Thị B', dept: 'ADM Hành chánh', route: SHUTTLE_ROUTES[1], startDate: '15/09/2026', endDate: '', plate: '60B-678.90', cancelReason: '' },
  { cardId: 'Q38785', name: 'Huỳnh Tiến Lên', dept: 'GMO Nhà ăn', route: SHUTTLE_ROUTES[2], startDate: '03/08/2026', endDate: '', plate: '43C-246.80', cancelReason: '' },
  { cardId: 'R39557', name: 'Trương Tấn Thuận', dept: 'IT', route: SHUTTLE_ROUTES[0], startDate: '20/10/2026', endDate: '', plate: '51G-111.22', cancelReason: '' },
  { cardId: 'GS4825', name: 'Bé vợ iuuuu', dept: 'QC', route: SHUTTLE_ROUTES[3], startDate: '12/07/2026', endDate: '', plate: '72A-999.01', cancelReason: '' },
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
  const agreementMode = ref<ShuttleAgreementMode>('register')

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
    agreementMode,
    agreementCount,
    submitDemand,
    findByCardId,
    latestDemandForCard,
    submitAgreement,
    clearAll,
  }
})
