import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import type { AppSettings, ProjectNotesData } from '../../shared/types';

interface PersistedStore {
  settings: AppSettings;
  notesByProject: Record<string, ProjectNotesData>;
}

function getDefaultWorkspaceRoot(): string {
  // dist-electron/electron/services -> up 4 levels = parent Dev folder
  const candidate = path.resolve(__dirname, '..', '..', '..', '..');
  if (fs.existsSync(candidate)) {
    return candidate;
  }
  return app.getPath('documents');
}

// Paste your deployed Vercel proxy URL here before packaging Koda for users
// e.g. 'https://koda-api.vercel.app/api/chat'
export const DEFAULT_PROXY_URL =
  process.env.KODA_PROXY_URL || 'https://koda-api-coral.vercel.app/api/chat';

function createDefaultStore(): PersistedStore {
  return {
    settings: {
      workspaceRoots: [getDefaultWorkspaceRoot()],
      apiMode: DEFAULT_PROXY_URL ? 'proxy' : 'direct',
      proxyUrl: DEFAULT_PROXY_URL,
      devApiKey: process.env.GEMINI_API_KEY || '',
      geminiModel: 'gemini-3.5-flash-lite',
      preferredIDE: 'vscode',
      customIDECommand: '',
      scanEntirePC: true,
    },
    notesByProject: {},
  };
}

class StorageService {
  private storePath: string | null = null;
  private cache: PersistedStore | null = null;

  private getFilePath(): string {
    if (!this.storePath) {
      const userData = app.getPath('userData');
      fs.mkdirSync(userData, { recursive: true });
      this.storePath = path.join(userData, 'project-brain-store.json');
    }
    return this.storePath;
  }

  private load(): PersistedStore {
    if (this.cache) return this.cache;
    const filePath = this.getFilePath();
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedStore>;
        const defaults = createDefaultStore();
        const legacyKey =
          (parsed.settings as Record<string, unknown> | undefined)?.geminiApiKey;
        this.cache = {
          settings: {
            ...defaults.settings,
            ...(parsed.settings || {}),
            devApiKey:
              parsed.settings?.devApiKey ||
              (typeof legacyKey === 'string' ? legacyKey : '') ||
              defaults.settings.devApiKey,
            proxyUrl: parsed.settings?.proxyUrl?.trim() || DEFAULT_PROXY_URL,
            apiMode: parsed.settings?.apiMode || 'proxy',
            workspaceRoots:
              parsed.settings?.workspaceRoots && parsed.settings.workspaceRoots.length > 0
                ? parsed.settings.workspaceRoots
                : defaults.settings.workspaceRoots,
          },
          notesByProject: parsed.notesByProject || {},
        };
        return this.cache;
      } catch {
        // Fallback to defaults if corrupted
      }
    }
    this.cache = createDefaultStore();
    this.save();
    return this.cache;
  }

  private save(): void {
    if (!this.cache) return;
    const filePath = this.getFilePath();
    fs.writeFileSync(filePath, JSON.stringify(this.cache, null, 2), 'utf-8');
  }

  getSettings(): AppSettings {
    return { ...this.load().settings };
  }

  saveSettings(settings: AppSettings): AppSettings {
    const store = this.load();
    store.settings = {
      ...store.settings,
      ...settings,
      workspaceRoots: Array.from(
        new Set(settings.workspaceRoots.map((r) => r.trim()).filter(Boolean))
      ),
    };
    this.save();
    return { ...store.settings };
  }

  getProjectNotes(projectId: string): ProjectNotesData {
    const store = this.load();
    return (
      store.notesByProject[projectId] || {
        markdown: '',
        todos: [],
        updatedAt: Date.now(),
      }
    );
  }

  saveProjectNotes(projectId: string, data: ProjectNotesData): ProjectNotesData {
    const store = this.load();
    const updated: ProjectNotesData = {
      markdown: data.markdown,
      todos: data.todos,
      updatedAt: Date.now(),
    };
    store.notesByProject[projectId] = updated;
    this.save();
    return updated;
  }
}

export const storageService = new StorageService();
