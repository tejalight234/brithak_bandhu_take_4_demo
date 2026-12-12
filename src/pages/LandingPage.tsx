import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  KeyRound,
  Loader2,
  Menu,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { ThemeToggle } from '../components/ThemeToggle';
import { OpeningIntro } from '../components/OpeningIntro';
import { PhoneOtpModal } from '../components/PhoneOtpModal';
import { GlassAmbientBackdrop, ScrollProgressBar } from '../components/ui/MotionPrimitives';
import { DotMatrixHero } from '../components/landing/DotMatrixHero';
import {
  Ecosystem3DSculpture,
  type EcosystemRoleId,
} from '../components/landing/Ecosystem3DSculpture';
import { RoleExplorerSection } from '../components/landing/RoleExplorerSection';
import { CapabilitiesAndAttendanceSim } from '../components/landing/CapabilitiesAndAttendanceSim';
import { CashPaymentSimulation } from '../components/landing/CashPaymentSimulation';
import { MeetAgnesSection } from '../components/landing/MeetAgnesSection';
import { OperationsDashboardSim } from '../components/landing/OperationsDashboardSim';
import {
  AgnesContextualGuide,
  type AgnesContextualTopic,
} from '../components/landing/AgnesContextualGuide';
import { HomeAgnesGuideDrawer } from '../components/landing/HomeAgnesGuideDrawer';
import type { AgnesState } from '../components/agnes';

const INTRO_SEEN_KEY = 'bb_intro_seen_v1';

const NAV_LINKS = [
  { href: '#ecosystem', label: 'Ecosystem' },
  { href: '#roles', label: 'Roles' },
  { href: '#capabilities', label: 'Capabilities' },
  { href: '#cash-experience', label: 'Cash Flow' },
  { href: '#meet-agnes', label: 'Meet Agnes' },
  { href: '#live-simulation', label: 'Operations' },
  { href: '#impact', label: 'Security' },
] as const;

export function LandingPage() {
  const { signInWithGoogle, authError, clearAuthError, configStatus } = useAuth();
  const { theme } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());

  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(INTRO_SEEN_KEY) !== '1';
    } catch {
      return false;
    }
  });

  const [activeRole, setActiveRole] = useState<EcosystemRoleId>('worker');
  const [agnesMood, setAgnesMood] = useState<AgnesState>('idle');
  const [signingIn, setSigningIn] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [agnesDrawerOpen, setAgnesDrawerOpen] = useState(false);
  const [agnesInitialTopic, setAgnesInitialTopic] = useState<string | null>(null);
  const [activeContextualTopic, setActiveContextualTopic] =
    useState<AgnesContextualTopic | null>(null);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore storage access issues in restricted contexts
    }
  }, []);

  const handleReplayIntro = useCallback(() => {
    setShowIntro(true);
  }, []);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    clearAuthError();
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  const scrollToSection = useCallback(
    (sectionId: string) => {
      setMobileMenuOpen(false);
      const cleanId = sectionId.replace(/^#/, '');
      const el = document.getElementById(cleanId);
      el?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
    },
    [prefersReduced],
  );

  const handleExploreRoleFromEcosystem = useCallback(
    (role: EcosystemRoleId) => {
      setActiveRole(role);
      scrollToSection('roles');
    },
    [scrollToSection],
  );

  const handleOpenAgnesTour = useCallback((topic?: string) => {
    setActiveContextualTopic(null);
    setAgnesInitialTopic(topic ?? null);
    setAgnesDrawerOpen(true);
  }, []);

  const handleOpenContextualAssistant = useCallback((topic?: AgnesContextualTopic) => {
    setActiveContextualTopic(topic ?? null);
    setAgnesInitialTopic(topic?.drawerStopId ?? null);
    if (topic?.mood) {
      setAgnesMood(topic.mood);
    }
    setAgnesDrawerOpen(true);
  }, []);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen]);

  return (
    <div className="relative min-h-screen bb-light-aurora-canvas bg-[#FAFAF9] dark:bg-[#07070B] text-[#171717] dark:text-zinc-100 overflow-x-clip transition-colors duration-200">
      {showIntro && <OpeningIntro onComplete={handleIntroComplete} />}

      <GlassAmbientBackdrop theme={theme} />
      <ScrollProgressBar tone={theme} />

      {/* STICKY GLASS HEADER WITH LIGHT/DARK THEME TOGGLE */}
      <header className="sticky top-0 z-30 border-b border-[#E7E5E4] dark:border-white/[0.08] bg-[#FAFAF9]/90 dark:bg-[#07070B]/88 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('hero');
            }}
            className="inline-flex items-center gap-2.5 text-[15px] font-display font-extrabold tracking-[-0.02em] text-[#171717] dark:text-white whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#EA580C] to-[#F97316] dark:from-red-600 dark:to-red-700 text-white inline-flex items-center justify-center text-xs font-extrabold shadow-[0_6px_16px_-4px_rgba(234,88,12,0.45)] dark:shadow-[0_6px_16px_-4px_rgba(220,38,38,0.45)]"
            >
              BB
            </span>
            <span>Brithak Bandhu</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-[#737373] dark:text-zinc-400"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="hover:text-[#EA580C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  setAuthModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#737373] dark:text-zinc-300 hover:text-[#171717] dark:hover:text-white hover:bg-[#FFF7ED] dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAuthError();
                  setAuthModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bb-vibrant-cta text-white text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
              >
                Get Started
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 rounded-lg text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#F5F5F4] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E7E5E4] dark:border-white/[0.08] bg-white/95 dark:bg-[#0D0E14]/95 backdrop-blur-xl px-5 py-4 space-y-3">
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(link.href);
                  }}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-[#171717] dark:text-zinc-200 hover:bg-[#FFF7ED] dark:hover:bg-white/[0.06]"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="pt-3 border-t border-[#E7E5E4] dark:border-white/[0.08] grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  clearAuthError();
                  setAuthModalOpen(true);
                }}
                className="py-2.5 rounded-xl border border-[#E7E5E4] dark:border-white/[0.12] bg-[#FAFAF9] dark:bg-white/[0.04] text-xs font-semibold text-[#171717] dark:text-white cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  clearAuthError();
                  setAuthModalOpen(true);
                }}
                className="py-2.5 rounded-xl bb-vibrant-cta text-xs font-semibold text-white cursor-pointer"
              >
                Get Started
              </button>
            </div>
          </div>
        )}
      </header>

      {/* FULL ORIGINAL GRAPHICAL LANDING PAGE */}
      <main className="relative z-10">
        {/* SECTION 01 — INTERACTIVE DOT-MATRIX HERO */}
        <DotMatrixHero
          onGetStarted={() => {
            clearAuthError();
            setAuthModalOpen(true);
          }}
          onPhoneOtp={() => {
            clearAuthError();
            setPhoneModalOpen(true);
          }}
          onJumpToSection={scrollToSection}
          onOpenAgnesTour={handleOpenAgnesTour}
          onReplayIntro={handleReplayIntro}
          signingIn={signingIn}
        />

        {/* SECTION 02 — VERIFICATION LEDGER CORE 3D PLANETARY VISUALISATION + ASTEROID BELT */}
        <Ecosystem3DSculpture onExploreRole={handleExploreRoleFromEcosystem} />

        {/* SECTION 03 — ROLE EXPLORER + ARCHITECTURAL SCHEMATICS */}
        <RoleExplorerSection
          activeRole={activeRole}
          onChangeRole={setActiveRole}
          onSignIn={() => {
            clearAuthError();
            setAuthModalOpen(true);
          }}
          onJumpToSection={scrollToSection}
        />

        {/* SECTION 04 — PLATFORM CAPABILITIES & INTERACTIVE ATTENDANCE JOURNEY */}
        <CapabilitiesAndAttendanceSim />

        {/* SECTION 05 — CASH PAYMENT EXPERIENCE & 2-HOUR REVERSAL WINDOW */}
        <CashPaymentSimulation />

        {/* SECTION 06 — MEET AGNES 3D INTERACTIVE SHOWCASE */}
        <MeetAgnesSection
          mood={agnesMood}
          onChangeMood={setAgnesMood}
          agnesConfigured={Boolean(configStatus?.agnesConfigured)}
          onLaunchTour={handleOpenAgnesTour}
          onSignInForLiveAgnes={() => {
            clearAuthError();
            setAuthModalOpen(true);
          }}
        />

        {/* SECTIONS 07 & 08 — LIVE OPERATIONS DASHBOARD SIM & VERIFIED SECURITY */}
        <OperationsDashboardSim />

        {/* SECTION 09 — FINAL CONVERSION CTA */}
        <section
          id="get-started"
          aria-labelledby="final-cta-heading"
          className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(56%_50%_at_50%_0%,rgba(234,88,12,0.11),transparent_68%),linear-gradient(180deg,#FFF7ED_0%,#FAFAF9_100%)] dark:bg-none dark:bg-[#06060A]"
        >
          <div className="max-w-5xl mx-auto px-5 sm:px-8">
            <div className="relative rounded-3xl border border-[#FED7AA] dark:border-white/[0.12] bg-white/95 dark:bg-[#0D0E15] p-8 sm:p-12 overflow-hidden shadow-[0_26px_64px_-28px_rgba(234,88,12,0.22)] dark:shadow-[0_26px_64px_-28px_rgba(220,38,38,0.24)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#F97316]/15 dark:bg-red-600/15 blur-3xl"
              />
              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                <div className="space-y-3 max-w-xl">
                  <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-red-400 font-semibold inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>LIVE AUTHENTICATED WORKSPACES</span>
                  </span>
                  <h2
                    id="final-cta-heading"
                    className="font-display text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.08] text-[#171717] dark:text-white"
                  >
                    Deploy verified attendance and transparent site wages today.
                  </h2>
                  <p className="text-sm sm:text-base text-[#737373] dark:text-zinc-400 leading-relaxed">
                    Sign in with Google or Twilio SMS OTP to launch your Builder, Contractor, or
                    Worker workspace with live Attendance OTPs, Razorpay &amp; cash ledgers, and
                    Agnes AI.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setAuthModalOpen(true);
                    }}
                    className="px-6 py-3.5 rounded-xl bb-vibrant-cta text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <span>Get Started Free</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAuthError();
                      setPhoneModalOpen(true);
                    }}
                    className="px-6 py-3.5 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] border border-[#FED7AA] dark:border-white/[0.14] text-[#9A3412] dark:text-zinc-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
                    <span>Sign in with Phone OTP</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[#FAFAF9] dark:bg-[#07070B] py-10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#737373] dark:text-zinc-400">
          <div className="space-y-1">
            <div className="text-sm font-display font-bold text-[#171717] dark:text-white">
              Brithak Bandhu
            </div>
            <p>Verified attendance, transparent site wages, and accountable construction teams.</p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(link.href);
                }}
                className="hover:text-[#EA580C] dark:hover:text-white transition-colors"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => handleOpenAgnesTour('intro')}
              className="hover:text-[#EA580C] dark:hover:text-white transition-colors cursor-pointer"
            >
              Agnes Guide
            </button>
          </div>
        </div>
      </footer>

      {/* PROACTIVE CONTEXTUAL AGNES FLOATING GUIDE */}
      <AgnesContextualGuide
        drawerOpen={agnesDrawerOpen}
        modalOpen={authModalOpen || phoneModalOpen || showIntro}
        onOpenAssistant={handleOpenContextualAssistant}
        onMoodSignal={setAgnesMood}
      />

      {/* GUIDED AGNES ASSISTANT DRAWER */}
      <HomeAgnesGuideDrawer
        open={agnesDrawerOpen}
        initialTopic={agnesInitialTopic}
        contextualTopic={activeContextualTopic}
        agnesConfigured={Boolean(configStatus?.agnesConfigured)}
        onClose={() => setAgnesDrawerOpen(false)}
        onJumpToSection={scrollToSection}
        onSignInGoogle={handleGoogleSignIn}
        onSignInPhone={() => {
          clearAuthError();
          setPhoneModalOpen(true);
        }}
        onMoodChange={setAgnesMood}
      />

      {/* AUTH MODAL (GOOGLE + PHONE OTP) */}
      {authModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[85] flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
          >
            <div
              className="fixed inset-0 bg-black/40 dark:bg-black/75 backdrop-blur-[2px]"
              onClick={() => setAuthModalOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#E7E5E4] dark:border-white/[0.14] bg-white dark:bg-[#101119] overflow-hidden shadow-[0_20px_50px_-15px_rgba(234,88,12,0.22)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.82)] text-[#171717] dark:text-zinc-100">
              <div className="h-[3px] w-full bb-crimson-gradient" />
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3
                      id="auth-modal-title"
                      className="text-lg font-display font-bold tracking-tight text-[#171717] dark:text-white"
                    >
                      Sign in to Brithak Bandhu
                    </h3>
                    <p className="text-xs text-[#737373] dark:text-zinc-400">
                      Unified workspace access for Builders, Contractors, and Workers.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(false)}
                    aria-label="Close sign in dialog"
                    className="p-1.5 rounded-lg text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#F5F5F4] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-[#B91C1C] dark:text-red-300 flex items-start justify-between gap-2"
                  >
                    <span>{authError}</span>
                    <button
                      type="button"
                      onClick={clearAuthError}
                      className="underline shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={signingIn}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 dark:shadow-[0_10px_24px_rgba(220,38,38,0.28)] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {signingIn ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Connecting Google...</span>
                      </>
                    ) : (
                      <>
                        <span>Continue with Google</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalOpen(false);
                      clearAuthError();
                      setPhoneModalOpen(true);
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.04] hover:bg-[#FFF7ED] dark:hover:bg-white/[0.08] border border-[#E7E5E4] hover:border-[#FED7AA] dark:border-white/[0.12] text-[#171717] dark:text-zinc-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4 text-[#EA580C] dark:text-zinc-400" />
                    <span>Sign in with Phone OTP (SMS)</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-[#E7E5E4] dark:border-white/[0.08] space-y-2 text-xs text-[#737373] dark:text-zinc-400">
                  <div className="flex items-center gap-2 text-[#15803D] dark:text-emerald-400 font-medium">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Role-isolated dashboards · Masked KYC · Live Agnes AI</span>
                  </div>
                  {configStatus && (
                    <p className="font-mono text-[11px] text-[#737373] dark:text-zinc-500">
                      Twilio:{' '}
                      <span
                        className={
                          configStatus.twilioVerifyConfigured
                            ? 'text-[#15803D] dark:text-emerald-400'
                            : 'text-[#B45309] dark:text-amber-400'
                        }
                      >
                        {configStatus.twilioVerifyConfigured ? 'Ready' : 'Setup'}
                      </span>{' '}
                      · Razorpay:{' '}
                      <span
                        className={
                          configStatus.razorpayConfigured
                            ? 'text-[#15803D] dark:text-emerald-400'
                            : 'text-[#B45309] dark:text-amber-400'
                        }
                      >
                        {configStatus.razorpayConfigured ? 'Ready' : 'Test/Setup'}
                      </span>{' '}
                      · Agnes AI:{' '}
                      <span
                        className={
                          configStatus.agnesConfigured
                            ? 'text-[#15803D] dark:text-emerald-400'
                            : 'text-[#B45309] dark:text-amber-400'
                        }
                      >
                        {configStatus.agnesConfigured ? 'Active' : 'Key Required'}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* EXISTING PHONE OTP MODAL */}
      <PhoneOtpModal open={phoneModalOpen} onClose={() => setPhoneModalOpen(false)} />
    </div>
  );
}
