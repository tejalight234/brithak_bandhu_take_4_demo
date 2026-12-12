import { AlertTriangle, CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';
import type { OperationalAnomaly } from '../utils/attendanceIntelligence';
import { useAgnesHoverContext } from './agnes';

interface OperationalIntelligencePanelProps {
  theme: 'dark' | 'light';
  anomalies: OperationalAnomaly[];
  onInspectCategory?: (category: OperationalAnomaly['category']) => void;
  onAskAgnes?: () => void;
}

export function OperationalIntelligencePanel({
  theme,
  anomalies,
  onInspectCategory,
  onAskAgnes,
}: OperationalIntelligencePanelProps) {
  const isLight = theme === 'light';
  const hoverCtx = useAgnesHoverContext();

  const highCount = anomalies.filter((a) => a.severity === 'high').length;

  return (
    <div
      onMouseEnter={() =>
        hoverCtx?.scheduleHoverExplanation({
          id: 'agnes-ops-anomaly-panel',
          title: 'Agnes Operational Intelligence',
          detail:
            'Continuously inspects authorized attendance, wage calculations, payments, and disputes for duplicates, mismatches, or unlocked shifts. Never takes unilateral decisions — flags items for human review.',
          state: highCount > 0 ? 'warning' : 'success',
        })
      }
      onMouseLeave={() => hoverCtx?.clearHoverExplanation('agnes-ops-anomaly-panel')}
      className={`p-5 rounded-xl border space-y-4 ${
        isLight
          ? 'bg-white border-[#E7E5E4]'
          : 'bb-glass-dark border-white/[0.1]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#EA580C] dark:text-red-400" />
          <h3 className={`font-display text-sm font-semibold ${isLight ? 'text-[#171717]' : 'text-white'}`}>
            Agnes Operational Intelligence &amp; Anomaly Monitor
          </h3>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className={`font-mono text-[11px] px-2 py-0.5 rounded-md border ${
              highCount > 0
                ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30'
                : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0] dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30'
            }`}
          >
            {anomalies.length === 0
              ? 'All Clear'
              : `${anomalies.length} item${anomalies.length === 1 ? '' : 's'} · ${highCount} priority`}
          </span>
          {onAskAgnes && (
            <button
              type="button"
              onClick={onAskAgnes}
              className="text-xs font-medium text-[#EA580C] dark:text-red-400 hover:underline cursor-pointer"
            >
              Ask Agnes
            </button>
          )}
        </div>
      </div>

      {anomalies.length === 0 ? (
        <div
          className={`flex items-center gap-2.5 text-xs p-3 rounded-lg border ${
            isLight
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
              : 'bg-emerald-950/20 border-emerald-500/25 text-emerald-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            No duplicate shifts, wage discrepancies, payment failures, or unresolved disputes
            detected in your authorized workspace records.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {anomalies.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className={`p-3.5 rounded-lg border space-y-1.5 ${
                item.severity === 'high'
                  ? isLight
                    ? 'bg-[#FEF2F2] border-[#FECACA]'
                    : 'bg-red-950/20 border-red-900/40'
                  : isLight
                    ? 'bg-[#FFFBEB] border-[#FDE68A]'
                    : 'bg-amber-950/15 border-amber-500/25'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {item.severity === 'high' ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-[#B91C1C] dark:text-red-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] dark:text-amber-400 shrink-0" />
                  )}
                  <span className={isLight ? 'text-[#171717]' : 'text-white'}>{item.title}</span>
                </div>
                <span className="font-mono text-[10px] uppercase text-[#737373] dark:text-zinc-400 shrink-0">
                  {item.category}
                </span>
              </div>
              <p className={`text-xs leading-relaxed ${isLight ? 'text-[#525252]' : 'text-zinc-300'}`}>
                {item.detail}
              </p>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#B45309] dark:text-amber-400">
                  {item.requiresHumanReview ? 'Human Review Required' : 'Pending Verification'}
                </span>
                {onInspectCategory && (
                  <button
                    type="button"
                    onClick={() => onInspectCategory(item.category)}
                    className="text-[11px] font-medium text-[#EA580C] dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Inspect →
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
