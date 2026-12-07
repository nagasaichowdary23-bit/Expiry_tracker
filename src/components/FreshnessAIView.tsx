import React, { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.ts';
import { formatTimestampInTz } from '../i18n.ts';
import type { ChatMessage, FamilyGroup, UserProfile } from '../types.ts';

interface FreshnessAIViewProps {
  user: UserProfile;
  timezone: string;
  familyGroups: FamilyGroup[];
}

const STARTER_PROMPTS = [
  'What should I use first?',
  'Which products will expire this week?',
  'What can I cook using my available vegetables?',
  'Which products are low in stock?',
  'Give me a weekly waste reduction summary.',
];

export const FreshnessAIView: React.FC<FreshnessAIViewProps> = ({
  user,
  timezone,
  familyGroups,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [targetOwnerId, setTargetOwnerId] = useState(user.id);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const availableOwners = React.useMemo(() => {
    const map = new Map<string, string>();
    map.set(user.id, `${user.fullName} (My Inventory)`);
    for (const g of familyGroups) {
      if (!map.has(g.ownerUserId)) {
        map.set(g.ownerUserId, `${g.ownerName} (${g.name})`);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [user.id, user.fullName, familyGroups]);

  useEffect(() => {
    const loadHistory = async () => {
      setLoadingHistory(true);
      try {
        const res = await apiRequest<{ messages: ChatMessage[] }>('/api/ai/history');
        setMessages(res.messages);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Unable to load conversation history.');
      } finally {
        setLoadingHistory(false);
      }
    };
    void loadHistory();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setError(null);
    setSending(true);
    setInput('');
    try {
      const res = await apiRequest<{
        userMessage: ChatMessage;
        assistantMessage: ChatMessage;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          targetOwnerId,
        }),
      });
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Freshness AI could not respond.');
      setInput(clean);
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    await apiRequest('/api/ai/history', { method: 'DELETE' });
    setMessages([]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-600" />
            Freshness AI Assistant
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Analyzes your real database inventory for meal ideas, expiry priorities, and safe storage tips.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {availableOwners.length > 1 && (
            <select
              value={targetOwnerId}
              onChange={(e) => setTargetOwnerId(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-medium"
            >
              {availableOwners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {/* Chat Container */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col h-[540px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loadingHistory ? (
            <p className="text-sm text-slate-500">Loading conversation...</p>
          ) : messages.length === 0 ? (
            <div className="py-8 max-w-xl mx-auto text-center space-y-4">
              <Sparkles className="h-9 w-9 text-emerald-600 mx-auto" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-zinc-100">
                Ask anything about your inventory
              </h2>
              <p className="text-sm text-slate-600 dark:text-zinc-400">
                Freshness AI never invents items and never recommends consuming expired food or medicines. Try a starter question below:
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100'
                  }`}
                >
                  <div>{m.content}</div>
                  <div
                    className={`mt-1.5 text-[10px] font-mono tabular-nums ${
                      m.role === 'user' ? 'text-emerald-100' : 'text-slate-400'
                    }`}
                  >
                    {formatTimestampInTz(m.createdAt, timezone)}
                  </div>
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-slate-100 dark:bg-zinc-800 px-4 py-3 text-sm text-slate-500 dark:text-zinc-400">
                Analyzing live inventory...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-6 mb-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-2 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-slate-200 dark:border-zinc-800 p-4 flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Freshness AI about expiry dates, recipes, or restocking..."
            className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
