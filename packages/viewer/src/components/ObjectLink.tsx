import { useModel } from '../app/dataset.tsx';
import { ComponentLink, ExternalLink, useHref } from './links.tsx';

/** Links to any dataset object by ID, choosing the view that fits its kind. */
export function ObjectLink({ id }: { id: string }) {
  const { model } = useModel();
  const href = useHref();
  if (model.components.has(id)) return <ComponentLink id={id} />;
  const system = model.systems.get(id);
  if (system) return <a href={href(['system', id])}>{system.name}</a>;
  const domain = model.domains.get(id);
  if (domain) return <a href={href([], { domain: id })}>{domain.name}</a>;
  const flow = model.flows.get(id);
  if (flow) return <a href={href(['flow', id])}>{flow.name}</a>;
  const entity = model.dataEntities.get(id);
  if (entity) {
    return <a href={href(['data', entity.store.id, id])}>{entity.entity.name}</a>;
  }
  const store = model.dataStores.get(id);
  if (store)
    return <a href={href(['data', id])}>{model.components.get(store.componentId)?.name ?? id}</a>;
  const document = model.documents.get(id);
  if (document) return <a href={href(['contract', id])}>{document.name}</a>;
  const interaction = model.interactions.get(id);
  if (interaction) {
    return (
      <a href={href(['pair', interaction.sourceId, interaction.targetId], { interaction: id })}>
        {interaction.name ?? id}
      </a>
    );
  }
  const term = model.glossary.get(id);
  if (term) return <a href={href(['glossary'], { term: id })}>{term.term}</a>;
  const repository = model.repositories.get(id);
  if (repository) {
    return repository.url ? (
      <ExternalLink url={repository.url}>{repository.name}</ExternalLink>
    ) : (
      <>{repository.name}</>
    );
  }
  const resource = model.deploymentResources.get(id);
  if (resource) return <>{resource.name}</>;
  return <code>{id}</code>;
}
