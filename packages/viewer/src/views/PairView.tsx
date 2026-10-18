import {
  coverageStatus,
  flattenSteps,
  flowPhases,
  interactionsBetween,
  summarizeCounts,
  aggregateInteractions,
  type Interaction,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { useRoute } from '../app/router.ts';
import { CoverageBadge } from '../components/CoverageBadge.tsx';
import { ComponentLink, useHref } from '../components/links.tsx';
import { ContractLink } from '../contracts/links.tsx';
import { NotFound } from './NotFound.tsx';

/** Everything known between two components, in both directions. */
export function PairView({ first, second }: { first: string; second: string }) {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const href = useHref();
  if (!model.components.has(first) || !model.components.has(second)) {
    return <NotFound what="one of the two components" />;
  }
  const pair = interactionsBetween(context, first, second);
  const highlighted = route.params.get('interaction');
  const name = (id: string) => model.components.get(id)?.name ?? id;
  // The flow steps that use these interactions, with the phase they belong to.
  const ids = new Set([...pair.forward, ...pair.backward].map((interaction) => interaction.id));
  const uses = [...model.flows.values()].flatMap((flow) => {
    const phases = flowPhases(flow);
    return flattenSteps(flow.steps).flatMap(({ step }) => {
      if (step.type !== 'interaction' || !ids.has(step.interactionId)) return [];
      const phase = phases?.phases[phases.phaseOf(step.id) ?? -1];
      return [{ flow, step, phase }];
    });
  });

  return (
    <article aria-labelledby="pair-title">
      <header className="view-header">
        <h1 id="pair-title">
          {name(first)} and {name(second)}
        </h1>
        <p className="lead">
          Every known interaction between the two components within the current filters.
        </p>
        <a className="link-button" href={href(['pair', second, first])}>
          Swap direction
        </a>
      </header>
      <Direction
        title={`${name(first)} → ${name(second)}`}
        interactions={pair.forward}
        highlighted={highlighted}
      />
      <Direction
        title={`${name(second)} → ${name(first)}`}
        interactions={pair.backward}
        highlighted={highlighted}
      />
      <section className="card" aria-labelledby="where-title">
        <h2 id="where-title">Where this happens</h2>
        {uses.length === 0 ? (
          <p className="empty">No flow uses these interactions.</p>
        ) : (
          <ul>
            {uses.map(({ flow, step, phase }) => (
              <li key={`${flow.id}/${step.id}`}>
                <a href={href(['flow', flow.id, 'step', step.id])}>{flow.name}</a>:{' '}
                {model.interactions.get(step.interactionId)?.name ?? step.interactionId}
                {step.leg === 'response' ? ' (the answer)' : ''}
                {phase && <span className="muted"> · phase {phase.name}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {pair.viaChannels.length > 0 && (
        <section className="card" aria-labelledby="via-title">
          <h2 id="via-title">Through channels (derived)</h2>
          <ul>
            {pair.viaChannels.map((connection) => (
              <li key={connection.derivedFrom.join('+')}>
                <ComponentLink id={connection.sourceId} /> {'⇢'}{' '}
                <ComponentLink id={connection.targetId} /> via{' '}
                <ComponentLink id={connection.channelId} />, derived from{' '}
                <code>{connection.derivedFrom[0]}</code> and{' '}
                <code>{connection.derivedFrom[1]}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );

  function Direction({
    title,
    interactions,
    highlighted,
  }: {
    title: string;
    interactions: readonly Interaction[];
    highlighted: string | null;
  }) {
    const summary = aggregateInteractions(interactions)[0];
    return (
      <section className="card" aria-label={title}>
        <h2>
          {title} <span className="muted">({interactions.length})</span>
        </h2>
        {summary && <p className="edge-summary">Protocols: {summarizeCounts(summary.protocols)}</p>}
        {interactions.length === 0 ? (
          <p className="empty">Nothing recorded in this direction.</p>
        ) : (
          <table className="interactions">
            <thead>
              <tr>
                <th scope="col">Interaction</th>
                <th scope="col">Protocol</th>
                <th scope="col">Pattern</th>
                <th scope="col">Direction</th>
                <th scope="col">Environments</th>
                <th scope="col">Operation</th>
                <th scope="col">Coverage</th>
              </tr>
            </thead>
            <tbody>
              {interactions.map((interaction) => (
                <tr
                  key={interaction.id}
                  id={`interaction-${interaction.id}`}
                  className={highlighted === interaction.id ? 'highlight' : undefined}
                >
                  <td>
                    <strong>{interaction.name ?? interaction.id}</strong>
                    <div className="muted">
                      <code>{interaction.id}</code>
                    </div>
                    {interaction.description && <div>{interaction.description}</div>}
                    {interaction.correlatesWith && (
                      <div className="muted">
                        answers{' '}
                        {model.interactions.get(interaction.correlatesWith)?.name ??
                          interaction.correlatesWith}
                      </div>
                    )}
                    {interaction.dataAccess?.length ? (
                      <div className="muted">
                        data:{' '}
                        {interaction.dataAccess
                          .map(
                            (access) =>
                              `${access.mode} ${model.dataEntities.get(access.entityId)?.entity.name ?? access.entityId}`,
                          )
                          .join(', ')}
                      </div>
                    ) : null}
                  </td>
                  <td>{interaction.protocol}</td>
                  <td>{interaction.pattern}</td>
                  <td>{interaction.direction ?? 'source-to-target'}</td>
                  <td>
                    {interaction.environmentIds?.length
                      ? interaction.environmentIds.join(', ')
                      : 'all'}
                  </td>
                  <td>
                    {interaction.targets?.length ? (
                      interaction.targets.map((target, index) => (
                        <div key={index}>
                          <ContractLink target={target} />
                        </div>
                      ))
                    ) : (
                      <span className="muted">not documented</span>
                    )}
                  </td>
                  <td>
                    <CoverageBadge status={coverageStatus(model, interaction.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    );
  }
}
