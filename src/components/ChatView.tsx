import React, { useEffect, useRef, useState } from 'react';
import { Orb } from '@yogesharc/thinking-orbs';
import {
  ArrowUp,
  Code2,
  FileCode2,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppSettings, ChatMessage, ProjectInfo, SearchHit } from '../../shared/types';
import { KodaLogo } from './KodaLogo';
import { MarkdownView } from './MarkdownView';

interface ChatViewProps {
  activeProject: ProjectInfo | null;
  projectCount: number;
  settings: AppSettings;
  messages: ChatMessage[];
  onMessagesChange: (msgs: ChatMessage[]) => void;
  onOpenSettings: () => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  activeProject,
  projectCount,
  settings,
  messages,
  onMessagesChange,
  onOpenSettings,
}) => {
  const [input, setInput] = useState('');
  const [composerMode, setComposerMode] = useState<'ask' | 'search'>('ask');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [instantHits, setInstantHits] = useState<SearchHit[] | null>(null);
  const [expandedSource, setExpandedSource] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading, instantHits]);

  const suggestions = activeProject
    ? [
        `Explain the folder structure of ${activeProject.name}`,
        `Where are the main entry points in ${activeProject.name}?`,
        `Summarize what this project does and its stack`,
        `Find any auth, API, or database logic here`,
      ]
    : [
        'Where did I write authentication or login logic?',
        'Which of my projects use Next.js or TypeScript?',
        'Give me an overview of my indexed local repos',
        'Where do I have API routes or backend endpoints?',
      ];

  const handleAsk = async (customQuery?: string) => {
    const query = (customQuery ?? input).trim();
    if (!query || loading) return;

    setError(null);
    setInstantHits(null);
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: query,
      timestamp: Date.now(),
    };
    const nextMessages = [...messages, userMsg];
    onMessagesChange(nextMessages);
    setInput('');
    setLoading(true);

    try {
      const history = nextMessages.slice(-8, -1).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await window.brainAPI.askBrain({
        query,
        projectId: activeProject ? activeProject.id : null,
        history,
      });

      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: res.answer,
        sources: res.sources,
        model: res.model,
        timestamp: Date.now(),
      };
      onMessagesChange([...nextMessages, assistantMsg]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleInstantSearch = async (customQuery?: string) => {
    const query = (customQuery ?? input).trim();
    if (!query) return;
    setError(null);
    const hits = await window.brainAPI.searchCode(query, activeProject ? activeProject.id : null);
    setInstantHits(hits);
  };

  const handleSubmit = () => {
    if (composerMode === 'search') handleInstantSearch();
    else handleAsk();
  };

  return (
    <div className="flex h-full flex-col bg-[#0e0e10]">
      {/* Scrollable Feed */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="mx-auto w-full max-w-5xl space-y-5">
          {(messages.length > 0 || instantHits) && (
            <div className="flex justify-end">
              <button
                onClick={() => {
                  onMessagesChange([]);
                  setInstantHits(null);
                  setError(null);
                }}
                className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            </div>
          )}

          {/* Instant Offline Search Results */}
          {instantHits && (
            <div className="animate-koda-msg rounded-2xl border border-white/[0.09] bg-[#161618] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <Orb state="searching" variant="lighthouse" size={16} className="text-zinc-200" />
                  Instant Local Search · {instantHits.length} match(es)
                </div>
                <button
                  onClick={() => setInstantHits(null)}
                  className="text-xs text-zinc-500 hover:text-zinc-200"
                >
                  Dismiss
                </button>
              </div>
              {instantHits.length === 0 ? (
                <p className="text-xs text-zinc-500">No matching code snippets found.</p>
              ) : (
                <div className="space-y-2">
                  {instantHits.map((hit, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-white/[0.07] bg-[#111113] p-3"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-mono text-zinc-200">
                          {hit.projectName}/{hit.relativePath}{' '}
                          <span className="text-zinc-500">
                            L{hit.startLine}-{hit.endLine}
                          </span>
                        </span>
                        <button
                          onClick={() => window.brainAPI.openInIDE(hit.fullPath)}
                          className="shrink-0 flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200 transition"
                        >
                          <Code2 className="h-3 w-3" />
                          Launch
                        </button>
                      </div>
                      <pre className="max-h-36 overflow-auto font-mono text-[11.5px] text-zinc-400">
                        {hit.snippet}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Empty State */}
          {messages.length === 0 && !instantHits && (
            <div className="animate-koda-msg pt-8 pb-4 space-y-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#151518]">
                  <Orb state="idle" variant="blink" size={32} className="text-zinc-200" />
                </div>
                <div>
                  <h2 className="text-2xl font-semibold tracking-[-0.03em] text-white">
                    {activeProject ? `Ask ${activeProject.name}` : 'Welcome back.'}
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-400">
                    Query code, Git history, and notes across{' '}
                    {activeProject ? activeProject.name : `all ${projectCount} repositories on your PC`}.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {suggestions.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleAsk(prompt)}
                    className="rounded-2xl border border-white/[0.08] bg-[#161618] p-4 text-left text-[13px] text-zinc-300 hover:border-white/[0.18] hover:bg-[#1c1c1f] hover:text-white active:scale-[0.99] transition duration-200"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Messages */}
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`animate-koda-msg flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={
                  msg.role === 'user'
                    ? 'max-w-xl rounded-2xl bg-[#27272b] border border-white/[0.09] px-4 py-2.5 text-[13.5px] text-white'
                    : 'w-full rounded-2xl border border-white/[0.08] bg-[#161618] p-5'
                }
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <>
                    <div className="mb-3 flex items-center justify-between text-[11px] text-zinc-500">
                      <span className="flex items-center gap-2 font-medium text-zinc-200">
                        <KodaLogo className="h-4 w-4 shrink-0" />
                        Saru
                      </span>
                      {msg.model && (
                        <span className="font-mono text-[10.5px]">{msg.model}</span>
                      )}
                    </div>
                    <MarkdownView content={msg.content} />

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-4 border-t border-white/[0.07] pt-3">
                        <div className="mb-2 text-[11px] font-medium text-zinc-500">
                          Sources ({msg.sources.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources.map((src, sIdx) => {
                            const key = `${msg.id}-${sIdx}`;
                            const isOpen = expandedSource === key;
                            return (
                              <button
                                key={key}
                                onClick={() => setExpandedSource(isOpen ? null : key)}
                                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition ${
                                  isOpen
                                    ? 'border-white/30 bg-[#27272b] text-white'
                                    : 'border-white/[0.08] bg-[#111113] text-zinc-300 hover:border-white/20'
                                }`}
                              >
                                <FileCode2 className="h-3 w-3 text-zinc-400" />
                                {src.projectName}/{src.relativePath}:{src.startLine}
                              </button>
                            );
                          })}
                        </div>

                        {msg.sources.map((src, sIdx) => {
                          const key = `${msg.id}-${sIdx}`;
                          if (expandedSource !== key) return null;
                          return (
                            <div
                              key={`preview-${key}`}
                              className="mt-2.5 rounded-xl border border-white/[0.08] bg-[#0e0e10] p-3.5"
                            >
                              <div className="mb-2 flex items-center justify-between text-xs">
                                <span className="font-mono text-zinc-200">
                                  {src.projectName}/{src.relativePath} (L{src.startLine}-
                                  {src.endLine})
                                </span>
                                <button
                                  onClick={() => window.brainAPI.openInIDE(src.fullPath)}
                                  className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200 transition"
                                >
                                  Launch in IDE
                                </button>
                              </div>
                              <pre className="max-h-52 overflow-auto font-mono text-[11.5px] text-zinc-400">
                                {src.snippet}
                              </pre>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="animate-koda-msg flex w-fit items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#161618] px-4 py-2.5 text-xs text-zinc-200">
              <Orb state="reasoning" variant="twins" size={22} className="text-zinc-100" />
              <span className="animate-pulse">Thinking with {settings.geminiModel}…</span>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
              <div className="font-semibold text-rose-300 mb-1">AI Request Failed</div>
              <p className="whitespace-pre-wrap leading-relaxed">{error}</p>
              <button
                onClick={onOpenSettings}
                className="mt-3 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-zinc-200 transition"
              >
                Open Settings
              </button>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Floating Bottom Composer — Image 3 style */}
      <div className="px-8 pb-6 pt-2">
        <div className="mx-auto w-full max-w-5xl rounded-2xl border border-white/[0.1] bg-[#161618] p-3.5 shadow-2xl">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              composerMode === 'search'
                ? 'Instant offline keyword search across files (0 AI tokens)…'
                : activeProject
                  ? `Ask anything about ${activeProject.name}…`
                  : 'Ask anything across all your local projects…'
            }
            className="w-full bg-transparent px-2 py-1.5 text-[14px] text-white placeholder-zinc-500 focus:outline-none"
          />

          <div className="mt-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenSettings}
                title="Configure AI engine & IDE"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.09] bg-[#1f1f23] text-zinc-300 hover:bg-[#2a2a2f] hover:text-white transition"
              >
                <Plus className="h-4 w-4" />
              </button>
              <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.06] bg-[#121214]">
                {loading ? (
                  <Orb state="reasoning" variant="twins" size={18} className="text-zinc-200" />
                ) : composerMode === 'search' && input.trim() ? (
                  <Orb state="searching" variant="lighthouse" size={18} className="text-zinc-200" />
                ) : input.trim() ? (
                  <Orb state="using" variant="type" size={18} className="text-zinc-200" />
                ) : (
                  <Orb state="idle" variant="default" size={18} className="text-zinc-400" />
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Ask | Search segmented pill */}
              <div className="flex items-center rounded-full border border-white/[0.08] bg-[#111113] p-0.5">
                <button
                  onClick={() => setComposerMode('ask')}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    composerMode === 'ask'
                      ? 'bg-[#27272b] text-white'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Ask
                </button>
                <button
                  onClick={() => setComposerMode('search')}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    composerMode === 'search'
                      ? 'bg-[#27272b] text-white'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Search
                </button>
              </div>

              {/* Circular Monochrome White Send Button */}
              <button
                onClick={handleSubmit}
                disabled={!input.trim() || loading}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-30 transition"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
