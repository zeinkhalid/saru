import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Code2,
  Copy,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GitBranch,
  HardDrive,
  Layers,
  MessageSquare,
  Minus,
  RefreshCw,
  Search,
  Settings,
  Square,
  StickyNote,
  Terminal,
  X,
} from 'lucide-react';
import {
  detectProviderFromKey,
  PROVIDER_LABELS,
  type AppSettings,
  type ChatMessage,
  type ProjectInfo,
} from '../shared/types';
import { ChatView } from './components/ChatView';
import { GitBriefingView } from './components/GitBriefingView';
import { GlobalGitActivityView } from './components/GlobalGitActivityView';
import { KodaLogo } from './components/KodaLogo';
import { NotesTodosView } from './components/NotesTodosView';
import { SettingsModal } from './components/SettingsModal';
import { StructureView } from './components/StructureView';

type TabId = 'chat' | 'git' | 'structure' | 'notes';
type GlobalMode = 'brain' | 'activity';

export const App: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [indexing, setIndexing] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [globalMode, setGlobalMode] = useState<GlobalMode>('brain');
  const [scanningPC, setScanningPC] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('chat');
  const [projectFilter, setProjectFilter] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [chatHistoryByScope, setChatHistoryByScope] = useState<Record<string, ChatMessage[]>>(
    {}
  );

  useEffect(() => {
    window.brainAPI.windowIsMaximized().then(setIsMaximized).catch(() => {});
  }, []);

  const runIndex = async () => {
    setIndexing(true);
    try {
      const list = await window.brainAPI.indexWorkspaces();
      setProjects(list);
    } finally {
      setIndexing(false);
    }
  };

  useEffect(() => {
    window.brainAPI.getSettings().then((s) => {
      setSettings(s);
      runIndex();
    });
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const filteredProjects = useMemo(() => {
    const q = projectFilter.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.techStack.some((t) => t.toLowerCase().includes(q))
    );
  }, [projects, projectFilter]);

  const ideLabel = useMemo(() => {
    if (!settings) return 'VS Code';
    if (settings.preferredIDE === 'cursor') return 'Cursor';
    if (settings.preferredIDE === 'windsurf') return 'Windsurf';
    if (settings.preferredIDE === 'custom') return 'IDE';
    return 'VS Code';
  }, [settings]);

  const chatScopeKey = selectedProjectId || '__all__';
  const currentMessages = chatHistoryByScope[chatScopeKey] || [];

  const handleScanEntirePC = async () => {
    setScanningPC(true);
    try {
      const res = await window.brainAPI.scanEntirePC();
      setProjects(res.projects);
      const latestSettings = await window.brainAPI.getSettings();
      setSettings(latestSettings);
    } finally {
      setScanningPC(false);
    }
  };

  const handleSelectProject = (id: string | null, nextGlobalMode: GlobalMode = 'brain') => {
    setSelectedProjectId(id);
    if (id === null) {
      setGlobalMode(nextGlobalMode);
      setActiveTab('chat');
    }
  };

  const handleAddWorkspaceQuick = async () => {
    if (!settings) return;
    const picked = await window.brainAPI.pickWorkspaceFolder();
    if (!picked) return;
    if (!settings.workspaceRoots.includes(picked)) {
      const next = await window.brainAPI.saveSettings({
        ...settings,
        workspaceRoots: [...settings.workspaceRoots, picked],
      });
      setSettings(next);
      await runIndex();
    }
  };

  const handleSaveSettings = async (next: AppSettings) => {
    const saved = await window.brainAPI.saveSettings(next);
    setSettings(saved);
    await runIndex();
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0e0e10] text-zinc-100 font-sans">
      {/* Left Sidebar — Lunor / macOS Graphite aesthetic */}
      <aside className="flex w-[264px] shrink-0 flex-col border-r border-white/[0.07] bg-[#131315]">
        {/* Brand Pill (draggable top region) */}
        <div className="titlebar-drag p-3 pb-2">
          <div className="titlebar-no-drag flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#1a1a1d] px-3 py-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <KodaLogo className="h-7 w-7 shrink-0" />
              <div className="min-w-0">
                <h1 className="truncate text-[14px] font-semibold tracking-[-0.02em] text-white">
                  Saru
                </h1>
              </div>
            </div>
            <button
              onClick={runIndex}
              disabled={indexing}
              title="Re-index projects"
              className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${indexing ? 'animate-spin text-white' : ''}`} />
            </button>
          </div>
        </div>

        {/* Search Input with '/' shortcut badge */}
        <div className="px-3 pb-2">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
            <input
              type="text"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              placeholder="Search projects"
              className="w-full rounded-lg border border-transparent bg-transparent py-1.5 pl-8 pr-8 text-[13px] text-zinc-200 placeholder-zinc-500 hover:bg-white/[0.03] focus:border-white/[0.1] focus:bg-[#1a1a1d] focus:outline-none transition"
            />
            <span className="pointer-events-none absolute right-2 rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              /
            </span>
          </div>
        </div>

        {/* Primary Navigation */}
        <div className="px-2.5 space-y-0.5">
          <button
            onClick={() => handleSelectProject(null, 'brain')}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
              selectedProjectId === null && globalMode === 'brain'
                ? 'border border-white/[0.09] bg-[#1e1e21] text-white'
                : 'border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Layers className="h-4 w-4 opacity-80" />
              All Projects
            </span>
            <span className="font-mono text-[11px] tabular-nums text-zinc-500">
              {projects.length}
            </span>
          </button>

          <button
            onClick={() => handleSelectProject(null, 'activity')}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
              selectedProjectId === null && globalMode === 'activity'
                ? 'border border-white/[0.09] bg-[#1e1e21] text-white'
                : 'border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 opacity-80" />
              Git Activity
            </span>
          </button>

          <button
            onClick={handleScanEntirePC}
            disabled={scanningPC}
            className="flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-1.5 text-[13px] font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 disabled:opacity-50 transition"
          >
            <HardDrive className={`h-4 w-4 opacity-80 ${scanningPC ? 'animate-pulse text-white' : ''}`} />
            <span className="truncate">
              {scanningPC ? 'Scanning PC…' : settings?.scanEntirePC ? 'Rescan Entire PC' : 'Scan Entire PC'}
            </span>
          </button>

          <button
            onClick={() => setShowSettings(true)}
            className="flex w-full items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-1.5 text-[13px] font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 transition"
          >
            <Settings className="h-4 w-4 opacity-80" />
            Settings
          </button>
        </div>

        {/* Hairline Divider */}
        <div className="mx-3 my-3 border-t border-white/[0.07]" />

        {/* Projects Section Header */}
        <div className="flex items-center justify-between px-4 pb-1.5">
          <span className="text-[11px] font-medium tracking-wide text-zinc-500">
            Repositories
          </span>
          <button
            onClick={handleAddWorkspaceQuick}
            title="Add workspace folder"
            className="rounded p-0.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200 transition"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Project List */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-2 space-y-0.5">
          {indexing && projects.length === 0 ? (
            <div className="px-3 py-4 text-xs text-zinc-500">Scanning workspaces…</div>
          ) : filteredProjects.length === 0 ? (
            <div className="px-3 py-4 text-xs text-zinc-500">No repositories found.</div>
          ) : (
            filteredProjects.map((proj) => {
              const active = proj.id === selectedProjectId;
              return (
                <button
                  key={proj.id}
                  onClick={() => handleSelectProject(proj.id)}
                  className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                    active
                      ? 'border border-white/[0.09] bg-[#1e1e21] text-white'
                      : 'border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Folder
                      className={`h-3.5 w-3.5 shrink-0 fill-current ${
                        active ? 'text-zinc-200' : 'text-zinc-500 group-hover:text-zinc-300'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium leading-tight">
                        {proj.name}
                      </div>
                      {proj.gitBranch && (
                        <div className="mt-0.5 flex items-center gap-1 font-mono text-[10.5px] text-zinc-500">
                          <GitBranch className="h-2.5 w-2.5" />
                          <span className="truncate">{proj.gitBranch}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  {proj.gitDirtyCount && proj.gitDirtyCount > 0 ? (
                    <span
                      title={`${proj.gitDirtyCount} uncommitted change(s)`}
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/75"
                    />
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Engine Status Card */}
        <div className="p-3 pt-1">
          <div className="rounded-xl border border-white/[0.08] bg-[#18181b] p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-white/80" />
                {settings?.apiMode === 'proxy'
                  ? 'Saru Cloud'
                  : PROVIDER_LABELS[detectProviderFromKey(settings?.devApiKey || '')]}
              </span>
              <span className="font-mono text-[10.5px] text-zinc-500">{ideLabel}</span>
            </div>
            <div className="mt-1 truncate font-mono text-[11px] text-zinc-400">
              {settings?.geminiModel || 'gemini-4-hydrogen'}
            </div>
            <button
              onClick={() => setShowSettings(true)}
              className="mt-2.5 w-full rounded-lg border border-white/[0.09] bg-[#232327] py-1.5 text-xs font-medium text-zinc-100 hover:bg-[#2c2c31] transition"
            >
              Configure
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex flex-1 flex-col overflow-hidden bg-[#0e0e10]">
        {/* Clean Minimal Top Bar (draggable frameless header + custom window controls) */}
        <header className="titlebar-drag flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#111113] pl-6 pr-3 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="truncate text-[15px] font-semibold tracking-[-0.02em] text-white">
                {activeProject
                  ? activeProject.name
                  : globalMode === 'activity'
                    ? 'Git Activity'
                    : 'All Local Projects'}
              </h2>
              {activeProject &&
                activeProject.techStack.slice(0, 4).map((tech) => (
                  <span
                    key={tech}
                    className="rounded-full border border-white/[0.08] bg-[#1a1a1d] px-2.5 py-0.5 text-[11px] font-medium text-zinc-300"
                  >
                    {tech}
                  </span>
                ))}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">
              {activeProject
                ? `${activeProject.path} • ${activeProject.fileCount} files`
                : `${projects.length} indexed repositories across your PC`}
            </p>
          </div>

          <div className="titlebar-no-drag flex items-center gap-2">
            {/* Segmented Pill Tab Switcher */}
            {activeProject && (
              <div className="flex items-center rounded-full border border-white/[0.08] bg-[#161618] p-0.5">
                {(
                  [
                    { id: 'chat', label: 'Ask', icon: MessageSquare },
                    { id: 'git', label: 'Git', icon: GitBranch },
                    { id: 'structure', label: 'Structure', icon: FolderTree },
                    { id: 'notes', label: 'Notes', icon: StickyNote },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                        isActive
                          ? 'bg-[#27272b] text-white shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick Actions */}
            {activeProject && (
              <div className="flex items-center gap-1.5 pl-1">
                <button
                  onClick={() => window.brainAPI.openInIDE(activeProject.path)}
                  className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Open in {ideLabel}
                </button>
                <button
                  onClick={() => window.brainAPI.openInTerminal(activeProject.path)}
                  title="Open Terminal"
                  className="rounded-full border border-white/[0.08] bg-[#1a1a1d] p-1.5 text-zinc-300 hover:bg-[#252529] hover:text-white transition"
                >
                  <Terminal className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => window.brainAPI.openInExplorer(activeProject.path)}
                  title="Open in Explorer"
                  className="rounded-full border border-white/[0.08] bg-[#1a1a1d] p-1.5 text-zinc-300 hover:bg-[#252529] hover:text-white transition"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Custom Frameless Window Controls (matching Koda monochrome theme) */}
            <div className="ml-2 flex items-center gap-1 border-l border-white/[0.08] pl-2.5">
              <button
                onClick={() => window.brainAPI.windowMinimize()}
                title="Minimize"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.07] hover:text-white transition"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={async () => {
                  const max = await window.brainAPI.windowToggleMaximize();
                  setIsMaximized(max);
                }}
                title={isMaximized ? 'Restore' : 'Maximize'}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.07] hover:text-white transition"
              >
                {isMaximized ? (
                  <Copy className="h-3 w-3" />
                ) : (
                  <Square className="h-3 w-3" />
                )}
              </button>
              <button
                onClick={() => window.brainAPI.windowClose()}
                title="Close"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-500/20 hover:text-rose-300 transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Active View */}
        <div className="flex-1 overflow-hidden">
          {!activeProject && globalMode === 'activity' && (
            <GlobalGitActivityView
              ideLabel={ideLabel}
              onSelectProject={(id) => handleSelectProject(id)}
            />
          )}

          {settings &&
            ((activeProject && activeTab === 'chat') ||
              (!activeProject && globalMode === 'brain')) && (
              <ChatView
                activeProject={activeProject}
                projectCount={projects.length}
                settings={settings}
                messages={currentMessages}
                onMessagesChange={(msgs) =>
                  setChatHistoryByScope((prev) => ({ ...prev, [chatScopeKey]: msgs }))
                }
                onOpenSettings={() => setShowSettings(true)}
              />
            )}

          {activeProject && activeTab === 'git' && (
            <GitBriefingView project={activeProject} ideLabel={ideLabel} />
          )}

          {activeProject && activeTab === 'structure' && (
            <StructureView project={activeProject} ideLabel={ideLabel} />
          )}

          {activeProject && activeTab === 'notes' && <NotesTodosView project={activeProject} />}
        </div>
      </main>

      {showSettings && settings && (
        <SettingsModal
          settings={settings}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}
    </div>
  );
};
