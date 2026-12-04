import { Fragment, useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { getVaultClient } from '@/shared/vaultClient'
import { parseInlineTokens, parseMarkdownBlocks } from '@/utils/markdown'

interface MarkdownContentProps {
  content: string
  highlightQuery?: string
}

function renderHighlightedText(text: string, query?: string): ReactNode {
  const q = query?.trim()
  if (!q) return text

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="search-highlight">
        {part}
      </mark>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    )
  )
}

function InlineLine({ text, highlightQuery }: { text: string; highlightQuery?: string }) {
  const tokens = parseInlineTokens(text)
  return (
    <>
      {tokens.map((tok, idx) => {
        switch (tok.type) {
          case 'code':
            return (
              <code
                key={idx}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-code)] px-1.5 py-0.5 text-[0.87em] text-[var(--text-primary)]"
              >
                {renderHighlightedText(tok.value, highlightQuery)}
              </code>
            )
          case 'strong':
            return (
              <strong key={idx} className="font-semibold text-[var(--text-primary)]">
                {renderHighlightedText(tok.value, highlightQuery)}
              </strong>
            )
          case 'em':
            return (
              <em key={idx} className="italic">
                {renderHighlightedText(tok.value, highlightQuery)}
              </em>
            )
          case 'strike':
            return (
              <del key={idx} className="text-[var(--text-muted)] line-through">
                {renderHighlightedText(tok.value, highlightQuery)}
              </del>
            )
          case 'link':
            return (
              <a
                key={idx}
                href={tok.href}
                onClick={(e) => {
                  e.preventDefault()
                  void getVaultClient().openExternalUrl(tok.href)
                }}
                className="inline-flex items-baseline gap-0.5 text-[var(--accent)] underline decoration-[var(--accent-border)] underline-offset-2 transition-colors hover:decoration-[var(--accent)]"
              >
                <span className="break-all">
                  {renderHighlightedText(tok.label, highlightQuery)}
                </span>
                <ExternalLink
                  className="inline h-3 w-3 shrink-0 self-center opacity-75"
                  aria-hidden="true"
                />
              </a>
            )
          default:
            return <Fragment key={idx}>{renderHighlightedText(tok.value, highlightQuery)}</Fragment>
        }
      })}
    </>
  )
}

function CodeBlock({ language, content }: { language: string; content: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore clipboard write errors in restricted contexts
    }
  }

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
        <span className="font-mono uppercase">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[var(--success)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="vault-scroll overflow-x-auto p-3 text-[0.86em] leading-relaxed text-[var(--text-primary)]">
        <code>{content}</code>
      </pre>
    </div>
  )
}

export function MarkdownContent({ content, highlightQuery }: MarkdownContentProps) {
  const blocks = parseMarkdownBlocks(content)
  if (blocks.length === 0) return null

  return (
    <div className="note-prose space-y-1.5 break-words text-[var(--text-primary)]">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const cls =
              block.level === 1
                ? 'text-lg font-bold tracking-[-0.015em] text-[var(--text-primary)] pt-1'
                : block.level === 2
                  ? 'text-base font-semibold tracking-[-0.01em] text-[var(--text-primary)] pt-0.5'
                  : 'text-sm font-semibold text-[var(--text-primary)]'
            return (
              <div key={idx} role="heading" aria-level={block.level + 2} className={cls}>
                <InlineLine text={block.text} highlightQuery={highlightQuery} />
              </div>
            )
          }
          case 'code':
            return <CodeBlock key={idx} language={block.language} content={block.content} />
          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="rounded-r-md border-l-2 border-[var(--accent)] bg-[var(--bg-surface)]/70 py-1.5 pr-3 pl-3 text-[var(--text-secondary)]"
              >
                {block.lines.map((line, li) => (
                  <p key={li}>
                    <InlineLine text={line} highlightQuery={highlightQuery} />
                  </p>
                ))}
              </blockquote>
            )
          case 'list': {
            const ListTag = block.ordered ? 'ol' : 'ul'
            return (
              <ListTag
                key={idx}
                className={`space-y-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'}`}
              >
                {block.items.map((item, ii) =>
                  item.checked !== undefined ? (
                    <li key={ii} className="-ml-5 flex list-none items-start gap-2">
                      <span
                        aria-label={item.checked ? 'Completed item' : 'Incomplete item'}
                        className={`mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[11px] ${
                          item.checked
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg-input)]'
                        }`}
                      >
                        {item.checked && <Check className="h-3 w-3" aria-hidden="true" />}
                      </span>
                      <span
                        className={
                          item.checked ? 'text-[var(--text-muted)] line-through' : undefined
                        }
                      >
                        <InlineLine text={item.text} highlightQuery={highlightQuery} />
                      </span>
                    </li>
                  ) : (
                    <li key={ii}>
                      <InlineLine text={item.text} highlightQuery={highlightQuery} />
                    </li>
                  )
                )}
              </ListTag>
            )
          }
          default:
            return (
              <p key={idx} className="whitespace-pre-wrap">
                {block.text.split('\n').map((line, li, arr) => (
                  <Fragment key={li}>
                    <InlineLine text={line} highlightQuery={highlightQuery} />
                    {li < arr.length - 1 && <br />}
                  </Fragment>
                ))}
              </p>
            )
        }
      })}
    </div>
  )
}
