import type { Source } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

/** A version that runs, in one environment or, without one, in every environment. */
export interface RunningVersion {
  environmentId?: string;
  version: string;
}

/** The versions a component was described at, and those that run. */
export interface ComponentVersions {
  /** Its sources that name the version they were read at. */
  described: { source: Source; version: string }[];
  /** Its deployments that name the version that runs, in dataset order. */
  running: RunningVersion[];
  /**
   * The versions that run and that no source of its description was read at, when both are known:
   * there, the description may be behind what runs.
   */
  newer: RunningVersion[];
}

/** What a component's description was read at, what runs where, and where they differ. */
export function componentVersions(model: DatasetModel, componentId: string): ComponentVersions {
  const component = model.components.get(componentId);
  const described = (component?.sourceIds ?? []).flatMap((id) => {
    const source = model.sources.get(id);
    return source?.version !== undefined ? [{ source, version: source.version }] : [];
  });
  const running = (model.deploymentsByComponent.get(componentId) ?? []).flatMap((deployment) =>
    deployment.version === undefined
      ? []
      : [
          {
            ...(deployment.environmentId !== undefined
              ? { environmentId: deployment.environmentId }
              : {}),
            version: deployment.version,
          },
        ],
  );
  const known = new Set(described.map((item) => item.version));
  const newer = known.size === 0 ? [] : running.filter((item) => !known.has(item.version));
  return { described, running, newer };
}
