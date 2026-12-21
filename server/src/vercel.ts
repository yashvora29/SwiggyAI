/**
 * Entry point for Vercel. `npm run build:api` bundles this file into api/index.mjs, which Vercel runs as a
 * function for every /api request. The web app itself is served by Vercel from client/dist.
 *
 * Storage: set MONGODB_URI so data lasts. Without it, data lives in the function's temporary folder,
 * which Vercel clears whenever it starts a fresh instance, so the demo can reset at any time.
 */
import os from 'node:os';
import path from 'node:path';
import { anthropicProvider } from './ai/llm.ts';
import { createApp } from './app.ts';
import { config } from './config.ts';
import { fileDriver } from './store/file.ts';
import { Store } from './store/index.ts';
import { mongoDriver } from './store/mongo.ts';
import { SwiggyMcpClient } from './swiggy/client.ts';

const driver = config.mongoUri ? await mongoDriver(config.mongoUri) : await fileDriver(path.join(os.tmpdir(), 'campusbite', 'db.json'));
const store = new Store(driver);
await store.seedIfEmpty();

export default createApp({
  store,
  llm: config.anthropicKey ? anthropicProvider() : null,
  mcp: config.swiggyMcpToken ? SwiggyMcpClient.http(config.swiggyMcpUrl, config.swiggyMcpToken) : null,
});
