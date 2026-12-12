import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import {
  confirmCashPaymentApi,
  disputeCashPaymentApi,
  generateTransactionWorkerCodeApi,
  listWorkerCashPaymentsApi,
} from '../services/apiClient';
import type {
  CashPaymentStatus,
  CashPaymentTransactionDto,
  WorkerCashOtpResponse,
} from '../types';

interface WorkerCashVerificationPanelProps {
  workerId: string;
  workerName: string;
  onStatusChanged?: () => void;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCodeCountdown(expiresAt: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatHmsCountdown(remainingSec: number): string {
  const safe = Math.max(0, Math.floor(remainingSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computeReversalRemainingSeconds(
  tx: CashPaymentTransactionDto,
  nowMs: number,
  serverOffsetMs: number,
): number {
  if (!tx.reversalDeadlineAt) return 0;
  const deadlineMs = Date.parse(tx.reversalDeadlineAt);
  if (Number.isNaN(deadlineMs)) return 0;
  return Math.max(0, Math.floor((deadlineMs - (nowMs + serverOffsetMs)) / 1000));
}

function statusBadge(status: CashPaymentStatus): { label: string; className: string } {
  switch (status) {
    case 'PENDING_CASH_HANDOVER':
      return {
        label: 'PENDING CASH HANDOVER',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
      };
    case 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION':
      return {
        label: 'CODE VERIFIED · AWAITING PAYER CONFIRMATION',
        className: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA]',
      };
    case 'PAYER_CONFIRMED_REVERSIBLE':
      return {
        label: 'PAYMENT CONFIRMED · 2H WINDOW ACTIVE',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      };
    case 'REVERSED':
      return {
        label: 'REVERSED BY PAYER',
        className: 'bg-rose-50 text-rose-800 border-rose-300',
      };
    case 'LOCKED':
      return {
        label: 'TRANSACTION LOCKED',
        className: 'bg-sky-50 text-sky-900 border-sky-300',
      };
    case 'CONFIRMED':
      return {
        label: 'CONFIRMED',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      };
    case 'DISPUTED':
      return {
        label: 'DISPUTED',
        className: 'bg-rose-50 text-rose-800 border-rose-300',
      };
    case 'CANCELLED':
      return {
        label: 'CANCELLED',
        className: 'bg-zinc-100 text-zinc-600 border-zinc-300',
      };
    case 'NO_RESPONSE':
      return {
        label: 'NO RESPONSE',
        className: 'bg-zinc-100 text-zinc-700 border-zinc-300',
      };
    default:
      return {
        label: 'AWAITING RESPONSE',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
      };
  }
}

export function WorkerCashVerificationPanel({
  workerId,
  workerName,
  onStatusChanged,
}: WorkerCashVerificationPanelProps) {
  const [transactions, setTransactions] = useState<CashPaymentTransactionDto[]>([]);
  const [isDemoLedger, setIsDemoLedger] = useState(false);
  const [loadingTx, setLoadingTx] = useState(true);

  // Per-transaction generated 6-digit handover codes (strictly string, preserving leading zeros)
  const [issuedCodesByTx, setIssuedCodesByTx] = useState<Record<string, WorkerCashOtpResponse>>({});
  const [generatingTxId, setGeneratingTxId] = useState<string | null>(null);
  const [copiedTxId, setCopiedTxId] = useState<string | null>(null);

  // Legacy Stage-2 confirm/dispute controls for older AWAITING_WORKER_CONFIRMATION records
  const [busyTxId, setBusyTxId] = useState<string | null>(null);
  const [disputeOpenId, setDisputeOpenId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const expiryReloadedRef = useRef<Set<string>>(new Set());

  const loadCashState = useCallback(
    async (silent = false) => {
      if (!workerId) {
        setLoadingTx(false);
        return;
      }
      if (!silent) setLoadingTx(true);
      try {
        const txRes = await listWorkerCashPaymentsApi(workerId);
        setTransactions(txRes.transactions);
        setIsDemoLedger(Boolean(txRes.isDemo));
        const serverIso = txRes.transactions[0]?.serverTime;
        if (serverIso) {
          const parsed = Date.parse(serverIso);
          if (!Number.isNaN(parsed)) {
            setServerOffsetMs(parsed - Date.now());
          }
        }
      } catch (err) {
        if (!silent) {
          setFeedback({
            type: 'err',
            text: err instanceof Error ? err.message : 'Unable to load cash payment verification records.',
          });
        }
      } finally {
        if (!silent) setLoadingTx(false);
      }
    },
    [workerId],
  );

  useEffect(() => {
    setDisputeOpenId(null);
    setDisputeReason('');
    setFeedback(null);
    void loadCashState();
  }, [loadCashState]);

  const reversibleTxs = transactions.filter((t) => t.status === 'PAYER_CONFIRMED_REVERSIBLE');

  useEffect(() => {
    const hasLiveTimer =
      Object.keys(issuedCodesByTx).length > 0 ||
      transactions.some((tx) => tx.hasActiveCode && tx.activeCodeExpiresAt) ||
      reversibleTxs.length > 0;
    if (!hasLiveTimer) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      for (const tx of reversibleTxs) {
        const rem = computeReversalRemainingSeconds(tx, current, serverOffsetMs);
        if (rem <= 0 && !expiryReloadedRef.current.has(tx.id)) {
          expiryReloadedRef.current.add(tx.id);
          void loadCashState(true);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [issuedCodesByTx, transactions, reversibleTxs, serverOffsetMs, loadCashState]);

  // Background 15-second sync while active transactions are open
  useEffect(() => {
    const hasActive = transactions.some(
      (t) =>
        t.status === 'PENDING_CASH_HANDOVER' ||
        t.status === 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION' ||
        t.status === 'PAYER_CONFIRMED_REVERSIBLE',
    );
    if (!hasActive) return;
    const poll = window.setInterval(() => {
      void loadCashState(true);
    }, 15_000);
    return () => window.clearInterval(poll);
  }, [transactions, loadCashState]);

  const handleGenerateCodeForTransaction = async (tx: CashPaymentTransactionDto) => {
    if (generatingTxId) return;
    setGeneratingTxId(tx.id);
    setFeedback(null);
    setCopiedTxId(null);
    try {
      const res = await generateTransactionWorkerCodeApi(tx.id, tx.workerId);
      setIssuedCodesByTx((prev) => ({ ...prev, [tx.id]: res }));
      setFeedback({
        type: 'ok',
        text: `Your six-digit cash handover code has been generated. Share it in person with ${tx.payerName} (${tx.payerRole === 'contractor' ? 'Contractor' : 'Builder'}) for ${tx.transactionReference}. Generating this code does not confirm payment.`,
      });
      await loadCashState(true);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to generate 6-digit cash handover code.',
      });
    } finally {
      setGeneratingTxId(null);
    }
  };

  const handleCopyCode = async (txId: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedTxId(txId);
      window.setTimeout(() => setCopiedTxId(null), 2000);
    } catch {
      // Clipboard unavailable in restricted frame
    }
  };

  const handleConfirm = async (tx: CashPaymentTransactionDto) => {
    if (busyTxId) return;
    setBusyTxId(tx.id);
    setFeedback(null);
    try {
      const res = await confirmCashPaymentApi(tx.id, tx.workerId);
      setFeedback({ type: 'ok', text: res.message });
      await loadCashState();
      onStatusChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to confirm cash payment.',
      });
    } finally {
      setBusyTxId(null);
    }
  };

  const handleSubmitDispute = async (tx: CashPaymentTransactionDto) => {
    if (busyTxId) return;
    const trimmed =
      disputeReason.trim() ||
      'Worker reported that the recorded cash wage payment was not received.';
    setBusyTxId(tx.id);
    setFeedback(null);
    try {
      const res = await disputeCashPaymentApi(tx.id, trimmed, tx.workerId);
      setDisputeOpenId(null);
      setDisputeReason('');
      setFeedback({ type: 'ok', text: res.message });
      await loadCashState();
      onStatusChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit payment dispute.',
      });
    } finally {
      setBusyTxId(null);
    }
  };

  const pendingCodeRequests = transactions.filter((t) => t.status === 'PENDING_CASH_HANDOVER');
  const trackedAndHistory = transactions.filter((t) => t.status !== 'PENDING_CASH_HANDOVER');

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Stage 2: Pending Cash Handover Requests Requiring Worker's 6-Digit Code */}
      <section className="p-6 rounded-2xl bb-glass-light-elevated border border-zinc-900/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA580C]">
              <KeyRound className="w-3.5 h-3.5" />
              <span>In-Person Cash Handover · Worker Handover Codes</span>
              {isDemoLedger && (
                <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-mono text-[10px]">
                  DEMO ISOLATED
                </span>
              )}
            </div>
            <h2 className="font-display text-xl font-bold text-zinc-950">
              Pending Cash Handover Requests
              {pendingCodeRequests.length > 0 && (
                <span className="ml-2 font-mono text-sm font-semibold text-[#EA580C]">
                  ({pendingCodeRequests.length} awaiting code)
                </span>
              )}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 max-w-2xl">
              When your Builder or Contractor initiates a cash payment for <strong>{workerName}</strong>,
              generate a 6-digit cash handover code below and share it in person. Generating or
              sharing the code verifies handover only — the payer must explicitly confirm the
              payment afterwards, starting a two-hour decision window.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCashState()}
            disabled={loadingTx}
            className="px-3 py-2 rounded-lg border border-zinc-900/15 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer self-start shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTx ? 'animate-spin' : ''}`} />
            <span>Refresh Requests</span>
          </button>
        </div>

        {loadingTx ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            <span>Checking for pending cash payment requests...</span>
          </div>
        ) : pendingCodeRequests.length === 0 ? (
          <div className="p-5 rounded-xl bg-zinc-950/[0.03] border border-zinc-900/10 text-xs sm:text-sm text-zinc-600">
            No pending cash handover requests right now. When your Builder or Contractor clicks{' '}
            <strong className="text-zinc-900">Pay by Cash</strong> for your wages, the payment card
            will appear here so you can generate your 6-digit cash handover code.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingCodeRequests.map((tx) => {
              const issued = issuedCodesByTx[tx.id];
              const isGenerating = generatingTxId === tx.id;
              const issuedExpired = issued ? new Date(issued.expiresAt).getTime() <= nowMs : false;
              const serverActiveExpiry =
                tx.hasActiveCode && tx.activeCodeExpiresAt ? tx.activeCodeExpiresAt : null;
              const serverExpired = serverActiveExpiry
                ? new Date(serverActiveExpiry).getTime() <= nowMs
                : true;
              const payerRoleLabel = tx.payerRole === 'contractor' ? 'Contractor' : 'Builder';

              return (
                <article
                  key={tx.id}
                  data-testid={`worker-pending-cash-${tx.id}`}
                  className="p-5 rounded-xl bg-amber-50/50 border-2 border-amber-300/80 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-900 bg-white px-2 py-0.5 rounded border border-zinc-200">
                          {tx.transactionReference}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">ID: {tx.id}</span>
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded border bg-amber-100 text-amber-900 border-amber-300">
                          PENDING CASH HANDOVER
                        </span>
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-900 text-white">
                          {payerRoleLabel.toUpperCase()}
                        </span>
                        {tx.isDemo && (
                          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-200 text-amber-950">
                            DEMO
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-zinc-950">
                        {tx.siteName} · Initiated by {tx.payerName} ({payerRoleLabel})
                      </h3>
                      <div className="text-xs text-zinc-600">
                        Requested: {formatDateTime(tx.createdAt)} · Worker: <strong>{tx.workerName}</strong>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <div className="font-mono text-2xl font-extrabold text-zinc-950 tabular-nums">
                        ₹{tx.amountInr.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-zinc-500">Cash Wage Amount</div>
                    </div>
                  </div>

                  {issued && !issuedExpired ? (
                    <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#FED7AA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-zinc-900">
                          Your six-digit cash handover code has been generated.
                        </div>
                        <div className="text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                          Share This 6-Digit Handover Code With {tx.payerName} ({payerRoleLabel})
                        </div>
                        <div
                          data-testid={`worker-cash-code-${tx.id}`}
                          className="font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.28em] text-zinc-950 select-all"
                        >
                          {issued.code}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 pt-1">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#EA580C]">
                            <Clock className="w-3.5 h-3.5" />
                            Expires in {formatCodeCountdown(issued.expiresAt, nowMs)}
                          </span>
                          <span>·</span>
                          <span>Single-use · Bound exclusively to {tx.transactionReference}</span>
                        </div>
                        <p className="text-[11px] text-zinc-500 pt-0.5">
                          Payment is NOT confirmed yet. After {tx.payerName} verifies this code, they must explicitly confirm the cash payment.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(tx.id, issued.code)}
                          className="px-3.5 py-2 rounded-lg border border-zinc-900/15 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedTxId === tx.id ? 'Copied' : 'Copy Code'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => void handleGenerateCodeForTransaction(tx)}
                          className="px-3.5 py-2 rounded-lg border border-[#FED7AA] bg-[#FFF7ED] hover:bg-[#FFEDD5] text-xs font-medium text-[#9A3412] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {isGenerating ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>Regenerate</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-amber-300/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-zinc-700 space-y-0.5">
                        {serverActiveExpiry && !serverExpired ? (
                          <p>
                            <strong>Your six-digit cash handover code has been generated</strong>{' '}
                            (expires in{' '}
                            <strong className="font-mono text-[#EA580C]">
                              {formatCodeCountdown(serverActiveExpiry, nowMs)}
                            </strong>
                            ). For security, codes are stored as salted hashes — click the button to
                            generate a fresh visible 6-digit code.
                          </p>
                        ) : (
                          <p>
                            Click <strong className="text-zinc-950">GENERATE 6-DIGIT CODE</strong>{' '}
                            to create a cash handover code for ₹
                            {tx.amountInr.toLocaleString('en-IN')} from {tx.payerName}.
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        data-testid={`generate-worker-code-btn-${tx.id}`}
                        disabled={isGenerating}
                        onClick={() => void handleGenerateCodeForTransaction(tx)}
                        className="px-4 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-55 text-white text-xs sm:text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
                      >
                        {isGenerating ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Generating...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-4 h-4" />
                            <span>
                              {serverActiveExpiry && !serverExpired
                                ? 'GENERATE NEW 6-DIGIT CODE'
                                : 'GENERATE 6-DIGIT CODE'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Cash Payment Status & Shared Ledger History */}
      <section className="p-6 rounded-2xl bb-glass-light-elevated border border-zinc-900/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
              <Banknote className="w-3.5 h-3.5 text-emerald-700" />
              <span>Shared Cash Wage Ledger</span>
            </div>
            <h2 className="font-display text-xl font-bold text-zinc-950 mt-0.5">
              Cash Payment Status &amp; History ({trackedAndHistory.length})
            </h2>
            <p className="text-xs text-zinc-600 mt-0.5">
              Tracks handover code verification, explicit payer confirmation, active two-hour
              decision windows, reversals, and permanently locked records.
            </p>
          </div>
        </div>

        {loadingTx ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            <span>Loading cash payment history...</span>
          </div>
        ) : trackedAndHistory.length === 0 ? (
          <div className="py-4 text-sm text-zinc-600">
            No verified, confirmed, reversed, or locked cash payments yet.
          </div>
        ) : (
          <div className="space-y-4">
            {trackedAndHistory.map((tx) => {
              const badge = statusBadge(tx.status);
              const isAwaitingStage2 = tx.status === 'AWAITING_WORKER_CONFIRMATION';
              const isBusy = busyTxId === tx.id;
              const payerRoleLabel = tx.payerRole === 'contractor' ? 'Contractor' : 'Builder';
              const remainingSec =
                tx.status === 'PAYER_CONFIRMED_REVERSIBLE'
                  ? computeReversalRemainingSeconds(tx, nowMs, serverOffsetMs)
                  : 0;

              return (
                <article
                  key={tx.id}
                  data-testid={`worker-history-cash-${tx.id}`}
                  className={`p-5 rounded-xl border space-y-4 transition-colors ${
                    isAwaitingStage2
                      ? 'bg-amber-50/40 border-amber-300/80'
                      : tx.status === 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION'
                        ? 'bg-[#FFF7ED]/70 border-[#FED7AA]'
                        : tx.status === 'DISPUTED' || tx.status === 'REVERSED'
                          ? 'bg-rose-50/40 border-rose-200'
                          : tx.status === 'PAYER_CONFIRMED_REVERSIBLE' || tx.status === 'CONFIRMED'
                            ? 'bg-emerald-50/35 border-emerald-200'
                            : tx.status === 'LOCKED'
                              ? 'bg-sky-50/40 border-sky-200'
                              : 'bg-white border-zinc-900/10'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-900 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                          {tx.transactionReference}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">ID: {tx.id}</span>
                        <span
                          className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-900 text-white">
                          {payerRoleLabel.toUpperCase()} · {tx.paymentMethod}
                        </span>
                        {tx.isDemo && (
                          <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            DEMO
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-zinc-950">
                        {tx.siteName} · {tx.payerName} ({payerRoleLabel})
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                        <span>Initiated: {formatDateTime(tx.createdAt)}</span>
                        {tx.codeVerifiedAt && (
                          <span>Code Verified: {formatDateTime(tx.codeVerifiedAt)}</span>
                        )}
                        {tx.payerConfirmedAt && (
                          <span>Payer Confirmed: {formatDateTime(tx.payerConfirmedAt)}</span>
                        )}
                        {tx.reversedAt && (
                          <span>Reversed: {formatDateTime(tx.reversedAt)}</span>
                        )}
                        {tx.lockedAt && <span>Locked: {formatDateTime(tx.lockedAt)}</span>}
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <div className="font-mono text-2xl font-extrabold text-zinc-950 tabular-nums">
                        ₹{tx.amountInr.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-zinc-500">Cash Handover Amount</div>
                    </div>
                  </div>

                  {/* EXACT SECTION 5 WORDING — Stage B: Code Verified, Awaiting Payer Confirmation */}
                  {tx.status === 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION' && (
                    <div className="pt-2 border-t border-[#FED7AA] text-xs text-[#9A3412] flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#EA580C] shrink-0" />
                      <span>
                        Your cash handover code has been verified by the payer. Awaiting payer
                        confirmation.
                      </span>
                    </div>
                  )}

                  {/* EXACT SECTION 5 WORDING — Stage C: Payer Explicitly Confirmed (2-Hour Window Active) */}
                  {tx.status === 'PAYER_CONFIRMED_REVERSIBLE' && (
                    <div className="pt-2 border-t border-emerald-200/80 text-xs text-emerald-950 space-y-1">
                      <div className="flex items-center gap-2 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>
                          The {payerRoleLabel} has confirmed the cash payment. The two-hour decision
                          window is active.
                        </span>
                      </div>
                      <div className="pl-6 font-mono text-[11px] text-emerald-800 flex flex-wrap gap-x-4 gap-y-1">
                        <span>Decision window remaining: {formatHmsCountdown(remainingSec)}</span>
                        <span>Locks at: {formatDateTime(tx.reversalDeadlineAt)}</span>
                      </div>
                    </div>
                  )}

                  {/* EXACT SECTION 5 WORDING — Stage D: Payer Reversed Confirmation */}
                  {tx.status === 'REVERSED' && (
                    <div className="pt-2 border-t border-rose-200 text-xs text-rose-900 space-y-1">
                      <div className="flex items-center gap-2 font-semibold">
                        <RotateCcw className="w-4 h-4 text-rose-700 shrink-0" />
                        <span>The payer reversed the cash payment confirmation.</span>
                      </div>
                      {tx.reversalReason && (
                        <p className="text-rose-800 pl-6">Reason: {tx.reversalReason}</p>
                      )}
                    </div>
                  )}

                  {/* EXACT SECTION 5 WORDING — Stage E: Automatically Locked After 2 Hours */}
                  {tx.status === 'LOCKED' && (
                    <div className="pt-2 border-t border-sky-200 text-xs text-sky-950 flex items-center gap-2 font-medium">
                      <Lock className="w-4 h-4 text-sky-700 shrink-0" />
                      <span>
                        The payer&apos;s two-hour decision window has expired. This transaction is now
                        locked.
                      </span>
                    </div>
                  )}

                  {/* Legacy Stage-2 Confirmation / Dispute UI (only for legacy AWAITING_WORKER_CONFIRMATION records) */}
                  {isAwaitingStage2 && (
                    <div className="pt-3 border-t border-zinc-900/10 space-y-3">
                      <p className="text-xs font-medium text-zinc-800">
                        Did you physically receive{' '}
                        <strong className="font-mono">₹{tx.amountInr.toLocaleString('en-IN')}</strong>{' '}
                        in cash from <strong>{tx.payerName}</strong>?
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirm(tx)}
                          className="flex-1 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-55 text-white text-xs sm:text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>YES, I RECEIVED THE PAYMENT</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setDisputeOpenId(disputeOpenId === tx.id ? null : tx.id);
                            setDisputeReason('');
                          }}
                          className="flex-1 py-2.5 px-4 bg-rose-700 hover:bg-rose-800 disabled:opacity-55 text-white text-xs sm:text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <MessageSquareWarning className="w-4 h-4" />
                          <span>NO, I DID NOT RECEIVE THE PAYMENT</span>
                        </button>
                      </div>

                      {disputeOpenId === tx.id && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                          <label
                            htmlFor={`dispute-reason-${tx.id}`}
                            className="block text-xs font-semibold text-rose-950"
                          >
                            Explain what happened (optional — opens an Admin-monitored dispute):
                          </label>
                          <textarea
                            id={`dispute-reason-${tx.id}`}
                            rows={2}
                            value={disputeReason}
                            onChange={(e) => setDisputeReason(e.target.value)}
                            placeholder="Example: Payer recorded a cash payment but has not handed over the cash yet."
                            className="w-full px-3 py-2 bg-white border border-rose-300 rounded-lg text-xs text-zinc-900 focus:outline-none focus:border-rose-600"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDisputeOpenId(null)}
                              className="px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSubmitDispute(tx)}
                              className="px-4 py-1.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-55 text-white text-xs font-bold rounded-lg cursor-pointer"
                            >
                              {isBusy ? 'Submitting Dispute...' : 'Confirm & Open Dispute'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Legacy Stage-2 Confirmed Only (when worker explicitly answered RECEIVED) */}
                  {tx.status === 'CONFIRMED' && tx.workerConfirmedAt && tx.workerResponse === 'RECEIVED' && (
                    <div className="pt-2 border-t border-emerald-200/80 text-xs text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Receipt confirmed on{' '}
                        <strong>{formatDateTime(tx.workerConfirmedAt)}</strong>.
                      </span>
                    </div>
                  )}

                  {tx.status === 'DISPUTED' && (
                    <div className="pt-2 border-t border-rose-200 text-xs text-rose-900 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                        <span>
                          Dispute Logged ({tx.disputeStatus || 'OPEN'}) on{' '}
                          {formatDateTime(tx.workerConfirmedAt || tx.updatedAt)} — Admin &amp;{' '}
                          {payerRoleLabel} alerted.
                        </span>
                      </div>
                      {tx.disputeReason && (
                        <p className="text-rose-800 pl-5">Reason: {tx.disputeReason}</p>
                      )}
                    </div>
                  )}

                  {tx.status === 'CANCELLED' && (
                    <div className="pt-2 border-t border-zinc-200 text-xs text-zinc-600">
                      Cancelled by {payerRoleLabel.toLowerCase()} before payer confirmation.
                    </div>
                  )}

                  {tx.status === 'NO_RESPONSE' && (
                    <div className="pt-2 border-t border-zinc-200 text-xs text-zinc-700">
                      Response window expired without confirmation. Marked <strong>NO_RESPONSE</strong>{' '}
                      (never auto-confirmed).
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
