import { GoogleGenAI } from '@google/genai'
import { getGlobalApiKey, getGlobalModel } from '../../../aiSettings.ts'

export type AiTranslateRequest = {
  packData: any
  gameType: string
  targetLanguage: string
  apiKey?: string
}

function extractAndStripImages(obj: any): { stripped: any; imageMap: Record<string, string> } {
  const imageMap: Record<string, string> = {}
  let counter = 0

  function cloneAndStrip(val: any): any {
    if (val === null || val === undefined) return val
    if (typeof val === 'string') {
      if (val.startsWith('data:image/')) {
        const placeholder = `__IMG_PRESERVE_${counter++}__`
        imageMap[placeholder] = val
        return placeholder
      }
      return val
    }
    if (Array.isArray(val)) {
      return val.map(cloneAndStrip)
    }
    if (typeof val === 'object') {
      const res: Record<string, any> = {}
      for (const [k, v] of Object.entries(val)) {
        res[k] = cloneAndStrip(v)
      }
      return res
    }
    return val
  }

  const stripped = cloneAndStrip(obj)
  return { stripped, imageMap }
}

function restoreImages(obj: any, imageMap: Record<string, string>): any {
  function cloneAndRestore(val: any): any {
    if (val === null || val === undefined) return val
    if (typeof val === 'string') {
      if (val in imageMap) {
        return imageMap[val]
      }
      for (const [placeholder, originalBase64] of Object.entries(imageMap)) {
        if (val.includes(placeholder)) {
          return val.replace(placeholder, originalBase64)
        }
      }
      return val
    }
    if (Array.isArray(val)) {
      return val.map(cloneAndRestore)
    }
    if (typeof val === 'object') {
      const res: Record<string, any> = {}
      for (const [k, v] of Object.entries(val)) {
        res[k] = cloneAndRestore(v)
      }
      return res
    }
    return val
  }

  return cloneAndRestore(obj)
}

function extractJsonFromText(raw: string): any {
  const trimmed = (raw || '').trim()
  if (!trimmed) {
    throw new Error('AI ei tagastanud tõlget. Proovi uuesti või vali Admin → Gemini AI seadetest teine mudel.')
  }

  let cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  try {
    return JSON.parse(cleaned)
  } catch {
    // Fallback: extract the outermost JSON object or array if the model added wrapper prose
    const firstObj = cleaned.indexOf('{')
    const lastObj = cleaned.lastIndexOf('}')
    const firstArr = cleaned.indexOf('[')
    const lastArr = cleaned.lastIndexOf(']')

    const candidates: string[] = []
    if (firstObj !== -1 && lastObj > firstObj) {
      candidates.push(cleaned.slice(firstObj, lastObj + 1))
    }
    if (firstArr !== -1 && lastArr > firstArr) {
      candidates.push(cleaned.slice(firstArr, lastArr + 1))
    }

    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate)
      } catch {
        // try next candidate
      }
    }
    throw new Error('AI tagastas vigase JSON-vastuse. Proovi uuesti.')
  }
}

export async function translatePackWithGemini(reqData: AiTranslateRequest) {
  const targetLanguage = String(reqData.targetLanguage || '').trim()
  if (!targetLanguage) {
    throw new Error('Vali enne tõlkimist sihtkeel.')
  }
  if (!reqData.packData || (typeof reqData.packData !== 'object' && !Array.isArray(reqData.packData))) {
    throw new Error('Tõlgitavad mänguandmed puuduvad.')
  }

  const apiKey = reqData.apiKey || getGlobalApiKey()
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY puudub. Lisa võti lehelt Admin → Gemini AI seaded.')
  }
  const ai = new GoogleGenAI({ apiKey })

  // Strip massive base64 images before sending to AI to avoid huge token costs and response truncation
  const { stripped: sanitizedPackData, imageMap } = extractAndStripImages(reqData.packData)

  const prompt = `Translate the user-facing text fields in the provided JSON game pack data (gameType: "${reqData.gameType || 'auto'}") to the target language: ${targetLanguage}.
Original language is likely Estonian.

Rules:
1. For Kuldvillak pack data:
   - For each category, keep 'name' as original, and add 'name_tr' with the ${targetLanguage} translation.
   - For each question in questions array:
     - keep 'q' as original, and add 'q_tr' with the ${targetLanguage} translated question.
     - keep 'a' as original, and add 'a_tr' with the ${targetLanguage} translated answer.
     - preserve 'points', 'hostNote', 'isDailyDouble', and 'imageUrl' placeholders verbatim.
   - For 'finalJeopardy' (if present):
     - keep 'q' and 'a', add 'q_tr' and 'a_tr'.
2. For Blitz pack data (whether wrapped in an object with 'questions' or directly an array of questions):
   - For each question:
     - keep 'q' as original, and add 'q_tr' with the ${targetLanguage} translated question.
     - keep 'choices' as original array of 4 choices, and add 'choices_tr' (array of 4 translated strings in the exact same order).
     - for 'true_false' questions, populate choices_tr with translated True / False in ${targetLanguage} (e.g. English: ["True", "False", "", ""], Russian: ["Истина", "Ложь", "", ""], Finnish: ["Totta", "Tarua", "", ""], German: ["Wahr", "Falsch", "", ""], Spanish: ["Verdadero", "Falso", "", ""], French: ["Vrai", "Faux", "", ""]).
     - if 'acceptedAnswers' is present, keep it and add 'acceptedAnswers_tr' with the translated acceptable text answers.
     - preserve 'id', 'correct', 'type', 'multiCorrect', 'pointsMultiplier', 'timeLimit', 'difficulty', 'imageUrl', 'hostNote', 'sliderMin', 'sliderMax', 'sliderTarget', 'sliderUnit', etc. exactly as in original.
3. For Miljonär pack data ('questions' and optional 'backupQuestions'):
   - For each question:
     - keep 'q' as original, and add 'q_tr' with the ${targetLanguage} translated question.
     - keep 'choices' as original array of 4 choices, and add 'choices_tr' (array of 4 translated strings in the exact same order).
     - if 'hostNote' is non-empty, keep it and add 'hostNote_tr' with its translation.
     - if 'funFact' is non-empty, keep it and add 'funFact_tr' with its translation.
     - preserve 'id', 'tier', 'prize', 'correct', 'difficulty', 'backup' exactly as in original.
4. For Rooside Sõda pack data ('rounds' and optional 'finalRound'):
   - For each round in 'rounds':
     - keep 'title' and add 'title_tr' with the ${targetLanguage} translation.
     - keep 'question' and add 'question_tr' with the ${targetLanguage} translation.
     - for each item in 'answers', keep 'text' and 'points', and add 'text_tr' with the ${targetLanguage} translation.
     - preserve 'multiplier'.
   - For each question in 'finalRound' (if present):
     - keep 'question' and add 'question_tr'.
     - for each item in 'answers', keep 'text' and 'points', and add 'text_tr'.
5. For line-based strings ('words', 'statements', 'truths', 'dares'):
   - keep every item in the array and format each item as: "Original text / ${targetLanguage} translation".
   - if an item already contains " / ", keep the left part as original and replace the right part with the new ${targetLanguage} translation.
6. Preserve any placeholder strings like __IMG_PRESERVE_0__ verbatim.
7. Never omit items or alter numeric IDs/scores/indices.
8. Return ONLY valid JSON matching the input structure with the translation fields added. Do not wrap in markdown code fences.

JSON Data:
${JSON.stringify(sanitizedPackData, null, 2)}
`

  const chosenModel = (getGlobalModel() || 'gemini-helium').replace(/^models\//, '')
  const supportsSampling = !/^gemini-(helium|4-)/i.test(chosenModel)
  const response = await ai.models.generateContent({
    model: chosenModel,
    contents: prompt,
    config: {
      ...(supportsSampling ? { temperature: 0.2 } : {}),
      responseMimeType: 'application/json',
    },
  })

  const translatedData = extractJsonFromText(response.text || '')

  // Restore the original base64 images
  const finalData = restoreImages(translatedData, imageMap)

  return finalData
}
