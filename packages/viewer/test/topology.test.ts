import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import {
  GROUP_ABOVE,
  layoutTopology,
  type TopologyInput,
} from '../src/deployment/topology/layout.ts';
import { deploymentScope } from '../src/deployment/scope.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const scope = deploymentScope(buildModel(demo));

function inputFor(environmentId: string): TopologyInput {
  const environment = scope.environment(environmentId);
  const across = new Set(environment.crossings.map((item) => item.interaction.id));
  return {
    components: [...scope.model.components.values()]
      .filter((item) => environment.running.has(item.id))
      .map((item) => ({
        id: item.id,
        site: scope.site(item.id, environmentId),
        ...(item.domainId !== undefined ? { domainId: item.domainId } : {}),
      })),
    calls: environment.interactions.map((item) => ({
      id: item.id,
      sourceId: item.sourceId,
      targetId: item.targetId,
      across: across.has(item.id),
    })),
    links: scope.links,
    domainOrder: new Map([...scope.model.domains.keys()].map((id, index) => [id, index])),
  };
}

describe('the topology', () => {
  it('puts the places side by side, with the links and the components without a place between', () => {
    const layout = layoutTopology(inputFor('production'));
    expect(layout.grouped).toBe(false);
    expect(layout.zones.map((zone) => zone.site)).toEqual([
      'outside',
      'cloud',
      'unplaced',
      'datacenter',
    ]);
    const x = (site: string) => layout.zones.find((zone) => zone.site === site)?.x ?? 0;
    const vpn = layout.links.find((link) => link.id === 'vpn-to-datacenter');
    expect(vpn?.x).toBeGreaterThan(x('cloud'));
    expect(vpn?.x).toBeLessThan(x('datacenter'));
    for (const card of layout.cards.values()) {
      const zone = layout.zones.find((item) => item.site === card.site);
      expect(card.x, card.key).toBeGreaterThanOrEqual(zone?.x ?? 0);
      expect(card.y, card.key).toBeGreaterThanOrEqual(zone?.y ?? 0);
    }
  });

  it('draws one line per call, the crossings marked with their boundary', () => {
    const layout = layoutTopology(inputFor('production'));
    const card = layout.lines.find((line) => line.interactionIds.includes('transfer-charges-card'));
    expect(card?.across).toBe(true);
    expect(card?.boundary).toBe('cloud-outside');
  });

  it('groups a large drawing by domain, with one band per pair of places', () => {
    const input = inputFor('production');
    const many: TopologyInput = {
      ...input,
      components: Array.from({ length: GROUP_ABOVE + 1 }, (_, index) => ({
        id: `c${index}`,
        site: index % 2 === 0 ? 'cloud' : 'datacenter',
        domainId: `d${index % 3}`,
      })),
      calls: [
        { id: 'a', sourceId: 'c0', targetId: 'c1', across: true },
        { id: 'b', sourceId: 'c2', targetId: 'c3', across: true },
        { id: 'c', sourceId: 'c0', targetId: 'c2', across: false },
      ],
    };
    const layout = layoutTopology(many);
    expect(layout.grouped).toBe(true);
    expect(layout.cards.size).toBe(6);
    expect(layout.lines).toEqual([]);
    expect(layout.bands.map((band) => [band.key, band.interactionIds])).toEqual([
      ['cloud-datacenter', ['a', 'b']],
    ]);
  });
});
