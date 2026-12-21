import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { anthropicProvider } from './ai/llm.ts';
import { createApp } from './app.ts';
import { config } from './config.ts';
import { fileDriver } from './store/file.ts';
import { Store } from './store/index.ts';
import { mongoDriver } from './store/mongo.ts';
import { SwiggyMcpClient } from './swiggy/client.ts';

const here = import.meta.dirname;
const driver = config.mongoUri ? await mongoDriver(config.mongoUri) : await fileDriver(path.join(here, '../.data/db.json'));
const store = new Store(driver);
await store.seedIfEmpty();

const app = createApp({
  store,
  llm: config.anthropicKey ? anthropicProvider() : null,
  mcp: config.swiggyMcpToken ? SwiggyMcpClient.http(config.swiggyMcpUrl, config.swiggyMcpToken) : null,
});

// After `npm run build`, this one server also serves the web app.
const dist = path.join(here, '../../client/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*path}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(config.port, config.host, (err?: Error) => {
  if (err) throw err;
  console.log(`CampusBite API on http://localhost:${config.port}  storage=${driver.kind}  llm=${config.anthropicKey ? config.anthropicModel : 'off'}  swiggy-mcp=${config.swiggyMcpToken ? 'on' : 'mock'}`);
});
