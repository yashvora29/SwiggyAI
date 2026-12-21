import type { Offer, OfferView, Order, PointsEntry, RewardsView, Student } from '../../../shared/types.ts';
import { istDay, weekStart } from '../../../shared/time.ts';
import { offers } from '../data/offers.ts';
import { ApiError, notFound } from '../errors.ts';

export const WEEKLY_TARGET = 3;
export const BONUS = { first: 50, weekly: 40, event: 30, group: 35 } as const;

export const balance = (s: Student) => s.points.reduce((sum, p) => sum + p.points, 0);
const ordersThisWeek = (s: Student, now: Date) => s.orders.filter((o) => istDay(o.placedAt) >= weekStart(istDay(now))).length;

export function offerStatus(offer: Offer, s: Student): OfferView {
  const used = s.orders.some((o) => o.coupon === offer.code);
  if (offer.firstOrderOnly && s.orders.length) return { ...offer, status: 'used', reason: 'Only for your first order.' };
  if (offer.pointsCost) {
    if (used) return { ...offer, status: 'used', reason: 'You have used this coupon.' };
    if (!s.redeemedCoupons.includes(offer.code)) return { ...offer, status: 'locked', reason: `Unlock for ${offer.pointsCost} points.` };
  }
  return { ...offer, status: 'available', reason: null };
}

export function findUsableOffer(code: string, s: Student): OfferView {
  const offer = offers.find((o) => o.code === code.trim().toUpperCase());
  if (!offer) throw new ApiError(400, 'coupon_invalid', `"${code.trim()}" is not one of the demo coupons.`);
  const view = offerStatus(offer, s);
  if (view.status !== 'available') throw new ApiError(400, 'coupon_unavailable', view.reason!);
  return view;
}

export function redeem(s: Student, code: string, now: Date) {
  const offer = offers.find((o) => o.code === code && o.pointsCost);
  if (!offer) throw notFound('That reward');
  if (s.redeemedCoupons.includes(code)) throw new ApiError(409, 'already_redeemed', 'You have already unlocked this coupon.');
  if (balance(s) < offer.pointsCost!) throw new ApiError(400, 'not_enough_points', `You need ${offer.pointsCost! - balance(s)} more points.`);
  s.redeemedCoupons.push(code);
  addPoints(s, `redeem-${code}`, `Unlocked ${offer.title}`, -offer.pointsCost!, now);
}

/** Each id is credited once, so a milestone can never pay out twice. */
export function addPoints(s: Student, id: string, label: string, points: number, now: Date): number {
  if (s.points.some((p) => p.id === id)) return 0;
  s.points.unshift({ id, at: now.toISOString(), label, points } satisfies PointsEntry);
  return points;
}

/** Call after the order has been added to the student. Returns the total points earned. */
export function creditOrder(s: Student, order: Order, now: Date): number {
  let earned = addPoints(s, `pts-${order.id}`, `Order from ${order.restaurantName}`, Math.floor(order.paid / 10), now);
  if (s.orders.length === 1) earned += addPoints(s, 'first-order', 'First student order', BONUS.first, now);
  if (ordersThisWeek(s, now) >= WEEKLY_TARGET) earned += addPoints(s, `weekly-${weekStart(istDay(now))}`, `Weekly milestone: ${WEEKLY_TARGET} orders`, BONUS.weekly, now);
  if (order.kind === 'group') earned += addPoints(s, `group-${order.id}`, 'Group order bonus', BONUS.group, now);
  return earned;
}

export function rewardsView(s: Student, now: Date): RewardsView {
  const has = (prefix: string) => (s.points.some((p) => p.id.startsWith(prefix)) ? 1 : 0);
  return {
    balance: balance(s),
    ledger: [...s.points].sort((a, b) => b.at.localeCompare(a.at)),
    offers: offers.map((o) => offerStatus(o, s)),
    milestones: [
      { id: 'first', title: 'First student order', detail: 'Place any order.', points: BONUS.first, progress: Math.min(1, s.orders.length), target: 1 },
      { id: 'weekly', title: 'Weekly milestone', detail: `Place ${WEEKLY_TARGET} orders in a week, Monday to Sunday.`, points: BONUS.weekly, progress: Math.min(WEEKLY_TARGET, ordersThisWeek(s, now)), target: WEEKLY_TARGET },
      { id: 'event', title: 'Campus organiser', detail: 'Register a campus event.', points: BONUS.event, progress: has('event-'), target: 1 },
      { id: 'group', title: 'Better together', detail: 'Take part in a submitted group order.', points: BONUS.group, progress: has('group-'), target: 1 },
    ],
  };
}
