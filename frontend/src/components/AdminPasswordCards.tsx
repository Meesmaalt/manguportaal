import { useState } from 'react'
import { pb, ensurePbUrl, formatPbError } from '@/lib/pocketbase'
import { ShieldAlert, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react'

export const LEGACY_DEFAULT_PASSWORD = 'ohtu123456'

function pbBase() {
  ensurePbUrl()
  return String(pb.baseUrl || '/pb').replace(/\/$/, '')
}

export type AdminSetupStatus = {
  needsSetup: boolean
  mode?: 'sqlite' | 'embedded' | 'pocketbase'
  url: string
  status?: number
  error?: string
}

/** Kas serveris puudub veel päris administraator? Tagastab ka täpse vea/oleku diagnoosiks. */
export async function checkAdminSetupStatus(): Promise<AdminSetupStatus> {
  const url = `${pbBase()}/api/admin-setup/status`
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) {
      return { needsSetup: false, url, status: res.status, error: `HTTP ${res.status}` }
    }
    const ct = res.headers.get('content-type') || ''
    if (!ct.includes('application/json')) {
      return { needsSetup: false, url, status: res.status, error: `Ootamatu vastus (${ct || 'puudub Content-Type'})` }
    }
    const data = await res.json()
    const mode = data?.mode === 'sqlite' ? 'sqlite' : data?.mode === 'embedded' ? 'embedded' : 'pocketbase'
    return {
      needsSetup: Boolean(data?.needsSetup),
      mode,
      url,
      status: res.status,
    }
  } catch (e: any) {
    return { needsSetup: false, url, error: e?.message || 'Ühendus ebaõnnestus' }
  }
}

export async function fetchNeedsSetup(): Promise<boolean> {
  const st = await checkAdminSetupStatus()
  return st.needsSetup
}

/** Esmakordne seadistus: esimene sisenemine määrab administraatori e-posti ja parooli. */
export function FirstSetupForm({ onDone }: { onDone: (email: string, password: string) => void }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    if (pw !== pw2) return setErr('Paroolid ei kattu')
    if (pw.length < 10) return setErr('Parool peab olema vähemalt 10 märki')
    setBusy(true)
    try {
      const res = await fetch(`${pbBase()}/api/admin-setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: pw }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.message || 'Seadistamine ebaõnnestus')
      onDone(email.trim(), pw)
    } catch (e: any) {
      setErr(e?.message || 'Seadistamine ebaõnnestus')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl bg-[#0d1626] border border-white/[0.08] p-6 sm:p-7 space-y-5">
      <div className="space-y-1.5">
        <h2 className="font-display text-xl font-semibold text-white tracking-tight">Esmakordne seadistus</h2>
        <p className="text-slate-400 text-sm leading-relaxed">
          Määra administraatori e-post ja parool. Seda sammu näed ainult üks kord — pärast seda on sisselogimine tavaline.
        </p>
      </div>

      <div className="space-y-3.5">
        <div>
          <label htmlFor="setup-email" className="text-slate-300 text-xs font-medium block mb-1.5">
            E-post
          </label>
          <input
            id="setup-email"
            className="input-field min-h-[44px] text-sm"
            type="email"
            placeholder="admin@näide.ee"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
          />
        </div>
        <div>
          <label htmlFor="setup-pw" className="text-slate-300 text-xs font-medium block mb-1.5">
            Parool (vähemalt 10 märki)
          </label>
          <input
            id="setup-pw"
            className="input-field min-h-[44px] text-sm"
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete="new-password"
            minLength={10}
            required
          />
        </div>
        <div>
          <label htmlFor="setup-pw2" className="text-slate-300 text-xs font-medium block mb-1.5">
            Korda parooli
          </label>
          <input
            id="setup-pw2"
            className="input-field min-h-[44px] text-sm"
            type="password"
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            autoComplete="new-password"
            minLength={10}
            required
          />
        </div>
      </div>

      {err && (
        <div className="flex items-start gap-2 text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2.5 text-sm">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{err}</span>
        </div>
      )}

      <button type="submit" className="btn-gold w-full min-h-[44px] text-sm" disabled={busy}>
        {busy ? 'Loon konto…' : 'Loo administraator'}
      </button>
    </form>
  )
}

/** Parooli vahetus sisseloginud superkasutajale. `warn` näitab, et kasutusel on vana vaikeparool. */
export function ChangePasswordCard({ warn }: { warn?: boolean }) {
  const [oldPw, setOldPw] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr('')
    setMsg('')
    if (pw !== pw2) return setErr('Paroolid ei kattu')
    if (pw.length < 10) return setErr('Parool peab olema vähemalt 10 märki')
    const rec: any = pb.authStore.record || pb.authStore.model
    if (!rec?.id) return setErr('Logi uuesti sisse')
    setBusy(true)
    try {
      await pb.collection('_superusers').update(rec.id, { oldPassword: oldPw, password: pw, passwordConfirm: pw })
      await pb.collection('_superusers').authWithPassword(rec.email, pw)
      setOldPw('')
      setPw('')
      setPw2('')
      setMsg('Parool on edukalt vahetatud.')
    } catch (e: any) {
      setErr(formatPbError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      className={`rounded-xl bg-[#0d1626] border p-5 sm:p-6 space-y-4 ${
        warn ? 'border-rose-500/45' : 'border-white/[0.08]'
      }`}
    >
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.06]">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <KeyRound size={17} className="text-gold shrink-0" />
            <span>Administraatori parool</span>
          </h2>
          <p className="text-slate-400 text-xs">
            Soovitame kasutada vähemalt 10-märgilist unikaalset parooli.
          </p>
        </div>
      </div>

      {warn && (
        <div className="flex items-center gap-2 text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3.5 py-2.5 text-sm">
          <ShieldAlert size={16} className="shrink-0" />
          <span>Kasutad vana vaikeparooli. Vaheta see kohe turvalisema vastu.</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label htmlFor="pw-old" className="text-xs text-slate-400 block mb-1.5">
            Praegune parool
          </label>
          <input
            id="pw-old"
            className="input-field min-h-[42px] text-sm"
            type="password"
            placeholder="••••••••"
            value={oldPw}
            onChange={(e) => setOldPw(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <div>
          <label htmlFor="pw-new" className="text-xs text-slate-400 block mb-1.5">
            Uus parool
          </label>
          <input
            id="pw-new"
            className="input-field min-h-[42px] text-sm"
            type="password"
            placeholder="Vähemalt 10 märki"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete="new-password"
            minLength={10}
            required
          />
        </div>
        <div>
          <label htmlFor="pw-confirm" className="text-xs text-slate-400 block mb-1.5">
            Korda uut parooli
          </label>
          <input
            id="pw-confirm"
            className="input-field min-h-[42px] text-sm"
            type="password"
            placeholder="Korda uut parooli"
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            autoComplete="new-password"
            minLength={10}
            required
          />
        </div>
      </div>

      {err && (
        <div className="flex items-center gap-2 text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2 text-sm">
          <AlertCircle size={15} className="shrink-0" />
          <span>{err}</span>
        </div>
      )}
      {msg && (
        <div className="flex items-center gap-2 text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-2 text-sm">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      <div className="flex justify-end">
        <button type="submit" className="btn-gold text-sm !py-2.5 !px-5 min-h-[42px]" disabled={busy}>
          {busy ? 'Salvestan…' : 'Vaheta parool'}
        </button>
      </div>
    </form>
  )
}
