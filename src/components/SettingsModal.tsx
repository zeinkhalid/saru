import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, KeyRound, X } from 'lucide-react';
import {
  detectProviderFromKey,
  PROVIDER_LABELS,
  PROVIDER_MODELS,
  type AppSettings,
  type PreferredIDE,
} from '../../shared/types';

interface SettingsModalProps {
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);

  const detectedProvider = useMemo(
    () => detectProviderFromKey(draft.devApiKey || ''),
    [draft.devApiKey]
  );

  const availableModels = useMemo(() => {
    if (draft.apiMode === 'proxy') {
      return PROVIDER_MODELS.gemini;
    }
    if (detectedProvider !== 'unknown') {
      return PROVIDER_MODELS[detectedProvider];
    }
    return PROVIDER_MODELS.gemini;
  }, [draft.apiMode, detectedProvider]);

  const handleApiKeyChange = (val: string) => {
    const provider = detectProviderFromKey(val);
    let nextModel = draft.geminiModel;
    if (provider !== 'unknown') {
      const models = PROVIDER_MODELS[provider];
      if (!models.some((m) => m.id === nextModel)) {
        nextModel = models[0].id;
      }
    }
    setDraft({ ...draft, devApiKey: val, geminiModel: nextModel });
  };

  const handleModeSwitch = (mode: 'proxy' | 'direct') => {
    let nextModel = draft.geminiModel;
    if (mode === 'proxy') {
      if (!PROVIDER_MODELS.gemini.some((m) => m.id === nextModel)) {
        nextModel = PROVIDER_MODELS.gemini[0].id;
      }
    } else {
      const provider = detectProviderFromKey(draft.devApiKey || '');
      if (provider !== 'unknown' && !PROVIDER_MODELS[provider].some((m) => m.id === nextModel)) {
        nextModel = PROVIDER_MODELS[provider][0].id;
      }
    }
    setDraft({ ...draft, apiMode: mode, geminiModel: nextModel });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/[0.1] bg-[#161618] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-white">
            Saru Settings
          </h2>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-zinc-400 hover:bg-white/[0.07] hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5 space-y-5">
          {/* Connection Mode */}
          <div>
            <label className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              AI Connection Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleModeSwitch('proxy')}
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition ${
                  draft.apiMode === 'proxy'
                    ? 'border-white/25 bg-[#222226]'
                    : 'border-white/[0.07] bg-[#111113] hover:border-white/15'
                }`}
              >
                <Cloud className="mt-0.5 h-4 w-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">Saru Cloud (For Users)</div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">
                    Zero setup — works out of the box
                  </div>
                </div>
              </button>

              <button
                onClick={() => handleModeSwitch('direct')}
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left transition ${
                  draft.apiMode === 'direct'
                    ? 'border-white/25 bg-[#222226]'
                    : 'border-white/[0.07] bg-[#111113] hover:border-white/15'
                }`}
              >
                <KeyRound className="mt-0.5 h-4 w-4 text-zinc-200 shrink-0" />
                <div>
                  <div className="text-xs font-semibold text-white">Direct API Key (Dev)</div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">
                    Auto-detects Gemini, Claude, GPT, Groq, OpenRouter
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Endpoint / Auto-Detect API Key + Model Selector */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#111113] p-4">
            {draft.apiMode === 'proxy' ? (
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Saru Proxy URL</label>
                <input
                  type="text"
                  value={draft.proxyUrl}
                  onChange={(e) => setDraft({ ...draft, proxyUrl: e.target.value })}
                  placeholder="https://koda-api-coral.vercel.app/api/chat"
                  className="w-full rounded-lg border border-white/[0.09] bg-[#18181b] px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-white/30 focus:outline-none"
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-[11px] text-zinc-400">
                      API Key (any provider — auto-detected)
                    </label>
                    {draft.devApiKey?.trim() &&
                      (detectedProvider !== 'unknown' ? (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Detected: {PROVIDER_LABELS[detectedProvider]}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-300">
                          <AlertCircle className="h-3 w-3" />
                          Unrecognized key prefix
                        </span>
                      ))}
                  </div>
                  <input
                    type="password"
                    value={draft.devApiKey || ''}
                    onChange={(e) => handleApiKeyChange(e.target.value)}
                    placeholder="AIza... / AQ... (Gemini), sk-ant-... (Claude), sk-... (OpenAI), gsk_... (Groq), sk-or-... (OpenRouter)"
                    className="w-full rounded-lg border border-white/[0.09] bg-[#18181b] px-3 py-2 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">
                {draft.apiMode === 'direct' && detectedProvider !== 'unknown'
                  ? `${PROVIDER_LABELS[detectedProvider]} Model`
                  : 'AI Model'}
              </label>
              <select
                value={draft.geminiModel}
                onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                className="w-full rounded-lg border border-white/[0.09] bg-[#18181b] px-3 py-2 text-xs text-zinc-100 focus:border-white/30 focus:outline-none"
              >
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* IDE & PC Discovery */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#111113] p-4">
            <div className="text-xs font-semibold text-zinc-200">
              IDE Launcher & PC Discovery
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 rounded-xl bg-[#18181b] p-1 border border-white/[0.06]">
              {(
                [
                  { id: 'vscode', label: 'VS Code' },
                  { id: 'cursor', label: 'Cursor' },
                  { id: 'windsurf', label: 'Windsurf' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: PreferredIDE; label: string }>
              ).map((ide) => (
                <button
                  key={ide.id}
                  onClick={() => setDraft({ ...draft, preferredIDE: ide.id })}
                  className={`rounded-lg py-1.5 text-xs font-medium transition ${
                    draft.preferredIDE === ide.id
                      ? 'bg-[#2a2a2f] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {ide.label}
                </button>
              ))}
            </div>

            {draft.preferredIDE === 'custom' && (
              <input
                type="text"
                value={draft.customIDECommand}
                onChange={(e) => setDraft({ ...draft, customIDECommand: e.target.value })}
                placeholder="Custom IDE CLI or .exe path"
                className="w-full rounded-lg border border-white/[0.09] bg-[#18181b] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-white/30 focus:outline-none"
              />
            )}

            <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  Auto-Scan Entire PC for Projects
                </div>
                <div className="text-[11px] text-zinc-500">
                  Finds Git & code repos across Desktop, Documents, OneDrive, and drives
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.scanEntirePC}
                onChange={(e) => setDraft({ ...draft, scanEntirePC: e.target.checked })}
                className="h-4 w-4 accent-emerald-400"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] bg-[#121214] px-5 py-3.5">
          <button
            onClick={onClose}
            className="rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 transition"
          >
            {saving ? 'Saving…' : 'Save & Re-index'}
          </button>
        </div>
      </div>
    </div>
  );
};
