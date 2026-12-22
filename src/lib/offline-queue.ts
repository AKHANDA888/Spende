import type { SpendyTransaction } from '../utils/spendy';

export interface QueuedTransactionItem {
  idempotencyKey: string;
  tx: Omit<SpendyTransaction, 'id'>;
  queuedAt: string;
}

const QUEUE_KEY_PREFIX = 'spendy_offline_tx_queue_v1:';
const MAX_QUEUE_SIZE = 100;

function getStorageKey(scope: string): string {
  const safeScope = scope.trim().toLowerCase() || 'local';
  return `${QUEUE_KEY_PREFIX}${safeScope}`;
}

export function loadOfflineQueue(scope: string): QueuedTransactionItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(scope));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(scope: string, items: QueuedTransactionItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(getStorageKey(scope));
    } else {
      window.localStorage.setItem(
        getStorageKey(scope),
        JSON.stringify(items.slice(-MAX_QUEUE_SIZE))
      );
    }
  } catch {
    // Ignore storage quota failures gracefully
  }
}

export function enqueueOfflineTransaction(
  scope: string,
  tx: Omit<SpendyTransaction, 'id'>,
  idempotencyKey: string
): QueuedTransactionItem[] {
  const existing = loadOfflineQueue(scope);
  if (existing.some((item) => item.idempotencyKey === idempotencyKey)) {
    return existing;
  }
  const next: QueuedTransactionItem[] = [
    ...existing,
    {
      idempotencyKey,
      tx,
      queuedAt: new Date().toISOString(),
    },
  ].slice(-MAX_QUEUE_SIZE);
  saveOfflineQueue(scope, next);
  return next;
}

export async function flushOfflineQueue(
  scope: string,
  submitFn: (item: QueuedTransactionItem) => Promise<void>
): Promise<{ syncedCount: number; remainingCount: number; failedKey?: string }> {
  const items = loadOfflineQueue(scope);
  if (items.length === 0) return { syncedCount: 0, remainingCount: 0 };

  let syncedCount = 0;
  const remaining: QueuedTransactionItem[] = [];
  let failedKey: string | undefined;

  for (const item of items) {
    try {
      await submitFn(item);
      syncedCount += 1;
    } catch {
      remaining.push(item);
      if (!failedKey) failedKey = item.idempotencyKey;
    }
  }

  saveOfflineQueue(scope, remaining);
  return { syncedCount, remainingCount: remaining.length, failedKey };
}
