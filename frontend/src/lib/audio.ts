import { assetUrl } from '@/lib/config'
import { getSoundUrl } from '@/lib/gameSounds'

const VOL_KEY = 'ohtu_master_volume'

function loadStoredVolume(): number {
  try {
    const raw = localStorage.getItem(VOL_KEY)
    if (raw !== null) {
      const parsed = parseFloat(raw)
      if (Number.isFinite(parsed)) return Math.max(0, Math.min(2, parsed))
    }
  } catch {}
  return 1
}

let masterGain = loadStoredVolume() // 0..2 (0%..200%)
let audioCtx: AudioContext | null = null
let unlockRegistered = false

type ActiveMediaEntry = {
  src?: MediaElementAudioSourceNode
  gain?: GainNode
  baseVolume: number
  persistent: boolean
}

const activeMedia = new Map<HTMLAudioElement, ActiveMediaEntry>()
const preloadedAudio: Record<string, HTMLAudioElement> = {}

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || (window as any).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function registerAudioUnlock() {
  if (unlockRegistered || typeof window === 'undefined') return
  unlockRegistered = true
  const unlock = () => {
    try {
      ensureCtx()
    } catch {}
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock, { passive: true, once: true })
  window.addEventListener('keydown', unlock, { passive: true, once: true })
}

registerAudioUnlock()

function applyVolume(el: HTMLAudioElement, entry: ActiveMediaEntry) {
  const effective = Math.max(0, masterGain * entry.baseVolume)
  if (entry.gain) {
    el.volume = 1
    try {
      entry.gain.gain.value = effective
    } catch {}
  } else {
    el.volume = Math.min(1, effective)
  }
}

function detachMedia(el: HTMLAudioElement) {
  const entry = activeMedia.get(el)
  if (!entry) return
  if (entry.persistent) return
  try {
    entry.src?.disconnect()
    entry.gain?.disconnect()
  } catch {}
  activeMedia.delete(el)
}

function connectMedia(el: HTMLAudioElement, baseVolume: number, persistent: boolean): ActiveMediaEntry {
  const existing = activeMedia.get(el)
  if (existing) {
    existing.baseVolume = baseVolume
    applyVolume(el, existing)
    return existing
  }

  const entry: ActiveMediaEntry = { baseVolume, persistent }

  // Only route through WebAudio GainNode when boosting >100% or for persistent BGM with boost capability.
  // For standard <=100% playback, native element.volume avoids cross-origin silent-mute pitfalls.
  if (masterGain > 1 || persistent) {
    try {
      const ctx = ensureCtx()
      if (ctx) {
        const src = ctx.createMediaElementSource(el)
        const gain = ctx.createGain()
        src.connect(gain)
        gain.connect(ctx.destination)
        entry.src = src
        entry.gain = gain
      }
    } catch {
      // Fall back cleanly to native element volume
    }
  }

  activeMedia.set(el, entry)
  applyVolume(el, entry)
  return entry
}

export function setMasterVolume(v: number) {
  masterGain = Math.max(0, Math.min(2, Number.isFinite(v) ? v : 1))
  try {
    localStorage.setItem(VOL_KEY, String(masterGain))
  } catch {}
  activeMedia.forEach((entry, el) => {
    // If user boosts >100% after BGM started without a gain node, keep native clamped at 1
    applyVolume(el, entry)
  })
}

export function getMasterVolume() {
  return masterGain
}

function getPreloaded(src: string): HTMLAudioElement {
  if (!preloadedAudio[src]) {
    const a = new Audio(src)
    a.preload = 'auto'
    preloadedAudio[src] = a
  }
  return preloadedAudio[src]
}

export const sounds = {
  get kuldvillakBgm() {
    return getSoundUrl('kuldvillak_bgm')
  },
  get roosCorrect() {
    return getSoundUrl('roos_correct') || assetUrl('sounds/roosidesoda-oige.mp3')
  },
  get roosError() {
    return getSoundUrl('roos_error') || assetUrl('sounds/roosidesoda-error.mp3')
  },
  get roosBgm() {
    return getSoundUrl('roos_bgm') || assetUrl('sounds/roosidesoda-taustamuusika.mp3')
  },
}

export function playSound(src: string, volume = 1): Promise<boolean> {
  if (!src || masterGain <= 0.001 || volume <= 0.001) return Promise.resolve(false)
  try {
    const base = getPreloaded(src)
    const a = base.cloneNode(true) as HTMLAudioElement
    a.src = src
    const useCors = masterGain > 1
    if (useCors) a.crossOrigin = 'anonymous'
    const entry = connectMedia(a, volume, false)
    const cleanup = () => {
      detachMedia(a)
      a.removeEventListener('ended', cleanup)
      a.removeEventListener('error', cleanup)
    }
    a.addEventListener('ended', cleanup, { once: true })
    a.addEventListener('error', cleanup, { once: true })
    applyVolume(a, entry)
    return a
      .play()
      .then(() => true)
      .catch(() => {
        cleanup()
        return false
      })
  } catch {
    return Promise.resolve(false)
  }
}

export type FxType =
  | 'reveal'
  | 'correct'
  | 'wrong'
  | 'tick'
  | 'victory'
  | 'click'
  | 'jingle'
  | 'drumroll'
  | 'join'
  | 'buzz'
  | 'ding'
  | 'gong'
  | 'duplicate'
  | 'timer_urgent'
  | 'sad_trombone'
  | 'applause'
  | 'deal_card'
  | 'deal_coins'
  | 'deal_cash'
  | 'deal_steal'
  | 'deal_breaker'
  | 'deal_shield'
  | 'deal_build'

function playSynthApplause(ctx: AudioContext, now: number) {
  const vol = Math.min(1.5, masterGain)
  // Layer staggered short bandpass-filtered noise bursts so it sounds like real claps
  const claps = 26
  const sampleRate = ctx.sampleRate
  const burstLen = Math.floor(sampleRate * 0.065)
  const buf = ctx.createBuffer(1, burstLen, sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < burstLen; i++) {
    const env = Math.pow(1 - i / burstLen, 2.2)
    data[i] = (Math.random() * 2 - 1) * env
  }

  for (let c = 0; c < claps; c++) {
    const t0 = now + c * 0.055 + Math.random() * 0.045
    const src = ctx.createBufferSource()
    src.buffer = buf

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 950 + Math.random() * 1400
    filter.Q.value = 1.6

    const g = ctx.createGain()
    const envelope = Math.sin(((c + 1) / (claps + 1)) * Math.PI)
    const peak = Math.max(0.0005, 0.14 * vol * (0.45 + 0.55 * envelope))
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07)

    src.connect(filter)
    filter.connect(g)
    g.connect(ctx.destination)
    src.start(t0)
    src.stop(t0 + 0.08)
  }
}

function playSynthDrumroll(ctx: AudioContext, now: number) {
  const vol = Math.min(1.5, masterGain)
  const sampleRate = ctx.sampleRate
  const hitLen = Math.floor(sampleRate * 0.045)
  const buf = ctx.createBuffer(1, hitLen, sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < hitLen; i++) {
    const env = Math.pow(1 - i / hitLen, 3.2)
    data[i] = (Math.random() * 2 - 1) * env
  }

  const hits = 22
  for (let i = 0; i < hits; i++) {
    const progress = i / (hits - 1)
    const t0 = now + i * 0.055
    const src = ctx.createBufferSource()
    src.buffer = buf

    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 420

    const g = ctx.createGain()
    const peak = Math.max(0.0005, (0.04 + progress * 0.14) * vol)
    g.gain.setValueAtTime(peak, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.042)

    src.connect(filter)
    filter.connect(g)
    g.connect(ctx.destination)
    src.start(t0)
    src.stop(t0 + 0.05)
  }

  // Final cymbal/tom accent
  const accent = ctx.createOscillator()
  const ag = ctx.createGain()
  accent.type = 'triangle'
  accent.frequency.setValueAtTime(160, now + hits * 0.055)
  accent.frequency.exponentialRampToValueAtTime(75, now + hits * 0.055 + 0.18)
  ag.gain.setValueAtTime(Math.max(0.0005, 0.18 * vol), now + hits * 0.055)
  ag.gain.exponentialRampToValueAtTime(0.0001, now + hits * 0.055 + 0.22)
  accent.connect(ag)
  ag.connect(ctx.destination)
  accent.start(now + hits * 0.055)
  accent.stop(now + hits * 0.055 + 0.24)
}

function playSynthSadTrombone(ctx: AudioContext, now: number) {
  const vol = Math.min(1.5, masterGain)
  const notes = [293.66, 277.18, 261.63, 246.94] // D4, Db4, C4, B3
  notes.forEach((freq, i) => {
    const t0 = now + i * 0.36
    const dur = i === 3 ? 0.65 : 0.3
    const o = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const g = ctx.createGain()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(freq, t0)
    if (i === 3) {
      o.frequency.exponentialRampToValueAtTime(freq * 0.88, t0 + dur)
    }
    filter.type = 'lowpass'
    filter.frequency.value = 900
    const peak = Math.max(0.0005, 0.11 * vol)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    o.connect(filter)
    filter.connect(g)
    g.connect(ctx.destination)
    o.start(t0)
    o.stop(t0 + dur + 0.05)
  })
}

/** Prefer uploaded file (fx_* or game-specific), else WebAudio synth. */
export function playFx(type: FxType, opts?: { prefer?: string }) {
  if (masterGain <= 0.001) return
  try {
    const candidates = [
      opts?.prefer,
      type === 'correct' ? 'blitz_correct' : '',
      type === 'wrong' ? 'blitz_wrong' : '',
      type === 'jingle' ? 'blitz_countdown' : '',
      type === 'victory' ? 'blitz_podium' : '',
      `fx_${type}`,
    ].filter(Boolean) as string[]

    for (const key of candidates) {
      const url = getSoundUrl(key)
      if (url) {
        playSound(url, type === 'timer_urgent' ? 0.9 : 1).then((ok) => {
          if (!ok) playSynthFx(type)
        })
        return
      }
    }

    playSynthFx(type)
  } catch {
    /* ignore */
  }
}

function playSynthFx(type: FxType) {
  if (masterGain <= 0.001) return
  try {
    if (type === 'duplicate') {
      playSound(sounds.roosError).then((ok) => {
        if (!ok) {
          playSynthFx('wrong')
          window.setTimeout(() => playSynthFx('wrong'), 180)
          return
        }
        window.setTimeout(() => {
          playSound(sounds.roosError)
        }, 190)
      })
      return
    }

    const ctx = ensureCtx()
    if (!ctx) return
    const now = ctx.currentTime

    if (type === 'applause') {
      playSynthApplause(ctx, now)
      return
    }

    if (type === 'drumroll') {
      playSynthDrumroll(ctx, now)
      return
    }

    if (type === 'sad_trombone') {
      playSynthSadTrombone(ctx, now)
      return
    }

    const notes: Record<string, number[]> = {
      click: [440],
      tick: [620],
      reveal: [330, 494, 659],
      correct: [523.25, 659.25, 783.99],
      wrong: [220, 165],
      victory: [523.25, 659.25, 783.99, 1046.5],
      jingle: [392, 493.88, 587.33, 783.99],
      join: [523.25, 659.25],
      buzz: [185, 138.59],
      ding: [783.99, 1046.5],
      gong: [220, 277.18, 329.63],
      timer_urgent: [740, 740, 740],
      deal_card: [587.33, 880],
      deal_coins: [880, 1174.66, 1479.98, 1760],
      deal_cash: [659.25, 987.77, 1318.51],
      deal_steal: [440, 369.99, 493.88, 329.63],
      deal_breaker: [261.63, 392, 523.25, 783.99, 1046.5],
      deal_shield: [1200, 800, 1500],
      deal_build: [440, 554.37, 659.25, 880],
    }

    const duration: Record<string, number> = {
      click: 0.06,
      tick: 0.07,
      reveal: 0.14,
      correct: 0.16,
      wrong: 0.2,
      victory: 0.22,
      jingle: 0.16,
      join: 0.12,
      buzz: 0.28,
      ding: 0.24,
      gong: 0.45,
      timer_urgent: 0.08,
      deal_card: 0.08,
      deal_coins: 0.12,
      deal_cash: 0.15,
      deal_steal: 0.16,
      deal_breaker: 0.22,
      deal_shield: 0.2,
      deal_build: 0.16,
    }

    const peak = Math.max(0.0005, 0.12 * masterGain)
    ;(notes[type] || [440]).forEach((freq, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type =
        type === 'wrong' || type === 'buzz' || type === 'deal_steal'
          ? 'sawtooth'
          : type === 'deal_breaker' || type === 'deal_shield'
            ? 'triangle'
            : 'sine'
      o.frequency.value = freq
      const gap =
        type === 'victory'
          ? 0.09
          : type === 'jingle'
            ? 0.1
            : type === 'timer_urgent'
              ? 0.12
              : type === 'buzz'
                ? 0.01
                : type === 'deal_coins'
                  ? 0.06
                  : type === 'deal_breaker'
                    ? 0.08
                    : type === 'deal_build'
                      ? 0.07
                      : 0.05
      const t0 = now + i * gap
      const dur = duration[type] || 0.12
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      o.connect(g)
      g.connect(ctx.destination)
      o.start(t0)
      o.stop(t0 + dur + 0.06)
    })
  } catch {
    /* ignore */
  }
}

export function createBgm(srcOrGetter: string | (() => string), volume = 0.35) {
  let currentUrl = typeof srcOrGetter === 'function' ? srcOrGetter() : srcOrGetter
  let baseVolume = volume
  let el: HTMLAudioElement | null = null

  const ensureElement = (): HTMLAudioElement | null => {
    const nextUrl = typeof srcOrGetter === 'function' ? srcOrGetter() : srcOrGetter
    if (!nextUrl) return null
    if (!el || nextUrl !== currentUrl) {
      if (el) {
        el.pause()
        const oldEntry = activeMedia.get(el)
        if (oldEntry) {
          try {
            oldEntry.src?.disconnect()
            oldEntry.gain?.disconnect()
          } catch {}
          activeMedia.delete(el)
        }
      }
      currentUrl = nextUrl
      el = getPreloaded(nextUrl)
      el.loop = true
      const entry = connectMedia(el, baseVolume, true)
      applyVolume(el, entry)
    }
    return el
  }

  return {
    play: () => {
      const target = ensureElement()
      if (!target) return
      const entry = connectMedia(target, baseVolume, true)
      applyVolume(target, entry)
      target.play().catch(() => {})
    },
    pause: () => {
      if (el) el.pause()
    },
    setVolume: (v: number) => {
      baseVolume = Math.max(0, Math.min(1, v))
      if (el) {
        const entry = connectMedia(el, baseVolume, true)
        applyVolume(el, entry)
      }
    },
    hasSource: () => Boolean(typeof srcOrGetter === 'function' ? srcOrGetter() : srcOrGetter),
    get el() {
      return el
    },
  }
}
