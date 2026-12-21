import { useMemo, useState } from 'react';
import { Search, SearchX } from 'lucide-react';
import type { DishWithRestaurant } from '../../../shared/types.ts';
import { dietaryConflicts, NO_NEEDS } from '../../../shared/diet.ts';
import { FoodInfo, KindMark, useDetails } from '../components/food.tsx';
import { Button, Card, ChipSet, DemoTag, Empty, Failed, PageHead, Skeleton } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import { useMe } from '../hooks/useStudent.tsx';
import { cx, plural } from '../lib/format.ts';

/** Each filter is a set of needs, checked by the same function that protects recommendations. */
const FILTERS = {
  vegan: { label: 'Vegan', needs: { ...NO_NEEDS, diet: 'vegan' } },
  jain: { label: 'Jain-friendly', needs: { ...NO_NEEDS, diet: 'jain' } },
  plain: { label: 'No onion or garlic', needs: { ...NO_NEEDS, noOnionGarlic: true } },
  dairy: { label: 'No dairy', needs: { ...NO_NEEDS, allergies: ['dairy'] } },
  gluten: { label: 'No gluten', needs: { ...NO_NEEDS, glutenFree: true } },
  nuts: { label: 'No nuts', needs: { ...NO_NEEDS, allergies: ['peanuts', 'tree-nuts'] } },
} satisfies Record<string, { label: string; needs: Parameters<typeof dietaryConflicts>[1] }>;
type Filter = keyof typeof FILTERS;
const OPTIONS = (Object.keys(FILTERS) as Filter[]).map((id) => ({ id, label: FILTERS[id].label }));

export default function Transparency() {
  const me = useMe();
  const details = useDetails();
  const { data, error, reload } = useApi<DishWithRestaurant[]>('/dishes', [me.student.needs]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string | null>(null);

  const list = useMemo(() => (data ?? []).filter((d) =>
    (!q || `${d.name} ${d.restaurant.name} ${[...d.ingredients.main, ...d.ingredients.secondary].join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))
    && filters.every((f) => !dietaryConflicts(d, FILTERS[f].needs).length)), [data, q, filters]);
  const dish = list.find((d) => d.id === picked) ?? list[0];

  return (
    <div>
      <PageHead title="Food Transparency" intro="See what is in a dish before you order it. When a restaurant has not told us something, we say so." aside={<DemoTag>Sample ingredient data</DemoTag>} />
      <div className="mb-6 space-y-4">
        <div className="relative max-w-xl"><Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-soft" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search by dish or ingredient" placeholder="Search by dish or ingredient, such as paneer" className="field h-12 pl-12" /></div>
        <ChipSet legend="Show only" options={OPTIONS} value={filters} onChange={setFilters} />
      </div>
      {error ? <Failed message={error} retry={reload} /> : !data ? <Skeleton className="h-96" /> : !dish ? (
        <Empty icon={<SearchX />} title="No dish meets all of those" action={<Button look="secondary" onClick={() => { setFilters([]); setQ(''); }}>Clear filters</Button>}>Dishes with missing allergen information are left out of allergen filters.</Empty>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[21rem_minmax(0,1fr)]">
          <div>
            <p role="status" className="mb-2 text-sm text-soft">{plural(list.length, 'dish', 'dishes')}</p>
            <ul className="overflow-y-auto rounded-card border border-line bg-card lg:max-h-[44rem]">
              {list.map((d) => (
                <li key={d.id} className="border-b border-line last:border-0">
                  <button aria-pressed={d.id === dish.id} onClick={() => { setPicked(d.id); if (!window.matchMedia('(min-width: 64rem)').matches) details(d); }}
                    className={cx('flex w-full items-center gap-3 p-3 text-left focus-visible:-outline-offset-2', d.id === dish.id ? 'lg:bg-tint' : 'hover:bg-page')}>
                    <img src={d.image} alt="" loading="lazy" className="size-13 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1"><span className="flex items-center gap-2 leading-tight font-semibold"><KindMark kind={d.kind} />{d.name}</span><span className="block text-sm text-soft">{d.allergens ? d.restaurant.name : 'Allergens not provided'}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <Card className="hidden h-fit lg:block">
            <div className="mb-5 flex items-center gap-4"><img src={dish.image} alt="" className="size-24 rounded-xl object-cover" /><div><h2 className="text-2xl font-extrabold tracking-tight">{dish.name}</h2><p className="text-soft">{dish.description}</p></div></div>
            <FoodInfo dish={dish} />
          </Card>
        </div>
      )}
    </div>
  );
}
