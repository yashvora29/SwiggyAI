import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { z } from 'zod';
import { createApp } from '../src/app.ts';
import { fileDriver } from '../src/store/file.ts';
import { Store } from '../src/store/index.ts';
import { SwiggyMcpClient } from '../src/swiggy/client.ts';

const NOW = new Date('2026-12-20T09:00:00Z');
let server: Server;
let base = '';
let mcp: SwiggyMcpClient | null = null;

async function start() {
  const store = new Store(await fileDriver(null));
  await store.seedIfEmpty(NOW);
  const app = createApp({ store, llm: null, mcp, now: () => NOW });
  await new Promise<void>((done) => { server = app.listen(0, '127.0.0.1', () => done()); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
}
beforeEach(start);
afterEach(() => { mcp = null; return new Promise<void>((done) => { server.close(() => done()); }); });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(method: string, path: string, body?: unknown, as = 'riya'): Promise<{ status: number; body: any }> {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-student-id': as }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}

describe('cart and checkout', () => {
  it('runs a full order and charges the budget', async () => {
    let r = await call('POST', '/cart/items', { dishId: 'paneer-kathi-roll' });
    expect(r.body.cart.bill.total).toBe(116);
    r = await call('PATCH', '/cart', { packaging: 'eco', coupon: 'hostel15' });
    expect(r.body.cart).toMatchObject({ packaging: 'eco', coupon: { applied: true }, bill: { discount: 13, packagingFee: 6, gst: 4, total: 106 } });
    const done = await call('POST', '/checkout', { expectedTotal: 106 });
    expect(done.status).toBe(201);
    expect(done.body.order).toMatchObject({ paid: 106, simulated: true, coupon: 'HOSTEL15' });
    expect(done.body.me.budget.today.spent).toBe(106);
    expect(done.body.me.cart.itemCount).toBe(0);
    expect((await call('GET', '/me')).body.student.orders[0].id).toBe(done.body.order.id);
  });
  it('places one order when the button is double-clicked', async () => {
    await call('POST', '/cart/items', { dishId: 'idli-sambar' });
    const total = (await call('GET', '/me')).body.cart.bill.total;
    const both = await Promise.all([call('POST', '/checkout', { expectedTotal: total }), call('POST', '/checkout', { expectedTotal: total })]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 400]);
  });
  it('asks before going over budget', async () => {
    await call('POST', '/cart/items', { dishId: 'paneer-kathi-roll', qty: 2 });
    const { cart } = (await call('GET', '/me')).body;
    expect(cart.budget).toMatchObject({ within: false, overBy: cart.bill.total - 150 });
    expect((await call('POST', '/checkout', { expectedTotal: cart.bill.total })).body.error.code).toBe('over_budget');
    expect((await call('POST', '/checkout', { expectedTotal: cart.bill.total, confirmOverBudget: true })).status).toBe(201);
  });
  it('guards restaurants, allergies, coupons and quantities', async () => {
    await call('POST', '/cart/items', { dishId: 'veg-momos' });
    expect((await call('POST', '/cart/items', { dishId: 'masala-dosa' })).body.error.code).toBe('different_restaurant');
    expect((await call('POST', '/cart/items', { dishId: 'masala-dosa', replace: true })).body.cart.lines).toHaveLength(1);
    expect((await call('POST', '/cart/items', { dishId: 'kanda-poha', replace: true })).body.error.code).toBe('dietary_conflict');
    expect((await call('PATCH', '/cart', { coupon: 'NOPE' })).body.error.code).toBe('coupon_invalid');
    expect((await call('PATCH', '/cart', { coupon: 'FIRSTBITE' })).body.error.code).toBe('coupon_unavailable');
    expect((await call('PATCH', '/cart/items/masala-dosa', { qty: -1 })).status).toBe(400);
    expect((await call('PATCH', '/cart/items/masala-dosa', { qty: 0 })).body.cart.itemCount).toBe(0);
  });
  it('rejects eco packaging where the restaurant has none', async () => {
    await call('POST', '/cart/items', { dishId: 'veg-momos' });
    expect((await call('PATCH', '/cart', { packaging: 'eco' })).body.error.code).toBe('eco_unavailable');
  });
});

describe('budget, profile and rewards', () => {
  it('validates budgets', async () => {
    expect((await call('PUT', '/me/budget', { perOrder: 300, daily: 200, weekly: 900, monthly: 3000 })).body.error.details.perOrder).toContain('daily');
    expect((await call('PUT', '/me/budget', { perOrder: 100, daily: 200, weekly: 900, monthly: 3000 })).body.budget.safeToSpend).toBe(100);
  });
  it('applies profile edits to what is compatible', async () => {
    const needs = { diet: 'vegan', noOnionGarlic: false, glutenFree: true, allergies: [] };
    expect((await call('PATCH', '/me', { needs })).body.student.needs).toEqual(needs);
    const dosa = (await call('GET', '/dishes')).body.find((d: { id: string }) => d.id === 'veg-momos');
    expect(dosa.conflicts).toEqual(['Contains gluten']);
    expect((await call('PATCH', '/me', { name: '' })).status).toBe(400);
  });
  it('unlocks a coupon once and pays the first-order bonus', async () => {
    const before = (await call('GET', '/me')).body.rewards.balance;
    expect((await call('POST', '/me/redeem', { code: 'POINTS25' })).body.rewards.balance).toBe(before - 150);
    expect((await call('POST', '/me/redeem', { code: 'POINTS25' })).status).toBe(409);
    expect((await call('POST', '/me/redeem', { code: 'POINTS25' }, 'dev')).body.error.code).toBe('not_enough_points');
    await call('POST', '/cart/items', { dishId: 'moong-khichdi' }, 'dev');
    await call('PATCH', '/cart', { coupon: 'FIRSTBITE' }, 'dev');
    const total = (await call('GET', '/me', undefined, 'dev')).body.cart.bill.total;
    const r = await call('POST', '/checkout', { expectedTotal: total }, 'dev');
    expect(r.body.order.pointsEarned).toBe(50 + Math.floor(total / 10));
  });
});

describe('events', () => {
  const event = {
    organiserRole: 'student', college: 'Demo', name: 'Quiz Night', category: 'Club meeting', date: '2026-12-28', attendees: 40, budgetPerPerson: 80,
    cuisines: ['Cafe'], requirements: '', contact: { name: 'Asha', email: 'asha@example.com', phone: '9876543210' },
  };
  it('registers, protects contact details and cancels', async () => {
    const made = await call('POST', '/events', event);
    expect(made.status).toBe(201);
    const seen = async (as: string) => (await call('GET', '/events', undefined, as)).body.events.find((e: { id: string }) => e.id === made.body.id);
    expect((await seen('riya')).contact.phone).toBe('9876543210');
    expect((await seen('arjun')).contact).toBeNull();
    expect((await call('DELETE', `/events/${made.body.id}`, undefined, 'arjun')).status).toBe(403);
    expect((await call('DELETE', `/events/${made.body.id}`)).status).toBe(204);
  });
  it.each([[{ date: '2026-12-01' }], [{ attendees: 0 }], [{ cuisines: [] }], [{ contact: { ...event.contact, phone: '123' } }], [{ name: '  ' }]])('rejects %j', async (bad) => {
    expect((await call('POST', '/events', { ...event, ...bad })).status).toBe(400);
  });
});

describe('group orders', () => {
  it('runs from join to submit, with exact shares and one history entry each', async () => {
    let g = (await call('POST', '/groups/room21/join')).body;
    const mine = g.myParticipantId;
    expect((await call('POST', '/groups/ROOM21/join')).status).toBe(409);
    expect((await call('PUT', `/groups/ROOM21/participants/${mine}/selection`, { dishId: 'samosa', qty: 1 })).body.error.code).toBe('dietary_conflict');
    expect((await call('PUT', '/groups/ROOM21/participants/p1/selection', { dishId: 'samosa', qty: 1 })).status).toBe(403);
    expect((await call('POST', '/groups/ROOM21/submit', {}, 'arjun')).body.error.code).toBe('not_ready');
    await call('PUT', `/groups/ROOM21/participants/${mine}/selection`, { dishId: 'paneer-kathi-roll', qty: 1 });
    g = (await call('POST', '/groups/ROOM21/participants', { name: 'Zoya', needs: { diet: 'any', noOnionGarlic: false, glutenFree: false, allergies: ['soy'] } }, 'arjun')).body;
    expect((await call('PUT', '/groups/ROOM21/participants/p4/selection', { dishId: 'samosa', qty: 1 }, 'arjun')).body.error.code).toBe('dietary_conflict');
    await call('DELETE', '/groups/ROOM21/participants/p4', undefined, 'arjun');
    await call('POST', '/groups/ROOM21/participants', { name: 'Ishan', needs: { diet: 'any', noOnionGarlic: false, glutenFree: false, allergies: [] } }, 'arjun');
    g = (await call('PUT', '/groups/ROOM21/participants/p4/selection', { dishId: 'samosa', qty: 2 }, 'arjun')).body;
    expect(g.bill.discount).toBe(Math.round(g.bill.itemsTotal * 0.1));
    expect(g.participants.reduce((s: number, p: { share: number }) => s + p.share, 0)).toBe(g.bill.total);
    expect(JSON.stringify(g)).not.toContain('allergies');
    expect((await call('POST', '/groups/ROOM21/submit', {})).status).toBe(403);
    const done = await call('POST', '/groups/ROOM21/submit', {}, 'arjun');
    expect(done.status).toBe(201);
    const share = done.body.group.participants.find((p: { studentId: string }) => p.studentId === 'riya').share;
    expect((await call('GET', '/me')).body.budget.today.spent).toBe(share);
    expect((await call('POST', '/groups/ROOM21/submit', {}, 'arjun')).body.error.code).toBe('group_closed');
  });
});

describe('integrations', () => {
  it('reports the mock adapter and refuses to fake live data', async () => {
    expect((await call('GET', '/integrations')).body).toMatchObject({ llm: { configured: false }, swiggyMcp: { configured: false, connected: false } });
    expect((await call('GET', '/live/restaurants?query=dosa&latitude=12.9&longitude=77.6')).status).toBe(503);
  });

  it('inspects the MCP server, uses only allowed tools and validates results', async () => {
    const fake = new McpServer({ name: 'fake-swiggy', version: '1' });
    fake.registerTool('search_restaurants', { inputSchema: { query: z.string(), latitude: z.number(), longitude: z.number() } }, async ({ query }) => ({
      content: [], structuredContent: { success: true, data: { query, restaurants: [{ name: 'Test Kitchen', cuisines: ['Test'], avgRating: 4.1, availabilityStatus: 'OPEN' }] } },
    }));
    fake.registerTool('place_food_order', { inputSchema: {} }, async () => { throw new Error('must never be called'); });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await fake.connect(b);
    mcp = new SwiggyMcpClient(() => a);
    await new Promise<void>((done) => { server.close(() => done()); });
    await start();
    expect((await call('GET', '/integrations')).body.swiggyMcp).toMatchObject({ connected: true, tools: ['search_restaurants'] });
    expect((await call('GET', '/live/restaurants?query=dosa&latitude=12.9&longitude=77.6')).body).toMatchObject({ restaurants: [{ id: null, name: 'Test Kitchen', cuisines: ['Test'], rating: 4.1, etaMinutes: null, status: 'OPEN', sponsored: false }], nextOffset: null });
    await expect(mcp.call('search_menu', { query: 'x' })).rejects.toThrow('does not offer');
  });

  it('answers unknown routes and broken JSON with a clean error', async () => {
    expect((await call('GET', '/nope')).status).toBe(404);
    const r = await fetch(`${base}/assistant`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
    expect(r.status).toBe(400);
  });
});
