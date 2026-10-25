import type { ContractOperation } from '@domain-map/core';
import { useEffect, useMemo, useState } from 'react';
import { HoverCard } from '../../components/HoverCard.tsx';
import { OperationBadge } from '../ContractPanel.tsx';
import type { ContractRendererProps } from '../renderer.ts';
import { useContracts } from '../scope.ts';
import { placeOf } from '../present.ts';
import {
  findPathNode,
  operationsUnder,
  pathTo,
  pathTrees,
  type PathNode,
  type PathTree,
} from './paths.ts';

type Href = ContractRendererProps['selectionHref'];

/**
 * Every operation by its place, as trees in the side list: paths, procedures and channels, a
 * segment a row. A row opens and closes its branch; its name lists everything under it on the
 * page; an operation opens it.
 */
export function PathTreeNav({
  operations,
  selectedPath,
  selectedOperation,
  onPath,
  selectionHref,
}: {
  operations: readonly ContractOperation[];
  /** The key of the node whose operations the page lists. */
  selectedPath: string | undefined;
  selectedOperation: string | undefined;
  onPath(key: string): void;
  selectionHref: Href;
}) {
  const trees = useMemo(() => pathTrees(operations), [operations]);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  // The way down to what is selected stands open.
  useEffect(() => {
    const trail = selectedOperation
      ? pathTo(trees, (node) => node.operations.some((item) => item.key === selectedOperation))
      : selectedPath
        ? pathTo(trees, (node) => node.key === selectedPath)
        : [];
    if (trail.length === 0) return;
    setOpen((current) => new Set([...current, ...trail]));
  }, [trees, selectedPath, selectedOperation]);
  const toggle = (key: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (trees.length === 0)
    return <p className="empty">No operation has a path, a procedure or a channel.</p>;
  return (
    <>
      {trees.map((tree) => (
        <section key={tree.family} className="nav-family path-family">
          <h2>
            <button
              type="button"
              className="path-name"
              aria-current={selectedPath === tree.root.key ? 'true' : undefined}
              onClick={() => onPath(tree.root.key)}
            >
              {tree.title}
            </button>
            <span className="path-count">{tree.root.count}</span>
          </h2>
          <ul className="path-tree" role="tree" aria-label={tree.title}>
            {tree.root.children.map((node) => (
              <PathRow
                key={node.key}
                node={node}
                tree={tree}
                open={open}
                onToggle={toggle}
                selectedPath={selectedPath}
                selectedOperation={selectedOperation}
                onPath={onPath}
                selectionHref={selectionHref}
              />
            ))}
            {tree.root.operations.map((operation) => (
              <OperationRow
                key={operation.key}
                operation={operation}
                label={placeOf(operation)}
                selected={operation.key === selectedOperation}
                selectionHref={selectionHref}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function PathRow({
  node,
  tree,
  open,
  onToggle,
  selectedPath,
  selectedOperation,
  onPath,
  selectionHref,
}: {
  node: PathNode;
  tree: PathTree;
  open: ReadonlySet<string>;
  onToggle(key: string): void;
  selectedPath: string | undefined;
  selectedOperation: string | undefined;
  onPath(key: string): void;
  selectionHref: Href;
}) {
  const expanded = open.has(node.key);
  return (
    <li role="treeitem" aria-expanded={expanded} aria-selected={node.key === selectedPath}>
      <span className="path-row">
        <button
          type="button"
          className="path-toggle"
          aria-label={expanded ? `Close ${node.prefix}` : `Open ${node.prefix}`}
          onClick={() => onToggle(node.key)}
        >
          {expanded ? '▾' : '▸'}
        </button>
        <button
          type="button"
          className="path-name"
          title={node.prefix}
          aria-current={node.key === selectedPath ? 'true' : undefined}
          onClick={() => {
            onPath(node.key);
            if (!expanded) onToggle(node.key);
          }}
        >
          {node.label}
        </button>
        <span className="path-count">{node.count}</span>
      </span>
      {expanded && (
        <ul role="group">
          {node.operations.map((operation) => (
            <OperationRow
              key={operation.key}
              operation={operation}
              label={
                tree.family === 'http' ? (operation.method ?? '').toUpperCase() : operation.name
              }
              selected={operation.key === selectedOperation}
              selectionHref={selectionHref}
            />
          ))}
          {node.children.map((child) => (
            <PathRow
              key={child.key}
              node={child}
              tree={tree}
              open={open}
              onToggle={onToggle}
              selectedPath={selectedPath}
              selectedOperation={selectedOperation}
              onPath={onPath}
              selectionHref={selectionHref}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function OperationRow({
  operation,
  label,
  selected,
  selectionHref,
}: {
  operation: ContractOperation;
  label: string;
  selected: boolean;
  selectionHref: Href;
}) {
  return (
    <li role="treeitem" aria-selected={selected}>
      <a
        className="nav-op path-op"
        href={selectionHref({ type: 'operation', key: operation.key })}
        aria-current={selected ? 'true' : undefined}
        title={operation.title}
      >
        <OperationBadge operation={operation} />
        <span className="nav-op-text">{operation.title || label}</span>
        {operation.uses.length === 0 && <span className="nav-unused">unused</span>}
      </a>
    </li>
  );
}

/**
 * Everything under a place, from every document that has it: each operation with its place, who
 * serves it and how many components use it.
 */
export function PathPage({ pathKey, selectionHref }: { pathKey: string; selectionHref: Href }) {
  const scope = useContracts();
  const trees = useMemo(() => pathTrees([...scope.operations.values()]), [scope]);
  const node = findPathNode(trees, pathKey);
  if (!node) return <p className="empty">Nothing lies under this place any more.</p>;
  const operations = operationsUnder(node);
  const providers = new Set(operations.flatMap((item) => item.providers));
  return (
    <article className="ov-article">
      <header className="ov-head">
        <p className="ov-eyebrow">Everything under</p>
        <h2 className="path-title">
          <code>{node.prefix || node.label}</code>
        </h2>
        <p className="ov-stats">
          <span>
            <strong>{operations.length}</strong> operations
          </span>
          <span>
            <strong>{providers.size}</strong> served by
          </span>
          <span
            className={operations.some((item) => item.uses.length === 0) ? 'ov-warn' : undefined}
          >
            <strong>{operations.filter((item) => item.uses.length === 0).length}</strong> unused
          </span>
        </p>
      </header>
      <table className="ov-table" aria-label={`Operations under ${node.prefix || node.label}`}>
        <thead>
          <tr>
            <th scope="col">Operation</th>
            <th scope="col">Served by</th>
            <th scope="col">Used by</th>
            <th scope="col">Document</th>
          </tr>
        </thead>
        <tbody>
          {operations.map((operation) => {
            const users = [...new Set(operation.uses.map((use) => use.user))];
            const document = scope.documentOf(operation);
            return (
              <tr key={operation.key}>
                <td>
                  <a
                    className="ref-overview-op"
                    href={selectionHref({ type: 'operation', key: operation.key })}
                  >
                    <OperationBadge operation={operation} />
                    <code>{placeOf(operation)}</code>
                  </a>
                  <span className="ov-sub">{operation.title}</span>
                </td>
                <td>{operation.providers.map((id) => scope.componentName(id)).join(', ')}</td>
                <td>
                  {users.length === 0 ? (
                    <span className="chip warn">unused</span>
                  ) : (
                    <HoverCard
                      label={`Who uses ${operation.title}`}
                      interactive
                      align="end"
                      trigger={(describedBy) => (
                        <span
                          className="ov-count ov-users"
                          tabIndex={0}
                          aria-describedby={describedBy}
                        >
                          {users.length} {users.length === 1 ? 'component' : 'components'}
                        </span>
                      )}
                    >
                      <span className="hovercard-title">Used by</span>
                      <span className="ov-user-list">
                        {users.map((user) => (
                          <a
                            key={user}
                            className="ov-link ov-quiet"
                            href={selectionHref({ type: 'component', id: user })}
                          >
                            {scope.componentName(user)}
                          </a>
                        ))}
                      </span>
                    </HoverCard>
                  )}
                </td>
                <td>
                  {document && (
                    <a
                      className="ov-link ov-quiet"
                      href={selectionHref({ type: 'document', id: document.id })}
                    >
                      {document.name}
                    </a>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </article>
  );
}
