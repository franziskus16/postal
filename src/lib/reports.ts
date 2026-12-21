/**
 * Avisos compartits: quan prou persones diuen que una bústia no hi és, s'amaga per a tothom.
 * El servidor és server/api.php (PHP + SQLite) i l'adreça es posa a ABOUT.api.
 * Sense adreça configurada, tot continua funcionant només al dispositiu.
 */
import { ABOUT } from '../about'

const API = ((import.meta.env.VITE_API_URL as string | undefined) || ABOUT.api || '').trim()
export const sharedReports = !!API

/** Identificador aleatori del dispositiu: serveix perquè una persona compti una sola vegada. */
function deviceId(): string {
  const KEY = 'postal:device'
  try {
    let id = localStorage.getItem(KEY)
    if (!id) {
      id = (crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`).toLowerCase()
      localStorage.setItem(KEY, id)
    }
    return id
  } catch {
    return 'anon-' + Math.random().toString(36).slice(2, 12)
  }
}

export interface ReportResult {
  count: number // persones que ja han dit que no hi és
  threshold: number // quantes calen per amagar-la
  hidden: boolean
}

export async function sendReport(box: string, kind: 'missing' | 'present'): Promise<ReportResult | undefined> {
  if (!API) return undefined
  try {
    const res = await fetch(API, {
      method: 'POST',
      // text/plain: petició «simple», sense preflight CORS
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ box, kind, device: deviceId() }),
    })
    if (!res.ok) return undefined
    return (await res.json()) as ReportResult
  } catch {
    return undefined
  }
}

/** Bústies amagades per a tothom. */
export async function fetchHidden(): Promise<Set<string>> {
  if (!API) return new Set()
  try {
    const res = await fetch(`${API}${API.includes('?') ? '&' : '?'}action=hidden`)
    if (!res.ok) return new Set()
    const json = await res.json()
    return new Set(Array.isArray(json?.hidden) ? json.hidden : [])
  } catch {
    return new Set()
  }
}
