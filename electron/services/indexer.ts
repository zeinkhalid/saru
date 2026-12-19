import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  CodeTodoItem,
  FileTreeNode,
  ProjectInfo,
  SearchHit,
} from '../../shared/types';
import { getQuickGitStatus } from './git';
import { storageService } from './storage';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.turbo',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  'dist',
  'dist-electron',
  'build',
  'out',
  'target',
  'bin',
  'obj',
  'coverage',
  '.idea',
  '.vscode',
  '.DS_Store',
]);

const IGNORED_FILES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'cargo.lock',
  'poetry.lock',
]);

const INDEXABLE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.rs',
  '.go',
  '.java',
  '.kt',
  '.cs',
  '.cpp',
  '.c',
  '.h',
  '.php',
  '.rb',
  '.swift',
  '.dart',
  '.vue',
  '.svelte',
  '.html',
  '.css',
  '.scss',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.md',
  '.txt',
  '.sql',
  '.prisma',
  '.graphql',
  '.sh',
  '.ps1',
  '.dockerfile',
  '.env.example',
]);

const MAX_FILE_BYTES = 140 * 1024; // 140 KB
const MAX_FILES_PER_PROJECT = 350;
const CHUNK_LINES = 55;
const CHUNK_OVERLAP = 10;

interface IndexedChunk {
  projectId: string;
  projectName: string;
  relativePath: string;
  fullPath: string;
  startLine: number;
  endLine: number;
  text: string;
  lowerPath: string;
  termFreq: Map<string, number>;
  tokenCount: number;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_./-]+/g, ' ')
    .split(/\s+/)
    .flatMap((tok) => {
      const parts = tok.split(/[./_-]+/).filter((p) => p.length >= 2);
      return parts.length > 1 ? [tok, ...parts] : parts;
    })
    .filter((t) => t.length >= 2 && t.length <= 40);
}

function makeProjectId(projectPath: string): string {
  return crypto.createHash('sha1').update(projectPath.toLowerCase()).digest('hex').slice(0, 12);
}

function isIndexableFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  if (IGNORED_FILES.has(lower)) return false;
  if (lower === 'dockerfile' || lower === 'makefile' || lower === '.gitignore') return true;
  if (lower.startsWith('.env') && !lower.includes('example') && !lower.includes('sample')) {
    // Skip real secret .env files so we never accidentally send secrets to an AI
    return false;
  }
  const ext = path.extname(lower);
  return INDEXABLE_EXTENSIONS.has(ext);
}

function looksLikeProject(dirPath: string): boolean {
  const markers = [
    '.git',
    'package.json',
    'pyproject.toml',
    'requirements.txt',
    'Cargo.toml',
    'go.mod',
    'pom.xml',
    'README.md',
    'readme.md',
    'src',
  ];
  return markers.some((m) => fs.existsSync(path.join(dirPath, m)));
}

function detectTechStack(projectPath: string): string[] {
  const stack = new Set<string>();
  const pkgPath = path.join(projectPath, 'package.json');

  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
      if (deps['next']) stack.add('Next.js');
      else if (deps['react']) stack.add('React');
      if (deps['vue']) stack.add('Vue');
      if (deps['svelte']) stack.add('Svelte');
      if (deps['electron']) stack.add('Electron');
      if (deps['@tauri-apps/api'] || deps['@tauri-apps/cli']) stack.add('Tauri');
      if (deps['vite']) stack.add('Vite');
      if (deps['typescript']) stack.add('TypeScript');
      if (deps['tailwindcss']) stack.add('Tailwind');
      if (deps['express'] || deps['fastify'] || deps['hono']) stack.add('Node API');
      if (deps['prisma'] || deps['@prisma/client']) stack.add('Prisma');
      if (deps['@supabase/supabase-js']) stack.add('Supabase');
      if (stack.size === 0) stack.add('Node.js');
    } catch {
      stack.add('Node.js');
    }
  }

  if (
    fs.existsSync(path.join(projectPath, 'pyproject.toml')) ||
    fs.existsSync(path.join(projectPath, 'requirements.txt'))
  ) {
    stack.add('Python');
  }
  if (fs.existsSync(path.join(projectPath, 'Cargo.toml'))) stack.add('Rust');
  if (fs.existsSync(path.join(projectPath, 'go.mod'))) stack.add('Go');
  if (fs.existsSync(path.join(projectPath, 'Dockerfile'))) stack.add('Docker');

  try {
    const entries = fs.readdirSync(projectPath);
    if (entries.some((e) => e.endsWith('.csproj') || e.endsWith('.sln'))) {
      stack.add('C# / .NET');
    }
  } catch {
    // ignore
  }

  return Array.from(stack).slice(0, 5);
}

function readReadmeExcerpt(projectPath: string): string | undefined {
  for (const name of ['README.md', 'readme.md', 'Readme.md']) {
    const p = path.join(projectPath, name);
    if (fs.existsSync(p)) {
      try {
        const content = fs.readFileSync(p, 'utf-8').trim();
        return content.slice(0, 500);
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

const PC_SCAN_SKIP_DIRS = new Set([
  'windows',
  'program files',
  'program files (x86)',
  'programdata',
  'appdata',
  '$recycle.bin',
  'system volume information',
  'recovery',
  'perflogs',
  'msocache',
  'intel',
  'amd',
  'nvidia',
  'users',
  'scoop',
  'chocolatey',
  'anaconda3',
  'miniconda3',
  'go',
  '.cargo',
  '.rustup',
  '.npm',
  '.nuget',
  '.gradle',
  '.m2',
  '.vscode',
  '.cursor',
  '.gemini',
  'android',
]);

function isStrongProjectDir(dirPath: string): boolean {
  const markers = [
    '.git',
    'package.json',
    'pyproject.toml',
    'requirements.txt',
    'Cargo.toml',
    'go.mod',
    'pom.xml',
    'composer.json',
    'pubspec.yaml',
  ];
  return markers.some((m) => fs.existsSync(path.join(dirPath, m)));
}

export function discoverProjectsAcrossPC(maxProjects = 120): string[] {
  const home = os.homedir();
  const found = new Set<string>();

  const seeds: Array<{ dir: string; maxDepth: number }> = [
    { dir: path.join(home, 'OneDrive', 'Desktop'), maxDepth: 3 },
    { dir: path.join(home, 'OneDrive', 'Documents'), maxDepth: 3 },
    { dir: path.join(home, 'Desktop'), maxDepth: 3 },
    { dir: path.join(home, 'Documents'), maxDepth: 3 },
    { dir: path.join(home, 'Downloads'), maxDepth: 2 },
    { dir: path.join(home, 'Projects'), maxDepth: 3 },
    { dir: path.join(home, 'Dev'), maxDepth: 3 },
    { dir: path.join(home, 'Code'), maxDepth: 3 },
    { dir: path.join(home, 'source', 'repos'), maxDepth: 3 },
    { dir: path.join(home, 'workspace'), maxDepth: 3 },
  ];

  // Also scan mounted Windows drive roots (C:\, D:\, E:\, F:\) up to depth 2
  if (process.platform === 'win32') {
    for (const letter of ['C', 'D', 'E', 'F', 'G']) {
      const root = `${letter}:\\`;
      if (fs.existsSync(root)) {
        seeds.push({ dir: root, maxDepth: 2 });
      }
    }
  }

  const visited = new Set<string>();

  const walk = (dir: string, depth: number, maxDepth: number) => {
    if (found.size >= maxProjects || depth > maxDepth) return;
    const norm = path.resolve(dir).toLowerCase();
    if (visited.has(norm)) return;
    visited.add(norm);

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (found.size >= maxProjects) break;
      if (!entry.isDirectory()) continue;
      const lower = entry.name.toLowerCase();
      if (
        lower.startsWith('.') ||
        IGNORED_DIRS.has(entry.name) ||
        PC_SCAN_SKIP_DIRS.has(lower)
      ) {
        continue;
      }

      const full = path.join(dir, entry.name);
      if (isStrongProjectDir(full)) {
        found.add(full);
        // Don't recurse inside an already discovered project
        continue;
      }

      if (depth < maxDepth) {
        walk(full, depth + 1, maxDepth);
      }
    }
  };

  for (const seed of seeds) {
    if (found.size >= maxProjects) break;
    if (fs.existsSync(seed.dir)) {
      walk(seed.dir, 0, seed.maxDepth);
    }
  }

  return Array.from(found);
}

class IndexerService {
  private projects: ProjectInfo[] = [];
  private chunks: IndexedChunk[] = [];
  private docFreq: Map<string, number> = new Map();

  getProjects(): ProjectInfo[] {
    return this.projects;
  }

  getProjectById(projectId: string): ProjectInfo | undefined {
    return this.projects.find((p) => p.id === projectId);
  }

  async indexWorkspaces(roots: string[], includeEntirePC = false): Promise<ProjectInfo[]> {
    const discoveredPaths = new Set<string>();

    if (includeEntirePC) {
      for (const p of discoverProjectsAcrossPC()) {
        discoveredPaths.add(p);
      }
    }

    for (const root of roots) {
      if (!root || !fs.existsSync(root)) continue;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(root);
      } catch {
        continue;
      }
      if (!stat.isDirectory()) continue;

      // Check immediate child directories first
      let childProjectsFound = 0;
      try {
        const entries = fs.readdirSync(root, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) continue;
          const childPath = path.join(root, entry.name);
          if (looksLikeProject(childPath)) {
            discoveredPaths.add(childPath);
            childProjectsFound++;
          }
        }
      } catch {
        // ignore permission errors
      }

      // If no child projects found, treat the root folder itself as a project
      if (childProjectsFound === 0) {
        discoveredPaths.add(root);
      }
    }

    const nextProjects: ProjectInfo[] = [];
    const nextChunks: IndexedChunk[] = [];
    const nextDocFreq = new Map<string, number>();

    for (const projectPath of discoveredPaths) {
      const projectId = makeProjectId(projectPath);
      const projectName = path.basename(projectPath);
      const techStack = detectTechStack(projectPath);
      const readmeExcerpt = readReadmeExcerpt(projectPath);
      const gitStatus = await getQuickGitStatus(projectPath);

      let fileCount = 0;
      let chunkCount = 0;
      let lastModified = 0;

      const files = this.collectIndexableFiles(projectPath, MAX_FILES_PER_PROJECT);
      fileCount = files.length;

      for (const fullPath of files) {
        try {
          const stat = fs.statSync(fullPath);
          if (stat.mtimeMs > lastModified) lastModified = stat.mtimeMs;
          if (stat.size > MAX_FILE_BYTES || stat.size === 0) continue;

          const content = fs.readFileSync(fullPath, 'utf-8');
          // Skip binary-looking files
          if (content.includes('\u0000')) continue;

          const relativePath = path.relative(projectPath, fullPath).replace(/\\/g, '/');
          const lines = content.split(/\r?\n/);

          for (let start = 0; start < lines.length; start += CHUNK_LINES - CHUNK_OVERLAP) {
            const end = Math.min(lines.length, start + CHUNK_LINES);
            const slice = lines.slice(start, end).join('\n').trim();
            if (!slice) continue;

            const tokens = tokenize(`${projectName} ${relativePath} ${slice}`);
            if (tokens.length === 0) continue;

            const tf = new Map<string, number>();
            for (const tok of tokens) {
              tf.set(tok, (tf.get(tok) || 0) + 1);
            }
            for (const uniqTok of tf.keys()) {
              nextDocFreq.set(uniqTok, (nextDocFreq.get(uniqTok) || 0) + 1);
            }

            nextChunks.push({
              projectId,
              projectName,
              relativePath,
              fullPath,
              startLine: start + 1,
              endLine: end,
              text: slice,
              lowerPath: relativePath.toLowerCase(),
              termFreq: tf,
              tokenCount: tokens.length,
            });
            chunkCount++;
            if (end >= lines.length) break;
          }
        } catch {
          // skip unreadable files
        }
      }

      // Also index saved local notes & TODOs for this project!
      const notes = storageService.getProjectNotes(projectPath);
      const noteTextParts: string[] = [];
      if (notes.markdown.trim()) noteTextParts.push(notes.markdown.trim());
      if (notes.todos.length > 0) {
        noteTextParts.push(
          notes.todos.map((t) => `[${t.done ? 'x' : ' '}] (${t.priority}) ${t.text}`).join('\n')
        );
      }
      if (noteTextParts.length > 0) {
        const combined = noteTextParts.join('\n\n');
        const tokens = tokenize(`${projectName} notes todo ${combined}`);
        const tf = new Map<string, number>();
        for (const tok of tokens) tf.set(tok, (tf.get(tok) || 0) + 1);
        for (const uniqTok of tf.keys()) {
          nextDocFreq.set(uniqTok, (nextDocFreq.get(uniqTok) || 0) + 1);
        }
        nextChunks.push({
          projectId,
          projectName,
          relativePath: '[Project Brain Notes & TODOs]',
          fullPath: projectPath,
          startLine: 1,
          endLine: combined.split('\n').length,
          text: combined,
          lowerPath: 'notes todo',
          termFreq: tf,
          tokenCount: tokens.length,
        });
        chunkCount++;
      }

      nextProjects.push({
        id: projectId,
        name: projectName,
        path: projectPath,
        techStack,
        fileCount,
        indexedChunks: chunkCount,
        lastModified: lastModified || Date.now(),
        hasGit: gitStatus.hasGit,
        gitBranch: gitStatus.branch,
        gitDirtyCount: gitStatus.dirtyCount,
        readmeExcerpt,
      });
    }

    nextProjects.sort((a, b) => b.lastModified - a.lastModified);

    this.projects = nextProjects;
    this.chunks = nextChunks;
    this.docFreq = nextDocFreq;
    return this.projects;
  }

  private collectIndexableFiles(rootDir: string, limit: number): string[] {
    const result: string[] = [];
    const queue: string[] = [rootDir];

    while (queue.length > 0 && result.length < limit) {
      const current = queue.shift()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(current, { withFileTypes: true });
      } catch {
        continue;
      }

      for (const entry of entries) {
        if (result.length >= limit) break;
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
          queue.push(full);
        } else if (entry.isFile()) {
          if (isIndexableFile(entry.name)) {
            result.push(full);
          }
        }
      }
    }
    return result;
  }

  search(query: string, projectId: string | null, topK = 8): SearchHit[] {
    const queryTokens = Array.from(new Set(tokenize(query)));
    const lowerQuery = query.toLowerCase().trim();
    const candidates = projectId
      ? this.chunks.filter((c) => c.projectId === projectId)
      : this.chunks;

    if (candidates.length === 0) return [];

    // If query has no searchable tokens, return README / entry files
    if (queryTokens.length === 0) {
      return candidates.slice(0, topK).map((c) => ({
        projectId: c.projectId,
        projectName: c.projectName,
        relativePath: c.relativePath,
        fullPath: c.fullPath,
        startLine: c.startLine,
        endLine: c.endLine,
        snippet: c.text.slice(0, 1200),
        score: 1,
      }));
    }

    const totalDocs = Math.max(1, this.chunks.length);
    const avgLen = 140;
    const k1 = 1.5;
    const b = 0.75;

    const scored: Array<{ chunk: IndexedChunk; score: number }> = [];

    for (const chunk of candidates) {
      let score = 0;
      for (const tok of queryTokens) {
        const tf = chunk.termFreq.get(tok) || 0;
        if (tf === 0) continue;
        const df = this.docFreq.get(tok) || 1;
        const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
        const bm25 =
          idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (chunk.tokenCount / avgLen))));
        score += bm25;

        // Boost if query token appears in filename/path
        if (chunk.lowerPath.includes(tok)) {
          score += 2.2;
        }
      }

      // Exact phrase bonus
      if (lowerQuery.length >= 3 && chunk.text.toLowerCase().includes(lowerQuery)) {
        score += 4.0;
      }

      if (score > 0) {
        scored.push({ chunk, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);

    // Avoid returning 5 chunks from the exact same file unless needed
    const perFileCount = new Map<string, number>();
    const results: SearchHit[] = [];

    for (const item of scored) {
      if (results.length >= topK) break;
      const key = `${item.chunk.projectId}:${item.chunk.relativePath}`;
      const seen = perFileCount.get(key) || 0;
      if (seen >= 2) continue;
      perFileCount.set(key, seen + 1);

      results.push({
        projectId: item.chunk.projectId,
        projectName: item.chunk.projectName,
        relativePath: item.chunk.relativePath,
        fullPath: item.chunk.fullPath,
        startLine: item.chunk.startLine,
        endLine: item.chunk.endLine,
        snippet: item.chunk.text.slice(0, 1400),
        score: Number(item.score.toFixed(2)),
      });
    }

    return results;
  }

  buildProjectTree(projectPath: string, maxDepth = 4): FileTreeNode[] {
    const walk = (dir: string, depth: number): FileTreeNode[] => {
      if (depth > maxDepth) return [];
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return [];
      }

      const nodes: FileTreeNode[] = [];
      for (const entry of entries) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        if (entry.name === '.git') continue;
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.relative(projectPath, fullPath).replace(/\\/g, '/');

        if (entry.isDirectory()) {
          nodes.push({
            name: entry.name,
            relativePath,
            fullPath,
            type: 'dir',
            children: walk(fullPath, depth + 1),
          });
        } else if (entry.isFile()) {
          let size = 0;
          try {
            size = fs.statSync(fullPath).size;
          } catch {
            // ignore
          }
          nodes.push({
            name: entry.name,
            relativePath,
            fullPath,
            type: 'file',
            size,
          });
        }
      }

      nodes.sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

      return nodes;
    };

    return walk(projectPath, 0);
  }

  formatTreeAsText(nodes: FileTreeNode[], indent = ''): string {
    const lines: string[] = [];
    for (const node of nodes) {
      lines.push(`${indent}${node.type === 'dir' ? `${node.name}/` : node.name}`);
      if (node.children && node.children.length > 0) {
        lines.push(this.formatTreeAsText(node.children, indent + '  '));
      }
    }
    return lines.join('\n');
  }

  readProjectFile(fullPath: string): { content: string; truncated: boolean; error?: string } {
    try {
      const stat = fs.statSync(fullPath);
      const maxRead = 100 * 1024;
      const raw = fs.readFileSync(fullPath, 'utf-8');
      if (raw.includes('\u0000')) {
        return { content: '', truncated: false, error: 'Binary file cannot be previewed.' };
      }
      if (stat.size > maxRead) {
        return { content: raw.slice(0, maxRead), truncated: true };
      }
      return { content: raw, truncated: false };
    } catch (err) {
      return {
        content: '',
        truncated: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  scanCodeTodos(projectPath: string): CodeTodoItem[] {
    const files = this.collectIndexableFiles(projectPath, 200);
    const items: CodeTodoItem[] = [];
    const regex = /\b(TODO|FIXME|HACK|NOTE)\b\s*[:\-]?\s*(.+)/i;

    for (const fullPath of files) {
      if (items.length >= 120) break;
      try {
        const content = fs.readFileSync(fullPath, 'utf-8');
        if (content.includes('\u0000')) continue;
        const lines = content.split(/\r?\n/);
        const rel = path.relative(projectPath, fullPath).replace(/\\/g, '/');

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!/(TODO|FIXME|HACK|NOTE)/i.test(line)) continue;
          // Only match comment lines to reduce noise
          if (!/(\/\/|#|\/\*|\*|<!--)/.test(line)) continue;
          const m = line.match(regex);
          if (m) {
            const tag = m[1].toUpperCase() as CodeTodoItem['tag'];
            const text = m[2].replace(/\*\/|-->/g, '').trim();
            if (text.length >= 3) {
              items.push({ file: rel, line: i + 1, tag, text: text.slice(0, 180) });
              if (items.length >= 120) break;
            }
          }
        }
      } catch {
        // ignore
      }
    }
    return items;
  }

  getArchitectureContext(projectId: string): string {
    const project = this.getProjectById(projectId);
    if (!project) return '';

    const tree = this.buildProjectTree(project.path, 3);
    const treeText = this.formatTreeAsText(tree).slice(0, 6000);

    const keyFiles = [
      'README.md',
      'package.json',
      'pyproject.toml',
      'requirements.txt',
      'Cargo.toml',
      'go.mod',
      'tsconfig.json',
      'vite.config.ts',
      'next.config.ts',
      'next.config.mjs',
      'src/App.tsx',
      'src/main.tsx',
      'app/layout.tsx',
      'app/page.tsx',
      'main.py',
      'app.py',
    ];

    const excerpts: string[] = [];
    for (const rel of keyFiles) {
      const full = path.join(project.path, rel);
      if (fs.existsSync(full)) {
        try {
          const text = fs.readFileSync(full, 'utf-8').slice(0, 2200);
          excerpts.push(`### ${rel}\n\`\`\`\n${text}\n\`\`\``);
        } catch {
          // ignore
        }
      }
    }

    return [
      `Project: ${project.name}`,
      `Path: ${project.path}`,
      `Detected Stack: ${project.techStack.join(', ') || 'Unknown'}`,
      `\nDirectory Tree:\n${treeText}`,
      excerpts.length > 0 ? `\nKey Files:\n${excerpts.join('\n\n')}` : '',
    ].join('\n');
  }
}

export const indexerService = new IndexerService();
