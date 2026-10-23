import { componentPlaces, type ComponentPlace, type DatasetModel } from '@domain-map/core';
import { ResourceIcon } from '../../deployment/icons.tsx';

const NAMES: Record<ComponentPlace['site'], { tag: string; text: string }> = {
  cloud: { tag: 'Cloud', text: 'in the cloud' },
  datacenter: { tag: 'On-premise', text: 'on-premise' },
};

/** What a card's place tags say on hover: where it runs, and in which environments when they differ. */
export function placeTitle(model: DatasetModel, places: readonly ComponentPlace[]): string {
  const [only] = places;
  if (places.length === 1 && only) return `Runs ${NAMES[only.site].text}`;
  return places
    .map(
      (place) =>
        `${NAMES[place.site].text} in ${place.environmentIds
          .map((id) => model.environments.get(id)?.name ?? id)
          .join(', ')}`,
    )
    .join('; ')
    .replace(/^./, (first) => first.toUpperCase());
}

/** A tag for each place a component runs in, as its deployments record. */
export function PlaceTag({ site }: { site: ComponentPlace['site'] }) {
  return (
    <span className={`map-card-place-tag map-card-place-${site}`}>
      <ResourceIcon kind={site === 'cloud' ? 'cloud-account' : 'datacenter'} size={12} />
      {NAMES[site].tag}
    </span>
  );
}

/**
 * Where a component runs, in the corner of its card: in the cloud, on-premise, or both when its
 * environments differ. Nothing for outside systems and components without a recorded place.
 */
export function PlaceTags({
  model,
  componentId,
  environmentId,
}: {
  model: DatasetModel;
  componentId: string;
  environmentId: string | undefined;
}) {
  const places = componentPlaces(model, componentId, environmentId);
  if (places.length === 0) return null;
  return (
    <span className="map-card-place" title={placeTitle(model, places)}>
      {places.map((place) => (
        <PlaceTag key={place.site} site={place.site} />
      ))}
    </span>
  );
}
