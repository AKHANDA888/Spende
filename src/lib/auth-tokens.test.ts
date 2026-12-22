import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateReadableSamplePassword,
  hashPassword,
  signSpendySessionToken,
  verifyPassword,
  verifySpendySessionToken,
  verifyWebhookHmac,
} from './auth-tokens.ts';
import crypto from 'node:crypto';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('MySecurePass123');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('MySecurePass123', hash), true);
  assert.equal(verifyPassword('WrongPass123', hash), false);
  assert.equal(verifyPassword('MySecurePass123', null), false);
});

test('readable sample password generator produces formatted strong passwords', () => {
  const pwd1 = generateReadableSamplePassword();
  const pwd2 = generateReadableSamplePassword();
  assert.match(pwd1, /^Sp-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
  assert.notEqual(pwd1, pwd2);
});

test('HMAC session token verifies cleanly and rejects tampering or expiration', () => {
  const token = signSpendySessionToken({
    uid: 'sample:123',
    email: 'aarav.sample@spendy.app',
    name: 'Aarav Mehta',
    provider: 'sample',
    emailVerified: true,
  });

  const verified = verifySpendySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.uid, 'sample:123');
  assert.equal(verified.provider, 'sample');

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifySpendySessionToken(tampered), null);

  const expired = signSpendySessionToken({
    uid: 'sample:123',
    email: 'aarav.sample@spendy.app',
    name: 'Aarav Mehta',
    provider: 'sample',
    emailVerified: true,
    ttlMs: -1000,
  });
  assert.equal(verifySpendySessionToken(expired), null);
});

test('session token carries tokenVersion and verifyWebhookHmac enforces signature and timestamp skew', () => {
  const token = signSpendySessionToken({
    uid: 'pw:42',
    email: 'v@spendy.app',
    name: 'V',
    provider: 'password',
    emailVerified: false,
    tokenVersion: 3,
  });
  const verified = verifySpendySessionToken(token);
  assert.equal(verified?.tv, 3);
  assert.ok(verified?.jti);

  const secret = 'test-aa-webhook-secret-32-bytes-ok!';
  const rawBody = Buffer.from(JSON.stringify({ event: 'fi.ready' }), 'utf8');
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${ts}.`, 'utf8'), rawBody]))
    .digest('hex');

  assert.equal(
    verifyWebhookHmac({ rawBody, signatureHeader: `sha256=${sig}`, timestampHeader: ts, secret }),
    true
  );
  assert.equal(
    verifyWebhookHmac({ rawBody, signatureHeader: `sha256=${sig}`, timestampHeader: ts, secret: 'wrong-secret-value-long' }),
    false
  );
  const oldTs = String(Math.floor((Date.now() - 10 * 60 * 1000) / 1000));
  const oldSig = crypto
    .createHmac('sha256', secret)
    .update(Buffer.concat([Buffer.from(`${oldTs}.`, 'utf8'), rawBody]))
    .digest('hex');
  assert.equal(
    verifyWebhookHmac({ rawBody, signatureHeader: oldSig, timestampHeader: oldTs, secret }),
    false
  );
});
