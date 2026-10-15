import { describeDeployment, type DatasetModel, type DeploymentFacts } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { domainSlot } from '../diagram/colors.ts';

/** The deployment facts of a model with lookups the deployment views share. */
export interface DeploymentScope extends DeploymentFacts {
  model: DatasetModel;
  componentName(id: string | undefined): string;
  environmentName(id: string | undefined): string;
  /** The domain color slot of a component (0 without a domain). */
  slotOf(componentId: string): number;
}

const scopes = new WeakMap<DatasetModel, DeploymentScope>();

export function deploymentScope(model: DatasetModel): DeploymentScope {
  const known = scopes.get(model);
  if (known) return known;
  const scope: DeploymentScope = {
    ...describeDeployment(model),
    model,
    componentName: (id) => (id ? (model.components.get(id)?.name ?? id) : ''),
    environmentName: (id) =>
      id === undefined ? 'Every environment' : (model.environments.get(id)?.name ?? id),
    slotOf: (id) => domainSlot(model, model.components.get(id)?.domainId),
  };
  scopes.set(model, scope);
  return scope;
}

export function useDeployment(): DeploymentScope {
  const { model } = useModel();
  return deploymentScope(model);
}
