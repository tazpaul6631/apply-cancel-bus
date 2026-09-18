import { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint } from '@capacitor/barcode-scanner'
import { Html5Qrcode } from 'html5-qrcode'
import { isNative } from '@/adapters/platform'
import type { ScanResult } from '@/types'
import { i18n, trError } from '@/i18n'

let html5: Html5Qrcode | null = null

export async function scanBarcodeNative(): Promise<ScanResult> {
  const result = await CapacitorBarcodeScanner.scanBarcode({
    hint: CapacitorBarcodeScannerTypeHint.ALL,
    scanInstructions: String(i18n.global.t('scan.cameraHint')),
  })
  const value = result.ScanResult?.trim()
  if (!value) throw new Error(trError('scanEmpty'))
  const kind = String(result.format).toLowerCase().includes('qr') ? 'qr' : 'barcode'
  return { value, format: String(result.format), kind }
}

export async function scanOnce(): Promise<ScanResult> {
  if (isNative()) return scanBarcodeNative()
  throw new Error(trError('useLiveScan'))
}

export async function startLiveScan(
  elementId: string,
  onResult: (result: ScanResult) => void,
): Promise<void> {
  await stopLiveScan()
  html5 = new Html5Qrcode(elementId)
  await html5.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 260, height: 260 } },
    (decoded) => {
      onResult({
        value: decoded,
        format: 'LIVE',
        kind: decoded.length > 20 ? 'qr' : 'barcode',
      })
    },
    () => undefined,
  )
}

export async function stopLiveScan(): Promise<void> {
  if (!html5) return
  try {
    if (html5.isScanning) await html5.stop()
    html5.clear()
  } catch {
    // ignore
  }
  html5 = null
}

export function canNativeScan(): boolean {
  return isNative()
}
