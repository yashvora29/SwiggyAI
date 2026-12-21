import { useState, type FormEvent } from 'react';
import type { BudgetSettings } from '../../../shared/types.ts';
import { useMe, useStudent } from '../hooks/useStudent.tsx';
import { Button, Field } from './ui.tsx';

const FIELDS: [keyof BudgetSettings, string, number][] = [['perOrder', 'Most per order', 10000], ['daily', 'Daily', 10000], ['weekly', 'Weekly', 50000], ['monthly', 'Monthly', 200000]];

function check(b: BudgetSettings): Partial<Record<keyof BudgetSettings, string>> {
  const out: Partial<Record<keyof BudgetSettings, string>> = {};
  for (const [k, , max] of FIELDS) if (!Number.isInteger(b[k]) || b[k] < 20 || b[k] > max) out[k] = `Enter a whole number from ₹20 to ₹${max.toLocaleString('en-IN')}.`;
  if (!out.perOrder && !out.daily && b.perOrder > b.daily) out.perOrder = 'This cannot be more than your daily budget.';
  if (!out.daily && !out.weekly && b.daily > b.weekly) out.daily = 'This cannot be more than your weekly budget.';
  if (!out.weekly && !out.monthly && b.weekly > b.monthly) out.weekly = 'This cannot be more than your monthly budget.';
  return out;
}

/** Used on My Budget and My Profile. */
export function BudgetForm() {
  const { save } = useStudent();
  const saved = useMe().student.budget;
  const [text, setText] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, String(saved[k])])) as Record<keyof BudgetSettings, string>);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const value = Object.fromEntries(FIELDS.map(([k]) => [k, text[k].trim() ? Number(text[k]) : NaN])) as unknown as BudgetSettings;
  const errors = check(value);
  const changed = FIELDS.some(([k]) => value[k] !== saved[k]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    await save('PUT', '/me/budget', value, 'Budget saved. Recommendations now use it.');
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className="grid grid-cols-2 gap-4">
        {FIELDS.map(([k, label]) => (
          <Field key={k} label={`${label} (₹)`} error={tried ? errors[k] : undefined}>
            {(p) => <input {...p} type="number" inputMode="numeric" value={text[k]} onChange={(e) => setText({ ...text, [k]: e.target.value })} className="field" />}
          </Field>
        ))}
      </div>
      <Button type="submit" className="mt-5" busy={busy} disabled={!changed}>Save budget</Button>
    </form>
  );
}
