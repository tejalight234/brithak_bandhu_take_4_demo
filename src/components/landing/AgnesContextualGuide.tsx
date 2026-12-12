import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, HelpCircle, Sparkles, X } from 'lucide-react';
import { AgnesMascot, AGNES_EASE, type AgnesState } from '../agnes';
import { useTheme } from '../../hooks/useTheme';

export interface AgnesContextualTopic {
  id: string;
  label: string;
  message: string;
  offerText: string;
  mood: AgnesState;
  drawerStopId: string;
  sectionId: string;
  followUps: { question: string; answer: string }[];
}

export const AGNES_CONTEXTUAL_TOPICS: Record<string, AgnesContextualTopic> = {
  'planet-builder': {
    id: 'planet-builder',
    label: 'Builder Planet',
    message:
      'Meet the Builder! Builders can manage their workforce, oversee projects and monitor site operations through Brithak Bandhu.',
    offerText: 'Explore Builder controls',
    mood: 'greeting',
    drawerStopId: 'ecosystem',
    sectionId: 'ecosystem',
    followUps: [
      {
        question: 'What can a Builder control on a site?',
        answer:
          'Builders register projects, set agreed daily wage baselines, assign authorized contractors, audit locked attendance, initiate cash or digital payouts, and mediate disputes.',
      },
      {
        question: 'Can a Builder initiate cash payments directly?',
        answer:
          'Yes. Both Builders and Contractors can initiate cash payments, verify the worker’s 6-digit handover code, explicitly confirm payment, and reverse within the 2-hour window if needed.',
      },
    ],
  },
  'planet-contractor': {
    id: 'planet-contractor',
    label: 'Contractor Planet',
    message:
      'Contractors can coordinate workers, manage workforce operations and track payment activities from one connected platform.',
    offerText: 'See Contractor workflows',
    mood: 'listening',
    drawerStopId: 'ecosystem',
    sectionId: 'ecosystem',
    followUps: [
      {
        question: 'How do Contractors run daily attendance?',
        answer:
          'Contractors issue shift-bound 6-digit SMS Attendance OTPs tied to a specific worker, project, and date. Once verified by the worker, the shift locks permanently.',
      },
      {
        question: 'How do Contractors pay workers?',
        answer:
          'Contractors can settle wages digitally via server-verified Razorpay orders or through Brithak Bandhu’s worker-code cash handover workflow.',
      },
    ],
  },
  'planet-worker': {
    id: 'planet-worker',
    label: 'Worker Planet',
    message:
      'This is the Worker ecosystem. Workers can access attendance information, view wages and participate in cash payment verification.',
    offerText: 'See Worker protections',
    mood: 'success',
    drawerStopId: 'roles',
    sectionId: 'roles',
    followUps: [
      {
        question: 'Why does the Worker portal use a bright daylight layout?',
        answer:
          'Workers inspect shifts and generate handover codes outdoors on sunlit construction floors, so their mobile-first portal stays high-contrast and readable in daylight.',
      },
      {
        question: 'Does generating a 6-digit cash code mark payment complete?',
        answer:
          'No. Generating the 6-digit code proves physical handover presence only. The payer must still explicitly confirm payment, after which a 2-hour decision window runs before final lock.',
      },
    ],
  },
  'verification-ledger': {
    id: 'verification-ledger',
    label: 'Verification Ledger Core',
    message:
      'This is the shared verification layer connecting the different roles and their transactions.',
    offerText: 'Learn how records stay tamper-proof',
    mood: 'thinking',
    drawerStopId: 'ecosystem',
    sectionId: 'impact',
    followUps: [
      {
        question: 'What makes the Verification Ledger trustworthy?',
        answer:
          'Server timestamps, owner-scoped Firestore rules, masked KYC (last 4 digits only), locked verified shifts, and append-only payment and audit logs prevent silent retroactive edits.',
      },
    ],
  },
  attendance: {
    id: 'attendance',
    label: 'Attendance Verification',
    message: 'Here you can explore how attendance is recorded and verified.',
    offerText: 'Ask about shift locking',
    mood: 'thinking',
    drawerStopId: 'attendance',
    sectionId: 'capabilities',
    followUps: [
      {
        question: 'Why are Attendance OTPs shift-bound?',
        answer:
          'Each 6-digit Attendance OTP is bound to one worker, one assignment, and one shift date with single-use expiry and attempt caps. Once verified, the shift and daily wage lock against edits.',
      },
    ],
  },
  'cash-payments': {
    id: 'cash-payments',
    label: 'Cash Payment Verification',
    message:
      'Brithak Bandhu uses a worker-generated six-digit code to verify cash handovers. The payer must separately confirm the payment.',
    offerText: 'Walk through the 4 stages',
    mood: 'warning',
    drawerStopId: 'cash',
    sectionId: 'cash-experience',
    followUps: [
      {
        question: 'Why is code verification separate from payment confirmation?',
        answer:
          'Verifying the worker’s 6-digit code proves in-person cash handover only. Requiring a separate explicit confirmation action keeps financial control clear for both Builder and Contractor.',
      },
    ],
  },
  'two-hour-window': {
    id: 'two-hour-window',
    label: 'Two-Hour Decision Window',
    message: 'Once the payer confirms a cash payment, a two-hour decision window begins.',
    offerText: 'How reversals & locks work',
    mood: 'warning',
    drawerStopId: 'cash',
    sectionId: 'cash-experience',
    followUps: [
      {
        question: 'What happens during and after the two-hour window?',
        answer:
          'During the 2-hour window, the payer can reverse confirmation with a logged reason if an error occurred. Once 2 hours elapse, the transaction locks permanently and reversal is disabled.',
      },
    ],
  },
  'agnes-ai': {
    id: 'agnes-ai',
    label: 'Meet Agnes AI',
    message: "I'm Agnes! I can help you understand the platform and explore its features.",
    offerText: 'Open Guided Tour & Live AI',
    mood: 'greeting',
    drawerStopId: 'agnes-live',
    sectionId: 'meet-agnes',
    followUps: [
      {
        question: 'How does Agnes work after I sign in?',
        answer:
          'Inside your Builder, Contractor, or Worker dashboard, Agnes connects to our live server-side Gemini backend scoped strictly to your authorized records — flagging discrepancies for human review without automated rulings.',
      },
    ],
  },
  'roles-explorer': {
    id: 'roles-explorer',
    label: 'Role Workspaces',
    message:
      'Switch between Builder, Contractor, Worker, and Labourer here to see how every role connects without leaking private data.',
    offerText: 'Compare role permissions',
    mood: 'listening',
    drawerStopId: 'roles',
    sectionId: 'roles',
    followUps: [
      {
        question: 'Can one role view another role’s private contact vault?',
        answer:
          'No. Email, phone, and payout details stay isolated under owner-scoped private records enforced by Firestore security rules.',
      },
    ],
  },
  'operations-sim': {
    id: 'operations-sim',
    label: 'Operations Overview',
    message:
      'Filter sample construction sites, inspect active two-hour cash windows, and test my neutral discrepancy scan here.',
    offerText: 'How discrepancy scans work',
    mood: 'thinking',
    drawerStopId: 'agnes-live',
    sectionId: 'live-simulation',
    followUps: [
      {
        question: 'Does Agnes automatically edit wages when a discrepancy is found?',
        answer:
          'Never. Agnes only highlights contradictions across authorized attendance and payment records so Builders, Contractors, and Workers can review and decide.',
      },
    ],
  },
  'security-impact': {
    id: 'security-impact',
    label: 'Verified Architecture',
    message:
      'Every shift lock, masked KYC rule, and append-only audit log shown here is enforced directly on our server and database.',
    offerText: 'Inspect security rules',
    mood: 'success',
    drawerStopId: 'agnes-live',
    sectionId: 'impact',
    followUps: [
      {
        question: 'Does Brithak Bandhu ever store raw Aadhaar numbers?',
        answer:
          'No. Verification records strictly allow only the masked last 4 digits and reject raw Aadhaar numbers or plaintext OTPs at the database rule layer.',
      },
    ],
  },
  'dot-matrix-hero': {
    id: 'dot-matrix-hero',
    label: 'Platform Capabilities',
    message:
      'Hover any feature group in the matrix to explore Workforce, Attendance, Wages & Payments, Operations, and Intelligence.',
    offerText: 'Start 6-Stop Tour',
    mood: 'greeting',
    drawerStopId: 'intro',
    sectionId: 'hero',
    followUps: [
      {
        question: 'Where should I start exploring?',
        answer:
          'Scroll down to interact with the Three-Planet Ecosystem, test the Attendance OTP sandbox, or try the 6-digit Cash Payment 2-hour window simulator.',
      },
    ],
  },
};

const DWELL_DELAY_MS = 2200; // 2.2 seconds — right in the 2-3s dwell sweet spot
const AUTO_HIDE_MS = 9500;
const SEEN_STORAGE_KEY = 'bb_agnes_seen_topics_v1';

const SECTION_FALLBACK_TOPICS: { sectionId: string; topicId: string }[] = [
  { sectionId: 'hero', topicId: 'dot-matrix-hero' },
  { sectionId: 'ecosystem', topicId: 'verification-ledger' },
  { sectionId: 'roles', topicId: 'roles-explorer' },
  { sectionId: 'capabilities', topicId: 'attendance' },
  { sectionId: 'cash-experience', topicId: 'cash-payments' },
  { sectionId: 'meet-agnes', topicId: 'agnes-ai' },
  { sectionId: 'live-simulation', topicId: 'operations-sim' },
  { sectionId: 'impact', topicId: 'security-impact' },
];

function loadSeenTopics(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((item) => typeof item === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenTopics(seen: Set<string>) {
  try {
    window.sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(Array.from(seen)));
  } catch {
    // ignore storage restrictions
  }
}

function isInteractiveInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function findTopicFromTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest('[data-agnes-topic]');
  const topicId = el?.getAttribute('data-agnes-topic');
  return topicId && AGNES_CONTEXTUAL_TOPICS[topicId] ? topicId : null;
}

interface AgnesContextualGuideProps {
  drawerOpen: boolean;
  modalOpen: boolean;
  onOpenAssistant: (topic?: AgnesContextualTopic) => void;
  onMoodSignal?: (mood: AgnesState) => void;
}

/**
 * Proactive, context-aware Agnes guide for the homepage.
 * - Detects 2.2s hover dwell or keyboard focus on any [data-agnes-topic] element.
 * - Cancels pending timers immediately on leave, scroll, typing, or active clicks.
 * - Tracks already-seen explanations to avoid repetitive popups.
 * - Provides touch-friendly tap-to-explain for mobile/tablet visitors.
 * - Clicking Agnes or "Ask Agnes" opens the existing assistant pre-loaded with context.
 */
export function AgnesContextualGuide({
  drawerOpen,
  modalOpen,
  onOpenAssistant,
  onMoodSignal,
}: AgnesContextualGuideProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const { theme } = useTheme();

  const [activeTopic, setActiveTopic] = useState<AgnesContextualTopic | null>(null);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [visibleSectionTopicId, setVisibleSectionTopicId] = useState<string>('dot-matrix-hero');

  const seenTopicsRef = useRef<Set<string>>(loadSeenTopics());
  const dwellTimerRef = useRef<number | null>(null);
  const autoHideTimerRef = useRef<number | null>(null);
  const reactTimerRef = useRef<number | null>(null);
  const pendingTopicRef = useRef<string | null>(null);
  const pointerOverBubbleRef = useRef<boolean>(false);
  const suppressedRef = useRef<boolean>(false);
  suppressedRef.current = drawerOpen || modalOpen;

  const cancelDwellTimer = useCallback(() => {
    if (dwellTimerRef.current !== null) {
      window.clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
    pendingTopicRef.current = null;
  }, []);

  const cancelAutoHideTimer = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    cancelAutoHideTimer();
    autoHideTimerRef.current = window.setTimeout(() => {
      if (!pointerOverBubbleRef.current) {
        setBubbleVisible(false);
      }
    }, AUTO_HIDE_MS);
  }, [cancelAutoHideTimer]);

  const presentTopic = useCallback(
    (topicId: string, options?: { force?: boolean }) => {
      const topic = AGNES_CONTEXTUAL_TOPICS[topicId];
      if (!topic || suppressedRef.current) return;
      if (!options?.force && seenTopicsRef.current.has(topicId)) return;

      seenTopicsRef.current.add(topicId);
      saveSeenTopics(seenTopicsRef.current);

      setActiveTopic(topic);
      setBubbleVisible(true);
      setReacting(true);
      onMoodSignal?.(topic.mood);

      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
      reactTimerRef.current = window.setTimeout(() => setReacting(false), 680);

      scheduleAutoHide();
    },
    [onMoodSignal, scheduleAutoHide],
  );

  // Hide bubble cleanly whenever drawer or auth modal opens
  useEffect(() => {
    if (drawerOpen || modalOpen) {
      cancelDwellTimer();
      cancelAutoHideTimer();
      setBubbleVisible(false);
    }
  }, [drawerOpen, modalOpen, cancelDwellTimer, cancelAutoHideTimer]);

  // Track currently visible section for mobile tap-to-explain fallback
  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    const ratios = new Map<string, number>();

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          ratios.set(entry.target.id, entry.intersectionRatio);
        });
        let bestId = '';
        let bestRatio = 0;
        ratios.forEach((ratio, id) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestId = id;
          }
        });
        if (bestId) {
          const match = SECTION_FALLBACK_TOPICS.find((s) => s.sectionId === bestId);
          if (match) setVisibleSectionTopicId(match.topicId);
        }
      },
      { threshold: [0.15, 0.4, 0.65] },
    );

    SECTION_FALLBACK_TOPICS.forEach(({ sectionId }) => {
      const el = document.getElementById(sectionId);
      if (el) io.observe(el);
    });
    observers.push(io);

    return () => {
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  // Delegated, debounced hover-and-dwell + keyboard focus detection
  useEffect(() => {
    const startDwell = (topicId: string) => {
      if (suppressedRef.current) return;
      // Avoid repeating already-seen explanations on casual pointer movement
      if (seenTopicsRef.current.has(topicId)) return;
      if (pendingTopicRef.current === topicId && dwellTimerRef.current !== null) return;

      cancelDwellTimer();
      pendingTopicRef.current = topicId;
      dwellTimerRef.current = window.setTimeout(() => {
        dwellTimerRef.current = null;
        pendingTopicRef.current = null;
        // Do not interrupt if the visitor is actively typing inside a form input
        if (isInteractiveInput(document.activeElement)) return;
        presentTopic(topicId);
      }, DWELL_DELAY_MS);
    };

    const handlePointerOver = (e: PointerEvent) => {
      // Touch pointers use explicit tap-to-explain instead of synthetic hover
      if (e.pointerType === 'touch') return;
      if (suppressedRef.current || isInteractiveInput(document.activeElement)) return;

      const topicId = findTopicFromTarget(e.target);
      if (!topicId) {
        cancelDwellTimer();
        return;
      }
      startDwell(topicId);
    };

    const handlePointerOut = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const fromTopic = findTopicFromTarget(e.target);
      const toTopic = findTopicFromTarget(e.relatedTarget);
      if (fromTopic && fromTopic !== toTopic) {
        cancelDwellTimer();
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (suppressedRef.current || isInteractiveInput(e.target)) {
        cancelDwellTimer();
        return;
      }
      const topicId = findTopicFromTarget(e.target);
      if (!topicId) return;
      // Keyboard focus gets the same calm 2.2s dwell unless already seen
      startDwell(topicId);
    };

    const handleFocusOut = (e: FocusEvent) => {
      const fromTopic = findTopicFromTarget(e.target);
      const toTopic = findTopicFromTarget(e.relatedTarget);
      if (fromTopic && fromTopic !== toTopic) {
        cancelDwellTimer();
      }
    };

    const handleScrollOrAction = () => {
      cancelDwellTimer();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && bubbleVisible) {
        setBubbleVisible(false);
        cancelAutoHideTimer();
      }
    };

    document.addEventListener('pointerover', handlePointerOver, { passive: true });
    document.addEventListener('pointerout', handlePointerOut, { passive: true });
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('pointerdown', handleScrollOrAction, { passive: true });
    window.addEventListener('scroll', handleScrollOrAction, { passive: true });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelDwellTimer();
      cancelAutoHideTimer();
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
      document.removeEventListener('pointerover', handlePointerOver);
      document.removeEventListener('pointerout', handlePointerOut);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('pointerdown', handleScrollOrAction);
      window.removeEventListener('scroll', handleScrollOrAction);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [bubbleVisible, cancelDwellTimer, cancelAutoHideTimer, presentTopic]);

  const handleDismissBubble = () => {
    cancelAutoHideTimer();
    setBubbleVisible(false);
  };

  const handleExplainCurrentSection = () => {
    // Touch-friendly & keyboard-accessible explicit explain trigger (works even if already seen)
    presentTopic(visibleSectionTopicId, { force: true });
  };

  const handleAskFollowUp = () => {
    cancelAutoHideTimer();
    setBubbleVisible(false);
    onOpenAssistant(activeTopic ?? AGNES_CONTEXTUAL_TOPICS[visibleSectionTopicId]);
  };

  const mascotMood: AgnesState = bubbleVisible && activeTopic ? activeTopic.mood : 'idle';

  return (
    <div
      aria-label="Agnes contextual guide"
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2.5 pointer-events-none"
    >
      {/* Contextual Speech Bubble (Appears naturally after 2.2s dwell or mobile tap-to-explain) */}
      <AnimatePresence mode="wait">
        {bubbleVisible && activeTopic && (
          <motion.div
            key={activeTopic.id}
            role="status"
            aria-live="polite"
            onMouseEnter={() => {
              pointerOverBubbleRef.current = true;
              cancelAutoHideTimer();
            }}
            onMouseLeave={() => {
              pointerOverBubbleRef.current = false;
              scheduleAutoHide();
            }}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: prefersReduced ? 0.08 : 0.22, ease: AGNES_EASE }}
            className="pointer-events-auto relative w-[min(90vw,336px)] rounded-2xl border border-[#FED7AA] dark:border-white/[0.14] bg-gradient-to-br from-white/97 via-[#FFFBF7]/96 to-[#FFF7ED]/95 dark:from-[#0D0F18]/98 dark:via-[#0D0F18]/98 dark:to-[#0D0F18]/98 backdrop-blur-xl p-4 shadow-[0_22px_52px_-18px_rgba(234,88,12,0.22),0_10px_24px_-12px_rgba(249,115,22,0.14)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.68)] text-[#171717] dark:text-zinc-100 space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#EA580C] dark:text-red-400">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#F97316] dark:text-red-400" />
                <span>Agnes · {activeTopic.label}</span>
              </div>
              <button
                type="button"
                onClick={handleDismissBubble}
                aria-label="Dismiss Agnes explanation"
                className="p-1 rounded-md text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#FFF7ED] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-xs sm:text-[13px] text-[#525252] dark:text-zinc-200 leading-relaxed">
              {activeTopic.message}
            </p>

            <div className="pt-2 border-t border-[#E7E5E4] dark:border-white/[0.08] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAskFollowUp}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#EA580C] dark:text-red-400 hover:text-[#C2410C] dark:hover:text-red-300 transition-colors cursor-pointer"
              >
                <span>{activeTopic.offerText}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDismissBubble}
                className="text-[11px] text-[#737373] hover:text-[#171717] dark:hover:text-zinc-300 transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Floating Agnes Dock (Clicking opens Ask Agnes; tap-to-explain icon for mobile) */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleExplainCurrentSection}
          aria-label="Have Agnes explain the current section"
          title="Explain this section"
          className="h-11 w-11 rounded-xl border border-[#E7E5E4] dark:border-white/[0.12] bg-white/94 dark:bg-[#0B0D15]/95 hover:border-[#FED7AA] hover:bg-[#FFF7ED] dark:hover:border-white/25 text-[#EA580C] dark:text-zinc-300 hover:text-[#C2410C] dark:hover:text-white flex items-center justify-center shadow-[0_12px_28px_-10px_rgba(234,88,12,0.2)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.45)] backdrop-blur-md transition-colors cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <motion.button
          type="button"
          onClick={() => onOpenAssistant(activeTopic ?? AGNES_CONTEXTUAL_TOPICS[visibleSectionTopicId])}
          animate={
            reacting && !prefersReduced
              ? { y: [0, -5, 0], scale: [1, 1.04, 1] }
              : { y: 0, scale: 1 }
          }
          transition={{ duration: 0.45, ease: AGNES_EASE }}
          aria-label="Ask Agnes — open guided platform assistant"
          className="group flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-2xl border border-[#E7E5E4] dark:border-white/[0.14] hover:border-[#FED7AA] dark:hover:border-red-500/45 bg-gradient-to-r from-white/96 via-[#FFFBF7]/95 to-[#FFF7ED]/95 dark:from-[#0B0D15]/95 dark:via-[#0B0D15]/95 dark:to-[#0B0D15]/95 backdrop-blur-md text-left text-[#171717] dark:text-white shadow-[0_16px_38px_-14px_rgba(234,88,12,0.22),0_6px_18px_-10px_rgba(249,115,22,0.14)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.55)] transition-colors cursor-pointer min-h-[56px]"
        >
          <AgnesMascot state={mascotMood} size="sm" theme={theme} interactive={false} />
          <div className="pr-0.5">
            <div className="font-display text-sm font-bold leading-tight text-[#171717] dark:text-white">
              Ask Agnes
            </div>
            <div className="text-[11px] text-[#9A3412] dark:text-zinc-400 leading-tight mt-0.5 whitespace-nowrap">
              {bubbleVisible && activeTopic ? activeTopic.label : 'Platform Guide'}
            </div>
          </div>
        </motion.button>
      </div>
    </div>
  );
}
