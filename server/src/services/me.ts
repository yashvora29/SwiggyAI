import type { CampusEvent, GroupOrder, Me, Notification, Student } from '../../../shared/types.ts';
import { summariseBudget } from '../../../shared/budget.ts';
import { addDays, istDay, monthStart, weekStart } from '../../../shared/time.ts';
import { cartView } from './cart.ts';
import { rewardsView } from './rewards.ts';

export function buildMe(s: Student, events: CampusEvent[], groups: GroupOrder[], now = new Date()): Me {
  const budget = summariseBudget(s.budget, s.orders, now);
  const rewards = rewardsView(s, now);
  const today = istDay(now);
  const notes: Omit<Notification, 'read'>[] = [];

  for (const [key, w, since] of [['daily', budget.today, today], ['weekly', budget.week, weekStart(today)], ['monthly', budget.month, monthStart(today)]] as const) {
    if (w.spent > w.limit) notes.push({ id: `over-${key}-${since}`, title: `Over your ${key} budget`, body: budget.alerts.find((a) => a.message.includes(key))!.message, link: '/budget' });
    else if (w.percent >= 80) notes.push({ id: `near-${key}-${since}`, title: `Close to your ${key} budget`, body: budget.alerts.find((a) => a.message.includes(key))!.message, link: '/budget' });
  }
  for (const g of groups) {
    if (g.status === 'open' && g.hostId !== s.id && g.participants.some((p) => p.studentId === s.id && !p.lines.length))
      notes.push({ id: `group-${g.id}`, title: 'Pick your food', body: `${g.title} is waiting for your choice.`, link: `/groups/${g.id}` });
  }
  const soon = events.filter((e) => e.college === s.college && e.date >= today && e.date <= addDays(today, 7)).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (soon) notes.push({ id: `event-${soon.id}`, title: 'Coming up on campus', body: `${soon.name} is on ${new Date(`${soon.date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })}.`, link: '/events' });
  const unlock = rewards.offers.find((o) => o.status === 'locked' && rewards.balance >= o.pointsCost!);
  if (unlock) notes.push({ id: `unlock-${unlock.code}`, title: 'You can unlock a coupon', body: `${unlock.title}, for ${unlock.pointsCost} points.`, link: '/rewards' });

  const { cart: _cart, readNotifications, redeemedCoupons: _r, ...student } = s;
  return { student, budget, cart: cartView(s, now), rewards, notifications: notes.map((n) => ({ ...n, read: readNotifications.includes(n.id) })) };
}
