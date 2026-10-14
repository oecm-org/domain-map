import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { parseHash } from '../src/app/router.ts';
import { viewsOf } from '../src/evaluation/recorder.ts';
import { isSession, susScore } from '../src/evaluation/session.ts';
import { latestTasks, parseTasks } from '../src/evaluation/tasks.ts';

const repository = join(import.meta.dirname, '..', '..', '..');
const taskList = readFileSync(join(repository, 'docs', 'evaluation', 'tasks-1.md'), 'utf8');
const demo = validateText(
  readFileSync(join(repository, 'examples', 'demo', 'wallet.dataset.yaml'), 'utf8'),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);

describe('evaluation tasks', () => {
  const tasks = parseTasks(taskList);

  it('reads every task of the first iteration with its area and starting point', () => {
    expect(tasks.map((task) => task.id)).toEqual([
      'T1',
      'T2',
      'T3',
      'T4',
      'T5',
      'T6',
      'T7',
      'T8',
      'T9',
      'T10',
    ]);
    expect(tasks.filter((task) => task.area === 'contracts').map((task) => task.id)).toEqual([
      'T7',
      'T8',
      'T9',
      'T10',
    ]);
    expect(tasks.find((task) => task.id === 'T7')?.start).toBe('#/flows?dataset=demo');
    expect(tasks.find((task) => task.id === 'T1')?.start).toBe('#/?dataset=demo');
    for (const task of tasks) expect(task.description, task.id).not.toBe('');
  });

  it('starts every task on an existing view of the demo', () => {
    for (const task of tasks) {
      const route = parseHash(task.start);
      expect(route.name, task.id).not.toBe('not-found');
      expect(route.params.get('dataset'), task.id).toBe('demo');
      if (route.name === 'component') expect(model.components.has(route.id), task.id).toBe(true);
    }
  });

  it('reads tasks about flows', () => {
    const [task] = parseTasks('### T1. Follow a flow\n\nArea: flows\n\nFollow it.');
    expect(task?.area).toBe('flows');
  });

  it('uses the task list of the latest iteration', () => {
    const files = {
      'docs/evaluation/tasks-1.md': '### T1. Old\n\nArea: graph\n\nOld task.',
      'docs/evaluation/tasks-2.md': '### T1. New\n\nArea: contracts\n\nNew task.',
    };
    const latest = latestTasks(files);
    expect(latest.iteration).toBe(2);
    expect(latest.tasks).toEqual([
      {
        id: 'T1',
        title: 'New',
        area: 'contracts',
        start: '#/?dataset=demo',
        description: 'New task.',
      },
    ]);
  });
});

describe('System Usability Scale', () => {
  it('scores from 0 to 100', () => {
    expect(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
    expect(susScore([4, 2, 4, 2, 4, 2, 4, 2, 4, 2])).toBe(75);
  });

  it('refuses incomplete or out-of-range answers', () => {
    expect(susScore([3, 3, 3])).toBeUndefined();
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 6])).toBeUndefined();
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 2.5])).toBeUndefined();
  });
});

describe('evaluation sessions', () => {
  it('recognizes exported sessions', () => {
    const session = {
      sessionVersion: 1,
      viewer: { origin: 'http://127.0.0.1:4101', graphRenderer: 'list', contractRenderer: 'raw' },
      startedAt: '2026-10-11T10:00:00.000Z',
      results: [],
    };
    expect(isSession(session)).toBe(true);
    expect(isSession({ ...session, sessionVersion: 2 })).toBe(false);
    expect(isSession({ views: [] })).toBe(false);
  });
});

describe('the views of a task', () => {
  it('names the views its addresses show, the defaults where they name none', () => {
    expect(
      viewsOf([
        '#/?dataset=demo',
        '#/component/ledger-service?dataset=demo&graph=radial',
        '#/flow/top-up?dataset=demo&flows=route',
        '#/flow/top-up/step/charge-card?dataset=demo&flows=no-such-view',
        '#/?dataset=demo',
        '#/glossary?dataset=demo',
      ]),
    ).toEqual(['graph:c4', 'graph:radial', 'flows:route', 'flows:swimlane']);
  });

  it('names the view that drew a page the named one cannot draw', () => {
    expect(viewsOf(['#/?dataset=demo&graph=radial'])).toEqual(['graph:c4']);
    expect(viewsOf(['#/?dataset=demo&view=deployment&graph=map'])).toEqual(['graph:c4']);
    expect(viewsOf(['#/?dataset=demo&graph=map'])).toEqual(['graph:map']);
  });
});
