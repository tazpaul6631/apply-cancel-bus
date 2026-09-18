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
