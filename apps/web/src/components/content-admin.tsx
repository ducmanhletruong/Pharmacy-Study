'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { canView, type Audience } from '@pharmacy/core/audience'
import type { QuestionType } from '@pharmacy/api-contract'

type Status =
  'draft' | 'verified' | 'approved' | 'under_review' | 'hidden' | 'retired'
type Choice = {
  label: 'A' | 'B' | 'C' | 'D'
  text: string
  is_correct: boolean
}
type Source = {
  id: string
  title: string
  locator: string
  license: string
  review_status: 'pending' | 'approved' | 'rejected'
}
type ManagedSource = Source & {
  audience: Audience
  audience_rights_basis: string | null
}
type Invitation = { email: string; joined: boolean; revoked: boolean }
const audienceLabels = {
  owner_only: 'Chỉ chủ sở hữu',
  class: 'Lớp được mời',
  public: 'Công khai',
} satisfies Record<Audience, string>
type Report = {
  id: string
  question_id?: string
  reason: string
  note?: string | null
  status: string
}
type Question = {
  id: string
  subject: string
  status: Status
  version: number
  type: QuestionType
  stem: string
}
type Topic = { id: string; code: string; title: string; children: Topic[] }
type Detail = Omit<Question, 'stem'> & {
  revision: {
    id: string
    stem: string
    explanation: string
    difficulty: 1 | 2 | 3
    choices: Choice[]
    topic_codes: string[]
    sources: Source[]
    accepted_answers?: string[]
    visual: unknown
    assets: { id: string; url: string; alt_text: string; mime: string }[]
  }
  history: { id: string; rev_no?: number; stem?: string; created_at?: string }[]
  reports: Report[]
}
type ImportResult = {
  import_id: string
  status: string
  counts: { created: number; duplicates: number }
  report: { near_duplicates?: unknown[] }
}
const statusLabels: Record<Status, string> = {
  draft: 'Bản nháp',
  verified: 'Đã xác minh',
  approved: 'Đã duyệt',
  under_review: 'Cần xem lại',
  hidden: 'Đã ẩn',
  retired: 'Ngừng sử dụng',
}
const transitions: Record<Status, Status[]> = {
  draft: ['verified'],
  verified: ['approved'],
  approved: ['under_review', 'hidden', 'retired'],
  under_review: ['approved', 'hidden'],
  hidden: ['approved', 'retired'],
  retired: [],
}
const reasonLabels: Record<string, string> = {
  wrong_answer: 'Đáp án chưa đúng',
  ambiguous: 'Câu hỏi chưa rõ',
  typo: 'Lỗi chính tả',
  bad_image: 'Hình ảnh có vấn đề',
  other: 'Vấn đề khác',
}
const reportLabels: Record<string, string> = {
  open: 'Chưa xử lý',
  accepted: 'Đã xác nhận lỗi',
  rejected: 'Không xác nhận lỗi',
  resolved: 'Đã khắc phục',
}
const reviewLabels = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, init)
  const value = await response.json()
  if (!response.ok)
    throw new Error(
      value.error?.message ?? 'Không thể xử lý yêu cầu. Vui lòng thử lại.',
    )
  return value
}
const patch = (value: unknown): RequestInit => ({
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
})
function flattenTopics(
  items: Topic[],
  depth = 0,
): { id: string; code: string; title: string }[] {
  return items.flatMap((item) => [
    {
      id: item.id,
      code: item.code,
      title: `${'— '.repeat(depth)}${item.title}`,
    },
    ...flattenTopics(item.children, depth + 1),
  ])
}

function SourceAudience({
  source,
  busy,
  save,
}: {
  source: ManagedSource
  busy: boolean
  save: (
    source: ManagedSource,
    audience: Audience,
    basis: string,
  ) => Promise<void>
}) {
  const [audience, setAudience] = useState(source.audience)
  const [basis, setBasis] = useState('')
  const widening = !canView(audience, source.audience)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void save(source, audience, basis)
      }}
    >
      {source.audience_rights_basis && (
        <p>Căn cứ hiện tại: {source.audience_rights_basis}</p>
      )}
      <label>
        Phạm vi xem nguồn {source.title}
        <select
          value={audience}
          onChange={(event) => setAudience(event.target.value as Audience)}
        >
          {Object.entries(audienceLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {widening && (
        <label>
          Căn cứ quyền chia sẻ
          <input
            value={basis}
            required
            maxLength={1000}
            onChange={(event) => setBasis(event.target.value)}
          />
        </label>
      )}
      <button
        disabled={
          busy ||
          audience === source.audience ||
          (widening && (!basis.trim() || source.review_status !== 'approved'))
        }
      >
        {widening ? 'Xác nhận mở phạm vi' : 'Lưu phạm vi'}
      </button>
    </form>
  )
}

export function ContentAdmin() {
  const [questions, setQuestions] = useState<Question[]>([])
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([])
  const [subjects, setSubjects] = useState<{ code: string; name: string }[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [sources, setSources] = useState<ManagedSource[]>([])
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([])
  const [pendingSourcesOnly, setPendingSourcesOnly] = useState(false)
  const eligibleQuestionIds = questions
    .filter(
      (question) =>
        question.status === 'draft' || question.status === 'verified',
    )
    .map((question) => question.id)
  const selectedQIds = eligibleQuestionIds.filter((id) =>
    selectedQuestionIds.includes(id),
  )
  const allQuestionsSelected =
    eligibleQuestionIds.length > 0 &&
    selectedQIds.length === eligibleQuestionIds.length
  const pendingSources = sources.filter(
    (source) => source.review_status === 'pending',
  )
  const eligibleSourceIds = pendingSources
    .filter((source) => source.license.trim())
    .map((source) => source.id)
  const selectedIds = eligibleSourceIds.filter((id) =>
    selectedSourceIds.includes(id),
  )
  const allSourcesSelected =
    eligibleSourceIds.length > 0 &&
    selectedIds.length === eligibleSourceIds.length
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [reports, setReports] = useState<Report[]>([])
  const [detail, setDetail] = useState<Detail | null>(null)
  const [filters, setFilters] = useState({
    subject: '',
    topic: '',
    status: '',
    type: 'mcq',
  })
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [upload, setUpload] = useState<File | null>(null)
  const [imported, setImported] = useState<ImportResult | null>(null)
  const mounted = useRef(true)
  useEffect(
    () => () => {
      mounted.current = false
    },
    [],
  )
  const loadQuestions = useCallback(
    async (after?: string) => {
      const query = new URLSearchParams({ limit: '30' })
      for (const [key, value] of Object.entries(filters))
        if (value) query.set(key, value)
      if (after) query.set('cursor', after)
      const value = await api<{
        items: Question[]
        next_cursor: string | null
      }>(`/admin/questions?${query}`)
      if (mounted.current) {
        setQuestions((previous) =>
          after ? [...previous, ...value.items] : value.items,
        )
        if (!after) setSelectedQuestionIds([])
        setCursor(value.next_cursor)
      }
    },
    [filters],
  )
  const loadShared = useCallback(async () => {
    const outcomes = await Promise.allSettled([
      api<{ items: ManagedSource[] }>('/admin/sources').then((value) => {
        if (mounted.current) {
          setSources(value.items)
          setSelectedSourceIds((previous) =>
            previous.filter((id) =>
              value.items.some(
                (source) =>
                  source.id === id &&
                  source.review_status === 'pending' &&
                  source.license.trim(),
              ),
            ),
          )
        }
      }),
      api<{ items: Invitation[] }>('/admin/invitations').then((value) => {
        if (mounted.current) setInvitations(value.items)
      }),
      api<{ items: Report[] }>('/admin/reports?status=open').then((value) => {
        if (mounted.current) setReports(value.items)
      }),
      api<{ items: { code: string; name: string }[] }>('/subjects').then(
        (value) => {
          if (mounted.current) setSubjects(value.items)
        },
      ),
    ])
    const failed = outcomes.find((outcome) => outcome.status === 'rejected')
    if (failed?.status === 'rejected') throw failed.reason
  }, [])
  const initialLoad = useRef(loadQuestions)
  useEffect(() => {
    mounted.current = true
    Promise.allSettled([initialLoad.current(), loadShared()]).then(
      (outcomes) => {
        const failed = outcomes.find((outcome) => outcome.status === 'rejected')
        if (mounted.current && failed?.status === 'rejected')
          setError((failed.reason as Error).message)
        if (mounted.current) setBusy(false)
      },
    )
  }, [loadShared])
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (reason) {
      if (mounted.current) setError((reason as Error).message)
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  async function openQuestion(id: string) {
    await run(async () => {
      const value = await api<Detail>(`/admin/questions/${id}`)
      if (mounted.current) setDetail(value)
    })
  }
  async function changeSubject(subject: string) {
    setFilters({ ...filters, subject, topic: '' })
    setTopics([])
    if (subject)
      await run(async () => {
        const value = await api<{ items: Topic[] }>(
          `/subjects/${encodeURIComponent(subject)}/topics`,
        )
        if (mounted.current) setTopics(value.items)
      })
  }
  async function updateQuestion(value: {
    status?: Status
    revision?: unknown
  }) {
    if (!detail) return
    await run(async () => {
      const saved = await api<Detail>(
        `/admin/questions/${detail.id}`,
        patch({ expected_version: detail.version, ...value }),
      )
      if (mounted.current) {
        setDetail(saved)
        setMessage(
          value.revision
            ? 'Đã lưu bản sửa. Câu hỏi trở về bản nháp để duyệt lại.'
            : 'Đã cập nhật trạng thái câu hỏi.',
        )
      }
      await loadQuestions()
    })
  }
  async function approveQuestionBatch(idsToApprove: string[]) {
    let approved = 0
    let skipped = 0
    let processed = 0
    try {
      for (let offset = 0; offset < idsToApprove.length; offset += 200) {
        const ids = idsToApprove.slice(offset, offset + 200)
        const result = await api<{
          approved_count: number
          skipped_count: number
        }>('/admin/questions', patch({ approve_question_ids: ids }))
        approved += result.approved_count
        skipped += result.skipped_count
        processed += ids.length
        if (mounted.current) {
          setSelectedQuestionIds((previous) =>
            previous.filter((id) => !ids.includes(id)),
          )
          setMessage(`Đang duyệt: ${approved}/${idsToApprove.length} câu...`)
        }
      }
    } finally {
      if (processed > 0 && mounted.current)
        setMessage(
          `Đã duyệt ${approved} câu hỏi.` +
            (skipped
              ? ` Bỏ qua ${skipped} câu đã đổi trạng thái hoặc có nguồn chưa được duyệt.`
              : ''),
        )
      await Promise.all([
        loadQuestions(),
        detail
          ? api<Detail>(`/admin/questions/${detail.id}`).then((value) => {
              if (mounted.current) setDetail(value)
            })
          : undefined,
      ])
    }
  }
  async function approveSelectedQuestions() {
    await run(async () => {
      await approveQuestionBatch(selectedQIds)
    })
  }
  async function approveAllFilteredQuestions() {
    await run(async () => {
      const targetStatuses: Status[] =
        filters.status === 'draft' || filters.status === 'verified'
          ? [filters.status]
          : ['verified', 'draft']
      const allIds: string[] = []
      for (const status of targetStatuses) {
        let nextCursor: string | null = null
        do {
          const query = new URLSearchParams({ limit: '100', status })
          if (filters.subject) query.set('subject', filters.subject)
          if (filters.topic) query.set('topic', filters.topic)
          if (filters.type) query.set('type', filters.type)
          if (nextCursor) query.set('cursor', nextCursor)
          const page = await api<{
            items: Question[]
            next_cursor: string | null
          }>(`/admin/questions?${query}`)
          for (const item of page.items) allIds.push(item.id)
          nextCursor = page.next_cursor
        } while (nextCursor)
      }
      if (!allIds.length) {
        if (mounted.current)
          setMessage('Không có câu hỏi chờ duyệt nào phù hợp bộ lọc.')
        return
      }
      await approveQuestionBatch(allIds)
    })
  }
  async function importFile(event: FormEvent) {
    event.preventDefault()
    if (!upload) return
    await run(async () => {
      const data = new FormData()
      data.set('bundle', upload)
      const result = await api<ImportResult>('/admin/imports', {
        method: 'POST',
        body: data,
      })
      if (mounted.current) {
        setImported(result)
        setMessage(
          result.status === 'already_imported'
            ? 'Tệp này đã được nhập trước đó.'
            : 'Đã nhập câu hỏi ở trạng thái bản nháp.',
        )
      }
      await Promise.all([loadQuestions(), loadShared()])
    })
  }
  async function reviewSource(
    source: Source,
    review_status: Source['review_status'],
  ) {
    await run(async () => {
      await api('/admin/sources', patch({ id: source.id, review_status }))
      await Promise.all([loadQuestions(), loadShared()])
      if (detail) {
        const value = await api<Detail>(`/admin/questions/${detail.id}`)
        if (mounted.current) setDetail(value)
      }
      if (mounted.current) setMessage('Đã cập nhật đánh giá nguồn tài liệu.')
    })
  }
  async function reviewSelectedSources() {
    await run(async () => {
      let approved = 0
      let skipped = 0
      let processed = 0
      try {
        for (let offset = 0; offset < selectedIds.length; offset += 200) {
          const ids = selectedIds.slice(offset, offset + 200)
          const result = await api<{
            approved_count: number
            skipped_count: number
          }>('/admin/sources', patch({ approve_pending_ids: ids }))
          approved += result.approved_count
          skipped += result.skipped_count
          processed += ids.length
          if (mounted.current)
            setSelectedSourceIds((previous) =>
              previous.filter((id) => !ids.includes(id)),
            )
        }
      } finally {
        if (processed > 0 && mounted.current)
          setMessage(
            `Đã duyệt ${approved} nguồn.` +
              (skipped
                ? ` Bỏ qua ${skipped} nguồn đã đổi trạng thái hoặc thiếu thông tin quyền sử dụng.`
                : ''),
          )
        await Promise.all([
          loadShared(),
          detail
            ? api<Detail>(`/admin/questions/${detail.id}`).then((value) => {
                if (mounted.current) setDetail(value)
              })
            : undefined,
        ])
      }
    })
  }
  async function changeAudience(
    source: ManagedSource,
    audience: Audience,
    rightsBasis: string,
  ) {
    await run(async () => {
      await api(
        '/admin/sources',
        patch({
          id: source.id,
          audience,
          expected_audience: source.audience,
          ...(rightsBasis.trim() ? { rights_basis: rightsBasis.trim() } : {}),
        }),
      )
      await Promise.all([loadQuestions(), loadShared()])
      if (mounted.current) setMessage('Đã cập nhật phạm vi xem nguồn.')
    })
  }
  async function changeInvitation(email: string, action: 'invite' | 'revoke') {
    await run(async () => {
      await api('/admin/invitations', patch({ email, action }))
      await loadShared()
      if (mounted.current) {
        if (action === 'invite') setInviteEmail('')
        setMessage(
          action === 'invite' ? 'Đã lưu lời mời.' : 'Đã thu hồi quyền lớp.',
        )
      }
    })
  }
  async function resolveReport(report: Report, status: string, note: string) {
    await run(async () => {
      await api(
        `/admin/reports/${report.id}`,
        patch({ status, ...(note.trim() ? { note: note.trim() } : {}) }),
      )
      await loadShared()
      if (detail) {
        const value = await api<Detail>(`/admin/questions/${detail.id}`)
        if (mounted.current) setDetail(value)
      }
      if (mounted.current)
        setMessage(
          'Đã lưu kết quả xử lý báo lỗi. Hãy kiểm tra câu hỏi trước khi cho sử dụng lại.',
        )
    })
  }
  return (
    <div className="content-admin" aria-busy={busy}>
      {error && (
        <div className="error" role="alert">
          {error}
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await Promise.all([loadQuestions(), loadShared()])
                if (detail)
                  setDetail(await api<Detail>(`/admin/questions/${detail.id}`))
              })
            }
          >
            Tải lại dữ liệu
          </button>
        </div>
      )}
      {message && (
        <p className="admin-message" role="status">
          {message}
        </p>
      )}
      <section className="panel" aria-labelledby="import-heading">
        <h2 id="import-heading">Nhập bộ câu hỏi</h2>
        <p>
          Chọn tệp bộ câu hỏi đã chuẩn bị. Nội dung mới cần được kiểm tra và
          duyệt trước khi học viên sử dụng.
        </p>
        <form onSubmit={importFile} className="admin-controls">
          <label>
            Tệp bộ câu hỏi
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              required
              onChange={(event) => setUpload(event.target.files?.[0] ?? null)}
            />
          </label>
          <button className="primary" disabled={busy || !upload}>
            Nhập bộ câu hỏi
          </button>
        </form>
        {imported && (
          <p role="status">
            Đã tạo {imported.counts.created} câu; trùng nội dung:{' '}
            {imported.counts.duplicates} câu.{' '}
            {(imported.report.near_duplicates?.length ?? 0) > 0 &&
              `${imported.report.near_duplicates!.length} câu có nội dung gần giống cần kiểm tra.`}
          </p>
        )}
      </section>
      <section className="panel" aria-labelledby="questions-heading">
        <h2 id="questions-heading">Ngân hàng câu hỏi</h2>
        <form
          className="admin-controls"
          onSubmit={(event) => {
            event.preventDefault()
            void run(async () => {
              await loadQuestions()
            })
          }}
        >
          <label>
            Môn học
            <select
              value={filters.subject}
              disabled={busy}
              onChange={(event) => void changeSubject(event.target.value)}
            >
              <option value="">Tất cả môn</option>
              {subjects.map((subject) => (
                <option key={subject.code} value={subject.code}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Chủ đề lọc
            <select
              value={filters.topic}
              disabled={busy || !filters.subject}
              onChange={(event) =>
                setFilters({ ...filters, topic: event.target.value })
              }
            >
              <option value="">Tất cả chủ đề</option>
              {flattenTopics(topics).map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trạng thái lọc
            <select
              value={filters.status}
              disabled={busy}
              onChange={(event) =>
                setFilters({ ...filters, status: event.target.value })
              }
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(statusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Loại câu
            <select
              value={filters.type}
              disabled={busy}
              onChange={(event) =>
                setFilters({ ...filters, type: event.target.value })
              }
            >
              <option value="mcq">Trắc nghiệm</option>
              <option value="name_from_structure">Danh pháp từ hình</option>
              <option value="image_hotspot">Chỉ bộ phận trên hình</option>
            </select>
          </label>
          <button className="secondary" disabled={busy}>
            Lọc câu hỏi
          </button>
        </form>
        <div className="admin-actions">
          <label>
            <input
              type="checkbox"
              checked={allQuestionsSelected}
              disabled={busy || !eligibleQuestionIds.length}
              onChange={(event) =>
                setSelectedQuestionIds(
                  event.target.checked ? eligibleQuestionIds : [],
                )
              }
            />{' '}
            Chọn tất cả câu chờ duyệt đang hiện ({eligibleQuestionIds.length})
          </label>
          <button
            type="button"
            className="secondary"
            disabled={busy || !selectedQIds.length}
            onClick={() => void approveSelectedQuestions()}
          >
            Duyệt {selectedQIds.length} câu đã chọn
          </button>
          <button
            type="button"
            className="primary"
            disabled={
              busy ||
              (filters.status !== '' &&
                filters.status !== 'draft' &&
                filters.status !== 'verified')
            }
            onClick={() => void approveAllFilteredQuestions()}
          >
            Duyệt tất cả câu chờ duyệt theo bộ lọc
          </button>
        </div>
        <ul className="admin-question-list">
          {questions.map((question) => (
            <li key={question.id}>
              {(question.status === 'draft' ||
                question.status === 'verified') && (
                <input
                  type="checkbox"
                  aria-label={`Chọn duyệt câu hỏi ${question.stem.slice(0, 60)}`}
                  checked={selectedQuestionIds.includes(question.id)}
                  disabled={busy}
                  onChange={(event) => {
                    const checked = event.target.checked
                    setSelectedQuestionIds((previous) =>
                      checked
                        ? [...previous, question.id]
                        : previous.filter((id) => id !== question.id),
                    )
                  }}
                />
              )}
              <button
                disabled={busy}
                onClick={() => void openQuestion(question.id)}
              >
                {question.stem}
              </button>
              <span>{statusLabels[question.status]}</span>
            </li>
          ))}
        </ul>
        {!questions.length && <p>Không có câu hỏi phù hợp với bộ lọc.</p>}
        {cursor && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await loadQuestions(cursor)
              })
            }
          >
            Xem thêm câu hỏi
          </button>
        )}
      </section>
      {detail && (
        <QuestionEditor
          key={`${detail.id}:${detail.version}`}
          detail={detail}
          busy={busy}
          onSave={updateQuestion}
        />
      )}
      <section className="panel" aria-labelledby="sources-heading">
        <h2 id="sources-heading">Duyệt nguồn tài liệu</h2>
        <p>
          Đối chiếu nguồn, vị trí trích dẫn và quyền sử dụng trước khi duyệt câu
          hỏi.
        </p>
        {sources.length > 0 && (
          <div className="admin-actions">
            <label>
              <input
                type="checkbox"
                checked={pendingSourcesOnly}
                disabled={busy}
                onChange={(event) =>
                  setPendingSourcesOnly(event.target.checked)
                }
              />{' '}
              Chỉ hiện nguồn chờ duyệt ({pendingSources.length})
            </label>
            <label>
              <input
                type="checkbox"
                checked={allSourcesSelected}
                disabled={busy || !eligibleSourceIds.length}
                onChange={(event) =>
                  setSelectedSourceIds(
                    event.target.checked ? eligibleSourceIds : [],
                  )
                }
              />{' '}
              Chọn tất cả nguồn đủ điều kiện ({eligibleSourceIds.length})
            </label>
            <button
              type="button"
              className="secondary"
              disabled={busy || !selectedIds.length}
              onClick={() => void reviewSelectedSources()}
            >
              Duyệt {selectedIds.length} nguồn đã chọn
            </button>
          </div>
        )}
        <ul className="admin-source-list">
          {(pendingSourcesOnly ? pendingSources : sources).map((source) => (
            <li key={source.id}>
              <h3>{source.title}</h3>
              <p>{source.locator}</p>
              <p>Quyền sử dụng: {source.license}</p>
              <p>{reviewLabels[source.review_status]}</p>
              {source.review_status === 'pending' && source.license.trim() && (
                <label>
                  <input
                    type="checkbox"
                    checked={selectedSourceIds.includes(source.id)}
                    disabled={busy}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setSelectedSourceIds((previous) =>
                        checked
                          ? [...previous, source.id]
                          : previous.filter((id) => id !== source.id),
                      )
                    }}
                  />{' '}
                  Chọn nguồn này để duyệt
                </label>
              )}
              <SourceAudience
                key={source.audience}
                source={source}
                busy={busy}
                save={changeAudience}
              />
              <div className="admin-actions">
                <button
                  disabled={busy || source.review_status === 'approved'}
                  onClick={() => void reviewSource(source, 'approved')}
                >
                  Duyệt nguồn {source.title}
                </button>
                <button
                  disabled={busy || source.review_status === 'rejected'}
                  onClick={() => void reviewSource(source, 'rejected')}
                >
                  Từ chối nguồn {source.title}
                </button>
              </div>
            </li>
          ))}
        </ul>
        {!sources.length && <p>Chưa có nguồn tài liệu.</p>}
        {sources.length > 0 && pendingSourcesOnly && !pendingSources.length && (
          <p>Không có nguồn nào đang chờ duyệt.</p>
        )}
      </section>
      <section className="panel" aria-labelledby="invitations-heading">
        <h2 id="invitations-heading">Thành viên lớp</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void changeInvitation(inviteEmail, 'invite')
          }}
        >
          <label>
            Email Google{' '}
            <input
              type="email"
              required
              maxLength={254}
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
            />
          </label>
          <button disabled={busy}>Lưu lời mời</button>
        </form>
        <ul>
          {invitations.map((item) => (
            <li key={item.email}>
              {item.email} ·{' '}
              {item.revoked
                ? 'Đã thu hồi'
                : item.joined
                  ? 'Đã tham gia'
                  : 'Chờ đăng nhập'}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void changeInvitation(
                    item.email,
                    item.revoked ? 'invite' : 'revoke',
                  )
                }
              >
                {item.revoked ? 'Mời lại' : 'Thu hồi'}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel" aria-labelledby="reports-heading">
        <h2 id="reports-heading">Báo lỗi cần xử lý</h2>
        {reports.map((report) => (
          <ReportResolution
            key={report.id}
            report={report}
            busy={busy}
            onResolve={resolveReport}
            onOpen={openQuestion}
          />
        ))}
        {!reports.length && <p>Không còn báo lỗi đang chờ.</p>}
      </section>
    </div>
  )
}

function QuestionEditor({
  detail,
  busy,
  onSave,
}: {
  detail: Detail
  busy: boolean
  onSave: (value: { status?: Status; revision?: unknown }) => Promise<void>
}) {
  const [stem, setStem] = useState(detail.revision.stem)
  const [explanation, setExplanation] = useState(detail.revision.explanation)
  const [difficulty, setDifficulty] = useState(detail.revision.difficulty)
  const [choices, setChoices] = useState(detail.revision.choices)
  const [acceptedNames, setAcceptedNames] = useState(
    (detail.revision.accepted_answers ?? []).join('\n'),
  )
  const [status, setStatus] = useState<Status | ''>('')
  async function edit(event: FormEvent) {
    event.preventDefault()
    await onSave({
      revision: {
        stem,
        explanation,
        difficulty,
        ...(detail.type === 'mcq'
          ? { choices }
          : { visual: detail.revision.visual }),
        topic_codes: detail.revision.topic_codes,
        sources: detail.revision.sources.map((source) => ({
          source_id: source.id,
          locator: source.locator,
        })),
        asset_ids: detail.revision.assets.map((asset) => asset.id),
        accepted_answers:
          detail.type === 'name_from_structure'
            ? acceptedNames
                .split(/\r?\n/u)
                .map((name) => name.trim())
                .filter(Boolean)
            : (detail.revision.accepted_answers ?? []),
      },
    })
  }
  return (
    <section className="panel admin-detail" aria-labelledby="detail-heading">
      <h2 id="detail-heading">Chi tiết câu hỏi</h2>
      <p>
        Trạng thái: <strong>{statusLabels[detail.status]}</strong> · Phiên bản{' '}
        {detail.version}
      </p>
      <form onSubmit={edit}>
        <fieldset disabled={busy}>
          <label>
            Nội dung câu hỏi
            <textarea
              required
              maxLength={20000}
              value={stem}
              onChange={(event) => setStem(event.target.value)}
            />
          </label>
          <label>
            Mức độ
            <select
              value={difficulty}
              onChange={(event) =>
                setDifficulty(Number(event.target.value) as 1 | 2 | 3)
              }
            >
              <option value={1}>Cơ bản</option>
              <option value={2}>Vận dụng</option>
              <option value={3}>Nâng cao</option>
            </select>
          </label>
          {detail.type === 'mcq' && (
            <fieldset>
              <legend>Các lựa chọn và đáp án đúng</legend>
              {choices.map((choice) => (
                <div className="admin-choice-edit" key={choice.label}>
                  <label>
                    Lựa chọn {choice.label}
                    <input
                      required
                      maxLength={4000}
                      value={choice.text}
                      onChange={(event) =>
                        setChoices(
                          choices.map((item) =>
                            item.label === choice.label
                              ? { ...item, text: event.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="correct-choice"
                      checked={choice.is_correct}
                      onChange={() =>
                        setChoices(
                          choices.map((item) => ({
                            ...item,
                            is_correct: item.label === choice.label,
                          })),
                        )
                      }
                    />
                    Đáp án đúng {choice.label}
                  </label>
                </div>
              ))}
            </fieldset>
          )}
          {detail.type === 'name_from_structure' && (
            <label>
              Tên được chấp nhận, mỗi tên một dòng. Dòng đầu là tên chuẩn.
              <textarea
                required
                value={acceptedNames}
                onChange={(event) => setAcceptedNames(event.target.value)}
              />
            </label>
          )}
          <label>
            Giải thích
            <textarea
              required
              maxLength={20000}
              value={explanation}
              onChange={(event) => setExplanation(event.target.value)}
            />
          </label>
          <p>
            Lưu bản sửa sẽ tạo phiên bản mới và đưa câu hỏi về bản nháp để duyệt
            lại.
          </p>
          <button className="primary">Lưu bản sửa</button>
        </fieldset>
      </form>
      <form
        className="admin-controls"
        onSubmit={(event) => {
          event.preventDefault()
          if (status) void onSave({ status })
        }}
      >
        <label>
          Trạng thái tiếp theo
          <select
            value={status}
            disabled={busy || !transitions[detail.status].length}
            onChange={(event) => setStatus(event.target.value as Status)}
            required
          >
            <option value="">Chọn trạng thái</option>
            {transitions[detail.status].map((value) => (
              <option key={value} value={value}>
                {statusLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <button className="secondary" disabled={busy || !status}>
          Cập nhật trạng thái
        </button>
      </form>
      <h3>Nguồn của câu hỏi</h3>
      <ul>
        {detail.revision.sources.map((source) => (
          <li key={`${source.id}:${source.locator}`}>
            {source.title} — {source.locator} (
            {reviewLabels[source.review_status]})
          </li>
        ))}
      </ul>
      {detail.revision.assets.map((asset) => (
        <figure key={asset.id}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset.url} alt={asset.alt_text} loading="lazy" />
          <figcaption>{asset.alt_text}</figcaption>
        </figure>
      ))}
      <h3>Lịch sử chỉnh sửa</h3>
      <ol>
        {detail.history.map((revision, index) => (
          <li key={revision.id}>
            Bản {revision.rev_no ?? index + 1}
            {revision.stem ? ` — ${revision.stem}` : ''}
          </li>
        ))}
      </ol>
      <h3>Báo lỗi của câu hỏi</h3>
      <ul>
        {detail.reports.map((report) => (
          <li key={report.id}>
            {reasonLabels[report.reason] ?? report.reason}:{' '}
            {report.note || 'Không có ghi chú'} ·{' '}
            {reportLabels[report.status] ?? report.status}
          </li>
        ))}
      </ul>
    </section>
  )
}
function ReportResolution({
  report,
  busy,
  onResolve,
  onOpen,
}: {
  report: Report
  busy: boolean
  onOpen: (id: string) => Promise<void>
  onResolve: (report: Report, status: string, note: string) => Promise<void>
}) {
  const [note, setNote] = useState('')
  const [status, setStatus] = useState('resolved')
  return (
    <form
      className="admin-report"
      onSubmit={(event) => {
        event.preventDefault()
        void onResolve(report, status, note)
      }}
    >
      <p>
        <strong>{reasonLabels[report.reason] ?? report.reason}</strong>:{' '}
        {report.note || 'Không có ghi chú'}
      </p>
      {report.question_id && (
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => void onOpen(report.question_id!)}
        >
          Xem câu hỏi được báo lỗi
        </button>
      )}
      <label>
        Kết quả xử lý
        <select
          value={status}
          disabled={busy}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="accepted">Xác nhận lỗi</option>
          <option value="rejected">Không xác nhận lỗi</option>
          <option value="resolved">Đã khắc phục</option>
        </select>
      </label>
      <label>
        Ghi chú xử lý
        <textarea
          value={note}
          maxLength={4000}
          disabled={busy}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <button className="secondary" disabled={busy}>
        Lưu xử lý báo lỗi
      </button>
    </form>
  )
}
