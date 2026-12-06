'use client'
import Link from 'next/link'
import { Fragment, useEffect, useState } from 'react'
import {
  sanitizeRecallHtml,
  type ActiveRecallChapter,
  type ActiveRecallEssay,
} from '../../data/active-recall/vsks1'
import { normalizeClozeAnswer, parseClozeSegments } from './cloze-utils'
import {
  computeChapterStats,
  getChapterProgress,
  type ActiveRecallChapterProgress,
} from './storage'
import { useProgress } from './use-progress'

function Html({ value }: { value: string }) {
  return <div dangerouslySetInnerHTML={{ __html: sanitizeRecallHtml(value) }} />
}

const modes = [
  '01 · Tự luận Barème 0,25 đ',
  '02 · Điền khuyết',
  '03 · Trắc nghiệm',
  '04 · Bảng so sánh',
]

function formatPoints(value: number) {
  return value.toFixed(2).replace('.', ',')
}

export function ChapterView({ chapter }: { chapter: ActiveRecallChapter }) {
  const { progress, update, ready, error } = useProgress()
  const saved = getChapterProgress(progress, chapter.code)
  const stats = computeChapterStats(chapter, progress)
  const [mode, setMode] = useState(0)
  const [filter, setFilter] = useState('all')
  const [order, setOrder] = useState(chapter.essays.map((essay) => essay.id))
  const [essayId, setEssayId] = useState(chapter.essays[0]?.id ?? '')
  const [reveal, setReveal] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [running, setRunning] = useState(false)

  // Cloze state (inline tap-to-flip & inline type-to-check)
  const [clozeFilter, setClozeFilter] = useState<'all' | 'priority' | 'forgot'>(
    'all',
  )
  const [clozeIndex, setClozeIndex] = useState(0)
  const [clozeMode, setClozeMode] = useState<'tap' | 'type'>('tap')
  const [revealedBlanks, setRevealedBlanks] = useState<Record<number, boolean>>(
    {},
  )
  const [typed, setTyped] = useState<string[]>([])
  const [checked, setChecked] = useState(false)

  const [mcqIndex, setMcqIndex] = useState(0)
  const [wrongOnly, setWrongOnly] = useState(false)
  const [tableIndex, setTableIndex] = useState(0)
  const [hidden, setHidden] = useState(true)
  const [cells, setCells] = useState<Record<string, boolean>>({})

  function essayScore(item: ActiveRecallEssay) {
    return (
      item.rubricItems.filter(
        (_, i) => saved.rubric[`${item.id}:${i}`] === true,
      ).length * 0.25
    )
  }

  const essays = order
    .map((id) => chapter.essays.find((essay) => essay.id === id)!)
    .filter(
      (essay) =>
        filter === 'all' ||
        (filter === 'priority'
          ? essay.priority === 1
          : essay.rubricItems.some(
              (_, i) => saved.rubric[`${essay.id}:${i}`] === false,
            )),
    )
  const currentEssayIdx = Math.max(
    0,
    essays.findIndex((item) => item.id === essayId),
  )
  const essay = essays[currentEssayIdx] ?? essays[0]

  const filteredClozeCards = chapter.clozeCards.filter((card) => {
    if (clozeFilter === 'priority') return card.priority === 1
    if (clozeFilter === 'forgot') return saved.cloze[card.id] === false
    return true
  })
  const safeClozeIndex =
    filteredClozeCards.length > 0
      ? Math.min(clozeIndex, filteredClozeCards.length - 1)
      : 0
  const cloze = filteredClozeCards[safeClozeIndex]
  const clozeSegments = cloze
    ? parseClozeSegments(sanitizeRecallHtml(cloze.promptHtml))
    : []
  const allClozeRevealed = Boolean(
    cloze &&
    cloze.answers.length > 0 &&
    cloze.answers.every((_, idx) => Boolean(revealedBlanks[idx])),
  )

  const questions = chapter.mcqs.filter(
    (q) =>
      !wrongOnly ||
      (saved.mcq[q.id] !== undefined && saved.mcq[q.id] !== q.correctIndex),
  )
  const safeMcqIndex =
    questions.length > 0 ? Math.min(mcqIndex, questions.length - 1) : 0
  const question = questions[safeMcqIndex]
  const table = chapter.tables[tableIndex]

  function store(patch: Partial<ActiveRecallChapterProgress>) {
    update({
      ...progress,
      chapters: {
        ...progress.chapters,
        [chapter.code]: { ...saved, ...patch },
      },
    })
  }

  function resetClozeCardState() {
    setRevealedBlanks({})
    setTyped([])
    setChecked(false)
  }

  function selectClozeCard(nextIndex: number) {
    if (!filteredClozeCards.length) return
    const bounded =
      (nextIndex + filteredClozeCards.length) % filteredClozeCards.length
    setClozeIndex(bounded)
    resetClozeCardState()
  }

  function selectEssayAt(nextIndex: number) {
    if (!essays.length) return
    const bounded = (nextIndex + essays.length) % essays.length
    setEssayId(essays[bounded]!.id)
    setReveal(0)
    setRunning(false)
  }

  function toggleAllClozeBlanks() {
    if (!cloze) return
    if (allClozeRevealed) {
      setRevealedBlanks({})
      return
    }
    const next: Record<number, boolean> = {}
    cloze.answers.forEach((_, idx) => {
      next[idx] = true
    })
    setRevealedBlanks(next)
  }

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      setSeconds(Math.max(0, seconds - 1))
      if (seconds <= 1) setRunning(false)
    }, 1000)
    return () => clearTimeout(timer)
  }, [running, seconds])

  useEffect(() => {
    if (mode !== 1 && mode !== 2) return
    function keydown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        (event.target.matches('input,textarea,select,button,a') ||
          event.target.isContentEditable)
      )
        return
      if (event.altKey || event.ctrlKey || event.metaKey) return

      if (mode === 1 && cloze) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault()
          selectClozeCard(safeClozeIndex - 1)
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          selectClozeCard(safeClozeIndex + 1)
        }
        if (event.key === ' ') {
          event.preventDefault()
          if (clozeMode === 'tap') toggleAllClozeBlanks()
          else setChecked(true)
        }
        return
      }

      if (mode === 2) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault()
          setMcqIndex((value) => Math.max(0, value - 1))
        }
        if (event.key === 'ArrowRight') {
          event.preventDefault()
          setMcqIndex((value) => Math.min(questions.length - 1, value + 1))
        }
        if (/^[1-4]$/.test(event.key) && question && ready) {
          event.preventDefault()
          store({ mcq: { ...saved.mcq, [question.id]: Number(event.key) - 1 } })
        }
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })

  return (
    <main id="main-content" className="workspace recall-workspace">
      <Link className="back-link" href="/active-recall">
        ← Toàn môn VSKS 1
      </Link>
      <section className="recall-intro" data-enter>
        <p className="eyebrow">ACTIVE RECALL · K80</p>
        <h1>{chapter.title}</h1>
        <p>{chapter.subtitle}</p>
        <strong>
          {stats.knownRubricItems} / {stats.totalRubricItems} ý đã nhớ
        </strong>
        <progress
          aria-label="Tiến độ chương"
          value={stats.knownRubricItems}
          max={stats.totalRubricItems}
        />
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="recall-tabs" role="group" aria-label="Chế độ ôn tập">
        {modes.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={mode === i}
            onClick={() => setMode(i)}
          >
            {label}
          </button>
        ))}
      </div>
      <section className="panel recall-session" aria-label={modes[mode]}>
        <h2>{modes[mode]}</h2>

        {mode === 0 && (
          <>
            <div className="recall-toolbar">
              <label>
                Lọc tự luận
                <select
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value)
                    setReveal(0)
                    setRunning(false)
                  }}
                >
                  <option value="all">Tất cả</option>
                  <option value="priority">Ưu tiên 1</option>
                  <option value="forgot">Đang quên</option>
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  const shuffled = [...order]
                  for (let i = shuffled.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1))
                    ;[shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!]
                  }
                  setOrder(shuffled)
                  setEssayId(shuffled[0]!)
                  setReveal(0)
                  setRunning(false)
                }}
              >
                Xáo trộn
              </button>
            </div>
            {essay ? (
              <>
                <label className="recall-mobile-select">
                  Chọn câu tự luận
                  <select
                    value={essay.id}
                    onChange={(e) => {
                      setEssayId(e.target.value)
                      setReveal(0)
                      setRunning(false)
                    }}
                  >
                    {essays.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} · {formatPoints(essayScore(item))} /{' '}
                        {formatPoints(item.points)} đ
                      </option>
                    ))}
                  </select>
                </label>

                <div className="recall-essay-layout">
                  <aside
                    className="recall-sidebar"
                    aria-label="Danh sách câu tự luận"
                  >
                    {essays.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={item.id === essay.id ? 'true' : undefined}
                        onClick={() => {
                          setEssayId(item.id)
                          setReveal(0)
                          setRunning(false)
                        }}
                      >
                        {item.title}
                        <small>
                          {formatPoints(essayScore(item))} /{' '}
                          {formatPoints(item.points)} đ
                        </small>
                      </button>
                    ))}
                  </aside>

                  <div className="recall-essay-main">
                    <div className="recall-pager">
                      <button
                        type="button"
                        onClick={() => selectEssayAt(currentEssayIdx - 1)}
                      >
                        ← Trước
                      </button>
                      <span className="recall-pager-counter">
                        {currentEssayIdx + 1} / {essays.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => selectEssayAt(currentEssayIdx + 1)}
                      >
                        Sau →
                      </button>
                    </div>
                    <p className="recall-badge">
                      Ưu tiên {essay.priority} · {formatPoints(essay.points)} đ
                    </p>
                    <h3>{essay.title}</h3>
                    <Html value={essay.promptHtml} />
                    <div className="recall-toolbar">
                      <span>Mục tiêu {essay.targetMinutes} phút</span>
                      <span role="timer" aria-label="Đồng hồ mục tiêu">
                        {String(Math.floor(seconds / 60)).padStart(2, '0')}:
                        {String(seconds % 60).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!running && !seconds)
                            setSeconds(essay.targetMinutes * 60)
                          setRunning(!running)
                        }}
                      >
                        {running ? 'Tạm dừng' : 'Bắt đầu đồng hồ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRunning(false)
                          setSeconds(essay.targetMinutes * 60)
                        }}
                      >
                        Đặt lại
                      </button>
                    </div>
                    <label>
                      Nháp tự luận · tự lưu
                      <textarea
                        rows={7}
                        disabled={!ready}
                        value={saved.drafts[essay.id] ?? ''}
                        onChange={(e) =>
                          store({
                            drafts: {
                              ...saved.drafts,
                              [essay.id]: e.target.value,
                            },
                          })
                        }
                        placeholder="Viết những gì bạn nhớ trước khi mở đáp án…"
                      />
                    </label>
                    <div className="actions">
                      <button
                        type="button"
                        className="primary"
                        onClick={() => setReveal(Math.min(2, reveal + 1))}
                      >
                        {reveal === 0 ? 'Lật gợi ý khung' : 'Mở đáp án chuẩn'}
                      </button>
                      {reveal > 0 && (
                        <button type="button" onClick={() => setReveal(0)}>
                          Che đáp án
                        </button>
                      )}
                    </div>
                    <p>
                      <strong>
                        Điểm tự chấm: {formatPoints(essayScore(essay))} /{' '}
                        {formatPoints(essay.points)} đ
                      </strong>
                    </p>
                    {reveal > 0 && (
                      <div className="recall-rubric">
                        <h3>
                          {reveal === 1
                            ? 'Khung trả lời'
                            : 'Đáp án chuẩn · tự chấm từng ý'}
                        </h3>
                        {essay.rubricItems.map((item, i) => (
                          <article className="rubric-item" key={i}>
                            <strong>
                              {i + 1}. {item.lead}
                            </strong>
                            {reveal === 2 && (
                              <>
                                <Html value={item.bodyHtml} />
                                <div className="actions">
                                  <button
                                    type="button"
                                    className="btn-good"
                                    disabled={!ready}
                                    aria-pressed={
                                      saved.rubric[`${essay.id}:${i}`] === true
                                    }
                                    onClick={() =>
                                      store({
                                        rubric: {
                                          ...saved.rubric,
                                          [`${essay.id}:${i}`]: true,
                                        },
                                      })
                                    }
                                  >
                                    ✓ Đã nhớ (+0,25 đ)
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-bad"
                                    disabled={!ready}
                                    aria-pressed={
                                      saved.rubric[`${essay.id}:${i}`] === false
                                    }
                                    onClick={() =>
                                      store({
                                        rubric: {
                                          ...saved.rubric,
                                          [`${essay.id}:${i}`]: false,
                                        },
                                      })
                                    }
                                  >
                                    ✗ Quên
                                  </button>
                                </div>
                              </>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                    {reveal === 2 && essay.traps.length > 0 && (
                      <aside className="recall-traps">
                        <h3>(C) Bẫy mất điểm</h3>
                        {essay.traps.map((trap, i) => (
                          <Html key={i} value={trap.html} />
                        ))}
                      </aside>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <p>Chưa có câu trong bộ lọc này. Hãy chọn Tất cả để ôn tiếp.</p>
            )}
          </>
        )}

        {mode === 1 && (
          <>
            <div className="cloze-card-jump">
              <label>
                Bộ lọc điền khuyết
                <select
                  value={clozeFilter}
                  onChange={(e) => {
                    setClozeFilter(
                      e.target.value as 'all' | 'priority' | 'forgot',
                    )
                    setClozeIndex(0)
                    resetClozeCardState()
                  }}
                >
                  <option value="all">
                    Tất cả ({chapter.clozeCards.length})
                  </option>
                  <option value="priority">Chỉ Ưu tiên 1</option>
                  <option value="forgot">Chỉ thẻ đang Quên</option>
                </select>
              </label>
              {filteredClozeCards.length > 0 && (
                <label>
                  Chọn nhanh thẻ điền khuyết
                  <select
                    value={safeClozeIndex}
                    onChange={(e) => selectClozeCard(Number(e.target.value))}
                  >
                    {filteredClozeCards.map((card, i) => (
                      <option key={card.id} value={i}>
                        {i + 1}. {card.lead}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {cloze ? (
              <>
                <div className="recall-pager">
                  <button
                    type="button"
                    onClick={() => selectClozeCard(safeClozeIndex - 1)}
                  >
                    ← Trước
                  </button>
                  <span className="recall-pager-counter">
                    {safeClozeIndex + 1} / {filteredClozeCards.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectClozeCard(safeClozeIndex + 1)}
                  >
                    Sau →
                  </button>
                </div>

                <p className="recall-badge">
                  {cloze.topic} · Ưu tiên {cloze.priority}
                </p>
                <h3>{cloze.lead}</h3>

                <div
                  className="cloze-mode-row"
                  role="group"
                  aria-label="Chế độ điền khuyết"
                >
                  <button
                    type="button"
                    className="cloze-mode-btn"
                    aria-pressed={clozeMode === 'tap'}
                    onClick={() => {
                      setClozeMode('tap')
                      setChecked(false)
                    }}
                  >
                    Chạm để lật
                  </button>
                  <button
                    type="button"
                    className="cloze-mode-btn"
                    aria-pressed={clozeMode === 'type'}
                    onClick={() => {
                      setClozeMode('type')
                      setChecked(false)
                    }}
                  >
                    Gõ kiểm tra
                  </button>
                  {clozeMode === 'tap' ? (
                    <button type="button" onClick={toggleAllClozeBlanks}>
                      {allClozeRevealed ? 'Che tất cả ô' : 'Lật tất cả ô'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => setChecked(true)}
                    >
                      Kiểm tra
                    </button>
                  )}
                </div>

                <div className="cloze-body">
                  {clozeSegments.map((segment, segIdx) => {
                    if (segment.kind === 'html') {
                      return (
                        <span
                          key={`h-${segIdx}`}
                          dangerouslySetInnerHTML={{ __html: segment.html }}
                        />
                      )
                    }
                    const blankIdx = segment.index
                    const answer = cloze.answers[blankIdx] ?? ''
                    const isRevealed = Boolean(revealedBlanks[blankIdx])
                    const userValue = typed[blankIdx] ?? ''
                    const isCorrect =
                      checked &&
                      normalizeClozeAnswer(userValue) ===
                        normalizeClozeAnswer(answer)

                    return (
                      <Fragment key={`b-${cloze.id}-${blankIdx}`}>
                        <span className="cloze-inline-slot">
                          {clozeMode === 'tap' ? (
                            <button
                              type="button"
                              className={`cloze-blank-btn${isRevealed ? ' is-revealed' : ''}`}
                              aria-expanded={isRevealed}
                              aria-label={`Lật đáp án ô ${blankIdx + 1}`}
                              onClick={() =>
                                setRevealedBlanks((prev) => ({
                                  ...prev,
                                  [blankIdx]: !prev[blankIdx],
                                }))
                              }
                            >
                              {isRevealed ? answer : '[ ____ ]'}
                            </button>
                          ) : (
                            <>
                              <input
                                type="text"
                                className={`cloze-inline-input${checked ? (isCorrect ? ' is-correct' : ' is-wrong') : ''}`}
                                aria-label={`Ô trống ${blankIdx + 1}`}
                                aria-invalid={checked ? !isCorrect : undefined}
                                placeholder={`Ô ${blankIdx + 1}…`}
                                size={Math.min(
                                  26,
                                  Math.max(10, answer.length + 2),
                                )}
                                value={userValue}
                                onChange={(e) => {
                                  const next = [...typed]
                                  next[blankIdx] = e.target.value
                                  setTyped(next)
                                  setChecked(false)
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault()
                                    setChecked(true)
                                  }
                                }}
                              />
                              {checked && (
                                <span
                                  className={`cloze-inline-feedback ${isCorrect ? 'cloze-feedback-ok' : 'cloze-feedback-wrong'}`}
                                  role="status"
                                >
                                  {isCorrect ? '✓' : `→ ${answer}`}
                                </span>
                              )}
                            </>
                          )}
                        </span>
                      </Fragment>
                    )
                  })}
                </div>

                <div className="cloze-rating-row">
                  <button
                    type="button"
                    className="btn-good"
                    disabled={!ready}
                    aria-pressed={saved.cloze[cloze.id] === true}
                    onClick={() =>
                      store({ cloze: { ...saved.cloze, [cloze.id]: true } })
                    }
                  >
                    ✓ Nhớ chắc
                  </button>
                  <button
                    type="button"
                    className="btn-bad"
                    disabled={!ready}
                    aria-pressed={saved.cloze[cloze.id] === false}
                    onClick={() =>
                      store({ cloze: { ...saved.cloze, [cloze.id]: false } })
                    }
                  >
                    ✗ Còn quên
                  </button>
                  <span className="cloze-status-text" aria-live="polite">
                    {saved.cloze[cloze.id] === true
                      ? 'Đã nhớ'
                      : saved.cloze[cloze.id] === false
                        ? 'Còn quên'
                        : 'Chưa tự chấm'}
                  </span>
                </div>
              </>
            ) : (
              <p>Không có thẻ điền khuyết phù hợp bộ lọc này.</p>
            )}
          </>
        )}

        {mode === 2 && (
          <>
            <label className="check-row">
              <input
                type="checkbox"
                checked={wrongOnly}
                onChange={(e) => {
                  setWrongOnly(e.target.checked)
                  setMcqIndex(0)
                }}
              />
              Chỉ câu sai
            </label>
            <p className="cloze-status-text">
              Phím 1–4 chọn đáp án · ← / → chuyển câu (khi con trỏ ở ngoài ô
              nhập).
            </p>
            {question ? (
              <>
                <div className="recall-pager">
                  <button
                    type="button"
                    disabled={safeMcqIndex === 0}
                    onClick={() => setMcqIndex(Math.max(0, safeMcqIndex - 1))}
                  >
                    ← Câu trước
                  </button>
                  <span className="recall-pager-counter">
                    {safeMcqIndex + 1} / {questions.length}
                  </span>
                  <button
                    type="button"
                    disabled={safeMcqIndex >= questions.length - 1}
                    onClick={() =>
                      setMcqIndex(
                        Math.min(questions.length - 1, safeMcqIndex + 1),
                      )
                    }
                  >
                    Câu tiếp →
                  </button>
                </div>
                <p className="recall-badge">
                  {question.topic} · Ưu tiên {question.priority}
                </p>
                <h3>{question.question}</h3>
                <div className="recall-options">
                  {question.options.map((option, i) => {
                    const chosen = saved.mcq[question.id]
                    const answered = chosen !== undefined
                    const optClass = answered
                      ? i === question.correctIndex
                        ? 'btn-good'
                        : i === chosen
                          ? 'btn-bad'
                          : ''
                      : ''
                    return (
                      <button
                        key={i}
                        type="button"
                        className={optClass}
                        disabled={!ready}
                        aria-pressed={chosen === i}
                        onClick={() =>
                          store({ mcq: { ...saved.mcq, [question.id]: i } })
                        }
                      >
                        {String.fromCharCode(65 + i)}. {option}
                        {answered && i === question.correctIndex
                          ? ' ✓'
                          : answered && i === chosen
                            ? ' ✗'
                            : ''}
                      </button>
                    )
                  })}
                </div>
                {saved.mcq[question.id] !== undefined && (
                  <>
                    <div className="recall-explanation" role="status">
                      <strong>
                        {saved.mcq[question.id] === question.correctIndex
                          ? 'Đúng'
                          : 'Sai'}{' '}
                        · Đáp án{' '}
                        {String.fromCharCode(65 + question.correctIndex)}
                      </strong>
                      <p>Giải thích slide 2026: {question.explanation}</p>
                    </div>
                    <div className="actions">
                      <button
                        type="button"
                        onClick={() => {
                          const nextMcq = { ...saved.mcq }
                          delete nextMcq[question.id]
                          store({ mcq: nextMcq })
                        }}
                      >
                        Làm lại câu này
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <p>Không có câu sai trong chương này.</p>
            )}
          </>
        )}

        {mode === 3 && (
          <>
            {table ? (
              <>
                <label>
                  Chọn bảng
                  <select
                    value={tableIndex}
                    onChange={(e) => {
                      setTableIndex(Number(e.target.value))
                      setCells({})
                    }}
                  >
                    {chapter.tables.map((item, i) => (
                      <option key={item.id} value={i}>
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="actions">
                  <button
                    type="button"
                    onClick={() => {
                      setHidden(true)
                      setCells({})
                    }}
                  >
                    Che toàn bộ ô giá trị
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHidden(false)
                      setCells({})
                    }}
                  >
                    Mở tất cả
                  </button>
                </div>
                <div
                  className="recall-table-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Bảng so sánh cuộn ngang"
                >
                  <table>
                    <caption>{table.title}</caption>
                    <thead>
                      <tr>
                        {table.headers.map((header, i) => (
                          <th scope="col" key={i}>
                            <Html value={header} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.rows.map((row, r) => (
                        <tr key={r}>
                          {row.map((cell, c) =>
                            c === 0 ? (
                              <th scope="row" key={c}>
                                <Html value={cell} />
                              </th>
                            ) : (
                              <td key={c}>
                                <button
                                  type="button"
                                  aria-label={`Hàng ${r + 1}, cột ${c + 1}: ${hidden !== !!cells[`${r}:${c}`] ? 'mở ô' : 'che ô'}`}
                                  onClick={() =>
                                    setCells({
                                      ...cells,
                                      [`${r}:${c}`]: !cells[`${r}:${c}`],
                                    })
                                  }
                                >
                                  {hidden !== !!cells[`${r}:${c}`] ? (
                                    '[ ____ ]'
                                  ) : (
                                    <Html value={cell} />
                                  )}
                                </button>
                              </td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p>Chương này chưa có bảng so sánh.</p>
            )}
          </>
        )}
      </section>
    </main>
  )
}
