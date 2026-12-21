import path from 'node:path';

const env = (k: string) => process.env[k]?.trim() || null;

export const config = {
  /** Local-only by default because the prototype has no sign-in. Set HOST=0.0.0.0 to expose it. */
  host: env('HOST') ?? '127.0.0.1',
  port: Number(env('PORT') ?? 4000),
  mongoUri: env('MONGODB_URI'),
  /** 'gemini' or 'anthropic'. Empty = Gemini if its key is set, else Anthropic if its key is set, else rules only. */
  llmProvider: (['gemini', 'anthropic'] as const).find((p) => p === env('LLM_PROVIDER')?.toLowerCase()) ?? null,
  geminiKey: env('GEMINI_API_KEY'),
  geminiModel: env('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite',
  anthropicKey: env('ANTHROPIC_API_KEY'),
  anthropicModel: env('ANTHROPIC_MODEL') ?? 'claude-opus-5-5',
  swiggyMcpUrl: env('SWIGGY_MCP_URL') ?? 'https://mcp.swiggy.com/food',
  /** Optional fixed token. Leave empty to use the refreshable tokens saved by `npm run swiggy:login`. */
  swiggyMcpToken: env('SWIGGY_MCP_ACCESS_TOKEN'),
  /** Written by `npm run swiggy:login`. Gitignored (server/.data/). */
  swiggyTokenFile: env('SWIGGY_MCP_TOKEN_FILE') ?? path.join(import.meta.dirname, '../.data/swiggy-oauth.json'),
};
