import fs from 'node:fs/promises';
import path from 'node:path';
import { TABLES, type Driver, type TableName } from './index.ts';

type Data = Record<TableName, Record<string, { id: string }>>;
const empty = (): Data => Object.fromEntries(TABLES.map((t) => [t, {}])) as Data;

/** JSON-file driver. Pass null to keep everything in memory (used by tests). */
export async function fileDriver(file: string | null): Promise<Driver> {
  let data = empty();
  if (file) {
    try {
      data = { ...data, ...JSON.parse(await fs.readFile(file, 'utf8')) };
    } catch (e) {
      // A missing file is a first run. Anything else (e.g. corrupt JSON) must not be silently overwritten.
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error(`Could not read ${file}. Delete it to start fresh.`, { cause: e });
    }
  }
  const save = async () => {
    if (!file) return;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(data));
    await fs.rename(`${file}.tmp`, file);
  };
  const copy = <T>(v: T): T => structuredClone(v);
  return {
    kind: file ? 'file' : 'memory',
    all: async (t) => copy(Object.values(data[t])) as never,
    get: async (t, id) => copy(data[t][id] ?? null) as never,
    put: async (t, doc) => { (data[t] as Record<string, { id: string }>)[doc.id] = copy(doc); await save(); },
    remove: async (t, id) => { delete data[t][id]; await save(); },
  };
}
