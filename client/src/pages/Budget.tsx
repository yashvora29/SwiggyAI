import { ReceiptText, TriangleAlert } from 'lucide-react';
import type { BudgetWindow, DishWithRestaurant } from '../../../shared/types.ts';
import { rupees } from '../../../shared/labels.ts';
import { BudgetForm } from '../components/BudgetForm.tsx';
import { DishCard } from '../components/food.tsx';
import { OrderList } from '../components/OrderList.tsx';
import { SpendingChart } from '../components/SpendingChart.tsx';
import { ButtonLink, Card, Empty, Failed, Loading, Meter, PageHead, SectionHead } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe } from '../hooks/useStudent.tsx';
import { cx, plural } from '../lib/format.ts';

const LIMITED = { perOrder: 'your per-order limit', daily: "today's budget", weekly: "this week's budget", monthly: "this month's budget" };

const Window = ({ title, w }: { title: string; w: BudgetWindow }) => (
  <div>
    <div className="mb-1.5 flex items-baseline justify-between gap-2"><h3 className="font-semibold">{title}</h3><span className="text-sm text-soft">{w.percent}% used</span></div>
    <Meter label={`${title} budget`} percent={w.percent} />
    <p className="mt-1.5 text-sm text-soft">{rupees(w.spent)} of {rupees(w.limit)}, {w.spent > w.limit ? `${rupees(w.spent - w.limit)} over` : `${rupees(w.remaining)} left`}</p>
  </div>
);

export default function Budget() {
  const me = useMe();
  const b = me.budget;
  const dishes = useApi<DishWithRestaurant[]>('/dishes', [me.student.needs]);
  const cheap = (dishes.data ?? []).filter((d) => !d.conflicts.length && d.estimate.total <= b.safeToSpend).sort((x, y) => x.estimate.total - y.estimate.total).slice(0, 4);
  const month: [string, string][] = [['Monthly budget', rupees(b.month.limit)], ['Spent', rupees(b.month.spent)], ['Remaining', rupees(b.month.remaining)], ['Average per meal', b.orderCount ? rupees(b.averageMeal) : 'No orders yet']];

  return (
    <div className="space-y-8">
      <PageHead title="My Budget" intro="Set limits once. The assistant, cart and checkout all check against them." />

      {b.alerts.map((a) => (
        <p key={a.message} role="status" className={cx('-mt-4 flex items-center gap-3 rounded-xl p-4 font-semibold', a.level === 'over' ? 'bg-bad-tint text-bad' : 'bg-warn-tint text-warn')}><TriangleAlert className="size-5 shrink-0" />{a.message}</p>
      ))}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            {month.map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="mt-0.5 text-2xl font-extrabold tracking-tight">{v}</dd></div>)}
          </dl>
          <div className="mt-6 grid gap-6 border-t border-line pt-6 sm:grid-cols-3"><Window title="Today" w={b.today} /><Window title="This week" w={b.week} /><Window title="This month" w={b.month} /></div>
        </Card>
        <section className="flex flex-col justify-center rounded-card bg-ink p-6 text-white">
          <h2 className="font-semibold text-white/80">Comfortable for your next order</h2>
          <p className="mt-1 text-5xl font-extrabold tracking-tight">{rupees(b.safeToSpend)}</p>
          <p className="mt-3 text-white/80">Set by {LIMITED[b.limitedBy]}. It is a ceiling, not a target. Spending less never lowers a dish's score for budget fit.</p>
        </section>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card><h2 className="mb-4 text-xl font-bold tracking-tight">Last 14 days</h2><SpendingChart days={b.last14Days} limit={b.settings.daily} /></Card>
        <Card><h2 className="mb-4 text-xl font-bold tracking-tight">Set your limits</h2><BudgetForm key={JSON.stringify(me.student.budget)} /></Card>
      </div>

      <section>
        <SectionHead title="Easiest on your budget" />
        {dishes.error ? <Failed message={dishes.error} retry={dishes.reload} /> : !dishes.data ? <Loading rows={4} /> : cheap.length
          ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cheap.map((d) => <DishCard key={d.id} dish={d} />)}</div>
          : <Card><p className="text-soft">Nothing suitable fits within {rupees(b.safeToSpend)} right now.</p></Card>}
      </section>

      <section>
        <SectionHead title="Spending history" aside={<span className="text-sm text-soft">{plural(b.orderCount, 'order')}</span>} />
        {me.student.orders.length ? <OrderList orders={me.student.orders} /> : <Empty icon={<ReceiptText />} title="No orders yet" action={<ButtonLink to="/assistant">Find My Food</ButtonLink>}>Place a simulated order and it will be counted here.</Empty>}
      </section>
    </div>
  );
}
