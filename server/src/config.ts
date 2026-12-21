const env = (k: string) => process.env[k]?.trim() || null;

export const config = {
  /** Local-only by default because the prototype has no sign-in. Set HOST=0.0.0.0 to expose it. */
  host: env('HOST') ?? '127.0.0.1',
  port: Number(env('PORT') ?? 4000),
  mongoUri: env('MONGODB_URI'),
  anthropicKey: env('ANTHROPIC_API_KEY'),
  anthropicModel: env('ANTHROPIC_MODEL') ?? 'claude-opus-5-5',
  swiggyMcpUrl: env('SWIGGY_MCP_URL') ?? 'https://mcp.swiggy.com/food',
  swiggyMcpToken: env('SWIGGY_MCP_ACCESS_TOKEN'),
};
