/** Budgets reset on Indian calendar days regardless of where the server runs. */
const IST_OFFSET_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;

/** YYYY-MM-DD in India for an instant. */
export const istDay = (at: Date | string | number) => new Date(new Date(at).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/** Monday of the week containing `day`. */
export const weekStart = (day: string) => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
};

export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
