import React, { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { GlobalGitActivity } from '../../shared/types';

interface GlobalGitActivityViewProps {
  ideLabel: string;
  onSelectProject: (projectId: string) => void;
}

interface CalendarCell {
  iso: string;
  date: Date;
  count: number;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function build365DayWeeks(heatmap: Record<string, number>) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  // Start 364 days ago, then rewind to Monday so rows are Mon..Sun
  const start = new Date(today);
  start.setDate(today.getDate() - 364);
  const dow = (start.getDay() + 6) % 7; // 0 = Mon .. 6 = Sun
  start.setDate(start.getDate() - dow);

  const weeks: CalendarCell[][] = [];
  const monthLabels: Array<{ weekIdx: number; label: string }> = [];
  let lastMonth = -1;

  const cursor = new Date(start);
  let weekIdx = 0;

  while (cursor <= today) {
    const week: CalendarCell[] = [];
    for (let r = 0; r < 7; r++) {
      const d = new Date(cursor);
      const iso = d.toISOString().slice(0, 10);
      if (r === 0 && d.getMonth() !== lastMonth) {
        monthLabels.push({ weekIdx, label: MONTHS[d.getMonth()] });
        lastMonth = d.getMonth();
      }
      week.push({
        iso,
        date: d,
        count: heatmap[iso] || 0,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
    weekIdx++;
  }

  return { weeks, monthLabels, startDate: start, endDate: today };
}

function monoShade(count: number): string {
  if (count <= 0) return 'bg-[#1a1a1d] border-white/[0.04]';
  if (count === 1) return 'bg-[#3a3a40] border-white/[0.06]';
  if (count <= 3) return 'bg-[#6b6b74] border-white/[0.08]';
  if (count <= 6) return 'bg-[#a8a8b3] border-white/[0.12]';
  if (count <= 10) return 'bg-[#dcdce2] border-white/25';
  return 'bg-white border-white';
}

function formatLongDate(d: Date): string {
  return `${FULL_DAYS[d.getDay()]}, ${FULL_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function formatShortRangeDate(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export const GlobalGitActivityView: React.FC<GlobalGitActivityViewProps> = ({
  ideLabel,
  onSelectProject,
}) => {
  const [data, setData] = useState<GlobalGitActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [commitFilter, setCommitFilter] = useState('');
  const [focusedCell, setFocusedCell] = useState<CalendarCell | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await window.brainAPI.getGlobalGitActivity();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const calendar = useMemo(
    () => build365DayWeeks(data?.heatmap || {}),
    [data?.heatmap]
  );

  const busiestDay = useMemo(() => {
    if (!data) return null;
    let bestIso = '';
    let bestCount = 0;
    for (const [iso, count] of Object.entries(data.heatmap)) {
      if (count > bestCount) {
        bestCount = count;
        bestIso = iso;
      }
    }
    if (!bestIso) return null;
    const d = new Date(`${bestIso}T12:00:00`);
    return {
      label: `${SHORT_DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`,
      count: bestCount,
    };
  }, [data]);

  const activeCell = useMemo(() => {
    if (focusedCell) return focusedCell;
    const lastWeek = calendar.weeks[calendar.weeks.length - 1];
    return lastWeek ? lastWeek[lastWeek.length - 1] : null;
  }, [focusedCell, calendar.weeks]);

  const filteredCommits = useMemo(() => {
    if (!data) return [];
    const q = commitFilter.trim().toLowerCase();
    if (!q) return data.recentCommits;
    return data.recentCommits.filter(
      (c) =>
        c.projectName.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.branch.toLowerCase().includes(q) ||
        c.shortHash.toLowerCase().includes(q)
    );
  }, [data, commitFilter]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-zinc-400">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-zinc-300" />
        Scanning 365 days of Git commits across your PC…
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="h-full overflow-y-auto px-8 py-6">
      <div className="mx-auto w-full max-w-5xl space-y-5">
        {/* Top KPI Cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-4">
            <div className="text-xs text-zinc-500">Commits (365d)</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] tabular-nums text-white">
              {data.totalCommitsLast90Days}
            </div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-4">
            <div className="text-xs text-zinc-500">Active Repos</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] tabular-nums text-white">
              {data.activeReposCount}
            </div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-4">
            <div className="text-xs text-zinc-500">Uncommitted</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] tabular-nums text-amber-300">
              {data.dirtyReposCount}
            </div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-4">
            <div className="text-xs text-zinc-500">Unpushed</div>
            <div className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] tabular-nums text-zinc-200">
              {data.unpushedReposCount}
            </div>
          </div>
        </div>

        {/* Beamline-Style 365-Day Monochrome Activity Heatmap */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#121214] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="text-[13px] font-semibold tracking-[-0.015em] text-white">
                A year of commits
              </span>
              <span className="text-xs text-zinc-500">
                Hover or click any square to inspect daily activity across all repositories
              </span>
            </div>
            <button
              onClick={load}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#1b1b1e] px-3 py-1 text-xs font-medium text-zinc-300 hover:bg-[#242428] hover:text-white transition"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="text-[13px] font-semibold text-zinc-100">Local Git commits</div>
              <div className="text-[11.5px] text-zinc-500 tabular-nums">
                {formatShortRangeDate(calendar.startDate)} – {formatShortRangeDate(calendar.endDate)} · all repositories
              </div>
            </div>

            {/* Heatmap Grid with Month Headers & Mon/Wed/Fri Labels */}
            <div className="overflow-x-auto pb-1">
              <div className="inline-block min-w-full">
                {/* Month Row */}
                <div className="mb-1.5 flex items-center pl-8 text-[10.5px] text-zinc-500">
                  <div className="relative h-4" style={{ width: `${calendar.weeks.length * 14}px` }}>
                    {calendar.monthLabels.map((m, idx) => (
                      <span
                        key={`${m.label}-${idx}`}
                        style={{ left: `${m.weekIdx * 14}px` }}
                        className="absolute top-0"
                      >
                        {m.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Day Labels + 53-Week Columns */}
                <div className="flex items-start gap-2">
                  <div className="flex w-6 shrink-0 flex-col justify-between pt-0.5 text-[10px] text-zinc-500 h-[96px]">
                    <span>Mon</span>
                    <span>Wed</span>
                    <span>Fri</span>
                  </div>

                  <div className="flex gap-[3px]">
                    {calendar.weeks.map((week, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px]">
                        {week.map((cell) => {
                          const isSelected = activeCell?.iso === cell.iso;
                          return (
                            <button
                              key={cell.iso}
                              type="button"
                              onMouseEnter={() => setFocusedCell(cell)}
                              onClick={() => setFocusedCell(cell)}
                              title={`${formatLongDate(cell.date)}: ${cell.count} commit${cell.count === 1 ? '' : 's'}`}
                              className={`h-[11px] w-[11px] rounded-[2px] border transition ${monoShade(
                                cell.count
                              )} ${isSelected ? 'ring-1 ring-white/80' : ''}`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Summary + Monochrome 0 -> 11+ Scale */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-zinc-500 tabular-nums">
              <span>
                <strong className="font-medium text-zinc-300">
                  {data.totalCommitsLast90Days.toLocaleString()} commits
                </strong>{' '}
                in 365 days
                {busiestDay && (
                  <>
                    {' '}
                    · busiest {busiestDay.label} ({busiestDay.count} commit
                    {busiestDay.count === 1 ? '' : 's'})
                  </>
                )}
              </span>

              <div className="flex items-center gap-1 text-[11px]">
                <span className="mr-0.5">0</span>
                <span className="h-[10px] w-[10px] rounded-[2px] border border-white/[0.06] bg-[#1a1a1d]" />
                <span className="h-[10px] w-[10px] rounded-[2px] border border-white/[0.06] bg-[#3a3a40]" />
                <span className="h-[10px] w-[10px] rounded-[2px] border border-white/[0.08] bg-[#6b6b74]" />
                <span className="h-[10px] w-[10px] rounded-[2px] border border-white/[0.12] bg-[#a8a8b3]" />
                <span className="h-[10px] w-[10px] rounded-[2px] border border-white/25 bg-[#dcdce2]" />
                <span className="h-[10px] w-[10px] rounded-[2px] border border-white bg-white" />
                <span className="ml-0.5">11+</span>
              </div>
            </div>

            {/* Live Hovered / Selected Day Line (Beamline signature) */}
            {activeCell && (
              <div className="text-xs text-zinc-400 tabular-nums">
                {formatLongDate(activeCell.date)}:{' '}
                <strong className="font-semibold text-white">
                  {activeCell.count} commit{activeCell.count === 1 ? '' : 's'}
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* Recent Commits (Full Width) */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#151518] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-zinc-200">
              Recent commits ({filteredCommits.length})
            </h3>
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                value={commitFilter}
                onChange={(e) => setCommitFilter(e.target.value)}
                placeholder="Filter repo or commit…"
                className="w-full rounded-full border border-white/[0.08] bg-[#101012] py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder-zinc-500 focus:border-white/25 focus:outline-none"
              />
            </div>
          </div>

          {filteredCommits.length === 0 ? (
            <p className="text-xs text-zinc-500">No commits found in the last 365 days.</p>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {filteredCommits.map((c) => (
                <div
                  key={`${c.projectId}-${c.hash}`}
                  className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#101012] p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <button
                        onClick={() => onSelectProject(c.projectId)}
                        className="rounded-full bg-[#232327] px-2 py-0.5 font-medium text-zinc-100 hover:bg-[#2d2d33] transition"
                      >
                        {c.projectName}
                      </button>
                      <span className="inline-flex items-center gap-1 font-mono text-zinc-500">
                        <GitBranch className="h-3 w-3" />
                        {c.branch}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-zinc-500">
                        <GitCommitHorizontal className="h-3 w-3" />
                        {c.shortHash}
                      </span>
                      <span className="text-zinc-500">· {c.relativeDate}</span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-200">{c.subject}</p>
                  </div>
                  <button
                    onClick={() => window.brainAPI.openInIDE(c.projectPath)}
                    className="shrink-0 flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#1e1e21] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white hover:text-zinc-950 transition"
                  >
                    <Code2 className="h-3 w-3" />
                    Launch
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
