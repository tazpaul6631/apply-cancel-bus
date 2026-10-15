import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'

export type RenameLogLevel = 'info' | 'success' | 'warn' | 'error'
export type RenameMode = 'inplace' | 'export'

export interface RenameLogEntry {
  level: RenameLogLevel
  message: string
  from?: string
  to?: string
}

export interface ExcelSheetData {
  headers: string[]
  rows: Record<string, string>[]
  sheetName: string
  sheetNames: string[]
  headerRow: number
}

export interface RenameMapBuildResult {
  map: Map<string, string>
  warnings: RenameLogEntry[]
}

export interface RenameSummary {
  ok: number
  skip: number
  fail: number
  total: number
}

export interface ProcessRenameOptions {
  sourceDir: FileSystemDirectoryHandle
  destDir?: FileSystemDirectoryHandle
  map: Map<string, string>
  mode: RenameMode
  dryRun: boolean
  onLog?: (entry: RenameLogEntry) => void
  onProgress?: (done: number, total: number) => void
}

export function isDirectoryPickerSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'
}

export async function pickDirectory(mode: FileSystemPermissionMode = 'readwrite'): Promise<FileSystemDirectoryHandle> {
  if (!isDirectoryPickerSupported()) {
    throw new Error('UNSUPPORTED_FS')
  }
  return window.showDirectoryPicker!({ mode })
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim()
  }
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim()
    if ('result' in value && value.result != null) return cellToString(value.result as ExcelJS.CellValue)
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('').trim()
    }
  }
  return String(value).trim()
}

const HEADER_HINT =
  /^(mục|muc|stt|index|#|mã\s*nv|ma\s*nv|manv|employee|emp\s*code|code|id)$/i
const HEADER_HINT_PARTIAL = /mục|muc|\bstt\b|index|mã\s*nv|ma\s*nv|manv|employee|emp\s*code/

function readRowCells(sheet: ExcelJS.Worksheet, rowNumber: number): string[] {
  const row = sheet.getRow(rowNumber)
  const cells: string[] = []
  row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const name = cellToString(cell.value)
    if (name) cells[colNumber - 1] = name
  })
  return cells
}

/** Score a candidate header row. Title/merged rows (all cells identical) score -1. */
export function scoreHeaderRow(cells: string[]): number {
  const filled = cells.filter(Boolean)
  if (filled.length < 2) return -1
  const unique = new Set(filled.map((h) => h.toLowerCase()))
  if (unique.size === 1) return -1

  let score = filled.length
  for (const h of filled) {
    const lower = h.toLowerCase()
    if (HEADER_HINT.test(h) || HEADER_HINT.test(lower)) score += 12
    else if (HEADER_HINT_PARTIAL.test(lower)) score += 6
  }
  return score
}

export function findHeaderRowNumber(sheet: ExcelJS.Worksheet, maxScan = 10): number {
  const limit = Math.min(maxScan, Math.max(sheet.rowCount || 1, 1))
  let bestRow = 1
  let bestScore = -1
  for (let r = 1; r <= limit; r++) {
    const score = scoreHeaderRow(readRowCells(sheet, r))
    if (score > bestScore) {
      bestScore = score
      bestRow = r
    }
  }
  return bestRow
}

export function scoreSheet(sheet: ExcelJS.Worksheet): { score: number; headerRow: number } {
  const headerRow = findHeaderRowNumber(sheet)
  const score = scoreHeaderRow(readRowCells(sheet, headerRow))
  return { score, headerRow }
}

export function findBestSheet(wb: ExcelJS.Workbook): ExcelJS.Worksheet {
  const sheets = wb.worksheets
  if (!sheets.length) throw new Error('NO_SHEET')

  let best = sheets[0]
  let bestScore = -1
  for (const sheet of sheets) {
    const { score } = scoreSheet(sheet)
    if (score > bestScore) {
      bestScore = score
      best = sheet
    }
  }
  return best
}

function parseSheetData(sheet: ExcelJS.Worksheet, sheetNames: string[]): ExcelSheetData {
  const headerRowNumber = findHeaderRowNumber(sheet)
  const headers = readRowCells(sheet, headerRowNumber)
  const cleanHeaders = headers.filter(Boolean)
  if (!cleanHeaders.length) throw new Error('NO_HEADERS')

  const rows: Record<string, string>[] = []
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= headerRowNumber) return
    const record: Record<string, string> = {}
    let hasValue = false
    for (const header of cleanHeaders) {
      const colIndex = headers.indexOf(header) + 1
      const text = cellToString(row.getCell(colIndex).value)
      record[header] = text
      if (text) hasValue = true
    }
    if (hasValue) rows.push(record)
  })

  return {
    headers: cleanHeaders,
    rows,
    sheetName: sheet.name,
    sheetNames,
    headerRow: headerRowNumber,
  }
}

/** Load Excel; auto-picks best sheet unless `sheetName` is provided. */
export async function loadExcelFromFile(file: File, sheetName?: string): Promise<ExcelSheetData> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(await file.arrayBuffer())
  if (!wb.worksheets.length) throw new Error('NO_SHEET')

  const sheetNames = wb.worksheets.map((s) => s.name)
  const sheet = sheetName
    ? wb.worksheets.find((s) => s.name === sheetName)
    : findBestSheet(wb)
  if (!sheet) throw new Error('NO_SHEET')

  return parseSheetData(sheet, sheetNames)
}

export function buildRenameMap(
  rows: Record<string, string>[],
  indexCol: string,
  codeCol: string,
): RenameMapBuildResult {
  const map = new Map<string, string>()
  const warnings: RenameLogEntry[] = []
  const usedIndexes = new Set<string>()

  for (const row of rows) {
    const code = (row[codeCol] ?? '').trim()
    const index = (row[indexCol] ?? '').trim()
    if (!code || !index) {
      warnings.push({
        level: 'warn',
        message: `Skip empty row: code="${code}" index="${index}"`,
        from: code || undefined,
        to: index || undefined,
      })
      continue
    }
    if (map.has(code)) {
      warnings.push({
        level: 'warn',
        message: `Duplicate employee code "${code}" — keep first index "${map.get(code)}"`,
        from: code,
        to: index,
      })
      continue
    }
    if (usedIndexes.has(index)) {
      warnings.push({
        level: 'warn',
        message: `Duplicate index "${index}" for code "${code}" — still mapped (target conflict checked at write)`,
        from: code,
        to: index,
      })
    }
    map.set(code, index)
    usedIndexes.add(index)
  }

  return { map, warnings }
}

const IMAGE_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.tif',
  '.tiff',
  '.heic',
  '.avif',
])

function fileExt(filename: string): string {
  const i = filename.lastIndexOf('.')
  if (i < 0) return ''
  return filename.slice(i).toLowerCase()
}

function isImageFile(filename: string): boolean {
  return IMAGE_EXTS.has(fileExt(filename))
}

export async function listImageFiles(
  dir: FileSystemDirectoryHandle,
): Promise<Array<{ name: string; handle: FileSystemFileHandle }>> {
  const files: Array<{ name: string; handle: FileSystemFileHandle }> = []
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind !== 'file') continue
    if (!isImageFile(name)) continue
    files.push({ name, handle: handle as FileSystemFileHandle })
  }
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  return files
}

/** @deprecated Use listImageFiles */
export const listPngFiles = listImageFiles

function stemName(filename: string): string {
  const ext = fileExt(filename)
  if (ext && IMAGE_EXTS.has(ext)) return filename.slice(0, -ext.length)
  return filename
}

async function pathExists(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

async function copyFile(
  source: FileSystemFileHandle,
  destDir: FileSystemDirectoryHandle,
  newName: string,
): Promise<void> {
  const file = await source.getFile()
  const dest = await destDir.getFileHandle(newName, { create: true })
  const writable = await dest.createWritable()
  await writable.write(await file.arrayBuffer())
  await writable.close()
}

async function renameInPlace(
  dir: FileSystemDirectoryHandle,
  handle: FileSystemFileHandle,
  oldName: string,
  newName: string,
): Promise<void> {
  const movable = handle as FileSystemFileHandle & {
    move?: (name: string) => Promise<void>
  }
  if (typeof movable.move === 'function') {
    await movable.move(newName)
    return
  }
  // Fallback: copy then remove old
  await copyFile(handle, dir, newName)
  await dir.removeEntry(oldName)
}

export async function processRename(options: ProcessRenameOptions): Promise<RenameSummary> {
  const { sourceDir, destDir, map, mode, dryRun, onLog, onProgress } = options
  const log = (entry: RenameLogEntry) => onLog?.(entry)

  if (mode === 'export' && !destDir && !dryRun) {
    throw new Error('NO_DEST')
  }

  const images = await listImageFiles(sourceDir)
  const summary: RenameSummary = { ok: 0, skip: 0, fail: 0, total: images.length }
  const plannedTargets = new Set<string>()

  for (let i = 0; i < images.length; i++) {
    const { name, handle } = images[i]
    const code = stemName(name)
    const index = map.get(code)

    if (!index) {
      summary.skip++
      log({ level: 'warn', message: `No Excel match for "${name}"`, from: name })
      onProgress?.(i + 1, images.length)
      continue
    }

    const ext = fileExt(name)
    const newName = `${index}${ext}`

    if (name.toLowerCase() === newName.toLowerCase()) {
      summary.skip++
      log({ level: 'info', message: `Already named correctly: "${name}"`, from: name, to: newName })
      onProgress?.(i + 1, images.length)
      continue
    }

    if (plannedTargets.has(newName.toLowerCase())) {
      summary.fail++
      log({
        level: 'error',
        message: `Target name conflict in batch: "${newName}" (from "${name}")`,
        from: name,
        to: newName,
      })
      onProgress?.(i + 1, images.length)
      continue
    }

    const targetDir = mode === 'export' ? destDir! : sourceDir
    const exists = dryRun
      ? false
      : await pathExists(targetDir, newName)

    // In dry-run, still check source folder for existing target when inplace
    const dryExists =
      dryRun && mode === 'inplace' ? await pathExists(sourceDir, newName) : false

    if (exists || dryExists) {
      summary.fail++
      log({
        level: 'error',
        message: `Target already exists, skip overwrite: "${newName}" (from "${name}")`,
        from: name,
        to: newName,
      })
      onProgress?.(i + 1, images.length)
      continue
    }

    plannedTargets.add(newName.toLowerCase())

    if (dryRun) {
      summary.ok++
      log({
        level: 'success',
        message: `[Dry-run] ${name} → ${newName}`,
        from: name,
        to: newName,
      })
      onProgress?.(i + 1, images.length)
      continue
    }

    try {
      if (mode === 'inplace') {
        await renameInPlace(sourceDir, handle, name, newName)
      } else {
        await copyFile(handle, destDir!, newName)
      }
      summary.ok++
      log({
        level: 'success',
        message: `${name} → ${newName}`,
        from: name,
        to: newName,
      })
    } catch (err) {
      summary.fail++
      const reason = err instanceof Error ? err.message : String(err)
      log({
        level: 'error',
        message: `Failed ${name} → ${newName}: ${reason}`,
        from: name,
        to: newName,
      })
    }

    onProgress?.(i + 1, images.length)
  }

  return summary
}

export function downloadRenameLog(entries: RenameLogEntry[], filename = 'rename-images-log.csv') {
  const header = 'level,from,to,message'
  const lines = entries.map((e) => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
    return [e.level, e.from ?? '', e.to ?? '', e.message].map(esc).join(',')
  })
  const csv = [header, ...lines].join('\n')
  saveAs(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename)
}
