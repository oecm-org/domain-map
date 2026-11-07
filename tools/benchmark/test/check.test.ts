import { describe, expect, it } from 'vitest';
import { answerLine, check, normalize } from '../check.ts';
import { loadSystem } from '../system.ts';

describe('checking an answer', () => {
  it('reads the last answer line, without Markdown around it', () => {
    expect(answerLine('Thinking.\nANSWER: first\nMore.\n**ANSWER:** `ledger-service`')).toBe(
      'ledger-service',
    );
    expect(answerLine('- answer: x')).toBe('x');
    expect(answerLine('No line here.')).toBeNull();
  });

  it('compares names loosely', () => {
    expect(normalize('Ledger_Service  and  `api-gateway`')).toBe('ledger service and api gateway');
  });

  it('needs one term of every group and none of the forbidden ones', () => {
    const expect_ = { all: [['ledger service'], ['30']], none: ['reconciliation'] };
    expect(check(expect_, 'ANSWER: ledger-service, 30 seconds').correct).toBe(true);
    expect(check(expect_, 'ANSWER: ledger-service').missing).toEqual([['30']]);
    expect(check(expect_, 'ANSWER: ledger-service, 30, reconciliation-job').forbidden).toEqual([
      'reconciliation',
    ]);
    expect(check(expect_, 'ledger-service, 30').correct).toBe(false);
  });

  it('matches whole words, allowing a plural', () => {
    const expect_ = { all: [['30'], ['transfer']], none: ['sign'] };
    expect(check(expect_, 'ANSWER: 300, transfer').correct).toBe(false);
    expect(check(expect_, 'ANSWER: 30, transfers, signal').correct).toBe(true);
  });

  it('accepts the reference answer of every task of the wallet system', () => {
    for (const task of loadSystem('wallet').tasks) {
      const verdict = check(task.expect, `ANSWER: ${task.reference}`);
      expect({ task: task.id, ...verdict }).toMatchObject({ task: task.id, correct: true });
    }
  });
});
