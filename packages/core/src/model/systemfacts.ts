import type {
  Component,
  DataStore,
  Document,
  Domain,
  Flow,
  Interaction,
  System,
} from '@domain-map/schema';
import { flattenSteps, stepComponents } from './flows.ts';
import type { DatasetModel } from './model.ts';

/** An interaction of a system with the rest, and the part of the system it belongs to. */
export interface SystemInteraction {
  interaction: Interaction;
  /** The component of the system that sends or receives it. */
  partId: string;
}

/** A component outside a system that the system talks with, in one direction. */
export interface SystemLink {
  componentId: string;
  interactions: SystemInteraction[];
  protocols: string[];
}

/** One system: its components, and how it talks with the rest, each interaction once. */
export interface SystemFacts {
  system: System;
  domain?: Domain;
  /** Its components, in dataset order. */
  components: Component[];
  /** Where its components call or send to outside it, by the component they reach. */
  sendsTo: SystemLink[];
  /** Who calls or sends to its components from outside it, by the component they come from. */
  receivesFrom: SystemLink[];
  /** The interactions between its own components. */
  internal: Interaction[];
  /** The flows with a step that touches one of its components. */
  flows: Flow[];
  dataStores: DataStore[];
  /** The contracts that document one of its components. */
  documents: Document[];
}

/** Describes a system, or returns undefined for an unknown one. */
export function describeSystem(model: DatasetModel, systemId: string): SystemFacts | undefined {
  const system = model.systems.get(systemId);
  if (!system) return undefined;
  const ids = new Set(model.componentsBySystem.get(systemId) ?? []);
  const components = [...ids].flatMap((id) => model.components.get(id) ?? []);

  const links = (direction: 'out' | 'in'): SystemLink[] => {
    const groups = new Map<string, SystemLink>();
    for (const interaction of model.interactions.values()) {
      const [own, other] =
        direction === 'out'
          ? [interaction.sourceId, interaction.targetId]
          : [interaction.targetId, interaction.sourceId];
      if (!ids.has(own) || ids.has(other)) continue;
      const link = groups.get(other) ?? { componentId: other, interactions: [], protocols: [] };
      groups.set(other, link);
      link.interactions.push({ interaction, partId: own });
      if (!link.protocols.includes(interaction.protocol)) link.protocols.push(interaction.protocol);
    }
    return [...groups.values()].sort((a, b) => b.interactions.length - a.interactions.length);
  };

  const internal = [...model.interactions.values()].filter(
    (interaction) => ids.has(interaction.sourceId) && ids.has(interaction.targetId),
  );
  const flows = [...model.flows.values()].filter((flow) =>
    flattenSteps(flow.steps).some(({ step }) =>
      stepComponents(model, step).some((id) => ids.has(id)),
    ),
  );
  const dataStores = [...model.dataStores.values()].filter((store) => ids.has(store.componentId));
  const documents = [...model.documents.values()].filter((document) =>
    (model.documentedBy.get(document.id) ?? []).some((id) => ids.has(id)),
  );
  const domain = system.domainId === undefined ? undefined : model.domains.get(system.domainId);
  return {
    system,
    ...(domain ? { domain } : {}),
    components,
    sendsTo: links('out'),
    receivesFrom: links('in'),
    internal,
    flows,
    dataStores,
    documents,
  };
}
