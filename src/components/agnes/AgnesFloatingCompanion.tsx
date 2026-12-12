import { useEffect, useId, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CheckCircle2, Info, X } from 'lucide-react';
import { AgnesMascot } from './CharacterRenderer';
import { AGNES_EASE } from './AnimationController';
import { useAgnesHoverContext } from './AgnesHoverContext';
import type { AgnesState, AgnesTheme } from './types';
import type { AccountRole } from '../../types';

interface ContextualTip {
  id: string;
  heading: string;
  summary: string;
  bullets: string[];
}

function getContextualTip(role: AccountRole | 'guest', activeSection: string): ContextualTip {
  const key = `${role}:${activeSection}`;

  const map: Record<string, ContextualTip> = {
    'guest:landing': {
      id: 'guest:landing',
      heading: 'Welcome to Bhritak Bandhu',
      summary:
        'Explore how Builders, Contractors, and Workers share verified attendance, transparent wages, and structured dispute resolution.',
      bullets: [
        'Use Google Sign-In or verified Phone OTP (+91 E.164 format) to enter your role workspace.',
        'Switch between Light and Dark Mode anytime from the header toggle — your preference saves automatically.',
      ],
    },
    'guest:onboarding': {
      id: 'guest:onboarding',
      heading: 'Registration & SMS OTP Checklist',
      summary:
        'Complete your profile carefully — your role determines which dashboard and Firestore permissions apply.',
      bullets: [
        'Enter your mobile number in international format (e.g. +919876543210) to receive the 6-digit Twilio Verify OTP.',
        'Personal phone and email stay isolated in your owner-only private vault.',
      ],
    },
    'worker:today': {
      id: 'worker:today',
      heading: 'Daily Attendance & 6-Digit OTP',
      summary:
        'Only enter an attendance OTP when you are physically at the site and your contractor has initiated today’s shift check.',
      bullets: [
        'Codes are single-use and expire automatically after a short window.',
        'Once verified and locked, your attendance record cannot be altered by a contractor.',
      ],
    },
    'worker:wages': {
      id: 'worker:wages',
      heading: 'Wages & Payment Receipts',
      summary:
        'Every finalized payment displays a verified server reference and receipt history.',
      bullets: [
        'Successful payments are immutable in Firestore so your payout record stays protected.',
        'If a wage amount looks wrong, raise a structured dispute from the Disputes tab.',
      ],
    },
    'worker:verify': {
      id: 'worker:verify',
      heading: 'Masked Identity Verification',
      summary:
        'Bhritak Bandhu never stores raw Aadhaar numbers or raw OTP codes in Firestore.',
      bullets: [
        'Only the last 4 digits (maskedLast4) are saved for identity confirmation.',
        'Double-check your 4-digit suffix before submitting so verification completes cleanly.',
      ],
    },
    'worker:disputes': {
      id: 'worker:disputes',
      heading: 'Raising a Fair Dispute',
      summary:
        'Describe the exact shift date, project, or wage difference clearly so your Contractor and Builder can review it.',
      bullets: [
        'Disputes remain visible to authorized participants until resolved.',
        'Agnes can summarize your records for you, while humans make the final decision.',
      ],
    },
    'contractor:overview': {
      id: 'contractor:overview',
      heading: 'Site Command Overview',
      summary:
        'Track active Builder assignments, verified shifts, and wage settlement health from one desk.',
      bullets: [
        'Accept Builder assignments before onboarding workers to a site.',
        'Open the full Agnes Drawer anytime to run an authorized moderation scan.',
      ],
    },
    'contractor:workforce': {
      id: 'contractor:workforce',
      heading: 'Workforce Onboarding Tips',
      summary:
        'Assign verified workers to active sites and confirm daily wage rates transparently upfront.',
      bullets: [
        'Workers keep ownership of their private contact details at all times.',
        'Check each worker’s verification status before scheduling shift OTPs.',
      ],
    },
    'contractor:attendance': {
      id: 'contractor:attendance',
      heading: 'Attendance OTP Controls',
      summary:
        'Generate single-use 6-digit SMS OTPs bound to a specific worker, project, and shift date.',
      bullets: [
        'Resending an Attendance OTP immediately supersedes any prior unused code for that shift.',
        'Verified shifts lock automatically to protect both crew and contractor audits.',
      ],
    },
    'contractor:payments': {
      id: 'contractor:payments',
      heading: 'Razorpay Wage Disbursements',
      summary:
        'Payments reconcile through backend signature verification before marking as Successful.',
      bullets: [
        'Completed payouts cannot be edited or deleted once finalized.',
        'Check failed or pending orders before initiating a retry to avoid duplicates.',
      ],
    },
    'contractor:disputes': {
      id: 'contractor:disputes',
      heading: 'Responding to Crew Disputes',
      summary:
        'Review worker-submitted dates and payment receipts before recording your response.',
      bullets: [
        'Agnes can surface contradictions across your authorized records for human review.',
        'Escalated cases remain visible to the site Builder for neutral oversight.',
      ],
    },
    'builder:overview': {
      id: 'builder:overview',
      heading: 'Builder Portfolio Oversight',
      summary:
        'Monitor project progress, contractor compliance, and wage payment transparency across your sites.',
      bullets: [
        'Click any project to review assigned contractors and verified attendance.',
        'Use Agnes Moderation Audit to scan your authorized records for discrepancies.',
      ],
    },
    'builder:projects': {
      id: 'builder:projects',
      heading: 'Project & Site Registry',
      summary:
        'Define site location, daily wage benchmarks, and authorized contractors cleanly when creating a project.',
      bullets: [
        'Sample site CR-HTB-26 can be bootstrapped for testing when your workspace is empty.',
        'Contractors can only log attendance on projects explicitly assigned to them.',
      ],
    },
    'builder:audit': {
      id: 'builder:audit',
      heading: 'Audit Trail & Agnes Logs',
      summary:
        'Audit entries in /agnesAuditLogs and /paymentEvents are append-only and cannot be deleted.',
      bullets: [
        'Agnes flags discrepancies for human inspection — never makes automated wage rulings.',
        'Review high-risk items directly alongside contractor work submissions.',
      ],
    },
    'builder:payments': {
      id: 'builder:payments',
      heading: 'Wage Compliance & Payout Review',
      summary:
        'Verify that completed attendance aligns with server-reconciled Razorpay wage settlements.',
      bullets: [
        'Finalized payment receipts are immutable for compliance reporting.',
        'Flag anomalies early so contractors resolve unpaid shifts before site handover.',
      ],
    },
    'builder:disputes': {
      id: 'builder:disputes',
      heading: 'Neutral Dispute Mediation',
      summary:
        'Compare locked attendance logs, work logs, and Razorpay receipts before closing a dispute.',
      bullets: [
        'Both worker and contractor see the documented resolution status.',
        'Open Agnes Chat to summarize your authorized dispute context without revealing third-party PII.',
      ],
    },
    'builder:feedback': {
      id: 'builder:feedback',
      heading: 'Site Sentiment & Feedback Intelligence',
      summary:
        'Review persisted site ratings across wage fairness, safety, OTP check-ins, and Agnes helpfulness.',
      bullets: [
        'Agnes updates her mascot mood automatically based on real Firestore rating averages.',
        'Low scores (< 3.0) surface attention alerts for human follow-up.',
      ],
    },
    'contractor:feedback': {
      id: 'contractor:feedback',
      heading: 'Crew & Site Feedback Pulse',
      summary:
        'Log operational feedback and monitor how site coordination, OTP speed, and wage fairness are rated.',
      bullets: [
        'Every rating persists directly in Firestore under owner-scoped rules.',
        'Agnes reflects live rating health through her expression and mood indicator.',
      ],
    },
    'worker:feedback': {
      id: 'worker:feedback',
      heading: 'Share Your Honest Site Feedback',
      summary:
        'Rate wage fairness, site safety, shift OTP ease, and Agnes guidance — every submission is saved safely.',
      bullets: [
        'Choose 1 to 5 stars and add a short note in plain language.',
        'Agnes reacts to site sentiment so low ratings are flagged for attention.',
      ],
    },
  };

  return (
    map[key] || {
      id: key,
      heading: 'Agnes Contextual Site Guide',
      summary:
        'I explain attendance OTP checks, masked identity verification, wage records, and disputes for your current view.',
      bullets: [
        'I only read records you are already authorized to view.',
        'Final decisions on wages, attendance, and disputes always remain with humans.',
      ],
    }
  );
}

const DISMISSED_STORAGE_KEY = 'bb_agnes_dismissed_tips_v1';

function loadDismissedTipIds(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveDismissedTipIds(ids: Set<string>) {
  try {
    window.sessionStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore restricted frame storage errors
  }
}

interface AgnesFloatingCompanionProps {
  state: AgnesState;
  theme?: AgnesTheme;
  role?: AccountRole | 'guest';
  activeSection?: string;
  greetingText: string;
  alertText?: string | null;
  onOpen?: () => void;
  drawerActionLabel?: string;
  bottomOffsetClass?: string;
}

/**
 * Persistent, accessible contextual Agnes Worksite Guide.
 * Integrates directly with the existing Agnes mascot and AgnesDrawer — never creates a competing assistant.
 * Provides role- and tab-aware guidance, persistent tip dismissal, Escape-key closing, and reduced-motion support.
 */
export function AgnesFloatingCompanion({
  state,
  theme = 'dark',
  role = 'guest',
  activeSection = 'landing',
  greetingText,
  alertText,
  onOpen,
  drawerActionLabel,
  bottomOffsetClass = 'bottom-20 lg:bottom-6',
}: AgnesFloatingCompanionProps) {
  const prefersReduced = useReducedMotion();
  const popoverId = useId();
  const hoverCtx = useAgnesHoverContext();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [initialGreeting, setInitialGreeting] = useState(true);
  const [dismissedTips, setDismissedTips] = useState<Set<string>>(() => loadDismissedTipIds());

  const tip = useMemo(() => getContextualTip(role, activeSection), [role, activeSection]);
  const isTipDismissed = dismissedTips.has(tip.id);

  const liveHover = hoverCtx?.hoverExplanation ?? null;
  const liveValidation = hoverCtx?.validationReaction ?? null;

  useEffect(() => {
    const timer = window.setTimeout(() => setInitialGreeting(false), 3200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!popoverOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [popoverOpen]);

  const handleDismissCurrentTip = () => {
    const next = new Set(dismissedTips);
    next.add(tip.id);
    setDismissedTips(next);
    saveDismissedTipIds(next);
    setPopoverOpen(false);
  };

  // Priority: live smart validation reaction > live contextual hover > explicit system state > greeting
  const effectiveState: AgnesState =
    liveValidation && liveValidation.state !== 'idle'
      ? liveValidation.state
      : liveHover?.state
        ? liveHover.state
        : state;

  const displayState: AgnesState =
    effectiveState === 'idle' && (initialGreeting || popoverOpen) ? 'greeting' : effectiveState;

  const activeToastMessage = alertText || null;
  const showLiveContextCard = Boolean(!popoverOpen && liveValidation);
  const showMiniToast = Boolean(
    !showLiveContextCard && activeToastMessage && !popoverOpen && !isTipDismissed,
  );

  const isLight = theme === 'light';

  const statusLine = liveValidation
    ? liveValidation.state === 'error'
      ? 'Check input'
      : liveValidation.state === 'warning'
        ? 'Review value'
        : 'Validated'
    : state === 'warning'
      ? 'Review advised'
      : state === 'error'
        ? 'Attention'
        : popoverOpen
          ? 'Guide open'
          : 'Assistant';

  const resolvedDrawerLabel =
    drawerActionLabel ||
    (role === 'guest' ? 'Open Platform Guide' : 'Open Agnes Assistant');

  return (
    <div
      className={`fixed right-4 sm:right-6 ${bottomOffsetClass} z-40 flex flex-col items-end gap-2 pointer-events-none`}
    >
      {/* Contextual Expandable Guide Popover */}
      <AnimatePresence>
        {popoverOpen && (
          <motion.div
            id={popoverId}
            role="dialog"
            aria-label={`Agnes guide: ${tip.heading}`}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={{ duration: 0.16, ease: AGNES_EASE }}
            className={`pointer-events-auto w-[min(92vw,340px)] rounded-xl p-4 border shadow-[0_12px_32px_-12px_rgba(0,0,0,0.16)] space-y-3 ${
              isLight
                ? 'bg-white border-[#E7E5E4] text-[#171717]'
                : 'bg-[#0D0E14]/95 backdrop-blur-xl border-white/[0.12] text-zinc-100 shadow-[0_18px_40px_rgba(0,0,0,0.7)]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Info
                  className={`w-4 h-4 shrink-0 ${
                    isLight ? 'text-[#EA580C]' : 'text-red-400'
                  }`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-[11px] font-medium ${
                      isLight ? 'text-[#EA580C]' : 'text-red-400'
                    }`}
                  >
                    Agnes Operational Guide
                  </div>
                  <h3
                    className={`text-sm font-semibold leading-snug ${
                      isLight ? 'text-[#171717]' : 'text-white'
                    }`}
                  >
                    {tip.heading}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                aria-label="Close Agnes tip"
                className={`p-1 rounded-md shrink-0 transition-colors cursor-pointer ${
                  isLight
                    ? 'text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F4]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {alertText && (
              <div
                className={`p-2.5 rounded-lg text-xs border ${
                  isLight
                    ? 'bg-amber-50 border-amber-200 text-[#B45309]'
                    : 'bg-amber-950/40 border-amber-800/60 text-amber-300'
                }`}
              >
                {alertText}
              </div>
            )}

            <p
              className={`text-xs leading-relaxed ${
                isLight ? 'text-[#737373]' : 'text-zinc-400'
              }`}
            >
              {tip.summary}
            </p>

            <ul className="space-y-1.5">
              {tip.bullets.map((item) => (
                <li
                  key={item}
                  className={`flex items-start gap-2 text-xs leading-relaxed ${
                    isLight ? 'text-[#737373]' : 'text-zinc-400'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      isLight ? 'text-[#15803D]' : 'text-emerald-400'
                    }`}
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <p
              className={`text-[11px] pt-2 border-t leading-relaxed ${
                isLight
                  ? 'border-[#E7E5E4] text-[#737373]'
                  : 'border-white/[0.08] text-zinc-500'
              }`}
            >
              Advisory only — never accesses unauthorized records or overrides human decisions.
            </p>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleDismissCurrentTip}
                className={`text-xs px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                  isLight
                    ? 'text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F4]'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                Dismiss
              </button>
              {onOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setPopoverOpen(false);
                    onOpen();
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap ${
                    isLight
                      ? 'bg-[#EA580C] hover:bg-[#C2410C]'
                      : 'bg-red-600 hover:bg-red-500 shadow-[0_6px_18px_rgba(220,38,38,0.28)]'
                  }`}
                >
                  <span>{resolvedDrawerLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Form Validation Reaction Note (Only when actively validating an input) */}
      <AnimatePresence mode="wait">
        {showLiveContextCard && liveValidation && (
          <motion.div
            key={`val-${liveValidation.fieldId}`}
            aria-live="polite"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: AGNES_EASE }}
            className={`pointer-events-auto max-w-[290px] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed shadow-md border ${
              isLight
                ? 'bg-white border-[#E7E5E4] text-[#171717]'
                : 'bg-[#0D0E14] border-white/[0.12] text-zinc-100'
            }`}
          >
            <div className="space-y-0.5">
              <span
                className={`font-medium block text-[11px] ${
                  liveValidation.state === 'error'
                    ? isLight
                      ? 'text-[#B91C1C]'
                      : 'text-red-400'
                    : liveValidation.state === 'warning'
                      ? isLight
                        ? 'text-[#B45309]'
                        : 'text-amber-400'
                      : isLight
                        ? 'text-[#15803D]'
                        : 'text-emerald-400'
                }`}
              >
                Validation check
              </span>
              <p className={isLight ? 'text-[#737373]' : 'text-zinc-300'}>
                {liveValidation.message}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Alert Banner (Only when a real workspace alert exists) */}
      <AnimatePresence>
        {showMiniToast && (
          <motion.div
            aria-live="polite"
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14, ease: AGNES_EASE }}
            className={`pointer-events-auto max-w-[276px] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed shadow-md flex items-start gap-2.5 border ${
              isLight
                ? 'bg-white border-[#E7E5E4] text-[#171717]'
                : 'bg-[#0D0E14] border-white/[0.12] text-zinc-100'
            }`}
          >
            <button
              type="button"
              onClick={() => setPopoverOpen(true)}
              className="text-left flex-1 hover:opacity-90 cursor-pointer"
            >
              <span
                className={`font-medium block text-[11px] mb-0.5 ${
                  isLight ? 'text-[#B45309]' : 'text-amber-400'
                }`}
              >
                Workspace Notice
              </span>
              <span className={isLight ? 'text-[#737373]' : 'text-zinc-300'}>
                {activeToastMessage}
              </span>
            </button>
            <button
              type="button"
              onClick={handleDismissCurrentTip}
              aria-label="Dismiss Agnes note"
              className={`p-1 shrink-0 cursor-pointer ${
                isLight
                  ? 'text-[#737373] hover:text-[#171717]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Discreet Single-Line Assistant Trigger */}
      <button
        type="button"
        onClick={() => setPopoverOpen((prev) => !prev)}
        aria-expanded={popoverOpen}
        aria-controls={popoverId}
        aria-label={popoverOpen ? 'Close Agnes Assistant' : 'Open Agnes Assistant'}
        className={`pointer-events-auto flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-lg border shadow-[0_4px_16px_-4px_rgba(0,0,0,0.12)] transition-colors cursor-pointer min-h-[42px] ${
          isLight
            ? 'bg-white hover:bg-[#FAFAF9] border-[#E7E5E4] text-[#171717]'
            : 'bg-[#0D0E14]/92 backdrop-blur-xl hover:bg-[#131520] border-white/[0.12] text-white shadow-[0_10px_28px_rgba(0,0,0,0.6)]'
        }`}
      >
        <div className="w-6 h-6 rounded-md overflow-hidden flex items-center justify-center shrink-0">
          <AgnesMascot state={displayState} size="xs" theme={theme} interactive={false} />
        </div>
        <div className="text-left flex items-center gap-1.5">
          <span className="text-xs font-semibold">Agnes</span>
          <span
            className={`text-[11px] ${
              state === 'warning'
                ? isLight
                  ? 'text-[#B45309]'
                  : 'text-amber-400'
                : state === 'error'
                  ? isLight
                    ? 'text-[#B91C1C]'
                    : 'text-red-400'
                  : isLight
                    ? 'text-[#737373]'
                    : 'text-zinc-400'
            }`}
          >
            · {statusLine}
          </span>
        </div>
      </button>
    </div>
  );
}
