import { createContext, useContext, useState, type ReactNode } from 'react';
import { ChevronDown, Clock, Info, Plus, ShieldCheck, Star, TriangleAlert } from 'lucide-react';
import type { Allergen, Dish, DishWithRestaurant, PriceBreakdown, Recommendation } from '../../../shared/types.ts';
import { allergenLabel, rupees } from '../../../shared/labels.ts';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { cx, longDate } from '../lib/format.ts';
import { Badge, Button, DemoTag, Modal } from './ui.tsx';

const KIND = { veg: ['Vegetarian', '#17692f'] } as const;

/** The square-and-dot mark printed on Indian food packaging. */
export const KindMark = ({ kind }: { kind: Dish['kind'] }) => (
  <svg viewBox="0 0 16 16" className="size-4 shrink-0" role="img" aria-label={KIND[kind][0]}>
    <rect x="1" y="1" width="14" height="14" rx="2" fill="#fff" stroke={KIND[kind][1]} strokeWidth="1.6" />
    <circle cx="8" cy="8" r="3.6" fill={KIND[kind][1]} />
  </svg>
);

const NameLine = ({ dish }: { dish: Dish }) => (
  <div className="flex items-start gap-2">
    <span className="mt-1"><KindMark kind={dish.kind} /></span>
    <h3 className="leading-snug font-bold">{dish.name}</h3>
  </div>
);

export const Facts = ({ rating, eta, className }: { rating: number; eta: number; className?: string }) => (
  <span className={cx('flex items-center gap-3 text-sm text-soft', className)}>
    <span className="flex items-center gap-1"><Star className="size-3.5 fill-[#b87700] text-[#b87700]" /><span className="sr-only">Rated </span>{rating.toFixed(1)}</span>
    <span className="flex items-center gap-1"><Clock className="size-3.5" />{eta} min</span>
  </span>
);

export function Bill({ bill, eco }: { bill: PriceBreakdown; eco?: boolean }) {
  const rows: [string, number][] = [
    ['Food', bill.itemsTotal],
    ...(bill.discount ? [['Demo discount', -bill.discount] as [string, number]] : []),
    ['Delivery', bill.deliveryFee],
    ['Platform fee', bill.platformFee],
    [eco ? 'Alternative packaging' : 'Packaging', bill.packagingFee],
    ['GST on food (5%)', bill.gst],
  ];
  return (
    <dl className="space-y-1.5 text-[15px]">
      {rows.map(([k, v]) => (
        <div key={k} className={cx('flex justify-between gap-4', v < 0 && 'font-medium text-good')}>
          <dt className={v < 0 ? '' : 'text-soft'}>{k}</dt>
          <dd className="tabular-nums">{v < 0 ? `-${rupees(-v)}` : rupees(v)}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-4 border-t border-dashed border-soft/40 pt-2.5 font-bold">
        <dt>Total, all-in</dt>
        <dd className="text-xl tabular-nums">{rupees(bill.total)}</dd>
      </div>
    </dl>
  );
}

/* ---------- Details dialog, opened from any card ---------- */

const DetailsCtx = createContext<(d: DishWithRestaurant) => void>(() => {});
export const useDetails = () => useContext(DetailsCtx);

export function DetailsProvider({ children }: { children: ReactNode }) {
  const [dish, setDish] = useState<DishWithRestaurant | null>(null);
  const { addToCart } = useStudent();
  return (
    <DetailsCtx.Provider value={setDish}>
      {children}
      <Modal open={!!dish} onClose={() => setDish(null)} title={dish?.name ?? ''} wide>
        {dish && (
          <>
            <div className="mb-6 grid gap-5 sm:grid-cols-2">
              <img src={dish.image} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />
              <div className="flex flex-col">
                <p className="text-soft">{dish.description}</p>
                <p className="mt-2 font-semibold">{dish.restaurant.name}</p>
                <Facts rating={dish.restaurant.rating} eta={dish.restaurant.etaMin} className="mt-1 mb-4" />
                <Bill bill={dish.estimate} />
                <Button className="mt-4 w-full" onClick={() => { setDish(null); void addToCart(dish); }}><Plus className="size-4" />Add to cart</Button>
              </div>
            </div>
            <FoodInfo dish={dish} />
          </>
        )}
      </Modal>
    </DetailsCtx.Provider>
  );
}

/* ---------- Food information panel ---------- */

export function dietLabels(d: Dish): { label: string; tone: 'good' | 'plain' | 'warn' }[] {
  const has = (...a: Allergen[]) => a.some((x) => d.allergens?.contains.includes(x));
  const out: { label: string; tone: 'good' | 'plain' | 'warn' }[] = [{ label: KIND[d.kind][0], tone: 'good' }];
  if (d.vegan) out.push({ label: 'Vegan', tone: 'good' });
  if (d.jainVerified) out.push({ label: 'Jain-friendly (sample verification)', tone: 'good' });
  if (has('dairy')) out.push({ label: 'Contains dairy', tone: 'warn' });
  if (has('gluten')) out.push({ label: 'Contains gluten', tone: 'warn' });
  if (has('peanuts', 'tree-nuts')) out.push({ label: 'Contains nuts', tone: 'warn' });
  if (d.spiceLevel >= 2) out.push({ label: d.spiceLevel === 3 ? 'Very spicy' : 'Spicy', tone: 'plain' });
  return out;
}

const Fact = ({ term, children }: { term: string; children: ReactNode }) => (
  <div><dt className="text-sm text-soft">{term}</dt><dd className="font-medium">{children}</dd></div>
);

/** Ingredients, allergens and nutrition for one dish. Says plainly when something has not been disclosed. */
export function FoodInfo({ dish }: { dish: DishWithRestaurant }) {
  const first = useMe().student.name.split(' ')[0];
  const { ingredients: i, allergens: a, nutrition: n } = dish;
  const names = (l: Allergen[]) => l.map(allergenLabel).join(', ');
  const clash = dish.conflicts.length > 0;
  return (
    <div className="space-y-5">
      <div className={cx('flex gap-3 rounded-xl p-4', clash ? 'bg-bad-tint text-bad' : 'bg-good-tint text-good')}>
        {clash ? <TriangleAlert className="mt-0.5 size-5 shrink-0" /> : <ShieldCheck className="mt-0.5 size-5 shrink-0" />}
        <div>
          <p className="font-bold">{clash ? `Does not suit ${first}'s profile` : `Matches ${first}'s declared needs`}</p>
          <p className="text-sm">{clash ? `${dish.conflicts.join('. ')}.` : 'Checked against the sample data shown here.'}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">{dietLabels(dish).map((l) => <Badge key={l.label} tone={l.tone}>{l.label}</Badge>)}</div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-3 font-bold">Ingredients</h3>
          <dl className="space-y-2.5">
            <Fact term="Main">{i.main.join(', ')}</Fact>
            <Fact term="Secondary">{i.secondary.join(', ') || 'None listed'}</Fact>
            <Fact term="Cooking oil">{i.oil ?? <span className="text-soft italic">Not disclosed</span>}</Fact>
            <Fact term="Sauces and additives">{i.sauces.join(', ') || <span className="text-soft italic">None disclosed</span>}</Fact>
          </dl>
        </div>
        <div>
          <h3 className="mb-3 font-bold">Allergens</h3>
          {a ? (
            <dl className="space-y-2.5">
              <Fact term="Contains">{names(a.contains) || 'None of the 10 allergens we track'}</Fact>
              <Fact term="May contain traces of">{names(a.mayContain) || 'None listed'}</Fact>
            </dl>
          ) : (
            <p className="rounded-xl bg-warn-tint p-3 text-sm font-medium text-warn">Allergen information was not provided. Anyone with an allergy should treat this dish as unsafe.</p>
          )}
        </div>
      </div>
      <div>
        <h3 className="mb-3 font-bold">Nutrition per serving</h3>
        {n ? (
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
            {[['Calories', `${n.calories} kcal`], ['Protein', `${n.protein} g`], ['Carbohydrates', `${n.carbs} g`], ['Fat', `${n.fat} g`], ['Fibre', `${n.fibre} g`], ['Sugar', `${n.sugar} g`], ['Sodium', `${n.sodium} mg`]].map(([k, v]) => (
              <div key={k} className="bg-card p-3 last:col-span-2"><dt className="text-sm text-soft">{k}</dt><dd className="font-bold">{v}</dd></div>
            ))}
          </dl>
        ) : (
          <p className="text-soft">Nutrition values were not provided by the restaurant, and we do not estimate them.</p>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-2 border-t border-line pt-4 text-sm text-soft">
        <DemoTag>Sample data, not restaurant-verified</DemoTag>Listed by {dish.restaurant.name}. Last updated {longDate(dish.updatedAt)}.
      </p>
    </div>
  );
}

/* ---------- Cards ---------- */

export function DishCard({ dish, tag }: { dish: DishWithRestaurant; tag?: ReactNode }) {
  const details = useDetails();
  const { addToCart } = useStudent();
  return (
    <article className="group flex flex-col overflow-hidden rounded-card border border-line bg-card transition-shadow hover:shadow-[0_8px_24px_-12px_rgb(35_28_23/0.25)]">
      <button onClick={() => details(dish)} className="relative block aspect-[4/3] overflow-hidden bg-wash" aria-label={`View details of ${dish.name}`}>
        <img src={dish.image} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.04]" />
        {tag && <span className="absolute top-3 left-3">{tag}</span>}
      </button>
      <div className="flex flex-1 flex-col p-4">
        <NameLine dish={dish} />
        <p className="mt-0.5 text-sm text-soft">{dish.restaurant.name}</p>
        <Facts rating={dish.restaurant.rating} eta={dish.restaurant.etaMin} className="mt-2" />
        {dish.conflicts[0] && <p className="mt-2 flex items-start gap-1.5 text-sm font-medium text-bad"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{dish.conflicts[0]}</p>}
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <div>
            <p className="text-lg leading-tight font-bold">{rupees(dish.estimate.total)} <span className="text-sm font-medium text-soft">all-in</span></p>
            <p className="text-sm text-soft">Food {rupees(dish.price)}</p>
          </div>
          <Button size="sm" onClick={() => addToCart(dish)} aria-label={`Add ${dish.name} to cart`}><Plus className="size-4" />Add</Button>
        </div>
      </div>
    </article>
  );
}

export function RecommendationCard({ rec }: { rec: Recommendation }) {
  const [open, setOpen] = useState(false);
  const details = useDetails();
  const { addToCart } = useStudent();
  const { dish, bill, servings } = rec;
  return (
    <article className="overflow-hidden rounded-card border border-line bg-card">
      <div className="flex gap-4 p-4">
        <img src={dish.image} alt="" className="size-24 shrink-0 rounded-xl object-cover sm:size-28" />
        <div className="min-w-0 flex-1">
          <NameLine dish={dish} />
          <p className="text-sm text-soft">{dish.restaurant.name}</p>
          <Facts rating={dish.restaurant.rating} eta={dish.restaurant.etaMin} className="mt-1" />
          <p className="mt-2 text-xl leading-none font-extrabold">{rupees(bill.total)}</p>
          <p className="mt-1 text-sm text-soft">{rupees(bill.itemsTotal)} food{servings > 1 && ` for ${servings}`} + {rupees(bill.deliveryFee)} delivery + {rupees(bill.platformFee + bill.packagingFee + bill.gst)} charges</p>
        </div>
      </div>
      <p className="mx-4 rounded-xl bg-tint px-3.5 py-2.5 text-sm">{rec.why}</p>
      {dish.nutrition && <p className="mx-4 mt-2.5 text-sm text-soft">{dish.nutrition.calories} kcal, {dish.nutrition.protein} g protein per serving (sample data)</p>}
      <div className="flex flex-wrap items-center gap-2 p-4">
        <Button size="sm" onClick={() => addToCart(dish, servings)}><Plus className="size-4" />Add to cart</Button>
        <Button size="sm" look="secondary" onClick={() => details(dish)}><Info className="size-4" />View details</Button>
        <button onClick={() => setOpen(!open)} aria-expanded={open} className="ml-auto flex min-h-9 items-center gap-1 rounded-lg px-1 text-sm font-medium text-soft hover:text-ink">
          Match {rec.score}/100<ChevronDown className={cx('size-4 transition', open && 'rotate-180')} />
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-page px-4 py-3">
          <table className="w-full text-sm">
            <caption className="sr-only">How this dish was scored</caption>
            <tbody>
              {rec.parts.map((p) => (
                <tr key={p.key}>
                  <th scope="row" className="py-1 pr-3 text-left font-medium whitespace-nowrap">{p.label}</th>
                  <td className="w-full py-1"><div className="h-1.5 rounded-full bg-tint"><div className="h-full rounded-full bg-brand-mark" style={{ width: `${p.score * 100}%` }} /></div></td>
                  <td className="py-1 pl-3 text-right whitespace-nowrap tabular-nums">{Math.round(p.score * p.weight)} / {p.weight}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-sm text-soft">Diet and allergies are checked before scoring, so no score can bring back an unsuitable dish.</p>
        </div>
      )}
    </article>
  );
}
