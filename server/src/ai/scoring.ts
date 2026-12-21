import type { AssistantIntent, Dish, Order, Restaurant, ScorePart, Student } from '../../../shared/types.ts';
import { addDays, istDay } from '../../../shared/time.ts';

/** Weights add up to 100. Diet and allergies are not here: they are a filter that runs before scoring. */
export const WEIGHTS = { budget: 30, preference: 25, mood: 20, rating: 10, delivery: 10, variety: 5 } as const;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export interface Taste {
  student: Pick<Student, 'favouriteCuisines' | 'favouriteDishIds' | 'moods'>;
  dishCounts: Map<string, number>;
  restaurantCounts: Map<string, number>;
  recentDishDays: Map<string, string>;
  averageMeal: number;
}

/** Learn from past orders, or from nothing if the student turned history off. */
export function buildTaste(student: Student): Taste {
  const orders: Order[] = student.privacy.useHistory ? student.orders : [];
  const dishCounts = new Map<string, number>();
  const restaurantCounts = new Map<string, number>();
  const recentDishDays = new Map<string, string>();
  for (const o of orders) {
    restaurantCounts.set(o.restaurantId, (restaurantCounts.get(o.restaurantId) ?? 0) + 1);
    for (const l of o.lines) {
      dishCounts.set(l.dishId, (dishCounts.get(l.dishId) ?? 0) + 1);
      const day = istDay(o.placedAt);
      if (day > (recentDishDays.get(l.dishId) ?? '')) recentDishDays.set(l.dishId, day);
    }
  }
  return { student, dishCounts, restaurantCounts, recentDishDays, averageMeal: orders.length ? orders.reduce((s, o) => s + o.paid, 0) / orders.length : 0 };
}

/** Full marks up to 80% of the limit, then falling to half at 100%. Spending everything is never the goal. */
export const budgetFit = (total: number, cap: number) => (total > cap ? 0 : clamp(1 - Math.max(0, total / cap - 0.8) * 2.5));

export function scoreDish(dish: Dish, restaurant: Restaurant, total: number, cap: number, intent: AssistantIntent, taste: Taste, now: Date): { score: number; parts: ScorePart[] } {
  let preference =
    (taste.student.favouriteCuisines.includes(dish.cuisine) ? 0.4 : 0) +
    (taste.student.favouriteDishIds.includes(dish.id) || (taste.dishCounts.get(dish.id) ?? 0) >= 2 ? 0.25 : 0) +
    (taste.restaurantCounts.has(restaurant.id) ? 0.15 : 0) +
    (taste.averageMeal ? 0.2 * clamp(1 - Math.abs(total / intent.servings - taste.averageMeal) / taste.averageMeal) : 0.1);
  if (intent.wantProtein) preference = 0.4 * preference + 0.6 * clamp((dish.nutrition?.protein ?? 0) / 30);

  const mood = intent.moods.length
    ? intent.moods.filter((m) => dish.moods.includes(m)).length / intent.moods.length
    : taste.student.moods.some((m) => dish.moods.includes(m)) ? 0.8 : 0.4;

  const today = istDay(now);
  const last = taste.recentDishDays.get(dish.id);
  const variety = !last ? 1 : last >= addDays(today, -3) ? 0 : last >= addDays(today, -7) ? 0.5 : 1;

  const scores = {
    budget: budgetFit(total, cap), preference: clamp(preference), mood,
    rating: clamp((restaurant.rating - 3) / 2), delivery: clamp((45 - restaurant.etaMin) / 30), variety,
  };
  const labels: Record<ScorePart['key'], string> = {
    budget: 'Budget fit', preference: 'Your preferences', mood: 'Craving match', rating: 'Rating', delivery: 'Delivery time', variety: 'Variety',
  };
  const parts = (Object.keys(WEIGHTS) as ScorePart['key'][]).map((key) => ({ key, label: labels[key], weight: WEIGHTS[key], score: Math.round(scores[key] * 100) / 100 }));
  return { score: Math.round(parts.reduce((s, p) => s + p.weight * p.score, 0)), parts };
}
