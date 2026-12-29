import { expect, it } from 'vitest';
import { nextPayloadBytes, type SendBudget } from '../src/index.js';

const budget: SendBudget = {
  maxChunkBytes: 16,
  remainingFileBytes: 100,
  availableWindowBytes: 32,
  recipientLimitBytes: 64,
  recipientQueuedBytes: 8,
  totalLimitBytes: 128,
  totalQueuedBytes: 32,
};

it.each([0, 15, 16, 17])('bounds the last chunk with %i bytes remaining', (remainingFileBytes) => {
  expect(nextPayloadBytes({ ...budget, remainingFileBytes })).toBe(Math.min(16, remainingFileBytes));
});

it('honors the current receive window', () => {
  expect(nextPayloadBytes({ ...budget, availableWindowBytes: 5 })).toBe(5);
  expect(nextPayloadBytes({ ...budget, availableWindowBytes: 0 })).toBe(0);
});

it('blocks a full recipient while another can still use the shared capacity', () => {
  const shared = { ...budget, totalQueuedBytes: 120 };
  expect(nextPayloadBytes({ ...shared, recipientQueuedBytes: 64 })).toBe(0);
  expect(nextPayloadBytes({ ...shared, recipientQueuedBytes: 61 })).toBe(3);
  expect(nextPayloadBytes(shared)).toBe(8);
  expect(nextPayloadBytes({ ...shared, totalQueuedBytes: 129 })).toBe(0);
});

it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
  'rejects invalid queue usage %s',
  (totalQueuedBytes) => {
    expect(() => nextPayloadBytes({ ...budget, totalQueuedBytes })).toThrow(RangeError);
  },
);

it('rejects a total that omits bytes already queued for this recipient', () => {
  expect(() => nextPayloadBytes({ ...budget, totalQueuedBytes: 7 })).toThrow(RangeError);
});
