import React, { Suspense, lazy } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Compass, Loader2, Sparkles } from 'lucide-react';
import { AGNES_STATE_META, type AgnesState } from '../agnes';

const Agnes3DStage = lazy(() =>
  import('./Agnes3DStage').then((m) => ({
    default: m.Agnes3DStage,
  })),
);

interface MoodPreviewItem {
  index: string;
  state: AgnesState;
  label: string;
  swatchHex: string;
  accentBorder: string;
  context: string;
}

const AGNES_MOOD_ITEMS: readonly MoodPreviewItem[] = [
  {
    index: '01',
    state: 'greeting',
    label: 'Greeting',
    swatchHex: '#34D399',
    accentBorder: 'rgba(52, 211, 153, 0.42)',
    context: 'Welcomes Builders, Contractors, and Workers with role-appropriate site checklists.',
  },
  {
    index: '02',
    state: 'idle',
    label: 'Idle',
    swatchHex: '#E14942',
    accentBorder: 'rgba(225, 73, 66, 0.46)',
    context: 'Calmly accompanies you across attendance, wage, and verification views.',
  },
  {
    index: '03',
    state: 'thinking',
    label: 'Thinking',
    swatchHex: '#38BDF8',
    accentBorder: 'rgba(56, 189, 248, 0.44)',
    context: 'Auditing authorized shift OTPs, work submissions, and payment timelines.',
  },
  {
    index: '04',
    state: 'listening',
    label: 'Listening',
    swatchHex: '#FBBF24',
    accentBorder: 'rgba(251, 191, 36, 0.42)',
    context: 'Ready for your site query inside the authenticated workspace drawer.',
  },
  {
    index: '05',
    state: 'success',
    label: 'Success',
    swatchHex: '#10B981',
    accentBorder: 'rgba(16, 185, 129, 0.44)',
    context: 'Confirms when attendance locks, handover codes, and ledger receipts align.',
  },
  {
    index: '06',
    state: 'warning',
    label: 'Warning',
    swatchHex: '#F59E0B',
    accentBorder: 'rgba(245, 158, 11, 0.44)',
    context: 'Flags record discrepancies for human review — never issues automated rulings.',
  },
] as const;

interface MeetAgnesSectionProps {
  mood: AgnesState;
  onChangeMood: (next: AgnesState) => void;
  agnesConfigured: boolean;
  onLaunchTour: (topic?: string) => void;
  onSignInForLiveAgnes: () => void;
}

export function MeetAgnesSection({
  mood,
  onChangeMood,
  agnesConfigured,
  onLaunchTour,
  onSignInForLiveAgnes,
}: MeetAgnesSectionProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const activeMoodMeta = AGNES_STATE_META[mood];
  const activeMoodItem =
    AGNES_MOOD_ITEMS.find((item) => item.state === mood) ?? AGNES_MOOD_ITEMS[0];

  return (
    <section
      id="meet-agnes"
      data-agnes-topic="agnes-ai"
      aria-labelledby="meet-agnes-heading"
      className="bb-ma-section relative overflow-hidden border-t border-[#E7E5E4] dark:border-white/[0.08]"
    >
      {/* Strictly section-scoped studio CSS (Orange & White Light default + preserved original Dark Mode under .dark) */}
      <style>{`
        .bb-ma-section {
          background:
            radial-gradient(60% 52% at 18% 16%, rgba(234, 88, 12, 0.09) 0%, transparent 62%),
            radial-gradient(56% 50% at 84% 20%, rgba(249, 115, 22, 0.09) 0%, transparent 62%),
            radial-gradient(52% 44% at 62% 88%, rgba(251, 146, 60, 0.08) 0%, transparent 62%),
            radial-gradient(44% 38% at 14% 84%, rgba(253, 186, 116, 0.10) 0%, transparent 62%),
            linear-gradient(180deg, #FAFAF9 0%, #FFFFFF 52%, #FAFAF9 100%);
        }
        .dark .bb-ma-section {
          background: none;
          background-color: #050508;
        }
        .bb-ma-ambient-stage {
          background:
            radial-gradient(56% 52% at 50% 42%, rgba(234, 88, 12, 0.12) 0%, rgba(249, 115, 22, 0.08) 42%, rgba(255, 255, 255, 0) 74%),
            radial-gradient(46% 42% at 78% 20%, rgba(251, 146, 60, 0.11) 0%, transparent 66%),
            radial-gradient(44% 40% at 22% 76%, rgba(253, 186, 116, 0.12) 0%, transparent 66%),
            linear-gradient(180deg, #FFFBF7 0%, #FFFFFF 52%, #FFF7ED 100%);
        }
        .dark .bb-ma-ambient-stage {
          background:
            radial-gradient(54% 52% at 50% 44%, rgba(225, 73, 66, 0.14) 0%, rgba(125, 211, 252, 0.05) 38%, rgba(5, 5, 8, 0) 72%),
            radial-gradient(42% 38% at 72% 24%, rgba(196, 181, 253, 0.07) 0%, rgba(5, 5, 8, 0) 68%),
            linear-gradient(180deg, #090A10 0%, #050508 100%);
        }
        .bb-ma-chamber-grid {
          background-image:
            linear-gradient(rgba(234, 88, 12, 0.075) 1px, transparent 1px),
            linear-gradient(90deg, rgba(234, 88, 12, 0.075) 1px, transparent 1px);
          background-size: 44px 44px;
          mask-image: radial-gradient(72% 68% at 50% 48%, rgba(0, 0, 0, 0.9) 0%, transparent 82%);
          -webkit-mask-image: radial-gradient(72% 68% at 50% 48%, rgba(0, 0, 0, 0.9) 0%, transparent 82%);
        }
        .dark .bb-ma-chamber-grid {
          background-image:
            linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px);
        }
        .bb-ma-primary-btn {
          background: linear-gradient(135deg, #EA580C 0%, #F97316 58%, #FB923C 100%);
          box-shadow: 0 14px 34px -12px rgba(234, 88, 12, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.28);
          transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 220ms ease, filter 220ms ease;
        }
        .bb-ma-primary-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.04);
          box-shadow: 0 18px 40px -10px rgba(234, 88, 12, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.35);
        }
        .dark .bb-ma-primary-btn {
          background: linear-gradient(135deg, #E14942 0%, #DC2626 58%, #B91C1C 100%);
          box-shadow: 0 14px 34px -14px rgba(220, 38, 38, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.18);
        }
        .dark .bb-ma-primary-btn:hover {
          box-shadow: 0 18px 40px -12px rgba(225, 73, 66, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.24);
        }
        .bb-ma-primary-btn:active {
          transform: translateY(0px);
        }
        .bb-ma-secondary-btn {
          background: rgba(255, 255, 255, 0.94);
          border: 1px solid #E7E5E4;
          box-shadow: 0 10px 24px -14px rgba(234, 88, 12, 0.18);
          transition: border-color 200ms ease, background-color 200ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        .bb-ma-secondary-btn:hover {
          background: #FFF7ED;
          border-color: #FED7AA;
          transform: translateY(-1px);
        }
        .dark .bb-ma-secondary-btn {
          background: rgba(16, 18, 26, 0.92);
          border: 1px solid rgba(255, 255, 255, 0.12);
          box-shadow: none;
        }
        .dark .bb-ma-secondary-btn:hover {
          background: rgba(24, 27, 38, 0.96);
          border-color: rgba(255, 255, 255, 0.24);
        }
        .bb-ma-secondary-btn:active {
          transform: translateY(0px);
        }
        .bb-ma-mood-cell {
          transition: border-color 180ms ease, background-color 180ms ease, color 180ms ease, box-shadow 180ms ease;
        }
        @media (prefers-reduced-motion: reduce) {
          .bb-ma-primary-btn:hover,
          .bb-ma-secondary-btn:hover {
            transform: none;
          }
        }
      `}</style>

      {/* Whisper-quiet atmospheric horizon wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#EA580C]/35 dark:via-white/[0.12] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle,rgba(234,88,12,0.10),transparent_68%)] dark:bg-[radial-gradient(circle,rgba(225,73,66,0.065),transparent_68%)]"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-24 sm:py-32">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 xl:gap-16 items-center">
          {/* LEFT 6 COLS: FUTURISTIC 3D OBSERVATION CHAMBER (VISUAL CENTREPIECE) */}
          <div className="lg:col-span-6">
            <div className="bb-ma-ambient-stage relative rounded-2xl border border-[#E7E5E4] dark:border-white/[0.085] shadow-[0_28px_64px_-30px_rgba(234,88,12,0.2)] dark:shadow-none overflow-hidden">
              {/* Subtle optical drafting grid faded toward edges */}
              <div
                aria-hidden="true"
                className="bb-ma-chamber-grid pointer-events-none absolute inset-0"
              />

              {/* Precision architectural corner calibration brackets */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 left-4 w-3.5 h-3.5 border-t border-l border-[#EA580C]/45 dark:border-white/20"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 right-4 w-3.5 h-3.5 border-t border-r border-[#EA580C]/45 dark:border-white/20"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-14 left-4 w-3.5 h-3.5 border-b border-l border-[#EA580C]/40 dark:border-white/15"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-14 right-4 w-3.5 h-3.5 border-b border-r border-[#EA580C]/40 dark:border-white/15"
              />

              {/* Minimal top chamber telemetry strip (solid/transparent, zero backdrop-filter over WebGL) */}
              <div className="pointer-events-none absolute top-5 inset-x-6 z-10 flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#EA580C] dark:text-zinc-400 font-semibold">
                  AGNES · OBSERVATION CHAMBER
                </span>
                <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#171717] dark:text-zinc-300 font-semibold">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeMoodItem.swatchHex }}
                    aria-hidden="true"
                  />
                  <span>{activeMoodMeta.label}</span>
                </span>
              </div>

              {/* Unobstructed Interactive 3D Agnes Stage */}
              <Suspense
                fallback={
                  <div className="w-full h-[420px] sm:h-[490px] lg:h-[540px] flex flex-col items-center justify-center gap-3 text-[#737373] dark:text-zinc-400">
                    <Loader2 className="w-6 h-6 animate-spin text-[#EA580C] dark:text-red-500" />
                    <span className="font-mono text-xs uppercase tracking-[0.18em]">
                      Initializing Agnes Chamber...
                    </span>
                  </div>
                }
              >
                <Agnes3DStage mood={mood} onClickAgnes={() => onLaunchTour('agnes-live')} />
              </Suspense>

              {/* Grounded Telemetry Footer (Solid surface — never occludes 3D model, zero backdrop-filter) */}
              <div className="relative z-10 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[#FAFAF9] dark:bg-[#08090F] px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: activeMoodItem.swatchHex }}
                    aria-hidden="true"
                  />
                  <div className="flex items-center gap-2 text-xs font-mono truncate">
                    <span className="text-[#737373] dark:text-zinc-500 uppercase tracking-wider">
                      State
                    </span>
                    <span className="text-[#171717] dark:text-white font-semibold">
                      {activeMoodMeta.label}
                    </span>
                    <span className="hidden sm:inline text-[#D6D3D1] dark:text-zinc-700">·</span>
                    <span className="hidden sm:inline text-[#737373] dark:text-zinc-400">
                      Move cursor to guide gaze
                    </span>
                  </div>
                </div>

                <span
                  className={`font-mono text-[10px] uppercase tracking-[0.14em] px-2.5 py-1 rounded border font-semibold shrink-0 ${
                    agnesConfigured
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/[0.08] dark:border-emerald-500/30 dark:text-emerald-300'
                      : 'bg-[#FFF7ED] border-[#FED7AA] text-[#9A3412] dark:bg-white/[0.03] dark:border-white/[0.12] dark:text-zinc-300'
                  }`}
                >
                  {agnesConfigured ? 'Live AI Configured' : 'Guide Mode'}
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT 6 COLS: EDITORIAL CONTENT, PRECISION EXPRESSION MATRIX & ACTIONS */}
          <div className="lg:col-span-6 space-y-8 lg:pl-2">
            {/* Editorial Identifier + Headline + Supporting Description */}
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <span
                  className="w-8 h-px bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#FB923C] dark:bg-none dark:bg-[#E14942]"
                  aria-hidden="true"
                />
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#EA580C] dark:text-[#E8706A] font-semibold">
                  06 · Meet Agnes
                </span>
                <span className="text-[#D6D3D1] dark:text-zinc-700 font-mono text-[11px]" aria-hidden="true">
                  /
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#737373] dark:text-zinc-500">
                  3D Worksite Guide
                </span>
              </div>

              <h2
                id="meet-agnes-heading"
                className="font-display text-[clamp(2.15rem,3.6vw,3.35rem)] font-extrabold tracking-[-0.035em] leading-[1.04] text-[#171717] dark:text-white"
              >
                Contextual intelligence,{' '}
                <span className="text-[#525252] dark:text-zinc-300">strictly neutral</span> and{' '}
                <span className="bb-crimson-text-gradient dark:bg-none dark:text-[#E8665F] dark:[-webkit-text-fill-color:currentColor]">
                  human-governed.
                </span>
              </h2>

              <p className="text-[15px] sm:text-base text-[#737373] dark:text-zinc-400 leading-[1.72] max-w-[54ch]">
                Agnes guides Builders, Contractors, Workers, and Labourers through attendance
                verification, cash handover rules, and dispute reviews. She inspects only the
                records your role is authorized to view and never overrides human decisions.
              </p>
            </div>

            {/* Precision 6-State Expression Selector Matrix */}
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-zinc-500 font-semibold">
                  Interactive Expression States
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#737373] dark:text-zinc-400 font-semibold">
                  {activeMoodItem.index} / 06 · {activeMoodItem.label}
                </span>
              </div>

              <div
                role="group"
                aria-label="Test Agnes 3D Expression States"
                className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
              >
                {AGNES_MOOD_ITEMS.map((item) => {
                  const active = mood === item.state;
                  return (
                    <button
                      key={item.state}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeMood(item.state)}
                      style={active ? { borderColor: item.accentBorder } : undefined}
                      className={`bb-ma-mood-cell relative overflow-hidden rounded-xl px-3.5 py-3 text-left border cursor-pointer focus-visible:outline-2 focus-visible:outline-[#EA580C] dark:focus-visible:outline-red-500 ${
                        active
                          ? 'bg-gradient-to-br from-white via-[#FFF7ED] to-[#FFEDD5]/60 text-[#171717] shadow-[0_10px_24px_-14px_rgba(234,88,12,0.35)] dark:bg-none dark:bg-[#12141E] dark:text-white dark:shadow-none'
                          : 'bg-white/90 border-[#E7E5E4] text-[#737373] hover:text-[#171717] hover:border-[#FED7AA] hover:bg-[#FFF7ED]/50 dark:bg-[#0A0B11] dark:border-white/[0.08] dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:border-white/[0.18] dark:hover:bg-[#0E1019]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bb-ma-active-state-rail"
                          transition={{
                            duration: prefersReduced ? 0 : 0.28,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="absolute inset-x-0 top-0 h-[2.5px]"
                          style={{ backgroundColor: item.swatchHex }}
                          aria-hidden="true"
                        />
                      )}

                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-[10px] tracking-[0.14em] text-[#737373] dark:text-zinc-500">
                          {item.index}
                        </span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0 transition-opacity"
                          style={{
                            backgroundColor: item.swatchHex,
                            opacity: active ? 1 : 0.45,
                          }}
                          aria-hidden="true"
                        />
                      </div>

                      <div className="text-[13px] font-semibold tracking-tight leading-none">
                        {item.label}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Editorial Contextual Explanation Readout */}
              <div
                className="relative pl-4 py-1 border-l-2 transition-colors duration-300 min-h-[54px] flex items-center"
                style={{ borderLeftColor: activeMoodItem.swatchHex }}
              >
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeMoodItem.state}
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={{ duration: prefersReduced ? 0.05 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-0.5"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#EA580C] dark:text-zinc-500 font-semibold">
                      Behavior · {activeMoodItem.label}
                    </div>
                    <p className="text-sm text-[#525252] dark:text-zinc-300 leading-relaxed">
                      {activeMoodItem.context}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Primary & Secondary Action Controls */}
            <div className="pt-4 border-t border-[#E7E5E4] dark:border-white/[0.08] flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              <button
                type="button"
                onClick={() => onLaunchTour('intro')}
                className="bb-ma-primary-btn group min-h-[52px] px-6 py-3.5 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>Launch 6-Stop Agnes Tour</span>
                <ArrowUpRight className="w-4 h-4 shrink-0 opacity-85 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>

              <button
                type="button"
                onClick={onSignInForLiveAgnes}
                className="bb-ma-secondary-btn min-h-[52px] px-5 py-3.5 rounded-xl text-[#171717] dark:text-zinc-100 text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-[#EA580C] dark:text-[#E8665F] shrink-0" />
                <span>Sign In for Live Gemini Agnes</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default MeetAgnesSection;
