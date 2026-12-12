import React, { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Hammer,
  HardHat,
  KeyRound,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { BB_EASE } from '../ui/MotionPrimitives';
import type { EcosystemRoleId } from './Ecosystem3DSculpture';
import { useTheme } from '../../hooks/useTheme';

interface RoleFlowStep {
  actor: string;
  action: string;
  result: string;
}

interface RoleConfig {
  id: EcosystemRoleId;
  title: string;
  subtitle: string;
  portalThemeLabel: string;
  supportsDaylightToggle?: boolean;
  summary: string;
  capabilities: string[];
  interactionFlow: RoleFlowStep[];
  ctaLabel: string;
  targetSimId: string;
  simButtonLabel: string;
}

const ROLE_CONFIGS: Record<EcosystemRoleId, RoleConfig> = {
  worker: {
    id: 'worker',
    title: 'Worker',
    subtitle: 'Skilled Trades — Masons, Electricians, Bar Benders & Carpenters',
    portalThemeLabel: 'Daylight Mobile-First Portal',
    supportsDaylightToggle: true,
    summary:
      'Designed for bright sunlit construction floors with large tap targets and bottom navigation. Workers lock verified daily shifts via 6-digit SMS OTP, generate in-person cash handover codes, and audit every rupee earned.',
    capabilities: [
      'Confirm daily shifts with shift-bound 6-digit SMS Attendance OTPs that lock against retroactive edits',
      'Generate 6-digit cash handover codes in person — sharing the code never auto-confirms payout',
      'Complete masked KYC (only last 4 digits stored — raw Aadhaar numbers are blocked at database level)',
      'Inspect finalized digital or cash receipts and open timestamped disputes directly to Contractor & Builder',
    ],
    interactionFlow: [
      { actor: 'Contractor', action: 'Issues shift Attendance OTP', result: 'Worker confirms & locks shift' },
      { actor: 'Worker', action: 'Generates 6-digit cash code', result: 'Shared in person during cash handover' },
      { actor: 'Builder / Contractor', action: 'Verifies code & confirms payout', result: '2-hour window begins before ledger lock' },
    ],
    ctaLabel: 'Sign in as Worker',
    targetSimId: 'cash-experience',
    simButtonLabel: 'Try 6-Digit Cash Code Flow',
  },
  labourer: {
    id: 'labourer',
    title: 'Labourer',
    subtitle: 'Daily-Wage Site Helpers & Unskilled Crew Members',
    portalThemeLabel: 'Simplified Daylight Worker View',
    supportsDaylightToggle: true,
    summary:
      'Brings daily-wage helpers out of informal paper muster rolls into clear, plain-language digital accountability — protecting shift attendance, daily wage baselines, and cash handover proof.',
    capabilities: [
      'Zero hidden deductions: daily wage rate is anchored to the Builder project assignment before shift start',
      'Single-tap view of today’s verified attendance status, total accrued shifts, and pending cash handovers',
      'In-person 6-digit cash code protection ensures no payer can claim cash was paid without worker presence',
      'Direct escalation path to site Builder and neutral Agnes record checks whenever records conflict',
    ],
    interactionFlow: [
      { actor: 'Builder', action: 'Sets daily wage baseline on site', result: 'Rate visible before work begins' },
      { actor: 'Labourer', action: 'Verifies daily shift check-in', result: 'Attendance locked in shared ledger' },
      { actor: 'Labourer', action: 'Reviews receipt or raises dispute', result: 'Transparent history for all parties' },
    ],
    ctaLabel: 'Sign in to Worker Portal',
    targetSimId: 'capabilities',
    simButtonLabel: 'Run Attendance Journey',
  },
  builder: {
    id: 'builder',
    title: 'Builder',
    subtitle: 'Site Owners, Developers & Project Directors',
    portalThemeLabel: 'Operations Console',
    summary:
      'Complete command over multi-site construction workforces. Builders register sites, authorize contractors, audit verified attendance, initiate cash or digital wage settlements, and mediate escalated disputes.',
    capabilities: [
      'Create sites with location, project budgets, and standardized daily wage baselines',
      'Assign and audit authorized contractors across active projects with owner-scoped Firestore rules',
      'Initiate and explicitly confirm cash payments with a mandatory 2-hour reversal window before final lock',
      'Run Agnes discrepancy scans over authorized site records while retaining 100% human approval control',
    ],
    interactionFlow: [
      { actor: 'Builder', action: 'Registers site & daily wage benchmark', result: 'Server-timestamped project record' },
      { actor: 'Contractor', action: 'Runs crew attendance & work logs', result: 'Builder sees verified shift roster' },
      { actor: 'Builder', action: 'Initiates cash or digital payout', result: 'Immutable audit trail & 2h window' },
    ],
    ctaLabel: 'Sign in as Builder',
    targetSimId: 'live-simulation',
    simButtonLabel: 'Inspect Operations Sandbox',
  },
  contractor: {
    id: 'contractor',
    title: 'Contractor',
    subtitle: 'Labour Contractors & Site Supervisors',
    portalThemeLabel: 'Crew Command Console',
    summary:
      'Streamlines daily crew management without risking compliance disputes. Contractors onboard workers, run shift-bound Attendance OTPs, submit work progress, and settle verified wages cleanly.',
    capabilities: [
      'Accept Builder site assignments and manage trade worker rosters per active project',
      'Trigger single-use, rate-limited 6-digit SMS Attendance OTPs tied to worker, site, and shift date',
      'Disburse wages via server-verified Razorpay orders OR payer-controlled 6-digit cash handover workflow',
      'Track pending confirmations, active 2-hour reversal windows, and worker disputes in one alert drawer',
    ],
    interactionFlow: [
      { actor: 'Builder', action: 'Assigns project scope to Contractor', result: 'Contractor unlocks crew roster' },
      { actor: 'Contractor', action: 'Verifies attendance & enters worker code', result: 'Handover verified (not yet confirmed)' },
      { actor: 'Contractor', action: 'Confirms cash payout explicitly', result: '2-hour window protects against errors' },
    ],
    ctaLabel: 'Sign in as Contractor',
    targetSimId: 'cash-experience',
    simButtonLabel: 'Test Payer Cash Control',
  },
};

const ROLE_TABS: { id: EcosystemRoleId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'worker', label: 'Worker', icon: HardHat },
  { id: 'labourer', label: 'Labourer', icon: Hammer },
  { id: 'builder', label: 'Builder', icon: Building2 },
  { id: 'contractor', label: 'Contractor', icon: Users },
];

/**
 * Custom architectural geometric SVG illustration unique to each role — zero stock photography.
 */
function RoleGeometricVisual({
  role,
  daylightPreview,
}: {
  role: EcosystemRoleId;
  daylightPreview: boolean;
}) {
  const { isDark } = useTheme();
  const isLight = (daylightPreview && (role === 'worker' || role === 'labourer')) || !isDark;

  return (
    <div
      className={`relative h-full min-h-[280px] rounded-xl border overflow-hidden p-5 flex flex-col justify-between transition-colors ${
        isLight
          ? 'bg-gradient-to-br from-[#FFF7ED] via-[#FFFFFF] to-[#FAFAF9] border-[#FED7AA] text-[#171717]'
          : 'bg-[#08090F] border-white/[0.08] text-zinc-100'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
        <span className={isLight ? 'text-[#EA580C] font-semibold' : 'text-red-400'}>
          ARCHITECTURE · {role.toUpperCase()}
        </span>
        <span className={isLight ? 'text-[#9A3412] font-medium' : 'text-zinc-500'}>
          {isLight ? 'DAYLIGHT CONTRAST' : 'COMMAND CONSOLE'}
        </span>
      </div>

      {/* Original Procedural Blueprint SVG */}
      <svg
        viewBox="0 0 360 210"
        className="w-full h-auto my-2"
        role="img"
        aria-label={`${role} interactive geometric workflow schematic`}
      >
        <defs>
          <pattern id={`dotGrid-${role}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <circle
              cx="2"
              cy="2"
              r="1"
              fill={isLight ? 'rgba(24,24,27,0.14)' : 'rgba(255,255,255,0.12)'}
            />
          </pattern>
        </defs>
        <rect x="0" y="0" width="360" height="210" rx="10" fill={`url(#dotGrid-${role})`} />

        {role === 'worker' && (
          <g>
            {/* Mobile-first daylight phone chassis + 6-digit handover matrix */}
            <rect
              x="34"
              y="22"
              width="126"
              height="166"
              rx="16"
              fill={isLight ? '#ffffff' : '#12131c'}
              stroke={isLight ? '#18181b' : '#ef4444'}
              strokeWidth="1.6"
            />
            <rect x="48" y="40" width="98" height="24" rx="5" fill={isLight ? '#fef2f2' : 'rgba(239,68,68,0.16)'} />
            <text x="97" y="56" textAnchor="middle" fontSize="11" fontFamily="monospace" fontWeight="700" fill={isLight ? '#b91c1c' : '#fca5a5'}>
              CODE: 048 219
            </text>
            <rect x="48" y="76" width="98" height="40" rx="6" fill={isLight ? '#ecfdf5' : 'rgba(16,185,129,0.14)'} stroke={isLight ? '#059669' : '#10b981'} strokeWidth="1" />
            <text x="97" y="94" textAnchor="middle" fontSize="9" fontFamily="monospace" fill={isLight ? '#047857' : '#34d399'}>
              SHIFT LOCKED
            </text>
            <text x="97" y="108" textAnchor="middle" fontSize="11" fontFamily="monospace" fontWeight="700" fill={isLight ? '#065f46' : '#ffffff'}>
              INR 850 / DAY
            </text>
            <rect x="48" y="130" width="98" height="16" rx="4" fill={isLight ? '#e4e4e7' : '#27272a'} />
            <rect x="48" y="154" width="66" height="16" rx="4" fill="#dc2626" />

            {/* Right connection schematic */}
            <path d="M160 88 C205 88, 205 56, 240 56" fill="none" stroke="#ef4444" strokeWidth="1.8" strokeDasharray="4 4" />
            <path d="M160 118 C205 118, 205 152, 240 152" fill="none" stroke="#10b981" strokeWidth="1.8" />
            <rect x="240" y="34" width="94" height="44" rx="8" fill={isLight ? '#ffffff' : '#141520'} stroke={isLight ? '#d4d4d8' : 'rgba(255,255,255,0.18)'} />
            <text x="287" y="53" textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#ef4444">IN-PERSON</text>
            <text x="287" y="67" textAnchor="middle" fontSize="10" fontWeight="600" fill={isLight ? '#18181b' : '#ffffff'}>HANDOVER</text>

            <rect x="240" y="130" width="94" height="44" rx="8" fill={isLight ? '#ffffff' : '#141520'} stroke={isLight ? '#d4d4d8' : 'rgba(255,255,255,0.18)'} />
            <text x="287" y="149" textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#10b981">MASKED KYC</text>
            <text x="287" y="163" textAnchor="middle" fontSize="10" fontWeight="600" fill={isLight ? '#18181b' : '#ffffff'}>XXXX-4821</text>
          </g>
        )}

        {role === 'labourer' && (
          <g>
            {/* 7-day shift muster matrix + wage shield */}
            {[0, 1, 2, 3, 4, 5].map((day) => (
              <g key={day} transform={`translate(${26 + day * 52}, 38)`}>
                <rect
                  width="42"
                  height="58"
                  rx="8"
                  fill={
                    day < 5
                      ? isLight
                        ? '#ecfdf5'
                        : 'rgba(16,185,129,0.15)'
                      : isLight
                        ? '#fef2f2'
                        : 'rgba(239,68,68,0.16)'
                  }
                  stroke={day < 5 ? '#10b981' : '#ef4444'}
                  strokeWidth="1.2"
                />
                <text
                  x="21"
                  y="22"
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="monospace"
                  fill={isLight ? '#52525b' : '#a1a1aa'}
                >
                  D0{day + 1}
                </text>
                <text
                  x="21"
                  y="42"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill={day < 5 ? (isLight ? '#047857' : '#34d399') : '#ef4444'}
                >
                  {day < 5 ? 'LOCK' : 'LIVE'}
                </text>
              </g>
            ))}
            <rect
              x="26"
              y="118"
              width="304"
              height="64"
              rx="10"
              fill={isLight ? '#ffffff' : '#12131d'}
              stroke={isLight ? '#d4d4d8' : 'rgba(255,255,255,0.16)'}
            />
            <text x="44" y="143" fontSize="10" fontFamily="monospace" fill="#38bdf8">
              PROTECTED DAILY RATE · ZERO RETROACTIVE EDITS
            </text>
            <text x="44" y="166" fontSize="13" fontWeight="700" fontFamily="monospace" fill={isLight ? '#18181b' : '#ffffff'}>
              5 VERIFIED SHIFTS · 100% AUDITABLE RECEIPTS
            </text>
          </g>
        )}

        {role === 'builder' && (
          <g>
            {/* Multi-site command topology */}
            <rect x="28" y="28" width="118" height="154" rx="10" fill={isLight ? '#ffffff' : '#13141f'} stroke="#ef4444" strokeWidth="1.5" />
            <text x="42" y="52" fontSize="9" fontFamily="monospace" fill="#dc2626">SITE REGISTRY</text>
            <text x="42" y="72" fontSize="13" fontWeight="700" fill={isLight ? '#18181b' : '#ffffff'}>CR-HTB-26</text>
            <rect x="42" y="88" width="90" height="22" rx="4" fill={isLight ? '#fef2f2' : 'rgba(239,68,68,0.18)'} />
            <text x="49" y="103" fontSize="9" fontFamily="monospace" fill={isLight ? '#b91c1c' : '#fca5a5'}>WAGE BASELINE</text>
            <rect x="42" y="118" width="90" height="22" rx="4" fill={isLight ? '#ecfdf5' : 'rgba(16,185,129,0.16)'} />
            <text x="49" y="133" fontSize="9" fontFamily="monospace" fill={isLight ? '#047857' : '#34d399'}>2H CASH WINDOW</text>
            <rect x="42" y="148" width="90" height="20" rx="4" fill={isLight ? '#f4f4f5' : 'rgba(255,255,255,0.06)'} />
            <text x="49" y="161" fontSize="9" fontFamily="monospace" fill={isLight ? '#3f3f46' : '#d4d4d8'}>DISPUTE MEDIATION</text>

            {/* Connecting beams */}
            <line x1="146" y1="62" x2="210" y2="52" stroke="#ef4444" strokeWidth="1.5" />
            <line x1="146" y1="105" x2="210" y2="105" stroke="#f97316" strokeWidth="1.5" />
            <line x1="146" y1="148" x2="210" y2="158" stroke="#10b981" strokeWidth="1.5" />

            {[
              { y: 32, label: 'CONTRACTOR CREWS', val: 'SCOPED ACCESS', color: '#ea580c' },
              { y: 85, label: 'ATTENDANCE LEDGER', val: 'LOCKED SHIFTS', color: '#0284c7' },
              { y: 138, label: 'PAYOUT AUDIT', val: 'APPEND-ONLY', color: '#059669' },
            ].map((box) => (
              <g key={box.label}>
                <rect x="210" y={box.y} width="122" height="40" rx="8" fill={isLight ? '#ffffff' : '#13141f'} stroke={isLight ? '#d4d4d8' : 'rgba(255,255,255,0.14)'} />
                <text x="222" y={box.y + 17} fontSize="8.5" fontFamily="monospace" fill={box.color}>
                  {box.label}
                </text>
                <text x="222" y={box.y + 31} fontSize="10" fontWeight="700" fill={isLight ? '#18181b' : '#ffffff'}>
                  {box.val}
                </text>
              </g>
            ))}
          </g>
        )}

        {role === 'contractor' && (
          <g>
            {/* Three-stage field execution pipeline */}
            {[
              { x: 22, step: '01', title: 'CREW OTP', desc: 'Shift Lock', accent: '#f97316' },
              { x: 132, step: '02', title: 'CODE CHECK', desc: 'Handover', accent: '#ef4444' },
              { x: 242, step: '03', title: 'CONFIRM', desc: '2h Window', accent: '#10b981' },
            ].map((stage, i) => (
              <g key={stage.step}>
                <rect
                  x={stage.x}
                  y="36"
                  width="96"
                  height="96"
                  rx="10"
                  fill={isLight ? '#ffffff' : '#13141f'}
                  stroke={stage.accent}
                  strokeWidth="1.4"
                />
                <text x={stage.x + 12} y="58" fontSize="10" fontFamily="monospace" fill={stage.accent}>
                  {stage.step}
                </text>
                <text x={stage.x + 12} y="84" fontSize="11" fontWeight="700" fill={isLight ? '#18181b' : '#ffffff'}>
                  {stage.title}
                </text>
                <text x={stage.x + 12} y="106" fontSize="10" fontFamily="monospace" fill={isLight ? '#52525b' : '#a1a1aa'}>
                  {stage.desc}
                </text>
                {i < 2 && (
                  <line
                    x1={stage.x + 96}
                    y1="84"
                    x2={stage.x + 110}
                    y2="84"
                    stroke="#71717a"
                    strokeWidth="2"
                  />
                )}
              </g>
            ))}
            <rect x="22" y="148" width="316" height="38" rx="8" fill={isLight ? '#fef2f2' : 'rgba(239,68,68,0.12)'} stroke="rgba(239,68,68,0.35)" />
            <text x="180" y="171" textAnchor="middle" fontSize="10" fontFamily="monospace" fill={isLight ? '#b91c1c' : '#fca5a5'}>
              RAZORPAY DIGITAL + PAYER-CONTROLLED CASH DISBURSEMENT
            </text>
          </g>
        )}
      </svg>

      {/* Bottom quick status row */}
      <div
        className={`pt-3 border-t flex items-center justify-between gap-2 text-xs ${
          isLight ? 'border-zinc-200 text-zinc-700' : 'border-white/[0.08] text-zinc-400'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-red-500" />
          <span>Role-scoped permissions enforced</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Wallet className="w-3.5 h-3.5 text-emerald-500" />
          <span>Dual ledger ready</span>
        </span>
      </div>
    </div>
  );
}

interface RoleExplorerSectionProps {
  activeRole: EcosystemRoleId;
  onChangeRole: (role: EcosystemRoleId) => void;
  onSignIn: () => void;
  onJumpToSection: (sectionId: string) => void;
}

export function RoleExplorerSection({
  activeRole,
  onChangeRole,
  onSignIn,
  onJumpToSection,
}: RoleExplorerSectionProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [daylightPreview, setDaylightPreview] = useState(true);
  const config = ROLE_CONFIGS[activeRole];

  return (
    <section
      id="roles"
      data-agnes-topic="roles-explorer"
      aria-labelledby="roles-heading"
      className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(50%_44%_at_86%_16%,rgba(234,88,12,0.10),transparent_65%),radial-gradient(46%_42%_at_12%_80%,rgba(249,115,22,0.09),transparent_65%),linear-gradient(180deg,#FAFAF9_0%,#FFF7ED_100%)] dark:bg-none dark:bg-[#07080D] transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        {/* Header + Interactive Role Selector */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-red-400 font-semibold">
                03 · EXPLORE THE ROLES · INTERACTIVE SIMULATION A
              </span>
            </div>
            <h2
              id="roles-heading"
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-[#171717] dark:text-white"
            >
              Every participant has a purpose-built workspace.
            </h2>
            <p className="text-sm sm:text-base text-[#737373] dark:text-zinc-400 leading-relaxed">
              Switch between Worker, Labourer, Builder, and Contractor to inspect exact permissions,
              interface ergonomics, and how every action flows across the platform.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Select platform role to explore"
            className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-white/95 dark:bg-[#0D0E16] border border-[#E7E5E4] dark:border-white/10 self-start shadow-[0_12px_30px_-16px_rgba(234,88,12,0.18)] dark:shadow-none"
          >
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeRole === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onChangeRole(tab.id)}
                  className={`px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#FB923C] dark:from-red-600 dark:via-red-600 dark:to-red-600 text-white shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] dark:shadow-[0_6px_18px_rgba(220,38,38,0.3)]'
                      : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#FFF7ED] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Interactive Role Showcase Card */}
        <motion.div
          key={activeRole}
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: BB_EASE }}
          className="rounded-2xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white/95 dark:bg-[#0B0C13] backdrop-blur-xl p-5 sm:p-8 space-y-8 shadow-[0_24px_60px_-26px_rgba(234,88,12,0.16),0_10px_24px_-16px_rgba(249,115,22,0.10)] dark:shadow-none"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
            {/* Left: Original Animated Architectural Schematic */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <RoleGeometricVisual role={activeRole} daylightPreview={daylightPreview} />
              {config.supportsDaylightToggle && (
                <button
                  type="button"
                  onClick={() => setDaylightPreview((v) => !v)}
                  className="px-3.5 py-2 rounded-xl border border-[#FED7AA] dark:border-white/10 bg-gradient-to-r from-[#FFF7ED] via-white to-[#FFF7ED] dark:from-[#0F1019] dark:via-[#0F1019] dark:to-[#0F1019] hover:border-[#F97316] dark:hover:border-white/20 text-xs font-medium text-[#171717] dark:text-zinc-300 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Sun className="w-3.5 h-3.5 text-[#EA580C] dark:text-amber-400" />
                    <span>Preview Daylight Sunlit Portal Mode</span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {daylightPreview ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
            </div>

            {/* Right: Capabilities + Actions */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] font-semibold text-[#EA580C] dark:text-red-400">
                    {config.portalThemeLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Zero cross-role data leakage</span>
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#171717] dark:text-white">
                    {config.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#9A3412] dark:text-zinc-400 mt-0.5">{config.subtitle}</p>
                </div>

                <p className="text-sm sm:text-base text-[#737373] dark:text-zinc-300 leading-relaxed">
                  {config.summary}
                </p>

                <ul className="space-y-2.5 pt-2">
                  {config.capabilities.map((cap) => (
                    <li
                      key={cap}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-[#171717] dark:text-zinc-200 leading-relaxed"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#EA580C] dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E7E5E4] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="px-4 py-2.5 rounded-xl bb-vibrant-cta text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>{config.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToSection(config.targetSimId)}
                  className="px-4 py-2.5 rounded-xl bg-[#FFF7ED] dark:bg-white/[0.04] hover:bg-[#FFEDD5] dark:hover:bg-white/[0.08] border border-[#FED7AA] dark:border-white/15 text-[#9A3412] dark:text-zinc-100 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  {config.simButtonLabel}
                </button>
              </div>
            </div>
          </div>

          {/* Cross-Role Interaction Flow Strip */}
          <div className="pt-6 border-t border-[#E7E5E4] dark:border-white/[0.08] space-y-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9A3412] dark:text-zinc-400 font-semibold">
              How {config.title} Interacts Across the Platform
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {config.interactionFlow.map((step, idx) => (
                <div
                  key={`${step.actor}-${idx}`}
                  className="rounded-xl border border-[#FED7AA]/80 dark:border-white/[0.08] bg-gradient-to-br from-[#FFF7ED]/75 via-white to-[#FAFAF9] dark:from-[#08090F] dark:via-[#08090F] dark:to-[#08090F] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="font-semibold text-[#EA580C] dark:text-red-400">STEP 0{idx + 1}</span>
                    <span className="text-[#9A3412] dark:text-zinc-500">{step.actor}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#171717] dark:text-white">{step.action}</div>
                  <div className="text-xs text-[#737373] dark:text-zinc-400">{step.result}</div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
