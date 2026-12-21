import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { FlaskConical, LoaderCircle, RotateCw, X } from 'lucide-react';
import { cx } from '../lib/format.ts';

const looks = {
  primary: 'bg-brand text-ink hover:bg-brand-hover',
  secondary: 'border border-line bg-card text-ink hover:border-soft/40 hover:bg-wash',
  ghost: 'text-brand-ink hover:bg-tint',
  danger: 'bg-bad text-white hover:bg-[#8d1914]',
};
const shape = 'inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100';
const sizes = { sm: 'min-h-9 px-3 text-sm', md: 'min-h-11 px-4 text-[15px]', lg: 'min-h-12 px-6 text-base' };
type Look = { look?: keyof typeof looks; size?: keyof typeof sizes };

export function Button({ look = 'primary', size = 'md', busy, className, children, disabled, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & Look & { busy?: boolean }) {
  return (
    <button type={type} className={cx(shape, looks[look], sizes[size], className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy && <LoaderCircle className="size-4 animate-spin" />}{children}
    </button>
  );
}
export const ButtonLink = ({ look = 'primary', size = 'md', className, ...rest }: LinkProps & Look) => <Link className={cx(shape, looks[look], sizes[size], className as string)} {...rest} />;

export const Card = ({ className, children }: { className?: string; children: ReactNode }) => <section className={cx('rounded-card border border-line bg-card p-5', className)}>{children}</section>;

const tones = { plain: 'bg-wash text-soft', good: 'bg-good-tint text-good', warn: 'bg-warn-tint text-warn', bad: 'bg-bad-tint text-bad', brand: 'bg-tint text-brand-ink' };
export const Badge = ({ tone = 'plain', children }: { tone?: keyof typeof tones; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap', tones[tone])}>{children}</span>
);

/** Marks simulated content. Used beside every offer, menu and reward. */
export const DemoTag = ({ children = 'Demo data' }: { children?: ReactNode }) => (
  <span className="inline-flex items-center gap-1 rounded-md border border-dashed border-soft/50 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-soft"><FlaskConical className="size-3" />{children}</span>
);

export const PageHead = ({ title, intro, aside }: { title: string; intro?: ReactNode; aside?: ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="max-w-2xl">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
      {intro && <p className="mt-2 text-soft">{intro}</p>}
    </div>
    {aside}
  </header>
);
export const SectionHead = ({ title, aside }: { title: ReactNode; aside?: ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1"><h2 className="text-xl font-bold tracking-tight">{title}</h2>{aside}</div>
);
export const TextLink = ({ className, ...p }: LinkProps) => <Link className={cx('text-sm font-semibold text-brand-ink hover:underline', className as string)} {...p} />;

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cx('animate-pulse rounded-card bg-wash', className)} />;
export const Loading = ({ rows = 3 }: { rows?: number }) => (
  <div role="status" aria-label="Loading" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-64" />)}</div>
);
export const Empty = ({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-center rounded-card border border-dashed border-line bg-card px-6 py-12 text-center">
    <div className="mb-3 text-soft [&_svg]:size-8">{icon}</div>
    <h3 className="font-bold">{title}</h3>
    {children && <p className="mt-1 max-w-sm text-sm text-soft">{children}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
export const Failed = ({ message, retry }: { message: string; retry: () => void }) => (
  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-bad-tint p-5 text-bad">
    <p className="font-medium">{message}</p><Button look="secondary" size="sm" onClick={retry}><RotateCw className="size-4" />Try again</Button>
  </div>
);

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby={id}
      className={cx('max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-card p-0 text-ink', wide ? 'max-w-3xl' : 'max-w-lg')}>
      {open && (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={id} className="text-xl font-bold tracking-tight">{title}</h2>
            <button onClick={onClose} aria-label="Close" className="-mt-1 -mr-1 rounded-lg p-2 text-soft hover:bg-wash"><X className="size-5" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (p: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} className={cx('mt-1 text-sm', error ? 'font-medium text-bad' : 'text-soft')}>{error ?? hint}</p>}
    </div>
  );
}

export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick}
    className={cx('min-h-9 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition', on ? 'border-brand bg-tint text-brand-ink' : 'border-line bg-card hover:border-soft/50')}>{children}</button>
);
export function ChipSet<T extends string>({ legend, options, value, onChange }: { legend: string; options: readonly { id: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => <Chip key={o.id} on={value.includes(o.id)} onClick={() => onChange(value.includes(o.id) ? value.filter((v) => v !== o.id) : [...value, o.id])}>{o.label}</Chip>)}
      </div>
    </fieldset>
  );
}
export const Check = ({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="flex items-start gap-3 py-1">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-brand-mark" />
    <span><span className="block text-[15px] font-medium">{label}</span>{hint && <span className="block text-sm text-soft">{hint}</span>}</span>
  </label>
);

/** Fill shows how much of a limit is used. Colour only changes at thresholds, and the text always says the same thing. */
export function Meter({ label, percent }: { label: string; percent: number }) {
  const fill = percent > 100 ? 'bg-bad' : percent >= 80 ? 'bg-[#b87700]' : 'bg-brand-mark';
  const track = percent > 100 ? 'bg-bad-tint' : percent >= 80 ? 'bg-warn-tint' : 'bg-tint';
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, percent)} aria-valuetext={`${percent}% used`} className={cx('h-2.5 overflow-hidden rounded-full', track)}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', fill)} style={{ width: `${Math.min(100, percent)}%` }} />
    </div>
  );
}
