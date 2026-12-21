import type { Order, PointsEntry, Student } from '../../../shared/types.ts';
import { priceOrder } from '../../../shared/pricing.ts';
import { addDays, istDay } from '../../../shared/time.ts';
import { dishes } from './dishes.ts';
import { restaurants } from './restaurants.ts';

/** SAMPLE DATA: fictional demo students. Order dates are relative to the day the data is created. */
function history(studentId: string, now: Date, picks: [daysAgo: number, dishId: string][]): Order[] {
  const today = istDay(now);
  return picks.map(([daysAgo, dishId], i) => {
    const dish = dishes.find((d) => d.id === dishId)!;
    const restaurant = restaurants.find((r) => r.id === dish.restaurantId)!;
    const bill = priceOrder(dish.price, restaurant);
    return {
      id: `SAMPLE-${studentId.toUpperCase()}-${i + 1}`,
      placedAt: `${addDays(today, -daysAgo)}T08:00:00.000Z`,
      restaurantId: restaurant.id, restaurantName: restaurant.name,
      lines: [{ dishId, name: dish.name, qty: 1, price: dish.price }],
      bill, paid: bill.total, packaging: 'standard', coupon: null,
      pointsEarned: Math.floor(bill.total / 10), kind: 'solo', simulated: true,
    } satisfies Order;
  }).sort((a, b) => b.placedAt.localeCompare(a.placedAt));
}

const points = (orders: Order[]): PointsEntry[] => [
  ...orders.map((o) => ({ id: `pts-${o.id}`, at: o.placedAt, label: `Order from ${o.restaurantName}`, points: o.pointsEarned })),
  { id: 'first-order', at: orders.at(-1)!.placedAt, label: 'First student order', points: 50 },
];

const base = () => ({
  cart: { lines: [], coupon: null, packaging: 'standard' as const },
  readNotifications: [], redeemedCoupons: [], privacy: { useHistory: true },
});

export function seedStudents(now = new Date()): Student[] {
  const riya = history('riya', now, [
    [1, 'masala-dosa'], [2, 'paneer-kathi-roll'], [4, 'rajma-chawal'], [5, 'veg-momos'], [7, 'veg-biryani'], [9, 'paneer-kathi-roll'],
    [10, 'idli-sambar'], [12, 'aloo-paratha'], [13, 'chole-kulche'], [14, 'north-thali'], [15, 'veg-momos'], [16, 'veg-biryani'],
    [17, 'north-thali'], [17, 'samosa'], [18, 'masala-dosa'], [18, 'rajma-chawal'], [19, 'paneer-tikka-bowl'],
  ]);
  const arjun = history('arjun', now, [
    [1, 'pav-bhaji'], [3, 'veg-biryani'], [4, 'chole-kulche'], [6, 'veg-momos'], [8, 'veg-biryani'], [11, 'grilled-sandwich'], [13, 'hakka-noodles'],
  ]);
  return [
    {
      ...base(), id: 'riya', name: 'Riya Sharma', college: 'Demo Institute of Technology', course: 'B.Tech Computer Science, Year 2',
      needs: { diet: 'any', noOnionGarlic: false, glutenFree: false, allergies: ['peanuts'] },
      favouriteCuisines: ['Street Food', 'South Indian'], favouriteDishIds: ['paneer-kathi-roll', 'masala-dosa'], moods: ['spicy', 'filling'],
      budget: { daily: 200, weekly: 900, monthly: 3000, perOrder: 150 }, orders: riya, points: points(riya),
    },
    {
      ...base(), id: 'arjun', name: 'Arjun Nair', college: 'Demo Institute of Technology', course: 'BBA, Year 3',
      needs: { diet: 'any', noOnionGarlic: false, glutenFree: false, allergies: [] },
      favouriteCuisines: ['Biryani', 'Tibetan'], favouriteDishIds: ['veg-biryani'], moods: ['spicy', 'comfort'],
      budget: { daily: 250, weekly: 1200, monthly: 4000, perOrder: 200 }, orders: arjun, points: points(arjun),
    },
    {
      ...base(), id: 'dev', name: 'Dev Shah', college: 'Demo College of Commerce', course: 'B.Com, Year 1',
      needs: { diet: 'jain', noOnionGarlic: true, glutenFree: false, allergies: [] },
      favouriteCuisines: ['Gujarati', 'Desserts'], favouriteDishIds: [], moods: ['comfort', 'light'],
      budget: { daily: 180, weekly: 800, monthly: 2500, perOrder: 150 }, orders: [], points: [],
    },
  ];
}
