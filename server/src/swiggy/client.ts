import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { SwiggyTokenFile } from './auth.ts';

/**
 * Read-only Swiggy MCP tools this prototype may call. Names come from Swiggy's published reference
 * (https://mcp.swiggy.com/builders/docs/reference/). Cart, payment and order tools are left out on
 * purpose: `place_food_order` creates a real order and is not idempotent.
 */
export const ALLOWED_TOOLS = ['get_addresses', 'search_restaurants', 'search_menu', 'get_restaurant_menu'] as const;
export type AllowedTool = (typeof ALLOWED_TOOLS)[number];

export class SwiggyMcpClient {
  private client: Client | null = null;
  private available = new Set<string>();
  private makeTransport: () => Transport;
  constructor(makeTransport: () => Transport) { this.makeTransport = makeTransport; }

  /** A fixed access token, e.g. from an env var. It is not refreshed, so it stops working when it expires. */
  static http(url: string, token: string) {
    return new SwiggyMcpClient(() => new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }) as Transport);
  }

  /** Tokens from `npm run swiggy:login`, refreshed automatically and written back to the token file. */
  static oauth(url: string, tokens: SwiggyTokenFile) {
    return new SwiggyMcpClient(() => new StreamableHTTPClientTransport(new URL(url), { fetch: tokens.fetch }) as Transport);
  }

  /** Picks the connection from config: an explicit token wins, then the OAuth token file, else none (mock data). */
  static fromConfig(c: { swiggyMcpUrl: string; swiggyMcpToken: string | null; swiggyTokenFile: string }): SwiggyMcpClient | null {
    if (c.swiggyMcpToken) return SwiggyMcpClient.http(c.swiggyMcpUrl, c.swiggyMcpToken);
    const file = new SwiggyTokenFile(c.swiggyTokenFile);
    return file.exists() ? SwiggyMcpClient.oauth(c.swiggyMcpUrl, file) : null;
  }

  /** Drops the connection so the next call reconnects (used after an auth failure). */
  async reset() { const c = this.client; this.client = null; await c?.close().catch(() => {}); }

  /** Connect once and read the server's own tool list. Returns the allowed tools it really offers. */
  async connect(): Promise<string[]> {
    if (!this.client) {
      const client = new Client({ name: 'campusbite-prototype', version: '1.0.0' });
      try { await client.connect(this.makeTransport()); } catch (e) { await client.close().catch(() => {}); throw e; }
      const { tools } = await client.listTools();
      this.available = new Set(tools.map((t) => t.name));
      this.client = client;
    }
    return ALLOWED_TOOLS.filter((t) => this.available.has(t));
  }

  /** Returns `structuredContent` exactly as the server sent it, or throws. Never substitutes mock data. */
  async call(tool: AllowedTool, args: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!(await this.connect()).includes(tool)) throw new Error(`The Swiggy MCP server does not offer "${tool}".`);
    const res = await this.client!.callTool({ name: tool, arguments: args });
    const body = res.structuredContent as { success?: boolean; error?: { message?: string } } | undefined;
    if (res.isError || body?.success === false) throw new Error(body?.error?.message ?? `Swiggy MCP tool "${tool}" failed.`);
    if (!body) throw new Error(`Swiggy MCP tool "${tool}" returned no structured content.`);
    return body as Record<string, unknown>;
  }
}
