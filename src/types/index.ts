export type ScanKind = 'qr' | 'barcode' | 'nfc' | 'manual'

export interface ScanResult {
  value: string
  format: string
  kind: ScanKind
}
