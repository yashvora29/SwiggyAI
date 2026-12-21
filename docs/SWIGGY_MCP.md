# Swiggy MCP integration

## Status

Not connected to a live account. On 20 December 2026 an unauthenticated request to `https://mcp.swiggy.com/food` returned `401 Authentication required`. The app therefore runs on sample data, and the live path has been tested only against a stand-in MCP server.

The client follows Swiggy's published [builder docs](https://mcp.swiggy.com/builders/docs/) and [tool reference](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants/), read on the same date.

## What is built

| File | Role |
| --- | --- |
| `server/src/swiggy/client.ts` | Connects, lists the server's tools, and calls only tools that are both on our allow-list and offered by the server |
| `server/src/swiggy/live.ts` | Runs `search_restaurants`, checks the response shape, and reports connection status |
| `GET /api/live/restaurants` | Live search. Returns an error, never sample data, if Swiggy fails |
| Explore > Live on Swiggy | Shown only while connected, labelled as live and kept apart from demo menus |

## Connect it

1. Get an OAuth 2.1 access token through Swiggy's flow (PKCE, phone and OTP). Localhost redirects work for development. Production needs approval from Swiggy.
2. Put it in `.env` as `SWIGGY_MCP_ACCESS_TOKEN`.
3. Restart and check **My Profile > What is live and what is simulated**.

The prototype does not run the sign-in flow or refresh tokens. A real release needs both, with one token per student.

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
