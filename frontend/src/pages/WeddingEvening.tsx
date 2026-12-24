import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { generateCode } from '@/lib/pocketbase'
import { createGameSession, downloadJson, packExportPayload } from '@/lib/sessions'
import { KULDVILLAK_PULM_ALEKSANDER_RIINA, WEDDING_PACK_META } from '@/data/wedding-pack-template'
import { useI18n } from '@/i18n/I18nContext'
import { useAuth } from '@/hooks/useAuth'
import { useFeedback } from '@/components/FeedbackProvider'
import { Heart, Play, Download, Upload, ArrowLeft } from 'lucide-react'

export default function WeddingEvening() {
  const { t } = useI18n()
  const { toast } = useFeedback()
  const navigate = useNavigate()
  const { user, isLoggedIn } = useAuth()
  const [starting, setStarting] = useState(false)

  function exportPack() {
    const payload = packExportPayload({
      name: WEDDING_PACK_META.name,
      description: WEDDING_PACK_META.description,
      game_type: WEDDING_PACK_META.game_type,
      data: KULDVILLAK_PULM_ALEKSANDER_RIINA,
    })
    downloadJson('kuldvillak-pulm-aleksander-riina.json', payload)
    toast('Pulmapaki fail laaditi alla.', 'success')
  }

  async function startKuldvillak() {
    setStarting(true)
    const code = generateCode()
    const initialState = {
      teams: [
        { name: 'Pruut', score: 0 },
        { name: 'Peig', score: 0 },
      ],
      disabledCards: [],
      currentQuestion: null,
      showAnswer: false,
      packData: KULDVILLAK_PULM_ALEKSANDER_RIINA,
      code,
      buzzEnabled: true,
      showBuzzQr: false,
      buzz: null,
      finalPhase: 'none',
      finalWagers: [0, 0],
    }
    try {
      const { sessionId, isLocal } = await createGameSession({
        gameType: 'kuldvillak',
        hostId: user?.id || null,
        state: initialState,
      })
      if (isLocal) {
        toast(t('sessionLocalWarn'), 'warning')
      }
      navigate(`/play/kuldvillak/${sessionId}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-5 py-10 sm:py-12">
      <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-stone hover:text-cream text-xs mb-6 transition-colors">
        <ArrowLeft size={14} /> {t('packBack')}
      </Link>

      <div className="text-center mb-10">
        <Heart className="text-gold mx-auto mb-3" size={32} />
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-cream mb-2">
          {t('weddingTitle')}
        </h1>
        <p className="text-stone text-sm">{t('weddingSub')}</p>
        <p className="text-stone/75 text-xs mt-1.5">{t('weddingPrivate')}</p>
      </div>

      <div className="card-panel p-4 mb-6 flex flex-wrap gap-2.5 justify-center">
        <button type="button" onClick={exportPack} className="btn-outline text-sm">
          <Download size={14} /> {t('exportPack')}
        </button>
        {isLoggedIn ? (
          <Link to="/packs/import" className="btn-outline text-sm">
            <Upload size={14} /> {t('importPack')}
          </Link>
        ) : (
          <Link to="/login" className="btn-outline text-sm">
            {t('importNeedLogin')}
          </Link>
        )}
      </div>

      <ol className="space-y-4 mb-10">
        <li className="card-panel p-6 border-gold/35">
          <div className="font-mono text-gold text-xs mb-1.5">01</div>
          <h2 className="font-display text-xl font-semibold text-cream mb-2">{t('game_kuldvillak')}</h2>
          <p className="text-stone text-sm mb-4">{t('weddingStep1')}</p>
          <button
            type="button"
            disabled={starting}
            onClick={startKuldvillak}
            className="btn-gold text-sm"
          >
            <Play size={15} className="fill-current" /> {t('weddingStart')}
          </button>
        </li>
        <li className="card-panel p-6">
          <div className="font-mono text-stone text-xs mb-1.5">02</div>
          <h2 className="font-display text-xl font-semibold text-cream mb-2">{t('game_roosidesoda')}</h2>
          <p className="text-stone text-sm mb-3">{t('weddingStep2')}</p>
          <Link to="/play/roosidesoda" className="text-gold text-sm font-medium hover:underline">
            {t('homePlayCta')} →
          </Link>
        </li>
        <li className="card-panel p-6">
          <div className="font-mono text-stone text-xs mb-1.5">03</div>
          <h2 className="font-display text-xl font-semibold text-cream mb-2">{t('game_tode_voi_tegu')}</h2>
          <p className="text-stone text-sm mb-3">{t('weddingStep3')}</p>
          <Link to="/play/tode_voi_tegu" className="text-gold text-sm font-medium hover:underline">
            {t('homePlayCta')} →
          </Link>
        </li>
      </ol>

      <p className="text-center text-stone text-xs">{t('weddingNote')}</p>
    </div>
  )
}
