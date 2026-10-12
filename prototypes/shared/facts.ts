import {
  aggregateInteractions,
  componentLabel,
  evidenceStatus,
  flowsInvolving,
  summarizeCounts,
  type DatasetModel,
  type DocTarget,
} from '@domain-map/core';

export interface Connection {
  otherId: string;
  otherName: string;
  /** Protocols with counts, for example "http ×5". */
  summary: string;
  names: string[];
}

/** Everything a details panel shows about a component, taken from the dataset. */
export interface ComponentFacts {
  id: string;
  name: string;
  kind: string;
  technology: string;
  purpose: string;
  domainName?: string;
  otherNames: string[];
  flags: string[];
  calls: Connection[];
  calledBy: Connection[];
  provides: string[];
  data: { entity: string; entityId: string; store: string; mode: string }[];
  flows: { id: string; name: string }[];
  runsOn: { environment: string; path: string }[];
}

const NOTABLE_FLAGS = new Set(['unresolved', 'outdated', 'contradicted', 'inferred', 'asserted']);

export function describeComponent(
  model: DatasetModel,
  id: string,
  now = new Date(),
): ComponentFacts {
  const component = model.components.get(id);
  const label = componentLabel(model, id);
  const name = (otherId: string) => model.components.get(otherId)?.name ?? otherId;
  const connections = (outgoing: boolean): Connection[] =>
    aggregateInteractions([...((outgoing ? model.outgoing : model.incoming).get(id) ?? [])]).map(
      (edge) => {
        const otherId = outgoing ? edge.targetId : edge.sourceId;
        return {
          otherId,
          otherName: name(otherId),
          summary: summarizeCounts(edge.protocols),
          names: edge.interactionIds.map(
            (interactionId) => model.interactions.get(interactionId)?.name ?? interactionId,
          ),
        };
      },
    );

  const provides = new Set<string>();
  for (const interaction of model.incoming.get(id) ?? []) {
    for (const target of interaction.targets ?? []) provides.add(targetText(model, target));
  }

  const data: ComponentFacts['data'] = [];
  for (const interaction of model.outgoing.get(id) ?? []) {
    for (const access of interaction.dataAccess ?? []) {
      const entry = model.dataEntities.get(access.entityId);
      if (!entry) continue;
      const store = model.components.get(entry.store.componentId)?.name ?? entry.store.id;
      const item = {
        entity: entry.entity.name,
        entityId: access.entityId,
        store,
        mode: access.mode,
      };
      if (
        !data.some((existing) => existing.entity === item.entity && existing.mode === item.mode)
      ) {
        data.push(item);
      }
    }
  }

  const runsOn = (model.deploymentsByComponent.get(id) ?? []).map((deployment) => {
    const path: string[] = [];
    let resourceId: string | undefined = deployment.resourceId;
    while (resourceId !== undefined) {
      const resource = model.deploymentResources.get(resourceId);
      if (!resource) break;
      path.unshift(resource.name);
      resourceId = resource.parentId;
    }
    return {
      environment: deployment.environmentId
        ? (model.environments.get(deployment.environmentId)?.name ?? deployment.environmentId)
        : 'Every environment',
      path: path.join(' / '),
    };
  });

  const facts: ComponentFacts = {
    id,
    name: label.name,
    kind: label.kind,
    technology: label.technology,
    purpose: label.purpose,
    otherNames: [...(component?.aliases ?? []), ...(component?.codenames ?? [])],
    flags: evidenceStatus(model, id, now).flags.filter((flag) => NOTABLE_FLAGS.has(flag)),
    calls: connections(true),
    calledBy: connections(false),
    provides: [...provides],
    data,
    flows: flowsInvolving(model, id).map((flow) => ({ id: flow.id, name: flow.name })),
    runsOn,
  };
  const domainName = component?.domainId ? model.domains.get(component.domainId)?.name : undefined;
  if (domainName) facts.domainName = domainName;
  return facts;
}

/** A short label for a documentation target, such as "createCharge · Payment provider API". */
export function targetText(model: DatasetModel, target: DocTarget): string {
  const document = model.documents.get(target.documentId)?.name ?? target.documentId;
  const place =
    target.operationId ??
    (target.method && target.path ? `${target.method.toUpperCase()} ${target.path}` : undefined) ??
    (target.channel
      ? target.message
        ? `${target.channel} / ${target.message}`
        : target.channel
      : undefined) ??
    target.pointer ??
    target.label;
  return place ? `${place} · ${document}` : document;
}
