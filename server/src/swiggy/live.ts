import { z } from 'zod';
import type { IntegrationStatus, LiveRestaurant, LiveSearchPage } from '../../../shared/types.ts';
import type { SwiggyMcpClient } from './client.ts';

/** Fields from Swiggy's `search_restaurants` output. Only `name` and `cuisines` are guaranteed; the rest is dropped if malformed. */
const opt = <T extends z.ZodType>(t: T) => t.optional().catch(undefined);
const Results = z.object({
  restaurants: z.array(z.object({
    id: z.string().optional(), name: z.string(), cuisines: z.array(z.string()),
    avgRating: opt(z.number()), totalRatings: opt(z.string()), deliveryTimeMinutes: opt(z.number()), deliveryTimeRange: opt(z.string()),
    availabilityStatus: opt(z.string()), costForTwo: opt(z.string()), areaName: opt(z.string()), distanceKm: opt(z.number()),
    imageUrl: opt(z.string()), offer: opt(z.string()), freeDelivery: opt(z.string()),
  })),
  totalRestaurants: opt(z.number()),
  hasMore: opt(z.boolean()),
  nextOffset: opt(z.union([z.number(), z.string()])),
});
/**
 * The docs describe a `{ success, data: {...} }` envelope, but on 21 Dec 2026 the live server returned the
 * payload itself in `structuredContent` (`{ restaurants, dishes, totalRestaurants, ... }`). Accept both.
 */
export const unwrap = (raw: Record<string, unknown>) => (raw.data && typeof raw.data === 'object' ? raw.data as Record<string, unknown> : raw);

/**
 * Live restaurant discovery. Kept apart from the demo catalogue: results are display-only, because the
 * published schema has no allergen field and so a live dish can never pass our dietary filter.
 */
export async function searchLiveRestaurants(client: SwiggyMcpClient, query: string, at: { latitude: number; longitude: number }, offset = 0): Promise<LiveSearchPage> {
  const raw = await client.call('search_restaurants', { query, ...at, ...(offset ? { offset } : {}) });
  const r = Results.parse(unwrap(raw));
  const next = r.nextOffset === undefined ? NaN : Number(r.nextOffset);
  return {
    restaurants: r.restaurants.map(toLive),
    total: r.totalRestaurants ?? null,
    nextOffset: r.hasMore !== false && Number.isInteger(next) && next > offset ? next : null,
  };
}

const AD = /\s*\(Ad\)\s*$/i;
function toLive(r: z.infer<typeof Results>['restaurants'][number]): LiveRestaurant {
  return {
    id: r.id ?? null, name: r.name.replace(AD, ''), cuisines: r.cuisines, rating: r.avgRating ?? null, etaMinutes: r.deliveryTimeMinutes ?? null,
    status: r.availabilityStatus ?? null, ratingCount: r.totalRatings ?? null, etaRange: r.deliveryTimeRange ?? null, costForTwo: r.costForTwo ?? null,
    area: r.areaName ?? null, distanceKm: r.distanceKm ?? null, imageUrl: swiggyImage(r.imageUrl), offer: r.offer || null,
    freeDelivery: !!r.freeDelivery, sponsored: AD.test(r.name),
  };
}

/** Keeps images on Swiggy's media host so the browser never loads an arbitrary URL from a tool result. */
function swiggyImage(url: string | undefined): string | null {
  if (!url) return null;
  try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'media-assets.swiggy.com' ? u.toString() : null; } catch { return null; }
}

export async function mcpStatus(client: SwiggyMcpClient | null): Promise<IntegrationStatus['swiggyMcp']> {
  if (!client) return { configured: false, connected: false, tools: [], message: 'Not configured. The app is using simulated restaurants and menus.' };
  try {
    const tools = await client.connect();
    return { configured: true, connected: true, tools, message: 'Connected. Live restaurant search is available in Explore.' };
  } catch {
    await client.reset();
    return { configured: true, connected: false, tools: [], message: 'Configured, but the server did not accept the connection. Run `npm run swiggy:login` to sign in again.' };
  }
}
