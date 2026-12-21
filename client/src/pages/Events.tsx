import { useState, type FormEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, TicketPercent, UsersRound } from 'lucide-react';
import type { CampusEvent, EventCategory, EventOffer } from '../../../shared/types.ts';
import { CUISINES, EVENT_CATEGORIES, rupees } from '../../../shared/labels.ts';
import { NewGroup } from '../components/NewGroup.tsx';
import { Badge, Button, ButtonLink, Card, ChipSet, DemoTag, Empty, Failed, Field, Modal, PageHead, SectionHead, Skeleton } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { useToast } from '../hooks/useToast.tsx';
import { api, errorText, RequestError } from '../lib/api.ts';
import { cx, longDate, plural, shortDate } from '../lib/format.ts';

type Ev = CampusEvent & { mine: boolean };
type Data = { events: Ev[]; offers: EventOffer[]; today: string };

export default function Events() {
  const toast = useToast();
  const { data, error, reload } = useApi<Data>('/events');
  const [form, setForm] = useState(false);
  const [groupFor, setGroupFor] = useState<Ev | null>(null);
  const [cancelling, setCancelling] = useState<Ev | null>(null);
  const [day, setDay] = useState<string | null>(null);

  if (error && !data) return <Failed message={error} retry={reload} />;
  const upcoming = (data?.events ?? []).filter((e) => e.date >= data!.today);
  const shown = day ? upcoming.filter((e) => e.date === day) : upcoming;
  const cancel = async () => {
    try { await api('DELETE', `/events/${cancelling!.id}`); toast('Event cancelled.'); reload(); } catch (e) { toast(errorText(e), 'error'); }
    setCancelling(null);
  };

  return (
    <div className="space-y-10">
      <PageHead title="Campus Events" intro="Feeding a fest, a club or a farewell? Register it, see what it could unlock, and order as a group."
        aside={<div className="flex flex-wrap gap-2"><Button onClick={() => setForm(true)}><Plus className="size-4" />Register an event</Button><ButtonLink to="/groups" look="secondary"><UsersRound className="size-4" />Group orders</ButtonLink></div>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section>
          <SectionHead title={day ? `On ${longDate(day)}` : 'Upcoming events'} aside={day ? <Button look="ghost" size="sm" onClick={() => setDay(null)}>Show all</Button> : undefined} />
          {!data ? <div className="space-y-4"><Skeleton className="h-48" /><Skeleton className="h-48" /></div> : shown.length === 0 ? (
            <Empty icon={<CalendarDays />} title="No upcoming events" action={<Button onClick={() => setForm(true)}>Register an event</Button>}>Be the first to put one on the calendar.</Empty>
          ) : (
            <ul className="space-y-4">{shown.map((e) => <EventCard key={e.id} e={e} offers={data.offers} onGroup={() => setGroupFor(e)} onCancel={() => setCancelling(e)} />)}</ul>
          )}
        </section>
        <div className="space-y-6">{data ? <Calendar today={data.today} events={upcoming} day={day} onDay={setDay} /> : <Skeleton className="h-80" />}</div>
      </div>

      <section>
        <SectionHead title="What events could unlock" aside={<DemoTag>Demo offers, not real promotions</DemoTag>} />
        <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {data?.offers.map((o) => (
            <div key={o.id} className="bg-card p-5"><p className="text-sm font-semibold text-brand-ink">{o.kind}</p><h3 className="mt-0.5 font-bold">{o.title}</h3><p className="mt-1 text-[15px] text-soft">{o.detail}</p><p className="mt-3 text-sm font-semibold">For {o.minAttendees} or more people</p></div>
          ))}
          <div className="flex flex-col justify-center bg-tint p-5"><p className="font-bold">Have numbers in mind?</p><p className="mt-1 text-[15px] text-soft">Register your event to see which of these match.</p><button onClick={() => setForm(true)} className="mt-3 w-fit rounded font-semibold text-brand-ink hover:underline">Register an event</button></div>
        </div>
      </section>

      <Modal open={form} onClose={() => setForm(false)} title="Register a campus event" wide>{data && <EventForm today={data.today} done={() => { setForm(false); reload(); }} />}</Modal>
      <Modal open={!!groupFor} onClose={() => setGroupFor(null)} title="Start a group order">{groupFor && <NewGroup title={`${groupFor.name} team`.slice(0, 60)} cap={groupFor.budgetPerPerson} eventId={groupFor.id} />}</Modal>
      <Modal open={!!cancelling} onClose={() => setCancelling(null)} title="Cancel this event?">
        <p className="text-soft">{cancelling?.name} will be removed from the campus calendar for everyone.</p>
        <div className="mt-5 flex justify-end gap-2"><Button look="secondary" onClick={() => setCancelling(null)}>Keep event</Button><Button look="danger" onClick={cancel}>Cancel event</Button></div>
      </Modal>
    </div>
  );
}

function EventCard({ e, offers, onGroup, onCancel }: { e: Ev; offers: EventOffer[]; onGroup: () => void; onCancel: () => void }) {
  const matched = offers.filter((o) => e.attendees >= o.minAttendees);
  return (
    <li className="rounded-card border border-line bg-card p-5">
      <div className="flex gap-4">
        <span className="h-fit w-16 shrink-0 rounded-xl bg-tint py-2.5 text-center leading-tight font-bold text-brand-ink">{shortDate(e.date)}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h3 className="text-lg leading-snug font-bold">{e.name}</h3>{e.mine && <Badge tone="brand">Your event</Badge>}</div>
          <p className="text-sm text-soft">{e.category} at {e.college}</p>
          <p className="mt-2 text-[15px]"><strong>{plural(e.attendees, 'person', 'people')}</strong> at about <strong>{rupees(e.budgetPerPerson)}</strong> each, {rupees(e.attendees * e.budgetPerPerson)} in total</p>
          <p className="text-[15px] text-soft">{e.cuisines.join(', ')}{e.requirements && `. ${e.requirements}`}</p>
          {e.contact && <p className="mt-1 text-sm text-soft">Contact (only you can see this): {e.contact.name}, {e.contact.phone}, {e.contact.email}</p>}
          {matched.length > 0 && <p className="mt-3 flex items-start gap-2 text-sm"><TicketPercent className="mt-0.5 size-4 shrink-0 text-brand-ink" /><span><span className="font-semibold">Could unlock (demo):</span> {matched.map((o) => o.title.toLowerCase()).join(', ')}</span></p>}
          <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" onClick={onGroup}>Start a group order</Button>{e.mine && <Button size="sm" look="secondary" onClick={onCancel}>Cancel event</Button>}</div>
        </div>
      </div>
    </li>
  );
}

function Calendar({ today, events, day, onDay }: { today: string; events: Ev[]; day: string | null; onDay: (d: string | null) => void }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [y, m] = month.split('-').map(Number) as [number, number];
  const shift = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const title = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <button onClick={() => shift(-1)} disabled={month <= today.slice(0, 7)} aria-label="Previous month" className="rounded-lg p-2 hover:bg-wash disabled:opacity-30"><ChevronLeft className="size-5" /></button>
        <h2 aria-live="polite" className="font-bold">{title}</h2>
        <button onClick={() => shift(1)} aria-label="Next month" className="rounded-lg p-2 hover:bg-wash"><ChevronRight className="size-5" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="py-1 text-xs font-medium text-soft">{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          const on = events.filter((e) => e.date === date);
          const base = 'grid aspect-square place-items-center rounded-lg';
          return on.length ? (
            <button key={date} aria-pressed={day === date} aria-label={`${longDate(date)}: ${on.map((e) => e.name).join(', ')}`} onClick={() => onDay(day === date ? null : date)}
              className={cx(base, 'font-bold', day === date ? 'bg-brand text-ink' : 'bg-tint text-brand-ink hover:bg-tint-line')}>{i + 1}</button>
          ) : <span key={date} className={cx(base, date === today ? 'border border-ink font-bold' : date < today && 'text-soft/60')} aria-label={date === today ? `Today, ${i + 1}` : undefined}>{i + 1}</span>;
        })}
      </div>
      <p className="mt-3 text-sm text-soft">Pick a highlighted day to see its events.</p>
    </Card>
  );
}

function EventForm({ today, done }: { today: string; done: () => void }) {
  const me = useMe();
  const { reload } = useStudent();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [f, setF] = useState({ organiserRole: 'student', college: me.student.college, name: '', category: 'College fest' as EventCategory, date: '', attendees: '', budget: '', requirements: '', contactName: me.student.name, email: '', phone: '' });
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }), className: 'field' });
  const total = Number(f.attendees) * Number(f.budget);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await api('POST', '/events', {
        organiserRole: f.organiserRole, college: f.college, name: f.name, category: f.category, date: f.date, cuisines, requirements: f.requirements,
        attendees: f.attendees ? Number(f.attendees) : null, budgetPerPerson: f.budget ? Number(f.budget) : null,
        contact: { name: f.contactName, email: f.email, phone: f.phone },
      });
      toast('Event registered. It is on the campus calendar.');
      reload();
      done();
    } catch (x) {
      if (x instanceof RequestError && x.code === 'invalid') setErrors(x.details);
      toast(errorText(x), 'error');
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Event name" error={errors.name}>{(p) => <input {...p} {...bind('name')} maxLength={100} />}</Field>
        <Field label="Category" error={errors.category}>{(p) => <select {...p} {...bind('category')}>{EVENT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        <Field label="College" error={errors.college}>{(p) => <input {...p} {...bind('college')} maxLength={100} />}</Field>
        <Field label="You are registering as" hint="Not verified in this prototype.">{(p) => <select {...p} {...bind('organiserRole')}><option value="student">Student organiser</option><option value="representative">Campus representative</option></select>}</Field>
        <Field label="Event date" error={errors.date}>{(p) => <input {...p} {...bind('date')} type="date" min={today} />}</Field>
        <Field label="Expected attendees" error={errors.attendees}>{(p) => <input {...p} {...bind('attendees')} type="number" inputMode="numeric" min={2} />}</Field>
        <Field label="Food budget per person (₹)" error={errors.budgetPerPerson} hint={total > 0 ? `${rupees(total)} for everyone` : undefined}>{(p) => <input {...p} {...bind('budget')} type="number" inputMode="numeric" min={20} />}</Field>
      </div>
      <div><ChipSet legend="Preferred cuisines" options={CUISINES.map((c) => ({ id: c, label: c }))} value={cuisines} onChange={setCuisines} />{errors.cuisines && <p className="mt-1 text-sm font-medium text-bad">{errors.cuisines}</p>}</div>
      <Field label="Food requirements (optional)" error={errors.requirements}>{(p) => <textarea {...p} {...bind('requirements')} rows={2} maxLength={500} placeholder="Jain counter, serving time, number of vegetarian meals" />}</Field>
      <fieldset>
        <legend className="mb-1 font-bold">Contact details</legend><p className="mb-3 text-sm text-soft">Only shown to you in this prototype.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" error={errors['contact.name']}>{(p) => <input {...p} {...bind('contactName')} autoComplete="name" />}</Field>
          <Field label="Email" error={errors['contact.email']}>{(p) => <input {...p} {...bind('email')} type="email" autoComplete="email" />}</Field>
          <Field label="Mobile number" error={errors['contact.phone']}>{(p) => <input {...p} {...bind('phone')} type="tel" autoComplete="tel" />}</Field>
        </div>
      </fieldset>
      <Button type="submit" busy={busy}>Register event</Button>
    </form>
  );
}
