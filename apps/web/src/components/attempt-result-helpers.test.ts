import { describe, expect, it } from 'vitest'
import type { Attempt, Result } from '@pharmacy/api-contract'
import {
  buildAttemptReviewItems,
  filterReviewItems,
  summarizeReview,
} from './attempt-result-helpers'

const UUID_1 = '11111111-1111-4111-8111-111111111111'
const UUID_2 = '22222222-2222-4222-8222-222222222222'
const UUID_3 = '33333333-3333-4333-8333-333333333333'
const UUID_4 = '44444444-4444-4444-8444-444444444444'
const UUID_5 = '55555555-5555-4555-8555-555555555555'

function makeMcqItem(
  position: number,
  answer: Attempt['items'][number]['answer'],
): Attempt['items'][number] {
  return {
    position,
    question_id: UUID_2,
    revision_id: UUID_3,
    stem: `Nội dung câu hỏi ${position}`,
    choices: [
      { label: 'A', text: 'Phương án A' },
      { label: 'B', text: 'Phương án B' },
      { label: 'C', text: 'Phương án C' },
      { label: 'D', text: 'Phương án D' },
    ],
    answer,
    flagged: false,
    assets: [],
  }
}

function makeAttempt(items: Attempt['items']): Attempt {
  return {
    id: UUID_1,
    subject: 'vsks1',
    mode: 'practice',
    status: 'submitted',
    items,
  }
}

describe('attempt-result-helpers', () => {
  it('classifies correct, wrong, and unanswered items and summarizes positions accurately', () => {
    const attempt = makeAttempt([
      makeMcqItem(1, 'A'),
      makeMcqItem(2, 'C'),
      makeMcqItem(3, null),
      makeMcqItem(4, 'D'),
    ])
    const result: Result = {
      attempt_id: UUID_1,
      total: 4,
      correct: 1,
      unanswered: 1,
      score: 2.5,
      by_topic: [
        { topic_id: UUID_4, title: 'Đại cương', total: 4, correct: 1 },
      ],
      feedback: [
        {
          position: 1,
          feedback: {
            is_correct: true,
            correct_answer: 'A',
            explanation: 'Đúng A',
            sources: [],
          },
        },
        {
          position: 2,
          feedback: {
            is_correct: false,
            correct_answer: 'B',
            explanation: 'Đáp án đúng là B',
            sources: [],
          },
        },
        {
          position: 3,
          feedback: {
            is_correct: false,
            correct_answer: 'C',
            explanation: 'Bỏ trống câu 3',
            sources: [],
          },
        },
        {
          position: 4,
          feedback: {
            is_correct: false,
            correct_answer: 'A',
            explanation: 'Đáp án đúng là A',
            sources: [],
          },
        },
      ],
    }

    const reviewItems = buildAttemptReviewItems(attempt, result)
    expect(reviewItems.map((entry) => entry.status)).toEqual([
      'correct',
      'wrong',
      'unanswered',
      'wrong',
    ])
    expect(reviewItems[0]?.chosenLabel).toBe('A')
    expect(reviewItems[1]?.chosenLabel).toBe('C')
    expect(reviewItems[2]?.chosenLabel).toBeNull()
    expect(reviewItems[2]?.chosenDisplay).toBeNull()

    const summary = summarizeReview(reviewItems)
    expect(summary).toEqual({
      total: 4,
      correctCount: 1,
      wrongCount: 2,
      unansweredCount: 1,
      wrongPositions: [2, 4],
      unansweredPositions: [3],
    })

    expect(
      filterReviewItems(reviewItems, 'all').map((i) => i.position),
    ).toEqual([1, 2, 3, 4])
    expect(
      filterReviewItems(reviewItems, 'wrong').map((i) => i.position),
    ).toEqual([2, 3, 4])
    expect(
      filterReviewItems(reviewItems, 'correct').map((i) => i.position),
    ).toEqual([1])
  })

  it('handles 100% correct attempts with zero wrong or unanswered positions', () => {
    const attempt = makeAttempt([makeMcqItem(1, 'B'), makeMcqItem(2, 'D')])
    const result: Result = {
      attempt_id: UUID_1,
      total: 2,
      correct: 2,
      unanswered: 0,
      score: 10,
      by_topic: [{ topic_id: UUID_4, title: 'Virus', total: 2, correct: 2 }],
      feedback: [
        {
          position: 1,
          feedback: {
            is_correct: true,
            correct_answer: 'B',
            explanation: 'Chính xác',
            sources: [],
          },
        },
        {
          position: 2,
          feedback: {
            is_correct: true,
            correct_answer: 'D',
            explanation: 'Chính xác',
            sources: [],
          },
        },
      ],
    }

    const reviewItems = buildAttemptReviewItems(attempt, result)
    const summary = summarizeReview(reviewItems)

    expect(summary).toEqual({
      total: 2,
      correctCount: 2,
      wrongCount: 0,
      unansweredCount: 0,
      wrongPositions: [],
      unansweredPositions: [],
    })
    expect(filterReviewItems(reviewItems, 'wrong')).toEqual([])
    expect(filterReviewItems(reviewItems, 'correct')).toHaveLength(2)
  })

  it('normalizes visual answers (name, region, point) and handles null attempt safely', () => {
    const visualAttempt = makeAttempt([
      {
        position: 1,
        question_id: UUID_2,
        revision_id: UUID_3,
        stem: 'Gọi tên hợp chất',
        exercise: { type: 'name_from_structure' },
        choices: [],
        answer: { kind: 'name', text: 'propan-1-ol' },
        flagged: false,
        assets: [],
      },
      {
        position: 2,
        question_id: UUID_4,
        revision_id: UUID_5,
        stem: 'Chỉ bộ phận trên hình',
        exercise: {
          type: 'image_hotspot',
          mode: 'select',
          regions: [
            { id: 'r1', label: 'Tâm nhĩ trái' },
            { id: 'r2', label: 'Tâm thất phải' },
          ],
        },
        choices: [],
        answer: { kind: 'region', id: 'r2' },
        flagged: false,
        assets: [],
      },
      {
        position: 3,
        question_id: UUID_4,
        revision_id: UUID_5,
        stem: 'Chọn điểm trên hình',
        exercise: {
          type: 'image_hotspot',
          mode: 'click',
          regions: [
            { id: 'r1', label: 'Vùng 1' },
            { id: 'r2', label: 'Vùng 2' },
          ],
        },
        choices: [],
        answer: { kind: 'point', point: [0.25, 0.75] },
        flagged: false,
        assets: [],
      },
    ])

    const result: Result = {
      attempt_id: UUID_1,
      total: 3,
      correct: 0,
      unanswered: 0,
      score: 0,
      by_topic: [],
      feedback: [
        {
          position: 1,
          feedback: {
            is_correct: false,
            correct_answer: 'propan-2-one',
            explanation: 'Sai tên',
            sources: [],
          },
        },
        {
          position: 2,
          feedback: {
            is_correct: false,
            correct_answer: 'Tâm nhĩ trái',
            explanation: 'Sai vùng',
            sources: [],
          },
        },
        {
          position: 3,
          feedback: {
            is_correct: false,
            correct_answer: 'Vùng 1',
            explanation: 'Sai điểm',
            sources: [],
          },
        },
      ],
    }

    const visualItems = buildAttemptReviewItems(visualAttempt, result)
    expect(visualItems[0]).toMatchObject({
      status: 'wrong',
      chosenDisplay: 'propan-1-ol',
    })
    expect(visualItems[1]).toMatchObject({
      status: 'wrong',
      chosenLabel: 'r2',
      chosenDisplay: 'Tâm thất phải',
    })
    expect(visualItems[2]).toMatchObject({
      status: 'wrong',
      chosenDisplay: 'Điểm trên hình (25%, 75%)',
    })

    const fallbackItems = buildAttemptReviewItems(null, result)
    expect(fallbackItems.every((entry) => entry.status === 'unanswered')).toBe(
      true,
    )
  })
})
