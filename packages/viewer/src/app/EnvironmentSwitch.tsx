import { useModel } from './dataset.tsx';
import { navigate, routeHash, useRoute } from './router.ts';

/**
 * The environment every page shows, in the top bar while the dataset has more than one: all of
 * them, or one, without what does not exist there. It is kept in the address as `env`.
 */
export function EnvironmentSwitch() {
  const { model } = useModel();
  const route = useRoute();
  if (model.environments.size < 2) return null;
  const value = route.params.get('env') ?? '';
  return (
    <label className={value ? 'env-switch env-switch-active' : 'env-switch'}>
      <span>Environment</span>
      <select
        value={value}
        onChange={(event) => navigate(routeHash(route, { env: event.target.value || undefined }))}
      >
        <option value="">All</option>
        {[...model.environments.values()].map((environment) => (
          <option key={environment.id} value={environment.id}>
            {environment.name}
          </option>
        ))}
      </select>
    </label>
  );
}
