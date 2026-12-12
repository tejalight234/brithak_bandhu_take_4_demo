import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FastForward,
  HardHat,
  KeyRound,
  Lock,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  Users,
} from 'lucide-react';

type SimPayerRole = 'builder' | 'contractor';

type CashSimStage =
  | 'IDLE'
  | 'INITIATED'
  | 'CODE_GENERATED'
  | 'CODE_VERIFIED'
  | 'CONFIRMED_REVERSIBLE'
  | 'REVERSED'
  | 'FINALIZED_LOCKED';

interface AuditEntry {
  id: string;
  time: string;
  actor: string;
  event: string;
  tone: 'neutral' | 'warning' | 'success' | 'crimson';
}

const TWO_HOURS_SECONDS = 2 * 60 * 60; // 7200s
const AGREED_WAGE_INR = 850;

function generateSixDigitLeadingZeroFriendly(): string {
  // Bias occasionally toward leading zero to visually demonstrate leading-zero preservation
  const prefixZero = Math.random() < 0.45;
  if (prefixZero) {
    return `0${String(Math.floor(Math.random() * 100_000)).padStart(5, '0')}`;
  }
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function nowTimeStamp(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function CashPaymentSimulation() {
  const [payerRole, setPayerRole] = useState<SimPayerRole>('builder');
  const [stage, setStage] = useState<CashSimStage>('IDLE');
  const [workerCode, setWorkerCode] = useState<string>('');
  const [payerInput, setPayerInput] = useState<string>('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(TWO_HOURS_SECONDS);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([
    {
      id: 'init-0',
      time: 'Ready',
      actor: 'Sandbox',
      event: 'Assignment CR-HTB-26 · Ramesh Verma (Agreed Daily Wage: INR 850) ready for cash handover simulation.',
      tone: 'neutral',
    },
  ]);

  const payerLabel = payerRole === 'builder' ? 'Builder' : 'Contractor';

  const appendLog = (actor: string, event: string, tone: AuditEntry['tone']) => {
    setAuditLog((prev) => [
      { id: `${Date.now()}-${Math.random()}`, time: nowTimeStamp(), actor, event, tone },
      ...prev.slice(0, 7),
    ]);
  };

  // Live 1-second countdown during CONFIRMED_REVERSIBLE window
  useEffect(() => {
    if (stage !== 'CONFIRMED_REVERSIBLE') return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setStage('FINALIZED_LOCKED');
          appendLog(
            'System Ledger',
            '2-hour decision window elapsed. Cash payment permanently LOCKED and finalized.',
            'success',
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  // Step 1: Builder or Contractor initiates cash payment
  const handleInitiate = () => {
    setStage('INITIATED');
    setWorkerCode('');
    setPayerInput('');
    setVerifyError(null);
    setRemainingSeconds(TWO_HOURS_SECONDS);
    appendLog(
      payerLabel,
      `Initiated cash payment for INR ${AGREED_WAGE_INR}. Awaiting worker-generated 6-digit handover code.`,
      'neutral',
    );
  };

  // Step 2: Worker generates 6-digit code in person (preserving leading zeros)
  const handleWorkerGenerateCode = () => {
    const code = generateSixDigitLeadingZeroFriendly();
    setWorkerCode(code);
    setPayerInput('');
    setVerifyError(null);
    setStage('CODE_GENERATED');
    appendLog(
      'Worker Portal',
      `Worker generated 6-digit handover code (${code}). Payment is NOT confirmed — awaiting payer verification.`,
      'warning',
    );
  };

  // Step 3: Payer enters worker's 6-digit code -> CODE_VERIFIED ONLY (NOT CONFIRMED!)
  const handleVerifyCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = payerInput.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setVerifyError('Enter all 6 digits exactly as shown on the Worker portal (leading zeros matter).');
      return;
    }
    if (cleaned !== workerCode) {
      setVerifyError('Code mismatch. Confirm the exact 6-digit code displayed on the Worker portal.');
      return;
    }
    setVerifyError(null);
    setStage('CODE_VERIFIED');
    appendLog(
      payerLabel,
      `Handover code verified (${cleaned}). Status: CODE_VERIFIED — payment is NOT yet confirmed until payer explicitly confirms.`,
      'warning',
    );
  };

  // Step 4: Explicit payer confirmation -> starts 2-hour reversal window
  const handleExplicitConfirm = () => {
    setRemainingSeconds(TWO_HOURS_SECONDS);
    setStage('CONFIRMED_REVERSIBLE');
    appendLog(
      payerLabel,
      `Explicitly confirmed cash payout of INR ${AGREED_WAGE_INR}. 2-hour decision window started (02:00:00).`,
      'crimson',
    );
  };

  // Step 5a: Reverse confirmation inside 2-hour window
  const handleReverse = () => {
    setStage('REVERSED');
    appendLog(
      payerLabel,
      'Reversed cash payment confirmation within the 2-hour decision window. Audit event recorded; payout returned to unpaid.',
      'warning',
    );
  };

  // Step 5b: Fast-forward +2 hours to experience irreversible final lock
  const handleFastForwardLock = () => {
    setRemainingSeconds(0);
    setStage('FINALIZED_LOCKED');
    appendLog(
      'System Ledger',
      'Fast-forwarded +2 hours: decision window expired. Cash payment is now FINALIZED & LOCKED permanently.',
      'success',
    );
  };

  const handleReset = () => {
    setStage('IDLE');
    setWorkerCode('');
    setPayerInput('');
    setVerifyError(null);
    setRemainingSeconds(TWO_HOURS_SECONDS);
    setAuditLog([
      {
        id: `reset-${Date.now()}`,
        time: nowTimeStamp(),
        actor: 'Sandbox',
        event: 'Simulation reset. Choose Builder or Contractor to initiate a new cash payment walkthrough.',
        tone: 'neutral',
      },
    ]);
  };

  const stepIndexMap: Record<CashSimStage, number> = {
    IDLE: 0,
    INITIATED: 1,
    CODE_GENERATED: 2,
    CODE_VERIFIED: 3,
    CONFIRMED_REVERSIBLE: 4,
    REVERSED: 5,
    FINALIZED_LOCKED: 5,
  };
  const currentStepIdx = stepIndexMap[stage];

  return (
    <section
      id="cash-experience"
      data-agnes-topic="cash-payments"
      aria-labelledby="cash-experience-heading"
      className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(60%_50%_at_86%_14%,rgba(234,88,12,0.09),transparent_62%),radial-gradient(58%_48%_at_14%_22%,rgba(249,115,22,0.10),transparent_62%),radial-gradient(52%_44%_at_50%_92%,rgba(251,146,60,0.09),transparent_62%),linear-gradient(180deg,#FFF7ED_0%,#FFFFFF_52%,#FAFAF9_100%)] dark:bg-none dark:bg-[#07080D]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        {/* Heading */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-8 space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-red-400 font-semibold">
              05 · CASH PAYMENT EXPERIENCE · INTERACTIVE SIMULATION C
            </span>
            <h2
              id="cash-experience-heading"
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-[#171717] dark:text-white"
            >
              In-person 6-digit cash handover, explicit payer control, and a{' '}
              <span className="bb-crimson-text-gradient">2-hour decision window.</span>
            </h2>
          </div>
          <div className="lg:col-span-4 space-y-2">
            <p className="text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
              Experience Brithak Bandhu&apos;s exact cash payment lifecycle side-by-side. Notice how
              verifying the worker&apos;s code proves physical handover — without prematurely
              confirming the financial transaction.
            </p>
            <div className="font-mono text-[11px] font-semibold text-[#EA580C] dark:text-amber-300">
              Interactive Simulation · Zero Real Database Writes
            </div>
          </div>
        </div>

        {/* Interactive Dual-Portal Simulation Stage */}
        <div className="rounded-2xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white/95 dark:bg-[#0B0C13] shadow-[0_24px_60px_-28px_rgba(234,88,12,0.18)] dark:shadow-none backdrop-blur-sm overflow-hidden">
          {/* Top Control Bar: Payer Role Selector + Lifecycle Progress + Reset */}
          <div className="px-5 sm:px-7 py-4 border-b border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-r from-[#FFF7ED] via-white to-[#FAFAF9] dark:bg-none dark:bg-[#0E1018] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#737373] dark:text-zinc-400 font-semibold">
                Payer Role:
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-[#E7E5E4] dark:bg-[#08090F] dark:border-white/10">
                {(
                  [
                    { id: 'builder' as const, label: 'Builder', icon: Building2 },
                    { id: 'contractor' as const, label: 'Contractor', icon: Users },
                  ] as const
                ).map((role) => {
                  const Icon = role.icon;
                  const active = payerRole === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => {
                        setPayerRole(role.id);
                        if (stage !== 'IDLE') handleReset();
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bb-vibrant-cta text-white'
                          : 'text-[#737373] hover:text-[#171717] dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{role.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="font-mono text-[11px] text-[#737373] dark:text-zinc-500">
                Both Builder &amp; Contractor can initiate &amp; confirm cash payouts
              </span>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-1.5 rounded-lg border border-[#FED7AA] dark:border-white/15 bg-white hover:bg-[#FFF7ED] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-xs font-semibold text-[#9A3412] dark:text-zinc-200 inline-flex items-center gap-1.5 self-start md:self-auto cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart Cash Flow</span>
            </button>
          </div>

          {/* 5-Stage Lifecycle Stepper */}
          <div className="px-5 sm:px-7 py-3.5 border-b border-[#E7E5E4] dark:border-white/[0.07] bg-[#FAFAF9] dark:bg-[#0A0B11] grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono">
            {[
              { idx: 1, label: '1. Initiate' },
              { idx: 2, label: '2. Worker Code' },
              { idx: 3, label: '3. Code Verified' },
              { idx: 4, label: '4. Confirm (2h)' },
              { idx: 5, label: stage === 'REVERSED' ? '5. Reversed' : '5. Locked' },
            ].map((s) => {
              const reached = currentStepIdx >= s.idx;
              const isCurrent = currentStepIdx === s.idx;
              return (
                <div
                  key={s.idx}
                  className={`px-2.5 py-2 rounded-lg border text-center font-semibold transition-colors ${
                    stage === 'REVERSED' && s.idx === 5
                      ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/45 dark:text-amber-300'
                      : stage === 'FINALIZED_LOCKED' && s.idx === 5
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/45 dark:text-emerald-300'
                        : isCurrent
                          ? 'bg-[#FFF7ED] border-[#F97316] text-[#9A3412] dark:bg-red-600/20 dark:border-red-500/60 dark:text-white'
                          : reached
                            ? 'bg-white border-[#FED7AA] text-[#9A3412] dark:bg-white/[0.05] dark:border-white/15 dark:text-zinc-200'
                            : 'bg-white/70 border-[#E7E5E4] text-[#737373] dark:bg-white/[0.015] dark:border-white/[0.06] dark:text-zinc-500'
                  }`}
                >
                  {s.label}
                </div>
              );
            })}
          </div>

          {/* Synchronized Split Portals: Payer Portal vs Worker Portal (Bright Daylight) */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* LEFT: PAYER PORTAL (Builder or Contractor) */}
            <div className="lg:col-span-7 p-5 sm:p-7 space-y-5 border-b lg:border-b-0 lg:border-r border-[#E7E5E4] dark:border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {payerRole === 'builder' ? (
                    <Building2 className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
                  ) : (
                    <Users className="w-4 h-4 text-[#F97316] dark:text-red-400" />
                  )}
                  <span className="font-display text-base font-bold text-[#171717] dark:text-white">
                    {payerLabel} Portal · Cash Payout Control
                  </span>
                </div>
                <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded bg-[#FFF7ED] border border-[#FED7AA] text-[#9A3412] dark:bg-white/[0.05] dark:border-white/10 dark:text-zinc-300">
                  {stage.replace(/_/g, ' ')}
                </span>
              </div>

              {/* Assignment Summary Strip */}
              <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-r from-[#FFF7ED]/70 via-white to-[#FAFAF9] dark:bg-none dark:bg-[#08090F] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="text-[#737373] dark:text-zinc-500">Assigned Worker · Project CR-HTB-26</div>
                  <div className="text-sm font-bold text-[#171717] dark:text-white mt-0.5">
                    Ramesh Verma · Senior Mason
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[#737373] dark:text-zinc-500">Fixed Agreed Daily Wage</div>
                  <div className="font-mono text-lg font-extrabold text-[#171717] dark:text-white tabular-nums">
                    INR {AGREED_WAGE_INR}
                  </div>
                </div>
              </div>

              {/* Dynamic Payer Action Surface */}
              {stage === 'IDLE' && (
                <div className="rounded-xl border border-[#FED7AA] dark:border-white/[0.09] bg-gradient-to-br from-[#FFF7ED]/70 via-white to-[#FAFAF9] dark:bg-none dark:bg-[#0F101A] p-5 space-y-4">
                  <p className="text-sm text-[#737373] dark:text-zinc-300 leading-relaxed">
                    Start the cash handover from the{' '}
                    <span className="text-[#171717] dark:text-white font-semibold">{payerLabel}</span>{' '}
                    portal. The amount is automatically fixed to the worker&apos;s verified daily wage.
                  </p>
                  <button
                    type="button"
                    onClick={handleInitiate}
                    className="bb-vibrant-cta w-full sm:w-auto px-5 py-3 rounded-xl text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <span>Initiate Cash Payment (INR {AGREED_WAGE_INR})</span>
                  </button>
                </div>
              )}

              {stage === 'INITIATED' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/90 dark:border-amber-500/30 dark:bg-amber-500/[0.07] p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-800 dark:text-amber-300">
                    <Clock className="w-4 h-4" />
                    <span>Waiting for Worker to Generate 6-Digit Handover Code</span>
                  </div>
                  <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                    Look at the <span className="font-semibold text-[#171717] dark:text-white">Worker Portal</span> on
                    the right and click{' '}
                    <span className="font-semibold text-[#171717] dark:text-white">Generate 6-Digit Code</span>{' '}
                    to simulate the worker generating their code in person.
                  </p>
                </div>
              )}

              {stage === 'CODE_GENERATED' && (
                <form
                  onSubmit={handleVerifyCode}
                  className="rounded-xl border border-[#FED7AA] dark:border-white/[0.1] bg-gradient-to-br from-[#FFF7ED]/60 via-white to-[#FAFAF9] dark:bg-none dark:bg-[#0F101A] p-5 space-y-4"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[#171717] dark:text-white">
                      Enter Worker&apos;s In-Person 6-Digit Handover Code
                    </div>
                    <p className="text-xs text-[#737373] dark:text-zinc-400">
                      Verifying this code confirms physical handover only — it does NOT finalize
                      payment.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={payerInput}
                      onChange={(e) => setPayerInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit code"
                      aria-label="Enter worker 6-digit cash handover code"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-[#E7E5E4] focus:border-[#EA580C] dark:bg-[#08090F] dark:border-white/15 dark:focus:border-red-500 focus:outline-none font-mono text-base tracking-[0.25em] text-[#171717] dark:text-white tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setPayerInput(workerCode)}
                      className="px-3.5 py-2.5 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] text-xs font-semibold text-[#9A3412] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] dark:border-white/15 dark:text-zinc-200 cursor-pointer transition-colors"
                    >
                      Copy From Worker
                    </button>
                    <button
                      type="submit"
                      className="bb-vibrant-cta px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>Verify Handover Code</span>
                    </button>
                  </div>

                  {verifyError && (
                    <div role="alert" className="text-xs text-rose-600 dark:text-rose-300 font-medium">
                      {verifyError}
                    </div>
                  )}
                </form>
              )}

              {stage === 'CODE_VERIFIED' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/90 dark:border-amber-500/40 dark:bg-amber-500/[0.08] p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-amber-900 dark:text-amber-200">
                        Code Verified for Handover — Payment is NOT Confirmed Yet
                      </div>
                      <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                        The 6-digit code (
                        <span className="font-mono font-bold text-[#171717] dark:text-white">{workerCode}</span>)
                        matched. As the{' '}
                        <span className="font-semibold text-[#171717] dark:text-white">{payerLabel}</span>,
                        you must explicitly confirm the cash payout below to start the 2-hour
                        decision window.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExplicitConfirm}
                    className="bb-vibrant-cta w-full px-5 py-3 rounded-xl text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>CONFIRM CASH PAYMENT (START 2-HOUR WINDOW)</span>
                  </button>
                </div>
              )}

              {stage === 'CONFIRMED_REVERSIBLE' && (
                <div
                  data-agnes-topic="two-hour-window"
                  className="rounded-xl border border-[#FDBA74] bg-gradient-to-br from-[#FFF7ED] via-white to-[#FFEDD5]/70 dark:bg-none dark:border-red-500/40 dark:bg-red-600/[0.1] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#EA580C] dark:text-red-300 font-semibold">
                        Active 2-Hour Decision Window
                      </div>
                      <div className="text-sm font-bold text-[#171717] dark:text-white">
                        Confirmed (Reversible Until Timer Expires)
                      </div>
                    </div>
                    <div className="px-4 py-2 rounded-xl bg-white border border-[#FDBA74] font-mono text-xl font-extrabold text-[#EA580C] dark:bg-[#08090F] dark:border-red-500/40 dark:text-white tabular-nums shadow-xs">
                      {formatCountdown(remainingSeconds)}
                    </div>
                  </div>

                  <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                    During this 2-hour window, the {payerLabel} can reverse the confirmation if an
                    amount or handover discrepancy occurs. Once the timer reaches 00:00:00, the
                    payment locks permanently.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleReverse}
                      className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200/80 border border-amber-300 text-amber-900 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 dark:border-amber-400/45 dark:text-amber-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>Reverse Confirmation (Within 2h)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleFastForwardLock}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <FastForward className="w-4 h-4" />
                      <span>Fast-Forward +2 Hours (Lock Now)</span>
                    </button>
                  </div>
                </div>
              )}

              {stage === 'REVERSED' && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/90 dark:border-amber-500/40 dark:bg-amber-500/[0.08] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                    <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    <span>Confirmation Reversed Inside 2-Hour Window</span>
                  </div>
                  <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                    The reversal reason and timestamp have been appended to the audit log. Both
                    parties see the honest status — and the {payerLabel} can re-initiate cleanly
                    when ready.
                  </p>
                  <button
                    type="button"
                    onClick={handleInitiate}
                    className="px-4 py-2 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-xs font-semibold text-amber-950 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:border-white/15 dark:text-white cursor-pointer transition-colors"
                  >
                    Re-Initiate Cash Handover
                  </button>
                </div>
              )}

              {stage === 'FINALIZED_LOCKED' && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 dark:border-emerald-500/40 dark:bg-emerald-500/[0.09] p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                    <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <span>Payment Permanently Finalized &amp; Locked</span>
                  </div>
                  <p className="text-xs text-[#737373] dark:text-zinc-300 leading-relaxed">
                    The 2-hour reversal window has expired. Reversal controls are permanently
                    disabled and the INR {AGREED_WAGE_INR} cash receipt is immutable in the ledger.
                  </p>
                  <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>RECEIPT SEALED · REVERSAL DISABLED · AUDIT COMPLETE</span>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: WORKER PORTAL (Bright Daylight High-Contrast Mobile View) */}
            <div className="lg:col-span-5 p-5 sm:p-7 bg-gradient-to-b from-[#FFFCF5] via-[#FAF9F6] to-[#FFF7ED] dark:bg-none dark:bg-[#FAF9F6] text-zinc-900 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#FED7AA] dark:border-zinc-200">
                  <div className="flex items-center gap-2">
                    <HardHat className="w-4 h-4 text-[#EA580C] dark:text-red-700" />
                    <span className="font-display text-sm font-extrabold text-zinc-950">
                      Worker Portal (Daylight View)
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-[#FFEDD5] text-[#9A3412] dark:bg-zinc-200 dark:text-zinc-700">
                    IN-PERSON CODE
                  </span>
                </div>

                <div className="rounded-xl bg-white border border-[#FED7AA] dark:border-zinc-200 p-4 space-y-3 shadow-xs">
                  <div className="text-xs text-zinc-500">Cash Payment Request from {payerLabel}</div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-lg font-bold text-zinc-950">Ramesh Verma</span>
                    <span className="font-mono text-lg font-extrabold text-[#EA580C] dark:text-red-700 tabular-nums">
                      INR {AGREED_WAGE_INR}
                    </span>
                  </div>

                  {stage === 'IDLE' && (
                    <div className="text-xs text-zinc-600 bg-[#F5F5F4] rounded-lg p-3">
                      Waiting for {payerLabel} to initiate a cash handover on the left panel.
                    </div>
                  )}

                  {stage === 'INITIATED' && (
                    <div className="space-y-3">
                      <p className="text-xs text-zinc-700 leading-relaxed">
                        {payerLabel} initiated cash payment. Generate your 6-digit handover code and
                        read it aloud in person when receiving cash.
                      </p>
                      <button
                        type="button"
                        onClick={handleWorkerGenerateCode}
                        className="bb-vibrant-cta w-full px-4 py-3 rounded-xl text-white text-xs sm:text-sm font-bold cursor-pointer transition-all"
                      >
                        Generate 6-Digit Handover Code
                      </button>
                    </div>
                  )}

                  {(stage === 'CODE_GENERATED' ||
                    stage === 'CODE_VERIFIED' ||
                    stage === 'CONFIRMED_REVERSIBLE' ||
                    stage === 'FINALIZED_LOCKED' ||
                    stage === 'REVERSED') && (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-gradient-to-br from-[#29170C] via-[#1C1410] to-[#171717] dark:bg-none dark:bg-zinc-950 text-white p-4 text-center space-y-1">
                        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#FDBA74] dark:text-zinc-400">
                          Worker-Generated 6-Digit Code
                        </div>
                        <div className="font-mono text-3xl font-extrabold tracking-[0.28em] text-white tabular-nums">
                          {workerCode || '------'}
                        </div>
                      </div>

                      {stage === 'CODE_GENERATED' && (
                        <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
                          Share this code in person. Generating this code does{' '}
                          <span className="font-bold">NOT</span> mark your payment confirmed.
                        </div>
                      )}

                      {stage === 'CODE_VERIFIED' && (
                        <div className="rounded-lg bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900">
                          Handover code verified by {payerLabel}. Still awaiting explicit payer
                          confirmation.
                        </div>
                      )}

                      {stage === 'CONFIRMED_REVERSIBLE' && (
                        <div className="rounded-lg bg-[#FFF7ED] border border-[#FED7AA] dark:bg-red-50 dark:border-red-200 p-3 text-xs text-[#9A3412] dark:text-red-900 space-y-1">
                          <div className="font-bold">
                            {payerLabel} Confirmed · 2-Hour Window Active ({formatCountdown(remainingSeconds)})
                          </div>
                          <div>Locks permanently once the decision window ends.</div>
                        </div>
                      )}

                      {stage === 'REVERSED' && (
                        <div className="rounded-lg bg-amber-100 border border-amber-400 p-3 text-xs text-amber-950">
                          Confirmation reversed within the 2-hour window. Marked unpaid in your
                          ledger with full audit trail.
                        </div>
                      )}

                      {stage === 'FINALIZED_LOCKED' && (
                        <div className="rounded-lg bg-emerald-50 border border-emerald-300 p-3 text-xs text-emerald-900 font-semibold flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>Payment Finalized &amp; Receipt Locked (INR {AGREED_WAGE_INR})</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-zinc-600 pt-3 border-t border-[#FED7AA] dark:border-zinc-200">
                Leading zeros are always preserved (e.g. <span className="font-mono font-bold">048219</span>)
                and hashed server-side in production.
              </div>
            </div>
          </div>

          {/* Synchronized Append-Only Audit Trail Strip */}
          <div className="px-5 sm:px-7 py-4 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-r from-[#FAFAF9] via-[#FFF7ED]/50 to-[#FAFAF9] dark:bg-none dark:bg-[#08090F] space-y-2.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#EA580C] dark:text-zinc-500 font-semibold">
              Simulated Append-Only Cash Payment Audit Log
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {auditLog.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs font-mono"
                >
                  <span className="text-[#737373] dark:text-zinc-500 shrink-0 tabular-nums">[{item.time}]</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      item.tone === 'success'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.tone === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : item.tone === 'crimson'
                            ? 'text-[#EA580C] dark:text-red-400'
                            : 'text-[#171717] dark:text-zinc-300'
                    }`}
                  >
                    {item.actor}:
                  </span>
                  <span className="text-[#737373] dark:text-zinc-300 font-sans">{item.event}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
