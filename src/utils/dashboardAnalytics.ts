import type {
  AttendanceRecord,
  PaymentRecord,
  ProjectRecord,
  SiteAssignment,
  WorkerProfile,
} from '../types';

export interface DonutDatum {
  id: string;
  label: string;
  value: number;
  sublabel?: string;
  colorKey: 'primary' | 'secondary' | 'emerald' | 'amber' | 'neutral' | 'muted';
}

export interface SiteWageBarDatum {
  id: string;
  label: string;
  shortLabel: string;
  allocatedInr: number;
  paidInr: number;
  pendingInr: number;
}

export interface SitePerformanceDatum {
  id: string;
  name: string;
  siteCode: string;
  status: ProjectRecord['status'];
  workforceCount: number;
  attendancePct: number;
  wageExpenditureInr: number;
  accruedWageInr: number;
  verifiedShifts: number;
  totalShifts: number;
}

export interface WageTrendPoint {
  dateKey: string;
  label: string;
  paidInr: number;
  pendingInr: number;
  accruedInr: number;
  paymentCount: number;
}

export interface AttendanceTrendPoint {
  key: string;
  label: string;
  presentCount: number;
  verifiedCount: number;
  pendingCount: number;
  flaggedCount: number;
  attendanceRatePct: number;
}

export interface SiteAllocationDatum {
  id: string;
  name: string;
  siteCode: string;
  workerCount: number;
  dailyRunRateInr: number;
}

/**
 * Normalizes trade labels into consistent construction trade categories
 * while retaining actual Firestore trade identities.
 */
export function normalizeTradeBucket(rawTrade?: string): string {
  const value = (rawTrade || '').trim();
  if (!value) return 'Other Trades';
  const lower = value.toLowerCase();

  if (lower.includes('electr')) return 'Electricians';
  if (lower.includes('paint') || lower.includes('polish') || lower.includes('putty')) {
    return 'Painters';
  }
  if (lower.includes('carpent') || lower.includes('wood') || lower.includes('shutter')) {
    return 'Carpenters';
  }
  if (lower.includes('mason') || lower.includes('plaster') || lower.includes('brick') || lower.includes('tile')) {
    return 'Masons';
  }
  if (lower.includes('plumb') || lower.includes('pipe') || lower.includes('sanit')) {
    return 'Plumbers';
  }
  if (lower.includes('bar') || lower.includes('steel') || lower.includes('weld') || lower.includes('rebar')) {
    return 'Steel & Bar Bending';
  }
  if (lower.includes('dihadi') || lower.includes('helper') || lower.includes('labour') || lower.includes('labor')) {
    return 'General / Dihadi';
  }

  return value.length > 22 ? `${value.slice(0, 20).trim()}…` : value;
}

/**
 * Deduplicates workers across SiteAssignments and WorkerProfiles and aggregates
 * real workforce headcount by trade for Donut chart visualization.
 */
export function computeWorkforceByTrade(
  assignments: SiteAssignment[],
  workers: WorkerProfile[] = [],
): { slices: DonutDatum[]; totalWorkers: number } {
  const workerTradeMap = new Map<string, string>();

  for (const w of workers) {
    const key = w.userId || w.id;
    if (key) {
      workerTradeMap.set(key, normalizeTradeBucket(w.trade));
    }
  }

  for (const a of assignments) {
    if (a.workerId) {
      workerTradeMap.set(a.workerId, normalizeTradeBucket(a.trade));
    }
  }

  const counts = new Map<string, number>();
  for (const bucket of workerTradeMap.values()) {
    counts.set(bucket, (counts.get(bucket) || 0) + 1);
  }

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) {
    return { slices: [], totalWorkers: 0 };
  }

  // Group tail trades into "Other Trades" if more than 5 distinct categories exist
  const compact: Array<[string, number]> = [];
  let otherTotal = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const [label, count] = sorted[i];
    if (i < 4 && label !== 'Other Trades') {
      compact.push([label, count]);
    } else {
      otherTotal += count;
    }
  }
  if (otherTotal > 0) {
    compact.push(['Other Trades', otherTotal]);
  }

  const colorOrder: DonutDatum['colorKey'][] = [
    'primary',
    'emerald',
    'amber',
    'secondary',
    'neutral',
    'muted',
  ];

  const totalWorkers = workerTradeMap.size;
  const slices: DonutDatum[] = compact.map(([label, value], idx) => ({
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    label,
    value,
    sublabel: `${Math.round((value / Math.max(1, totalWorkers)) * 100)}% of crew`,
    colorKey: colorOrder[idx % colorOrder.length],
  }));

  return { slices, totalWorkers };
}

/**
 * Aggregates real worker allocation across sites for Donut or Bar charts.
 */
export function computeWorkforceBySite(
  projects: ProjectRecord[],
  assignments: SiteAssignment[],
): { slices: DonutDatum[]; allocations: SiteAllocationDatum[]; totalAssigned: number } {
  const allocations: SiteAllocationDatum[] = projects
    .map((proj) => {
      const siteAsgn = assignments.filter((a) => a.projectId === proj.id && a.status !== 'Completed');
      const uniqueWorkers = new Set([
        ...siteAsgn.map((a) => a.workerId),
        ...proj.workerIds,
      ]);
      const dailyRunRateInr = siteAsgn.reduce((sum, a) => sum + (a.dailyWageInr || 0), 0);
      return {
        id: proj.id,
        name: proj.name,
        siteCode: proj.siteCode,
        workerCount: uniqueWorkers.size,
        dailyRunRateInr,
      };
    })
    .sort((a, b) => b.workerCount - a.workerCount);

  const totalAssigned = allocations.reduce((sum, item) => sum + item.workerCount, 0);
  const colorOrder: DonutDatum['colorKey'][] = [
    'primary',
    'emerald',
    'amber',
    'secondary',
    'neutral',
    'muted',
  ];

  const slices: DonutDatum[] = allocations
    .filter((a) => a.workerCount > 0)
    .slice(0, 6)
    .map((a, idx) => ({
      id: a.id,
      label: a.name,
      value: a.workerCount,
      sublabel: `${a.siteCode} · ₹${a.dailyRunRateInr.toLocaleString('en-IN')}/day`,
      colorKey: colorOrder[idx % colorOrder.length],
    }));

  return { slices, allocations, totalAssigned };
}

/**
 * Computes real attendance breakdown:
 * - "today" mode: Present (Verified/Locked), Pending Verification (Marked/Flagged today), Absent (active assigned workers not logged today)
 * - "all" mode: Verified Shifts, Pending Verification, Flagged Shifts across all recorded shifts
 */
export function computeAttendanceBreakdown(
  assignments: SiteAssignment[],
  attendance: AttendanceRecord[],
  todayKey: string,
  mode: 'today' | 'all',
): {
  slices: DonutDatum[];
  total: number;
  presentPct: number;
  presentCount: number;
  pendingCount: number;
  absentOrFlaggedCount: number;
} {
  if (mode === 'today') {
    const activeAssignments = assignments.filter((a) => a.status !== 'Completed');
    const activeWorkerIds = new Set(activeAssignments.map((a) => a.workerId));
    const todayRecs = attendance.filter((r) => r.dateKey === todayKey);

    const verifiedWorkerIds = new Set<string>();
    const pendingWorkerIds = new Set<string>();

    for (const rec of todayRecs) {
      if (rec.status === 'Verified' || rec.status === 'OTP Confirmed' || rec.otpVerified || rec.locked) {
        verifiedWorkerIds.add(rec.workerId);
        pendingWorkerIds.delete(rec.workerId);
      } else if (!verifiedWorkerIds.has(rec.workerId)) {
        pendingWorkerIds.add(rec.workerId);
      }
    }

    const presentCount = verifiedWorkerIds.size;
    const pendingCount = pendingWorkerIds.size;
    const loggedWorkerIds = new Set([...verifiedWorkerIds, ...pendingWorkerIds]);

    let absentCount = 0;
    for (const wid of activeWorkerIds) {
      if (!loggedWorkerIds.has(wid)) {
        absentCount += 1;
      }
    }

    const total = presentCount + pendingCount + absentCount;
    const presentPct = total > 0 ? Math.round(((presentCount + pendingCount) / total) * 100) : 0;

    const rawSlices: DonutDatum[] = [
      {
        id: 'present',
        label: 'Present (Verified)',
        value: presentCount,
        sublabel: 'OTP or Builder locked',
        colorKey: 'emerald',
      },
      {
        id: 'pending',
        label: 'Pending Verification',
        value: pendingCount,
        sublabel: 'Marked, awaiting OTP / lock',
        colorKey: 'amber',
      },
      {
        id: 'absent',
        label: 'Absent',
        value: absentCount,
        sublabel: 'Not logged today',
        colorKey: 'neutral',
      },
    ];
    const slices: DonutDatum[] = rawSlices.filter((s) => s.value > 0);

    return {
      slices,
      total,
      presentPct,
      presentCount,
      pendingCount,
      absentOrFlaggedCount: absentCount,
    };
  }

  // All recorded shifts
  let verifiedCount = 0;
  let pendingCount = 0;
  let flaggedCount = 0;

  for (const rec of attendance) {
    if (rec.status === 'Flagged') {
      flaggedCount += 1;
    } else if (rec.status === 'Verified' || rec.status === 'OTP Confirmed' || rec.otpVerified || rec.locked) {
      verifiedCount += 1;
    } else {
      pendingCount += 1;
    }
  }

  const total = verifiedCount + pendingCount + flaggedCount;
  const presentPct = total > 0 ? Math.round((verifiedCount / total) * 100) : 0;

  const rawAllSlices: DonutDatum[] = [
    {
      id: 'verified',
      label: 'Verified Present',
      value: verifiedCount,
      sublabel: 'OTP / Builder confirmed',
      colorKey: 'emerald',
    },
    {
      id: 'pending',
      label: 'Pending Verification',
      value: pendingCount,
      sublabel: 'Marked shifts awaiting lock',
      colorKey: 'amber',
    },
    {
      id: 'flagged',
      label: 'Flagged / Discrepancy',
      value: flaggedCount,
      sublabel: 'Requires human audit',
      colorKey: 'primary',
    },
  ];
  const slices: DonutDatum[] = rawAllSlices.filter((s) => s.value > 0);

  return {
    slices,
    total,
    presentPct,
    presentCount: verifiedCount,
    pendingCount,
    absentOrFlaggedCount: flaggedCount,
  };
}

/**
 * Computes real wage distribution (Allocated/Accrued, Paid, Pending).
 * STRICT RULE: Never misrepresents Created/Pending/Processing/Under Review/Failed as Paid.
 */
export function computeWageDistribution(
  projects: ProjectRecord[],
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
  assignments: SiteAssignment[],
): {
  totals: {
    allocatedInr: number;
    paidInr: number;
    pendingInr: number;
    failedOrReviewInr: number;
    hasData: boolean;
  };
  bySite: SiteWageBarDatum[];
} {
  const paidPayments = payments.filter((p) => p.status === 'Successful');
  const pendingPayments = payments.filter(
    (p) => p.status === 'Created' || p.status === 'Pending' || p.status === 'Processing',
  );
  const failedOrReviewPayments = payments.filter(
    (p) => p.status === 'Failed' || p.status === 'Under Review',
  );

  const totalPaid = paidPayments.reduce((s, p) => s + (p.amountInr || 0), 0);
  const totalInFlight = pendingPayments.reduce((s, p) => s + (p.amountInr || 0), 0);
  const totalFailedOrReview = failedOrReviewPayments.reduce((s, p) => s + (p.amountInr || 0), 0);
  const totalAccrued = attendance.reduce((s, a) => s + (a.wageEarnedInr || 0), 0);
  const totalDailyCommitment = assignments
    .filter((a) => a.status !== 'Completed')
    .reduce((s, a) => s + (a.dailyWageInr || 0), 0);

  const totalPending = Math.max(totalInFlight, Math.max(0, totalAccrued - totalPaid));
  const totalAllocated = Math.max(totalAccrued, totalPaid + totalInFlight, totalDailyCommitment);
  const hasData = attendance.length > 0 || payments.length > 0 || assignments.length > 0;

  const bySite: SiteWageBarDatum[] = projects
    .map((proj) => {
      const siteAtt = attendance.filter((a) => a.projectId === proj.id);
      const sitePay = payments.filter((p) => p.projectId === proj.id);
      const siteAsgn = assignments.filter((a) => a.projectId === proj.id && a.status !== 'Completed');

      const siteAccrued = siteAtt.reduce((s, a) => s + (a.wageEarnedInr || 0), 0);
      const sitePaid = sitePay
        .filter((p) => p.status === 'Successful')
        .reduce((s, p) => s + (p.amountInr || 0), 0);
      const siteInFlight = sitePay
        .filter((p) => p.status === 'Created' || p.status === 'Pending' || p.status === 'Processing')
        .reduce((s, p) => s + (p.amountInr || 0), 0);
      const siteRunRate = siteAsgn.reduce((s, a) => s + (a.dailyWageInr || 0), 0);

      const sitePending = Math.max(siteInFlight, Math.max(0, siteAccrued - sitePaid));
      const siteAllocated = Math.max(siteAccrued, sitePaid + siteInFlight, siteRunRate);

      return {
        id: proj.id,
        label: proj.name,
        shortLabel: proj.siteCode || proj.name.slice(0, 12),
        allocatedInr: siteAllocated,
        paidInr: sitePaid,
        pendingInr: sitePending,
      };
    })
    .filter((s) => s.allocatedInr > 0 || s.paidInr > 0 || s.pendingInr > 0)
    .sort((a, b) => b.allocatedInr - a.allocatedInr)
    .slice(0, 6);

  return {
    totals: {
      allocatedInr: totalAllocated,
      paidInr: totalPaid,
      pendingInr: totalPending,
      failedOrReviewInr: totalFailedOrReview,
      hasData,
    },
    bySite,
  };
}

/**
 * Computes site-by-site performance metrics from actual Firestore projects, assignments,
 * attendance records, and verified payments.
 */
export function computeSitePerformance(
  projects: ProjectRecord[],
  assignments: SiteAssignment[],
  attendance: AttendanceRecord[],
  payments: PaymentRecord[],
): SitePerformanceDatum[] {
  return projects
    .map((proj) => {
      const siteAsgn = assignments.filter((a) => a.projectId === proj.id);
      const siteAtt = attendance.filter((a) => a.projectId === proj.id);
      const sitePay = payments.filter((p) => p.projectId === proj.id);

      const uniqueWorkers = new Set([
        ...siteAsgn.map((a) => a.workerId),
        ...proj.workerIds,
      ]);

      const verifiedShifts = siteAtt.filter(
        (a) => a.status === 'Verified' || a.status === 'OTP Confirmed' || a.otpVerified || a.locked,
      ).length;

      const attendancePct =
        siteAtt.length > 0 ? Math.round((verifiedShifts / siteAtt.length) * 100) : 0;

      const wageExpenditureInr = sitePay
        .filter((p) => p.status === 'Successful')
        .reduce((s, p) => s + (p.amountInr || 0), 0);

      const accruedWageInr = siteAtt.reduce((s, a) => s + (a.wageEarnedInr || 0), 0);

      return {
        id: proj.id,
        name: proj.name,
        siteCode: proj.siteCode,
        status: proj.status,
        workforceCount: uniqueWorkers.size,
        attendancePct,
        wageExpenditureInr,
        accruedWageInr,
        verifiedShifts,
        totalShifts: siteAtt.length,
      };
    })
    .sort((a, b) => b.workforceCount - a.workforceCount || b.wageExpenditureInr - a.wageExpenditureInr)
    .slice(0, 6);
}

function toDateKeyFromMs(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return `${Number(parts[2])} ${monthNames[monthIdx]}`;
}

/**
 * Computes real historical wage expenditure time-series from Firestore payment records
 * and attendance wage accrual, filtered by period (7d | 14d | 30d | all).
 */
export function computeWageTrendSeries(
  payments: PaymentRecord[],
  attendance: AttendanceRecord[],
  period: '7d' | '14d' | '30d' | 'all',
): WageTrendPoint[] {
  const byDate = new Map<string, WageTrendPoint>();

  const ensure = (dateKey: string): WageTrendPoint => {
    let entry = byDate.get(dateKey);
    if (!entry) {
      entry = {
        dateKey,
        label: formatShortDate(dateKey),
        paidInr: 0,
        pendingInr: 0,
        accruedInr: 0,
        paymentCount: 0,
      };
      byDate.set(dateKey, entry);
    }
    return entry;
  };

  for (const p of payments) {
    const ms = p.updatedAt?.toMillis?.() || p.createdAt?.toMillis?.() || 0;
    if (!ms) continue;
    const key = toDateKeyFromMs(ms);
    const entry = ensure(key);
    if (p.status === 'Successful') {
      entry.paidInr += p.amountInr || 0;
      entry.paymentCount += 1;
    } else if (p.status === 'Created' || p.status === 'Pending' || p.status === 'Processing') {
      entry.pendingInr += p.amountInr || 0;
    }
  }

  for (const a of attendance) {
    if (!a.dateKey) continue;
    const entry = ensure(a.dateKey);
    entry.accruedInr += a.wageEarnedInr || 0;
  }

  const allPoints = Array.from(byDate.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (allPoints.length === 0) return [];

  if (period === 'all') return allPoints.slice(-24);

  const days = period === '7d' ? 7 : period === '14d' ? 14 : 30;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (days - 1));
  const cutoffKey = toDateKeyFromMs(cutoff.getTime());

  const filtered = allPoints.filter((pt) => pt.dateKey >= cutoffKey);
  return filtered.length > 0 ? filtered : allPoints.slice(-Math.min(days, allPoints.length));
}

/**
 * Computes real attendance trend time-series (daily or weekly) from Firestore attendance records.
 */
export function computeAttendanceTrendSeries(
  attendance: AttendanceRecord[],
  activeWorkforceCount: number,
  granularity: '7d' | '14d' | 'weekly',
): AttendanceTrendPoint[] {
  if (attendance.length === 0) return [];

  if (granularity === 'weekly') {
    const byWeek = new Map<string, AttendanceTrendPoint>();
    for (const rec of attendance) {
      if (!rec.dateKey) continue;
      const d = new Date(`${rec.dateKey}T00:00:00`);
      if (Number.isNaN(d.getTime())) continue;
      // Monday start of week
      const dayOfWeek = d.getDay();
      const diff = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;
      const monday = new Date(d);
      monday.setDate(d.getDate() + diff);
      const weekKey = toDateKeyFromMs(monday.getTime());

      let entry = byWeek.get(weekKey);
      if (!entry) {
        entry = {
          key: weekKey,
          label: `Wk ${formatShortDate(weekKey)}`,
          presentCount: 0,
          verifiedCount: 0,
          pendingCount: 0,
          flaggedCount: 0,
          attendanceRatePct: 0,
        };
        byWeek.set(weekKey, entry);
      }

      if (rec.status === 'Flagged') {
        entry.flaggedCount += 1;
      } else if (rec.status === 'Verified' || rec.status === 'OTP Confirmed' || rec.otpVerified || rec.locked) {
        entry.verifiedCount += 1;
        entry.presentCount += 1;
      } else {
        entry.pendingCount += 1;
        entry.presentCount += 1;
      }
    }

    return Array.from(byWeek.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-8)
      .map((pt) => {
        const denom = Math.max(1, pt.presentCount + pt.flaggedCount);
        return {
          ...pt,
          attendanceRatePct: Math.round((pt.verifiedCount / denom) * 100),
        };
      });
  }

  const byDate = new Map<string, AttendanceTrendPoint>();
  for (const rec of attendance) {
    if (!rec.dateKey) continue;
    let entry = byDate.get(rec.dateKey);
    if (!entry) {
      entry = {
        key: rec.dateKey,
        label: formatShortDate(rec.dateKey),
        presentCount: 0,
        verifiedCount: 0,
        pendingCount: 0,
        flaggedCount: 0,
        attendanceRatePct: 0,
      };
      byDate.set(rec.dateKey, entry);
    }

    if (rec.status === 'Flagged') {
      entry.flaggedCount += 1;
    } else if (rec.status === 'Verified' || rec.status === 'OTP Confirmed' || rec.otpVerified || rec.locked) {
      entry.verifiedCount += 1;
      entry.presentCount += 1;
    } else {
      entry.pendingCount += 1;
      entry.presentCount += 1;
    }
  }

  const limitDays = granularity === '7d' ? 7 : 14;
  return Array.from(byDate.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-limitDays)
    .map((pt) => {
      const denom = Math.max(1, activeWorkforceCount || pt.presentCount + pt.flaggedCount);
      return {
        ...pt,
        attendanceRatePct: Math.min(100, Math.round((pt.presentCount / denom) * 100)),
      };
    });
}
