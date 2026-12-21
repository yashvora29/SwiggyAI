import { useLocation, useParams } from 'react-router-dom';
import { CircleCheck, ReceiptText } from 'lucide-react';
import { rupees } from '../../../shared/labels.ts';
import { Bill } from '../components/food.tsx';
import { ButtonLink, Card, DemoTag, Empty, PageHead } from '../components/ui.tsx';
import { useMe } from '../hooks/useStudent.tsx';
import { dateTime } from '../lib/format.ts';

export default function OrderPlaced() {
  const { id } = useParams();
  const me = useMe();
  const fresh = (useLocation().state as { justPlaced?: boolean } | null)?.justPlaced;
  const order = me.student.orders.find((o) => o.id === id);
  if (!order) return <Empty icon={<ReceiptText />} title="That order is not in your history" action={<ButtonLink to="/budget" look="secondary">See my orders</ButtonLink>}>It may belong to another demo student, or your history was cleared.</Empty>;
  const group = order.kind === 'group';
  return (
    <div className="mx-auto max-w-2xl">
      {fresh && <CircleCheck className="mb-3 size-12 text-good" />}
      <PageHead title={fresh ? 'Simulated order placed' : 'Order details'} intro={`${order.restaurantName}, ${dateTime(order.placedAt)}`} aside={<DemoTag>No food is on its way</DemoTag>} />
      <div className="space-y-5">
        <div className="drop-shadow-[0_6px_14px_rgb(35_28_23/0.1)]">
          <div className="receipt bg-card p-6">
            <p className="mb-3 text-sm text-soft">Order {order.id}</p>
            <ul className="mb-4 space-y-1 border-b border-dashed border-soft/40 pb-4">{order.lines.map((l) => <li key={l.dishId} className="flex justify-between gap-4 font-medium"><span>{l.qty} × {l.name}</span><span className="tabular-nums">{rupees(l.qty * l.price)}</span></li>)}</ul>
            {group && <p className="mb-3 text-sm text-soft">Bill for the whole group:</p>}
            <Bill bill={order.bill} eco={order.packaging === 'eco'} />
            {group && <p className="mt-3 flex justify-between rounded-xl bg-tint p-3 font-bold"><span>Your share</span><span>{rupees(order.paid)}</span></p>}
          </div>
        </div>
        <Card className="grid grid-cols-2 gap-4">
          <div><p className="text-sm text-soft">Points earned</p><p className="text-2xl font-extrabold">+{order.pointsEarned}</p></div>
          <div><p className="text-sm text-soft">Left to spend today</p><p className="text-2xl font-extrabold">{rupees(me.budget.today.remaining)}</p></div>
        </Card>
        <div className="flex flex-wrap gap-3"><ButtonLink to="/budget">See my budget</ButtonLink><ButtonLink to="/rewards" look="secondary">See my rewards</ButtonLink></div>
      </div>
    </div>
  );
}
