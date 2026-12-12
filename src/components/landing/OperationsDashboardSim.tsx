import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
  ScanSearch,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

interface SampleSite {
  id: string;
  code: string;
  name: string;
  city: string;
  activeWorkers: number;
  verifiedShiftsPct: number;
  pendingConfirmations: number;
  dailyDisbursedInr: number;
  weeklySeries: number[];
}

const SAMPLE_SITES: SampleSite[] = [
  {
    id: 'cr-htb-26',
    code: 'CR-HTB-26',
    name: 'North Tower Commercial',
    city: 'Noida Sector 62',
    activeWorkers: 42,
    verifiedShiftsPct: 96,
    pendingConfirmations: 3,
    dailyDisbursedInr: 34200,
    weeklySeries: [78, 84, 91, 88, 95, 96],
  },
  {
    id: 'cr-mtr-19',
    code: 'CR-MTR-19',
    name: 'Metro Viaduct Pier 19',
    city: 'Gurugram Corridor',
    activeWorkers: 58,
    verifiedShiftsPct: 93,
    pendingConfirmations: 5,
    dailyDisbursedInr: 46950,
    weeklySeries: [72, 80, 86, 89, 91, 93],
  },
  {
    id: 'cr-ind-04',
    code: 'CR-IND-04',
    name: 'West Logistics Park',
    city: 'Bhiwadi Zone',
    activeWorkers: 31,
    verifiedShiftsPct: 98,
    pendingConfirmations: 1,
    dailyDisbursedInr: 23800,
    weeklySeries: [85, 89, 92, 94, 97, 98],
  },
];

interface SampleQueueItem {
  id: string;
  siteId: string;
  worker: string;
  role: string;
  amountInr: number;
  status: '2H WINDOW ACTIVE' | 'AWAITING PAYER CONFIRM' | 'ATTENDANCE LOCKED' | 'DISCREPANCY FLAG';
  detail: string;
  isAnomaly?: boolean;
}

const SAMPLE_QUEUE: SampleQueueItem[] = [
  {
    id: 'q1',
    siteId: 'cr-htb-26',
    worker: 'Ramesh Verma',
    role: 'Senior Mason',
    amountInr: 850,
    status: '2H WINDOW ACTIVE',
    detail: 'Builder confirmed cash handover · 01:42:18 left before permanent lock.',
  },
  {
    id: 'q2',
    siteId: 'cr-htb-26',
    worker: 'Salim Ansari',
    role: 'Bar Bender',
    amountInr: 780,
    status: 'AWAITING PAYER CONFIRM',
    detail: '6-digit handover code verified — Contractor has not yet clicked Confirm.',
  },
  {
    id: 'q3',
    siteId: 'cr-mtr-19',
    worker: 'Vikram Chauhan',
    role: 'Shuttering Carpenter',
    amountInr: 920,
    status: 'DISCREPANCY FLAG',
    detail: 'Agnes neutral scan: shift logged as Half Day (INR 460) vs cash draft INR 920 — human review required.',
    isAnomaly: true,
  },
  {
    id: 'q4',
    siteId: 'cr-mtr-19',
    worker: 'Deepak Kumar',
    role: 'Site Helper',
    amountInr: 620,
    status: '2H WINDOW ACTIVE',
    detail: 'Contractor confirmed cash handover · 00:54:09 left before permanent lock.',
  },
  {
    id: 'q5',
    siteId: 'cr-ind-04',
    worker: 'Sunita Devi',
    role: 'Mason Helper',
    amountInr: 650,
    status: 'ATTENDANCE LOCKED',
    detail: 'Shift-bound 6-digit SMS Attendance OTP verified & locked against edits.',
  },
];

const SECURITY_INVARIANTS = [
  {
    title: 'Role & Privilege Isolation',
    body: 'Clients cannot self-assign admin privileges or mutate their accountType after registration.',
  },
  {
    title: 'Private Contact Vault',
    body: 'Email, phone, and payout references stay under /users/{uid}/private, readable only by owner or admin.',
  },
  {
    title: 'Zero Raw Aadhaar or OTPs',
    body: 'Identity verification enforces masked last-4 digits only and rejects raw government IDs or plaintext OTPs.',
  },
  {
    title: 'Locked Verified Attendance',
    body: 'Once a shift is verified via 6-digit Attendance OTP and locked, shift type and daily wage cannot be altered.',
  },
  {
    title: 'Payer-Controlled 2h Cash Ledger',
    body: 'Worker handover codes verify presence only; explicit payer confirmation starts a 2-hour window before permanent lock.',
  },
  {
    title: 'Append-Only Agnes Audit Trail',
    body: 'All Agnes moderation scans log to /agnesAuditLogs without edit or delete access — humans retain every decision.',
  },
];

export function OperationsDashboardSim() {
  const { isDark } = useTheme();
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [anomalyScanOn, setAnomalyScanOn] = useState<boolean>(false);
  const [selectedQueueId, setSelectedQueueId] = useState<string>(SAMPLE_QUEUE[0].id);

  const visibleSites = useMemo(
    () => (siteFilter === 'all' ? SAMPLE_SITES : SAMPLE_SITES.filter((s) => s.id === siteFilter)),
    [siteFilter],
  );

  const visibleQueue = useMemo(() => {
    const bySite =
      siteFilter === 'all'
        ? SAMPLE_QUEUE
        : SAMPLE_QUEUE.filter((item) => item.siteId === siteFilter);
    if (anomalyScanOn) {
      return [...bySite].sort((a, b) => Number(Boolean(b.isAnomaly)) - Number(Boolean(a.isAnomaly)));
    }
    return bySite;
  }, [siteFilter, anomalyScanOn]);

  const activeQueueItem =
    visibleQueue.find((q) => q.id === selectedQueueId) ?? visibleQueue[0] ?? SAMPLE_QUEUE[0];

  const aggregate = useMemo(() => {
    const workers = visibleSites.reduce((s, site) => s + site.activeWorkers, 0);
    const pending = visibleSites.reduce((s, site) => s + site.pendingConfirmations, 0);
    const disbursed = visibleSites.reduce((s, site) => s + site.dailyDisbursedInr, 0);
    const avgAttendance = Math.round(
      visibleSites.reduce((s, site) => s + site.verifiedShiftsPct, 0) / Math.max(1, visibleSites.length),
    );
    const series = [0, 1, 2, 3, 4, 5].map((dayIdx) =>
      Math.round(
        visibleSites.reduce((s, site) => s + (site.weeklySeries[dayIdx] ?? 0), 0) /
          Math.max(1, visibleSites.length),
      ),
    );
    return { workers, pending, disbursed, avgAttendance, series };
  }, [visibleSites]);

  return (
    <>
      {/* SECTION 07 — LIVE PLATFORM SIMULATION (SIMULATION D) */}
      <section
        id="live-simulation"
        data-agnes-topic="operations-sim"
        aria-labelledby="live-sim-heading"
        className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(60%_50%_at_16%_14%,rgba(234,88,12,0.09),transparent_62%),radial-gradient(56%_48%_at_86%_22%,rgba(249,115,22,0.09),transparent_62%),radial-gradient(48%_44%_at_50%_94%,rgba(251,146,60,0.08),transparent_60%),linear-gradient(180deg,#FAFAF9_0%,#FFFFFF_52%,#FFF7ED_100%)] dark:bg-none dark:bg-[#06060A]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-red-400 font-semibold">
                07 · LIVE PLATFORM SIMULATION · INTERACTIVE SIMULATION D
              </span>
              <h2
                id="live-sim-heading"
                className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-[#171717] dark:text-white"
              >
                Command multi-site operations in one unified view.
              </h2>
            </div>
            <div className="lg:col-span-4 space-y-1.5">
              <p className="text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
                Filter sample construction sites, inspect pending 2-hour cash confirmation windows,
                and toggle Agnes&apos;s neutral discrepancy scan.
              </p>
              <div className="font-mono text-[11px] font-semibold text-[#EA580C] dark:text-amber-300">
                Sample Illustrative Data · Not Live Business Metrics
              </div>
            </div>
          </div>

          {/* Interactive Dashboard Frame */}
          <div className="rounded-2xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white/95 dark:bg-[#0B0C13] shadow-[0_24px_60px_-28px_rgba(234,88,12,0.16)] dark:shadow-none backdrop-blur-sm overflow-hidden">
            {/* Toolbar: Site Filter + Agnes Scan Toggle */}
            <div className="px-5 sm:px-7 py-4 border-b border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-r from-[#FFF7ED] via-white to-[#FAFAF9] dark:bg-none dark:bg-[#0E1018] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSiteFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    siteFilter === 'all'
                      ? 'bb-vibrant-cta text-white'
                      : 'bg-white border border-[#E7E5E4] text-[#737373] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#171717] dark:border-transparent dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  All Sample Sites (3)
                </button>
                {SAMPLE_SITES.map((site) => (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => setSiteFilter(site.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer ${
                      siteFilter === site.id
                        ? 'bb-vibrant-cta text-white'
                        : 'bg-white border border-[#E7E5E4] text-[#737373] hover:text-[#171717] hover:bg-[#FFF7ED] dark:border-transparent dark:bg-white/[0.04] dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    {site.code}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setAnomalyScanOn((v) => !v)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer self-start md:self-auto ${
                  anomalyScanOn
                    ? 'bg-amber-100 border-amber-400 text-amber-900 dark:bg-amber-500/20 dark:border-amber-400/50 dark:text-amber-200'
                    : 'bg-white border-[#FED7AA] text-[#9A3412] hover:bg-[#FFF7ED] dark:bg-white/[0.04] dark:border-white/15 dark:text-zinc-200 dark:hover:bg-white/[0.08]'
                }`}
              >
                <ScanSearch className="w-4 h-4" />
                <span>
                  {anomalyScanOn ? 'Agnes Discrepancy Scan: Active' : 'Run Agnes Discrepancy Scan'}
                </span>
              </button>
            </div>

            {/* 4 Sample KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-r from-white via-[#FFF7ED]/35 to-[#FAFAF9] dark:bg-none dark:bg-[#090A10]">
              {[
                {
                  label: 'Sample Active Crew',
                  value: String(aggregate.workers),
                  sub: `${visibleSites.length} sample site${visibleSites.length === 1 ? '' : 's'}`,
                  icon: Users,
                  accent: 'text-[#171717] dark:text-white',
                  iconTint: 'text-[#EA580C] dark:text-zinc-600',
                },
                {
                  label: 'Verified Attendance',
                  value: `${aggregate.avgAttendance}%`,
                  sub: 'Locked via 6-digit OTP',
                  icon: CheckCircle2,
                  accent: 'text-emerald-600 dark:text-emerald-400',
                  iconTint: 'text-emerald-500 dark:text-zinc-600',
                },
                {
                  label: 'Pending Confirmations',
                  value: String(aggregate.pending),
                  sub: 'Active 2h windows / drafts',
                  icon: Clock,
                  accent: 'text-[#EA580C] dark:text-amber-400',
                  iconTint: 'text-[#F97316] dark:text-zinc-600',
                },
                {
                  label: 'Sample Daily Settlement',
                  value: `INR ${aggregate.disbursed.toLocaleString('en-IN')}`,
                  sub: 'Cash + Razorpay combined',
                  icon: TrendingUp,
                  accent: 'text-[#C2410C] dark:text-red-400',
                  iconTint: 'text-[#EA580C] dark:text-zinc-600',
                },
              ].map((stat, idx) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className={`p-5 space-y-1.5 ${idx < 3 ? 'border-b lg:border-b-0 border-r border-[#E7E5E4] dark:border-white/[0.07]' : ''}`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#737373] dark:text-zinc-500">
                      <span>{stat.label}</span>
                      <Icon className={`w-3.5 h-3.5 ${stat.iconTint}`} />
                    </div>
                    <div className={`font-display text-2xl sm:text-3xl font-extrabold tabular-nums ${stat.accent}`}>
                      {stat.value}
                    </div>
                    <div className="text-[11px] text-[#737373] dark:text-zinc-500">{stat.sub}</div>
                  </div>
                );
              })}
            </div>

            {/* Split Operations Body: Attendance Trend Chart + Pending Confirmations Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left 5 Cols: Weekly Verified Shift Rate SVG Chart */}
              <div className="lg:col-span-5 p-5 sm:p-7 border-b lg:border-b-0 lg:border-r border-[#E7E5E4] dark:border-white/[0.08] flex flex-col justify-between gap-6">
                <div className="space-y-1">
                  <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#EA580C] dark:text-zinc-400 font-semibold">
                    6-Day Verified Shift Trend (Sample)
                  </div>
                  <div className="text-xs text-[#737373] dark:text-zinc-500">
                    Percentage of daily shifts locked via shift-bound 6-digit OTP
                  </div>
                </div>

                <svg
                  viewBox="0 0 320 155"
                  className="w-full h-auto"
                  role="img"
                  aria-label="Sample 6-day verified attendance trend bar chart"
                >
                  <defs>
                    <linearGradient id="bbOpsBarLatestLight" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#EA580C" />
                      <stop offset="55%" stopColor="#F97316" />
                      <stop offset="100%" stopColor="#FB923C" />
                    </linearGradient>
                    <linearGradient id="bbOpsBarSoftLight" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#F97316" stopOpacity="0.6" />
                      <stop offset="100%" stopColor="#FDBA74" stopOpacity="0.55" />
                    </linearGradient>
                  </defs>
                  {[25, 50, 75, 100].map((tick) => {
                    const y = 130 - tick * 1.05;
                    return (
                      <g key={tick}>
                        <line
                          x1="28"
                          y1={y}
                          x2="308"
                          y2={y}
                          stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(234,88,12,0.16)'}
                          strokeDasharray="3 4"
                        />
                        <text
                          x="4"
                          y={y + 3}
                          fontSize="8"
                          fontFamily="monospace"
                          fill={isDark ? '#71717a' : '#737373'}
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}
                  {aggregate.series.map((val, i) => {
                    const barH = Math.max(8, val * 1.05);
                    const x = 42 + i * 44;
                    const y = 130 - barH;
                    const isLatest = i === aggregate.series.length - 1;
                    return (
                      <g key={i}>
                        <rect
                          x={x}
                          y={y}
                          width="26"
                          height={barH}
                          rx="5"
                          fill={
                            isDark
                              ? isLatest
                                ? '#ef4444'
                                : 'rgba(239,68,68,0.38)'
                              : isLatest
                                ? 'url(#bbOpsBarLatestLight)'
                                : 'url(#bbOpsBarSoftLight)'
                          }
                        />
                        <text
                          x={x + 13}
                          y={y - 6}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontFamily="monospace"
                          fontWeight={isLatest ? '700' : '500'}
                          fill={
                            isDark
                              ? isLatest
                                ? '#ffffff'
                                : '#a1a1aa'
                              : isLatest
                                ? '#9A3412'
                                : '#737373'
                          }
                        >
                          {val}%
                        </text>
                        <text
                          x={x + 13}
                          y="146"
                          textAnchor="middle"
                          fontSize="8.5"
                          fontFamily="monospace"
                          fill={isDark ? '#71717a' : '#737373'}
                        >
                          D0{i + 1}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.08] bg-[#FFF7ED]/65 dark:bg-[#08090F] p-3.5 text-xs text-[#737373] dark:text-zinc-400 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
                    <span className="font-medium text-[#171717] dark:text-zinc-300">Site Ledger Sync</span>
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    APPEND-ONLY SAMPLE
                  </span>
                </div>
              </div>

              {/* Right 7 Cols: Interactive Pending Confirmations & Alerts Queue */}
              <div className="lg:col-span-7 p-5 sm:p-7 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9A3412] dark:text-zinc-300 font-semibold">
                      Pending Confirmations &amp; Alerts Queue (Click Row to Inspect)
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#737373] dark:text-zinc-500">
                    {visibleQueue.length} sample item{visibleQueue.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="space-y-2">
                  {visibleQueue.map((item) => {
                    const selected = activeQueueItem?.id === item.id;
                    const highlightAnomaly = anomalyScanOn && item.isAnomaly;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedQueueId(item.id)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                          highlightAnomaly
                            ? 'bg-amber-50 border-amber-400 dark:bg-amber-500/15 dark:border-amber-400/60'
                            : selected
                              ? 'bg-gradient-to-r from-[#FFF7ED] via-white to-[#FFEDD5]/60 border-[#EA580C] shadow-xs dark:bg-none dark:bg-red-600/15 dark:border-red-500/50 dark:shadow-none'
                              : 'bg-white border-[#E7E5E4] hover:border-[#FDBA74] dark:bg-[#08090F] dark:border-white/[0.07] dark:hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[#171717] dark:text-white">
                              {item.worker}
                            </span>
                            <span className="text-xs text-[#737373] dark:text-zinc-400">{item.role}</span>
                            {item.isAnomaly && (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-400/40">
                                <AlertTriangle className="w-3 h-3" />
                                <span>FLAGGED</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#737373] dark:text-zinc-400 mt-0.5 truncate">
                            {item.detail}
                          </div>
                        </div>
                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                          <span className="font-mono text-xs font-bold text-[#171717] dark:text-white tabular-nums">
                            INR {item.amountInr}
                          </span>
                          <span className="font-mono text-[10px] text-[#EA580C] dark:text-zinc-400 font-medium">
                            {item.status}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Item Inspector */}
                {activeQueueItem && (
                  <div className="rounded-xl border border-[#FED7AA] dark:border-white/[0.09] bg-gradient-to-r from-[#FFF7ED]/80 via-white to-[#FAFAF9] dark:bg-none dark:bg-[#08090F] p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#EA580C] dark:text-red-400 font-semibold">
                        INSPECTED RECORD · {activeQueueItem.siteId.toUpperCase()}
                      </span>
                      <span className="text-[#737373] dark:text-zinc-400">{activeQueueItem.status}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#171717] dark:text-white">
                      {activeQueueItem.worker} ({activeQueueItem.role}) — INR {activeQueueItem.amountInr}
                    </div>
                    <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                      {activeQueueItem.detail}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 08 — PLATFORM IMPACT & VERIFIED SECURITY ARCHITECTURE */}
      <section
        id="impact"
        data-agnes-topic="security-impact"
        aria-labelledby="impact-heading"
        className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(60%_50%_at_84%_12%,rgba(16,185,129,0.08),transparent_62%),radial-gradient(58%_48%_at_14%_20%,rgba(234,88,12,0.09),transparent_62%),radial-gradient(50%_46%_at_52%_90%,rgba(249,115,22,0.08),transparent_62%),linear-gradient(180deg,#FFF7ED_0%,#FFFFFF_52%,#FAFAF9_100%)] dark:bg-none dark:bg-[#07080D]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400 font-semibold">
                08 · PLATFORM IMPACT &amp; VERIFIED SECURITY
              </span>
              <h2
                id="impact-heading"
                className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-[#171717] dark:text-white"
              >
                Built for operational integrity — verified in code, not hype.
              </h2>
            </div>
            <p className="lg:col-span-4 text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
              Sample operational benchmarks below illustrate how structured verification reduces
              site disputes, backed by six real security invariants enforced on our server and
              database.
            </p>
          </div>

          {/* Honest Sample Operational Design Benchmarks */}
          <div className="rounded-2xl border border-[#E7E5E4] dark:border-white/[0.09] bg-white/95 dark:bg-[#0B0C13] shadow-[0_22px_54px_-28px_rgba(234,88,12,0.16)] dark:shadow-none backdrop-blur-sm p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7E5E4] dark:border-white/[0.08]">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#9A3412] dark:text-zinc-300 font-semibold">
                Platform Design Guarantees &amp; Illustrative Benchmarks
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#EA580C] dark:text-amber-300">
                Architectural Specs (Not Claimed Live Traction Metrics)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  metric: '6-Digit',
                  title: 'Handover & Attendance Codes',
                  desc: 'Leading-zero-preserving codes hashed server-side with single-use expiry and attempt caps.',
                  cardBg: 'from-[#FFF7ED] via-white to-[#FAFAF9] border-[#FED7AA]',
                  titleColor: 'text-[#EA580C] dark:text-red-400',
                },
                {
                  metric: '2 Hours',
                  title: 'Cash Reversal Window',
                  desc: 'Mandatory payer decision buffer after explicit confirmation before irreversible ledger lock.',
                  cardBg: 'from-[#FFF7ED]/80 via-white to-[#FFEDD5]/55 border-[#FDBA74]',
                  titleColor: 'text-[#C2410C] dark:text-red-400',
                },
                {
                  metric: '4 Roles',
                  title: 'Isolated Workspaces',
                  desc: 'Purpose-built Builder, Contractor, Worker/Labourer, and Admin views with strict RBAC.',
                  cardBg: 'from-amber-50/75 via-white to-[#FFF7ED] border-amber-200/85',
                  titleColor: 'text-[#9A3412] dark:text-red-400',
                },
                {
                  metric: '0 Raw IDs',
                  title: 'Masked KYC Enforcement',
                  desc: 'Database rules reject raw Aadhaar strings and plaintext OTPs before a write can succeed.',
                  cardBg: 'from-emerald-50/75 via-white to-[#FAFAF9] border-emerald-200/85',
                  titleColor: 'text-emerald-700 dark:text-red-400',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className={`rounded-xl border bg-gradient-to-br ${item.cardBg} dark:bg-none dark:border-white/[0.07] dark:bg-[#08090F] p-4 space-y-2`}
                >
                  <div className="font-display text-3xl font-extrabold text-[#171717] dark:text-white tabular-nums">
                    {item.metric}
                  </div>
                  <div className={`text-sm font-bold ${item.titleColor}`}>{item.title}</div>
                  <p className="text-xs text-[#737373] dark:text-zinc-400 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Verified Security Invariants Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {SECURITY_INVARIANTS.map((inv) => (
              <div
                key={inv.title}
                className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.08] bg-white/95 dark:bg-[#0B0C13] p-5 space-y-2 shadow-[0_12px_30px_-22px_rgba(234,88,12,0.14)] dark:shadow-none"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#171717] dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{inv.title}</span>
                </div>
                <p className="text-xs text-[#737373] dark:text-zinc-400 leading-relaxed">{inv.body}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#FED7AA] dark:border-white/[0.08] bg-gradient-to-r from-[#FFF7ED] via-white to-[#FAFAF9] dark:bg-none dark:bg-[#0B0C13] p-4 sm:p-5 flex items-start gap-3 text-xs text-[#737373] dark:text-zinc-400">
            <Lock className="w-4 h-4 text-[#EA580C] dark:text-zinc-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <span className="text-[#171717] dark:text-zinc-200 font-semibold">Live service transparency:</span>{' '}
              Live SMS OTP delivery runs through configured Twilio credentials, digital settlements
              run through Razorpay, and live streaming Agnes AI conversations run through
              server-side Gemini inside authenticated workspaces.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
