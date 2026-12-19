import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { spawn } from 'child_process';
import path from 'path';
import type { AppSettings, AskBrainRequest, ProjectNotesData } from '../shared/types';
import {
  askProjectBrain,
  explainProjectArchitecture,
  generateAIGitBriefing,
} from './services/ai';
import { getGitBriefing, getGlobalGitActivity } from './services/git';
import { indexerService } from './services/indexer';
import { storageService } from './services/storage';

let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 640,
    frame: false,
    backgroundColor: '#0e0e10',
    title: 'Saru',
    icon: path.join(__dirname, '..', '..', 'assets', 'saru-sideview-v2.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    // Check if running against localhost dev server or built dist
    const distIndex = path.join(__dirname, '..', '..', 'dist', 'index.html');
    if (isDev && !process.argv.includes('--prod')) {
      mainWindow.loadURL('http://localhost:5173').catch(() => {
        mainWindow?.loadFile(distIndex);
      });
    } else {
      mainWindow.loadFile(distIndex);
    }
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('settings:get', () => storageService.getSettings());

  ipcMain.handle('settings:save', async (_e, settings: AppSettings) => {
    const saved = storageService.saveSettings(settings);
    return saved;
  });

  ipcMain.handle('dialog:pickFolder', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select Workspace or Project Folder',
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('indexer:run', async () => {
    const settings = storageService.getSettings();
    return indexerService.indexWorkspaces(settings.workspaceRoots, settings.scanEntirePC);
  });

  ipcMain.handle('indexer:scanPC', async () => {
    const current = storageService.getSettings();
    const updated = storageService.saveSettings({ ...current, scanEntirePC: true });
    const projects = await indexerService.indexWorkspaces(updated.workspaceRoots, true);
    return { discoveredCount: projects.length, projects };
  });

  ipcMain.handle('indexer:projects', () => indexerService.getProjects());

  ipcMain.handle('indexer:search', (_e, query: string, projectId: string | null) => {
    return indexerService.search(query, projectId, 12);
  });

  ipcMain.handle('git:briefing', (_e, projectPath: string) => getGitBriefing(projectPath));

  ipcMain.handle('git:globalActivity', async () => {
    const projects = indexerService.getProjects();
    return getGlobalGitActivity(projects);
  });

  ipcMain.handle('git:aiBriefing', (_e, projectId: string) =>
    generateAIGitBriefing(projectId)
  );

  ipcMain.handle('files:tree', (_e, projectPath: string) =>
    indexerService.buildProjectTree(projectPath, 4)
  );

  ipcMain.handle('files:read', (_e, fullPath: string) =>
    indexerService.readProjectFile(fullPath)
  );

  ipcMain.handle('files:scanTodos', (_e, projectPath: string) =>
    indexerService.scanCodeTodos(projectPath)
  );

  ipcMain.handle('ai:explainArchitecture', (_e, projectId: string) =>
    explainProjectArchitecture(projectId)
  );

  ipcMain.handle('notes:get', (_e, projectKey: string) =>
    storageService.getProjectNotes(projectKey)
  );

  ipcMain.handle('notes:save', (_e, projectKey: string, data: ProjectNotesData) =>
    storageService.saveProjectNotes(projectKey, data)
  );

  ipcMain.handle('ai:ask', (_e, req: AskBrainRequest) => askProjectBrain(req));

  ipcMain.handle('actions:openIDE', async (_e, targetPath: string) => {
    try {
      const settings = storageService.getSettings();
      let cmd = 'code';
      if (settings.preferredIDE === 'cursor') cmd = 'cursor';
      else if (settings.preferredIDE === 'windsurf') cmd = 'windsurf';
      else if (settings.preferredIDE === 'custom' && settings.customIDECommand.trim()) {
        cmd = settings.customIDECommand.trim();
      }
      const child = spawn(cmd, [targetPath], {
        shell: true,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('actions:openExplorer', async (_e, targetPath: string) => {
    try {
      const errMsg = await shell.openPath(targetPath);
      return errMsg ? { ok: false, error: errMsg } : { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('actions:openTerminal', async (_e, targetPath: string) => {
    try {
      if (process.platform === 'win32') {
        const child = spawn('cmd.exe', ['/c', 'start', 'powershell.exe', '-NoExit'], {
          cwd: targetPath,
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.unref();
      } else {
        await shell.openPath(targetPath);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:toggleMaximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.saru.desktop');
  }
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
