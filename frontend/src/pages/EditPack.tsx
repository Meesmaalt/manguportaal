import { useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { pb, formatPbError, type Pack, type KuldvillakPackData } from '@/lib/pocketbase'
import { useAuth } from '@/hooks/useAuth'
import { useI18n } from '@/i18n/I18nContext'
import {
  ArrowLeft,
  Save,
  Code2,
  LayoutTemplate,
  Plus,
  Trash2,
  Globe,
  Sparkles,
  Copy,
  Check,
  Wand2,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
} from 'lucide-react'
import BlitzPackEditor from '@/games/blitz/BlitzPackEditor'
import type { BlitzQuestion } from '@/games/blitz/types'
import { splitBilingualText } from '@/components/BilingualText'
import AiTranslatePanel, { hasLineTranslations, stripLineTranslations } from '@/components/AiTranslatePanel'
import type { MiljonarQuestion } from '@/games/miljonar/types'
import { MILJONAR_LADDER, formatPrize } from '@/games/miljonar/types'
import { MILJONAR_KLASSIKA_QUESTIONS } from '@/games/miljonar/miljonarPacks'
import ImagePickerField from '@/components/ImagePickerField'
import {
  getBase64Size,
  extractAndStripImages,
} from '@/lib/imageUtils'

type Mode = 'visual' | 'json'

type CatQ = { points: number; q: string; a: string; q_tr?: string; a_tr?: string; hostNote?: string; imageUrl?: string }
type Cat = { name: string; name_tr?: string; questions: CatQ[] }

interface RoosideAnswer {
  text: string
  text_tr?: string
  points: number
}
interface RoosideRound {
  title: string
  title_tr?: string
  multiplier: number
  question: string
  question_tr?: string
  answers: RoosideAnswer[]
}
interface RoosideFinalQ {
  question: string
  question_tr?: string
  answers: RoosideAnswer[]
}

export default function EditPack() {
  const { id } = useParams<{ id: string }>()
  const { user, isLoggedIn } = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [pack, setPack] = useState<Pack | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [mode, setMode] = useState<Mode>('visual')
  const [jsonText, setJsonText] = useState('')
  const [jsonCopied, setJsonCopied] = useState(false)
  const [jsonValidationMsg, setJsonValidationMsg] = useState<{ valid: boolean; message: string }>({ valid: true, message: '' })

  // Image assets map for folding massive Base64 strings in JSON mode
  const [compactBase64, setCompactBase64] = useState(true)
  const [imageAssetsMap, setImageAssetsMap] = useState<Record<string, string>>({})
  const imageAssetsMapRef = useRef<Record<string, string>>({})
  imageAssetsMapRef.current = imageAssetsMap

  // Kuldvillak state
  const [categories, setCategories] = useState<Cat[]>([])
  const [finalQ, setFinalQ] = useState('')
  const [finalQ_tr, setFinalQ_tr] = useState('')
  const [finalA, setFinalA] = useState('')
  const [finalA_tr, setFinalA_tr] = useState('')
  const [finalNote, setFinalNote] = useState('')

  // Miljonär state
  const [miljonarQs, setMiljonarQs] = useState<MiljonarQuestion[]>([])
  const [miljonarBackups, setMiljonarBackups] = useState<MiljonarQuestion[]>([])

  // Rooside Sõda state
  const [roosideRounds, setRoosideRounds] = useState<RoosideRound[]>([])
  const [roosideFinal, setRoosideFinal] = useState<RoosideFinalQ[]>([])

  // Kinnistu Deal state
  const [dealWinSets, setDealWinSets] = useState(3)
  const [dealStartHand, setDealStartHand] = useState(5)
  const [dealTheme, setDealTheme] = useState('')
  const [dealNote, setDealNote] = useState('')

  // Line-based games state
  const [linesText, setLinesText] = useState('')

  // Blitz state
  const [blitzQs, setBlitzQs] = useState<BlitzQuestion[]>([])
  const [blitzSec, setBlitzSec] = useState(20)
  const [blitzMax, setBlitzMax] = useState(1000)
  const [blitzReveal, setBlitzReveal] = useState(5)

  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [optimizingImages, setOptimizingImages] = useState(false)

  // Converts pack data object into formatted JSON string with optional compact Base64 tags
  function formatDataToJsonString(dataObj: any, compact: boolean): string {
    if (!compact) {
      return JSON.stringify(dataObj, null, 2)
    }
    const { stripped, imageMap } = extractAndStripImages(dataObj)
    setImageAssetsMap((prev) => {
      const merged = { ...prev, ...imageMap }
      imageAssetsMapRef.current = merged
      return merged
    })

    function humanizePlaceholders(val: any): any {
      if (typeof val === 'string' && val.startsWith('__IMG_ASSET_')) {
        const original = imageMap[val] || imageAssetsMapRef.current[val] || ''
        const sizeStr = getBase64Size(original)
        return `data:image/asset [Base64 fail: ${sizeStr} - ID: ${val}]`
      }
      if (Array.isArray(val)) return val.map(humanizePlaceholders)
      if (val && typeof val === 'object') {
        const res: Record<string, any> = {}
        for (const [k, v] of Object.entries(val)) {
          res[k] = humanizePlaceholders(v)
        }
        return res
      }
      return val
    }

    const humanized = humanizePlaceholders(stripped)
    return JSON.stringify(humanized, null, 2)
  }

  // Parses JSON string from editor, expanding any folded Base64 placeholders
  function parseDataFromJsonString(text: string): any {
    let raw = text.trim()
    if (raw.startsWith('```json')) raw = raw.replace(/^```json/, '').replace(/```$/, '').trim()
    if (raw.startsWith('```')) raw = raw.replace(/^```/, '').replace(/```$/, '').trim()

    const map = imageAssetsMapRef.current
    for (const [placeholder, base64] of Object.entries(map)) {
      // Look for ID in humanized tag or direct placeholder
      const tagPattern = new RegExp(`"data:image/asset \\[.*ID:\\s*${placeholder}\\]"`, 'g')
      raw = raw.replace(tagPattern, JSON.stringify(base64))
      const placeholderPattern = new RegExp(`"${placeholder}"`, 'g')
      raw = raw.replace(placeholderPattern, JSON.stringify(base64))
    }

    return JSON.parse(raw)
  }

  // Validate JSON on jsonText change
  useEffect(() => {
    if (!jsonText.trim()) {
      setJsonValidationMsg({ valid: true, message: '' })
      return
    }
    try {
      parseDataFromJsonString(jsonText)
      setJsonValidationMsg({ valid: true, message: 'JSON on korrektne' })
    } catch (e: any) {
      setJsonValidationMsg({ valid: false, message: e.message || 'Vigane JSON süntaks' })
    }
  }, [jsonText, imageAssetsMap])

  useEffect(() => {
    if (!id) return
    pb.collection('packs')
      .getOne<Pack>(id)
      .then((p) => {
        setPack(p)
        setName(p.name)
        setDescription(p.description || '')
        setJsonText(formatDataToJsonString(p.data, true))
        hydrateVisual(p.game_type, p.data)
      })
      .catch((e) => setError(formatPbError(e)))
  }, [id])

  function hydrateVisual(gameType: string, data: unknown) {
    if (gameType === 'kuldvillak') {
      const d = data as KuldvillakPackData
      setCategories(
        (d.categories || []).map((c) => {
          const catSplit = splitBilingualText(c.name, c.name_tr)
          return {
            name: catSplit.primary,
            name_tr: catSplit.secondary || '',
            questions: (c.questions || []).map((q) => {
              const qSplit = splitBilingualText(q.q, q.q_tr)
              const aSplit = splitBilingualText(q.a, q.a_tr)
              return {
                points: q.points,
                q: qSplit.primary,
                q_tr: qSplit.secondary || '',
                a: aSplit.primary,
                a_tr: aSplit.secondary || '',
                hostNote: q.hostNote || '',
                imageUrl: q.imageUrl,
              }
            }),
          }
        })
      )
      const fjQ = splitBilingualText(d.finalJeopardy?.q, d.finalJeopardy?.q_tr)
      const fjA = splitBilingualText(d.finalJeopardy?.a, d.finalJeopardy?.a_tr)
      setFinalQ(fjQ.primary)
      setFinalQ_tr(fjQ.secondary || '')
      setFinalA(fjA.primary)
      setFinalA_tr(fjA.secondary || '')
      setFinalNote(d.finalJeopardy?.hostNote || '')
      return
    }

    if (gameType === 'miljonar') {
      const d = data as any
      let list: MiljonarQuestion[] = []
      if (Array.isArray(d)) list = d
      else if (Array.isArray(d.questions)) list = d.questions
      else if (Array.isArray(d.data)) list = d.data

      if (!list || list.length === 0) {
        list = MILJONAR_KLASSIKA_QUESTIONS.filter((q) => !q.backup)
      }

      // Ensure 15 items with ladder info
      const fullList: MiljonarQuestion[] = list.slice(0, 15).map((q, idx) => {
        const step = MILJONAR_LADDER[idx] || { prize: 100, isMilestone: false }
        return {
          id: q.id || `m-${idx + 1}`,
          tier: idx + 1,
          prize: step.prize,
          q: q.q || '',
          ...(q.q_tr ? { q_tr: q.q_tr } : {}),
          choices: Array.isArray(q.choices) && q.choices.length === 4
            ? [q.choices[0] || '', q.choices[1] || '', q.choices[2] || '', q.choices[3] || '']
            : ['', '', '', ''],
          ...(Array.isArray(q.choices_tr) && q.choices_tr.length === 4
            ? { choices_tr: [q.choices_tr[0] || '', q.choices_tr[1] || '', q.choices_tr[2] || '', q.choices_tr[3] || ''] as [string, string, string, string] }
            : {}),
          correct: (typeof q.correct === 'number' && q.correct >= 0 && q.correct <= 3 ? q.correct : 0) as 0 | 1 | 2 | 3,
          hostNote: q.hostNote || '',
          ...(q.hostNote_tr ? { hostNote_tr: q.hostNote_tr } : {}),
          funFact: q.funFact || '',
          ...(q.funFact_tr ? { funFact_tr: q.funFact_tr } : {}),
          difficulty: q.difficulty || (idx < 5 ? 'easy' : idx < 10 ? 'medium' : 'hard'),
        }
      })
      while (fullList.length < 15) {
        const idx = fullList.length
        const def = MILJONAR_KLASSIKA_QUESTIONS[idx] || {
          id: `m-${idx + 1}`,
          tier: idx + 1,
          prize: MILJONAR_LADDER[idx]?.prize || 100,
          q: '',
          choices: ['', '', '', ''],
          correct: 0,
        }
        fullList.push({ ...def, tier: idx + 1 })
      }
      setMiljonarQs(fullList)
      setMiljonarBackups(Array.isArray(d?.backupQuestions) ? d.backupQuestions : [])
      return
    }

    if (gameType === 'roosidesoda') {
      const d = data as Record<string, any>
      const rds = Array.isArray(d?.rounds) ? d.rounds : []
      if (rds.length > 0) {
        setRoosideRounds(
          rds.map((r: any, rIdx: number) => ({
            title: r.title || `VOOR ${rIdx + 1}`,
            ...(r.title_tr ? { title_tr: r.title_tr } : {}),
            multiplier: Number(r.multiplier) || 1,
            question: r.question || '',
            ...(r.question_tr ? { question_tr: r.question_tr } : {}),
            answers: Array.isArray(r.answers)
              ? r.answers.map((ans: any) => ({
                  text: typeof ans === 'string' ? ans : ans.text || '',
                  ...(typeof ans === 'object' && ans.text_tr ? { text_tr: ans.text_tr } : {}),
                  points: typeof ans === 'object' ? Number(ans.points) || 10 : 10,
                }))
              : [30, 20, 15, 10, 8, 5].map((p) => ({ text: '', points: p })),
          }))
        )
      } else {
        setRoosideRounds([
          {
            title: 'VOOR 1',
            multiplier: 1,
            question: '',
            answers: [35, 25, 18, 12, 6, 4].map((p) => ({ text: '', points: p })),
          },
        ])
      }
      setRoosideFinal(Array.isArray(d?.finalRound) ? d.finalRound : [])
      return
    }

    if (gameType === 'kinnistu_deal') {
      const d = data as Record<string, any>
      setDealWinSets(Number(d.winSets) || 3)
      setDealStartHand(Number(d.startHand) || 5)
      setDealTheme(d.theme || '')
      setDealNote(d.note || '')
      return
    }

    if (gameType === 'blitz') {
      const d = data as any
      const rawList = Array.isArray(d) ? d : (d?.questions as BlitzQuestion[]) || []
      const hydratedQs: BlitzQuestion[] = rawList.map((q: any) => {
        const qSplit = splitBilingualText(q.q, q.q_tr)
        const choices = Array.isArray(q.choices) ? q.choices : ['', '', '', '']
        const choices_tr = Array.isArray(q.choices_tr) ? q.choices_tr : ['', '', '', '']
        const newChoices = [...choices] as [string, string, string, string]
        const newChoicesTr = [...choices_tr] as [string, string, string, string]

        newChoices.forEach((c, idx) => {
          if (!newChoicesTr[idx] && typeof c === 'string' && c.includes(' / ')) {
            const sp = splitBilingualText(c)
            newChoices[idx] = sp.primary
            newChoicesTr[idx] = sp.secondary || ''
          }
        })

        return {
          ...q,
          q: qSplit.primary,
          ...(qSplit.secondary ? { q_tr: qSplit.secondary } : q.q_tr ? { q_tr: q.q_tr } : {}),
          choices: newChoices,
          ...(newChoicesTr.some(Boolean) ? { choices_tr: newChoicesTr } : q.choices_tr ? { choices_tr: q.choices_tr } : {}),
          ...(Array.isArray(q.acceptedAnswers_tr) ? { acceptedAnswers_tr: q.acceptedAnswers_tr } : {}),
        }
      })
      setBlitzQs(hydratedQs)
      setBlitzSec(Number(d.secondsPerQuestion) || 20)
      setBlitzMax(Number(d.pointsMax) || 1000)
      setBlitzReveal(Number(d.revealSeconds) ?? 5)
      return
    }

    // line-based packs
    const d = data as Record<string, unknown>
    if (Array.isArray(d.words)) setLinesText((d.words as string[]).join('\n'))
    else if (Array.isArray(d.statements)) setLinesText((d.statements as string[]).join('\n'))
    else if (Array.isArray(d.truths) || Array.isArray(d.dares)) {
      const truths = (d.truths as string[]) || []
      const dares = (d.dares as string[]) || []
      setLinesText(`# TÕED\n${truths.join('\n')}\n\n# TEOD\n${dares.join('\n')}`)
    } else {
      setLinesText(JSON.stringify(data, null, 2))
    }
  }

  function buildDataFromVisual(): unknown {
    if (!pack) return {}
    if (pack.game_type === 'kuldvillak') {
      return {
        categories: categories.map((c) => ({
          name: c.name,
          ...(c.name_tr?.trim() ? { name_tr: c.name_tr.trim() } : {}),
          questions: c.questions.map((q) => ({
            points: q.points,
            q: q.q,
            a: q.a,
            ...(q.q_tr?.trim() ? { q_tr: q.q_tr.trim() } : {}),
            ...(q.a_tr?.trim() ? { a_tr: q.a_tr.trim() } : {}),
            ...(q.hostNote?.trim() ? { hostNote: q.hostNote.trim() } : {}),
            ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
          })),
        })),
        ...(finalQ.trim() || finalA.trim()
          ? {
              finalJeopardy: {
                q: finalQ,
                a: finalA,
                ...(finalQ_tr.trim() ? { q_tr: finalQ_tr.trim() } : {}),
                ...(finalA_tr.trim() ? { a_tr: finalA_tr.trim() } : {}),
                ...(finalNote.trim() ? { hostNote: finalNote.trim() } : {}),
              },
            }
          : {}),
      }
    }
    if (pack.game_type === 'miljonar') {
      return {
        name: name.trim() || 'Miljonär',
        questions: miljonarQs,
        backupQuestions: miljonarBackups,
      }
    }
    if (pack.game_type === 'roosidesoda') {
      return {
        rounds: roosideRounds.map((r) => ({
          title: r.title,
          ...(r.title_tr?.trim() ? { title_tr: r.title_tr.trim() } : {}),
          multiplier: r.multiplier,
          question: r.question,
          ...(r.question_tr?.trim() ? { question_tr: r.question_tr.trim() } : {}),
          answers: r.answers
            .filter((a) => a.text.trim() !== '')
            .map((a) => ({
              text: a.text,
              ...(a.text_tr?.trim() ? { text_tr: a.text_tr.trim() } : {}),
              points: a.points,
            })),
        })),
        ...(roosideFinal.length > 0 ? { finalRound: roosideFinal } : {}),
      }
    }
    if (pack.game_type === 'uno_flex') return { startHand: Number((pack.data as any)?.startHand) || 7 }
    if (pack.game_type === 'kinnistu_deal') {
      return {
        winSets: dealWinSets,
        startHand: dealStartHand,
        theme: dealTheme.trim() || undefined,
        note: dealNote.trim() || undefined,
      }
    }
    if (pack.game_type === 'sonaseletus') {
      return {
        words: linesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        roundSeconds: 60,
      }
    }
    if (pack.game_type === 'ma_ei_ole_kunagi') {
      return {
        statements: linesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      }
    }
    if (pack.game_type === 'viimane_pusti') {
      return {
        statements: linesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        startingLives: 3,
      }
    }
    if (pack.game_type === 'tode_voi_tegu') {
      const lines = linesText.split('\n')
      const truths: string[] = []
      const dares: string[] = []
      let modeState: 'truths' | 'dares' = 'truths'
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        if (trimmed.startsWith('# TÕED') || trimmed.toLowerCase() === 'tõed') {
          modeState = 'truths'
          continue
        }
        if (trimmed.startsWith('# TEOD') || trimmed.toLowerCase() === 'teod') {
          modeState = 'dares'
          continue
        }
        if (modeState === 'truths') truths.push(trimmed)
        else dares.push(trimmed)
      }
      return { truths, dares }
    }
    if (pack.game_type === 'blitz') {
      return {
        questions: blitzQs,
        secondsPerQuestion: blitzSec,
        pointsMax: blitzMax,
        revealSeconds: blitzReveal,
        shuffleOnStart: true,
      }
    }
    try {
      return parseDataFromJsonString(jsonText)
    } catch {
      return {}
    }
  }

  function formatJsonText() {
    try {
      const parsed = parseDataFromJsonString(jsonText)
      const formatted = formatDataToJsonString(parsed, compactBase64)
      setJsonText(formatted)
      setError('')
    } catch (e: any) {
      setError('JSON vormindamine ebaõnnestus: ' + (e?.message || 'Vigane süntaks'))
    }
  }

  function copyJson() {
    try {
      // When copying, user copies the clean or full JSON
      const parsed = parseDataFromJsonString(jsonText)
      const cleanJson = JSON.stringify(parsed, null, 2)
      navigator.clipboard.writeText(cleanJson).catch(() => {})
      setJsonCopied(true)
      setTimeout(() => setJsonCopied(false), 2000)
    } catch {
      navigator.clipboard.writeText(jsonText).catch(() => {})
      setJsonCopied(true)
      setTimeout(() => setJsonCopied(false), 2000)
    }
  }

  function toggleCompactMode(nextCompact: boolean) {
    setCompactBase64(nextCompact)
    try {
      const parsed = parseDataFromJsonString(jsonText)
      setJsonText(formatDataToJsonString(parsed, nextCompact))
    } catch {
      // keep current text if invalid
    }
  }

  function switchMode(next: Mode) {
    if (next === mode) return
    try {
      if (next === 'json') {
        const data = mode === 'visual' ? buildDataFromVisual() : parseDataFromJsonString(jsonText)
        setJsonText(formatDataToJsonString(data, compactBase64))
      } else {
        const data = parseDataFromJsonString(jsonText)
        if (pack) hydrateVisual(pack.game_type, data)
      }
      setMode(next)
      setError('')
    } catch (e: any) {
      setError(e?.message || 'JSON vigane. Paranda JSON enne visuaalvaatesse minekut.')
    }
  }

  async function save() {
    if (!pack || !user) return
    if (pack.owner !== user.id) {
      setError(t('editOnlyOwn'))
      return
    }
    setSaving(true)
    setError('')
    try {
      let data: unknown
      if (mode === 'json') {
        data = parseDataFromJsonString(jsonText)
      } else {
        data = buildDataFromVisual()
      }
      await pb.collection('packs').update(pack.id, {
        name: name.trim(),
        description: description.trim(),
        data,
      })
      navigate(`/play/${pack.game_type}`)
    } catch (e: any) {
      setError(formatPbError(e))
    } finally {
      setSaving(false)
    }
  }

  const [translateOpen, setTranslateOpen] = useState(false)

  function handleApplyTranslatedData(translatedData: any) {
    setJsonText(formatDataToJsonString(translatedData, compactBase64))
    if (pack) hydrateVisual(pack.game_type, translatedData)
  }

  function handleClearPackTranslations() {
    if (!pack) return
    if (pack.game_type === 'kuldvillak') {
      setCategories((prev) =>
        prev.map((c) => ({
          ...c,
          name_tr: '',
          questions: c.questions.map((q) => ({ ...q, q_tr: '', a_tr: '' })),
        }))
      )
      setFinalQ_tr('')
      setFinalA_tr('')
      return
    }
    if (pack.game_type === 'miljonar') {
      setMiljonarQs((prev) =>
        prev.map(({ q_tr, choices_tr, hostNote_tr, funFact_tr, ...rest }) => rest as MiljonarQuestion)
      )
      return
    }
    if (pack.game_type === 'roosidesoda') {
      setRoosideRounds((prev) =>
        prev.map((r) => ({
          ...r,
          title_tr: '',
          question_tr: '',
          answers: r.answers.map(({ text_tr, ...rest }) => rest),
        }))
      )
      setRoosideFinal((prev) =>
        prev.map((fq) => ({
          ...fq,
          question_tr: '',
          answers: fq.answers.map(({ text_tr, ...rest }) => rest),
        }))
      )
      return
    }
    if (pack.game_type === 'blitz') {
      setBlitzQs((prev) =>
        prev.map(({ q_tr, choices_tr, acceptedAnswers_tr, ...rest }) => rest as BlitzQuestion)
      )
      return
    }
    setLinesText((prev) => stripLineTranslations(prev))
  }

  if (!isLoggedIn) {
    return (
      <div className="text-center py-16">
        <p className="text-cream/75 mb-4">{t('importNeedLogin')}</p>
        <Link to="/login" className="btn-gold">
          {t('navLogin')}
        </Link>
      </div>
    )
  }

  if (error && !pack) {
    return <div className="max-w-lg mx-auto py-16 text-center text-accent-red text-sm px-4">{error}</div>
  }

  if (!pack) {
    return <div className="text-center py-16 text-stone text-sm">{t('loadingGame')}</div>
  }

  const isKuld = pack.game_type === 'kuldvillak'
  const isMiljonar = pack.game_type === 'miljonar'
  const isRoosid = pack.game_type === 'roosidesoda'
  const isDeal = pack.game_type === 'kinnistu_deal'
  const isLines =
    pack.game_type === 'sonaseletus' ||
    pack.game_type === 'ma_ei_ole_kunagi' ||
    pack.game_type === 'viimane_pusti' ||
    pack.game_type === 'tode_voi_tegu'

  // Count embedded Base64 images in pack
  const base64Count = Object.keys(imageAssetsMap).length

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <Link
        to={`/play/${pack.game_type}`}
        className="text-stone text-sm hover:text-gold inline-flex items-center gap-2 mb-6"
      >
        <ArrowLeft size={16} /> {t('packBack')}
      </Link>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <span className="text-xs font-semibold text-gold/80 uppercase tracking-wider block mb-1">
            {pack.game_type.replace('_', ' ')}
          </span>
          <h1 className="text-2xl font-display font-bold text-white">Toimeta mängupakki</h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Mode Switcher */}
          <div className="flex rounded-xl bg-[#1a1816]/80 p-1 border border-hairline">
            <button
              type="button"
              onClick={() => switchMode('visual')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                mode === 'visual'
                  ? 'bg-gold text-black shadow-sm'
                  : 'text-stone hover:text-cream'
              }`}
            >
              <LayoutTemplate size={14} />
              <span>Visuaalne</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('json')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                mode === 'json'
                  ? 'bg-gold text-black shadow-sm'
                  : 'text-stone hover:text-cream'
              }`}
            >
              <Code2 size={14} />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 mb-6 bg-accent-red/10 border border-accent-red/30 rounded-xl text-accent-red text-sm flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-xs underline hover:text-cream ml-2">
            Sulge
          </button>
        </div>
      )}

      {/* Unified collapsible AI Translate Panel (Blitz visual mode renders its own inside BlitzPackEditor) */}
      {(isKuld || isMiljonar || isRoosid || isLines || (pack.game_type === 'blitz' && mode === 'json')) && (
        <div className="mb-6">
          <AiTranslatePanel
            open={translateOpen}
            onToggleOpen={setTranslateOpen}
            gameType={pack.game_type}
            hasTranslations={
              isKuld
                ? categories.some(
                    (c) => Boolean(c.name_tr?.trim()) || c.questions.some((q) => Boolean(q.q_tr?.trim() || q.a_tr?.trim()))
                  ) || Boolean(finalQ_tr.trim() || finalA_tr.trim())
                : isMiljonar
                ? miljonarQs.some((q) => Boolean(q.q_tr?.trim()) || Boolean(q.choices_tr?.some((c) => Boolean(c?.trim()))))
                : isRoosid
                ? roosideRounds.some(
                    (r) =>
                      Boolean(r.title_tr?.trim()) ||
                      Boolean(r.question_tr?.trim()) ||
                      r.answers.some((a) => Boolean(a.text_tr?.trim()))
                  )
                : pack.game_type === 'blitz'
                ? blitzQs.some(
                    (q) =>
                      Boolean(q.q_tr?.trim()) ||
                      Boolean(q.choices_tr?.some((c) => Boolean(c?.trim()))) ||
                      Boolean(q.acceptedAnswers_tr?.length)
                  )
                : hasLineTranslations(linesText)
            }
            itemCountLabel={
              isKuld
                ? `${categories.reduce((acc, c) => acc + c.questions.length, 0)} küsimust`
                : isMiljonar
                ? `${miljonarQs.length} küsimust`
                : isRoosid
                ? `${roosideRounds.length} vooru`
                : pack.game_type === 'blitz'
                ? `${blitzQs.length} küsimust`
                : `${linesText.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length} kirjet`
            }
            helperText={
              isLines
                ? 'Vali sihtkeel. Tõlge lisatakse kujul "Originaal / Tõlge" igale reale.'
                : 'Vali sihtkeel ja tõlgi komplekt. Tõlkeväljad ilmuvad siia alla ainult siis, kui tõlge on avatud.'
            }
            onGetData={() => (mode === 'json' ? parseDataFromJsonString(jsonText) : buildDataFromVisual())}
            onApplyTranslated={(td) => handleApplyTranslatedData(td)}
            onClearTranslations={handleClearPackTranslations}
          />
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
        className="space-y-6"
      >
        <div className="space-y-2">
          <label className="text-xs font-semibold text-gold/80 block">Paki pealkiri</label>
          <input
            className="input-field text-base font-medium"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Paki nimi"
          />
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold text-stone block">Paki lühikirjeldus (valikuline)</label>
          <input
            className="input-field text-sm"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Lühikirjeldus teemast või raskusastmest..."
          />
        </div>

        {/* JSON MODE VIEW */}
        {mode === 'json' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-[#1a1816]/80 rounded-xl border border-hairline">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-stone font-medium">{t('editJsonHint')}</span>
                {jsonValidationMsg.valid ? (
                  <span className="text-[11px] text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                    <CheckCircle2 size={12} /> Kehtiv JSON
                  </span>
                ) : (
                  <span className="text-[11px] text-accent-red flex items-center gap-1 bg-accent-red/10 px-2 py-0.5 rounded-md border border-accent-red/20">
                    <AlertCircle size={12} /> Vigane JSON
                  </span>
                )}
                {base64Count > 0 && (
                  <span className="text-[11px] text-gold flex items-center gap-1 bg-gold/10 px-2 py-0.5 rounded-md border border-gold/25">
                    <ImageIcon size={12} /> {base64Count} Base64 pilt{base64Count > 1 ? 'i' : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Compact Base64 toggle */}
                <label className="text-[11px] text-cream/75 hover:text-cream flex items-center gap-1.5 cursor-pointer px-2 py-1 bg-white/5 rounded-lg border border-hairline">
                  <input
                    type="checkbox"
                    checked={compactBase64}
                    onChange={(e) => toggleCompactMode(e.target.checked)}
                    className="rounded border-white/30 text-gold focus:ring-0"
                  />
                  <span>Lühenda Base64</span>
                </label>

                <button
                  type="button"
                  onClick={formatJsonText}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 hover:border-gold"
                  title="Vorminda ja korrasta JSON taanded"
                >
                  <Wand2 size={12} />
                  <span>Vorminda</span>
                </button>
                <button
                  type="button"
                  onClick={copyJson}
                  className="btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1"
                  title="Kopeeri JSON lõikelauale"
                >
                  {jsonCopied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                  <span>{jsonCopied ? 'Kopeeritud!' : 'Kopeeri'}</span>
                </button>
              </div>
            </div>

            <textarea
              className="input-field font-mono text-xs min-h-[380px] leading-relaxed p-3.5 bg-[#050b18] border-gold/30 text-emerald-200 focus:text-white"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              spellCheck={false}
            />

            {!jsonValidationMsg.valid && (
              <p className="text-accent-red text-xs p-2 rounded bg-accent-red/10 border border-accent-red/30">
                {jsonValidationMsg.message}
              </p>
            )}
          </div>
        )}

        {/* VISUAL MODE: KULDVILLAK */}
        {mode === 'visual' && isKuld && (
          <div className="space-y-4">
            {categories.map((cat, cIdx) => (
              <div key={cIdx} className="card-panel p-4 border-gold/30">
                <div className={`grid grid-cols-1 gap-2 mb-4 ${translateOpen ? 'sm:grid-cols-2' : ''}`}>
                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <label className="text-[11px] text-gold/80 block mb-1 font-semibold">Kategooria nimi</label>
                      <input
                        className="input-field font-display text-gold"
                        placeholder="nt. Geograafia"
                        value={cat.name}
                        onChange={(e) => {
                          const next = [...categories]
                          next[cIdx] = { ...next[cIdx], name: e.target.value }
                          setCategories(next)
                        }}
                      />
                    </div>
                    {!translateOpen && categories.length > 1 && (
                      <button
                        type="button"
                        className="text-accent-red hover:text-red-400 p-2.5 rounded-xl border border-accent-red/30 hover:bg-accent-red/10 transition shrink-0"
                        title="Kustuta kategooria"
                        onClick={() => setCategories(categories.filter((_, i) => i !== cIdx))}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                  {translateOpen && (
                    <div className="flex gap-2 items-end">
                      <div className="flex-1">
                        <label className="text-[11px] text-gold/85 block mb-1 flex items-center gap-1 font-semibold">
                          <Globe size={12} className="text-gold" /> Kategooria tõlge
                        </label>
                        <input
                          className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold"
                          placeholder="nt. Geography"
                          value={cat.name_tr || ''}
                          onChange={(e) => {
                            const next = [...categories]
                            next[cIdx] = { ...next[cIdx], name_tr: e.target.value }
                            setCategories(next)
                          }}
                        />
                      </div>
                      {categories.length > 1 && (
                        <button
                          type="button"
                          className="text-accent-red hover:text-red-400 p-2.5 rounded-xl border border-accent-red/30 hover:bg-accent-red/10 transition shrink-0"
                          title="Kustuta kategooria"
                          onClick={() => setCategories(categories.filter((_, i) => i !== cIdx))}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {cat.questions.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className="p-3 bg-black/30 rounded-xl border border-white/5 space-y-2 hover:border-hairline transition"
                    >
                      {/* 1. Põhikeele lahtrid */}
                      <div className="grid grid-cols-[54px_1fr_1fr] gap-2 items-center">
                        <div className="font-mono text-gold font-bold text-xs text-center">
                          {q.points}
                        </div>
                        <input
                          className="input-field text-sm"
                          placeholder="Küsimus"
                          value={q.q}
                          onChange={(e) => {
                            const next = [...categories]
                            next[cIdx].questions[qIdx] = { ...q, q: e.target.value }
                            setCategories(next)
                          }}
                        />
                        <input
                          className="input-field text-sm"
                          placeholder="Vastus"
                          value={q.a}
                          onChange={(e) => {
                            const next = [...categories]
                            next[cIdx].questions[qIdx] = { ...q, a: e.target.value }
                            setCategories(next)
                          }}
                        />
                      </div>

                      {/* 2. Tõlgitud lahtrid */}
                      {translateOpen && (
                        <div className="grid grid-cols-[54px_1fr_1fr] gap-2 items-center">
                          <div className="text-[10px] text-gold/85 font-bold uppercase tracking-wider text-center flex items-center justify-center gap-0.5">
                            <Globe size={11} /> TR
                          </div>
                          <input
                            className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold"
                            placeholder="Tõlgitud küsimus"
                            value={q.q_tr || ''}
                            onChange={(e) => {
                              const next = [...categories]
                              next[cIdx].questions[qIdx] = { ...q, q_tr: e.target.value }
                              setCategories(next)
                            }}
                          />
                          <input
                            className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold"
                            placeholder="Tõlgitud vastus"
                            value={q.a_tr || ''}
                            onChange={(e) => {
                              const next = [...categories]
                              next[cIdx].questions[qIdx] = { ...q, a_tr: e.target.value }
                              setCategories(next)
                            }}
                          />
                        </div>
                      )}

                      {/* 3. Märkus ja pildivalija */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <input
                          className="input-field text-xs text-amber-100/90"
                          placeholder="Hosti märkus (ainult mängujuhile)"
                          value={q.hostNote || ''}
                          onChange={(e) => {
                            const next = [...categories]
                            next[cIdx].questions[qIdx] = { ...q, hostNote: e.target.value }
                            setCategories(next)
                          }}
                        />
                        <ImagePickerField
                          value={q.imageUrl}
                          onChange={(url) => {
                            const next = [...categories]
                            next[cIdx].questions[qIdx] = { ...q, imageUrl: url }
                            setCategories(next)
                          }}
                          placeholder="Pildi URL või laadi fail..."
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <button
              type="button"
              className="btn-outline text-sm flex items-center gap-2"
              onClick={() =>
                setCategories([
                  ...categories,
                  {
                    name: `Kategooria ${categories.length + 1}`,
                    questions: [100, 200, 300, 400, 500].map((points) => ({
                      points,
                      q: '',
                      a: '',
                      hostNote: '',
                    })),
                  },
                ])
              }
            >
              <Plus size={16} /> {t('addCategory')}
            </button>
            <div className="card-panel p-4 space-y-3 border-gold/40">
              <div className="font-display text-gold text-sm font-bold flex items-center gap-2">
                🏆 Final Jeopardy
              </div>
              <div className={`grid grid-cols-1 gap-2 ${translateOpen ? 'sm:grid-cols-2' : ''}`}>
                <div>
                  <label className="text-[11px] text-gold/70 block mb-1">Finaali küsimus</label>
                  <input className="input-field text-sm" placeholder="Küsimus" value={finalQ} onChange={(e) => setFinalQ(e.target.value)} />
                </div>
                {translateOpen && (
                  <div>
                    <label className="text-[11px] text-gold/85 block mb-1 flex items-center gap-1">
                      <Globe size={11} className="text-gold" /> Finaali küsimuse tõlge
                    </label>
                    <input className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold" placeholder="Tõlgitud küsimus" value={finalQ_tr} onChange={(e) => setFinalQ_tr(e.target.value)} />
                  </div>
                )}
              </div>
              <div className={`grid grid-cols-1 gap-2 ${translateOpen ? 'sm:grid-cols-2' : ''}`}>
                <div>
                  <label className="text-[11px] text-gold/70 block mb-1">Finaali vastus</label>
                  <input className="input-field text-sm" placeholder="Vastus" value={finalA} onChange={(e) => setFinalA(e.target.value)} />
                </div>
                {translateOpen && (
                  <div>
                    <label className="text-[11px] text-gold/85 block mb-1 flex items-center gap-1">
                      <Globe size={11} className="text-gold" /> Finaali vastuse tõlge
                    </label>
                    <input className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold" placeholder="Tõlgitud vastus" value={finalA_tr} onChange={(e) => setFinalA_tr(e.target.value)} />
                  </div>
                )}
              </div>
              <div>
                <label className="text-[11px] text-amber-200/70 block mb-1">Hosti märkus</label>
                <input className="input-field text-xs" placeholder="Hosti märkus" value={finalNote} onChange={(e) => setFinalNote(e.target.value)} />
              </div>
            </div>
          </div>
        )}

        {/* VISUAL MODE: MILJONÄR */}
        {mode === 'visual' && isMiljonar && (
          <div className="space-y-4">
            <div className="p-3.5 bg-[#1a1816]/80 rounded-2xl border border-gold/30 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-display font-bold text-gold flex items-center gap-2">
                  <Sparkles size={16} /> 15 astet miljonini (100 € → 1 000 000 €)
                </h3>
                <p className="text-stone text-xs">
                  Vali igal astmel õige vastuse täht (A, B, C või D).
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {miljonarQs.map((q, idx) => {
                const step = MILJONAR_LADDER[idx] || { prize: 100, isMilestone: false }
                const letters = ['A', 'B', 'C', 'D'] as const
                return (
                  <div
                    key={idx}
                    className={`card-panel p-4 space-y-3 border ${
                      step.isMilestone ? 'border-amber-500/50 bg-amber-950/20' : 'border-hairline'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-full text-xs font-black flex items-center justify-center ${
                            step.isMilestone
                              ? 'bg-amber-400 text-black shadow-lg shadow-amber-400/20'
                              : 'bg-white/10 text-white'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-mono text-sm font-bold text-amber-400">
                          {formatPrize(step.prize)}
                        </span>
                        {step.isMilestone && (
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            Turvasumma
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-stone/75">Aste {idx + 1}/15</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-cream/75 block mb-1">Küsimus</label>
                      <input
                        type="text"
                        placeholder={`Aste ${idx + 1} küsimus...`}
                        className="input-field text-sm font-medium"
                        value={q.q}
                        onChange={(e) => {
                          const next = [...miljonarQs]
                          next[idx] = { ...q, q: e.target.value }
                          setMiljonarQs(next)
                        }}
                      />
                      {translateOpen && (
                        <input
                          type="text"
                          placeholder={`Aste ${idx + 1} küsimuse tõlge…`}
                          className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold"
                          value={q.q_tr || ''}
                          onChange={(e) => {
                            const next = [...miljonarQs]
                            next[idx] = { ...q, q_tr: e.target.value }
                            setMiljonarQs(next)
                          }}
                        />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-cream/75 block">Vastusevariandid & Õige valik</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.choices.map((choice, cIdx) => {
                          const isCorrect = q.correct === cIdx
                          return (
                            <div key={cIdx} className="space-y-1">
                              <div
                                onClick={() => {
                                  const next = [...miljonarQs]
                                  next[idx] = { ...q, correct: cIdx as 0 | 1 | 2 | 3 }
                                  setMiljonarQs(next)
                                }}
                                className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition ${
                                  isCorrect
                                    ? 'bg-emerald-950/60 border-emerald-500/80 shadow-md shadow-emerald-500/10'
                                    : 'bg-bg/65 border-hairline hover:border-white/30'
                                }`}
                              >
                                <span
                                  className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                                    isCorrect ? 'bg-emerald-500 text-black' : 'bg-slate-800 text-amber-400'
                                  }`}
                                >
                                  {letters[cIdx]}
                                </span>
                                <input
                                  type="text"
                                  placeholder={`Valik ${letters[cIdx]}`}
                                  className="input-field text-xs flex-1 !bg-transparent !border-0 focus:!ring-0 p-0"
                                  value={choice}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    const next = [...miljonarQs]
                                    const nextChoices = [...q.choices] as [string, string, string, string]
                                    nextChoices[cIdx] = e.target.value
                                    next[idx] = { ...q, choices: nextChoices }
                                    setMiljonarQs(next)
                                  }}
                                />
                                {isCorrect && (
                                  <span className="text-[10px] font-bold text-emerald-300 px-1.5 py-0.5 rounded bg-emerald-500/20 shrink-0">
                                    ÕIGE ✓
                                  </span>
                                )}
                              </div>
                              {translateOpen && (
                                <input
                                  type="text"
                                  placeholder={`Valiku ${letters[cIdx]} tõlge…`}
                                  className="input-field text-[11px] py-1 text-cream/85 bg-bg/65 border-dashed border-gold/30 focus:border-solid focus:border-gold"
                                  value={q.choices_tr?.[cIdx] || ''}
                                  onChange={(e) => {
                                    const next = [...miljonarQs]
                                    const nextTr = [...(q.choices_tr || ['', '', '', ''])] as [string, string, string, string]
                                    nextTr[cIdx] = e.target.value
                                    next[idx] = { ...q, choices_tr: nextTr }
                                    setMiljonarQs(next)
                                  }}
                                />
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="text-[11px] text-amber-200/70 block mb-1">Hosti lisamärkus</label>
                        <input
                          type="text"
                          placeholder="Märkus mängujuhile..."
                          className="input-field text-xs text-amber-100/90"
                          value={q.hostNote || ''}
                          onChange={(e) => {
                            const next = [...miljonarQs]
                            next[idx] = { ...q, hostNote: e.target.value }
                            setMiljonarQs(next)
                          }}
                        />
                        {translateOpen && (
                          <input
                            type="text"
                            placeholder="Hosti märkuse tõlge…"
                            className="input-field text-[11px] mt-1 text-cream/85 bg-bg/65 border-dashed border-gold/30 focus:border-solid focus:border-gold"
                            value={q.hostNote_tr || ''}
                            onChange={(e) => {
                              const next = [...miljonarQs]
                              next[idx] = { ...q, hostNote_tr: e.target.value }
                              setMiljonarQs(next)
                            }}
                          />
                        )}
                      </div>
                      <div>
                        <label className="text-[11px] text-gold/80 block mb-1">Põnev fakt (peale vastust)</label>
                        <input
                          type="text"
                          placeholder="nt. See ehitati 1889. aastal..."
                          className="input-field text-xs text-cream/90"
                          value={q.funFact || ''}
                          onChange={(e) => {
                            const next = [...miljonarQs]
                            next[idx] = { ...q, funFact: e.target.value }
                            setMiljonarQs(next)
                          }}
                        />
                        {translateOpen && (
                          <input
                            type="text"
                            placeholder="Põneva fakti tõlge…"
                            className="input-field text-[11px] mt-1 text-cream/85 bg-bg/65 border-dashed border-gold/30 focus:border-solid focus:border-gold"
                            value={q.funFact_tr || ''}
                            onChange={(e) => {
                              const next = [...miljonarQs]
                              next[idx] = { ...q, funFact_tr: e.target.value }
                              setMiljonarQs(next)
                            }}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* VISUAL MODE: ROOSIDE SÕDA */}
        {mode === 'visual' && isRoosid && (
          <div className="space-y-4">
            <div className="p-3.5 bg-[#1a1816]/80 rounded-2xl border border-gold/30 flex items-center justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <div>
                  <h3 className="text-sm font-display font-bold text-gold flex items-center gap-2">
                    Rooside Sõda voorud (100 eestlast vastasid)
                  </h3>
                  <p className="text-stone text-xs">
                    Sisesta küsimus, vali punktide kordaja (1× / 2× / 3×) ja populaarsuse järjekorras vastused.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 bg-bg p-1 rounded-lg border border-hairline shrink-0">
                  {[1, 2, 3].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setRoosideRounds((prev) => prev.map((item) => ({ ...item, multiplier: m })))
                      }
                      className="px-2.5 py-1 rounded-md text-xs font-mono font-bold text-cream/75 hover:bg-gold hover:text-bg transition-colors whitespace-nowrap"
                      title={`Sea kõigi voorude kordajaks ${m}×`}
                    >
                      Kõik {m}×
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {roosideRounds.map((round, rIdx) => (
                <div key={rIdx} className="card-panel p-4 border-gold/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                      <input
                        type="text"
                        className="input-field font-display font-bold text-gold text-sm !py-1.5 !px-3 flex-1 min-w-[140px]"
                        value={round.title}
                        onChange={(e) => {
                          const next = [...roosideRounds]
                          next[rIdx] = { ...round, title: e.target.value }
                          setRoosideRounds(next)
                        }}
                        aria-label={`Vooru ${rIdx + 1} pealkiri`}
                      />
                      <div
                        className="inline-flex items-center gap-1 bg-bg p-1 rounded-lg border border-hairline shrink-0"
                        role="group"
                        aria-label={`Vooru ${rIdx + 1} punktide kordaja`}
                      >
                        {[1, 2, 3].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              const next = [...roosideRounds]
                              next[rIdx] = { ...round, multiplier: m }
                              setRoosideRounds(next)
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold transition-colors ${
                              (round.multiplier || 1) === m
                                ? 'bg-gold text-bg'
                                : 'text-stone hover:text-cream'
                            }`}
                          >
                            {m}×
                          </button>
                        ))}
                      </div>
                    </div>
                    {roosideRounds.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRoosideRounds(roosideRounds.filter((_, i) => i !== rIdx))}
                        className="text-accent-red hover:text-red-400 p-1.5 rounded-lg border border-accent-red/20 shrink-0"
                        title="Kustuta voor"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {translateOpen && (
                    <input
                      type="text"
                      placeholder="Vooru pealkirja tõlge…"
                      className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold"
                      value={round.title_tr || ''}
                      onChange={(e) => {
                        const next = [...roosideRounds]
                        next[rIdx] = { ...round, title_tr: e.target.value }
                        setRoosideRounds(next)
                      }}
                    />
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs text-cream/75 block">Vooru küsimus</label>
                    <input
                      type="text"
                      placeholder="nt. Nimeta midagi, mida inimesed vannitoas teevad..."
                      className="input-field text-sm font-medium"
                      value={round.question}
                      onChange={(e) => {
                        const next = [...roosideRounds]
                        next[rIdx] = { ...round, question: e.target.value }
                        setRoosideRounds(next)
                      }}
                    />
                    {translateOpen && (
                      <input
                        type="text"
                        placeholder="Vooru küsimuse tõlge…"
                        className="input-field text-xs text-cream/90 bg-bg/70 border-dashed border-gold/35 focus:border-solid focus:border-gold"
                        value={round.question_tr || ''}
                        onChange={(e) => {
                          const next = [...roosideRounds]
                          next[rIdx] = { ...round, question_tr: e.target.value }
                          setRoosideRounds(next)
                        }}
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-cream/75 block">
                      Vastused & Punktid (kuni 6 vastust)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {round.answers.map((ans, aIdx) => (
                        <div key={aIdx} className="space-y-1">
                          <div className="flex items-center gap-2 p-1.5 bg-black/30 rounded-xl border border-hairline">
                            <span className="w-5 h-5 rounded-md bg-white/10 text-gold text-xs font-bold flex items-center justify-center shrink-0">
                              {aIdx + 1}
                            </span>
                            <input
                              type="text"
                              placeholder={`Vastus ${aIdx + 1}`}
                              className="input-field text-xs flex-1 !bg-transparent !border-0 focus:!ring-0 p-0"
                              value={ans.text}
                              onChange={(e) => {
                                const next = [...roosideRounds]
                                const nextAns = [...round.answers]
                                nextAns[aIdx] = { ...ans, text: e.target.value }
                                next[rIdx] = { ...round, answers: nextAns }
                                setRoosideRounds(next)
                              }}
                            />
                            <input
                              type="number"
                              placeholder="Pkt"
                              className="input-field text-xs w-14 text-center font-mono text-gold !py-1 !px-1"
                              value={ans.points || ''}
                              onChange={(e) => {
                                const next = [...roosideRounds]
                                const nextAns = [...round.answers]
                                nextAns[aIdx] = { ...ans, points: Number(e.target.value) || 0 }
                                next[rIdx] = { ...round, answers: nextAns }
                                setRoosideRounds(next)
                              }}
                            />
                          </div>
                          {translateOpen && (
                            <input
                              type="text"
                              placeholder={`Vastuse ${aIdx + 1} tõlge…`}
                              className="input-field text-[11px] py-1 text-cream/85 bg-bg/65 border-dashed border-gold/30 focus:border-solid focus:border-gold"
                              value={ans.text_tr || ''}
                              onChange={(e) => {
                                const next = [...roosideRounds]
                                const nextAns = [...round.answers]
                                nextAns[aIdx] = { ...ans, text_tr: e.target.value }
                                next[rIdx] = { ...round, answers: nextAns }
                                setRoosideRounds(next)
                              }}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setRoosideRounds([
                  ...roosideRounds,
                  {
                    title: `VOOR ${roosideRounds.length + 1}`,
                    multiplier: 1,
                    question: '',
                    answers: [35, 25, 18, 12, 6, 4].map((p) => ({ text: '', points: p })),
                  },
                ])
              }
              className="btn-outline text-xs flex items-center gap-2"
            >
              <Plus size={14} /> Lisa voor
            </button>
          </div>
        )}

        {/* VISUAL MODE: KINNISTU DEAL */}
        {mode === 'visual' && isDeal && (
          <div className="card-panel p-5 border-gold/30 space-y-4">
            <h3 className="font-display text-gold text-base font-bold">Kinnistu Deal Seaded</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-cream/75 block">Võiduks vajalikke täiskomplekte</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="input-field text-sm font-mono text-gold"
                  value={dealWinSets}
                  onChange={(e) => setDealWinSets(Number(e.target.value) || 3)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-cream/75 block">Algkäe kaartide arv</label>
                <input
                  type="number"
                  min={3}
                  max={8}
                  className="input-field text-sm font-mono text-gold"
                  value={dealStartHand}
                  onChange={(e) => setDealStartHand(Number(e.target.value) || 5)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-cream/75 block">Teemaline kohandus / Stiil (valikuline)</label>
              <input
                type="text"
                placeholder="nt. Eesti kinnisvara, Kosmose kolooniad, Tallinna vanalinn..."
                className="input-field text-sm"
                value={dealTheme}
                onChange={(e) => setDealTheme(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-cream/75 block">Hosti juhised / Märkused</label>
              <textarea
                placeholder="Erijuhised mängujuhendiks või reeglite selgituseks..."
                className="input-field text-xs min-h-[80px]"
                value={dealNote}
                onChange={(e) => setDealNote(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* VISUAL MODE: BLITZ */}
        {mode === 'visual' && pack.game_type === 'blitz' && (
          <BlitzPackEditor
            questions={blitzQs}
            secondsPerQuestion={blitzSec}
            pointsMax={blitzMax}
            revealSeconds={blitzReveal}
            onChange={(next) => {
              setBlitzQs(next.questions)
              setBlitzSec(next.secondsPerQuestion)
              setBlitzMax(next.pointsMax)
              setBlitzReveal(next.revealSeconds)
            }}
          />
        )}

        {/* VISUAL MODE: LINE-BASED GAMES */}
        {mode === 'visual' && isLines && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-cream/75">
                Sisu read (iga kirje eraldi real)
              </label>
              <span className="text-xs text-stone/75">
                {linesText.split('\n').filter((l) => l.trim() && !l.startsWith('#')).length} kirjet
              </span>
            </div>
            <textarea
              className="input-field font-mono text-sm min-h-[300px] leading-relaxed p-3.5 bg-black/40"
              value={linesText}
              onChange={(e) => setLinesText(e.target.value)}
              placeholder="Kirjuta või kleebi iga sõna/lause eraldi reale..."
            />
          </div>
        )}

        {/* SAVE BUTTON */}
        <div className="flex items-center justify-between pt-6 border-t border-hairline">
          <Link
            to={`/play/${pack.game_type}`}
            className="btn-outline text-xs !py-2.5 !px-5"
          >
            Loobu
          </Link>
          <button
            type="submit"
            disabled={saving || (mode === 'json' && !jsonValidationMsg.valid)}
            className="btn-gold flex items-center gap-2 font-bold px-8 shadow-lg shadow-gold/20"
          >
            <Save size={16} />
            <span>{saving ? 'Salvestan...' : 'Salvesta muudatused'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
