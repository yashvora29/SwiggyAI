# AI engine

The code is in `server/src/ai`. Rules decide what is safe and affordable. An LLM, if configured, only helps with language.

```
message -> intent.ts -> recommend.ts -> assistant.ts -> reply + cards
             ^ llm.ts (optional)           ^ llm.ts (optional)
```

## 1. Read the message

`intent.ts` extracts budget, number of people, cravings, dish words, exclusions, diet, allergies, and follow-ups such as "cheaper" or "different". It handles negation ("not too spicy", "no paneer") and some Hinglish ("teekha", "meetha").

The conversation carries an intent from turn to turn. A new craving replaces the old one. Allergies only accumulate.

## 2. Remove what is not allowed

`shared/diet.ts` is a filter, not a score. It runs first, once for the saved profile and once for anything said in chat, and a dish must pass both. Chat can therefore tighten a profile but never loosen it. A dish that may contain an allergen, or whose restaurant has not disclosed allergens, is treated as unsafe.

## 3. Apply the budget

The limit is the lowest of:

- the amount in the message
- the per-order limit
- what is left of the daily, weekly and monthly budgets

It is compared with the full cost from `shared/pricing.ts`: food, delivery, platform fee, packaging and GST. The cart uses the same function, so a recommendation and its bill agree.

## 4. Score what is left

| Part | Weight | Based on |
| --- | --- | --- |
| Budget fit | 30 | Full marks up to 80% of the limit, falling to half at 100%, so using the whole budget is never rewarded |
| Your preferences | 25 | Favourite cuisines and dishes, past restaurants, usual spend. Protein when asked for |
| Craving match | 20 | Share of requested cravings the dish meets |
| Rating | 10 | Restaurant rating |
| Delivery time | 10 | Estimated minutes |
| Variety | 5 | Lower if ordered in the last week |

Up to four dishes are shown. Dishes that match the request come first, normally with at most two from one restaurant. That rule is relaxed when it would hide a real match. If fewer than three match, the closest alternatives fill in and the reply says so.

Each card has a sentence built from checked facts, and its score can be opened.

Turning off order history in My Profile removes past orders from the score.

## The LLM's part

With `GEMINI_API_KEY` set, Google Gemini (`gemini-3.5-flash-lite` unless `GEMINI_MODEL` says otherwise) does two things. Without it, `ANTHROPIC_API_KEY` selects Claude instead; `LLM_PROVIDER` forces one:

1. **Reads the message** into a fixed schema. Rules win on money. Allergies found by either reader are kept.
2. **Words the reply** from a draft. If the wording contains a number the app did not calculate, the draft is used instead.

It receives the message, the draft, and the names and prices shown. It does not receive the student's name, saved allergies or order history as profile data, although the draft or message can mention a need the student just raised. If a call fails, the rules answer alone.

Gemini is called through its REST API (`generateContent`) with the key in the `x-goog-api-key` header, JSON-schema output built from `LlmSignalsSchema`, and `thinkingLevel: LOW` for speed. Its JSON is validated with the same schema before use, so a malformed answer falls back to the rules.

To use another provider, implement `LlmProvider` in `llm.ts` and add it to `llmFromConfig()`.
