import { Capacitor } from '@capacitor/core'

export function isNative(): boolean {
  return Capacitor.isNativePlatform()
}

export function platformName(): string {
  return Capacitor.getPlatform()
}

export function hasWebSerial(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.serial)
}

export function hasWebNfc(): boolean {
  return typeof window !== 'undefined' && Boolean(window.NDEFReader)
}

export function hasGetUserMedia(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia)
}

export type DeviceShell = 'web' | 'tablet' | 'mobile'

export function detectDeviceShell(): DeviceShell {
  const width = typeof window === 'undefined' ? 1280 : window.innerWidth
  if (width < 768) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'web'
}

export function homePathForShell(shell = detectDeviceShell()): string {
  if (shell === 'mobile') return '/app/mobile'
  if (shell === 'tablet') return '/app/tablet'
  return '/'
}
