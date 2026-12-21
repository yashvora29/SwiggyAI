import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, Sparkles, TicketPercent } from 'lucide-react';
import type { CampusEvent, DishWithRestaurant, Mood, Recommendation, Restaurant } from '../../../shared/types.ts';
import { MOODS, rupees } from '../../../shared/labels.ts';
import { Bill, DishCard, Facts, useDetails } from '../components/food.tsx';
import { Badge, Button, ButtonLink, Card, DemoTag, Empty, Failed, Loading, Meter, SectionHead, Skeleton, TextLink } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe } from '../hooks/useStudent.tsx';
import { plural, shortDate } from '../lib/format.ts';

const CRAVING: Record<Mood, string> = {
  spicy: 'something spicy', comfort: 'comfort food', sweet: 'something sweet', healthy: 'something healthy',
  filling: 'something filling', light: 'a light snack', street: 'street food', traditional: 'traditional Indian food',
};

/** The sentence a student would say, with the two parts that matter left editable. */
function Asker({ start }: { start: number }) {
  const go = useNavigate();
  const id = useId();
  const [amount, setAmount] = useState(String(start));
  const [mood, setMood] = useState<Mood>('spicy');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(`/assistant?q=${encodeURIComponent(`I have ₹${amount} and want ${CRAVING[mood]}`)}`);
  };
  const part = 'h-12 rounded-xl border-2 border-tint-line bg-card font-bold text-brand-ink focus:outline-2 focus:outline-brand-ink';
  return (
    <form onSubmit={submit} className="mt-7">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 text-lg font-semibold sm:text-xl">
        <label htmlFor={`${id}a`}>I have</label>
        <span className="relative">
          <span aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 font-bold text-brand-ink">₹</span>
          <input id={`${id}a`} type="number" inputMode="numeric" required min={20} max={5000} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${part} w-26 pr-2 pl-8`} />
        </span>
        <label htmlFor={`${id}m`}>and want</label>
        <select id={`${id}m`} value={mood} onChange={(e) => setMood(e.target.value as Mood)} className={`${part} max-w-full px-3`}>
          {MOODS.map((m) => <option key={m.id} value={m.id}>{CRAVING[m.id]}</option>)}
        </select>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="submit" size="lg"><Sparkles className="size-5" />Find My Food</Button>
        <ButtonLink to="/rewards" look="secondary" size="lg">Explore Student Deals</ButtonLink>
      </div>
    </form>
  );
}

export default function Home() {
  const me = useMe();
  const details = useDetails();
  const recs = useApi<Recommendation[]>('/recommendations', [me.budget.safeToSpend, me.student.needs]);
  const all = useApi<DishWithRestaurant[]>('/dishes', [me.student.needs]);
  const events = useApi<{ events: CampusEvent[]; today: string }>('/events');

  const top = recs.data?.[0];
  const safe = (all.data ?? []).filter((d) => !d.conflicts.length);
  const recommended = new Set(recs.data?.map((r) => r.dish.id));
  const popular = safe.filter((d) => d.popular && !recommended.has(d.id)).sort((a, b) => b.restaurant.rating - a.restaurant.rating).slice(0, 4);
  const kitchens = [...safe.reduce((m, d) => {
    const best = m.get(d.restaurantId);
    if (!best || d.estimate.total < best.from) m.set(d.restaurantId, { r: d.restaurant, from: d.estimate.total, image: d.image });
    return m;
  }, new Map<string, { r: Restaurant; from: number; image: string }>()).values()].sort((a, b) => a.from - b.from).slice(0, 4);
  const offers = me.rewards.offers.filter((o) => o.status === 'available').slice(0, 3);
  const upcoming = (events.data?.events ?? []).filter((e) => e.date >= events.data!.today).slice(0, 3);
  const { today, week, month } = me.budget;

  return (
    <div className="space-y-12">
      <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl xl:text-6xl">College life is expensive. Eating well shouldn't be.</h1>
          <p className="mt-5 max-w-xl text-lg text-soft">Meet your AI-powered food companion. Discover meals that match your budget, cravings and lifestyle.</p>
          <Asker start={Math.min(120, Math.max(20, me.budget.safeToSpend))} />
        </div>
        <div className="relative pb-24 sm:pb-16">
          {top ? (
            <>
              <img src={top.dish.image} alt={top.dish.name} className="aspect-[5/4] w-full rounded-3xl object-cover" />
              <div className="absolute right-4 bottom-0 w-64 drop-shadow-[0_10px_20px_rgb(35_28_23/0.22)] sm:right-8 sm:w-72">
                <button onClick={() => details(top.dish)} className="receipt w-full bg-card px-5 pt-5 text-left" aria-label={`Today's top pick: ${top.dish.name}, ${rupees(top.bill.total)} all-in. View details`}>
                  <span className="block text-sm font-semibold text-brand-ink">Today's top pick for you</span>
                  <span className="mb-3 block text-lg leading-tight font-bold">{top.dish.name}</span>
                  <Bill bill={top.bill} />
                </button>
              </div>
            </>
          ) : recs.data ? (
            <Empty icon={<Sparkles />} title="No safe pick fits your budget right now" action={<ButtonLink to="/budget" look="secondary">Review my budget</ButtonLink>}>Your limits or dietary needs rule out every demo dish today.</Empty>
          ) : recs.error ? <Failed message={recs.error} retry={recs.reload} /> : <Skeleton className="aspect-[5/4] w-full" />}
        </div>
      </section>

      <Card className="grid gap-6 sm:grid-cols-3">
        {([['Left to spend today', today, 'day'], ['Left this week', week, 'week'], ['Left this month', month, 'month']] as const).map(([label, w, unit]) => (
          <Link key={unit} to="/budget" className="rounded-lg">
            <p className="text-sm text-soft">{label}</p>
            <p className="mt-0.5 mb-2.5 text-3xl font-extrabold tracking-tight">{rupees(w.remaining)}</p>
            <Meter label={`${label}: budget used`} percent={w.percent} />
            <p className="mt-1.5 text-sm text-soft">{rupees(w.spent)} of {rupees(w.limit)} used</p>
          </Link>
        ))}
      </Card>

      <section>
        <SectionHead title="Picked for you" aside={<TextLink to="/assistant">Ask for something else</TextLink>} />
        {recs.error ? <Failed message={recs.error} retry={recs.reload} /> : !recs.data ? <Loading rows={4} /> : recs.data.length === 0
          ? <Empty icon={<Sparkles />} title="Nothing to suggest right now" action={<ButtonLink to="/budget" look="secondary">Open My Budget</ButtonLink>}>No suitable dish fits within {rupees(me.budget.safeToSpend)} all-in.</Empty>
          : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{recs.data.map((r) => <DishCard key={r.dish.id} dish={r.dish} tag={<Badge tone="brand">{r.score}/100 match</Badge>} />)}</div>}
      </section>

      {all.error ? <Failed message={all.error} retry={all.reload} /> : (
        <>
          <section>
            <SectionHead title="Popular with students" aside={<TextLink to="/explore">Explore all food</TextLink>} />
            {!all.data ? <Loading rows={4} /> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{popular.map((d) => <DishCard key={d.id} dish={d} />)}</div>}
          </section>
          <section>
            <SectionHead title="Kitchens that go easy on your wallet" aside={<DemoTag>Fictional restaurants</DemoTag>} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kitchens.map(({ r, from, image }) => (
                <Link key={r.id} to={`/explore?restaurant=${r.id}`} className="flex items-center gap-4 rounded-card border border-line bg-card p-3 transition hover:border-soft/40">
                  <img src={image} alt="" className="size-18 rounded-xl object-cover" />
                  <span className="min-w-0"><span className="block truncate font-bold">{r.name}</span><Facts rating={r.rating} eta={r.etaMin} /><span className="mt-0.5 block text-sm font-semibold text-brand-ink">From {rupees(from)} all-in</span></span>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <SectionHead title="Active student offers" aside={<TextLink to="/rewards">All rewards</TextLink>} />
          <ul className="divide-y divide-line rounded-card border border-line bg-card">
            {offers.map((o) => (
              <li key={o.code} className="flex items-center gap-4 p-4">
                <TicketPercent className="size-6 shrink-0 text-brand-ink" />
                <div className="min-w-0 flex-1"><p className="font-bold">{o.title}</p><p className="text-sm text-soft">{o.description}</p></div>
                <code className="rounded-lg border border-dashed border-brand-ink/50 px-2 py-1 font-sans text-sm font-bold text-brand-ink">{o.code}</code>
              </li>
            ))}
            <li className="p-4"><DemoTag>Simulated, not real Swiggy promotions</DemoTag></li>
          </ul>
        </section>
        <section>
          <SectionHead title="Coming up on campus" aside={<TextLink to="/events">All events</TextLink>} />
          {events.error ? <Failed message={events.error} retry={events.reload} /> : !events.data ? <Skeleton className="h-60" /> : upcoming.length === 0 ? (
            <Empty icon={<CalendarDays />} title="No events yet" action={<ButtonLink to="/events" look="secondary">Register one</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line rounded-card border border-line bg-card">
              {upcoming.map((e) => (
                <li key={e.id} className="flex items-center gap-4 p-4">
                  <span className="w-14 shrink-0 rounded-xl bg-tint py-2 text-center text-sm leading-tight font-bold text-brand-ink">{shortDate(e.date)}</span>
                  <div className="min-w-0"><p className="font-bold">{e.name}</p><p className="text-sm text-soft">{plural(e.attendees, 'person', 'people')}, about {rupees(e.budgetPerPerson)} each</p></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
