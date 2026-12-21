import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleCheck, Leaf, Minus, Package, Plus, ShoppingBag, TriangleAlert, UsersRound } from 'lucide-react';
import type { CartView, Me, Order, PackagingChoice } from '../../../shared/types.ts';
import { rupees } from '../../../shared/labels.ts';
import { Bill, dietLabels, KindMark } from '../components/food.tsx';
import { Badge, Button, ButtonLink, Card, DemoTag, Empty, Modal, PageHead, TextLink } from '../components/ui.tsx';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { useToast } from '../hooks/useToast.tsx';
import { api, errorText, RequestError } from '../lib/api.ts';
import { cx } from '../lib/format.ts';

const LIMIT = { perOrder: 'your per-order limit', daily: "what is left of today's budget", weekly: "what is left of this week's budget", monthly: "what is left of this month's budget" };

export default function Cart() {
  const { cart, rewards } = useMe();
  const { save } = useStudent();
  const [busy, setBusy] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const run = async (key: string, ...args: Parameters<typeof save>) => { setBusy(key); const ok = await save(...args); setBusy(null); return ok; };
  const r = cart.restaurant;

  if (!r) {
    return (
      <div>
        <PageHead title="Your cart" />
        <Empty icon={<ShoppingBag />} title="Your cart is empty" action={<div className="flex flex-wrap justify-center gap-2"><ButtonLink to="/assistant">Find My Food</ButtonLink><ButtonLink to="/explore" look="secondary">Explore Food</ButtonLink></div>}>Tell the assistant what you have to spend, or browse the menus.</Empty>
      </div>
    );
  }
  return (
    <div>
      <PageHead title="Your cart" intro={`From ${r.name}, about ${r.etaMin} minutes away.`} aside={<Button look="ghost" size="sm" busy={busy === 'clear'} onClick={() => run('clear', 'DELETE', '/cart', undefined, 'Cart emptied.')}>Empty cart</Button>} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-5">
          <ul className="divide-y divide-line rounded-card border border-line bg-card">
            {cart.lines.map(({ dish, qty, lineTotal, conflicts }) => (
              <li key={dish.id} className="flex gap-4 p-4">
                <img src={dish.image} alt="" className="size-20 rounded-xl object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2"><span className="mt-1"><KindMark kind={dish.kind} /></span><h2 className="leading-snug font-bold">{dish.name}</h2></div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">{dietLabels(dish).slice(1).map((l) => <Badge key={l.label} tone={l.tone}>{l.label}</Badge>)}</div>
                  {conflicts.length > 0 && <p className="mt-2 flex gap-1.5 text-sm font-semibold text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />Does not suit your profile: {conflicts.join(', ').toLowerCase()}</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center rounded-xl border border-line">
                      <button aria-label={qty === 1 ? `Remove ${dish.name}` : `One less ${dish.name}`} disabled={!!busy} onClick={() => run(dish.id, 'PATCH', `/cart/items/${dish.id}`, { qty: qty - 1 })} className="grid size-10 place-items-center rounded-l-xl hover:bg-wash disabled:opacity-50"><Minus className="size-4" /></button>
                      <span aria-live="polite" className="w-8 text-center font-bold tabular-nums">{qty}</span>
                      <button aria-label={`One more ${dish.name}`} disabled={!!busy || qty >= 20} onClick={() => run(dish.id, 'PATCH', `/cart/items/${dish.id}`, { qty: qty + 1 })} className="grid size-10 place-items-center rounded-r-xl hover:bg-wash disabled:opacity-50"><Plus className="size-4" /></button>
                    </div>
                    <p className="font-bold tabular-nums">{rupees(lineTotal)}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Packaging cart={cart} busy={!!busy} onPick={(packaging) => run('pack', 'PATCH', '/cart', { packaging })} />
          <Coupons cart={cart} codes={rewards.offers.filter((o) => o.status === 'available')} busy={busy === 'coupon'} apply={(coupon) => run('coupon', 'PATCH', '/cart', { coupon })} />
          <p className="flex items-center gap-2 text-sm text-soft"><UsersRound className="size-4" />Ordering with friends? <TextLink to="/groups">Start a group order</TextLink></p>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="drop-shadow-[0_6px_14px_rgb(35_28_23/0.1)]">
            <div className="receipt bg-card p-5"><h2 className="mb-3 text-lg font-bold">Bill</h2><Bill bill={cart.bill} eco={cart.packaging === 'eco'} /></div>
          </div>
          <BudgetLine cart={cart} className="mt-4" />
          <Button size="lg" className="mt-4 w-full" onClick={() => setReview(true)}>Review order, {rupees(cart.bill.total)}</Button>
          <p className="mt-3 text-center text-sm text-soft">Simulated checkout. You will not be charged.</p>
        </aside>
      </div>
      <Review open={review} onClose={() => setReview(false)} cart={cart} />
    </div>
  );
}

function BudgetLine({ cart, className }: { cart: CartView; className?: string }) {
  const { within, overBy, safeToSpend, limitedBy } = cart.budget;
  return (
    <div role="status" className={cx('flex gap-3 rounded-xl p-4', within ? 'bg-good-tint text-good' : 'bg-warn-tint text-warn', className)}>
      {within ? <CircleCheck className="size-5 shrink-0" /> : <TriangleAlert className="size-5 shrink-0" />}
      <div>
        <p className="font-bold">{within ? 'Your order is within your selected budget.' : `Your order exceeds your budget by ${rupees(overBy)}.`}</p>
        <p className="text-sm">{rupees(safeToSpend)} is {LIMIT[limitedBy]}.</p>
      </div>
    </div>
  );
}

function Packaging({ cart, busy, onPick }: { cart: CartView; busy: boolean; onPick: (p: PackagingChoice) => Promise<unknown> }) {
  const { packaging, name } = cart.restaurant!;
  // Show the choice at once; fall back to the saved one if the server refuses it.
  const [pending, setPending] = useState<PackagingChoice | null>(null);
  const chosen = pending ?? cart.packaging;
  const pick = async (id: PackagingChoice) => { setPending(id); await onPick(id); setPending(null); };
  const fee = (n: number) => (n ? `${rupees(n)} per order` : 'No charge');
  const option = (id: PackagingChoice, icon: React.ReactNode, title: string, price: string, body: string) => (
    <label className={cx('flex gap-3 rounded-xl border-2 p-4 transition', chosen === id ? 'border-brand bg-tint' : 'border-line hover:border-soft/40', busy && 'opacity-70')}>
      <input type="radio" name="packaging" checked={chosen === id} disabled={busy && !pending} onChange={() => pick(id)} className="mt-1 size-4 accent-brand-mark" />
      <span><span className="flex items-center gap-2 font-bold">{icon}{title}</span><span className="block text-sm font-semibold">{price}</span><span className="mt-1 block text-sm text-soft">{body}</span></span>
    </label>
  );
  return (
    <Card>
      <fieldset>
        <legend className="text-lg font-bold">Packaging</legend>
        <p className="mt-0.5 mb-4 text-sm text-soft">Your choice can help support more sustainable food delivery.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {option('standard', <Package className="size-4" />, 'Standard packaging', fee(packaging.standardFee), "The restaurant's usual packaging.")}
          {packaging.eco
            ? option('eco', <Leaf className="size-4" />, 'Eco-friendly packaging', fee(packaging.eco.fee), `Material listed by the restaurant (sample): ${packaging.eco.material.toLowerCase()}. Its environmental benefit has not been verified.`)
            : <p className="flex items-center rounded-xl border-2 border-dashed border-line p-4 text-sm text-soft">{name} does not offer alternative packaging.</p>}
        </div>
      </fieldset>
    </Card>
  );
}

function Coupons({ cart, codes, busy, apply }: { cart: CartView; codes: Me['rewards']['offers']; busy: boolean; apply: (c: string | null) => Promise<boolean> }) {
  const [text, setText] = useState('');
  const submit = async (e: FormEvent) => { e.preventDefault(); if (text.trim() && (await apply(text))) setText(''); };
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-lg font-bold">Coupon</h2><DemoTag>Simulated offers</DemoTag></div>
      {cart.coupon ? (
        <div className={cx('flex items-center justify-between gap-3 rounded-xl p-3.5', cart.coupon.applied ? 'bg-good-tint text-good' : 'bg-warn-tint text-warn')}>
          <p><strong>{cart.coupon.code}</strong> {cart.coupon.message}</p><button disabled={busy} onClick={() => apply(null)} className="rounded-lg px-2 py-1 text-sm font-bold hover:underline">Remove</button>
        </div>
      ) : (
        <>
          <form onSubmit={submit} className="flex gap-2"><input value={text} onChange={(e) => setText(e.target.value)} maxLength={30} aria-label="Coupon code" placeholder="Enter a code" autoCapitalize="characters" className="field uppercase placeholder:normal-case" /><Button type="submit" look="secondary" busy={busy} disabled={!text.trim()}>Apply</Button></form>
          {codes.length > 0 && <ul className="mt-3 space-y-1">{codes.map((o) => (
            <li key={o.code} className="flex items-center justify-between gap-3 text-[15px]"><span><strong>{o.code}</strong> <span className="text-soft">{o.title}. {o.description}</span></span><Button size="sm" look="ghost" disabled={busy} onClick={() => apply(o.code)} aria-label={`Apply ${o.code}`}>Apply</Button></li>
          ))}</ul>}
        </>
      )}
    </Card>
  );
}

function Review({ open, onClose, cart }: { open: boolean; onClose: () => void; cart: CartView }) {
  const go = useNavigate();
  const toast = useToast();
  const { setMe, reload } = useStudent();
  const [busy, setBusy] = useState(false);
  const clashes = cart.lines.filter((l) => l.conflicts.length);
  const place = async () => {
    setBusy(true);
    try {
      const { me, order } = await api<{ me: Me; order: Order }>('POST', '/checkout', { expectedTotal: cart.bill.total, confirmOverBudget: !cart.budget.within, confirmConflicts: clashes.length > 0 });
      setMe(me);
      go(`/orders/${order.id}`, { state: { justPlaced: true } });
    } catch (e) {
      toast(errorText(e), 'error');
      if (e instanceof RequestError && e.status < 500) reload();
      setBusy(false);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Review your order">
      <ul className="mb-4 space-y-1">{cart.lines.map((l) => <li key={l.dish.id} className="flex justify-between gap-4"><span>{l.qty} × {l.dish.name}</span><span className="tabular-nums">{rupees(l.lineTotal)}</span></li>)}</ul>
      <Bill bill={cart.bill} eco={cart.packaging === 'eco'} />
      <BudgetLine cart={cart} className="mt-4" />
      {clashes.length > 0 && <p className="mt-3 flex gap-3 rounded-xl bg-bad-tint p-4 font-medium text-bad"><TriangleAlert className="size-5 shrink-0" />{clashes.map((l) => `${l.dish.name}: ${l.conflicts.join(', ').toLowerCase()}`).join('. ')}. Only continue if this is for someone else.</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button look="secondary" onClick={onClose}>Modify order</Button>
        <Button busy={busy} onClick={place}>{cart.budget.within ? 'Place simulated order' : 'Continue over budget'}</Button>
      </div>
    </Modal>
  );
}
