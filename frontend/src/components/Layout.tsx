import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import type { Lang, TranslationKey } from '@/i18n/translations'
import { Menu, X, Tv } from 'lucide-react'
import ThemePicker from '@/components/ThemePicker'
import QuickJoinCard from '@/components/QuickJoinCard'
import { PWAInstallButton } from '@/components/PWAInstallButton'
import { OfflineIndicator } from '@/components/OfflineIndicator'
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [hostResume, setHostResume] = useState(() => getRememberedHostSession())

  useEffect(() => {
    setHostResume(getRememberedHostSession())
    setMobileMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!mobileMenuOpen && !joinModalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false)
        setJoinModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileMenuOpen, joinModalOpen])

  const navLinkCls = (active: boolean) =>
    `text-sm transition-colors duration-150 whitespace-nowrap shrink-0 pb-0.5 border-b ${
      active
        ? 'text-gold border-gold'
        : 'text-stone border-transparent hover:text-cream hover:border-cream/30'
    }`

  const mobileLinkCls = (active: boolean) =>
    `flex items-center justify-between min-h-[44px] px-3.5 rounded-lg text-sm font-medium transition-colors ${
      active
        ? 'bg-gold/15 text-cream border border-gold/30'
        : 'text-stone hover:text-cream hover:bg-elevated'
    }`

  return (
    <div className="min-h-screen flex flex-col layout-has-header relative bg-bg text-cream">
      <header className="sticky top-0 z-50 border-b border-hairline bg-bg/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <Link
            to="/"
            className="font-display text-xl font-semibold tracking-tight text-cream hover:text-gold transition-colors whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span className="w-2 h-2 rounded-full bg-gold shrink-0" aria-hidden="true" />
            <span>{t('brand')}</span>
          </Link>

          {/* Zone 2: Clean single-line text navigation */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary">
            <Link to="/dashboard" className={navLinkCls(location.pathname.startsWith('/dashboard') || location.pathname.startsWith('/play'))}>
              {isLoggedIn ? 'Minu mängud' : t('navGames')}
            </Link>
            <Link to="/gallery" className={navLinkCls(location.pathname.startsWith('/gallery'))}>
              {t('galleryTitle')}
            </Link>
            <Link to="/playlist" className={navLinkCls(location.pathname.startsWith('/playlist'))}>
              {t('navPlaylist')}
            </Link>
            {isLoggedIn && (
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
            )}
          </nav>

          {/* Zone 3: Install prompt + auth/join actions + mobile menu trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact className="hidden lg:inline-flex" />
            {!isLoggedIn ? (
              <Link
                to="/login"
                className="btn-outline text-xs sm:text-sm !min-h-[38px] !py-2 !px-3 sm:!px-3.5 border-cream/20 hover:border-gold/60 hover:text-gold whitespace-nowrap"
              >
                {t('navLogin')}
              </Link>
            ) : (
              <Link
                to="/dashboard"
                className="md:hidden btn-outline text-xs !min-h-[38px] !py-2 !px-3 border-gold/35 text-gold hover:bg-gold/10 whitespace-nowrap"
              >
                Minu
              </Link>
            )}
            <button
              type="button"
              onClick={() => setJoinModalOpen(true)}
              className="btn-gold text-xs sm:text-sm !min-h-[38px] !py-2 !px-3.5 sm:!px-4 whitespace-nowrap"
            >
              Liitu koodiga
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-hairline bg-surface text-cream hover:border-cream/25 transition-colors"
              aria-label={mobileMenuOpen ? 'Sulge menüü' : 'Ava menüü'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            className="md:hidden border-t border-hairline bg-surface px-4 py-3 space-y-1"
            aria-label="Mobiilimenüü"
          >
            <Link
              to="/dashboard"
              className={mobileLinkCls(location.pathname.startsWith('/dashboard') || location.pathname.startsWith('/play'))}
            >
              {isLoggedIn ? 'Minu mängud ja küsimustikud' : t('navGames')}
            </Link>
            <Link
              to="/gallery"
              className={mobileLinkCls(location.pathname.startsWith('/gallery'))}
            >
              {t('galleryTitle')}
            </Link>
            <Link
              to="/playlist"
              className={mobileLinkCls(location.pathname.startsWith('/playlist'))}
            >
              {t('navPlaylist')}
            </Link>
            <Link
              to="/admin"
              className={mobileLinkCls(location.pathname.startsWith('/admin'))}
            >
              Admin
            </Link>
            <div className="pt-2 mt-2 border-t border-hairline flex flex-col gap-2">
              <PWAInstallButton className="w-full justify-center" />
              {isLoggedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    logout()
                    setMobileMenuOpen(false)
                    navigate('/')
                  }}
                  className="w-full text-left flex items-center justify-between min-h-[44px] px-3.5 rounded-lg text-sm font-medium text-stone hover:text-cream hover:bg-elevated transition-colors"
                >
                  <span>{t('navLogout')}</span>
                  {user?.name && <span className="text-xs text-stone/70 truncate max-w-[140px]">{user.name}</span>}
                </button>
              ) : (
                <Link
                  to="/login"
                  className={mobileLinkCls(location.pathname.startsWith('/login'))}
                >
                  {t('navLogin')}
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* Quick Join Modal */}
      {joinModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0b0a09]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setJoinModalOpen(false)}
        >
          <div
            className="w-full max-w-md relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setJoinModalOpen(false)}
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-elevated border border-cream/15 text-stone hover:text-cream flex items-center justify-center z-10 transition-colors"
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
        <div className="bg-surface border-b border-hairline px-4 py-2.5 text-center flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm">
          <Link
            to={`/play/${hostResume.gameType}/${hostResume.sessionId}`}
            className="text-gold font-medium hover:underline inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span>{t('resumeHostCta')}</span>
            <span className="text-cream/85 text-xs">
              {t(('game_' + hostResume.gameType) as TranslationKey)}
            </span>
            <span className="font-mono tabular-nums text-xs text-stone">{hostResume.code}</span>
          </Link>
          <Link
            to={`/ekraan/${hostResume.code}`}
            className="inline-flex items-center gap-1 text-xs text-stone hover:text-cream border border-hairline hover:border-cream/25 rounded-md px-2 py-0.5 transition-colors whitespace-nowrap"
          >
            <Tv size={12} /> TV
          </Link>
          <span className="text-stone/75 text-xs hidden sm:inline">· {t('resumeHostHint')}</span>
          <button
            type="button"
            onClick={() => {
              clearRememberedHostSession()
              setHostResume(null)
            }}
            className="text-stone hover:text-cream p-1 rounded transition-colors"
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
        <footer className="border-t border-hairline mt-16">
          <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2">
              <span className="text-cream/85">{t('footer')}</span>
              <span aria-hidden="true" className="text-stone/40">·</span>
              <Link to="/dashboard" className="hover:text-cream transition-colors md:hidden">
                {t('navGames')}
              </Link>
              <Link to="/gallery" className="hover:text-cream transition-colors">
                {t('galleryTitle')}
              </Link>
              <Link to="/playlist" className="hover:text-cream transition-colors">
                {t('navPlaylist')}
              </Link>
              <Link to="/admin" className="hover:text-cream transition-colors">
                Admin
              </Link>
              <Link to="/changelog" className="font-mono tabular-nums text-stone/70 hover:text-cream transition-colors">
                v{APP_VERSION}
              </Link>
            </div>
            <div className="flex items-center gap-3">
              <ThemePicker />
              <select
                className="bg-surface text-xs font-medium text-cream/90 hover:text-cream border border-cream/15 rounded-lg px-2.5 py-1.5 min-h-[34px] cursor-pointer transition-colors"
                value={lang}
                onChange={(e) => setLang(e.target.value as Lang)}
                aria-label="Language"
              >
                {Object.entries(langs).map(([code, label]) => (
                  <option key={code} value={code} className="bg-[#121110] text-cream">
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </footer>
      )}
      <OfflineIndicator />
    </div>
  )
}
