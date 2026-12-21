import type { Offer, PackagingChoice, PriceBreakdown, Restaurant } from './types.ts';

/** Simulated prototype charges. */
export const PLATFORM_FEE = 5;
export const FOOD_GST_RATE = 0.05;

export const EMPTY_BILL: PriceBreakdown = { itemsTotal: 0, discount: 0, deliveryFee: 0, platformFee: 0, packagingFee: 0, gst: 0, total: 0 };

export function offerDiscount(offer: Offer, itemsTotal: number, deliveryFee: number) {
  if (itemsTotal < offer.minItems) return { food: 0, delivery: 0 };
  if (offer.type === 'delivery') return { food: 0, delivery: Math.min(deliveryFee, offer.maxDiscount) };
  const raw = offer.type === 'flat' ? offer.value : Math.round((itemsTotal * offer.value) / 100);
  return { food: Math.min(raw, offer.maxDiscount, itemsTotal), delivery: 0 };
}

/**
 * The single place an order is priced. The assistant, Explore, cart, checkout and group
 * orders all call this, so a recommendation and its bill can never disagree.
 * Packaging is charged once per order. GST applies to food after food discounts.
 */
export function priceOrder(itemsTotal: number, restaurant: Restaurant, opts: { offer?: Offer | null; packaging?: PackagingChoice } = {}): PriceBreakdown {
  if (itemsTotal <= 0) return { ...EMPTY_BILL };
  const { food, delivery } = opts.offer ? offerDiscount(opts.offer, itemsTotal, restaurant.deliveryFee) : { food: 0, delivery: 0 };
  const eco = restaurant.packaging.eco;
  const packagingFee = opts.packaging === 'eco' && eco ? eco.fee : restaurant.packaging.standardFee;
  const gst = Math.round((itemsTotal - food) * FOOD_GST_RATE);
  const discount = food + delivery;
  const total = itemsTotal - discount + restaurant.deliveryFee + PLATFORM_FEE + packagingFee + gst;
  return { itemsTotal, discount, deliveryFee: restaurant.deliveryFee, platformFee: PLATFORM_FEE, packagingFee, gst, total };
}

/**
 * Split a bill: each person pays for their own food (with its share of discount and GST)
 * and an equal part of the shared fees. Shares always add up exactly to the total.
 */
export function splitBill(bill: PriceBreakdown, itemTotals: number[]): number[] {
  const active = itemTotals.filter((t) => t > 0).length;
  if (!active || bill.itemsTotal <= 0) return itemTotals.map(() => 0);
  const shared = (bill.deliveryFee + bill.platformFee + bill.packagingFee) / active;
  const foodPart = bill.itemsTotal - bill.discount + bill.gst;
  const exact = itemTotals.map((t) => (t > 0 ? (t / bill.itemsTotal) * foodPart + shared : 0));
  const floors = exact.map(Math.floor);
  let left = bill.total - floors.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => ({ i, frac: v - Math.floor(v) })).filter(({ i }) => itemTotals[i]! > 0).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) floors[order[k]!.i]!++;
  return floors;
}
