import type { CartState, CartView, Order, Student } from '../../../shared/types.ts';
import { summariseBudget } from '../../../shared/budget.ts';
import { dietaryConflicts } from '../../../shared/diet.ts';
import { rupees } from '../../../shared/labels.ts';
import { EMPTY_BILL, offerDiscount, priceOrder } from '../../../shared/pricing.ts';
import { ApiError } from '../errors.ts';
import { findDish, getDish, getRestaurant } from './catalog.ts';
import { creditOrder, findUsableOffer } from './rewards.ts';

export const MAX_QTY = 20;
const emptyCart = (): CartState => ({ lines: [], coupon: null, packaging: 'standard' });

export function cartView(s: Student, now: Date): CartView {
  const lines = s.cart.lines.flatMap(({ dishId, qty }) => {
    const dish = findDish(dishId);
    return dish ? [{ dish, qty, lineTotal: dish.price * qty, conflicts: dietaryConflicts(dish, s.needs) }] : [];
  });
  const budget = summariseBudget(s.budget, s.orders, now);
  const restaurant = lines[0] ? getRestaurant(lines[0].dish.restaurantId) : null;
  const itemsTotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);

  let coupon: CartView['coupon'] = null;
  let offer = null;
  if (s.cart.coupon && restaurant) {
    try {
      offer = findUsableOffer(s.cart.coupon, s);
      const d = offerDiscount(offer, itemsTotal, restaurant.deliveryFee);
      const saved = d.food + d.delivery;
      coupon = saved
        ? { code: offer.code, applied: true, message: `You save ${rupees(saved)}.` }
        : { code: offer.code, applied: false, message: `Add ${rupees(offer.minItems - itemsTotal)} more food to use this.` };
    } catch (e) {
      coupon = { code: s.cart.coupon, applied: false, message: (e as Error).message };
      offer = null;
    }
  }
  const packaging = restaurant?.packaging.eco ? s.cart.packaging : 'standard';
  const bill = restaurant ? priceOrder(itemsTotal, restaurant, { offer, packaging }) : { ...EMPTY_BILL };
  const overBy = Math.max(0, bill.total - budget.safeToSpend);
  return {
    restaurant, lines, itemCount: lines.reduce((n, l) => n + l.qty, 0), coupon, packaging, bill,
    budget: { within: overBy === 0, overBy, safeToSpend: budget.safeToSpend, limitedBy: budget.limitedBy },
  };
}

export function addToCart(s: Student, dishId: string, qty: number, opts: { replace?: boolean; acknowledgeConflicts?: boolean }) {
  const dish = getDish(dishId);
  const conflicts = dietaryConflicts(dish, s.needs);
  if (conflicts.length && !opts.acknowledgeConflicts) {
    throw new ApiError(409, 'dietary_conflict', `${dish.name} does not match your dietary needs: ${conflicts.join(', ').toLowerCase()}.`, { conflicts });
  }
  const current = s.cart.lines[0] && findDish(s.cart.lines[0].dishId);
  if (current && current.restaurantId !== dish.restaurantId) {
    if (!opts.replace) {
      throw new ApiError(409, 'different_restaurant', `Your cart has food from ${getRestaurant(current.restaurantId).name}. One order can only come from one restaurant.`);
    }
    s.cart = emptyCart();
  }
  const line = s.cart.lines.find((l) => l.dishId === dishId);
  const next = (line?.qty ?? 0) + qty;
  if (next > MAX_QTY) throw new ApiError(400, 'too_many', `You can order up to ${MAX_QTY} of one dish. For more, start a group order.`);
  if (line) line.qty = next;
  else s.cart.lines.push({ dishId, qty });
}

export function setQty(s: Student, dishId: string, qty: number) {
  const line = s.cart.lines.find((l) => l.dishId === dishId);
  if (!line) throw new ApiError(404, 'not_in_cart', 'That dish is not in your cart.');
  if (qty === 0) s.cart.lines = s.cart.lines.filter((l) => l !== line);
  else line.qty = qty;
  if (!s.cart.lines.length) s.cart = emptyCart();
}

export function setCartOptions(s: Student, o: { coupon?: string | null; packaging?: 'standard' | 'eco' }) {
  const view = cartView(s, new Date());
  if (!view.restaurant) throw new ApiError(400, 'cart_empty', 'Your cart is empty.');
  if (o.coupon !== undefined) s.cart.coupon = o.coupon ? findUsableOffer(o.coupon, s).code : null;
  if (o.packaging) {
    if (o.packaging === 'eco' && !view.restaurant.packaging.eco) throw new ApiError(400, 'eco_unavailable', `${view.restaurant.name} does not offer alternative packaging.`);
    s.cart.packaging = o.packaging;
  }
}

const orderId = () => `CB-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

/** Place a simulated order. No payment is taken and nothing is sent to a restaurant. */
export function checkout(s: Student, input: { confirmOverBudget?: boolean; confirmConflicts?: boolean; expectedTotal: number }, now: Date): Order {
  const cart = cartView(s, now);
  if (!cart.restaurant) throw new ApiError(400, 'cart_empty', 'Your cart is empty.');
  if (cart.bill.total !== input.expectedTotal) throw new ApiError(409, 'total_changed', `The total is now ${rupees(cart.bill.total)}. Please review your order again.`);
  const conflicts = cart.lines.filter((l) => l.conflicts.length);
  if (conflicts.length && !input.confirmConflicts) throw new ApiError(409, 'dietary_conflict', `${conflicts.map((l) => l.dish.name).join(', ')} may not suit your dietary needs.`);
  if (!cart.budget.within && !input.confirmOverBudget) throw new ApiError(409, 'over_budget', `Your order exceeds your budget by ${rupees(cart.budget.overBy)}.`);

  const order: Order = {
    id: orderId(), placedAt: now.toISOString(), restaurantId: cart.restaurant.id, restaurantName: cart.restaurant.name,
    lines: cart.lines.map((l) => ({ dishId: l.dish.id, name: l.dish.name, qty: l.qty, price: l.dish.price })),
    bill: cart.bill, paid: cart.bill.total, packaging: cart.packaging, coupon: cart.coupon?.applied ? cart.coupon.code : null,
    pointsEarned: 0, kind: 'solo', simulated: true,
  };
  s.orders.unshift(order);
  order.pointsEarned = creditOrder(s, order, now);
  s.cart = emptyCart();
  return order;
}
