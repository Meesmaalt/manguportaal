import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import { pb, type Pack } from '@/lib/pocketbase'
import { ArrowRight, Plus, Upload, RotateCcw } from 'lucide-react'
import { getRememberedHostSession, clearRememberedHostSession } from '@/hooks/useGameSession'
import { getStats } from '@/lib/stats'
import type { GameType } from '@/lib/types'
import type { TranslationKey } from '@/i18n/translations'

const ORDER: GameType[] = [
  'kuldvillak',
  'miljonar',
  'roosidesoda',
  'blitz',
  'kinnistu_deal',
  'uno_flex',
  'sonaseletus',
  'ma_ei_ole_kunagi',
  'viimane_pusti',
  'tode_voi_tegu',
]

export default function Dashboard() {
  const { user, isLoggedIn } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [myPacks, setMyPacks] = useState<Pack[]>([])
  const [remembered, setRemembered] = useState(() => getRememberedHostSession())
  const stats = getStats()

  useEffect(() => {
    if (!user?.id) {
      setMyPacks([])
      return
    }
    pb.collection('packs')
      .getList<Pack>(1, 50, { filter: `owner = "${user.id}"` })
      .then((r) => setMyPacks(r.items))
      .catch(() => setMyPacks([]))
  }, [user?.id])

  return (
    <div className="max-w-6xl mx-auto px-5 py-10 sm:py-12">
      {remembered && (
        <div className="card-panel p-5 mb-8 border-gold/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-gold flex items-center gap-2">
              <RotateCcw size={15} /> {t('resumeSessionTitle')}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {t('sessionCode')}: <span className="font-mono tabular-nums text-white font-semibold tracking-wider">{remembered.code}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-gold text-xs !py-2 !px-4"
              onClick={() => navigate(`/play/${remembered.gameType}/${remembered.sessionId}`)}
            >
              {t('resumeSession')}
            </button>
            <button
              type="button"
              className="btn-outline text-xs !py-2 !px-3.5"
              onClick={() => {
                clearRememberedHostSession()
                setRemembered(null)
              }}
            >
              {t('resumeDismiss')}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08] mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold text-white tracking-tight">
            {isLoggedIn
              ? t('dashHello', { name: user?.name || user?.email || '' })
              : t('dashTitle')}
          </h1>
          <p className="text-slate-400 text-sm mt-1.5">
            {isLoggedIn ? t('dashSubLogged') : t('dashSubGuest')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/gallery" className="btn-outline text-xs !py-2 !px-3.5">
            {t('galleryTitle')}
          </Link>
          {isLoggedIn ? (
            <>
              <Link to="/packs/new" className="btn-gold text-xs !py-2 !px-3.5 inline-flex items-center gap-1.5">
                <Plus size={14} /> {t('dashNewPack')}
              </Link>
              <Link to="/packs/import" className="btn-outline text-xs !py-2 !px-3.5 inline-flex items-center gap-1.5">
                <Upload size={14} /> {t('importPack')}
              </Link>
            </>
          ) : (
            <Link to="/login" className="btn-gold text-xs !py-2 !px-3.5">
              {t('dashLogin')}
            </Link>
          )}
        </div>
      </div>

      {isLoggedIn && myPacks.length > 0 && (
        <section className="mb-10">
          <h2 className="font-display text-lg font-bold text-white mb-3">
            {t('myPacks')}
          </h2>
          <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-xl bg-[#0d1626] overflow-hidden">
            {myPacks.map((p) => (
              <div
                key={p.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#111d31] transition-colors"
              >
                <div>
                  <div className="font-medium text-white">{p.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {t(('game_' + p.game_type) as TranslationKey)}
                    {p.description ? ` · ${p.description}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link to={`/packs/${p.id}/edit`} className="btn-outline text-xs !py-1.5 !px-3">
                    Muuda
                  </Link>
                  <Link to={`/play/${p.game_type}`} className="btn-gold text-xs !py-1.5 !px-3.5">
                    {t('packPlay')}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Games Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 mb-10">
        {ORDER.map((key, idx) => {
          const titleKey = `game_${key}` as TranslationKey
          const subKey = `game_${key}_sub` as TranslationKey
          const descKey = `game_${key}_desc` as TranslationKey
          return (
            <Link
              key={key}
              to={`/play/${key}`}
              className="group rounded-xl bg-[#0d1626] hover:bg-[#111d31] border border-white/[0.08] hover:border-gold/45 p-6 flex flex-col justify-between transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-3">
                  <span className="text-xs font-medium text-gold/85">{t(subKey)}</span>
                  <span className="font-mono tabular-nums text-xs text-slate-500">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <h2 className="font-display text-xl font-bold text-white group-hover:text-gold transition-colors mb-2">
                  {t(titleKey)}
                </h2>
                <p className="text-sm text-slate-400 leading-relaxed line-clamp-2">{t(descKey)}</p>
              </div>
              <div className="mt-5 pt-3.5 border-t border-white/[0.06] flex items-center justify-between text-xs font-medium">
                <span className="text-gold group-hover:text-gold-hover transition-colors">{t('homePlayCta')}</span>
                <ArrowRight size={14} className="text-slate-500 group-hover:text-gold group-hover:translate-x-0.5 transition-all" />
              </div>
            </Link>
          )
        })}
      </div>

      {/* Quiet stats line */}
      {(stats.sessionsStarted > 0 || stats.questionsResolved > 0) && (
        <div className="pt-6 border-t border-white/[0.08] text-xs text-slate-500 flex items-center gap-3 tabular-nums">
          <span>{t('statsSessions')}: <strong className="text-slate-300">{stats.sessionsStarted}</strong></span>
          <span aria-hidden="true">·</span>
          <span>{t('statsQuestions')}: <strong className="text-slate-300">{stats.questionsResolved}</strong></span>
        </div>
      )}
    </div>
  )
}
