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
      const options = picks.map((p) => `- ${p.dish.name}, ${p.dish.restaurant.name}, ${rupees(p.bill.total)} all-in`).join('\n') || '(none)';
      const res = await client.messages.create({
        model, max_tokens: 4000,
        output_config: { effort: 'low' },
        system: WORD_SYSTEM,
        messages: [{ role: 'user', content: `Student message: ${message}\n\nDraft reply: ${draft}\n\nOptions shown:\n${options}` }],
      });
      if (res.stop_reason !== 'end_turn') throw new Error(`Reply not completed (stop reason: ${res.stop_reason})`);
      return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    },
  };
}

/** Accept the model's wording only if every number in it came from our own calculations. */
export function wordingIsFaithful(text: string, draft: string, picks: Recommendation[]): boolean {
  if (!text || text.length > 700) return false;
  const numbers = (s: string) => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => m[0].replace(/,/g, ''));
  const allowed = new Set([...numbers(draft), ...picks.flatMap((p) => [String(p.bill.total), ...numbers(p.dish.name)]), String(picks.length)]);
  return numbers(text).every((n) => allowed.has(n));
}
