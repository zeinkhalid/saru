export type GeminiApiMode = 'proxy' | 'direct';
export type PreferredIDE = 'vscode' | 'cursor' | 'windsurf' | 'custom';
export type DetectedProvider =
  | 'gemini'
  | 'anthropic'
  | 'openai'
  | 'groq'
  | 'openrouter'
  | 'unknown';

export interface ProviderModelOption {
  id: string;
  label: string;
}

export const PROVIDER_LABELS: Record<DetectedProvider, string> = {
  gemini: 'Google Gemini',
  anthropic: 'Anthropic Claude',
  openai: 'OpenAI',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  unknown: 'Unknown Provider',
};

export const PROVIDER_MODELS: Record<Exclude<DetectedProvider, 'unknown'>, ProviderModelOption[]> = {
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fastest)' },
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
    { id: 'gemini-4-neon', label: 'Gemini 4 Neon' },
    { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
  ],
  anthropic: [
    { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4' },
    { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
    { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku (Fastest)' },
  ],
  openai: [
    { id: 'gpt-4.1-mini', label: 'GPT-4.1 Mini (Fastest)' },
    { id: 'gpt-4.1', label: 'GPT-4.1' },
    { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { id: 'gpt-4o', label: 'GPT-4o' },
  ],
  groq: [
    { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
    { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
  ],
  openrouter: [
    { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4' },
    { id: 'openai/gpt-4.1-mini', label: 'GPT-4.1 Mini' },
    { id: 'deepseek/deepseek-chat-v3-0324', label: 'DeepSeek V3' },
    { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B (Free)' },
  ],
};

export function detectProviderFromKey(rawKey: string): DetectedProvider {
  const key = rawKey.trim();
  if (!key) return 'unknown';
  if (key.startsWith('AIza') || key.startsWith('AQ.')) return 'gemini';
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('gsk_')) return 'groq';
  if (key.startsWith('sk-')) return 'openai';
  return 'unknown';
}

export interface AppSettings {
  workspaceRoots: string[];
  apiMode: GeminiApiMode;
  proxyUrl: string;
  devApiKey: string;
  geminiModel: string;
  preferredIDE: PreferredIDE;
  customIDECommand: string;
  scanEntirePC: boolean;
}

export interface ProjectInfo {
  id: string;
  name: string;
  path: string;
  techStack: string[];
  fileCount: number;
  indexedChunks: number;
  lastModified: number;
  hasGit: boolean;
  gitBranch?: string;
  gitDirtyCount?: number;
  readmeExcerpt?: string;
}

export interface SearchHit {
  projectId: string;
  projectName: string;
  relativePath: string;
  fullPath: string;
  startLine: number;
  endLine: number;
  snippet: string;
  score: number;
}

export interface CodeTodoItem {
  file: string;
  line: number;
  tag: 'TODO' | 'FIXME' | 'HACK' | 'NOTE';
  text: string;
}

export interface ProjectTodo {
  id: string;
  text: string;
  done: boolean;
  priority: 'low' | 'medium' | 'high';
  createdAt: number;
}

export interface ProjectNotesData {
  markdown: string;
  todos: ProjectTodo[];
  updatedAt: number;
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  author: string;
  relativeDate: string;
  dateIso: string;
  subject: string;
}

export interface GitChangedFile {
  status: string;
  file: string;
}

export interface GitBriefingData {
  isGitRepo: boolean;
  branch: string;
  branches: string[];
  remoteUrl: string;
  ahead: number;
  behind: number;
  stashCount: number;
  changedFiles: GitChangedFile[];
  diffStat: string;
  recentCommits: GitCommit[];
  error?: string;
}

export interface FileTreeNode {
  name: string;
  relativePath: string;
  fullPath: string;
  type: 'dir' | 'file';
  size?: number;
  children?: FileTreeNode[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: SearchHit[];
  model?: string;
  timestamp: number;
}

export interface AskBrainRequest {
  query: string;
  projectId: string | null; // null = All Projects
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AskBrainResponse {
  answer: string;
  sources: SearchHit[];
  model: string;
}

export interface GlobalGitCommit extends GitCommit {
  projectId: string;
  projectName: string;
  projectPath: string;
  branch: string;
}

export interface GlobalGitActivity {
  totalCommitsLast90Days: number;
  activeReposCount: number;
  dirtyReposCount: number;
  unpushedReposCount: number;
  heatmap: Record<string, number>; // YYYY-MM-DD -> commit count
  recentCommits: GlobalGitCommit[];
  dirtyProjects: Array<{
    projectId: string;
    projectName: string;
    projectPath: string;
    branch: string;
    dirtyCount: number;
    ahead: number;
  }>;
}

export interface BrainAPI {
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<AppSettings>;
  pickWorkspaceFolder: () => Promise<string | null>;

  indexWorkspaces: () => Promise<ProjectInfo[]>;
  scanEntirePC: () => Promise<{ discoveredCount: number; projects: ProjectInfo[] }>;
  getProjects: () => Promise<ProjectInfo[]>;
  searchCode: (query: string, projectId: string | null) => Promise<SearchHit[]>;

  getGitBriefing: (projectPath: string) => Promise<GitBriefingData>;
  getGlobalGitActivity: () => Promise<GlobalGitActivity>;
  generateAIGitBriefing: (projectId: string) => Promise<string>;

  getProjectTree: (projectPath: string) => Promise<FileTreeNode[]>;
  readProjectFile: (fullPath: string) => Promise<{ content: string; truncated: boolean; error?: string }>;
  explainArchitecture: (projectId: string) => Promise<string>;

  getProjectNotes: (projectId: string) => Promise<ProjectNotesData>;
  saveProjectNotes: (projectId: string, data: ProjectNotesData) => Promise<ProjectNotesData>;
  scanCodeTodos: (projectPath: string) => Promise<CodeTodoItem[]>;

  askBrain: (req: AskBrainRequest) => Promise<AskBrainResponse>;

  openInIDE: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;
  openInVSCode: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;
  openInExplorer: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;
  openInTerminal: (targetPath: string) => Promise<{ ok: boolean; error?: string }>;

  windowMinimize: () => Promise<void>;
  windowToggleMaximize: () => Promise<boolean>;
  windowClose: () => Promise<void>;
  windowIsMaximized: () => Promise<boolean>;
}
