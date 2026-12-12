import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  cancelPendingCashPaymentRequestApi,
  confirmCashPaymentByPayerApi,
  createPendingCashPaymentRequestApi,
  listPayerCashPaymentsApi,
  reverseCashPaymentConfirmationApi,
  verifyTransactionWorkerCodeApi,
} from '../services/apiClient';
import { OtpDigitInput } from './ui/OtpDigitInput';
import type {
  AttendanceRecord,
  CashPaymentPayerRole,
  CashPaymentStatus,
  CashPaymentTransactionDto,
  PaymentRecord,
  ProjectRecord,
  SiteAssignment,
} from '../types';

interface BuilderCashPaymentPanelProps {
  activeUid: string;
  builderName: string;
  payerRole?: CashPaymentPayerRole;
  defaultPhone?: string;
  canSwitchDemoPersonas: boolean;
  projects: ProjectRecord[];
  assignments: SiteAssignment[];
  attendance?: AttendanceRecord[];
  payments?: PaymentRecord[];
}

interface WorkerChoice {
  key: string;
  workerId: string;
  workerName: string;
  siteId: string;
  siteName: string;
  suggestedWageInr: number;
  outstandingWageInr: number;
  trade: string;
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

function formatHmsCountdown(remainingSec: number): string {
  const safe = Math.max(0, Math.floor(remainingSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computeRemainingSeconds(
  tx: CashPaymentTransactionDto,
  nowMs: number,
  serverOffsetMs: number,
): number {
  if (!tx.reversalDeadlineAt) return 0;
  const deadlineMs = Date.parse(tx.reversalDeadlineAt);
  if (Number.isNaN(deadlineMs)) return 0;
  const serverNowMs = nowMs + serverOffsetMs;
  return Math.max(0, Math.floor((deadlineMs - serverNowMs) / 1000));
}

function formatStatusLabel(status: CashPaymentStatus): string {
  switch (status) {
    case 'PENDING_CASH_HANDOVER':
      return 'PENDING CASH HANDOVER';
    case 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION':
      return 'CODE VERIFIED · AWAITING PAYER CONFIRMATION';
    case 'PAYER_CONFIRMED_REVERSIBLE':
      return 'PAYMENT CONFIRMED (2H REVERSIBLE)';
    case 'REVERSED':
      return 'REVERSED';
    case 'LOCKED':
      return 'LOCKED';
    case 'AWAITING_WORKER_CONFIRMATION':
      return 'AWAITING CONFIRMATION';
    case 'CONFIRMED':
      return 'CONFIRMED';
    case 'DISPUTED':
      return 'DISPUTED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'NO_RESPONSE':
      return 'NO RESPONSE';
    default:
      return status;
  }
}

function statusPillClass(status: CashPaymentStatus): string {
  switch (status) {
    case 'PAYER_CONFIRMED_REVERSIBLE':
    case 'CONFIRMED':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';
    case 'LOCKED':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35';
    case 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION':
      return 'bg-[#FFF7ED] dark:bg-red-500/15 text-[#9A3412] dark:text-red-300 border-[#FED7AA] dark:border-red-500/35';
    case 'REVERSED':
    case 'DISPUTED':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35';
    case 'CANCELLED':
    case 'EXPIRED':
    case 'NO_RESPONSE':
      return 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/35';
    default:
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35';
  }
}

function createIdempotencyKey(role: CashPaymentPayerRole): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cash_${role}_${crypto.randomUUID()}`;
  }
  return `cash_${role}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function BuilderCashPaymentPanel({
  activeUid,
  builderName,
  payerRole = 'builder',
  canSwitchDemoPersonas,
  projects,
  assignments,
  attendance = [],
  payments = [],
}: BuilderCashPaymentPanelProps) {
  const roleLabel = payerRole === 'contractor' ? 'Contractor' : 'Builder';

  // Shared payer cash payment history (Builder or Contractor)
  const [transactions, setTransactions] = useState<CashPaymentTransactionDto[]>([]);
  const [isDemoLedger, setIsDemoLedger] = useState(false);
  const [loadingTx, setLoadingTx] = useState(true);
  const [creatingRequest, setCreatingRequest] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Server-synced clock offset so countdowns never rely purely on a skewed browser clock
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiryReloadedRef = useRef<Set<string>>(new Set());

  // Per-transaction Stage 3 6-digit code entry & error state
  const [codeInputs, setCodeInputs] = useState<Record<string, string>>({});
  const [verifyingTxId, setVerifyingTxId] = useState<string | null>(null);
  const [cancellingTxId, setCancellingTxId] = useState<string | null>(null);
  const [txErrors, setTxErrors] = useState<Record<string, string>>({});

  // Stage 4 explicit confirmation modal state
  const [confirmPromptTx, setConfirmPromptTx] = useState<CashPaymentTransactionDto | null>(null);
  const [confirmingTxId, setConfirmingTxId] = useState<string | null>(null);

  // Two-hour reversal confirmation modal state
  const [reversePromptTx, setReversePromptTx] = useState<CashPaymentTransactionDto | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversingTxId, setReversingTxId] = useState<string | null>(null);

  const confirmedCashByWorker = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (
        tx.status === 'PAYER_CONFIRMED_REVERSIBLE' ||
        tx.status === 'LOCKED' ||
        tx.status === 'CONFIRMED'
      ) {
        map.set(tx.workerId, (map.get(tx.workerId) || 0) + tx.amountInr);
      }
    }
    return map;
  }, [transactions]);

  const workerChoices = useMemo<WorkerChoice[]>(() => {
    const list: WorkerChoice[] = [];
    const seenIds = new Set<string>();

    const computeOutstanding = (workerId: string, fallbackDaily: number): number => {
      const earned = attendance
        .filter((a) => a.workerId === workerId)
        .reduce((sum, a) => sum + (a.wageEarnedInr || 0), 0);
      const digitalPaid = payments
        .filter((p) => p.workerId === workerId && p.status === 'Successful')
        .reduce((sum, p) => sum + (p.amountInr || 0), 0);
      const cashPaid = confirmedCashByWorker.get(workerId) || 0;
      if (earned > 0) {
        return Math.max(0, Math.round(earned - digitalPaid - cashPaid));
      }
      return Math.max(0, Math.round(fallbackDaily - cashPaid));
    };

    if (canSwitchDemoPersonas && activeUid) {
      const skilledAssignment = assignments.find((a) => !/dihadi/i.test(a.trade));
      const dihadiAssignment = assignments.find((a) => /dihadi/i.test(a.trade));
      const primarySite = projects[0];
      const skilledId = `${activeUid}::skilled`;
      const dihadiId = `${activeUid}::dihadi`;
      const skilledDaily = skilledAssignment?.dailyWageInr || 950;
      const dihadiDaily = dihadiAssignment?.dailyWageInr || 650;

      list.push({
        key: skilledId,
        workerId: skilledId,
        workerName: skilledAssignment?.workerName || 'Ramesh Kumar (Skilled Mason)',
        siteId: skilledAssignment?.projectId || primarySite?.id || 'site-horizon-towers',
        siteName: skilledAssignment?.projectName || primarySite?.name || 'Horizon Heights Tower B',
        suggestedWageInr: skilledDaily,
        outstandingWageInr: computeOutstanding(skilledId, skilledDaily * 2),
        trade: skilledAssignment?.trade || 'Master Mason',
      });
      seenIds.add(skilledId);

      list.push({
        key: dihadiId,
        workerId: dihadiId,
        workerName: dihadiAssignment?.workerName || 'Babu Lal (Profile-Less Dihadi)',
        siteId: dihadiAssignment?.projectId || primarySite?.id || 'site-horizon-towers',
        siteName: dihadiAssignment?.projectName || primarySite?.name || 'Horizon Heights Tower B',
        suggestedWageInr: dihadiDaily,
        outstandingWageInr: computeOutstanding(dihadiId, dihadiDaily * 2),
        trade: dihadiAssignment?.trade || 'General Dihadi',
      });
      seenIds.add(dihadiId);
    }

    for (const a of assignments) {
      if (!a.workerId) continue;
      if (canSwitchDemoPersonas && a.workerId === activeUid) continue;
      if (seenIds.has(a.workerId)) continue;
      seenIds.add(a.workerId);
      const daily = a.dailyWageInr || 850;
      list.push({
        key: a.id,
        workerId: a.workerId,
        workerName: a.workerName,
        siteId: a.projectId,
        siteName: a.projectName,
        suggestedWageInr: daily,
        outstandingWageInr: computeOutstanding(a.workerId, daily),
        trade: a.trade,
      });
    }

    if (list.length === 0 && activeUid) {
      list.push({
        key: activeUid,
        workerId: activeUid,
        workerName: 'Assigned Site Worker',
        siteId: projects[0]?.id || 'site-primary',
        siteName: projects[0]?.name || 'Primary Construction Site',
        suggestedWageInr: 850,
        outstandingWageInr: 850,
        trade: 'Site Workforce',
      });
    }

    return list;
  }, [activeUid, assignments, attendance, canSwitchDemoPersonas, confirmedCashByWorker, payments, projects]);

  const [selectedKey, setSelectedKey] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('950');
  const [siteNameOverride, setSiteNameOverride] = useState<string>('');

  useEffect(() => {
    if (workerChoices.length > 0 && !workerChoices.some((w) => w.key === selectedKey)) {
      const first = workerChoices[0];
      setSelectedKey(first.key);
      setAmountInput(String(first.outstandingWageInr > 0 ? first.outstandingWageInr : first.suggestedWageInr));
      setSiteNameOverride(first.siteName);
    }
  }, [workerChoices, selectedKey]);

  const selectedWorker = useMemo(
    () => workerChoices.find((w) => w.key === selectedKey) || workerChoices[0] || null,
    [workerChoices, selectedKey],
  );

  const loadPayerTransactions = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingTx(true);
      try {
        const res = await listPayerCashPaymentsApi(payerRole);
        setTransactions(res.transactions);
        setIsDemoLedger(Boolean(res.isDemo));
        const serverIso = res.transactions[0]?.serverTime;
        if (serverIso) {
          const parsed = Date.parse(serverIso);
          if (!Number.isNaN(parsed)) {
            setServerOffsetMs(parsed - Date.now());
          }
        }
      } catch (err) {
        if (!silent) {
          setBanner({
            type: 'err',
            text: err instanceof Error ? err.message : 'Unable to load cash payment records.',
          });
        }
      } finally {
        if (!silent) setLoadingTx(false);
      }
    },
    [payerRole],
  );

  useEffect(() => {
    void loadPayerTransactions();
  }, [loadPayerTransactions]);

  const pendingHandoverRequests = useMemo(
    () => transactions.filter((t) => t.status === 'PENDING_CASH_HANDOVER'),
    [transactions],
  );

  const awaitingExplicitConfirm = useMemo(
    () =>
      transactions.filter(
        (t) => t.status === 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION',
      ),
    [transactions],
  );

  const reversibleConfirmed = useMemo(
    () => transactions.filter((t) => t.status === 'PAYER_CONFIRMED_REVERSIBLE'),
    [transactions],
  );

  // 1-second timer for active 2-hour decision windows + automatic backend sync on expiration
  useEffect(() => {
    if (reversibleConfirmed.length === 0) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      for (const tx of reversibleConfirmed) {
        const rem = computeRemainingSeconds(tx, current, serverOffsetMs);
        if (rem <= 0 && !expiryReloadedRef.current.has(tx.id)) {
          expiryReloadedRef.current.add(tx.id);
          void loadPayerTransactions(true);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [reversibleConfirmed, serverOffsetMs, loadPayerTransactions]);

  // Background 15-second sync while active transactions exist
  useEffect(() => {
    const hasActive =
      pendingHandoverRequests.length > 0 ||
      awaitingExplicitConfirm.length > 0 ||
      reversibleConfirmed.length > 0;
    if (!hasActive) return;
    const poll = window.setInterval(() => {
      void loadPayerTransactions(true);
    }, 15_000);
    return () => window.clearInterval(poll);
  }, [
    pendingHandoverRequests.length,
    awaitingExplicitConfirm.length,
    reversibleConfirmed.length,
    loadPayerTransactions,
  ]);

  const handleCreatePendingRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingRequest) return;
    setBanner(null);

    const amount = Number(amountInput);
    if (!selectedWorker) {
      setBanner({ type: 'err', text: 'Select a worker before initiating cash payment.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 1 || amount > 500_000) {
      setBanner({ type: 'err', text: 'Enter a valid cash amount between ₹1 and ₹5,00,000.' });
      return;
    }

    setCreatingRequest(true);
    try {
      const res = await createPendingCashPaymentRequestApi({
        workerId: selectedWorker.workerId,
        workerName: selectedWorker.workerName,
        payerRole,
        payerName: builderName,
        siteId: selectedWorker.siteId,
        siteName: siteNameOverride.trim() || selectedWorker.siteName,
        amountInr: amount,
        idempotencyKey: createIdempotencyKey(payerRole),
      });
      setBanner({
        type: 'ok',
        text: `${res.message} Transaction ID: ${res.transaction.id} (${res.transaction.transactionReference}). Ask ${selectedWorker.workerName} to generate their 6-digit cash handover code on their Worker Portal.`,
      });
      await loadPayerTransactions();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to create cash payment request.',
      });
    } finally {
      setCreatingRequest(false);
    }
  };

  // Stage 3: Verify 6-digit code ONLY (NEVER confirms payment!)
  const handleVerifyWorkerCode = async (tx: CashPaymentTransactionDto) => {
    const code = (codeInputs[tx.id] || '').trim();
    if (!/^\d{6}$/.test(code) || verifyingTxId) return;

    setVerifyingTxId(tx.id);
    setTxErrors((prev) => {
      const next = { ...prev };
      delete next[tx.id];
      return next;
    });
    setBanner(null);

    try {
      const res = await verifyTransactionWorkerCodeApi(tx.id, {
        code,
        payerRole,
        payerName: builderName,
        workerId: tx.workerId,
      });
      setCodeInputs((prev) => {
        const next = { ...prev };
        delete next[tx.id];
        return next;
      });
      setBanner({
        type: 'ok',
        text: `Code verified for ${res.transaction.transactionReference} (${res.transaction.id}). Payment is NOT confirmed yet — click CONFIRM CASH PAYMENT in Stage 4 below to start the two-hour decision window.`,
      });
      await loadPayerTransactions();
    } catch (err) {
      setTxErrors((prev) => ({
        ...prev,
        [tx.id]: err instanceof Error ? err.message : 'Verification failed. Check the 6-digit code.',
      }));
    } finally {
      setVerifyingTxId(null);
    }
  };

  // Stage 4: Explicit Payer Confirmation -> starts server-side 2-hour reversible window
  const handleExecutePayerConfirmation = async () => {
    if (!confirmPromptTx || confirmingTxId) return;
    const tx = confirmPromptTx;
    setConfirmingTxId(tx.id);
    setBanner(null);
    try {
      const res = await confirmCashPaymentByPayerApi(tx.id, {
        payerRole,
        payerName: builderName,
      });
      setConfirmPromptTx(null);
      setBanner({
        type: 'ok',
        text: `Cash payment confirmed for ${res.transaction.transactionReference} (${res.transaction.id}). A two-hour decision window is now active until ${formatDateTime(res.transaction.reversalDeadlineAt)}.`,
      });
      await loadPayerTransactions();
    } catch (err) {
      setConfirmPromptTx(null);
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to confirm cash payment.',
      });
    } finally {
      setConfirmingTxId(null);
    }
  };

  // Two-Hour Window: Explicit Payer Reversal
  const handleExecuteReversal = async () => {
    if (!reversePromptTx || reversingTxId) return;
    const tx = reversePromptTx;
    setReversingTxId(tx.id);
    setBanner(null);
    try {
      const res = await reverseCashPaymentConfirmationApi(tx.id, {
        payerRole,
        payerName: builderName,
        reason: reverseReason.trim() || undefined,
      });
      setReversePromptTx(null);
      setReverseReason('');
      setBanner({
        type: 'ok',
        text: `Payment confirmation reversed for ${res.transaction.transactionReference} (${res.transaction.id}). Full transaction history and audit log have been preserved.`,
      });
      await loadPayerTransactions();
    } catch (err) {
      setReversePromptTx(null);
      setReverseReason('');
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to reverse payment confirmation.',
      });
      await loadPayerTransactions(true);
    } finally {
      setReversingTxId(null);
    }
  };

  const handleCancelRequest = async (tx: CashPaymentTransactionDto) => {
    if (cancellingTxId) return;
    setCancellingTxId(tx.id);
    setBanner(null);
    try {
      await cancelPendingCashPaymentRequestApi(tx.id);
      setBanner({
        type: 'ok',
        text: `Cash payment request ${tx.transactionReference} (${tx.id}) was cancelled.`,
      });
      await loadPayerTransactions();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to cancel cash request.',
      });
    } finally {
      setCancellingTxId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* STAGE 1: Initiate Cash Payment Request (Builder OR Contractor) */}
      <section className="p-6 rounded-2xl bb-glass-dark border border-zinc-200 dark:border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA580C] dark:text-red-400">
              <Banknote className="w-3.5 h-3.5" />
              <span>{roleLabel} Cash Wage Handover · 4-Stage Payer-Controlled Lifecycle</span>
              {isDemoLedger && (
                <span className="px-2 py-0.5 rounded bg-[#FFFBEB] dark:bg-amber-500/20 border border-[#FDE68A] dark:border-amber-400/40 text-[#B45309] dark:text-amber-200 font-mono text-[10px]">
                  DEMO ISOLATED
                </span>
              )}
            </div>
            <h3 className="font-display text-lg font-semibold text-[#171717] dark:text-white mt-0.5">
              Pay by Cash ({roleLabel} Portal)
            </h3>
            <p className="text-xs text-[#737373] dark:text-zinc-400 mt-1 max-w-3xl">
              <strong className="text-[#171717] dark:text-zinc-200">Stage 1:</strong> Initiate cash payment.{' '}
              <strong className="text-[#171717] dark:text-zinc-200">Stage 2:</strong> Worker generates a 6-digit cash handover code.{' '}
              <strong className="text-[#171717] dark:text-zinc-200">Stage 3:</strong> Verify the code (handover verification only — does not confirm payment).{' '}
              <strong className="text-[#171717] dark:text-zinc-200">Stage 4:</strong> Explicitly click{' '}
              <strong className="text-[#171717] dark:text-zinc-200">CONFIRM CASH PAYMENT</strong> to start a 2-hour reversible decision window before automatic lock.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPayerTransactions()}
            disabled={loadingTx}
            className="px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-[#F3F4F6] dark:hover:bg-zinc-800 text-xs font-medium text-[#171717] dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer self-start transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingTx ? 'animate-spin' : ''}`} />
            <span>Refresh Ledger</span>
          </button>
        </div>

        {banner && (
          <div
            role="status"
            className={`p-3.5 rounded-lg border text-xs sm:text-sm flex items-start gap-2.5 ${
              banner.type === 'ok'
                ? 'bg-[#F0FDF4] dark:bg-emerald-500/10 border-[#BBF7D0] dark:border-emerald-500/35 text-[#15803D] dark:text-emerald-200'
                : 'bg-[#FEF2F2] dark:bg-red-500/10 border-[#FECACA] dark:border-red-500/35 text-[#B91C1C] dark:text-red-200'
            }`}
          >
            {banner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        <form onSubmit={handleCreatePendingRequest} className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 space-y-1.5">
            <label
              htmlFor={`cash-worker-select-${payerRole}`}
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Select Worker
            </label>
            <select
              id={`cash-worker-select-${payerRole}`}
              value={selectedKey}
              onChange={(e) => {
                const nextKey = e.target.value;
                setSelectedKey(nextKey);
                const found = workerChoices.find((w) => w.key === nextKey);
                if (found) {
                  setAmountInput(
                    String(found.outstandingWageInr > 0 ? found.outstandingWageInr : found.suggestedWageInr),
                  );
                  setSiteNameOverride(found.siteName);
                }
              }}
              className="w-full px-3 py-2.5 bg-[#FAFAF9] dark:bg-[#0B0B0F] border border-[#E7E5E4] dark:border-white/15 rounded-xl text-sm text-[#171717] dark:text-white focus:outline-none focus:border-[#EA580C] dark:focus:border-red-500"
            >
              {workerChoices.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.workerName} · {w.trade} (Due: ₹{w.outstandingWageInr.toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label
              htmlFor={`cash-site-name-${payerRole}`}
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Construction Site
            </label>
            <input
              id={`cash-site-name-${payerRole}`}
              type="text"
              required
              value={siteNameOverride}
              onChange={(e) => setSiteNameOverride(e.target.value)}
              placeholder="Horizon Heights Tower B"
              className="w-full px-3 py-2.5 bg-[#FAFAF9] dark:bg-[#0B0B0F] border border-[#E7E5E4] dark:border-white/15 rounded-xl text-sm text-[#171717] dark:text-white focus:outline-none focus:border-[#EA580C] dark:focus:border-red-500"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label
              htmlFor={`cash-amount-inr-${payerRole}`}
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Cash Amount (₹)
            </label>
            <input
              id={`cash-amount-inr-${payerRole}`}
              type="number"
              min={1}
              max={500000}
              step="1"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#FAFAF9] dark:bg-[#0B0B0F] border border-[#E7E5E4] dark:border-white/15 rounded-xl text-sm font-mono text-[#171717] dark:text-white focus:outline-none focus:border-[#EA580C] dark:focus:border-red-500"
            />
          </div>

          <div className="md:col-span-12 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="text-xs text-zinc-400">
              {selectedWorker && (
                <span>
                  Outstanding wage for{' '}
                  <strong className="text-zinc-800 dark:text-zinc-200">{selectedWorker.workerName}</strong>:{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                    ₹{selectedWorker.outstandingWageInr.toLocaleString('en-IN')}
                  </strong>{' '}
                  · Daily rate ₹{selectedWorker.suggestedWageInr.toLocaleString('en-IN')}
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={creatingRequest}
              className="px-5 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 disabled:opacity-55 text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              {creatingRequest ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Cash Request...</span>
                </>
              ) : (
                <>
                  <Banknote className="w-4 h-4" />
                  <span>Pay by Cash</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* STAGE 4: Code Verified — Explicit Payer Confirmation Required */}
      {awaitingExplicitConfirm.length > 0 && (
        <section
          data-testid="stage-4-payer-confirm-section"
          className="p-6 rounded-2xl bb-glass-dark border-2 border-[#FDBA74] dark:border-red-500/45 bg-[#FFF7ED]/70 dark:bg-red-950/20 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EA580C] dark:text-red-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Stage 4 · Explicit {roleLabel} Confirmation Required</span>
              </div>
              <h4 className="font-display text-base font-bold text-[#171717] dark:text-white mt-0.5">
                Handover Code Verified — Confirm Cash Payment ({awaitingExplicitConfirm.length})
              </h4>
              <p className="text-xs text-[#9A3412] dark:text-red-200/80 mt-0.5">
                The worker&apos;s 6-digit cash handover code has been verified, but this payment is{' '}
                <strong>NOT confirmed yet</strong>. Review the details below and click{' '}
                <strong>CONFIRM CASH PAYMENT</strong> to start the two-hour decision window.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {awaitingExplicitConfirm.map((tx) => {
              const isCancelling = cancellingTxId === tx.id;
              return (
                <div
                  key={tx.id}
                  data-testid={`awaiting-payer-confirm-tx-${tx.id}`}
                  className="p-5 rounded-xl bg-white dark:bg-[#0D0E14] border border-[#FED7AA] dark:border-red-500/35 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.08]">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Worker Name</div>
                      <div className="text-sm font-bold text-zinc-900 dark:text-white mt-0.5">{tx.workerName}</div>
                      <div className="text-zinc-400">{tx.siteName}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.08]">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Payment Amount &amp; Method</div>
                      <div className="font-mono text-xl font-extrabold text-emerald-400 mt-0.5 tabular-nums">
                        ₹{tx.amountInr.toLocaleString('en-IN')}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                        Payment Method: <strong>{tx.paymentMethod}</strong>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.08]">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Transaction &amp; Code Status</div>
                      <div className="font-mono text-xs font-bold text-zinc-900 dark:text-white mt-0.5 break-all">
                        {tx.transactionReference}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-400 break-all">
                        ID: {tx.id}
                      </div>
                      <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>CODE VERIFICATION: VERIFIED</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-white/10">
                    <div className="text-xs text-zinc-400 space-y-0.5">
                      <div>
                        Code verified at:{' '}
                        <strong className="text-zinc-800 dark:text-zinc-200">{formatDateTime(tx.codeVerifiedAt)}</strong>
                      </div>
                      <div className="text-[#EA580C] dark:text-red-300">
                        Status: <span className="font-mono font-semibold">{tx.status}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isCancelling || confirmingTxId === tx.id}
                        onClick={() => void handleCancelRequest(tx)}
                        className="px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-white hover:bg-zinc-100 dark:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isCancelling ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>Cancel Unconfirmed</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`confirm-cash-payment-btn-${tx.id}`}
                        disabled={confirmingTxId === tx.id || isCancelling}
                        onClick={() => setConfirmPromptTx(tx)}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>CONFIRM CASH PAYMENT</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TWO-HOUR REVERSIBLE DECISION WINDOW SECTION */}
      {reversibleConfirmed.length > 0 && (
        <section
          data-testid="two-hour-reversal-section"
          className="p-6 rounded-2xl bb-glass-dark border border-emerald-500/40 bg-emerald-950/15 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-300">
                <Clock className="w-3.5 h-3.5" />
                <span>Two-Hour Decision &amp; Reversal Window Active</span>
              </div>
              <h4 className="font-display text-base font-bold text-zinc-900 dark:text-white mt-0.5">
                Confirmed Cash Payments — Reversible Until Server Deadline ({reversibleConfirmed.length})
              </h4>
            </div>
          </div>

          <div className="space-y-4">
            {reversibleConfirmed.map((tx) => {
              const remainingSec = computeRemainingSeconds(tx, nowMs, serverOffsetMs);
              const isExpiredLocally = remainingSec <= 0;

              return (
                <div
                  key={tx.id}
                  data-testid={`reversible-cash-tx-${tx.id}`}
                  className="p-5 rounded-xl bg-white dark:bg-[#0D0E14] border border-emerald-500/30 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-mono text-[11px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          PAYMENT CONFIRMED
                        </span>
                        <span className="font-mono text-xs font-bold text-zinc-900 dark:text-white bg-white/10 px-2 py-0.5 rounded">
                          {tx.transactionReference}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-400">ID: {tx.id}</span>
                      </div>
                      <div className="text-sm font-bold text-zinc-900 dark:text-white">
                        {tx.workerName} · <span className="text-zinc-700 dark:text-zinc-300 font-normal">{tx.siteName}</span>
                      </div>
                      <div className="text-xs text-zinc-400 flex flex-wrap gap-x-4 gap-y-1">
                        <span>Confirmed at: {formatDateTime(tx.payerConfirmedAt)}</span>
                        <span>Reversal deadline: {formatDateTime(tx.reversalDeadlineAt)}</span>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <div className="font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                        ₹{tx.amountInr.toLocaleString('en-IN')}
                      </div>
                      <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                        Decision window remaining: {formatHmsCountdown(remainingSec)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-zinc-400">
                      {isExpiredLocally
                        ? 'The two-hour decision window has elapsed. Syncing automatic lock status from server...'
                        : 'Once the server-enforced two-hour window expires, this transaction will lock automatically and cannot be reversed.'}
                    </p>

                    {!isExpiredLocally && (
                      <button
                        type="button"
                        data-testid={`reverse-cash-payment-btn-${tx.id}`}
                        disabled={reversingTxId === tx.id}
                        onClick={() => {
                          setReversePromptTx(tx);
                          setReverseReason('');
                        }}
                        className="px-4 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-700 disabled:opacity-50 text-xs font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>REVERSE PAYMENT CONFIRMATION</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* STAGE 3: Pending Cash Handovers — Verify Worker's 6-Digit Handover Code */}
      {pendingHandoverRequests.length > 0 && (
        <section className="p-6 rounded-2xl bb-glass-dark border border-amber-500/35 bg-amber-950/10 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Stage 3 · Verify Worker&apos;s 6-Digit Cash Handover Code</span>
              </div>
              <h4 className="font-display text-base font-bold text-zinc-900 dark:text-white mt-0.5">
                Pending Cash Handover Requests ({pendingHandoverRequests.length})
              </h4>
            </div>
            <span className="text-xs text-zinc-400">
              Verifying the code confirms handover only — payment is confirmed separately in Stage 4
            </span>
          </div>

          <div className="space-y-4">
            {pendingHandoverRequests.map((tx) => {
              const codeValue = codeInputs[tx.id] || '';
              const isVerifying = verifyingTxId === tx.id;
              const isCancelling = cancellingTxId === tx.id;
              const cardError = txErrors[tx.id];

              return (
                <div
                  key={tx.id}
                  data-testid={`pending-cash-tx-${tx.id}`}
                  className="p-5 rounded-xl bg-white dark:bg-[#0D0E14] border border-white/12 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-zinc-900 dark:text-white bg-white/10 px-2 py-0.5 rounded">
                          {tx.transactionReference}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-400">ID: {tx.id}</span>
                        <span className="inline-flex px-2 py-0.5 rounded border font-mono text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35">
                          {formatStatusLabel(tx.status)}
                        </span>
                        {tx.hasActiveCode && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35">
                            <ShieldCheck className="w-3 h-3" />
                            HANDOVER CODE GENERATED
                          </span>
                        )}
                        {tx.isDemo && (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-mono text-[10px]">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-bold text-zinc-900 dark:text-white">
                        {tx.workerName} · <span className="text-zinc-700 dark:text-zinc-300 font-normal">{tx.siteName}</span>
                      </div>
                      <div className="text-xs text-zinc-400">
                        Initiated by {tx.payerName} ({tx.payerRole === 'contractor' ? 'Contractor' : 'Builder'}) ·{' '}
                        {formatDateTime(tx.createdAt)}
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <div className="font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                        ₹{tx.amountInr.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-zinc-500">Pending Cash Handover</div>
                    </div>
                  </div>

                  {cardError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{cardError}</span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-zinc-200 dark:border-white/10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div className="space-y-2 max-w-sm">
                      <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Enter the 6-digit handover code from {tx.workerName}&apos;s Worker Portal (leading zeros preserved):
                      </span>
                      <OtpDigitInput
                        value={codeValue}
                        onChange={(val) => {
                          setCodeInputs((prev) => ({ ...prev, [tx.id]: val }));
                          if (txErrors[tx.id]) {
                            setTxErrors((prev) => {
                              const next = { ...prev };
                              delete next[tx.id];
                              return next;
                            });
                          }
                        }}
                        disabled={isVerifying || isCancelling}
                        theme="glass"
                        idPrefix={`verify-cash-${payerRole}-${tx.id}`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isVerifying || isCancelling}
                        onClick={() => void handleCancelRequest(tx)}
                        className="px-3.5 py-2.5 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-white hover:bg-zinc-100 dark:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {isCancelling ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        <span>Cancel</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`verify-worker-code-btn-${tx.id}`}
                        disabled={isVerifying || isCancelling || codeValue.length !== 6}
                        onClick={() => void handleVerifyWorkerCode(tx)}
                        className="px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 disabled:opacity-45 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        {isVerifying ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Verifying Handover Code...</span>
                          </>
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" />
                            <span>Verify 6-Digit Code</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Complete Payer Cash Payment Transactions Table */}
      <section className="p-6 rounded-2xl bb-glass-dark border border-zinc-200 dark:border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h4 className="font-display text-base font-bold text-zinc-900 dark:text-white">
            {roleLabel} Cash Wage Ledger ({transactions.length})
          </h4>
          <span className="text-xs font-mono text-zinc-500">
            Canonical transaction IDs synced across Builder, Contractor &amp; Worker portals
          </span>
        </div>

        {loadingTx ? (
          <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-400">
            <Loader2 className="w-4 h-4 animate-spin text-red-500" />
            <span>Loading cash transactions...</span>
          </div>
        ) : transactions.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4">
            No {roleLabel.toLowerCase()} cash payments initiated yet. Select a worker above and
            click <strong className="text-zinc-700 dark:text-zinc-300">Pay by Cash</strong> to start a verified cash
            handover.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-white/10 text-zinc-400">
                  <th className="py-2.5 pr-4 font-semibold">Transaction ID / Ref</th>
                  <th className="py-2.5 pr-4 font-semibold">Worker &amp; Site</th>
                  <th className="py-2.5 pr-4 font-semibold">Payer Role</th>
                  <th className="py-2.5 pr-4 font-semibold">Amount</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold">Lifecycle &amp; Timestamps</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-white/[0.06]">
                {transactions.map((tx) => {
                  const remainingSec =
                    tx.status === 'PAYER_CONFIRMED_REVERSIBLE'
                      ? computeRemainingSeconds(tx, nowMs, serverOffsetMs)
                      : 0;
                  return (
                    <tr key={tx.id} className="text-zinc-800 dark:text-zinc-200 align-top">
                      <td className="py-3 pr-4 font-mono whitespace-nowrap">
                        <div className="font-semibold text-zinc-900 dark:text-white">{tx.transactionReference}</div>
                        <div className="text-[10px] text-zinc-500">{tx.id}</div>
                        {tx.isDemo && (
                          <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300">DEMO SIMULATION</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-zinc-900 dark:text-white">{tx.workerName}</div>
                        <div className="text-zinc-400">{tx.siteName}</div>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap capitalize text-zinc-700 dark:text-zinc-300">
                        {tx.payerRole}
                      </td>
                      <td className="py-3 pr-4 font-mono font-bold text-zinc-900 dark:text-white whitespace-nowrap">
                        ₹{tx.amountInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${statusPillClass(tx.status)}`}
                        >
                          {tx.status === 'LOCKED' && <Lock className="w-3 h-3" />}
                          <span>{formatStatusLabel(tx.status)}</span>
                        </span>
                      </td>
                      <td className="py-3 text-zinc-400 space-y-0.5">
                        {tx.status === 'PAYER_CONFIRMED_REVERSIBLE' && (
                          <div className="font-mono text-amber-700 dark:text-amber-300">
                            Window remaining: {formatHmsCountdown(remainingSec)}
                          </div>
                        )}
                        {tx.status === 'LOCKED' && (
                          <div className="text-sky-700 dark:text-sky-300">
                            Locked permanently at {formatDateTime(tx.lockedAt || tx.reversalDeadlineAt)}
                          </div>
                        )}
                        {tx.status === 'REVERSED' && (
                          <div className="text-rose-700 dark:text-rose-300">
                            Reversed at {formatDateTime(tx.reversedAt)}
                            {tx.reversalReason ? ` — ${tx.reversalReason}` : ''}
                          </div>
                        )}
                        {tx.codeVerifiedAt && (
                          <div className="text-[11px]">Code verified: {formatDateTime(tx.codeVerifiedAt)}</div>
                        )}
                        {tx.payerConfirmedAt && (
                          <div className="text-[11px]">Payer confirmed: {formatDateTime(tx.payerConfirmedAt)}</div>
                        )}
                        {!tx.codeVerifiedAt && !tx.payerConfirmedAt && (
                          <div className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatDateTime(tx.updatedAt || tx.createdAt)}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* STAGE 4 EXPLICIT CONFIRMATION DIALOG */}
      {confirmPromptTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="payer-confirm-dialog-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111219] border border-zinc-300 dark:border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 id="payer-confirm-dialog-title" className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  Confirm Cash Payment
                </h3>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-1">
                  Are you sure you want to confirm this cash payment? Confirming will start a
                  two-hour decision window.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/10 text-xs space-y-1.5 text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Worker</span>
                <strong className="text-zinc-900 dark:text-white">{confirmPromptTx.workerName}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Amount</span>
                <strong className="font-mono text-emerald-400">
                  ₹{confirmPromptTx.amountInr.toLocaleString('en-IN')}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Transaction ID</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">{confirmPromptTx.id}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Reference</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">{confirmPromptTx.transactionReference}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Payment Method</span>
                <span className="font-mono text-zinc-800 dark:text-zinc-200">{confirmPromptTx.paymentMethod}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Code Verification</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-300 font-semibold">VERIFIED</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={Boolean(confirmingTxId)}
                onClick={() => setConfirmPromptTx(null)}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-white cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-cash-payment-modal-submit"
                disabled={Boolean(confirmingTxId)}
                onClick={() => void handleExecutePayerConfirmation()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {confirmingTxId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Confirming...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>CONFIRM CASH PAYMENT</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TWO-HOUR REVERSAL CONFIRMATION DIALOG */}
      {reversePromptTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="payer-reverse-dialog-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111219] border border-rose-500/35 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 id="payer-reverse-dialog-title" className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  Reverse Payment Confirmation?
                </h3>
                <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-1">
                  This will update transaction{' '}
                  <span className="font-mono text-zinc-900 dark:text-white">{reversePromptTx.transactionReference}</span>{' '}
                  (₹{reversePromptTx.amountInr.toLocaleString('en-IN')}) to{' '}
                  <strong className="text-rose-700 dark:text-rose-300">REVERSED</strong> across all portals while
                  preserving the full audit trail.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="payer-reversal-reason-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Reason for reversal (optional)
              </label>
              <textarea
                id="payer-reversal-reason-input"
                rows={2}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Example: Entered wrong amount or handover paused until shift reconciliation."
                className="w-full px-3 py-2 bg-zinc-50 dark:bg-[#0B0B0F] border border-zinc-300 dark:border-white/15 rounded-xl text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={Boolean(reversingTxId)}
                onClick={() => {
                  setReversePromptTx(null);
                  setReverseReason('');
                }}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-white cursor-pointer disabled:opacity-50"
              >
                Keep Confirmed
              </button>
              <button
                type="button"
                data-testid="reverse-cash-payment-modal-submit"
                disabled={Boolean(reversingTxId)}
                onClick={() => void handleExecuteReversal()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                {reversingTxId ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Reversing...</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>REVERSE PAYMENT CONFIRMATION</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
