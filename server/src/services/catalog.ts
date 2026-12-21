import type { Dish, DishWithRestaurant, Restaurant, Student } from '../../../shared/types.ts';
import { dietaryConflicts } from '../../../shared/diet.ts';
import { priceOrder } from '../../../shared/pricing.ts';
import { dishes } from '../data/dishes.ts';
import { restaurants } from '../data/restaurants.ts';
import { notFound } from '../errors.ts';

const dishById = new Map(dishes.map((d) => [d.id, d]));
const restaurantById = new Map(restaurants.map((r) => [r.id, r]));

export { dishes, restaurants };
export const findDish = (id: string): Dish | null => dishById.get(id) ?? null;
export const getDish = (id: string): Dish => dishById.get(id) ?? (() => { throw notFound('That dish'); })();
export const getRestaurant = (id: string): Restaurant => restaurantById.get(id) ?? (() => { throw notFound('That restaurant'); })();

export function present(dish: Dish, student: Student): DishWithRestaurant {
  const restaurant = getRestaurant(dish.restaurantId);
  return { ...dish, restaurant, estimate: priceOrder(dish.price, restaurant), conflicts: dietaryConflicts(dish, student.needs) };
}
