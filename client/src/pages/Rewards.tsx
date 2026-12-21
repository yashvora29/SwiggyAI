import { useState } from 'react';
import { Check, Copy, Gift, Lock } from 'lucide-react';
import type { OfferView } from '../../../shared/types.ts';
import { Button, ButtonLink, Card, DemoTag, PageHead, SectionHead } from '../components/ui.tsx';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { useToast } from '../hooks/useToast.tsx';
import { cx, dateTime } from '../lib/format.ts';

export default function Rewards() {
  const { rewards, student, cart } = useMe();
  const { save } = useStudent();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const rank = { available: 0, locked: 1, used: 2 };
  // Personal order: a smaller minimum suits a student whose usual meals cost less.
  const offers = [...rewards.offers].sort((a, b) => rank[a.status] - rank[b.status] || a.minItems - b.minItems);
  const use = async (o: OfferView) => {
    setBusy(o.code);
    if (o.status === 'locked') await save('POST', '/me/redeem', { code: o.code }, `${o.code} unlocked. You can use it in your cart.`);
    else if (cart.itemCount) await save('PATCH', '/cart', { coupon: o.code }, `${o.code} added to your cart.`);
    else await navigator.clipboard.writeText(o.code).then(() => toast(`${o.code} copied. Enter it in your cart.`), () => toast(`Enter ${o.code} in your cart.`));
    setBusy(null);
  };
  return (
    <div className="space-y-10">
      <PageHead title="Student Rewards" intro="Earn 1 point for every ₹10 you spend, plus bonuses for ordering together and organising events." aside={<DemoTag>Simulated, not real Swiggy promotions</DemoTag>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section className="flex flex-col justify-center rounded-card bg-brand p-6 text-ink">
          <Gift className="size-8" /><p className="mt-3 text-6xl font-extrabold tracking-tight">{rewards.balance}</p><p className="text-lg font-semibold">points, {student.name.split(' ')[0]}</p>
        </section>
        <Card>
          <h2 className="mb-4 text-xl font-bold tracking-tight">Ways to earn</h2>
          <ul className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {rewards.milestones.map((m) => {
              const done = m.progress >= m.target;
              return (
                <li key={m.id} className="flex gap-3">
                  <span className={cx('mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold', done ? 'bg-good-tint text-good' : 'bg-wash text-soft')}>{done ? <Check className="size-4" aria-label="Done" /> : `${m.progress}/${m.target}`}</span>
                  <div><p className="font-bold">{m.title} <span className="text-brand-ink">+{m.points}</span></p><p className="text-sm text-soft">{m.detail}</p></div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <section>
        <SectionHead title="Coupons and deals" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map((o) => {
            const short = (o.pointsCost ?? 0) - rewards.balance;
            return (
              <li key={o.code} className={cx('flex flex-col rounded-card border border-line bg-card p-5', o.status === 'used' && 'opacity-65')}>
                <p className="text-sm font-bold text-brand-ink">{o.code}</p><h3 className="mt-0.5 text-lg font-bold">{o.title}</h3><p className="mt-1 flex-1 text-[15px] text-soft">{o.description}</p>
                <div className="mt-4">
                  {o.status === 'used' ? <p className="text-sm font-medium">{o.reason}</p>
                    : o.status === 'locked' ? <><Button size="sm" look="secondary" busy={busy === o.code} disabled={short > 0} onClick={() => use(o)}><Lock className="size-4" />Unlock for {o.pointsCost} points</Button>{short > 0 && <p className="mt-1.5 text-sm text-soft">{short} more points to go</p>}</>
                      : <Button size="sm" busy={busy === o.code} onClick={() => use(o)}>{cart.itemCount ? 'Use in my cart' : <><Copy className="size-4" />Copy code</>}</Button>}
                </div>
              </li>
            );
          })}
          <li className="flex flex-col justify-between rounded-card border border-dashed border-line p-5"><div><h3 className="text-lg font-bold">10% off group orders</h3><p className="mt-1 text-[15px] text-soft">Applied automatically when 4 or more people pick food, up to ₹150.</p></div><ButtonLink to="/groups" look="secondary" size="sm" className="mt-4 w-fit">Start a group</ButtonLink></li>
        </ul>
      </section>

      <section>
        <SectionHead title="Points history" />
        {rewards.ledger.length ? (
          <ul className="divide-y divide-line rounded-card border border-line bg-card">
            {rewards.ledger.slice(0, 12).map((p) => <li key={p.id} className="flex justify-between gap-4 p-4"><div><p className="font-semibold">{p.label}</p><p className="text-sm text-soft">{dateTime(p.at)}</p></div><p className={cx('font-bold tabular-nums', p.points > 0 && 'text-good')}>{p.points > 0 ? `+${p.points}` : p.points}</p></li>)}
          </ul>
        ) : <p className="text-soft">No points yet. Your first order earns a 50-point bonus.</p>}
      </section>
    </div>
  );
}
