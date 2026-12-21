/**
 * Live restaurant search against the real Swiggy MCP server. Prints the tools the server offers, the
 * raw `structuredContent` of `search_restaurants`, and what the app's validator keeps from it. Never uses demo data.
 *
 *   npm run swiggy:search -- "biryani" 12.9352 77.6245   # query, latitude, longitude
 *   npm run swiggy:search -- "dosa" --address            # use the account's default saved address
 */
import { config } from '../server/src/config.ts';
import { SwiggyMcpClient } from '../server/src/swiggy/client.ts';
import { searchLiveRestaurants, unwrap } from '../server/src/swiggy/live.ts';

const [query = 'biryani', lat, lng] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const useAddress = process.argv.includes('--address');
const client = SwiggyMcpClient.fromConfig(config);
if (!client) { console.error('Swiggy MCP is not configured. Run `npm run swiggy:login` (or set SWIGGY_MCP_ACCESS_TOKEN).'); process.exit(2); }

try {
  console.log(`Server: ${config.swiggyMcpUrl}\nAllowed tools offered by the server: ${(await client.connect()).join(', ')}`);
  let at: Record<string, unknown>;
  if (useAddress) {
    const a = unwrap(await client.call('get_addresses', {})) as { addresses?: { id: string; addressTag?: string }[]; resolution?: { defaultAddressId?: string } };
    const id = a.resolution?.defaultAddressId ?? a.addresses?.[0]?.id;
    if (!id) throw new Error('This Swiggy account has no saved address. Pass latitude and longitude instead.');
    console.log(`Using saved address ${id} (${a.addresses?.find((x) => x.id === id)?.addressTag ?? 'untagged'})`);
    at = { addressId: id };
  } else {
    at = { latitude: Number(lat ?? 12.9352), longitude: Number(lng ?? 77.6245) }; // default: Koramangala, Bengaluru
    console.log(`Location: ${at.latitude}, ${at.longitude}`);
  }
  const raw = await client.call('search_restaurants', { query, ...at });
  console.log(`\n--- RAW search_restaurants structuredContent (live from Swiggy) ---\n${JSON.stringify(raw, null, 2)}`);
  if ('latitude' in at) {
    const parsed = await searchLiveRestaurants(client, query, at as { latitude: number; longitude: number });
    console.log(`\n--- What GET /api/live/restaurants returns for this search (${parsed.restaurants.length} restaurants) ---\n${JSON.stringify(parsed, null, 2)}`);
  }
} finally {
  await client.reset();
}
