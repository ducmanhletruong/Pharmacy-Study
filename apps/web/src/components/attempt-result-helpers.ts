import type { Attempt, AttemptAnswer, Result } from '@pharmacy/api-contract'

export type ReviewItemStatus = 'correct' | 'wrong' | 'unanswered'
export type ReviewFilter = 'all' | 'wrong' | 'correct'
export type AttemptItem = Attempt['items'][number]
export type ResultFeedbackEntry = NonNullable<Result['feedback']>[number]

export interface AttemptReviewItem {
  position: number
  status: ReviewItemStatus
  feedback: ResultFeedbackEntry['feedback']
  item: AttemptItem | null
  chosenLabel: string | null
  chosenDisplay: string | null
}

export interface ReviewSummary {
  total: number
  correctCount: number
  wrongCount: number
  unansweredCount: number
  wrongPositions: number[]
  unansweredPositions: number[]
}

function normalizeAnswer(
  answer: AttemptAnswer | string | null | undefined,
  item: AttemptItem | null,
): { chosenLabel: string | null; chosenDisplay: string | null } {
  if (answer === null || answer === undefined) {
    return { chosenLabel: null, chosenDisplay: null }
  }

  if (typeof answer === 'string') {
    const trimmed = answer.trim()
    if (!trimmed) return { chosenLabel: null, chosenDisplay: null }
    return { chosenLabel: trimmed, chosenDisplay: trimmed }
  }

  if (answer.kind === 'name') {
    const trimmed = answer.text.trim()
    if (!trimmed) return { chosenLabel: null, chosenDisplay: null }
    return { chosenLabel: null, chosenDisplay: trimmed }
  }

  if (answer.kind === 'region') {
    const regions =
      item?.exercise?.type === 'image_hotspot' ? item.exercise.regions : []
    const matched = regions.find((region) => region.id === answer.id)
    return {
      chosenLabel: answer.id,
      chosenDisplay: matched ? matched.label : answer.id,
    }
  }

  if (answer.kind === 'point') {
    const [x, y] = answer.point
    return {
      chosenLabel: null,
      chosenDisplay: `Điểm trên hình (${Math.round(x * 100)}%, ${Math.round(y * 100)}%)`,
    }
  }

  return { chosenLabel: null, chosenDisplay: null }
}

export function buildAttemptReviewItems(
  attempt: Attempt | null,
  result: Result,
): AttemptReviewItem[] {
  const feedbackRows = result.feedback ?? []
  const itemsByPosition = new Map<number, AttemptItem>()
  for (const item of attempt?.items ?? []) {
    itemsByPosition.set(item.position, item)
  }

  return feedbackRows.map(({ position, feedback }) => {
    const item = itemsByPosition.get(position) ?? null
    const { chosenLabel, chosenDisplay } = normalizeAnswer(item?.answer, item)

    let status: ReviewItemStatus
    if (feedback.is_correct) {
      status = 'correct'
    } else if (chosenDisplay === null) {
      status = 'unanswered'
    } else {
      status = 'wrong'
    }

    return {
      position,
      status,
      feedback,
      item,
      chosenLabel,
      chosenDisplay,
    }
  })
}

export function summarizeReview(
  items: readonly AttemptReviewItem[],
): ReviewSummary {
  let correctCount = 0
  let wrongCount = 0
  let unansweredCount = 0
  const wrongPositions: number[] = []
  const unansweredPositions: number[] = []

  for (const entry of items) {
    if (entry.status === 'correct') {
      correctCount += 1
    } else if (entry.status === 'wrong') {
      wrongCount += 1
      wrongPositions.push(entry.position)
    } else {
      unansweredCount += 1
      unansweredPositions.push(entry.position)
    }
  }

  return {
    total: items.length,
    correctCount,
    wrongCount,
    unansweredCount,
    wrongPositions,
    unansweredPositions,
  }
}

export function filterReviewItems(
  items: readonly AttemptReviewItem[],
  filter: ReviewFilter,
): AttemptReviewItem[] {
  if (filter === 'all') return [...items]
  if (filter === 'correct') {
    return items.filter((entry) => entry.status === 'correct')
  }
  return items.filter(
    (entry) => entry.status === 'wrong' || entry.status === 'unanswered',
  )
}
