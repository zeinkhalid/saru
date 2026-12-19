import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';

const GEMINI_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

const OPENROUTER_MODELS = new Set([
  'anthropic/claude-sonnet-4',
  'openai/gpt-4.1-mini',
  'deepseek/deepseek-chat-v3-0324',
  'meta-llama/llama-3.3-70b-instruct:free',
]);

// Simple in-memory per-IP rate limit (30 requests per 10 minutes per serverless instance)
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 30;
const rateBucket = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS) {
    return false;
  }
  entry.count++;
  return true;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-koda-secret');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const requiredSecret = process.env.KODA_APP_SECRET?.trim();
  if (requiredSecret && req.headers['x-koda-secret'] !== requiredSecret) {
    return res.status(401).json({ error: 'Unauthorized client' });
  }

  const clientIp =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : '') ||
    req.socket?.remoteAddress ||
    'unknown';

  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      error: 'Rate limit reached. Please wait a few minutes before sending more requests.',
    });
  }

  try {
    const body = req.body as {
      model?: string;
      systemPrompt?: string;
      userPrompt?: string;
      history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    };

    const requestedModel = body.model || 'gemini-3.5-flash-lite';
    const userPrompt = (body.userPrompt || '').trim();
    const systemPrompt = (body.systemPrompt || '').trim();

    if (!userPrompt) {
      return res.status(400).json({ error: 'userPrompt is required.' });
    }
    if (userPrompt.length > 40_000) {
      return res.status(413).json({ error: 'Prompt too large.' });
    }

    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

    // Route 1: OpenRouter (Claude, GPT, DeepSeek, Llama)
    if (OPENROUTER_MODELS.has(requestedModel)) {
      const orKey = process.env.OPENROUTER_API_KEY?.trim();
      if (!orKey) {
        return res.status(500).json({
          error:
            'OPENROUTER_API_KEY is not set on Vercel yet. Run `npx vercel env add OPENROUTER_API_KEY` in koda-api to enable Claude, GPT, DeepSeek, and Llama.',
        });
      }

      const messages = [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...history,
        { role: 'user', content: userPrompt },
      ];

      const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${orKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://koda-api-coral.vercel.app',
          'X-Title': 'Koda Desktop',
        },
        body: JSON.stringify({
          model: requestedModel,
          messages,
          max_tokens: 1024,
        }),
      });

      const orData = (await orRes.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };

      if (!orRes.ok) {
        return res.status(orRes.status).json({
          error: orData.error?.message || `OpenRouter error (${orRes.status})`,
        });
      }

      const text =
        orData.choices?.[0]?.message?.content?.trim() || 'No response returned by model.';
      return res.status(200).json({ text, model: requestedModel });
    }

    // Route 2: Google Gemini API
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(500).json({ error: 'Server GEMINI_API_KEY is not configured.' });
    }

    const model = GEMINI_MODELS.has(requestedModel)
      ? requestedModel
      : 'gemini-3.5-flash-lite';

    const historyBlock =
      history.length > 0
        ? `Previous conversation:\n${history
            .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
            .join('\n\n')}\n\n`
        : '';

    const client = new GoogleGenAI({ apiKey });
    const interaction = await client.interactions.create({
      model,
      system_instruction: systemPrompt || undefined,
      input: `${historyBlock}${userPrompt}`,
      generation_config: {
        thinking_level: 'low',
        max_output_tokens: 1024,
      },
      store: false,
    });

    return res.status(200).json({
      text: interaction.output_text?.trim() || 'No response returned by Gemini.',
      model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI request failed';
    return res.status(500).json({ error: message });
  }
}
