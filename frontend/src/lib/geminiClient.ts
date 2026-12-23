import { aiHeaders } from '@/lib/aiAuth'

const GEMINI_KEY_STORAGE = 'ohtu_gemini_api_key'
const GEMINI_MODEL_STORAGE = 'ohtu_gemini_model'
const DEFAULT_MODEL = 'gemini-helium'

export function getClientGeminiKey(): string {
  const custom = localStorage.getItem(GEMINI_KEY_STORAGE) || ''
  if (custom.trim()) return custom.trim()
  return (import.meta as any).env?.VITE_GEMINI_API_KEY || ''
}

export function setClientGeminiKey(key: string): void {
  if (key.trim()) {
    localStorage.setItem(GEMINI_KEY_STORAGE, key.trim())
  } else {
    localStorage.removeItem(GEMINI_KEY_STORAGE)
  }
}

export function getClientGeminiModel(): string {
  const custom = localStorage.getItem(GEMINI_MODEL_STORAGE) || ''
  if (custom.trim()) return custom.trim()
  return (import.meta as any).env?.VITE_GEMINI_MODEL || DEFAULT_MODEL
}

export function setClientGeminiModel(model: string): void {
  if (model.trim()) {
    localStorage.setItem(GEMINI_MODEL_STORAGE, model.trim())
  } else {
    localStorage.removeItem(GEMINI_MODEL_STORAGE)
  }
}

export function hasClientGeminiKey(): boolean {
  return Boolean(getClientGeminiKey())
}

/**
 * Generate text through the server /api/ai/generate proxy (never pulling raw server keys into the browser).
 */
export async function callGeminiDirectly(
  prompt: string,
  options?: { apiKeyOverride?: string; modelOverride?: string; temperature?: number }
): Promise<string> {
  const chosenModel = options?.modelOverride || undefined

  const { appUrl } = await import('@/lib/config')
  const srvRes = await fetch(appUrl('/api/ai/generate'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify({
      prompt,
      model: chosenModel,
      temperature: options?.temperature,
    }),
  })

  const srvData = await srvRes.json().catch(() => ({}))
  if (srvRes.ok && srvData.ok && srvData.text) {
    return srvData.text
  }

  const serverError = srvData?.error || (srvRes.status === 401
    ? 'Logi sisse, et AI generaatorit kasutada.'
    : 'Gemini API võti puudub või päring ebaõnnestus. Seadista võti Admin -> AI all.')

  // Optional static-only fallback only if the user explicitly set a client-side key in localStorage
  const localKey = options?.apiKeyOverride || getClientGeminiKey()
  if (!localKey) {
    throw new Error(serverError)
  }

  const cleanModel = (chosenModel || getClientGeminiModel() || DEFAULT_MODEL).replace(/^models\//, '')
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${encodeURIComponent(localKey)}`
  const supportsSampling = !/^gemini-(helium|4-)/i.test(cleanModel)

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        ...(supportsSampling && options?.temperature !== undefined ? { temperature: options.temperature } : {}),
      },
    }),
  })

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}))
    throw new Error(errData?.error?.message || `Gemini API viga (${res.status})`)
  }

  const data = await res.json()
  const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!candidate) {
    throw new Error('Gemini ei tagastanud vastust.')
  }

  return candidate
}
