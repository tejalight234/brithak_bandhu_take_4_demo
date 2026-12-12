import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { isAdminUser, type AuthenticatedUser } from '../src/middleware/auth.ts';
import { apiRouter } from '../src/routes/api.ts';
import { issuePhoneSessionToken } from '../src/services/loginOtpService.ts';
import {
  _resetRoleSwitcherSessionsForTests,
  getRoleSwitcherStatusForUser,
  isDemoRoleSwitcherIsolationActive,
  isRoleSwitcherEligible,
  normalizeAllowlistEmail,
  resetRoleSwitcherSessionForUser,
  selectRoleSwitcherRoleForUser,
  SWITCHABLE_DASHBOARD_ROLES,
} from '../src/services/roleSwitcherService.ts';

function makeGoogleUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    uid: 'uid-allowlisted-google-01',
    email: 'krtanushgupta@gmail.com',
    emailVerified: true,
    phoneNumber: '',
    name: 'Tanush Gupta',
    signInProvider: 'google.com',
    authMode: 'firebase',
    ...overrides,
  };
}

test('normalizeAllowlistEmail trims whitespace and lowercases email consistently', () => {
  assert.equal(normalizeAllowlistEmail('  KR TANUSHGupta@GMAIL.COM  '), 'kr tanushgupta@gmail.com');
  assert.equal(normalizeAllowlistEmail('  KrTanushGupta@gmail.com\n'), 'krtanushgupta@gmail.com');
  assert.equal(normalizeAllowlistEmail(undefined), '');
  assert.equal(normalizeAllowlistEmail(null), '');
});

test('allowlist grants access ONLY to verified Google sign-in for the exclusive account', () => {
  const canonicalGoogle = makeGoogleUser({ email: '  KrTanushGupta@GMAIL.COM  ' });
  const spacedLiteralGoogle = makeGoogleUser({
    uid: 'uid-allowlisted-google-02',
    email: '  KR tanushgupta@gmail.com ',
  });

  assert.equal(isRoleSwitcherEligible(canonicalGoogle), true);
  assert.equal(isRoleSwitcherEligible(spacedLiteralGoogle), true);

  // Never grants admin privileges to the allowlisted account
  assert.equal(isAdminUser(canonicalGoogle), false);
  assert.equal(isAdminUser(spacedLiteralGoogle), false);

  // Rejects unverified email
  assert.equal(isRoleSwitcherEligible(makeGoogleUser({ emailVerified: false })), false);

  // Rejects non-Google sign-in providers
  assert.equal(isRoleSwitcherEligible(makeGoogleUser({ signInProvider: 'password' })), false);
  assert.equal(isRoleSwitcherEligible(makeGoogleUser({ signInProvider: 'phone' })), false);
  assert.equal(isRoleSwitcherEligible(makeGoogleUser({ signInProvider: undefined })), false);

  // Rejects phone-only OTP auth mode even if email were spoofed
  assert.equal(
    isRoleSwitcherEligible(makeGoogleUser({ authMode: 'twilio_demo_fixed_otp' })),
    false,
  );

  // Rejects all other verified Google accounts including admin email
  assert.equal(
    isRoleSwitcherEligible(makeGoogleUser({ email: 'tejalight234@gmail.com' })),
    false,
  );
  assert.equal(
    isRoleSwitcherEligible(makeGoogleUser({ email: 'tanushgupta@gmail.com' })),
    false,
  );
  assert.equal(
    isRoleSwitcherEligible(makeGoogleUser({ email: 'other.builder@gmail.com' })),
    false,
  );
});

test('allowlisted user can switch repeatedly across Builder, Contractor, and Worker with demo isolation', () => {
  _resetRoleSwitcherSessionsForTests();
  const user = makeGoogleUser();

  const initialStatus = getRoleSwitcherStatusForUser(user);
  assert.equal(initialStatus.allowed, true);
  assert.deepEqual(initialStatus.availableRoles, [...SWITCHABLE_DASHBOARD_ROLES]);
  assert.equal(initialStatus.activeRole, null);
  assert.equal(initialStatus.demoModeIsolated, false);
  assert.equal(isDemoRoleSwitcherIsolationActive(user), false);

  // Repeated switches without re-authentication
  for (const role of ['builder', 'contractor', 'worker', 'builder', 'worker'] as const) {
    const res = selectRoleSwitcherRoleForUser(user, role);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.activeRole, role);
      assert.equal(res.demoModeIsolated, true);
      assert.deepEqual(res.availableRoles, ['builder', 'contractor', 'worker']);
    }
    const status = getRoleSwitcherStatusForUser(user);
    assert.equal(status.activeRole, role);
    assert.equal(status.demoModeIsolated, true);
    assert.equal(isDemoRoleSwitcherIsolationActive(user), true);
  }

  // Invalid or privileged roles are rejected with 400 INVALID_ROLE
  const invalidAdmin = selectRoleSwitcherRoleForUser(user, 'admin');
  assert.equal(invalidAdmin.ok, false);
  if (!invalidAdmin.ok) {
    assert.equal(invalidAdmin.statusCode, 400);
    assert.equal(invalidAdmin.code, 'INVALID_ROLE');
  }

  // Reset clears demo isolation session cleanly
  const reset = resetRoleSwitcherSessionForUser(user);
  assert.equal(reset.ok, true);
  assert.equal(reset.statusCode, 200);
  assert.equal(isDemoRoleSwitcherIsolationActive(user), false);
  assert.equal(getRoleSwitcherStatusForUser(user).activeRole, null);

  // Explicit isolation header is honored only for allowlisted account
  assert.equal(isDemoRoleSwitcherIsolationActive(user, '1'), true);
});

test('non-allowlisted users receive 403 and are unaffected by demo isolation headers', () => {
  _resetRoleSwitcherSessionsForTests();
  const otherUser = makeGoogleUser({
    uid: 'uid-regular-builder',
    email: 'regular.builder@gmail.com',
  });

  const status = getRoleSwitcherStatusForUser(otherUser);
  assert.equal(status.allowed, false);
  assert.deepEqual(status.availableRoles, []);
  assert.equal(status.demoModeIsolated, false);

  const selectRes = selectRoleSwitcherRoleForUser(otherUser, 'contractor');
  assert.equal(selectRes.ok, false);
  if (!selectRes.ok) {
    assert.equal(selectRes.statusCode, 403);
    assert.equal(selectRes.code, 'ROLE_SWITCHER_FORBIDDEN');
  }

  const resetRes = resetRoleSwitcherSessionForUser(otherUser);
  assert.equal(resetRes.ok, false);
  assert.equal(resetRes.statusCode, 403);

  // Forged isolation header from non-allowlisted user does NOT disrupt their normal routes
  assert.equal(isDemoRoleSwitcherIsolationActive(otherUser, '1'), false);
});

test('live Express role-switcher HTTP routes enforce auth, 403 for non-allowlisted accounts, and never leak allowlist emails', async () => {
  _resetRoleSwitcherSessionsForTests();
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Unauthenticated requests must return 401
    const unauthStatus = await fetch(`${baseUrl}/api/auth/role-switcher/status`);
    assert.equal(unauthStatus.status, 401);

    const unauthSelect = await fetch(`${baseUrl}/api/auth/role-switcher/select`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'contractor' }),
    });
    assert.equal(unauthSelect.status, 401);

    const unauthReset = await fetch(`${baseUrl}/api/auth/role-switcher/reset`, {
      method: 'POST',
    });
    assert.equal(unauthReset.status, 401);

    // 2. Authenticated phone-session user (non-allowlisted) gets allowed:false and 403 on select/reset
    const phoneToken = issuePhoneSessionToken({
      sub: 'phone_917563965747',
      phone: '+917563965747',
      maskedPhone: '+91******5747',
      displayName: 'Demo Phone User',
      authMode: 'twilio_demo_fixed_otp',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const phoneStatusRes = await fetch(`${baseUrl}/api/auth/role-switcher/status`, {
      headers: { Authorization: `Bearer ${phoneToken}` },
    });
    assert.equal(phoneStatusRes.status, 200);
    const phoneStatusBody = (await phoneStatusRes.json()) as Record<string, unknown>;
    assert.equal(phoneStatusBody.allowed, false);
    assert.deepEqual(phoneStatusBody.availableRoles, []);
    assert.equal(JSON.stringify(phoneStatusBody).toLowerCase().includes('tanush'), false);

    const phoneSelectRes = await fetch(`${baseUrl}/api/auth/role-switcher/select`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${phoneToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role: 'builder' }),
    });
    assert.equal(phoneSelectRes.status, 403);
    const phoneSelectBody = (await phoneSelectRes.json()) as Record<string, unknown>;
    assert.equal(phoneSelectBody.code, 'ROLE_SWITCHER_FORBIDDEN');
    assert.equal(JSON.stringify(phoneSelectBody).toLowerCase().includes('tanush'), false);

    const phoneResetRes = await fetch(`${baseUrl}/api/auth/role-switcher/reset`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${phoneToken}` },
    });
    assert.equal(phoneResetRes.status, 403);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
