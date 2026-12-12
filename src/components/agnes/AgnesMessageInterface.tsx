import React, { useEffect, useRef } from 'react';
import { Loader2, RotateCcw, Send, ShieldCheck, Square } from 'lucide-react';
import type { AgnesChatMessage } from './types';

interface AgnesMessageInterfaceProps {
  messages: AgnesChatMessage[];
  input: string;
  onInputChange: (val: string) => void;
  onInputFocus?: () => void;
  onInputBlur?: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onSelectSuggestion: (prompt: string) => void;
  onStopStreaming?: () => void;
  onRetryLast?: () => void;
  canRetry?: boolean;
  activeToolNote?: string | null;
  loadingHistory?: boolean;
  suggestions: string[];
  sending: boolean;
  placeholder?: string;
  theme?: 'dark' | 'light';
}

const TOOL_LABELS: Record<string, string> = {
  get_workspace_summary: 'Workspace summary',
  get_otp_verification_ledger: 'OTP attendance ledger',
  analyze_wage_and_attendance_consistency: 'Wage & attendance audit',
  get_workflow_guide: 'Workflow guide',
};

function formatMessageTime(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatToolLabel(toolName: string): string {
  return TOOL_LABELS[toolName] || toolName.replace(/_/g, ' ');
}

export function AgnesMessageInterface({
  messages,
  input,
  onInputChange,
  onInputFocus,
  onInputBlur,
  onSubmit,
  onSelectSuggestion,
  onStopStreaming,
  onRetryLast,
  canRetry = false,
  activeToolNote = null,
  loadingHistory = false,
  suggestions,
  sending,
  placeholder = 'Ask Agnes about wages, attendance, or disputes...',
  theme = 'dark',
}: AgnesMessageInterfaceProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const isLight = theme === 'light';

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, sending, activeToolNote]);

  const hasStreamingMessage = messages.some((m) => m.streaming);

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
        {loadingHistory ? (
          <div className="space-y-3 py-6">
            <div
              className={`flex items-center gap-2.5 text-xs ${
                isLight ? 'text-[#737373]' : 'text-zinc-400'
              }`}
            >
              <Loader2
                className={`w-4 h-4 animate-spin shrink-0 ${
                  isLight ? 'text-[#EA580C]' : 'text-red-400'
                }`}
              />
              <span>Loading your conversation history...</span>
            </div>
            <div
              className={`h-16 rounded-lg animate-pulse ${
                isLight ? 'bg-[#F5F5F4]' : 'bg-white/[0.06]'
              }`}
            />
            <div
              className={`h-12 w-3/4 ml-auto rounded-lg animate-pulse ${
                isLight ? 'bg-[#F5F5F4]' : 'bg-white/[0.06]'
              }`}
            />
          </div>
        ) : (
          <>
            {messages.map((m, i) => {
              const timeLabel = formatMessageTime(m.createdAt);
              const isUser = m.sender === 'user';
              return (
                <div
                  key={m.id || `${m.sender}-${i}`}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? isLight
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-red-600 text-white shadow-[0_6px_18px_rgba(220,38,38,0.22)]'
                        : m.isError
                          ? isLight
                            ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]'
                            : 'bg-red-950/35 border border-red-900/50 text-red-200'
                          : isLight
                            ? 'bg-[#FAFAF9] border border-[#E7E5E4] text-[#171717]'
                            : 'bg-[#0D0E14] border border-white/[0.1] text-zinc-100'
                    }`}
                  >
                    {m.text}
                    {m.streaming && (
                      <span
                        aria-hidden="true"
                        className={`inline-block w-1.5 h-4 ml-1 align-middle rounded-xs animate-pulse ${
                          isLight ? 'bg-[#EA580C]' : 'bg-red-400'
                        }`}
                      />
                    )}
                  </div>

                  {/* Subtle metadata row: tool checks + timestamp */}
                  {((!isUser && m.toolsUsed && m.toolsUsed.length > 0) || timeLabel) && (
                    <div className="mt-1 px-1 flex flex-wrap items-center gap-2 text-[11px] text-[#737373] dark:text-zinc-500">
                      {!isUser && m.toolsUsed && m.toolsUsed.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck
                            className={`w-3 h-3 ${
                              isLight ? 'text-[#15803D]' : 'text-emerald-400'
                            }`}
                          />
                          <span>
                            Checked {m.toolsUsed.map(formatToolLabel).join(', ')}
                          </span>
                        </span>
                      )}
                      {timeLabel && <span>{timeLabel}</span>}
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (!hasStreamingMessage || activeToolNote) && (
              <div
                className={`flex items-center gap-2.5 text-xs ${
                  isLight ? 'text-[#737373]' : 'text-zinc-400'
                }`}
              >
                <Loader2
                  className={`w-4 h-4 animate-spin shrink-0 ${
                    isLight ? 'text-[#EA580C]' : 'text-red-400'
                  }`}
                />
                <span>
                  {activeToolNote
                    ? activeToolNote
                    : 'Agnes is inspecting your authorized records...'}
                </span>
              </div>
            )}

            {canRetry && !sending && onRetryLast && (
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={onRetryLast}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white border-[#E7E5E4] text-[#171717] hover:bg-[#F5F5F4]'
                      : 'bg-white/[0.05] border-white/[0.1] text-zinc-200 hover:bg-white/[0.09]'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry last message</span>
                </button>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Contextual Role-Aware Suggested Follow-Up Prompts */}
      <div
        className={`px-6 py-3 border-t flex flex-wrap gap-2 ${
          isLight ? 'border-[#E7E5E4] bg-[#FAFAF9]' : 'border-white/[0.08] bg-[#07070B]'
        }`}
      >
        {suggestions.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending || loadingHistory}
            onClick={() => onSelectSuggestion(prompt)}
            className={`text-xs rounded-md px-3 py-1.5 transition-colors text-left cursor-pointer disabled:opacity-50 ${
              isLight
                ? 'text-[#171717] bg-white hover:bg-[#FFF7ED] border border-[#E7E5E4] hover:border-[#FED7AA]'
                : 'text-zinc-200 hover:text-white bg-white/[0.04] hover:bg-red-600/15 border border-white/[0.1] hover:border-red-500/35'
            }`}
          >
            {prompt}
          </button>
        ))}
      </div>

      <form
        onSubmit={onSubmit}
        className={`p-4 border-t flex items-center gap-2 ${
          isLight ? 'border-[#E7E5E4] bg-white' : 'border-white/[0.08] bg-[#0D0E14]'
        }`}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onFocus={onInputFocus}
          onBlur={onInputBlur}
          placeholder={placeholder}
          maxLength={2000}
          disabled={loadingHistory}
          className={`flex-1 rounded-lg px-3.5 py-2.5 text-sm disabled:opacity-60 ${
            isLight
              ? 'bb-glass-light-input placeholder:text-[#737373]'
              : 'bb-glass-dark-input placeholder:text-zinc-500'
          }`}
        />
        {sending && onStopStreaming ? (
          <button
            type="button"
            onClick={onStopStreaming}
            className={`min-w-[42px] min-h-[42px] px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
              isLight
                ? 'bg-[#171717] hover:bg-zinc-800 text-white'
                : 'bg-zinc-100 hover:bg-white text-zinc-950'
            }`}
            aria-label="Stop Agnes response"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={sending || loadingHistory || !input.trim()}
            className={`min-w-[42px] min-h-[42px] rounded-lg text-white disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer ${
              isLight
                ? 'bg-[#EA580C] hover:bg-[#C2410C]'
                : 'bg-red-600 hover:bg-red-500 shadow-[0_6px_18px_rgba(220,38,38,0.28)]'
            }`}
            aria-label="Send message to Agnes"
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>
    </>
  );
}
