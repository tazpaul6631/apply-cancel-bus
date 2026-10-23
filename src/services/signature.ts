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
