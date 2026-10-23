import { onUnmounted, ref } from 'vue'
import { startNfcScan, stopNfcScan } from '@/adapters/nfc'
import type { ScanResult } from '@/types'

export function useScan() {
  const last = ref<ScanResult | null>(null)
  const nfcOn = ref(false)

  async function startNfc() {
    await startNfcScan(async (result) => {
      last.value = result
    })
    nfcOn.value = true
  }

  async function stopNfc() {
    await stopNfcScan()
    nfcOn.value = false
  }

  onUnmounted(() => {
    void stopNfc()
  })

  return {
    last,
    nfcOn,
    startNfc,
    stopNfc,
  }
}
