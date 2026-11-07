import { describe, expect, it } from 'vitest';
import { loadSystem, systemProblems } from '../system.ts';

describe('a benchmark system', () => {
  it('loads the wallet system with its questions and copied contracts', () => {
    const system = loadSystem('wallet');
    expect(system.dataset).toMatch(/examples\/demo\/wallet\.dataset\.yaml$/);
    expect(system.tasks.length).toBeGreaterThanOrEqual(10);
    expect(new Set(system.tasks.map((task) => task.kind)).size).toBeGreaterThanOrEqual(5);
    expect(systemProblems(system)).toEqual([]);
  });

  it('reports missing files, repeated IDs and empty expectations', () => {
    const system = loadSystem('wallet');
    const task = system.tasks[0]!;
    const broken = {
      ...system,
      subject: '',
      dataset: '/nowhere.yaml',
      copies: [{ from: '/nowhere.md', to: 'x.md' }],
      tasks: [task, { ...task, reference: '', expect: { all: [[]], none: [] } }],
    };
    expect(systemProblems(broken)).toEqual([
      'the system needs a subject',
      'the dataset /nowhere.yaml does not exist',
      'the copied file /nowhere.md does not exist',
      `the task ID ${task.id} is used twice`,
      `task ${task.id} needs a question, an answer and a reference`,
      `task ${task.id} needs at least one expected term in every group`,
    ]);
  });
});
