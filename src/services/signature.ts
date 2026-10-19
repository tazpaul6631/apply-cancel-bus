import { Filesystem, Directory } from '@capacitor/filesystem'
import { isNative } from '@/adapters/platform'
import { writeBinaryFile, getFileUri } from '@/storage/files'

export function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, body] = dataUrl.split(',')
  const mime = /data:(.*?);/.exec(meta)?.[1] || 'image/png'
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

export function downloadSignaturePng(dataUrl: string, filename = `signature_${Date.now()}.png`) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  a.click()
}

/** Native: write under Documents/signatures. Returns file URI or path. */
export async function saveSignatureToDevice(dataUrl: string): Promise<{ path: string; uri?: string }> {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
  const path = `signatures/sign_${Date.now()}.png`
  await Filesystem.writeFile({
    path,
    data: base64,
    directory: Directory.Documents,
    recursive: true,
  })
  let uri: string | undefined
  try {
    const result = await Filesystem.getUri({ path, directory: Directory.Documents })
    uri = result.uri
  } catch {
    uri = undefined
  }
  return { path, uri }
}

/** Web OPFS / native Data dir via shared file helper (for in-app storage). */
export async function saveSignatureToAppStorage(dataUrl: string): Promise<{ path: string; previewUrl: string }> {
  const blob = dataUrlToBlob(dataUrl)
  const path = `signatures/sign_${Date.now()}.png`
  await writeBinaryFile(path, blob)
  const previewUrl = isNative() ? await getFileUri(path) : URL.createObjectURL(blob)
  return { path, previewUrl }
}

export async function saveSignature(dataUrl: string): Promise<{
  path?: string
  uri?: string
  downloaded?: boolean
}> {
  if (isNative()) {
    return saveSignatureToDevice(dataUrl)
  }
  downloadSignaturePng(dataUrl)
  return { downloaded: true }
}

export async function lockLandscape(): Promise<boolean> {
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (type: string) => Promise<void>
    }
    await orientation.lock?.('landscape')
    return true
  } catch {
    return false
  }
}

export async function unlockOrientation(): Promise<void> {
  try {
    screen.orientation?.unlock?.()
  } catch {
    // ignore
  }
}
