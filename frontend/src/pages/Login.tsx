import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'

export default function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login, register, isLoggedIn } = useAuth()
  const navigate = useNavigate()

  if (isLoggedIn) {
    navigate('/dashboard')
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        if (!name.trim()) throw new Error('Nimi on kohustuslik')
        await register(email, password, name.trim())
      }
      navigate('/dashboard')
    } catch (err: any) {
      setError(
        err?.message ||
          (mode === 'login'
            ? 'Vale e-post või parool'
            : 'Registreerimine ebaõnnestus. Proovi teist e-posti.')
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-5 py-12">
      <div className="card-panel p-8 w-full max-w-md">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white text-center mb-2">
          {mode === 'login' ? 'Sisene' : 'Loo konto'}
        </h1>
        <p className="text-slate-400 text-center text-sm mb-6">
          {mode === 'login'
            ? 'Halda oma küsimustikke ja salvestatud mänge.'
            : 'Konto on vajalik ainult oma pakkide salvestamiseks.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Nimi</label>
              <input
                className="input-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Sinu nimi"
                required
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">E-post</label>
            <input
              type="email"
              className="input-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="sina@email.ee"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Parool</label>
            <input
              type="password"
              className="input-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Vähemalt 8 märki"
              required
              minLength={8}
            />
          </div>

          {error && (
            <div className="text-rose-300 text-sm bg-rose-500/10 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-gold w-full py-2.5 text-sm mt-2">
            {loading ? 'Oota...' : mode === 'login' ? 'Sisene' : 'Loo konto'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/[0.08] flex flex-col items-center gap-2 text-sm text-slate-400">
          <p>
            {mode === 'login' ? (
              <>
                Pole kontot?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('register'); setError('') }}
                  className="text-gold hover:underline font-medium"
                >
                  Registreeru
                </button>
              </>
            ) : (
              <>
                Konto olemas?{' '}
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError('') }}
                  className="text-gold hover:underline font-medium"
                >
                  Sisene
                </button>
              </>
            )}
          </p>
          <Link to="/dashboard" className="text-xs text-slate-400 hover:text-white transition-colors">
            Jätka ilma kontota →
          </Link>
        </div>
      </div>
    </div>
  )
}
