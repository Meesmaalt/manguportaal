export type ThemeId = 'classic' | 'wedding' | 'midnight' | 'emerald'

export type ThemeDef = {
  id: ThemeId
  label: { et: string; en: string; ru: string }
  swatch: string
}

export const THEMES: ThemeDef[] = [
  { id: 'classic', label: { et: 'Soe stuudio', en: 'Warm studio', ru: 'Тёплая студия' }, swatch: '#d48a4e' },
  { id: 'wedding', label: { et: 'Pulm ja roos', en: 'Rose salon', ru: 'Розовый салон' }, swatch: '#d89ca6' },
  { id: 'midnight', label: { et: 'Kinoöö', en: 'Cinema night', ru: 'Ночной кинозал' }, swatch: '#7fa8d4' },
  { id: 'emerald', label: { et: 'Smaragd', en: 'Emerald room', ru: 'Изумруд' }, swatch: '#5aa684' },
]

const KEY = 'ohtu_theme'

export function getStoredTheme(): ThemeId {
  try {
    const t = localStorage.getItem(KEY) as ThemeId | null
    if (t && THEMES.some((x) => x.id === t)) return t
  } catch {}
  return 'classic'
}

export function applyTheme(id: ThemeId) {
  const theme = THEMES.find((x) => x.id === id) || THEMES[0]
  document.documentElement.dataset.theme = theme.id
  try {
    localStorage.setItem(KEY, theme.id)
  } catch {}
}
