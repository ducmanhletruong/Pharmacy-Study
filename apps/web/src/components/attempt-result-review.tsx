'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Attempt, Result } from '@pharmacy/api-contract'
import { RichText } from './rich-text'
import {
  buildAttemptReviewItems,
  filterReviewItems,
  summarizeReview,
  type ReviewFilter,
  type ReviewItemStatus,
} from './attempt-result-helpers'

export interface AttemptResultReviewProps {
  attempt: Attempt | null
  result: Result
  eyebrow?: string
  headingId?: string
  headingText: string
  formatItemHeading: (position: number, correctAnswer: string) => string
  resetLabel: string
  onReset: () => void
}

const STATUS_LABEL: Record<ReviewItemStatus, string> = {
  correct: 'Đúng',
  wrong: 'Sai',
  unanswered: 'Chưa trả lời',
}

export function AttemptResultReview({
  attempt,
  result,
  eyebrow,
  headingId,
  headingText,
  formatItemHeading,
  resetLabel,
  onReset,
}: AttemptResultReviewProps) {
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const pendingJumpRef = useRef<number | null>(null)

  const items = useMemo(
    () => buildAttemptReviewItems(attempt, result),
    [attempt, result],
  )
  const summary = useMemo(() => summarizeReview(items), [items])
  const visibleItems = useMemo(
    () => filterReviewItems(items, filter),
    [items, filter],
  )

  const hasFeedback = items.length > 0
  const correctCount = hasFeedback ? summary.correctCount : result.correct
  const wrongCount = hasFeedback
    ? summary.wrongCount
    : Math.max(0, result.total - result.correct - result.unanswered)
  const unansweredCount = hasFeedback
    ? summary.unansweredCount
    : result.unanswered
  const wrongOrUnansweredCount = wrongCount + unansweredCount
  const accuracy =
    result.total > 0 ? Math.round((result.correct / result.total) * 100) : 0

  useEffect(() => {
    const position = pendingJumpRef.current
    if (position === null) return
    pendingJumpRef.current = null
    document
      .getElementById(`result-item-${position}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [filter])

  function jumpToItem(position: number) {
    const isVisible = visibleItems.some((entry) => entry.position === position)
    if (!isVisible) {
      pendingJumpRef.current = position
      setFilter('all')
      return
    }
    document
      .getElementById(`result-item-${position}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section
      className="panel result result-review"
      aria-labelledby={headingId ? headingId : undefined}
    >
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 id={headingId}>{headingText}</h2>
      {result.outcome === 'expired' && (
        <p className="result-expired">
          Đã hết giờ — chấm các đáp án đã lưu trước hạn.
        </p>
      )}
      <p className="score">
        {result.score.toFixed(1)}
        <span>/10</span>
      </p>
      <p className="muted result-summary-line">
        {result.correct}/{result.total} câu đúng; {result.unanswered} câu chưa
        trả lời.
      </p>
      <div className="stats" role="group" aria-label="Thống kê bài làm">
        <p>
          <strong>
            {result.correct}/{result.total}
          </strong>
          Câu đúng
        </p>
        <p>
          <strong>{wrongCount}</strong>
          Câu sai
        </p>
        <p>
          <strong>{result.unanswered}</strong>
          Chưa trả lời
        </p>
        <p>
          <strong>{accuracy}%</strong>
          Tỉ lệ đúng
        </p>
      </div>

      <div className="result-outcome-summary">
        {wrongCount > 0 || unansweredCount > 0 ? (
          <>
            {wrongCount > 0 && (
              <div className="result-outcome-row">
                <p>
                  <strong>Bạn sai {wrongCount} câu:</strong>{' '}
                  {summary.wrongPositions.map((position) => (
                    <button
                      key={position}
                      type="button"
                      className="result-jump-chip is-wrong"
                      onClick={() => jumpToItem(position)}
                    >
                      Câu {position}
                    </button>
                  ))}
                </p>
              </div>
            )}
            {unansweredCount > 0 && (
              <div className="result-outcome-row">
                <p>
                  <strong>Chưa trả lời:</strong>{' '}
                  {summary.unansweredPositions.map((position) => (
                    <button
                      key={position}
                      type="button"
                      className="result-jump-chip is-unanswered"
                      onClick={() => jumpToItem(position)}
                    >
                      Câu {position}
                    </button>
                  ))}
                </p>
              </div>
            )}
          </>
        ) : (
          result.total > 0 && (
            <p className="result-perfect">
              <strong>
                Xuất sắc! Bạn trả lời đúng toàn bộ {result.total}/{result.total}{' '}
                câu.
              </strong>
            </p>
          )
        )}

        {items.length > 0 && (
          <nav
            className="result-map"
            aria-label="Điều hướng nhanh theo số thứ tự câu"
          >
            {items.map((entry) => (
              <button
                key={entry.position}
                type="button"
                className={`result-map-item is-${entry.status}`}
                aria-label={`Câu ${entry.position} — ${STATUS_LABEL[entry.status]}`}
                onClick={() => jumpToItem(entry.position)}
              >
                {entry.position}
              </button>
            ))}
          </nav>
        )}
      </div>

      <h3>Kết quả theo chủ đề</h3>
      <ul className="topic-results">
        {result.by_topic.map((topic) => (
          <li key={topic.topic_id}>
            <span>{topic.title}</span>
            <strong>
              {topic.correct}/{topic.total} câu đúng
            </strong>
          </li>
        ))}
      </ul>

      {items.length > 0 && (
        <div
          className="result-filter"
          role="group"
          aria-label="Lọc câu hỏi theo kết quả"
        >
          <button
            type="button"
            className={filter === 'all' ? 'active' : ''}
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            Tất cả ({items.length})
          </button>
          <button
            type="button"
            className={filter === 'wrong' ? 'active' : ''}
            aria-pressed={filter === 'wrong'}
            onClick={() => setFilter('wrong')}
          >
            Chỉ câu sai ({wrongOrUnansweredCount})
          </button>
          <button
            type="button"
            className={filter === 'correct' ? 'active' : ''}
            aria-pressed={filter === 'correct'}
            onClick={() => setFilter('correct')}
          >
            Chỉ câu đúng ({correctCount})
          </button>
        </div>
      )}

      {items.length > 0 && visibleItems.length === 0 && (
        <p className="muted">Không có câu hỏi nào khớp với bộ lọc hiện tại.</p>
      )}

      {visibleItems.map((entry) => (
        <section
          key={entry.position}
          id={`result-item-${entry.position}`}
          className={`feedback feedback-${entry.status}`}
          aria-label={`Câu ${entry.position} — ${STATUS_LABEL[entry.status]}`}
        >
          <div className="feedback-head">
            <h3>
              {formatItemHeading(entry.position, entry.feedback.correct_answer)}
            </h3>
            <span className={`result-status-badge is-${entry.status}`}>
              {STATUS_LABEL[entry.status]}
            </span>
          </div>

          {entry.item?.stem && (
            <div className="feedback-stem">
              <RichText text={entry.item.stem} />
            </div>
          )}

          {entry.item?.choices.length ? (
            <div className="choice-review-list">
              {entry.item.choices.map((choice) => {
                const isCorrectAnswer =
                  choice.label === entry.feedback.correct_answer
                const isChosen = choice.label === entry.chosenLabel
                const isWrongChoice = isChosen && !entry.feedback.is_correct
                const choiceClass = [
                  'choice-review',
                  isCorrectAnswer ? 'is-correct-answer' : '',
                  isWrongChoice ? 'is-wrong-choice' : '',
                  isChosen && entry.feedback.is_correct
                    ? 'is-chosen-correct'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <div key={choice.label} className={choiceClass}>
                    <span className="choice-label">{choice.label}</span>
                    <span className="choice-review-text">
                      <RichText text={choice.text} />
                    </span>
                    {isCorrectAnswer && isChosen && (
                      <span className="choice-review-tag is-correct">
                        Bạn chọn · Chính xác
                      </span>
                    )}
                    {isCorrectAnswer && !isChosen && (
                      <span className="choice-review-tag is-correct">
                        Đáp án đúng
                      </span>
                    )}
                    {isWrongChoice && (
                      <span className="choice-review-tag is-wrong">
                        Bạn chọn
                      </span>
                    )}
                  </div>
                )
              })}
              {entry.status === 'unanswered' && (
                <p className="muted choice-review-unanswered">
                  Bạn chưa chọn đáp án cho câu này.
                </p>
              )}
            </div>
          ) : (
            <div className="answer-comparison">
              <p>
                <strong>Bạn trả lời:</strong>{' '}
                {entry.chosenDisplay ?? 'Chưa trả lời'}
              </p>
              <p>
                <strong>Đáp án đúng:</strong> {entry.feedback.correct_answer}
              </p>
            </div>
          )}

          <RichText text={entry.feedback.explanation} />
          <ul>
            {entry.feedback.sources.map((source) => (
              <li key={source.locator}>
                {source.title} — {source.locator}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <button type="button" className="primary" onClick={onReset}>
        {resetLabel}
      </button>
    </section>
  )
}
