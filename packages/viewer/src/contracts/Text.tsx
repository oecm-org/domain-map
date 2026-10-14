import type { ReactNode } from 'react';
import {
  parseInline,
  parseMarkdown,
  safeHref,
  type MarkdownBlock as Block,
  type MarkdownInline as Inline,
} from '@domain-map/core';

// Markdown from contracts as React elements: no HTML from a document is ever interpreted, and
// links open only when clicked, in a new tab, without a referrer.

export function InlineText({ content }: { content: readonly Inline[] }): ReactNode {
  return content.map((item, index) => {
    switch (item.kind) {
      case 'text':
        return item.text;
      case 'code':
        return <code key={index}>{item.text}</code>;
      case 'strong':
        return (
          <strong key={index}>
            <InlineText content={item.children} />
          </strong>
        );
      case 'emphasis':
        return (
          <em key={index}>
            <InlineText content={item.children} />
          </em>
        );
      case 'link': {
        const href = safeHref(item.href);
        const label = <InlineText content={item.children} />;
        return href ? (
          <a key={index} href={href} target="_blank" rel="noreferrer">
            {label}
          </a>
        ) : (
          <span key={index}>{label}</span>
        );
      }
    }
  });
}

/** Markdown text such as an OpenAPI description; headings start below the page's own. */
export function MarkdownText({ text, className }: { text: string; className?: string }) {
  const blocks = parseMarkdown(text);
  if (blocks.length === 1 && blocks[0]?.kind === 'paragraph') {
    return (
      <p className={className}>
        <InlineText content={blocks[0].content} />
      </p>
    );
  }
  return <MarkdownBlocks blocks={blocks} className={className} />;
}

export function MarkdownBlocks({
  blocks,
  className,
}: {
  blocks: readonly Block[];
  className?: string | undefined;
}) {
  return (
    <div className={className}>
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}

/** A one-line text with inline Markdown, such as a summary. */
export function InlineMarkdown({ text }: { text: string }) {
  return <InlineText content={parseInline(text)} />;
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'heading': {
      const Heading = (['h3', 'h4', 'h5', 'h6', 'h6', 'h6'] as const)[block.level - 1] ?? 'h6';
      return (
        <Heading>
          <InlineText content={block.content} />
        </Heading>
      );
    }
    case 'paragraph':
      return (
        <p>
          <InlineText content={block.content} />
        </p>
      );
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul';
      return (
        <List>
          {block.items.map((item, index) => (
            <li key={index}>
              <InlineText content={item} />
            </li>
          ))}
        </List>
      );
    }
    case 'code':
      return <pre className="ct-code">{block.text}</pre>;
    case 'table':
      return (
        <table className="ct-table">
          <thead>
            <tr>
              {block.header.map((cell, index) => (
                <th key={index} scope="col">
                  <InlineText content={cell} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => (
                  <td key={index}>
                    <InlineText content={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'quote':
      return (
        <blockquote>
          <InlineText content={block.content} />
        </blockquote>
      );
    case 'rule':
      return <hr />;
  }
}
