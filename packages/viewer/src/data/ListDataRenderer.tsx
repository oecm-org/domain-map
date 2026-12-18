import {
  compareStructures,
  entityStructures,
  entityUsage,
  hasDifferences,
  ORIGIN_BASIS,
  type DataSnapshot,
  type StructureDifference,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { useRoute } from '../app/router.ts';
import { ComponentLink, PairLink, useHref } from '../components/links.tsx';
import { NotFound } from '../views/NotFound.tsx';
import {
  DATA_RENDERER_API_VERSION,
  type DataRenderer,
  type DataRendererProps,
} from './renderer.ts';
import { useDataScope, type DataScope } from './scope.ts';

/** The interactions that read or write an entity and count under the filters, in dataset order. */
function usageOf(scope: DataScope, entityId: string) {
  const counted = new Set(
    (scope.entity(entityId)?.access ?? []).flatMap((item) =>
      item.interactions.map((interaction) => interaction.id),
    ),
  );
  return entityUsage(scope.model, entityId).filter(({ interaction }) =>
    counted.has(interaction.id),
  );
}

/**
 * The data as pages of lists and tables: the stores, a store with its tables, a table with its
 * fields, keys and indexes in one snapshot at a time, and a component with what it uses. It is
 * the accessible view and draws every page.
 */
export const listDataRenderer: DataRenderer = {
  id: 'list',
  label: 'List',
  apiVersion: DATA_RENDERER_API_VERSION,
  Component: ListData,
};

function ListData({ selection }: DataRendererProps) {
  const { model } = useModel();
  if (selection === undefined) return <DataStores />;
  if (selection.type === 'store') return <DataStore storeId={selection.id} />;
  if (selection.type === 'component') return <DataUser componentId={selection.id} />;
  const storeId = model.dataEntities.get(selection.id)?.store.id ?? '';
  return <DataEntity storeId={storeId} entityId={selection.id} />;
}

function DataStores() {
  const { model } = useModel();
  const scope = useDataScope();
  const href = useHref();
  const stores = scope.stores.flatMap((facts) => model.dataStores.get(facts.id) ?? []);
  return (
    <section aria-label="Data stores">
      {stores.length === 0 ? (
        <p className="empty">
          {model.dataStores.size === 0
            ? 'This dataset describes no data stores.'
            : 'No data store matches the filters.'}
        </p>
      ) : (
        <ul className="flow-list">
          {stores.map((store) => (
            <li key={store.id} className="card">
              <h2 data-item={`store:${store.id}`}>
                <a href={href(['data', store.id])} data-item-label data-item-target>
                  {model.components.get(store.componentId)?.name ?? store.id}
                </a>
              </h2>
              <p className="muted">
                {store.engine}
                {store.engineVersion ? ` ${store.engineVersion}` : ''}, {store.entities.length}{' '}
                entities, {store.snapshots?.length ?? 0} structure snapshots
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DataStore({ storeId }: { storeId: string }) {
  const { model } = useModel();
  const scope = useDataScope();
  const href = useHref();
  const store = model.dataStores.get(storeId);
  if (!store) return <NotFound what={`data store '${storeId}'`} />;
  return (
    <div>
      <header>
        <p className="label-line">
          <span className="kind">{store.engine}</span>
          {store.engineVersion && <span className="muted">version {store.engineVersion}</span>}
          <ComponentLink id={store.componentId}>component details</ComponentLink>
        </p>
        {store.description && <p className="lead">{store.description}</p>}
      </header>
      <section className="card" aria-labelledby="entities-title">
        <h2 id="entities-title">Tables and collections</h2>
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Kind</th>
              <th scope="col">Business meaning</th>
              <th scope="col">Used by</th>
            </tr>
          </thead>
          <tbody>
            {store.entities.map((entity) => (
              <tr key={entity.id} data-item={`entity:${entity.id}`}>
                <td>
                  <a href={href(['data', store.id, entity.id])} data-item-label data-item-target>
                    <code>
                      {entity.namespace ? `${entity.namespace}.${entity.name}` : entity.name}
                    </code>
                  </a>
                </td>
                <td>{entity.kind ?? ''}</td>
                <td>{entity.description ?? ''}</td>
                <td>{usageOf(scope, entity.id).length} interactions</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card" aria-labelledby="snapshots-title">
        <h2 id="snapshots-title">Where the structure comes from</h2>
        {store.snapshots?.length ? (
          <ul>
            {store.snapshots.map((snapshot) => (
              <li key={snapshot.id}>
                <strong>{originText(snapshot)}</strong>
                {snapshot.description && <span className="muted"> {snapshot.description}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">No structure is recorded for this store.</p>
        )}
      </section>
    </div>
  );
}

function DataEntity({ storeId, entityId }: { storeId: string; entityId: string }) {
  const { model } = useModel();
  const scope = useDataScope();
  const route = useRoute();
  const href = useHref();
  const entry = model.dataEntities.get(entityId);
  if (!entry || entry.store.id !== storeId)
    return <NotFound what={`table or collection '${entityId}'`} />;
  const { entity, store } = entry;
  const structures = entityStructures(model, entityId);
  const selectedId = route.params.get('snapshot') ?? structures[0]?.snapshot.id;
  const selected = structures.find((item) => item.snapshot.id === selectedId) ?? structures[0];
  const others = structures.filter((item) => item !== selected);
  const differences = selected
    ? others.map((other) => ({
        other,
        difference: compareStructures(selected.structure, other.structure),
      }))
    : [];
  const highlighted = new Set(
    differences.flatMap(({ difference }) => [
      ...difference.fieldsOnlyInFirst,
      ...difference.changedFields.map((item) => item.name),
      ...difference.indexesOnlyInFirst,
    ]),
  );
  const usage = usageOf(scope, entityId);

  return (
    <div>
      <header data-item={`entity:${entity.id}`} aria-current="true">
        <p className="label-line">
          {entity.kind && <span className="kind">{entity.kind}</span>}
          <span className="muted">
            {store.engine}
            {store.engineVersion ? ` ${store.engineVersion}` : ''}
          </span>
        </p>
        {entity.description && <p className="lead">{entity.description}</p>}
      </header>

      <section className="card" aria-labelledby="usage-title">
        <h2 id="usage-title">Used by</h2>
        {usage.length === 0 ? (
          <p className="empty">No recorded interaction reads or writes it.</p>
        ) : (
          <ul>
            {usage.map(({ interaction, mode }) => (
              <li key={`${interaction.id}:${mode}`}>
                <ComponentLink id={interaction.sourceId} />
                <Projects componentId={interaction.sourceId} /> {modeText(mode)} it:{' '}
                <PairLink first={interaction.sourceId} second={interaction.targetId}>
                  {interaction.name ?? interaction.id}
                </PairLink>
              </li>
            ))}
          </ul>
        )}
      </section>

      {structures.length === 0 ? (
        <p className="empty">No structure is recorded for this entity.</p>
      ) : (
        <section aria-labelledby="structure-title">
          <h2 id="structure-title">Structure</h2>
          <nav className="segmented" aria-label="Structure source">
            {structures.map(({ snapshot }) => (
              <a
                key={snapshot.id}
                href={href(['data', store.id, entityId], { snapshot: snapshot.id })}
                aria-current={snapshot.id === selected?.snapshot.id ? 'page' : undefined}
              >
                {originLabel(snapshot)}
              </a>
            ))}
          </nav>
          {selected && (
            <div className="card">
              <p className="muted">{originText(selected.snapshot)}</p>
              <table aria-label="Fields">
                <thead>
                  <tr>
                    <th scope="col">Field</th>
                    <th scope="col">Type</th>
                    <th scope="col">Nullable</th>
                    <th scope="col">Default</th>
                    <th scope="col">Known as</th>
                    <th scope="col">Meaning</th>
                  </tr>
                </thead>
                <tbody>
                  {(selected.structure.fields ?? []).map((field) => (
                    <tr
                      key={field.name}
                      className={highlighted.has(field.name) ? 'highlight' : undefined}
                    >
                      <td>
                        <code>{field.name}</code>
                      </td>
                      <td>
                        <code>{field.type}</code>
                      </td>
                      <td>{field.nullable === undefined ? '' : field.nullable ? 'yes' : 'no'}</td>
                      <td>{field.default !== undefined ? <code>{field.default}</code> : ''}</td>
                      <td>{field.basis ?? ORIGIN_BASIS[selected.snapshot.origin]}</td>
                      <td>{field.description ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {selected.structure.keys?.length ? (
                <>
                  <h3>Keys</h3>
                  <ul>
                    {selected.structure.keys.map((key, index) => (
                      <li key={index}>
                        {key.kind} key{key.name ? ` ${key.name}` : ''} on{' '}
                        <code>{key.fields.join(', ')}</code>
                        {key.references && (
                          <>
                            {' '}
                            {'→'} <EntityLink id={key.references.entityId} />{' '}
                            <code>{key.references.fields.join(', ')}</code>
                          </>
                        )}
                        {key.description && <span className="muted"> {key.description}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {selected.structure.indexes?.length ? (
                <>
                  <h3>Indexes</h3>
                  <table aria-label="Indexes">
                    <thead>
                      <tr>
                        <th scope="col">Index</th>
                        <th scope="col">Fields</th>
                        <th scope="col">Unique</th>
                        <th scope="col">Method</th>
                        <th scope="col">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.structure.indexes.map((index) => (
                        <tr
                          key={index.name}
                          className={highlighted.has(index.name) ? 'highlight' : undefined}
                        >
                          <td>
                            <code>{index.name}</code>
                          </td>
                          <td>
                            <code>{index.fields.join(', ')}</code>
                          </td>
                          <td>{index.unique ? 'yes' : 'no'}</td>
                          <td>{index.method ?? ''}</td>
                          <td>{index.description ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : null}
              {selected.structure.relations?.length ? (
                <>
                  <h3>Relationships</h3>
                  <ul>
                    {selected.structure.relations.map((relation, index) => (
                      <li key={index}>
                        <code>{relation.fields.join(', ')}</code> {'→'}{' '}
                        <EntityLink id={relation.references.entityId} />{' '}
                        <code>{relation.references.fields.join(', ')}</code>
                        {relation.cardinality && (
                          <span className="muted"> ({relation.cardinality})</span>
                        )}{' '}
                        {relation.basis && (
                          <span
                            className={
                              relation.basis === 'inferred' || relation.basis === 'asserted'
                                ? 'badge badge-warning'
                                : 'badge badge-info'
                            }
                          >
                            {relation.basis}
                          </span>
                        )}
                        {relation.description && (
                          <div className="muted">{relation.description}</div>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          )}
          {differences.length > 0 && selected && (
            <section className="card" aria-labelledby="differences-title">
              <h2 id="differences-title">Differences between sources</h2>
              {differences.map(({ other, difference }) => (
                <Difference
                  key={other.snapshot.id}
                  first={originLabel(selected.snapshot)}
                  second={originLabel(other.snapshot)}
                  difference={difference}
                />
              ))}
            </section>
          )}
        </section>
      )}
    </div>
  );
}

/** What one component reads and writes. */
function DataUser({ componentId }: { componentId: string }) {
  const { model } = useModel();
  const scope = useDataScope();
  const component = model.components.get(componentId);
  if (!component) return <NotFound what={`component '${componentId}'`} />;
  const used = scope.componentAccess(componentId);
  return (
    <div>
      <p className="label-line">
        <span className="kind">{component.kind}</span>
        <ComponentLink id={componentId}>component details</ComponentLink>
      </p>
      {component.purpose && <p className="lead">{component.purpose}</p>}
      <section className="card" aria-labelledby="user-title">
        <h2 id="user-title">Reads and writes</h2>
        {used.length === 0 ? (
          <p className="empty">No recorded interaction reads or writes data.</p>
        ) : (
          <ul>
            {used.map((item) => (
              <li key={item.entityId}>
                {capitalize(modeText(item.mode))} <EntityLink id={item.entityId} />:{' '}
                {item.interactions.map((interaction) => interaction.name).join(', ')}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Difference({
  first,
  second,
  difference,
}: {
  first: string;
  second: string;
  difference: StructureDifference;
}) {
  if (!hasDifferences(difference)) {
    return (
      <p>
        {first} and {second} describe the same structure.
      </p>
    );
  }
  const item = (label: string, values: readonly string[]) =>
    values.length > 0 ? (
      <li>
        {label}: <code>{values.join(', ')}</code>
      </li>
    ) : null;
  return (
    <div>
      <h3>
        {first} compared with {second}
      </h3>
      <ul>
        {item(`Fields only in ${first}`, difference.fieldsOnlyInFirst)}
        {item(`Fields only in ${second}`, difference.fieldsOnlyInSecond)}
        {difference.changedFields.map((change) => (
          <li key={change.name}>
            <code>{change.name}</code> is <code>{change.first.type}</code> in {first} and{' '}
            <code>{change.second.type}</code> in {second}
          </li>
        ))}
        {item(`Indexes only in ${first}`, difference.indexesOnlyInFirst)}
        {item(`Indexes only in ${second}`, difference.indexesOnlyInSecond)}
        {item(`Keys only in ${first}`, difference.keysOnlyInFirst)}
        {item(`Keys only in ${second}`, difference.keysOnlyInSecond)}
      </ul>
    </div>
  );
}

function EntityLink({ id }: { id: string }) {
  const { model } = useModel();
  const href = useHref();
  const entry = model.dataEntities.get(id);
  if (!entry) return <code>{id}</code>;
  const name = entry.entity.namespace
    ? `${entry.entity.namespace}.${entry.entity.name}`
    : entry.entity.name;
  return (
    <a href={href(['data', entry.store.id, id])}>
      <code>{name}</code>
    </a>
  );
}

function originLabel(snapshot: DataSnapshot): string {
  switch (snapshot.origin) {
    case 'model':
      return 'Model';
    case 'migrations':
      return 'Expected (migrations)';
    case 'export':
      return `Captured${snapshot.environmentId ? ` (${snapshot.environmentId})` : ''}`;
    case 'documentation':
      return 'Documented';
    case 'inferred':
      return 'Inferred';
  }
}

function originText(snapshot: DataSnapshot): string {
  const basis = ORIGIN_BASIS[snapshot.origin];
  switch (snapshot.origin) {
    case 'model':
      return `The tables as the model describes them (${basis}).`;
    case 'migrations':
      return `Expected state according to the migration scripts (${basis}).`;
    case 'export':
      return `Captured from ${snapshot.environmentId ?? 'an environment'}${snapshot.capturedAt ? ` on ${snapshot.capturedAt}` : ''} (${basis}).`;
    case 'documentation':
      return `Documented structure (${basis}).`;
    case 'inferred':
      return `Inferred structure (${basis}); treat it with care.`;
  }
}

function modeText(mode: string): string {
  return mode === 'read-write' ? 'reads and writes' : mode === 'read' ? 'reads' : 'writes';
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The projects (repositories) a component is built from, in brackets after its name. */
function Projects({ componentId }: { componentId: string }) {
  const names = useDataScope().projectsOf(componentId);
  return names.length > 0 ? <span className="muted"> ({names.join(', ')})</span> : null;
}
