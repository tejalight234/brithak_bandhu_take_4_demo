import { Building2, HardHat, Loader2, Shield, Users } from 'lucide-react';
import { useAgnesHoverContext } from './agnes/AgnesHoverContext';
import type { AccountRole, DemoPersonaId } from '../types';

interface DemoPersonaSwitcherProps {
  activeRole?: AccountRole;
  activePersona?: DemoPersonaId;
  onSelectRole?: (role: AccountRole) => void;
  onSelect?: (persona: DemoPersonaId) => void;
  switching?: boolean;
  theme?: 'dark' | 'light';
  compact?: boolean;
}

const ROLE_OPTIONS: {
  role: AccountRole;
  personaId: DemoPersonaId;
  label: string;
  title: string;
  hoverDetail: string;
  icon: typeof Building2;
}[] = [
  {
    role: 'builder',
    personaId: 'builder',
    label: 'Builder',
    title: 'Switch to Builder Dashboard',
    hoverDetail:
      'Open the Builder Command Dashboard to view sites, contractors, attendance locks, wage ledgers, and disputes in the shared demo dataset.',
    icon: Building2,
  },
  {
    role: 'contractor',
    personaId: 'contractor',
    label: 'Contractor',
    title: 'Switch to Contractor Dashboard',
    hoverDetail:
      'Open the Contractor Operations Dashboard to manage assigned projects, crew rosters, attendance logs, work records, and disputes.',
    icon: Users,
  },
  {
    role: 'worker',
    personaId: 'skilled_worker',
    label: 'Worker',
    title: 'Switch to Worker Dashboard',
    hoverDetail:
      'Open the Worker Portal to inspect assigned sites, attendance shifts, wage balances, receipts, and dispute support.',
    icon: HardHat,
  },
];

function resolveRole(activeRole?: AccountRole, activePersona?: DemoPersonaId): AccountRole {
  if (activeRole) return activeRole;
  if (activePersona === 'builder') return 'builder';
  if (activePersona === 'contractor') return 'contractor';
  return 'worker';
}

export function DemoPersonaSwitcher({
  activeRole,
  activePersona,
  onSelectRole,
  onSelect,
  switching = false,
  theme = 'dark',
  compact = false,
}: DemoPersonaSwitcherProps) {
  const hoverCtx = useAgnesHoverContext();
  const isLight = theme === 'light';
  const currentRole = resolveRole(activeRole, activePersona);

  const handleChoose = (option: (typeof ROLE_OPTIONS)[number]) => {
    if (switching || option.role === currentRole) return;
    if (onSelectRole) {
      onSelectRole(option.role);
    } else if (onSelect) {
      onSelect(option.personaId);
    }
  };

  return (
    <div
      role="group"
      aria-label="Multi-role dashboard switcher"
      data-testid="top-role-switcher"
      className={`inline-flex items-center gap-0.5 rounded-lg p-0.5 border ${
        isLight
          ? 'bg-[#F5F5F4] border-[#E7E5E4]'
          : 'bg-[#0D0E14] border-white/[0.12]'
      }`}
    >
      {!compact && (
        <span
          className={`hidden lg:inline-flex items-center gap-1 px-2 text-[11px] font-medium ${
            isLight ? 'text-[#737373]' : 'text-zinc-400'
          }`}
          title="Isolated multi-role presentation switcher"
        >
          {switching ? (
            <Loader2 className={`w-3 h-3 animate-spin ${isLight ? 'text-[#EA580C]' : 'text-red-400'}`} />
          ) : (
            <Shield className={`w-3 h-3 ${isLight ? 'text-[#EA580C]' : 'text-red-400'}`} />
          )}
          Role
        </span>
      )}
      {ROLE_OPTIONS.map((option) => {
        const Icon = option.icon;
        const active = currentRole === option.role;
        return (
          <button
            key={option.role}
            type="button"
            disabled={switching}
            onClick={() => handleChoose(option)}
            onMouseEnter={() =>
              hoverCtx?.scheduleHoverExplanation({
                id: `role-switcher-${option.role}`,
                title: option.title,
                detail: option.hoverDetail,
                state: 'listening',
              })
            }
            onMouseLeave={() => hoverCtx?.clearHoverExplanation(`role-switcher-${option.role}`)}
            onFocus={() =>
              hoverCtx?.scheduleHoverExplanation({
                id: `role-switcher-${option.role}`,
                title: option.title,
                detail: option.hoverDetail,
                state: 'listening',
              })
            }
            onBlur={() => hoverCtx?.clearHoverExplanation(`role-switcher-${option.role}`)}
            aria-pressed={active}
            title={option.title}
            data-role-option={option.role}
            className={`${
              compact ? 'px-2.5 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
            } font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-65 ${
              active
                ? isLight
                  ? 'bg-white text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  : 'bg-red-600/20 text-white border border-red-500/40 shadow-[0_2px_10px_rgba(220,38,38,0.22)]'
                : isLight
                  ? 'text-[#737373] hover:text-[#171717]'
                  : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? (isLight ? 'text-[#EA580C]' : 'text-red-400') : ''}`} />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
