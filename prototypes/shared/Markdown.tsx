import type { ReactNode } from 'react';
import { parseMarkdown, safeHref, type Block, type Inline } from './markdown.ts';

/**
 * Markdown from a document as React elements, so no HTML in it is ever interpreted. Adapted
 * from the structured contract view on archive/candidate/contract-custom.
 */
export function MarkdownText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {parseMarkdown(text).map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}

function InlineText({ content }: { content: readonly Inline[] }): ReactNode {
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

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case 'heading': {
      const Heading = (['h2', 'h3', 'h4', 'h5', 'h6', 'h6'] as const)[block.level - 1] ?? 'h6';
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
      return <pre>{block.text}</pre>;
    case 'table':
      return (
        <table>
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
