import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { PageIcon } from './PageParts.tsx';
import { href } from './route.ts';
import { pageOf, trail } from './site.ts';

/** How a page was opened from the tree: a click, or a double-click that keeps it. */
export type OpenHow = 'click' | 'keep';

/**
 * The pages as a tree, from the sections down. The branch of the current page opens by
 * itself; arrow keys move, Left and Right fold.
 */
export function Tree({
  activeKey,
  onOpen,
  rootKeys,
  className = 'tree',
  dense = false,
}: {
  activeKey: string;
  onOpen?(key: string, how: OpenHow): void;
  rootKeys: readonly string[];
  className?: string;
  dense?: boolean;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(trail(activeKey).map((p) => p.key)));
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    setOpen((current) => {
      const next = new Set(current);
      for (const item of trail(activeKey)) next.add(item.key);
      return next;
    });
  }, [activeKey]);

  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeKey]);

  const toggle = (key: string, value?: boolean) =>
    setOpen((current) => {
      const next = new Set(current);
      if (value ?? !next.has(key)) next.add(key);
      else next.delete(key);
      return next;
    });

  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const items = [...(list.current?.querySelectorAll<HTMLAnchorElement>('a.tree-row') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLAnchorElement);
    if (index < 0) return;
    const key = items[index]?.dataset['key'] ?? '';
    if (event.key === 'ArrowDown') items[index + 1]?.focus();
    else if (event.key === 'ArrowUp') items[index - 1]?.focus();
    else if (event.key === 'ArrowRight') toggle(key, true);
    else if (event.key === 'ArrowLeft') {
      if (open.has(key) && pageOf(key).children.length > 0) toggle(key, false);
      else items.find((item) => item.dataset['key'] === pageOf(key).parent)?.focus();
    } else return;
    event.preventDefault();
  };

  const row = (key: string, depth: number) => {
    const item = pageOf(key);
    // The home page leads to the sections, which the tree lists as its roots.
    const hasChildren = item.children.length > 0 && key !== 'home';
    const expanded = open.has(key);
    const click = (event: MouseEvent) => {
      if (!onOpen) return;
      event.preventDefault();
      onOpen(key, event.detail > 1 ? 'keep' : 'click');
    };
    return (
      <li key={key} role="none">
        <a
          className={`tree-row s${item.slot}`}
          role="treeitem"
          aria-expanded={hasChildren ? expanded : undefined}
          aria-current={key === activeKey ? 'page' : undefined}
          data-key={key}
          href={href(key)}
          onClick={click}
          style={{ paddingLeft: `${(dense ? 6 : 10) + depth * (dense ? 12 : 14)}px` }}
        >
          {hasChildren ? (
            <span
              className="tree-twist"
              aria-hidden="true"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                toggle(key);
              }}
            >
              {expanded ? '▾' : '▸'}
            </span>
          ) : (
            <span className="tree-twist" aria-hidden="true" />
          )}
          <span className="tree-icon">
            <PageIcon page={item} size={dense ? 14 : 15} />
          </span>
          <span className="tree-label">{item.title}</span>
        </a>
        {hasChildren && expanded && (
          <ul role="group">{item.children.map((child) => row(child, depth + 1))}</ul>
        )}
      </li>
    );
  };

  return (
    <ul ref={list} className={className} role="tree" aria-label="Pages" onKeyDown={onKey}>
      {rootKeys.map((key) => row(key, 0))}
    </ul>
  );
}
