import { pb, ensurePbUrl } from '@/lib/pocketbase'
import { assetUrl } from '@/lib/config'

/** All uploadable sound slots — admin can replace any of these. */
export const SOUND_SLOTS = [
  // Universal FX (used by playFx when file exists)
  { key: 'fx_click', label: 'Üldine: klikk / nupp', fallback: '', previewFx: 'click' },
  { key: 'fx_tick', label: 'Üldine: taimer / tick', fallback: '', previewFx: 'tick' },
  { key: 'fx_reveal', label: 'Üldine: vastuse avamine', fallback: '', previewFx: 'reveal' },
  { key: 'fx_correct', label: 'Üldine: õige vastus', fallback: '', previewFx: 'correct' },
  { key: 'fx_wrong', label: 'Üldine: vale vastus', fallback: '', previewFx: 'wrong' },
  { key: 'fx_victory', label: 'Üldine: võit / poodium', fallback: '', previewFx: 'victory' },
  { key: 'fx_jingle', label: 'Üldine: intro / fanfaar', fallback: '', previewFx: 'jingle' },
  { key: 'fx_drumroll', label: 'Üldine: trummipõrin', fallback: '', previewFx: 'drumroll' },
  { key: 'fx_applause', label: 'Üldine: aplaus', fallback: '', previewFx: 'applause' },
  { key: 'fx_sad_trombone', label: 'Üldine: hale tromboon', fallback: '', previewFx: 'sad_trombone' },
  { key: 'fx_join', label: 'Üldine: mängija liitus', fallback: '', previewFx: 'join' },
  { key: 'fx_buzz', label: 'Üldine: buzzer', fallback: '', previewFx: 'buzz' },
  { key: 'fx_ding', label: 'Üldine: kell / ding', fallback: '', previewFx: 'ding' },
  { key: 'fx_gong', label: 'Üldine: gong', fallback: '', previewFx: 'gong' },
  { key: 'fx_duplicate', label: 'Üldine: korduv vastus', fallback: '', previewFx: 'duplicate' },
  { key: 'fx_timer_urgent', label: 'Üldine: taimer lõpus (kiire)', fallback: '', previewFx: 'timer_urgent' },
  // Blitz
  { key: 'blitz_correct', label: 'Blitz: õige', fallback: '', previewFx: 'correct' },
  { key: 'blitz_wrong', label: 'Blitz: vale', fallback: '', previewFx: 'wrong' },
  { key: 'blitz_countdown', label: 'Blitz: 3-2-1', fallback: '', previewFx: 'jingle' },
  { key: 'blitz_question', label: 'Blitz: uus küsimus', fallback: '', previewFx: 'reveal' },
  { key: 'blitz_podium', label: 'Blitz: lõpp / poodium', fallback: '', previewFx: 'victory' },
  // Kuldvillak
  { key: 'kuldvillak_bgm', label: 'Kuldvillak: taustamuusika', fallback: '', previewFx: '' },
  { key: 'kuldvillak_open', label: 'Kuldvillak: küsimus avaneb', fallback: '', previewFx: 'reveal' },
  { key: 'kuldvillak_correct', label: 'Kuldvillak: õige', fallback: '', previewFx: 'correct' },
  { key: 'kuldvillak_wrong', label: 'Kuldvillak: vale', fallback: '', previewFx: 'wrong' },
  { key: 'kuldvillak_buzz', label: 'Kuldvillak: buzzer', fallback: '', previewFx: 'buzz' },
  // Rooside sõda
  { key: 'roos_correct', label: 'Rooside Sõda: õige', fallback: 'sounds/roosidesoda-oige.mp3', previewFx: 'correct' },
  { key: 'roos_error', label: 'Rooside Sõda: vale', fallback: 'sounds/roosidesoda-error.mp3', previewFx: 'wrong' },
  { key: 'roos_bgm', label: 'Rooside Sõda: taust', fallback: 'sounds/roosidesoda-taustamuusika.mp3', previewFx: '' },
  // Kinnistu Deal
  { key: 'deal_play', label: 'Kinnistu Deal: kaardi mäng', fallback: '', previewFx: 'deal_card' },
  { key: 'deal_rent', label: 'Kinnistu Deal: üür', fallback: '', previewFx: 'deal_coins' },
  { key: 'deal_win', label: 'Kinnistu Deal: võit', fallback: '', previewFx: 'victory' },
  // Party
  { key: 'party_lobby', label: 'Peo lobby / ooteala', fallback: '', previewFx: '' },
] as const

export type SoundKey = (typeof SOUND_SLOTS)[number]['key']

const CACHE_KEY = 'ohtu_sound_overrides'
let memoryMap: Record<string, string> = {}

export function getSoundUrl(key: SoundKey | string): string {
  if (memoryMap[key]) return memoryMap[key]
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>
      if (parsed[key]) {
        memoryMap[key] = parsed[key]
        return parsed[key]
      }
    }
  } catch {
    /* ignore */
  }
  const slot = SOUND_SLOTS.find((s) => s.key === key)
  return slot?.fallback ? assetUrl(slot.fallback) : ''
}

function persistLocal(map: Record<string, string>) {
  memoryMap = { ...map }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(map))
  } catch {
    /* ignore */
  }
}

export async function loadSoundOverridesFromPb(): Promise<Record<string, string>> {
  ensurePbUrl()
  const map: Record<string, string> = {}
  try {
    const rows = await pb.collection('game_sounds').getFullList<any>({ requestKey: null })
    for (const row of rows) {
      if (row.key && row.file) {
        map[row.key] = pb.files.getURL(row, row.file)
      }
    }
    persistLocal(map)
  } catch {
    try {
      const raw = localStorage.getItem(CACHE_KEY)
      if (raw) memoryMap = JSON.parse(raw)
    } catch {
      /* ignore */
    }
  }
  return memoryMap
}

export type SoundRow = {
  id?: string
  key: string
  label: string
  fileUrl: string
  hasCustom: boolean
  hasFallback: boolean
  previewFx: string
}

export async function listSoundRows(): Promise<SoundRow[]> {
  ensurePbUrl()
  const byKey: Record<string, any> = {}
  const map: Record<string, string> = {}
  try {
    const rows = await pb.collection('game_sounds').getFullList<any>({ requestKey: null })
    for (const row of rows) {
      if (row.key) {
        byKey[row.key] = row
        if (row.file) {
          map[row.key] = pb.files.getURL(row, row.file)
        }
      }
    }
    persistLocal(map)
  } catch {
    try {
      const raw = localStorage.getItem(CACHE_KEY)
      if (raw) memoryMap = JSON.parse(raw)
    } catch {
      /* ignore */
    }
  }
  return SOUND_SLOTS.map((slot) => {
    const row = byKey[slot.key]
    const customUrl = row?.file ? pb.files.getURL(row, row.file) : memoryMap[slot.key] || ''
    const fallback = slot.fallback ? assetUrl(slot.fallback) : ''
    return {
      id: row?.id,
      key: slot.key,
      label: slot.label,
      fileUrl: customUrl || fallback,
      hasCustom: Boolean(row?.file || (memoryMap[slot.key] && memoryMap[slot.key] !== fallback)),
      hasFallback: Boolean(fallback),
      previewFx: slot.previewFx,
    }
  })
}

export async function uploadSound(key: string, file: File): Promise<void> {
  ensurePbUrl()
  const existing = await pb
    .collection('game_sounds')
    .getFullList<any>({
      filter: `key = "${key}"`,
      requestKey: null,
    })
    .catch(() => [])
  const form = new FormData()
  form.append('key', key)
  form.append('file', file)
  if (existing[0]?.id) {
    await pb.collection('game_sounds').update(existing[0].id, form)
  } else {
    await pb.collection('game_sounds').create(form)
  }
  await loadSoundOverridesFromPb()
}

export async function deleteSound(key: string): Promise<void> {
  ensurePbUrl()
  const existing = await pb
    .collection('game_sounds')
    .getFullList<any>({
      filter: `key = "${key}"`,
      requestKey: null,
    })
    .catch(() => [])
  for (const row of existing) {
    await pb.collection('game_sounds').delete(row.id)
  }
  const next = { ...memoryMap }
  delete next[key]
  persistLocal(next)
  await loadSoundOverridesFromPb()
}
