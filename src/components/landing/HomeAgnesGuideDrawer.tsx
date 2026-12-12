import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  ExternalLink,
  KeyRound,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { AgnesMascot, type AgnesState } from '../agnes';
import { useTheme } from '../../hooks/useTheme';
import type { AgnesContextualTopic } from './AgnesContextualGuide';

export interface TourStop {
  id: string;
  stepLabel: string;
  title: string;
  sectionId: string;
  mood: AgnesState;
  explanation: string;
  keyTakeaway: string;
}

export const AGNES_TOUR_STOPS: TourStop[] = [
  {
    id: 'intro',
    stepLabel: '01 / 06',
    title: 'Interactive Dot-Matrix Workforce Ledger',
    sectionId: 'hero',
    mood: 'idle',
    explanation:
      'Brithak Bandhu unifies workforce rosters, SMS-verified attendance, digital and cash wage disbursements, and operational oversight under one verifiable record.',
    keyTakeaway:
      'Hover or click the interactive feature tracks inside the hero matrix to explore live platform safeguards.',
  },
  {
    id: 'ecosystem',
    stepLabel: '02 / 06',
    title: 'Verification Ledger Core & 3D Ecosystem',
    sectionId: 'ecosystem',
    mood: 'listening',
    explanation:
      'Builders, Contractors, and Workers orbit one shared Verification Ledger Core—locking attendance and payment state so no single party can silently rewrite history.',
    keyTakeaway:
      'Hover over each planet to tilt it in 3D, or click any role node to inspect its workspace permissions.',
  },
  {
    id: 'roles',
    stepLabel: '03 / 06',
    title: 'Role-Scoped Workspaces & Schematics',
    sectionId: 'roles',
    mood: 'listening',
    explanation:
      'Builders oversee site budgets and compliance, Contractors manage crews and payouts, and Workers access a high-contrast daylight portal with protected wage receipts.',
    keyTakeaway:
      'Switch between Worker, Labourer, Builder, and Contractor tabs to inspect architectural schematics and cross-role flows.',
  },
  {
    id: 'attendance',
    stepLabel: '04 / 06',
    title: 'Shift-Bound Attendance OTP Lock',
    sectionId: 'capabilities',
    mood: 'thinking',
    explanation:
      'Single-use 6-digit SMS Attendance OTPs bind worker, project, and shift date together. Verified shifts lock permanently against retroactive edits.',
    keyTakeaway:
      'Run the Interactive Attendance Journey in Section 04 to test simulated geofencing, 6-digit OTP verification, and shift locking.',
  },
  {
    id: 'cash',
    stepLabel: '05 / 06',
    title: 'Cash Handover & 2-Hour Window',
    sectionId: 'cash-experience',
    mood: 'warning',
    explanation:
      'Workers generate a 6-digit handover code in person. Verifying the code confirms physical handover only; explicit payer confirmation starts a 2-hour reversal window before permanent lock.',
    keyTakeaway:
      'Try both Reversal within 2 hours and Fast-Forward +2 Hours in Section 05 to see how the append-only cash audit trail works.',
  },
  {
    id: 'agnes-live',
    stepLabel: '06 / 06',
    title: 'Live Agnes AI Inside Your Workspace',
    sectionId: 'meet-agnes',
    mood: 'success',
    explanation:
      'Once signed in with Google or Phone OTP, Agnes connects to our authenticated backend scoped strictly to your authorized records for discrepancy audits and neutral dispute briefs.',
    keyTakeaway:
      'Agnes never fabricates approvals or overrides human decisions—every audit logs to an append-only trail.',
  },
];

interface TopicGuide {
  id: string;
  label: string;
  summary: string;
  sectionId: string;
  mood: AgnesState;
}

const CONTEXT_TOPICS: TopicGuide[] = [
  {
    id: 'cash',
    label: 'How does the 2-hour cash window work?',
    summary:
      'After the Builder or Contractor enters the worker’s in-person 6-digit code, status moves to CODE_VERIFIED (not yet confirmed). Only when the payer clicks Confirm Cash Payment does the 2-hour reversal window begin before permanent lock.',
    sectionId: 'cash-experience',
    mood: 'warning',
  },
  {
    id: 'attendance',
    label: 'Why do verified shifts lock?',
    summary:
      'Shift-bound 6-digit Attendance OTPs link worker, site, and date together. Locking verified shifts protects workers from silent wage cuts and contractors from duplicate claims.',
    sectionId: 'capabilities',
    mood: 'thinking',
  },
  {
    id: 'privacy',
    label: 'How is worker KYC & contact data protected?',
    summary:
      'Firestore security rules store only masked last-4 digits for identity verification and keep personal phone numbers, emails, and payout details inside owner-only private vaults.',
    sectionId: 'impact',
    mood: 'success',
  },
  {
    id: 'ai',
    label: 'How do I use live Agnes AI?',
    summary:
      'Live streaming Agnes AI operates behind authenticated server endpoints scoped strictly to your role’s authorized records. Sign in with Google or Phone OTP to launch the live assistant.',
    sectionId: 'meet-agnes',
    mood: 'idle',
  },
];

interface HomeAgnesGuideDrawerProps {
  open: boolean;
  initialTopic?: string | null;
  contextualTopic?: AgnesContextualTopic | null;
  agnesConfigured?: boolean;
  onClose: () => void;
  onJumpToSection: (sectionId: string) => void;
  onSignInGoogle: () => void;
  onSignInPhone: () => void;
  onMoodChange?: (mood: AgnesState) => void;
}

export function HomeAgnesGuideDrawer({
  open,
  initialTopic,
  contextualTopic = null,
  onClose,
  onJumpToSection,
  onSignInGoogle,
  onSignInPhone,
  onMoodChange,
}: HomeAgnesGuideDrawerProps) {
  const { theme } = useTheme();
  const [mode, setMode] = useState<'tour' | 'topics'>('tour');
  const [stopIdx, setStopIdx] = useState<number>(0);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('cash');
  const [selectedFollowUpIdx, setSelectedFollowUpIdx] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    setSelectedFollowUpIdx(0);
    const targetStopKey = contextualTopic?.drawerStopId ?? initialTopic;
    if (targetStopKey) {
      const matchedStop = AGNES_TOUR_STOPS.findIndex(
        (s) => s.id === targetStopKey || s.sectionId === targetStopKey,
      );
      if (matchedStop >= 0) {
        setMode('tour');
        setStopIdx(matchedStop);
      }
    }
  }, [open, initialTopic, contextualTopic]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const currentStop = AGNES_TOUR_STOPS[stopIdx] ?? AGNES_TOUR_STOPS[0];
  const currentTopic = CONTEXT_TOPICS.find((t) => t.id === selectedTopicId) ?? CONTEXT_TOPICS[0];
  const activeMood: AgnesState =
    contextualTopic?.mood ?? (mode === 'tour' ? currentStop.mood : currentTopic.mood);

  useEffect(() => {
    if (open) {
      onMoodChange?.(activeMood);
    }
  }, [open, activeMood, onMoodChange]);

  if (!open || typeof document === 'undefined') return null;

  const handleNavigateStop = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(AGNES_TOUR_STOPS.length - 1, nextIdx));
    setStopIdx(clamped);
    onJumpToSection(AGNES_TOUR_STOPS[clamped].sectionId);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Agnes Platform Guide"
    >
      <div
        className="fixed inset-0 bg-black/35 dark:bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-[420px] h-full bg-[#FAFAF9] dark:bg-[#08090F] border-l border-[#E7E5E4] dark:border-white/[0.1] text-[#171717] dark:text-zinc-100 flex flex-col shadow-xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#E7E5E4] dark:border-white/[0.08] bg-white dark:bg-[#0D0E14] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] dark:bg-white/[0.05] border border-[#FED7AA] dark:border-white/[0.1] flex items-center justify-center overflow-hidden shrink-0">
              <AgnesMascot state={activeMood} size="xs" theme={theme} interactive={false} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#171717] dark:text-white truncate">
                Agnes Platform Guide
              </div>
              <div className="text-[11px] text-[#737373] dark:text-zinc-400">
                Interactive product walkthrough
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Agnes Platform Guide"
            className="p-1.5 rounded-lg text-[#737373] hover:text-[#171717] hover:bg-[#F5F5F4] dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F5F5F4] dark:bg-white/[0.04] border border-[#E7E5E4] dark:border-white/[0.1]">
            <button
              type="button"
              onClick={() => setMode('tour')}
              className={`py-1.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'tour'
                  ? 'bg-white dark:bg-red-600/20 text-[#171717] dark:text-white dark:border dark:border-red-500/40 shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-[#737373] hover:text-[#171717] dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Compass className={`w-3.5 h-3.5 ${mode === 'tour' ? 'text-[#EA580C] dark:text-red-400' : ''}`} />
              <span>Guided Tour</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('topics')}
              className={`py-1.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'topics'
                  ? 'bg-white dark:bg-red-600/20 text-[#171717] dark:text-white dark:border dark:border-red-500/40 shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'text-[#737373] hover:text-[#171717] dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${mode === 'topics' ? 'text-[#EA580C] dark:text-red-400' : ''}`} />
              <span>Quick Answers</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Contextual Topic Card when opened from AgnesContextualGuide */}
          {contextualTopic && (
            <div className="rounded-xl border border-[#FED7AA] dark:border-red-500/35 bg-[#FFF7ED] dark:bg-red-950/20 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#EA580C] dark:text-red-400">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{contextualTopic.label}</span>
                </span>
                <span className="text-[#9A3412] dark:text-zinc-400">{contextualTopic.offerText}</span>
              </div>
              <p className="text-xs text-[#171717] dark:text-zinc-200 leading-relaxed">
                {contextualTopic.message}
              </p>
              {contextualTopic.followUps && contextualTopic.followUps.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#FED7AA]/80 dark:border-white/[0.08]">
                  <div className="flex flex-wrap gap-1.5">
                    {contextualTopic.followUps.map((fu, idx) => (
                      <button
                        key={fu.question}
                        type="button"
                        onClick={() => setSelectedFollowUpIdx(idx)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          selectedFollowUpIdx === idx
                            ? 'bg-[#EA580C] border-[#EA580C] text-white dark:bg-red-600 dark:border-red-500'
                            : 'bg-white border-[#FED7AA] text-[#9A3412] hover:bg-[#FFEDD5] dark:bg-white/[0.04] dark:border-white/[0.1] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        {fu.question}
                      </button>
                    ))}
                  </div>
                  {contextualTopic.followUps[selectedFollowUpIdx] && (
                    <p className="text-xs text-[#737373] dark:text-zinc-300 bg-white/90 dark:bg-[#0B0C13] rounded-lg p-3 border border-[#E7E5E4] dark:border-white/[0.08] leading-relaxed">
                      {contextualTopic.followUps[selectedFollowUpIdx].answer}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'tour' ? (
            <div className="space-y-4">
              {/* Progress Bar */}
              <div className="grid grid-cols-6 gap-1.5">
                {AGNES_TOUR_STOPS.map((stop, idx) => (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => handleNavigateStop(idx)}
                    aria-label={`Jump to stop ${idx + 1}: ${stop.title}`}
                    className={`h-1 rounded-full transition-colors cursor-pointer ${
                      idx === stopIdx
                        ? 'bg-[#EA580C] dark:bg-red-500'
                        : idx < stopIdx
                          ? 'bg-[#15803D] dark:bg-emerald-500'
                          : 'bg-[#E7E5E4] dark:bg-white/[0.1]'
                    }`}
                  />
                ))}
              </div>

              <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white dark:bg-[#0D0E14] p-5 space-y-3.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[#EA580C] dark:text-red-400 font-medium">
                    Step {currentStop.stepLabel}
                  </span>
                  <span className="text-[#737373] dark:text-zinc-500">#{currentStop.sectionId}</span>
                </div>
                <h3 className="text-base font-semibold text-[#171717] dark:text-white">
                  {currentStop.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-[#737373] dark:text-zinc-400 leading-relaxed">
                  {currentStop.explanation}
                </p>
                <div className="rounded-lg bg-[#FAFAF9] dark:bg-[#090A10] border border-[#E7E5E4] dark:border-white/[0.08] p-3 text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                  <span className="font-medium text-[#171717] dark:text-white">Note: </span>
                  {currentStop.keyTakeaway}
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToSection(currentStop.sectionId)}
                  className="w-full py-2 px-3.5 rounded-lg bg-[#FAFAF9] hover:bg-[#FFF7ED] border border-[#E7E5E4] hover:border-[#FED7AA] text-xs font-medium text-[#171717] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.1] dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Jump to section</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigateStop(stopIdx - 1)}
                  disabled={stopIdx === 0}
                  className="px-3.5 py-2 rounded-lg border border-[#E7E5E4] dark:border-white/[0.12] bg-white dark:bg-white/[0.04] hover:bg-[#F5F5F4] dark:hover:bg-white/[0.08] disabled:opacity-40 text-xs font-medium text-[#171717] dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigateStop(stopIdx + 1)}
                  disabled={stopIdx === AGNES_TOUR_STOPS.length - 1}
                  className="px-4 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 disabled:opacity-40 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                {CONTEXT_TOPICS.map((topic) => {
                  const active = topic.id === selectedTopicId;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setSelectedTopicId(topic.id)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412] dark:bg-red-600/18 dark:border-red-500/40 dark:text-white'
                          : 'bg-white border-[#E7E5E4] text-[#171717] hover:bg-[#FAFAF9] dark:bg-[#0D0E14] dark:border-white/[0.08] dark:text-zinc-300 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      {topic.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white dark:bg-[#0D0E14] p-4 space-y-2.5">
                <div className="text-[11px] font-medium text-[#EA580C] dark:text-red-400">
                  Platform Reference
                </div>
                <p className="text-xs sm:text-[13px] text-[#737373] dark:text-zinc-300 leading-relaxed">
                  {currentTopic.summary}
                </p>
                <button
                  type="button"
                  onClick={() => onJumpToSection(currentTopic.sectionId)}
                  className="text-xs font-medium text-[#EA580C] hover:text-[#C2410C] dark:text-red-400 dark:hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>View section</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Live Agnes AI Authentication Card (No GEMINI READY badge) */}
          <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white dark:bg-[#0D0E14] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#171717] dark:text-white">
              <ShieldCheck className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" />
              <span>Live Agnes AI (Authenticated Workspace)</span>
            </div>
            <p className="text-xs text-[#737373] dark:text-zinc-400 leading-relaxed">
              Sign in to open the live streaming Agnes AI assistant scoped strictly to your
              authorized site records.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignInGoogle();
                }}
                className="px-3.5 py-2 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Sign in with Google</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignInPhone();
                }}
                className="px-3.5 py-2 rounded-lg bg-[#FAFAF9] hover:bg-[#F5F5F4] border border-[#E7E5E4] text-[#171717] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] dark:border-white/[0.12] dark:text-zinc-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#737373] dark:text-zinc-400" />
                <span>Phone OTP Sign-In</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
