# Swiggy CampusBite AI

**Eat what you love. Spend what you can.**

A working prototype for Swiggy Food for Thought 2.0. Every dish is vegetarian. Students say what they have and what they feel like, and get meals that fit their budget and dietary needs, priced with delivery and charges included.

Restaurants, menus, prices, ingredients, offers and events are simulated. No order is sent anywhere and no payment is taken.

## Run it

You need Node.js 22.12 or newer. No database or API key is required.

```bash
npm install
npm run dev
```

Open http://localhost:5173. The API runs on port 4000.

| Command | What it does |
| --- | --- |
| `npm run dev` | API and web app with reload |
| `npm test` | Server tests (AI engine, pricing, budget, API) |
| `npm run typecheck` | TypeScript checks for both sides |
| `npm run build` then `npm start` | Production build, served with the API on http://localhost:4000 |

To start again with fresh sample data, delete `server/.data` or use **My Profile > Reset demo profile**.

## Optional settings

Copy `.env.example` to `.env`. Every value can stay empty.

| Variable | Effect when set |
| --- | --- |
| `MONGODB_URI` | Stores data in MongoDB instead of `server/.data/db.json` |
| `GEMINI_API_KEY` | The assistant uses Google Gemini (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`) to read messages and word replies. Usage is billed to that key. Check it with `npm run llm:check` |
| `ANTHROPIC_API_KEY` | Fallback: Claude is used instead only when no Gemini key is set (or `LLM_PROVIDER=anthropic`) |
| `SWIGGY_MCP_ACCESS_TOKEN` | Fixed Swiggy MCP token. Locally, prefer `npm run swiggy:login`, which saves refreshable tokens |
| `HOST` | Network address to listen on. Local only by default, because there is no sign-in |

Keys are read only by the server.

## A five-minute demo

1. **Home:** set "I have ₹120 and want something spicy" and choose **Find My Food**.
2. **AI Food Assistant:** open **Match** on a card to see its score. Then try "Show me something cheaper", or "I'm allergic to dairy".
3. **Cart:** switch packaging, apply `HOSTEL15`, raise the quantity until the budget warning appears, then place the order.
4. **My Budget:** the order is already counted.
5. **Group Orders:** open code `ROOM21`, join, and pick food. Switch to Arjun from the account menu to submit it.
6. **Food Transparency:** compare Pav Bhaji, which discloses no allergens, with any other dish.

The three demo students differ on purpose: Riya has a peanut allergy, Arjun has no restrictions, and Dev is Jain with no order history.

## Deploy to Vercel

`vercel.json` already sets everything, so leave Vercel's build fields empty.

- **Website:** built into `client/dist`.
- **API:** runs as the function `api/index.mjs`, bundled from `server/src/vercel.ts` by `npm run build:api`. Run `npm run build` and commit `api/index.mjs` whenever server code changes.
- **Storage:** set `MONGODB_URI` (a free MongoDB Atlas database works) so data lasts. Without it, data lives in the function's temporary folder and can reset at any time. The MongoDB connection has not been tested.

## How it is organised

```
client/src      React app: pages, components, hooks, lib
server/src
  ai/           Message reading, scoring, recommendations, optional LLM
  services/     Cart, checkout, rewards, groups, catalogue
  store/        File and MongoDB drivers
  swiggy/       Swiggy MCP client
  data/         All sample data
server/test     Tests
shared/         Types, pricing, budget and dietary rules used by both sides
docs/           Details on the AI engine, sample data and Swiggy MCP
```

- [How the AI engine works](docs/AI_ENGINE.md)
- [Swiggy MCP integration](docs/SWIGGY_MCP.md)
- [Sample data](docs/SAMPLE_DATA.md)
- [Photo credits](docs/PHOTO_CREDITS.md)

## Known limits

- Live Swiggy MCP restaurant search has been run against the real service (21 Dec 2026). The MongoDB driver and live Gemini and Claude calls have not; the Gemini provider is tested against a stand-in for its API.
- There is no sign-in. The browser names a demo student in a header, so do not expose this server publicly as it is.
- Writes are queued inside one server process. Running several copies against one MongoDB would need transactions.
- Ingredient, allergen and nutrition values are samples. They must come from verified restaurant partners before anyone relies on them.
- Campus representatives are not verified.
