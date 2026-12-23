import { useState, useEffect } from 'react'
import {
  getGameSettings,
  saveGameSettings,
  DISPLAY_FONTS,
  DEFAULT_KULDVILLAK_SETTINGS,
  type KuldvillakSettings,
} from '@/lib/gameSettings'
import { playFx } from '@/lib/audio'
import {
  Type,
  Clock,
  Volume2,
  Check,
  Save,
  RotateCcw,
  BookOpen,
  Brain,
  Play,
  Pause,
  CheckCircle2,
  Bell,
  Sparkles,
} from 'lucide-react'

const GAME_OPTIONS = [
  { id: 'kuldvillak', name: 'Kuldvillak' },
  { id: 'roosidesoda', name: 'Rooside Sõda' },
  { id: 'blitz', name: 'Blitz' },
  { id: 'miljonar', name: 'Miljonär' },
] as const

type SettingsGameId = (typeof GAME_OPTIONS)[number]['id']

export default function AdminGameSettings() {
  const [gameType, setGameType] = useState<SettingsGameId>('kuldvillak')
  const [settings, setSettings] = useState<KuldvillakSettings>(() => getGameSettings('kuldvillak'))
  const [savedMsg, setSavedMsg] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)

  // Simulator state for testing the dual bar in admin panel
  const [simActive, setSimActive] = useState(false)
  const [simPhase, setSimPhase] = useState<'reading' | 'thinking'>('reading')
  const [simRemaining, setSimRemaining] = useState(5)
  const [simTotal, setSimTotal] = useState(5)

  useEffect(() => {
    setSettings(getGameSettings(gameType))
    setSimActive(false)
    setConfirmReset(false)
  }, [gameType])

  // Simulator interval
  useEffect(() => {
    if (!simActive) return
    const id = setInterval(() => {
      setSimRemaining((prev) => {
        if (prev <= 1) {
          if (simPhase === 'reading') {
            if (settings.soundEnabled) playFx('ding')
            setSimPhase('thinking')
            setSimTotal(settings.thinkingTimeSec || 15)
            return settings.thinkingTimeSec || 15
          } else {
            if (settings.soundEnabled) playFx('buzz')
            setSimActive(false)
            return 0
          }
        }
        const next = prev - 1
        if (simPhase === 'thinking' && next <= 5 && next > 0 && settings.soundEnabled) {
          playFx('tick')
        }
        return next
      })
    }, 1000)
    return () => clearInterval(id)
  }, [simActive, simPhase, settings])

  function handleSave() {
    saveGameSettings(gameType, settings)
    setSavedMsg('Seaded on salvestatud.')
    setTimeout(() => setSavedMsg(''), 3500)
  }

  function executeReset() {
    setSettings(DEFAULT_KULDVILLAK_SETTINGS)
    saveGameSettings(gameType, DEFAULT_KULDVILLAK_SETTINGS)
    setConfirmReset(false)
    setSavedMsg('Vaikesätted on taastatud.')
    setTimeout(() => setSavedMsg(''), 3000)
  }

  function startSim() {
    setSimPhase('reading')
    const readSec = settings.readingTimeSec || 5
    setSimRemaining(readSec)
    setSimTotal(readSec)
    setSimActive(true)
    if (settings.soundEnabled) playFx('reveal')
  }

  function stopSim() {
    setSimActive(false)
  }

  const readPct = simPhase === 'reading' ? (simRemaining / Math.max(1, simTotal)) * 100 : 100
  const thinkPct = simPhase === 'thinking' ? (simRemaining / Math.max(1, simTotal)) * 100 : 0

  return (
    <div className="space-y-6">
      {/* Toolbar & Game Switcher */}
      <div className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold text-white">
              Mängu ja ekraani seaded
            </h2>
            <p className="text-slate-400 text-xs">
              Määra lugemis- ja mõtlemisajad, suure ekraani font ning heliefektid.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="btn-outline text-xs !py-2 !px-3.5 min-h-[38px] inline-flex items-center gap-1.5"
              >
                <RotateCcw size={13} />
                <span>Taasta algseaded</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={executeReset}
                  className="px-3 py-2 min-h-[38px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium whitespace-nowrap"
                >
                  Jah, taasta
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 min-h-[38px] rounded-lg border border-white/15 text-slate-300 hover:text-white whitespace-nowrap"
                >
                  Tühista
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleSave}
              className="btn-gold text-xs !py-2 !px-4 min-h-[38px] inline-flex items-center gap-1.5"
            >
              <Save size={13} />
              <span>Salvesta seaded</span>
            </button>
          </div>
        </div>

        {/* Segmented Game Switcher */}
        <div className="pt-4 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#121110] border border-white/[0.08] rounded-lg">
            {GAME_OPTIONS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGameType(g.id)}
                className={`px-3.5 py-2 min-h-[36px] text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  gameType === g.id
                    ? 'bg-[#23201d] text-gold font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>
          {savedMsg && (
            <span className="ml-auto text-xs text-emerald-400 inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} />
              {savedMsg}
            </span>
          )}
        </div>
      </div>

      {/* SECTION 1: PUBLIC DISPLAY FONT */}
      <section className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-white/[0.06]">
          <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Type size={16} className="text-gold shrink-0" />
            <span>Avaliku ekraani font</span>
          </h3>
          <span className="text-xs text-slate-400">Suure ekraani ja mängulaua pealkirjad</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {DISPLAY_FONTS.map((font) => {
            const isSelected = settings.displayFont === font.id
            return (
              <button
                key={font.id}
                type="button"
                onClick={() => setSettings((s) => ({ ...s, displayFont: font.id }))}
                className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'bg-gold/10 border-gold/75'
                    : 'bg-[#121110]/60 border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-white">{font.name}</span>
                    {isSelected ? (
                      <Check size={15} className="text-gold shrink-0" />
                    ) : (
                      <span className="text-[11px] text-slate-500">{font.category}</span>
                    )}
                  </div>
                  <p className="text-slate-400 text-xs leading-relaxed">{font.description}</p>
                </div>

                <div
                  className="px-3 py-2.5 rounded-lg bg-[#1a1816] border border-white/[0.06] text-center"
                  style={{ fontFamily: font.cssFamily }}
                >
                  <div className={`text-base font-bold truncate ${isSelected ? 'text-gold' : 'text-slate-100'}`}>
                    {font.previewText}
                  </div>
                  <div className="text-slate-400 text-xs mt-0.5 truncate tabular-nums">
                    Õige vastus toob 500p
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* SECTION 2: TWO-PHASE QUESTION TIMER */}
      <section className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-white/[0.06]">
          <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Clock size={16} className="text-gold shrink-0" />
            <span>Kahefaasiline taimer</span>
          </h3>
          <span className="text-xs text-slate-400 tabular-nums">
            Lugemine {settings.readingTimeSec}s · Mõtlemine {settings.thinkingTimeSec}s
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Phase 1 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="reading-slider" className="text-sm font-medium text-white flex items-center gap-2">
                <BookOpen size={15} className="text-amber-400 shrink-0" />
                <span>1. Lugemisaeg</span>
              </label>
              <span className="font-mono text-lg font-semibold text-amber-300 tabular-nums">
                {settings.readingTimeSec}s
              </span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              Aeg küsimuse ettelugemiseks enne mõtlemisaja käivitumist.
            </p>
            <input
              id="reading-slider"
              type="range"
              min={0}
              max={20}
              step={1}
              value={settings.readingTimeSec}
              onChange={(e) => setSettings((s) => ({ ...s, readingTimeSec: Number(e.target.value) }))}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="flex flex-wrap gap-1.5">
              {[0, 3, 5, 8, 10].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, readingTimeSec: sec }))}
                  className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium tabular-nums transition-colors ${
                    settings.readingTimeSec === sec
                      ? 'bg-amber-400 text-[#121110] font-semibold'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  {sec === 0 ? 'Väljas' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          {/* Phase 2 */}
          <div className="space-y-3 md:pl-6 md:border-l md:border-white/[0.06]">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="thinking-slider" className="text-sm font-medium text-white flex items-center gap-2">
                <Brain size={15} className="text-cyan-400 shrink-0" />
                <span>2. Mõtlemisaeg</span>
              </label>
              <span className="font-mono text-lg font-semibold text-cyan-300 tabular-nums">
                {settings.thinkingTimeSec}s
              </span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              Aeg arutamiseks ja vastuse lukustamiseks pärast ettelugemist.
            </p>
            <input
              id="thinking-slider"
              type="range"
              min={5}
              max={60}
              step={5}
              value={settings.thinkingTimeSec}
              onChange={(e) => setSettings((s) => ({ ...s, thinkingTimeSec: Number(e.target.value) }))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
            <div className="flex flex-wrap gap-1.5">
              {[15, 20, 25, 30, 45].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, thinkingTimeSec: sec }))}
                  className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-medium tabular-nums transition-colors ${
                    settings.thinkingTimeSec === sec
                      ? 'bg-cyan-400 text-[#121110] font-semibold'
                      : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Toggles */}
        <div className="pt-4 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex items-start gap-3 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={settings.autoTimer}
              onChange={(e) => setSettings((s) => ({ ...s, autoTimer: e.target.checked }))}
              className="w-4 h-4 mt-0.5 rounded accent-gold cursor-pointer shrink-0"
            />
            <div>
              <div className="text-sm font-medium text-white">Automaatne taimer</div>
              <div className="text-xs text-slate-400">Käivita taimer kohe küsimuse avamisel</div>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, soundEnabled: e.target.checked }))}
              className="w-4 h-4 mt-0.5 rounded accent-gold cursor-pointer shrink-0"
            />
            <div>
              <div className="text-sm font-medium text-white">Taimeri heliefektid</div>
              <div className="text-xs text-slate-400">Faasivahetuse signaal, tiksumine ja buzzer</div>
            </div>
          </label>
        </div>
      </section>

      {/* SECTION 3: SOUND PREVIEW & SIMULATOR */}
      <section className="rounded-xl bg-[#1a1816] border border-white/[0.08] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
          <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Volume2 size={16} className="text-gold shrink-0" />
            <span>Helide eelkuulamine ja taimeri test</span>
          </h3>
          <button
            type="button"
            onClick={simActive ? stopSim : startSim}
            className="btn-outline text-xs !py-1.5 !px-3.5 min-h-[36px] inline-flex items-center gap-1.5"
          >
            {simActive ? <Pause size={13} /> : <Play size={13} />}
            <span>{simActive ? 'Peata test' : 'Testi täistsüklit'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { fx: 'reveal' as const, label: 'Avamine', sub: 'Küsimuse algus', Icon: Sparkles },
            { fx: 'ding' as const, label: 'Kell', sub: 'Mõtlemise algus', Icon: Bell },
            { fx: 'tick' as const, label: 'Tiksumine', sub: 'Viimased 5 s', Icon: Clock },
            { fx: 'buzz' as const, label: 'Buzzer', sub: 'Aeg läbi', Icon: Volume2 },
          ].map(({ fx, label, sub, Icon }) => (
            <button
              key={fx}
              type="button"
              onClick={() => playFx(fx)}
              className="p-3.5 rounded-lg bg-[#121110]/60 hover:bg-white/[0.05] border border-white/[0.08] hover:border-gold/40 text-left transition-colors space-y-1 min-h-[44px]"
            >
              <div className="flex items-center gap-1.5 text-sm font-medium text-white">
                <Icon size={14} className="text-gold shrink-0" />
                <span>{label}</span>
              </div>
              <div className="text-xs text-slate-400">{sub}</div>
            </button>
          ))}
        </div>

        {/* Clean simulator bars */}
        <div className="space-y-3 pt-2">
          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="text-slate-300 font-medium">
                Lugemisaeg
              </span>
              <span className="text-amber-300 font-mono tabular-nums">
                {simPhase === 'reading' ? `${simRemaining}s` : 'Läbitud'}
              </span>
            </div>
            <div className="w-full h-2 bg-white/[0.08] rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full transition-transform duration-300 origin-left"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, readPct / 100))})` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center text-xs mb-1.5">
              <span className="text-slate-300 font-medium">
                Mõtlemisaeg
              </span>
              <span className={`font-mono tabular-nums ${simPhase === 'thinking' && simRemaining <= 5 ? 'text-rose-400' : 'text-cyan-300'}`}>
                {simPhase === 'thinking' ? `${simRemaining}s` : 'Ootel'}
              </span>
            </div>
            <div className="w-full h-2 bg-white/[0.08] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-transform duration-300 origin-left ${
                  simPhase === 'thinking' && simRemaining <= 5 ? 'bg-rose-500' : 'bg-cyan-400'
                }`}
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, thinkPct / 100))})` }}
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
