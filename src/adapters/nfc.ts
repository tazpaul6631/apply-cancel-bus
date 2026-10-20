import { CapacitorNfc, type NfcStatus } from '@capgo/capacitor-nfc'
import type { PluginListenerHandle } from '@capacitor/core'
import { hasWebNfc, isNative } from '@/adapters/platform'
import type { ScanResult } from '@/types'
import { i18n, trError } from '@/i18n'

let nativeHandle: PluginListenerHandle | null = null
let webAbort: AbortController | null = null

function bytesToLittleEndianDecimal(bytes: number[]): string {
  let value = 0n
  for (let i = bytes.length - 1; i >= 0; i -= 1) {
    value = (value << 8n) + BigInt(bytes[i]! & 0xff)
  }
  return value.toString(10)
}

function serialToBytes(serial: string): number[] {
  const compact = serial.replace(/[^0-9a-f]/gi, '')
  if (!compact) return []
  const hex = compact.length % 2 ? `0${compact}` : compact
  const bytes: number[] = []
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(Number.parseInt(hex.slice(i, i + 2), 16))
  }
  return bytes
}

export async function startNfcScan(onResult: (result: ScanResult) => void): Promise<void> {
  await stopNfcScan()

  if (isNative()) {
    nativeHandle = await CapacitorNfc.addListener('nfcEvent', (event) => {
      const idBytes = event.tag?.id
      const value = idBytes?.length ? bytesToLittleEndianDecimal(idBytes) : ''
      if (!value) return
      onResult({ value, format: event.tag?.type || event.type, kind: 'nfc' })
    })
    await CapacitorNfc.startScanning({
      alertMessage: String(i18n.global.t('scan.nfcAlert')),
      invalidateAfterFirstRead: false,
    })
    return
  }

  if (!hasWebNfc() || !window.NDEFReader) {
    throw new Error(trError('noNfc'))
  }

  webAbort = new AbortController()
  const reader = new window.NDEFReader()
  await reader.scan({ signal: webAbort.signal })
  reader.onreading = (event) => {
    const bytes = serialToBytes(event.serialNumber || '')
    const value = bytes.length ? bytesToLittleEndianDecimal(bytes) : ''
    if (!value) return
    onResult({ value, format: 'NDEF', kind: 'nfc' })
  }
}

export async function stopNfcScan(): Promise<void> {
  if (nativeHandle) {
    await nativeHandle.remove()
    nativeHandle = null
    try {
      await CapacitorNfc.stopScanning()
    } catch {
      // ignore
    }
  }
  webAbort?.abort()
  webAbort = null
}

export async function nfcStatus(): Promise<NfcStatus> {
  if (isNative()) {
    const status = await CapacitorNfc.getStatus()
    return status.status
  }
  return hasWebNfc() ? 'NFC_OK' : 'NO_NFC'
}

export async function openNfcSettings(): Promise<void> {
  if (!isNative()) return
  await CapacitorNfc.showSettings()
}
