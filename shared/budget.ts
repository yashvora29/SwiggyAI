import type { BudgetSettings, BudgetSummary, BudgetWindow, Order } from './types.ts';
import { rupees } from './labels.ts';
import { addDays, istDay, monthStart, weekStart } from './time.ts';

const windowOf = (limit: number, spent: number): BudgetWindow => ({
  limit, spent, remaining: Math.max(0, limit - spent), percent: limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0,
});

export function summariseBudget(settings: BudgetSettings, orders: Pick<Order, 'placedAt' | 'paid'>[], now = new Date()): BudgetSummary {
  const today = istDay(now);
  const spentSince = (from: string) => orders.reduce((s, o) => (istDay(o.placedAt) >= from ? s + o.paid : s), 0);
  const windows = {
    today: windowOf(settings.daily, spentSince(today)),
    week: windowOf(settings.weekly, spentSince(weekStart(today))),
    month: windowOf(settings.monthly, spentSince(monthStart(today))),
  };

  const limits: [BudgetSummary['limitedBy'], number][] = [
    ['perOrder', settings.perOrder], ['daily', windows.today.remaining], ['weekly', windows.week.remaining], ['monthly', windows.month.remaining],
  ];
  const [limitedBy, safeToSpend] = limits.reduce((a, b) => (b[1] < a[1] ? b : a));

  const alerts: BudgetSummary['alerts'] = [];
  for (const [name, w] of [['daily', windows.today], ['weekly', windows.week], ['monthly', windows.month]] as const) {
    if (w.spent > w.limit) alerts.push({ level: 'over', message: `You are ${rupees(w.spent - w.limit)} over your ${name} budget.` });
    else if (w.percent >= 80) alerts.push({ level: 'warning', message: `${w.percent}% of your ${name} budget is used. ${rupees(w.remaining)} left.` });
  }

  const byDay = new Map<string, number>();
  for (const o of orders) byDay.set(istDay(o.placedAt), (byDay.get(istDay(o.placedAt)) ?? 0) + o.paid);
  const last14Days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13);
    return { date, spent: byDay.get(date) ?? 0 };
  });

  const totalPaid = orders.reduce((s, o) => s + o.paid, 0);
  return {
    settings, ...windows, safeToSpend, limitedBy, alerts, last14Days,
    averageMeal: orders.length ? Math.round(totalPaid / orders.length) : 0,
    orderCount: orders.length,
  };
}
