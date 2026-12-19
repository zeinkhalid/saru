import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import type {
  GitBriefingData,
  GitChangedFile,
  GitCommit,
  GlobalGitActivity,
  GlobalGitCommit,
  ProjectInfo,
} from '../../shared/types';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    timeout: 6000,
    maxBuffer: 1024 * 1024 * 2,
    windowsHide: true,
  });
  return stdout.trim();
}

export async function getQuickGitStatus(
  projectPath: string
): Promise<{ hasGit: boolean; branch?: string; dirtyCount?: number }> {
  if (!fs.existsSync(path.join(projectPath, '.git'))) {
    return { hasGit: false };
  }
  try {
    const [branchRaw, statusRaw] = await Promise.all([
      runGit(projectPath, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => 'HEAD'),
      runGit(projectPath, ['status', '--porcelain']).catch(() => ''),
    ]);
    const dirtyCount = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean).length : 0;
    return {
      hasGit: true,
      branch: branchRaw || 'HEAD',
      dirtyCount,
    };
  } catch {
    return { hasGit: true };
  }
}

export async function getGitBriefing(projectPath: string): Promise<GitBriefingData> {
  if (!fs.existsSync(path.join(projectPath, '.git'))) {
    return {
      isGitRepo: false,
      branch: '',
      branches: [],
      remoteUrl: '',
      ahead: 0,
      behind: 0,
      stashCount: 0,
      changedFiles: [],
      diffStat: '',
      recentCommits: [],
    };
  }

  try {
    const [branch, branchesOut, remoteUrl, statusOut, diffStat, logOut, stashOut, aheadBehindOut] =
      await Promise.all([
        runGit(projectPath, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => 'HEAD'),
        runGit(projectPath, ['branch', '--format=%(refname:short)']).catch(() => ''),
        runGit(projectPath, ['config', '--get', 'remote.origin.url']).catch(() => ''),
        runGit(projectPath, ['status', '--porcelain']).catch(() => ''),
        runGit(projectPath, ['diff', '--stat']).catch(() => ''),
        runGit(projectPath, [
          'log',
          '-n',
          '15',
          '--pretty=format:%H%x1f%h%x1f%an%x1f%ar%x1f%aI%x1f%s',
        ]).catch(() => ''),
        runGit(projectPath, ['stash', 'list']).catch(() => ''),
        runGit(projectPath, ['rev-list', '--left-right', '--count', 'HEAD...@{u}']).catch(
          () => ''
        ),
      ]);

    const branches = branchesOut
      ? branchesOut.split(/\r?\n/).map((b) => b.trim()).filter(Boolean)
      : branch
        ? [branch]
        : [];

    const changedFiles: GitChangedFile[] = statusOut
      ? statusOut
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => ({
            status: line.slice(0, 2).trim() || 'M',
            file: line.slice(3).trim(),
          }))
      : [];

    const recentCommits: GitCommit[] = logOut
      ? logOut
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => {
            const [hash, shortHash, author, relativeDate, dateIso, subject] =
              line.split('\x1f');
            return {
              hash: hash || '',
              shortHash: shortHash || '',
              author: author || '',
              relativeDate: relativeDate || '',
              dateIso: dateIso || '',
              subject: subject || '',
            };
          })
      : [];

    const stashCount = stashOut ? stashOut.split(/\r?\n/).filter(Boolean).length : 0;

    let ahead = 0;
    let behind = 0;
    if (aheadBehindOut) {
      const parts = aheadBehindOut.split(/\s+/);
      ahead = Number(parts[0]) || 0;
      behind = Number(parts[1]) || 0;
    }

    return {
      isGitRepo: true,
      branch,
      branches,
      remoteUrl,
      ahead,
      behind,
      stashCount,
      changedFiles,
      diffStat,
      recentCommits,
    };
  } catch (err) {
    return {
      isGitRepo: true,
      branch: 'unknown',
      branches: [],
      remoteUrl: '',
      ahead: 0,
      behind: 0,
      stashCount: 0,
      changedFiles: [],
      diffStat: '',
      recentCommits: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function getGlobalGitActivity(
  projects: ProjectInfo[]
): Promise<GlobalGitActivity> {
  const heatmap: Record<string, number> = {};
  const allCommits: GlobalGitCommit[] = [];
  const dirtyProjects: GlobalGitActivity['dirtyProjects'] = [];
  let activeReposCount = 0;
  let dirtyReposCount = 0;
  let unpushedReposCount = 0;

  const gitProjects = projects.filter((p) => p.hasGit);

  await Promise.all(
    gitProjects.map(async (proj) => {
      try {
        const [branch, statusOut, aheadBehindOut, logOut] = await Promise.all([
          runGit(proj.path, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(
            () => proj.gitBranch || 'HEAD'
          ),
          runGit(proj.path, ['status', '--porcelain']).catch(() => ''),
          runGit(proj.path, ['rev-list', '--left-right', '--count', 'HEAD...@{u}']).catch(
            () => ''
          ),
          runGit(proj.path, [
            'log',
            '--since=365 days ago',
            '-n',
            '300',
            '--pretty=format:%H%x1f%h%x1f%an%x1f%ar%x1f%aI%x1f%s',
          ]).catch(() => ''),
        ]);

        const dirtyCount = statusOut ? statusOut.split(/\r?\n/).filter(Boolean).length : 0;
        let ahead = 0;
        if (aheadBehindOut) {
          ahead = Number(aheadBehindOut.split(/\s+/)[0]) || 0;
        }

        if (dirtyCount > 0) dirtyReposCount++;
        if (ahead > 0) unpushedReposCount++;
        if (dirtyCount > 0 || ahead > 0) {
          dirtyProjects.push({
            projectId: proj.id,
            projectName: proj.name,
            projectPath: proj.path,
            branch,
            dirtyCount,
            ahead,
          });
        }

        if (logOut) {
          const lines = logOut.split(/\r?\n/).filter(Boolean);
          if (lines.length > 0) activeReposCount++;

          for (const line of lines) {
            const [hash, shortHash, author, relativeDate, dateIso, subject] =
              line.split('\x1f');
            if (!hash || !dateIso) continue;
            const dayKey = dateIso.slice(0, 10); // YYYY-MM-DD
            heatmap[dayKey] = (heatmap[dayKey] || 0) + 1;
            allCommits.push({
              hash,
              shortHash: shortHash || hash.slice(0, 7),
              author: author || '',
              relativeDate: relativeDate || '',
              dateIso,
              subject: subject || '',
              projectId: proj.id,
              projectName: proj.name,
              projectPath: proj.path,
              branch,
            });
          }
        }
      } catch {
        // skip broken repo
      }
    })
  );

  allCommits.sort((a, b) => (b.dateIso > a.dateIso ? 1 : -1));
  dirtyProjects.sort((a, b) => b.dirtyCount + b.ahead - (a.dirtyCount + a.ahead));

  return {
    totalCommitsLast90Days: allCommits.length,
    activeReposCount,
    dirtyReposCount,
    unpushedReposCount,
    heatmap,
    recentCommits: allCommits.slice(0, 60),
    dirtyProjects,
  };
}
