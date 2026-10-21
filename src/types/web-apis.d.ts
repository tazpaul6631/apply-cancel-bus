interface NDEFReadingEvent extends Event {
  serialNumber?: string
  message: {
    records: Array<{
      recordType: string
      data?: DataView
      encoding?: string
    }>
  }
}

interface NDEFReader {
  scan(options?: { signal?: AbortSignal }): Promise<void>
  onreading: ((event: NDEFReadingEvent) => void) | null
  onreadingerror: ((event: Event) => void) | null
}

interface NDEFReaderConstructor {
  new (): NDEFReader
}

interface Window {
  NDEFReader?: NDEFReaderConstructor
}
