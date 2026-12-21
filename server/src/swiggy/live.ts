import { z } from 'zod';
import type { IntegrationStatus, LiveRestaurant } from '../../../shared/types.ts';
import type { SwiggyMcpClient } from './client.ts';

/** Fields from Swiggy's published `search_restaurants` output. Only `name` and `cuisines` are guaranteed. */
const Results = z.object({
  restaurants: z.array(z.object({
    id: z.string().optional(), name: z.string(), cuisines: z.array(z.string()),
    avgRating: z.number().optional(), deliveryTimeMinutes: z.number().optional(), availabilityStatus: z.string().optional(),
  })),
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
export async function searchLiveRestaurants(client: SwiggyMcpClient, query: string, at: { latitude: number; longitude: number }): Promise<LiveRestaurant[]> {
  const raw = await client.call('search_restaurants', { query, ...at });
  return Results.parse(unwrap(raw)).restaurants.map((r) => ({
    id: r.id ?? null, name: r.name, cuisines: r.cuisines, rating: r.avgRating ?? null, etaMinutes: r.deliveryTimeMinutes ?? null, status: r.availabilityStatus ?? null,
  }));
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
