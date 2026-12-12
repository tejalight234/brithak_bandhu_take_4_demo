import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Phone,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { OtpDigitInput } from './ui/OtpDigitInput';

interface PhoneOtpModalProps {
  open: boolean;
  onClose: () => void;
}

export function PhoneOtpModal({ open, onClose }: PhoneOtpModalProps) {
  const {
    sendPhoneLoginOtp,
    verifyPhoneLoginOtp,
    resetPhoneLoginFlow,
    signInWithGoogle,
    phoneOtpPending,
    phoneOtpMasked,
    authError,
    clearAuthError,
  } = useAuth();
  const { theme } = useTheme();

  const [phoneInput, setPhoneInput] = useState('+91');
  const [otpInput, setOtpInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        resetPhoneLoginFlow();
        setLocalError(null);
        setStatusNotice(null);
        setVerifiedSuccess(false);
        setOtpInput('');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose, resetPhoneLoginFlow]);

  if (!open) return null;

  const activeError = localError || authError;

  const handleClose = () => {
    if (busy) return;
    resetPhoneLoginFlow();
    setLocalError(null);
    setStatusNotice(null);
    setVerifiedSuccess(false);
    setOtpInput('');
    onClose();
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setLocalError(null);
    setStatusNotice(null);
    setVerifiedSuccess(false);
    clearAuthError();
    setBusy(true);
    try {
      const res = await sendPhoneLoginOtp(phoneInput.trim());
      setOtpInput('');
      setStatusNotice(
        res.message ||
          `SMS verification code sent via Twilio to ${res.maskedPhone}. Enter the 6-digit code to sign in.`,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to send SMS verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (busy) return;
    setLocalError(null);
    setStatusNotice(null);
    clearAuthError();
    setBusy(true);
    try {
      const res = await sendPhoneLoginOtp(phoneInput.trim());
      setOtpInput('');
      setStatusNotice(
        `Fresh SMS verification code dispatched to ${res.maskedPhone}. Enter the 6-digit code below.`,
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to resend SMS code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setLocalError(null);
    clearAuthError();
    setBusy(true);
    try {
      await verifyPhoneLoginOtp(otpInput.trim());
      setOtpInput('');
      setStatusNotice('Mobile number verified via SMS OTP. Opening your workspace...');
      setVerifiedSuccess(true);
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeNumber = () => {
    resetPhoneLoginFlow();
    setLocalError(null);
    setStatusNotice(null);
    setVerifiedSuccess(false);
    setOtpInput('');
  };

  const handleSwitchToGoogle = async () => {
    handleClose();
    await signInWithGoogle();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-otp-modal-title"
    >
      <div className="relative w-full max-w-md bg-white dark:bg-[#101119] text-[#171717] dark:text-zinc-100 border border-[#E7E5E4] dark:border-white/[0.14] rounded-2xl shadow-xl dark:shadow-[0_24px_64px_rgba(0,0,0,0.82)] overflow-hidden transition-colors">
        <div className="h-[3px] w-full bb-crimson-gradient" />
        <div className="p-6 sm:p-7 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#EA580C] dark:text-red-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Twilio SMS OTP</span>
              </div>
              <h2
                id="phone-otp-modal-title"
                className="font-display text-xl font-bold tracking-tight text-[#171717] dark:text-white"
              >
                {phoneOtpPending ? 'Enter 6-digit SMS code' : 'Sign in with Phone OTP'}
              </h2>
              <p className="text-xs sm:text-[13px] text-[#737373] dark:text-zinc-400 leading-relaxed">
                {phoneOtpPending
                  ? `Enter the 6-digit verification code delivered via SMS to ${phoneOtpMasked || 'your phone'}.`
                  : 'Enter your mobile number to receive a live 6-digit verification code via Twilio SMS.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close phone sign-in"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white hover:bg-[#F5F5F4] dark:hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {statusNotice && !activeError && (
            <div
              role="status"
              className={`p-3.5 rounded-lg border text-xs sm:text-[13px] leading-relaxed flex items-start gap-2.5 ${
                verifiedSuccess
                  ? 'bg-[#F0FDF4] dark:bg-emerald-950/50 border-[#BBF7D0] dark:border-emerald-500/40 text-[#15803D] dark:text-emerald-200'
                  : 'bg-[#F0FDF4] dark:bg-emerald-950/40 border-[#BBF7D0] dark:border-emerald-500/30 text-[#15803D] dark:text-emerald-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusNotice}</span>
            </div>
          )}

          {activeError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-red-950/50 border border-[#FECACA] dark:border-red-900/50 text-xs sm:text-[13px] text-[#B91C1C] dark:text-red-200 leading-relaxed flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{activeError}</span>
            </div>
          )}

          {!phoneOtpPending ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="bb-login-phone"
                  className="block text-xs font-medium text-[#171717] dark:text-zinc-300"
                >
                  Mobile Number (E.164 with country code)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#737373] dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="bb-login-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="+91 7563965747"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white dark:bg-[#08090F] border border-[#E7E5E4] dark:border-white/[0.14] focus:border-[#EA580C] dark:focus:border-red-500 rounded-xl text-sm font-mono text-[#171717] dark:text-white focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-[#737373] dark:text-zinc-400">
                  Normalized in E.164 format and delivered via Twilio Programmable SMS.
                </p>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 dark:shadow-[0_10px_24px_rgba(220,38,38,0.28)] disabled:opacity-55 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending SMS Code...</span>
                  </>
                ) : (
                  <>
                    <span>Send SMS OTP</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-2.5">
                <span className="block text-xs font-medium text-[#171717] dark:text-zinc-300">
                  6-Digit Verification Code
                </span>
                <OtpDigitInput
                  value={otpInput}
                  onChange={(val) => {
                    setOtpInput(val);
                    if (localError) setLocalError(null);
                  }}
                  disabled={busy}
                  theme={theme === 'dark' ? 'glass' : 'light'}
                  idPrefix="login-otp"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={busy || otpInput.length !== 6}
                className="w-full py-2.5 px-4 bg-[#EA580C] hover:bg-[#C2410C] dark:bg-red-600 dark:hover:bg-red-500 dark:shadow-[0_10px_24px_rgba(220,38,38,0.28)] disabled:opacity-50 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying SMS Code...</span>
                  </>
                ) : (
                  <span>Verify Code &amp; Sign In</span>
                )}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={handleChangeNumber}
                  disabled={busy}
                  className="text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white underline cursor-pointer"
                >
                  Change number
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 font-medium text-[#EA580C] dark:text-red-400 hover:text-[#C2410C] dark:hover:text-red-300 disabled:text-zinc-400 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Resend OTP</span>
                </button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-[#E7E5E4] dark:border-white/[0.08] flex items-center justify-between gap-3 text-xs text-[#737373] dark:text-zinc-400">
            <span>Prefer Google account sign-in?</span>
            <button
              type="button"
              onClick={handleSwitchToGoogle}
              className="font-medium text-[#EA580C] dark:text-red-400 hover:underline transition-colors cursor-pointer"
            >
              Continue with Google →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
