import type { DietaryNeeds, GroupOrder, GroupOrderView, GroupParticipant, Order, Student } from '../../../shared/types.ts';
import { summariseBudget } from '../../../shared/budget.ts';
import { dietaryConflicts } from '../../../shared/diet.ts';
import { rupees } from '../../../shared/labels.ts';
import { priceOrder, splitBill } from '../../../shared/pricing.ts';
import { GROUP_OFFER } from '../data/offers.ts';
import { ApiError } from '../errors.ts';
import { getDish, getRestaurant } from './catalog.ts';
import { creditOrder } from './rewards.ts';

export const MAX_PEOPLE = 30;
const itemsTotal = (p: GroupParticipant) => p.lines.reduce((s, l) => s + getDish(l.dishId).price * l.qty, 0);

function priceGroup(g: GroupOrder) {
  const restaurant = getRestaurant(g.restaurantId);
  const totals = g.participants.map(itemsTotal);
  const ready = totals.filter((t) => t > 0).length;
  const offer = ready >= GROUP_OFFER.minPeople ? GROUP_OFFER : null;
  const bill = priceOrder(totals.reduce((a, b) => a + b, 0), restaurant, { offer });
  return { restaurant, totals, ready, offer, bill, shares: splitBill(bill, totals) };
}

const canEdit = (g: GroupOrder, p: GroupParticipant, viewer: string) => g.status === 'open' && (p.studentId === viewer || (p.studentId === null && g.hostId === viewer));

export function groupView(g: GroupOrder, viewer: string): GroupOrderView {
  const { restaurant, totals, ready, offer, bill, shares } = priceGroup(g);
  return {
    ...g, restaurant, bill, readyCount: ready,
    hostName: g.participants.find((p) => p.studentId === g.hostId)?.name ?? 'Host',
    isHost: g.hostId === viewer,
    myParticipantId: g.participants.find((p) => p.studentId === viewer)?.id ?? null,
    // Allergies stay on the server. Others only see the diet, which affects what can be shared.
    participants: g.participants.map(({ needs, ...p }, i) => ({
      ...p, diet: needs.diet, itemsTotal: totals[i]!, share: shares[i]!, overCap: shares[i]! > g.perPersonCap, canEdit: canEdit(g, g.participants[i]!, viewer),
      items: p.lines.map((l) => { const d = getDish(l.dishId); return { dishId: d.id, name: d.name, qty: l.qty, price: d.price }; }),
    })),
    discountNote: offer ? `${GROUP_OFFER.title} applied (demo offer).` : `${GROUP_OFFER.minPeople - ready} more ${GROUP_OFFER.minPeople - ready === 1 ? 'person needs' : 'people need'} to pick food to unlock ${GROUP_OFFER.title} (demo offer).`,
    perPersonAverage: ready ? Math.round(bill.total / ready) : 0,
  };
}

const open = (g: GroupOrder) => { if (g.status !== 'open') throw new ApiError(409, 'group_closed', 'This group order has already been submitted.'); };

export function addParticipant(g: GroupOrder, p: { studentId: string | null; name: string; needs: DietaryNeeds }, viewer: string) {
  open(g);
  if (p.studentId && g.participants.some((x) => x.studentId === p.studentId)) throw new ApiError(409, 'already_joined', 'You are already in this group order.');
  if (!p.studentId && g.hostId !== viewer) throw new ApiError(403, 'host_only', 'Only the host can add friends by name.');
  if (g.participants.length >= MAX_PEOPLE) throw new ApiError(400, 'group_full', `A group order can have up to ${MAX_PEOPLE} people.`);
  const next = Math.max(0, ...g.participants.map((x) => Number(x.id.slice(1)))) + 1;
  g.participants.push({ id: `p${next}`, studentId: p.studentId, name: p.name, needs: p.needs, lines: [] });
}

export function removeParticipant(g: GroupOrder, id: string, viewer: string) {
  open(g);
  const p = g.participants.find((x) => x.id === id);
  if (!p) throw new ApiError(404, 'not_found', 'That person is not in this group.');
  if (p.studentId === g.hostId) throw new ApiError(400, 'host_stays', 'The host cannot leave their own group order.');
  if (viewer !== g.hostId && p.studentId !== viewer) throw new ApiError(403, 'host_only', 'Only the host can remove someone else.');
  g.participants = g.participants.filter((x) => x !== p);
}

export function setSelection(g: GroupOrder, participantId: string, dishId: string, qty: number, viewer: string) {
  open(g);
  const p = g.participants.find((x) => x.id === participantId);
  if (!p) throw new ApiError(404, 'not_found', 'That person is not in this group.');
  if (!canEdit(g, p, viewer)) throw new ApiError(403, 'not_yours', `Only ${p.name} can change these choices.`);
  const dish = getDish(dishId);
  if (dish.restaurantId !== g.restaurantId) throw new ApiError(400, 'wrong_restaurant', 'That dish is from a different restaurant.');
  const conflicts = qty > 0 ? dietaryConflicts(dish, p.needs) : [];
  if (conflicts.length) throw new ApiError(409, 'dietary_conflict', `${dish.name} does not suit ${p.name}: ${conflicts.join(', ').toLowerCase()}.`);
  p.lines = p.lines.filter((l) => l.dishId !== dishId);
  if (qty > 0) p.lines.push({ dishId, qty });
}

/** Submit a simulated group order. Each demo student is charged only their own share. */
export function submitGroup(g: GroupOrder, viewer: string, students: Student[], confirmOverCap: boolean, now: Date): Order[] {
  open(g);
  if (g.hostId !== viewer) throw new ApiError(403, 'host_only', 'Only the host can submit the group order.');
  const { restaurant, ready, offer, bill, shares } = priceGroup(g);
  if (ready < 2) throw new ApiError(400, 'too_few', 'At least two people need to pick food first.');
  const idle = g.participants.filter((p) => !p.lines.length);
  if (idle.length) throw new ApiError(400, 'not_ready', `${idle.map((p) => p.name).join(', ')} ${idle.length === 1 ? 'has' : 'have'} not picked food. Wait for them or remove them.`);

  const over: string[] = [];
  g.participants.forEach((p, i) => {
    if (shares[i]! > g.perPersonCap) over.push(`${p.name} is ${rupees(shares[i]! - g.perPersonCap)} over the group's per-person limit`);
  });
  const host = students.find((s) => s.id === viewer)!;
  const hostShare = shares[g.participants.findIndex((p) => p.studentId === viewer)]!;
  const hostLimit = summariseBudget(host.budget, host.orders, now).safeToSpend;
  if (hostShare > hostLimit) over.push(`your share is ${rupees(hostShare - hostLimit)} over your own budget`);
  if (over.length && !confirmOverCap) throw new ApiError(409, 'over_budget', `${over.join('; ')}.`);

  g.status = 'placed';
  return g.participants.flatMap((p, i) => {
    const s = students.find((x) => x.id === p.studentId);
    if (!s) return [];
    const order: Order = {
      id: `GRP-${g.id}-${p.id}`, placedAt: now.toISOString(), restaurantId: restaurant.id, restaurantName: restaurant.name,
      lines: p.lines.map((l) => { const d = getDish(l.dishId); return { dishId: d.id, name: d.name, qty: l.qty, price: d.price }; }),
      bill, paid: shares[i]!, packaging: 'standard', coupon: offer?.code ?? null, pointsEarned: 0, kind: 'group', simulated: true,
    };
    s.orders.unshift(order);
    order.pointsEarned = creditOrder(s, order, now);
    return [order];
  });
}
