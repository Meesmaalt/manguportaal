import { assetUrl } from './config'

export type GameVisualId =
  | 'kuldvillak'
  | 'miljonar'
  | 'roosidesoda'
  | 'blitz'
  | 'kinnistu_deal'
  | 'uno_flex'
  | 'sonaseletus'
  | 'ma_ei_ole_kunagi'
  | 'viimane_pusti'
  | 'tode_voi_tegu'

export type GameCategory = 'tv' | 'party' | 'cards'

export type GameVisualMeta = {
  id: GameVisualId
  accent: string
  accentSoft: string
  coverImage?: string
  category: GameCategory
  players: { et: string; en: string; ru: string }
  duration: { et: string; en: string; ru: string }
  setup: { et: string; en: string; ru: string }
  bentoRole: 'hero' | 'wide' | 'compact'
  motif: 'grid' | 'diamond' | 'rows' | 'bolt' | 'houses' | 'cards' | 'speech' | 'glasses' | 'crown' | 'spark'
}

export const GAME_VISUALS: Record<string, GameVisualMeta> = {
  kuldvillak: {
    id: 'kuldvillak',
    accent: '#5c7cfa',
    accentSoft: 'rgba(92, 124, 250, 0.16)',
    coverImage: assetUrl('images/cover-kuldvillak.jpg'),
    category: 'tv',
    players: { et: '2–8 tiimi', en: '2–8 teams', ru: '2–8 команд' },
    duration: { et: '30–60 min', en: '30–60 min', ru: '30–60 мин' },
    setup: { et: 'TV + kell', en: 'TV + buzzer', ru: 'ТВ + кнопка' },
    bentoRole: 'hero',
    motif: 'grid',
  },
  miljonar: {
    id: 'miljonar',
    accent: '#4a8fe7',
    accentSoft: 'rgba(74, 143, 231, 0.16)',
    coverImage: assetUrl('images/cover-miljonar.jpg'),
    category: 'tv',
    players: { et: '1+ publik', en: '1+ audience', ru: '1+ зал' },
    duration: { et: '20–45 min', en: '20–45 min', ru: '20–45 мин' },
    setup: { et: 'TV + juht', en: 'TV + host', ru: 'ТВ + ведущий' },
    bentoRole: 'wide',
    motif: 'diamond',
  },
  roosidesoda: {
    id: 'roosidesoda',
    accent: '#c45b6b',
    accentSoft: 'rgba(196, 91, 107, 0.16)',
    coverImage: assetUrl('images/cover-roosidesoda.jpg'),
    category: 'tv',
    players: { et: '2 tiimi', en: '2 teams', ru: '2 команды' },
    duration: { et: '25–45 min', en: '25–45 min', ru: '25–45 мин' },
    setup: { et: 'TV + juht', en: 'TV + host', ru: 'ТВ + ведущий' },
    bentoRole: 'wide',
    motif: 'rows',
  },
  blitz: {
    id: 'blitz',
    accent: '#d96b43',
    accentSoft: 'rgba(217, 107, 67, 0.16)',
    coverImage: assetUrl('images/cover-blitz.jpg'),
    category: 'tv',
    players: { et: '2–50+', en: '2–50+', ru: '2–50+' },
    duration: { et: '10–25 min', en: '10–25 min', ru: '10–25 мин' },
    setup: { et: 'Telefonid', en: 'Phones', ru: 'Телефоны' },
    bentoRole: 'wide',
    motif: 'bolt',
  },
  kinnistu_deal: {
    id: 'kinnistu_deal',
    accent: '#4f8f72',
    accentSoft: 'rgba(79, 143, 114, 0.16)',
    coverImage: assetUrl('images/cover-kinnistu-deal.jpg'),
    category: 'cards',
    players: { et: '2–5', en: '2–5', ru: '2–5' },
    duration: { et: '15–30 min', en: '15–30 min', ru: '15–30 мин' },
    setup: { et: 'Telefonid + TV', en: 'Phones + TV', ru: 'Телефоны + ТВ' },
    bentoRole: 'wide',
    motif: 'houses',
  },
  uno_flex: {
    id: 'uno_flex',
    accent: '#45939b',
    accentSoft: 'rgba(69, 147, 155, 0.16)',
    coverImage: assetUrl('images/cover-uno-flex.jpg'),
    category: 'cards',
    players: { et: '2–6', en: '2–6', ru: '2–6' },
    duration: { et: '15–25 min', en: '15–25 min', ru: '15–25 мин' },
    setup: { et: 'Telefonid', en: 'Phones', ru: 'Телефоны' },
    bentoRole: 'compact',
    motif: 'cards',
  },
  sonaseletus: {
    id: 'sonaseletus',
    accent: '#9e6b8e',
    accentSoft: 'rgba(158, 107, 142, 0.16)',
    coverImage: assetUrl('images/cover-sonaseletus.jpg'),
    category: 'party',
    players: { et: '2+ tiimi', en: '2+ teams', ru: '2+ команды' },
    duration: { et: '15–30 min', en: '15–30 min', ru: '15–30 мин' },
    setup: { et: 'Üks ekraan', en: 'One screen', ru: 'Один экран' },
    bentoRole: 'compact',
    motif: 'speech',
  },
  ma_ei_ole_kunagi: {
    id: 'ma_ei_ole_kunagi',
    accent: '#c89b54',
    accentSoft: 'rgba(200, 155, 84, 0.16)',
    coverImage: assetUrl('images/cover-ma-ei-ole-kunagi.jpg'),
    category: 'party',
    players: { et: '3+', en: '3+', ru: '3+' },
    duration: { et: '20+ min', en: '20+ min', ru: '20+ мин' },
    setup: { et: 'Kaardid', en: 'Cards', ru: 'Карточки' },
    bentoRole: 'compact',
    motif: 'glasses',
  },
  viimane_pusti: {
    id: 'viimane_pusti',
    accent: '#b0737b',
    accentSoft: 'rgba(176, 115, 123, 0.16)',
    coverImage: assetUrl('images/cover-viimane-pusti.jpg'),
    category: 'party',
    players: { et: '3–12', en: '3–12', ru: '3–12' },
    duration: { et: '15–25 min', en: '15–25 min', ru: '15–25 мин' },
    setup: { et: 'Üks ekraan', en: 'One screen', ru: 'Один экран' },
    bentoRole: 'compact',
    motif: 'crown',
  },
  tode_voi_tegu: {
    id: 'tode_voi_tegu',
    accent: '#b89c7a',
    accentSoft: 'rgba(184, 156, 122, 0.16)',
    coverImage: assetUrl('images/cover-tode-voi-tegu.jpg'),
    category: 'party',
    players: { et: '2+', en: '2+', ru: '2+' },
    duration: { et: '20+ min', en: '20+ min', ru: '20+ мин' },
    setup: { et: 'Üks ekraan', en: 'One screen', ru: 'Один экран' },
    bentoRole: 'compact',
    motif: 'spark',
  },
}

export function getGameVisual(id: string): GameVisualMeta {
  return GAME_VISUALS[id] || {
    id: 'kuldvillak',
    accent: '#d48a4e',
    accentSoft: 'rgba(212, 138, 78, 0.16)',
    category: 'party',
    players: { et: '2+', en: '2+', ru: '2+' },
    duration: { et: '15–30 min', en: '15–30 min', ru: '15–30 мин' },
    setup: { et: 'Ekraan', en: 'Screen', ru: 'Экран' },
    bentoRole: 'compact',
    motif: 'spark',
  }
}
