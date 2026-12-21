import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import type { Recommendation } from '../../../shared/types.ts';
import { rupees } from '../../../shared/labels.ts';
import { config } from '../config.ts';

const MOOD = z.enum(['comfort', 'spicy', 'sweet', 'healthy', 'filling', 'light', 'street', 'traditional']);
const ALLERGEN = z.enum(['dairy', 'gluten', 'peanuts', 'tree-nuts', 'soy', 'sesame', 'mustard']);

export const LlmSignalsSchema = z.object({
  max_total_rupees: z.number().nullable(),
  servings: z.number().nullable(),
  moods: z.array(MOOD),
  avoid_moods: z.array(MOOD),
  food_words: z.array(z.string()),
  exclude_food_words: z.array(z.string()),
  wants_protein: z.boolean(),
  diet: z.enum(['unspecified', 'vegan', 'jain']),
  no_onion_garlic: z.boolean(),
  allergies: z.array(ALLERGEN),
  action: z.enum(['none', 'cheaper', 'different']),
});
export type LlmSignals = z.infer<typeof LlmSignalsSchema>;

/**
 * The only two jobs an LLM has here: read a message, and word a reply. It never filters dishes,
 * computes a price or sees the student's name, allergies or order history.
 */
export interface LlmProvider {
  model: string;
  readMessage(message: string): Promise<LlmSignals>;
  wordReply(input: { message: string; draft: string; picks: Recommendation[] }): Promise<string>;
}

const READ_SYSTEM = `You turn a college student's message to a food-ordering assistant in India into search filters. Messages may be in English, Hindi or Hinglish.
Record only what the message says; use null, empty lists, false, "unspecified" or "none" for everything else.
food_words: lower-case single words naming a dish, ingredient or cuisine they want (for example "momo", "paneer").
allergies: ingredients they say they are allergic to, intolerant of, or must avoid.
max_total_rupees: the most they want to spend in total. Weights, calories and times are not money.`;

const WORD_SYSTEM = `You are the food assistant inside CampusBite, a student food-ordering prototype. Rewrite the draft reply so it answers the student's message naturally and warmly, in one to three short sentences of plain text.
Keep every fact in the draft, including any limit or dietary note. Use only prices that appear in the draft or the options. Do not add dishes, health claims, discounts or delivery promises. The options are shown as cards below your reply, so do not list them all.`;

export function anthropicProvider(client = new Anthropic({ apiKey: config.anthropicKey, timeout: 15_000, maxRetries: 1 }), model = config.anthropicModel): LlmProvider {
  return {
    model,
    async readMessage(message) {
      const res = await client.messages.parse({
        model, max_tokens: 4000,
        output_config: { effort: 'low', format: zodOutputFormat(LlmSignalsSchema) },
        system: READ_SYSTEM,
        messages: [{ role: 'user', content: message }],
      });
      if (!res.parsed_output) throw new Error(`No parsed output (stop reason: ${res.stop_reason})`);
      return res.parsed_output;
    },
    async wordReply({ message, draft, picks }) {
      const res = await client.messages.create({
        model, max_tokens: 4000,
        output_config: { effort: 'low' },
        system: WORD_SYSTEM,
        messages: [{ role: 'user', content: wordPrompt(message, draft, picks) }],
      });
      if (res.stop_reason !== 'end_turn') throw new Error(`Reply not completed (stop reason: ${res.stop_reason})`);
      return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    },
  };
}

/**
 * Google Gemini through the generateContent REST API (no SDK needed). Same two jobs, same prompts and the
 * same output schema as the Anthropic provider; the key stays on the server and goes only in a request header.
 */
export function geminiProvider(apiKey = config.geminiKey!, model = config.geminiModel, fetchImpl: typeof fetch = fetch): LlmProvider {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  // thinkingLevel is for Gemini 3 and later; older models reject it. LOW keeps the assistant quick.
  const thinking = /^gemini-[12](\.|-)/.test(model) ? {} : { thinkingConfig: { thinkingLevel: 'LOW' } };
  const schema = (({ $schema: _drop, ...rest }) => rest)(z.toJSONSchema(LlmSignalsSchema) as Record<string, unknown>);

  async function generate(system: string, user: string, generationConfig: Record<string, unknown>): Promise<string> {
    const body = JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { ...thinking, ...generationConfig } });
    let res: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt++) { // one retry on rate limits and server errors, like the Anthropic client
      res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body, signal: AbortSignal.timeout(15_000) });
      if (res.status !== 429 && res.status < 500) break;
    }
    const data = await res!.json().catch(() => ({})) as GeminiResponse;
    if (!res!.ok) throw new Error(`Gemini ${res!.status}: ${data.error?.message ?? 'request failed'}`);
    if (data.promptFeedback?.blockReason) throw new Error(`Gemini blocked the prompt (${data.promptFeedback.blockReason})`);
    const c = data.candidates?.[0];
    if (c?.finishReason !== 'STOP') throw new Error(`Gemini did not finish (finish reason: ${c?.finishReason ?? 'none'})`);
    return (c.content?.parts ?? []).filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('').trim();
  }

  return {
    model,
    async readMessage(message) {
      const text = await generate(READ_SYSTEM, message, { responseMimeType: 'application/json', responseJsonSchema: schema, maxOutputTokens: 4000 });
      return LlmSignalsSchema.parse(JSON.parse(text)); // never trust the shape: a bad answer throws and the rules-only path is used
    },
    async wordReply({ message, draft, picks }) {
      return generate(WORD_SYSTEM, wordPrompt(message, draft, picks), { maxOutputTokens: 4000 });
    },
  };
}

interface GeminiResponse {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

const wordPrompt = (message: string, draft: string, picks: Recommendation[]) =>
  `Student message: ${message}\n\nDraft reply: ${draft}\n\nOptions shown:\n${picks.map((p) => `- ${p.dish.name}, ${p.dish.restaurant.name}, ${rupees(p.bill.total)} all-in`).join('\n') || '(none)'}`;

/** Gemini if GEMINI_API_KEY is set, else Anthropic if ANTHROPIC_API_KEY is set, else none (rules only). LLM_PROVIDER forces one. */
export function llmFromConfig(c = config): LlmProvider | null {
  const want = c.llmProvider ?? (c.geminiKey ? 'gemini' : c.anthropicKey ? 'anthropic' : null);
  if (want === 'gemini') return c.geminiKey ? geminiProvider(c.geminiKey, c.geminiModel) : null;
  if (want === 'anthropic') return c.anthropicKey ? anthropicProvider() : null;
  return null;
}

/** Accept the model's wording only if every number in it came from our own calculations. */
export function wordingIsFaithful(text: string, draft: string, picks: Recommendation[]): boolean {
  if (!text || text.length > 700) return false;
  const numbers = (s: string) => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
  const allowed = new Set([...numbers(draft), ...picks.flatMap((p) => [String(p.bill.total), ...numbers(p.dish.name)]), String(picks.length)]);
  return numbers(text).every((n) => allowed.has(n));
}
