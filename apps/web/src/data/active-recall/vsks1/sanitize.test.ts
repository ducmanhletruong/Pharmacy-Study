import { describe, expect, it } from 'vitest'
import {
  ACTIVE_RECALL_CHAPTERS,
  getActiveRecallChapter,
  sanitizeRecallHtml,
} from './index'
import {
  STORAGE_KEY,
  computeChapterStats,
  computeCourseStats,
  createEmptyProgress,
  loadProgress,
  parseImportedProgress,
  saveProgress,
} from '../../../components/active-recall/storage'

const PUA_OR_REPLACEMENT_RE =
  /[\uE000-\uF8FF\uFFFD]|[\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]/u
const RAW_LATEX_RE =
  /\\(?:frac|text|mathrm|mathbf|begin|end|alpha|beta|gamma|delta|times|rightarrow)\b|\\[\[\]()\]]|\$\$|\$[^$\n]{1,150}\$/

describe('VSKS1 Active Recall dataset', () => {
  it('exposes all 5 chapters in exact order with expected totals and zero LaTeX/PUA', () => {
    expect(ACTIVE_RECALL_CHAPTERS.map((chapter) => chapter.slug)).toEqual([
      'chuong-1-5',
      'chuong-6-7',
      'chuong-9',
      'chuong-10',
      'chuong-11',
    ])

    const totalEssays = ACTIVE_RECALL_CHAPTERS.reduce(
      (sum, ch) => sum + ch.essays.length,
      0,
    )
    const totalRubricBadges = ACTIVE_RECALL_CHAPTERS.reduce(
      (sum, ch) =>
        sum + ch.essays.reduce((inner, e) => inner + e.rubricItems.length, 0),
      0,
    )
    const totalCloze = ACTIVE_RECALL_CHAPTERS.reduce(
      (sum, ch) => sum + ch.clozeCards.length,
      0,
    )
    const totalMcqs = ACTIVE_RECALL_CHAPTERS.reduce(
      (sum, ch) => sum + ch.mcqs.length,
      0,
    )
    const totalTables = ACTIVE_RECALL_CHAPTERS.reduce(
      (sum, ch) => sum + ch.tables.length,
      0,
    )

    expect(totalEssays).toBe(52)
    expect(totalRubricBadges).toBe(416)
    expect(totalCloze).toBe(336)
    expect(totalMcqs).toBe(135)
    expect(totalTables).toBe(35)

    for (const chapter of ACTIVE_RECALL_CHAPTERS) {
      const serialized = JSON.stringify(chapter)
      expect(serialized).not.toMatch(PUA_OR_REPLACEMENT_RE)
      expect(serialized).not.toMatch(RAW_LATEX_RE)
    }
  })

  it('resolves chapters by slug via getActiveRecallChapter', () => {
    expect(getActiveRecallChapter('chuong-1-5')?.code).toBe('ch15')
    expect(getActiveRecallChapter('chuong-6-7')?.code).toBe('ch67')
    expect(getActiveRecallChapter('chuong-9')?.code).toBe('ch9')
    expect(getActiveRecallChapter('chuong-10')?.code).toBe('ch10')
    expect(getActiveRecallChapter('chuong-11')?.code).toBe('ch11')
    expect(getActiveRecallChapter('unknown-slug')).toBeUndefined()
  })
})

describe('sanitizeRecallHtml', () => {
  it('strips scripts, styles, iframes, event handlers, and javascript: URIs', () => {
    const malicious = [
      '<script>alert("xss")</script>',
      '<ScRiPt src="https://evil.test/x.js">bad()</ScRiPt>',
      '<scr<script>ipt>alert(2)</script>',
      '<style>body{display:none}</style>',
      '<iframe src="https://evil.test">fallback</iframe>',
      '<img src="x" onerror="alert(1)">',
      '<a href="javascript:alert(1)">Click</a>',
      '<span class="tag-conflict evil" onclick="alert(1)" style="color:red">Note</span>',
      '<div class="formula-box" onmouseover="alert(1)">x = 1</div>',
      '<strong onfocus="alert(1)">Safe</strong>',
    ].join('')

    const sanitized = sanitizeRecallHtml(malicious)

    expect(sanitized).not.toMatch(/<script/i)
    expect(sanitized).not.toMatch(/<style/i)
    expect(sanitized).not.toMatch(/<iframe/i)
    expect(sanitized).not.toMatch(/<img/i)
    expect(sanitized).not.toMatch(/onerror\s*=/i)
    expect(sanitized).not.toMatch(/onclick\s*=/i)
    expect(sanitized).not.toMatch(/onmouseover\s*=/i)
    expect(sanitized).not.toMatch(/onfocus\s*=/i)
    expect(sanitized).not.toMatch(/javascript:/i)
    expect(sanitized).not.toContain('alert(')
    expect(sanitized).toContain('<span class="tag-conflict">Note</span>')
    expect(sanitized).toContain('<div class="formula-box">x = 1</div>')
    expect(sanitized).toContain('<strong>Safe</strong>')
  })

  it('preserves whitelisted formatting tags and safe span/div attributes', () => {
    const safeHtml =
      '<p><strong>Thành tế bào</strong> <em>Gram dương</em> có <code>peptidoglycan</code> dày, H<sub>2</sub>O<sub>2</sub>, 10<sup>6</sup>.<br></p>' +
      '<ul><li><span class="tag-conflict">Xung đột</span></li>' +
      '<li><span class="tag-supplement">Bổ sung</span></li>' +
      '<li><span class="tag-ref">Tham chiếu</span></li>' +
      '<li><span class="cloze-blank" data-idx="0"></span></li>' +
      '<li><span class="formula-inline">ΔG &lt; 0</span></li></ul>' +
      '<div class="formula-box">Công thức</div>'

    expect(sanitizeRecallHtml(safeHtml)).toBe(safeHtml)
  })

  it('rejects non-numeric data-idx and disallowed classes', () => {
    expect(
      sanitizeRecallHtml(
        '<span class="unknown-class" data-idx="abc">text</span>',
      ),
    ).toBe('<span>text</span>')
    expect(sanitizeRecallHtml('<div class="hack">box</div>')).toBe(
      '<div>box</div>',
    )
  })
})

describe('active recall progress storage helpers', () => {
  it('uses the offline-compatible key and stays safe in SSR (no window)', () => {
    expect(STORAGE_KEY).toBe('vskst1_k80_progress_v1')
    expect(loadProgress()).toEqual(createEmptyProgress())
    expect(saveProgress(createEmptyProgress())).toBe(false)
  })

  it('parses valid progress JSON safely and rejects malformed payloads without throwing', () => {
    const valid = JSON.stringify({
      version: 1,
      chapters: {
        ch15: {
          rubric: { 'ch15-e1:0': true, 'ch15-e1:1': false },
          drafts: { 'ch15-e1': 'Nháp câu 1' },
          cloze: { 'ch15-c1': true },
          mcq: { 'ch15-m1': 2 },
        },
      },
    })
    const parsed = parseImportedProgress(valid)
    expect(parsed).not.toBeNull()
    expect(parsed?.chapters.ch15?.rubric['ch15-e1:0']).toBe(true)

    expect(parseImportedProgress('{broken json')).toBeNull()
    expect(parseImportedProgress('{"version":2,"chapters":{}}')).toBeNull()
    expect(
      parseImportedProgress(
        JSON.stringify({
          version: 1,
          chapters: { unknown: { rubric: {}, drafts: {}, cloze: {}, mcq: {} } },
        }),
      ),
    ).toBeNull()
    expect(
      parseImportedProgress(
        JSON.stringify({
          version: 1,
          chapters: {
            ch15: { rubric: {}, drafts: {}, cloze: {}, mcq: { q1: 99 } },
          },
        }),
      ),
    ).toBeNull()
  })

  it('computes chapter and course stats accurately', () => {
    const ch15 = getActiveRecallChapter('chuong-1-5')!
    const firstEssay = ch15.essays[0]!
    const firstCloze = ch15.clozeCards[0]!
    const firstMcq = ch15.mcqs[0]!
    const wrongIndex = (firstMcq.correctIndex + 1) % 4
    const secondMcq = ch15.mcqs[1]!

    const progress = {
      version: 1 as const,
      chapters: {
        ch15: {
          rubric: {
            [`${firstEssay.id}:0`]: true,
            [`${firstEssay.id}:1`]: true,
            [`${firstEssay.id}:2`]: false,
          },
          drafts: { [firstEssay.id]: 'Peptidoglycan dày' },
          cloze: { [firstCloze.id]: true },
          mcq: {
            [firstMcq.id]: wrongIndex,
            [secondMcq.id]: secondMcq.correctIndex,
          },
        },
      },
    }

    const chStats = computeChapterStats(ch15, progress)
    expect(chStats.totalRubricItems).toBe(96)
    expect(chStats.knownRubricItems).toBe(2)
    expect(chStats.forgotRubricItems).toBe(1)
    expect(chStats.earnedPoints).toBe(0.5)
    expect(chStats.knownCloze).toBe(1)
    expect(chStats.answeredMcq).toBe(2)
    expect(chStats.correctMcq).toBe(1)
    expect(chStats.wrongMcq).toBe(1)
    expect(chStats.draftCount).toBe(1)

    const courseStats = computeCourseStats(ACTIVE_RECALL_CHAPTERS, progress)
    expect(courseStats.totalRubricItems).toBe(416)
    expect(courseStats.knownRubricItems).toBe(2)
    expect(courseStats.totalCloze).toBe(336)
    expect(courseStats.totalMcq).toBe(135)
  })
})
