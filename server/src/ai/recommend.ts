import type { AssistantIntent, DietaryNeeds, Dish, Recommendation, Restaurant, Student } from '../../../shared/types.ts';
import { conflictsForAll } from '../../../shared/diet.ts';
import { moodLabel, rupees } from '../../../shared/labels.ts';
import { priceOrder } from '../../../shared/pricing.ts';
import { buildTaste, scoreDish } from './scoring.ts';
import { contentWords, searchWords } from './vocabulary.ts';

export interface RecommendInput {
  dishes: Dish[];
  restaurantOf: (id: string) => Restaurant;
  student: Student;
  intent: AssistantIntent;
  /** Hard ceiling on the all-in total. */
  cap: number;
  excludeIds?: Set<string>;
  limit?: number;
  now?: Date;
}

export interface RecommendResult {
  picks: Recommendation[];
  /** How many picks match everything asked for. The rest are the closest alternatives. */
  exactCount: number;
  /** Cheapest dish that is safe for this student, whatever the budget. */
  cheapestSafe: { name: string; total: number } | null;
  /** Dishes that match the request but were removed for dietary reasons. */
  blocked: { name: string; reason: string }[];
  /** Dishes that match the request and are safe but cost too much. */
  overBudget: { name: string; total: number }[];
  /** Dishes that match and fit, but were left out because the student has already seen them. */
  alreadySeen: { name: string; total: number }[];
}

export const needsFromIntent = (i: AssistantIntent): DietaryNeeds => ({ diet: i.diet, noOnionGarlic: i.noOnionGarlic, glutenFree: i.glutenFree, allergies: i.allergies });

const PROTEIN_FLOOR = 13;

export function recommend(input: RecommendInput): RecommendResult {
  const { dishes, restaurantOf, student, intent, cap, excludeIds = new Set<string>(), limit = 4, now = new Date() } = input;
  const taste = buildTaste(student);
  const chatNeeds = needsFromIntent(intent);

  const matchesAsk = (d: Dish) =>
    intent.moods.every((m) => d.moods.includes(m)) &&
    (!intent.keywords.length || intent.keywords.every((k) => searchWords(d).has(k))) &&
    (!intent.wantProtein || (d.nutrition?.protein ?? 0) >= PROTEIN_FLOOR);
  const refused = (d: Dish) => intent.avoidMoods.some((m) => d.moods.includes(m)) || intent.excludeWords.some((w) => contentWords(d).has(w));

  // 1. Mandatory eligibility: diet and allergies. Nothing below can bring a removed dish back.
  const blocked: RecommendResult['blocked'] = [];
  const safe = dishes.filter((d) => {
    const reasons = conflictsForAll(d, student.needs, chatNeeds);
    if (reasons.length && matchesAsk(d) && !refused(d)) blocked.push({ name: d.name, reason: reasons[0]! });
    return !reasons.length;
  });

  // 2. Budget, using the same pricing function as checkout.
  const priced = safe.filter((d) => !refused(d)).map((dish) => {
    const restaurant = restaurantOf(dish.restaurantId);
    return { dish, restaurant, bill: priceOrder(dish.price * intent.servings, restaurant) };
  });
  const cheapest = priced.reduce<(typeof priced)[number] | null>((a, b) => (!a || b.bill.total < a.bill.total ? b : a), null);
  const overBudget = priced.filter((p) => p.bill.total > cap && matchesAsk(p.dish)).map((p) => ({ name: p.dish.name, total: p.bill.total })).sort((a, b) => a.total - b.total);
  const inRange = priced.filter((p) => p.bill.total <= cap && p.bill.total >= (intent.minTotal ?? 0));
  const affordable = inRange.filter((p) => !excludeIds.has(p.dish.id));
  const alreadySeen = inRange.filter((p) => excludeIds.has(p.dish.id) && matchesAsk(p.dish)).map((p) => ({ name: p.dish.name, total: p.bill.total })).sort((a, b) => a.total - b.total);

  // 3. Score, then pick, preferring at most two dishes per restaurant.
  const ranked = affordable
    .map((p) => ({ ...p, exact: matchesAsk(p.dish), ...scoreDish(p.dish, p.restaurant, p.bill.total, cap, intent, taste, now) }))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || a.bill.total - b.bill.total);

  const picks: typeof ranked = [];
  const fromKitchen = (id: string) => picks.filter((p) => p.restaurant.id === id).length;
  const add = (pool: typeof ranked, upTo: number, perKitchen: number) => {
    for (const r of pool) if (picks.length < upTo && !picks.includes(r) && fromKitchen(r.restaurant.id) < perKitchen) picks.push(r);
  };
  const exact = ranked.filter((r) => r.exact);
  add(exact, limit, 2);
  add(exact, 3, limit); // a real match from the same kitchen beats an unrelated dish
  add(ranked, 3, 2); // closest alternatives, only to reach three
  picks.sort((x, y) => Number(y.exact) - Number(x.exact) || y.score - x.score);

  return {
    picks: picks.map((p) => ({
      dish: { ...p.dish, restaurant: p.restaurant, estimate: priceOrder(p.dish.price, p.restaurant), conflicts: [] },
      servings: intent.servings, bill: p.bill, score: p.score, parts: p.parts,
      why: explain(p.dish, p.restaurant, p.bill.total, cap, intent, taste),
    })),
    exactCount: picks.filter((p) => p.exact).length,
    cheapestSafe: cheapest && { name: cheapest.dish.name, total: cheapest.bill.total },
    blocked, overBudget, alreadySeen,
  };
}

/** Every clause is checked against the data before it is said. */
function explain(d: Dish, r: Restaurant, total: number, cap: number, intent: AssistantIntent, taste: ReturnType<typeof buildTaste>): string {
  const reasons: string[] = [];
  const matched = intent.moods.filter((m) => d.moods.includes(m));
  if (matched.length) reasons.push(`matches your ${matched.map((m) => moodLabel(m).toLowerCase().replace('something ', '')).join(' and ')} craving`);
  const named = intent.keywords.filter((k) => searchWords(d).has(k));
  if (named.length && !matched.length) reasons.push(`is the ${named.join(' ')} you asked for`);
  if (intent.wantProtein && d.nutrition && d.nutrition.protein >= PROTEIN_FLOOR) reasons.push(`has ${d.nutrition.protein} g protein (sample data)`);
  const count = taste.dishCounts.get(d.id) ?? 0;
  if (taste.student.favouriteDishIds.includes(d.id)) reasons.push('is one of your favourites');
  else if (count >= 2) reasons.push(`is something you have ordered ${count} times`);
  else if (taste.student.favouriteCuisines.includes(d.cuisine)) reasons.push(`is ${d.cuisine}, a cuisine you like`);
  else if (!reasons.length) reasons.push(`comes from a ${r.rating.toFixed(1)}-rated kitchen`);
  const money = intent.servings > 1 ? `costs ${rupees(total)} all-in for ${intent.servings}` : `costs ${rupees(total)} all-in`;
  return `Recommended because it ${reasons.slice(0, 2).join(', ')}, ${money} and fits your ${rupees(cap)} budget.`;
}
