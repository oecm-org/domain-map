import type { StoreFacts } from '@domain-map/core';
import type { DataRendererProps, DataSelection } from './renderer.ts';
import { storeOfSelection, type DataScope } from './scope.ts';
import { count } from '../components/count.ts';
import { Hint } from '../components/Hint.tsx';

/**
 * The stores a view shows when it cannot show every one at once: the store of the selection, or
 * the stores of the tables a selected component touches, or none, in which case the view offers
 * the list of stores instead.
 */
export function storesInView(
  scope: DataScope,
  selection: DataSelection | undefined,
  whole: boolean,
): { stores: readonly StoreFacts[]; partial: boolean } {
  if (whole) return { stores: scope.stores, partial: false };
  const storeId = storeOfSelection(scope, selection);
  if (storeId) {
    const store = scope.store(storeId);
    return { stores: store ? [store] : [], partial: true };
  }
  if (selection?.type === 'component') {
    const touched = new Set(
      scope.componentAccess(selection.id).map((item) => scope.entity(item.entityId)?.storeId),
    );
    return { stores: scope.stores.filter((store) => touched.has(store.id)), partial: true };
  }
  return { stores: [], partial: true };
}

/** Says that the view shows part of the stores, and why. */
export function PartialNote({ scope, what }: { scope: DataScope; what: string }) {
  return (
    <p className="data-note">
      One of {scope.stores.length} data stores{' '}
      <Hint label="Why not all">
        They are too many for one {what}, so it shows the store you are on. Pick another one in the
        details or in the list view.
      </Hint>
    </p>
  );
}

/** The stores to pick from, when the view would be too large to draw them all. */
export function StoreChooser({
  scope,
  what,
  selectionHref,
}: {
  scope: DataScope;
  what: string;
  selectionHref: DataRendererProps['selectionHref'];
}) {
  return (
    <div className="data-chooser">
      <p className="data-note">
        Pick a store{' '}
        <Hint label="Why not all">
          {scope.stores.length} data stores and {scope.entities.length} tables are too many for one{' '}
          {what}.
        </Hint>
      </p>
      <ul>
        {scope.stores.map((store) => (
          <li key={store.id} data-item={`store:${store.id}`}>
            <a
              href={selectionHref({ type: 'store', id: store.id })}
              data-item-label
              data-item-target
            >
              {store.name}
            </a>{' '}
            <span className="muted">
              {store.engine} · {count(store.entities.length, 'table')} ·{' '}
              {count(store.users.length, 'user')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
