import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Order } from '../../../shared/types.ts';
import { rupees } from '../../../shared/labels.ts';
import { dateTime } from '../lib/format.ts';
import { Badge, Button } from './ui.tsx';

export function OrderList({ orders }: { orders: Order[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? orders : orders.slice(0, 6);
  return (
    <div>
      <ul className="divide-y divide-line rounded-card border border-line bg-card">
        {shown.map((o) => (
          <li key={o.id}>
            <Link to={`/orders/${o.id}`} className="flex items-center justify-between gap-4 p-4 hover:bg-page">
              <div className="min-w-0">
                <p className="truncate font-semibold">{o.lines.map((l) => (l.qty > 1 ? `${l.qty} × ${l.name}` : l.name)).join(', ')}</p>
                <p className="flex flex-wrap items-center gap-x-2 text-sm text-soft">{o.restaurantName}, {dateTime(o.placedAt)}{o.kind === 'group' && <Badge tone="brand">Group share</Badge>}</p>
              </div>
              <div className="text-right"><p className="font-bold tabular-nums">{rupees(o.paid)}</p><p className="text-sm whitespace-nowrap text-soft">+{o.pointsEarned} points</p></div>
            </Link>
          </li>
        ))}
      </ul>
      {orders.length > 6 && <Button look="ghost" size="sm" className="mt-2" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${orders.length} orders`}</Button>}
    </div>
  );
}
