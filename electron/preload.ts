import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  AskBrainRequest,
  BrainAPI,
  ProjectNotesData,
} from '../shared/types';

const api: BrainAPI = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: AppSettings) => ipcRenderer.invoke('settings:save', settings),
  pickWorkspaceFolder: () => ipcRenderer.invoke('dialog:pickFolder'),

  indexWorkspaces: () => ipcRenderer.invoke('indexer:run'),
  scanEntirePC: () => ipcRenderer.invoke('indexer:scanPC'),
  getProjects: () => ipcRenderer.invoke('indexer:projects'),
  searchCode: (query: string, projectId: string | null) =>
    ipcRenderer.invoke('indexer:search', query, projectId),

  getGitBriefing: (projectPath: string) => ipcRenderer.invoke('git:briefing', projectPath),
  getGlobalGitActivity: () => ipcRenderer.invoke('git:globalActivity'),
  generateAIGitBriefing: (projectId: string) =>
    ipcRenderer.invoke('git:aiBriefing', projectId),

  getProjectTree: (projectPath: string) => ipcRenderer.invoke('files:tree', projectPath),
  readProjectFile: (fullPath: string) => ipcRenderer.invoke('files:read', fullPath),
  explainArchitecture: (projectId: string) =>
    ipcRenderer.invoke('ai:explainArchitecture', projectId),

  getProjectNotes: (projectId: string) => ipcRenderer.invoke('notes:get', projectId),
  saveProjectNotes: (projectId: string, data: ProjectNotesData) =>
    ipcRenderer.invoke('notes:save', projectId, data),
  scanCodeTodos: (projectPath: string) => ipcRenderer.invoke('files:scanTodos', projectPath),

  askBrain: (req: AskBrainRequest) => ipcRenderer.invoke('ai:ask', req),

  openInIDE: (targetPath: string) => ipcRenderer.invoke('actions:openIDE', targetPath),
  openInVSCode: (targetPath: string) => ipcRenderer.invoke('actions:openIDE', targetPath),
  openInExplorer: (targetPath: string) =>
    ipcRenderer.invoke('actions:openExplorer', targetPath),
  openInTerminal: (targetPath: string) =>
    ipcRenderer.invoke('actions:openTerminal', targetPath),

  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowIsMaximized: () => ipcRenderer.invoke('window:isMaximized'),
};

contextBridge.exposeInMainWorld('brainAPI', api);
