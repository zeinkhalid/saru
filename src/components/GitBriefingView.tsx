import React, { useEffect, useMemo, useState } from 'react';
import { Orb } from '@yogesharc/thinking-orbs';
import {
  AlertCircle,
  Code2,
  GitBranch,
  GitCommitHorizontal,
  RefreshCw,
} from 'lucide-react';
import type { GitBriefingData, ProjectInfo } from '../../shared/types';
import { BranchTreeMap, type BranchMapNode } from './BranchTreeMap';
import { MarkdownView } from './MarkdownView';

interface GitBriefingViewProps {
  project: ProjectInfo;
  ideLabel: string;
}

export const GitBriefingView: React.FC<GitBriefingViewProps> = ({ project, ideLabel }) => {
  const [git, setGit] = useState<GitBriefingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'map' | 'table'>('map');
  const [aiBriefing, setAiBriefing] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const loadGit = async () => {
    setLoading(true);
    try {
      const data = await window.brainAPI.getGitBriefing(project.path);
      setGit(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setAiBriefing(null);
    setAiError(null);
    loadGit();
  }, [project.id]);

  const handleGenerateAI = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const text = await window.brainAPI.generateAIGitBriefing(project.id);
      setAiBriefing(text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
    }
  };

  const gitMapRoot: BranchMapNode | null = useMemo(() => {
    if (!git || !git.isGitRepo) return null;

    const branchChildren: BranchMapNode[] = (
      git.branches.length > 0 ? git.branches : [git.branch]
    )
      .slice(0, 6)
      .map((b) => ({
        id: `branch-${b}`,
        label: b,
        sublabel: b === git.branch ? 'HEAD' : undefined,
        tone: b === git.branch ? 'emerald' : 'default',
      }));

    const workingTreeChildren: BranchMapNode[] =
      git.changedFiles.length === 0
        ? [{ id: 'wt-clean', label: 'Working tree clean', tone: 'emerald' }]
        : git.changedFiles.slice(0, 7).map((f, idx) => ({
            id: `wt-${idx}`,
            label: f.file,
            sublabel: f.status,
            tone: f.status.includes('?')
              ? 'emerald'
              : f.status.includes('D')
                ? 'rose'
                : 'amber',
            onClick: () => window.brainAPI.openInIDE(`${project.path}\\${f.file}`),
          }));

    const commitChildren: BranchMapNode[] =
      git.recentCommits.length === 0
        ? [{ id: 'c-none', label: 'No commits yet' }]
        : git.recentCommits.slice(0, 7).map((c) => ({
            id: `commit-${c.hash}`,
            label: c.subject.length > 34 ? `${c.subject.slice(0, 34)}…` : c.subject,
            sublabel: c.shortHash,
          }));

    const syncChildren: BranchMapNode[] = [
      {
        id: 'sync-ahead',
        label: `${git.ahead} ahead · ${git.behind} behind`,
        tone: git.ahead > 0 ? 'amber' : 'default',
      },
      {
        id: 'sync-stash',
        label: `${git.stashCount} stash${git.stashCount === 1 ? '' : 'es'}`,
      },
      ...(git.remoteUrl
        ? [
            {
              id: 'sync-remote',
              label: git.remoteUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 34),
            },
          ]
        : []),
    ];

    return {
      id: 'git-root',
      label: project.name,
      children: [
        { id: 'grp-branches', label: 'Branches', children: branchChildren },
        { id: 'grp-wt', label: 'Working Tree', children: workingTreeChildren },
        { id: 'grp-commits', label: 'Recent Commits', children: commitChildren },
        { id: 'grp-sync', label: 'Sync & Remote', children: syncChildren },
      ],
    };
  }, [git, project.name, project.path]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2.5 text-xs text-zinc-400">
        <Orb state="searching" size={20} className="text-zinc-200" />
        Reading Git state for {project.name}…
      </div>
    );
  }

  if (!git || !git.isGitRepo) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-[#161618]">
          <GitBranch className="h-5 w-5 text-zinc-500" />
        </div>
        <h3 className="text-sm font-semibold text-zinc-100">Not a Git Repository</h3>
        <p className="mt-1 max-w-md text-xs text-zinc-500">
          {project.name} doesn’t have a <code className="font-mono text-zinc-300">.git</code>{' '}
          directory yet.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-8 py-6">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        {/* Clean Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.1] bg-[#1a1a1d]">
              <GitBranch className="h-4 w-4 text-zinc-200" />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-white">
                Git Map · {git.branch}
              </h3>
              <p className="text-xs text-zinc-500 tabular-nums">
                {git.branches.length || 1} branch(es) · {git.recentCommits.length} recent commits
                · {git.changedFiles.length === 0 ? 'clean' : `${git.changedFiles.length} modified`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadGit}
              title="Refresh Git status"
              className="rounded-full border border-white/[0.08] bg-[#1a1a1d] p-1.5 text-zinc-400 hover:text-white transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>

            <div className="flex items-center rounded-full border border-white/[0.08] bg-[#141416] p-0.5">
              <button
                onClick={() => setViewMode('map')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  viewMode === 'map'
                    ? 'bg-[#27272b] text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Map
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  viewMode === 'table'
                    ? 'bg-[#27272b] text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Commits
              </button>
            </div>

            <button
              onClick={handleGenerateAI}
              disabled={aiLoading}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 transition"
            >
              {aiLoading && <Orb state="working" size={15} className="text-zinc-900" />}
              Briefing
            </button>
          </div>
        </div>

        {/* Functional Map OR Commits Table */}
        {viewMode === 'map' && gitMapRoot ? (
          <BranchTreeMap title="Git Branch & Commit Map" root={gitMapRoot} />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-5 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-300">
                Changed Files ({git.changedFiles.length})
              </div>
              {git.changedFiles.length === 0 ? (
                <p className="text-xs text-zinc-500">Working tree is clean.</p>
              ) : (
                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {git.changedFiles.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2.5 rounded-lg bg-[#101012] px-3 py-1.5 font-mono text-xs"
                    >
                      <span
                        className={`w-6 shrink-0 text-center font-bold ${
                          item.status.includes('?')
                            ? 'text-emerald-400'
                            : item.status.includes('D')
                              ? 'text-rose-400'
                              : 'text-amber-300'
                        }`}
                      >
                        {item.status}
                      </span>
                      <span className="truncate text-zinc-200">{item.file}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-300">
                  Recent Commits ({git.recentCommits.length})
                </span>
                <button
                  onClick={() => window.brainAPI.openInIDE(project.path)}
                  className="flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-950"
                >
                  <Code2 className="h-3 w-3" />
                  {ideLabel}
                </button>
              </div>
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {git.recentCommits.map((c) => (
                  <div
                    key={c.hash}
                    className="rounded-lg border border-white/[0.06] bg-[#101012] p-2.5"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-zinc-500">
                      <span className="flex items-center gap-1 text-zinc-300">
                        <GitCommitHorizontal className="h-3 w-3" />
                        {c.shortHash}
                      </span>
                      <span>{c.relativeDate}</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-100">{c.subject}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* AI Briefing Result */}
        {aiError && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>{aiError}</div>
          </div>
        )}

        {aiBriefing && (
          <div className="rounded-2xl border border-white/[0.12] bg-[#151518] p-5">
            <div className="mb-3 text-xs font-semibold text-zinc-200">
              Where I Left Off
            </div>
            <MarkdownView content={aiBriefing} />
          </div>
        )}
      </div>
    </div>
  );
};
