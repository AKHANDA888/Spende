import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAdminSubscriberCount,
  publishAdminEvent,
  subscribeAdminEvents,
  type AdminRealtimeEvent,
} from './admin-events';

test('admin event hub publishes login/logout events and unsubscribes cleanly', () => {
  const before = getAdminSubscriberCount();
  const received: AdminRealtimeEvent[] = [];

  const unsubscribe = subscribeAdminEvents((ev) => {
    received.push(ev);
  });
  assert.equal(getAdminSubscriberCount(), before + 1);

  publishAdminEvent({
    eventType: 'login',
    userId: 42,
    authProvider: 'google.com',
    isSample: false,
  });
  publishAdminEvent({
    eventType: 'logout',
    userId: 42,
    authProvider: 'google.com',
    isSample: false,
  });

  assert.equal(received.length, 2);
  assert.equal(received[0].eventType, 'login');
  assert.equal(received[1].eventType, 'logout');
  assert.equal(received[0].userId, 42);
  assert.ok(received[0].id.length > 0);
  assert.ok(received[0].timestamp.length > 0);

  unsubscribe();
  // Calling unsubscribe twice must be safe and idempotent
  unsubscribe();
  assert.equal(getAdminSubscriberCount(), before);

  publishAdminEvent({
    eventType: 'presence_offline',
    userId: 42,
    authProvider: 'google.com',
    isSample: false,
  });
  assert.equal(received.length, 2);
});
