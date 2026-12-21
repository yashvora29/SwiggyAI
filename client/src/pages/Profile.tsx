import { useState, type FormEvent, type ReactNode } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import type { Diet, DishWithRestaurant, IntegrationStatus } from '../../../shared/types.ts';
import { ALLERGENS, CUISINES, DIETS, MOODS } from '../../../shared/labels.ts';
import { BudgetForm } from '../components/BudgetForm.tsx';
import { Avatar } from '../components/Layout.tsx';
import { OrderList } from '../components/OrderList.tsx';
import { Button, Card, Check, ChipSet, Field, Modal, TextLink } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { useToast } from '../hooks/useToast.tsx';
import { api, errorText } from '../lib/api.ts';

const Section = ({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) => (
  <Card><h2 className="text-xl font-bold tracking-tight">{title}</h2>{intro && <p className="mt-1 text-sm text-soft">{intro}</p>}<div className="mt-5">{children}</div></Card>
);

export default function Profile() {
  const { student, rewards } = useMe();
  return (
    <div>
      <header className="mb-7 flex flex-wrap items-center gap-4">
        <Avatar name={student.name} className="size-16 bg-tint text-2xl" />
        <div><h1 className="text-3xl font-extrabold tracking-tight">{student.name}</h1><p className="text-soft">{student.course}, {student.college}</p></div>
        <TextLink to="/rewards" className="ml-auto text-lg">{rewards.balance} points</TextLink>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5"><About /><Food /></div>
        <div className="space-y-5">
          <Section title="Budget settings"><BudgetForm key={JSON.stringify(student.budget)} /></Section>
          <Section title="Previous orders">{student.orders.length ? <OrderList orders={student.orders} /> : <p className="text-soft">No orders yet.</p>}</Section>
          <Privacy />
          <Connections />
        </div>
      </div>
    </div>
  );
}

function About() {
  const { student } = useMe();
  const { save } = useStudent();
  const [f, setF] = useState({ name: student.name, college: student.college, course: student.course });
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const missing = (k: keyof typeof f) => (tried && !f[k].trim() ? 'This is required.' : undefined);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.values(f).some((v) => !v.trim())) return;
    setBusy(true);
    await save('PATCH', '/me', f, 'Details saved.');
    setBusy(false);
  };
  return (
    <Section title="About you">
      <form onSubmit={submit} noValidate className="space-y-4">
        {([['name', 'Name', 60], ['college', 'College', 100], ['course', 'Course', 100]] as const).map(([k, label, max]) => (
          <Field key={k} label={label} error={missing(k)}>{(p) => <input {...p} value={f[k]} maxLength={max} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="field" />}</Field>
        ))}
        <Button type="submit" busy={busy}>Save details</Button>
      </form>
    </Section>
  );
}

function Food() {
  const { student } = useMe();
  const { save } = useStudent();
  const dishes = useApi<DishWithRestaurant[]>('/dishes', [student.needs]);
  const [needs, setNeeds] = useState(student.needs);
  const [cuisines, setCuisines] = useState(student.favouriteCuisines);
  const [moods, setMoods] = useState(student.moods);
  const [favs, setFavs] = useState(student.favouriteDishIds);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await save('PATCH', '/me', { needs, favouriteCuisines: cuisines, moods, favouriteDishIds: favs }, 'Food preferences saved.');
    setBusy(false);
  };
  return (
    <Section title="Food preferences" intro="Diet and allergies are hard rules: the assistant never suggests a dish that breaks them. The rest just shapes the ranking.">
      <form onSubmit={submit} className="space-y-6">
        <Field label="Diet">{(p) => <select {...p} value={needs.diet} onChange={(e) => setNeeds({ ...needs, diet: e.target.value as Diet })} className="field">{DIETS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>}</Field>
        <div><ChipSet legend="Food allergies" options={ALLERGENS} value={needs.allergies} onChange={(allergies) => setNeeds({ ...needs, allergies })} /><p className="mt-2 text-sm text-soft">Dishes that may contain traces, or do not disclose allergens, are excluded too.</p></div>
        <div><Check label="No onion or garlic" checked={needs.noOnionGarlic} onChange={(v) => setNeeds({ ...needs, noOnionGarlic: v })} /><Check label="Gluten-free" checked={needs.glutenFree} onChange={(v) => setNeeds({ ...needs, glutenFree: v })} /></div>
        <ChipSet legend="Favourite cuisines" options={CUISINES.map((c) => ({ id: c, label: c }))} value={cuisines} onChange={setCuisines} />
        <ChipSet legend="Usual cravings" options={MOODS} value={moods} onChange={setMoods} />
        {dishes.data && <ChipSet legend="Favourite dishes" options={dishes.data.filter((d) => !d.conflicts.length || favs.includes(d.id)).map((d) => ({ id: d.id, label: d.name }))} value={favs} onChange={setFavs} />}
        <Button type="submit" busy={busy}>Save preferences</Button>
      </form>
    </Section>
  );
}

function Privacy() {
  const { student } = useMe();
  const { save, switchTo } = useStudent();
  const toast = useToast();
  const [ask, setAsk] = useState<'history' | 'reset' | null>(null);
  const llm = useApi<IntegrationStatus>('/integrations').data?.llm.configured;
  const download = async () => {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await api('GET', '/me/export'), null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `campusbite-${student.id}.json` });
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { toast(errorText(e), 'error'); }
  };
  const confirm = async () => {
    const ok = ask === 'history' ? await save('DELETE', '/me/history', undefined, 'Order history deleted.') : await save('POST', '/me/reset', undefined, 'Demo profile restored.');
    sessionStorage.removeItem(`campusbite.chat.${student.id}`);
    setAsk(null);
    if (ok && ask === 'reset') switchTo(student.id); // remount so every form shows the restored values
  };
  return (
    <Section title="Privacy and data">
      <div className="space-y-4">
        <ul className="space-y-2 text-[15px]">
          {['Your profile, budget, cart and orders are stored only by this CampusBite server.', 'Other people in a group order see your name, diet, food and share. They do not see your allergies or budget.', llm ? 'Assistant messages are sent to the configured AI provider to be understood. Your name, saved allergies and order history are not.' : 'No AI provider is connected, so assistant messages stay on this server.'].map((t) => <li key={t} className="flex gap-2.5"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-good" />{t}</li>)}
        </ul>
        <Check label="Use my order history for recommendations" hint="When off, only the preferences you choose above are used." checked={student.privacy.useHistory} onChange={(useHistory) => save('PATCH', '/me', { privacy: { useHistory } }, useHistory ? 'Order history will be used.' : 'Order history will not be used.')} />
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button look="secondary" size="sm" onClick={download}><Download className="size-4" />Download my data</Button>
          <Button look="secondary" size="sm" onClick={() => setAsk('history')} disabled={!student.orders.length}>Delete order history</Button>
          <Button look="secondary" size="sm" onClick={() => setAsk('reset')}>Reset demo profile</Button>
        </div>
      </div>
      <Modal open={!!ask} onClose={() => setAsk(null)} title={ask === 'history' ? 'Delete your order history?' : 'Reset this demo profile?'}>
        <p className="text-soft">{ask === 'history' ? `All ${student.orders.length} orders will be removed. Your budget totals are worked out from orders, so they return to zero. Points stay.` : 'Preferences, budget, cart, orders and points go back to the original sample data.'}</p>
        <div className="mt-5 flex justify-end gap-2"><Button look="secondary" onClick={() => setAsk(null)}>Cancel</Button><Button look="danger" onClick={confirm}>{ask === 'history' ? 'Delete history' : 'Reset profile'}</Button></div>
      </Modal>
    </Section>
  );
}

function Connections() {
  const { data } = useApi<IntegrationStatus>('/integrations');
  if (!data) return null;
  const rows = [
    ['Menus and orders', data.swiggyMcp.connected ? 'Simulated, with live restaurant search from Swiggy MCP' : 'Simulated'],
    ['Swiggy MCP', data.swiggyMcp.message],
    ['Assistant language', data.llm.configured ? data.llm.model! : 'Built-in rules'],
    ['Storage', data.storage === 'mongodb' ? 'MongoDB' : 'Local file'],
  ];
  return <Section title="What is live and what is simulated"><dl className="space-y-3">{rows.map(([k, v]) => <div key={k}><dt className="text-sm text-soft">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></Section>;
}
