import type { LogName, LogSource } from '@domain-map/schema';
import { existsIn } from './environments.ts';
import type { DatasetModel } from './model.ts';

/** A log source a component writes to, with how to find its lines there (ADR 0021). */
export interface ComponentLog {
  source: LogSource;
  /** The names of the source in the environment chosen, or all of them with none chosen. */
  names: readonly LogName[];
  /** What picks the component's lines, such as "service.name: wallet-service", when it shares the source. */
  filter?: string;
  /** The other components that write to the source, in dataset order. */
  sharedWith: readonly string[];
}

/**
 * Where a component's logs can be read: each log source it writes to, the names it has where the
 * reader looks, the filter for its lines and who else writes there. A source without a name in the
 * environment chosen is left out.
 */
export function componentLogs(
  model: DatasetModel,
  componentId: string,
  environmentId?: string,
): ComponentLog[] {
  return (model.logSourcesByComponent.get(componentId) ?? []).flatMap((source) => {
    const names = source.names.filter((name) => existsIn(name, environmentId));
    if (names.length === 0) return [];
    const writer = source.writers.find((item) => item.componentId === componentId);
    const filter =
      source.field !== undefined && writer?.value !== undefined
        ? `${source.field}: ${writer.value}`
        : undefined;
    const sharedWith = [
      ...new Set(source.writers.map((item) => item.componentId).filter((id) => id !== componentId)),
    ];
    return [{ source, names, ...(filter === undefined ? {} : { filter }), sharedWith }];
  });
}
