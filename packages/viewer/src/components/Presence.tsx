import type { DatasetModel, Presence } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';

/**
 * Where an element exists, when not in every environment, by the environments' names: "only in
 * Staging", or "not in Test". Undefined for an element that exists everywhere.
 */
export function presenceText(model: DatasetModel, element: Presence): string | undefined {
  const names = (ids: readonly string[]) =>
    ids.map((id) => model.environments.get(id)?.name ?? id).join(', ');
  if (element.environmentIds?.length) return `only in ${names(element.environmentIds)}`;
  if (element.exceptEnvironmentIds?.length) return `not in ${names(element.exceptEnvironmentIds)}`;
  return undefined;
}

/** Where an element exists, after its name in a list, when not in every environment. */
export function PresenceNote({ element }: { element: Presence }) {
  const { model } = useModel();
  const text = presenceText(model, element);
  return text ? <span className="environments"> · {text}</span> : null;
}

/** Where a component exists, as a badge beside its other facts, when not in every environment. */
export function PresenceBadge({ element }: { element: Presence }) {
  const { model } = useModel();
  const text = presenceText(model, element);
  if (!text) return null;
  return (
    <span className="badges">
      <span className="badge badge-muted" title="Not every environment has it">
        {text}
      </span>
    </span>
  );
}
