import {
  componentPlaces,
  providerName,
  type ComponentPlace,
  type DatasetModel,
} from '@domain-map/core';
import { ResourceIcon } from '../../deployment/icons.tsx';

type Place = Pick<ComponentPlace, 'site' | 'provider'>;

/** What a tag says: the cloud provider, or the cloud when the dataset names none, or on-premise. */
function tagOf(place: Place): string {
  if (place.site === 'datacenter') return 'On-premise';
  return place.provider === undefined ? 'Cloud' : providerName(place.provider);
}

/** Where it runs, in a sentence's words: "in AWS", "in the cloud", "on-premise". */
function whereOf(place: Place): string {
  if (place.site === 'datacenter') return 'on-premise';
  return place.provider === undefined ? 'in the cloud' : `in ${providerName(place.provider)}`;
}

/** What a card's place tags say on hover: where it runs, and in which environments when they differ. */
export function placeTitle(model: DatasetModel, places: readonly ComponentPlace[]): string {
  const [only] = places;
  if (places.length === 1 && only) return `Runs ${whereOf(only)}`;
  return places
    .map(
      (place) =>
        `${whereOf(place)} in ${place.environmentIds
          .map((id) => model.environments.get(id)?.name ?? id)
          .join(', ')}`,
    )
    .join('; ')
    .replace(/^./, (first) => first.toUpperCase());
}

/** A tag for a place a component runs in, as its deployments record. */
export function PlaceTag({ place }: { place: Place }) {
  return (
    <span className={`map-card-place-tag map-card-place-${place.site}`}>
      <ResourceIcon kind={place.site === 'cloud' ? 'cloud-account' : 'datacenter'} size={12} />
      {tagOf(place)}
    </span>
  );
}

/**
 * Where a component runs, in the corner of its card: the cloud provider, on-premise, or each of
 * them when its environments differ. Nothing for outside systems and components without a
 * recorded place.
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
        <PlaceTag key={`${place.site}:${place.provider ?? ''}`} place={place} />
      ))}
    </span>
  );
}
