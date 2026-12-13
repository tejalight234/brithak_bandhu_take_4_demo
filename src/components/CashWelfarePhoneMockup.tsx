import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  Bot,
  CheckCircle2,
  Clock,
  FastForward,
  Flag,
  Loader2,
  MessageSquareText,
  ShieldAlert,
  Signal,
  Smartphone,
  Sparkles,
  Wifi,
} from 'lucide-react';
import {
  markCashWelfareDisplayedApi,
  raiseCashWelfareFlagApi,
  simulateCashWelfareTwoHoursApi,
} from '../services/apiClient';
import { persistCashWelfareConcernToFirestore } from '../services/firestoreService';
import type {
  AttendanceRecord,
  CashPaymentPayerRole,
  CashPaymentTransactionDto,
  SiteAssignment,
} from '../types';

interface CashWelfarePhoneMockupProps {
  transactions: CashPaymentTransactionDto[];
  serverOffsetMs: number;
  isDemoMode: boolean;
  payerUid: string;
  payerName: string;
  payerRole: CashPaymentPayerRole;
  attendance?: AttendanceRecord[];
  assignments?: SiteAssignment[];
  onTransactionUpdated: (tx: CashPaymentTransactionDto) => void;
  onWelfareFlagRaised?: () => void;
  onOpenAgnesDrawer?: () => void;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatHmsCountdown(remainingSec: number): string {
  const safe = Math.max(0, Math.floor(remainingSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatClockTime(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function CashWelfarePhoneMockup({
  transactions,
  serverOffsetMs,
  isDemoMode,
  payerUid,
  payerName,
  payerRole,
  attendance = [],
  assignments = [],
  onTransactionUpdated,
  onWelfareFlagRaised,
  onOpenAgnesDrawer,
}: CashWelfarePhoneMockupProps) {
  const [selectedTxId, setSelectedTxId] = useState<string>('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [simulating, setSimulating] = useState(false);
  const [raisingFlag, setRaisingFlag] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const prevLatestIdRef = useRef<string>('');
  const displayedMarkedRef = useRef<Set<string>>(new Set());

  // Default to newest transaction and auto-focus when a new cash payment is initiated
  useEffect(() => {
    const newestId = transactions[0]?.id || '';
    if (!newestId) {
      setSelectedTxId('');
      prevLatestIdRef.current = '';
      return;
    }
    if (
      !selectedTxId ||
      !transactions.some((t) => t.id === selectedTxId) ||
      (prevLatestIdRef.current && newestId !== prevLatestIdRef.current)
    ) {
      setSelectedTxId(newestId);
    }
    prevLatestIdRef.current = newestId;
  }, [transactions, selectedTxId]);

  const activeTx = useMemo(
    () => transactions.find((t) => t.id === selectedTxId) || transactions[0] || null,
    [transactions, selectedTxId],
  );

  // Live 1-second ticker for the 2-hour countdown and phone status bar clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const welfare = activeTx?.welfareCheck;

  const remainingSec = useMemo(() => {
    if (!welfare?.welfareCheckDueAt) return 0;
    if (welfare.demoSimulated || welfare.flagRaised || welfare.welfareCheckStatus !== 'PENDING') {
      return 0;
    }
    const dueMs = Date.parse(welfare.welfareCheckDueAt);
    if (Number.isNaN(dueMs)) return 0;
    const serverNowMs = nowMs + serverOffsetMs;
    return Math.max(0, Math.floor((dueMs - serverNowMs) / 1000));
  }, [welfare, nowMs, serverOffsetMs]);

  const isNotificationReady = Boolean(
    activeTx &&
      welfare &&
      welfare.welfareCheckEnabled &&
      (welfare.flagRaised ||
        welfare.demoSimulated ||
        welfare.welfareCheckStatus === 'NOTIFICATION_READY' ||
        welfare.welfareCheckStatus === 'FLAG_RAISED' ||
        remainingSec <= 0),
  );

  const canShowDemoSimulate = Boolean(
    activeTx &&
      welfare &&
      isDemoMode &&
      activeTx.isDemo &&
      !isNotificationReady &&
      !welfare.flagRaised,
  );

  // Persist notificationDisplayedAt once when the 2-hour notification becomes visible
  useEffect(() => {
    if (!activeTx || !welfare || !isNotificationReady) return;
    if (welfare.notificationDisplayedAt) return;
    if (displayedMarkedRef.current.has(activeTx.id)) return;
    displayedMarkedRef.current.add(activeTx.id);

    void markCashWelfareDisplayedApi(activeTx.id)
      .then((res) => {
        if (res.transaction) {
          onTransactionUpdated(res.transaction);
        }
      })
      .catch(() => {
        // Non-blocking audit timestamp update
      });
  }, [activeTx, welfare, isNotificationReady, onTransactionUpdated]);

  const handleSimulateTwoHours = async () => {
    if (!activeTx || simulating || !canShowDemoSimulate) return;
    setSimulating(true);
    setErrorText(null);
    try {
      const res = await simulateCashWelfareTwoHoursApi(activeTx.id, {
        payerRole,
        payerName,
      });
      onTransactionUpdated(res.transaction);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to simulate two-hour welfare check.',
      );
    } finally {
      setSimulating(false);
    }
  };

  const handleRaiseFlag = async () => {
    if (!activeTx || !welfare || raisingFlag || welfare.flagRaised) return;
    setRaisingFlag(true);
    setErrorText(null);

    try {
      // Build real wage & attendance context from current dashboard records (no fabricated data)
      const workerAttendance = attendance.filter((a) => a.workerId === activeTx.workerId);
      const workerAssignment = assignments.find(
        (a) => a.workerId === activeTx.workerId || a.projectId === activeTx.siteId,
      );

      const res = await raiseCashWelfareFlagApi(activeTx.id, {
        payerRole,
        payerName,
        agreedDailyWageInr: workerAssignment?.dailyWageInr ?? null,
        attendanceRecords: workerAttendance.slice(0, 10).map((a) => ({
          dateKey: a.dateKey,
          shiftType: a.shiftType,
          wageEarnedInr: a.wageEarnedInr,
          status: a.status,
        })),
      });

      onTransactionUpdated(res.transaction);

      // Persist linked concern record into Firestore for cross-dashboard & Agnes AI visibility
      if (payerUid) {
        const updatedWelfare = res.transaction.welfareCheck;
        try {
          await persistCashWelfareConcernToFirestore({
            flagId: res.flag.flagId,
            paymentId: res.transaction.id,
            paymentReference: res.transaction.transactionReference,
            workerId: res.transaction.workerId,
            workerName: res.transaction.workerName,
            payerId: payerUid,
            payerName: payerName || res.transaction.payerName,
            payerRole,
            siteId: res.transaction.siteId,
            siteName: res.transaction.siteName,
            amountInr: res.transaction.amountInr,
            originalPaymentTimestamp: res.transaction.createdAt,
            welfareCheckStartedAt:
              updatedWelfare?.welfareCheckStartedAt || res.transaction.createdAt,
            welfareCheckDueAt: updatedWelfare?.welfareCheckDueAt || res.transaction.createdAt,
            notificationDisplayedAt: updatedWelfare?.notificationDisplayedAt || null,
            demoSimulated: Boolean(updatedWelfare?.demoSimulated),
            flagRaisedAt: res.flag.flagCreatedAt,
            agnesReviewStatus: res.agnesReview.status,
            agnesSummary: res.agnesReview.summary,
            agnesRecommendation: res.agnesReview.recommendedAction,
          });
        } catch {
          // Backend SQLite flag & Agnes review already succeeded; Firestore sync is non-blocking
        }
      }

      onWelfareFlagRaised?.();
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : 'Unable to record payment concern right now.',
      );
    } finally {
      setRaisingFlag(false);
    }
  };

  return (
    <aside
      data-testid="cash-welfare-phone-mockup"
      aria-label="Two-Hour Post-Payment Welfare Check Simulated Phone"
      className="flex flex-col items-center justify-start gap-3 w-full"
    >
      {/* Top context bar & optional transaction selector */}
      <div className="w-full max-w-[330px] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#EA580C] dark:text-red-400">
            <Smartphone className="w-3.5 h-3.5" />
            <span>2-Hour Welfare Check</span>
          </div>
          <span
            data-testid="welfare-demo-sms-badge"
            className="px-2 py-0.5 rounded border border-amber-400/50 bg-amber-500/15 text-amber-800 dark:text-amber-200 font-mono text-[9px] font-bold tracking-wider uppercase"
          >
            DEMO SMS — NO ACTUAL SMS SENT
          </span>
        </div>

        {transactions.length > 1 && activeTx && (
          <select
            aria-label="Select cash transaction for two-hour welfare check preview"
            value={activeTx.id}
            onChange={(e) => {
              setSelectedTxId(e.target.value);
              setErrorText(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#FAFAF9] dark:bg-[#0B0B0F] border border-[#E7E5E4] dark:border-white/15 text-[11px] text-[#171717] dark:text-zinc-200 font-mono focus:outline-none focus:border-[#EA580C] dark:focus:border-red-500"
          >
            {transactions.slice(0, 15).map((tx) => (
              <option key={tx.id} value={tx.id}>
                {tx.transactionReference} · {tx.workerName} (₹{tx.amountInr.toLocaleString('en-IN')})
                {tx.welfareCheck?.flagRaised ? ' [FLAGGED]' : ''}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Realistic Compact Smartphone Mockup */}
      <div className="w-full max-w-[330px] rounded-[34px] p-[9px] bg-gradient-to-b from-zinc-800 via-zinc-900 to-black dark:from-zinc-700/80 dark:via-zinc-900 dark:to-black shadow-2xl border border-zinc-700/80 dark:border-white/15">
        <div className="rounded-[26px] bg-[#FAFAF9] dark:bg-[#0B0C11] overflow-hidden border border-zinc-200/80 dark:border-white/10 flex flex-col min-h-[410px]">
          {/* Phone Status Bar + Dynamic Island */}
          <div className="px-4 pt-2.5 pb-2 bg-white/90 dark:bg-[#11121A] border-b border-zinc-200/80 dark:border-white/[0.08] flex items-center justify-between text-[10px] font-mono text-zinc-700 dark:text-zinc-300">
            <span className="font-semibold tabular-nums">{formatClockTime(nowMs)}</span>
            <div className="w-16 h-3.5 rounded-full bg-zinc-900 dark:bg-black border border-zinc-700/60" />
            <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
              <Signal className="w-3 h-3" />
              <Wifi className="w-3 h-3" />
              <Battery className="w-3.5 h-3.5" />
            </div>
          </div>

          {/* Messaging App Header */}
          <div className="px-3.5 py-2.5 bg-white dark:bg-[#12131C] border-b border-zinc-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#EA580C]/15 dark:bg-red-500/20 border border-[#EA580C]/35 dark:border-red-500/40 flex items-center justify-center shrink-0">
                <MessageSquareText className="w-3.5 h-3.5 text-[#EA580C] dark:text-red-400" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#171717] dark:text-white truncate">
                  Brithak Bandhu
                </div>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                  Simulated Payer Welfare SMS
                </div>
              </div>
            </div>
            {activeTx && welfare && (
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold border shrink-0 ${
                  welfare.flagRaised
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                    : isNotificationReady
                      ? welfare.demoSimulated
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                      : 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-400/30'
                }`}
              >
                {welfare.flagRaised
                  ? 'FLAGGED'
                  : isNotificationReady
                    ? welfare.demoSimulated
                      ? 'DEMO 2H'
                      : '2H ELAPSED'
                    : 'TIMER ACTIVE'}
              </span>
            )}
          </div>

          {/* Phone Screen Content */}
          <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
            {!activeTx || !welfare ? (
              <div className="my-auto py-8 px-3 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-zinc-200/70 dark:bg-white/[0.06] border border-zinc-300/70 dark:border-white/10 flex items-center justify-center mx-auto">
                  <Clock className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                </div>
                <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  No Active Cash Payment
                </p>
                <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Initiate a cash payment on the left to start the automatic two-hour post-payment
                  welfare check.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  {/* Payment Initiated Receipt Bubble */}
                  <div className="rounded-2xl rounded-tl-sm p-3 bg-white dark:bg-[#161822] border border-zinc-200 dark:border-white/10 shadow-sm space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                      <span>PAYMENT INITIATED</span>
                      <span>{formatDateTime(activeTx.createdAt)}</span>
                    </div>
                    <p className="text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      Cash handover for{' '}
                      <strong className="text-zinc-900 dark:text-white">{activeTx.workerName}</strong>{' '}
                      (₹{activeTx.amountInr.toLocaleString('en-IN')}) at{' '}
                      <strong className="text-zinc-900 dark:text-white">{activeTx.siteName}</strong>.
                    </p>
                    <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                      Ref: {activeTx.transactionReference}
                    </div>
                  </div>

                  {/* PRE-2H STATE: Live Countdown + Optional Demo-Only Simulate Control */}
                  {!isNotificationReady && (
                    <div
                      data-testid="welfare-countdown-card"
                      className="rounded-2xl p-3.5 bg-[#FFF7ED] dark:bg-white/[0.04] border border-[#FED7AA] dark:border-white/10 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#9A3412] dark:text-amber-300">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Welfare Check Scheduled</span>
                        </span>
                        <span className="font-mono text-xs font-bold text-[#EA580C] dark:text-amber-200 tabular-nums">
                          {formatHmsCountdown(remainingSec)}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        A routine post-payment check will appear here two hours after initiation (
                        {formatDateTime(welfare.welfareCheckDueAt)}). Your existing 6-digit handover
                        verification continues normally.
                      </p>

                      {canShowDemoSimulate && (
                        <button
                          type="button"
                          data-testid="welfare-simulate-2h-btn"
                          disabled={simulating}
                          onClick={() => void handleSimulateTwoHours()}
                          className="w-full py-2 px-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] dark:bg-amber-600 dark:hover:bg-amber-500 disabled:opacity-55 text-white text-[11px] font-bold tracking-wide uppercase inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {simulating ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Simulating 2 Hours...</span>
                            </>
                          ) : (
                            <>
                              <FastForward className="w-3.5 h-3.5" />
                              <span>SIMULATE 2 HOURS</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}

                  {/* POST-2H (OR DEMO-SIMULATED) STATE: Exact Simulated SMS Bubble */}
                  {isNotificationReady && (
                    <div
                      data-testid="welfare-sms-notification-bubble"
                      className="rounded-2xl rounded-tl-sm p-3.5 bg-white dark:bg-[#171924] border-2 border-[#FDBA74] dark:border-red-500/45 shadow-md space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#171717] dark:text-white tracking-tight">
                          Brithak Bandhu
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-300">
                          {welfare.demoSimulated ? 'Demo Simulated 2h' : '2h Elapsed'}
                        </span>
                      </div>

                      <div className="space-y-2 text-[11.5px] leading-relaxed text-zinc-800 dark:text-zinc-200">
                        <p>
                          Your reported cash payment of{' '}
                          <strong className="font-mono text-[#171717] dark:text-white">
                            ₹{activeTx.amountInr.toLocaleString('en-IN')}
                          </strong>{' '}
                          for{' '}
                          <strong className="text-[#171717] dark:text-white">
                            {activeTx.workerName}
                          </strong>{' '}
                          at{' '}
                          <strong className="text-[#171717] dark:text-white">
                            {activeTx.siteName}
                          </strong>{' '}
                          was initiated two hours ago.
                        </p>
                        <p>We are conducting a routine payment welfare check.</p>
                        <p className="font-medium text-zinc-900 dark:text-white">
                          If the worker has NOT received the agreed amount, please raise a concern
                          below.
                        </p>
                      </div>

                      {/* Primary Action Button: RAISE A FLAG vs disabled FLAG RAISED */}
                      <div className="pt-1">
                        {!welfare.flagRaised ? (
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              data-testid="welfare-raise-flag-btn"
                              disabled={raisingFlag}
                              onClick={() => void handleRaiseFlag()}
                              className="w-full py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-55 text-white text-xs font-bold tracking-wider uppercase inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                            >
                              {raisingFlag ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Recording Concern...</span>
                                </>
                              ) : (
                                <>
                                  <Flag className="w-3.5 h-3.5" />
                                  <span>RAISE A FLAG</span>
                                </>
                              )}
                            </button>
                            <p className="text-[10px] text-center text-zinc-500 dark:text-zinc-400">
                              If the worker received the cash, no action is needed.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <button
                              type="button"
                              data-testid="welfare-flag-raised-disabled-btn"
                              disabled
                              className="w-full py-2 px-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold tracking-wider uppercase inline-flex items-center justify-center gap-2 cursor-not-allowed"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>FLAG RAISED</span>
                            </button>

                            <div
                              role="status"
                              data-testid="welfare-flag-confirmation"
                              className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                Payment concern successfully recorded. Agnes AI review has been
                                requested.
                              </span>
                            </div>

                            {/* Flag Metadata & Human Review Indicator */}
                            <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-mono">
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-semibold">
                                PAYMENT_CONCERN_RAISED
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-semibold">
                                Human Review Required
                              </span>
                            </div>

                            {/* Official Agnes AI Advisory Review Box */}
                            <div
                              data-testid="welfare-agnes-review-card"
                              className="p-2.5 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#EA580C] dark:text-red-300">
                                  <Bot className="w-3 h-3" />
                                  <span>Agnes AI Review</span>
                                </span>
                                <span className="text-[9px] font-mono text-zinc-500 dark:text-zinc-400">
                                  {welfare.agnesReviewStatus || 'PENDING'}
                                </span>
                              </div>

                              {welfare.agnesReviewStatus === 'COMPLETED' && welfare.agnesSummary ? (
                                <div className="space-y-1.5 text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                  <p>{welfare.agnesSummary}</p>
                                  {welfare.agnesRecommendation && (
                                    <p className="text-[10.5px] text-zinc-600 dark:text-zinc-400 border-t border-zinc-200 dark:border-white/10 pt-1.5">
                                      <strong className="text-zinc-800 dark:text-zinc-200">
                                        Advisory Next Steps:
                                      </strong>{' '}
                                      {welfare.agnesRecommendation}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
                                  Payment concern recorded safely. Agnes AI advisory review is
                                  pending and queued for human review.
                                </p>
                              )}

                              {onOpenAgnesDrawer && (
                                <button
                                  type="button"
                                  onClick={onOpenAgnesDrawer}
                                  className="w-full mt-1 py-1.5 px-2.5 rounded-lg border border-[#EA580C]/40 dark:border-red-500/40 bg-[#FFF7ED] dark:bg-red-500/10 hover:bg-[#FFEDD5] dark:hover:bg-red-500/20 text-[#C2410C] dark:text-red-300 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>Review Flag with Agnes AI</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {errorText && (
                    <div
                      role="alert"
                      className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-[11px] text-rose-700 dark:text-rose-200 flex items-start gap-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{errorText}</span>
                    </div>
                  )}
                </div>

                {/* Bottom Phone Disclaimer */}
                <div className="pt-2 border-t border-zinc-200/80 dark:border-white/[0.08] flex items-center justify-between text-[9.5px] font-mono text-zinc-500 dark:text-zinc-400">
                  <span>Payer-only welfare check</span>
                  <span>No SMS dispatched</span>
                </div>
              </>
            )}
          </div>

          {/* Home Indicator Bar */}
          <div className="py-2 flex justify-center bg-[#FAFAF9] dark:bg-[#0B0C11]">
            <div className="w-24 h-1 rounded-full bg-zinc-400/50 dark:bg-zinc-600/60" />
          </div>
        </div>
      </div>
    </aside>
  );
}
