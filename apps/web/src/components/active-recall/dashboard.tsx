'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  ACTIVE_RECALL_CHAPTERS,
  sanitizeRecallHtml,
  type ActiveRecallEssay,
} from '../../data/active-recall/vsks1'
import { computeCourseStats, parseImportedProgress } from './storage'
import { useProgress } from './use-progress'

export function RecallDashboard() {
  const { progress, update, ready, error } = useProgress()
  const stats = computeCourseStats(ACTIVE_RECALL_CHAPTERS, progress)
  const [message, setMessage] = useState('')
  const [priority, setPriority] = useState(false)
  const [exam, setExam] = useState<ActiveRecallEssay[]>([])
  const [deadline, setDeadline] = useState(0)
  const [remaining, setRemaining] = useState(3600)
  const [finished, setFinished] = useState(false)
  const [marks, setMarks] = useState<Record<string, boolean>>({})
  useEffect(() => {
    if (!deadline || finished) return
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setRemaining(seconds)
      if (!seconds) setFinished(true)
    }
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [deadline, finished])
  function startExam() {
    setExam(
      ACTIVE_RECALL_CHAPTERS.map((chapter) => {
        const preferred = chapter.essays.filter(
          (essay) => !priority || essay.priority === 1,
        )
        const pool = preferred.length ? preferred : chapter.essays
        return pool[Math.floor(Math.random() * pool.length)]!
      }),
    )
    setMarks({})
    setRemaining(3600)
    setDeadline(Date.now() + 3600000)
    setFinished(false)
  }
  function exportProgress() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(progress, null, 2)], {
        type: 'application/json',
      }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'vskst1_k80_progress_v1.json'
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <main id="main-content" className="workspace recall-workspace">
      <section className="recall-intro" data-enter>
        <p className="eyebrow">VSKS 1 · K80 · 2026</p>
        <h1>
          Nhớ từng ý.
          <br />
          Vững từng chương.
        </h1>
        <p>
          Tự viết trước, đối chiếu sau. Ôn 5 cụm chương bằng barème, điền
          khuyết, trắc nghiệm và bảng so sánh.
        </p>
        <div className="recall-progress">
          <strong>
            {stats.knownRubricItems} / {stats.totalRubricItems} ý
          </strong>
          <span>đã nhớ · {stats.rubricPercent}%</span>
          <progress
            aria-label="Tiến độ toàn môn"
            value={stats.knownRubricItems}
            max={stats.totalRubricItems}
          />
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
      <section aria-labelledby="chapters-heading">
        <div className="section-heading">
          <h2 id="chapters-heading">5 chương để ôn tập</h2>
          <span>135 câu trắc nghiệm</span>
        </div>
        <div className="recall-chapters">
          {ACTIVE_RECALL_CHAPTERS.map((chapter, i) => (
            <Link
              className="recall-chapter"
              key={chapter.code}
              href={`/active-recall/${chapter.slug}`}
            >
              <span className="eyebrow">
                0{i + 1} · {chapter.essayCount} câu tự luận
              </span>
              <h3>{chapter.title}</h3>
              <p>{chapter.subtitle}</p>
              <div className="recall-chapter-foot">
                <span>
                  {stats.byChapter[chapter.code]?.knownRubricItems} /{' '}
                  {stats.byChapter[chapter.code]?.totalRubricItems} ý
                </span>
                <strong>Ôn chương →</strong>
              </div>
            </Link>
          ))}
        </div>
      </section>
      <section className="panel recall-exam" aria-labelledby="exam-heading">
        <p className="eyebrow">VIẾT TRONG ĐIỀU KIỆN THI</p>
        <h2 id="exam-heading">Thi thử 5 câu / 60 phút = 10,0 đ</h2>
        <p>
          Mỗi cụm chương bốc một câu. Tự đối chiếu 40 mốc theo barème: 8 + 8 + 6
          + 9 + 9 ý, mỗi mốc 0,25 đ.
        </p>
        <label className="check-row">
          <input
            type="checkbox"
            checked={priority}
            onChange={(e) => setPriority(e.target.checked)}
          />
          Ưu tiên 1
        </label>
        <button className="primary" onClick={startExam}>
          {exam.length ? 'Tạo đề mới' : 'Tạo đề thi thử'}
        </button>
        {exam.length > 0 && (
          <>
            <div
              className="recall-timer"
              role="timer"
              aria-label="Thời gian còn lại"
            >
              {String(Math.floor(remaining / 60)).padStart(2, '0')}:
              {String(remaining % 60).padStart(2, '0')}
            </div>
            {!finished && (
              <button onClick={() => setFinished(true)}>
                Kết thúc và tự chấm
              </button>
            )}
            {finished && (
              <p role="status" className="score">
                {(Object.values(marks).filter(Boolean).length * 0.25).toFixed(
                  2,
                )}{' '}
                / 10,0 đ
              </p>
            )}
            {exam.map((essay, i) => (
              <article className="recall-exam-question" key={essay.id}>
                <h3>
                  Câu {i + 1} · {essay.title}
                </h3>
                <div
                  dangerouslySetInnerHTML={{
                    __html: sanitizeRecallHtml(essay.promptHtml),
                  }}
                />
                <label>
                  Nháp câu {i + 1}
                  <textarea
                    key={`${deadline}-${essay.id}`}
                    disabled={finished}
                    rows={6}
                  />
                </label>
                {finished && (
                  <>
                    <div
                      dangerouslySetInnerHTML={{
                        __html: sanitizeRecallHtml(
                          essay.rubricItems
                            .map((item) => `<p>${item.bodyHtml}</p>`)
                            .join(''),
                        ),
                      }}
                    />
                    {essay.rubricItems.map((item, mark) => (
                      <label className="check-row" key={mark}>
                        <input
                          type="checkbox"
                          checked={!!marks[`${i}:${mark}`]}
                          onChange={(e) =>
                            setMarks({
                              ...marks,
                              [`${i}:${mark}`]: e.target.checked,
                            })
                          }
                        />
                        Mốc {mark + 1} · {item.lead} · 0,25 đ
                      </label>
                    ))}
                  </>
                )}
              </article>
            ))}
          </>
        )}
      </section>
      <section className="recall-transfer">
        <h2>Bản sao tiến độ</h2>
        <p>
          Tiến độ lưu trên trình duyệt này. Xuất JSON để chuyển sang thiết bị
          khác; nhập sẽ thay tiến độ hiện tại.
        </p>
        <div className="actions">
          <button disabled={!ready} onClick={exportProgress}>
            Xuất JSON
          </button>
          <label className="file-button">
            Nhập JSON
            <input
              type="file"
              accept="application/json,.json"
              disabled={!ready}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                if (file.size > 5000000) {
                  setMessage('Tệp quá lớn (tối đa 5 MB).')
                  return
                }
                try {
                  const parsed = parseImportedProgress(await file.text())
                  if (!parsed) {
                    setMessage(
                      'JSON không hợp lệ. Tiến độ hiện tại được giữ nguyên.',
                    )
                    return
                  }
                  update(parsed)
                  setMessage('Đã nhập tiến độ.')
                } catch {
                  setMessage('Không đọc được tệp.')
                }
                e.target.value = ''
              }}
            />
          </label>
        </div>
        <p role="status">{message}</p>
      </section>
    </main>
  )
}
