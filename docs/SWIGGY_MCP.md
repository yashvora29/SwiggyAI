# Swiggy MCP integration

## Status

Connected and verified live on 21 December 2026, signed in through `npm run swiggy:login`:

- The server offers all four allowed tools: `get_addresses`, `search_restaurants`, `search_menu`, `get_restaurant_menu`.
- `search_restaurants` for "biryani" at 12.9352, 77.6245 (Koramangala) returned 10 of 223 real restaurants, with `hasMore` and `nextOffset`.
- `GET /api/live/restaurants` returned live results through the running server.

**Differs from the docs:** the live `structuredContent` is the payload itself (`{ restaurants, dishes, total, totalRestaurants, totalDishes, query, hasMore, nextOffset }`), not the documented `{ success, data }` envelope. `live.ts` accepts both. Restaurants also carry undocumented `freeDelivery` and `oneLogo` fields, and names of sponsored listings end in "(Ad)".

Only restaurant search is live. Every menu, price, cart, order, offer, event and reward in the app is still sample data.

The client follows Swiggy's published [builder docs](https://mcp.swiggy.com/builders/docs/) and [tool reference](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants/), read on the same date.

## What is built

| File | Role |
| --- | --- |
| `server/src/swiggy/auth.ts` | OAuth 2.1: discovery, dynamic client registration, PKCE, token exchange, rotating refresh on 401 |
| `scripts/swiggy-login.ts` | `npm run swiggy:login`: one-time phone + OTP sign-in through `http://localhost:8787/callback` |
| `scripts/swiggy-search.ts` | `npm run swiggy:search -- "biryani" 12.9352 77.6245`: live search from the terminal, prints the raw response |
| `server/src/swiggy/client.ts` | Connects, lists the server's tools, and calls only tools that are both on our allow-list and offered by the server |
| `server/src/swiggy/live.ts` | Runs `search_restaurants`, checks the response shape, and reports connection status |
| `GET /api/live/restaurants` | Live search. Returns an error, never sample data, if Swiggy fails |
| Explore > Live on Swiggy | Shown only while connected, labelled as live and kept apart from demo menus |

## Connect it

1. Run `npm run swiggy:login` and sign in with your Swiggy phone number and OTP in the browser tab it opens.
   Tokens are saved to `server/.data/swiggy-oauth.json` (gitignored) and refreshed automatically; refresh tokens rotate and each new one is written back.
2. Check it: `npm run swiggy:search -- "biryani" 12.9352 77.6245`, or `-- "dosa" --address` for your default saved address.
3. Restart the server (it logs `swiggy-mcp=oauth`) and check **My Profile > What is live and what is simulated**.

`SWIGGY_MCP_ACCESS_TOKEN` in `.env` still works and takes precedence, but it is not refreshed. On Vercel there is no token file, so only that variable applies there.

Limits: this is one Swiggy account for the whole server, which is fine for a local demo. A real release needs per-student sign-in with tokens stored per user, and a production redirect URI allowlisted by Swiggy (localhost is allowed only for development).

## Where the rest belongs

| Feature | Swiggy tool | Place in this code |
| --- | --- | --- |
| Delivery address | `get_addresses` | New address step before recommendations |
| Menus | `get_restaurant_menu`, `search_menu` | `services/catalog.ts` |
| Cart | `update_food_cart`, `get_food_cart` | `services/cart.ts` |
| Coupons | `fetch_food_coupons`, `apply_food_coupon` | `services/rewards.ts` |
| Order | `place_food_order` | `checkout()` in `services/cart.ts` |
| Tracking | `track_food_order` | Order page |

Points to respect when adding them:

- **Orders are real.** Ordering tools are left off the allow-list on purpose. Show the bill and get a clear yes first.
- **`place_food_order` is not idempotent.** After a 5xx, call `get_food_orders` before trying again.
- **One restaurant per cart.** The demo cart already works this way.
- **The documented order flow is cash on delivery with a ₹1,000 cart cap.** Large group orders would not fit.
- **Use Swiggy's bill.** `get_food_cart` replaces `priceOrder()` for live orders.
- **The search results we read list no allergens.** Live dishes cannot pass the dietary filter until a verified source exists, so they should not be recommended to a student with an allergy.
- **No published tool covers** campus events, group splitting, packaging choice or student rewards. Those stay simulated.
