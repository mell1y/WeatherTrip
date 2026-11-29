import { supabase } from './supabase';

export type ExplainResult = { ok: true; answer: string } | { ok: false; error: string };

export interface ExplainBody {
  question: string;
  itinerary: Record<string, unknown>;
  forecast: Record<string, unknown>;
  scoreReasons: string[];
  demoMode: boolean;
}

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Gemini streams lines like: data: {"candidates":[{"content":{"parts":[{"text":"..."}]}}]}
function parseStream(raw: string): string {
  let out = '';
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:')) continue;
    try {
      const json = JSON.parse(line.slice(5).trim());
      const parts = json?.candidates?.[0]?.content?.parts ?? [];
      for (const p of parts) if (typeof p.text === 'string') out += p.text;
    } catch {
      // ignore partial or non-JSON lines
    }
  }
  return out.trim();
}

export async function explainPlan(body: ExplainBody): Promise<ExplainResult> {
  if (!supabase || !URL || !KEY) return { ok: false, error: 'Supabase is not configured.' };

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, error: 'Sign in to use AI explanations.' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${URL}/functions/v1/explain`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        apikey: KEY,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const type = res.headers.get('content-type') ?? '';

    if (!res.ok) {
      const j = type.includes('json') ? await res.json().catch(() => null) : null;
      if (res.status === 429) {
        const mins = Math.ceil((j?.retryAfterSeconds ?? 0) / 60);
        return {
          ok: false,
          error: `AI limit reached (5 per hour).${mins ? ` Try again in about ${mins} min.` : ''}`,
        };
      }
      return { ok: false, error: j?.error ?? `Request failed (${res.status}).` };
    }

    if (type.includes('json')) {
      const j = await res.json();
      return j?.answer ? { ok: true, answer: j.answer } : { ok: false, error: 'Empty answer.' };
    }

    const answer = parseStream(await res.text());
    return answer ? { ok: true, answer } : { ok: false, error: 'The AI returned no text.' };
  } catch (e: any) {
    return {
      ok: false,
      error: e?.name === 'AbortError' ? 'The AI took too long. Try again.' : 'Network error.',
    };
  } finally {
    clearTimeout(timer);
  }
}