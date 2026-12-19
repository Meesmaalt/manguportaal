import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import type { Lang } from '@/i18n/translations'
import { X } from 'lucide-react'
import ThemePicker from '@/components/ThemePicker'
import QuickJoinCard from '@/components/QuickJoinCard'
import { APP_VERSION } from '@/lib/version'
import { useEffect, useState } from 'react'
import { getRememberedHostSession, clearRememberedHostSession } from '@/hooks/useGameSession'

export default function Layout() {
  const { user, logout, isLoggedIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const hideFooter = /\/play\/[^/]+\/[^/]+/.test(location.pathname)
  const { t, lang, setLang, langs } = useI18n()
  const [joinModalOpen, setJoinModalOpen] = useState(false)
  const [hostResume, setHostResume] = useState(() => getRememberedHostSession())

  useEffect(() => {
    setHostResume(getRememberedHostSession())
  }, [location.pathname])

  const navLinkCls = (active: boolean) =>
    `text-sm transition-colors duration-150 whitespace-nowrap shrink-0 pb-0.5 border-b ${
      active
        ? 'text-gold border-gold'
        : 'text-slate-300 border-transparent hover:text-white hover:border-white/30'
    }`

  return (
    <div className="min-h-screen flex flex-col layout-has-header relative bg-[#070d18] text-slate-100">
      <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#070d18]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-wide text-gold hover:text-gold-hover transition-colors whitespace-nowrap shrink-0"
          >
            {t('brand')}
          </Link>

          {/* Zone 2: Clean single-line text navigation */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary">
            <Link to="/dashboard" className={navLinkCls(location.pathname.startsWith('/dashboard') || location.pathname.startsWith('/play'))}>
              {t('navGames')}
            </Link>
            <Link to="/gallery" className={navLinkCls(location.pathname.startsWith('/gallery'))}>
              {t('galleryTitle')}
            </Link>
            <Link to="/playlist" className={navLinkCls(location.pathname.startsWith('/playlist'))}>
              {t('navPlaylist')}
            </Link>
            {isLoggedIn ? (
              <button
                type="button"
                onClick={() => {
                  logout()
                  navigate('/')
                }}
                className={navLinkCls(false)}
                title={user?.name || user?.email || t('navLogout')}
              >
                {t('navLogout')}
              </button>
            ) : (
              <Link to="/login" className={navLinkCls(location.pathname.startsWith('/login'))}>
                {t('navLogin')}
              </Link>
            )}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setJoinModalOpen(true)}
              className="btn-gold text-xs sm:text-sm !py-2 !px-4"
            >
              Liitu koodiga
            </button>
          </div>
        </div>
      </header>

      {/* Quick Join Modal */}
      {joinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setJoinModalOpen(false)}
        >
          <div
            className="w-full max-w-md relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setJoinModalOpen(false)}
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-[#0d1626] border border-white/15 text-slate-300 hover:text-white flex items-center justify-center z-10 transition-colors"
              aria-label="Sulge aken"
            >
              <X size={16} />
            </button>
            <QuickJoinCard compact onJoined={() => setJoinModalOpen(false)} />
          </div>
        </div>
      )}

      {hostResume &&
        !location.pathname.includes(`/play/${hostResume.gameType}/${hostResume.sessionId}`) &&
        !location.pathname.startsWith('/ekraan') &&
        !location.pathname.startsWith('/blitz') &&
        !location.pathname.startsWith('/buzzer') &&
        !location.pathname.startsWith('/buzz') &&
        !location.pathname.startsWith('/deal/') && (
        <div className="bg-[#0d1626] border-b border-white/[0.08] px-4 py-2.5 text-center flex items-center justify-center gap-3 text-sm">
          <Link
            to={`/play/${hostResume.gameType}/${hostResume.sessionId}`}
            className="text-gold font-medium hover:underline inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>{t('resumeHostCta')}</span>
            <span className="font-mono tabular-nums text-xs text-slate-400">{hostResume.code}</span>
          </Link>
          <span className="text-slate-500 text-xs hidden sm:inline">· {t('resumeHostHint')}</span>
          <button
            type="button"
            onClick={() => {
              clearRememberedHostSession()
              setHostResume(null)
            }}
            className="text-slate-400 hover:text-white p-1 rounded transition-colors"
            title="Sulge teavitus"
            aria-label="Sulge teavitus"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <main className="flex-1">
        <Outlet />
      </main>

      {!hideFooter && (
        <footer className="border-t border-white/[0.08] mt-12">
          <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2">
              <span>{t('footer')}</span>
              <span aria-hidden="true">·</span>
              <Link to="/dashboard" className="hover:text-white transition-colors md:hidden">
                {t('navGames')}
              </Link>
              <Link to="/gallery" className="hover:text-white transition-colors">
                {t('galleryTitle')}
              </Link>
              <Link to="/playlist" className="hover:text-white transition-colors">
                {t('navPlaylist')}
              </Link>
              <Link to="/admin" className="hover:text-white transition-colors">
                Admin
              </Link>
              <Link to="/changelog" className="tabular-nums text-slate-500 hover:text-slate-300 transition-colors">
                v{APP_VERSION}
              </Link>
            </div>
            <div className="flex items-center gap-3">
              <ThemePicker />
              <select
                className="bg-[#0d1626] text-xs font-medium text-slate-300 hover:text-white border border-white/15 rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors"
                value={lang}
                onChange={(e) => setLang(e.target.value as Lang)}
                aria-label="Language"
              >
                {Object.entries(langs).map(([code, label]) => (
                  <option key={code} value={code} className="bg-[#070d18] text-white">
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </footer>
      )}
    </div>
  )
}
