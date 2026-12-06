'use client'

import Link from 'next/link'
import { useState } from 'react'
import { normalizeClozeAnswer } from './active-recall/cloze-utils'
import { ThemeToggle } from './theme-toggle'

export interface LandingPageProps {
  signedIn?: boolean
}

const SUBJECTS = [
  {
    code: 'VSKS1',
    name: 'Vi sinh – Ký sinh 1',
    meta: '5 cụm chương K80 · Active Recall',
    description:
      '52 câu tự luận barème 0,25 đ, 336 thẻ điền khuyết inline, 135 câu trắc nghiệm và 35 bảng so sánh che ô.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="5" />
        <path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" />
      </svg>
    ),
  },
  {
    code: 'HPT1',
    name: 'Hóa phân tích 1',
    meta: 'Cân bằng · Chuẩn độ · Bài tính K79',
    description:
      'Bài tính pH dung dịch đệm, chuẩn độ acid–base, phức chất EDTA và độ tan kèm công thức KaTeX sắc nét.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M10 2v7.31L4.72 18.6A2 2 0 0 0 6.45 21.5h11.1a2 2 0 0 0 1.73-2.9L14 9.31V2" />
        <path d="M8.5 2h7" />
        <path d="M7 16h10" />
      </svg>
    ),
  },
  {
    code: 'HHC2',
    name: 'Hóa hữu cơ 2',
    meta: 'IUPAC · Dị vòng · Cấu trúc 2D',
    description:
      'Luyện gọi tên IUPAC hai chiều, hợp chất dị vòng, phân tử sinh học và nhận diện cấu trúc phân tử.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="12 2 20 7 20 17 12 22 4 17 4 7 12 2" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    code: 'GPSL',
    name: 'Giải phẫu – Sinh lý',
    meta: 'Hệ cơ quan · Hotspot 2D',
    description:
      'Hệ thống kiến thức giải phẫu và cơ chế sinh lý từng hệ cơ quan kết hợp bài tập định vị trực quan Hotspot 2D.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        <path d="M3.22 12H9.5l1.5-3 2 6 1.5-3h6.28" />
      </svg>
    ),
  },
  {
    code: 'KTCT',
    name: 'Kinh tế chính trị',
    meta: 'Hàng hóa · Giá trị thặng dư · Hội nhập',
    description:
      'Ôn tập trọng tâm từng chương với bộ câu hỏi trắc nghiệm phân loại theo chủ đề và phản hồi ngay sau khi làm.',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v18" />
        <path d="M5 7h14" />
        <path d="M3 14l2-7 2 7a2 2 0 0 1-4 0Z" />
        <path d="M17 14l2-7 2 7a2 2 0 0 1-4 0Z" />
        <path d="M8 21h8" />
      </svg>
    ),
  },
]

const WORKFLOWS = [
  {
    step: '01',
    title: 'Luyện tập theo chủ đề & tự lưu từng câu',
    body: 'Chọn học phần và nhánh chủ đề cần củng cố. Mọi lựa chọn được tự động lưu khi chuyển câu, nộp bài xong thấy ngay danh sách câu sai và giải thích.',
  },
  {
    step: '02',
    title: 'Thi thử bấm giờ & phân tích lỗ hổng',
    body: 'Mô phỏng áp lực phòng thi với đồng hồ đếm ngược, gắn cờ câu phân vân và bảng thống kê tỷ lệ đúng theo từng chủ đề để ôn lại đúng chỗ yếu.',
  },
  {
    step: '03',
    title: 'Active Recall VSKS 1 — điền khuyết ngay trong câu',
    body: 'Lật trực tiếp ô trống [ ____ ] hoặc gõ kiểm tra ngay trong dòng chữ mà không phải cuộn xuống dưới, kết hợp tự luận barème 0,25 đ và bảng che ô.',
  },
  {
    step: '04',
    title: 'Đề tự luận có khung ý & bẫy mất điểm',
    body: 'Viết nháp trên trình duyệt theo thời gian mục tiêu, mở lần lượt khung trả lời và đáp án chuẩn để tự chấm chính xác từng ý 0,25 điểm.',
  },
]

const HERO_CLOZE_ANSWERS = ['Varicella–Zoster', 'Herpesviridae'] as const
const HERO_MCQ_OPTIONS = [
  'pH = 3,76',
  'pH = 4,76',
  'pH = 5,76',
  'pH = 7,00',
] as const

export function LandingPage({ signedIn = false }: LandingPageProps) {
  const [previewTab, setPreviewTab] = useState<'cloze' | 'mcq'>('cloze')
  const [clozeMode, setClozeMode] = useState<'tap' | 'type'>('tap')
  const [flipped, setFlipped] = useState<[boolean, boolean]>([true, false])
  const [typed, setTyped] = useState<[string, string]>(['Varicella-Zoster', ''])
  const [checked, setChecked] = useState(false)
  const [mcqChoice, setMcqChoice] = useState<number | null>(1)

  const primaryHref = signedIn ? '/' : '/login'
  const primaryLabel = signedIn ? 'Mở không gian luyện tập' : 'Bắt đầu ôn thi'

  function toggleFlip(index: 0 | 1) {
    setFlipped((prev) => {
      const next: [boolean, boolean] = [...prev]
      next[index] = !next[index]
      return next
    })
  }

  return (
    <div className="lp-page">
      <a className="skip-link" href="#main-content">
        Đến nội dung chính
      </a>

      <header className="lp-header">
        <div className="lp-container lp-header-inner">
          <Link
            className="brand"
            href={primaryHref}
            aria-label="Pharmacy Study — trang chủ"
          >
            <span className="brand-symbol">P</span>Pharmacy<span>Study</span>
          </Link>

          <nav className="lp-nav" aria-label="Điều hướng giới thiệu">
            <a href="#mon-hoc">5 môn học</a>
            <a href="#che-do-hoc">Chế độ học</a>
            <a href="#active-recall">Thiết kế học tập</a>
          </nav>

          <div className="lp-header-actions">
            <ThemeToggle />
            <Link className="primary lp-btn-link" href={primaryHref}>
              {signedIn ? 'Vào học ngay' : 'Đăng nhập'}
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* HERO — First screen with live interactive product UI */}
        <section className="lp-hero" data-enter aria-labelledby="lp-hero-title">
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="eyebrow">
                PHARMACY STUDY · DÀNH CHO SINH VIÊN DƯỢC
              </p>
              <h1 id="lp-hero-title">
                Ôn thi 5 môn Dược đúng trọng tâm đề thi.
              </h1>
              <p className="lp-lead">
                Luyện trắc nghiệm có giải thích, thi thử bấm giờ, điền khuyết
                trực tiếp ngay trong câu và tự chấm tự luận theo barème 0,25
                điểm trong một giao diện sạch, tập trung.
              </p>

              <div className="lp-cta-group">
                <Link className="primary lp-btn-link" href={primaryHref}>
                  {primaryLabel}
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </Link>
                <a className="secondary lp-btn-link" href="#mon-hoc">
                  Xem 5 học phần
                </a>
              </div>

              <dl className="lp-metrics" aria-label="Quy mô học liệu tích hợp">
                <div>
                  <dt>Học phần chuyên ngành</dt>
                  <dd>5 môn</dd>
                </div>
                <div>
                  <dt>Mốc tự luận 0,25 đ</dt>
                  <dd>416 ý</dd>
                </div>
                <div>
                  <dt>Thẻ điền khuyết inline</dt>
                  <dd>336 thẻ</dd>
                </div>
              </dl>
            </div>

            {/* Real Interactive Product Preview (app-frame) */}
            <div
              className="lp-app-frame"
              aria-label="Trải nghiệm thử giao diện làm bài Pharmacy Study"
            >
              <div className="lp-frame-bar">
                <div className="lp-frame-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div
                  className="lp-frame-tabs"
                  role="tablist"
                  aria-label="Chọn giao diện dùng thử"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === 'cloze'}
                    onClick={() => setPreviewTab('cloze')}
                  >
                    Điền khuyết inline
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={previewTab === 'mcq'}
                    onClick={() => setPreviewTab('mcq')}
                  >
                    Trắc nghiệm HPT1
                  </button>
                </div>
              </div>

              <div className="lp-frame-body">
                {previewTab === 'cloze' ? (
                  <>
                    <div className="lp-frame-meta">
                      <span className="recall-badge">
                        VSKS1 · Chương 6–7 · Ưu tiên 1
                      </span>
                      <span className="lp-frame-hint">Dùng thử trực tiếp</span>
                    </div>
                    <h2 className="lp-frame-title">
                      Nhiễm trùng tiềm tàng &amp; ví dụ
                    </h2>

                    <div
                      className="cloze-mode-row lp-frame-modes"
                      role="group"
                      aria-label="Chế độ dùng thử điền khuyết"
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
                      {clozeMode === 'type' && (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => setChecked(true)}
                        >
                          Kiểm tra
                        </button>
                      )}
                    </div>

                    <div className="cloze-body lp-preview-cloze">
                      <span>
                        <strong>Ví dụ:</strong> Virus{' '}
                      </span>
                      <span className="cloze-inline-slot">
                        {clozeMode === 'tap' ? (
                          <button
                            type="button"
                            className={`cloze-blank-btn${flipped[0] ? ' is-revealed' : ''}`}
                            aria-expanded={flipped[0]}
                            onClick={() => toggleFlip(0)}
                          >
                            {flipped[0] ? HERO_CLOZE_ANSWERS[0] : '[ ____ ]'}
                          </button>
                        ) : (
                          <>
                            <input
                              type="text"
                              className={`cloze-inline-input${
                                checked
                                  ? normalizeClozeAnswer(typed[0]) ===
                                    normalizeClozeAnswer(HERO_CLOZE_ANSWERS[0])
                                    ? ' is-correct'
                                    : ' is-wrong'
                                  : ''
                              }`}
                              aria-label="Dùng thử ô trống 1"
                              size={16}
                              value={typed[0]}
                              placeholder="Ô 1…"
                              onChange={(e) => {
                                setTyped([e.target.value, typed[1]])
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
                                className={`cloze-inline-feedback ${
                                  normalizeClozeAnswer(typed[0]) ===
                                  normalizeClozeAnswer(HERO_CLOZE_ANSWERS[0])
                                    ? 'cloze-feedback-ok'
                                    : 'cloze-feedback-wrong'
                                }`}
                              >
                                {normalizeClozeAnswer(typed[0]) ===
                                normalizeClozeAnswer(HERO_CLOZE_ANSWERS[0])
                                  ? '✓'
                                  : `→ ${HERO_CLOZE_ANSWERS[0]}`}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                      <span> (VZV, họ </span>
                      <span className="cloze-inline-slot">
                        {clozeMode === 'tap' ? (
                          <button
                            type="button"
                            className={`cloze-blank-btn${flipped[1] ? ' is-revealed' : ''}`}
                            aria-expanded={flipped[1]}
                            onClick={() => toggleFlip(1)}
                          >
                            {flipped[1] ? HERO_CLOZE_ANSWERS[1] : '[ ____ ]'}
                          </button>
                        ) : (
                          <>
                            <input
                              type="text"
                              className={`cloze-inline-input${
                                checked
                                  ? normalizeClozeAnswer(typed[1]) ===
                                    normalizeClozeAnswer(HERO_CLOZE_ANSWERS[1])
                                    ? ' is-correct'
                                    : ' is-wrong'
                                  : ''
                              }`}
                              aria-label="Dùng thử ô trống 2"
                              size={14}
                              value={typed[1]}
                              placeholder="Ô 2…"
                              onChange={(e) => {
                                setTyped([typed[0], e.target.value])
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
                                className={`cloze-inline-feedback ${
                                  normalizeClozeAnswer(typed[1]) ===
                                  normalizeClozeAnswer(HERO_CLOZE_ANSWERS[1])
                                    ? 'cloze-feedback-ok'
                                    : 'cloze-feedback-wrong'
                                }`}
                              >
                                {normalizeClozeAnswer(typed[1]) ===
                                normalizeClozeAnswer(HERO_CLOZE_ANSWERS[1])
                                  ? '✓'
                                  : `→ ${HERO_CLOZE_ANSWERS[1]}`}
                              </span>
                            )}
                          </>
                        )}
                      </span>
                      <span>
                        ) gây thủy đậu ở trẻ em → cư trú ở hạch thần kinh giao
                        cảm và tái hoạt gây bệnh Zona ở người lớn.
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="lp-frame-meta">
                      <span className="recall-badge">
                        HPT1 · Cân bằng dung dịch đệm
                      </span>
                      <span className="lp-frame-hint">Chấm tức thì</span>
                    </div>
                    <h2 className="lp-frame-title">
                      Tính pH dung dịch đệm CH₃COOH 0,10 M (pKₐ = 4,76) và
                      CH₃COONa 0,10 M:
                    </h2>
                    <div className="lp-formula-box">
                      pH = pKₐ + log([CH₃COO⁻] / [CH₃COOH])
                    </div>
                    <div className="lp-preview-options">
                      {HERO_MCQ_OPTIONS.map((option, idx) => {
                        const isPicked = mcqChoice === idx
                        const isCorrect = idx === 1
                        const cls =
                          mcqChoice !== null
                            ? isCorrect
                              ? 'btn-good'
                              : isPicked
                                ? 'btn-bad'
                                : ''
                            : ''
                        return (
                          <button
                            key={option}
                            type="button"
                            className={cls}
                            aria-pressed={isPicked}
                            onClick={() => setMcqChoice(idx)}
                          >
                            <span>
                              {String.fromCharCode(65 + idx)}. {option}
                            </span>
                            {mcqChoice !== null && isCorrect && <span>✓</span>}
                            {mcqChoice !== null && isPicked && !isCorrect && (
                              <span>✗</span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                    {mcqChoice !== null && (
                      <p className="lp-preview-explain" role="status">
                        <strong>Giải thích:</strong> Do nồng độ acid và muối
                        bằng nhau nên log(0,10 / 0,10) = 0 ⇒ pH = pKₐ = 4,76.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2 — 5 Pharmacy Subjects */}
        <section
          id="mon-hoc"
          className="lp-section"
          aria-labelledby="lp-subjects-title"
        >
          <div className="lp-container">
            <div className="lp-section-head">
              <div>
                <p className="eyebrow">CHƯƠNG TRÌNH ÔN TẬP</p>
                <h2 id="lp-subjects-title">5 học phần Dược cốt lõi</h2>
              </div>
              <p className="lp-section-sub">
                Cấu trúc theo từng chủ đề và dạng bài thi thực tế: trắc nghiệm,
                tự luận barème, bài tính và nhận diện 2D.
              </p>
            </div>

            <div className="lp-subject-grid">
              {SUBJECTS.map((subject) => (
                <article className="lp-subject-card" key={subject.code}>
                  <div className="lp-subject-top">
                    <span className="lp-subject-icon">{subject.icon}</span>
                    <span className="lp-subject-code">{subject.code}</span>
                  </div>
                  <h3>{subject.name}</h3>
                  <p className="lp-subject-meta">{subject.meta}</p>
                  <p className="lp-subject-desc">{subject.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3 — 4 Study Modes */}
        <section
          id="che-do-hoc"
          className="lp-section lp-section-alt"
          aria-labelledby="lp-modes-title"
        >
          <div className="lp-container">
            <div className="lp-section-head">
              <div>
                <p className="eyebrow">LUỒNG HỌC THỰC CHIẾN</p>
                <h2 id="lp-modes-title">
                  Bốn chế độ cho từng giai đoạn ôn thi
                </h2>
              </div>
              <p className="lp-section-sub">
                Từ lúc mới đọc slide đến đêm nước rút trước giờ thi — mỗi chế độ
                giải quyết một bước nhớ khác nhau.
              </p>
            </div>

            <div className="lp-workflow-grid">
              {WORKFLOWS.map((item) => (
                <article className="lp-workflow-card" key={item.step}>
                  <span className="lp-step-num">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4 — Clinical Craft & Study Ergonomics Band */}
        <section
          id="active-recall"
          className="lp-section"
          aria-labelledby="lp-ergonomics-title"
        >
          <div className="lp-container">
            <div className="lp-contrast-band">
              <div className="lp-contrast-head">
                <p className="eyebrow">THIẾT KẾ CHO PHIÊN HỌC DÀI</p>
                <h2 id="lp-ergonomics-title">
                  Ít nhiễu thị giác. Đọc lâu không mỏi mắt.
                </h2>
              </div>

              <div className="lp-pillars">
                <div>
                  <h3>Sáng &amp; Tối học đêm chuẩn WCAG</h3>
                  <p>
                    Hệ màu Clinical LMS Teal đạt độ tương phản ≥ 5,4:1 trên cả
                    hai chế độ, kèm nút đổi nhanh Light/Dark ngay trên thanh
                    điều hướng.
                  </p>
                </div>
                <div>
                  <h3>Vào học ngay, dữ liệu tách biệt</h3>
                  <p>
                    Đăng nhập Google để lưu lâu dài hoặc dùng phiên ẩn danh 8
                    giờ mà không cần tạo mật khẩu. Tiến độ Active Recall xuất và
                    nhập lại bằng tệp JSON bất cứ lúc nào.
                  </p>
                </div>
                <div>
                  <h3>Tiếng Việt &amp; công thức sắc nét</h3>
                  <p>
                    Font Plus Jakarta Sans và Noto Sans hỗ trợ đầy đủ dấu ghép
                    tiếng Việt, hiển thị rõ công thức KaTeX và nút bấm tối thiểu
                    44px trên điện thoại.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CLOSING CTA */}
        <section className="lp-close" aria-labelledby="lp-close-title">
          <div className="lp-container lp-close-inner">
            <div>
              <p className="eyebrow">BẮT ĐẦU NGAY</p>
              <h2 id="lp-close-title">
                Vào phiên ôn tập đầu tiên trong chưa đầy một phút.
              </h2>
              <p className="lp-close-sub">
                Hỗ trợ đăng nhập Google hoặc học ẩn danh trực tiếp trên trình
                duyệt.
              </p>
            </div>
            <Link className="primary lp-btn-link" href={primaryHref}>
              {primaryLabel}
            </Link>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <span>Pharmacy Study · Không gian ôn thi 5 môn Dược.</span>
          <div className="lp-footer-links">
            <Link href={primaryHref}>
              {signedIn ? 'Không gian luyện tập' : 'Đăng nhập'}
            </Link>
            <Link href="/privacy">Chính sách quyền riêng tư</Link>
            <Link href="/terms">Điều khoản sử dụng</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
