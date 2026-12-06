import { describe, expect, it } from 'vitest'
import {
  ACTIVE_RECALL_CHAPTERS,
  sanitizeRecallHtml,
} from '../../data/active-recall/vsks1'
import { normalizeClozeAnswer, parseClozeSegments } from './cloze-utils'

describe('parseClozeSegments', () => {
  it('splits sanitized cloze HTML into inline HTML and blank slots in order', () => {
    const html = sanitizeRecallHtml(
      '<strong>Ví dụ:</strong> Virus <span class="cloze-blank" data-idx="0"></span> (họ <span class="cloze-blank" data-idx="1"></span>).',
    )
    expect(parseClozeSegments(html)).toEqual([
      { kind: 'html', html: '<strong>Ví dụ:</strong> Virus ' },
      { kind: 'blank', index: 0 },
      { kind: 'html', html: ' (họ ' },
      { kind: 'blank', index: 1 },
      { kind: 'html', html: ').' },
    ])
  })

  it('matches every blank index across all 336 VSKS 1 cloze cards', () => {
    let totalCards = 0
    for (const chapter of ACTIVE_RECALL_CHAPTERS) {
      for (const card of chapter.clozeCards) {
        totalCards += 1
        const segments = parseClozeSegments(sanitizeRecallHtml(card.promptHtml))
        const blankIndices = segments
          .filter((seg) => seg.kind === 'blank')
          .map((seg) => seg.index)
        expect(blankIndices).toEqual(card.answers.map((_, i) => i))
      }
    }
    expect(totalCards).toBe(336)
  })
})

describe('normalizeClozeAnswer', () => {
  it('normalizes Vietnamese accents, uppercase Đ, dashes, and decimal commas', () => {
    expect(normalizeClozeAnswer('Varicella–Zoster')).toBe(
      normalizeClozeAnswer('varicella-zoster'),
    )
    expect(normalizeClozeAnswer('Đáp án chuẩn')).toBe(
      normalizeClozeAnswer('dap an chuan'),
    )
    expect(normalizeClozeAnswer('13,5–17 nm')).toBe(
      normalizeClozeAnswer('13.5-17 nm'),
    )
    expect(normalizeClozeAnswer('13,5')).not.toBe(normalizeClozeAnswer('135'))
  })
})
