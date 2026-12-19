# Saru

> **Your PC remembers everything you've built.**  
> A minimalist, monochrome Windows desktop codebase assistant built with **Electron, React, and TypeScript**.

---

## Overview

**Saru** lives inside your PC as a native frameless desktop app. Instead of digging through nested folders, opening five VS Code windows, or forgetting which Git branch you left unfinished, Saru automatically discovers your local repositories, indexes your code offline, tracks a full year of local Git commits, and lets you ask questions across every project on your machine.

---

## Key Features

### 1. Whole-PC Repository Discovery
- Automatically scans common developer folders (`Desktop`, `Documents`, `Downloads`, `OneDrive`, `Dev`, `Projects`, `source\repos`) and mounted drives while skipping system directories (`Windows`, `Program Files`, `AppData`, `node_modules`).
- Detects each project's tech stack (`React`, `Next.js`, `TypeScript`, `Electron`, `Python`, `Rust`, `Go`, `C# / .NET`, `Tailwind`, etc.) and live Git branch status.

### 2. Cross-Project AI Ask & Instant Offline Search
- **Ask Mode:** Query across *all* indexed repositories or focus on a single project. Saru retrieves the most relevant local code chunks (BM25 + path/symbol scoring) and cites exact **project names, file paths, and line numbers**.
- **Search Mode:** 0-token, instant local BM25 code search across your PC—works completely offline.
- **Thinking Orbs:** Live monochrome dot-sphere states (`idle`, `using/type`, `searching/lighthouse`, `reasoning/twins`, `working`) powered by `@yogesharc/thinking-orbs`.

### 3. 365-Day Monochrome Git Activity Heatmap
- Scans local Git commit history across every discovered repository over the past **365 days**.
- Displays a **Beamline-style monochrome grayscale heatmap** with month headers, weekday labels, busiest-day stats, interactive hover/click daily readouts, and a searchable cross-repo commit feed.

### 4. Functional Branch & Structure Maps
- **Git Map:** Visualizes local branches (`HEAD` highlighted), working tree changes, recent commits, and remote sync status as a frameless horizontal curved Bézier tree—plus 1-click **"Where I Left Off" AI Briefings**.
- **Structure Map & Explorer:** Maps directories, subfolders, and files into an interactive Functional Map, paired with a built-in code previewer and 1-click **Architecture Explanations**.

### 5. Per-Project Notes, Tasks & Code `// TODO` Scanner
- Auto-saved local Markdown scratchpad per project (automatically indexed by Saru's search engine).
- Personal task checklist with priorities (`low`, `medium`, `high`).
- Live codebase comment scanner that extracts `// TODO`, `// FIXME`, `// HACK`, and `// NOTE` comments with exact file paths and line numbers.

### 6. Zero-Setup Cloud Proxy + Auto-Detect Multi-Provider Dev Mode
- **Saru Cloud (Default for Users):** Connects to a serverless Vercel proxy (`koda-api/`) so end users get instant AI out of the box without configuring any API keys.
- **Direct API Key (Dev Mode):** Paste any API key into a single input—Saru automatically detects the provider and loads its models:
  - `AIza...` / `AQ....` → **Google Gemini** (`Gemini 3.5 Flash-Lite`, `Gemini 4 Hydrogen / Neon / Carbon`)
  - `sk-ant-...` → **Anthropic Claude** (`Claude Sonnet 4`, `Claude 3.7 Sonnet`, `Claude 3.5 Haiku`)
  - `sk-...` / `sk-proj-...` → **OpenAI** (`GPT-4.1 Mini`, `GPT-4.1`, `GPT-4o Mini`, `GPT-4o`)
  - `gsk_...` → **Groq** (`Llama 3.3 70B Versatile`, `Llama 3.1 8B Instant`)
  - `sk-or-...` → **OpenRouter** (`Claude Sonnet 4`, `GPT-4.1 Mini`, `DeepSeek V3`, `Llama 3.3 70B Free`)

### 7. 1-Click IDE Launcher & Frameless Native Shell
- Launch any repository or exact matched file straight into **VS Code**, **Cursor**, **Windsurf**, or a **Custom CLI / `.exe`**, plus 1-click **PowerShell Terminal** and **File Explorer** actions.
- Pure monochrome frameless desktop window with custom minimize, maximize, and close controls.

---

## Architecture

```text
Saru Desktop App (Electron + React + TypeScript)
 ├── Local Indexer (BM25 + Path Scoring, skips .env & node_modules)
 ├── Local Git Engine (365d heatmap, branches, diffs, briefings)
 ├── Local Storage (%APPDATA% settings, notes, tasks)
 └── AI Router
      ├── Saru Cloud Proxy (koda-api on Vercel -> hides GEMINI_API_KEY + rate limits)
      └── Direct Dev Mode (Auto-detects Gemini / Claude / OpenAI / Groq / OpenRouter)
```

---

## Tech Stack

- **Desktop Runtime:** Electron 33 (frameless `BrowserWindow`, typed `contextBridge` IPC)
- **Frontend:** React 18, TypeScript, Tailwind CSS, Vite, Lucide Icons, `@yogesharc/thinking-orbs`
- **AI SDK / Backend:** `@google/genai`, Vercel Serverless Functions (`koda-api/`)
- **Packaging:** `electron-builder` (Windows NSIS `.exe` installer)

---

## Download & Install (Windows)

1. Go to the **Releases** section of this repository.
2. Download **`Saru Setup 1.0.0.exe`**.
3. Run the installer — it installs **Saru** and creates a Desktop & Start Menu shortcut automatically.

---

## Run & Build From Source

### Prerequisites
- **Node.js** 18+ (tested on Node 24)
- **Git** installed on PATH (for Git Activity & Branch Maps)

### Local Development
```powershell
git clone https://github.com/zeinkhalid/saru.git
cd saru
npm install
npm start
```

For hot-reload UI development:
```powershell
npm run dev
```

### Build Windows Installer (`.exe`)
```powershell
npm run dist:win
```
The compiled Windows installer will be generated in `release/Saru Setup 1.0.0.exe`.

### Deploying Your Own Proxy (`koda-api/`)
```powershell
cd koda-api
npm install
npx vercel
npx vercel env add GEMINI_API_KEY
npx vercel --prod
```

---

## Security & Privacy
- Real `.env` files are automatically skipped during codebase indexing so secrets are never sent to AI providers.
- Project notes, tasks, and local settings are stored locally on your machine.
- In Proxy mode, API keys remain server-side on Vercel and are never bundled into the desktop `.exe`.

---

## Credits

Concept & Developed by **Zein Khalid**
