import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, Minus, Plus, TriangleAlert, UserPlus, X } from 'lucide-react';
import type { Allergen, Diet, DishWithRestaurant, GroupOrderView, Me, Order } from '../../../shared/types.ts';
import { ALLERGENS, DIETS, dietLabel, rupees } from '../../../shared/labels.ts';
import { Bill, KindMark } from '../components/food.tsx';
import { Badge, Button, ButtonLink, Card, Check, ChipSet, DemoTag, Failed, Field, Modal, PageHead, Skeleton } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { useToast } from '../hooks/useToast.tsx';
import { api, errorText, RequestError } from '../lib/api.ts';
import { cx } from '../lib/format.ts';

export default function GroupOrder() {
  const { id = '' } = useParams();
  const go = useNavigate();
  const toast = useToast();
  const me = useMe();
  const { setMe } = useStudent();
  const { data: g, error, setData: setG, reload } = useApi<GroupOrderView>(`/groups/${encodeURIComponent(id)}`);
  const dishes = useApi<DishWithRestaurant[]>('/dishes');
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [over, setOver] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Pick up friends' choices without a manual refresh.
  const open = g?.status === 'open';
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => { if (!document.hidden) reload(); }, 5000);
    return () => clearInterval(t);
  }, [open, reload]);

  if (error && !g) return <Failed message={error} retry={reload} />;
  if (!g) return <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]"><Skeleton className="h-96" /><Skeleton className="h-96" /></div>;

  const call = async (method: string, path: string, body?: unknown) => {
    setBusy(true);
    try { setG(await api<GroupOrderView>(method, `/groups/${g.id}${path}`, body)); return true; } catch (e) { toast(errorText(e), 'error'); return false; } finally { setBusy(false); }
  };
  const submit = async (confirmOverBudget: boolean) => {
    setBusy(true);
    try {
      const r = await api<{ group: GroupOrderView; order: Order; me: Me }>('POST', `/groups/${g.id}/submit`, { confirmOverBudget });
      setMe(r.me);
      go(`/orders/${r.order.id}`, { state: { justPlaced: true } });
    } catch (e) {
      if (e instanceof RequestError && e.code === 'over_budget') setOver(e.message); else { toast(errorText(e), 'error'); reload(); }
      setBusy(false);
    }
  };
  const invite = async () => {
    const link = `${location.origin}/groups/${g.id}`;
    try { await navigator.clipboard.writeText(link); toast('Invite link copied.'); } catch { toast(`Share this link: ${link}`); }
  };
  const menu = (dishes.data ?? []).filter((d) => d.restaurantId === g.restaurantId);
  const person = g.participants.find((p) => p.id === editing);

  return (
    <div>
      <PageHead title={g.title} intro={`${g.restaurant.name}, hosted by ${g.isHost ? 'you' : g.hostName}. Aim for ${rupees(g.perPersonCap)} or less each.`} aside={<DemoTag>Simulated group order</DemoTag>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-5">
          {open && (
            <Card className="flex flex-wrap items-center justify-between gap-4">
              <div><p className="text-sm text-soft">Group code</p><p className="text-2xl font-extrabold tracking-wide">{g.id}</p></div>
              <div className="flex flex-wrap gap-2">
                <Button look="secondary" onClick={invite}><Copy className="size-4" />Copy invite link</Button>
                {g.isHost && <Button look="secondary" onClick={() => setAdding(true)}><UserPlus className="size-4" />Add a friend</Button>}
                {!g.myParticipantId && <Button busy={busy} onClick={() => call('POST', '/join')}>Join as {me.student.name.split(' ')[0]}</Button>}
              </div>
              <p className="w-full text-sm text-soft">The link works for anyone using this same CampusBite server. To try it alone, switch demo student from the account menu.</p>
            </Card>
          )}
          <ul className="space-y-3">
            {g.participants.map((p) => (
              <li key={p.id} className="rounded-card border border-line bg-card p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="flex flex-wrap items-center gap-2 font-bold">{p.name}{p.id === g.myParticipantId && <Badge tone="brand">You</Badge>}{p.studentId === g.hostId && <Badge>Host</Badge>}</h2>
                    <p className="text-sm text-soft">{p.diet === 'any' ? 'Vegetarian, no other restrictions' : dietLabel(p.diet)}</p>
                  </div>
                  <div className="text-right">{p.share > 0 && <p className="text-lg font-bold tabular-nums">{rupees(p.share)}</p>}{p.overCap && <p className="text-sm font-semibold text-warn">{rupees(p.share - g.perPersonCap)} over the limit</p>}</div>
                </div>
                {p.items.length ? <ul className="mt-2 text-[15px]">{p.items.map((i) => <li key={i.dishId}>{i.qty} × {i.name} <span className="text-soft">{rupees(i.qty * i.price)}</span></li>)}</ul> : <p className="mt-2 text-[15px] text-soft">No food picked yet.</p>}
                {open && (
                  <div className="mt-3 flex gap-2">
                    {p.canEdit && <Button size="sm" look={p.items.length ? 'secondary' : 'primary'} onClick={() => setEditing(p.id)}>{p.items.length ? 'Change food' : 'Pick food'}</Button>}
                    {p.studentId !== g.hostId && (g.isHost || p.id === g.myParticipantId) && <Button size="sm" look="ghost" disabled={busy} onClick={() => call('DELETE', `/participants/${p.id}`)}><X className="size-4" />{p.id === g.myParticipantId ? 'Leave' : 'Remove'}</Button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="drop-shadow-[0_6px_14px_rgb(35_28_23/0.1)]">
            <div className="receipt bg-card p-5">
              <h2 className="mb-3 text-lg font-bold">Group bill</h2>
              <Bill bill={g.bill} />
              <p className="mt-3 flex justify-between gap-4 rounded-xl bg-tint p-3 font-bold"><span>Average per person</span><span className="tabular-nums">{rupees(g.perPersonAverage)}</span></p>
              <p className="mt-3 text-sm text-soft">Each person pays for their own food plus an equal part of delivery, platform and packaging fees.</p>
            </div>
          </div>
          {open && <p className="mt-4 text-sm text-soft">{g.discountNote}</p>}
          {!open ? <div className="mt-4 rounded-xl bg-good-tint p-4 font-semibold text-good">This simulated order was submitted. Each demo student's share is in their spending history.<ButtonLink to="/budget" look="secondary" size="sm" className="mt-3">See my budget</ButtonLink></div>
            : g.isHost ? <Button size="lg" className="mt-4 w-full" busy={busy} disabled={g.readyCount < 2} onClick={() => submit(false)}>Submit simulated order</Button>
              : <p className="mt-4 rounded-xl bg-wash p-4 text-sm">{g.hostName} will submit the order when everyone is ready.</p>}
          {open && g.isHost && g.readyCount < 2 && <p className="mt-2 text-center text-sm text-soft">At least two people need to pick food first.</p>}
        </aside>
      </div>

      <Modal open={!!person} onClose={() => setEditing(null)} title={person ? `Food for ${person.name}` : ''}>
        {dishes.error ? <Failed message={dishes.error} retry={dishes.reload} /> : (
          <ul className="divide-y divide-line">
            {menu.map((d) => {
              const qty = person?.lines.find((l) => l.dishId === d.id)?.qty ?? 0;
              const set = (n: number) => call('PUT', `/participants/${person!.id}/selection`, { dishId: d.id, qty: n });
              const clash = person?.id === g.myParticipantId ? d.conflicts[0] : undefined;
              return (
                <li key={d.id} className="flex items-center gap-3 py-3">
                  <img src={d.image} alt="" className="size-14 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1"><p className="flex items-center gap-2 leading-tight font-semibold"><KindMark kind={d.kind} />{d.name}</p><p className="text-sm text-soft">{rupees(d.price)}</p>{clash && <p className="text-sm font-medium text-bad">{clash}</p>}</div>
                  <div className="flex items-center">
                    <button aria-label={`One less ${d.name}`} disabled={!qty || busy} onClick={() => set(qty - 1)} className="grid size-10 place-items-center rounded-lg hover:bg-wash disabled:opacity-30"><Minus className="size-4" /></button>
                    <span className="w-6 text-center font-bold tabular-nums">{qty}</span>
                    <button aria-label={`One more ${d.name}`} disabled={qty >= 5 || busy || !!clash} onClick={() => set(qty + 1)} className={cx('grid size-10 place-items-center rounded-lg hover:bg-tint disabled:opacity-30')}><Plus className="size-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Button className="mt-4 w-full" onClick={() => setEditing(null)}>Done</Button>
      </Modal>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add a friend"><AddFriend busy={busy} onAdd={async (body) => { if (await call('POST', '/participants', body)) setAdding(false); }} /></Modal>
      <Modal open={!!over} onClose={() => setOver(null)} title="Over the limit">
        <p className="flex gap-3 rounded-xl bg-warn-tint p-4 font-medium text-warn"><TriangleAlert className="size-5 shrink-0" />{over}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2"><Button look="secondary" onClick={() => setOver(null)}>Change the order</Button><Button busy={busy} onClick={() => submit(true)}>Submit anyway</Button></div>
      </Modal>
    </div>
  );
}

function AddFriend({ busy, onAdd }: { busy: boolean; onAdd: (b: unknown) => void }) {
  const [name, setName] = useState('');
  const [diet, setDiet] = useState<Diet>('any');
  const [allergies, setAllergies] = useState<Allergen[]>([]);
  const [plain, setPlain] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); onAdd({ name, needs: { diet, allergies, noOnionGarlic: plain, glutenFree: false } }); };
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-soft">For someone who is not using CampusBite. You pick their food, and dishes that break their needs are refused.</p>
      <Field label="Name">{(p) => <input {...p} required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className="field" />}</Field>
      <Field label="Diet">{(p) => <select {...p} value={diet} onChange={(e) => setDiet(e.target.value as Diet)} className="field">{DIETS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>}</Field>
      <ChipSet legend="Allergies" options={ALLERGENS} value={allergies} onChange={setAllergies} />
      <Check label="No onion or garlic" checked={plain} onChange={setPlain} />
      <Button type="submit" busy={busy}>Add to group</Button>
    </form>
  );
}
