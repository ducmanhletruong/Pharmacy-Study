import ch10Data from './ch10.json'
import ch11Data from './ch11.json'
import ch15Data from './ch15.json'
import ch67Data from './ch67.json'
import ch9Data from './ch9.json'

export type ActiveRecallChapterCode = 'ch15' | 'ch67' | 'ch9' | 'ch10' | 'ch11'

export type ActiveRecallChapterSlug =
  'chuong-1-5' | 'chuong-6-7' | 'chuong-9' | 'chuong-10' | 'chuong-11'

export type ActiveRecallPriority = 1 | 2 | 3

export interface ActiveRecallRubricItem {
  index: number
  lead: string
  points: number
  badgeCount: number
  bodyHtml: string
}

export interface ActiveRecallTrap {
  kind: 'trap' | 'note'
  html: string
}

export interface ActiveRecallEssay {
  id: string
  number: number
  title: string
  priority: ActiveRecallPriority
  points: number
  badgeCount: number
  targetMinutes: number
  promptHtml: string
  rubricItems: ActiveRecallRubricItem[]
  traps: ActiveRecallTrap[]
}

export interface ActiveRecallCloze {
  id: string
  topic: string
  lead: string
  priority: ActiveRecallPriority
  promptHtml: string
  answers: string[]
}

export interface ActiveRecallMcq {
  id: string
  topic: string
  priority: ActiveRecallPriority
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface ActiveRecallTable {
  id: string
  title: string
  headers: string[]
  rows: string[][]
}

export interface ActiveRecallChapter {
  slug: ActiveRecallChapterSlug
  code: ActiveRecallChapterCode
  title: string
  subtitle: string
  sourceFile: string
  sourceSha256: string
  examPoints: number
  targetMinutes: number
  essayCount: number
  totalRubricBadges: number
  essays: ActiveRecallEssay[]
  clozeCards: ActiveRecallCloze[]
  tables: ActiveRecallTable[]
  mcqs: ActiveRecallMcq[]
}

export const ACTIVE_RECALL_CHAPTER_CODES: readonly ActiveRecallChapterCode[] = [
  'ch15',
  'ch67',
  'ch9',
  'ch10',
  'ch11',
]

export const ACTIVE_RECALL_CHAPTERS: ActiveRecallChapter[] = [
  ch15Data as ActiveRecallChapter,
  ch67Data as ActiveRecallChapter,
  ch9Data as ActiveRecallChapter,
  ch10Data as ActiveRecallChapter,
  ch11Data as ActiveRecallChapter,
]

export function getActiveRecallChapter(
  slug: string,
): ActiveRecallChapter | undefined {
  return ACTIVE_RECALL_CHAPTERS.find((chapter) => chapter.slug === slug)
}

const SIMPLE_ALLOWED_TAGS = new Set([
  'strong',
  'em',
  'code',
  'sup',
  'sub',
  'ul',
  'li',
  'p',
])

const ALLOWED_SPAN_CLASSES = new Set([
  'tag-conflict',
  'tag-supplement',
  'tag-ref',
  'cloze-blank',
  'formula-inline',
  'badge-supplement',
])

const ALLOWED_DIV_CLASSES = new Set(['formula-box', 'callout-conflict'])

const BLOCK_STRIP_TAGS =
  'script|style|iframe|object|embed|svg|math|template|noscript|textarea|title|xmp'

const BLOCK_STRIP_RE = new RegExp(
  `<(${BLOCK_STRIP_TAGS})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>`,
  'gi',
)

const UNCLOSED_BLOCK_STRIP_RE = new RegExp(
  `<(${BLOCK_STRIP_TAGS})\\b[^>]*>[\\s\\S]*$`,
  'gi',
)

const COMMENT_RE = /<!--[\s\S]*?(?:-->|$)/g

const TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^<>]*)?)\s*(\/?)>/g

const ATTR_RE =
  /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

function parseAttributes(attrText: string): Map<string, string> {
  const attrs = new Map<string, string>()
  if (!attrText.trim()) return attrs
  ATTR_RE.lastIndex = 0
  let match = ATTR_RE.exec(attrText)
  while (match !== null) {
    const name = match[1]?.toLowerCase()
    const value = match[2] ?? match[3] ?? match[4] ?? ''
    if (name && !attrs.has(name)) {
      attrs.set(name, value)
    }
    match = ATTR_RE.exec(attrText)
  }
  return attrs
}

function filterClassTokens(
  rawClass: string | undefined,
  allowed: ReadonlySet<string>,
): string {
  if (!rawClass) return ''
  return rawClass
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && allowed.has(token))
    .join(' ')
}

function sanitizeSinglePass(input: string): string {
  let clean = input
    .replace(/\u0000/g, '')
    .replace(COMMENT_RE, '')
    .replace(BLOCK_STRIP_RE, '')
    .replace(UNCLOSED_BLOCK_STRIP_RE, '')

  clean = clean.replace(
    TAG_RE,
    (_full, closingSlash: string, rawName: string, rawAttrs: string) => {
      const tag = rawName.toLowerCase()
      const isClosing = closingSlash === '/'

      if (tag === 'br') {
        return isClosing ? '' : '<br>'
      }

      if (SIMPLE_ALLOWED_TAGS.has(tag)) {
        return isClosing ? `</${tag}>` : `<${tag}>`
      }

      if (tag === 'span') {
        if (isClosing) return '</span>'
        const attrs = parseAttributes(rawAttrs)
        const parts: string[] = []
        const safeClass = filterClassTokens(
          attrs.get('class'),
          ALLOWED_SPAN_CLASSES,
        )
        if (safeClass) parts.push(`class="${safeClass}"`)
        const dataIdx = attrs.get('data-idx')?.trim()
        if (dataIdx && /^\d+$/.test(dataIdx)) {
          parts.push(`data-idx="${dataIdx}"`)
        }
        return parts.length > 0 ? `<span ${parts.join(' ')}>` : '<span>'
      }

      if (tag === 'div') {
        if (isClosing) return '</div>'
        const attrs = parseAttributes(rawAttrs)
        const safeClass = filterClassTokens(
          attrs.get('class'),
          ALLOWED_DIV_CLASSES,
        )
        return safeClass ? `<div class="${safeClass}">` : '<div>'
      }

      return ''
    },
  )

  // Drop any truncated/unclosed tag fragment left at the end of input.
  clean = clean.replace(/<(?:\/|!|\?|[a-zA-Z])[^>]*$/, '')
  return clean
}

export function sanitizeRecallHtml(raw: string): string {
  if (typeof raw !== 'string' || raw.length === 0) return ''
  let previous = raw
  for (let pass = 0; pass < 5; pass += 1) {
    const next = sanitizeSinglePass(previous)
    if (next === previous) return next
    previous = next
  }
  return previous
}
