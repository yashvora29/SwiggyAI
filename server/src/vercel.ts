/**
 * Entry point for Vercel. `npm run build:api` bundles this file into api/index.mjs, which Vercel runs as a
 * function for every /api request. The web app itself is served by Vercel from client/dist.
 *
 * Storage: set MONGODB_URI so data lasts. Without it, data lives in the function's temporary folder,
 * which Vercel clears whenever it starts a fresh instance, so the demo can reset at any time.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { llmFromConfig } from './ai/llm.ts';
import { createApp } from './app.ts';
import { config } from './config.ts';
import { fileDriver } from './store/file.ts';
import { Store } from './store/index.ts';
import { mongoDriver } from './store/mongo.ts';
import { SwiggyMcpClient } from './swiggy/client.ts';

const driver = config.mongoUri ? await mongoDriver(config.mongoUri) : await fileDriver(path.join(os.tmpdir(), 'campusbite', 'db.json'));
const store = new Store(driver);
await store.seedIfEmpty();

const llm = llmFromConfig();
const app = createApp({
  store,
  llm,
  mcp: SwiggyMcpClient.fromConfig(config),
});

/**
 * vercel.json rewrites /api/<path> to this one function as /api?__path=<path>, and the function receives the
 * rewritten URL. Put the original path back so Express routes it. A request that already carries the original
 * URL has no __path and is left alone.
 */
export function restoreApiPath(url: string): string {
  const u = new URL(url, 'http://local');
  const p = u.searchParams.get('__path');
  if (p === null) return url;
  u.searchParams.delete('__path');
  return `/api/${p.replace(/^\/+/, '')}${u.search}`;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  req.url = restoreApiPath(req.url ?? '/');
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
