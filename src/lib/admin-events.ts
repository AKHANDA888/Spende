import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

export type AdminRealtimeEventType =
  | 'login'
  | 'logout'
  | 'register'
  | 'sample_start'
  | 'account_deleted'
  | 'presence_online'
  | 'presence_offline';

export interface AdminRealtimeEvent {
  id: string;
  eventType: AdminRealtimeEventType;
  userId: number | null;
  authProvider: string;
  isSample: boolean;
  timestamp: string;
}

const EVENT_CHANNEL = 'admin:auth';
const MAX_ADMIN_LISTENERS = 100;

const hub = new EventEmitter();
hub.setMaxListeners(MAX_ADMIN_LISTENERS);

let activeSubscribers = 0;

export function publishAdminEvent(
  input: Omit<AdminRealtimeEvent, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
): AdminRealtimeEvent {
  const payload: AdminRealtimeEvent = {
    id: input.id ?? crypto.randomUUID(),
    eventType: input.eventType,
    userId: input.userId,
    authProvider: input.authProvider,
    isSample: Boolean(input.isSample),
    timestamp: input.timestamp ?? new Date().toISOString(),
  };
  hub.emit(EVENT_CHANNEL, payload);
  return payload;
}

export function subscribeAdminEvents(listener: (event: AdminRealtimeEvent) => void): () => void {
  hub.on(EVENT_CHANNEL, listener);
  activeSubscribers += 1;
  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    hub.off(EVENT_CHANNEL, listener);
    activeSubscribers = Math.max(0, activeSubscribers - 1);
  };
}

export function getAdminSubscriberCount(): number {
  return activeSubscribers;
}
