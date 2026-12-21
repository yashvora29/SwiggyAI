import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { GroupOrderView, Restaurant } from '../../../shared/types.ts';
import { useApi } from '../hooks/useApi.ts';
import { useToast } from '../hooks/useToast.tsx';
import { api, errorText, RequestError } from '../lib/api.ts';
import { Button, Field } from './ui.tsx';

export function NewGroup({ title = '', cap = 120, eventId = null }: { title?: string; cap?: number; eventId?: string | null }) {
  const go = useNavigate();
  const toast = useToast();
  const restaurants = useApi<Restaurant[]>('/restaurants');
  const [name, setName] = useState(title);
  const [limit, setLimit] = useState(String(cap));
  const [restaurantId, setRestaurantId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!restaurantId) { setErrors({ restaurantId: 'Choose a restaurant.' }); return; }
    setBusy(true);
    try {
      const g = await api<GroupOrderView>('POST', '/groups', { title: name, restaurantId, perPersonCap: limit ? Number(limit) : null, eventId });
      go(`/groups/${g.id}`);
    } catch (x) {
      if (x instanceof RequestError && x.code === 'invalid') setErrors(x.details);
      toast(errorText(x), 'error');
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Group name" error={errors.title}>{(p) => <input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Floor 3 dinner" className="field" />}</Field>
      <Field label="Restaurant" error={errors.restaurantId ?? restaurants.error ?? undefined} hint="Everyone orders from the same kitchen, so delivery is paid once.">
        {(p) => <select {...p} value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)} className="field"><option value="">Choose one</option>{restaurants.data?.map((r) => <option key={r.id} value={r.id}>{r.name} ({r.cuisines.join(', ')})</option>)}</select>}
      </Field>
      <Field label="Most each person should pay (₹)" error={errors.perPersonCap}>{(p) => <input {...p} type="number" inputMode="numeric" min={20} value={limit} onChange={(e) => setLimit(e.target.value)} className="field" />}</Field>
      <Button type="submit" busy={busy}>Create group order</Button>
    </form>
  );
}
