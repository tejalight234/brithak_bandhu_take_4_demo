import React, { useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  MapPin,
  RotateCcw,
  Scale,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface SampleWorker {
  id: string;
  name: string;
  trade: string;
  dailyWageInr: number;
  maskedKyc: string;
  siteZone: string;
}

const SAMPLE_WORKERS: SampleWorker[] = [
  {
    id: 'w-ramesh',
    name: 'Ramesh Verma',
    trade: 'Senior Mason',
    dailyWageInr: 850,
    maskedKyc: 'XXXX-4821',
    siteZone: 'Tower B · Slab Level 4',
  },
  {
    id: 'w-salim',
    name: 'Salim Ansari',
    trade: 'Bar Bender',
    dailyWageInr: 780,
    maskedKyc: 'XXXX-9134',
    siteZone: 'Core Shaft · Zone East',
  },
  {
    id: 'w-kavita',
    name: 'Kavita Devi',
    trade: 'Site Helper',
    dailyWageInr: 620,
    maskedKyc: 'XXXX-2075',
    siteZone: 'Material Bay · Gate 2',
  },
];

interface AttendanceRecordRow {
  workerId: string;
  workerName: string;
  trade: string;
  shiftType: 'FULL' | 'HALF';
  gpsStatus: string;
  otpVerified: boolean;
  wageAccruedInr: number;
  lockedAt: string;
}

type JourneyStep = 'select' | 'gps_checked' | 'otp_issued' | 'locked';

function generateSixDigitString(): string {
  const n = Math.floor(Math.random() * 1_000_000);
  return String(n).padStart(6, '0');
}

export function CapabilitiesAndAttendanceSim() {
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(SAMPLE_WORKERS[0].id);
  const [shiftType, setShiftType] = useState<'FULL' | 'HALF'>('FULL');
  const [step, setStep] = useState<JourneyStep>('select');
  const [issuedOtp, setIssuedOtp] = useState<string>('049218');
  const [enteredOtp, setEnteredOtp] = useState<string>('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(3);
  const [records, setRecords] = useState<AttendanceRecordRow[]>([
    {
      workerId: 'w-sample-prev',
      workerName: 'Mahesh Yadav',
      trade: 'Electrician',
      shiftType: 'FULL',
      gpsStatus: 'Inside 45m fence (Sim)',
      otpVerified: true,
      wageAccruedInr: 900,
      lockedAt: '08:14 AM',
    },
  ]);

  const activeWorker = useMemo(
    () => SAMPLE_WORKERS.find((w) => w.id === selectedWorkerId) ?? SAMPLE_WORKERS[0],
    [selectedWorkerId],
  );

  const computedWage =
    shiftType === 'FULL' ? activeWorker.dailyWageInr : Math.round(activeWorker.dailyWageInr * 0.5);

  const handleRunGpsCheck = () => {
    setOtpError(null);
    setStep('gps_checked');
  };

  const handleIssueOtp = () => {
    const code = generateSixDigitString();
    setIssuedOtp(code);
    setEnteredOtp('');
    setOtpError(null);
    setAttemptsLeft(3);
    setStep('otp_issued');
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = enteredOtp.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setOtpError('Enter all 6 digits of the simulated shift OTP.');
      return;
    }
    if (cleaned !== issuedOtp) {
      const nextAttempts = Math.max(0, attemptsLeft - 1);
      setAttemptsLeft(nextAttempts);
      setOtpError(
        nextAttempts > 0
          ? `Incorrect OTP. ${nextAttempts} attempt${nextAttempts === 1 ? '' : 's'} remaining before code supersedes.`
          : 'Attempt limit reached. Issue a fresh single-use 6-digit OTP.',
      );
      return;
    }

    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setRecords((prev) => [
      {
        workerId: `${activeWorker.id}-${Date.now()}`,
        workerName: activeWorker.name,
        trade: activeWorker.trade,
        shiftType,
        gpsStatus: 'Inside 32m fence (Sim)',
        otpVerified: true,
        wageAccruedInr: computedWage,
        lockedAt: nowLabel,
      },
      ...prev.slice(0, 4),
    ]);
    setOtpError(null);
    setStep('locked');
  };

  const handleResetJourney = () => {
    setStep('select');
    setEnteredOtp('');
    setOtpError(null);
    setAttemptsLeft(3);
  };

  const totalAccruedInr = records.reduce((acc, r) => acc + r.wageAccruedInr, 0);

  return (
    <section
      id="capabilities"
      data-agnes-topic="attendance"
      aria-labelledby="capabilities-heading"
      className="relative py-20 sm:py-28 border-t border-[#E7E5E4] dark:border-white/[0.08] bg-[radial-gradient(62%_50%_at_12%_12%,rgba(234,88,12,0.09),transparent_62%),radial-gradient(56%_48%_at_88%_18%,rgba(249,115,22,0.09),transparent_62%),radial-gradient(50%_46%_at_70%_88%,rgba(251,146,60,0.08),transparent_60%),linear-gradient(180deg,#FAFAF9_0%,#FFFFFF_52%,#FFF7ED_100%)] dark:bg-none dark:bg-[#06060A]"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-14">
        {/* Section Heading */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-8 space-y-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#EA580C] dark:text-red-400 font-semibold">
              04 · PLATFORM CAPABILITIES · INTERACTIVE SIMULATION B
            </span>
            <h2
              id="capabilities-heading"
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] leading-[1.05] text-[#171717] dark:text-white"
            >
              Verified attendance &amp; site infrastructure, built to lock out disputes.
            </h2>
          </div>
          <p className="lg:col-span-4 text-sm sm:text-base text-[#737373] dark:text-zinc-400 leading-relaxed">
            Walk through a simulated site check-in below — then explore the server-enforced
            capabilities backing every real Brithak Bandhu project.
          </p>
        </div>

        {/* SIMULATION B: Interactive Attendance Journey */}
        <div className="rounded-2xl border border-[#E7E5E4] dark:border-white/[0.1] bg-white/95 dark:bg-[#0B0C13] shadow-[0_24px_60px_-28px_rgba(234,88,12,0.16)] dark:shadow-none backdrop-blur-sm overflow-hidden">
          <div className="px-5 sm:px-7 py-4 border-b border-[#E7E5E4] dark:border-white/[0.08] bg-gradient-to-r from-[#FFF7ED] via-[#FFFFFF] to-[#FAFAF9] dark:bg-none dark:bg-[#0E1018] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#EA580C] dark:text-red-400 font-semibold">
                Interactive Attendance Journey · Sample Site CR-HTB-26
              </div>
              <div className="text-xs text-[#737373] dark:text-zinc-400">
                Simulated sandbox demonstrating digital check-in, simulated GPS geofencing, 6-digit
                OTP verification, and shift wage locking.
              </div>
            </div>
            <button
              type="button"
              onClick={handleResetJourney}
              className="px-3 py-1.5 rounded-lg border border-[#FED7AA] dark:border-white/15 bg-white hover:bg-[#FFF7ED] dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-xs font-semibold text-[#9A3412] dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Journey</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left 7 Cols: Interactive 4-Step Check-In Controls */}
            <div className="lg:col-span-7 p-5 sm:p-7 space-y-6 border-b lg:border-b-0 lg:border-r border-[#E7E5E4] dark:border-white/[0.08]">
              {/* Step Progress Bar */}
              <div className="grid grid-cols-4 gap-2 text-[11px] font-mono">
                {[
                  { id: 'select', label: '01 Worker' },
                  { id: 'gps_checked', label: '02 GPS (Sim)' },
                  { id: 'otp_issued', label: '03 6-Digit OTP' },
                  { id: 'locked', label: '04 Locked' },
                ].map((s, idx) => {
                  const order: JourneyStep[] = ['select', 'gps_checked', 'otp_issued', 'locked'];
                  const reached = order.indexOf(step) >= idx;
                  const current = step === s.id;
                  return (
                    <div
                      key={s.id}
                      className={`px-2.5 py-2 rounded-lg border text-center font-semibold transition-colors ${
                        current
                          ? 'bg-[#FFF7ED] border-[#F97316] text-[#9A3412] dark:bg-red-600/20 dark:border-red-500/60 dark:text-white'
                          : reached
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-500/10 dark:border-emerald-500/35 dark:text-emerald-300'
                            : 'bg-[#FAFAF9] border-[#E7E5E4] text-[#737373] dark:bg-white/[0.02] dark:border-white/[0.07] dark:text-zinc-500'
                      }`}
                    >
                      {s.label}
                    </div>
                  );
                })}
              </div>

              {/* Worker & Shift Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#171717] dark:text-zinc-200">
                    Select Sample Crew Member
                  </span>
                  <span className="font-mono text-[11px] text-[#737373] dark:text-zinc-500">
                    Masked KYC: {activeWorker.maskedKyc}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SAMPLE_WORKERS.map((worker) => {
                    const active = worker.id === selectedWorkerId;
                    return (
                      <button
                        key={worker.id}
                        type="button"
                        onClick={() => {
                          setSelectedWorkerId(worker.id);
                          setStep('select');
                          setOtpError(null);
                        }}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-gradient-to-br from-[#FFF7ED] via-[#FFFFFF] to-[#FFEDD5]/60 border-[#EA580C] text-[#171717] shadow-[0_8px_22px_-12px_rgba(234,88,12,0.35)] dark:bg-none dark:bg-red-600/15 dark:border-red-500/50 dark:text-white dark:shadow-none'
                            : 'bg-white border-[#E7E5E4] text-[#171717] hover:border-[#FDBA74] hover:bg-[#FFF7ED]/50 dark:bg-[#08090F] dark:border-white/[0.08] dark:text-zinc-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="text-xs font-bold">{worker.name}</div>
                        <div className="text-[11px] text-[#737373] dark:text-zinc-400">{worker.trade}</div>
                        <div className="mt-1.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          INR {worker.dailyWageInr}/day
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="inline-flex items-center gap-1.5 p-1 rounded-lg bg-[#F5F5F4] border border-[#E7E5E4] dark:bg-[#08090F] dark:border-white/[0.08]">
                    {(['FULL', 'HALF'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setShiftType(type)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          shiftType === type
                            ? 'bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white shadow-xs dark:bg-none dark:bg-zinc-100 dark:text-zinc-950'
                            : 'text-[#737373] hover:text-[#171717] dark:text-zinc-400 dark:hover:text-white'
                        }`}
                      >
                        {type === 'FULL' ? 'Full Shift (100%)' : 'Half Shift (50%)'}
                      </button>
                    ))}
                  </div>
                  <div className="font-mono text-xs text-[#737373] dark:text-zinc-300 tabular-nums">
                    Agreed Shift Accrual:{' '}
                    <span className="text-[#171717] dark:text-white font-bold">INR {computedWage}</span>
                  </div>
                </div>
              </div>

              {/* Active Stage Interactive Panel */}
              <div className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.09] bg-gradient-to-br from-[#FAFAF9] via-white to-[#FFF7ED]/70 dark:bg-none dark:bg-[#08090F] p-4 sm:p-5 space-y-4">
                {step === 'select' && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-[#171717] dark:text-white">
                        Step 1: Verify Site Presence (Simulated GPS Geofence)
                      </div>
                      <p className="text-xs text-[#737373] dark:text-zinc-400 leading-relaxed">
                        Checks that{' '}
                        <span className="text-[#171717] dark:text-zinc-200 font-semibold">
                          {activeWorker.name}
                        </span>{' '}
                        is within the active zone ({activeWorker.siteZone}). GPS radar below is a
                        client-side visualization.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRunGpsCheck}
                      className="bb-vibrant-cta px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-all"
                    >
                      <MapPin className="w-4 h-4" />
                      <span>Run Geofence Check</span>
                    </button>
                  </div>
                )}

                {step === 'gps_checked' && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-300 dark:bg-emerald-500/15 dark:border-emerald-500/35 flex items-center justify-center shrink-0">
                          <MapPin className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                            Simulated Geofence Matched · 32m from Site Pin
                          </div>
                          <div className="font-mono text-[11px] text-[#737373] dark:text-zinc-400 tabular-nums">
                            28.6139° N, 77.2090° E · {activeWorker.siteZone} · Demo Visualization
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleIssueOtp}
                        className="bb-vibrant-cta px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-all"
                      >
                        <KeyRound className="w-4 h-4" />
                        <span>Issue 6-Digit Attendance OTP</span>
                      </button>
                    </div>
                  </div>
                )}

                {step === 'otp_issued' && (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#171717] dark:text-white">
                          Step 3: Enter Shift-Bound 6-Digit Attendance OTP
                        </div>
                        <div className="text-xs text-[#737373] dark:text-zinc-400">
                          Single-use code bound to {activeWorker.name} · {shiftType} shift ·{' '}
                          {attemptsLeft} attempts left
                        </div>
                      </div>
                      <div className="px-3 py-1.5 rounded-lg bg-[#FFF7ED] border border-[#FED7AA] font-mono text-xs text-[#9A3412] dark:bg-red-600/15 dark:border-red-500/40 dark:text-red-200 tabular-nums">
                        Sim SMS Code:{' '}
                        <span className="font-bold text-[#EA580C] dark:text-white">{issuedOtp}</span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={enteredOtp}
                        onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit code"
                        aria-label="Enter simulated 6-digit attendance OTP"
                        className="flex-1 px-4 py-2.5 rounded-xl bg-white border border-[#E7E5E4] focus:border-[#EA580C] dark:bg-[#0E1019] dark:border-white/15 dark:focus:border-red-500 focus:outline-none font-mono text-sm tracking-[0.22em] text-[#171717] dark:text-white tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setEnteredOtp(issuedOtp)}
                        className="px-3.5 py-2.5 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] text-xs font-semibold text-[#9A3412] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] dark:border-white/15 dark:text-zinc-200 cursor-pointer transition-colors"
                      >
                        Auto-Fill Code
                      </button>
                      <button
                        type="submit"
                        disabled={attemptsLeft === 0}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Verify &amp; Lock Shift</span>
                      </button>
                    </div>

                    {otpError && (
                      <div role="alert" className="text-xs text-rose-600 dark:text-rose-300 font-medium">
                        {otpError}
                      </div>
                    )}
                  </form>
                )}

                {step === 'locked' && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-100 border border-emerald-300 dark:bg-emerald-500/15 dark:border-emerald-500/35 flex items-center justify-center shrink-0">
                        <Lock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                          Shift Locked &amp; Wage Accrued — INR {computedWage}
                        </div>
                        <p className="text-xs text-[#737373] dark:text-zinc-400 leading-relaxed">
                          Verified shifts lock against retroactive wage tampering. The record has
                          been appended to today&apos;s simulated Attendance Report on the right.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetJourney}
                      className="px-4 py-2.5 rounded-xl bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] text-xs font-semibold text-[#9A3412] dark:bg-white/[0.06] dark:hover:bg-white/[0.1] dark:border-white/15 dark:text-white shrink-0 cursor-pointer transition-colors"
                    >
                      Verify Another Worker
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right 5 Cols: Live Simulated Attendance Report Table */}
            <div className="lg:col-span-5 p-5 sm:p-7 bg-gradient-to-b from-[#FFF7ED]/55 via-white/90 to-[#FAFAF9] dark:bg-none dark:bg-[#090A10] flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#EA580C] dark:text-zinc-400 font-semibold">
                      Simulated Attendance Report
                    </div>
                    <div className="text-xs text-[#737373] dark:text-zinc-500">
                      Locked shifts ready for wage settlement
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-[10px] uppercase text-[#737373] dark:text-zinc-500">
                      Sample Accrual
                    </div>
                    <div className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      INR {totalAccruedInr.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {records.map((row) => (
                    <div
                      key={row.workerId}
                      className="rounded-xl border border-[#E7E5E4] dark:border-white/[0.08] bg-white dark:bg-[#0D0F17] p-3.5 flex items-center justify-between gap-3 shadow-xs dark:shadow-none"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-semibold text-[#171717] dark:text-white truncate">
                            {row.workerName}
                          </span>
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 font-semibold">
                            LOCKED
                          </span>
                        </div>
                        <div className="text-[11px] text-[#737373] dark:text-zinc-400 mt-0.5 truncate">
                          {row.trade} · {row.shiftType} · {row.gpsStatus}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-xs font-bold text-[#171717] dark:text-white tabular-nums">
                          INR {row.wageAccruedInr}
                        </div>
                        <div className="font-mono text-[10px] text-[#737373] dark:text-zinc-500 tabular-nums">
                          {row.lockedAt}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E7E5E4] dark:border-white/[0.08] flex items-center gap-2 text-xs text-[#737373] dark:text-zinc-400">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  Production attendance OTPs use Twilio Verify / server-signed shift tokens.
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Asymmetric Platform Capabilities Architecture (Zero Generic 3x3 Card Slop) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Primary Wide Capability Block */}
          <div className="lg:col-span-7 rounded-2xl border border-[#E7E5E4] dark:border-white/[0.09] bg-gradient-to-br from-white via-[#FFF7ED]/50 to-[#FAFAF9] dark:bg-none dark:bg-[#0B0C13] p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_18px_44px_-24px_rgba(234,88,12,0.14)] dark:shadow-none">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#EA580C] dark:text-red-400 font-semibold">
                <CreditCard className="w-4 h-4" />
                <span>Dual Settlement Engine</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#171717] dark:text-white">
                Razorpay digital payouts &amp; payer-controlled cash verification in one ledger
              </h3>
              <p className="text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
                Real construction sites pay both digitally and in cash. Brithak Bandhu supports
                server-verified Razorpay orders alongside worker-generated 6-digit cash handover
                codes with a mandatory 2-hour confirmation decision window.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E7E5E4] dark:border-white/[0.08] text-xs">
              <div className="rounded-xl bg-white border border-emerald-200/80 dark:bg-[#08090F] dark:border-white/[0.07] p-3.5 space-y-1">
                <div className="font-semibold text-[#171717] dark:text-white flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Append-Only Payment Events</span>
                </div>
                <p className="text-[#737373] dark:text-zinc-400 leading-relaxed">
                  Every order, webhook, handover code check, confirmation, and reversal logs permanently.
                </p>
              </div>
              <div className="rounded-xl bg-white border border-[#FED7AA] dark:bg-[#08090F] dark:border-white/[0.07] p-3.5 space-y-1">
                <div className="font-semibold text-[#171717] dark:text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#EA580C] dark:text-red-400" />
                  <span>Immutable Finalized Receipts</span>
                </div>
                <p className="text-[#737373] dark:text-zinc-400 leading-relaxed">
                  Once settled or past the 2-hour window, records lock permanently for Worker &amp; Builder audits.
                </p>
              </div>
            </div>
          </div>

          {/* Right Stacked Complementary Capabilities */}
          <div className="lg:col-span-5 grid grid-cols-1 gap-5">
            <div className="rounded-2xl border border-[#FED7AA] dark:border-white/[0.09] bg-gradient-to-br from-white via-[#FFF7ED]/65 to-[#FAFAF9] dark:bg-none dark:bg-[#0B0C13] p-6 space-y-2.5 shadow-[0_16px_38px_-24px_rgba(234,88,12,0.16)] dark:shadow-none">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EA580C] dark:text-amber-400 font-semibold">
                  <Scale className="w-4 h-4" />
                  <span>Structured Dispute Mediation</span>
                </span>
                <Building2 className="w-4 h-4 text-[#F97316]/70 dark:text-zinc-600" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#171717] dark:text-white">
                Human review backed by locked shift evidence
              </h3>
              <p className="text-xs sm:text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
                Workers raise timestamped attendance or wage disputes visible to Contractor and
                Builder. Agnes surfaces record mismatches while humans make every final decision.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E7E5E4] dark:border-white/[0.09] bg-gradient-to-br from-white via-[#FAFAF9] to-[#FFF7ED]/65 dark:bg-none dark:bg-[#0B0C13] p-6 space-y-2.5 shadow-[0_16px_38px_-24px_rgba(249,115,22,0.14)] dark:shadow-none">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#C2410C] dark:text-sky-400 font-semibold">
                  <Bell className="w-4 h-4" />
                  <span>Unified Alert &amp; Verification Centre</span>
                </span>
                <ShieldCheck className="w-4 h-4 text-[#EA580C]/70 dark:text-zinc-600" />
              </div>
              <h3 className="font-display text-lg font-bold text-[#171717] dark:text-white">
                Pending confirmations &amp; KYC vault privacy
              </h3>
              <p className="text-xs sm:text-sm text-[#737373] dark:text-zinc-400 leading-relaxed">
                Real-time notification drawer tracks active 2-hour cash confirmation windows while
                personal contact &amp; masked KYC vaults remain strictly owner-isolated.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
