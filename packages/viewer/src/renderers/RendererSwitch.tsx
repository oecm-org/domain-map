import { routeHash, useRoute } from '../app/router.ts';
import { rendererChanges } from './state.ts';

/**
 * Links that draw the current view with another renderer. The first renderer is the default
 * and is never written into the address; the parameters of other renderers are dropped.
 */
export function RendererSwitch({
  renderers,
  current,
  param,
  label,
}: {
  renderers: readonly { id: string; label: string }[];
  /** The renderer that draws the view. */
  current: string;
  param: string;
  label: string;
}) {
  const route = useRoute();
  if (renderers.length < 2) return null;
  const fallback = renderers[0]?.id;
  return (
    <nav className="segmented" aria-label={label}>
      {renderers.map((item) => (
        <a
          key={item.id}
          href={routeHash(route, {
            ...rendererChanges(route.params, item.id, {}, { others: true }),
            [param]: item.id === fallback ? undefined : item.id,
          })}
          aria-current={item.id === current ? 'page' : undefined}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
