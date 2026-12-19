# Saru

A minimalist, monochrome Windows desktop codebase assistant built with **Electron + React + TypeScript**.

## Features
- **PC-Wide Project Discovery:** Automatically finds Git & code repositories across your PC while skipping system directories.
- **Cross-Project AI Ask & Instant Offline Search:** Query code, READMEs, and notes across all local repos with clickable file citations and 0-token BM25 search.
- **365-Day Monochrome Git Activity Heatmap:** Full-year grayscale commit heatmap and cross-repo commit feed.
- **Functional Branch & Structure Map:** Interactive curved Bézier tree mapping local branches, working tree changes, commits, and folder architecture.
- **Per-Project Notes, Tasks & Code `// TODO` Scanner:** Auto-saved Markdown notes, task checklist, and automatic `// TODO` / `// FIXME` comment scanning.
- **Auto-Detect Multi-Provider API + Zero-Setup Proxy:** Works out-of-the-box via `koda-api` (Vercel proxy) or auto-detects **Google Gemini, Anthropic Claude, OpenAI, Groq, and OpenRouter** keys in Dev mode.
- **1-Click IDE Launcher:** Open any repo or matched file directly in **VS Code, Cursor, Windsurf**, or a custom IDE.

## Run Locally
```powershell
npm install
npm start
```

---
Concept & Developed by **Zein Khalid**
