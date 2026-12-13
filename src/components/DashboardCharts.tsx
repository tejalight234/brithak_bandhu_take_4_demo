import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BarChart3, Inbox } from 'lucide-react';
import { BB_EASE } from './ui/MotionPrimitives';
import { useTheme } from '../hooks/useTheme';
import type {
  AttendanceTrendPoint,
  DonutDatum,
  SiteAllocationDatum,
  SitePerformanceDatum,
  SiteWageBarDatum,
  WageTrendPoint,
} from '../utils/dashboardAnalytics';

/* -------------------------------------------------------------------------- */
/* Harmonized Restrained Palette (Matches Light Orange & Dark Crimson Themes) */
/* -------------------------------------------------------------------------- */

function getSeriesColor(key: DonutDatum['colorKey'], isDark: boolean): string {
  if (isDark) {
    switch (key) {
      case 'primary':
        return '#EF4444';
      case 'secondary':
        return '#FB7185';
      case 'emerald':
        return '#10B981';
      case 'amber':
        return '#F59E0B';
      case 'neutral':
        return '#71717A';
      case 'muted':
        return '#52525B';
    }
  }
  switch (key) {
    case 'primary':
      return '#EA580C';
    case 'secondary':
      return '#FB923C';
    case 'emerald':
      return '#15803D';
    case 'amber':
      return '#D97706';
    case 'neutral':
      return '#78716C';
    case 'muted':
      return '#A8A29E';
  }
}

function formatCompactInr(amount: number): string {
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(1)}Cr`;
  if (amount >= 100_000) return `₹${(amount / 100_000).toFixed(1)}L`;
  if (amount >= 1_000) return `₹${(amount / 1_000).toFixed(1)}k`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

/* -------------------------------------------------------------------------- */
/* Shared Minimalist Glassmorphism Chart Card Shell                           */
/* -------------------------------------------------------------------------- */

interface ChartCardProps {
  title: string;
  subtitle: string;
  rightSlot?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function DashboardChartCard({
  title,
  subtitle,
  rightSlot,
  footer,
  children,
  className = '',
}: ChartCardProps) {
  return (
    <section
      className={`p-5 sm:p-6 rounded-xl bb-dash-card flex flex-col justify-between gap-5 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-[#171717] dark:text-white">
            {title}
          </h3>
          <p className="text-xs text-[#737373] dark:text-zinc-400 leading-relaxed">{subtitle}</p>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>

      <div className="flex-1 flex flex-col justify-center">{children}</div>

      {footer && (
        <div className="pt-3 border-t border-[#E7E5E4] dark:border-white/[0.07] text-xs text-[#737373] dark:text-zinc-400">
          {footer}
        </div>
      )}
    </section>
  );
}

function ChartEmptyState({ message, hint }: { message: string; hint?: string }) {
  return (
    <div className="py-10 px-4 rounded-lg border border-dashed border-[#E7E5E4] dark:border-white/[0.1] bg-[#FAFAF9]/60 dark:bg-white/[0.015] flex flex-col items-center justify-center text-center gap-1.5">
      <Inbox className="w-5 h-5 text-[#A8A29E] dark:text-zinc-600" aria-hidden="true" />
      <p className="text-xs font-medium text-[#525252] dark:text-zinc-300">{message}</p>
      {hint && <p className="text-[11px] text-[#737373] dark:text-zinc-500 max-w-xs">{hint}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Responsive Interactive Donut Chart Card                                 */
/* -------------------------------------------------------------------------- */

interface DonutChartCardProps {
  title: string;
  subtitle: string;
  slices: DonutDatum[];
  centerValue: string | number;
  centerLabel: string;
  emptyMessage: string;
  emptyHint?: string;
  rightSlot?: React.ReactNode;
  footer?: React.ReactNode;
  onSelectSlice?: (id: string) => void;
}

export function DonutChartCard({
  title,
  subtitle,
  slices,
  centerValue,
  centerLabel,
  emptyMessage,
  emptyHint,
  rightSlot,
  footer,
  onSelectSlice,
}: DonutChartCardProps) {
  const { isDark } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const total = useMemo(() => slices.reduce((sum, s) => sum + s.value, 0), [slices]);

  const radius = 52;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let accumulated = 0;
    return slices.map((slice) => {
      const fraction = total > 0 ? slice.value / total : 0;
      const arcLength = fraction * circumference;
      const gap = slices.length > 1 ? Math.min(3, arcLength * 0.18) : 0;
      const visibleLength = Math.max(0, arcLength - gap);
      const offset = circumference - accumulated * circumference;
      accumulated += fraction;
      return {
        ...slice,
        fraction,
        pct: total > 0 ? Math.round(fraction * 100) : 0,
        visibleLength,
        offset,
        color: getSeriesColor(slice.colorKey, isDark),
      };
    });
  }, [slices, total, circumference, isDark]);

  const activeSlice = segments.find((s) => s.id === hoveredId) || null;

  return (
    <DashboardChartCard title={title} subtitle={subtitle} rightSlot={rightSlot} footer={footer}>
      {total === 0 || segments.length === 0 ? (
        <ChartEmptyState message={emptyMessage} hint={emptyHint} />
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          {/* Compact Donut Ring */}
          <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
            <svg
              viewBox="0 0 132 132"
              className="w-36 h-36 -rotate-90"
              role="img"
              aria-label={`${title}: ${centerValue} ${centerLabel}`}
            >
              <circle
                cx="66"
                cy="66"
                r={radius}
                fill="none"
                stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(23,23,23,0.06)'}
                strokeWidth={strokeWidth}
              />
              {segments.map((seg, idx) => {
                const isActive = hoveredId === seg.id;
                const dimmed = hoveredId !== null && !isActive;
                return (
                  <motion.circle
                    key={seg.id}
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isActive ? strokeWidth + 2 : strokeWidth}
                    strokeDasharray={`${seg.visibleLength} ${circumference}`}
                    strokeDashoffset={seg.offset}
                    strokeLinecap="butt"
                    initial={prefersReduced ? false : { opacity: 0 }}
                    animate={{ opacity: dimmed ? 0.35 : 1 }}
                    transition={{ duration: 0.28, delay: idx * 0.04, ease: BB_EASE }}
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectSlice?.(seg.id)}
                    className={onSelectSlice ? 'cursor-pointer' : 'cursor-default'}
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="bb-dash-kpi text-xl font-semibold text-[#171717] dark:text-white leading-none">
                {activeSlice ? activeSlice.value : centerValue}
              </span>
              <span className="text-[11px] text-[#737373] dark:text-zinc-400 mt-1 truncate max-w-[84px]">
                {activeSlice ? `${activeSlice.pct}%` : centerLabel}
              </span>
            </div>
          </div>

          {/* Clean Interactive Legend */}
          <div className="flex-1 w-full space-y-2 min-w-0">
            {segments.map((seg) => {
              const isActive = hoveredId === seg.id;
              const Tag = onSelectSlice ? 'button' : 'div';
              return (
                <Tag
                  key={seg.id}
                  {...(onSelectSlice
                    ? { type: 'button' as const, onClick: () => onSelectSlice(seg.id) }
                    : {})}
                  onMouseEnter={() => setHoveredId(seg.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                    onSelectSlice ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    isActive
                      ? 'bg-[#F5F5F4] dark:bg-white/[0.06]'
                      : 'hover:bg-[#FAFAF9] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#171717] dark:text-zinc-100 truncate">
                        {seg.label}
                      </div>
                      {seg.sublabel && (
                        <div className="text-[11px] text-[#737373] dark:text-zinc-500 truncate">
                          {seg.sublabel}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0 bb-dash-kpi">
                    <span className="text-xs font-semibold text-[#171717] dark:text-white">
                      {seg.value}
                    </span>
                    <span className="text-[11px] text-[#737373] dark:text-zinc-500 ml-1.5">
                      {seg.pct}%
                    </span>
                  </div>
                </Tag>
              );
            })}
          </div>
        </div>
      )}
    </DashboardChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Wage Distribution Bar Chart (Summary & By-Site Comparison)              */
/* -------------------------------------------------------------------------- */

interface WageBarChartCardProps {
  title: string;
  subtitle: string;
  totals: {
    allocatedInr: number;
    paidInr: number;
    pendingInr: number;
    failedOrReviewInr: number;
    hasData: boolean;
  };
  bySite: SiteWageBarDatum[];
  allowSiteComparison?: boolean;
}

export function WageBarChartCard({
  title,
  subtitle,
  totals,
  bySite,
  allowSiteComparison = true,
}: WageBarChartCardProps) {
  const { isDark } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());
  const [viewMode, setViewMode] = useState<'summary' | 'sites'>(
    allowSiteComparison && bySite.length > 1 ? 'sites' : 'summary',
  );
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const effectiveMode = allowSiteComparison && bySite.length > 0 ? viewMode : 'summary';

  const allocatedColor = isDark ? '#71717A' : '#78716C';
  const paidColor = isDark ? '#10B981' : '#15803D';
  const pendingColor = isDark ? '#F59E0B' : '#EA580C';

  const summaryBars = [
    {
      key: 'allocated',
      label: 'Total Allocated',
      amount: totals.allocatedInr,
      color: allocatedColor,
      note: 'Accrued shifts & active wage commitment',
    },
    {
      key: 'paid',
      label: 'Wages Paid',
      amount: totals.paidInr,
      color: paidColor,
      note: 'Verified successful disbursements only',
    },
    {
      key: 'pending',
      label: 'Wages Pending',
      amount: totals.pendingInr,
      color: pendingColor,
      note: 'Unpaid accrued balance or in-flight payouts',
    },
  ];

  const maxSummary = Math.max(1, ...summaryBars.map((b) => b.amount));
  const maxSiteVal = Math.max(
    1,
    ...bySite.flatMap((s) => [s.allocatedInr, s.paidInr, s.pendingInr]),
  );

  const hoveredSite = bySite.find((s) => s.id === hoveredKey) || null;
  const hoveredSummary = summaryBars.find((b) => b.key === hoveredKey) || null;

  return (
    <DashboardChartCard
      title={title}
      subtitle={subtitle}
      rightSlot={
        allowSiteComparison && bySite.length > 0 ? (
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F5F5F4] dark:bg-white/[0.05] border border-[#E7E5E4] dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                effectiveMode === 'summary'
                  ? 'bg-white dark:bg-white/[0.12] text-[#171717] dark:text-white shadow-xs'
                  : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sites')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                effectiveMode === 'sites'
                  ? 'bg-white dark:bg-white/[0.12] text-[#171717] dark:text-white shadow-xs'
                  : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              By Site
            </button>
          </div>
        ) : undefined
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: allocatedColor }} />
              Allocated
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: paidColor }} />
              Paid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: pendingColor }} />
              Pending
            </span>
          </div>
          {totals.failedOrReviewInr > 0 && (
            <span className="bb-dash-kpi text-[11px] text-[#B91C1C] dark:text-red-400">
              ₹{totals.failedOrReviewInr.toLocaleString('en-IN')} under review / failed
            </span>
          )}
        </div>
      }
    >
      {!totals.hasData ? (
        <ChartEmptyState
          message="No wage or payment records yet"
          hint="Verified disbursements and accrued shift wages will appear automatically once recorded."
        />
      ) : (
        <div className="space-y-4">
          {/* Interactive Hover Readout Bar */}
          <div className="min-h-[24px] flex items-center justify-between gap-2 text-xs border-b border-[#E7E5E4] dark:border-white/[0.07] pb-2">
            {hoveredSite ? (
              <>
                <span className="font-medium text-[#171717] dark:text-white truncate">
                  {hoveredSite.label}
                </span>
                <span className="bb-dash-kpi text-[11px] text-[#525252] dark:text-zinc-300 shrink-0">
                  Alloc {formatCompactInr(hoveredSite.allocatedInr)} · Paid{' '}
                  {formatCompactInr(hoveredSite.paidInr)} · Pending{' '}
                  {formatCompactInr(hoveredSite.pendingInr)}
                </span>
              </>
            ) : hoveredSummary ? (
              <>
                <span className="font-medium text-[#171717] dark:text-white">
                  {hoveredSummary.label}
                </span>
                <span className="bb-dash-kpi text-[11px] text-[#525252] dark:text-zinc-300">
                  ₹{hoveredSummary.amount.toLocaleString('en-IN')} · {hoveredSummary.note}
                </span>
              </>
            ) : (
              <>
                <span className="text-[#737373] dark:text-zinc-400">
                  {effectiveMode === 'sites' ? 'Site payroll comparison' : 'Consolidated payroll ledger'}
                </span>
                <span className="bb-dash-kpi text-[#171717] dark:text-zinc-200 font-medium">
                  Paid ₹{totals.paidInr.toLocaleString('en-IN')} / Pending ₹
                  {totals.pendingInr.toLocaleString('en-IN')}
                </span>
              </>
            )}
          </div>

          {effectiveMode === 'summary' ? (
            <div className="grid grid-cols-3 gap-4 items-end h-44 pt-2">
              {summaryBars.map((bar, idx) => {
                const heightPct = bar.amount > 0 ? Math.max(8, Math.round((bar.amount / maxSummary) * 100)) : 2;
                return (
                  <div
                    key={bar.key}
                    onMouseEnter={() => setHoveredKey(bar.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    className="h-full flex flex-col items-center justify-end gap-2 group cursor-default"
                  >
                    <span className="bb-dash-kpi text-xs font-semibold text-[#171717] dark:text-white">
                      {formatCompactInr(bar.amount)}
                    </span>
                    <div className="w-full max-w-[52px] h-28 rounded-t-lg bg-[#F5F5F4] dark:bg-white/[0.04] flex items-end overflow-hidden border border-[#E7E5E4]/80 dark:border-white/[0.07]">
                      <motion.div
                        initial={prefersReduced ? false : { height: 0 }}
                        animate={{ height: `${heightPct}%` }}
                        transition={{ duration: 0.42, delay: idx * 0.06, ease: BB_EASE }}
                        className="w-full rounded-t-md"
                        style={{ backgroundColor: bar.color }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#737373] dark:text-zinc-400 text-center leading-tight">
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 pt-1">
              <div
                className="grid gap-3 items-end h-44"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(6, bySite.length)}, minmax(0, 1fr))`,
                }}
              >
                {bySite.map((site, idx) => {
                  const allocPct =
                    site.allocatedInr > 0
                      ? Math.max(8, Math.round((site.allocatedInr / maxSiteVal) * 100))
                      : 2;
                  const paidPct =
                    site.paidInr > 0
                      ? Math.max(8, Math.round((site.paidInr / maxSiteVal) * 100))
                      : 2;
                  const pendPct =
                    site.pendingInr > 0
                      ? Math.max(8, Math.round((site.pendingInr / maxSiteVal) * 100))
                      : 2;

                  return (
                    <div
                      key={site.id}
                      onMouseEnter={() => setHoveredKey(site.id)}
                      onMouseLeave={() => setHoveredKey(null)}
                      className="h-full flex flex-col items-center justify-end gap-2 cursor-default"
                    >
                      <span className="bb-dash-kpi text-[11px] text-[#737373] dark:text-zinc-400">
                        {formatCompactInr(site.allocatedInr)}
                      </span>
                      <div className="w-full max-w-[64px] h-28 flex items-end justify-center gap-1 border-b border-[#E7E5E4] dark:border-white/[0.08] pb-0.5">
                        <motion.div
                          initial={prefersReduced ? false : { height: 0 }}
                          animate={{ height: `${allocPct}%` }}
                          transition={{ duration: 0.38, delay: idx * 0.04, ease: BB_EASE }}
                          className="w-3 rounded-t-[3px]"
                          style={{ backgroundColor: allocatedColor }}
                        />
                        <motion.div
                          initial={prefersReduced ? false : { height: 0 }}
                          animate={{ height: `${paidPct}%` }}
                          transition={{ duration: 0.38, delay: idx * 0.04 + 0.04, ease: BB_EASE }}
                          className="w-3 rounded-t-[3px]"
                          style={{ backgroundColor: paidColor }}
                        />
                        <motion.div
                          initial={prefersReduced ? false : { height: 0 }}
                          animate={{ height: `${pendPct}%` }}
                          transition={{ duration: 0.38, delay: idx * 0.04 + 0.08, ease: BB_EASE }}
                          className="w-3 rounded-t-[3px]"
                          style={{ backgroundColor: pendingColor }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[#737373] dark:text-zinc-400 truncate max-w-full">
                        {site.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Builder Site Performance Comparison Bar Chart                           */
/* -------------------------------------------------------------------------- */

interface SitePerformanceChartCardProps {
  sites: SitePerformanceDatum[];
  onSelectSite?: (siteId: string) => void;
}

export function SitePerformanceChartCard({
  sites,
  onSelectSite,
}: SitePerformanceChartCardProps) {
  const { isDark } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());
  const [metric, setMetric] = useState<'workforce' | 'attendance' | 'wages'>('workforce');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const maxVal = useMemo(() => {
    if (sites.length === 0) return 1;
    if (metric === 'workforce') return Math.max(1, ...sites.map((s) => s.workforceCount));
    if (metric === 'attendance') return 100;
    return Math.max(1, ...sites.map((s) => Math.max(s.wageExpenditureInr, s.accruedWageInr)));
  }, [sites, metric]);

  const barColor =
    metric === 'attendance'
      ? isDark
        ? '#10B981'
        : '#15803D'
      : metric === 'wages'
        ? isDark
          ? '#F59E0B'
          : '#D97706'
        : isDark
          ? '#EF4444'
          : '#EA580C';

  const hoveredSite = sites.find((s) => s.id === hoveredId) || null;

  return (
    <DashboardChartCard
      title="Site Performance Comparison"
      subtitle="Compare active sites by workforce, verified attendance %, and wage spend"
      rightSlot={
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F5F5F4] dark:bg-white/[0.05] border border-[#E7E5E4] dark:border-white/[0.08]">
          {(
            [
              ['workforce', 'Workforce'],
              ['attendance', 'Attendance %'],
              ['wages', 'Wage Spend'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMetric(id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                metric === id
                  ? 'bg-white dark:bg-white/[0.12] text-[#171717] dark:text-white shadow-xs'
                  : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      }
      footer={
        hoveredSite ? (
          <div className="flex flex-wrap items-center justify-between gap-2 bb-dash-kpi">
            <span className="font-medium text-[#171717] dark:text-white">{hoveredSite.name}</span>
            <span>
              {hoveredSite.workforceCount} workers · {hoveredSite.attendancePct}% verified ({hoveredSite.verifiedShifts}/{hoveredSite.totalShifts}) · Paid ₹
              {hoveredSite.wageExpenditureInr.toLocaleString('en-IN')}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span>Click any site row to open its full operational inspector</span>
            <span className="bb-dash-kpi">{sites.length} site{sites.length === 1 ? '' : 's'}</span>
          </div>
        )
      }
    >
      {sites.length === 0 ? (
        <ChartEmptyState
          message="No construction sites registered yet"
          hint="Create a site project to compare workforce headcount, attendance rates, and wage expenditure."
        />
      ) : (
        <div className="space-y-3.5">
          {sites.map((site, idx) => {
            const rawValue =
              metric === 'workforce'
                ? site.workforceCount
                : metric === 'attendance'
                  ? site.attendancePct
                  : site.wageExpenditureInr;
            const widthPct =
              rawValue > 0 ? Math.max(6, Math.round((rawValue / maxVal) * 100)) : 2;
            const formattedValue =
              metric === 'workforce'
                ? `${site.workforceCount} ${site.workforceCount === 1 ? 'worker' : 'workers'}`
                : metric === 'attendance'
                  ? `${site.attendancePct}%`
                  : `₹${site.wageExpenditureInr.toLocaleString('en-IN')}`;

            return (
              <button
                key={site.id}
                type="button"
                onClick={() => onSelectSite?.(site.id)}
                onMouseEnter={() => setHoveredId(site.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="w-full text-left space-y-1.5 group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-mono text-[11px] font-medium text-[#EA580C] dark:text-red-400 shrink-0">
                      {site.siteCode}
                    </span>
                    <span className="font-medium text-[#171717] dark:text-zinc-100 group-hover:text-[#EA580C] dark:group-hover:text-red-400 transition-colors truncate">
                      {site.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 bb-dash-kpi">
                    <span className="text-[11px] text-[#737373] dark:text-zinc-500 hidden sm:inline">
                      {metric !== 'workforce' ? `${site.workforceCount} crew` : `${site.attendancePct}% att`}
                    </span>
                    <span className="font-semibold text-[#171717] dark:text-white">
                      {formattedValue}
                    </span>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[#F5F5F4] dark:bg-white/[0.05] overflow-hidden">
                  <motion.div
                    initial={prefersReduced ? false : { width: 0 }}
                    animate={{ width: `${widthPct}%` }}
                    transition={{ duration: 0.4, delay: idx * 0.04, ease: BB_EASE }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: barColor }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </DashboardChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Contractor Site Allocation Bar Chart                                    */
/* -------------------------------------------------------------------------- */

interface SiteAllocationBarChartProps {
  allocations: SiteAllocationDatum[];
  selectedProjectId: string;
  onSelectSite?: (siteId: string) => void;
}

export function SiteAllocationBarChartCard({
  allocations,
  selectedProjectId,
  onSelectSite,
}: SiteAllocationBarChartProps) {
  const { isDark } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const maxWorkers = Math.max(1, ...allocations.map((a) => a.workerCount));
  const hovered = allocations.find((a) => a.id === hoveredId) || null;
  const totalCrew = allocations.reduce((s, a) => s + a.workerCount, 0);

  return (
    <DashboardChartCard
      title="Site Allocation"
      subtitle="Workers assigned per active construction site"
      rightSlot={
        <div className="text-right bb-dash-kpi">
          <div className="text-base font-semibold text-[#171717] dark:text-white">{totalCrew}</div>
          <div className="text-[11px] text-[#737373] dark:text-zinc-500">Assigned</div>
        </div>
      }
      footer={
        hovered ? (
          <div className="flex items-center justify-between gap-2 bb-dash-kpi">
            <span className="font-medium text-[#171717] dark:text-white truncate">
              {hovered.name} ({hovered.siteCode})
            </span>
            <span className="shrink-0">
              {hovered.workerCount} workers · ₹{hovered.dailyRunRateInr.toLocaleString('en-IN')}/day
            </span>
          </div>
        ) : (
          <span>Click a site bar to filter dashboard metrics to that site</span>
        )
      }
    >
      {allocations.length === 0 ? (
        <ChartEmptyState
          message="No site allocations recorded"
          hint="Assign workers to projects in Workforce & Roster to see site headcount distribution."
        />
      ) : (
        <div
          className="grid gap-3 items-end h-44 pt-2"
          style={{
            gridTemplateColumns: `repeat(${Math.min(6, allocations.length)}, minmax(0, 1fr))`,
          }}
        >
          {allocations.slice(0, 6).map((site, idx) => {
            const pct =
              site.workerCount > 0 ? Math.max(10, Math.round((site.workerCount / maxWorkers) * 100)) : 3;
            const isSelected = selectedProjectId === site.id;
            const fill = isSelected
              ? isDark
                ? '#10B981'
                : '#15803D'
              : isDark
                ? '#EF4444'
                : '#EA580C';

            return (
              <button
                key={site.id}
                type="button"
                onClick={() => onSelectSite?.(site.id)}
                onMouseEnter={() => setHoveredId(site.id)}
                onMouseLeave={() => setHoveredId(null)}
                className="h-full flex flex-col items-center justify-end gap-2 group cursor-pointer"
              >
                <span className="bb-dash-kpi text-xs font-semibold text-[#171717] dark:text-white">
                  {site.workerCount}
                </span>
                <div className="w-full max-w-[44px] h-28 rounded-t-lg bg-[#F5F5F4] dark:bg-white/[0.04] border border-[#E7E5E4] dark:border-white/[0.07] flex items-end overflow-hidden">
                  <motion.div
                    initial={prefersReduced ? false : { height: 0 }}
                    animate={{ height: `${pct}%` }}
                    transition={{ duration: 0.4, delay: idx * 0.05, ease: BB_EASE }}
                    className="w-full rounded-t-md transition-opacity group-hover:opacity-90"
                    style={{ backgroundColor: fill }}
                  />
                </div>
                <span className="text-[11px] font-medium text-[#737373] dark:text-zinc-400 truncate max-w-full">
                  {site.siteCode}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </DashboardChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Builder Wage Expenditure Trend Line Chart                               */
/* -------------------------------------------------------------------------- */

interface WageTrendLineChartProps {
  series: WageTrendPoint[];
  period: '7d' | '14d' | '30d' | 'all';
  onPeriodChange: (next: '7d' | '14d' | '30d' | 'all') => void;
}

export function WageTrendLineChartCard({
  series,
  period,
  onPeriodChange,
}: WageTrendLineChartProps) {
  const { isDark } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 560;
  const height = 190;
  const pad = { top: 18, right: 18, bottom: 30, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = useMemo(() => {
    if (series.length === 0) return 1;
    return Math.max(1, ...series.map((p) => Math.max(p.paidInr, p.accruedInr, p.pendingInr)));
  }, [series]);

  const paidColor = isDark ? '#10B981' : '#15803D';
  const accruedColor = isDark ? '#EF4444' : '#EA580C';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(23,23,23,0.06)';
  const axisColor = isDark ? '#A1A1AA' : '#737373';

  const points = useMemo(() => {
    const count = series.length;
    return series.map((pt, i) => {
      const x = count <= 1 ? pad.left + plotW / 2 : pad.left + (i / (count - 1)) * plotW;
      const yPaid = pad.top + plotH - (pt.paidInr / maxVal) * plotH;
      const yAccrued = pad.top + plotH - (pt.accruedInr / maxVal) * plotH;
      return { ...pt, x, yPaid, yAccrued };
    });
  }, [series, plotW, plotH, maxVal, pad.left, pad.top]);

  const buildPath = (coords: Array<{ x: number; y: number }>) =>
    coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');

  const paidPath = buildPath(points.map((p) => ({ x: p.x, y: p.yPaid })));
  const accruedPath = buildPath(points.map((p) => ({ x: p.x, y: p.yAccrued })));

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const periodPaidTotal = series.reduce((s, p) => s + p.paidInr, 0);

  return (
    <DashboardChartCard
      title="Wage Expenditure Trends"
      subtitle="Historical verified disbursements compared with accrued shift wages"
      rightSlot={
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F5F5F4] dark:bg-white/[0.05] border border-[#E7E5E4] dark:border-white/[0.08]">
          {(['7d', '14d', '30d', 'all'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPeriodChange(p)}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer uppercase ${
                period === p
                  ? 'bg-white dark:bg-white/[0.12] text-[#171717] dark:text-white shadow-xs'
                  : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: paidColor }} />
              Verified Paid
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: accruedColor }} />
              Accrued Shifts
            </span>
          </div>
          <span className="bb-dash-kpi text-[11px] text-[#171717] dark:text-zinc-200 font-medium">
            Period Paid: ₹{periodPaidTotal.toLocaleString('en-IN')}
          </span>
        </div>
      }
    >
      {series.length === 0 ? (
        <ChartEmptyState
          message="No historical wage records available"
          hint="Historical payment and shift wage trends will render automatically once payroll transactions are recorded."
        />
      ) : (
        <div className="space-y-2.5">
          {/* Hover detail line (fixed height, zero jitter) */}
          <div className="h-5 flex items-center justify-between gap-2 text-xs">
            {activePoint ? (
              <>
                <span className="font-medium text-[#171717] dark:text-white">
                  {activePoint.label} ({activePoint.dateKey})
                </span>
                <span className="bb-dash-kpi text-[11px] text-[#525252] dark:text-zinc-300">
                  Paid ₹{activePoint.paidInr.toLocaleString('en-IN')} · Accrued ₹
                  {activePoint.accruedInr.toLocaleString('en-IN')}
                  {activePoint.pendingInr > 0
                    ? ` · Pending ₹${activePoint.pendingInr.toLocaleString('en-IN')}`
                    : ''}
                </span>
              </>
            ) : (
              <>
                <span className="text-[#737373] dark:text-zinc-400">
                  Hover any point to inspect daily totals
                </span>
                <span className="bb-dash-kpi text-[11px] text-[#737373] dark:text-zinc-500">
                  {series.length} recorded {series.length === 1 ? 'date' : 'dates'}
                </span>
              </>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto max-h-[210px]"
              role="img"
              aria-label="Wage expenditure trends line chart"
            >
              {/* Minimal horizontal gridlines */}
              {[0, 0.5, 1].map((ratio) => {
                const y = pad.top + plotH * (1 - ratio);
                const labelVal = Math.round(maxVal * ratio);
                return (
                  <g key={ratio}>
                    <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke={gridColor} strokeWidth="1" />
                    <text
                      x={pad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill={axisColor}
                      fontSize="10"
                      className="bb-dash-kpi"
                    >
                      {formatCompactInr(labelVal)}
                    </text>
                  </g>
                );
              })}

              {/* Accrued Line */}
              {points.length > 1 && (
                <motion.path
                  d={accruedPath}
                  fill="none"
                  stroke={accruedColor}
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReduced ? false : { pathLength: 0, opacity: 0.4 }}
                  animate={{ pathLength: 1, opacity: 0.85 }}
                  transition={{ duration: 0.65, ease: BB_EASE }}
                />
              )}

              {/* Verified Paid Line */}
              {points.length > 1 && (
                <motion.path
                  d={paidPath}
                  fill="none"
                  stroke={paidColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReduced ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.7, ease: BB_EASE }}
                />
              )}

              {/* Hover Vertical Guideline */}
              {activePoint && (
                <line
                  x1={activePoint.x}
                  y1={pad.top}
                  x2={activePoint.x}
                  y2={pad.top + plotH}
                  stroke={isDark ? 'rgba(255,255,255,0.16)' : 'rgba(23,23,23,0.14)'}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {/* Data Points & X-Axis Labels */}
              {points.map((pt, idx) => {
                const showLabel =
                  points.length <= 7 ||
                  idx === 0 ||
                  idx === points.length - 1 ||
                  idx % Math.ceil(points.length / 6) === 0;
                const isActive = hoveredIdx === idx;
                return (
                  <g
                    key={pt.dateKey}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-default"
                  >
                    <rect
                      x={pt.x - Math.max(12, plotW / Math.max(2, points.length * 2))}
                      y={pad.top}
                      width={Math.max(24, plotW / Math.max(1, points.length))}
                      height={plotH}
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.yAccrued}
                      r={isActive ? 4 : 2.5}
                      fill={accruedColor}
                      opacity={isActive ? 1 : 0.85}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.yPaid}
                      r={isActive ? 4.5 : 3}
                      fill={paidColor}
                    />
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={height - 8}
                        textAnchor="middle"
                        fill={axisColor}
                        fontSize="10"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </DashboardChartCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Contractor Attendance Trends Line Chart                                 */
/* -------------------------------------------------------------------------- */

interface AttendanceTrendLineChartProps {
  series: AttendanceTrendPoint[];
  granularity: '7d' | '14d' | 'weekly';
  onGranularityChange: (next: '7d' | '14d' | 'weekly') => void;
}

export function AttendanceTrendLineChartCard({
  series,
  granularity,
  onGranularityChange,
}: AttendanceTrendLineChartProps) {
  const { isDark } = useTheme();
  const prefersReduced = Boolean(useReducedMotion());
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 560;
  const height = 190;
  const pad = { top: 18, right: 18, bottom: 30, left: 36 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxVal = useMemo(() => {
    if (series.length === 0) return 1;
    return Math.max(1, ...series.map((p) => p.presentCount + p.flaggedCount));
  }, [series]);

  const presentColor = isDark ? '#EF4444' : '#EA580C';
  const verifiedColor = isDark ? '#10B981' : '#15803D';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(23,23,23,0.06)';
  const axisColor = isDark ? '#A1A1AA' : '#737373';

  const points = useMemo(() => {
    const count = series.length;
    return series.map((pt, i) => {
      const x = count <= 1 ? pad.left + plotW / 2 : pad.left + (i / (count - 1)) * plotW;
      const yPresent = pad.top + plotH - (pt.presentCount / maxVal) * plotH;
      const yVerified = pad.top + plotH - (pt.verifiedCount / maxVal) * plotH;
      return { ...pt, x, yPresent, yVerified };
    });
  }, [series, plotW, plotH, maxVal, pad.left, pad.top]);

  const buildPath = (coords: Array<{ x: number; y: number }>) =>
    coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');

  const presentPath = buildPath(points.map((p) => ({ x: p.x, y: p.yPresent })));
  const verifiedPath = buildPath(points.map((p) => ({ x: p.x, y: p.yVerified })));

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const totalPresent = series.reduce((s, p) => s + p.presentCount, 0);
  const totalVerified = series.reduce((s, p) => s + p.verifiedCount, 0);

  return (
    <DashboardChartCard
      title="Attendance Trends"
      subtitle="Daily and weekly crew turnout vs verified shifts"
      rightSlot={
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F5F5F4] dark:bg-white/[0.05] border border-[#E7E5E4] dark:border-white/[0.08]">
          {(
            [
              ['7d', '7D'],
              ['14d', '14D'],
              ['weekly', 'Weekly'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onGranularityChange(id)}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === id
                  ? 'bg-white dark:bg-white/[0.12] text-[#171717] dark:text-white shadow-xs'
                  : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: presentColor }} />
              Present Shifts
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 rounded-full" style={{ backgroundColor: verifiedColor }} />
              Verified / Locked
            </span>
          </div>
          <span className="bb-dash-kpi text-[11px] text-[#171717] dark:text-zinc-200 font-medium">
            {totalVerified} / {totalPresent} verified
          </span>
        </div>
      }
    >
      {series.length === 0 ? (
        <ChartEmptyState
          message="No attendance history recorded yet"
          hint="Record daily crew shifts to track turnout and verification velocity over time."
        />
      ) : (
        <div className="space-y-2.5">
          <div className="h-5 flex items-center justify-between gap-2 text-xs">
            {activePoint ? (
              <>
                <span className="font-medium text-[#171717] dark:text-white">
                  {activePoint.label}
                </span>
                <span className="bb-dash-kpi text-[11px] text-[#525252] dark:text-zinc-300">
                  {activePoint.presentCount} present · {activePoint.verifiedCount} verified ·{' '}
                  {activePoint.pendingCount} pending
                  {activePoint.flaggedCount > 0 ? ` · ${activePoint.flaggedCount} flagged` : ''}
                </span>
              </>
            ) : (
              <>
                <span className="text-[#737373] dark:text-zinc-400">
                  Hover any point to inspect shift breakdown
                </span>
                <span className="bb-dash-kpi text-[11px] text-[#737373] dark:text-zinc-500 inline-flex items-center gap-1">
                  <BarChart3 className="w-3 h-3" aria-hidden="true" />
                  {series.length} {granularity === 'weekly' ? 'weeks' : 'days'}
                </span>
              </>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto max-h-[210px]"
              role="img"
              aria-label="Attendance trends line chart"
            >
              {[0, 0.5, 1].map((ratio) => {
                const y = pad.top + plotH * (1 - ratio);
                const labelVal = Math.round(maxVal * ratio);
                return (
                  <g key={ratio}>
                    <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke={gridColor} strokeWidth="1" />
                    <text
                      x={pad.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill={axisColor}
                      fontSize="10"
                      className="bb-dash-kpi"
                    >
                      {labelVal}
                    </text>
                  </g>
                );
              })}

              {points.length > 1 && (
                <motion.path
                  d={presentPath}
                  fill="none"
                  stroke={presentColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReduced ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.65, ease: BB_EASE }}
                />
              )}

              {points.length > 1 && (
                <motion.path
                  d={verifiedPath}
                  fill="none"
                  stroke={verifiedColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={prefersReduced ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.72, ease: BB_EASE }}
                />
              )}

              {activePoint && (
                <line
                  x1={activePoint.x}
                  y1={pad.top}
                  x2={activePoint.x}
                  y2={pad.top + plotH}
                  stroke={isDark ? 'rgba(255,255,255,0.16)' : 'rgba(23,23,23,0.14)'}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}

              {points.map((pt, idx) => {
                const showLabel =
                  points.length <= 7 ||
                  idx === 0 ||
                  idx === points.length - 1 ||
                  idx % Math.ceil(points.length / 6) === 0;
                const isActive = hoveredIdx === idx;
                return (
                  <g
                    key={pt.key}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-default"
                  >
                    <rect
                      x={pt.x - Math.max(12, plotW / Math.max(2, points.length * 2))}
                      y={pad.top}
                      width={Math.max(24, plotW / Math.max(1, points.length))}
                      height={plotH}
                      fill="transparent"
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.yPresent}
                      r={isActive ? 4.5 : 3}
                      fill={presentColor}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.yVerified}
                      r={isActive ? 4 : 2.5}
                      fill={verifiedColor}
                    />
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={height - 8}
                        textAnchor="middle"
                        fill={axisColor}
                        fontSize="10"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </DashboardChartCard>
  );
}
