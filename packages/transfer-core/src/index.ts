export interface SendBudget {
  readonly maxChunkBytes: number;
  readonly remainingFileBytes: number;
  readonly availableWindowBytes: number;
  readonly recipientLimitBytes: number;
  readonly recipientQueuedBytes: number;
  readonly totalLimitBytes: number;
  readonly totalQueuedBytes: number;
}

// Payload only. Callers must reserve capacity before scheduling another read.
export function nextPayloadBytes(budget: SendBudget): number {
  const {
    maxChunkBytes, remainingFileBytes, availableWindowBytes,
    recipientLimitBytes, recipientQueuedBytes, totalLimitBytes, totalQueuedBytes,
  } = budget;
  for (const bytes of [
    maxChunkBytes, remainingFileBytes, availableWindowBytes,
    recipientLimitBytes, recipientQueuedBytes, totalLimitBytes, totalQueuedBytes,
  ]) {
    if (!Number.isSafeInteger(bytes) || bytes < 0) throw new RangeError('Invalid byte count');
  }
  if (recipientQueuedBytes > totalQueuedBytes) throw new RangeError('Inconsistent queue totals');

  return Math.max(0, Math.min(
    maxChunkBytes,
    remainingFileBytes,
    availableWindowBytes,
    recipientLimitBytes - recipientQueuedBytes,
    totalLimitBytes - totalQueuedBytes,
  ));
}
