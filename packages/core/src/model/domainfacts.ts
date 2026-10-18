import type { Component, DataStore, Document, Domain, Flow } from '@domain-map/schema';
import { COVERAGE_LEVELS, type Coverage } from './coverage.ts';
import { flattenSteps, stepComponents } from './flows.ts';
import type { DatasetModel } from './model.ts';

/** The components of another domain that a domain talks with, in one direction. */
export interface DomainLink {
  /** The other domain, or undefined for components without a domain. */
  domainId?: string;
  componentIds: string[];
  protocols: string[];
  /** How many recorded interactions cross between the two. */
  interactions: number;
}

/** One domain as the anchor of a newcomer's visit: what it holds and how it connects. */
export interface DomainFacts {
  domain: Domain;
  parent?: Domain;
  subdomains: Domain[];
  /** Its components and those of its subdomains. */
  components: Component[];
  /** Where its components call or send to, grouped by the other domain. */
  dependsOn: DomainLink[];
  /** Who calls or sends to its components, grouped by the other domain. */
  usedBy: DomainLink[];
  /** The flows with a step that touches one of its components. */
  flows: Flow[];
  dataStores: DataStore[];
  /** The contracts that document one of its components. */
  documents: Document[];
  /** How many of its components are covered at each level, and how many do not say. */
  coverage: Record<Coverage | 'unstated', number>;
}

/** Describes a domain with its subdomains, or returns undefined for an unknown one. */
export function describeDomain(model: DatasetModel, domainId: string): DomainFacts | undefined {
  const domain = model.domains.get(domainId);
  if (!domain) return undefined;
  const within = new Set<string>([domainId]);
  // Subdomains in any depth; a parent cycle is reported elsewhere and stops here.
  for (let grew = true; grew;) {
    grew = false;
    for (const item of model.domains.values())
      if (item.parentId !== undefined && within.has(item.parentId) && !within.has(item.id)) {
        within.add(item.id);
        grew = true;
      }
  }
  const components = [...model.components.values()].filter(
    (component) => component.domainId !== undefined && within.has(component.domainId),
  );
  const ids = new Set(components.map((component) => component.id));

  const links = (direction: 'out' | 'in'): DomainLink[] => {
    const groups = new Map<string, DomainLink & { seen: Set<string> }>();
    for (const interaction of model.interactions.values()) {
      const [own, other] =
        direction === 'out'
          ? [interaction.sourceId, interaction.targetId]
          : [interaction.targetId, interaction.sourceId];
      if (!ids.has(own) || ids.has(other)) continue;
      const otherDomain = model.components.get(other)?.domainId;
      const key = otherDomain ?? '';
      const group = groups.get(key) ?? {
        ...(otherDomain !== undefined ? { domainId: otherDomain } : {}),
        componentIds: [],
        protocols: [],
        interactions: 0,
        seen: new Set<string>(),
      };
      groups.set(key, group);
      group.interactions += 1;
      if (!group.seen.has(other)) {
        group.seen.add(other);
        group.componentIds.push(other);
      }
      if (!group.protocols.includes(interaction.protocol))
        group.protocols.push(interaction.protocol);
    }
    return [...groups.values()]
      .map(({ seen: _seen, ...link }) => link)
      .sort((a, b) => b.interactions - a.interactions);
  };

  const flows = [...model.flows.values()].filter((flow) =>
    flattenSteps(flow.steps).some(({ step }) =>
      stepComponents(model, step).some((id) => ids.has(id)),
    ),
  );
  const dataStores = [...model.dataStores.values()].filter((store) => ids.has(store.componentId));
  const documents = [...model.documents.values()].filter((document) =>
    (model.documentedBy.get(document.id) ?? []).some((id) => ids.has(id)),
  );
  const coverage: Record<Coverage | 'unstated', number> = {
    covered: 0,
    partial: 0,
    uncovered: 0,
    unstated: 0,
  };
  for (const component of components) {
    const level = component.coverage;
    coverage[level !== undefined && COVERAGE_LEVELS.includes(level) ? level : 'unstated'] += 1;
  }

  const parent = domain.parentId === undefined ? undefined : model.domains.get(domain.parentId);
  return {
    domain,
    ...(parent ? { parent } : {}),
    subdomains: [...model.domains.values()].filter((item) => item.parentId === domainId),
    components,
    dependsOn: links('out'),
    usedBy: links('in'),
    flows,
    dataStores,
    documents,
    coverage,
  };
}
