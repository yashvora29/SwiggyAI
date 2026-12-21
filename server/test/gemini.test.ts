import { describe, expect, it } from 'vitest';
import { geminiProvider, llmFromConfig } from '../src/ai/llm.ts';

const signals = { max_total_rupees: 120, servings: null, moods: ['spicy'], avoid_moods: [], food_words: ['momo'], exclude_food_words: [], wants_protein: false, diet: 'unspecified', no_onion_garlic: false, allergies: ['peanuts'], action: 'none' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (text: string, extra: object[] = []) => reply({ candidates: [{ finishReason: 'STOP', content: { parts: [...extra, { text }] } }] });

function stub(...responses: Response[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return responses.shift()!; }) as unknown as typeof fetch;
  return { f, calls, body: (i = 0) => JSON.parse(calls[i]!.init.body as string) };
}

describe('Gemini provider', () => {
  it('reads a message with JSON-schema output, sends the key only as a header, and validates the result', async () => {
    const s = stub(ok(JSON.stringify(signals)));
    expect(await geminiProvider('test-key', 'gemini-3.5-flash-lite', s.f).readMessage('spicy momos under 120, no peanuts')).toEqual(signals);
    expect(s.calls[0]!.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(s.calls[0]!.url).not.toContain('test-key');
    expect((s.calls[0]!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const b = s.body();
    expect(b.contents[0].parts[0].text).toBe('spicy momos under 120, no peanuts');
    expect(b.systemInstruction.parts[0].text).toContain('search filters');
    expect(b.generationConfig).toMatchObject({ responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'LOW' } });
    expect(b.generationConfig.responseJsonSchema).toMatchObject({ type: 'object', required: expect.arrayContaining(['allergies', 'diet']) });
    expect(b.generationConfig.responseJsonSchema.$schema).toBeUndefined();
  });

  it('rejects output that breaks the schema, so the assistant falls back to its rules', async () => {
    await expect(geminiProvider('k', 'gemini-3.5-flash-lite', stub(ok(JSON.stringify({ ...signals, diet: 'carnivore' }))).f).readMessage('x')).rejects.toThrow();
  });

  it('words a reply from text parts only, skipping thought parts, and omits thinkingLevel for Gemini 2 models', async () => {
    const s = stub(ok('Try the momos.', [{ text: 'internal reasoning', thought: true }]));
    expect(await geminiProvider('k', 'gemini-2.5-flash-lite', s.f).wordReply({ message: 'hi', draft: 'Try the momos.', picks: [] })).toBe('Try the momos.');
    expect(s.body().generationConfig.thinkingConfig).toBeUndefined();
  });

  it('retries once on 429/5xx and reports blocks, truncation and API errors', async () => {
    const p = (...r: Response[]) => geminiProvider('k', 'gemini-3.5-flash-lite', stub(...r).f).wordReply({ message: 'm', draft: 'd', picks: [] });
    expect(await p(reply({ error: { message: 'busy' } }, 503), ok('fine'))).toBe('fine');
    await expect(p(reply({ error: { message: 'API key not valid' } }, 400))).rejects.toThrow('Gemini 400: API key not valid');
    await expect(p(reply({ promptFeedback: { blockReason: 'SAFETY' } }))).rejects.toThrow('blocked');
    await expect(p(reply({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'cut' }] } }] }))).rejects.toThrow('MAX_TOKENS');
  });

  it('picks the provider from config', () => {
    const base = { llmProvider: null, geminiKey: null, geminiModel: 'gemini-3.5-flash-lite', anthropicKey: null } as unknown as NonNullable<Parameters<typeof llmFromConfig>[0]>;
    expect(llmFromConfig(base)).toBeNull();
    expect(llmFromConfig({ ...base, geminiKey: 'g' } as typeof base)?.model).toBe('gemini-3.5-flash-lite');
    expect(llmFromConfig({ ...base, geminiKey: 'g', anthropicKey: 'a' } as typeof base)?.model).toBe('gemini-3.5-flash-lite');
    expect(llmFromConfig({ ...base, llmProvider: 'gemini' } as typeof base)).toBeNull();
  });
});
