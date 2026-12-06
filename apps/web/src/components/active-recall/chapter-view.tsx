'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  sanitizeRecallHtml,
  type ActiveRecallChapter,
} from '../../data/active-recall/vsks1'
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
function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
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
  const [clozeIndex, setClozeIndex] = useState(0)
  const [clozeOpen, setClozeOpen] = useState(false)
  const [typed, setTyped] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const [mcqIndex, setMcqIndex] = useState(0)
  const [wrongOnly, setWrongOnly] = useState(false)
  const [tableIndex, setTableIndex] = useState(0)
  const [hidden, setHidden] = useState(true)
  const [cells, setCells] = useState<Record<string, boolean>>({})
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
  const essay = essays.find((item) => item.id === essayId) ?? essays[0]
  const cloze = chapter.clozeCards[clozeIndex]
  const questions = chapter.mcqs.filter(
    (q) =>
      !wrongOnly ||
      (saved.mcq[q.id] !== undefined && saved.mcq[q.id] !== q.correctIndex),
  )
  const question = questions[mcqIndex] ?? questions[0]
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
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      setSeconds(Math.max(0, seconds - 1))
      if (seconds <= 1) setRunning(false)
    }, 1000)
    return () => clearTimeout(timer)
  }, [running, seconds])
  useEffect(() => {
    if (mode !== 2) return
    function keydown(event: KeyboardEvent) {
      if (
        event.target instanceof HTMLElement &&
        (event.target.matches('input,textarea,select,button,a') ||
          event.target.isContentEditable)
      )
        return
      if (event.altKey || event.ctrlKey || event.metaKey) return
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
                <label>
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
                        {item.title}
                      </option>
                    ))}
                  </select>
                </label>
                <h3>{essay.title}</h3>
                <Html value={essay.promptHtml} />
                <div className="recall-toolbar">
                  <span>Mục tiêu {essay.targetMinutes} phút</span>
                  <span role="timer" aria-label="Đồng hồ mục tiêu">
                    {String(Math.floor(seconds / 60)).padStart(2, '0')}:
                    {String(seconds % 60).padStart(2, '0')}
                  </span>
                  <button
                    onClick={() => {
                      if (!running && !seconds)
                        setSeconds(essay.targetMinutes * 60)
                      setRunning(!running)
                    }}
                  >
                    {running ? 'Tạm dừng' : 'Bắt đầu đồng hồ'}
                  </button>
                </div>
                <label>
                  Nháp tự luận · tự lưu
                  <textarea
                    rows={8}
                    disabled={!ready}
                    value={saved.drafts[essay.id] ?? ''}
                    onChange={(e) =>
                      store({
                        drafts: { ...saved.drafts, [essay.id]: e.target.value },
                      })
                    }
                    placeholder="Viết những gì bạn nhớ trước khi mở đáp án…"
                  />
                </label>
                <div className="actions">
                  <button
                    className="primary"
                    onClick={() => setReveal(Math.min(2, reveal + 1))}
                  >
                    {reveal === 0 ? 'Lật gợi ý khung' : 'Mở đáp án chuẩn'}
                  </button>
                  {reveal > 0 && (
                    <button onClick={() => setReveal(0)}>Che đáp án</button>
                  )}
                </div>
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
              </>
            ) : (
              <p>Chưa có câu trong bộ lọc này. Hãy chọn Tất cả để ôn tiếp.</p>
            )}
          </>
        )}
        {mode === 1 && cloze && (
          <>
            <label>
              Chọn thẻ điền khuyết
              <select
                value={clozeIndex}
                onChange={(e) => {
                  setClozeIndex(Number(e.target.value))
                  setClozeOpen(false)
                  setTyped([])
                  setChecked(false)
                }}
              >
                {chapter.clozeCards.map((card, i) => (
                  <option key={card.id} value={i}>
                    {i + 1}. {card.lead}
                  </option>
                ))}
              </select>
            </label>
            <h3>{cloze.lead}</h3>
            <div className="cloze-prompt">
              <Html value={cloze.promptHtml} />
            </div>
            <button
              onClick={() => setClozeOpen(!clozeOpen)}
              aria-expanded={clozeOpen}
            >
              Chạm để lật
            </button>
            {cloze.answers.map((answer, i) => (
              <div key={i}>
                <label>
                  Ô trống {i + 1}
                  <input
                    value={typed[i] ?? ''}
                    onChange={(e) => {
                      const next = [...typed]
                      next[i] = e.target.value
                      setTyped(next)
                      setChecked(false)
                    }}
                  />
                </label>
                {(checked || clozeOpen) && (
                  <p>
                    {checked &&
                      (normalize(typed[i] ?? '') === normalize(answer)
                        ? '✓ Khớp · '
                        : 'Chưa khớp · ')}
                    {answer}
                  </p>
                )}
              </div>
            ))}
            <div className="actions">
              <button onClick={() => setChecked(true)}>Gõ kiểm tra</button>
              <button
                disabled={!ready}
                aria-pressed={saved.cloze[cloze.id] === true}
                onClick={() =>
                  store({ cloze: { ...saved.cloze, [cloze.id]: true } })
                }
              >
                Nhớ
              </button>
              <button
                disabled={!ready}
                aria-pressed={saved.cloze[cloze.id] === false}
                onClick={() =>
                  store({ cloze: { ...saved.cloze, [cloze.id]: false } })
                }
              >
                Quên
              </button>
            </div>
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
            <p>
              Phím 1–4 chọn đáp án · ← / → chuyển câu (khi con trỏ ở ngoài ô
              nhập).
            </p>
            {question ? (
              <>
                <h3>
                  Câu {questions.indexOf(question) + 1} / {questions.length} ·{' '}
                  {question.topic}
                </h3>
                <p>{question.question}</p>
                <div className="recall-options">
                  {question.options.map((option, i) => (
                    <button
                      key={i}
                      disabled={!ready}
                      aria-pressed={saved.mcq[question.id] === i}
                      onClick={() =>
                        store({ mcq: { ...saved.mcq, [question.id]: i } })
                      }
                    >
                      {String.fromCharCode(65 + i)}. {option}
                    </button>
                  ))}
                </div>
                {saved.mcq[question.id] !== undefined && (
                  <div className="recall-explanation" role="status">
                    <strong>
                      {saved.mcq[question.id] === question.correctIndex
                        ? 'Đúng'
                        : 'Sai'}{' '}
                      · Đáp án {String.fromCharCode(65 + question.correctIndex)}
                    </strong>
                    <p>Giải thích slide 2026: {question.explanation}</p>
                  </div>
                )}
                <div className="actions">
                  <button
                    disabled={mcqIndex === 0}
                    onClick={() => setMcqIndex(Math.max(0, mcqIndex - 1))}
                  >
                    ← Câu trước
                  </button>
                  <button
                    disabled={mcqIndex >= questions.length - 1}
                    onClick={() =>
                      setMcqIndex(Math.min(questions.length - 1, mcqIndex + 1))
                    }
                  >
                    Câu tiếp →
                  </button>
                </div>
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
                    onClick={() => {
                      setHidden(true)
                      setCells({})
                    }}
                  >
                    Che toàn bộ ô giá trị
                  </button>
                  <button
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
                                  aria-label={`Hàng ${r + 1}, cột ${c + 1}: ${hidden !== !!cells[`${r}:${c}`] ? 'mở ô' : 'che ô'}`}
                                  onClick={() =>
                                    setCells({
                                      ...cells,
                                      [`${r}:${c}`]: !cells[`${r}:${c}`],
                                    })
                                  }
                                >
                                  {hidden !== !!cells[`${r}:${c}`] ? (
                                    'Chạm để lật'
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
