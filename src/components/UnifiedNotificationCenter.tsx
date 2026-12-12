import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  ScanFace,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SIMULATED_FACE_OUTCOME_META,
  createSimulatedFaceEvent,
  type ShiftWindowLabel,
  type SimulatedFaceOutcome,
  type SimulatedFaceVerificationEvent,
} from '../utils/attendanceIntelligence';
import { useAgnesHoverContext } from './agnes';
import type { AccountRole, AttendanceRecord, NotificationRecord } from '../types';

interface UnifiedNotificationCenterProps {
  theme: 'dark' | 'light';
  role: AccountRole;
  notifications: NotificationRecord[];
  onMarkNotificationRead?: (notificationId: string) => void;
  simulatedFaceEvents: SimulatedFaceVerificationEvent[];
  onSimulatedFaceEventsChange: React.Dispatch<
    React.SetStateAction<SimulatedFaceVerificationEvent[]>
  >;
  attendance?: AttendanceRecord[];
  onReviewAttendance: () => void;
  onNavigateCategory?: (category: NotificationRecord['category']) => void;
}

const DEMO_WORKERS = [
  {
    name: 'Ramesh Kumar Yadav (Demo Worker)',
    category: 'Skilled Worker (Demo)' as const,
    site: 'CodeRED Horizon Tower — Block B',
  },
  {
    name: 'Sunil Paswan (Demo Worker)',
    category: 'Profile-Less Dihadi Worker (Demo)' as const,
    site: 'Metro Depot Phase II — Pier Yard',
  },
  {
    name: 'Imran Ansari (Demo Worker)',
    category: 'Skilled Worker (Demo)' as const,
    site: 'CodeRED Horizon Tower — Block B',
  },
];

const SHIFT_WINDOWS: ShiftWindowLabel[] = [
  'Morning Shift',
  'Evening Shift',
  'Night Shift',
  'Overtime Shift',
];

const OUTCOME_OPTIONS: { id: SimulatedFaceOutcome; shortLabel: string }[] = [
  { id: 'demo_match_successful', shortLabel: 'Demo Match OK' },
  { id: 'no_match_human_review', shortLabel: 'No Match (Human)' },
  { id: 'verification_pending', shortLabel: 'Pending' },
  { id: 'multiple_demo_records', shortLabel: 'Duplicate Demo' },
  { id: 'verification_failed', shortLabel: 'Failed (Retry)' },
  { id: 'manual_review_required', shortLabel: 'Manual Review' },
];

const DEFAULT_HEADER_HEIGHT_PX = 64;

export function UnifiedNotificationCenter({
  theme,
  role,
  notifications,
  onMarkNotificationRead,
  simulatedFaceEvents,
  onSimulatedFaceEventsChange,
  attendance = [],
  onReviewAttendance,
  onNavigateCategory,
}: UnifiedNotificationCenterProps) {
  const isLight = theme === 'light';
  const hoverCtx = useAgnesHoverContext();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'all' | 'face' | 'ops'>('all');
  const [selectedWorkerIdx, setSelectedWorkerIdx] = useState(0);
  const [selectedShift, setSelectedShift] = useState<ShiftWindowLabel>('Morning Shift');

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const unreadRealCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );
  const unreadSimCount = useMemo(
    () => simulatedFaceEvents.filter((e) => !e.read).length,
    [simulatedFaceEvents],
  );
  const totalUnread = unreadRealCount + unreadSimCount;
  const totalCount = simulatedFaceEvents.length + notifications.length;

  const syncHeaderOffset = useCallback(() => {
    if (typeof document === 'undefined') return;
    const headerEl = triggerRef.current?.closest('header');
    let measured = DEFAULT_HEADER_HEIGHT_PX;
    if (headerEl) {
      const rect = headerEl.getBoundingClientRect();
      if (Number.isFinite(rect.bottom) && rect.bottom > 0) {
        measured = Math.min(160, Math.max(48, Math.round(rect.bottom)));
      }
    }
    document.documentElement.style.setProperty('--bb-notif-drawer-top', `${measured}px`);
  }, []);

  const closeDrawer = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  // Measure header height, handle Escape key, and prevent background scroll bleed while open
  useEffect(() => {
    if (!open) return;

    syncHeaderOffset();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDrawer();
      }
    };

    const handleViewportChange = () => {
      syncHeaderOffset();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, { passive: true });

    const focusTimer = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange);
      window.cancelAnimationFrame(focusTimer);
    };
  }, [open, syncHeaderOffset, closeDrawer]);

  const handleTriggerSimulatedEvent = (outcome: SimulatedFaceOutcome) => {
    const worker = DEMO_WORKERS[selectedWorkerIdx] || DEMO_WORKERS[0];
    const matchingAtt = attendance.find((a) =>
      worker.name.toLowerCase().includes(a.workerName.toLowerCase()),
    );
    const nextEvent = createSimulatedFaceEvent({
      outcome,
      workerName: worker.name,
      workerCategoryLabel: worker.category,
      siteName: matchingAtt?.projectName || worker.site,
      shiftLabel: selectedShift,
      relatedAttendanceId: matchingAtt?.id,
    });

    onSimulatedFaceEventsChange((prev) => [nextEvent, ...prev].slice(0, 25));

    const meta = SIMULATED_FACE_OUTCOME_META[outcome];
    hoverCtx?.setValidationReaction({
      fieldId: 'sim-face-event',
      state:
        meta.tone === 'success'
          ? 'success'
          : meta.tone === 'error'
            ? 'error'
            : meta.tone === 'warning'
              ? 'warning'
              : 'listening',
      message: `[Simulated Demo] ${meta.statusLabel} for ${worker.name} (${selectedShift}). ${meta.attendanceNote}`,
    });
  };

  const handleMarkSimRead = (id: string) => {
    onSimulatedFaceEventsChange((prev) =>
      prev.map((ev) => (ev.id === id ? { ...ev, read: true } : ev)),
    );
  };

  const handleMarkHumanReviewed = (id: string) => {
    onSimulatedFaceEventsChange((prev) =>
      prev.map((ev) => (ev.id === id ? { ...ev, humanReviewed: true, read: true } : ev)),
    );
    hoverCtx?.setValidationReaction({
      fieldId: 'sim-face-reviewed',
      state: 'success',
      message:
        '[Simulated Demo] Human supervisor review logged — worker attendance preserved without automatic absence.',
    });
  };

  const handleMarkAllRead = () => {
    onSimulatedFaceEventsChange((prev) => prev.map((ev) => ({ ...ev, read: true })));
    if (onMarkNotificationRead) {
      notifications.filter((n) => !n.read).forEach((n) => onMarkNotificationRead(n.id));
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return 'Just now';
    }
  };

  // Render backdrop + drawer via React Portal directly under document.body so they
  // escape the sticky header's backdrop-filter containing block and z-index stack.
  const portalOverlay =
    open && typeof document !== 'undefined'
      ? createPortal(
          <>
            {/* Layer 2: Dedicated Background Dimming Backdrop (never wraps the drawer) */}
            <div
              data-testid="notification-drawer-backdrop"
              aria-hidden="true"
              onClick={closeDrawer}
              className="fixed inset-0 z-[60] bg-black/50 transition-opacity"
            />

            {/* Layer 3: Fixed Top-Right Notification Drawer Positioned Below App Header */}
            <aside
              data-testid="notification-drawer"
              data-bb-worker-portal={isLight ? 'true' : undefined}
              role="dialog"
              aria-modal="true"
              aria-labelledby="bb-notification-center-title"
              onClick={(e) => e.stopPropagation()}
              className={`fixed right-0 top-[var(--bb-notif-drawer-top,4rem)] h-[calc(100dvh-var(--bb-notif-drawer-top,4rem))] z-[70] w-full sm:w-[min(400px,92vw)] md:w-[400px] max-w-[100vw] flex flex-col border-l border-t overflow-hidden ${
                isLight
                  ? 'bg-[#FAF9F6] border-zinc-900/12 text-zinc-950 shadow-[-16px_0_40px_rgba(17,17,22,0.18)]'
                  : 'bg-[#0C0C12] border-white/[0.12] text-zinc-100 shadow-[-16px_0_48px_rgba(0,0,0,0.72)]'
              }`}
            >
              {/* Layer 4a: Fixed Drawer Header */}
              <div
                className={`relative z-10 shrink-0 px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
                  isLight ? 'border-zinc-900/10 bg-white' : 'border-white/[0.08] bg-[#12121A]'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell className={`w-4 h-4 shrink-0 ${isLight ? 'text-[#EA580C]' : 'text-red-400'}`} />
                    <h2
                      id="bb-notification-center-title"
                      className="font-display text-sm sm:text-base font-bold truncate"
                    >
                      Notification &amp; Verification Centre
                    </h2>
                  </div>
                  <p className={`text-[11px] truncate ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    {totalUnread} unread · Role view:{' '}
                    <span className="font-mono uppercase">{role}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {totalUnread > 0 && (
                    <button
                      type="button"
                      data-testid="notification-mark-all-read"
                      onClick={handleMarkAllRead}
                      className={`text-[11px] px-2.5 py-1.5 rounded-lg font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        isLight
                          ? 'text-zinc-700 hover:bg-zinc-900/8'
                          : 'text-zinc-200 hover:bg-white/[0.08]'
                      }`}
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    ref={closeButtonRef}
                    type="button"
                    data-testid="notification-drawer-close"
                    onClick={closeDrawer}
                    aria-label="Close notification centre"
                    className={`min-w-[36px] min-h-[36px] p-1.5 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                      isLight
                        ? 'hover:bg-zinc-900/8 text-zinc-700'
                        : 'hover:bg-white/[0.1] text-zinc-300 hover:text-white'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Layer 4b: Fixed Filter Strip */}
              <div
                className={`relative z-10 shrink-0 px-4 sm:px-5 py-2.5 border-b flex flex-wrap items-center gap-1.5 ${
                  isLight ? 'border-zinc-900/8 bg-zinc-50/90' : 'border-white/[0.06] bg-[#101017]'
                }`}
              >
                {[
                  { id: 'all' as const, label: `All (${totalCount})` },
                  { id: 'face' as const, label: `Simulated Face (${simulatedFaceEvents.length})` },
                  { id: 'ops' as const, label: `Site Alerts (${notifications.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilter(t.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      filter === t.id
                        ? isLight
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-red-600 text-white'
                        : isLight
                          ? 'text-[#737373] hover:bg-[#FFF7ED] hover:text-[#171717]'
                          : 'text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Layer 4c: Independently Scrollable Notification Feed (no horizontal overflow) */}
              <div
                data-testid="notification-drawer-scroll-body"
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-5 space-y-5"
              >
                {/* Demo Simulation Controls (Zero Camera, Zero Biometrics) */}
                {filter !== 'ops' && (
                  <div
                    className={`p-3.5 sm:p-4 rounded-xl border space-y-3 min-w-0 ${
                      isLight
                        ? 'bg-amber-50/85 border-amber-300/70 text-amber-950'
                        : 'bg-amber-950/20 border-amber-500/30 text-amber-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <ScanFace className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="font-display text-xs font-bold uppercase tracking-wider leading-snug break-words">
                          Demo Simulation Controls · Face Verification
                        </span>
                      </div>
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
                        SIMULATED
                      </span>
                    </div>
                    <p
                      className={`text-[11px] leading-relaxed ${
                        isLight ? 'text-amber-900' : 'text-amber-200/85'
                      }`}
                    >
                      Synthetic notification workflow only — no camera access, no biometric capture,
                      no facial recognition. Trigger sample outcomes below to test human review flows:
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Select demo worker for simulation"
                        value={selectedWorkerIdx}
                        onChange={(e) => setSelectedWorkerIdx(Number(e.target.value))}
                        className={`w-full min-w-0 rounded-lg px-2.5 py-1.5 text-xs border ${
                          isLight
                            ? 'bg-white border-amber-300 text-zinc-900'
                            : 'bg-[#14141B] border-white/12 text-white'
                        }`}
                      >
                        {DEMO_WORKERS.map((w, idx) => (
                          <option key={w.name} value={idx}>
                            {w.name.replace(' (Demo Worker)', '')}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Select shift window for simulation"
                        value={selectedShift}
                        onChange={(e) => setSelectedShift(e.target.value as ShiftWindowLabel)}
                        className={`w-full min-w-0 rounded-lg px-2.5 py-1.5 text-xs border ${
                          isLight
                            ? 'bg-white border-amber-300 text-zinc-900'
                            : 'bg-[#14141B] border-white/12 text-white'
                        }`}
                      >
                        {SHIFT_WINDOWS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {OUTCOME_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleTriggerSimulatedEvent(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border text-left truncate transition-colors cursor-pointer ${
                            isLight
                              ? 'bg-white hover:bg-amber-100 border-amber-300/80 text-zinc-900'
                              : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/[0.12] text-zinc-100'
                          }`}
                        >
                          + {opt.shortLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Simulated Face Verification Events */}
                {filter !== 'ops' && (
                  <div className="space-y-3 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3
                        className={`text-xs font-mono uppercase tracking-wider ${
                          isLight ? 'text-zinc-500' : 'text-zinc-400'
                        }`}
                      >
                        Face Verification Events (Simulated Demo)
                      </h3>
                    </div>

                    {simulatedFaceEvents.map((ev) => {
                      const meta = SIMULATED_FACE_OUTCOME_META[ev.outcome];
                      const toneBorder =
                        meta.tone === 'success'
                          ? isLight
                            ? 'border-emerald-300 bg-emerald-50/50'
                            : 'border-emerald-500/30 bg-emerald-950/15'
                          : meta.tone === 'error'
                            ? isLight
                              ? 'border-rose-300 bg-rose-50/60'
                              : 'border-rose-500/35 bg-rose-950/20'
                            : meta.tone === 'warning'
                              ? isLight
                                ? 'border-amber-300 bg-amber-50/60'
                                : 'border-amber-500/30 bg-amber-950/15'
                              : isLight
                                ? 'border-zinc-200 bg-white'
                                : 'border-white/[0.1] bg-white/[0.03]';

                      return (
                        <div
                          key={ev.id}
                          className={`p-3.5 rounded-xl border space-y-2 min-w-0 ${toneBorder} ${
                            !ev.read ? 'ring-1 ring-red-500/35' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-600/15 text-red-500 font-semibold">
                                  Simulated Event
                                </span>
                                {!ev.read && (
                                  <span
                                    className="w-2 h-2 rounded-full bg-red-500 shrink-0"
                                    aria-label="Unread"
                                  />
                                )}
                              </div>
                              <div className="font-display text-sm font-bold leading-snug break-words">
                                Face Verification Event · {ev.statusLabel}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono shrink-0 flex items-center gap-1 ${
                                isLight ? 'text-zinc-500' : 'text-zinc-400'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              {formatTime(ev.timestampIso)}
                            </span>
                          </div>

                          <div
                            className={`text-xs space-y-1 break-words ${
                              isLight ? 'text-zinc-700' : 'text-zinc-300'
                            }`}
                          >
                            <div>
                              <strong>Worker:</strong> {ev.workerName} ·{' '}
                              <span className="text-[11px] opacity-80">{ev.workerCategoryLabel}</span>
                            </div>
                            <div>
                              <strong>Site:</strong> {ev.siteName}
                            </div>
                            <div>
                              <strong>Shift:</strong> {ev.shiftLabel}
                            </div>
                            <div>
                              <strong>Attendance:</strong> {ev.attendanceNote}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                handleMarkSimRead(ev.id);
                                closeDrawer();
                                onReviewAttendance();
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                isLight ? 'bg-[#EA580C] hover:bg-[#C2410C]' : 'bg-red-600 hover:bg-red-500'
                              }`}
                            >
                              <span>Review Attendance</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>

                            {ev.requiresHumanReview && !ev.humanReviewed && role !== 'worker' && (
                              <button
                                type="button"
                                onClick={() => handleMarkHumanReviewed(ev.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                  isLight
                                    ? 'bg-white border-emerald-600/40 text-emerald-800 hover:bg-emerald-50'
                                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Mark Human Reviewed</span>
                              </button>
                            )}

                            {ev.humanReviewed && (
                              <span className="text-[11px] font-semibold text-emerald-500 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Human Review Completed
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Real Firestore Site Notifications */}
                {filter !== 'face' && (
                  <div className="space-y-2.5 min-w-0">
                    <h3
                      className={`text-xs font-mono uppercase tracking-wider ${
                        isLight ? 'text-zinc-500' : 'text-zinc-400'
                      }`}
                    >
                      Firestore Site Notifications
                    </h3>
                    {notifications.length === 0 ? (
                      <div
                        className={`p-4 rounded-xl border text-xs ${
                          isLight
                            ? 'bg-white border-zinc-200 text-zinc-500'
                            : 'bg-white/[0.02] border-white/[0.08] text-zinc-400'
                        }`}
                      >
                        No persisted Firestore site notifications yet. Payment, attendance, and
                        dispute updates appear here automatically.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 rounded-xl border space-y-1.5 min-w-0 ${
                            isLight
                              ? 'bg-white border-zinc-200'
                              : 'bg-white/[0.03] border-white/[0.08]'
                          } ${!n.read ? 'ring-1 ring-red-500/35' : ''}`}
                        >
                          <div className="flex items-start justify-between gap-2 min-w-0">
                            <div className="font-display text-xs font-bold flex items-center gap-1.5 min-w-0">
                              {n.category === 'Agnes' ? (
                                <Sparkles className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              ) : n.category === 'Dispute' ? (
                                <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              )}
                              <span className="break-words">{n.title}</span>
                            </div>
                            <span className="font-mono text-[10px] uppercase opacity-70 shrink-0">
                              {n.category}
                            </span>
                          </div>
                          <p
                            className={`text-xs break-words ${
                              isLight ? 'text-zinc-600' : 'text-zinc-400'
                            }`}
                          >
                            {n.body}
                          </p>
                          <div className="flex items-center gap-3 pt-1">
                            {onNavigateCategory && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (!n.read && onMarkNotificationRead) {
                                    onMarkNotificationRead(n.id);
                                  }
                                  closeDrawer();
                                  onNavigateCategory(n.category);
                                }}
                                className={`text-[11px] font-medium hover:underline cursor-pointer ${
                                  isLight ? 'text-[#EA580C]' : 'text-red-400'
                                }`}
                              >
                                Open {n.category}
                              </button>
                            )}
                            {!n.read && onMarkNotificationRead && (
                              <button
                                type="button"
                                onClick={() => onMarkNotificationRead(n.id)}
                                className={`text-[11px] cursor-pointer ${
                                  isLight
                                    ? 'text-zinc-500 hover:text-zinc-900'
                                    : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Layer 4d: Fixed Footer */}
              <div
                className={`relative z-10 shrink-0 px-4 sm:px-5 py-3 border-t flex items-center justify-between gap-3 ${
                  isLight ? 'border-zinc-900/10 bg-white' : 'border-white/[0.08] bg-[#12121A]'
                }`}
              >
                <span className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  Showing {totalCount} notification{totalCount === 1 ? '' : 's'} · Press Esc to close
                </span>
                <button
                  type="button"
                  onClick={closeDrawer}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    isLight
                      ? 'border-zinc-900/15 bg-zinc-50 hover:bg-zinc-100 text-zinc-800'
                      : 'border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200'
                  }`}
                >
                  Close
                </button>
              </div>
            </aside>
          </>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid="notification-alerts-trigger"
        onClick={() => {
          if (!open) syncHeaderOffset();
          setOpen((prev) => !prev);
        }}
        onMouseEnter={() =>
          hoverCtx?.scheduleHoverExplanation({
            id: 'unified-notif-bell',
            title: 'Notification Centre & Simulated Face Check-In',
            detail:
              'Inspect real site alerts alongside the Simulated Face-Verification notification feed (zero camera/biometrics). Judges can trigger synthetic check-in outcomes inside.',
            state: totalUnread > 0 ? 'warning' : 'listening',
          })
        }
        onMouseLeave={() => hoverCtx?.clearHoverExplanation('unified-notif-bell')}
        aria-label={`Open notifications (${totalUnread} unread)`}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative min-w-[40px] min-h-[40px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
          isLight
            ? 'bg-white/85 border-zinc-900/12 text-zinc-700 hover:bg-white hover:text-zinc-950'
            : 'bg-white/[0.05] border-white/[0.11] text-zinc-200 hover:bg-white/[0.1] hover:text-white'
        }`}
      >
        <Bell className="w-4 h-4" />
        <span className="hidden xl:inline">Alerts</span>
        {totalUnread > 0 && (
          <span
            className={`min-w-[18px] h-[18px] px-1 rounded-md text-white font-mono text-[10px] font-semibold inline-flex items-center justify-center ${
              isLight ? 'bg-[#EA580C]' : 'bg-red-600'
            }`}
          >
            {totalUnread > 9 ? '9+' : totalUnread}
          </span>
        )}
      </button>

      {portalOverlay}
    </>
  );
}
