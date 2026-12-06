import {
  ACTIVE_RECALL_CHAPTER_CODES,
  type ActiveRecallChapter,
  type ActiveRecallChapterCode,
} from '../../data/active-recall/vsks1'

export const STORAGE_KEY = 'vskst1_k80_progress_v1'

export interface ActiveRecallChapterProgress {
  rubric: Record<string, boolean>
  drafts: Record<string, string>
  cloze: Record<string, boolean>
  mcq: Record<string, number>
}

export interface ActiveRecallProgressState {
  version: 1
  chapters: Partial<
    Record<ActiveRecallChapterCode, ActiveRecallChapterProgress>
  >
}

export interface ActiveRecallChapterStats {
  code: ActiveRecallChapterCode
  totalRubricItems: number
  knownRubricItems: number
  forgotRubricItems: number
  earnedPoints: number
  totalPoints: number
  rubricPercent: number
  totalCloze: number
  knownCloze: number
  forgotCloze: number
  totalMcq: number
  answeredMcq: number
  correctMcq: number
  wrongMcq: number
  draftCount: number
}

export interface ActiveRecallCourseStats {
  totalRubricItems: number
  knownRubricItems: number
  forgotRubricItems: number
  earnedPoints: number
  totalPoints: number
  rubricPercent: number
  totalCloze: number
  knownCloze: number
  forgotCloze: number
  totalMcq: number
  answeredMcq: number
  correctMcq: number
  wrongMcq: number
  draftCount: number
  byChapter: Partial<Record<ActiveRecallChapterCode, ActiveRecallChapterStats>>
}

const VALID_CODES = new Set<string>(ACTIVE_RECALL_CHAPTER_CODES)
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.prototype.toString.call(value) === '[object Object]'
  )
}

export function createEmptyChapterProgress(): ActiveRecallChapterProgress {
  return {
    rubric: {},
    drafts: {},
    cloze: {},
    mcq: {},
  }
}

export function createEmptyProgress(): ActiveRecallProgressState {
  return {
    version: 1,
    chapters: {},
  }
}

export function getChapterProgress(
  progress: ActiveRecallProgressState,
  code: ActiveRecallChapterCode,
): ActiveRecallChapterProgress {
  const existing = progress.chapters[code]
  if (!existing) return createEmptyChapterProgress()
  return {
    rubric: existing.rubric ?? {},
    drafts: existing.drafts ?? {},
    cloze: existing.cloze ?? {},
    mcq: existing.mcq ?? {},
  }
}

export function parseImportedProgress(
  rawJson: string,
): ActiveRecallProgressState | null {
  if (typeof rawJson !== 'string' || !rawJson.trim()) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return null
  }

  if (!isPlainObject(parsed)) return null
  if (parsed.version !== 1) return null
  if (!isPlainObject(parsed.chapters)) return null

  const normalizedChapters: Partial<
    Record<ActiveRecallChapterCode, ActiveRecallChapterProgress>
  > = {}

  for (const [code, rawChapter] of Object.entries(parsed.chapters)) {
    if (!VALID_CODES.has(code) || !isPlainObject(rawChapter)) return null

    const rawRubric = rawChapter.rubric
    const rawDrafts = rawChapter.drafts
    const rawCloze = rawChapter.cloze
    const rawMcq = rawChapter.mcq

    if (
      !isPlainObject(rawRubric) ||
      !isPlainObject(rawDrafts) ||
      !isPlainObject(rawCloze) ||
      !isPlainObject(rawMcq)
    ) {
      return null
    }

    const rubric: Record<string, boolean> = {}
    for (const [key, value] of Object.entries(rawRubric)) {
      if (FORBIDDEN_KEYS.has(key) || typeof value !== 'boolean') return null
      rubric[key] = value
    }

    const drafts: Record<string, string> = {}
    for (const [key, value] of Object.entries(rawDrafts)) {
      if (FORBIDDEN_KEYS.has(key) || typeof value !== 'string') return null
      drafts[key] = value
    }

    const cloze: Record<string, boolean> = {}
    for (const [key, value] of Object.entries(rawCloze)) {
      if (FORBIDDEN_KEYS.has(key) || typeof value !== 'boolean') return null
      cloze[key] = value
    }

    const mcq: Record<string, number> = {}
    for (const [key, value] of Object.entries(rawMcq)) {
      if (
        FORBIDDEN_KEYS.has(key) ||
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 0 ||
        value > 3
      ) {
        return null
      }
      mcq[key] = value
    }

    normalizedChapters[code as ActiveRecallChapterCode] = {
      rubric,
      drafts,
      cloze,
      mcq,
    }
  }

  return {
    version: 1,
    chapters: normalizedChapters,
  }
}

export function loadProgress(): ActiveRecallProgressState {
  if (typeof window === 'undefined') return createEmptyProgress()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createEmptyProgress()
    return parseImportedProgress(raw) ?? createEmptyProgress()
  } catch {
    return createEmptyProgress()
  }
}

export function saveProgress(state: ActiveRecallProgressState): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function computeChapterStats(
  chapter: ActiveRecallChapter,
  progress: ActiveRecallProgressState,
): ActiveRecallChapterStats {
  const chapterProgress = getChapterProgress(progress, chapter.code)

  let totalRubricItems = 0
  let knownRubricItems = 0
  let forgotRubricItems = 0
  let draftCount = 0

  for (const essay of chapter.essays) {
    if ((chapterProgress.drafts[essay.id] ?? '').trim().length > 0) {
      draftCount += 1
    }
    for (let index = 0; index < essay.rubricItems.length; index += 1) {
      totalRubricItems += 1
      const mark = chapterProgress.rubric[`${essay.id}:${index}`]
      if (mark === true) knownRubricItems += 1
      else if (mark === false) forgotRubricItems += 1
    }
  }

  let knownCloze = 0
  let forgotCloze = 0
  for (const card of chapter.clozeCards) {
    const mark = chapterProgress.cloze[card.id]
    if (mark === true) knownCloze += 1
    else if (mark === false) forgotCloze += 1
  }

  let answeredMcq = 0
  let correctMcq = 0
  let wrongMcq = 0
  for (const question of chapter.mcqs) {
    const chosen = chapterProgress.mcq[question.id]
    if (typeof chosen === 'number') {
      answeredMcq += 1
      if (chosen === question.correctIndex) correctMcq += 1
      else wrongMcq += 1
    }
  }

  const earnedPoints = knownRubricItems * 0.25
  const totalPoints = totalRubricItems * 0.25
  const rubricPercent =
    totalRubricItems > 0
      ? Math.round((knownRubricItems / totalRubricItems) * 100)
      : 0

  return {
    code: chapter.code,
    totalRubricItems,
    knownRubricItems,
    forgotRubricItems,
    earnedPoints,
    totalPoints,
    rubricPercent,
    totalCloze: chapter.clozeCards.length,
    knownCloze,
    forgotCloze,
    totalMcq: chapter.mcqs.length,
    answeredMcq,
    correctMcq,
    wrongMcq,
    draftCount,
  }
}

export function computeCourseStats(
  chapters: readonly ActiveRecallChapter[],
  progress: ActiveRecallProgressState,
): ActiveRecallCourseStats {
  const byChapter: Partial<
    Record<ActiveRecallChapterCode, ActiveRecallChapterStats>
  > = {}
  let totalRubricItems = 0
  let knownRubricItems = 0
  let forgotRubricItems = 0
  let totalCloze = 0
  let knownCloze = 0
  let forgotCloze = 0
  let totalMcq = 0
  let answeredMcq = 0
  let correctMcq = 0
  let wrongMcq = 0
  let draftCount = 0

  for (const chapter of chapters) {
    const stats = computeChapterStats(chapter, progress)
    byChapter[chapter.code] = stats
    totalRubricItems += stats.totalRubricItems
    knownRubricItems += stats.knownRubricItems
    forgotRubricItems += stats.forgotRubricItems
    totalCloze += stats.totalCloze
    knownCloze += stats.knownCloze
    forgotCloze += stats.forgotCloze
    totalMcq += stats.totalMcq
    answeredMcq += stats.answeredMcq
    correctMcq += stats.correctMcq
    wrongMcq += stats.wrongMcq
    draftCount += stats.draftCount
  }

  return {
    totalRubricItems,
    knownRubricItems,
    forgotRubricItems,
    earnedPoints: knownRubricItems * 0.25,
    totalPoints: totalRubricItems * 0.25,
    rubricPercent:
      totalRubricItems > 0
        ? Math.round((knownRubricItems / totalRubricItems) * 100)
        : 0,
    totalCloze,
    knownCloze,
    forgotCloze,
    totalMcq,
    answeredMcq,
    correctMcq,
    wrongMcq,
    draftCount,
    byChapter,
  }
}
