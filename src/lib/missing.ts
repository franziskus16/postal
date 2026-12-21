/**
 * Bústies que l'usuari ha anat a buscar i no hi eren.
 *  - Les amaguem del seu mapa (només al dispositiu).
 *  - Si vol, n'enviem una nota a OpenStreetMap perquè els voluntaris ho comprovin i la treguin per a tothom.
 */
import type { LngLat } from './geo'
import type { ThemeCode } from '../map/themes'

const KEY = 'postal:missing'

export function loadMissing(): Set<string> {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return new Set(Array.isArray(list) ? list : [])
  } catch {
    return new Set()
  }
}

export function saveMissing(ids: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]))
  } catch {
    /* sense emmagatzematge */
  }
}

/** Text de la nota, en la llengua del país (és qui la llegirà i la corregirà). */
const NOTE: Record<ThemeCode, (url: string) => string> = {
  es: (u) => `Un usuario de la app POSTAL ha ido a este buzón de correos y dice que no está. ¿Alguien puede comprobarlo y borrarlo si ya no existe? ${u}`,
  pt: (u) => `Um utilizador da app POSTAL foi a este marco do correio e diz que não está lá. Alguém pode confirmar e apagá-lo se já não existir? ${u}`,
  fr: (u) => `Un utilisateur de l’app POSTAL est allé à cette boîte aux lettres et dit qu’elle n’y est pas. Quelqu’un peut-il vérifier et la supprimer si elle n’existe plus ? ${u}`,
  it: (u) => `Un utente dell’app POSTAL è andato a questa cassetta postale e dice che non c’è. Qualcuno può verificare ed eliminarla se non esiste più? ${u}`,
}

/** URL de l'element a OpenStreetMap a partir de l'id («n123» → node/123). */
export function osmUrl(id: string): string | undefined {
  const m = /^([nwr])(\d+)$/.exec(id)
  if (!m) return undefined
  const type = { n: 'node', w: 'way', r: 'relation' }[m[1] as 'n' | 'w' | 'r']
  return `https://www.openstreetmap.org/${type}/${m[2]}`
}

/**
 * Crea una nota anònima a OpenStreetMap (API pública de notes).
 * Només s'envia la posició de la bústia i el text de sota; res de l'usuari.
 */
export async function reportToOsm(id: string, pos: LngLat, cc: ThemeCode): Promise<string> {
  const body = new URLSearchParams({
    lat: pos.lat.toFixed(6),
    lon: pos.lng.toFixed(6),
    text: NOTE[cc](osmUrl(id) ?? ''),
  })
  const res = await fetch('https://api.openstreetmap.org/api/0.6/notes.json', { method: 'POST', body })
  if (!res.ok) throw new Error(`OSM ${res.status}`)
  const json = await res.json()
  const noteId = json?.properties?.id
  return noteId ? `https://www.openstreetmap.org/note/${noteId}` : `https://www.openstreetmap.org/#map=19/${pos.lat}/${pos.lng}`
}

/** Si no es pot enviar des de l'app, obrim el formulari de nota d'OpenStreetMap en aquell punt. */
export const osmNewNoteUrl = (pos: LngLat) => `https://www.openstreetmap.org/note/new#map=19/${pos.lat}/${pos.lng}`

/** Street View en aquell punt, per veure la bústia abans d'anar-hi. */
export const streetViewUrl = (pos: LngLat) =>
  `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${pos.lat},${pos.lng}`

/** Anys des de l'última revisió («AAAA-MM») */
export function yearsSince(checked: string | undefined, now = new Date()): number | undefined {
  if (!checked) return undefined
  const [y, m = '1'] = checked.split('-')
  return (now.getTime() - new Date(Number(y), Number(m) - 1, 15).getTime()) / (365.25 * 86_400_000)
}
