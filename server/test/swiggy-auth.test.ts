import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { SwiggyAuthError, SwiggyTokenFile } from '../src/swiggy/auth.ts';

let server: http.Server;
afterEach(() => new Promise<void>((done) => { server.close(() => done()); }));

/** Fake Swiggy: accepts only the current access token; /token rotates on a JSON refresh_token grant. */
async function fakeSwiggy(opts: { refreshOk: boolean }) {
  let current = 'new-access';
  const seen: string[] = [];
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.url === '/token') {
        seen.push(`${req.headers['content-type']} ${body}`);
        if (!opts.refreshOk) { res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'invalid_grant' })); return; }
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ access_token: current, refresh_token: 'rotated-refresh', expires_in: 432000 }));
        return;
      }
      const ok = req.headers.authorization === `Bearer ${current}`;
      res.writeHead(ok ? 200 : 401).end(ok ? 'ok' : '');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const file = new SwiggyTokenFile(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'swiggy-auth-')), 'tokens.json'));
  file.write({ resource: base, tokenEndpoint: `${base}/token`, clientId: 'cid', redirectUri: 'http://localhost:8787/callback', accessToken: 'stale', refreshToken: 'old-refresh', expiresAt: null });
  return { base, file, seen };
}

describe('Swiggy OAuth token file', () => {
  it('refreshes once on 401 with a JSON body, retries, and saves the rotated refresh token', async () => {
    const { base, file, seen } = await fakeSwiggy({ refreshOk: true });
    const res = await file.fetch(`${base}/food`, { method: 'POST', body: '{}' });
    expect(res.status).toBe(200);
    expect(seen).toEqual(['application/json {"grant_type":"refresh_token","refresh_token":"old-refresh","client_id":"cid"}']);
    expect(file.read()).toMatchObject({ accessToken: 'new-access', refreshToken: 'rotated-refresh' });
  });

  it('asks for a new sign-in when the refresh token is rejected', async () => {
    const { base, file } = await fakeSwiggy({ refreshOk: false });
    const err = await file.fetch(`${base}/food`).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SwiggyAuthError);
    expect((err as SwiggyAuthError).needsLogin).toBe(true);
  });
});

describe('search_restaurants response shape', () => {
  const at = { latitude: 12.9, longitude: 77.6 };
  const stub = (body: Record<string, unknown>, seen: Record<string, unknown>[] = []) =>
    ({ call: async (_t: string, args: Record<string, unknown>) => { seen.push(args); return body; } }) as unknown as Parameters<typeof import('../src/swiggy/live.ts').searchLiveRestaurants>[0];

  it('accepts the unwrapped payload the live server returned on 21 Dec 2026 as well as the documented envelope', async () => {
    const { searchLiveRestaurants } = await import('../src/swiggy/live.ts');
    const r = { id: '229', name: 'Meghana Foods', cuisines: ['Biryani'], avgRating: 4.5, deliveryTimeMinutes: 18, availabilityStatus: 'OPEN' };
    for (const body of [{ restaurants: [r], dishes: [], totalRestaurants: 223, query: 'biryani', hasMore: true, nextOffset: 10 }, { success: true, data: { restaurants: [r] } }]) {
      expect((await searchLiveRestaurants(stub(body), 'biryani', at)).restaurants).toMatchObject([{ id: '229', name: 'Meghana Foods', rating: 4.5, etaMinutes: 18, status: 'OPEN' }]);
    }
  });

  it('flags ads, keeps only Swiggy-hosted images, tolerates bad optional fields and pages with nextOffset', async () => {
    const { searchLiveRestaurants } = await import('../src/swiggy/live.ts');
    const seen: Record<string, unknown>[] = [];
    const page = await searchLiveRestaurants(stub({
      restaurants: [
        { id: '1', name: 'Biryon (Ad)', cuisines: ['Biryani'], costForTwo: '₹400 for two', areaName: 'Koramangala', distanceKm: 1.4, deliveryTimeRange: '10-15 MINS', freeDelivery: 'FREE DELIVERY', imageUrl: 'https://media-assets.swiggy.com/a.jpg' },
        { id: '2', name: 'Elsewhere', cuisines: [], imageUrl: 'https://evil.example/x.jpg', avgRating: '4.2', distanceKm: 'far' },
      ],
      totalRestaurants: 223, hasMore: true, nextOffset: '20',
    }, seen), 'biryani', at, 10);
    expect(seen[0]).toMatchObject({ query: 'biryani', offset: 10 });
    expect(page).toMatchObject({ total: 223, nextOffset: 20 });
    expect(page.restaurants[0]).toMatchObject({ name: 'Biryon', sponsored: true, freeDelivery: true, costForTwo: '₹400 for two', area: 'Koramangala', distanceKm: 1.4, etaRange: '10-15 MINS', imageUrl: 'https://media-assets.swiggy.com/a.jpg' });
    expect(page.restaurants[1]).toMatchObject({ name: 'Elsewhere', sponsored: false, imageUrl: null, rating: null, distanceKm: null, freeDelivery: false });
    expect((await searchLiveRestaurants(stub({ restaurants: [], hasMore: false, nextOffset: 30 }), 'x', at)).nextOffset).toBeNull();
  });
});
