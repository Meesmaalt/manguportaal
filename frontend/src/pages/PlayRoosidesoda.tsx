import { useParams, Link, useNavigate } from 'react-router-dom'
import { useGameSession } from '@/hooks/useGameSession'
import RoosidesodaHost from '@/games/roosidesoda/RoosidesodaHost'
import type { RoosidesodaState } from '@/games/roosidesoda/types'
import { ArrowLeft, LogOut, HelpCircle, Sliders } from 'lucide-react'
import { useState } from 'react'
import GameHelpModal from '@/components/GameHelpModal'
import GameSettingsModal from '@/components/GameSettingsModal'
import ThemeStudio, { SessionBgLayer } from '@/components/ThemeStudio'
import { useI18n } from '@/i18n/I18nContext'
import { endGameSession } from '@/lib/sessions'
import { onGameEndedNavigate, playlistStatus } from '@/lib/playlist'
import { clearRememberedHostSession } from '@/hooks/useGameSession'
import type { TranslationKey } from '@/i18n/translations'
import { getGameSettings } from '@/lib/gameSettings'

export default function PlayRoosidesoda() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const navigate = useNavigate()
  const { session, state, update, loading, error, connection, lastSync, retry } =
    useGameSession<RoosidesodaState>(sessionId!)
  const { t } = useI18n()
  const [helpOpen, setHelpOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const pl = playlistStatus()

  async function endSession() {
    const nextPath = onGameEndedNavigate()
    const msg =
      nextPath && pl.next
        ? `${t('endSessionConfirm')}\n\n${t('playlistNextWillBe')}: ${t(('game_' + pl.next) as TranslationKey)}`
        : t('endSessionConfirm')
    if (!confirm(msg)) return
    await endGameSession(sessionId!)
    clearRememberedHostSession()
    if (nextPath) navigate(nextPath)
    else navigate('/play/roosidesoda')
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-gold font-display text-2xl">{t('loadingGame')}</div>
      </div>
    )
  }

  if (error || !state) {
    return (
      <div className="text-center py-20 space-y-3">
        <p className="text-accent-red mb-2">{error || t('errorSession')}</p>
        <button type="button" className="btn-outline text-sm" onClick={() => retry()}>
          {t('connRetry')}
        </button>
        <div>
          <Link to="/dashboard" className="text-gold text-sm">
            ← {t('packBack')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="pt-0 px-1 pb-2">
      <div className="max-w-5xl mx-auto mb-2 flex items-center justify-between px-2 gap-2 flex-wrap">
        <Link
          to="/play/roosidesoda"
          className="inline-flex items-center gap-2 text-white/50 hover:text-gold text-sm"
        >
          <ArrowLeft size={16} /> {t('newGame')}
        </Link>
        <h1 className="font-display text-xl text-gold hidden sm:block">
          {t('game_roosidesoda')} · {t('hostLabel')}
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1.5 text-gold border-gold/30 hover:bg-gold/10"
            title="Mänguseaded (ekraani font ja eelistused)"
          >
            <Sliders size={14} />
            <span>Mänguseaded</span>
          </button>
          <button type="button" onClick={() => setHelpOpen(true)} className="btn-outline text-xs !py-1.5 !px-3 flex items-center gap-1">
            <HelpCircle size={14} /> {t('helpBtn')}
          </button>
          <button type="button" onClick={endSession} className="btn-outline text-xs !py-1.5 !px-3 border-accent-red/50 text-accent-red flex items-center gap-1">
            <LogOut size={14} /> {t('endSession')}
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-2 mb-1 relative z-10">
        <ThemeStudio
          bgMedia={(state as any).bgMedia || null}
          onBgMedia={(m) => update({ bgMedia: m } as any)}
          themeId={(state as any).themeId}
          onThemeId={(id) => update({ themeId: id } as any)}
          compact
          defaultOpen={false}
        />
      </div>
      <SessionBgLayer media={(state as any).bgMedia} />
      <div className="relative z-10">
      <RoosidesodaHost
        state={state}
        update={update}
        isHost
        sessionCode={session?.code || state.code}
        connection={connection}
        lastSync={lastSync}
        onRetry={retry}
      />
      </div>
      <GameHelpModal
        gameType="roosidesoda"
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        publicShown={!!(state as any).publicGuide}
        onTogglePublic={() => update({ publicGuide: !(state as any).publicGuide } as any)}
      />
      <GameSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        currentSettings={(state?.gameSettings as any) || getGameSettings('roosidesoda')}
        currentFont={state?.displayFont}
        onSave={(newSettings) => {
          update({
            displayFont: newSettings.displayFont,
            gameSettings: newSettings,
          } as any)
        }}
      />
    </div>
  )
}
