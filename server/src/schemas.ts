import { z } from 'zod';
import { ALLERGENS, CUISINES, EVENT_CATEGORIES } from '../../shared/labels.ts';

const enumOf = <T extends string>(list: readonly T[]) => z.enum(list as unknown as [T, ...T[]]);
const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);
const rupee = (label: string, min: number, max: number) =>
  z.number({ error: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(min, `${label} must be at least ₹${min}.`).max(max, `${label} must be ₹${max} or less.`);

export const Moods = z.array(z.enum(['comfort', 'spicy', 'sweet', 'healthy', 'filling', 'light', 'street', 'traditional'])).max(8);
export const DietEnum = z.enum(['any', 'vegan', 'jain']);
export const Needs = z.object({
  diet: DietEnum, noOnionGarlic: z.boolean(), glutenFree: z.boolean(),
  allergies: z.array(enumOf(ALLERGENS.map((a) => a.id))).max(10),
});

export const Budget = z.object({
  perOrder: rupee('Per-order limit', 20, 10000), daily: rupee('Daily budget', 20, 10000),
  weekly: rupee('Weekly budget', 20, 50000), monthly: rupee('Monthly budget', 20, 200000),
}).superRefine((b, ctx) => {
  const check = (ok: boolean, path: string, message: string) => { if (!ok) ctx.addIssue({ code: 'custom', path: [path], message }); };
  check(b.perOrder <= b.daily, 'perOrder', 'Per-order limit cannot be more than your daily budget.');
  check(b.daily <= b.weekly, 'daily', 'Daily budget cannot be more than your weekly budget.');
  check(b.weekly <= b.monthly, 'weekly', 'Weekly budget cannot be more than your monthly budget.');
});

export const ProfilePatch = z.object({
  name: text('Name', 60), college: text('College', 100), course: text('Course', 100),
  needs: Needs, favouriteCuisines: z.array(enumOf(CUISINES)), favouriteDishIds: z.array(z.string()).max(50), moods: Moods,
  privacy: z.object({ useHistory: z.boolean() }),
}).partial().strict();

export const AddItem = z.object({ dishId: z.string(), qty: z.number().int().min(1).max(20).default(1), replace: z.boolean().optional(), acknowledgeConflicts: z.boolean().optional() });
export const Qty = z.object({ qty: z.number().int().min(0).max(20) });
export const CartOptions = z.object({ coupon: z.string().max(30).nullable().optional(), packaging: z.enum(['standard', 'eco']).optional() });
export const Checkout = z.object({ expectedTotal: z.number().int(), confirmOverBudget: z.boolean().optional(), confirmConflicts: z.boolean().optional() });

const Intent = z.object({
  maxTotal: z.number().nullable(), minTotal: z.number().nullable(), servings: z.number().int().min(1).max(20),
  moods: Moods, avoidMoods: Moods, keywords: z.array(z.string().max(40)).max(20), excludeWords: z.array(z.string().max(40)).max(40),
  wantProtein: z.boolean(), diet: DietEnum, noOnionGarlic: z.boolean(), glutenFree: z.boolean(), allergies: Needs.shape.allergies,
});
export const Ask = z.object({
  message: text('Message', 500),
  context: z.object({ intent: Intent, shown: z.array(z.object({ dishId: z.string(), total: z.number() })).max(100) }).nullable().default(null),
  controls: z.object({
    maxTotal: z.number().int().min(10).max(5000).optional(), minTotal: z.number().int().min(0).max(5000).optional(),
    moods: Moods.optional(), diet: DietEnum.optional(), noOnionGarlic: z.boolean().optional(), glutenFree: z.boolean().optional(),
  }).optional(),
});

export const EventInput = z.object({
  organiserRole: z.enum(['student', 'representative']),
  college: text('College name', 100), name: text('Event name', 100), category: enumOf(EVENT_CATEGORIES),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose an event date.').refine((d) => !Number.isNaN(Date.parse(d)), 'Choose a valid date.'),
  attendees: z.number({ error: 'Expected attendees must be a number.' }).int('Expected attendees must be a whole number.').min(2, 'At least 2 attendees.').max(20000, 'Up to 20,000 attendees.'),
  budgetPerPerson: rupee('Budget per person', 20, 2000),
  cuisines: z.array(enumOf(CUISINES)).min(1, 'Pick at least one cuisine.'),
  requirements: z.string().trim().max(500, 'Food requirements are too long.').default(''),
  contact: z.object({
    name: text('Contact name', 60),
    email: z.string().trim().pipe(z.email('Enter a valid email address.')),
    phone: z.string().trim().regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
  }),
});

export const GroupInput = z.object({ title: text('Group name', 60), restaurantId: z.string(), perPersonCap: rupee('Per-person limit', 20, 2000), eventId: z.string().nullable().default(null) });
export const Friend = z.object({ name: text('Name', 40), needs: Needs });
export const Selection = z.object({ dishId: z.string(), qty: z.number().int().min(0).max(5) });
