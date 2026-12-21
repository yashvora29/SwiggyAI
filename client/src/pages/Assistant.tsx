import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUp, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { AssistantReply, Diet, IntegrationStatus, Mood } from '../../../shared/types.ts';
import { allergenLabel, dietLabel, moodLabel, MOODS, rupees } from '../../../shared/labels.ts';
import { RecommendationCard } from '../components/food.tsx';
import { Button, Card, Check, ChipSet, Field } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { api, errorText } from '../lib/api.ts';
import { cx } from '../lib/format.ts';

type Turn = { id: number; from: 'student'; text: string } | { id: number; from: 'ai'; reply: AssistantReply } | { id: number; from: 'error'; text: string; retry: Request };
type Controls = { maxTotal?: number; minTotal?: number; moods?: Mood[]; diet?: Diet; noOnionGarlic?: boolean; glutenFree?: boolean };
type Request = { message: string; controls?: Controls };

const STARTERS = ['I have ₹120 and want something spicy', 'Something light and healthy under ₹90', 'I want momos', 'Comfort food, I am tired'];

/** Keep the conversation while moving between pages, separately for each student. */
const keyFor = (id: string) => `campusbite.chat.${id}`;
function restore(id: string): Turn[] {
  try { return JSON.parse(sessionStorage.getItem(keyFor(id)) ?? '[]') as Turn[]; } catch { return []; }
}

export default function Assistant() {
  const me = useMe();
  const { save } = useStudent();
  const id = me.student.id;
  const [turns, setTurns] = useState<Turn[]>(() => restore(id));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const end = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const generation = useRef(0);
  const status = useApi<IntegrationStatus>('/integrations');

  useEffect(() => { sessionStorage.setItem(keyFor(id), JSON.stringify(turns)); }, [id, turns]);
  const last = turns.at(-1);
  useEffect(() => { if (turns.length) end.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [last?.id]);

  const send = useCallback(async (req: Request) => {
    const message = req.message.trim();
    if (!message || sending.current) return;
    sending.current = true;
    const started = generation.current;
    setBusy(true);
    setDraft('');
    const context = [...turns].reverse().find((t) => t.from === 'ai')?.reply.context ?? null;
    const n = (turns.at(-1)?.id ?? 0) + 1;
    // Retrying replaces the error instead of repeating the question.
    const base = turns.at(-1)?.from === 'error' ? turns.slice(0, -2) : turns;
    const asked: Turn[] = [...base, { id: n, from: 'student', text: message }];
    setTurns(asked);
    let answer: Turn;
    try {
      answer = { id: n + 1, from: 'ai', reply: await api<AssistantReply>('POST', '/assistant', { message, context, controls: req.controls }) };
    } catch (e) {
      answer = { id: n + 1, from: 'error', text: errorText(e), retry: req };
    }
    sending.current = false;
    setBusy(false);
    if (generation.current === started) setTurns([...asked, answer]);
  }, [turns]);

  // A question handed over from another page, such as the one on Home.
  const handed = params.get('q');
  useEffect(() => {
    if (!handed) return;
    setParams({}, { replace: true });
    void send({ message: handed });
  }, [handed]);

  const reset = () => { generation.current++; setTurns([]); };
  const suggestions = last?.from === 'ai' ? last.reply.suggestions : [];
  const { needs } = me.student;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Picker safe={me.budget.safeToSpend} busy={busy} onAsk={send} />
        <Card className="hidden text-sm lg:block">
          <h2 className="mb-2 text-base font-bold">Always applied</h2>
          <ul className="space-y-1.5 text-soft">
            <li><span className="font-semibold text-ink">Budget:</span> up to {rupees(me.budget.safeToSpend)} for one order</li>
            <li><span className="font-semibold text-ink">Diet:</span> {dietLabel(needs.diet)}{needs.noOnionGarlic && ', no onion or garlic'}{needs.glutenFree && ', gluten-free'}</li>
            <li><span className="font-semibold text-ink">Allergies:</span> {needs.allergies.map(allergenLabel).join(', ') || 'none declared'}</li>
          </ul>
          <Link to="/profile" className="mt-3 inline-block font-semibold text-brand-ink hover:underline">Change in My Profile</Link>
        </Card>
      </aside>

      <section aria-label="Conversation" className="flex min-h-[70dvh] flex-col">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">AI Food Assistant</h1>
            <p className="mt-1 text-soft">Say what you have and what you feel like. Every price includes delivery and charges.</p>
          </div>
          {turns.length > 0 && <Button look="secondary" size="sm" onClick={reset}><RotateCcw className="size-4" />New chat</Button>}
        </div>

        <div className="flex-1 space-y-5 pb-4" aria-live="polite">
          {turns.length === 0 && !busy && (
            <div className="rounded-card border border-line bg-card p-6 sm:p-8">
              <Sparkles className="size-8 text-brand" />
              <p className="mt-3 max-w-lg text-xl font-bold">Hi {me.student.name.split(' ')[0]}, what are you in the mood for?</p>
              <p className="mt-1 text-soft">Try one of these, or type your own.</p>
              <div className="mt-5 flex flex-wrap gap-2">{STARTERS.map((s) => <Suggestion key={s} text={s} onClick={() => send({ message: s })} />)}</div>
            </div>
          )}
          {turns.map((t, i) => (
            <div key={t.id} ref={i === turns.length - (t.from === 'student' ? 1 : 2) ? end : undefined} className="scroll-mt-24">
              {t.from === 'student' ? (
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-white">{t.text}</p>
              ) : t.from === 'error' ? (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card bg-bad-tint p-4 text-bad"><p className="flex-1 font-medium">{t.text}</p><Button size="sm" look="secondary" onClick={() => send(t.retry)}>Try again</Button></div>
              ) : (
                <motion.div initial={i === turns.length - 1 ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0 }}>
                  <p className="max-w-2xl text-[17px] leading-relaxed font-medium">{t.reply.text}</p>
                  {t.reply.notes.length > 0 && <ul className="mt-2 max-w-2xl space-y-1 text-[15px] text-soft">{t.reply.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
                  {t.reply.unsavedNeeds && i === turns.length - 1 && (
                    <div className="mt-3 flex max-w-2xl flex-wrap items-center gap-3 rounded-xl bg-tint p-3">
                      <p className="flex-1 text-[15px]">Save this to your profile so it applies everywhere?</p>
                      <Button size="sm" onClick={async () => {
                        const needsNow = t.reply.unsavedNeeds!;
                        if (await save('PATCH', '/me', { needs: needsNow }, 'Saved to your profile.')) setTurns((all) => all.map((x) => (x.from === 'ai' ? { ...x, reply: { ...x.reply, unsavedNeeds: null } } : x)));
                      }}>Save to profile</Button>
                    </div>
                  )}
                  {t.reply.recommendations.length > 0 && <div className="mt-4 grid gap-4 xl:grid-cols-2">{t.reply.recommendations.map((r) => <RecommendationCard key={r.dish.id} rec={r} />)}</div>}
                </motion.div>
              )}
            </div>
          ))}
          {busy && <Thinking />}
        </div>

        <div className="sticky bottom-14 -mx-4 border-t border-line bg-page px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:mx-0 sm:px-0 xl:bottom-0">
          {suggestions.length > 0 && !busy && <div className="mb-3 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">{suggestions.map((s) => <Suggestion key={s} text={s} onClick={() => send({ message: s })} />)}</div>}
          <form onSubmit={(e) => { e.preventDefault(); void send({ message: draft }); }} className="flex gap-2">
            <label htmlFor="ask" className="sr-only">Message</label>
            <input id="ask" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} autoComplete="off" placeholder="I have ₹120 and want something spicy" className="field h-12 flex-1" />
            <Button type="submit" size="lg" disabled={!draft.trim() || busy} aria-label="Send" className="px-4"><ArrowUp className="size-5" /></Button>
          </form>
          <p className="mt-2 text-sm text-soft">
            {status.data?.llm.configured ? `Language by ${status.data.llm.model}. Prices, budgets and dietary checks are calculated by CampusBite.` : 'Running on built-in rules, no AI key needed. Menus and nutrition are sample data.'}
          </p>
        </div>
      </section>
    </div>
  );
}

const Suggestion = ({ text, onClick }: { text: string; onClick: () => void }) => (
  <button onClick={onClick} className="min-h-10 shrink-0 rounded-full border border-line bg-card px-4 text-[15px] font-medium hover:border-brand hover:bg-tint">{text}</button>
);

const Thinking = () => (
  <div role="status" aria-label="Finding food" className="flex gap-1.5 py-2">
    {[0, 1, 2].map((i) => <motion.span key={i} className="size-2.5 rounded-full bg-brand" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />)}
  </div>
);

/** The same request, built with controls instead of typing. */
function Picker({ safe, busy, onAsk }: { safe: number; busy: boolean; onAsk: (r: Request) => void }) {
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState('');
  const [max, setMax] = useState(String(Math.max(20, safe)));
  const [moods, setMoods] = useState<Mood[]>([]);
  const [diet, setDiet] = useState<Diet>('any');
  const [plain, setPlain] = useState(false);
  const [gluten, setGluten] = useState(false);
  const lo = Number(min || 0);
  const hi = Number(max);
  const error = !Number.isInteger(hi) || hi < 20 || hi > 5000 ? 'Enter an amount from ₹20 to ₹5,000.' : lo >= hi ? 'The minimum must be below the maximum.' : undefined;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (error) return;
    const parts = [lo ? `₹${lo} to ₹${hi}` : `Up to ₹${hi}`, ...moods.map((m) => moodLabel(m).toLowerCase()), diet !== 'any' && dietLabel(diet).toLowerCase(), plain && 'no onion or garlic', gluten && 'gluten-free'].filter(Boolean);
    onAsk({ message: parts.join(', '), controls: { maxTotal: hi, ...(lo ? { minTotal: lo } : {}), moods, diet, noOnionGarlic: plain, glutenFree: gluten } });
    setOpen(false);
  };
  return (
    <Card>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 font-bold lg:hidden"><SlidersHorizontal className="size-5 text-brand-ink" />Build a request</button>
      <h2 className="mb-4 hidden font-bold lg:block">Build a request</h2>
      <form onSubmit={submit} className={cx('space-y-5 lg:block', open ? 'mt-4' : 'hidden')}>
        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Minimum ₹">{(p) => <input {...p} type="number" inputMode="numeric" min={0} value={min} placeholder="Any" onChange={(e) => setMin(e.target.value)} className="field" />}</Field>
            <Field label="Maximum ₹">{(p) => <input {...p} type="number" inputMode="numeric" min={20} value={max} onChange={(e) => setMax(e.target.value)} className="field" />}</Field>
          </div>
          <p className={cx('mt-1.5 text-sm', error ? 'font-medium text-bad' : 'text-soft')}>{error ?? 'Total you pay, delivery included.'}</p>
        </div>
        <ChipSet legend="Mood and cravings" options={MOODS} value={moods} onChange={setMoods} />
        <Field label="Diet for this request">
          {(p) => (
            <select {...p} value={diet} onChange={(e) => setDiet(e.target.value as Diet)} className="field">
              <option value="any">Use my profile</option><option value="vegan">Vegan</option><option value="jain">Jain</option>
            </select>
          )}
        </Field>
        <div><Check label="No onion or garlic" checked={plain} onChange={setPlain} /><Check label="Gluten-free" checked={gluten} onChange={setGluten} /></div>
        <Button type="submit" className="w-full" disabled={!!error || busy}><Sparkles className="size-4" />Find My Food</Button>
      </form>
    </Card>
  );
}
