import { describe, expect, it } from 'vitest'
import { isSafeExternalUrl, parseInlineTokens, parseMarkdownBlocks } from './markdown'

describe('markdown parser', () => {
  it('parses headings, fenced code blocks with special chars (c#), checklists, blockquotes, and paragraphs', () => {
    const input = [
      '# Title',
      'Intro **bold** line',
      '',
      '- [x] Migrate database',
      '- [ ] Export notes',
      '',
      '> Stay local-first',
      '',
      '```c# title="Program.cs"',
      'Console.WriteLine("hi");',
      '```'
    ].join('\n')

    const blocks = parseMarkdownBlocks(input)
    expect(blocks).toEqual([
      { type: 'heading', level: 1, text: 'Title' },
      { type: 'paragraph', text: 'Intro **bold** line' },
      {
        type: 'list',
        ordered: false,
        items: [
          { checked: true, text: 'Migrate database' },
          { checked: false, text: 'Export notes' }
        ]
      },
      { type: 'blockquote', lines: ['Stay local-first'] },
      { type: 'code', language: 'c#', content: 'Console.WriteLine("hi");' }
    ])
  })

  it('blocks unsafe javascript: and file:// URLs while allowing https and mailto links', () => {
    expect(isSafeExternalUrl('https://v2.tauri.app')).toBe(true)
    expect(isSafeExternalUrl('mailto:test@example.com')).toBe(true)
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeExternalUrl('file:///C:/Windows/win.ini')).toBe(false)

    const tokens = parseInlineTokens(
      'Click [bad](javascript:alert(1)) or [ok](https://tauri.app) or mailto:dev@example.com'
    )
    expect(tokens.some((t) => t.type === 'link' && t.href === 'https://tauri.app')).toBe(true)
    expect(tokens.some((t) => t.type === 'link' && t.href === 'mailto:dev@example.com')).toBe(true)
    expect(tokens.some((t) => t.type === 'link' && t.href.startsWith('javascript'))).toBe(false)
  })
})
