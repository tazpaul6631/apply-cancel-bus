import { isNative } from '@/adapters/platform'
import { API_BASE_URL } from '@/config/api-base'

function apiBase(): string {
  return isNative() ? API_BASE_URL : ''
}

export interface EmployeeInfo {
  employeeName: string | null
  employeeId: string | null
  citizenId: string | null
  departmentName: string | null
  routeNumber: string | null
  routeName: string | null
  startUseDate: string | null
  employeeRegistrationRouteId: string | null
}

interface ApiEnvelope<T> {
  success: boolean
  message: string | null
  data: T | null
}

class EmployeeApiError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmployeeApiError'
  }
}

async function readEnvelope<T>(res: Response): Promise<ApiEnvelope<T>> {
  let body: ApiEnvelope<T> | null = null
  try {
    body = (await res.json()) as ApiEnvelope<T>
  } catch {
    body = null
  }
  if (!res.ok || !body || body.success === false) {
    throw new EmployeeApiError(body?.message || `HTTP ${res.status}`)
  }
  return body
}

export async function getEmployee(code: string): Promise<EmployeeInfo> {
  const url = `${apiBase()}/sbr/EmployeeRegistrationRoute/GetEmployee?code=${encodeURIComponent(code)}`
  const body = await readEnvelope<EmployeeInfo>(await fetch(url))
  if (!body.data) throw new EmployeeApiError(body.message || 'EMPLOYEE_NOT_FOUND')
  return body.data
}

export async function getEmployeeForCancel(code: string): Promise<EmployeeInfo> {
  const url = `${apiBase()}/sbr/EmployeeRegistrationRoute/GetEmployeeForCancellation?code=${encodeURIComponent(code)}`
  const body = await readEnvelope<EmployeeInfo>(await fetch(url))
  if (!body.data) throw new EmployeeApiError(body.message || 'EMPLOYEE_NOT_FOUND')
  return body.data
}

const ALLOWED_AGREEMENT_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'UL', 'OL', 'LI'])
const STRIP_AGREEMENT_TAGS = new Set(['SCRIPT', 'IFRAME', 'STYLE', 'OBJECT', 'EMBED', 'LINK', 'META'])

export async function getAgreementHtml(agreementCode: 'TT' | 'HUY'): Promise<string> {
  const url = `${apiBase()}/sbr/Agreement/GetByCode?agreementCode=${encodeURIComponent(agreementCode)}`
  const body = await readEnvelope<string>(await fetch(url))
  return body.data ?? ''
}

export function sanitizeAgreementHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return ''
  const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const root = parsed.body.firstElementChild
  if (!root) return ''
  sanitizeAgreementNode(root)
  return root.innerHTML
}

function sanitizeAgreementNode(parent: ParentNode) {
  for (const child of [...parent.childNodes]) {
    if (child.nodeType === Node.COMMENT_NODE) {
      child.remove()
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue
    const el = child as Element
    if (STRIP_AGREEMENT_TAGS.has(el.tagName)) {
      el.remove()
      continue
    }
    if (!ALLOWED_AGREEMENT_TAGS.has(el.tagName)) {
      while (el.firstChild) parent.insertBefore(el.firstChild, el)
      el.remove()
      sanitizeAgreementNode(parent)
      return
    }
    for (const attr of [...el.attributes]) el.removeAttribute(attr.name)
    sanitizeAgreementNode(el)
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, data] = dataUrl.split(',')
  const mime = /data:(.*?);/.exec(header ?? '')?.[1] || 'image/png'
  const binary = atob(data ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

function signatureFile(signatureDataUrl: string): Blob {
  return dataUrlToBlob(signatureDataUrl)
}

export async function createSignature(
  employeeId: string,
  signatureDataUrl: string,
  startUseDate: string,
  citizenId: string,
): Promise<void> {
  const form = new FormData()
  form.append('employeeId', employeeId)
  // form.append('citizenId', citizenId.trim())
  // form.append('startUseDate', startUseDate.trim())
  form.append('file', signatureFile(signatureDataUrl), 'signature.png')
  const body = await readEnvelope<boolean>(
    await fetch(`${apiBase()}/sbr/EmployeeRegistrationRoute/CreateSignature`, {
      method: 'POST',
      body: form,
    }),
  )
  if (body.data === false) throw new EmployeeApiError(body.message || 'REQUEST_FAILED')
}

export async function cancelRegistration(input: {
  employeeId: string
  citizenId: string
  cancelDate: string
  cancelReason: string
  signatureDataUrl: string
}): Promise<void> {
  const form = new FormData()
  form.append('employeeId', input.employeeId)
  // form.append('citizenId', input.citizenId.trim())
  form.append('cancelDate', input.cancelDate.trim())
  form.append('cancelReason', input.cancelReason)
  form.append('file', signatureFile(input.signatureDataUrl), 'signature.png')
  const body = await readEnvelope<boolean>(
    await fetch(`${apiBase()}/sbr/EmployeeRegistrationRoute/Cancel`, {
      method: 'POST',
      body: form,
    }),
  )
  if (body.data === false) throw new EmployeeApiError(body.message || 'REQUEST_FAILED')
}

export async function updateHrConfirmDate(input: {
  cardNumber: string
  employeeRegistrationRouteId: string
  hrConfirmDate: string
}): Promise<void> {
  const body = await readEnvelope<boolean>(
    await fetch(`${apiBase()}/sbr/EmployeeRegistrationRoute/UpdateHrConfirmDate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardNumber: input.cardNumber,
        employeeRegistrationRouteId: input.employeeRegistrationRouteId,
        hrConfirmDate: input.hrConfirmDate,
      }),
    }),
  )
  if (body.data === false) throw new EmployeeApiError(body.message || 'HR_NOT_FOUND')
}
