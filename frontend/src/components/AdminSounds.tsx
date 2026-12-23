import { useEffect, useRef, useState } from 'react'
import { listSoundRows, uploadSound, deleteSound, type SoundRow } from '@/lib/gameSounds'
import { getMasterVolume, setMasterVolume, playFx, playSound, type FxType } from '@/lib/audio'
import { useI18n } from '@/i18n/I18nContext'
import { Upload, Trash2, Volume2, VolumeX, RefreshCw, CheckCircle2, AlertCircle, Play } from 'lucide-react'

const MAX_AUDIO_BYTES = 15 * 1024 * 1024 // PocketBase game_sounds maxSize (~15 MB)

export default function AdminSounds() {
  const { t } = useI18n()
  const [rows, setRows] = useState<SoundRow[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [confirmKey, setConfirmKey] = useState<string | null>(null)
  const [vol, setVol] = useState(() => getMasterVolume())
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  async function reload() {
    setBusy('list')
    setErr('')
    try {
      setRows(await listSoundRows())
    } catch (e: any) {
      setErr(e?.message || 'Helide laadimine ebaõnnestus (kas game_sounds kollektsioon on olemas?)')
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    reload()
  }, [])

  function onVolChange(next: number) {
    setVol(next)
    setMasterVolume(next)
  }

  function handlePreview(row: SoundRow) {
    if (row.fileUrl) {
      playSound(row.fileUrl).then((ok) => {
        if (!ok && row.previewFx) playFx(row.previewFx as FxType)
      })
    } else if (row.previewFx) {
      playFx(row.previewFx as FxType)
    }
  }

  async function onFile(key: string, file?: File) {
    if (!file) return
    if (file.size > MAX_AUDIO_BYTES) {
      setErr('Fail on liiga suur (maksimaalselt 15 MB).')
      if (inputRefs.current[key]) inputRefs.current[key]!.value = ''
      return
    }
    if (file.type && !file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|webm)$/i.test(file.name)) {
      setErr('Toetatud on ainult helifailid (MP3, WAV, OGG, WEBM).')
      if (inputRefs.current[key]) inputRefs.current[key]!.value = ''
      return
    }
    setBusy(key)
    setErr('')
    setMsg('')
    try {
      await uploadSound(key, file)
      setMsg(`Heli „${key}“ on üles laaditud.`)
      await reload()
    } catch (e: any) {
      setErr(
        (e?.message || 'Üleslaadimine ebaõnnestus') +
          ' — Vajalik on superuser ja PocketBase kollektsioon game_sounds.'
      )
    } finally {
      setBusy(null)
      if (inputRefs.current[key]) inputRefs.current[key]!.value = ''
    }
  }

  async function confirmDelete(key: string) {
    setBusy(key)
    setConfirmKey(null)
    setErr('')
    setMsg('')
    try {
      await deleteSound(key)
      setMsg(`Kohandatud heli „${key}“ eemaldatud.`)
      await reload()
    } catch (e: any) {
      setErr(e?.message || 'Kustutamine ebaõnnestus')
    } finally {
      setBusy(null)
    }
  }

  const customCount = rows.filter((r) => r.hasCustom).length

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-[#0d1626] border border-white/[0.08] overflow-hidden">
        {/* Header bar */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Volume2 className="text-gold shrink-0" size={18} />
              <span>{t('soundsTitle')}</span>
            </h2>
            <p className="text-slate-400 text-xs leading-relaxed">
              {t('soundsHint')} ·{' '}
              <span className="tabular-nums text-slate-300">
                {customCount} / {rows.length} kohandatud
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#070d18] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => onVolChange(vol > 0 ? 0 : 1)}
                className="text-slate-300 hover:text-gold transition-colors"
                title={vol > 0 ? 'Vaigista' : 'Taasta heli'}
                aria-label={vol > 0 ? 'Vaigista' : 'Taasta heli'}
              >
                {vol > 0 ? <Volume2 size={15} /> : <VolumeX size={15} className="text-rose-400" />}
              </button>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={vol}
                onChange={(e) => onVolChange(Number(e.target.value))}
                className="w-24 accent-[#dfba58] cursor-pointer"
                aria-label="Peahelitugevus"
              />
              <span className="text-xs font-mono text-gold tabular-nums w-9 text-right">
                {Math.round(vol * 100)}%
              </span>
            </div>

            <button
              type="button"
              className="btn-outline text-xs !py-2 !px-3.5 min-h-[38px] inline-flex items-center gap-1.5"
              onClick={reload}
              disabled={busy === 'list'}
            >
              <RefreshCw size={13} className={busy === 'list' ? 'animate-spin' : ''} />
              <span>{t('adminRefresh')}</span>
            </button>
          </div>
        </div>

        {/* Alerts */}
        {(err || msg) && (
          <div className="px-5 pt-4 space-y-2">
            {err && (
              <div className="flex items-start gap-2 text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3.5 py-2.5 text-xs leading-relaxed">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{err}</span>
              </div>
            )}
            {msg && (
              <div className="flex items-center justify-between gap-2 text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-2">
                  <CheckCircle2 size={15} className="shrink-0" />
                  {msg}
                </span>
                <button
                  type="button"
                  onClick={() => setMsg('')}
                  className="text-slate-400 hover:text-white px-1"
                  aria-label="Sulge teade"
                >
                  ✕
                </button>
              </div>
            )}
          </div>
        )}

        {/* List */}
        {busy === 'list' && rows.length === 0 ? (
          <div className="px-5 py-10 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-white/[0.03] animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-2">
            <Volume2 size={28} className="mx-auto text-slate-600" />
            <p className="text-slate-300 text-sm font-medium">Helifaile ei leitud</p>
            <p className="text-slate-500 text-xs">Kontrolli andmebaasi ühendust ja vajuta „{t('adminRefresh')}“.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {rows.map((row) => {
              const isConfirming = confirmKey === row.key
              const canPreview = Boolean(row.fileUrl || row.previewFx)
              return (
                <div
                  key={row.key}
                  className="px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-white text-sm font-medium truncate">{row.label}</div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span className="font-mono text-slate-500">{row.key}</span>
                      <span aria-hidden="true">·</span>
                      {row.hasCustom ? (
                        <span className="text-emerald-400">Kohandatud fail</span>
                      ) : row.hasFallback ? (
                        <span className="text-slate-300">Sisseehitatud MP3</span>
                      ) : row.previewFx ? (
                        <span className="text-slate-400">Sünteesitud varuheli</span>
                      ) : (
                        <span className="text-amber-400">Fail puudub</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {row.fileUrl && (
                      <audio
                        controls
                        preload="none"
                        className="h-8 max-w-[200px] opacity-90"
                        src={row.fileUrl}
                      >
                        <track kind="captions" />
                      </audio>
                    )}

                    {canPreview && (
                      <button
                        type="button"
                        onClick={() => handlePreview(row)}
                        className="btn-outline text-xs !py-2 !px-3 min-h-[36px] inline-flex items-center gap-1.5"
                        title="Kuula heli eelvaadet"
                      >
                        <Play size={12} />
                        <span>Kuula</span>
                      </button>
                    )}

                    <input
                      ref={(el) => {
                        inputRefs.current[row.key] = el
                      }}
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.webm"
                      className="hidden"
                      onChange={(e) => onFile(row.key, e.target.files?.[0])}
                    />

                    <button
                      type="button"
                      className="btn-outline text-xs !py-2 !px-3 min-h-[36px] inline-flex items-center gap-1.5"
                      disabled={!!busy}
                      onClick={() => inputRefs.current[row.key]?.click()}
                    >
                      <Upload size={13} />
                      <span>{busy === row.key ? 'Laen…' : t('soundsUpload')}</span>
                    </button>

                    {row.hasCustom && !isConfirming && (
                      <button
                        type="button"
                        className="btn-outline text-xs !py-2 !px-2.5 min-h-[36px] border-rose-500/35 text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/60 hover:text-rose-300"
                        disabled={!!busy}
                        onClick={() => setConfirmKey(row.key)}
                        title="Eemalda kohandatud heli"
                        aria-label={`Eemalda ${row.label}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}

                    {isConfirming && (
                      <div className="inline-flex items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => confirmDelete(row.key)}
                          className="px-3 py-1.5 min-h-[36px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium transition-colors whitespace-nowrap"
                        >
                          Jah, kustuta
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmKey(null)}
                          className="px-3 py-1.5 min-h-[36px] rounded-lg border border-white/15 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                        >
                          Tühista
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
