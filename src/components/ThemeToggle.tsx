import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

/**
 * Dual-mode Light / Dark toggle with warm orange active state in Light Mode
 * and restored obsidian/crimson styling in Dark Mode.
 */
export function ThemeToggle({ compact = false, className = '' }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const isLight = theme === 'light';
  const isDark = theme === 'dark';

  if (compact) {
    return (
      <div
        role="group"
        aria-label="Theme mode"
        className={`flex items-center gap-1 p-0.5 rounded-lg border border-[#E7E5E4] dark:border-white/[0.12] bg-[#F5F5F4] dark:bg-[#0D0E14] transition-colors ${className}`}
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          aria-pressed={isLight}
          aria-label="Switch to Light Mode"
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            isLight
              ? 'bg-white text-[#171717] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
              : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
          }`}
        >
          <Sun className={`w-3.5 h-3.5 shrink-0 ${isLight ? 'text-[#EA580C]' : ''}`} />
          <span>Light</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme('dark')}
          aria-pressed={isDark}
          aria-label="Switch to Dark Mode"
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            isDark
              ? 'bg-red-600/20 text-white border border-red-500/40 shadow-[0_2px_10px_rgba(220,38,38,0.22)]'
              : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
          }`}
        >
          <Moon className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-red-400' : ''}`} />
          <span>Dark</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme mode"
      className={`inline-flex items-center p-0.5 rounded-lg border border-[#E7E5E4] dark:border-white/[0.12] bg-[#F5F5F4] dark:bg-[#0D0E14] transition-colors ${className}`}
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={isLight}
        aria-label="Light Mode"
        title="Light Mode"
        className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
          isLight
            ? 'bg-white text-[#EA580C] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
            : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
        }`}
      >
        <Sun className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        aria-label="Dark Mode"
        title="Dark Mode"
        className={`inline-flex items-center justify-center w-7 h-7 rounded-md transition-colors cursor-pointer ${
          isDark
            ? 'bg-red-600/25 text-red-400 border border-red-500/40 shadow-[0_2px_10px_rgba(220,38,38,0.22)]'
            : 'text-[#737373] dark:text-zinc-400 hover:text-[#171717] dark:hover:text-white'
        }`}
      >
        <Moon className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
