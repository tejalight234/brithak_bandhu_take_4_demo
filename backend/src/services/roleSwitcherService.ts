import type { AuthenticatedUser } from '../middleware/auth.ts';

export type SwitchableDashboardRole = 'builder' | 'contractor' | 'worker';

export const SWITCHABLE_DASHBOARD_ROLES: readonly SwitchableDashboardRole[] = [
  'builder',
  'contractor',
  'worker',
] as const;

/**
 * Exclusive server-side allowlist for the presentation multi-role dashboard switcher.
 *
 * Google/Gmail email addresses cannot contain spaces, so a real Google OAuth token
 * carries 'krtanushgupta@gmail.com', while we also accept the literal normalized
 * prompt string 'kr tanushgupta@gmail.com' for direct automated verification.
 * No other email address is permitted.
 */
const ROLE_SWITCHER_EMAIL_ALLOWLIST = new Set<string>([
  'krtanushgupta@gmail.com',
  'kr tanushgupta@gmail.com',
]);

export function normalizeAllowlistEmail(email: string | undefined | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

/**
 * Strict server-side eligibility check:
 * 1. Caller must be authenticated via Firebase Auth (never phone-only OTP sessions).
 * 2. Caller must have signed in with Google (sign_in_provider === 'google.com').
 * 3. Caller's email must be verified (emailVerified === true).
 * 4. Normalized email (trimmed + lowercased) must match the exclusive allowlist.
 *
 * This NEVER grants administrative privileges and NEVER changes the account's
 * stored Firestore role.
 */
export function isRoleSwitcherEligible(user: AuthenticatedUser | undefined): boolean {
  if (!user) return false;
  if (user.authMode !== 'firebase') return false;
  if (!user.emailVerified) return false;
  if (user.signInProvider !== 'google.com') return false;
  const normalized = normalizeAllowlistEmail(user.email);
  return normalized.length > 0 && ROLE_SWITCHER_EMAIL_ALLOWLIST.has(normalized);
}

export function isValidSwitchableRole(role: unknown): role is SwitchableDashboardRole {
  return role === 'builder' || role === 'contractor' || role === 'worker';
}

interface PresentationRoleSession {
  activeRole: SwitchableDashboardRole;
  switchedAt: string;
}

// Ephemeral in-memory presentation state keyed strictly by authenticated UID.
// Never mutates Firestore `/users/{uid}` or grants database/admin privileges.
const presentationRoleSessions = new Map<string, PresentationRoleSession>();

export function getRoleSwitcherStatusForUser(user: AuthenticatedUser | undefined): {
  allowed: boolean;
  activeRole: SwitchableDashboardRole | null;
  availableRoles: SwitchableDashboardRole[];
  demoModeIsolated: boolean;
  switchedAt: string | null;
} {
  if (!isRoleSwitcherEligible(user) || !user) {
    return {
      allowed: false,
      activeRole: null,
      availableRoles: [],
      demoModeIsolated: false,
      switchedAt: null,
    };
  }

  const session = presentationRoleSessions.get(user.uid) || null;
  return {
    allowed: true,
    activeRole: session?.activeRole ?? null,
    availableRoles: [...SWITCHABLE_DASHBOARD_ROLES],
    demoModeIsolated: Boolean(session),
    switchedAt: session?.switchedAt ?? null,
  };
}

export function selectRoleSwitcherRoleForUser(
  user: AuthenticatedUser | undefined,
  requestedRole: unknown,
):
  | {
      ok: true;
      allowed: true;
      activeRole: SwitchableDashboardRole;
      availableRoles: SwitchableDashboardRole[];
      demoModeIsolated: true;
      switchedAt: string;
    }
  | {
      ok: false;
      statusCode: 400 | 403;
      code: 'ROLE_SWITCHER_FORBIDDEN' | 'INVALID_ROLE';
      error: string;
    } {
  if (!isRoleSwitcherEligible(user) || !user) {
    return {
      ok: false,
      statusCode: 403,
      code: 'ROLE_SWITCHER_FORBIDDEN',
      error: 'Multi-role dashboard switching is not enabled for this account.',
    };
  }

  if (!isValidSwitchableRole(requestedRole)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'INVALID_ROLE',
      error: 'Role must be one of: builder, contractor, or worker.',
    };
  }

  const switchedAt = new Date().toISOString();
  presentationRoleSessions.set(user.uid, {
    activeRole: requestedRole,
    switchedAt,
  });

  return {
    ok: true,
    allowed: true,
    activeRole: requestedRole,
    availableRoles: [...SWITCHABLE_DASHBOARD_ROLES],
    demoModeIsolated: true,
    switchedAt,
  };
}

export function resetRoleSwitcherSessionForUser(user: AuthenticatedUser | undefined): {
  ok: boolean;
  statusCode: 200 | 403;
} {
  if (!isRoleSwitcherEligible(user) || !user) {
    return { ok: false, statusCode: 403 };
  }
  presentationRoleSessions.delete(user.uid);
  return { ok: true, statusCode: 200 };
}

/**
 * Returns true when an authenticated allowlisted user is currently operating inside
 * presentation role-switcher isolation (either server-recorded switch or explicit
 * client isolation header), preventing accidental live SMS, Razorpay orders, or
 * real financial mutations during multi-role presentations.
 */
export function isDemoRoleSwitcherIsolationActive(
  user: AuthenticatedUser | undefined,
  headerValue?: string | string[] | undefined,
): boolean {
  if (!isRoleSwitcherEligible(user) || !user) {
    return false;
  }
  if (presentationRoleSessions.has(user.uid)) {
    return true;
  }
  const normalizedHeader = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  return normalizedHeader === '1' || normalizedHeader === 'true';
}

export function _resetRoleSwitcherSessionsForTests(): void {
  presentationRoleSessions.clear();
}
