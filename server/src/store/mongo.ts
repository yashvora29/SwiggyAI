import mongoose, { Schema } from 'mongoose';
import { TABLES, type Driver, type TableName } from './index.ts';

/**
 * MongoDB driver. Documents keep the shape of the shared TypeScript types; request bodies are
 * validated with Zod at the API boundary, so the Mongoose schemas only pin the identity field.
 */
export async function mongoDriver(uri: string): Promise<Driver> {
  const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 8000 }).asPromise();
  const schema = new Schema({ _id: { type: String, required: true } }, { strict: false, minimize: false, versionKey: false, id: false });
  const models = Object.fromEntries(TABLES.map((t) => [t, conn.model(t, schema, t)])) as Record<TableName, mongoose.Model<{ _id: string }>>;
  const out = (doc: Record<string, unknown> | null) => {
    if (!doc) return null;
    const { _id, ...rest } = doc;
    return { ...rest, id: _id };
  };
  return {
    kind: 'mongodb',
    all: async (t) => (await models[t].find().lean()).map((d) => out(d as never)) as never,
    get: async (t, id) => out((await models[t].findById(id).lean()) as never) as never,
    put: async (t, { id, ...rest }) => { await models[t].replaceOne({ _id: id }, rest as never, { upsert: true }); },
    remove: async (t, id) => { await models[t].deleteOne({ _id: id }); },
  };
}
