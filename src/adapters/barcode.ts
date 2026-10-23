import { Capacitor } from '@capacitor/core'
import { isNative } from '@/adapters/platform'
import type { ScanResult } from '@/types'
import { trError } from '@/i18n'

type MlKit = typeof import('@capacitor-mlkit/barcode-scanning')

function loadMlKit(): Promise<MlKit> {
  return import('@capacitor-mlkit/barcode-scanning')
}

async function ensureGoogleScannerModule({
  BarcodeScanner,
  GoogleBarcodeScannerModuleInstallState,
}: MlKit) {
  if (Capacitor.getPlatform() !== 'android') return
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
  if (available) return

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      void BarcodeScanner.removeAllListeners()
      reject(new Error(trError('scanEmpty')))
    }, 60_000)

    void BarcodeScanner.addListener('googleBarcodeScannerModuleInstallProgress', (event) => {
      if (event.state === GoogleBarcodeScannerModuleInstallState.COMPLETED) {
        clearTimeout(timer)
        void BarcodeScanner.removeAllListeners().then(() => resolve())
      }
      if (
        event.state === GoogleBarcodeScannerModuleInstallState.FAILED
        || event.state === GoogleBarcodeScannerModuleInstallState.CANCELED
      ) {
        clearTimeout(timer)
        void BarcodeScanner.removeAllListeners().then(() => reject(new Error(trError('scanEmpty'))))
      }
    })
      .then(() => BarcodeScanner.installGoogleBarcodeScannerModule())
      .catch((err) => {
        clearTimeout(timer)
        reject(err)
      })
  })
}

async function scanBarcodeNative(options?: { barcodeOnly?: boolean }): Promise<ScanResult> {
  const ml = await loadMlKit()
  const { BarcodeScanner, BarcodeFormat } = ml

  if (Capacitor.getPlatform() !== 'android') {
    const { camera } = await BarcodeScanner.requestPermissions()
    if (camera !== 'granted' && camera !== 'limited') {
      throw new Error(trError('cameraPermission'))
    }
  } else {
    await ensureGoogleScannerModule(ml)
  }

  const formats = [
    BarcodeFormat.Code128,
    BarcodeFormat.Code39,
    BarcodeFormat.Code93,
    BarcodeFormat.Ean13,
    BarcodeFormat.Ean8,
    BarcodeFormat.UpcA,
    BarcodeFormat.UpcE,
  ]
  if (!options?.barcodeOnly) {
    formats.unshift(BarcodeFormat.QrCode, BarcodeFormat.DataMatrix, BarcodeFormat.Aztec)
  }

  const { barcodes } = await BarcodeScanner.scan({
    formats,
    autoZoom: true,
  })
  const first = barcodes[0]
  const value = first?.rawValue?.trim()
  if (!value) throw new Error(trError('scanEmpty'))
  const format = String(first.format ?? '')
  const kind = format.toLowerCase().includes('qr') ? 'qr' : 'barcode'
  return { value, format, kind }
}

export async function scanOnce(options?: { barcodeOnly?: boolean }): Promise<ScanResult> {
  if (isNative()) return scanBarcodeNative(options)
  throw new Error(trError('useLiveScan'))
}
