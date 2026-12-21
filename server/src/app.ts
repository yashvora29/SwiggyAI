import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import type { CampusEvent, GroupOrder, Student } from '../../shared/types.ts';
import { summariseBudget } from '../../shared/budget.ts';
import { addDays, istDay } from '../../shared/time.ts';
import { ask } from './ai/assistant.ts';
import { EMPTY_INTENT } from './ai/intent.ts';
import type { LlmProvider } from './ai/llm.ts';
import { recommend } from './ai/recommend.ts';
import { eventOffers } from './data/offers.ts';
import { seedStudents } from './data/students.ts';
import { ApiError, notFound } from './errors.ts';
import * as S from './schemas.ts';
import * as cart from './services/cart.ts';
import { dishes, getDish, getRestaurant, present, restaurants } from './services/catalog.ts';
import * as groups from './services/groups.ts';
import { buildMe } from './services/me.ts';
import { addPoints, BONUS, redeem } from './services/rewards.ts';
import type { Driver, Store } from './store/index.ts';
import type { SwiggyMcpClient } from './swiggy/client.ts';
import { mcpStatus, searchLiveRestaurants } from './swiggy/live.ts';

export interface AppDeps { store: Store; llm: LlmProvider | null; mcp: SwiggyMcpClient | null; now?: () => Date }

export function createApp({ store, llm, mcp, now = () => new Date() }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  const api = express.Router();
  app.use('/api', api);

  /** Prototype only: the demo student is chosen with a header. There is no sign-in. */
  const studentId = (req: Request) => req.get('x-student-id') ?? 'riya';
  const load = async (db: Pick<Driver, 'get'>, id: string): Promise<Student> => (await db.get('students', id)) ?? (() => { throw notFound('That student'); })();
  const me = async (s: Student) => buildMe(s, await store.all('events'), await store.all('groups'), now());

  /** Change the current student inside the write queue and return the fresh view of everything about them. */
  const change = <R>(req: Request, fn: (s: Student) => R) =>
    store.write(async (db) => {
      const s = await load(db, studentId(req));
      const result = fn(s);
      await db.put('students', s);
      return { me: await me(s), result };
    });

  /* ---- Student ---- */
  api.get('/students', async (_req, res) => {
    res.json((await store.all('students')).map((s) => ({ id: s.id, name: s.name, course: s.course, diet: s.needs.diet, allergies: s.needs.allergies })));
  });
  api.get('/me', async (req, res) => { res.json(await me(await load(store, studentId(req)))); });
  api.patch('/me', async (req, res) => {
    const patch = S.ProfilePatch.parse(req.body);
    patch.favouriteDishIds?.forEach(getDish);
    res.json((await change(req, (s) => { Object.assign(s, patch); })).me);
  });
  api.put('/me/budget', async (req, res) => {
    const budget = S.Budget.parse(req.body);
    res.json((await change(req, (s) => { s.budget = budget; })).me);
  });
  api.post('/me/notifications/read', async (req, res) => {
    const { ids } = z.object({ ids: z.array(z.string()).max(50) }).parse(req.body);
    res.json((await change(req, (s) => { s.readNotifications = [...new Set([...s.readNotifications, ...ids])]; })).me);
  });
  api.get('/me/export', async (req, res) => {
    const id = studentId(req);
    const events = (await store.all('events')).filter((e) => e.createdBy === id);
    res.json({ student: await load(store, id), events });
  });
  api.delete('/me/history', async (req, res) => {
    // Budgets are worked out from orders, so clearing history also resets what has been spent.
    res.json((await change(req, (s) => { s.orders = []; })).me);
  });
  api.post('/me/reset', async (req, res) => {
    const fresh = seedStudents(now()).find((s) => s.id === studentId(req));
    if (!fresh) throw notFound('That student');
    res.json((await change(req, (s) => { Object.assign(s, fresh); })).me);
  });
  api.post('/me/redeem', async (req, res) => {
    const { code } = z.object({ code: z.string() }).parse(req.body);
    res.json((await change(req, (s) => redeem(s, code, now()))).me);
  });

  /* ---- Catalogue ---- */
  api.get('/dishes', async (req, res) => {
    const s = await load(store, studentId(req));
    res.json(dishes.map((d) => present(d, s)));
  });
  api.get('/restaurants', (_req, res) => { res.json(restaurants); });

  /* ---- AI ---- */
  const askLimit = rateLimit(30, 60_000);
  api.post('/assistant', async (req, res) => {
    askLimit(studentId(req));
    const body = S.Ask.parse(req.body);
    const student = await load(store, studentId(req));
    const at = now();
    res.json(await ask({ dishes, restaurantOf: getRestaurant, llm }, { ...body, student, budget: summariseBudget(student.budget, student.orders, at), now: at }));
  });
  api.get('/recommendations', async (req, res) => {
    const student = await load(store, studentId(req));
    const at = now();
    const cap = summariseBudget(student.budget, student.orders, at).safeToSpend;
    res.json(recommend({ dishes, restaurantOf: getRestaurant, student, intent: EMPTY_INTENT, cap, now: at }).picks);
  });

  /* ---- Cart and checkout ---- */
  api.post('/cart/items', async (req, res) => {
    const { dishId, qty, ...opts } = S.AddItem.parse(req.body);
    res.json((await change(req, (s) => cart.addToCart(s, dishId, qty, opts))).me);
  });
  api.patch('/cart/items/:dishId', async (req, res) => {
    const { qty } = S.Qty.parse(req.body);
    res.json((await change(req, (s) => cart.setQty(s, req.params.dishId!, qty))).me);
  });
  api.patch('/cart', async (req, res) => {
    const o = S.CartOptions.parse(req.body);
    res.json((await change(req, (s) => cart.setCartOptions(s, o))).me);
  });
  api.delete('/cart', async (req, res) => {
    res.json((await change(req, (s) => { s.cart = { lines: [], coupon: null, packaging: 'standard' }; })).me);
  });
  api.post('/checkout', async (req, res) => {
    const input = S.Checkout.parse(req.body);
    const { me: view, result: order } = await change(req, (s) => cart.checkout(s, input, now()));
    res.status(201).json({ me: view, order });
  });

  /* ---- Campus events ---- */
  const eventFor = (e: CampusEvent, viewer: string) => ({ ...e, contact: e.createdBy === viewer ? e.contact : null, mine: e.createdBy === viewer });
  api.get('/events', async (req, res) => {
    const list = (await store.all('events')).sort((a, b) => a.date.localeCompare(b.date));
    res.json({ events: list.map((e) => eventFor(e, studentId(req))), offers: eventOffers, today: istDay(now()) });
  });
  api.post('/events', async (req, res) => {
    const input = S.EventInput.parse(req.body);
    const today = istDay(now());
    if (input.date < today) throw new ApiError(400, 'invalid', 'The event date has already passed.', { date: 'The event date has already passed.' });
    if (input.date > addDays(today, 365)) throw new ApiError(400, 'invalid', 'Choose a date within the next year.', { date: 'Choose a date within the next year.' });
    const id = studentId(req);
    const event = await store.write(async (db) => {
      const s = await load(db, id);
      const e: CampusEvent = { ...input, id: `ev-${crypto.randomUUID().slice(0, 8)}`, createdBy: id };
      await db.put('events', e);
      addPoints(s, 'event-first', 'Registered a campus event', BONUS.event, now());
      await db.put('students', s);
      return e;
    });
    res.status(201).json(eventFor(event, id));
  });
  api.delete('/events/:id', async (req, res) => {
    await store.write(async (db) => {
      const e = await db.get('events', req.params.id!);
      if (!e) throw notFound('That event');
      if (e.createdBy !== studentId(req)) throw new ApiError(403, 'not_yours', 'You can only cancel events you registered.');
      await db.remove('events', e.id);
    });
    res.status(204).end();
  });

  /* ---- Group orders ---- */
  const changeGroup = (req: Request, fn: (g: GroupOrder, s: Student) => void) =>
    store.write(async (db) => {
      const g = await db.get('groups', String(req.params.id).toUpperCase());
      if (!g) throw notFound('That group order');
      const s = await load(db, studentId(req));
      fn(g, s);
      await db.put('groups', g);
      return groups.groupView(g, s.id);
    });
  api.get('/groups', async (req, res) => {
    const id = studentId(req);
    const mine = (await store.all('groups')).filter((g) => g.participants.some((p) => p.studentId === id));
    res.json(mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((g) => groups.groupView(g, id)));
  });
  api.get('/groups/:id', async (req, res) => {
    const g = await store.get('groups', req.params.id!.toUpperCase());
    if (!g) throw notFound('That group order');
    res.json(groups.groupView(g, studentId(req)));
  });
  api.post('/groups', async (req, res) => {
    const input = S.GroupInput.parse(req.body);
    getRestaurant(input.restaurantId);
    const view = await store.write(async (db) => {
      const s = await load(db, studentId(req));
      if (input.eventId && !(await db.get('events', input.eventId))) throw notFound('That event');
      const g: GroupOrder = { ...input, id: crypto.randomBytes(3).toString('hex').toUpperCase(), hostId: s.id, status: 'open', createdAt: now().toISOString(), participants: [] };
      groups.addParticipant(g, { studentId: s.id, name: s.name, needs: s.needs }, s.id);
      await db.put('groups', g);
      return groups.groupView(g, s.id);
    });
    res.status(201).json(view);
  });
  api.post('/groups/:id/join', async (req, res) => {
    res.json(await changeGroup(req, (g, s) => groups.addParticipant(g, { studentId: s.id, name: s.name, needs: s.needs }, s.id)));
  });
  api.post('/groups/:id/participants', async (req, res) => {
    const f = S.Friend.parse(req.body);
    res.json(await changeGroup(req, (g, s) => groups.addParticipant(g, { studentId: null, ...f }, s.id)));
  });
  api.delete('/groups/:id/participants/:pid', async (req, res) => {
    res.json(await changeGroup(req, (g, s) => groups.removeParticipant(g, req.params.pid!, s.id)));
  });
  api.put('/groups/:id/participants/:pid/selection', async (req, res) => {
    const { dishId, qty } = S.Selection.parse(req.body);
    res.json(await changeGroup(req, (g, s) => groups.setSelection(g, req.params.pid!, dishId, qty, s.id)));
  });
  api.post('/groups/:id/submit', async (req, res) => {
    const { confirmOverBudget = false } = z.object({ confirmOverBudget: z.boolean().optional() }).parse(req.body ?? {});
    const id = studentId(req);
    const out = await store.write(async (db) => {
      const g = await db.get('groups', req.params.id!.toUpperCase());
      if (!g) throw notFound('That group order');
      const students = await db.all('students');
      const orders = groups.submitGroup(g, id, students, confirmOverBudget, now());
      const joined = new Set(g.participants.map((p) => p.studentId));
      for (const s of students) if (joined.has(s.id)) await db.put('students', s);
      await db.put('groups', g);
      return { group: groups.groupView(g, id), orders, host: students.find((s) => s.id === id)! };
    });
    res.status(201).json({ group: out.group, order: out.orders.find((o) => out.host.orders.some((x) => x.id === o.id)), me: await me(out.host) });
  });

  /* ---- Integrations ---- */
  api.get('/integrations', async (_req, res) => {
    res.json({ llm: { configured: !!llm, model: llm?.model ?? null }, swiggyMcp: await mcpStatus(mcp), storage: store.driver.kind === 'mongodb' ? 'mongodb' : 'file' });
  });
  api.get('/live/restaurants', async (req, res) => {
    if (!mcp) throw new ApiError(503, 'mcp_unavailable', 'Swiggy MCP is not configured on this server.');
    const q = z.object({ query: z.string().trim().min(1).max(60), latitude: z.coerce.number().min(-90).max(90), longitude: z.coerce.number().min(-180).max(180), offset: z.coerce.number().int().min(0).max(500).default(0) }).parse(req.query);
    try {
      res.json(await searchLiveRestaurants(mcp, q.query, q, q.offset));
    } catch (e) {
      console.error('Swiggy MCP search failed:', e);
      await mcp.reset(); // reconnect on the next request, e.g. after a token refresh or a dropped session
      throw new ApiError(502, 'mcp_failed', 'Swiggy did not return results. Demo data is not shown in its place.');
    }
  });
  api.get('/health', (_req, res) => { res.json({ ok: true }); });
  api.use((_req, _res, next) => next(notFound('That endpoint')));

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      const details = Object.fromEntries(err.issues.map((i) => [i.path.join('.'), i.message]));
      res.status(400).json({ error: { code: 'invalid', message: err.issues[0]!.message, details } });
    } else if (err instanceof ApiError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    } else if (typeof err === 'object' && err && 'type' in err && String(err.type).startsWith('entity.')) {
      res.status(400).json({ error: { code: 'invalid', message: 'The request could not be read.' } });
    } else {
      console.error(err);
      res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong on our side. Please try again.' } });
    }
  });
  return app;
}

/** Small in-memory limiter so a public demo cannot run up an LLM bill. */
function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const t = Date.now();
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
    if (recent.length >= max) throw new ApiError(429, 'slow_down', 'That is a lot of questions at once. Try again in a minute.');
    hits.set(key, [...recent, t]);
  };
}
