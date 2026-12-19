import { GoogleGenAI } from '@google/genai';
import {
  detectProviderFromKey,
  PROVIDER_MODELS,
  type AskBrainRequest,
  type AskBrainResponse,
} from '../../shared/types';
import { getGitBriefing } from './git';
import { indexerService } from './indexer';
import { DEFAULT_PROXY_URL, storageService } from './storage';

async function callProxy(
  proxyUrl: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<string> {
  const endpoint = proxyUrl.trim();
  if (!endpoint) {
    throw new Error(
      'Koda Proxy URL is not set. Paste your proxy URL in Settings or switch to Direct API Key mode.'
    );
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      systemPrompt,
      userPrompt,
      history: history.slice(-6),
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    text?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Proxy error (${response.status})`);
  }

  return data.text?.trim() || 'No response returned by Koda Proxy.';
}

async function callGeminiDirect(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<string> {
  const client = new GoogleGenAI({ apiKey });
  const historyBlock =
    history.length > 0
      ? `Previous conversation:\n${history
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
          .join('\n\n')}\n\n`
      : '';

  const interaction = await client.interactions.create({
    model,
    system_instruction: systemPrompt,
    input: `${historyBlock}${userPrompt}`,
    generation_config: {
      thinking_level: 'low',
      max_output_tokens: 1024,
    },
    store: false,
  });

  return interaction.output_text?.trim() || 'No response returned by Gemini.';
}

async function callAnthropicDirect(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<string> {
  const messages = [
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userPrompt },
  ];

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1024,
      system: systemPrompt,
      messages,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    content?: Array<{ type: string; text?: string }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(data.error?.message || `Anthropic error (${response.status})`);
  }

  const text = (data.content || [])
    .filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text)
    .join('\n')
    .trim();
  return text || 'No response returned by Claude.';
}

async function callOpenAICompatibleDirect(
  endpoint: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  extraHeaders: Record<string, string> = {}
): Promise<string> {
  const messages = [
    ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
    ...history.slice(-6),
    { role: 'user', content: userPrompt },
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 1024,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(data.error?.message || `API error (${response.status})`);
  }

  return data.choices?.[0]?.message?.content?.trim() || 'No response returned by model.';
}

async function generateText(
  systemPrompt: string,
  userPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<{ text: string; model: string }> {
  const settings = storageService.getSettings();
  const effectiveProxy = settings.proxyUrl?.trim() || DEFAULT_PROXY_URL;

  if (settings.apiMode === 'proxy' && effectiveProxy) {
    const model = settings.geminiModel || 'gemini-3.5-flash-lite';
    const text = await callProxy(effectiveProxy, model, systemPrompt, userPrompt, history);
    return { text, model };
  }

  // Direct API Key mode — auto-detect provider from key prefix
  const apiKey = settings.devApiKey?.trim() || process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    throw new Error(
      'No API key configured. Open Settings and paste any Gemini, Claude, OpenAI, Groq, or OpenRouter key.'
    );
  }

  const provider = detectProviderFromKey(apiKey);
  if (provider === 'unknown') {
    throw new Error(
      'Unrecognized API key format. Supported prefixes: AIza / AQ. (Gemini), sk-ant- (Claude), sk- (OpenAI), gsk_ (Groq), sk-or- (OpenRouter).'
    );
  }

  const validModels = PROVIDER_MODELS[provider];
  const model = validModels.some((m) => m.id === settings.geminiModel)
    ? settings.geminiModel
    : validModels[0].id;

  if (provider === 'gemini') {
    const text = await callGeminiDirect(apiKey, model, systemPrompt, userPrompt, history);
    return { text, model };
  }
  if (provider === 'anthropic') {
    const text = await callAnthropicDirect(apiKey, model, systemPrompt, userPrompt, history);
    return { text, model };
  }
  if (provider === 'openai') {
    const text = await callOpenAICompatibleDirect(
      'https://api.openai.com/v1/chat/completions',
      apiKey,
      model,
      systemPrompt,
      userPrompt,
      history
    );
    return { text, model };
  }
  if (provider === 'groq') {
    const text = await callOpenAICompatibleDirect(
      'https://api.groq.com/openai/v1/chat/completions',
      apiKey,
      model,
      systemPrompt,
      userPrompt,
      history
    );
    return { text, model };
  }

  // OpenRouter
  const text = await callOpenAICompatibleDirect(
    'https://openrouter.ai/api/v1/chat/completions',
    apiKey,
    model,
    systemPrompt,
    userPrompt,
    history,
    { 'X-Title': 'Koda Desktop' }
  );
  return { text, model };
}

const CASUAL_GREETING_RE =
  /^(hi+|hello+|hey+|yo+|sup|good\s*(morning|afternoon|evening)|thanks?|ty|ok(ay)?|test(ing)?)[!?. ]*$/i;

export async function askProjectBrain(req: AskBrainRequest): Promise<AskBrainResponse> {
  const isGreeting = CASUAL_GREETING_RE.test(req.query.trim());
  const hits = isGreeting ? [] : indexerService.search(req.query, req.projectId, 5);
  const projects = indexerService.getProjects();
  const activeProject = req.projectId ? indexerService.getProjectById(req.projectId) : null;

  if (isGreeting) {
    const scopeText = activeProject
      ? `Currently focused on local project "${activeProject.name}".`
      : `Currently indexing ${projects.length} local projects on the user's PC.`;
    const { text, model } = await generateText(
      `You are Saru, a fast, direct local codebase assistant. ${scopeText} Keep greeting replies short (1-2 sentences). Never use emojis.`,
      req.query,
      req.history
    );
    return { answer: text, sources: [], model };
  }

  const catalogList = activeProject ? [activeProject] : projects.slice(0, 20);
  const projectCatalog = catalogList
    .map(
      (p) =>
        `- ${p.name} (${p.techStack.join(', ') || 'General'}) | files: ${p.fileCount} | git: ${
          p.hasGit ? `${p.gitBranch || 'HEAD'} (${p.gitDirtyCount || 0} uncommitted)` : 'no git'
        }`
    )
    .join('\n');

  const contextBlocks =
    hits.length > 0
      ? hits
          .map(
            (h, idx) =>
              `[Source ${idx + 1}] Project: ${h.projectName} | File: ${h.relativePath} (lines ${h.startLine}-${h.endLine})\n\`\`\`\n${h.snippet.slice(0, 950)}\n\`\`\``
          )
          .join('\n\n')
      : 'No direct code chunks matched the query tokens.';

  const systemPrompt = `You are Saru, a sharp, concise local codebase assistant running inside the user's PC.
Rules:
- Ground your answers in the provided local project files, notes, and metadata.
- Always cite exact project names, file paths, and line numbers when answering "where" or "how" questions.
- If the retrieved snippets don't contain the answer, say so clearly and suggest what file or keyword to check next.
- Format code snippets cleanly in Markdown.
- Never use emojis.`;

  const scopeLabel = activeProject
    ? `Focused Project: ${activeProject.name} (${activeProject.path})`
    : `Scope: All Indexed Local Projects (${projects.length} projects)`;

  const userPrompt = `${scopeLabel}

Indexed Projects Overview:
${projectCatalog || '(No projects indexed yet)'}

Retrieved Local Context:
${contextBlocks}

User Question:
${req.query}`;

  const { text, model } = await generateText(systemPrompt, userPrompt, req.history);
  return {
    answer: text,
    sources: hits,
    model,
  };
}

export async function generateAIGitBriefing(projectId: string): Promise<string> {
  const project = indexerService.getProjectById(projectId);
  if (!project) throw new Error('Project not found.');

  const git = await getGitBriefing(project.path);
  const notes = storageService.getProjectNotes(project.path);
  const openTodos = notes.todos.filter((t) => !t.done);

  const systemPrompt = `You are a developer assistant creating a crisp "Where I Left Off" briefing for a developer returning to a local project.
Structure your response with:
1. **Current State** (branch, dirty/uncommitted work, sync status)
2. **What You Were Recently Working On** (synthesized from commits & changed files)
3. **Recommended Next 3 Steps** (actionable, incorporating open TODOs if any)
Keep it punchy, practical, and easy to scan. Never use emojis.`;

  const userPrompt = `Project: ${project.name} (${project.techStack.join(', ')})
Git Repo: ${git.isGitRepo ? 'Yes' : 'No'}
Branch: ${git.branch || 'N/A'} (ahead ${git.ahead}, behind ${git.behind}, stashes: ${git.stashCount})

Uncommitted Changed Files:
${
  git.changedFiles.length > 0
    ? git.changedFiles.map((c) => `${c.status} ${c.file}`).join('\n')
    : '(Working tree clean)'
}

Diff Stat:
${git.diffStat || '(None)'}

Recent Commits:
${
  git.recentCommits.length > 0
    ? git.recentCommits
        .slice(0, 10)
        .map((c) => `- ${c.shortHash} (${c.relativeDate}) ${c.subject}`)
        .join('\n')
    : '(No commits yet)'
}

Open Local TODOs:
${
  openTodos.length > 0
    ? openTodos.map((t) => `- [${t.priority}] ${t.text}`).join('\n')
    : '(None)'
}

Saved Notes Excerpt:
${notes.markdown ? notes.markdown.slice(0, 800) : '(None)'}`;

  const { text } = await generateText(systemPrompt, userPrompt);
  return text;
}

export async function explainProjectArchitecture(projectId: string): Promise<string> {
  const context = indexerService.getArchitectureContext(projectId);
  if (!context) throw new Error('Project not found.');

  const systemPrompt = `You are a senior software architect explaining a local codebase clearly to a developer.
Provide:
1. **High-Level Summary** (what the project is and its stack)
2. **Folder Structure Breakdown** (what each key directory/file does)
3. **Entry Points & Data Flow** (where execution starts and how pieces connect)
4. **Quick Start / Key Scripts** (how to run/build based on manifests)
Be accurate to the actual files shown; do not invent files that aren't in the tree. Never use emojis.`;

  const { text } = await generateText(systemPrompt, context);
  return text;
}
