import { pickedComponents, type DatasetModel } from '@domain-map/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import type { MapScope } from '../app/scope.ts';

/** A domain, a system or a component the map's scope can hold, with what it holds. */
interface ScopeNode {
  id: string;
  kind: 'domain' | 'system' | 'component' | 'none';
  name: string;
  /** The components it holds, its own parts included. */
  componentIds: readonly string[];
  children: readonly ScopeNode[];
}

const KIND_LABELS: Record<ScopeNode['kind'], string> = {
  domain: 'domain',
  system: 'system',
  component: 'component',
  none: '',
};

/**
 * Above the map: what its own scope shows, with Edit and Show everything, or, with no scope, the
 * button that starts one. The picker lists the domains, their systems and components to check.
 */
export function MapScopeBar({ scope, shown }: { scope: MapScope | undefined; shown: number }) {
  const { model } = useModel();
  const route = useRoute();
  const [open, setOpen] = useState(false);
  const set = (extra: Record<string, string | undefined>) =>
    navigate(routeHash(route, extra), { replace: true });

  return (
    <div className="scope-bar">
      {scope ? (
        <p className="scope-summary" role="status">
          <strong>Your view:</strong> {describePicked(model, scope.ids)}
          {scope.around.size > 0 && `, and ${count(scope.around.size, 'component')} they talk with`}
          {' · '}
          {count(shown, 'component')} on the map
          {scope.unknown.length > 0 && ` · not in this dataset: ${scope.unknown.join(', ')}`}{' '}
          <button
            type="button"
            className="link-button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? 'Done' : 'Edit'}
          </button>{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setOpen(false);
              set({ show: undefined, around: undefined });
            }}
          >
            Show everything
          </button>
        </p>
      ) : (
        <button
          type="button"
          className="link-button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? 'Close the picker' : 'Choose what to show'}
        </button>
      )}
      {open && <ScopePicker scope={scope} onDone={() => setOpen(false)} />}
    </div>
  );
}

/** The domains, systems and components to check, with a search and what they talk with. */
function ScopePicker({ scope, onDone }: { scope: MapScope | undefined; onDone(): void }) {
  const { model } = useModel();
  const route = useRoute();
  const tree = useMemo(() => scopeTree(model), [model]);
  const picked = useMemo(
    () => pickedComponents(model, scope?.ids ?? []).componentIds,
    [model, scope],
  );
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => search.current?.focus(), []);
  const words = query.trim().toLowerCase();
  const shown = useMemo(() => (words ? matching(tree, words) : tree), [tree, words]);

  const write = (next: ReadonlySet<string>) => {
    const ids = compress(tree, next);
    navigate(
      routeHash(route, {
        show: ids.length > 0 ? ids.join(',') : undefined,
        around: ids.length > 0 ? (route.params.get('around') ?? undefined) : undefined,
      }),
      { replace: true },
    );
  };
  const toggleNode = (node: ScopeNode) => {
    const next = new Set(picked);
    if (stateOf(node, picked) === 'checked') for (const id of node.componentIds) next.delete(id);
    else for (const id of node.componentIds) next.add(id);
    write(next);
  };

  return (
    <div className="scope-picker" role="group" aria-label="Choose what the map shows">
      <div className="scope-picker-head">
        <input
          ref={search}
          type="search"
          className="scope-search"
          placeholder="Find a domain, system or component"
          aria-label="Find a domain, system or component"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={route.params.get('around') === '1'}
            disabled={picked.size === 0}
            onChange={(event) =>
              navigate(routeHash(route, { around: event.target.checked ? '1' : undefined }), {
                replace: true,
              })
            }
          />{' '}
          Also show what they talk with
        </label>
        <button type="button" onClick={onDone}>
          Done
        </button>
      </div>
      <p className="muted scope-hint">
        Check what the map should show. The address keeps it, so a link or a saved view shows the
        same map to someone else.
      </p>
      {shown.length === 0 ? (
        <p className="empty">Nothing is called that.</p>
      ) : (
        <ul className="scope-tree" role="list">
          {shown.map((node) => (
            <ScopeItem
              key={node.id}
              node={node}
              picked={picked}
              open={(id) => words !== '' || expanded.has(id)}
              onToggle={toggleNode}
              onExpand={(id) => {
                const next = new Set(expanded);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                setExpanded(next);
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ScopeItem({
  node,
  picked,
  open,
  onToggle,
  onExpand,
}: {
  node: ScopeNode;
  picked: ReadonlySet<string>;
  open(id: string): boolean;
  onToggle(node: ScopeNode): void;
  onExpand(id: string): void;
}) {
  const state = stateOf(node, picked);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = state === 'some';
  }, [state]);
  const expanded = open(node.id);
  const count = node.componentIds.length;
  return (
    <li data-scope-id={node.id}>
      <div className="scope-row">
        {node.children.length > 0 ? (
          <button
            type="button"
            className="scope-expand"
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${node.name}`}
            onClick={() => onExpand(node.id)}
          >
            {expanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="scope-expand" aria-hidden="true" />
        )}
        <label>
          <input
            ref={box}
            type="checkbox"
            checked={state === 'checked'}
            onChange={() => onToggle(node)}
          />{' '}
          {node.name}
          {node.kind !== 'component' && (
            <span className="muted">
              {' '}
              {KIND_LABELS[node.kind]} · {count}
            </span>
          )}
        </label>
      </div>
      {expanded && node.children.length > 0 && (
        <ul role="list">
          {node.children.map((child) => (
            <ScopeItem
              key={child.id}
              node={child}
              picked={picked}
              open={open}
              onToggle={onToggle}
              onExpand={onExpand}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Whether all, some or none of what a node holds is picked. */
function stateOf(node: ScopeNode, picked: ReadonlySet<string>): 'checked' | 'some' | 'none' {
  const inside = node.componentIds.filter((id) => picked.has(id)).length;
  if (inside === 0) return 'none';
  return inside === node.componentIds.length ? 'checked' : 'some';
}

/**
 * The domains with their subdomains, systems and components, and last the components without a
 * domain. A system stands in its own domain, or in that of its first component; a component that
 * hangs from another goes with it.
 */
export function scopeTree(model: DatasetModel): ScopeNode[] {
  const withParts = (id: string): string[] => [
    id,
    ...(model.childComponents.get(id) ?? []).flatMap(withParts),
  ];
  const componentNode = (id: string): ScopeNode => ({
    id,
    kind: 'component',
    name: model.components.get(id)?.name ?? id,
    componentIds: withParts(id),
    children: [],
  });
  const topLevel = [...model.components.values()].filter((item) => item.parentId === undefined);
  const systemDomain = (systemId: string) => {
    const system = model.systems.get(systemId);
    const first = model.componentsBySystem.get(systemId)?.[0];
    return system?.domainId ?? (first ? model.components.get(first)?.domainId : undefined);
  };
  const systemNode = (systemId: string): ScopeNode => {
    const parts = topLevel.filter((item) => item.systemId === systemId).map((item) => item.id);
    const children = parts.map(componentNode);
    return {
      id: systemId,
      kind: 'system',
      name: model.systems.get(systemId)?.name ?? systemId,
      componentIds: children.flatMap((child) => child.componentIds),
      children,
    };
  };
  const placed = (component: { systemId?: string }) =>
    component.systemId !== undefined && model.systems.has(component.systemId);
  const domainNode = (domainId: string, seen: Set<string>): ScopeNode => {
    seen.add(domainId);
    const subdomains = [...model.domains.values()]
      .filter((item) => item.parentId === domainId && !seen.has(item.id))
      .map((item) => domainNode(item.id, seen));
    const systems = [...model.systems.keys()]
      .filter((id) => systemDomain(id) === domainId)
      .map(systemNode);
    const components = topLevel
      .filter((item) => item.domainId === domainId && !placed(item))
      .map((item) => componentNode(item.id));
    const children = [...subdomains, ...systems, ...components];
    return {
      id: domainId,
      kind: 'domain',
      name: model.domains.get(domainId)?.name ?? domainId,
      componentIds: children.flatMap((child) => child.componentIds),
      children,
    };
  };
  const seen = new Set<string>();
  const roots = [...model.domains.values()]
    .filter((item) => item.parentId === undefined || !model.domains.has(item.parentId))
    .map((item) => domainNode(item.id, seen));
  const homeless = [
    ...[...model.systems.keys()]
      .filter((id) => {
        const domain = systemDomain(id);
        return domain === undefined || !model.domains.has(domain);
      })
      .map(systemNode),
    ...topLevel
      .filter(
        (item) =>
          (item.domainId === undefined || !model.domains.has(item.domainId)) && !placed(item),
      )
      .map((item) => componentNode(item.id)),
  ];
  if (homeless.length > 0)
    roots.push({
      id: 'scope:without-domain',
      kind: 'none',
      name: 'Without a domain',
      componentIds: homeless.flatMap((child) => child.componentIds),
      children: homeless,
    });
  return roots.filter((node) => node.componentIds.length > 0);
}

/**
 * The shortest list of IDs that picks a set of components: a domain or a system whose
 * components are all picked by its ID, the rest one by one.
 */
export function compress(tree: readonly ScopeNode[], picked: ReadonlySet<string>): string[] {
  const result: string[] = [];
  for (const node of tree) {
    const inside = node.componentIds.filter((id) => picked.has(id)).length;
    if (inside === 0) continue;
    if (node.kind !== 'none' && inside === node.componentIds.length) result.push(node.id);
    else result.push(...compress(node.children, picked));
  }
  return result;
}

/** The nodes whose name, or a descendant's, holds the words, with only those descendants. */
function matching(tree: readonly ScopeNode[], words: string): ScopeNode[] {
  return tree.flatMap((node) => {
    if (node.name.toLowerCase().includes(words) || node.id.includes(words)) return [node];
    const children = matching(node.children, words);
    return children.length > 0 ? [{ ...node, children }] : [];
  });
}

/** What was picked, counted by kind: "2 domains, 1 system and 3 components". */
export function describePicked(model: DatasetModel, ids: readonly string[]): string {
  const domains = ids.filter((id) => model.domains.has(id)).length;
  const systems = ids.filter((id) => model.systems.has(id)).length;
  const components = ids.filter((id) => model.components.has(id)).length;
  const parts = [
    domains ? count(domains, 'domain') : '',
    systems ? count(systems, 'system') : '',
    components ? count(components, 'component') : '',
  ].filter(Boolean);
  if (parts.length === 0) return 'nothing known';
  return parts.length === 1
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}
