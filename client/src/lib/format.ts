const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', o);
const day = fmt({ day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDay = fmt({ weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
const moment = fmt({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** For YYYY-MM-DD values. */
export const shortDate = (d: string) => day.format(new Date(`${d}T00:00:00Z`));
export const longDate = (d: string) => longDay.format(new Date(`${d}T00:00:00Z`));
/** For timestamps, shown in Indian time. */
export const dateTime = (iso: string) => moment.format(new Date(iso));
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
