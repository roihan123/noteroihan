export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'code'; language: string; content: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'list'; ordered: boolean; items: ListItem[] }
  | { type: 'paragraph'; text: string }

export interface ListItem {
  text: string
  checked?: boolean
}

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; value: string }
  | { type: 'em'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'link'; label: string; href: string }

export function isSafeExternalUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase()
  return (
    trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('mailto:')
  )
}

/**
 * Pure, XSS-safe Markdown block parser tailored for fast personal notes.
 * Produces structured AST nodes rendered directly as React elements (never innerHTML).
 */
export function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const lines = input.replace(/\r\n/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]!

    // Fenced code block ```lang (handles any info string like ```c# or ```ts title)
    const fenceMatch = line.match(/^```([^\n]*)$/)
    if (fenceMatch) {
      const language = fenceMatch[1]?.trim().split(/\s+/)[0] || ''
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i]!.match(/^```\s*$/)) {
        codeLines.push(lines[i]!)
        i += 1
      }
      if (i < lines.length) i += 1 // consume closing fence
      blocks.push({ type: 'code', language, content: codeLines.join('\n') })
      continue
    }

    // Blank line separator
    if (line.trim() === '') {
      i += 1
      continue
    }

    // Headings (# / ## / ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1]!.length as 1 | 2 | 3
      blocks.push({ type: 'heading', level, text: headingMatch[2]!.trim() })
      i += 1
      continue
    }

    // Blockquote
    if (line.startsWith('> ') || line === '>') {
      const quoteLines: string[] = []
      while (i < lines.length && (lines[i]!.startsWith('> ') || lines[i] === '>')) {
        quoteLines.push(lines[i]!.replace(/^>\s?/, ''))
        i += 1
      }
      blocks.push({ type: 'blockquote', lines: quoteLines })
      continue
    }

    // Unordered or checklist item
    if (/^\s*[-*]\s+/.test(line)) {
      const items: ListItem[] = []
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i]!)) {
        const raw = lines[i]!.replace(/^\s*[-*]\s+/, '')
        const checkMatch = raw.match(/^\[([ xX])\]\s+(.*)$/)
        if (checkMatch) {
          items.push({
            checked: checkMatch[1]!.toLowerCase() === 'x',
            text: checkMatch[2]!
          })
        } else {
          items.push({ text: raw })
        }
        i += 1
      }
      blocks.push({ type: 'list', ordered: false, items })
      continue
    }

    // Ordered list item
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: ListItem[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i]!)) {
        items.push({ text: lines[i]!.replace(/^\s*\d+\.\s+/, '') })
        i += 1
      }
      blocks.push({ type: 'list', ordered: true, items })
      continue
    }

    // Paragraph (consecutive non-empty plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i]!.trim() !== '' &&
      !lines[i]!.match(/^```/) &&
      !lines[i]!.match(/^#{1,3}\s+/) &&
      !(lines[i]!.startsWith('> ') || lines[i] === '>') &&
      !/^\s*[-*]\s+/.test(lines[i]!) &&
      !/^\s*\d+\.\s+/.test(lines[i]!)
    ) {
      paraLines.push(lines[i]!)
      i += 1
    }
    blocks.push({ type: 'paragraph', text: paraLines.join('\n') })
  }

  return blocks
}

const INLINE_PATTERN =
  /(`[^`\n]+`|\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|\*[^*\n]+?\*|\[[^\]]+\]\([^)\s]+\)|(?:https?:\/\/|mailto:)[^\s<>()]+[^\s<>().,;:!?'"])/gi

export function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let lastIndex = 0

  for (const match of text.matchAll(INLINE_PATTERN)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, start) })
    }

    const token = match[0]
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push({ type: 'code', value: token.slice(1, -1) })
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push({ type: 'strong', value: token.slice(2, -2) })
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      tokens.push({ type: 'strike', value: token.slice(2, -2) })
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push({ type: 'em', value: token.slice(1, -1) })
    } else if (token.startsWith('[')) {
      const mdLink = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)
      if (mdLink && isSafeExternalUrl(mdLink[2]!)) {
        tokens.push({ type: 'link', label: mdLink[1]!, href: mdLink[2]! })
      } else {
        tokens.push({ type: 'text', value: token })
      }
    } else if (isSafeExternalUrl(token)) {
      tokens.push({ type: 'link', label: token, href: token })
    } else {
      tokens.push({ type: 'text', value: token })
    }

    lastIndex = start + token.length
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) })
  }

  return tokens
}
