export type ClozeSegment =
  { kind: 'html'; html: string } | { kind: 'blank'; index: number }

const CLOZE_BLANK_RE = /<span class="cloze-blank" data-idx="(\d+)"><\/span>/g

export function parseClozeSegments(sanitizedHtml: string): ClozeSegment[] {
  const segments: ClozeSegment[] = []
  CLOZE_BLANK_RE.lastIndex = 0
  let lastIndex = 0
  let match = CLOZE_BLANK_RE.exec(sanitizedHtml)

  while (match !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: 'html',
        html: sanitizedHtml.slice(lastIndex, match.index),
      })
    }
    segments.push({ kind: 'blank', index: Number(match[1]) })
    lastIndex = match.index + match[0].length
    match = CLOZE_BLANK_RE.exec(sanitizedHtml)
  }

  if (lastIndex < sanitizedHtml.length) {
    segments.push({ kind: 'html', html: sanitizedHtml.slice(lastIndex) })
  }

  return segments
}

export function normalizeClozeAnswer(value: string): string {
  return value
    .normalize('NFKC')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/(\d)[,.](\d)/g, '$1\u0000$2')
    .replace(/[^a-z0-9\u0000]+/g, ' ')
    .replace(/\u0000/g, '.')
    .trim()
}
