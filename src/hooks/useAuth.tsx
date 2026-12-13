import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { activeFirebaseProjectId, auth, googleProvider } from '../services/firebase';
import {
  fetchRoleSwitcherStatusApi,
  fetchSystemConfigStatus,
  resetRoleSwitcherSessionApi,
  selectRoleSwitcherRoleApi,
  sendServerLoginOtpApi,
  setPhoneSessionToken,
  setRoleSwitcherIsolationHeader,
  verifyServerLoginOtpApi,
} from '../services/apiClient';
import { fetchUserAccount, fetchUserPrivatePii } from '../services/firestoreService';
import {
  DEMO_PERSONAS,
  defaultPersonaForAccount,
  roleForPersona,
  type DemoPersonaProfile,
} from '../data/demoPersonas';
import type {
  AccountRole,
  DemoPersonaId,
  SystemConfigStatus,
  UserAccount,
  UserPrivatePii,
} from '../types';

const ADMIN_EMAIL = 'tejalight234@gmail.com';

export interface PhoneSessionUser {
  uid: string;
  phoneE164: string;
  maskedPhone: string;
  authMode: 'twilio_demo_fixed_otp' | 'twilio_sms_otp';
  isAdmin: boolean;
}

interface PhoneOtpSendResult {
  maskedPhone: string;
  provider: string;
  message: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  phoneSessionUser: PhoneSessionUser | null;
  isAuthenticated: boolean;
  activeUid: string;
  isAdmin: boolean;
  account: UserAccount | null;
  privatePii: UserPrivatePii | null;
  authReady: boolean;
  loadingAccount: boolean;
  /** True ONLY when the backend server verifies this account is on the exclusive Google allowlist */
  canSwitchDemoPersonas: boolean;
  isDemoPersonaOverride: boolean;
  isRoleSwitcherDemoIsolated: boolean;
  switchingRole: boolean;
  activeRole: AccountRole;
  activeDemoPersona: DemoPersonaId;
  activeDemoPersonaProfile: DemoPersonaProfile;
  setPreviewRole: (role: AccountRole) => void;
  switchDashboardRole: (role: AccountRole) => Promise<void>;
  setDemoPersona: (persona: DemoPersonaId) => void;
  resetToRealAccount: () => void;
  configStatus: SystemConfigStatus | null;
  signInWithGoogle: () => Promise<void>;
  sendPhoneLoginOtp: (phoneRaw: string) => Promise<PhoneOtpSendResult>;
  verifyPhoneLoginOtp: (code: string) => Promise<void>;
  resetPhoneLoginFlow: () => void;
  phoneOtpPending: boolean;
  phoneOtpMasked: string | null;
  logout: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [phoneSessionUser, setPhoneSessionUser] = useState<PhoneSessionUser | null>(null);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [privatePii, setPrivatePii] = useState<UserPrivatePii | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);

  // Server-authoritative exclusive multi-role switcher state (defaults strictly false)
  const [serverRoleSwitcherAllowed, setServerRoleSwitcherAllowed] = useState(false);
  const [previewPersona, setPreviewPersonaState] = useState<DemoPersonaId | null>(null);
  const [isRoleSwitcherDemoIsolated, setIsRoleSwitcherDemoIsolated] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);

  const [configStatus, setConfigStatus] = useState<SystemConfigStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Ephemeral in-memory Twilio Phone OTP verification session (never persisted to localStorage)
  const pendingSessionIdRef = useRef<string | null>(null);
  const pendingPhoneE164Ref = useRef<string | null>(null);
  const [phoneOtpPending, setPhoneOtpPending] = useState(false);
  const [phoneOtpMasked, setPhoneOtpMasked] = useState<string | null>(null);

  const isAuthenticated = Boolean(firebaseUser || phoneSessionUser);
  const activeUid = firebaseUser?.uid || phoneSessionUser?.uid || '';

  // Strictly server-enforced: only the backend-verified allowlisted Google account can switch roles.
  // Never grants admin access and never enables switching for other accounts or phone-only logins.
  const canSwitchDemoPersonas = Boolean(firebaseUser && serverRoleSwitcherAllowed);

  const isAdmin = Boolean(
    (firebaseUser?.emailVerified &&
      firebaseUser.email &&
      firebaseUser.email.toLowerCase() === ADMIN_EMAIL) ||
      phoneSessionUser?.isAdmin ||
      (configStatus !== null &&
        configStatus.environment !== 'production' &&
        phoneSessionUser?.authMode === 'twilio_demo_fixed_otp'),
  );

  const resetPhoneLoginFlow = useCallback(() => {
    pendingSessionIdRef.current = null;
    pendingPhoneE164Ref.current = null;
    setPhoneOtpPending(false);
    setPhoneOtpMasked(null);
    setAuthError(null);
  }, []);

  const loadAccountData = useCallback(async (user: User) => {
    setLoadingAccount(true);
    try {
      let acct: UserAccount | null = null;
      let pii: UserPrivatePii | null = null;

      try {
        acct = await fetchUserAccount(user.uid);
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        if (/permission[-_ ]?denied/i.test(rawMsg)) {
          setAuthError(
            `Signed in with Firebase (${activeFirebaseProjectId || 'configured project'}), but Firestore denied reading your profile. Deploy firestore.rules to the (default) database in Firebase Console.`,
          );
        } else {
          setAuthError('Unable to reach Firestore to load your user profile. Please retry.');
        }
        setAccount(null);
        setPrivatePii(null);
        return;
      }

      const [piiResult, switcherStatus] = await Promise.all([
        fetchUserPrivatePii(user.uid).catch(() => null),
        fetchRoleSwitcherStatusApi().catch(() => ({
          allowed: false,
          activeRole: null,
          availableRoles: [],
          demoModeIsolated: false,
          switchedAt: null,
        })),
      ]);
      pii = piiResult;

      setAccount(acct);
      setPrivatePii(pii);
      setServerRoleSwitcherAllowed(Boolean(switcherStatus.allowed));
      if (switcherStatus.allowed && switcherStatus.activeRole) {
        setPreviewPersonaState(
          switcherStatus.activeRole === 'builder'
            ? 'builder'
            : switcherStatus.activeRole === 'contractor'
              ? 'contractor'
              : 'skilled_worker',
        );
        setIsRoleSwitcherDemoIsolated(Boolean(switcherStatus.demoModeIsolated));
        setRoleSwitcherIsolationHeader(Boolean(switcherStatus.demoModeIsolated));
      } else {
        setPreviewPersonaState(null);
        setIsRoleSwitcherDemoIsolated(false);
        setRoleSwitcherIsolationHeader(false);
      }
    } finally {
      setLoadingAccount(false);
    }
  }, []);

  useEffect(() => {
    fetchSystemConfigStatus()
      .then(setConfigStatus)
      .catch(() => setConfigStatus(null));
  }, []);

  useEffect(() => {
    let resolved = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!resolved) {
        setAuthReady(true);
      }
    }, 3500);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      resolved = true;
      window.clearTimeout(fallbackTimer);
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setPhoneSessionUser(null);
        setPhoneSessionToken(null);
        await loadAccountData(user);
      } else {
        setServerRoleSwitcherAllowed(false);
        setIsRoleSwitcherDemoIsolated(false);
        setRoleSwitcherIsolationHeader(false);
        setPhoneSessionUser((currentPhoneSession) => {
          if (!currentPhoneSession) {
            setAccount(null);
            setPrivatePii(null);
            setPreviewPersonaState(null);
          }
          return currentPhoneSession;
        });
      }
    });
    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, [loadAccountData]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (!credential.user?.uid) {
        throw new Error('Google Sign-In did not return a valid Firebase user credential.');
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `Domain "${host}" is not authorized in Firebase project "${activeFirebaseProjectId || 'configured project'}". Add it under Firebase Console -> Authentication -> Settings -> Authorized domains.`,
        );
        return;
      }
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          `Google Sign-In is disabled in Firebase project "${activeFirebaseProjectId || 'configured project'}". Enable Google under Firebase Console -> Authentication -> Sign-in method.`,
        );
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by your browser. Allow popups for this site and try again.',
        );
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  }, []);

  const sendPhoneLoginOtp = useCallback(async (phoneRaw: string): Promise<PhoneOtpSendResult> => {
    setAuthError(null);
    try {
      const res = await sendServerLoginOtpApi(phoneRaw);
      pendingSessionIdRef.current = res.sessionId;
      pendingPhoneE164Ref.current = res.phoneE164;
      setPhoneOtpPending(true);
      setPhoneOtpMasked(res.maskedPhone);
      return {
        maskedPhone: res.maskedPhone,
        provider: res.provider,
        message: res.message,
      };
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Unable to send Twilio SMS verification code right now.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const verifyPhoneLoginOtp = useCallback(async (code: string): Promise<void> => {
    setAuthError(null);
    const cleanCode = code.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      const msg = 'Enter the 6-digit verification code sent via SMS to your phone.';
      setAuthError(msg);
      throw new Error(msg);
    }
    if (!pendingPhoneE164Ref.current || !pendingSessionIdRef.current) {
      const msg = 'No active SMS verification session. Request a fresh 6-digit code.';
      setAuthError(msg);
      throw new Error(msg);
    }

    try {
      const verified = await verifyServerLoginOtpApi({
        sessionId: pendingSessionIdRef.current,
        phone: pendingPhoneE164Ref.current,
        code: cleanCode,
      });

      setPhoneSessionToken(verified.sessionToken);
      setServerRoleSwitcherAllowed(false);
      setIsRoleSwitcherDemoIsolated(false);
      setRoleSwitcherIsolationHeader(false);

      const sessionUser: PhoneSessionUser = {
        uid: verified.user.uid,
        phoneE164: verified.user.phoneNumber || verified.phoneE164,
        maskedPhone: verified.maskedPhone,
        authMode: verified.user.authMode,
        isAdmin: verified.user.authMode === 'twilio_demo_fixed_otp',
      };
      setPhoneSessionUser(sessionUser);

      setAccount({
        id: sessionUser.uid,
        uid: sessionUser.uid,
        displayName:
          sessionUser.authMode === 'twilio_demo_fixed_otp'
            ? 'Rajeshwar Singhania (SMS Verified)'
            : verified.user.displayName || `Verified Member (${verified.maskedPhone})`,
        accountType: 'builder',
        organization: 'Apex Infra & Urban Projects',
        verificationStatus: 'Verified',
        createdAt: null,
        updatedAt: null,
      });
      setPrivatePii({
        uid: sessionUser.uid,
        email: '',
        phone: sessionUser.phoneE164,
        phoneVerified: true,
        phoneVerifiedAt: verified.verifiedAt,
        phoneVerificationAttestation: verified.verificationProof,
        updatedAt: null,
      });
      setPreviewPersonaState(null);

      pendingSessionIdRef.current = null;
      pendingPhoneE164Ref.current = null;
      setPhoneOtpPending(false);
      setPhoneOtpMasked(null);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Invalid or expired verification code.';
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const logout = useCallback(async () => {
    if (canSwitchDemoPersonas && firebaseUser) {
      await resetRoleSwitcherSessionApi().catch(() => undefined);
    }
    resetPhoneLoginFlow();
    setPhoneSessionToken(null);
    setRoleSwitcherIsolationHeader(false);
    setPhoneSessionUser(null);
    setServerRoleSwitcherAllowed(false);
    setIsRoleSwitcherDemoIsolated(false);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setAccount(null);
    setPrivatePii(null);
    setPreviewPersonaState(null);
  }, [canSwitchDemoPersonas, firebaseUser, resetPhoneLoginFlow]);

  const refreshAccount = useCallback(async () => {
    if (firebaseUser) {
      await loadAccountData(firebaseUser);
    }
  }, [firebaseUser, loadAccountData]);

  const switchDashboardRole = useCallback(
    async (role: AccountRole): Promise<void> => {
      if (!canSwitchDemoPersonas || !firebaseUser) return;
      setSwitchingRole(true);
      setAuthError(null);
      try {
        const res = await selectRoleSwitcherRoleApi(role);
        const nextPersona: DemoPersonaId =
          res.activeRole === 'builder'
            ? 'builder'
            : res.activeRole === 'contractor'
              ? 'contractor'
              : 'skilled_worker';
        setPreviewPersonaState(nextPersona);
        setIsRoleSwitcherDemoIsolated(Boolean(res.demoModeIsolated));
        setRoleSwitcherIsolationHeader(Boolean(res.demoModeIsolated));
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to switch dashboard role right now.';
        setAuthError(msg);
      } finally {
        setSwitchingRole(false);
      }
    },
    [canSwitchDemoPersonas, firebaseUser],
  );

  const setDemoPersona = useCallback(
    (persona: DemoPersonaId) => {
      if (!canSwitchDemoPersonas || !firebaseUser) return;
      const targetRole = roleForPersona(persona);
      setSwitchingRole(true);
      void selectRoleSwitcherRoleApi(targetRole)
        .then((res) => {
          setPreviewPersonaState(persona);
          setIsRoleSwitcherDemoIsolated(Boolean(res.demoModeIsolated));
          setRoleSwitcherIsolationHeader(Boolean(res.demoModeIsolated));
        })
        .catch(() => {
          // Server denied switch; keep existing role unchanged
        })
        .finally(() => {
          setSwitchingRole(false);
        });
    },
    [canSwitchDemoPersonas, firebaseUser],
  );

  const setPreviewRole = useCallback(
    (role: AccountRole) => {
      void switchDashboardRole(role);
    },
    [switchDashboardRole],
  );

  const resetToRealAccount = useCallback(() => {
    if (canSwitchDemoPersonas && firebaseUser) {
      void resetRoleSwitcherSessionApi().catch(() => undefined);
    }
    setPreviewPersonaState(null);
    setIsRoleSwitcherDemoIsolated(false);
    setRoleSwitcherIsolationHeader(false);
  }, [canSwitchDemoPersonas, firebaseUser]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const defaultPersona = defaultPersonaForAccount(
    account?.accountType,
    account?.organization,
    account?.trade,
  );
  const isDemoPersonaOverride = Boolean(
    canSwitchDemoPersonas && previewPersona && previewPersona !== defaultPersona,
  );
  const activeDemoPersona: DemoPersonaId =
    canSwitchDemoPersonas && previewPersona ? previewPersona : defaultPersona;
  const activeDemoPersonaProfile = DEMO_PERSONAS[activeDemoPersona];

  const activeRole: AccountRole =
    canSwitchDemoPersonas && previewPersona
      ? roleForPersona(previewPersona)
      : account?.accountType || 'worker';

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        phoneSessionUser,
        isAuthenticated,
        activeUid,
        isAdmin,
        account,
        privatePii,
        authReady,
        loadingAccount,
        canSwitchDemoPersonas,
        isDemoPersonaOverride,
        isRoleSwitcherDemoIsolated,
        switchingRole,
        activeRole,
        activeDemoPersona,
        activeDemoPersonaProfile,
        setPreviewRole,
        switchDashboardRole,
        setDemoPersona,
        resetToRealAccount,
        configStatus,
        signInWithGoogle,
        sendPhoneLoginOtp,
        verifyPhoneLoginOtp,
        resetPhoneLoginFlow,
        phoneOtpPending,
        phoneOtpMasked,
        logout,
        refreshAccount,
        authError,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
