import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, MapPin, Search, SearchX, Star, Store, X } from 'lucide-react';
import type { Diet, DishWithRestaurant, IntegrationStatus, LiveRestaurant, LiveSearchPage, Recommendation, Restaurant } from '../../../shared/types.ts';
import { CUISINES, rupees } from '../../../shared/labels.ts';
import { dietaryConflicts, NO_NEEDS } from '../../../shared/diet.ts';
import { DishCard, Facts } from '../components/food.tsx';
import { Badge, Button, Card, Check, Chip, DemoTag, Empty, Failed, Loading, PageHead } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe } from '../hooks/useStudent.tsx';
import { api, errorText } from '../lib/api.ts';
import { plural } from '../lib/format.ts';

type Collection = 'all' | 'popular' | 'affordable' | 'ai';
const COLLECTIONS: { id: Collection; label: string }[] = [
  { id: 'all', label: 'All food' }, { id: 'popular', label: 'Popular with students' }, { id: 'affordable', label: 'Under ₹80 all-in' }, { id: 'ai', label: 'AI picks for me' },
];
const SORTS = {
  match: ['Best rated', (a, b) => b.restaurant.rating - a.restaurant.rating],
  price: ['Lowest total', (a, b) => a.estimate.total - b.estimate.total],
  time: ['Fastest delivery', (a, b) => a.restaurant.etaMin - b.restaurant.etaMin],
} satisfies Record<string, [string, (a: DishWithRestaurant, b: DishWithRestaurant) => number]>;

export default function Explore() {
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const restaurantId = params.get('restaurant');
  const dishes = useApi<DishWithRestaurant[]>('/dishes', [me.student.needs]);
  const recs = useApi<Recommendation[]>('/recommendations', [me.student.needs, me.budget.safeToSpend]);

  const [view, setView] = useState<'dishes' | 'restaurants'>('dishes');
  const [q, setQ] = useState('');
  const [collection, setCollection] = useState<Collection>('all');
  const [cuisine, setCuisine] = useState('');
  const [max, setMax] = useState(0);
  const [diet, setDiet] = useState<Diet>('any');
  const [rating, setRating] = useState(0);
  const [eta, setEta] = useState(0);
  const [sort, setSort] = useState<keyof typeof SORTS>('match');
  const [suits, setSuits] = useState(true);

  const picks = useMemo(() => new Set(recs.data?.map((r) => r.dish.id)), [recs.data]);
  const found = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
    return (dishes.data ?? []).filter((d) => {
      const text = [d.name, d.restaurant.name, d.cuisine, ...d.keywords].join(' ').toLowerCase();
      return words.every((w) => text.includes(w))
        && (!restaurantId || d.restaurantId === restaurantId)
        && (!suits || !d.conflicts.length)
        && (!cuisine || d.cuisine === cuisine || d.restaurant.cuisines.includes(cuisine))
        && (!max || d.estimate.total <= max)
        && (!rating || d.restaurant.rating >= rating)
        && (!eta || d.restaurant.etaMin <= eta)
        && !dietaryConflicts(d, { ...NO_NEEDS, diet }).length
        && (collection === 'all' || (collection === 'popular' && d.popular) || (collection === 'affordable' && d.estimate.total < 80) || (collection === 'ai' && picks.has(d.id)));
    }).sort(SORTS[sort][1]);
  }, [dishes.data, q, restaurantId, suits, cuisine, max, rating, eta, diet, collection, picks, sort]);

  const kitchens = useMemo(() => {
    const m = new Map<string, { r: Restaurant; dishes: DishWithRestaurant[] }>();
    for (const d of found) m.set(d.restaurantId, { r: d.restaurant, dishes: [...(m.get(d.restaurantId)?.dishes ?? []), d] });
    return [...m.values()];
  }, [found]);

  const clear = () => { setQ(''); setCollection('all'); setCuisine(''); setMax(0); setDiet('any'); setRating(0); setEta(0); setParams({}); };
  const filtered = !!(q || collection !== 'all' || cuisine || max || diet !== 'any' || rating || eta || restaurantId);
  const restaurant = restaurantId && dishes.data?.find((d) => d.restaurantId === restaurantId)?.restaurant;
  const select = 'field w-auto min-w-0 flex-1 sm:flex-none';

  return (
    <div>
      <PageHead title="Explore Food" intro="Prices show what you would really pay for one portion, with delivery and charges included." aside={<DemoTag>Fictional restaurants and prices</DemoTag>} />

      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-soft" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search dishes or restaurants" placeholder="Search a dish or restaurant" className="field h-13 pl-12 text-base" />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {COLLECTIONS.map((c) => <Chip key={c.id} on={collection === c.id} onClick={() => setCollection(c.id)}>{c.label}</Chip>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Cuisine" value={cuisine} onChange={(e) => setCuisine(e.target.value)} className={select}><option value="">Any cuisine</option>{CUISINES.map((c) => <option key={c}>{c}</option>)}</select>
          <select aria-label="Diet" value={diet} onChange={(e) => setDiet(e.target.value as Diet)} className={select}>
            <option value="any">All vegetarian</option><option value="vegan">Vegan</option><option value="jain">Jain-friendly</option>
          </select>
          <select aria-label="Highest total" value={max} onChange={(e) => setMax(Number(e.target.value))} className={select}><option value={0}>Any price</option>{[60, 80, 100, 120, 150].map((n) => <option key={n} value={n}>Up to {rupees(n)}</option>)}</select>
          <select aria-label="Rating" value={rating} onChange={(e) => setRating(Number(e.target.value))} className={select}><option value={0}>Any rating</option><option value={4.2}>4.2 and up</option><option value={4.4}>4.4 and up</option></select>
          <select aria-label="Delivery time" value={eta} onChange={(e) => setEta(Number(e.target.value))} className={select}><option value={0}>Any time</option><option value={20}>Within 20 min</option><option value={25}>Within 25 min</option><option value={30}>Within 30 min</option></select>
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className={select}>{Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}</select>
        </div>
        <Check label="Only show food that suits my profile" checked={suits} onChange={setSuits} />
      </div>

      <div className="my-5 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="View" className="flex rounded-xl bg-wash p-1">
          {(['dishes', 'restaurants'] as const).map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-9 rounded-lg px-4 text-sm font-semibold capitalize ${view === v ? 'bg-card shadow-sm' : 'text-soft'}`}>{v}</button>)}
        </div>
        <p role="status" className="text-sm text-soft">{dishes.data ? (view === 'dishes' ? plural(found.length, 'dish', 'dishes') : plural(kitchens.length, 'restaurant')) : 'Loading'}</p>
        {restaurant && <button onClick={() => setParams({})} className="flex min-h-9 items-center gap-1.5 rounded-full bg-tint px-3.5 text-sm font-semibold text-brand-ink">{restaurant.name}<X className="size-4" /><span className="sr-only">Remove filter</span></button>}
        {filtered && <button onClick={clear} className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-ink hover:underline">Clear filters</button>}
      </div>

      {dishes.error ? <Failed message={dishes.error} retry={dishes.reload} /> : !dishes.data ? <Loading rows={6} /> : found.length === 0 ? (
        <Empty icon={<SearchX />} title="Nothing matches those filters" action={<Button look="secondary" onClick={clear}>Clear filters</Button>}>{suits ? 'Dishes that do not suit your profile are hidden.' : 'Try a higher price or a different cuisine.'}</Empty>
      ) : view === 'dishes' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {found.map((d) => <DishCard key={d.id} dish={d} tag={picks.has(d.id) ? <Badge tone="brand">AI pick</Badge> : d.popular ? <Badge>Popular</Badge> : undefined} />)}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kitchens.map(({ r, dishes: list }) => (
            <article key={r.id} className="flex flex-col overflow-hidden rounded-card border border-line bg-card">
              <div className="grid h-36 auto-cols-fr grid-flow-col gap-0.5">{list.slice(0, 3).map((d) => <img key={d.id} src={d.image} alt={d.name} loading="lazy" className="size-full object-cover" />)}</div>
              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-lg font-bold">{r.name}</h3>
                <p className="text-sm text-soft">{r.cuisines.join(', ')}, {r.area}</p>
                <Facts rating={r.rating} eta={r.etaMin} className="mt-2" />
                <div className="mt-4 flex items-center justify-between gap-2"><p className="text-sm">From <strong>{rupees(Math.min(...list.map((d) => d.estimate.total)))}</strong> all-in</p>
                  <Button size="sm" look="secondary" onClick={() => { setView('dishes'); setParams({ restaurant: r.id }); }}>See {plural(list.length, 'dish', 'dishes')}</Button></div>
              </div>
            </article>
          ))}
        </div>
      )}
      <LiveSearch />
    </div>
  );
}

/** Appears only when a Swiggy MCP connection is working. Live results never mix with the demo menus. */
function LiveSearch() {
  const status = useApi<IntegrationStatus>('/integrations');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState<(LiveSearchPage & { query: string; at: { latitude: number; longitude: number } }) | null>(null);
  if (!status.data?.swiggyMcp.connected || !status.data.swiggyMcp.tools.includes('search_restaurants')) return null;

  const load = async (q: string, at: { latitude: number; longitude: number }, offset: number) => {
    try {
      const res = await api<LiveSearchPage>('GET', `/live/restaurants?${new URLSearchParams({ query: q, latitude: String(at.latitude), longitude: String(at.longitude), offset: String(offset) })}`);
      setPage((prev) => {
        const before = offset && prev ? prev.restaurants : [];
        const seen = new Set(before.map((r) => r.id));
        return { ...res, query: q, at, restaurants: [...before, ...res.restaurants.filter((r) => !r.id || !seen.has(r.id))] };
      });
    } catch (x) { setError(errorText(x)); }
    setBusy(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void load(query.trim(), { latitude: coords.latitude, longitude: coords.longitude }, 0),
      () => { setError('Allow location access to search restaurants near you.'); setBusy(false); },
    );
  };
  const more = () => { if (page?.nextOffset) { setBusy(true); setError(''); void load(page.query, page.at, page.nextOffset); } };

  return (
    <Card className="mt-10">
      <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold">Live on Swiggy</h2><Badge tone="good">Live data</Badge></div>
      <p className="mt-1 text-sm text-soft">Real restaurants near you from Swiggy MCP, for browsing only. Swiggy does not supply allergens here, so these are not checked against your dietary needs. Your location is sent to Swiggy when you search.</p>
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <input required value={query} onChange={(e) => setQuery(e.target.value)} maxLength={60} aria-label="Search live restaurants" placeholder="Biryani" className="field" /><Button type="submit" busy={busy && !page?.restaurants.length}>Search</Button>
      </form>
      {error && <p role="alert" className="mt-3 font-medium text-bad">{error}</p>}
      {page && (page.restaurants.length ? (
        <>
          <p className="mt-4 text-sm text-soft" aria-live="polite">Showing {page.restaurants.length}{page.total ? ` of ${page.total}` : ''} restaurants for “{page.query}”</p>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{page.restaurants.map((r, i) => <LiveCard key={r.id ?? `i${i}`} r={r} />)}</ul>
          {page.nextOffset !== null && <div className="mt-5 flex justify-center"><Button look="secondary" onClick={more} busy={busy}>Show more</Button></div>}
        </>
      ) : <p className="mt-4 text-soft">No live restaurants found for that search.</p>)}
    </Card>
  );
}

function LiveCard({ r }: { r: LiveRestaurant }) {
  const open = !r.status || r.status === 'OPEN';
  const eta = r.etaRange ? r.etaRange.toLowerCase() : r.etaMinutes ? `${r.etaMinutes} min` : null;
  const where = [r.area, r.distanceKm !== null && `${r.distanceKm} km`].filter(Boolean).join(' · ');
  return (
    <li className={`flex flex-col overflow-hidden rounded-card border border-line bg-card ${open ? '' : 'opacity-60'}`}>
      <div className="relative aspect-[16/9] bg-wash">
        {r.imageUrl ? <img src={r.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" /> : <Store className="absolute inset-0 m-auto size-8 text-soft" />}
        <span className="absolute top-2 left-2 flex gap-1.5">
          {r.sponsored && <Badge>Sponsored</Badge>}
          {!open && <Badge tone="bad">{r.status === 'CLOSED' ? 'Closed' : 'Unavailable'}</Badge>}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="leading-snug font-bold">{r.name}</h3>
        <p className="mt-0.5 line-clamp-1 text-sm text-soft">{r.cuisines.join(', ')}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft">
          {r.rating !== null && <span className="flex items-center gap-1"><Star className="size-3.5 fill-[#b87700] text-[#b87700]" /><span className="sr-only">Rated </span>{r.rating.toFixed(1)}{r.ratingCount && <span>({r.ratingCount})</span>}</span>}
          {eta && <span className="flex items-center gap-1"><Clock className="size-3.5" />{eta}</span>}
          {where && <span className="flex items-center gap-1"><MapPin className="size-3.5" />{where}</span>}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
          {r.costForTwo && <span className="text-sm font-semibold">{r.costForTwo}</span>}
          {r.freeDelivery && <Badge tone="good">Free delivery</Badge>}
          {r.offer && <Badge tone="brand">{r.offer}</Badge>}
        </div>
      </div>
    </li>
  );
}
