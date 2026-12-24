import { loadSoundOverridesFromPb } from '@/lib/gameSounds'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles/index.css'
import { getConfig } from '@/lib/config'
import { I18nProvider } from '@/i18n/I18nContext'
import { FeedbackProvider } from '@/components/FeedbackProvider'
import { applyTheme, getStoredTheme } from '@/lib/themes'

applyTheme(getStoredTheme())

const { basePath } = getConfig()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <FeedbackProvider>
        <BrowserRouter basename={basePath || undefined}>
          <App />
        </BrowserRouter>
      </FeedbackProvider>
    </I18nProvider>
  </React.StrictMode>,
)

loadSoundOverridesFromPb().catch(() => {})
